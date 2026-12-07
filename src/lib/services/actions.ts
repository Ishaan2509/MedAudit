import { act } from "../actions";
import { localActions } from "../actions-local";
import { API_MODE, grantCaregiverRemote } from "../remote";
// Async facade over every state-changing workflow action (see src/lib/actions.ts).
export const addEvidenceLink = act.addEvidenceLink;
export const addManualFinding = act.addManualFinding;
export const approveDraftLetter = act.approveDraftLetter;
export const completeQualityReview = act.completeQualityReview;
export const confirmExtraction = act.confirmExtraction;
export const confirmLine = act.confirmLine;
export const correctBillLine = act.correctBillLine;
export const createAuditCase = act.createAuditCase;
export const createBillVersion = act.createBillVersion;
export const createEvidenceDocument = act.createEvidenceDocument;
export const createEvidenceRequest = act.createEvidenceRequest;
export const createPackageRule = act.createPackageRule;
export const createRateRule = act.createRateRule;
export const createReferenceDocument = act.createReferenceDocument;
export const escalateFinding = act.escalateFinding;
export const intakeDecision = act.intakeDecision;
export const markAllNotificationsRead = act.markAllNotificationsRead;
export const markLineUnknown = act.markLineUnknown;
export const markNotificationRead = act.markNotificationRead;
export const prepareReport = act.prepareReport;
export const recordAuditReview = act.recordAuditReview;
export const recordCaseOutcome = act.recordCaseOutcome;
export const recordExternalResponse = act.recordExternalResponse;
export const recordExternalSubmission = act.recordExternalSubmission;
export const resolveEvidenceRequest = act.resolveEvidenceRequest;
export const reviewPackageRule = act.reviewPackageRule;
export const reviewRateRule = act.reviewRateRule;
export const runCaseAudit = act.runCaseAudit;
export const saveBillVersionLines = act.saveBillVersionLines;
export const saveDraftLetter = act.saveDraftLetter;
export const saveInsuranceDetails = act.saveInsuranceDetails;
export const selectPatientAction = act.selectPatientAction;
export const setConsent = act.setConsent;
export const setFindingResponse = act.setFindingResponse;
export const setQualityChecklistItem = act.setQualityChecklistItem;
export const simulateDemoExtraction = act.simulateDemoExtraction;
export const updateCaseRouting = act.updateCaseRouting;
export const updateCaseStatus = act.updateCaseStatus;
export const updateEvidencePolicy = act.updateEvidencePolicy;
export const updateFindingDecision = act.updateFindingDecision;
export const validateLineQuantity = act.validateLineQuantity;
export const setCaseStatus = act.updateCaseStatus;
export const revokeCaregiverAccess = act.revokeCaregiverAccess;
export const submitFeedback = act.submitFeedback;
export const reviewFeedback = act.reviewFeedback;
export const savePolicyTerms = act.savePolicyTerms;
export const saveClaimTimeline = act.saveClaimTimeline;
export const updateDeadlineRule = act.updateDeadlineRule;
export const applyExtraction = act.applyExtraction;

/**
 * Shares one case with another person's MedAudit account (PRD FR-004). In API mode the server finds the account by
 * mobile number and records the grant; in the browser demo there are no other accounts, so a demo caregiver is recorded.
 */
export async function grantCaregiver(input: { caseId: string; mobile: string; relationship: string; expiresAt: string; attestation: boolean; actor: string; actorId: string }) {
  const digits = input.mobile.replace(/\D/g, "").slice(-10);
  if (!/^[6-9]\d{9}$/.test(digits)) return { ok: false, message: "Enter a valid 10-digit Indian mobile number" };
  if (API_MODE) return grantCaregiverRemote(input.caseId, { mobile: digits, relationship: input.relationship, expiresAt: input.expiresAt, attestation: input.attestation });
  return localActions.grantCaregiverAccess({
    caseId: input.caseId, caregiverId: `user-${digits}`, caregiverName: "Demo caregiver", mobileHint: `+91 ${digits.slice(0, 2)}••• ••${digits.slice(-3)}`,
    relationship: input.relationship, expiresAt: input.expiresAt, attestation: input.attestation, actor: input.actor, actorId: input.actorId,
  });
}
