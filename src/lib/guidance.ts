// Next-step guidance for every case stage.
//
// This module is a pure function over case data. It mirrors the gates enforced by the workflow engine
// (src/lib/engine/store-core.ts) so the instruction shown to a user is the instruction the engine will accept.
// It does not change any workflow rule.
import { QUALITY_REVIEW_ITEMS } from "./engine/store-core.ts";
import type {
  AuditCase, AuditCheck, AuditReview, EvidenceLink, EvidenceRequest, ExtractedLine, Finding,
} from "./engine/store-core.ts";

export type GuidanceRole = "analyst" | "patient";
export type StepState = "done" | "current" | "todo" | "optional" | "waiting";
export type Owner = "you" | "patient" | "system" | "none";

export type GuidanceCta =
  | { kind: "link"; label: string; href: string }
  | { kind: "run-checks"; label: string }
  | { kind: "open-tab"; label: string; tab: string }
  | { kind: "focus-line"; label: string; lineId: string }
  | { kind: "set-status"; label: string; status: AuditCase["status"] };

export interface GuidanceStep {
  key: string;
  label: string;
  detail?: string;
  state: StepState;
}

export interface Guidance {
  /** Short name of the stage the case is in. */
  stage: string;
  /** Who has to act next. */
  owner: Owner;
  /** One-sentence instruction: what to do next. */
  headline: string;
  /** Why this step matters / what it unlocks. */
  why?: string;
  cta?: GuidanceCta;
  /** Secondary actions. */
  alternatives: GuidanceCta[];
  /** Checklist for the current stage. */
  steps: GuidanceStep[];
  /** Things that block progress or deserve attention right now. */
  warnings: string[];
  /** Patient-safety reminder (PRD §10.3). */
  safety?: string;
  /** Rough position in the whole journey, for a progress hint. */
  journey: { index: number; total: number; labels: string[] };
}

export interface GuidanceInput {
  item: AuditCase;
  lines: ExtractedLine[];
  evidenceLinks: EvidenceLink[];
  evidenceRequests: EvidenceRequest[];
  auditChecks: AuditCheck[];
  auditReviews: AuditReview[];
  findings: Finding[];
  /** Documents for the case (used for patient guidance on evidence requests). */
  documentCount?: number;
}

export const ANALYST_JOURNEY = [
  "Intake review", "Patient confirms bill lines", "Run checks", "Evidence & human review",
  "Quality check", "Publish report", "Patient resolution",
] as const;

export const PATIENT_JOURNEY = [
  "Submit case", "Intake review", "Confirm bill lines", "Automated checks", "Analyst review",
  "Read report", "Choose action & letter", "Record response", "Outcome",
] as const;

/** Statuses at which intake decisions are still possible. */
export const INTAKE_STATUSES: AuditCase["status"][] = ["Submitted / Intake Pending", "More Information Required", "Intake Rejected"];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function latestRunId(line: ExtractedLine, checks: AuditCheck[]) {
  return checks.find((check) => line.auditCheckIds?.includes(check.id))?.runId;
}

/** The human review that counts for a line is the one recorded against its latest automated run. */
export function humanReviewFor(line: ExtractedLine, reviews: AuditReview[], checks: AuditCheck[]) {
  const run = latestRunId(line, checks);
  return [...reviews].reverse().find((entry) => entry.lineId === line.id && (entry.reviewerRole as string) !== "patient" && entry.auditRunId === run);
}

export function clinicalReviewMissing(line: ExtractedLine, reviews: AuditReview[], checks: AuditCheck[]) {
  if (!line.requiresClinicalReview) return false;
  const run = latestRunId(line, checks);
  return !reviews.some((review) => review.lineId === line.id && review.reviewerRole === "clinician" && review.auditRunId === run);
}

/**
 * Everything that currently prevents report publication. Wording matches what the report-review page has always shown;
 * the engine itself enforces the same conditions in prepareReport().
 */
