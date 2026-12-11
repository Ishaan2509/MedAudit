// MVP workflow additions (PRD FR-004, FR-007/008, FR-020/022, FR-024/025, FR-037, FR-040).
// Framework-free like store-core: shared by the browser demo and the Express API.
import {
  getSnapshot, mutateStore, now, todayIST, dateOnly, hasCaseAccess, POLICY_TERM_FIELDS,
  type ActionResult, type AuditCase, type CaregiverGrant, type ChargeCategory, type ClaimTimeline, type DeadlineRule,
  type EvidenceLink, type ExtractedLine, type FeedbackItem, type PolicyTerm, type PolicyTermKey, type PolicyTerms,
} from "./store-core.ts";
import { isoDate } from "../audit.ts";

const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const findCase = (caseId: string) => getSnapshot().cases.find((entry) => entry.id === caseId);
const CLOSED: AuditCase["status"][] = ["Resolved", "Closed — No Action"];
const INSURED: AuditCase["caseType"][] = ["Cashless insurance", "Reimbursement", "Rejected claim"];
const validDay = (value?: string) => !!value && value.length === 10 && !!isoDate(value);

function event(caseId: string, title: string, detail: string, actor: string, type: AuditCase["events"][number]["type"]) {
  return (draft: ReturnType<typeof getSnapshot>) => {
    const item = draft.cases.find((entry) => entry.id === caseId);
    if (!item) return;
    item.lastUpdated = dateOnly(now());
    item.events.unshift({ id: id("EV"), title, detail, actor, timestamp: now(), type });
  };
}
function log(draft: ReturnType<typeof getSnapshot>, title: string, detail: string, actor: string, type: AuditCase["events"][number]["type"]) {
  draft.auditLogs.unshift({ id: id("LOG"), title, detail, actor, timestamp: now(), type });
}

// ───────────────────────── Caregiver access (FR-004) ─────────────────────────

export const CAREGIVER_RELATIONSHIPS = ["Parent", "Spouse / partner", "Child", "Sibling", "Legal guardian", "Other family member", "Other authorised person"] as const;

/** The account owner records a caregiver's authority, its scope (this case only) and its expiry. */
export function grantCaregiverAccess(input: {
  caseId: string; caregiverId: string; caregiverName: string; contactHint?: string; relationship: string;
  expiresAt: string; attestation: boolean; actor: string; actorId?: string;
}): ActionResult & { grantId?: string } {
  const item = findCase(input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (CLOSED.includes(item.status)) return { ok: false, message: "Access cannot be granted on a closed case" };
  if (!input.caregiverId.trim() || !input.caregiverName.trim()) return { ok: false, message: "The caregiver must have a MedAudit account" };
  if (input.caregiverId === item.ownerId || input.caregiverId === input.actorId) return { ok: false, message: "You already have access to this case" };
  if (!(CAREGIVER_RELATIONSHIPS as readonly string[]).includes(input.relationship)) return { ok: false, message: "Choose the caregiver's relationship to the patient" };
  if (!input.attestation) return { ok: false, message: "Confirm that you are the patient, or their guardian or lawful representative, and authorise this access" };
  if (!validDay(input.expiresAt)) return { ok: false, message: "Enter a valid expiry date" };
  const today = todayIST();
  if (input.expiresAt < today) return { ok: false, message: "The expiry date cannot be in the past" };
  const limit = new Date(`${today}T00:00:00Z`); limit.setUTCFullYear(limit.getUTCFullYear() + 1);
  if (input.expiresAt > limit.toISOString().slice(0, 10)) return { ok: false, message: "Access can be granted for at most one year at a time" };
  if ((item.caregivers ?? []).some((grant) => grant.userId === input.caregiverId && !grant.revokedAt && grant.expiresAt >= today)) {
    return { ok: false, message: "This person already has active access to the case. Revoke it first to change the terms." };
  }
  const grant: CaregiverGrant = {
    id: id("CG"), userId: input.caregiverId, name: input.caregiverName.trim(), contactHint: input.contactHint,
    relationship: input.relationship, expiresAt: input.expiresAt, grantedAt: now(), grantedBy: input.actor,
    attestation: "Account owner confirmed they are the patient, or the patient's guardian or lawful representative, and authorised this access.",
  };
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.caregivers = [grant, ...(target.caregivers ?? [])];
    event(item.id, "Caregiver access granted", `${grant.name} (${grant.relationship}) may view and act on this case until ${grant.expiresAt}. They cannot change consent or caregiver access.`, input.actor, "patient")(draft);
    log(draft, "Caregiver access granted", `${item.id}: ${grant.userId} as ${grant.relationship}, expires ${grant.expiresAt}.`, input.actor, "patient");
    draft.notifications.unshift({ id: id("N"), caseId: item.id, title: "Case shared with you", text: `${input.actor} gave you caregiver access to a MedAudit case until ${grant.expiresAt}.`, unread: true, date: dateOnly(now()), recipientId: grant.userId });
  });
  return { ok: true, message: `${grant.name} now has access until ${grant.expiresAt}`, grantId: grant.id };
}

