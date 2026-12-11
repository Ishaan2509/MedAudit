// ENGINE CORE — framework-free workflow state machine shared by the browser demo store and the Express API.
// Do not import React, Next.js or browser-only modules here. React hooks live in ../store.ts.
import { AUDIT_TOLERANCE_RUPEES, assessSchemeCoverage, auditBill, auditBillTotal, isoDate, reconcileInsurance } from "../audit.ts";
import { createMemoryReference, referenceLookup, setReferenceProvider, type ReferenceEntry } from "./reference-lookup.ts";
import { DEMO_REFERENCE_DATASETS, DEMO_REFERENCE_ENTRIES } from "./reference-demo.ts";
import { DEFAULT_SCHEME_RULES } from "./scheme-data.ts";
import { DEFAULT_STATE_ROUTES } from "./state-routes-data.ts";
import { DEFAULT_RETENTION_RULES } from "./retention-data.ts";
import type {
  AssistanceRecord, CasePayment, DocumentClassification, MedicineIdentity, NegotiationAuthorization, OutboundCommunication,
  ReferenceDataset, ReferenceMatch, RetentionRule, SafetyFlag, SchemeContext, SchemeRule, StateLegalRoute,
} from "./prd-types.ts";
export type * from "./prd-types.ts";

export type CaseStatus =
  | "Draft" | "Submitted / Intake Pending" | "Documents Received"
  | "Needs User Confirmation" | "Under Automated Review" | "Expert Review"
  | "Report Pending Approval" | "Report Ready" | "Action Selected"
  | "Awaiting External Response" | "More Information Required"
  | "Intake Rejected" | "Resolved" | "Closed — No Action";

export type ChargeCategory =
  | "Laboratory tests" | "Radiology / imaging" | "Medicines" | "Consumables"
  | "Surgery" | "ICU charges" | "Room charges" | "Doctor visits"
  | "Physiotherapy" | "Blood transfusion" | "Implants / devices"
  | "Packages" | "Other";

export type AuditOutcome =
  | "Verified legitimate" | "Confirmed discrepancy"
  | "Potential discrepancy" | "Insufficient evidence";

export type AuditCheckType =
  | "arithmetic" | "duplicate" | "unbundling" | "upcoding"
  | "incorrect quantity" | "phantom billing" | "incorrect pricing"
  | "medical necessity" | "incorrect duration" | "package overlap"
  | "evidence completeness" | "insurance reconciliation"
  | "regulated price" | "scheme tariff";

export interface NormalizedService {
  concept: string;
  codeSystem?: string;
  mappedCode?: string;
  confidence: number;
  source: string;
  rationale: string;
}

export interface EvidencePolicy {
  id: string;
  category: ChargeCategory;
  version: string;
  requiredDocumentTypes: string[];
  additionalChecks: string[];
  active: boolean;
}

export interface EvidenceLink {
  id: string;
  caseId: string;
  lineId: string;
  documentId: string;
  relationship: "supporting" | "contradictory" | "related";
  evidenceType: string;
  pageNumber?: number;
  recordReference?: string;
  timestamp?: string;
  extractedText?: string;
  extractedFields: Record<string, string | number | boolean | null>;
  matchReason: string;
  confidence: number;
  reviewStatus: "pending" | "accepted" | "rejected";
  quantityUnit?: string;
  serviceEventType?: "prescribed" | "issued" | "administered" | "returned" | "wasted" | "performed" | "occupied" | "transferred" | "discharged" | "credited";
  createdAt: string;
  createdBy: string;
}

export interface EvidenceRequest {
  id: string;
  caseId: string;
  lineId: string;
  evidenceType: string;
  reason: string;
  status: "requested" | "provided" | "not available" | "not applicable";
  createdAt: string;
  resolvedDocumentId?: string;
  resolutionReason?: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface AuditCheck {
  id: string;
  runId: string;
  caseId: string;
  lineId: string;
  type: AuditCheckType;
  ruleId: string;
  ruleVersion: string;
  status: "passed" | "potential" | "confirmed" | "insufficient_evidence" | "not_applicable";
  outcome: AuditOutcome;
  inputs: Record<string, string | number | boolean | null>;
  rationale: string;
  amountAtIssue?: number;
  evidenceLinkIds: string[];
  confidence: number;
  executedAt: string;
}

export interface AuditReview {
  id: string;
  caseId: string;
  lineId: string;
  reviewer: string;
  reviewerRole: "analyst" | "clinician" | "coding specialist" | "patient";
  decision: AuditOutcome;
  rationale: string;
  overrideOf?: AuditOutcome;
  auditRunId?: string;
  /** For a confirmed discrepancy: the rupee amount the reviewer found to be at issue on this line. */
  amountAtIssue?: number;
  timestamp: string;
}

export interface RateRule {
  id: string;
  version: string;
  hospital: string;
  payer?: string;
  serviceCode?: string;
  category: ChargeCategory;
  rate: number;
  unit: string;
  effectiveFrom: string;
  effectiveTo?: string;
  sourceDocumentId: string;
  sourceReference?: string;
  status: "draft" | "approved" | "expired";
  conditions: string[];
  reviewedBy?: string;
  reviewedAt?: string;
  reviewRationale?: string;
  draftedBy?: string;
}

export interface PackageRule {
  id: string;
  version: string;
  hospital: string;
  payer?: string;
  packageId: string;
  packageName: string;
  effectiveFrom: string;
  effectiveTo?: string;
  includedCodes: string[];
  includedCategories: ChargeCategory[];
  exclusions: string[];
  permittedExceptions: string[];
  sourceDocumentId: string;
  sourceReference?: string;
  status: "draft" | "approved" | "expired";
  reviewedBy?: string;
  reviewedAt?: string;
  reviewRationale?: string;
  draftedBy?: string;
}

export interface BillVersion {
  id: string;
  caseId: string;
  documentId: string;
  version: number;
  kind: "original" | "revised" | "credit note" | "reversal" | "refund" | "claim resubmission";
  createdAt: string;
  createdBy: string;
  reason?: string;
  extractionStatus?: "pending" | "complete";
  lines: Array<{ lineId: string; description: string; code?: string; quantity: number; unit: string; unitRate: number; amount: number; adjustmentForLineId?: string; sourceReference?: string }>;
}

export interface AuditReportSnapshot {
  id: string;
  caseId: string;
  version: number;
  approvedAt: string;
  approvedBy: string;
  explanatoryWording: string;
  lines: Array<{
    lineId: string;
    description: string;
    quantity: number;
    unitRate: number;
    amount: number;
    outcome?: AuditOutcome;
    automatedOutcome?: AuditOutcome;
    amountAtIssue?: number;
    rationale?: string;
    checks: AuditCheck[];
    evidence: EvidenceLink[];
    review?: AuditReview;
  }>;
  findings: Finding[];
  billTotalCheck?: AuditCase["billTotalCheck"];
}

export interface LineCorrection {
  id: string;
  caseId: string;
  lineId: string;
  field: "description" | "quantity" | "unitRate" | "amount" | "serviceDateTime" | "billingCode" | "unitOfMeasure" | "medicineBillingBasis" | "packageId" | "requiresClinicalReview" | "taxAmount" | "discountAmount";
  previousValue: string | number | null;
  correctedValue: string | number | null;
  reason: string;
  correctedBy: string;
  correctedAt: string;
}

export interface CaseEvent {
  id: string;
  title: string;
  detail: string;
  actor: string;
  timestamp: string;
  type: "system" | "patient" | "analyst" | "intake" | "manager";
  /** Audit-log chain (set by the server when the entry is stored): position, previous entry's hash, this entry's hash. */
  seq?: number;
  prevHash?: string;
  hash?: string;
}

export interface Finding {
  id: string;
  caseId: string;
  title: string;
  category: string;
  severity: "Low" | "Medium" | "High";
  amount: number;
  status: "Needs review" | "Needs clarification" | "Needs More Evidence" | "Approved" | "Amended" | "Rejected" | "Escalated";
  evidence: string;
  confidence: "Low" | "Medium" | "High";
  explanation: string;
  analystCreated?: boolean;
  rationale?: string;
  history: CaseEvent[];
  evidenceRefs?: string[];
  ruleRefs?: string[];
  lineId?: string;
  outcome?: AuditOutcome;
  amountAtIssue?: number;
  supportingEvidenceIds?: string[];
  contradictoryEvidenceIds?: string[];
  missingEvidenceTypes?: string[];
  automatedRationale?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  overrideReason?: string;
  /** Set when the finding was created from a reviewer confirming a discrepancy on a bill line. */
  fromReviewId?: string;
}

export interface AuditDocument {
  id: string;
  name: string;
  type: string;
  caseId: string;
  date: string;
  size: string;
  status: "Uploaded" | "Validating" | "Classification in progress" | "Extraction in progress" | "Completed" | "Failed" | "Needs confirmation";
  version: number;
  pageCount?: number;
  confidence?: number;
  evidenceType?: string;
  mimeType?: string;
  sizeBytes?: number;
  source?: "patient upload" | "analyst entry" | "seed";
  uploadTimestamp?: string;
  qualityStatus?: "not assessed" | "readable" | "low quality" | "unreadable";
  extractedPages?: Array<{ pageNumber: number; text: string; confidence: number }>;
  storageStatus?: "metadata only" | "stored externally";
  /** Automated / user document-type classification with confidence (FR-006). */
  classification?: DocumentClassification;
  /** Result of the upload safety scan (NFR-01). */
  scan?: { status: "clean" | "rejected" | "not scanned"; engine: string; at: string; detail?: string };
  /** Set when the file bytes were purged (deletion request or retention); the metadata row remains as a record. */
  purgedAt?: string;
}

export interface ExtractedLine {
  id: string;
  caseId: string;
  description: string;
  category: string;
  quantity: number;
  unit: number;
  total: number;
  confidence: number;
  status: "Verified" | "Needs confirmation" | "Unknown";
  sourcePage: number;
  originalDescription: string;
  ocrValue?: number;
  confirmedValue?: number;
  confirmedByUser?: boolean;
  confirmedAt?: string;
  originalQuantity?: number;
  correctedQuantity?: number;
  originalUnitRate?: number;
  originalTotal?: number;
  demoGenerated?: boolean;
  chargeCategory?: ChargeCategory;
  invoiceId?: string;
  billVersion?: number;
  originalExtractedText?: string;
  serviceDateTime?: string;
  department?: string;
  provider?: string;
  billingCode?: string;
  unitOfMeasure?: string;
  taxAmount?: number;
  discountAmount?: number;
  packageId?: string;
  normalizedService?: NormalizedService;
  auditOutcome?: AuditOutcome;
  amountAtIssue?: number;
  auditRationale?: string;
  auditCheckIds?: string[];
  appliedRuleIds?: string[];
  medicineBillingBasis?: "administered" | "issued" | "per-package" | "unknown";
  requiresClinicalReview?: boolean;
  /** True once an analyst has checked an edited quantity against the source page. */
  quantityValidated?: boolean;
  /** Medicines: exact formulation read from the bill or entered by a reviewer (FR-014). */
  medicine?: MedicineIdentity;
  /** Exact mapping to an NPPA / CGHS / scheme / tariff entry (FR-014, FR-015). */
  referenceMatch?: ReferenceMatch;
  /** Where the row sits on its page: [ymin, xmin, ymax, xmax] scaled 0–1000 (FR-007). */
  sourceRegion?: [number, number, number, number];
}

export interface InsuranceReview {
  amountClaimed: number;
  amountApproved: number;
  amountSettled: number;
  nonPayable: number;
  copayment: number;
  status: string;
  unexplainedVariance?: number;
  payer?: string;
  policyReference?: string;
  preauthorizedAmount?: number;
  finalApprovedAmount?: number;
  deductions?: Array<{ reason: string; amount: number; sourceDocumentId?: string; reference?: string }>;
  patientResponsibility?: number;
  reconciliationStatus?: "reconciled" | "unresolved" | "inconsistent";
  reconciliationRationale?: string;
  deductible?: number;
  patientPaid?: number;
  patientEntered?: boolean;
}

/** Latest result of an automated step (reading the bill, reading supporting records), shown to staff. */
export interface AutomationResult { ok: boolean; message: string; at: string; linked?: number; pending?: number; model?: string }

export interface AuditCase {
  automation?: { extraction?: AutomationResult; supportingRead?: AutomationResult };
  id: string;
  ownerId: string;
  patient: string;
  hospital: string;
  city: string;
  treatment: string;
  billAmount: number;
  status: CaseStatus;
  lastUpdated: string;
  nextAction: string;
  admissionDate?: string;
  dischargeDate?: string;
  analyst?: string;
  priority?: "Normal" | "High";
  caseType: "Self-pay" | "Cashless insurance" | "Reimbursement" | "Rejected claim" | "Interim hospital bill";
  submittedAt: string;
  intakeDecision?: "Accepted" | "More information requested" | "Rejected";
  missingItems?: string[];
  assignedTeam?: string;
  events: CaseEvent[];
  selectedAction?: string;
  selectedFindingIds?: string[];
  draftLetter?: string;
  approvedLetterText?: string;
  letterApprovedAt?: string;
  letterApproved?: boolean;
  externalSubmission?: { recipient: string; organization: string; channel: string; sentAt: string; reference: string; userRecorded: true; proofDocumentId?:string };
  outcome?: { value: string; finalAmount?: number; evidence: string; evidenceDocumentId?:string; note: string };
  reportVersion?: number;
  reportReturnedForCorrection?: boolean;
  reportApproved?: boolean;
  insurance?: InsuranceReview;
  qualityReviewed?: boolean;
  qualityReviewedBy?: string;
  qualityReviewedAt?: string;
  qualityChecklist?: Record<string, boolean>;
  comments?: CaseEvent[];
  patientIdentifier?: string;
  hospitalRegistrationNumber?: string;
  encounterType?: "emergency" | "elective" | "planned" | "inpatient" | "outpatient" | "day-care";
  diagnoses?: string[];
  treatingClinician?: string;
  department?: string;
  payer?: string;
  policyNumber?: string;
  consents?: {
    documentProcessing: boolean;
    expertReview: boolean;
    thirdPartyProcessing: boolean;
  };
  consentLog?: Array<{ purpose: ConsentPurpose; granted: boolean; at: string; noticeVersion: string; method: string; actor: string }>;
  state?: string;
  paymentStatus?: string;
  selectedLineIds?: string[];
  billTotalCheck?: { status: "reconciled" | "mismatch" | "provisional" | "unavailable"; declared: number; lineSum: number; difference: number; rationale: string };
  /** Delegated access granted by the account owner (FR-004). */
  caregivers?: CaregiverGrant[];
  /** Insurance policy terms and claim-decision details, each with its source citation (FR-020, FR-022). */
  policyTerms?: PolicyTerms;
  /** Dates the user supplies for insurer grievance deadlines and escalation (FR-024, FR-025). */
  claimTimeline?: ClaimTimeline;
  /** Beneficiary and provider facts that decide whether a scheme rate applies (FR-015). */
  schemeContext?: SchemeContext;
  /** Scheme screening, hardship request and payment-plan request (FR-030 – FR-032). */
  assistance?: AssistanceRecord;
  /** FR-029 (feature-flagged): scoped authorizations and every outbound contact made under them. */
  negotiationAuthorizations?: NegotiationAuthorization[];
  outboundCommunications?: OutboundCommunication[];
  /** Staff accounts assigned to this case; analysts and case managers see only cases assigned to them. */
  assignedStaffIds?: string[];
  /** Platform fee for expert review (when payments are switched on). */
  payment?: CasePayment;
  /** Urgent safety concerns raised by the patient (PRD §10.3). */
  safetyFlags?: SafetyFlag[];
  /** Dispute preservation: retention purges and deletion requests skip a case on legal hold. */
  legalHold?: { by: string; at: string; reason: string };
  /** Set when the case reached Resolved / Closed (retention clock). */
  closedAt?: string;
  /** Set when the patient deleted the case: personal details and files are removed, a tombstone remains. */
  deletedAt?: string;
  /** Case-level scheme applicability from the last audit run (FR-015, PM-JAY cashless note). */
  schemeAssessment?: { status: "review" | "unverified" | "not applicable"; rationale: string; at: string };
}

export interface CaregiverGrant {
  id: string;
  userId: string;
  name: string;
  /** Masked email for display, e.g. an•••@example.com. */
  contactHint?: string;
  relationship: string;
  /** Inclusive last day of access, YYYY-MM-DD (India time). */
  expiresAt: string;
  attestation: string;
  grantedAt: string;
  grantedBy: string;
  revokedAt?: string;
  revokedBy?: string;
}

export interface PolicyTerm { value: string; page?: number; clause?: string; /** Exact text from the document (automated reading). */ quote?: string; automated?: boolean; ambiguous?: boolean }
export const POLICY_TERM_FIELDS = [
  ["insurer", "Insurer"], ["product", "Policy / product name"], ["policyPeriod", "Policy period"],
  ["sumInsured", "Sum insured"], ["insuredMembers", "Insured members"], ["roomRentLimit", "Room-rent limit"],
  ["copayment", "Co-payment"], ["deductible", "Deductible"], ["waitingPeriods", "Waiting periods"],
  ["exclusions", "Relevant exclusions"], ["sublimits", "Relevant sub-limits"],
] as const;
export type PolicyTermKey = typeof POLICY_TERM_FIELDS[number][0];
export interface PolicyTerms {
  terms: Partial<Record<PolicyTermKey, PolicyTerm>>;
  claimNumber?: string;
  denial?: { statedReason: string; mappedClause?: string; page?: number; evidenceNeeded?: string };
  enteredBy: string;
  enteredAt: string;
  /** Patient-entered terms are unverified until staff check them against the policy document. */
  verifiedBy?: string;
  verifiedAt?: string;
  /** Documents the terms were read from automatically (FR-020); ambiguous clauses need expert / user review. */
  automatedFrom?: string[];
  ambiguousKeys?: string[];
}

export interface ClaimTimeline {
  /** Date the insurer's rejection / short-settlement letter was received. */
  claimDecisionAt?: string;
  /** Date the written grievance was sent to the insurer's grievance officer. */
  grievanceSubmittedAt?: string;
  /** Date the insurer's final reply to the grievance was received (leave empty if none). */
  insurerReplyAt?: string;
  /** Whether the user is satisfied with the insurer's reply. */
  replySatisfactory?: boolean;
  /** Whether the same matter is pending before a court, consumer commission or arbitrator. */
  pendingElsewhere?: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface FeedbackItem {
  id: string;
  caseId: string;
  type: "Incorrect extraction" | "False positive" | "Missing evidence" | "Inaccurate guidance" | "Other";
  message: string;
  lineId?: string;
  findingId?: string;
  reportVersion?: number;
  submittedBy: string;
  submittedAt: string;
  status: "Open" | "Accepted" | "Not accepted";
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

/** Admin-maintained, effective-dated milestone and escalation rules (FR-024, FR-025): editable without a code release. */
export interface DeadlineRule {
  id: string;
  key: "insurer-grievance-response" | "ombudsman-window-opens" | "ombudsman-window-closes" | "ombudsman-amount-limit";
  label: string;
  description: string;
  /** Days for date rules; rupees for the amount rule. */
  value: number;
  source: string;
  sourceVersion: string;
  lastVerified: string;
  active: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export type ConsentPurpose = "documentProcessing" | "expertReview" | "thirdPartyProcessing";
export const CONSENT_NOTICE_VERSION = "2026-11-v1";

export interface Notification {
  id: string;
  caseId: string;
  title: string;
  text: string;
  unread: boolean;
  date: string;
  recipientId: string;
}

export interface StoreSnapshot {
  cases: AuditCase[];
  documents: AuditDocument[];
  findings: Finding[];
  lineItems: ExtractedLine[];
  notifications: Notification[];
  auditLogs: CaseEvent[];
  evidenceLinks: EvidenceLink[];
  evidenceRequests: EvidenceRequest[];
  evidencePolicies: EvidencePolicy[];
  auditChecks: AuditCheck[];
  auditReviews: AuditReview[];
  rateRules: RateRule[];
  packageRules: PackageRule[];
  billVersions: BillVersion[];
  reportSnapshots: AuditReportSnapshot[];
  lineCorrections: LineCorrection[];
  feedback: FeedbackItem[];
  deadlineRules: DeadlineRule[];
  /** Reference datasets (metadata and governance; entries live behind reference-lookup). */
  referenceDatasets: ReferenceDataset[];
  /** Scheme and assistance-programme eligibility rules (FR-030). */
  schemeRules: SchemeRule[];
  /** State/UT legal applicability and complaint-route matrix (§10.4). */
  stateRoutes: StateLegalRoute[];
  /** Retention schedule by category (§10.1). */
  retentionRules: RetentionRule[];
  /** Banner shown to everyone (maintenance, delays, outage). */
  serviceNotice?: { message: string; level: "info" | "warning" | "outage"; setBy: string; setAt: string };
}

export const DEFAULT_DEADLINE_RULES: DeadlineRule[] = [
  { id:"DLR-GRV", key:"insurer-grievance-response", label:"Insurer grievance response target", description:"Insurers should resolve a written grievance within this many days of receiving it.", value:14, source:"IRDAI Master Circular on Protection of Policyholders' Interests, 2024 (5 Sep 2024)", sourceVersion:"2024", lastVerified:"2026-11-20", active:true },
  { id:"DLR-OMB-OPEN", key:"ombudsman-window-opens", label:"Insurance Ombudsman: no-reply period", description:"An Ombudsman complaint can be considered if the insurer rejected the grievance, the reply is unsatisfactory, or there is no reply within this many days of the insurer receiving it.", value:30, source:"Insurance Ombudsman Rules, 2017 (as amended 18 May 2021), rule 14(3)", sourceVersion:"2021", lastVerified:"2026-11-20", active:true },
  { id:"DLR-OMB-CLOSE", key:"ombudsman-window-closes", label:"Insurance Ombudsman: time limit", description:"An Ombudsman complaint must be made within this many days of the insurer's reply (or of the no-reply period ending).", value:365, source:"Insurance Ombudsman Rules, 2017 (as amended 18 May 2021), rule 14(3)", sourceVersion:"2021", lastVerified:"2026-11-20", active:true },
  { id:"DLR-OMB-AMOUNT", key:"ombudsman-amount-limit", label:"Insurance Ombudsman: value limit (₹)", description:"Complaints for amounts above this value are outside the Ombudsman route.", value:5000000, source:"IRDAI Master Circular on Protection of Policyholders' Interests, 2024; Insurance Ombudsman Rules, 2017 (as amended 2021)", sourceVersion:"2024", lastVerified:"2026-11-20", active:true },
];

/** Fills collections added after a database or browser snapshot was first written, so older saved state keeps working. */
export function normalizeSnapshot(next: StoreSnapshot): StoreSnapshot {
  const value = next as Partial<StoreSnapshot>;
  return {
    ...next,
    evidenceLinks: value.evidenceLinks ?? [], evidenceRequests: value.evidenceRequests ?? [], evidencePolicies: value.evidencePolicies ?? [],
    auditChecks: value.auditChecks ?? [], auditReviews: value.auditReviews ?? [], rateRules: value.rateRules ?? [], packageRules: value.packageRules ?? [],
    billVersions: value.billVersions ?? [], reportSnapshots: value.reportSnapshots ?? [], lineCorrections: value.lineCorrections ?? [],
    feedback: value.feedback ?? [],
    deadlineRules: value.deadlineRules?.length ? value.deadlineRules : structuredClone(DEFAULT_DEADLINE_RULES),
    referenceDatasets: value.referenceDatasets ?? [],
    schemeRules: value.schemeRules?.length ? value.schemeRules : structuredClone(DEFAULT_SCHEME_RULES),
    stateRoutes: value.stateRoutes?.length ? value.stateRoutes : structuredClone(DEFAULT_STATE_ROUTES),
    retentionRules: value.retentionRules?.length ? value.retentionRules : structuredClone(DEFAULT_RETENTION_RULES),
  };
}

/** True when the user owns the case or holds an unexpired, unrevoked caregiver grant for it (FR-004). */
export function hasCaseAccess(item: Pick<AuditCase, "ownerId" | "caregivers">, userId: string, today = todayIST()) {
  if (item.ownerId === userId) return true;
  return (item.caregivers ?? []).some((grant) => grant.userId === userId && !grant.revokedAt && grant.expiresAt >= today);
}

export const formatINR = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2,
  }).format(value);

/** "25 Nov 2026, 14:30" -> "25 Nov 2026" (safe for every month spelling, incl. "Sept"). */
export function dateOnly(timestamp: string) { return timestamp.split(",")[0].trim(); }

const MONTH_INDEX: Record<string, number> = { jan:0, feb:1, mar:2, apr:3, may:4, jun:5, jul:6, aug:7, sep:8, oct:9, nov:10, dec:11 };
/** Parses the app's "DD Mon YYYY[, HH:mm]" timestamps to epoch ms (0 when unparseable). */
export function parseTimestamp(value: string) {
  const match = /^(\d{1,2}) ([A-Za-z]+)\.? (\d{4})(?:,? (\d{1,2}):(\d{2}))?/.exec(value.trim());
  if (!match) return 0;
  const month = MONTH_INDEX[match[2].slice(0, 3).toLowerCase()];
  if (month === undefined) return 0;
  return Date.UTC(Number(match[3]), month, Number(match[1]), Number(match[4] ?? 0), Number(match[5] ?? 0));
}
/** Newest-first comparator for the app's timestamp strings (string compare is wrong across months). */
export function compareTimestampsDesc(a: string, b: string) { return parseTimestamp(b) - parseTimestamp(a); }
/** Today's calendar date in India as YYYY-MM-DD. */
export function todayIST() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()); }