export function reportBlockers(input: GuidanceInput): string[] {
  const { item, lines, auditChecks, auditReviews, findings } = input;
  const blockers: string[] = [];
  if (item.consents?.expertReview === false) blockers.push("The patient has not consented to expert review.");
  if (item.status !== "Report Pending Approval") blockers.push(`Move the case to “Report Pending Approval” first (currently “${item.status}”).`);
  if (!item.qualityReviewed) blockers.push("The quality checklist is incomplete.");
  if (!lines.length) blockers.push("There are no extracted bill lines.");
  const unchecked = lines.filter((line) => !line.auditCheckIds?.length).length;
  if (unchecked) blockers.push(`${unchecked} line(s) have no current automated checks. Rerun the checks.`);
  const unreviewed = lines.filter((line) => line.auditCheckIds?.length && !humanReviewFor(line, auditReviews, auditChecks)).length;
  if (unreviewed) blockers.push(`${unreviewed} line(s) have no human review for the latest checks.`);
  const clinical = lines.filter((line) => clinicalReviewMissing(line, auditReviews, auditChecks)).length;
  if (clinical) blockers.push(`${clinical} line(s) need a qualified clinical review.`);
  const undecided = findings.filter((finding) => finding.status !== "Rejected" && (finding.status === "Needs review" || finding.status === "Escalated")).length;
  if (undecided) blockers.push(`${undecided} finding(s) still need a reviewer decision.`);
  return blockers;
}

function journey(labels: readonly string[], index: number) {
  return { index, total: labels.length, labels: [...labels] };
}

// ───────────────────────────── Analyst ─────────────────────────────

