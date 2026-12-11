import type {
  AuditCheck,
  AuditCheckType,
  AuditOutcome,
  AuditCase,
  AuditDocument,
  BillVersion,
  EvidenceLink,
  EvidencePolicy,
  EvidenceRequest,
  ExtractedLine,
  PackageRule,
  RateRule,
} from "./engine/store-core";
import type { ReferenceDataset } from "./engine/prd-types";
import { medicineKey, normalizeCode, type ReferenceEntry, type ReferenceLookup } from "./engine/reference-lookup.ts";

export interface AuditedLineResult {
  lineId: string;
  outcome: AuditOutcome;
  amountAtIssue?: number;
  rationale: string;
  checks: AuditCheck[];
}

export interface AuditInput {
  item: AuditCase;
  lines: ExtractedLine[];
  documents: AuditDocument[];
  evidenceLinks: EvidenceLink[];
  evidenceRequests: EvidenceRequest[];
  policies: EvidencePolicy[];
  rateRules: RateRule[];
  packageRules: PackageRule[];
  /** Reference datasets (metadata); entries are read through `reference`. Optional so older callers keep working. */
  referenceDatasets?: ReferenceDataset[];
  reference?: ReferenceLookup;
  executedAt: string;
  /** Absolute rupee tolerance for arithmetic/price comparisons. Defaults to AUDIT_TOLERANCE_RUPEES. */
  toleranceRupees?: number;
}

/** Documented default rounding tolerance (₹) for arithmetic and price comparisons (FR-011). Override via AuditInput.toleranceRupees. */
export const AUDIT_TOLERANCE_RUPEES = 0.5;

const relevantIdentifierFields = [
  "accessionId", "specimenId", "transactionId", "procedureId", "serviceId", "studyId",
] as const;

const performedEventTypes = new Set([
  "administered", "performed", "occupied", "transferred", "discharged",
]);

