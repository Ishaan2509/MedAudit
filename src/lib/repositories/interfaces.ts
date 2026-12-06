import type {
  AuditCase, AuditCheck, AuditDocument, AuditReportSnapshot, AuditReview, BillVersion,
  CaseEvent, CaseStatus, EvidenceLink, EvidenceRequest, Finding, Notification,
  PackageRule, RateRule, StoreSnapshot,
} from "../domain/types";
import type { AsyncOperation, UploadProgress } from "../api/types";

export type MaybePromise<T> = T | Promise<T>;

export interface RepositoryState {
  getSnapshot(): StoreSnapshot;
  getServerSnapshot(): StoreSnapshot;
  subscribe(listener: () => void): () => void;
  initialize(): MaybePromise<void>;
  reset(): void;
}

export interface CaseRepository extends RepositoryState {
  listCases(): MaybePromise<AuditCase[]>;
  getCase(caseId: string): MaybePromise<AuditCase | undefined>;
  createCase(input: {
    caseType: AuditCase["caseType"];
    patient: string;
    hospital: string;
    city: string;
    treatment: string;
    billAmount: number;
    payer?: string;
    policyNumber?: string;
  }): MaybePromise<AuditCase>;
  updateCase(caseId: string, changes: Partial<Pick<AuditCase, "hospital" | "city" | "treatment" | "billAmount" | "priority">>): MaybePromise<AuditCase>;
  updateCaseStatus(caseId: string, status: CaseStatus, nextAction: string, detail?: string): MaybePromise<void>;
  assignCase(caseId: string, analystId: string): MaybePromise<AuditCase>;
  getCaseHistory(caseId: string): MaybePromise<CaseEvent[]>;
}

export interface DocumentRepository {
  listDocuments(caseId?: string): MaybePromise<AuditDocument[]>;
  uploadDocument(input: {
    caseId: string;
    file: File;
    onProgress?: (progress: UploadProgress) => void;
    signal?: AbortSignal;
  }): MaybePromise<AsyncOperation<AuditDocument>>;
  getDocument(documentId: string): MaybePromise<AuditDocument | undefined>;
  deleteDocument(documentId: string): MaybePromise<void>;
  getDocumentPreview(documentId: string): MaybePromise<{ url: string; contentType: string; expiresAt?: string } | undefined>;
  getExtraction(documentId: string): MaybePromise<AsyncOperation<unknown> | undefined>;
  confirmExtraction(caseId: string, corrections: Array<{ lineId: string; quantity?: number; description?: string }>): MaybePromise<void>;
}

export interface EvidenceRepository {
  getEvidenceLinks(caseId: string, lineId?: string): MaybePromise<EvidenceLink[]>;
  createEvidenceLink(input: Omit<EvidenceLink, "id" | "createdAt">): MaybePromise<EvidenceLink>;
  createEvidenceRequest(input: Omit<EvidenceRequest, "id" | "status" | "createdAt">): MaybePromise<EvidenceRequest>;
  resolveEvidenceRequest(input: { requestId: string; status: EvidenceRequest["status"]; reason: string }): MaybePromise<EvidenceRequest>;
}

export interface AuditRepository {
  startAudit(caseId: string): MaybePromise<AsyncOperation<{ runId: string }>>;
  getAuditRun(auditRunId: string): MaybePromise<AsyncOperation<AuditCheck[]>>;
  getAuditResults(caseId: string): MaybePromise<AuditCheck[]>;
  getLineAuditResult(lineId: string): MaybePromise<AuditCheck[]>;
}

export interface FindingRepository {
  listFindings(caseId?: string): MaybePromise<Finding[]>;
  getFinding(findingId: string): MaybePromise<Finding | undefined>;
  updateFindingDecision(input: { findingId: string; decision: Finding["status"]; rationale: string }): MaybePromise<Finding>;
  addManualFinding(input: Omit<Finding, "id" | "history">): MaybePromise<Finding>;
  escalateFinding(input: { findingId: string; category: string; reason: string; team: string }): MaybePromise<Finding>;
}

export interface ReviewRepository {
  recordReview(input: Omit<AuditReview, "id" | "timestamp">): MaybePromise<AuditReview>;
  getReviewHistory(caseId: string): MaybePromise<AuditReview[]>;
  completeQualityReview(input: { caseId: string; reviewer: string }): MaybePromise<void>;
}

export interface ReportRepository {
  prepareReport(caseId: string): MaybePromise<AsyncOperation<AuditReportSnapshot>>;
  approveReport(caseId: string): MaybePromise<AuditReportSnapshot>;
  getReport(caseId: string): MaybePromise<AuditReportSnapshot | undefined>;
  getReportVersion(reportId: string): MaybePromise<AuditReportSnapshot | undefined>;
  exportReport(reportId: string): MaybePromise<{ url: string; expiresAt: string }>;
  listBillVersions(caseId: string): MaybePromise<BillVersion[]>;
}

export interface InsuranceRepository {
  getInsuranceReview(caseId: string): MaybePromise<AuditCase["insurance"]>;
  reconcileInsurance(caseId: string): MaybePromise<AuditCase["insurance"]>;
}

export interface NotificationRepository {
  listNotifications(recipientId?: string): MaybePromise<Notification[]>;
  markNotificationRead(notificationId: string): MaybePromise<void>;
  markAllNotificationsRead(): MaybePromise<void>;
}

export interface ReferenceDataRepository {
  listRateRules(): MaybePromise<RateRule[]>;
  listPackageRules(): MaybePromise<PackageRule[]>;
  createRateRule(input: Omit<RateRule, "id" | "status">): MaybePromise<RateRule>;
  createPackageRule(input: Omit<PackageRule, "id" | "status">): MaybePromise<PackageRule>;
  reviewRateRule(input: { ruleId: string; decision: "approve" | "reject"; reviewer: string; rationale: string }): MaybePromise<RateRule>;
  reviewPackageRule(input: { ruleId: string; decision: "approve" | "reject"; reviewer: string; rationale: string }): MaybePromise<PackageRule>;
}

export interface AppRepository {
  readonly mode: "mock" | "api";
  cases: CaseRepository;
  documents: DocumentRepository;
  evidence: EvidenceRepository;
  audit: AuditRepository;
  findings: FindingRepository;
  reviews: ReviewRepository;
  reports: ReportRepository;
  insurance: InsuranceRepository;
  notifications: NotificationRepository;
  referenceData: ReferenceDataRepository;
}
