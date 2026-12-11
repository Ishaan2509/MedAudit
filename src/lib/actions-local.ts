// The complete set of workflow actions the UI can perform, bound to the framework-free engine.
// Used in two places:
//   * the browser demo (mock adapter) calls these directly;
//   * the Express API executes the very same functions against the database-backed snapshot.
// Keeping one implementation guarantees the API enforces exactly the rules the demo has always enforced.
import * as S from "./engine/store-core.ts";
import * as F from "./mock.ts";
import * as X from "./engine/extensions.ts";
import * as R from "./engine/reference-admin.ts";
import * as D from "./engine/documents-ext.ts";
import * as A from "./engine/assistance.ts";
import * as M from "./engine/reminders.ts";
import * as O from "./engine/operations.ts";
import * as T from "./engine/retention.ts";
import * as P from "./engine/payments.ts";

export const localActions = {
  // patient + intake workflow
  createAuditCase: F.createAuditCase,
  intakeDecision: F.intakeDecision,
  simulateDemoExtraction: F.simulateDemoExtraction,
  confirmLine: S.confirmLine,
  markLineUnknown: S.markLineUnknown,
  confirmExtraction: S.confirmExtraction,
  setConsent: S.setConsent,
  saveInsuranceDetails: S.saveInsuranceDetails,
  createEvidenceDocument: S.createEvidenceDocument,
  createBillVersion: S.createBillVersion,
  saveBillVersionLines: S.saveBillVersionLines,
  // analyst workbench
  runCaseAudit: S.runCaseAudit,
  correctBillLine: S.correctBillLine,
  validateLineQuantity: S.validateLineQuantity,
  addEvidenceLink: S.addEvidenceLink,
  createEvidenceRequest: S.createEvidenceRequest,
  resolveEvidenceRequest: S.resolveEvidenceRequest,
  recordAuditReview: S.recordAuditReview,
  updateFindingDecision: S.updateFindingDecision,
  addManualFinding: F.addManualFinding,
  setFindingResponse: F.setFindingResponse,
  escalateFinding: F.escalateFinding,
  setQualityChecklistItem: S.setQualityChecklistItem,
  completeQualityReview: S.completeQualityReview,
  updateCaseStatus: S.updateCaseStatus,
  updateCaseRouting: S.updateCaseRouting,
  prepareReport: S.prepareReport,
  // reference data administration
  createRateRule: S.createRateRule,
  createPackageRule: S.createPackageRule,
  reviewRateRule: S.reviewRateRule,
  reviewPackageRule: S.reviewPackageRule,
  updateEvidencePolicy: S.updateEvidencePolicy,
  createReferenceDocument: S.createReferenceDocument,
  // patient resolution
  selectPatientAction: F.selectPatientAction,
  saveDraftLetter: F.saveDraftLetter,
  approveDraftLetter: F.approveDraftLetter,
  recordExternalSubmission: S.recordExternalSubmission,
  recordExternalResponse: S.recordExternalResponse,
  recordCaseOutcome: S.recordCaseOutcome,
  // notifications
  markNotificationRead: S.markNotificationRead,
  markAllNotificationsRead: S.markAllNotificationsRead,
  // MVP additions (caregivers, feedback, policy terms, claim dates, deadline rules, extraction, access log)
  grantCaregiverAccess: X.grantCaregiverAccess,
  revokeCaregiverAccess: X.revokeCaregiverAccess,
  submitFeedback: X.submitFeedback,
  reviewFeedback: X.reviewFeedback,
  savePolicyTerms: X.savePolicyTerms,
  saveClaimTimeline: X.saveClaimTimeline,
  updateDeadlineRule: X.updateDeadlineRule,
  applyExtraction: X.applyExtraction,
  recordAccessEvent: X.recordAccessEvent,
  recordAutomationResult: X.recordAutomationResult,
  // reference data and scheme applicability (FR-014, FR-015, FR-038)
  createReferenceDataset: R.createReferenceDataset,
  recordReferenceImport: R.recordReferenceImport,
  reviewReferenceDataset: R.reviewReferenceDataset,
  retireReferenceDataset: R.retireReferenceDataset,
  setLineReferenceMatch: R.setLineReferenceMatch,
  clearLineReferenceMatch: R.clearLineReferenceMatch,
  setLineMedicine: R.setLineMedicine,
  saveSchemeContext: R.saveSchemeContext,
  // document classification and policy reading (FR-006, FR-020, FR-022)
  recordDocumentClassification: D.recordDocumentClassification,
  confirmDocumentType: D.confirmDocumentType,
  recordPolicyReading: D.recordPolicyReading,
  // financial assistance, negotiation support and safety (FR-028 – FR-032)
  saveAssistanceScreening: A.saveAssistanceScreening,
  clearAssistanceData: A.clearAssistanceData,
  saveHardshipRequest: A.saveHardshipRequest,
  approveHardshipLetter: A.approveHardshipLetter,
  savePaymentPlan: A.savePaymentPlan,
  updatePaymentPlanStatus: A.updatePaymentPlanStatus,
  grantNegotiationAuthorization: A.grantNegotiationAuthorization,
  revokeNegotiationAuthorization: A.revokeNegotiationAuthorization,
  recordOutboundCommunication: A.recordOutboundCommunication,
  raiseSafetyFlag: A.raiseSafetyFlag,
  handleSafetyFlag: A.handleSafetyFlag,
  recordReminders: M.recordReminders,
  // operations governance (PRD §5.2, §2.2, §10.4)
  assignCase: O.assignCase,
  updateStateRoute: O.updateStateRoute,
  approveStateRoute: O.approveStateRoute,
  disableStateRoute: O.disableStateRoute,
  verifySchemeRule: O.verifySchemeRule,
  setServiceNotice: O.setServiceNotice,
  // deletion and retention
  requestCaseDeletion: T.requestCaseDeletion,
  purgeCaseNow: T.purgeCaseNow,
  setLegalHold: T.setLegalHold,
  updateRetentionRule: T.updateRetentionRule,
  runRetention: T.runRetention,
  // expert-review fee
  setPaymentDue: P.setPaymentDue,
  recordPaymentOrder: P.recordPaymentOrder,
  markPaymentPaid: P.markPaymentPaid,
  waivePayment: P.waivePayment,
  recordRefund: P.recordRefund,
} as const;

export type LocalActions = typeof localActions;
export type ActionName = keyof LocalActions;
export const ACTION_NAMES = Object.keys(localActions) as ActionName[];
