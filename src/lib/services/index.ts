export * from "./cases";
export * from "./documents";
export * from "./evidence";
export * from "./audit";
export * from "./findings";
export * from "./reviews";
export * from "./reports";
export * from "./insurance";
export * from "./notifications";
export * from "./reference-data";
export * from "./users";
export * from "./actions";
export {
  formatINR, formatTimestamp, now, statusNextAction, resetMockState, useLineItems, useAuditLogs, useBillVersions, useLineCorrections, CASE_OUTCOME_OPTIONS, REFERENCE_LIBRARY_CASE_ID, dateOnly, parseTimestamp, compareTimestampsDesc, todayIST, validateUploadFile, manualTransitions, hasCaseAccess, POLICY_TERM_FIELDS, DEFAULT_DEADLINE_RULES, PROTECTED_STATUSES, canonicalEvidenceType, CONSENT_NOTICE_VERSION,
} from "../repositories";
export { CAREGIVER_RELATIONSHIPS, FEEDBACK_TYPES, CHARGE_CATEGORIES, EXTRACTION_CONFIDENCE_THRESHOLD } from "../engine/extensions";
export { INSURER_DEDUCTION_REASONS_ACTION, INSURER_GRIEVANCE_ACTION, INSURED_CASE_TYPES } from "../mock";
export { useSession, setSession, DEMO_PATIENT, DEMO_STAFF, DEMO_REVIEWER } from "../session";
export type { Session } from "../session";
import { repository } from "../repositories";

export function initializeServices() {
  return repository.initialize();
}
export type {
  ActionResult, AuditCase, AuditCheck, AuditDocument, AuditOutcome, AuditReportSnapshot,
  AuditReview, BillVersion, CaseEvent, CaseOutcomeValue, CaseStatus, ChargeCategory,
  EvidenceLink, EvidencePolicy, EvidenceRequest, ExtractedLine, Finding, InsuranceReview,
  LineCorrection, ConsentPurpose, NormalizedService, Notification, PackageRule, RateRule, StoreSnapshot,
  CaregiverGrant, ClaimTimeline, DeadlineRule, FeedbackItem, PolicyTerm, PolicyTermKey, PolicyTerms,
} from "../domain/types";
export type {
  AppRepository, AuditRepository, CaseRepository, DocumentRepository, EvidenceRepository,
  FindingRepository, InsuranceRepository, NotificationRepository, ReferenceDataRepository,
  ReportRepository, ReviewRepository,
} from "../repositories/interfaces";