export function analystGuidance(input: GuidanceInput): Guidance {
  const { item, lines, evidenceRequests } = input;
  const base = { alternatives: [] as GuidanceCta[], warnings: [] as string[], steps: [] as GuidanceStep[] };
  const caseHref = `/admin/cases/${item.id}`;
  const warnings: string[] = [];
  if (item.caseType === "Interim hospital bill") warnings.push("Interim bill: every finding stays provisional and cannot be confirmed. Do not call a charge an error before the final invoice exists.");
  if (item.consents?.expertReview === false) warnings.push("The patient has not consented to expert review. Evidence, corrections and reviews are blocked until they do.");

  switch (item.status) {
    case "Submitted / Intake Pending":
      return {
        ...base, warnings, stage: "Intake review", owner: "you", journey: journey(ANALYST_JOURNEY, 0),
        headline: "Review this case at intake: check the details, consents and documents, then accept, request information or reject.",
        why: "Accepting moves the case to bill-line extraction. Nothing else can happen until intake is decided.",
        cta: { kind: "link", label: "Open intake review", href: `/admin/intake/${item.id}` },
        steps: [
          { key: "details", label: "Check patient, hospital, city and bill amount", state: "current" },
          { key: "consent", label: "Confirm document-processing consent is recorded", state: "todo" },
          { key: "docs", label: "Confirm an itemized hospital bill is among the documents", detail: "Without it, acceptance is refused and the patient is asked to upload one.", state: "todo" },
          { key: "decide", label: "Decide: Accept for processing / Request missing information / Reject as out of scope", state: "todo" },
        ],
      };
    case "More Information Required": {
      const open = evidenceRequests.filter((request) => request.status === "requested");
      return {
        ...base, warnings, stage: "Waiting for the patient", owner: "patient", journey: journey(ANALYST_JOURNEY, 0),
        headline: open.length
          ? `Waiting for the patient to supply ${plural(open.length, "requested record")}. Nothing for you to do until they upload.`
          : item.missingItems?.length
            ? "Waiting for the patient to provide the information you requested at intake."
            : "Waiting for the patient. If you need a different outcome, re-open the intake decision.",
        why: "When the patient uploads, the case returns to your queue. You can still change the intake decision if the situation changed.",
        cta: { kind: "link", label: "Open intake review", href: `/admin/intake/${item.id}` },
        steps: [
          ...(item.missingItems ?? []).map((entry, i) => ({ key: `miss-${i}`, label: `Requested at intake: ${entry}`, state: "waiting" as const })),
          ...open.map((request) => ({ key: request.id, label: `Evidence requested: ${request.evidenceType}`, detail: request.reason, state: "waiting" as const })),
        ],
      };
    }
    case "Intake Rejected":
      return { ...base, warnings, stage: "Closed at intake", owner: "none", journey: journey(ANALYST_JOURNEY, 0),
        headline: "This case was rejected at intake. No further work is needed unless you want to reverse the decision.",
        cta: { kind: "link", label: "Open intake review", href: `/admin/intake/${item.id}` }, steps: [] };
    case "Documents Received":
      if (item.automation?.extraction && !item.automation.extraction.ok) return { ...base, warnings, stage: "Bill reading failed", owner: "you", journey: journey(ANALYST_JOURNEY, 1),
        headline: "Automated reading of the bill failed. Retry it, or enter the bill lines by hand below.",
        why: item.automation.extraction.message, steps: [{ key: "retry", label: "Retry automated extraction or record the lines by hand", state: "current" }] };
      return { ...base, warnings, stage: "Preparing bill lines", owner: "system", journey: journey(ANALYST_JOURNEY, 1),
        headline: "Bill-line extraction is being prepared. Nothing for you to do yet.",
        why: "Reading usually takes under a minute, and up to three if the reading service is busy. This page updates by itself. When extraction finishes, the patient is asked to confirm each line; if it fails, the reason and a Retry button appear here.", steps: [] };
    case "Needs User Confirmation": {
      const pending = lines.filter((line) => line.status === "Needs confirmation").length;
      return { ...base, warnings, stage: "Patient confirms bill lines", owner: "patient", journey: journey(ANALYST_JOURNEY, 1),
        headline: pending ? `Waiting for the patient to confirm ${plural(pending, "extracted bill line")}. Nothing for you to do yet.` : "Waiting for the patient to check the extracted bill lines and confirm them. Nothing for you to do yet.",
        why: "The audit can only run on lines the patient has confirmed or marked unknown.",
        steps: [{ key: "confirm", label: "Patient confirms or marks each extracted line", state: "waiting" }] };
    }
    case "Under Automated Review":
      return { ...base, warnings, stage: "Run the evidence checks", owner: "you", journey: journey(ANALYST_JOURNEY, 2),
        headline: "Run the evidence checks. They calculate arithmetic, duplicates, quantities, pricing and package overlap for every bill line.",
        why: "Automated results are only a starting point; you review each line afterwards. Re-running later clears the quality sign-off and requires fresh human reviews.",
        cta: { kind: "run-checks", label: "Run evidence checks" },
        steps: [
          { key: "run", label: "Run evidence checks", state: "current" },
          { key: "then", label: "Then review each line, link evidence and record human reviews", state: "todo" },
        ] };
    case "Expert Review":
      return expertReviewGuidance(input, warnings);
    case "Report Pending Approval": {
      const blockers = reportBlockers(input);
      return { ...base, warnings, stage: "Publish the report", owner: "you", journey: journey(ANALYST_JOURNEY, 5),
        headline: blockers.length
          ? `Open report approval and clear ${plural(blockers.length, "blocker")} before publishing.`
          : "All publication gates are clear. Open report approval, check the wording and approve — or return it for correction.",
        why: "Approving publishes an immutable report version to the patient. Returning sends the case back to expert review.",
        cta: { kind: "link", label: "Open report approval", href: `${caseHref}/report-review` },
        steps: [
          ...(blockers.length ? blockers.map((entry, i) => ({ key: `b${i}`, label: entry, state: "todo" as const })) : [{ key: "ok", label: "No blockers", state: "done" as const }]),
          { key: "approve", label: "Approve the report for publication (or return it for correction)", state: blockers.length ? "todo" : "current" },
        ] };
    }
    case "Report Ready":
      return { ...base, warnings, stage: "Report published", owner: "patient", journey: journey(ANALYST_JOURNEY, 6),
        headline: item.externalSubmission
          ? "The patient has recorded an external submission. Nothing for you to do."
          : "Report published. Waiting for the patient to choose a next action. You can still return it for correction if you find a mistake.",
        why: "Once the patient has recorded a submission, the report can no longer be withdrawn.",
        cta: item.externalSubmission ? undefined : { kind: "link", label: "Open report approval", href: `${caseHref}/report-review` }, steps: [] };
    case "Action Selected":
    case "Awaiting External Response":
      return { ...base, warnings, stage: "Patient-led resolution", owner: "patient", journey: journey(ANALYST_JOURNEY, 6),
        headline: item.status === "Action Selected"
          ? "The patient is preparing a letter. Nothing for you to do."
          : "The patient has sent their request and is waiting for the hospital or insurer. Nothing for you to do.",
        why: "Daavios does not contact the hospital or insurer. The patient records what they sent and what came back.", steps: [] };
    case "Resolved":
      return { ...base, warnings, stage: "Resolved", owner: "none", journey: journey(ANALYST_JOURNEY, 6),
        headline: "The patient recorded an outcome. No further action is needed.", steps: [] };
    case "Closed — No Action":
      return { ...base, warnings, stage: "Closed", owner: "none", journey: journey(ANALYST_JOURNEY, 6),
        headline: "This case is closed. No further action is needed.", steps: [] };
    default:
      return { ...base, warnings, stage: item.status, owner: "none", journey: journey(ANALYST_JOURNEY, 0), headline: "No action is required right now.", steps: [] };
  }
}

