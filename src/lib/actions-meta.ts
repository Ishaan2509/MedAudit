// Authorization metadata for every workflow action (pure data; no React, no I/O).
// The server consults this table before running an action. The browser never decides who may do what.
import type { ActionName } from "./actions-local.ts";

/** "admin" manages the public website only: it has no access to cases, so no action lists it. */
export type Role = "patient" | "staff" | "admin";
export interface AuthUser {
  /** What a website admin may manage, while acting as admin. */
  adminRole?: import("./cms/schema.ts").AdminRole;
  id: string; name: string;
  /** The role this session is acting as. Every permission check uses this one. */
  role: Role;
  /** Every role the account holds (the person can switch between them without signing out). Absent on internal system users. */
  roles?: Role[];
  /** Staff sub-role while acting as staff; absent = admin (accounts made before roles). */
  staffRole?: import("./engine/prd-types.ts").StaffRole;
}

type Args = unknown[];
const obj = (value: unknown): Record<string, unknown> => (value && typeof value === "object" ? value as Record<string, unknown> : {});

export interface ActionMeta {
  roles: Role[];
  /** Where the case id is found in the arguments. Patients may only touch their own cases. */
  caseId?: (args: Args) => string | undefined;
  /** For actions keyed by a bill version id instead of a case id. */
  versionId?: (args: Args) => string | undefined;
  /** For actions keyed by a notification id. */
  notificationId?: (args: Args) => string | undefined;
  /** For actions keyed by a finding id (ownership is resolved through the finding's case). */
  findingId?: (args: Args) => string | undefined;
  /** Only the account owner may call it; caregivers with delegated access may not (consent and access management). */
  ownerOnly?: boolean;
  /** Not callable through POST /actions; the server runs it itself after its own checks (e.g. resolving a user by email). */
  internal?: boolean;
  /** Overwrite identity-bearing arguments with the authenticated user, so a client cannot act as someone else. */
  inject?: (args: Args, user: AuthUser) => Args;
}

const first = (args: Args) => (typeof args[0] === "string" ? args[0] : undefined);
const inputCase = (args: Args) => { const v = obj(args[0]).caseId; return typeof v === "string" ? v : undefined; };
const withInput = (key: string) => (args: Args, user: AuthUser): Args => [{ ...obj(args[0]), [key]: user.name }, ...args.slice(1)];
const atIndex = (index: number) => (args: Args, user: AuthUser): Args => { const next = [...args]; while (next.length < index) next.push(undefined); next[index] = user.name; return next; };

const PATIENT: Role[] = ["patient"];
const STAFF: Role[] = ["staff"];
const BOTH: Role[] = ["patient", "staff"];

