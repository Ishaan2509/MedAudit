import assert from "node:assert/strict";
import test from "node:test";
import { createAuditCase, intakeDecision, selectPatientAction } from "./mock.ts";
import * as S from "./engine/store-core.ts";
import { analystGuidance, patientGuidance, reportBlockers } from "./guidance.ts";

const input = (caseId) => {
  const snap = S.getSnapshot();
  return {
    item: snap.cases.find((c) => c.id === caseId),
    lines: snap.lineItems.filter((l) => l.caseId === caseId),
    evidenceLinks: snap.evidenceLinks.filter((l) => l.caseId === caseId),
    evidenceRequests: snap.evidenceRequests.filter((l) => l.caseId === caseId),
    auditChecks: snap.auditChecks.filter((l) => l.caseId === caseId),
    auditReviews: snap.auditReviews.filter((l) => l.caseId === caseId),
    findings: snap.findings.filter((l) => l.caseId === caseId),
  };
};

function newCase() {
  S.resetMockState();
  const r = createAuditCase({ type: "Self-pay", patient: "P", hospital: "H", city: "C", treatment: "T", billAmount: 50000,
    documents: [{ name: "bill.pdf", mimeType: "application/pdf", sizeBytes: 2048, evidenceType: "Itemized bill" }],
    consents: { documentProcessing: true, expertReview: true, thirdPartyProcessing: false } });
  assert.equal(r.ok, true);
  return r.item.id;
}

test("guidance follows the real workflow from intake to publication", () => {
  const id = newCase();
  let g = analystGuidance(input(id));
  assert.equal(g.owner, "you");
  assert.match(g.headline, /intake/i);
  assert.equal(g.cta.kind, "link");
  assert.equal(patientGuidance(input(id)).owner, "system");

  assert.equal(intakeDecision(id, "Accepted").ok, true);
  g = analystGuidance(input(id));
  assert.equal(g.owner, "patient", "after intake the patient must confirm lines");
  assert.equal(patientGuidance(input(id)).cta.kind, "link");

  for (const line of input(id).lines) assert.equal(S.confirmLine(id, line.id, line.quantity).ok, true);
  assert.equal(S.confirmExtraction(id).ok, true);
  g = analystGuidance(input(id));
  assert.equal(g.cta.kind, "run-checks");

  assert.equal(S.runCaseAudit(id).ok, true);
  g = analystGuidance(input(id));
  assert.equal(g.stage, "Evidence & human review");
  assert.equal(g.steps.find((s) => s.state === "current").key, "evidence", "lines with no evidence come first (recommended)");
  assert.equal(g.cta.kind, "focus-line");
  assert.ok(g.alternatives.length > 0, "the analyst may skip the recommended step");
  assert.match(g.steps.find((s) => s.key === "evidence").detail, /Recommended/);
  // Requesting evidence for each insufficient line satisfies the recommended step.
  const snap = S.getSnapshot();
  for (const line of input(id).lines.filter((l) => l.auditOutcome === "Insufficient evidence")) {
    const policy = snap.evidencePolicies.find((p) => p.category === line.chargeCategory && p.active);
    const r = S.createEvidenceRequest({ caseId: id, lineId: line.id, evidenceType: policy.requiredDocumentTypes[0], reason: "needed", actor: "A" });
    assert.equal(r.ok, true, r.message);
  }
  g = analystGuidance(input(id));
  assert.equal(g.steps.find((s) => s.state === "current").key, "review", "next required step is the human review");
  assert.equal(g.cta.kind, "focus-line");

  // Guidance and the engine must agree about when publication is possible.
  for (const line of input(id).lines) S.recordAuditReview({ caseId: id, lineId: line.id, reviewer: "A", reviewerRole: "analyst", decision: "Verified legitimate", rationale: "ok" });
  g = analystGuidance(input(id));
  assert.equal(g.steps.find((s) => s.state === "current").key, "quality");
  for (const k of S.QUALITY_REVIEW_ITEMS) S.setQualityChecklistItem(id, k, true);
  assert.equal(S.completeQualityReview(id, "A").ok, true);
  g = analystGuidance(input(id));
  assert.equal(g.cta.kind, "set-status");
  assert.equal(g.cta.status, "Report Pending Approval");

  assert.ok(reportBlockers(input(id)).length > 0, "blocked while status is Expert Review");
  assert.equal(S.updateCaseStatus(id, "Report Pending Approval", "x").ok, true);
  assert.deepEqual(reportBlockers(input(id)), [], "no blockers once everything is done");
  g = analystGuidance(input(id));
  assert.equal(g.cta.href, `/admin/cases/${id}/report-review`);
  assert.equal(S.prepareReport({ caseId: id, action: "approve", actor: "A" }).ok, true, "engine agrees there are no blockers");

  g = analystGuidance(input(id));
  assert.equal(g.owner, "patient");
  assert.equal(patientGuidance(input(id)).cta.href, `/cases/${id}/report`);
  assert.equal(selectPatientAction(id, "Ask hospital for clarification").ok, true);
  assert.match(patientGuidance(input(id)).headline, /letter/i);
});

test("blockers match the engine for an incomplete case", () => {
  const id = newCase();
  intakeDecision(id, "Accepted");
  for (const line of input(id).lines) S.confirmLine(id, line.id, line.quantity);
  S.confirmExtraction(id); S.runCaseAudit(id);
  S.updateCaseStatus(id, "Report Pending Approval", "x");
  const blockers = reportBlockers(input(id));
  assert.ok(blockers.some((b) => /quality/i.test(b)));
  assert.ok(blockers.some((b) => /no human review/i.test(b)));
  assert.equal(S.prepareReport({ caseId: id, action: "approve", actor: "A" }).ok, false);
});

test("missing expert-review consent is surfaced as the first step", () => {
  S.resetMockState();
  const r = createAuditCase({ type: "Self-pay", patient: "P", hospital: "H", city: "C", treatment: "T", billAmount: 50000,
    documents: [{ name: "bill.pdf", mimeType: "application/pdf", sizeBytes: 2048, evidenceType: "Itemized bill" }],
    consents: { documentProcessing: true, expertReview: false, thirdPartyProcessing: false } });
  const id = r.item.id;
  intakeDecision(id, "Accepted");
  for (const line of input(id).lines) S.confirmLine(id, line.id, line.quantity);
  S.confirmExtraction(id); S.runCaseAudit(id);
  const g = analystGuidance(input(id));
  assert.equal(g.steps[0].key, "consent");
  assert.equal(g.steps[0].state, "current");
  assert.ok(g.warnings.some((w) => /not consented/i.test(w)));
});

test("the recommended evidence step does not hold the pointer once every line is reviewed", () => {
  const id = newCase();
  intakeDecision(id, "Accepted");
  for (const line of input(id).lines) S.confirmLine(id, line.id, line.quantity);
  S.confirmExtraction(id); S.runCaseAudit(id);
  assert.equal(analystGuidance(input(id)).steps.find((s) => s.state === "current").key, "evidence");
  for (const line of input(id).lines) S.recordAuditReview({ caseId: id, lineId: line.id, reviewer: "A", reviewerRole: "analyst", decision: "Insufficient evidence", rationale: "no records provided" });
  const g = analystGuidance(input(id));
  assert.equal(g.steps.find((s) => s.state === "current").key, "quality");
  assert.equal(g.steps.find((s) => s.key === "evidence").state, "optional");
});