export function revokeCaregiverAccess(input: { caseId: string; grantId: string; actor: string }): ActionResult {
  const item = findCase(input.caseId);
  const grant = item?.caregivers?.find((entry) => entry.id === input.grantId);
  if (!item || !grant) return { ok: false, message: "Caregiver access not found" };
  if (grant.revokedAt) return { ok: true, message: "Access was already revoked" };
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id)?.caregivers?.find((entry) => entry.id === grant.id);
    if (!target) return;
    target.revokedAt = now(); target.revokedBy = input.actor;
    event(item.id, "Caregiver access revoked", `${grant.name}'s access ended immediately.`, input.actor, "patient")(draft);
    log(draft, "Caregiver access revoked", `${item.id}: ${grant.userId}.`, input.actor, "patient");
  });
  return { ok: true, message: `${grant.name}'s access has been revoked` };
}

export { hasCaseAccess };

// ───────────────────────── Feedback and correction (FR-040) ─────────────────────────

export const FEEDBACK_TYPES: FeedbackItem["type"][] = ["Incorrect extraction", "False positive", "Missing evidence", "Inaccurate guidance", "Other"];

export function submitFeedback(input: { caseId: string; type: FeedbackItem["type"]; message: string; lineId?: string; findingId?: string; actor: string }): ActionResult & { feedbackId?: string } {
  const item = findCase(input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (!FEEDBACK_TYPES.includes(input.type)) return { ok: false, message: "Choose what the feedback is about" };
  const message = input.message?.trim() ?? "";
  if (message.length < 10) return { ok: false, message: "Describe the problem in at least a few words" };
  if (message.length > 2000) return { ok: false, message: "Keep the description under 2,000 characters" };
  const snap = getSnapshot();
  if (input.lineId && !snap.lineItems.some((line) => line.id === input.lineId && line.caseId === item.id)) return { ok: false, message: "That bill line is not part of this case" };
  if (input.findingId && !snap.findings.some((finding) => finding.id === input.findingId && finding.caseId === item.id)) return { ok: false, message: "That finding is not part of this case" };
  const entry: FeedbackItem = {
    id: id("FB"), caseId: item.id, type: input.type, message, lineId: input.lineId || undefined, findingId: input.findingId || undefined,
    reportVersion: item.reportApproved ? item.reportVersion : undefined, submittedBy: input.actor, submittedAt: now(), status: "Open",
  };
  mutateStore((draft) => {
    draft.feedback.unshift(entry);
    event(item.id, "Feedback submitted", `${entry.type}${entry.reportVersion ? ` on report v${entry.reportVersion}` : ""}. A reviewer will look at it; production rules are not changed without review.`, input.actor, "patient")(draft);
  });
  return { ok: true, message: "Thank you. A reviewer will look at your feedback.", feedbackId: entry.id };
}

export function reviewFeedback(input: { feedbackId: string; status: "Accepted" | "Not accepted"; note: string; actor: string }): ActionResult {
  const entry = getSnapshot().feedback.find((item) => item.id === input.feedbackId);
  if (!entry) return { ok: false, message: "Feedback not found" };
  if (input.status !== "Accepted" && input.status !== "Not accepted") return { ok: false, message: "Choose accepted or not accepted" };
  if (!input.note?.trim()) return { ok: false, message: "Add a short note explaining the decision" };
  mutateStore((draft) => {
    const target = draft.feedback.find((item) => item.id === entry.id);
    if (!target) return;
    Object.assign(target, { status: input.status, reviewNote: input.note.trim(), reviewedBy: input.actor, reviewedAt: now() });
    event(entry.caseId, `Feedback ${input.status.toLowerCase()}`, input.note.trim(), input.actor, "analyst")(draft);
    log(draft, `Feedback ${input.status.toLowerCase()}`, `${entry.id} (${entry.type}): ${input.note.trim()}`, input.actor, "analyst");
    const owner = draft.cases.find((item) => item.id === entry.caseId)?.ownerId;
    if (owner) draft.notifications.unshift({ id: id("N"), caseId: entry.caseId, title: "Your feedback was reviewed", text: "Open the case to see the reviewer's note.", unread: true, date: dateOnly(now()), recipientId: owner });
  });
  return { ok: true, message: "Feedback decision recorded" };
}

// ───────────────────────── Policy terms and claim decision (FR-020, FR-022) ─────────────────────────

export function savePolicyTerms(input: {
  caseId: string; terms: Partial<Record<PolicyTermKey, PolicyTerm>>; claimNumber?: string;
  denial?: { statedReason: string; mappedClause?: string; page?: number; evidenceNeeded?: string };
  actor: string; role?: "patient" | "staff";
}): ActionResult {
  const item = findCase(input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (!INSURED.includes(item.caseType)) return { ok: false, message: "This case has no insurance claim" };
  if (CLOSED.includes(item.status)) return { ok: false, message: "A closed case cannot be edited" };
  const keys = new Set<string>(POLICY_TERM_FIELDS.map(([key]) => key));
  const terms: Partial<Record<PolicyTermKey, PolicyTerm>> = {};
  for (const [key, term] of Object.entries(input.terms ?? {})) {
    if (!keys.has(key)) return { ok: false, message: "Unknown policy field" };
    const value = term?.value?.trim();
    if (!value) continue;
    if (value.length > 500) return { ok: false, message: "Keep each policy entry under 500 characters" };
    if (term.page !== undefined && (!Number.isInteger(term.page) || term.page < 1)) return { ok: false, message: "Page numbers must be positive whole numbers" };
    terms[key as PolicyTermKey] = { value, page: term.page, clause: term.clause?.trim() || undefined };
  }
  const denial = input.denial?.statedReason?.trim() ? {
    statedReason: input.denial.statedReason.trim(), mappedClause: input.denial.mappedClause?.trim() || undefined,
    page: input.denial.page, evidenceNeeded: input.denial.evidenceNeeded?.trim() || undefined,
  } : undefined;
  if (denial?.page !== undefined && (!Number.isInteger(denial.page) || denial.page < 1)) return { ok: false, message: "Page numbers must be positive whole numbers" };
  if (!Object.keys(terms).length && !denial && !input.claimNumber?.trim()) return { ok: false, message: "Enter at least one policy term, the claim number or the insurer's stated reason" };
  const staff = input.role === "staff";
  const record: PolicyTerms = {
    terms, claimNumber: input.claimNumber?.trim() || undefined, denial, enteredBy: input.actor, enteredAt: now(),
    ...(staff ? { verifiedBy: input.actor, verifiedAt: now() } : {}),
  };
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.policyTerms = record;
    event(item.id, staff ? "Policy terms recorded by reviewer" : "Policy terms entered", staff
      ? "A reviewer recorded the policy terms and claim decision with page and clause references."
      : "The patient entered policy terms from their documents. They are unverified until a reviewer checks them against the policy.", input.actor, staff ? "analyst" : "patient")(draft);
  });
  return { ok: true, message: staff ? "Policy terms saved as reviewer-verified" : "Policy terms saved. A reviewer will check them against your policy." };
}

