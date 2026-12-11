// Document classification (FR-006) and automated reading of policy / claim documents (FR-020, FR-022).
// Framework-free; shared by the browser demo and the Express API.
import { getSnapshot, mutateStore, now, dateOnly, hasCaseAccess, POLICY_TERM_FIELDS, type ActionResult, type PolicyTerm, type PolicyTermKey } from "./store-core.ts";

const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

/** The document classes in PRD FR-006 (names match the existing evidence-type vocabulary where one exists). */
export const DOCUMENT_TYPES = [
  "Itemized bill", "Estimate", "Receipt", "Pharmacy bill", "Discharge summary", "Prescription", "Lab report", "Radiology report",
  "Insurance policy", "Preauthorization", "Insurance settlement advice", "Claim rejection letter", "Other supporting document",
] as const;
export type DocumentType = typeof DOCUMENT_TYPES[number];
export const INSURANCE_DOCUMENT_TYPES: string[] = ["Insurance policy", "Preauthorization", "Insurance settlement advice", "Claim rejection letter"];
/** Below this the predicted type always needs a person to confirm it. */
export const CLASSIFICATION_THRESHOLD = 0.75;

const NAME_RULES: Array<[RegExp, DocumentType]> = [
  [/discharge|summary/, "Discharge summary"], [/pharm|chemist|medicine|drug/, "Pharmacy bill"], [/prescri|\brx\b/, "Prescription"],
  [/x ?ray|\bct\b|mri|usg|ultra ?sound|radiolog|scan|sonograph/, "Radiology report"], [/\blab\b|pathology|blood|test report|cbc|lft|kft/, "Lab report"],
  [/reject|repudiat|denial|denied|short ?settle/, "Claim rejection letter"], [/policy|schedule|certificate of insurance|coi\b/, "Insurance policy"],
  [/settle|claim|tpa|\beob\b|deduction/, "Insurance settlement advice"], [/pre ?auth|approval|cashless/, "Preauthorization"], [/estimate|quotation|quote/, "Estimate"],
  [/receipt|paid|payment/, "Receipt"], [/bill|invoice|itemi[sz]ed|final/, "Itemized bill"],
];
/** First guess from the file name (used when no model is available, and to pre-fill the upload form). */
export function classifyByName(name: string): { type: DocumentType; confidence: number } | undefined {
  const n = name.toLowerCase().replace(/[_\-.]+/g, " ");
  const found = NAME_RULES.find(([pattern]) => pattern.test(n));
  return found ? { type: found[1], confidence: 0.55 } : undefined;
}
const same = (a?: string, b?: string) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

/** Server-only: stores a classification; a disagreement with the chosen type, or low confidence, needs confirmation. */
export function recordDocumentClassification(input: { documentId: string; predictedType: string; confidence: number; method: "model" | "filename"; model?: string; note?: string }): ActionResult {
  const document = getSnapshot().documents.find((item) => item.id === input.documentId);
  if (!document) return { ok: false, message: "Document not found" };
  if (!(DOCUMENT_TYPES as readonly string[]).includes(input.predictedType)) return { ok: false, message: "Unknown document type" };
  const confidence = Math.min(1, Math.max(0, Number(input.confidence) || 0));
  const chosen = document.evidenceType ?? document.type;
  // Only a confident disagreement, or a model that could not decide, asks a person to look again.
  const needsConfirmation = !document.classification?.confirmedType && (confidence < CLASSIFICATION_THRESHOLD ? input.method === "model" : !same(chosen, input.predictedType));
  mutateStore((draft) => {
    const target = draft.documents.find((item) => item.id === document.id);
    if (!target) return;
    target.classification = { predictedType: input.predictedType, confidence, method: input.method, model: input.model, at: now(), needsConfirmation, confirmedType: target.classification?.confirmedType, confirmedBy: target.classification?.confirmedBy, confirmedAt: target.classification?.confirmedAt, note: input.note?.slice(0, 300) };
    if (needsConfirmation) {
      const item = draft.cases.find((entry) => entry.id === document.caseId);
      item?.events.unshift({ id: id("EV"), title: "Document type needs confirmation", detail: `${document.name} was uploaded as “${chosen}”, but it looks like “${input.predictedType}” (${Math.round(confidence * 100)}% confidence). Please confirm the type.`, actor: "Document service", timestamp: now(), type: "system" });
      if (item) draft.notifications.unshift({ id: id("N"), caseId: item.id, title: "Please confirm a document type", text: "One of your uploaded documents may be a different type than selected. Open the case to confirm it.", unread: true, date: dateOnly(now()), recipientId: item.ownerId });
    }
  });
  return { ok: true, message: needsConfirmation ? "Classification recorded; the type needs confirmation" : "Classification recorded" };
}

