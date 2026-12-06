import type { AuditCheckType } from "./domain/types";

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
