import type { AuditCheck, AuditCheckType, Finding } from "./domain/types";
import type { FindingClass } from "./engine/prd-types";

/**
 * Patient-facing names for internal check types. Internal terms such as "phantom billing" or "upcoding"
 * imply wrongdoing and must not be shown to patients before compliance-approved wording exists (PRD §10.2).
 */
const CHECK_LABELS: Record<AuditCheckType, string> = {
  arithmetic: "Arithmetic of the line",
  duplicate: "Possible repeated entry",
  "incorrect quantity": "Quantity against records",
  "incorrect pricing": "Rate against approved tariff",
  "package overlap": "Package inclusion",
  unbundling: "Package inclusion (separate billing)",
  upcoding: "Code-level review",
  "phantom billing": "Service-delivery records",
  "incorrect duration": "Duration against records",
  "medical necessity": "Clinical review",
  "evidence completeness": "Supporting records",
  "insurance reconciliation": "Insurance figures",
  "regulated price": "Notified medicine price",
  "scheme tariff": "Scheme rate (where it applies)",
};

export function checkLabel(type: string) {
  return (CHECK_LABELS as Record<string, string>)[type] ?? "Evidence check";
}

export const OUTCOME_HELP: Record<string, string> = {
  "Verified legitimate": "The records we have support this charge.",
  "Confirmed discrepancy": "The records show a difference that a reviewer confirmed.",
  "Potential discrepancy": "Something may not match. It needs a closer look and is not a conclusion.",
  "Insufficient evidence": "We do not have enough records to decide. This does not mean the charge is wrong.",
};

// ───────── Finding taxonomy (PRD FR-017, §8.1) ─────────

const CLASS_BY_CHECK: Record<AuditCheckType, FindingClass> = {
  arithmetic: "Arithmetic error",
  duplicate: "Duplicate / quantity anomaly",
  "incorrect quantity": "Duplicate / quantity anomaly",
  "incorrect duration": "Duplicate / quantity anomaly",
  "phantom billing": "Possible documentation mismatch",
  "evidence completeness": "Possible documentation mismatch",
  "package overlap": "Policy / authorization mismatch",
  unbundling: "Policy / authorization mismatch",
  "insurance reconciliation": "Policy / authorization mismatch",
  "incorrect pricing": "Policy / authorization mismatch",
  "scheme tariff": "Policy / authorization mismatch",
  "regulated price": "Applicable regulated-price issue",
  upcoding: "Insufficient evidence",
  "medical necessity": "Insufficient evidence",
};

/** The PRD class of one automated check result. Anything without enough evidence is "Insufficient evidence". */
export function checkClass(check: Pick<AuditCheck, "type" | "status" | "inputs">): FindingClass {
  if (check.status === "insufficient_evidence") return "Insufficient evidence";
  if (check.inputs?.informational) return "Indicative pricing anomaly";
  return CLASS_BY_CHECK[check.type] ?? "Insufficient evidence";
}

/** The PRD class of a finding, from its outcome and category (findings created by analysts use free-text categories). */
export function findingClass(finding: Pick<Finding, "category" | "outcome" | "title">): FindingClass {
  if (finding.outcome === "Insufficient evidence") return "Insufficient evidence";
  const text = `${finding.category} ${finding.title}`.toLowerCase();
  if (/arithmetic|calculation|total|sum|tax/.test(text)) return "Arithmetic error";
  if (/duplicate|repeat|quantity|duration|days/.test(text)) return "Duplicate / quantity anomaly";
  if (/notified|nppa|ceiling|regulated|mrp/.test(text)) return "Applicable regulated-price issue";
  if (/indicative|market|benchmark|range/.test(text)) return "Indicative pricing anomaly";
  if (/package|policy|authori|insur|claim|deduct|tariff|pricing|rate|scheme|cghs|pm-jay/.test(text)) return "Policy / authorization mismatch";
  if (/document|record|evidence|prescription|not found|delivery/.test(text)) return "Possible documentation mismatch";
  return "Insufficient evidence";
}

/** Allowed wording per class (PRD §8.1). Reports use these sentences; stronger words need compliance approval. */
export const FINDING_CLASS_WORDING: Record<FindingClass, string> = {
  "Arithmetic error": "The line total does not match quantity × unit rate.",
  "Duplicate / quantity anomaly": "These lines may be duplicates, or the quantity may not match the records; please confirm whether all services were performed.",
  "Possible documentation mismatch": "We could not match this item in the documents provided.",
  "Policy / authorization mismatch": "This charge or deduction may require explanation against the applicable policy, package or authorization.",
  "Applicable regulated-price issue": "This may exceed the applicable notified price; verify the product match and invoice basis.",
  "Indicative pricing anomaly": "This price is above the available reference; the difference alone does not establish an error.",
  "Insufficient evidence": "More information is required before this item can be assessed.",
};

/** Recommended next action per class (FR-017: every finding carries one). */
export const FINDING_CLASS_NEXT_ACTION: Record<FindingClass, string> = {
  "Arithmetic error": "Ask the hospital billing desk to recalculate and correct the line.",
  "Duplicate / quantity anomaly": "Ask the hospital to confirm whether each service was performed, with the supporting records.",
  "Possible documentation mismatch": "Ask for the order, prescription or record that supports this item.",
  "Policy / authorization mismatch": "Ask the hospital or insurer to explain the charge or deduction against the policy, package or approval.",
  "Applicable regulated-price issue": "Ask the hospital to confirm the product and invoice price against the notified ceiling price.",
  "Indicative pricing anomaly": "You may ask for an explanation of the price; the difference alone is not an error.",
  "Insufficient evidence": "Upload or request the missing records so the item can be assessed.",
};