/** Shared upload rules for every file entry point (PDF/JPG/PNG up to 20 MB). Returns an error message or undefined. */
let maxUploadBytes = 20 * 1024 * 1024;
export function getMaxUploadBytes() { return maxUploadBytes; }
export function validateUploadFile(name: string, sizeBytes: number) {
  if (!name.trim()) return "A file name is required";
  if (!/\.(pdf|jpe?g|png)$/i.test(name.trim())) return "Only PDF, JPG and PNG documents are supported";
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > maxUploadBytes) {
    const limitMb = Math.round((maxUploadBytes / (1024 * 1024)) * 10) / 10;
    return `File size must be between 1 byte and ${limitMb} MB`;
  }
  return undefined;
}

export function now() {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date()).replace(" at ", ", ");
}

export function formatTimestamp(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(date).replace(" at ", ", ");
}

const seedCases: AuditCase[] = [
  { id:"MA-2026-1048", ownerId:"user-ananya", patient:"Ananya Sharma", hospital:"Indraprastha Apollo Hospitals", city:"New Delhi", treatment:"Knee arthroscopy", billAmount:248000, status:"Needs User Confirmation", lastUpdated:"23 Nov 2026", nextAction:"Confirm 3 extracted charges", analyst:"Dr. K. Mehra", priority:"High", caseType:"Cashless insurance", admissionDate:"24 Oct 2026", dischargeDate:"29 Oct 2026", submittedAt:"22 Nov 2026, 09:40", intakeDecision:"Accepted", qualityChecklist:{}, insurance:{amountClaimed:248000,amountApproved:216500,amountSettled:205800,nonPayable:31500,copayment:10700,deductible:0,status:"Partially settled",unexplainedVariance:0}, events:[
    {id:"EV-1",title:"Case submitted",detail:"Patient submitted the audit and granular consents.",actor:"Ananya Sharma",timestamp:"22 Nov 2026, 09:40",type:"patient"},
    {id:"EV-2",title:"Intake accepted",detail:"Case accepted for document processing.",actor:"Intake team",timestamp:"22 Nov 2026, 11:15",type:"intake"},
    {id:"EV-3",title:"Extraction completed",detail:"Six bill line items extracted for confirmation.",actor:"Document service",timestamp:"22 Nov 2026, 14:20",type:"system"},
  ] },
  { id:"MA-2026-1031", ownerId:"user-ananya", patient:"Ananya Sharma", hospital:"Fortis Memorial Research Institute", city:"Gurugram", treatment:"Appendectomy", billAmount:176500, status:"Under Automated Review", lastUpdated:"21 Nov 2026", nextAction:"Automated review in progress", analyst:"R. Iyer", priority:"Normal", caseType:"Reimbursement", admissionDate:"15 Nov 2026", dischargeDate:"19 Nov 2026", submittedAt:"19 Nov 2026, 16:05", intakeDecision:"Accepted", events:[{id:"EV-4",title:"Automated review started",detail:"Bill normalization and arithmetic checks are running.",actor:"Audit service",timestamp:"21 Nov 2026, 10:00",type:"system"}] },
  { id:"MA-2026-0994", ownerId:"user-vikram", patient:"Vikram Sharma", hospital:"Max Super Speciality Hospital", city:"New Delhi", treatment:"Pneumonia treatment", billAmount:32100, status:"Report Ready", lastUpdated:"18 Nov 2026", nextAction:"Review audit report", analyst:"Dr. K. Mehra", priority:"Normal", caseType:"Self-pay", admissionDate:"10 Nov 2026", dischargeDate:"14 Nov 2026", submittedAt:"16 Nov 2026, 12:15", intakeDecision:"Accepted", reportVersion:1, reportApproved:true, events:[{id:"EV-5",title:"Report published",detail:"Version 1 was approved for patient review.",actor:"Dr. K. Mehra",timestamp:"18 Nov 2026, 15:30",type:"analyst"}] },
  { id:"MA-2026-0872", ownerId:"user-meera", patient:"Meera Sharma", hospital:"Manipal Hospitals", city:"Bengaluru", treatment:"Cataract surgery", billAmount:89500, status:"Awaiting External Response", lastUpdated:"12 Nov 2026", nextAction:"Send follow-up reminder", priority:"Normal", caseType:"Rejected claim", admissionDate:"02 Nov 2026", dischargeDate:"05 Nov 2026", submittedAt:"05 Nov 2026, 10:30", intakeDecision:"Accepted", reportVersion:1, reportApproved:true, externalSubmission:{recipient:"Claims Desk",organization:"HDFC ERGO",channel:"Email",sentAt:"10 Nov 2026",reference:"GRV-2026-1182",userRecorded:true}, events:[{id:"EV-6",title:"External submission recorded",detail:"Patient recorded a user-sent grievance document.",actor:"Meera Sharma",timestamp:"10 Nov 2026, 09:20",type:"patient"}] },
];