// ───────────────────────── Claim timeline (FR-025) ─────────────────────────

export function saveClaimTimeline(input: { caseId: string; timeline: Omit<ClaimTimeline, "updatedAt" | "updatedBy">; actor: string }): ActionResult {
  const item = findCase(input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (!INSURED.includes(item.caseType)) return { ok: false, message: "Claim dates apply only to insurance cases" };
  const t = input.timeline ?? {};
  const today = todayIST();
  for (const [label, value] of [["Claim decision", t.claimDecisionAt], ["Grievance", t.grievanceSubmittedAt], ["Insurer reply", t.insurerReplyAt]] as const) {
    if (value && !validDay(value)) return { ok: false, message: `${label} date is not a valid date` };
    if (value && value > today) return { ok: false, message: `${label} date cannot be in the future` };
  }
  if (t.insurerReplyAt && !t.grievanceSubmittedAt) return { ok: false, message: "Enter the date the grievance was sent before the insurer's reply" };
  if (t.insurerReplyAt && t.grievanceSubmittedAt && t.insurerReplyAt < t.grievanceSubmittedAt) return { ok: false, message: "The insurer's reply cannot be before the grievance was sent" };
  const timeline: ClaimTimeline = {
    claimDecisionAt: t.claimDecisionAt || undefined, grievanceSubmittedAt: t.grievanceSubmittedAt || undefined,
    insurerReplyAt: t.insurerReplyAt || undefined, replySatisfactory: t.insurerReplyAt ? !!t.replySatisfactory : undefined,
    pendingElsewhere: !!t.pendingElsewhere, updatedAt: now(), updatedBy: input.actor,
  };
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.claimTimeline = timeline;
    event(item.id, "Claim dates updated", "Dates were entered for deadline reminders. Calculated dates are guidance, not legal advice.", input.actor, "patient")(draft);
  });
  return { ok: true, message: "Claim dates saved" };
}

