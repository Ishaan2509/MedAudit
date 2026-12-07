import assert from "node:assert/strict";
import test from "node:test";
import { createAuditCase, intakeDecision, selectPatientAction, INSURER_GRIEVANCE_ACTION } from "./mock.ts";
import { getSnapshot, resetMockState, configureEngine, hasCaseAccess, todayIST, DEFAULT_DEADLINE_RULES } from "./store.ts";
import { grantCaregiverAccess, revokeCaregiverAccess, submitFeedback, reviewFeedback, savePolicyTerms, saveClaimTimeline, applyExtraction } from "./engine/extensions.ts";
import { escalationSteps, addDays } from "./escalation.ts";
import { renderReportHtml } from "./report-export.ts";

const inDays = (days) => addDays(todayIST(), days);
const newCase = (type = "Cashless insurance") => {
  const created = createAuditCase({
    type, patient: "Test Patient", hospital: "Test Hospital", city: "Pune", treatment: "Test", billAmount: 1000,
    documents: [{ name: "bill.pdf", mimeType: "application/pdf", sizeBytes: 1024, evidenceType: "Itemized bill" }],
    consents: { documentProcessing: true, expertReview: true, thirdPartyProcessing: false },
  });
  assert.equal(created.ok, true);
  return created.item;
};

test("caregiver grant gives access to one case until expiry; revocation removes it", () => {
  resetMockState();
  const item = newCase();
  const owner = item.ownerId;
  const bad = grantCaregiverAccess({ caseId: item.id, caregiverId: "user-x", caregiverName: "X", relationship: "Parent", expiresAt: inDays(30), attestation: false, actor: "P", actorId: owner });
  assert.equal(bad.ok, false);
  assert.equal(grantCaregiverAccess({ caseId: item.id, caregiverId: "user-x", caregiverName: "X", relationship: "Parent", expiresAt: inDays(400), attestation: true, actor: "P", actorId: owner }).ok, false, "over one year");
  const granted = grantCaregiverAccess({ caseId: item.id, caregiverId: "user-x", caregiverName: "X", relationship: "Parent", expiresAt: inDays(30), attestation: true, actor: "P", actorId: owner });
  assert.equal(granted.ok, true);
  let current = getSnapshot().cases.find((entry) => entry.id === item.id);
  assert.equal(hasCaseAccess(current, "user-x"), true);
  assert.equal(hasCaseAccess(current, "user-x", inDays(31)), false, "expired the day after the last day");
  assert.equal(hasCaseAccess(current, "user-y"), false);
  assert.ok(getSnapshot().notifications.some((n) => n.recipientId === "user-x" && n.caseId === item.id));
  assert.equal(revokeCaregiverAccess({ caseId: item.id, grantId: granted.grantId, actor: "P" }).ok, true);
  current = getSnapshot().cases.find((entry) => entry.id === item.id);
  assert.equal(hasCaseAccess(current, "user-x"), false);
});

test("feedback needs a real message and gets a recorded response", () => {
  resetMockState();
  const item = newCase();
  assert.equal(submitFeedback({ caseId: item.id, type: "Other", message: "short", actor: "P" }).ok, false);
  const sent = submitFeedback({ caseId: item.id, type: "False positive", message: "The room charge finding is wrong for my bill.", actor: "P" });
  assert.equal(sent.ok, true);
  assert.equal(reviewFeedback({ feedbackId: sent.feedbackId, status: "Accepted", note: "", actor: "S" }).ok, false, "a note is required");
  assert.equal(reviewFeedback({ feedbackId: sent.feedbackId, status: "Accepted", note: "Corrected in v2", actor: "S" }).ok, true);
  assert.equal(getSnapshot().feedback.find((f) => f.id === sent.feedbackId).status, "Accepted");
});

test("policy terms only for insured cases; staff entry marks them checked; insurer grievance only for insured cases", () => {
  resetMockState();
  const selfPay = newCase("Self-pay");
  assert.equal(savePolicyTerms({ caseId: selfPay.id, terms: {}, actor: "P" }).ok, false);
  assert.equal(selectPatientAction(selfPay.id, INSURER_GRIEVANCE_ACTION).ok, false);
  const item = newCase();
  assert.equal(savePolicyTerms({ caseId: item.id, terms: { insurer: { value: "Test Insurer", page: 1 } }, claimNumber: "CL-1", denial: { statedReason: "Room rent above limit", mappedClause: "4.2", page: 7 }, actor: "P", role: "patient" }).ok, true);
  let current = getSnapshot().cases.find((entry) => entry.id === item.id);
  assert.equal(current.policyTerms.verifiedBy, undefined);
  assert.equal(savePolicyTerms({ caseId: item.id, terms: current.policyTerms.terms, claimNumber: "CL-1", denial: current.policyTerms.denial, actor: "Analyst", role: "staff" }).ok, true);
  current = getSnapshot().cases.find((entry) => entry.id === item.id);
  assert.equal(current.policyTerms.verifiedBy, "Analyst");
  assert.ok(saveClaimTimeline({ caseId: item.id, timeline: { grievanceSubmittedAt: inDays(1) }, actor: "P" }).ok === false, "future dates are refused");
});