const seedDocuments: AuditDocument[] = [
  {id:"DOC-01",name:"Apollo_Final_Bill.pdf",type:"Itemized bill",evidenceType:"Itemized bill",caseId:"MA-2026-1048",date:"22 Nov 2026",size:"2.4 MB",status:"Completed",version:1,pageCount:8,confidence:91,source:"seed",qualityStatus:"not assessed",storageStatus:"metadata only"},
  {id:"DOC-02",name:"Discharge_Summary.pdf",type:"Discharge summary",evidenceType:"Discharge summary",caseId:"MA-2026-1048",date:"22 Nov 2026",size:"1.1 MB",status:"Completed",version:1,pageCount:5,confidence:96,source:"seed",qualityStatus:"not assessed",storageStatus:"metadata only"},
  {id:"DOC-03",name:"Insurance_Settlement.pdf",type:"Settlement sheet",evidenceType:"Insurance settlement advice",caseId:"MA-2026-1048",date:"21 Nov 2026",size:"860 KB",status:"Completed",version:1,pageCount:3,confidence:88,source:"seed",qualityStatus:"not assessed",storageStatus:"metadata only"},
  {id:"DOC-04",name:"Fortis_Bill.pdf",type:"Itemized bill",evidenceType:"Itemized bill",caseId:"MA-2026-1031",date:"19 Nov 2026",size:"3.2 MB",status:"Extraction in progress",version:1,pageCount:10,confidence:82,source:"seed",qualityStatus:"not assessed",storageStatus:"metadata only"},
];

const seedLines: ExtractedLine[] = [
  {id:"LINE-01",caseId:"MA-2026-1048",description:"Room rent - deluxe room",originalDescription:"Room rent - deluxe room",category:"Accommodation",chargeCategory:"Room charges",quantity:4,unit:18500,total:74000,confidence:99,status:"Verified",sourcePage:2,ocrValue:4,originalQuantity:4},
  {id:"LINE-02",caseId:"MA-2026-1048",description:"Arthroscopic instrumentation",originalDescription:"Arthroscopic instrumentation",category:"Consumables",chargeCategory:"Consumables",quantity:1,unit:42000,total:42000,confidence:96,status:"Verified",sourcePage:3,ocrValue:1,originalQuantity:1},
  {id:"LINE-03",caseId:"MA-2026-1048",description:"Anaesthesia charges",originalDescription:"Anaesthesia charges",category:"Professional",chargeCategory:"Surgery",quantity:1,unit:18000,total:18000,confidence:92,status:"Needs confirmation",sourcePage:3,ocrValue:1,originalQuantity:1},
  {id:"LINE-04",caseId:"MA-2026-1048",description:"Implant - ACL screw set",originalDescription:"Implant - ACL screw set",category:"Implants",chargeCategory:"Implants / devices",quantity:2,unit:32000,total:64000,confidence:78,status:"Needs confirmation",sourcePage:5,ocrValue:2,originalQuantity:2},
  {id:"LINE-05",caseId:"MA-2026-1048",description:"Physiotherapy sessions",originalDescription:"Physiotherapy sessions",category:"Therapy",chargeCategory:"Physiotherapy",quantity:6,unit:2500,total:15000,confidence:97,status:"Verified",sourcePage:6,ocrValue:6,originalQuantity:6},
  {id:"LINE-06",caseId:"MA-2026-1048",description:"Pharmacy and disposables",originalDescription:"Pharmacy and disposables",category:"Pharmacy",chargeCategory:"Medicines",quantity:1,unit:35000,total:35000,confidence:84,status:"Needs confirmation",sourcePage:7,ocrValue:1,originalQuantity:1},
];

const seedEvidencePolicies: EvidencePolicy[] = [
  {id:"POL-LAB",category:"Laboratory tests",version:"1.0",requiredDocumentTypes:["Doctor's order","Specimen/accession record","Lab report"],additionalChecks:["Patient/sample identifier","Service time","Repeat-test rationale"],active:true},
  {id:"POL-IMG",category:"Radiology / imaging",version:"1.0",requiredDocumentTypes:["Imaging order","Scan/study record","Radiology report"],additionalChecks:["Study identifier","Body part","Contrast","Repeat-imaging reason"],active:true},
  {id:"POL-MED",category:"Medicines",version:"1.0",requiredDocumentTypes:["Prescription","Pharmacy issue record","Medication administration record (MAR)"],additionalChecks:["Dose","Route","Frequency","Administration time","Returns and credits"],active:true},
  {id:"POL-CONS",category:"Consumables",version:"1.0",requiredDocumentTypes:["Issue/consumption record","Nursing/procedure notes"],additionalChecks:["Quantity and unit","Wastage/returns","Package inclusion"],active:true},
  {id:"POL-SURG",category:"Surgery",version:"1.0",requiredDocumentTypes:["Surgical order","Consent","Operative note","Operating theatre record"],additionalChecks:["Procedure performed","Team","Duration","Implants","Bundled components"],active:true},
  {id:"POL-ICU",category:"ICU charges",version:"1.0",requiredDocumentTypes:["ICU admission/transfer/discharge records","Clinical notes"],additionalChecks:["Actual ICU duration","Bed category","Applicable rate","Package overlap"],active:true},
  {id:"POL-ROOM",category:"Room charges",version:"1.0",requiredDocumentTypes:["Bed occupancy and transfer logs"],additionalChecks:["Room category by time","Rate changes","Proration"],active:true},
  {id:"POL-DOC",category:"Doctor visits",version:"1.0",requiredDocumentTypes:["Consultation/progress notes","Visit records"],additionalChecks:["Clinician","Date/time","Specialty","Package inclusion"],active:true},
  {id:"POL-PHYS",category:"Physiotherapy",version:"1.0",requiredDocumentTypes:["Treatment order","Session notes/logs"],additionalChecks:["Session count","Duration","Cancellations","Package inclusion"],active:true},
  {id:"POL-BLOOD",category:"Blood transfusion",version:"1.0",requiredDocumentTypes:["Blood bank issue record","Compatibility record","Transfusion record"],additionalChecks:["Units issued","Units transfused","Units returned","Timestamps"],active:true},
  {id:"POL-IMPLANT",category:"Implants / devices",version:"1.0",requiredDocumentTypes:["Implant/device record","Label/sticker","Usage note","Supplier invoice"],additionalChecks:["Device identity","Quantity","Actual use","Pricing","Package inclusion"],active:true},
  {id:"POL-PACK",category:"Packages",version:"1.0",requiredDocumentTypes:["Package agreement"],additionalChecks:["Exact inclusions","Exclusions","Permitted exceptions","Separately billed items"],active:true},
  {id:"POL-OTHER",category:"Other",version:"1.0",requiredDocumentTypes:["Relevant order or authorization","Service/delivery record"],additionalChecks:["Patient/encounter context","Applicable price","Package inclusion"],active:true},
];

const seedFindings: Finding[] = [
  {id:"F-01",caseId:"MA-2026-1048",lineId:"LINE-03",title:"Possible duplicate anaesthesia package",category:"Duplicate charge",severity:"High",amount:18000,amountAtIssue:undefined,outcome:"Potential discrepancy",status:"Needs review",evidence:"",confidence:"Medium",explanation:"The bill description alone is not enough to determine duplication; separate procedure records and package terms are needed.",history:[]},
  {id:"F-02",caseId:"MA-2026-1048",lineId:"LINE-04",title:"Implant records require reconciliation",category:"Incorrect quantity",severity:"Medium",amount:64000,outcome:"Insufficient evidence",status:"Needs review",evidence:"",confidence:"Medium",explanation:"Device identity, usage, quantity and pricing require source records before a conclusion can be made.",history:[]},
  {id:"F-03",caseId:"MA-2026-1048",lineId:"LINE-01",title:"Room rate applicability requires review",category:"Incorrect pricing",severity:"Low",amount:12400,outcome:"Insufficient evidence",status:"Needs clarification",evidence:"",confidence:"Low",explanation:"The applicable room category, effective-dated hospital tariff and stay records are not linked.",history:[]},
  {id:"F-04",caseId:"MA-2026-1048",lineId:"LINE-06",title:"Medicine supply and use require reconciliation",category:"Incorrect quantity",severity:"Medium",amount:35000,outcome:"Insufficient evidence",status:"Needs More Evidence",evidence:"",confidence:"Low",explanation:"Prescription, issue, administration, return and credit records are needed to determine the charging basis.",history:[]},
];

const seedNotifications: Notification[] = [
  {id:"N-1",caseId:"MA-2026-1048",title:"Extraction confirmation needed",text:"Three extracted items need your review.",unread:true,date:"23 Nov",recipientId:"user-ananya"},
  {id:"N-2",caseId:"MA-2026-0994",title:"Report ready",text:"Your published audit report is available.",unread:true,date:"18 Nov",recipientId:"user-vikram"},
];

const seedLogs: CaseEvent[] = [
  {id:"LOG-1",title:"Consent recorded",detail:"Document processing consent confirmed.",actor:"Ananya Sharma",timestamp:"22 Nov 2026, 09:40",type:"patient"},
  {id:"LOG-2",title:"Document uploaded",detail:"Apollo_Final_Bill.pdf · version 1",actor:"Ananya Sharma",timestamp:"22 Nov 2026, 09:42",type:"patient"},
  {id:"LOG-3",title:"Case accepted",detail:"Intake accepted the case for processing.",actor:"Intake team",timestamp:"22 Nov 2026, 11:15",type:"intake"},
];

const seedBillVersions: BillVersion[] = [{
  id:"BILL-MA-2026-1048-V1",
  caseId:"MA-2026-1048",
  documentId:"DOC-01",
  version:1,
  kind:"original",
  createdAt:"22 Nov 2026, 09:40",
  createdBy:"Ananya Sharma",
  extractionStatus:"complete",
  lines:seedLines.map((line)=>({
    lineId:line.id,description:line.originalDescription,quantity:line.quantity,
    unit:"not recorded",unitRate:line.unit,amount:line.total,
  })),
}];

const seedSnapshot: StoreSnapshot = {
  cases: seedCases.map((item) => structuredClone(item)),
  documents: seedDocuments.map((item) => ({...item})),
  findings: seedFindings.map((item) => ({...item, history:[...item.history]})),
  lineItems: seedLines.map((item) => ({...item})),
  notifications: seedNotifications.map((item) => ({...item})),
  auditLogs: seedLogs.map((item) => ({...item})),
  evidenceLinks: [],
  evidenceRequests: [],
  evidencePolicies: seedEvidencePolicies,
  auditChecks: [],
  auditReviews: [],
  rateRules: [],
  packageRules: [],
  billVersions: seedBillVersions,
  reportSnapshots: [],
  lineCorrections: [],
  feedback: [],
  deadlineRules: structuredClone(DEFAULT_DEADLINE_RULES),
  referenceDatasets: structuredClone(DEMO_REFERENCE_DATASETS),
  schemeRules: structuredClone(DEFAULT_SCHEME_RULES),
  stateRoutes: structuredClone(DEFAULT_STATE_ROUTES),
  retentionRules: structuredClone(DEFAULT_RETENTION_RULES),
};
let snapshot: StoreSnapshot = structuredClone(seedSnapshot);

// Reference entries for the browser demo (the API server installs its own provider backed by MongoDB).
const REFERENCE_STORAGE_KEY = "medaudit-demo-reference:v1";
const demoReference = createMemoryReference(structuredClone(DEMO_REFERENCE_ENTRIES));
setReferenceProvider(demoReference);
/** Browser demo only: replace a draft dataset's entries in memory (and localStorage). */
export function replaceDemoReferenceEntries(datasetId: string, entries: ReferenceEntry[]) {
  demoReference.replace(datasetId, entries);
  if (typeof window === "undefined" || !persistLocal) return;
  try { window.localStorage.setItem(REFERENCE_STORAGE_KEY, JSON.stringify(demoReference.dump())); } catch { /* storage full or blocked */ }
}
function hydrateDemoReference() {
  if (typeof window === "undefined" || !persistLocal) return;
  try {
    const raw = window.localStorage.getItem(REFERENCE_STORAGE_KEY);
    if (raw) for (const [datasetId, entries] of Object.entries(JSON.parse(raw) as Record<string, ReferenceEntry[]>)) demoReference.replace(datasetId, entries);
  } catch { /* keep the demo entries */ }
}

const listeners = new Set<() => void>();
let hydrated = false;
const STORAGE_KEY = "medaudit-demo-state:v3";
const LEGACY_STORAGE_KEY = "medaudit-demo-state:v2";
export const REFERENCE_LIBRARY_CASE_ID = "reference-library";

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot() { return snapshot; }
export function getServerSnapshot() { return serverSnapshot; }

export const EMPTY_SNAPSHOT: StoreSnapshot = {
  cases: [], documents: [], findings: [], lineItems: [], notifications: [], auditLogs: [],
  evidenceLinks: [], evidenceRequests: [], evidencePolicies: [], auditChecks: [], auditReviews: [],
  rateRules: [], packageRules: [], billVersions: [], reportSnapshots: [], lineCorrections: [],
  feedback: [], deadlineRules: [], referenceDatasets: [], schemeRules: [], stateRoutes: [], retentionRules: [],
};
/** Fresh copy of the demo seed data (used to seed a new database and by the demo reset). */
export function getSeedSnapshot(): StoreSnapshot { return structuredClone(seedSnapshot); }

let persistLocal = true;
let demoExtraction = true;
/** False when real (AI or manual) extraction replaces the synthetic demo rows. */
export function demoExtractionEnabled() { return demoExtraction; }
let serverSnapshot: StoreSnapshot = seedSnapshot;
/**
 * Engine configuration. The browser demo keeps its data in localStorage; the API-backed app and the Express server
 * must not (PHI must never be stored in the browser), so they call configureEngine({persistLocal:false}).
 */
export function configureEngine(options: { persistLocal?: boolean; maxUploadBytes?: number; emptyServerSnapshot?: boolean; demoExtraction?: boolean }) {
  if (options.persistLocal !== undefined) persistLocal = options.persistLocal;
  if (options.demoExtraction !== undefined) demoExtraction = options.demoExtraction;
  if (options.maxUploadBytes !== undefined && Number.isFinite(options.maxUploadBytes) && options.maxUploadBytes > 0) maxUploadBytes = options.maxUploadBytes;
  if (options.emptyServerSnapshot) serverSnapshot = EMPTY_SNAPSHOT;
}
/** Replace the whole state (server: load from the database; browser API mode: apply the server's view). */
export function setSnapshot(next: StoreSnapshot) {
  snapshot = normalizeSnapshot(next);
  hydrated = true;
  emit();
}

export function hydrateStore() {
  if (typeof window === "undefined" || hydrated || !persistLocal) return;
  hydrateDemoReference();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as {version?: number} & Partial<StoreSnapshot>;
      if ((saved.version === 2 || saved.version === 3) && saved.cases && saved.documents && saved.findings && saved.lineItems && saved.notifications && saved.auditLogs) {
        snapshot = {
          ...seedSnapshot,
          ...saved,
          evidenceLinks: saved.evidenceLinks ?? [],
          evidenceRequests: saved.evidenceRequests ?? [],
          evidencePolicies: saved.evidencePolicies ?? seedSnapshot.evidencePolicies,
          auditChecks: saved.auditChecks ?? [],
          auditReviews: saved.auditReviews ?? [],
          rateRules: saved.rateRules ?? [],
          packageRules: saved.packageRules ?? [],
          billVersions: saved.billVersions ?? [],
          reportSnapshots: saved.reportSnapshots ?? [],
          lineCorrections: saved.lineCorrections ?? [],
          feedback: saved.feedback ?? [],
          deadlineRules: saved.deadlineRules?.length ? saved.deadlineRules : structuredClone(DEFAULT_DEADLINE_RULES),
        };
        snapshot = normalizeSnapshot({ ...snapshot, referenceDatasets: saved.referenceDatasets ?? structuredClone(DEMO_REFERENCE_DATASETS) });
      }
    }
  } catch {
    // DEMO ONLY: keep deterministic seed state if demo storage is unavailable or invalid.
  }
  hydrated = true;
  persist();
  emit();
}