function expertReviewGuidance(input: GuidanceInput, warnings: string[]): Guidance {
  const { item, lines, evidenceLinks, evidenceRequests, auditChecks, auditReviews, findings } = input;
  const consentOk = item.consents?.expertReview !== false;
  const unchecked = lines.filter((line) => !line.auditCheckIds?.length);
  const checksDone = lines.length > 0 && unchecked.length === 0;
  const insufficient = lines.filter((line) => line.auditCheckIds?.length
    && line.auditOutcome === "Insufficient evidence"
    && !evidenceLinks.some((link) => link.lineId === line.id && link.reviewStatus === "accepted")
    && !evidenceRequests.some((request) => request.lineId === line.id));
  const openRequests = evidenceRequests.filter((request) => request.status === "requested");
  const unreviewed = lines.filter((line) => line.auditCheckIds?.length && !humanReviewFor(line, auditReviews, auditChecks));
  const clinical = lines.filter((line) => clinicalReviewMissing(line, auditReviews, auditChecks));
  const undecided = findings.filter((finding) => finding.status === "Needs review" || finding.status === "Escalated");
  const checklistDone = QUALITY_REVIEW_ITEMS.filter((key) => item.qualityChecklist?.[key] === true).length;
  const qualityDone = !!item.qualityReviewed;
  const totalIssue = item.billTotalCheck && (item.billTotalCheck.status === "mismatch");

  const steps: GuidanceStep[] = [];
  let currentAssigned = false;
  const mark = (done: boolean, wantsAttention = true): StepState => {
    if (done) return "done";
    if (!currentAssigned && wantsAttention) { currentAssigned = true; return "current"; }
    return "todo";
  };

  steps.push({ key: "consent", label: "Patient has consented to expert review", state: mark(consentOk), detail: consentOk ? undefined : "Ask the patient to grant it from their case page. Reviews are blocked until they do." });
  steps.push({ key: "checks", label: "Evidence checks run on every bill line", state: mark(checksDone), detail: checksDone ? undefined : `${plural(unchecked.length, "line")} without current checks — click “Run evidence checks”.` });
  if (totalIssue) steps.push({ key: "total", label: "Look at the bill-total difference", state: "optional", detail: item.billTotalCheck?.rationale });
  // Recommended, never required: it stops being "the next step" once every line has been reviewed.
  const evidenceStillUseful = insufficient.length > 0 && unreviewed.length > 0;
  const linkedLines = lines.filter((line) => evidenceLinks.some((link) => link.lineId === line.id && link.reviewStatus === "accepted")).length;
  const pendingLinks = evidenceLinks.filter((link) => link.reviewStatus === "pending").length;
  const linkSummary = `${linkedLines} of ${plural(lines.length, "line")} have an accepted source record${pendingLinks ? `; ${plural(pendingLinks, "automated match", "automated matches")} waiting for you to accept or reject` : ""}.`;
  steps.push({ key: "evidence", label: "Link source evidence or request missing records",
    state: evidenceStillUseful ? mark(false) : insufficient.length || linkedLines === 0 || pendingLinks ? "optional" : "done",
    detail: insufficient.length
      ? `${plural(insufficient.length, "line")} with insufficient evidence and no linked source or request yet. ${linkSummary} Recommended, not required${evidenceStillUseful ? "." : " — all lines are already reviewed."}`
      : linkedLines === 0
        ? `No source records are linked yet (${linkSummary.replace(/\.$/, "")}). Recommended: run “Read supporting records” or link the discharge summary, lab, radiology or pharmacy records by hand.`
        : linkSummary });
  if (openRequests.length) steps.push({ key: "requests", label: `${plural(openRequests.length, "evidence request")} waiting on the patient`, state: "waiting", detail: "You can keep reviewing other lines meanwhile, or mark a record “not available”." });
  steps.push({ key: "review", label: "Record a human review for every line", state: mark(unreviewed.length === 0 && checksDone),
    detail: unreviewed.length ? `${plural(unreviewed.length, "line")} still need a review for the latest checks: ${unreviewed.slice(0, 3).map((line) => line.description).join("; ")}${unreviewed.length > 3 ? "…" : ""}` : undefined });
  if (lines.some((line) => line.requiresClinicalReview)) steps.push({ key: "clinical", label: "Qualified clinical review for flagged lines", state: mark(clinical.length === 0), detail: clinical.length ? `${plural(clinical.length, "line")} need a reviewer with role “Clinician”.` : undefined });
  steps.push({ key: "findings", label: "Decide every finding (approve, amend, reject, request evidence)", state: mark(undecided.length === 0),
    detail: undecided.length ? `${plural(undecided.length, "finding")} awaiting a decision.` : findings.length ? undefined : "No findings recorded — nothing to decide." });
  steps.push({ key: "quality", label: "Complete the quality checklist", state: mark(qualityDone), detail: qualityDone ? undefined : `${checklistDone} of ${QUALITY_REVIEW_ITEMS.length} checks ticked.` });
  const allGated = consentOk && checksDone && unreviewed.length === 0 && clinical.length === 0 && undecided.length === 0 && qualityDone;
  steps.push({ key: "submit", label: "Move the case to “Report Pending Approval”", state: allGated ? "current" : "todo" });

  const current = steps.find((step) => step.state === "current");
  let headline = "Work through the checklist below.";
  let why: string | undefined;
  let cta: GuidanceCta | undefined;
  const alternatives: GuidanceCta[] = [];
  switch (current?.key) {
    case "consent":
      headline = "The patient has not consented to expert review. Contact them — you cannot add evidence or reviews until they do.";
      why = "Without this consent no human-reviewed report can be published.";
      break;
    case "checks":
      headline = "Run the evidence checks so every bill line has an automated result.";
      why = "Human reviews attach to a specific run of the checks. Do this before reviewing lines.";
      cta = { kind: "run-checks", label: "Run evidence checks" };
      break;
    case "evidence":
      headline = `Add source evidence for ${plural(insufficient.length, "line")} that ${insufficient.length === 1 ? "has" : "have"} none: select the line, then link a document or send a targeted request.`;
      why = "Records support or contradict a charge. A missing record is an information gap, not proof a service did not happen.";
      cta = { kind: "focus-line", label: `Go to “${insufficient[0]?.description ?? "first line"}”`, lineId: insufficient[0]?.id ?? "" };
      alternatives.push({ kind: "open-tab", label: "Skip to human review", tab: "Evidence" });
      break;
    case "review":
      headline = `Record a human review for ${plural(unreviewed.length, "bill line")}: pick the line, choose a decision, write the rationale and save.`;
      why = "Every line needs a reviewer decision tied to the latest checks before a report can be published.";
      cta = unreviewed[0] ? { kind: "focus-line", label: `Review “${unreviewed[0].description}”`, lineId: unreviewed[0].id } : undefined;
      break;
    case "clinical":
      headline = `Get a clinician review for ${plural(clinical.length, "flagged line")}: set the reviewer role to “Clinician” when saving the review.`;
      why = "Medical-necessity questions need a qualified clinician; an analyst review does not satisfy this gate.";
      cta = clinical[0] ? { kind: "focus-line", label: `Review “${clinical[0].description}”`, lineId: clinical[0].id } : undefined;
      break;
    case "findings":
      headline = `Decide ${plural(undecided.length, "finding")}: open each one, write a rationale and choose Approve, Amend, Reject, Needs more evidence or Escalate.`;
      why = "A finding stuck in “Needs review” or “Escalated” blocks publication.";
      cta = { kind: "open-tab", label: "Open findings", tab: "Findings" };
      break;
    case "quality":
      headline = `Complete the quality checklist (${checklistDone} of ${QUALITY_REVIEW_ITEMS.length} ticked), then click “Complete quality review”.`;
      why = "Changing any tick afterwards clears the sign-off, so finish the ticks in one go.";
      cta = { kind: "open-tab", label: "Open quality checklist", tab: "Quality" };
      break;
    case "submit":
      headline = "Everything required is done. Move the case to “Report Pending Approval”, then approve the report.";
      why = "That hands the case to report approval, where you check the wording and publish.";
      cta = { kind: "set-status", label: "Move to Report Pending Approval", status: "Report Pending Approval" };
      break;
    default:
      break;
  }
  return {
    stage: "Evidence & human review", owner: "you", journey: journey(ANALYST_JOURNEY, 3),
    headline, why, cta, alternatives, steps, warnings,
  };
}