// ───────────────────────── Deadline and escalation rules (FR-025: no code release) ─────────────────────────

export function updateDeadlineRule(input: { ruleId: string; value: number; source: string; sourceVersion: string; lastVerified: string; active: boolean; actor: string }): ActionResult {
  const rule = getSnapshot().deadlineRules.find((entry) => entry.id === input.ruleId);
  if (!rule) return { ok: false, message: "Rule not found" };
  const max = rule.key === "ombudsman-amount-limit" ? 1e9 : 3650;
  if (!Number.isFinite(input.value) || input.value <= 0 || input.value > max || !Number.isInteger(input.value)) return { ok: false, message: rule.key === "ombudsman-amount-limit" ? "Enter a whole-rupee amount" : "Enter a whole number of days (1–3650)" };
  if (!input.source?.trim() || !input.sourceVersion?.trim()) return { ok: false, message: "A source and source version are required" };
  if (!validDay(input.lastVerified) || input.lastVerified > todayIST()) return { ok: false, message: "Enter the date the source was last checked (not in the future)" };
  const next: DeadlineRule = { ...rule, value: input.value, source: input.source.trim(), sourceVersion: input.sourceVersion.trim(), lastVerified: input.lastVerified, active: !!input.active, updatedBy: input.actor, updatedAt: now() };
  mutateStore((draft) => {
    draft.deadlineRules = draft.deadlineRules.map((entry) => entry.id === rule.id ? next : entry);
    log(draft, "Deadline rule updated", `${rule.label}: ${rule.value} → ${next.value}; ${next.active ? "active" : "disabled"}; source ${next.source} (${next.sourceVersion}), checked ${next.lastVerified}.`, input.actor, "analyst");
  });
  return { ok: true, message: "Rule updated. It applies immediately to every case." };
}

// ───────────────────────── Extraction (FR-007, FR-008) ─────────────────────────

export const CHARGE_CATEGORIES: ChargeCategory[] = [
  "Laboratory tests", "Radiology / imaging", "Medicines", "Consumables", "Surgery", "ICU charges", "Room charges",
  "Doctor visits", "Physiotherapy", "Blood transfusion", "Implants / devices", "Packages", "Other",
];
/** Rows below this confidence (0–1) must be confirmed by the patient before any check relies on them. */
export const EXTRACTION_CONFIDENCE_THRESHOLD = 0.9;

export interface ExtractedRowInput {
  description: string; quantity: number; unitRate: number; amount: number;
  page?: number; confidence?: number; category?: string; code?: string; serviceDate?: string; documentId?: string;
  /** Printed medicine formulation (FR-014); only complete identities are kept. */
  medicine?: { ingredient: string; strength: string; dosageForm: string; packSize?: string; brand?: string };
  /** Row position on its page, [ymin, xmin, ymax, xmax] on a 0–1000 scale (FR-007). */
  box?: [number, number, number, number];
}

/**
 * Records bill lines read from the uploaded itemized bill, either by the automated extraction service (source "ai")
 * or typed by an analyst from the document (source "analyst"). Nothing is invented: every row carries its source
 * document and page; uncertain rows go to the patient's confirmation screen.
 */
