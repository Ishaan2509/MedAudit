// Types for the PRD completion features. Type-only module: store-core and the feature modules import from here.

// ───────── Reference data (FR-014, FR-015, FR-038, PRD §8.3) ─────────
export type ReferenceKind = "nppa-ceiling" | "cghs-rate" | "pmjay-package" | "state-scheme-package" | "hospital-tariff";
export const REFERENCE_KIND_LABELS: Record<ReferenceKind, string> = {
  "nppa-ceiling": "NPPA ceiling price (medicines)",
  "cghs-rate": "CGHS rate schedule",
  "pmjay-package": "PM-JAY health benefit package",
  "state-scheme-package": "State health scheme package",
  "hospital-tariff": "Hospital tariff / package list",
};

export interface ReferenceDataset {
  id: string;
  kind: ReferenceKind;
  name: string;
  /** Source identity (§8.3): owner, official URL or document id, source type, verification date. */
  owner: string;
  sourceUrl?: string;
  sourceDocumentRef?: string;
  verifiedOn: string;
  /** Applicability (§8.3). States/UTs ("All India" for national sources); cities for CGHS city schedules. */
  states: string[];
  cities?: string[];
  /** Hospital name (hospital tariffs only): the tariff applies to this provider alone. */
  hospital?: string;
  /** Free-text conditions shown with every comparison (beneficiary type, empanelment, package rules…). */
  conditions: string;
  /** Validity (§8.3). */
  effectiveFrom: string;
  effectiveTo?: string;
  publishedOn?: string;
  version: string;
  supersedes?: string;
  /** Governance (§8.3). Maker–checker: the approver must differ from the person who drafted or imported it. */
  status: "draft" | "approved" | "retired";
  draftedBy: string;
  draftedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  nextReviewDate?: string;
  retiredBy?: string;
  retiredAt?: string;
  retiredReason?: string;
  /** Entries are stored outside the snapshot; these describe the imported set. */
  entryCount: number;
  entriesRevision: number;
  entriesChecksum?: string;
  importedBy?: string;
  importedAt?: string;
  changeLog: Array<{ at: string; by: string; change: string }>;
  /** Demo datasets carry fictional values and are seeded only into demo data. */
  demo?: boolean;
}

/** Medicine identity read from the bill (or entered by an analyst). Brand is kept but never used to match. */
export interface MedicineIdentity {
  ingredient: string;
  strength: string;
  dosageForm: string;
  packSize?: string;
  brand?: string;
}

/** An exact mapping of a bill line to one reference entry, confirmed by a reviewer (or found by exact key). */
export interface ReferenceMatch {
  datasetId: string;
  key: string;
  /** How many reference units one billed unit contains (a strip of 10 tablets billed as 1 = 10). */
  unitsPerBilledUnit: number;
  /** Which rate variant applies (e.g. "NABH"); default rate when absent. */
  variant?: string;
  matchedBy: string;
  matchedAt: string;
  method: "reviewer" | "exact key";
  note?: string;
}

/** Scheme / beneficiary context that decides whether a scheme rate applies to this case at all (FR-015). */
export interface SchemeContext {
  /** Patient-declared (unverified until staff confirm with the card / letter). */
  cghsBeneficiary?: boolean;
  pmjayBeneficiary?: boolean;
  stateSchemeName?: string;
  stateSchemeBeneficiary?: boolean;
  declaredBy?: string;
  declaredAt?: string;
  /** Staff-verified provider facts. */
  cghsEmpanelled?: boolean;
  pmjayEmpanelled?: boolean;
  stateSchemeEmpanelled?: boolean;
  accreditation?: "NABH" | "non-NABH";
  cityTier?: string;
  beneficiaryVerified?: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationNote?: string;
}

// ───────── Finding taxonomy (FR-017, PRD §8.1) ─────────
export type FindingClass =
  | "Arithmetic error" | "Duplicate / quantity anomaly" | "Possible documentation mismatch" | "Policy / authorization mismatch"
  | "Applicable regulated-price issue" | "Indicative pricing anomaly" | "Insufficient evidence";

// ───────── Document classification (FR-006) ─────────
export interface DocumentClassification {
  predictedType: string;
  confidence: number;
  method: "model" | "filename" | "user";
  model?: string;
  at: string;
  /** Set when the predicted type disagrees with the type the user chose, or confidence is low. */
  needsConfirmation: boolean;
  confirmedType?: string;
  confirmedBy?: string;
  confirmedAt?: string;
  note?: string;
}

// ───────── Financial assistance (FR-028, FR-030 – FR-032) ─────────
export interface AssistanceAnswers {
  state?: string;
  ageOfPatient?: number;
  employment?: "central-government" | "central-pensioner" | "esic-insured" | "state-government" | "private" | "self-employed" | "unemployed" | "other";
  monthlyHouseholdIncome?: "under-10k" | "10k-25k" | "25k-50k" | "50k-1L" | "over-1L";
  rationCard?: "AAY" | "PHH/BPL" | "APL" | "none";
  pmjayCard?: "yes" | "no" | "unsure";
  hospitalType?: "government" | "private" | "charitable-trust" | "unsure";
  householdSize?: number;
}