test("escalation guide: grievance first, then response target, then the Ombudsman window", () => {
  const rules = DEFAULT_DEADLINE_RULES;
  const insured = { insurance: { amountClaimed: 100000, amountSettled: 60000 } };
  let steps = escalationSteps(insured, undefined, rules, "2026-12-01");
  assert.deepEqual(steps.map((s) => s.key), ["grievance"]);
  assert.equal(steps[0].state, "due");

  steps = escalationSteps(insured, { grievanceSubmittedAt: "2026-11-01" }, rules, "2026-11-10");
  assert.equal(steps.find((s) => s.key === "insurer-reply").date, "2026-11-15");
  assert.equal(steps.find((s) => s.key === "insurer-reply").state, "waiting");
  const ombudsman = steps.find((s) => s.key === "ombudsman");
  assert.equal(ombudsman.state, "waiting");
  assert.equal(ombudsman.date, "2026-12-01", "opens 30 days after the grievance if no reply");

  steps = escalationSteps(insured, { grievanceSubmittedAt: "2026-11-01", insurerReplyAt: "2026-11-20", replySatisfactory: false }, rules, "2026-11-25");
  const open = steps.find((s) => s.key === "ombudsman");
  assert.equal(open.state, "available");
  assert.equal(open.date, "2027-11-20", "one year after the reply");
  assert.match(open.rule.source, /Ombudsman Rules/);

  steps = escalationSteps({ insurance: { amountClaimed: 9000000, amountSettled: 0 } }, { grievanceSubmittedAt: "2026-11-01" }, rules, "2026-12-15");
  assert.equal(steps.find((s) => s.key === "ombudsman").state, "not-available", "above the value limit");
  steps = escalationSteps(insured, { grievanceSubmittedAt: "2026-11-01", pendingElsewhere: true }, rules, "2026-12-15");
  assert.equal(steps.find((s) => s.key === "ombudsman").state, "not-available");
});

test("analyst-entered bill lines keep their source page and go to patient confirmation; demo extraction can be switched off", () => {
  resetMockState();
  configureEngine({ demoExtraction: false });
  try {
    const item = newCase("Self-pay");
    assert.equal(intakeDecision(item.id, "Accepted").ok, true);
    assert.equal(getSnapshot().cases.find((entry) => entry.id === item.id).status, "Documents Received");
    assert.equal(getSnapshot().lineItems.filter((line) => line.caseId === item.id).length, 0, "no simulated lines");
    const bill = getSnapshot().documents.find((d) => d.caseId === item.id);
    const result = applyExtraction({ caseId: item.id, source: "analyst", actor: "A", rows: [
      { description: "Room rent", quantity: 2, unitRate: 300, amount: 600, page: 1, category: "Room charges", documentId: bill.id },
      { description: "CBC", quantity: 1, unitRate: 400, amount: 400, page: 2, category: "Laboratory tests", documentId: bill.id },
    ], header: { billTotal: 1000 } });
    assert.equal(result.ok, true, result.message);
    const lines = getSnapshot().lineItems.filter((line) => line.caseId === item.id);
    assert.equal(lines.length, 2);
    assert.ok(lines.every((line) => line.sourcePage && !line.demoGenerated));
    assert.equal(getSnapshot().cases.find((entry) => entry.id === item.id).status, "Needs User Confirmation");
    assert.equal(applyExtraction({ caseId: item.id, source: "analyst", actor: "A", rows: [] }).ok, false, "cannot record twice");
  } finally { configureEngine({ demoExtraction: true }); }
});

test("downloaded report escapes case text and states its limitations", () => {
  const html = renderReportHtml({
    item: { id: "C1", patient: "<script>x</script>", hospital: "H", city: "C", treatment: "T", billAmount: 10, caseType: "Self-pay" },
    report: { version: 2, approvedBy: "R", approvedAt: "now", lines: [], findings: [] }, documents: [], generatedAt: "t",
  });
  assert.ok(!html.includes("<script>x</script>"));
  assert.match(html, /not legal advice/);
});
