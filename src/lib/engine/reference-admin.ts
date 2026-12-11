// Reference-data governance and line mapping (PRD FR-014, FR-015, FR-038, §8.2–§8.4).
// Framework-free; shared by the browser demo and the Express API.
import { getSnapshot, mutateStore, now, dateOnly, todayIST, type ActionResult, type AuditCase, type ExtractedLine } from "./store-core.ts";
import type { MedicineIdentity, ReferenceDataset, ReferenceKind, SchemeContext } from "./prd-types.ts";
import { REFERENCE_KIND_LABELS } from "./prd-types.ts";
import { referenceLookup } from "./reference-lookup.ts";
import { isoDate } from "../audit.ts";

const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const validDay = (value?: string) => !!value && value.length === 10 && !!isoDate(value);
const EDITABLE: AuditCase["status"][] = ["Under Automated Review", "Expert Review", "More Information Required"];
const KINDS = Object.keys(REFERENCE_KIND_LABELS) as ReferenceKind[];

function log(draft: ReturnType<typeof getSnapshot>, title: string, detail: string, actor: string) {
  draft.auditLogs.unshift({ id: id("LOG"), title, detail, actor, timestamp: now(), type: "manager" });
}

export function createReferenceDataset(input: {
  kind: ReferenceKind; name: string; owner: string; sourceUrl?: string; sourceDocumentRef?: string; verifiedOn: string;
  states: string[]; cities?: string[]; hospital?: string; conditions: string; effectiveFrom: string; effectiveTo?: string;
  publishedOn?: string; version: string; supersedes?: string; nextReviewDate?: string; actor: string;
}): ActionResult & { datasetId?: string } {
  if (!KINDS.includes(input.kind)) return { ok: false, message: "Choose the type of reference source" };
  if (!input.name?.trim() || !input.owner?.trim() || !input.version?.trim()) return { ok: false, message: "Name, owner and version are required" };
  if (!input.sourceUrl?.trim() && !input.sourceDocumentRef?.trim()) return { ok: false, message: "Give the official URL or the notification / circular number" };
  if (input.sourceUrl && !/^https:\/\//i.test(input.sourceUrl.trim())) return { ok: false, message: "The source URL must start with https://" };
  if (!validDay(input.verifiedOn) || input.verifiedOn > todayIST()) return { ok: false, message: "Enter the date the source was checked (not in the future)" };
  if (!validDay(input.effectiveFrom)) return { ok: false, message: "Enter the effective-from date" };
  if (input.effectiveTo && (!validDay(input.effectiveTo) || input.effectiveTo < input.effectiveFrom)) return { ok: false, message: "The effective-to date must be after the effective-from date" };
  const states = (input.states ?? []).map((state) => state.trim()).filter(Boolean);
  if (!states.length) return { ok: false, message: "Choose the states / UTs the source applies to (or All India)" };
  if (input.kind === "hospital-tariff" && !input.hospital?.trim()) return { ok: false, message: "A hospital tariff must name its hospital" };
  if (!input.conditions?.trim() || input.conditions.trim().length < 15) return { ok: false, message: "Describe when the source applies (beneficiaries, empanelment, packages…)" };
  if (input.supersedes && !getSnapshot().referenceDatasets.some((dataset) => dataset.id === input.supersedes)) return { ok: false, message: "The dataset being replaced was not found" };
  const timestamp = now();
  const dataset: ReferenceDataset = {
    id: id("REF"), kind: input.kind, name: input.name.trim(), owner: input.owner.trim(), sourceUrl: input.sourceUrl?.trim() || undefined,
    sourceDocumentRef: input.sourceDocumentRef?.trim() || undefined, verifiedOn: input.verifiedOn, states,
    cities: input.cities?.map((city) => city.trim()).filter(Boolean), hospital: input.hospital?.trim() || undefined,
    conditions: input.conditions.trim(), effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo || undefined,
    publishedOn: input.publishedOn || undefined, version: input.version.trim(), supersedes: input.supersedes || undefined,
    status: "draft", draftedBy: input.actor, draftedAt: timestamp, nextReviewDate: input.nextReviewDate || undefined,
    entryCount: 0, entriesRevision: 0, changeLog: [{ at: timestamp, by: input.actor, change: "Draft created" }],
  };
  mutateStore((draft) => {
    draft.referenceDatasets.unshift(dataset);
    log(draft, "Reference dataset drafted", `${dataset.id}: ${REFERENCE_KIND_LABELS[dataset.kind]} “${dataset.name}” v${dataset.version}.`, input.actor);
  });
  return { ok: true, message: "Dataset saved as a draft. Import its entries, then ask a second reviewer to approve it.", datasetId: dataset.id };
}

/**
 * Records that entries were imported for a draft dataset. The entries themselves are written to the reference store
 * (server: MongoDB; demo: browser memory) by the caller before this runs. Approved datasets are immutable: publish a
 * new version that supersedes them instead.
 */
export function recordReferenceImport(input: { datasetId: string; count: number; checksum: string; actor: string; problems?: number }): ActionResult {
  const dataset = getSnapshot().referenceDatasets.find((item) => item.id === input.datasetId);
  if (!dataset) return { ok: false, message: "Dataset not found" };
  if (dataset.status !== "draft") return { ok: false, message: "Only a draft dataset can be changed. Create a new version to replace an approved one." };
  if (!Number.isInteger(input.count) || input.count < 1) return { ok: false, message: "No valid entries were imported" };
  mutateStore((draft) => {
    const target = draft.referenceDatasets.find((item) => item.id === dataset.id);
    if (!target) return;
    target.entryCount = input.count; target.entriesRevision += 1; target.entriesChecksum = input.checksum;
    target.importedBy = input.actor; target.importedAt = now();
    target.changeLog.unshift({ at: now(), by: input.actor, change: `Imported ${input.count} entries (checksum ${input.checksum.slice(0, 12)})${input.problems ? `; ${input.problems} row(s) rejected` : ""}` });
    log(draft, "Reference entries imported", `${dataset.id}: ${input.count} entries, revision ${target.entriesRevision}.`, input.actor);
  });
  return { ok: true, message: `${input.count} entries imported. A second reviewer must approve the dataset before audits use it.` };
}

export function reviewReferenceDataset(input: { datasetId: string; decision: "approve" | "reject"; note: string; actor: string }): ActionResult {
  const dataset = getSnapshot().referenceDatasets.find((item) => item.id === input.datasetId);
  if (!dataset) return { ok: false, message: "Dataset not found" };
  if (dataset.status !== "draft") return { ok: false, message: "Only draft datasets can be reviewed" };
  if (!input.note?.trim()) return { ok: false, message: "Add a review note (what you checked against the source)" };
  if (input.decision === "approve") {
    if ([dataset.draftedBy, dataset.importedBy].includes(input.actor)) return { ok: false, message: "A different person must approve the dataset (maker–checker)" };
    if (!dataset.entryCount) return { ok: false, message: "Import the entries before approving" };
    if (!dataset.nextReviewDate) return { ok: false, message: "Set a next review date before approving" };
  }
  mutateStore((draft) => {
    const target = draft.referenceDatasets.find((item) => item.id === dataset.id);
    if (!target) return;
    if (input.decision === "approve") {
      Object.assign(target, { status: "approved", reviewedBy: input.actor, reviewedAt: now(), reviewNote: input.note.trim() });
      target.changeLog.unshift({ at: now(), by: input.actor, change: `Approved: ${input.note.trim()}` });
      const replaced = target.supersedes ? draft.referenceDatasets.find((item) => item.id === target.supersedes && item.status === "approved") : undefined;
      if (replaced) {
        Object.assign(replaced, { status: "retired", retiredBy: input.actor, retiredAt: now(), retiredReason: `Superseded by ${target.id} (v${target.version})` });
        replaced.changeLog.unshift({ at: now(), by: input.actor, change: `Retired: superseded by ${target.id}` });
      }
      log(draft, "Reference dataset approved", `${target.id} v${target.version} (${target.entryCount} entries).${replaced ? ` ${replaced.id} retired.` : ""} ${input.note.trim()}`, input.actor);
    } else {
      target.changeLog.unshift({ at: now(), by: input.actor, change: `Returned for correction: ${input.note.trim()}` });
      log(draft, "Reference dataset returned", `${target.id}: ${input.note.trim()}`, input.actor);
    }
  });
  return { ok: true, message: input.decision === "approve" ? "Dataset approved. New audit runs use it from now on." : "Dataset returned to its author" };
}

/** Immediate disable (PRD §15.1): a retired dataset is never used by a new audit run. */
export function retireReferenceDataset(input: { datasetId: string; reason: string; actor: string }): ActionResult {
  const dataset = getSnapshot().referenceDatasets.find((item) => item.id === input.datasetId);
  if (!dataset) return { ok: false, message: "Dataset not found" };
  if (dataset.status === "retired") return { ok: true, message: "Already retired" };
  if (!input.reason?.trim()) return { ok: false, message: "Say why the dataset is being retired" };
  mutateStore((draft) => {
    const target = draft.referenceDatasets.find((item) => item.id === dataset.id);
    if (!target) return;
    Object.assign(target, { status: "retired", retiredBy: input.actor, retiredAt: now(), retiredReason: input.reason.trim() });
    target.changeLog.unshift({ at: now(), by: input.actor, change: `Retired: ${input.reason.trim()}` });
    // Lines mapped to it lose the mapping, so no open case keeps relying on it.
    for (const line of draft.lineItems) if (line.referenceMatch?.datasetId === dataset.id) delete line.referenceMatch;
    log(draft, "Reference dataset retired", `${dataset.id}: ${input.reason.trim()}`, input.actor);
  });
  return { ok: true, message: "Dataset retired. It is no longer used by any new audit run." };
}

function editableLine(caseId: string, lineId: string): { item?: AuditCase; line?: ExtractedLine; error?: string } {
  const snap = getSnapshot();
  const item = snap.cases.find((entry) => entry.id === caseId);
  if (!item) return { error: "Case not found" };
  if (!EDITABLE.includes(item.status)) return { error: "Bill lines can be mapped only while the case is under review" };
  const line = snap.lineItems.find((entry) => entry.id === lineId && entry.caseId === caseId);
  if (!line) return { error: "Bill line not found" };
  return { item, line };
}

/** A reviewer maps a bill line to one exact reference entry (never by fuzzy name). */
export function setLineReferenceMatch(input: { caseId: string; lineId: string; datasetId: string; key: string; unitsPerBilledUnit: number; variant?: string; note?: string; actor: string }): ActionResult {
  const { line, error } = editableLine(input.caseId, input.lineId);
  if (error || !line) return { ok: false, message: error ?? "Bill line not found" };
  const dataset = getSnapshot().referenceDatasets.find((item) => item.id === input.datasetId);
  if (!dataset || dataset.status !== "approved") return { ok: false, message: "Choose an approved dataset" };
  const entry = referenceLookup().get(dataset.id, input.key);
  if (!entry) return { ok: false, message: "That entry is not in the dataset" };
  if (!Number.isFinite(input.unitsPerBilledUnit) || input.unitsPerBilledUnit <= 0 || input.unitsPerBilledUnit > 10_000) return { ok: false, message: "Enter how many reference units one billed unit contains (for example 10 for a strip of 10 tablets)" };
  if (input.variant && !entry.rates?.[input.variant]) return { ok: false, message: "That rate variant is not listed for the entry" };
  mutateStore((draft) => {
    const target = draft.lineItems.find((item) => item.id === line.id);
    const item = draft.cases.find((entry2) => entry2.id === input.caseId);
    if (!target || !item) return;
    target.referenceMatch = { datasetId: dataset.id, key: entry.key, unitsPerBilledUnit: input.unitsPerBilledUnit, variant: input.variant || undefined, matchedBy: input.actor, matchedAt: now(), method: "reviewer", note: input.note?.trim() || undefined };
    target.auditOutcome = undefined; target.auditRationale = undefined; target.amountAtIssue = undefined;
    item.events.unshift({ id: id("EV"), title: "Bill line mapped to a reference", detail: `${line.description} → ${entry.name} (${dataset.name}, v${dataset.version}); ${input.unitsPerBilledUnit} ${entry.unit.replace(/^per /, "")}(s) per billed unit. Re-run the checks to apply it.`, actor: input.actor, timestamp: now(), type: "analyst" });
    item.lastUpdated = dateOnly(now());
  });
  return { ok: true, message: "Mapping saved. Run the automated checks again to apply it." };
}

export function clearLineReferenceMatch(input: { caseId: string; lineId: string; actor: string }): ActionResult {
  const { line, error } = editableLine(input.caseId, input.lineId);
  if (error || !line) return { ok: false, message: error ?? "Bill line not found" };
  if (!line.referenceMatch) return { ok: true, message: "No mapping to remove" };
  mutateStore((draft) => {
    const target = draft.lineItems.find((item) => item.id === line.id);
    if (target) delete target.referenceMatch;
    draft.cases.find((item) => item.id === input.caseId)?.events.unshift({ id: id("EV"), title: "Reference mapping removed", detail: line.description, actor: input.actor, timestamp: now(), type: "analyst" });
  });
  return { ok: true, message: "Mapping removed" };
}

/** A reviewer records (or corrects) the exact medicine formulation for a line, from the bill or pharmacy record. */
export function setLineMedicine(input: { caseId: string; lineId: string; medicine: MedicineIdentity; actor: string }): ActionResult {
  const { line, error } = editableLine(input.caseId, input.lineId);
  if (error || !line) return { ok: false, message: error ?? "Bill line not found" };
  if (line.chargeCategory !== "Medicines" && line.chargeCategory !== "Implants / devices") return { ok: false, message: "Only medicine and device lines carry a formulation" };
  const m = input.medicine ?? ({} as MedicineIdentity);
  const clean = (value?: string) => (value ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const medicine: MedicineIdentity = { ingredient: clean(m.ingredient), strength: clean(m.strength), dosageForm: clean(m.dosageForm), packSize: clean(m.packSize) || undefined, brand: clean(m.brand) || undefined };
  if (!medicine.ingredient || !medicine.strength || !medicine.dosageForm) return { ok: false, message: "Ingredient, strength and dosage form are all required" };
  mutateStore((draft) => {
    const target = draft.lineItems.find((item) => item.id === line.id);
    if (!target) return;
    target.medicine = medicine;
    if (target.referenceMatch?.method === "exact key") delete target.referenceMatch;
    draft.cases.find((item) => item.id === input.caseId)?.events.unshift({ id: id("EV"), title: "Medicine formulation recorded", detail: `${line.description}: ${medicine.ingredient} ${medicine.strength} ${medicine.dosageForm}${medicine.packSize ? `, pack ${medicine.packSize}` : ""}.`, actor: input.actor, timestamp: now(), type: "analyst" });
  });
  return { ok: true, message: "Formulation saved" };
}

/**
 * Scheme context (FR-015). Patients declare membership; staff verify membership and the hospital's empanelment and
 * accreditation. A staff save marks the context verified; a later patient change clears that verification.
 */
export function saveSchemeContext(input: { caseId: string; context: Partial<SchemeContext>; actor: string; role?: "patient" | "staff" }): ActionResult {
  const item = getSnapshot().cases.find((entry) => entry.id === input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (["Resolved", "Closed — No Action"].includes(item.status)) return { ok: false, message: "A closed case cannot be edited" };
  const c = input.context ?? {};
  const staff = input.role === "staff";
  const bool = (value: unknown) => (typeof value === "boolean" ? value : undefined);
  const previous = item.schemeContext ?? {};
  const declared = {
    cghsBeneficiary: bool(c.cghsBeneficiary) ?? previous.cghsBeneficiary,
    pmjayBeneficiary: bool(c.pmjayBeneficiary) ?? previous.pmjayBeneficiary,
    stateSchemeBeneficiary: bool(c.stateSchemeBeneficiary) ?? previous.stateSchemeBeneficiary,
    stateSchemeName: (c.stateSchemeName ?? previous.stateSchemeName)?.trim().slice(0, 120) || undefined,
  };
  let next: SchemeContext;
  if (staff) {
    if (c.accreditation && !["NABH", "non-NABH"].includes(c.accreditation)) return { ok: false, message: "Accreditation must be NABH or non-NABH" };
    if (!c.verificationNote?.trim()) return { ok: false, message: "Say what you checked (card, letter, empanelment list) in the verification note" };
    next = {
      ...previous, ...declared,
      cghsEmpanelled: bool(c.cghsEmpanelled) ?? previous.cghsEmpanelled, pmjayEmpanelled: bool(c.pmjayEmpanelled) ?? previous.pmjayEmpanelled,
      stateSchemeEmpanelled: bool(c.stateSchemeEmpanelled) ?? previous.stateSchemeEmpanelled,
      accreditation: c.accreditation ?? previous.accreditation, cityTier: c.cityTier?.trim() || previous.cityTier,
      beneficiaryVerified: bool(c.beneficiaryVerified) ?? false, verifiedBy: input.actor, verifiedAt: now(), verificationNote: c.verificationNote.trim().slice(0, 500),
    };
  } else {
    next = { ...previous, ...declared, declaredBy: input.actor, declaredAt: now(), beneficiaryVerified: false, verifiedBy: undefined, verifiedAt: undefined };
  }
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.schemeContext = next;
    target.events.unshift({ id: id("EV"), title: staff ? "Scheme details verified" : "Scheme membership declared", detail: staff ? `Reviewer recorded membership verified: ${next.beneficiaryVerified ? "yes" : "no"}; empanelment CGHS ${fmt(next.cghsEmpanelled)}, PM-JAY ${fmt(next.pmjayEmpanelled)}${next.accreditation ? `; ${next.accreditation}` : ""}.` : "The patient declared scheme membership. Scheme rates are not applied until a reviewer verifies it.", actor: input.actor, timestamp: now(), type: staff ? "analyst" : "patient" });
    target.lastUpdated = dateOnly(now());
  });
  return { ok: true, message: staff ? "Scheme details saved as verified" : "Saved. A reviewer will verify your scheme membership." };
}
const fmt = (value?: boolean) => (value === undefined ? "not checked" : value ? "yes" : "no");