export interface SchemeRule {
  id: string;
  name: string;
  authority: string;
  scope: string;
  /** "All India" or the state/UT the scheme belongs to. */
  states: string[];
  summary: string;
  /** Plain-language eligibility conditions, shown verbatim. */
  conditions: string[];
  /** Machine-checkable hints; anything not covered stays "needs manual verification". */
  match: {
    maxAge?: number; minAge?: number;
    employment?: AssistanceAnswers["employment"][];
    incomeBands?: NonNullable<AssistanceAnswers["monthlyHouseholdIncome"]>[];
    rationCards?: NonNullable<AssistanceAnswers["rationCard"]>[];
    pmjayCard?: boolean;
    hospitalTypes?: NonNullable<AssistanceAnswers["hospitalType"]>[];
  };
  documents: string[];
  applyRoute: string;
  officialUrl: string;
  sourceVersion: string;
  lastVerified: string;
  active: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export interface SchemeScreeningResult {
  schemeId: string;
  verdict: "potentially relevant" | "needs manual verification" | "unlikely";
  reasons: string[];
}

export interface AssistanceRecord {
  consentAt?: string;
  answers?: AssistanceAnswers;
  screenedAt?: string;
  results?: SchemeScreeningResult[];
  hardship?: {
    requestType: "discount" | "charity-review" | "hardship-review";
    householdSize?: number; incomeBand?: AssistanceAnswers["monthlyHouseholdIncome"]; circumstances: string;
    requestedRemedy: string; includeIncome: boolean;
    letter: string; approvedAt?: string; approvedBy?: string; updatedAt: string;
  };
  paymentPlan?: PaymentPlan;
}

export interface PaymentPlan {
  principal: number;
  firstDueDate: string;
  months: number;
  annualInterestPercent: number;
  upfrontFee: number;
  schedule: Array<{ number: number; dueDate: string; principal: number; interest: number; amount: number }>;
  totalPayable: number;
  totalInterest: number;
  assumptions: string[];
  letter: string;
  status: "draft" | "requested" | "agreed by provider" | "declined by provider";
  approvedAt?: string;
  providerConfirmationDocumentId?: string;
  statusUpdatedAt?: string;
  updatedAt: string;
}

/** FR-029 (P1, off unless enabled): scoped, signed authorization for an analyst / case manager to contact a party. */
export interface NegotiationAuthorization {
  id: string;
  scope: string[];
  recipients: string[];
  expiresAt: string;
  feeDisclosure: string;
  signedName: string;
  signedAt: string;
  revokedAt?: string;
}
export interface OutboundCommunication {
  id: string;
  authorizationId: string;
  at: string;
  by: string;
  channel: "Phone" | "Email" | "Letter" | "In person" | "Portal";
  recipient: string;
  summary: string;
  approvedScriptId?: string;
}

// ───────── Operations ─────────
export type StaffRole = "admin" | "analyst" | "insurance specialist" | "case manager" | "compliance";
export const STAFF_ROLES: StaffRole[] = ["admin", "analyst", "insurance specialist", "case manager", "compliance"];
export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  admin: "Admin / data steward", analyst: "Bill-review analyst", "insurance specialist": "Insurance specialist",
  "case manager": "Case manager", compliance: "Compliance reviewer",
};

/** State/UT legal applicability and grievance routes (PRD §2.2, §10.4). Shown to patients only once counsel approves. */
export interface StateLegalRoute {
  id: string;
  state: string;
  kind: "State" | "Union Territory";
  /** Whether the Central Clinical Establishments Act, 2010 is adopted, a separate state law applies, or unknown. */
  ceaStatus: "Central Act adopted" | "State law" | "Not adopted / unclear" | "Needs verification";
  stateLaw?: string;
  healthAuthority?: string;
  rateDisclosureRule?: string;
  stateSchemes: string[];
  grievanceChannels: Array<{ name: string; url?: string; phone?: string; note?: string }>;
  sources: string[];
  lastVerified?: string;
  counselApprovedBy?: string;
  counselApprovedAt?: string;
  /** Hospital complaint routes are shown to patients only when the state is enabled (launch gate). */
  enabled: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export interface RetentionRule {
  id: string;
  category: "case files after closure" | "draft cases" | "intake-rejected cases" | "deleted-case tombstones";
  days: number;
  description: string;
  active: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export interface CasePayment {
  status: "not required" | "due" | "paid" | "waived" | "refunded";
  amount: number;
  currency: "INR";
  description: string;
  orderId?: string;
  paymentId?: string;
  paidAt?: string;
  waivedBy?: string;
  waivedReason?: string;
  updatedAt: string;
}

export interface SafetyFlag {
  id: string;
  raisedBy: string;
  raisedAt: string;
  kind: "Urgent care / discharge" | "Coercion or threat" | "Other safety concern";
  detail: string;
  status: "Open" | "Handled";
  handledBy?: string;
  handledAt?: string;
  handlingNote?: string;
}