let persistWarned = false;

function persist() {
  if (!hydrated || typeof window === "undefined" || !persistLocal) return;
  // DEMO ONLY: remove before real data is used; PHI must never be stored in localStorage (PRD §10.1, NFR-01).
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({version:3,...snapshot}));
  } catch {
    // Storage blocked or full: keep working in memory instead of crashing mid-action.
    if (!persistWarned) { persistWarned = true; console.warn("MedAudit demo: browser storage is unavailable; changes will not survive a reload."); }
  }
}

export function resetMockState() {
  snapshot = {
    cases: seedCases.map((item) => structuredClone(item)),
    documents: seedDocuments.map((item) => ({...item})),
    findings: seedFindings.map((item) => ({...item, history:[...item.history]})),
    lineItems: seedLines.map((item) => ({...item})),
    notifications: seedNotifications.map((item) => ({...item})),
    auditLogs: seedLogs.map((item) => ({...item})),
    evidenceLinks: [],
    evidenceRequests: [],
    evidencePolicies: structuredClone(seedEvidencePolicies),
    auditChecks: [],
    auditReviews: [],
    rateRules: [],
    packageRules: [],
    billVersions: structuredClone(seedBillVersions),
    reportSnapshots: [],
    lineCorrections: [],
    feedback: [],
    deadlineRules: structuredClone(DEFAULT_DEADLINE_RULES),
    referenceDatasets: structuredClone(DEMO_REFERENCE_DATASETS),
    schemeRules: structuredClone(DEFAULT_SCHEME_RULES),
    stateRoutes: structuredClone(DEFAULT_STATE_ROUTES),
    retentionRules: structuredClone(DEFAULT_RETENTION_RULES),
  };
  if (typeof window !== "undefined") {
    try { window.localStorage.removeItem(STORAGE_KEY); window.localStorage.removeItem(LEGACY_STORAGE_KEY); window.localStorage.removeItem(REFERENCE_STORAGE_KEY); } catch { /* storage unavailable */ }
    for (const datasetId of demoReference.datasets()) demoReference.remove(datasetId);
    for (const [datasetId, entries] of Object.entries(DEMO_REFERENCE_ENTRIES)) demoReference.replace(datasetId, structuredClone(entries));
  }
  emit();
  persist();
}

export interface ActionResult { ok: boolean; message: string }

export const CASE_OUTCOME_OPTIONS = [
  "Resolved — full correction",
  "Resolved — partial correction",
  "Resolved — no change",
  "Still unresolved",
  "User chose not to proceed",
] as const;
export type CaseOutcomeValue = typeof CASE_OUTCOME_OPTIONS[number];

export const allowedTransitions: Record<CaseStatus, CaseStatus[]> = {
  "Draft":["Submitted / Intake Pending"],
  "Submitted / Intake Pending":["Documents Received","More Information Required","Intake Rejected"],
  "Documents Received":["Needs User Confirmation","Under Automated Review","More Information Required","Intake Rejected"],
  "Needs User Confirmation":["Under Automated Review","More Information Required"],
  "Under Automated Review":["Expert Review","More Information Required","Report Pending Approval"],
  "Expert Review":["Report Pending Approval","More Information Required","Closed — No Action"],
  "Report Pending Approval":["Expert Review","Report Ready","More Information Required"],
  "Report Ready":["Action Selected","Awaiting External Response","Resolved","Closed — No Action","Expert Review"],
  "Action Selected":["Awaiting External Response","Resolved","Closed — No Action"],
  "Awaiting External Response":["Under Automated Review","Resolved","Closed — No Action","Expert Review"],
  "More Information Required":["Documents Received","Expert Review","Under Automated Review","Intake Rejected"],
  "Intake Rejected":["Submitted / Intake Pending","Closed — No Action"],
  "Resolved":["Closed — No Action"],
  "Closed — No Action":[],
};

/** Statuses that are only ever set by their own gated workflow (report approval, patient actions, outcomes). */
export const PROTECTED_STATUSES: CaseStatus[] = ["Report Ready","Action Selected","Awaiting External Response","Resolved","Closed — No Action"];
export function manualTransitions(status: CaseStatus) { return allowedTransitions[status].filter((next) => !PROTECTED_STATUSES.includes(next)); }

const AUDIT_OPEN: CaseStatus[] = ["Under Automated Review","Expert Review","Report Pending Approval","More Information Required"];
const EDITABLE: CaseStatus[] = ["Under Automated Review","Expert Review","More Information Required"];
const sameText = (a?: string, b?: string) => (a ?? "").trim().toLowerCase().replace(/\s+/g," ") === (b ?? "").trim().toLowerCase().replace(/\s+/g," ");
function expertConsentBlock(caseId: string): ActionResult | undefined {
  const entry = snapshot.cases.find((item) => item.id === caseId);
  if (!entry) return {ok:false,message:"Case not found"};
  if (entry.consents?.expertReview === false) return {ok:false,message:"The patient has not consented to expert review of this case. Ask them to grant it from the case page."};
  return undefined;
}
function clearAuditResult(line: ExtractedLine): ExtractedLine {
  return {...line,auditOutcome:undefined,amountAtIssue:undefined,auditRationale:undefined,auditCheckIds:[],appliedRuleIds:[]};
}
function openCaseIds() { return new Set(snapshot.cases.filter((entry) => AUDIT_OPEN.includes(entry.status)).map((entry) => entry.id)); }

export const statusNextAction: Partial<Record<CaseStatus,string>> = {
  "Needs User Confirmation":"Confirm extracted charges",
  "Under Automated Review":"Automated audit in progress",
  "Expert Review":"Continue analyst review",
  "Report Pending Approval":"Complete report review",
  "Report Ready":"Review audit report",
  "Action Selected":"Generate and approve a draft letter",
  "Awaiting External Response":"Await user-recorded external response",
  "More Information Required":"Provide requested information",
  "Intake Rejected":"Review intake outcome",
  "Resolved":"View final case summary",
  "Closed — No Action":"Case closed without action",
};

export const QUALITY_REVIEW_ITEMS = [
  "Patient and hospital details",
  "Bill total and arithmetic",
  "Material line items",
  "Source-document links and page references",
  "Supporting and contradictory evidence",
  "Reference-data applicability",
  "Outcome classification and amount at issue",
  "Analyst rationale and unresolved questions",
  "Patient-facing language",
  "Limitations and demo scope",
] as const;

function addId(prefix: string) {
  return `${prefix}-${crypto.randomUUID().slice(0,8)}`;
}

function addCaseEvent(caseId: string, event: Omit<CaseEvent,"id"|"timestamp">) {
  snapshot = {...snapshot, cases:snapshot.cases.map((item) => item.id === caseId ? {...item,lastUpdated:dateOnly(now()),events:[{...event,id:addId("EV"),timestamp:now()},...item.events]} : item)};
}

export function runCaseAudit(caseId: string, actor = "MedAudit rules engine") {
  const item = snapshot.cases.find((entry) => entry.id === caseId);
  if (!item) return {ok:false as const,message:"Case not found"};
  if (!["Under Automated Review","Expert Review"].includes(item.status)) {
    return {ok:false as const,message:"Confirm the extracted bill lines before running the audit"};
  }
  const caseLines=snapshot.lineItems.filter((line)=>line.caseId===caseId);
  if (!caseLines.length) return {ok:false as const,message:"No extracted bill lines are available. Complete document extraction first."};
  if (caseLines.some((line)=>line.status==="Needs confirmation")) {
    return {ok:false as const,message:"Confirm or mark every extracted line unknown before running automated checks"};
  }
  const executedAt = now();
  const runId = addId("RUN");
  const results = auditBill({
    item,
    lines:snapshot.lineItems.filter((line) => line.caseId === caseId),
    documents:snapshot.documents,
    evidenceLinks:snapshot.evidenceLinks.filter((link) => link.caseId === caseId),
    evidenceRequests:snapshot.evidenceRequests.filter((request) => request.caseId === caseId),
    policies:snapshot.evidencePolicies,
    rateRules:snapshot.rateRules,
    packageRules:snapshot.packageRules,
    referenceDatasets:snapshot.referenceDatasets,
    reference:referenceLookup(),
    executedAt,
  });
  const checks = results.flatMap((result) => result.checks.map((check) => ({...check,id:addId("CHECK"),runId})));
  const insuranceReconciliation = item.insurance ? reconcileInsurance({
    billTotal:item.billAmount,
    insurerSettled:item.insurance.amountSettled,
    copayment:item.insurance.copayment,
    deductible:item.insurance.deductible,
    patientPaid:item.insurance.patientPaid,
    nonPayable:item.insurance.nonPayable,
    approved:item.insurance.amountApproved,
  }) : undefined;
  const billTotalCheck = auditBillTotal(item, caseLines);
  const scheme = assessSchemeCoverage(item, snapshot.referenceDatasets);
  const currentChecks = new Map<string,string[]>();
  for (const check of checks) currentChecks.set(check.lineId,[...(currentChecks.get(check.lineId) ?? []),check.id]);
  snapshot = {
    ...snapshot,
    auditChecks:[...snapshot.auditChecks,...checks],
    cases:snapshot.cases.map((entry)=>entry.id===caseId?{
      ...entry,
      status:"Expert Review",
      nextAction:"An analyst must review the automated checks and supporting evidence",
      billTotalCheck,schemeAssessment:scheme?{...scheme,at:executedAt}:undefined,qualityReviewed:false,qualityReviewedBy:undefined,qualityReviewedAt:undefined,
      lastUpdated:dateOnly(executedAt),
      ...(entry.insurance&&insuranceReconciliation?{insurance:{
        ...entry.insurance,
        reconciliationStatus:insuranceReconciliation.status,
        reconciliationRationale:insuranceReconciliation.rationale,
        patientResponsibility:insuranceReconciliation.patientResponsibility,
        unexplainedVariance:insuranceReconciliation.status==="reconciled"?0:insuranceReconciliation.unexplainedVariance,
      }}:{}),
    }:entry),
    lineItems:snapshot.lineItems.map((line) => {
      const result = results.find((entry) => entry.lineId === line.id);
      if (!result) return line;
      return {
        ...line,
        auditOutcome:result.outcome,
        amountAtIssue:result.amountAtIssue,
        auditRationale:result.rationale,
        auditCheckIds:currentChecks.get(line.id) ?? [],
        appliedRuleIds:[...new Set(result.checks.map((check) => check.ruleId))],
      };
    }),
    auditLogs:[{id:addId("LOG"),title:"Evidence-based audit run completed",detail:`${runId}: ${checks.length} checks across ${results.length} bill lines. Insurance reconciliation: ${insuranceReconciliation?.status ?? "not applicable"}.`,actor,timestamp:executedAt,type:"system"},...snapshot.auditLogs],
  };
  addCaseEvent(caseId,{title:"Evidence-based audit run completed",detail:`${checks.length} checks were recorded across ${results.length} bill lines. Automated results remain subject to human review.`,actor,type:"system"});
  persist(); emit();
  return {ok:true as const,message:"Audit completed",runId,results,insuranceReconciliation};
}

function buildMetadataDocument(input:{
  idPrefix:string; caseId:string; name:string; evidenceType:string; mimeType:string;
  sizeBytes:number; source:AuditDocument["source"]; timestamp:string;
}):AuditDocument {
  const size=input.sizeBytes>=1024*1024
    ? `${(input.sizeBytes/(1024*1024)).toFixed(1)} MB`
    : `${Math.max(1,Math.round(input.sizeBytes/1024))} KB`;
  return {
    id:addId(input.idPrefix),name:input.name.trim(),type:input.evidenceType.trim(),
    evidenceType:input.evidenceType.trim(),caseId:input.caseId,date:dateOnly(input.timestamp),
    size,sizeBytes:input.sizeBytes,mimeType:input.mimeType,status:"Uploaded",version:1,
    source:input.source,uploadTimestamp:input.timestamp,qualityStatus:"not assessed",storageStatus:"metadata only",
  };
}

export function createEvidenceDocument(input:{
  caseId:string; name:string; evidenceType:string; mimeType:string; sizeBytes:number;
  actor:string; requestId?:string;
}):ActionResult & {documentId?:string} {
  if (!snapshot.cases.some((item) => item.id === input.caseId)) return {ok:false,message:"Case not found"};
  if (!input.evidenceType.trim()) return {ok:false,message:"A file name and evidence type are required"};
  const uploadError = validateUploadFile(input.name, input.sizeBytes);
  if (uploadError) return {ok:false,message:uploadError};
  const request = input.requestId ? snapshot.evidenceRequests.find((item) => item.id === input.requestId && item.caseId === input.caseId) : undefined;
  if (input.requestId && !request) return {ok:false,message:"Evidence request not found"};
  if (request && request.evidenceType.toLowerCase() !== input.evidenceType.trim().toLowerCase()) return {ok:false,message:"Uploaded evidence type must match the selected request"};
  const timestamp = now();
  const document=buildMetadataDocument({...input,idPrefix:"DOC",source:"patient upload",timestamp});
  snapshot = {
    ...snapshot,
    documents:[document,...snapshot.documents],
    evidenceRequests:request?snapshot.evidenceRequests.map((item)=>item.id===request.id?{...item,status:"provided",resolvedDocumentId:document.id,resolvedAt:timestamp,resolvedBy:input.actor}:item):snapshot.evidenceRequests,
  };
  addCaseEvent(input.caseId,{title:"Evidence upload recorded",detail:`${document.name} (${document.evidenceType}) was recorded.`,actor:input.actor,type:"patient"});
  persist(); emit();
  return {ok:true,message:"Evidence metadata recorded",documentId:document.id};
}

export function createReferenceDocument(input:{
  name:string; evidenceType:string; mimeType:string; sizeBytes:number; actor:string;
}):ActionResult & {documentId?:string} {
  if (!input.evidenceType.trim()) return {ok:false,message:"A file name and evidence type are required"};
  const uploadError = validateUploadFile(input.name, input.sizeBytes);
  if (uploadError) return {ok:false,message:uploadError};
  const timestamp = now();
  const document=buildMetadataDocument({...input,idPrefix:"REF",caseId:REFERENCE_LIBRARY_CASE_ID,source:"analyst entry",timestamp});
  snapshot = {
    ...snapshot,
    documents:[document,...snapshot.documents],
    auditLogs:[{id:addId("LOG"),title:"Reference source metadata recorded",detail:`${document.name} added to the reference library (file details only).`,actor:input.actor,timestamp,type:"analyst"},...snapshot.auditLogs],
  };
  persist(); emit();
  return {ok:true,message:"Reference source metadata recorded",documentId:document.id};
}