function normalize(value: string) {
  return value.trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function asString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

const toCents = (value: number) => Math.round(value * 100);
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
function tolerance(input: AuditInput) { return input.toleranceRupees ?? AUDIT_TOLERANCE_RUPEES; }
function sameName(a?: string, b?: string) { return normalize(a ?? "") === normalize(b ?? ""); }
/** Returns YYYY-MM-DD only for a real calendar date in ISO format; otherwise undefined. */
export function isoDate(value?: string) {
  const match = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec((value ?? "").trim());
  if (!match) return undefined;
  const parsed = new Date(`${match[1]}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== match[1] ? undefined : match[1];
}
function unitKey(value?: string) { return normalize(value ?? "").replace(/^per /, "").replace(/s$/, ""); }

function parseISOInstant(value:string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return Number.NaN;
  return Date.parse(value);
}

function check(
  input: AuditInput,
  line: ExtractedLine,
  type: AuditCheckType,
  status: AuditCheck["status"],
  outcome: AuditOutcome,
  rationale: string,
  values: AuditCheck["inputs"] = {},
  evidenceLinkIds: string[] = [],
  amountAtIssue?: number,
  confidence = 0.5,
): AuditCheck {
  return {
    id: `${input.item.id}:${line.id}:${type}`,
    runId: input.executedAt,
    caseId: input.item.id,
    lineId: line.id,
    type,
    ruleId: `MEDAUDIT-${normalize(type).replaceAll(" ", "-").toUpperCase()}`,
    ruleVersion: "1.0",
    status,
    outcome,
    inputs: values,
    rationale,
    amountAtIssue,
    evidenceLinkIds,
    executedAt: input.executedAt,
    confidence,
  };
}

function getSupportingLinks(input: AuditInput, line: ExtractedLine) {
  const documentIds = new Set(input.documents.filter((document) => document.caseId === line.caseId).map((document) => document.id));
  return input.evidenceLinks.filter((link) =>
    link.caseId === line.caseId &&
    link.lineId === line.id &&
    link.relationship === "supporting" &&
    link.reviewStatus === "accepted" &&
    documentIds.has(link.documentId),
  );
}

function findPolicy(input: AuditInput, line: ExtractedLine) {
  return input.policies.find((policy) => policy.category === line.chargeCategory && policy.active);
}

function arithmeticCheck(input: AuditInput, line: ExtractedLine, links: EvidenceLink[]) {
  if (!links.some((link)=>normalize(link.evidenceType).includes("itemized bill"))) {
    return check(input,line,"arithmetic","insufficient_evidence","Insufficient evidence","The billed row is not linked to an itemized-bill source reference, so extracted values cannot yet support an arithmetic conclusion.",{
      quantity:line.quantity,unitRate:line.unit,billedAmount:line.total,
    },links.map((link)=>link.id),undefined,0.3);
  }
  const expectedCents = Math.round(line.quantity * line.unit * 100) + toCents(line.taxAmount ?? 0) - toCents(line.discountAmount ?? 0);
  const expected = expectedCents / 100;
  const difference = (expectedCents - toCents(line.total)) / 100;
  const inputsBase = {
    quantity: line.quantity, unitRate: line.unit, tax: line.taxAmount ?? 0,
    discount: line.discountAmount ?? 0, billedAmount: line.total, calculatedAmount: expected,
  };
  if (Math.abs(difference) <= tolerance(input)) {
    return check(input, line, "arithmetic", "passed", "Verified legitimate", "Quantity, unit rate, tax and discount reconcile to the billed line total within the documented rounding tolerance.", { ...inputsBase, toleranceRupees: tolerance(input) }, [], undefined, 1);
  }
  const patientEditedQuantity = line.correctedQuantity !== undefined && line.originalQuantity !== undefined
    && line.correctedQuantity !== line.originalQuantity && !line.quantityValidated;
  if (patientEditedQuantity) {
    return check(input, line, "arithmetic", "potential", "Potential discrepancy", `The quantity was edited by the patient (${line.originalQuantity} → ${line.correctedQuantity}) and has not been validated against the source page, so the mismatch is provisional until an analyst verifies it.`, { ...inputsBase, difference, originalQuantity: line.originalQuantity ?? null }, links.map((link) => link.id), undefined, 0.4);
  }
  return check(input, line, "arithmetic", "confirmed", "Confirmed discrepancy", "The billed line total does not reconcile with quantity, unit rate, tax and discount.", { ...inputsBase, difference }, [], Math.abs(difference), 1);
}

function evidenceCompletenessCheck(input: AuditInput, line: ExtractedLine, links: EvidenceLink[]) {
  const policy = findPolicy(input, line);
  if (!policy) {
    return check(input, line, "evidence completeness", "insufficient_evidence", "Insufficient evidence", "No active evidence policy is configured for this charge category.", {
      category: line.chargeCategory ?? line.category,
    });
  }
  const requests = input.evidenceRequests.filter((request) => request.caseId === line.caseId && request.lineId === line.id);
  const missing = policy.requiredDocumentTypes.filter((required) => {
    const found = links.some((link) => normalize(link.evidenceType) === normalize(required));
    const notApplicable = requests.some((request) =>
      normalize(request.evidenceType) === normalize(required) && request.status === "not applicable" && request.reason.trim().length > 0,
    );
    return !found && !notApplicable;
  });
  const linkIds = links.map((link) => link.id);
  if (missing.length === 0) {
    return check(input, line, "evidence completeness", "passed", "Verified legitimate", "All configured primary evidence types are linked or have a recorded not-applicable reason.", {
      policyId: policy.id, policyVersion: policy.version, requiredTypes: policy.requiredDocumentTypes.join("; "),
    }, linkIds, undefined, links.length ? Math.min(...links.map((link) => link.confidence)) : 0.5);
  }
  return check(input, line, "evidence completeness", "insufficient_evidence", "Insufficient evidence", `The following relevant records are not linked: ${missing.join(", ")}. Their absence does not establish that the service was not performed.`, {
    policyId: policy.id, policyVersion: policy.version, missingTypes: missing.join("; "),
  }, linkIds, undefined, 0.4);
}

function getEventQuantity(links:EvidenceLink[],eventType:EvidenceLink["serviceEventType"]) {
  const records=links.filter((link)=>link.serviceEventType===eventType);
  if (!records.length) return undefined;
  const units=new Set(records.map((link)=>normalize(link.quantityUnit??"")).filter(Boolean));
  if (units.size!==1||records.some((link)=>{
    const raw=link.extractedFields.quantity;
    const quantity=typeof raw==="number"?raw:typeof raw==="string"&&raw.trim()?Number(raw):Number.NaN;
    return !Number.isFinite(quantity)||quantity<0||!link.quantityUnit?.trim();
  })) return undefined;
  return {
    quantity:round6(records.reduce((sum,link)=>sum+Number(link.extractedFields.quantity),0)),
    unit:[...units][0],
  };
}

function serviceEvidenceCheck(input: AuditInput, line: ExtractedLine, links: EvidenceLink[]) {
  if (line.chargeCategory === "Medicines") {
    const eventTypes = new Set(links.map((link) => link.serviceEventType));
    const requiredEvents = ["prescribed", "issued", "administered"];
    if (requiredEvents.some((event) => !eventTypes.has(event as EvidenceLink["serviceEventType"]))) {
      return check(input, line, "phantom billing", "insufficient_evidence", "Insufficient evidence", "The prescription, supply and administration records are not all available. Missing records cannot establish that the medicine was not provided.", {
        linkedEvents: [...eventTypes].filter(Boolean).join("; "), missingEvents: requiredEvents.filter((event) => !eventTypes.has(event as EvidenceLink["serviceEventType"])).join("; "),
      }, links.map((link) => link.id), undefined, 0.35);
    }
    return check(input, line, "phantom billing", "passed", "Verified legitimate", "Separate prescription, issue and administration records are linked. Quantity reconciliation is handled separately and does not infer a charging basis.", {
      linkedEvents: [...eventTypes].filter(Boolean).join("; "),
    }, links.map((link) => link.id), undefined, Math.min(...links.map((link) => link.confidence)));
  }

  const hasDeliveryRecord = links.some((link) =>
    (link.serviceEventType && performedEventTypes.has(link.serviceEventType)) ||
    /lab report|radiology report|operative note|procedure record|occupancy log|session record|transfusion record|usage note/i.test(link.evidenceType),
  );
  if (!hasDeliveryRecord) {
    return check(input, line, "phantom billing", "insufficient_evidence", "Insufficient evidence", "No service-delivery record is linked yet. This is an information gap, not evidence that the service did not occur.", {
      linkedEvidenceTypes: links.map((link) => link.evidenceType).join("; "),
    }, links.map((link) => link.id), undefined, 0.35);
  }
  return check(input, line, "phantom billing", "passed", "Verified legitimate", "A source record relevant to delivery or use is linked for review.", {
    linkedEvidenceTypes: links.map((link) => link.evidenceType).join("; "),
  }, links.map((link) => link.id), undefined, Math.min(...links.map((link) => link.confidence)));
}

function duplicateCheck(input: AuditInput, line: ExtractedLine, links: EvidenceLink[]) {
  const keyOf = (item: ExtractedLine) => normalize(item.normalizedService?.mappedCode || item.normalizedService?.concept || item.billingCode || item.description || "");
  const serviceKey = keyOf(line);
  if (!serviceKey) {
    return check(input, line, "duplicate", "insufficient_evidence", "Insufficient evidence", "The line has no description, code or normalized service, so comparable lines cannot be identified.", {}, links.map((link) => link.id), undefined, 0.3);
  }
  const matches = input.lines.filter((other) => other.id !== line.id && other.caseId === line.caseId && keyOf(other) === serviceKey);
  if (!matches.length) {
    return check(input, line, "duplicate", "passed", "Verified legitimate", "No comparable service line was found within this bill. External or historical claim duplicates were not checked.", { comparedLines: 0 }, links.map((link) => link.id), undefined, 0.8);
  }
  const duplicateCandidates: Array<{ lineId: string; field: string; value: string }> = [];
  const exactRepeats: string[] = [];
  const distinctServices: string[] = [];
  const unresolved: string[] = [];
  for (const other of matches) {
    const otherLinks = getSupportingLinks(input, other);
    let sharedIdentifier = "";
    let distinctIdentifier = false;
    for (const field of relevantIdentifierFields) {
      const currentValues = links.map((link) => asString(link.extractedFields[field])).filter(Boolean);
      const otherValues = otherLinks.map((link) => asString(link.extractedFields[field])).filter(Boolean);
      const shared = currentValues.find((value) => otherValues.includes(value));
      if (shared) { sharedIdentifier = `${field}:${shared}`; break; }
      if (currentValues.length && otherValues.length && !currentValues.some((value) => otherValues.includes(value))) distinctIdentifier = true;
    }
    if (sharedIdentifier) duplicateCandidates.push({ lineId: other.id, field: sharedIdentifier.split(":")[0], value: sharedIdentifier.slice(sharedIdentifier.indexOf(":") + 1) });
    else if (distinctIdentifier) distinctServices.push(other.id);
    else if (other.quantity === line.quantity && toCents(other.total) === toCents(line.total) && (other.serviceDateTime ?? "") === (line.serviceDateTime ?? "")) exactRepeats.push(other.id);
    else unresolved.push(other.id);
  }
  const candidateIds = (ids: string[]) => ids.flatMap((id) => {
    const other = input.lines.find((item) => item.id === id);
    return [...links, ...(other ? getSupportingLinks(input, other) : [])].map((link) => link.id);
  });
  if (duplicateCandidates.length) {
    return check(input, line, "duplicate", "potential", "Potential discrepancy", "A unique service reference is shared with another bill line. This is a duplicate candidate; review separate orders, reports, reversals, credits and bill versions before deciding.", {
      candidates: duplicateCandidates.map((candidate) => `${candidate.lineId} (${candidate.field} ${candidate.value})`).join("; "),
      billedQuantity: line.quantity, billedAmount: line.total,
    }, [...new Set(candidateIds(duplicateCandidates.map((candidate) => candidate.lineId)))], undefined, 0.7);
  }
  if (exactRepeats.length) {
    return check(input, line, "duplicate", "potential", "Potential discrepancy", "Another line has the same service, date, quantity and amount and no distinct service identifiers are linked. This is a duplicate candidate, not a conclusion: confirm whether both services were performed.", {
      exactRepeatLines: exactRepeats.join("; "), billedQuantity: line.quantity, billedAmount: line.total,
    }, [...new Set(candidateIds(exactRepeats))], undefined, 0.6);
  }
  if (unresolved.length) {
    return check(input, line, "duplicate", "insufficient_evidence", "Insufficient evidence", "Comparable lines exist but no unique service identifiers are linked, so the system cannot tell whether they are duplicates or separate valid services.", {
      comparedLines: [...unresolved, ...distinctServices].join("; "), identifiersCompared: relevantIdentifierFields.join("; "),
    }, links.map((link) => link.id), undefined, 0.4);
  }
  return check(input, line, "duplicate", "passed", "Verified legitimate", "Related entries have distinct service references, supporting that they may represent separate services.", {
    relatedLines: distinctServices.join("; "),
  }, links.map((link) => link.id), undefined, 0.8);
}

function medicineQuantityCheck(input: AuditInput, line: ExtractedLine, links: EvidenceLink[]) {
  if (line.chargeCategory !== "Medicines") {
    return check(input, line, "incorrect quantity", "not_applicable", "Verified legitimate", "Medicine-specific quantity reconciliation does not apply to this category.");
  }
  const eventLinks = links.filter((link) => link.serviceEventType);
  const eventTypes = new Set(eventLinks.map((link) => link.serviceEventType));
  const prescribedRecord=getEventQuantity(eventLinks,"prescribed");
  const issuedRecord=getEventQuantity(eventLinks,"issued");
  const administeredRecord=getEventQuantity(eventLinks,"administered");
  const returnedRecord=getEventQuantity(eventLinks,"returned");
  const wastedRecord=getEventQuantity(eventLinks,"wasted");
  const basis = line.medicineBillingBasis ?? "unknown";
  if (!["prescribed", "issued", "administered", "returned"].every((type) => eventTypes.has(type as EvidenceLink["serviceEventType"]))) {
    return check(input, line, "incorrect quantity", "insufficient_evidence", "Insufficient evidence", "Prescribed, issued, administered and return records must be distinguished. The billing basis and any credit for returned units are not yet established.", {
      billedQuantity: line.quantity, billingBasis: basis,
    }, eventLinks.map((link) => link.id), undefined, 0.35);
  }
  if (!prescribedRecord||!issuedRecord||!administeredRecord||!returnedRecord) {
    return check(input,line,"incorrect quantity","insufficient_evidence","Insufficient evidence","Event quantities are incomplete, lack units or use incompatible units. Convert them using a documented unit conversion before comparing quantities.",{
      billedQuantity:line.quantity,billingBasis:basis,
    },eventLinks.map((link)=>link.id),undefined,0.3);
  }
  const {quantity:prescribed}=prescribedRecord;
  const {quantity:issued}=issuedRecord;
  const {quantity:administered}=administeredRecord;
  const {quantity:returned}=returnedRecord;
  const wasted=wastedRecord?.quantity;
  const units=new Set([prescribedRecord.unit,issuedRecord.unit,administeredRecord.unit,returnedRecord.unit]);
  if (units.size!==1||wastedRecord&&wastedRecord.unit!==prescribedRecord.unit) {
    return check(input,line,"incorrect quantity","insufficient_evidence","Insufficient evidence","Event quantities use incompatible units. Convert them using a documented unit conversion before comparing quantities.",{
      billedQuantity:line.quantity,billingBasis:basis,
    },eventLinks.map((link)=>link.id),undefined,0.3);
  }
  if (basis !== "administered" && basis !== "issued") {
    return check(input, line, "incorrect quantity", "insufficient_evidence", "Insufficient evidence", `${administered} ${administeredRecord.unit} are recorded as administered and ${returned} ${returnedRecord.unit} as returned. ${basis === "unknown" ? "Confirm the contractual charging basis and any return credit before determining the amount payable." : `The charging basis “${basis}” cannot be compared to unit-level records; review the package or agreement terms.`}`, {
      billedQuantity: line.quantity, prescribed, issued, administered, returned, wasted:wasted??null, billingBasis: basis,
    }, eventLinks.map((link) => link.id), undefined, 0.5);
  }
  const supportedQuantity = basis === "administered" ? administered : basis === "issued" ? issued : line.quantity;
  if (Math.abs(line.quantity - supportedQuantity) > 1e-6) {
    return check(input, line, "incorrect quantity", "potential", "Potential discrepancy", "Billed quantity differs from the selected charging basis. Check wastage terms, return credits and payer/patient agreements before assigning an amount at issue.", {
      billedQuantity: line.quantity, supportedQuantity, billingBasis: basis, returned, wasted:wasted??null,
    }, eventLinks.map((link) => link.id), undefined, 0.65);
  }
  return check(input, line, "incorrect quantity", "passed", "Verified legitimate", "Billed quantity reconciles with the documented charging basis; administered, returned and wasted units remain separately recorded.", {
    billedQuantity: line.quantity, supportedQuantity, billingBasis: basis, returned, wasted:wasted??null,
  }, eventLinks.map((link) => link.id), undefined, 0.85);
}

function applicableRates(input: AuditInput, line: ExtractedLine) {
  const date = isoDate(line.serviceDateTime);
  if (!date) return { reason: "date" as const, rules: [] as RateRule[] };
  const payers = [input.item.payer, input.item.insurance?.payer];
  const rules = input.rateRules.filter((rule) => {
    if (rule.status !== "approved" || !sameName(rule.hospital, input.item.hospital)) return false;
    if (rule.payer && !payers.some((payer) => sameName(payer, rule.payer))) return false;
    if (rule.serviceCode && normalize(rule.serviceCode) !== normalize(line.billingCode ?? "")) return false;
    if (!rule.serviceCode && line.chargeCategory !== rule.category) return false;
    if (date < rule.effectiveFrom || (rule.effectiveTo && date > rule.effectiveTo)) return false;
    return input.documents.some((document) => document.id === rule.sourceDocumentId);
  });
  if (!rules.length) return { reason: "none" as const, rules };
  // The most specific rule wins (service code, then payer), then the latest effective date; rule order never matters.
  const score = (rule: RateRule) => (rule.serviceCode ? 4 : 0) + (rule.payer ? 2 : 0);
  const best = Math.max(...rules.map(score));
  const top = rules.filter((rule) => score(rule) === best);
  const latest = top.reduce((max, rule) => (rule.effectiveFrom > max ? rule.effectiveFrom : max), "");
  const finalists = top.filter((rule) => rule.effectiveFrom === latest);
  if (new Set(finalists.map((rule) => `${rule.rate}|${unitKey(rule.unit)}`)).size > 1) return { reason: "conflict" as const, rules: finalists };
  return { reason: "ok" as const, rule: finalists[0], rules: finalists };
}

function pricingCheck(input: AuditInput, line: ExtractedLine, links: EvidenceLink[]) {
  if (!links.some((link)=>normalize(link.evidenceType).includes("itemized bill"))) {
    return check(input,line,"incorrect pricing","insufficient_evidence","Insufficient evidence","The billed rate is not linked to an itemized-bill source reference, so a rate comparison cannot establish an amount at issue.",{
      billedRate:line.unit,serviceCode:line.billingCode??null,category:line.chargeCategory??null,
    },links.map((link)=>link.id),undefined,0.3);
  }
  const lookup = applicableRates(input, line);
  const context = {
    hospital: input.item.hospital, payer: input.item.payer ?? input.item.insurance?.payer ?? null,
    serviceCode: line.billingCode ?? null, category: line.chargeCategory ?? null,
    serviceDate: line.serviceDateTime?.slice(0, 10) ?? null,
  };
  if (lookup.reason === "date") {
    return check(input, line, "incorrect pricing", "insufficient_evidence", "Insufficient evidence", "The service date is missing or not a valid ISO date (YYYY-MM-DD), so an effective-dated rate cannot be selected.", context, links.map((link) => link.id), undefined, 0.3);
  }
  if (lookup.reason === "conflict") {
    return check(input, line, "incorrect pricing", "insufficient_evidence", "Insufficient evidence", `Several equally specific approved rules (${lookup.rules.map((item) => item.id).join(", ")}) give different rates for this service. A reviewer must retire the conflicting rule.`, context, links.map((link) => link.id), undefined, 0.3);
  }
  if (lookup.reason === "none") {
    return check(input, line, "incorrect pricing", "insufficient_evidence", "Insufficient evidence", "No approved, source-linked rate rule matches this hospital, payer, service and service date. A general or nationwide price must not be substituted.", context);
  }
  const rule = lookup.rule;
  if (rule.unit && line.unitOfMeasure && unitKey(rule.unit) !== unitKey(line.unitOfMeasure)) {
    return check(input, line, "incorrect pricing", "insufficient_evidence", "Insufficient evidence", `The rate rule is per “${rule.unit}” but the bill line is per “${line.unitOfMeasure}”. A documented unit conversion is needed before comparing prices.`, { ...context, ruleUnit: rule.unit, billedUnit: line.unitOfMeasure }, links.map((link) => link.id), undefined, 0.4);
  }
  const difference = Math.max(0, toCents(line.unit) - toCents(rule.rate)) * line.quantity / 100;
  const link = input.evidenceLinks.find((item) => item.caseId === line.caseId && item.documentId === rule.sourceDocumentId);
  if (difference > tolerance(input)) {
    return check(input, line, "incorrect pricing", "confirmed", "Confirmed discrepancy", "The billed rate exceeds the approved effective-dated rate rule linked to its source document. Confirm applicability and recorded exceptions before publication.", {
      billedRate: line.unit, applicableRate: rule.rate, quantity: line.quantity, ruleId: rule.id,
      ruleVersion: rule.version, effectiveFrom: rule.effectiveFrom, effectiveTo: rule.effectiveTo ?? null,
      sourceDocumentId: rule.sourceDocumentId, sourceReference: rule.sourceReference ?? null,
    }, link ? [link.id] : [], Math.round(difference * 100) / 100, 0.9);
  }
  return check(input, line, "incorrect pricing", "passed", "Verified legitimate", "The billed rate is within the approved effective-dated rate rule matched to this hospital and payer context.", {
    billedRate: line.unit, applicableRate: rule.rate, ruleId: rule.id, ruleVersion: rule.version,
    sourceDocumentId: rule.sourceDocumentId, sourceReference: rule.sourceReference ?? null,
  }, link ? [link.id] : [], undefined, 0.9);
}

function packageCheck(input: AuditInput, line: ExtractedLine, links:EvidenceLink[]) {
  if (!links.some((link)=>normalize(link.evidenceType).includes("itemized bill"))) {
    return check(input,line,"package overlap","insufficient_evidence","Insufficient evidence","The separately billed row is not linked to its itemized-bill source reference, so package terms cannot yet be applied to a verified charge.",{
      packageId:line.packageId??null,
    },links.map((link)=>link.id),undefined,0.3);
  }
  if (!line.packageId) {
    return check(input, line, "package overlap", "not_applicable", "Verified legitimate", "No package identifier is recorded for this bill line.");
  }
  const serviceDate = isoDate(line.serviceDateTime);
  const rule = input.packageRules.find((item) =>
    item.status === "approved" &&
    item.packageId === line.packageId &&
    sameName(item.hospital, input.item.hospital) &&
    (!item.payer || sameName(item.payer, input.item.payer) || sameName(item.payer, input.item.insurance?.payer)) &&
    !!serviceDate && item.effectiveFrom <= serviceDate && (!item.effectiveTo || serviceDate <= item.effectiveTo) &&
    input.documents.some((document) => document.id === item.sourceDocumentId),
  );
  if (!rule) {
    return check(input, line, "package overlap", "insufficient_evidence", "Insufficient evidence", "A package is referenced, but no approved source-linked agreement matches its exact scope, payer and effective date.", {
      packageId: line.packageId, serviceDate: serviceDate ?? null,
    });
  }
  const excluded = rule.exclusions.includes(line.billingCode ?? "") || !!line.chargeCategory && rule.exclusions.includes(line.chargeCategory);
  const exception = rule.permittedExceptions.includes(line.billingCode ?? "") || !!line.chargeCategory && rule.permittedExceptions.includes(line.chargeCategory);
  const included = rule.includedCodes.includes(line.billingCode ?? "") || !!line.chargeCategory && rule.includedCategories.includes(line.chargeCategory);
  if (included && !excluded && !exception) {
    return check(input, line, "package overlap", "confirmed", "Confirmed discrepancy", "The applicable package explicitly includes this separately billed category/code, with no configured exclusion or permitted exception.", {
      packageId: rule.packageId, packageRuleId: rule.id, version: rule.version,
      included: true, excluded: false, permittedException: false,
      sourceDocumentId: rule.sourceDocumentId, sourceReference: rule.sourceReference ?? null,
    }, [], line.total, 0.9);
  }
  if (!excluded && !exception) {
    return check(input, line, "package overlap", "insufficient_evidence", "Insufficient evidence", "The matched package rule neither includes nor lists this item as excluded or excepted. Whether it may be billed separately is ambiguous and needs reviewer confirmation against the agreement.", {
      packageId: rule.packageId, packageRuleId: rule.id, version: rule.version, included, excluded, permittedException: exception,
    }, links.map((link) => link.id), undefined, 0.4);
  }
  return check(input, line, "package overlap", "passed", "Verified legitimate", "The matched package rule records this item as excluded or as a permitted exception to the package, so separate billing is supported.", {
    packageId: rule.packageId, packageRuleId: rule.id, version: rule.version,
    included, excluded, permittedException: exception,
    sourceDocumentId: rule.sourceDocumentId, sourceReference: rule.sourceReference ?? null,
  }, [], undefined, 0.85);
}

function durationCheck(input: AuditInput, line: ExtractedLine, links: EvidenceLink[]) {
  if (!["Room charges", "ICU charges"].includes(line.chargeCategory ?? "")) {
    return check(input, line, "incorrect duration", "not_applicable", "Verified legitimate", "Time-based room or ICU duration check does not apply to this category.");
  }
  const intervals = links
    .filter((link) => ["occupied", "transferred"].includes(link.serviceEventType ?? ""))
    .map((link) => ({
      start: parseISOInstant(asString(link.extractedFields.startDateTime)),
      end: parseISOInstant(asString(link.extractedFields.endDateTime)),
      roomCategory: asString(link.extractedFields.roomCategory),
      id: link.id,
    }))
    .filter((interval) => Number.isFinite(interval.start) && Number.isFinite(interval.end) && interval.end > interval.start)
    .sort((a, b) => a.start - b.start);
  if (!intervals.length) {
    return check(input, line, "incorrect duration", "insufficient_evidence", "Insufficient evidence", "Bed/ICU occupancy intervals and transfer timestamps are not linked. The billed duration cannot be verified.", {
      billedQuantity: line.quantity, unit: line.unitOfMeasure ?? null,
    }, links.map((link) => link.id), undefined, 0.35);
  }
  const overlap = intervals.slice(1).some((interval, index) => interval.start < intervals[index].end);
  const minutes = intervals.reduce((sum, interval) => sum + interval.end - interval.start, 0) / 60000;
  const unit = normalize(line.unitOfMeasure ?? "");
  const supportedQuantity = unit.includes("hour") ? minutes / 60 : unit.includes("day") || unit.includes("night") ? minutes / 1440 : undefined;
  if (supportedQuantity === undefined) {
    return check(input, line, "incorrect duration", "insufficient_evidence", "Insufficient evidence", "Occupancy intervals are linked, but the bill's unit of measure is not recorded clearly enough to compare duration.", {
      billedQuantity: line.quantity, unit: line.unitOfMeasure ?? null, occupiedMinutes: minutes,
      roomCategories: intervals.map((interval) => interval.roomCategory).filter(Boolean).join("; "),
    }, intervals.map((interval) => interval.id), undefined, 0.5);
  }
  if (overlap || Math.abs(line.quantity - supportedQuantity) > 0.1) {
    return check(input, line, "incorrect duration", "potential", "Potential discrepancy", overlap
      ? "The linked occupancy intervals overlap, so the total requires reviewer reconciliation."
      : "Billed duration differs from the linked occupancy intervals. Check transfer times, proration and rate rules before assigning an amount at issue.", {
      billedQuantity: line.quantity, supportedQuantity: Number(supportedQuantity.toFixed(2)),
      unit: line.unitOfMeasure ?? null, occupiedMinutes: minutes, overlappingIntervals: overlap,
      roomCategories: intervals.map((interval) => interval.roomCategory).filter(Boolean).join("; "),
    }, intervals.map((interval) => interval.id), undefined, 0.7);
  }
  return check(input, line, "incorrect duration", "passed", "Verified legitimate", "Billed duration reconciles with linked occupancy intervals; room-category rates remain a separate check.", {
    billedQuantity: line.quantity, supportedQuantity: Number(supportedQuantity.toFixed(2)),
    unit: line.unitOfMeasure ?? null, occupiedMinutes: minutes,
  }, intervals.map((interval) => interval.id), undefined, 0.85);
}

function specializedChecks(input: AuditInput, line: ExtractedLine, links: EvidenceLink[]) {
  const checks: AuditCheck[] = [];
  const policy = findPolicy(input, line);
  checks.push(check(input, line, "upcoding", "not_applicable", "Verified legitimate", line.billingCode
    ? "Not assessed: no approved coding rule is configured, so the billed code was not compared with procedure documentation. Code-level review remains a human task."
    : "No billed service code is recorded for a code-level comparison.", { billedCode: line.billingCode ?? null, assessed: false }));
  if (line.packageId) {
    const packageResult = packageCheck(input, line,links);
    checks.push(packageResult);
    checks.push({...packageResult,id:`${input.item.id}:${line.id}:unbundling`,type:"unbundling",ruleId:"MEDAUDIT-UNBUNDLING",rationale:`Unbundling review: ${packageResult.rationale}`});
  } else {
    checks.push(check(input, line, "unbundling", "not_applicable", "Verified legitimate", "No package or bundle identifier is recorded for this line. This check is not applicable; package applicability has not been independently established.", {
      category: line.chargeCategory ?? line.category,
    }));
  }
  checks.push(check(input, line, "medical necessity", line.requiresClinicalReview ? "insufficient_evidence" : "not_applicable",
    line.requiresClinicalReview ? "Insufficient evidence" : "Verified legitimate",
    line.requiresClinicalReview ? "This question requires qualified clinical review; no automated clinical conclusion is made." : "No medical-necessity concern has been raised for automated evaluation.",
    {requiresQualifiedClinicalReview: !!line.requiresClinicalReview}));
  if (policy?.additionalChecks.includes("Repeat-test rationale") || policy?.additionalChecks.includes("Repeat-imaging reason")) {
    const repeatReason = links.some((link) => asString(link.extractedFields.repeatReason).length > 0);
    checks.push(check(input, line, "duplicate", repeatReason ? "passed" : "insufficient_evidence",
      repeatReason ? "Verified legitimate" : "Insufficient evidence",
      repeatReason ? "A repeat-service rationale is recorded in linked source fields." : "No repeat-service rationale is linked; a repeated service is not presumed to be a duplicate.",
      {repeatReasonAvailable:repeatReason}, links.map((link) => link.id)));
  }
  return checks;
}

// ───────────────────────── Reference-data checks (FR-014, FR-015) ─────────────────────────

/** The date a reference must be valid on: the service date, else discharge, else admission (ISO only). */
function referenceDate(input: AuditInput, line: ExtractedLine) {
  return isoDate(line.serviceDateTime) ?? isoDate(input.item.dischargeDate) ?? isoDate(input.item.admissionDate);
}
function datasetsFor(input: AuditInput, kinds: ReferenceDataset["kind"][], date: string) {
  return (input.referenceDatasets ?? []).filter((dataset) =>
    kinds.includes(dataset.kind) && dataset.status === "approved" &&
    dataset.effectiveFrom <= date && (!dataset.effectiveTo || date <= dataset.effectiveTo));
}
function datasetFacts(dataset: ReferenceDataset) {
  return {
    datasetId: dataset.id, datasetName: dataset.name, datasetVersion: dataset.version, datasetOwner: dataset.owner,
    sourceUrl: dataset.sourceUrl ?? dataset.sourceDocumentRef ?? null, effectiveFrom: dataset.effectiveFrom,
    effectiveTo: dataset.effectiveTo ?? null, sourceVerifiedOn: dataset.verifiedOn,
  };
}
function resolveEntry(input: AuditInput, line: ExtractedLine, datasets: ReferenceDataset[], byMedicine: boolean) {
  const lookup = input.reference;
  if (!lookup) return { reason: "no-lookup" as const };
  const match = line.referenceMatch;
  if (match) {
    const dataset = datasets.find((item) => item.id === match.datasetId);
    if (!dataset) return { reason: "match-outside" as const };
    const entry = lookup.get(dataset.id, match.key);
    return entry ? { reason: "ok" as const, entry, dataset, method: match.method, units: match.unitsPerBilledUnit, variant: match.variant } : { reason: "match-missing" as const };
  }
  const found: Array<{ entry: ReferenceEntry; dataset: ReferenceDataset }> = [];
  for (const dataset of datasets) {
    if (byMedicine && line.medicine?.ingredient && line.medicine.strength && line.medicine.dosageForm) {
      for (const entry of lookup.byMedicineKey(dataset.id, medicineKey(line.medicine))) found.push({ entry, dataset });
    } else if (!byMedicine && line.billingCode) {
      const entry = lookup.get(dataset.id, normalizeCode(line.billingCode));
      if (entry) found.push({ entry, dataset });
    }
  }
  if (found.length > 1) return { reason: "ambiguous" as const, candidates: found.map((item) => `${item.dataset.id}:${item.entry.key}`) };
  if (found.length === 1) return { reason: "ok" as const, ...found[0], method: "exact key" as const, units: undefined, variant: undefined };
  return { reason: "none" as const };
}

/** FR-014: notified ceiling price for an EXACT formulation. Fuzzy name matches never produce a price finding. */
function regulatedPriceCheck(input: AuditInput, line: ExtractedLine): AuditCheck {
  const type: AuditCheckType = "regulated price";
  if (!["Medicines", "Implants / devices"].includes(line.chargeCategory ?? "")) {
    return check(input, line, type, "not_applicable", "Verified legitimate", "Notified-price checks apply only to medicines and notified devices.");
  }
  const date = referenceDate(input, line);
  if (!date) return check(input, line, type, "insufficient_evidence", "Insufficient evidence", "Needs verification: the service date is not recorded, so the notification in force on that date cannot be selected.", {}, [], undefined, 0.3);
  const datasets = datasetsFor(input, ["nppa-ceiling"], date);
  if (!datasets.length) return check(input, line, type, "not_applicable", "Verified legitimate", "No approved notified-price dataset covers this date, so no regulated-price comparison was made.", { referenceDate: date });
  const found = resolveEntry(input, line, datasets, true);
  if (found.reason === "ambiguous") return check(input, line, type, "insufficient_evidence", "Insufficient evidence", "Needs verification: more than one notified entry matches this formulation (for example different packs). A reviewer must choose the exact product.", { candidates: found.candidates.join("; ") }, [], undefined, 0.3);
  if (found.reason === "match-outside" || found.reason === "match-missing") return check(input, line, type, "insufficient_evidence", "Insufficient evidence", "Needs verification: the mapped reference entry is not in an approved dataset valid on the service date.", { referenceDate: date }, [], undefined, 0.3);
  if (found.reason !== "ok") {
    const identity = line.medicine;
    if (!identity?.ingredient || !identity.strength || !identity.dosageForm) {
      return check(input, line, type, "insufficient_evidence", "Insufficient evidence", "Needs verification: the exact ingredient, strength and dosage form are not recorded for this line, so a notified price cannot be applied. A similar name is never treated as a match.", { description: line.description }, [], undefined, 0.3);
    }
    return check(input, line, type, "not_applicable", "Verified legitimate", "No notified ceiling price matches this exact formulation in the approved datasets; it may not be a scheduled formulation. No price conclusion is drawn.", { medicineKey: medicineKey(identity), referenceDate: date });
  }
  const { entry, dataset } = found;
  const units = found.units;
  const gst = entry.gstPercent ?? 12;
  const facts = { ...datasetFacts(dataset), entryKey: entry.key, entryName: entry.name, ceilingPrice: entry.rate, ceilingUnit: entry.unit, gstPercentAssumed: gst, matchMethod: found.method };
  if (!units || !Number.isFinite(units) || units <= 0) {
    return check(input, line, type, "insufficient_evidence", "Insufficient evidence", `Needs verification: the formulation matches “${entry.name}”, but how many ${entry.unit.replace(/^per /, "")}s one billed unit contains (the pack basis) has not been confirmed by a reviewer.`, facts, [], undefined, 0.4);
  }
  const allowedCents = Math.round(entry.rate * 100 * units * (1 + gst / 100));
  const billedCents = toCents(line.unit);
  const difference = Math.max(0, billedCents - allowedCents) * line.quantity / 100;
  const values = { ...facts, unitsPerBilledUnit: units, allowedPerBilledUnit: allowedCents / 100, billedPerUnit: line.unit, quantity: line.quantity };
  if (difference > tolerance(input)) {
    return check(input, line, type, "potential", "Potential discrepancy", `This may exceed the applicable notified price: ${units} × ₹${entry.rate} ${entry.unit} plus ${gst}% GST allows ₹${(allowedCents / 100).toFixed(2)} per billed unit, and ₹${line.unit.toFixed(2)} was billed. Verify the product match and invoice basis. Source: ${dataset.name} (v${dataset.version}, effective ${dataset.effectiveFrom}).`, values, [], Math.round(difference * 100) / 100, found.method === "reviewer" ? 0.85 : 0.7);
  }
  return check(input, line, type, "passed", "Verified legitimate", `The billed price is within the notified ceiling for “${entry.name}” including ${gst}% GST (${dataset.name}, v${dataset.version}).`, values, [], undefined, 0.85);
}

/** FR-015: scheme rates (CGHS, state schemes) are compared only when the beneficiary and provider conditions are verified. */
function schemeTariffCheck(input: AuditInput, line: ExtractedLine): AuditCheck {
  const type: AuditCheckType = "scheme tariff";
  if (line.chargeCategory === "Medicines") return check(input, line, type, "not_applicable", "Verified legitimate", "Medicines are compared with notified prices, not scheme procedure rates.");
  const date = referenceDate(input, line);
  if (!date) return check(input, line, type, "not_applicable", "Verified legitimate", "No service date is recorded, so no scheme rate schedule was selected.");
  const place = [input.item.city, input.item.state].map((value) => (value ?? "").trim().toLowerCase()).filter(Boolean);
  const datasets = datasetsFor(input, ["cghs-rate", "state-scheme-package"], date).filter((dataset) =>
    (dataset.cities?.length ? dataset.cities.some((city) => place.includes(city.toLowerCase())) : true) &&
    (dataset.states.includes("All India") || dataset.states.some((state) => place.includes(state.toLowerCase()))));
  if (!datasets.length) return check(input, line, type, "not_applicable", "Verified legitimate", "No approved scheme rate schedule covers this city and date.");
  const found = resolveEntry(input, line, datasets, false);
  if (found.reason !== "ok") return check(input, line, type, "not_applicable", "Verified legitimate", found.reason === "ambiguous" ? "More than one scheme rate matches this code; no comparison was made." : "No scheme rate is mapped to this bill line.");
  const { entry, dataset } = found;
  const ctx = input.item.schemeContext ?? {};
  const applies = dataset.kind === "cghs-rate"
    ? !!(ctx.cghsBeneficiary && ctx.cghsEmpanelled && ctx.beneficiaryVerified)
    : !!(ctx.stateSchemeBeneficiary && ctx.stateSchemeEmpanelled && ctx.beneficiaryVerified);
  const variant = found.variant ?? ctx.accreditation;
  const rate = (variant && entry.rates?.[variant]) || entry.rate;
  const units = found.units ?? 1;
  const facts = { ...datasetFacts(dataset), entryCode: entry.code ?? entry.key, entryName: entry.name, referenceRate: rate, rateVariant: variant ?? "default", referenceUnit: entry.unit, matchMethod: found.method };
  if (!applies) {
    const who = dataset.kind === "cghs-rate" ? "CGHS beneficiaries treated at a CGHS-empanelled hospital" : "eligible scheme beneficiaries at an empanelled hospital";
    return check(input, line, type, "not_applicable", "Verified legitimate", `Informational only: ${dataset.name} lists ₹${rate} ${entry.unit} for “${entry.name}”, but it applies to ${who}, and that has not been verified for this case. It is not a price cap here and no finding is made.`, { ...facts, informational: true });
  }
  const allowedCents = Math.round(rate * 100 * units);
  const difference = Math.max(0, toCents(line.unit) - allowedCents) * line.quantity / 100;
  const why = `${dataset.name} applies because the patient is a verified ${dataset.kind === "cghs-rate" ? "CGHS" : "scheme"} beneficiary and the hospital is verified as empanelled${ctx.accreditation ? ` (${ctx.accreditation})` : ""}.`;
  if (difference > tolerance(input)) {
    return check(input, line, type, "potential", "Potential discrepancy", `${why} The billed rate ₹${line.unit.toFixed(2)} is above the scheme rate ₹${(allowedCents / 100).toFixed(2)} for “${entry.name}”. Check package terms, approvals and any permitted extras before treating this as a correction.`, { ...facts, unitsPerBilledUnit: units, billedPerUnit: line.unit }, [], Math.round(difference * 100) / 100, 0.8);
  }
  return check(input, line, type, "passed", "Verified legitimate", `${why} The billed rate is within the scheme rate for “${entry.name}”.`, { ...facts, unitsPerBilledUnit: units }, [], undefined, 0.85);
}

/** Case-level PM-JAY note: covered treatment of a verified beneficiary at an empanelled hospital is meant to be cashless. */
export function assessSchemeCoverage(item: AuditCase, datasets: ReferenceDataset[] = []) {
  const ctx = item.schemeContext;
  if (!ctx) return undefined;
  if (ctx.pmjayBeneficiary && ctx.pmjayEmpanelled && ctx.beneficiaryVerified) {
    const pmjay = datasets.find((dataset) => dataset.kind === "pmjay-package" && dataset.status === "approved");
    return { status: "review" as const, rationale: `The patient is a verified PM-JAY beneficiary and the hospital is verified as PM-JAY empanelled. Treatment that falls within a covered package is meant to be cashless, so charges to the patient for it may be a policy / authorization mismatch. A reviewer must check whether the treatment was a covered package and whether pre-authorisation was requested.${pmjay ? ` Package reference: ${pmjay.name} (v${pmjay.version}).` : " No approved PM-JAY package list is loaded."}` };
  }
  if (ctx.pmjayBeneficiary || ctx.cghsBeneficiary || ctx.stateSchemeBeneficiary) {
    return { status: "unverified" as const, rationale: "The patient declared scheme membership, but the membership and the hospital's empanelment have not been verified by a reviewer. Scheme rates are not applied until both are verified." };
  }
  return { status: "not applicable" as const, rationale: "No scheme membership was declared, so scheme rates are informational only for this case." };
}

export function auditBill(input: AuditInput): AuditedLineResult[] {
  return input.lines.map((line) => {
    if (line.status === "Unknown") {
      const rationale = "The patient could not confirm this extracted row. Its extracted values are excluded from automated conclusions until source data is clarified.";
      const types:AuditCheckType[] = [
        "arithmetic","evidence completeness","phantom billing","duplicate","incorrect quantity",
        "incorrect pricing","upcoding","unbundling","medical necessity","package overlap","incorrect duration",
        "regulated price","scheme tariff",
      ];
      const checks=types.map((type)=>check(input,line,type,"insufficient_evidence","Insufficient evidence",rationale,{},[],undefined,0.2));
      return {lineId:line.id,outcome:"Insufficient evidence",rationale,checks};
    }
    const links = getSupportingLinks(input, line);
    const generatedChecks: AuditCheck[] = [
      arithmeticCheck(input, line,links),
      evidenceCompletenessCheck(input, line, links),
      serviceEvidenceCheck(input, line, links),
      duplicateCheck(input, line, links),
      medicineQuantityCheck(input, line, links),
      pricingCheck(input, line,links),
      ...specializedChecks(input, line, links),
      durationCheck(input, line, links),
      regulatedPriceCheck(input, line),
      schemeTariffCheck(input, line),
    ];
    const contradictory = input.evidenceLinks.filter((link) => link.caseId === line.caseId && link.lineId === line.id && link.relationship === "contradictory" && link.reviewStatus === "accepted");
    if (contradictory.length) {
      generatedChecks.push(check(input, line, "evidence completeness", "potential", "Potential discrepancy",
        `${contradictory.length} accepted record(s) contradict this charge (${contradictory.map((link) => link.evidenceType).join("; ")}). A reviewer must reconcile them before the line can be treated as supported.`,
        { contradictoryRecords: contradictory.length }, contradictory.map((link) => link.id), undefined, 0.7));
    }
    const interim = input.item.caseType === "Interim hospital bill";
    const checks=generatedChecks.map((item,index)=>({
      ...item,id:`${input.item.id}:${line.id}:${index+1}:${item.type}`,
      ...(interim && item.status==="confirmed" ? {status:"potential" as const,outcome:"Potential discrepancy" as const,amountAtIssue:undefined,rationale:`Interim bill — provisional until the final invoice and records exist. ${item.rationale}`} : {}),
    }));
    const material = checks.filter((item) => item.status !== "not_applicable");
    const confirmed = material.filter((item) => item.status === "confirmed");
    const potential = material.filter((item) => item.status === "potential");
    const insufficient = material.filter((item) => item.status === "insufficient_evidence");
    const outcome: AuditOutcome = confirmed.length ? "Confirmed discrepancy"
      : potential.length ? "Potential discrepancy"
      : insufficient.length ? "Insufficient evidence"
      : "Verified legitimate";
    const amountAtIssue = Math.min(line.total,Math.max(...confirmed.map((item) => item.amountAtIssue ?? 0)));
    const rationale = material
      .filter((item) => item.status !== "passed")
      .map((item) => `${item.type}: ${item.rationale}`)
      .join(" ");
    return {
      lineId: line.id,
      outcome,
      amountAtIssue: confirmed.length && amountAtIssue > 0 ? amountAtIssue : undefined,
      rationale: rationale || "All configured, evidence-backed checks passed. This is not a determination of clinical necessity or legal liability.",
      checks,
    };
  });
}

export interface InsuranceReconciliation {
  status: "reconciled" | "unresolved" | "inconsistent";
  patientResponsibility?: number;
  patientBalance?: number;
  unexplainedVariance?: number;
  rationale: string;
}

/**
 * Bill total = insurer settled + co-payment + deductible + non-payable (patient-borne parts).
 * `patientPaid` is what the patient has already paid toward their share; it is informational and is
 * NOT added to the equation (it would double count co-pay / non-payable amounts).
 * A missing deductible is treated as ₹0 and said so in the rationale; other missing parts stay unresolved.
 */
export function reconcileInsurance(input: {
  billTotal: number;
  insurerSettled?: number;
  patientPaid?: number;
  copayment?: number;
  deductible?: number;
  nonPayable?: number;
  approved?: number;
}): InsuranceReconciliation {
  const required = [input.insurerSettled, input.copayment, input.nonPayable];
  const all = [...required, input.deductible, input.patientPaid, input.billTotal];
  if (required.some((value) => value === undefined) || all.some((value) => value !== undefined && (!Number.isFinite(value) || value < 0))) {
    return {status:"unresolved",rationale:"Coverage and settlement components are incomplete or invalid. This does not determine whether any underlying medical service was valid."};
  }
  const deductibleNote = input.deductible === undefined ? " No deductible was recorded and ₹0 was assumed." : "";
  const accounted = toCents(input.insurerSettled ?? 0) + toCents(input.copayment ?? 0) + toCents(input.deductible ?? 0) + toCents(input.nonPayable ?? 0);
  const variance = (toCents(input.billTotal) - accounted) / 100;
  const patientResponsibility = ((toCents(input.copayment ?? 0) + toCents(input.deductible ?? 0) + toCents(input.nonPayable ?? 0)) / 100);
  const patientBalance = input.patientPaid === undefined ? undefined : Math.round((patientResponsibility - input.patientPaid) * 100) / 100;
  return Math.abs(variance) <= AUDIT_TOLERANCE_RUPEES
    ? {status:"reconciled",patientResponsibility,patientBalance,rationale:`Bill, insurer settlement, copayment, deductible and non-payable amounts reconcile.${deductibleNote} Coverage is separate from service validity.`}
    : {status:"inconsistent",patientResponsibility,patientBalance,unexplainedVariance:variance,rationale:`The claim figures do not reconcile.${deductibleNote} Review the policy, preauthorization, deductions and payment records; do not infer a clinical billing error.`};
}

export function auditBillTotal(item: Pick<AuditCase, "billAmount" | "caseType">, lines: ExtractedLine[]) {
  if (!lines.length) return {status:"unavailable" as const,declared:item.billAmount,lineSum:0,difference:0,rationale:"No extracted lines are available to compare with the declared bill total."};
  const lineSum = lines.reduce((sum, line) => sum + toCents(line.total), 0) / 100;
  const difference = (toCents(item.billAmount) - toCents(lineSum)) / 100;
  if (Math.abs(difference) <= AUDIT_TOLERANCE_RUPEES) return {status:"reconciled" as const,declared:item.billAmount,lineSum,difference:0,rationale:"The sum of extracted line totals matches the declared bill total."};
  const provisional = item.caseType === "Interim hospital bill";
  return {
    status: (provisional ? "provisional" : "mismatch") as "provisional" | "mismatch",
    declared:item.billAmount,lineSum,difference,
    rationale:`Extracted lines total ₹${lineSum.toFixed(2)} but the declared bill total is ₹${item.billAmount.toFixed(2)} (difference ₹${difference.toFixed(2)}). ${provisional ? "This is an interim bill, so the difference is provisional." : "Check for missed lines, taxes, discounts or an extraction error."}`,
  };
}

export function compareBillVersions(previous: BillVersion, current: BillVersion) {
  const previousById = new Map(previous.lines.map((line) => [line.lineId, line]));
  const currentById = new Map(current.lines.map((line) => [line.lineId, line]));
  type Change = {
    lineId:string; description:string; previousAmount?:number; currentAmount:number;
    difference:number; changeType:"unchanged"|"modified"|"added"|"removed"; changedFields:string[];
  };
  const changes: Change[] = current.lines.map((line) => {
    const prior = previousById.get(line.lineId);
    const changedFields = prior ? [
      prior.description !== line.description ? "description" : "",
      prior.quantity !== line.quantity ? "quantity" : "",
      toCents(prior.unitRate) !== toCents(line.unitRate) ? "unit rate" : "",
      toCents(prior.amount) !== toCents(line.amount) ? "amount" : "",
    ].filter(Boolean) : [];
    return {
      lineId: line.lineId, description: line.description, previousAmount: prior?.amount, currentAmount: line.amount,
      difference: prior ? (toCents(line.amount) - toCents(prior.amount)) / 100 : line.amount,
      changeType: prior ? (changedFields.length ? "modified" as const : "unchanged" as const) : "added" as const,
      changedFields,
    };
  });
  for (const line of previous.lines) {
    if (!currentById.has(line.lineId)) changes.push({
      lineId:line.lineId,description:line.description,previousAmount:line.amount,currentAmount:0,
      difference:-line.amount,changeType:"removed" as const,changedFields:[],
    });
  }
  const total = (version: BillVersion) => version.lines.reduce((sum, line) => sum + toCents(line.amount), 0) / 100;
  return {
    changes,
    previousTotal: total(previous),
    currentTotal: total(current),
    unresolvedMappings: current.lines.filter((line) => !previousById.has(line.lineId)).map((line) => line.lineId),
  };
}

export function summarizeAuditOutcome(checks: AuditCheck[]) {
  if (!checks.length) return "Insufficient evidence" as const;
  if (checks.some((item) => item.status === "confirmed")) return "Confirmed discrepancy" as const;
  if (checks.some((item) => item.status === "potential")) return "Potential discrepancy" as const;
  if (checks.some((item) => item.status === "insufficient_evidence")) return "Insufficient evidence" as const;
  return "Verified legitimate" as const;
}