/** The patient (or staff) confirms the document type; this becomes its evidence type. */
export function confirmDocumentType(input: { documentId: string; type: string; actor: string; actorId?: string; role?: "patient" | "staff" }): ActionResult {
  const snap = getSnapshot();
  const document = snap.documents.find((item) => item.id === input.documentId);
  const item = document && snap.cases.find((entry) => entry.id === document.caseId);
  if (!document || !item) return { ok: false, message: "Document not found" };
  if (input.role === "patient" && input.actorId && !hasCaseAccess(item, input.actorId)) return { ok: false, message: "Document not found" };
  if (!(DOCUMENT_TYPES as readonly string[]).includes(input.type)) return { ok: false, message: "Choose a document type from the list" };
  if (["Resolved", "Closed — No Action"].includes(item.status)) return { ok: false, message: "A closed case cannot be edited" };
  const wasBill = same(document.evidenceType, "Itemized bill");
  if (wasBill && !same(input.type, "Itemized bill") && snap.lineItems.some((line) => line.invoiceId === document.id)) return { ok: false, message: "Bill lines were already read from this document; ask an analyst to correct it" };
  mutateStore((draft) => {
    const target = draft.documents.find((entry) => entry.id === document.id);
    if (!target) return;
    target.evidenceType = input.type; target.type = input.type;
    target.classification = { ...(target.classification ?? { predictedType: input.type, confidence: 1, method: "user", at: now() }), needsConfirmation: false, confirmedType: input.type, confirmedBy: input.actor, confirmedAt: now() };
    draft.cases.find((entry) => entry.id === item.id)?.events.unshift({ id: id("EV"), title: "Document type confirmed", detail: `${document.name}: ${input.type}.`, actor: input.actor, timestamp: now(), type: input.role === "staff" ? "analyst" : "patient" });
  });
  return { ok: true, message: `Saved as ${input.type}` };
}

export interface PolicyReading {
  terms: Partial<Record<PolicyTermKey, { value: string; page?: number; quote?: string }>>;
  claimNumber?: string;
  denial?: { statedReason: string; page?: number; quote?: string; mappedClause?: string; evidenceNeeded?: string };
  deductions?: Array<{ reason: string; amount: number; page?: number }>;
  ambiguous?: string[];
  documentNames: string[];
  model?: string;
}

/**
 * Server-only: proposals read from the policy, settlement and rejection documents. They never overwrite terms a
 * person entered; every term keeps its page and exact quote, and the whole set stays unverified until staff check it.
 */
export function recordPolicyReading(input: PolicyReading & { caseId: string }): ActionResult {
  const item = getSnapshot().cases.find((entry) => entry.id === input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (item.policyTerms && item.policyTerms.enteredBy !== "Automated reading") return { ok: true, message: "Policy terms were already entered by a person; the automated reading was kept for reference only" };
  const keys = new Set<string>(POLICY_TERM_FIELDS.map(([key]) => key));
  const terms: Partial<Record<PolicyTermKey, PolicyTerm>> = {};
  for (const [key, term] of Object.entries(input.terms ?? {})) {
    const value = term?.value?.trim();
    if (!keys.has(key) || !value) continue;
    terms[key as PolicyTermKey] = { value: value.slice(0, 500), page: Number.isInteger(term.page) && (term.page as number) > 0 ? term.page : undefined, clause: term.quote?.trim().slice(0, 300) || undefined, quote: term.quote?.trim().slice(0, 300) || undefined, automated: true, ambiguous: input.ambiguous?.includes(key) || undefined };
  }
  const denial = input.denial?.statedReason?.trim() ? { statedReason: input.denial.statedReason.trim().slice(0, 600), page: input.denial.page, mappedClause: input.denial.mappedClause?.trim().slice(0, 300) || input.denial.quote?.trim().slice(0, 300) || undefined, evidenceNeeded: input.denial.evidenceNeeded?.trim().slice(0, 400) || undefined } : undefined;
  if (!Object.keys(terms).length && !denial && !input.claimNumber) return { ok: false, message: "Nothing could be read from the policy or claim documents" };
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.policyTerms = { terms, claimNumber: input.claimNumber?.trim().slice(0, 60) || undefined, denial, enteredBy: "Automated reading", enteredAt: now(), automatedFrom: input.documentNames, ambiguousKeys: input.ambiguous?.filter((key) => keys.has(key)) };
    if (input.deductions?.length && target.insurance && !target.insurance.deductions?.length) {
      target.insurance.deductions = input.deductions.filter((d) => d.reason && Number.isFinite(d.amount) && d.amount >= 0).slice(0, 40).map((d) => ({ reason: d.reason.slice(0, 200), amount: d.amount, reference: d.page ? `page ${d.page}` : undefined }));
    }
    target.events.unshift({ id: id("EV"), title: "Policy and claim documents read automatically", detail: `${Object.keys(terms).length} policy term(s)${denial ? ", the stated rejection reason" : ""}${input.claimNumber ? " and the claim number" : ""} were read from ${input.documentNames.join(", ")}. Each item shows its page and the exact text; a reviewer must check them.${input.ambiguous?.length ? ` Unclear: ${input.ambiguous.join(", ")}.` : ""}`, actor: "Document service", timestamp: now(), type: "system" });
  });
  return { ok: true, message: "Policy and claim details recorded for review" };
}