export function createEvidenceRequest(input:{
  caseId:string; lineId:string; evidenceType:string; reason:string; actor:string;
}):ActionResult & {requestId?:string} {
  const line = snapshot.lineItems.find((item) => item.id === input.lineId && item.caseId === input.caseId);
  if (!line) return {ok:false,message:"Bill line not found"};
  if (!input.evidenceType.trim() || !input.reason.trim()) return {ok:false,message:"Evidence type and request reason are required"};
  const existing = snapshot.evidenceRequests.find((request) =>
    request.caseId === input.caseId && request.lineId === input.lineId &&
    request.status === "requested" && request.evidenceType.toLowerCase() === input.evidenceType.trim().toLowerCase(),
  );
  if (existing) return {ok:true,message:"This evidence is already requested",requestId:existing.id};
  const timestamp = now();
  const request:EvidenceRequest = {
    id:addId("REQ"),caseId:input.caseId,lineId:input.lineId,evidenceType:input.evidenceType.trim(),
    reason:input.reason.trim(),status:"requested",createdAt:timestamp,
  };
  const notification:Notification = {
    id:addId("N"),caseId:input.caseId,title:"Additional evidence requested",
    text:`${request.evidenceType} was requested for one of your bill lines. Open the case to see the details.`,unread:true,date:dateOnly(timestamp),recipientId:snapshot.cases.find((item)=>item.id===input.caseId)?.ownerId ?? "user-ananya",
  };
  snapshot = {
    ...snapshot,
    evidenceRequests:[request,...snapshot.evidenceRequests],
    notifications:[notification,...snapshot.notifications],
  };
  addCaseEvent(input.caseId,{title:"Targeted evidence requested",detail:`${request.evidenceType}: ${request.reason}`,actor:input.actor,type:"analyst"});
  persist(); emit();
  return {ok:true,message:"Evidence requested",requestId:request.id};
}

export function resolveEvidenceRequest(input:{
  requestId:string; status:"not available"|"not applicable"; reason:string; actor:string;
}):ActionResult {
  const request = snapshot.evidenceRequests.find((item) => item.id === input.requestId);
  if (!request) return {ok:false,message:"Evidence request not found"};
  if (!input.reason.trim()) return {ok:false,message:"A reason is required"};
  const timestamp = now();
  snapshot = {
    ...snapshot,
    evidenceRequests:snapshot.evidenceRequests.map((item)=>item.id===request.id?{...item,status:input.status,resolutionReason:input.reason.trim(),resolvedAt:timestamp,resolvedBy:input.actor}:item),
  };
  addCaseEvent(request.caseId,{title:`Evidence marked ${input.status}`,detail:`${request.evidenceType}: ${input.reason.trim()}`,actor:input.actor,type:"analyst"});
  persist(); emit();
  return {ok:true,message:"Evidence request updated"};
}

export function canonicalEvidenceType(value: string) {
  const known = [...new Set([...snapshot.evidencePolicies.flatMap((policy) => policy.requiredDocumentTypes), "Itemized bill"])];
  const wanted = value.trim().toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  return known.find((entry) => entry.toLowerCase().replace(/[^a-z0-9]+/g," ").trim() === wanted);
}

export function addEvidenceLink(input:{
  caseId:string; lineId:string; documentId:string; relationship:EvidenceLink["relationship"];
  evidenceType:string; pageNumber?:number; recordReference?:string; timestamp?:string;
  extractedText?:string; extractedFields?:Record<string,string|number|boolean|null>;
  matchReason:string; confidence:number; reviewStatus:EvidenceLink["reviewStatus"];
  quantityUnit?:string;
  serviceEventType?:EvidenceLink["serviceEventType"]; actor:string;
}):ActionResult & {linkId?:string; recognizedType?:boolean} {
  const line = snapshot.lineItems.find((item) => item.id === input.lineId && item.caseId === input.caseId);
  if (!line) return {ok:false,message:"Bill line not found"};
  const entry = snapshot.cases.find((item) => item.id === input.caseId);
  if (!entry || !EDITABLE.includes(entry.status)) return {ok:false,message:"Evidence can only be linked while the case is under automated or expert review. Return the report for correction first if it is already published."};
  const blocked = expertConsentBlock(input.caseId); if (blocked) return blocked;
  const document = snapshot.documents.find((item) => item.id === input.documentId && item.caseId === input.caseId);
  if (!document) return {ok:false,message:"Source document not found for this case"};
  if (!input.evidenceType.trim() || !input.matchReason.trim()) return {ok:false,message:"Evidence type and match rationale are required"};
  if (input.pageNumber!==undefined&&(!Number.isInteger(input.pageNumber)||input.pageNumber<1)) return {ok:false,message:"Page number must be a positive whole number"};
  if (input.pageNumber===undefined&&!input.recordReference?.trim()) {
    return {ok:false,message:"Add a source page number or record reference"};
  }
  if (input.pageNumber && document.pageCount && input.pageNumber > document.pageCount) return {ok:false,message:"Page number exceeds the source document page count"};
  if (!Number.isFinite(input.confidence) || input.confidence < 0 || input.confidence > 1) return {ok:false,message:"Confidence must be between 0 and 1"};
  if (Object.values(input.extractedFields??{}).some((value)=>typeof value==="number"&&!Number.isFinite(value))) return {ok:false,message:"Extracted numeric fields must be finite"};
  if (input.extractedFields && "quantity" in input.extractedFields) {
    const quantity = input.extractedFields.quantity;
    if (typeof quantity !== "number" || quantity < 0) return {ok:false,message:"Event quantity must be a non-negative number"};
    if (!input.quantityUnit?.trim()) return {ok:false,message:"A unit is required when an event quantity is recorded"};
  }
  const canonical = canonicalEvidenceType(input.evidenceType);
  const evidenceType = canonical ?? input.evidenceType.trim();
  const fieldsKey = JSON.stringify(Object.entries(input.extractedFields ?? {}).sort(([a],[b])=>a.localeCompare(b)));
  const duplicate = snapshot.evidenceLinks.find((link)=>link.caseId===input.caseId&&link.lineId===input.lineId&&link.documentId===input.documentId
    &&link.relationship===input.relationship&&link.evidenceType===evidenceType&&link.pageNumber===input.pageNumber
    &&(link.recordReference??"")===(input.recordReference?.trim()??"")&&link.serviceEventType===input.serviceEventType
    &&JSON.stringify(Object.entries(link.extractedFields).sort(([a],[b])=>a.localeCompare(b)))===fieldsKey);
  if (duplicate) return {ok:true,message:"This source record is already linked to the line",linkId:duplicate.id,recognizedType:!!canonical};
  const link:EvidenceLink = {
    id:addId("LINK"),caseId:input.caseId,lineId:input.lineId,documentId:input.documentId,
    relationship:input.relationship,evidenceType,
    pageNumber:input.pageNumber,recordReference:input.recordReference?.trim() || undefined,
    timestamp:input.timestamp?.trim() || undefined,extractedText:input.extractedText?.trim() || undefined,
    extractedFields:input.extractedFields ?? {},matchReason:input.matchReason.trim(),
    confidence:input.confidence,reviewStatus:input.reviewStatus,serviceEventType:input.serviceEventType,
    quantityUnit:input.quantityUnit?.trim() || undefined,
    createdAt:now(),createdBy:input.actor,
  };
  snapshot = {
    ...snapshot,
    evidenceLinks:[link,...snapshot.evidenceLinks],
    lineItems:snapshot.lineItems.map((item)=>item.id===line.id?clearAuditResult(item):item),
  };
  addCaseEvent(input.caseId,{title:"Evidence linked to bill line",detail:`${link.evidenceType} linked to ${line.description} (${document.name}${link.pageNumber?`, page ${link.pageNumber}`:""}${link.recordReference?`, ${link.recordReference}`:""}).`,actor:input.actor,type:"analyst"});
  persist(); emit();
  return {ok:true,message:canonical?"Evidence linked":"Evidence linked, but this type does not match any evidence policy and will not count toward completeness",linkId:link.id,recognizedType:!!canonical};
}

export function updateEvidencePolicy(policyId:string,requiredDocumentTypes:string[],additionalChecks:string[]):ActionResult & {policyId?:string} {
  const policy = snapshot.evidencePolicies.find((item)=>item.id===policyId&&item.active);
  if (!policy) return {ok:false,message:"Active evidence policy not found"};
  const required = [...new Set(requiredDocumentTypes.map((item)=>item.trim()).filter(Boolean))];
  const checks = [...new Set(additionalChecks.map((item)=>item.trim()).filter(Boolean))];
  if (!required.length) return {ok:false,message:"At least one required evidence type must remain"};
  const nextVersion = policy.version.split(".").map((part)=>Number(part)||0);
  nextVersion[nextVersion.length-1] += 1;
  const next:EvidencePolicy = {
    ...policy,id:addId("POL"),version:nextVersion.join("."),requiredDocumentTypes:required,
    additionalChecks:checks,active:true,
  };
  snapshot = {
    ...snapshot,
    evidencePolicies:snapshot.evidencePolicies.map((item)=>item.id===policy.id?{...item,active:false}:item).concat(next),
    lineItems:snapshot.lineItems.map((line)=>line.chargeCategory===policy.category&&openCaseIds().has(line.caseId)?clearAuditResult(line):line),
    auditLogs:[{id:addId("LOG"),title:"Evidence policy version updated",detail:`${policy.category} policy ${policy.version} archived; version ${next.version} is active.`,actor:"Reference data administrator",timestamp:now(),type:"analyst"},...snapshot.auditLogs],
  };
  persist(); emit();
  return {ok:true,message:`Evidence policy version ${next.version} saved`,policyId:next.id};
}

function validRuleDates(from?: string, to?: string) {
  if (!from || !isoDate(from) || from.length !== 10) return false;
  if (to && (!isoDate(to) || to.length !== 10 || to < from)) return false;
  return true;
}
const overlaps = (aFrom: string, aTo: string | undefined, bFrom: string, bTo: string | undefined) => aFrom <= (bTo ?? "9999-12-31") && bFrom <= (aTo ?? "9999-12-31");

export function createRateRule(rule:Omit<RateRule,"id"|"status">):ActionResult {
  if (!Number.isFinite(rule.rate) || rule.rate <= 0) return {ok:false,message:"Enter a rate greater than zero"};
  if (!rule.hospital.trim() || !rule.unit.trim()) return {ok:false,message:"Hospital and unit are required"};
  if (!validRuleDates(rule.effectiveFrom, rule.effectiveTo)) return {ok:false,message:"Effective dates must be valid YYYY-MM-DD dates and the end date cannot precede the start"};
  if (!snapshot.documents.some((item)=>item.id===rule.sourceDocumentId)) return {ok:false,message:"A source document is required"};
  if (!rule.sourceReference?.trim()) return {ok:false,message:"Add a source page or clause reference"};
  const drafter = rule.draftedBy?.trim() || "Reference data administrator";
  const saved={...rule,hospital:rule.hospital.trim(),unit:rule.unit.trim(),draftedBy:drafter,id:addId("RATE"),status:"draft" as const};
  snapshot = {...snapshot,rateRules:[saved,...snapshot.rateRules],auditLogs:[{id:addId("LOG"),title:"Rate rule drafted",detail:`${saved.id}: ${saved.hospital} · ${saved.category} · source ${saved.sourceDocumentId} ${saved.sourceReference}.`,actor:drafter,timestamp:now(),type:"analyst"},...snapshot.auditLogs]};
  persist(); emit();
  return {ok:true,message:"Rate rule saved as draft"};
}

export function createPackageRule(rule:Omit<PackageRule,"id"|"status">):ActionResult {
  if (!rule.packageId.trim() || !rule.packageName.trim()) return {ok:false,message:"Package details are required"};
  if (!validRuleDates(rule.effectiveFrom, rule.effectiveTo)) return {ok:false,message:"Effective dates must be valid YYYY-MM-DD dates and the end date cannot precede the start"};
  if (!snapshot.documents.some((item)=>item.id===rule.sourceDocumentId)) return {ok:false,message:"A source document is required"};
  if (!rule.sourceReference?.trim()) return {ok:false,message:"Add a source page or clause reference"};
  const drafter = rule.draftedBy?.trim() || "Reference data administrator";
  const saved={...rule,draftedBy:drafter,id:addId("PACK"),status:"draft" as const};
  snapshot = {...snapshot,packageRules:[saved,...snapshot.packageRules],auditLogs:[{id:addId("LOG"),title:"Package rule drafted",detail:`${saved.id}: ${saved.packageName} · source ${saved.sourceDocumentId} ${saved.sourceReference}.`,actor:drafter,timestamp:now(),type:"analyst"},...snapshot.auditLogs]};
  persist(); emit();
  return {ok:true,message:"Package rule saved as draft"};
}

export function reviewRateRule(input:{
  ruleId:string; decision:"approved"|"expired"; rationale:string; actor:string;
}):ActionResult {
  const rule=snapshot.rateRules.find((item)=>item.id===input.ruleId);
  if (!rule) return {ok:false,message:"Rate rule not found"};
  if (rule.status!=="draft" && !(rule.status==="approved"&&input.decision==="expired")) return {ok:false,message:`A ${rule.status} rule cannot be ${input.decision}`};
  if (!input.rationale.trim()) return {ok:false,message:"Review rationale is required"};
  if (input.decision==="approved") {
    if (rule.draftedBy && sameText(rule.draftedBy,input.actor)) return {ok:false,message:"A rule must be approved by someone other than the person who drafted it"};
    if (!snapshot.documents.some((document)=>document.id===rule.sourceDocumentId)) return {ok:false,message:"The source document is no longer available"};
    const clash=snapshot.rateRules.find((other)=>other.id!==rule.id&&other.status==="approved"&&sameText(other.hospital,rule.hospital)
      &&sameText(other.payer,rule.payer)&&sameText(other.serviceCode,rule.serviceCode)&&(rule.serviceCode||other.category===rule.category)
      &&overlaps(rule.effectiveFrom,rule.effectiveTo,other.effectiveFrom,other.effectiveTo));
    if (clash) return {ok:false,message:`Conflicts with approved rule ${clash.id} (same hospital, payer and service, overlapping dates). Expire it first.`};
  }
  const timestamp=now();
  const open=openCaseIds();
  snapshot={
    ...snapshot,
    rateRules:snapshot.rateRules.map((item)=>item.id===rule.id?{...item,status:input.decision,reviewedBy:input.actor,reviewedAt:timestamp,reviewRationale:input.rationale.trim()}:item),
    lineItems:snapshot.lineItems.map((line)=>{
      const entry=snapshot.cases.find((item)=>item.id===line.caseId);
      const affected=!!entry&&open.has(entry.id)&&sameText(entry.hospital,rule.hospital)&&(line.chargeCategory===rule.category||(!!rule.serviceCode&&line.billingCode===rule.serviceCode));
      return affected?clearAuditResult(line):line;
    }),
    auditLogs:[{id:addId("LOG"),title:`Rate rule ${input.decision}`,detail:`${rule.id}: ${input.rationale.trim()}`,actor:input.actor,timestamp,type:"analyst"},...snapshot.auditLogs],
  };
  persist(); emit();
  return {ok:true,message:`Rate rule ${input.decision}`};
}