export function applyExtraction(input: {
  caseId: string; source: "ai" | "analyst"; model?: string; actor: string; rows: ExtractedRowInput[];
  header?: { invoiceNumber?: string; invoiceDate?: string; billTotal?: number; pageCount?: number; documentId?: string };
  warnings?: string[];
}): ActionResult & { lineCount?: number } {
  const item = findCase(input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (item.status !== "Documents Received") return { ok: false, message: "Bill lines can only be recorded after intake has accepted the documents and before patient confirmation" };
  const snap = getSnapshot();
  if (snap.lineItems.some((line) => line.caseId === item.id)) return { ok: false, message: "Bill lines are already recorded for this case" };
  const bills = snap.documents.filter((document) => document.caseId === item.id && document.evidenceType?.trim().toLowerCase() === "itemized bill");
  if (!bills.length) return { ok: false, message: "An itemized bill is required before extraction can begin" };
  if (!Array.isArray(input.rows) || !input.rows.length) return { ok: false, message: "No bill lines were found. Enter the lines by hand or ask the patient for a clearer copy." };
  if (input.rows.length > 500) return { ok: false, message: "Too many lines in one bill (maximum 500)" };
  const lines: ExtractedLine[] = [];
  const links: EvidenceLink[] = [];
  const timestamp = now();
  for (const [index, row] of input.rows.entries()) {
    const description = String(row.description ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!description) return { ok: false, message: `Line ${index + 1} has no description` };
    const numbers = [row.quantity, row.unitRate, row.amount];
    if (numbers.some((value) => typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1e9)) return { ok: false, message: `Line ${index + 1} (${description}) has an invalid quantity, rate or amount` };
    const document = bills.find((bill) => bill.id === row.documentId) ?? bills[0];
    const page = Number.isInteger(row.page) && (row.page as number) > 0 ? row.page as number : undefined;
    const confidence = input.source === "analyst" ? 1 : Math.min(1, Math.max(0, Number(row.confidence ?? 0)));
    const category = CHARGE_CATEGORIES.find((entry) => entry.toLowerCase() === String(row.category ?? "").trim().toLowerCase());
    const serviceDate = row.serviceDate && isoDate(row.serviceDate) ? row.serviceDate.slice(0, 10) : undefined;
    // Uncertain, unpaged or uncategorised AI rows need the patient's confirmation (FR-008).
    const needsConfirmation = input.source === "ai" && (confidence < EXTRACTION_CONFIDENCE_THRESHOLD || !page || !category);
    const lineId = id("LINE");
    const linkId = id("LINK");
    lines.push({
      id: lineId, caseId: item.id, description, originalDescription: description, category: category ?? "Uncategorised",
      chargeCategory: category ?? "Other", quantity: round(row.quantity, 6), unit: round(row.unitRate, 2), total: round(row.amount, 2),
      confidence: Math.round(confidence * 100), status: needsConfirmation ? "Needs confirmation" : "Verified", sourcePage: page ?? 0,
      originalQuantity: round(row.quantity, 6), invoiceId: document.id, billVersion: 1, provider: item.hospital,
      originalExtractedText: input.source === "ai"
        ? `Read automatically from ${document.name}${page ? `, page ${page}` : ""} (${input.model ?? "extraction model"}, confidence ${Math.round(confidence * 100)}%).`
        : `Entered by ${input.actor} from ${document.name}${page ? `, page ${page}` : ""}.`,
      billingCode: row.code?.trim() || undefined, serviceDateTime: serviceDate,
      ...(category === "Medicines" ? { medicineBillingBasis: "unknown" as const } : {}),
      ...(row.medicine?.ingredient && row.medicine.strength && row.medicine.dosageForm && (category === "Medicines" || category === "Implants / devices")
        ? { medicine: { ingredient: clip(row.medicine.ingredient), strength: clip(row.medicine.strength), dosageForm: clip(row.medicine.dosageForm), packSize: row.medicine.packSize ? clip(row.medicine.packSize) : undefined, brand: row.medicine.brand ? clip(row.medicine.brand) : undefined } } : {}),
      ...(validBox(row.box) ? { sourceRegion: row.box } : {}),
    });
    if (page) {
      links.push({
        id: linkId, caseId: item.id, lineId, documentId: document.id, relationship: "supporting", evidenceType: "Itemized bill",
        pageNumber: page, extractedFields: { quantity: round(row.quantity, 6), unitRate: round(row.unitRate, 2), amount: round(row.amount, 2) },
        quantityUnit: "as billed", matchReason: input.source === "ai" ? "Row located on the itemized bill by automated extraction." : "Row entered by an analyst from the itemized bill.",
        // Audit checks cannot run until every uncertain row is confirmed or marked unknown (runCaseAudit gate), so the page link is safe to accept.
        confidence, reviewStatus: "accepted", createdAt: timestamp, createdBy: input.actor,
      });
    }
  }
  const pending = lines.filter((line) => line.status === "Needs confirmation").length;
  const sourceLabel = input.source === "ai" ? `Automated extraction (${input.model ?? "model"})` : `Analyst entry by ${input.actor}`;
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    draft.lineItems = [...lines, ...draft.lineItems];
    draft.evidenceLinks = [...links, ...draft.evidenceLinks];
    draft.documents = draft.documents.map((document) => document.caseId === item.id && bills.some((bill) => bill.id === document.id) ? {
      ...document, status: "Needs confirmation",
      ...(input.header?.pageCount && (!input.header.documentId || input.header.documentId === document.id) ? { pageCount: input.header.pageCount } : {}),
      confidence: input.source === "ai" ? Math.round(lines.reduce((sum, line) => sum + line.confidence, 0) / lines.length) : document.confidence,
    } : document);
    target.status = "Needs User Confirmation";
    target.nextAction = pending ? `Confirm ${pending} uncertain bill line${pending === 1 ? "" : "s"}` : "Check the extracted bill lines and confirm";
    target.lastUpdated = dateOnly(timestamp);
    const headerNote = [
      input.header?.invoiceNumber ? `invoice ${input.header.invoiceNumber}` : "",
      input.header?.invoiceDate ? `dated ${input.header.invoiceDate}` : "",
      input.header?.billTotal !== undefined ? `printed total ₹${input.header.billTotal}` : "",
    ].filter(Boolean).join(", ");
    target.events.unshift({ id: id("EV"), title: input.source === "ai" ? "Bill lines extracted" : "Bill lines entered by analyst", detail: `${sourceLabel}: ${lines.length} line(s)${headerNote ? ` (${headerNote})` : ""}; ${pending} need your confirmation. The original file is unchanged.${input.warnings?.length ? ` Notes: ${input.warnings.slice(0, 3).join("; ")}` : ""}`, actor: input.source === "ai" ? "Document service" : input.actor, timestamp, type: input.source === "ai" ? "system" : "analyst" });
    draft.notifications.unshift({ id: id("N"), caseId: item.id, title: "Review your bill lines", text: "The lines from your bill are ready. Check them against your original bill and confirm.", unread: true, date: dateOnly(timestamp), recipientId: target.ownerId });
    draft.auditLogs.unshift({ id: id("LOG"), title: "Bill lines recorded", detail: `${item.id}: ${sourceLabel}, ${lines.length} line(s), ${pending} pending confirmation.`, actor: input.actor, timestamp, type: input.source === "ai" ? "system" : "analyst" });
  });
  return { ok: true, message: `${lines.length} bill line(s) recorded; ${pending} need the patient's confirmation`, lineCount: lines.length };
}