// ───────────────────────────── Patient ─────────────────────────────

export function patientGuidance(input: GuidanceInput): Guidance {
  const { item, lines, evidenceRequests } = input;
  const safety = !item.dischargeDate && !item.reportApproved
    ? "If you or the patient are still in hospital, never delay treatment or discharge to finish this review. Use the hospital help desk or insurer for anything urgent."
    : undefined;
  const base = { alternatives: [] as GuidanceCta[], warnings: [] as string[], steps: [] as GuidanceStep[], safety };
  const id = item.id;
  const warnings: string[] = [];
  if (item.consents?.expertReview === false && !item.reportApproved) warnings.push("You have not consented to expert review, so an analyst cannot work on this case and no reviewed report can be published. Use the “Consent to expert review” button above.");
  if (item.caseType === "Interim hospital bill") warnings.push("This is an interim bill. Results are provisional until the final invoice and records exist.");

  switch (item.status) {
    case "Submitted / Intake Pending":
      return { ...base, warnings, stage: "Intake review", owner: "system", journey: journey(PATIENT_JOURNEY, 1),
        headline: "Nothing for you to do yet. Our intake team is checking your case details and documents.",
        why: "You will get a notification as soon as they accept the case or ask you for something.",
        steps: [{ key: "wait", label: "Intake team reviews your case", state: "waiting" }] };
    case "More Information Required": {
      const open = evidenceRequests.filter((request) => request.status === "requested");
      return { ...base, warnings, stage: "We need something from you", owner: "patient", journey: journey(PATIENT_JOURNEY, 1),
        headline: open.length ? `Upload the ${plural(open.length, "record")} we asked for.` : "Upload the information or document we asked for.",
        why: "The case is paused until you provide it.",
        cta: { kind: "open-tab", label: "Add requested document", tab: "Documents" },
        steps: [
          ...(item.missingItems ?? []).map((entry, i) => ({ key: `m${i}`, label: entry, state: "current" as const })),
          ...open.map((request) => ({ key: request.id, label: `${request.evidenceType}`, detail: request.reason, state: "current" as const })),
        ] };
    }
    case "Intake Rejected":
      return { ...base, warnings, stage: "Not accepted", owner: "none", journey: journey(PATIENT_JOURNEY, 1),
        headline: "This case was not accepted. Read the reason in the timeline; you can submit a new case with the right documents.",
        cta: { kind: "link", label: "Start a new audit", href: "/new-audit" }, steps: [] };
    case "Documents Received":
      return { ...base, warnings, stage: "Preparing your bill lines", owner: "system", journey: journey(PATIENT_JOURNEY, 2),
        headline: "We are preparing the bill lines from your document. Nothing for you to do yet.", steps: [] };
    case "Needs User Confirmation": {
      const pending = lines.filter((line) => line.status === "Needs confirmation").length;
      return { ...base, warnings, stage: "Confirm your bill lines", owner: "patient", journey: journey(PATIENT_JOURNEY, 2),
        headline: pending
          ? `${plural(pending, "bill line")} could not be read clearly. Check ${pending === 1 ? "it" : "them"} against your original bill and confirm (or mark unknown), then confirm the rest.`
          : `All ${plural(lines.length, "bill line")} were read clearly. Compare them with your original bill, then confirm.`,
        why: "The audit only runs on lines you have confirmed, so please compare quantities with your paper bill.",
        cta: { kind: "link", label: "Review extracted bill lines", href: `/cases/${id}/confirm-extraction` },
        steps: [
          { key: "compare", label: "Compare each line with your original bill", state: "current" },
          ...(pending ? [{ key: "confirm", label: "Confirm, correct the quantity, or mark unknown", state: "todo" as const }] : []),
          { key: "continue", label: "Click “Confirm and send for review”", state: "todo" },
        ] };
    }
    case "Under Automated Review":
      return { ...base, warnings, stage: "Automated checks", owner: "system", journey: journey(PATIENT_JOURNEY, 3),
        headline: "Thank you — your confirmed bill lines are with our team. Nothing for you to do now.",
        why: "Our team runs the automated checks and an analyst reviews them before anything is shown to you. We will notify you when your report is ready.",
        steps: [{ key: "run", label: "Daavios runs the automated checks", state: "waiting" }] };
    case "Expert Review":
    case "Report Pending Approval":
      return { ...base, warnings, stage: "Analyst review", owner: "none", journey: journey(PATIENT_JOURNEY, 4),
        headline: evidenceRequests.some((request) => request.status === "requested")
          ? "An analyst needs a specific record from you. Upload it from the Documents tab so the review can continue."
          : "An analyst is reviewing your case. Nothing for you to do — we will notify you when your report is ready.",
        why: "You are not shown unreviewed conclusions about your bill.",
        cta: evidenceRequests.some((request) => request.status === "requested") ? { kind: "open-tab", label: "Add requested document", tab: "Documents" } : undefined,
        steps: evidenceRequests.filter((request) => request.status === "requested").map((request) => ({ key: request.id, label: `Upload: ${request.evidenceType}`, detail: request.reason, state: "current" as const })) };
    case "Report Ready":
      return { ...base, warnings, stage: "Your report is ready", owner: "patient", journey: journey(PATIENT_JOURNEY, 5),
        headline: "Read your report, then choose what you want to do about it.",
        why: "The report separates confirmed errors from questions that need more evidence. It is not legal advice and does not guarantee savings.",
        cta: { kind: "link", label: "Read the report", href: `/cases/${id}/report` },
        alternatives: [{ kind: "link", label: "Choose a next action", href: `/cases/${id}/resolution` }],
        steps: [
          { key: "read", label: "Read the report", state: "current" },
          { key: "choose", label: "Choose: ask for clarification, a correction, reconsideration, a payment arrangement — or no action", state: "todo" },
        ] };
    case "Action Selected":
      return actionSelectedGuidance(input, base, warnings);
    case "Awaiting External Response":
      return { ...base, warnings, stage: "Waiting for the hospital or insurer", owner: "patient", journey: journey(PATIENT_JOURNEY, 7),
        headline: "When the hospital or insurer replies, record their response here. When the matter is settled, record the final outcome.",
        why: "Daavios does not contact anyone for you; the timeline only shows what you record.",
        cta: { kind: "link", label: "Record the response / outcome", href: `/cases/${id}/outcome` },
        steps: [
          { key: "wait", label: "Wait for the hospital or insurer to reply", state: "waiting" },
          { key: "record", label: "Record their response and any revised bill", state: "todo" },
          { key: "outcome", label: "Record the final outcome", state: "todo" },
        ] };
    case "Resolved":
      return { ...base, warnings, stage: "Resolved", owner: "none", journey: journey(PATIENT_JOURNEY, 8),
        headline: "Your outcome is recorded. Nothing more is needed.", steps: [] };
    case "Closed — No Action":
      return { ...base, warnings, stage: "Closed", owner: "none", journey: journey(PATIENT_JOURNEY, 8),
        headline: "This case is closed without further action.", steps: [] };
    default:
      return { ...base, warnings, stage: item.status, owner: "none", journey: journey(PATIENT_JOURNEY, 0), headline: "No action is required right now.", steps: [] };
  }
}