export function reviewPackageRule(input:{
  ruleId:string; decision:"approved"|"expired"; rationale:string; actor:string;
}):ActionResult {
  const rule=snapshot.packageRules.find((item)=>item.id===input.ruleId);
  if (!rule) return {ok:false,message:"Package rule not found"};
  if (rule.status!=="draft" && !(rule.status==="approved"&&input.decision==="expired")) return {ok:false,message:`A ${rule.status} rule cannot be ${input.decision}`};
  if (!input.rationale.trim()) return {ok:false,message:"Review rationale is required"};
  if (input.decision==="approved") {
    if (rule.draftedBy && sameText(rule.draftedBy,input.actor)) return {ok:false,message:"A rule must be approved by someone other than the person who drafted it"};
    if (!snapshot.documents.some((document)=>document.id===rule.sourceDocumentId)) return {ok:false,message:"The source document is no longer available"};
    const clash=snapshot.packageRules.find((other)=>other.id!==rule.id&&other.status==="approved"&&other.packageId===rule.packageId&&sameText(other.hospital,rule.hospital)
      &&sameText(other.payer,rule.payer)&&overlaps(rule.effectiveFrom,rule.effectiveTo,other.effectiveFrom,other.effectiveTo));
    if (clash) return {ok:false,message:`Conflicts with approved package rule ${clash.id} for the same package and dates. Expire it first.`};
  }
  const timestamp=now();
  const open=openCaseIds();
  snapshot={
    ...snapshot,
    packageRules:snapshot.packageRules.map((item)=>item.id===rule.id?{...item,status:input.decision,reviewedBy:input.actor,reviewedAt:timestamp,reviewRationale:input.rationale.trim()}:item),
    lineItems:snapshot.lineItems.map((line)=>{
      const entry=snapshot.cases.find((item)=>item.id===line.caseId);
      return line.packageId===rule.packageId&&!!entry&&open.has(entry.id)&&sameText(entry.hospital,rule.hospital)?clearAuditResult(line):line;
    }),
    auditLogs:[{id:addId("LOG"),title:`Package rule ${input.decision}`,detail:`${rule.id}: ${input.rationale.trim()}`,actor:input.actor,timestamp,type:"analyst"},...snapshot.auditLogs],
  };
  persist(); emit();
  return {ok:true,message:`Package rule ${input.decision}`};
}

export function createBillVersion(input:{
  caseId:string; documentId:string; kind:BillVersion["kind"]; actor:string; reason?:string;
}):ActionResult & {versionId?:string} {
  const document = snapshot.documents.find((item)=>item.id===input.documentId&&item.caseId===input.caseId);
  if (!document) return {ok:false,message:"Bill document not found"};
  const existing = snapshot.billVersions.find((item)=>item.caseId===input.caseId&&item.documentId===document.id);
  if (existing) return {ok:true,message:"This document is already registered as a bill version",versionId:existing.id};
  const previous = snapshot.billVersions.filter((item)=>item.caseId===input.caseId).sort((a,b)=>b.version-a.version)[0];
  const timestamp = now();
  const version:BillVersion = {
    id:addId("BILL"),caseId:input.caseId,documentId:document.id,version:(previous?.version ?? 0)+1,
    kind:input.kind,createdAt:timestamp,createdBy:input.actor,reason:input.reason?.trim() || undefined,
    extractionStatus:"pending",lines:[],
  };
  snapshot = {
    ...snapshot,
    billVersions:[...snapshot.billVersions,version],
  };
  addCaseEvent(input.caseId,{title:`Bill version ${version.version} recorded`,detail:`${version.kind} document ${document.name} was recorded. Line-by-line changes are not inferred automatically; the review team compares the versions.`,actor:input.actor,type:"analyst"});
  persist(); emit();
  return {ok:true,message:"Bill version recorded; line extraction is pending",versionId:version.id};
}

export function recordExternalResponse(caseId:string,response:string,documentId?:string,actor?:string):ActionResult {
  const item=snapshot.cases.find((entry)=>entry.id===caseId);
  if (!item) return {ok:false,message:"Case not found"};
  if (!response.trim()) return {ok:false,message:"Describe the response being recorded"};
  const document=documentId?snapshot.documents.find((entry)=>entry.id===documentId&&entry.caseId===caseId):undefined;
  if (documentId&&!document) return {ok:false,message:"Response document was not found for this case"};
  addCaseEvent(caseId,{
    title:"External response recorded",
    detail:`${response.trim()}${document?` Document metadata: ${document.name}.`:""}`,
    actor:actor??item.patient,type:"patient",
  });
  persist(); emit();
  return {ok:true,message:"External response recorded"};
}

export function recordExternalSubmission(input:{
  caseId:string; recipient:string; organization:string; channel:string; sentAt:string;
  reference:string; actor:string; proof?:{name:string;mimeType:string;sizeBytes:number};
}):ActionResult {
  const item=snapshot.cases.find((entry)=>entry.id===input.caseId);
  if (!item) return {ok:false,message:"Case not found"};
  if (!input.recipient.trim()||!input.organization.trim()||!input.channel.trim()||!input.sentAt||!input.reference.trim()) return {ok:false,message:"Recipient, organization, channel, date and reference are required"};
  if (!isoDate(input.sentAt) || input.sentAt.length !== 10) return {ok:false,message:"Submission date is invalid"};
  if (input.sentAt > todayIST()) return {ok:false,message:"The date sent cannot be in the future"};
  if (item.status!=="Awaiting External Response"&&!allowedTransitions[item.status]?.includes("Awaiting External Response")) return {ok:false,message:"Select an eligible case action before recording external submission"};
  if (!item.letterApproved) return {ok:false,message:"Approve and save the letter before recording an external submission"};
  if (input.proof) { const proofError=validateUploadFile(input.proof.name,input.proof.sizeBytes); if (proofError) return {ok:false,message:`Proof file: ${proofError}`}; }
  const timestamp=now();
  const proof=input.proof?buildMetadataDocument({
    idPrefix:"DOC",caseId:input.caseId,name:input.proof.name,evidenceType:"Proof of external submission",
    mimeType:input.proof.mimeType,sizeBytes:input.proof.sizeBytes,source:"patient upload",timestamp,
  }):undefined;
  snapshot={
    ...snapshot,
    cases:snapshot.cases.map((entry)=>entry.id===item.id?{
      ...entry,
      externalSubmission:{
        recipient:input.recipient.trim(),organization:input.organization.trim(),channel:input.channel.trim(),
        sentAt:input.sentAt,reference:input.reference.trim(),userRecorded:true,proofDocumentId:proof?.id,
      },
      status:"Awaiting External Response",nextAction:"Await user-recorded external response",lastUpdated:dateOnly(timestamp),
    }:entry),
    documents:proof?[proof,...snapshot.documents]:snapshot.documents,
    auditLogs:[{id:addId("LOG"),title:"External submission recorded",detail:`${input.organization.trim()} · ${input.channel.trim()} · reference ${input.reference.trim()}. Delivery is user-reported and not verified.`,actor:input.actor,timestamp,type:"patient"},...snapshot.auditLogs],
  };
  addCaseEvent(item.id,{title:"External submission recorded",detail:`User reports sending to ${input.organization.trim()} via ${input.channel.trim()} on ${input.sentAt}. Reference: ${input.reference.trim()}. Delivery is not verified by MedAudit.`,actor:input.actor,type:"patient"});
  persist(); emit();
  return {ok:true,message:"Submission record saved"};
}

export function recordCaseOutcome(input:{
  caseId:string; value:CaseOutcomeValue; finalAmount?:number; note:string; actor:string;
  evidence?:{name:string;mimeType:string;sizeBytes:number};
}):ActionResult {
  const item=snapshot.cases.find((entry)=>entry.id===input.caseId);
  if (!item) return {ok:false,message:"Case not found"};
  if (!input.value.trim()||!input.note.trim()) return {ok:false,message:"Outcome and notes are required"};
  if (!(CASE_OUTCOME_OPTIONS as readonly string[]).includes(input.value)) return {ok:false,message:"Choose one of the listed outcomes"};
  if (input.finalAmount!==undefined&&(!Number.isFinite(input.finalAmount)||input.finalAmount<0)) return {ok:false,message:"Final amount must be a non-negative number"};
  if (input.finalAmount!==undefined&&input.finalAmount>item.billAmount) return {ok:false,message:"The final amount cannot exceed the original bill amount"};
  if ((input.value==="Resolved — full correction"||input.value==="Resolved — partial correction")&&input.finalAmount===undefined) return {ok:false,message:"Enter the final amount you were asked to pay for a corrected bill"};
  if (input.evidence) { const evidenceError=validateUploadFile(input.evidence.name,input.evidence.sizeBytes); if (evidenceError) return {ok:false,message:`Evidence file: ${evidenceError}`}; }
  const nextStatus:CaseStatus=input.value==="User chose not to proceed"?"Closed — No Action":input.value==="Still unresolved"?item.status:"Resolved";
  if (nextStatus!==item.status&&!allowedTransitions[item.status]?.includes(nextStatus)) return {ok:false,message:"Case status does not allow this outcome yet"};
  const timestamp=now();
  const evidence=input.evidence?buildMetadataDocument({
    idPrefix:"DOC",caseId:input.caseId,name:input.evidence.name,evidenceType:"Final outcome evidence",
    mimeType:input.evidence.mimeType,sizeBytes:input.evidence.sizeBytes,source:"patient upload",timestamp,
  }):undefined;
  snapshot={
    ...snapshot,
    cases:snapshot.cases.map((entry)=>entry.id===item.id?{
      ...entry,
      outcome:{value:input.value.trim(),finalAmount:input.finalAmount,evidence:evidence?.name??"No source document provided",evidenceDocumentId:evidence?.id,note:input.note.trim()},
      status:nextStatus,nextAction:input.value==="Still unresolved"?"Await further user update":nextStatus==="Closed — No Action"?"Case closed without action":"Final case summary available",
      lastUpdated:dateOnly(timestamp),
    }:entry),
    documents:evidence?[evidence,...snapshot.documents]:snapshot.documents,
    auditLogs:[{id:addId("LOG"),title:"Case outcome recorded",detail:`${input.value.trim()}: ${input.note.trim()}`,actor:input.actor,timestamp,type:"patient"},...snapshot.auditLogs],
  };
  addCaseEvent(item.id,{title:"Case outcome recorded",detail:`${input.value.trim()}: ${input.note.trim()}${evidence?` Evidence metadata: ${evidence.name}.`:""}`,actor:input.actor,type:"patient"});
  persist(); emit();
  return {ok:true,message:input.value==="Still unresolved"?"Outcome update recorded":"Final outcome recorded"};
}

const BILLING_BASES = ["administered","issued","per-package","unknown"] as const;

export function correctBillLine(input:{
  caseId:string; lineId:string; field:LineCorrection["field"]; value:string|number;
  reason:string; actor:string;
}):ActionResult {
  const line = snapshot.lineItems.find((item)=>item.id===input.lineId&&item.caseId===input.caseId);
  if (!line) return {ok:false,message:"Bill line not found"};
  const entry = snapshot.cases.find((item)=>item.id===input.caseId);
  if (!entry || !EDITABLE.includes(entry.status)) return {ok:false,message:"Lines can only be corrected while the case is under review. Return a published report for correction first."};
  const blocked = expertConsentBlock(input.caseId); if (blocked) return blocked;
  if (!input.reason.trim()) return {ok:false,message:"Correction reason is required"};
  const updated:ExtractedLine = {...line};
  let previousValue:string|number|null;
  let correctedValue:string|number;
  const text=()=>typeof input.value==="string"?input.value.trim():"";
  const money=(label:string)=>typeof input.value==="number"&&Number.isFinite(input.value)&&input.value>=0?undefined:`A non-negative ${label} is required`;
  switch(input.field) {
    case "description":
      if (!text()) return {ok:false,message:"A non-empty description is required"};
      previousValue=line.description; correctedValue=text(); updated.description=text(); break;
    case "quantity": {
      const error=money("quantity"); if (error) return {ok:false,message:error};
      previousValue=line.quantity; correctedValue=input.value as number; updated.originalQuantity=line.originalQuantity??line.quantity;
      updated.quantity=input.value as number; updated.quantityValidated=true; break; }
    case "unitRate": {
      const error=money("unit rate"); if (error) return {ok:false,message:error};
      previousValue=line.unit; correctedValue=input.value as number; updated.originalUnitRate=updated.originalUnitRate??line.unit; updated.unit=input.value as number; break; }
    case "amount": {
      const error=money("amount"); if (error) return {ok:false,message:error};
      previousValue=line.total; correctedValue=input.value as number; updated.originalTotal=updated.originalTotal??line.total; updated.total=input.value as number; break; }
    case "taxAmount": {
      const error=money("tax amount"); if (error) return {ok:false,message:error};
      previousValue=line.taxAmount??null; correctedValue=input.value as number; updated.taxAmount=input.value as number; break; }
    case "discountAmount": {
      const error=money("discount amount"); if (error) return {ok:false,message:error};
      previousValue=line.discountAmount??null; correctedValue=input.value as number; updated.discountAmount=input.value as number; break; }
    case "serviceDateTime": {
      const value=text();
      if (!value||!isoDate(value)||(value.length>10&&Number.isNaN(Date.parse(value)))) return {ok:false,message:"Enter the service date as YYYY-MM-DD (optionally with a time and offset, e.g. 2026-11-02T09:30:00+05:30)"};
      previousValue=line.serviceDateTime??null; correctedValue=value; updated.serviceDateTime=value; break; }
    case "billingCode":
      if (!text()) return {ok:false,message:"A billing code is required"};
      previousValue=line.billingCode??null; correctedValue=text(); updated.billingCode=text(); break;
    case "unitOfMeasure":
      if (!text()) return {ok:false,message:"A unit of measure is required"};
      previousValue=line.unitOfMeasure??null; correctedValue=text(); updated.unitOfMeasure=text(); break;
    case "medicineBillingBasis":
      if (!(BILLING_BASES as readonly string[]).includes(text())) return {ok:false,message:"Choose administered, issued, per-package or unknown"};
      previousValue=line.medicineBillingBasis??null; correctedValue=text(); updated.medicineBillingBasis=text() as typeof BILLING_BASES[number]; break;
    case "packageId":
      previousValue=line.packageId??null; correctedValue=text(); updated.packageId=text()||undefined; break;
    case "requiresClinicalReview":
      if (text()!=="true"&&text()!=="false") return {ok:false,message:"Choose yes or no"};
      previousValue=line.requiresClinicalReview?"true":"false"; correctedValue=text(); updated.requiresClinicalReview=text()==="true"; break;
    default: return {ok:false,message:"This field cannot be corrected"};
  }
  if (String(previousValue??"")===String(correctedValue)) return {ok:false,message:"The value is unchanged"};
  const correction:LineCorrection = {
    id:addId("CORR"),caseId:input.caseId,lineId:input.lineId,field:input.field,
    previousValue,correctedValue,reason:input.reason.trim(),correctedBy:input.actor,correctedAt:now(),
  };
  const cleared=clearAuditResult(updated);
  snapshot = {
    ...snapshot,
    lineItems:snapshot.lineItems.map((item)=>item.id===line.id?cleared:item),
    lineCorrections:[correction,...snapshot.lineCorrections],
    auditLogs:[{id:addId("LOG"),title:"Bill line correction recorded",detail:`${line.id}: ${input.field} corrected. Reason: ${correction.reason}`,actor:input.actor,timestamp:correction.correctedAt,type:"analyst"},...snapshot.auditLogs],
  };
  addCaseEvent(input.caseId,{title:"Bill line corrected",detail:`${line.id}: ${input.field} correction recorded with rationale. Prior automated audit results remain in history; rerun checks to evaluate the corrected value.`,actor:input.actor,type:"analyst"});
  persist(); emit();
  return {ok:true,message:"Line correction recorded"};
}

/** An analyst confirms that a patient-edited quantity matches the source page. */
export function validateLineQuantity(input:{caseId:string; lineId:string; actor:string; reason:string}):ActionResult {
  const line = snapshot.lineItems.find((item)=>item.id===input.lineId&&item.caseId===input.caseId);
  if (!line) return {ok:false,message:"Bill line not found"};
  const entry = snapshot.cases.find((item)=>item.id===input.caseId);
  if (!entry || !EDITABLE.includes(entry.status)) return {ok:false,message:"Lines can only be validated while the case is under review"};
  const blocked = expertConsentBlock(input.caseId); if (blocked) return blocked;
  if (!input.reason.trim()) return {ok:false,message:"Describe the source page that supports this quantity"};
  snapshot={...snapshot,lineItems:snapshot.lineItems.map((item)=>item.id===line.id?{...clearAuditResult(item),quantityValidated:true}:item)};
  addCaseEvent(input.caseId,{title:"Quantity validated against source",detail:`${line.description}: ${input.reason.trim()}`,actor:input.actor,type:"analyst"});
  persist(); emit();
  return {ok:true,message:"Quantity validated; rerun checks to evaluate it"};
}

