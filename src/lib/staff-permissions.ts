// Staff sub-roles (PRD §5.2): which workflow actions each role may run. Enforced by the server; the browser uses the
// same table only to hide controls. Anything not listed here is case work open to every case-handling role.
import type { StaffRole } from "./engine/prd-types.ts";

const ADMIN_ONLY = new Set(["setServiceNotice", "recordRefund", "createReferenceDataset", "reviewReferenceDataset", "retireReferenceDataset", "updateDeadlineRule", "updateEvidencePolicy", "createRateRule", "createPackageRule", "reviewRateRule", "reviewPackageRule"]);
const GOVERNANCE = new Set(["updateStateRoute", "approveStateRoute", "disableStateRoute", "verifySchemeRule", "updateRetentionRule", "setLegalHold", "purgeCaseNow"]);
const ASSIGNMENT = new Set(["assignCase", "waivePayment"]);
/** Compliance reviewers audit; they do not change bill reviews or findings. */
const COMPLIANCE_ALLOWED = new Set([...GOVERNANCE, "handleSafetyFlag", "recordAccessEvent"]);
/** Case managers coordinate (assignment, communication, safety, intake), but do not decide audit outcomes. */
const CASE_MANAGER_BLOCKED = new Set(["recordAuditReview", "reviewFinding", "approveReport", "setQualityChecklistItem", "completeQualityReview", "runCaseAudit", "setLineReferenceMatch", "clearLineReferenceMatch"]);

export function staffMay(role: StaffRole | undefined, action: string): boolean {
  const r = role ?? "admin";
  if (r === "admin") return true;
  if (ADMIN_ONLY.has(action)) return false;
  if (GOVERNANCE.has(action)) return r === "compliance";
  if (r === "compliance") return COMPLIANCE_ALLOWED.has(action);
  if (ASSIGNMENT.has(action)) return r === "case manager";
  if (r === "case manager") return !CASE_MANAGER_BLOCKED.has(action);
  return true; // analyst, insurance specialist: case work
}

/** Analysts and insurance specialists work only on cases assigned to them, plus unassigned ones in the shared queue. */
export function staffSeesCase(role: StaffRole | undefined, userId: string, assignedStaffIds: string[] | undefined) {
  const r = role ?? "admin";
  if (r === "admin" || r === "compliance" || r === "case manager") return true;
  return !assignedStaffIds?.length || assignedStaffIds.includes(userId);
}