function actionSelectedGuidance(input: GuidanceInput, base: Pick<Guidance, "alternatives" | "warnings" | "steps" | "safety">, warnings: string[]): Guidance {
  const { item } = input;
  const id = item.id;
  const hasDraft = !!item.draftLetter?.trim();
  const approved = !!item.letterApproved;
  const submitted = !!item.externalSubmission;
  let headline: string;
  let cta: GuidanceCta;
  if (!hasDraft) {
    headline = "Prepare your letter: pick the findings or bill lines you want reviewed, edit the text, and save the draft.";
    cta = { kind: "link", label: "Prepare the letter", href: `/cases/${id}/resolution` };
  } else if (!approved) {
    headline = "Re-read your draft letter and approve it. Approving does not send it.";
    cta = { kind: "link", label: "Review and approve the letter", href: `/cases/${id}/resolution` };
  } else if (!submitted) {
    headline = "Send the approved letter yourself (email, portal or post), then record what you sent.";
    cta = { kind: "link", label: "Record my submission", href: `/cases/${id}/submission` };
  } else {
    headline = "Your submission is recorded. Record the response when it arrives.";
    cta = { kind: "link", label: "Record response / outcome", href: `/cases/${id}/outcome` };
  }
  return {
    ...base, warnings, stage: "Letter and submission", owner: "patient", journey: journey(PATIENT_JOURNEY, 6),
    headline, cta,
    why: "Daavios prepares drafts only. You review, approve and send them outside the platform.",
    steps: [
      { key: "draft", label: "Save a draft letter", state: hasDraft ? "done" : "current" },
      { key: "approve", label: "Approve the letter", state: approved ? "done" : hasDraft ? "current" : "todo" },
      { key: "send", label: "Send it yourself and record the submission", state: submitted ? "done" : approved ? "current" : "todo" },
      { key: "respond", label: "Record the hospital or insurer response", state: submitted ? "current" : "todo" },
    ],
  };
}

export function buildGuidance(role: GuidanceRole, input: GuidanceInput): Guidance {
  return role === "analyst" ? analystGuidance(input) : patientGuidance(input);
}

/** One-line version for queues and tables. */
export function shortNextStep(role: GuidanceRole, input: GuidanceInput) {
  const guidance = buildGuidance(role, input);
  const who = guidance.owner === "you" ? "Your turn" : guidance.owner === "patient" ? "Patient" : guidance.owner === "system" ? "System" : "—";
  return { owner: guidance.owner, who, text: guidance.headline.split(/(?<=[.:])\s/)[0].replace(/[:.]$/, ""), cta: guidance.cta };
}