const CHECK_FINDING_CATEGORY:Record<string,string> = {
  "duplicate":"Duplicate charge","arithmetic":"Arithmetic error","incorrect quantity":"Incorrect quantity",
  "incorrect pricing":"Incorrect pricing","upcoding":"Upcoding","unbundling":"Unbundling","phantom billing":"Service not evidenced",
  "package overlap":"Package overlap","incorrect duration":"Incorrect duration","medical necessity":"Medical necessity",
  "evidence completeness":"Missing supporting records",
};

/** What the automated checks flagged on a line, as a plain category (used to label reviewer-confirmed findings). */
export function flaggedCategory(line:ExtractedLine, checks:StoreSnapshot["auditChecks"]=snapshot.auditChecks) {
  const own=checks.filter((check)=>line.auditCheckIds?.includes(check.id));
  const pick=own.find((check)=>check.status==="confirmed")??own.find((check)=>check.status==="potential");
  return pick?CHECK_FINDING_CATEGORY[pick.type]??"Billing discrepancy":"Billing discrepancy";
}

export function recordAuditReview(input:{
  caseId:string; lineId:string; reviewer:string; reviewerRole:AuditReview["reviewerRole"];
  decision:AuditOutcome; rationale:string; amountAtIssue?:number;
}):ActionResult {
  const line = snapshot.lineItems.find((item)=>item.id===input.lineId&&item.caseId===input.caseId);
  if (!line) return {ok:false,message:"Bill line not found"};
  if (!input.rationale.trim()) return {ok:false,message:"Review rationale is required"};
  if (!line.auditCheckIds?.length) return {ok:false,message:"Run checks for this line before recording a human review"};
  const reviewCase = snapshot.cases.find((item)=>item.id===input.caseId);
  if (!reviewCase || !["Expert Review","Report Pending Approval"].includes(reviewCase.status)) return {ok:false,message:"Human review can only be recorded while the case is in expert review"};
  if ((input.reviewerRole as string)==="patient") return {ok:false,message:"Patient comments cannot count as the qualified human review"};
  const blocked = expertConsentBlock(input.caseId); if (blocked) return blocked;
  const confirmed = input.decision==="Confirmed discrepancy";
  // A confirmed discrepancy carries the amount at issue: the reviewer's figure, else the amount the checks calculated.
  const amountAtIssue = confirmed ? (input.amountAtIssue ?? line.amountAtIssue) : undefined;
  if (confirmed) {
    if (amountAtIssue===undefined) return {ok:false,message:"Enter the amount at issue for this confirmed discrepancy (for a duplicate, usually the full line amount)"};
    if (!Number.isFinite(amountAtIssue)||amountAtIssue<=0) return {ok:false,message:"The amount at issue must be more than ₹0"};
    if (amountAtIssue>line.total+AUDIT_TOLERANCE_RUPEES) return {ok:false,message:`The amount at issue cannot exceed the line total (${formatINR(line.total)})`};
  } else if (input.amountAtIssue!==undefined) return {ok:false,message:"An amount at issue is recorded only for a confirmed discrepancy"};
  const priorReview = [...snapshot.auditReviews].reverse().find((review)=>review.lineId===line.id);
  const priorOutcome = priorReview?.decision ?? line.auditOutcome;
  const timestamp = now();
  const review:AuditReview = {
    id:addId("REV"),caseId:input.caseId,lineId:input.lineId,reviewer:input.reviewer,
    reviewerRole:input.reviewerRole,decision:input.decision,rationale:input.rationale.trim(),
    overrideOf:priorOutcome && priorOutcome !== input.decision ? priorOutcome : undefined,
    auditRunId:snapshot.auditChecks.find((check)=>line.auditCheckIds?.includes(check.id))?.runId,
    amountAtIssue:amountAtIssue===undefined?undefined:Math.round(amountAtIssue*100)/100,
    timestamp,
  };
  // Keep one reviewer-confirmed finding per line in step with the latest review: create or update it on a
  // confirmation, and withdraw it if a later review no longer confirms the discrepancy.
  const existing = snapshot.findings.find((finding)=>finding.caseId===input.caseId&&finding.lineId===line.id&&finding.fromReviewId);
  let findings = snapshot.findings;
  if (confirmed) {
    const category = flaggedCategory(line);
    const finding:Finding = {
      id:existing?.id ?? addId("F"),caseId:input.caseId,lineId:line.id,fromReviewId:review.id,
      title:`${category}: ${line.description}`,category,
      severity:review.amountAtIssue!>=Math.max(5000,line.total*0.5)?"High":review.amountAtIssue!>=1000?"Medium":"Low",
      amount:line.total,amountAtIssue:review.amountAtIssue,outcome:"Confirmed discrepancy",status:"Approved",
      evidence:review.rationale,confidence:"High",explanation:review.rationale,automatedRationale:line.auditRationale,
      rationale:review.rationale,reviewedBy:input.reviewer,reviewedAt:timestamp,
      supportingEvidenceIds:snapshot.evidenceLinks.filter((link)=>link.lineId===line.id&&link.reviewStatus==="accepted").map((link)=>link.id),
      history:[{id:addId("EV"),title:existing?"Finding updated from human review":"Finding created from human review",detail:`${input.reviewerRole} confirmed the discrepancy: ${review.rationale}`,actor:input.reviewer,timestamp,type:"analyst"},...(existing?.history??[])],
    };
    findings = existing ? findings.map((item)=>item.id===existing.id?finding:item) : [finding,...findings];
  } else if (existing && existing.status!=="Rejected") {
    findings = findings.map((item)=>item.id===existing.id?{...item,status:"Rejected",rationale:`A later review recorded “${input.decision}”.`,history:[{id:addId("EV"),title:"Finding withdrawn",detail:`A later ${input.reviewerRole} review recorded “${input.decision}”: ${review.rationale}`,actor:input.reviewer,timestamp,type:"analyst"},...item.history]}:item);
  }
  snapshot = {...snapshot,auditReviews:[...snapshot.auditReviews,review],findings};
  addCaseEvent(input.caseId,{title:"Human review recorded",detail:`${input.reviewerRole} review: ${input.decision}${review.amountAtIssue!==undefined?` (${formatINR(review.amountAtIssue)} at issue)`:""}. ${review.rationale}`,actor:input.reviewer,type:input.reviewerRole==="patient"?"patient":"analyst"});
  persist(); emit();
  return {ok:true,message:confirmed?"Human review recorded and the confirmed finding added to the report":"Human review recorded"};
}

export function prepareReport(input:{
  caseId:string; action:"return"|"approve"; actor:string; explanatoryWording?:string;
}):ActionResult {
  const item = snapshot.cases.find((entry)=>entry.id===input.caseId);
  if (!item) return {ok:false,message:"Case not found"};
  if (input.action === "return") {
    if (!["Report Pending Approval","Report Ready"].includes(item.status)) return {ok:false,message:"Only a report awaiting approval, or a published report that has not been acted on, can be returned for correction"};
    if (item.status==="Report Ready" && item.externalSubmission) return {ok:false,message:"This report has already been used in a recorded submission and cannot be withdrawn"};
    snapshot = {
      ...snapshot,
      cases:snapshot.cases.map((entry)=>entry.id===item.id?{
        ...entry,status:"Expert Review",reportApproved:false,reportReturnedForCorrection:true,
        nextAction:"Report correction required",lastUpdated:dateOnly(now()),
      }:entry),
    };
    addCaseEvent(item.id,{title:"Report returned for correction",detail:item.status==="Report Ready"?"A published report was withdrawn for correction.":"Correction identified before publication; no report was published.",actor:input.actor,type:"analyst"});
    persist(); emit();
    return {ok:true,message:"Report returned for correction"};
  }
  if (item.status !== "Report Pending Approval") return {ok:false,message:"Move the case to Report Pending Approval before publication"};
  const blocked = expertConsentBlock(item.id); if (blocked) return blocked;
  if (!item.qualityReviewed) return {ok:false,message:"Complete the quality checklist before publication"};
  const lines = snapshot.lineItems.filter((line)=>line.caseId===item.id);
  if (!lines.length) return {ok:false,message:"A report needs at least one extracted bill line"};
  if (lines.some((line)=>!line.auditCheckIds?.length)) return {ok:false,message:"Run the evidence-based checks for every bill line before report review"};
  const latestRun=(line:ExtractedLine)=>snapshot.auditChecks.find((check)=>line.auditCheckIds?.includes(check.id))?.runId;
  const humanReview=(line:ExtractedLine)=>[...snapshot.auditReviews].reverse().find((review)=>review.caseId===item.id&&review.lineId===line.id&&(review.reviewerRole as string)!=="patient"&&review.auditRunId===latestRun(line));
  const missingReview = lines.find((line)=>!humanReview(line));
  if (missingReview) return {ok:false,message:`Human review is required for ${missingReview.description}`};
  const clinicalLine = lines.find((line)=>line.requiresClinicalReview&&!snapshot.auditReviews.some((review)=>
    review.caseId===item.id&&review.lineId===line.id&&review.reviewerRole==="clinician"&&review.auditRunId===latestRun(line),
  ));
  if (clinicalLine) return {ok:false,message:`Qualified clinical review is required for ${clinicalLine.description}`};
  const undecided = snapshot.findings.find((finding)=>finding.caseId===item.id&&(finding.status==="Needs review"||finding.status==="Escalated"));
  if (undecided) return {ok:false,message:`Finding “${undecided.title}” still needs a reviewer decision (approve, amend, reject or request more evidence) before publication`};
  const approvedAt = now();
  const version = (item.reportVersion ?? 0) + 1;
  const report:AuditReportSnapshot = {
    id:addId("REPORT"),caseId:item.id,version,approvedAt,approvedBy:input.actor,
    explanatoryWording:input.explanatoryWording?.trim() ?? "",
    billTotalCheck:item.billTotalCheck,
    lines:lines.map((line)=>{
      const review=humanReview(line)!;
      const confirmed=review.decision==="Confirmed discrepancy";
      return {
        lineId:line.id,description:line.description,quantity:line.quantity,unitRate:line.unit,amount:line.total,
        outcome:review.decision,automatedOutcome:line.auditOutcome,
        amountAtIssue:confirmed?(review.amountAtIssue??(line.auditOutcome==="Confirmed discrepancy"?line.amountAtIssue:undefined)):undefined,
        rationale:line.auditRationale,
        checks:snapshot.auditChecks.filter((check)=>line.auditCheckIds?.includes(check.id)),
        evidence:snapshot.evidenceLinks.filter((link)=>link.lineId===line.id&&link.reviewStatus==="accepted"),
        review,
      };
    }),
    findings:snapshot.findings.filter((finding)=>finding.caseId===item.id&&finding.status!=="Rejected").map((finding)=>structuredClone(finding)),
  };
  snapshot = {
    ...snapshot,
    reportSnapshots:[...snapshot.reportSnapshots,report],
    cases:snapshot.cases.map((entry)=>entry.id===item.id?{
      ...entry,status:"Report Ready",reportApproved:true,reportReturnedForCorrection:false,
      reportVersion:version,nextAction:"Report ready for patient",lastUpdated:dateOnly(approvedAt),
    }:entry),
    auditLogs:[{id:addId("LOG"),title:"Report approved for publication",detail:`Report version ${version} approved by ${input.actor}.`,actor:input.actor,timestamp:approvedAt,type:"analyst"},...snapshot.auditLogs],
  };
  addCaseEvent(item.id,{title:"Report approved for publication",detail:`Report version ${version} approved. The report preserves the reviewed line outcomes and source links.`,actor:input.actor,type:"analyst"});
  persist(); emit();
  return {ok:true,message:"Report approved and published"};
}

export function setQualityChecklistItem(caseId:string,key:string,checked:boolean):ActionResult {
  if (!QUALITY_REVIEW_ITEMS.some((item)=>item===key)) return {ok:false,message:"Unknown quality-review item"};
  const item=snapshot.cases.find((entry)=>entry.id===caseId);
  if (!item) return {ok:false,message:"Case not found"};
  snapshot={
    ...snapshot,
    cases:snapshot.cases.map((entry)=>entry.id===caseId?{
      ...entry,qualityChecklist:{...entry.qualityChecklist,[key]:checked},
      qualityReviewed:false,qualityReviewedBy:undefined,qualityReviewedAt:undefined,
    }:entry),
  };
  persist(); emit();
  return {ok:true,message:"Quality checklist updated"};
}

export function completeQualityReview(caseId:string,actor:string):ActionResult {
  const item=snapshot.cases.find((entry)=>entry.id===caseId);
  if (!item) return {ok:false,message:"Case not found"};
  const missing=QUALITY_REVIEW_ITEMS.filter((key)=>item.qualityChecklist?.[key]!==true);
  if (missing.length) return {ok:false,message:`Complete all quality checks first: ${missing.join(", ")}`};
  const timestamp=now();
  snapshot={
    ...snapshot,
    cases:snapshot.cases.map((entry)=>entry.id===caseId?{...entry,qualityReviewed:true,qualityReviewedBy:actor,qualityReviewedAt:timestamp}:entry),
  };
  addCaseEvent(caseId,{title:"Quality review completed",detail:`All ${QUALITY_REVIEW_ITEMS.length} report-quality checks completed.`,actor,type:"manager"});
  persist(); emit();
  return {ok:true,message:"Quality review completed"};
}

export function updateCaseStatus(caseId:string,status:CaseStatus,nextAction:string,detail?:string):ActionResult {
  const item=snapshot.cases.find((entry)=>entry.id===caseId);
  if(!item) return {ok:false,message:"Case not found"};
  if(!allowedTransitions[item.status]?.includes(status)) return {ok:false,message:"Not allowed in the current status"};
  if(PROTECTED_STATUSES.includes(status)) return {ok:false,message:`“${status}” is set only by the report, patient-action and outcome workflows and cannot be chosen manually`};
  // The paid expert review starts only once its fee is paid or waived (PRD pricing; free when no fee is configured).
  if((status==="Expert Review"||status==="Report Pending Approval")&&item.payment?.status==="due") return {ok:false,message:"The patient has not paid the expert-review fee yet. Wait for payment, or record a waiver first."};
  snapshot={...snapshot,cases:snapshot.cases.map((entry)=>entry.id===caseId?{...entry,status,nextAction,lastUpdated:now()}:entry)};
  addCaseEvent(caseId,{title:"Case status updated",detail:detail||`Status changed to ${status}.`,actor:"MedAudit operations",type:"manager"});
  persist(); emit(); return {ok:true,message:"Status updated"};
}

export function updateCaseRouting(input:{
  caseId:string; analyst?:string; priority?:"Normal"|"High";
}):ActionResult {
  const item=snapshot.cases.find((entry)=>entry.id===input.caseId);
  if (!item) return {ok:false,message:"Case not found"};
  const analyst=input.analyst===undefined?item.analyst:input.analyst.trim()||undefined;
  const priority=input.priority??item.priority;
  snapshot={
    ...snapshot,
    cases:snapshot.cases.map((entry)=>entry.id===item.id?{...entry,analyst,priority,lastUpdated:dateOnly(now())}:entry),
  };
  addCaseEvent(item.id,{title:"Case routing updated",detail:`Analyst: ${analyst??"Unassigned"} · priority: ${priority??"Normal"}.`,actor:"MedAudit operations",type:"manager"});
  persist(); emit();
  return {ok:true,message:"Case routing updated"};
}