/** Stores the outcome of an automated step so staff can see what happened and retry. Server-only. */
export function recordAutomationResult(input: { caseId: string; kind: "extraction" | "supportingRead"; ok: boolean; message: string; linked?: number; pending?: number; model?: string }): ActionResult {
  if (!findCase(input.caseId)) return { ok: false, message: "Case not found" };
  const timestamp = now();
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === input.caseId);
    if (!target) return;
    target.automation = { ...target.automation, [input.kind]: { ok: input.ok, message: input.message.slice(0, 600), at: timestamp, linked: input.linked, pending: input.pending, model: input.model } };
    if (!input.ok) {
      const title = input.kind === "extraction" ? "Automated bill reading failed" : "Automated reading of supporting records failed";
      target.events.unshift({ id: id("EV"), title, detail: input.message.slice(0, 600), actor: "Document service", timestamp, type: "system" });
      if (input.kind === "extraction") target.nextAction = "Retry reading the bill, or enter the lines by hand";
    } else if (input.kind === "supportingRead") {
      target.events.unshift({ id: id("EV"), title: "Supporting records read automatically", detail: input.message.slice(0, 600), actor: "Document service", timestamp, type: "system" });
    }
  });
  return { ok: true, message: "Automation result recorded" };
}

/** Logs a sensitive access (file view/download, evidence-pack export) to the audit log (FR-037, NFR-10). Server-only. */
export function recordAccessEvent(input: { caseId?: string; action: string; detail: string; actor: string }): ActionResult {
  mutateStore((draft) => { log(draft, input.action, `${input.caseId ? `${input.caseId}: ` : ""}${input.detail}`, input.actor, "manager"); });
  return { ok: true, message: "Access logged" };
}

function round(value: number, places: number) { const f = 10 ** places; return Math.round(value * f) / f; }

const clip = (value: string) => String(value).replace(/\s+/g, " ").trim().slice(0, 120);
function validBox(box: unknown): box is [number, number, number, number] {
  return Array.isArray(box) && box.length === 4 && box.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000) && box[2] > box[0] && box[3] > box[1];
}