export const ACTION_META: Record<ActionName, ActionMeta> = {
  // ── patient + intake workflow ──
  createAuditCase: { roles: PATIENT, inject: (args, user) => [{ ...obj(args[0]), ownerId: user.id }] },
  intakeDecision: { roles: STAFF, caseId: first },
  simulateDemoExtraction: { roles: BOTH, caseId: first },
  confirmLine: { roles: PATIENT, caseId: first },
  markLineUnknown: { roles: PATIENT, caseId: first },
  confirmExtraction: { roles: PATIENT, caseId: first },
  setConsent: { roles: PATIENT, caseId: inputCase, ownerOnly: true, inject: withInput("actor") },
  saveInsuranceDetails: { roles: PATIENT, caseId: inputCase },
  createEvidenceDocument: { roles: BOTH, caseId: inputCase, inject: withInput("actor") },
  createBillVersion: { roles: PATIENT, caseId: inputCase, inject: withInput("actor") },
  saveBillVersionLines: { roles: PATIENT, versionId: (args) => { const v = obj(args[0]).versionId; return typeof v === "string" ? v : undefined; }, inject: withInput("actor") },
  // ── analyst workbench ──
  // Patients may trigger the automated checks on their own case (the demo has always allowed this); the actor is always the rules engine.
  runCaseAudit: { roles: STAFF, caseId: first, inject: (args) => [args[0]] },
  correctBillLine: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  validateLineQuantity: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  addEvidenceLink: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  createEvidenceRequest: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  resolveEvidenceRequest: { roles: STAFF, inject: withInput("actor") },
  recordAuditReview: { roles: STAFF, caseId: inputCase, inject: withInput("reviewer") },
  updateFindingDecision: { roles: STAFF, inject: atIndex(3) },
  addManualFinding: { roles: STAFF, caseId: first, inject: atIndex(2) },
  setFindingResponse: { roles: PATIENT, findingId: first },
  escalateFinding: { roles: STAFF, inject: atIndex(4) },
  setQualityChecklistItem: { roles: STAFF, caseId: first },
  completeQualityReview: { roles: STAFF, caseId: first, inject: atIndex(1) },
  updateCaseStatus: { roles: STAFF, caseId: first },
  updateCaseRouting: { roles: STAFF, caseId: inputCase },
  prepareReport: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  // ── reference-data administration ──
  createRateRule: { roles: STAFF },
  createPackageRule: { roles: STAFF },
  reviewRateRule: { roles: STAFF, inject: withInput("actor") },
  reviewPackageRule: { roles: STAFF, inject: withInput("actor") },
  updateEvidencePolicy: { roles: STAFF },
  createReferenceDocument: { roles: STAFF, inject: withInput("actor") },
  // ── patient resolution ──
  selectPatientAction: { roles: PATIENT, caseId: first },
  saveDraftLetter: { roles: PATIENT, caseId: first },
  approveDraftLetter: { roles: PATIENT, caseId: first },
  recordExternalSubmission: { roles: PATIENT, caseId: inputCase, inject: withInput("actor") },
  recordExternalResponse: { roles: PATIENT, caseId: first, inject: atIndex(3) },
  recordCaseOutcome: { roles: PATIENT, caseId: inputCase, inject: withInput("actor") },
  // ── notifications ──
  markNotificationRead: { roles: BOTH, notificationId: first },
  markAllNotificationsRead: { roles: BOTH, inject: (_args, user) => [user.id] },
  // ── MVP additions ──
  grantCaregiverAccess: { roles: PATIENT, caseId: inputCase, ownerOnly: true, internal: true, inject: (args, user) => [{ ...obj(args[0]), actor: user.name, actorId: user.id }] },
  revokeCaregiverAccess: { roles: PATIENT, caseId: inputCase, ownerOnly: true, inject: withInput("actor") },
  submitFeedback: { roles: PATIENT, caseId: inputCase, inject: withInput("actor") },
  reviewFeedback: { roles: STAFF, inject: withInput("actor") },
  savePolicyTerms: { roles: BOTH, caseId: inputCase, inject: (args, user) => [{ ...obj(args[0]), actor: user.name, role: user.role }] },
  saveClaimTimeline: { roles: BOTH, caseId: inputCase, inject: withInput("actor") },
  updateDeadlineRule: { roles: STAFF, inject: withInput("actor") },
  // Analysts may type lines from the bill; only the server's own extraction service may record "ai" rows.
  applyExtraction: { roles: STAFF, caseId: inputCase, inject: (args, user) => [{ ...obj(args[0]), actor: user.name, source: "analyst", model: undefined }] },
  recordAccessEvent: { roles: STAFF, internal: true },
  recordAutomationResult: { roles: STAFF, internal: true },
  // ── reference data (FR-014, FR-015, FR-038) ──
  createReferenceDataset: { roles: STAFF, inject: withInput("actor") },
  // Entries are written by PUT /reference/datasets/:id/entries, which then records the import itself.
  recordReferenceImport: { roles: STAFF, internal: true },
  reviewReferenceDataset: { roles: STAFF, inject: withInput("actor") },
  retireReferenceDataset: { roles: STAFF, inject: withInput("actor") },
  setLineReferenceMatch: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  clearLineReferenceMatch: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  setLineMedicine: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  saveSchemeContext: { roles: BOTH, caseId: inputCase, inject: (args, user) => [{ ...obj(args[0]), actor: user.name, role: user.role }] },
  // ── documents (FR-006, FR-020, FR-022) ──
  recordDocumentClassification: { roles: STAFF, internal: true },
  // The engine checks the patient's access to the document's case with the injected id.
  confirmDocumentType: { roles: BOTH, inject: (args, user) => [{ ...obj(args[0]), actor: user.name, actorId: user.id, role: user.role }] },
  recordPolicyReading: { roles: STAFF, internal: true },
  // ── financial assistance (FR-028 – FR-032) and safety ──
  saveAssistanceScreening: { roles: PATIENT, caseId: inputCase, ownerOnly: true, inject: withInput("actor") },
  clearAssistanceData: { roles: PATIENT, caseId: inputCase, ownerOnly: true, inject: withInput("actor") },
  saveHardshipRequest: { roles: PATIENT, caseId: inputCase, inject: withInput("actor") },
  approveHardshipLetter: { roles: PATIENT, caseId: inputCase, inject: withInput("actor") },
  savePaymentPlan: { roles: PATIENT, caseId: inputCase, inject: withInput("actor") },
  updatePaymentPlanStatus: { roles: PATIENT, caseId: inputCase, inject: withInput("actor") },
  grantNegotiationAuthorization: { roles: PATIENT, caseId: inputCase, ownerOnly: true, inject: withInput("actor") },
  revokeNegotiationAuthorization: { roles: PATIENT, caseId: inputCase, ownerOnly: true, inject: withInput("actor") },
  recordOutboundCommunication: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  raiseSafetyFlag: { roles: PATIENT, caseId: inputCase, inject: withInput("actor") },
  handleSafetyFlag: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  recordReminders: { roles: STAFF, internal: true },
  assignCase: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  updateStateRoute: { roles: STAFF, inject: withInput("actor") },
  approveStateRoute: { roles: STAFF, inject: withInput("actor") },
  disableStateRoute: { roles: STAFF, inject: withInput("actor") },
  verifySchemeRule: { roles: STAFF, inject: withInput("actor") },
  setServiceNotice: { roles: STAFF, inject: withInput("actor") },
  requestCaseDeletion: { roles: PATIENT, caseId: inputCase, ownerOnly: true, inject: withInput("actor") },
  purgeCaseNow: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  setLegalHold: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  updateRetentionRule: { roles: STAFF, inject: withInput("actor") },
  runRetention: { roles: STAFF, internal: true },
  setPaymentDue: { roles: STAFF, internal: true },
  recordPaymentOrder: { roles: STAFF, internal: true },
  markPaymentPaid: { roles: STAFF, internal: true },
  waivePayment: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
  recordRefund: { roles: STAFF, caseId: inputCase, inject: withInput("actor") },
};