export function updateFindingDecision(findingId:string,decision:"Approved"|"Amended"|"Rejected"|"Needs More Evidence"|"Escalated",detail:string,actor="Analyst"):ActionResult {
  if(!detail.trim()) return {ok:false,message:"A rationale is required"};
  const finding=snapshot.findings.find((item)=>item.id===findingId);
  if(!finding) return {ok:false,message:"Finding not found"};
  if((decision==="Approved"||decision==="Amended")&&!finding.evidence.trim()&&!finding.supportingEvidenceIds?.length) return {ok:false,message:"A finding cannot be approved without supporting evidence. Record the source or request more evidence."};
  const casesAllowed=finding.status==="Rejected" && decision==="Rejected";
  if(casesAllowed) return {ok:true,message:"Finding decision is already recorded"};
  const history={id:addId("EV"),title:`Finding ${decision.toLowerCase()}`,detail,actor,timestamp:now(),type:"analyst" as const};
  snapshot={...snapshot,findings:snapshot.findings.map((item)=>item.id===findingId?{...item,status:decision,rationale:detail,history:[history,...item.history]}:item),auditLogs:[{id:addId("LOG"),title:`Finding ${decision.toLowerCase()}`,detail:`${findingId}: ${detail}`,actor,timestamp:now(),type:"analyst"},...snapshot.auditLogs]};
  addCaseEvent(finding.caseId,{title:`Finding ${findingId} ${decision.toLowerCase()}`,detail,actor,type:"analyst"});
  persist(); emit(); return {ok:true,message:"Finding decision recorded"};
}

export function confirmLine(caseId:string,lineId:string,confirmedQuantity:number):ActionResult {
  if(!Number.isFinite(confirmedQuantity)||confirmedQuantity<0) return {ok:false,message:"Quantity must be a non-negative number"};
  const line=snapshot.lineItems.find((item)=>item.id===lineId&&item.caseId===caseId);
  if(!line) return {ok:false,message:"Line not found"};
  if(snapshot.cases.find((item)=>item.id===caseId)?.status!=="Needs User Confirmation") return {ok:false,message:"Extracted lines can only be changed while the case is waiting for your confirmation"};
  const timestamp=now();
  const correction:LineCorrection|undefined=confirmedQuantity!==line.quantity?{
    id:addId("CORR"),caseId,lineId,field:"quantity",previousValue:line.quantity,
    correctedValue:confirmedQuantity,reason:"Patient confirmed the extracted quantity.",
    correctedBy:snapshot.cases.find((item)=>item.id===caseId)?.patient??"Patient",correctedAt:timestamp,
  }:undefined;
  snapshot={
    ...snapshot,
    lineItems:snapshot.lineItems.map((item)=>item.id===lineId?{
      ...item,originalQuantity:item.originalQuantity??item.quantity,quantity:confirmedQuantity,
      correctedQuantity:confirmedQuantity,
      // Keep the billed amount from the source intact. A corrected OCR quantity must not rewrite the invoice.
      confirmedValue:confirmedQuantity,confirmedByUser:true,confirmedAt:timestamp,status:"Verified",
      ...(confirmedQuantity!==line.quantity?{auditOutcome:undefined,amountAtIssue:undefined,auditRationale:undefined,auditCheckIds:[],appliedRuleIds:[]}:{}),
    }:item),
    lineCorrections:correction?[correction,...snapshot.lineCorrections]:snapshot.lineCorrections,
  };
  addCaseEvent(caseId,{title:"Extracted bill line confirmed",detail:`${line.description} quantity confirmed as ${confirmedQuantity}.`,actor:snapshot.cases.find((item)=>item.id===caseId)?.patient??"Patient",type:"patient"});
  persist(); emit(); return {ok:true,message:"Row confirmed"};
}

export function markLineUnknown(caseId:string,lineId:string):ActionResult {
  if(!snapshot.lineItems.some((item)=>item.id===lineId&&item.caseId===caseId)) return {ok:false,message:"Line not found"};
  if(snapshot.cases.find((item)=>item.id===caseId)?.status!=="Needs User Confirmation") return {ok:false,message:"Extracted lines can only be changed while the case is waiting for your confirmation"};
  snapshot={...snapshot,lineItems:snapshot.lineItems.map((item)=>item.id===lineId&&item.caseId===caseId?{
    ...item,status:"Unknown",auditOutcome:undefined,amountAtIssue:undefined,auditRationale:undefined,auditCheckIds:[],appliedRuleIds:[],
  }:item)};
  addCaseEvent(caseId,{title:"Extracted bill line marked unknown",detail:"Patient could not confirm this extracted line; it remains unresolved for review.",actor:snapshot.cases.find((item)=>item.id===caseId)?.patient??"Patient",type:"patient"});
  persist(); emit(); return {ok:true,message:"Row marked unknown"};
}

export function confirmExtraction(caseId:string):ActionResult {
  const item=snapshot.cases.find((entry)=>entry.id===caseId);
  if(!item) return {ok:false,message:"Case not found"};
  if(item.status!=="Needs User Confirmation") return {ok:false,message:"Only cases needing confirmation can confirm extraction"};
  const lines=snapshot.lineItems.filter((line)=>line.caseId===caseId);
  if(!lines.length) return {ok:false,message:"No extracted bill lines are available to confirm"};
  if(lines.some((line)=>line.status==="Needs confirmation")) return {ok:false,message:"Every low-confidence row must be confirmed or marked unknown"};
  const hasVersion=snapshot.billVersions.some((version)=>version.caseId===caseId);
  const billDocument=snapshot.documents.find((document)=>document.caseId===caseId&&document.evidenceType?.trim().toLowerCase()==="itemized bill");
  const originalVersion:BillVersion[]=!hasVersion&&billDocument?[{
    id:addId("BILL"),caseId,documentId:billDocument.id,version:1,kind:"original",createdAt:now(),createdBy:item.patient,extractionStatus:"complete",
    lines:lines.map((line)=>({lineId:line.id,description:line.originalDescription,quantity:line.quantity,unit:line.unitOfMeasure??"not recorded",unitRate:line.unit,amount:line.total})),
  }]:[];
  snapshot={...snapshot,billVersions:[...snapshot.billVersions,...originalVersion],cases:snapshot.cases.map((entry)=>entry.id===caseId?{...entry,status:"Under Automated Review",nextAction:"Automated audit in progress",lastUpdated:dateOnly(now())}:entry)};
  addCaseEvent(caseId,{title:"Extracted information confirmed",detail:"Patient confirmation completed. The case entered automated review.",actor:item.patient,type:"patient"});
  persist(); emit(); return {ok:true,message:"Extracted information confirmed"};
}

export function markNotificationRead(id:string) {
  snapshot={...snapshot,notifications:snapshot.notifications.map((item)=>item.id===id?{...item,unread:false}:item)};
  persist(); emit();
}

export function markNotificationUnread(id:string) {
  snapshot={...snapshot,notifications:snapshot.notifications.map((item)=>item.id===id?{...item,unread:true}:item)};
  persist(); emit();
}

export function addNotification(notification:Notification) {
  snapshot={...snapshot,notifications:[notification,...snapshot.notifications]};
  persist(); emit();
}

export function deleteNotification(id:string) {
  snapshot={...snapshot,notifications:snapshot.notifications.filter((item)=>item.id!==id)};
  persist(); emit();
}

export function markAllNotificationsRead(recipientId:string) {
  snapshot={...snapshot,notifications:snapshot.notifications.map((item)=>item.recipientId===recipientId?{...item,unread:false}:item)};
  persist(); emit();
}

export function mutateStore(mutator:(draft:StoreSnapshot)=>void) {
  const draft=structuredClone(snapshot);
  mutator(draft);
  snapshot=draft;
  persist();
  emit();
}


// ---------------------------------------------------------------------------
// Additional gated workflows
// ---------------------------------------------------------------------------

export function setConsent(input:{caseId:string; purpose:ConsentPurpose; granted:boolean; actor:string}):ActionResult {
  const item=snapshot.cases.find((entry)=>entry.id===input.caseId);
  if (!item) return {ok:false,message:"Case not found"};
  if (input.purpose==="documentProcessing"&&!input.granted) return {ok:false,message:"Document-processing consent is needed for the audit. To stop processing, close the case instead."};
  if ((item.consents?.[input.purpose]??false)===input.granted) return {ok:true,message:"Consent is already recorded"};
  const timestamp=now();
  snapshot={...snapshot,cases:snapshot.cases.map((entry)=>entry.id===item.id?{
    ...entry,
    consents:{documentProcessing:true,expertReview:false,thirdPartyProcessing:false,...entry.consents,[input.purpose]:input.granted},
    consentLog:[{purpose:input.purpose,granted:input.granted,at:timestamp,noticeVersion:CONSENT_NOTICE_VERSION,method:"in-app toggle",actor:input.actor},...(entry.consentLog??[])],
  }:entry),auditLogs:[{id:addId("LOG"),title:input.granted?"Consent granted":"Consent withdrawn",detail:`${item.id}: ${input.purpose} (notice ${CONSENT_NOTICE_VERSION}).`,actor:input.actor,timestamp,type:"patient"},...snapshot.auditLogs]};
  addCaseEvent(item.id,{title:input.granted?"Consent granted":"Consent withdrawn",detail:`${input.purpose} consent ${input.granted?"granted":"withdrawn"} by the patient.`,actor:input.actor,type:"patient"});
  persist(); emit();
  return {ok:true,message:input.granted?"Consent recorded":"Consent withdrawn"};
}

export function saveInsuranceDetails(input:{caseId:string; amountClaimed:number; amountApproved:number; amountSettled:number; nonPayable:number; copayment:number; deductible:number; patientPaid?:number; status?:string}):ActionResult {
  const item=snapshot.cases.find((entry)=>entry.id===input.caseId);
  if (!item) return {ok:false,message:"Case not found"};
  if (!["Cashless insurance","Reimbursement","Rejected claim"].includes(item.caseType)) return {ok:false,message:"This case has no insurance claim"};
  if (["Resolved","Closed — No Action"].includes(item.status)) return {ok:false,message:"A closed case cannot be edited"};
  const values=[input.amountClaimed,input.amountApproved,input.amountSettled,input.nonPayable,input.copayment,input.deductible,...(input.patientPaid===undefined?[]:[input.patientPaid])];
  if (values.some((value)=>!Number.isFinite(value)||value<0||value>1e10)) return {ok:false,message:"Enter valid non-negative amounts"};
  if (input.amountApproved>input.amountClaimed||input.amountSettled>input.amountApproved) return {ok:false,message:"Settled cannot exceed approved, and approved cannot exceed claimed"};
  snapshot={...snapshot,cases:snapshot.cases.map((entry)=>entry.id===item.id?{...entry,insurance:{
    amountClaimed:input.amountClaimed,amountApproved:input.amountApproved,amountSettled:input.amountSettled,nonPayable:input.nonPayable,
    copayment:input.copayment,deductible:input.deductible,patientPaid:input.patientPaid,status:input.status?.trim()||"Patient-entered",patientEntered:true,
  }}:entry)};
  addCaseEvent(item.id,{title:"Insurance figures entered",detail:"Patient entered figures from the settlement documents. They are not verified until checked against the source.",actor:item.patient,type:"patient"});
  persist(); emit();
  return {ok:true,message:"Insurance figures saved. Run the checks to reconcile them."};
}

export function saveBillVersionLines(input:{versionId:string; actor:string; lines:Array<{lineId?:string; description:string; quantity:number; unitRate:number; amount:number}>}):ActionResult {
  const version=snapshot.billVersions.find((item)=>item.id===input.versionId);
  if (!version) return {ok:false,message:"Bill version not found"};
  if (version.extractionStatus==="complete") return {ok:false,message:"This version's lines are already recorded"};
  if (!input.lines.length) return {ok:false,message:"Add at least one line"};
  const original=snapshot.billVersions.filter((item)=>item.caseId===version.caseId&&item.version<version.version&&item.extractionStatus==="complete").sort((a,b)=>b.version-a.version)[0];
  const known=new Set(original?.lines.map((line)=>line.lineId)??[]);
  const seen=new Set<string>();
  for (const line of input.lines) {
    if (!line.description.trim()) return {ok:false,message:"Every line needs a description"};
    if (![line.quantity,line.unitRate,line.amount].every((value)=>Number.isFinite(value))) return {ok:false,message:"Quantity, rate and amount must be numbers"};
    if (line.lineId&&!known.has(line.lineId)) return {ok:false,message:"A matched line does not exist in the previous version"};
    if (line.lineId&&seen.has(line.lineId)) return {ok:false,message:"A previous line can be matched only once"};
    if (line.lineId) seen.add(line.lineId);
  }
  const lines=input.lines.map((line,index)=>({lineId:line.lineId||`NEW-v${version.version}-${index+1}`,description:line.description.trim(),quantity:line.quantity,unit:"not recorded",unitRate:line.unitRate,amount:line.amount,sourceReference:"patient-entered"}));
  snapshot={...snapshot,billVersions:snapshot.billVersions.map((item)=>item.id===version.id?{...item,lines,extractionStatus:"complete"}:item)};
  addCaseEvent(version.caseId,{title:`Bill version ${version.version} lines recorded`,detail:`${lines.length} line(s) were entered by hand (not OCR) and mapped to the previous version where selected.`,actor:input.actor,type:"patient"});
  persist(); emit();
  return {ok:true,message:"Version lines saved"};
}

export function addManualFinding(caseId:string,input:{title:string;category:string;severity:Finding["severity"];amount:number;explanation:string;evidence:string;lineId?:string},actor="Analyst"):ActionResult {
  const item=snapshot.cases.find((entry)=>entry.id===caseId);
  if (!item) return {ok:false,message:"Case not found"};
  if (!["Expert Review","Report Pending Approval","Under Automated Review","More Information Required"].includes(item.status)) return {ok:false,message:"Findings can only be added while the case is under review"};
  const blocked=expertConsentBlock(caseId); if (blocked) return blocked;
  if (!input.title.trim()||!input.explanation.trim()) return {ok:false,message:"A title and explanation are required"};
  if (!input.evidence.trim()) return {ok:false,message:"Cite the supporting source (document and page) for this finding"};
  if (!["Low","Medium","High"].includes(input.severity)) return {ok:false,message:"Choose a severity"};
  if (!Number.isFinite(input.amount)||input.amount<0||input.amount>item.billAmount) return {ok:false,message:"The amount must be between ₹0 and the bill amount"};
  const finding:Finding={id:addId("F"),caseId,lineId:input.lineId,title:input.title.trim(),category:input.category.trim()||"Other",severity:input.severity,amount:input.amount,status:"Needs review",evidence:input.evidence.trim(),confidence:"Medium",explanation:input.explanation.trim(),analystCreated:true,history:[{id:addId("EV"),title:"Analyst-created finding",detail:input.explanation.trim(),actor,timestamp:now(),type:"analyst"}]};
  snapshot={...snapshot,findings:[finding,...snapshot.findings]};
  addCaseEvent(caseId,{title:"Finding added",detail:finding.title,actor,type:"analyst"});
  persist(); emit();
  return {ok:true,message:"Finding added for review"};
}
