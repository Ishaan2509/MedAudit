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
  formatINR, formatTimestamp, now, statusNextAction, resetMockState, useLineItems, useAuditLogs, useBillVersions, useLineCorrections, CASE_OUTCOME_OPTIONS, REFERENCE_LIBRARY_CASE_ID, dateOnly, parseTimestamp, compareTimestampsDesc, todayIST, validateUploadFile, manualTransitions, PROTECTED_STATUSES, canonicalEvidenceType, CONSENT_NOTICE_VERSION,
} from "../repositories";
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
} from "../domain/types";
export type {
  AppRepository, AuditRepository, CaseRepository, DocumentRepository, EvidenceRepository,
  FindingRepository, InsuranceRepository, NotificationRepository, ReferenceDataRepository,
  ReportRepository, ReviewRepository,
} from "../repositories/interfaces";
