import assert from "node:assert/strict";
import test from "node:test";
import { createAuditCase, intakeDecision, saveDraftLetter, selectPatientAction, approveDraftLetter } from "./mock.ts";
import {
  getSnapshot, resetMockState, confirmLine, confirmExtraction, runCaseAudit,
  mutateStore, recordExternalSubmission,
} from "./store.ts";

function createTestCase() {
  const created = createAuditCase({
    type: "Self-pay",
    patient: "Frontend Test Patient",
    hospital: "Test Hospital",
    city: "Bengaluru",
    treatment: "Test procedure",
    billAmount: 10000,
    documents: [{ name: "itemized-bill.pdf", mimeType: "application/pdf", sizeBytes: 1024, evidenceType: "Itemized bill" }],
    consents: { documentProcessing: true, expertReview: false, thirdPartyProcessing: false },
  });
  assert.equal(created.ok, true);
  return created.item;
}

test("new case intake creates a clearly labelled demo extraction and moves to confirmation", () => {
  resetMockState();
  const item = createTestCase();
  assert.equal(item.status, "Submitted / Intake Pending");
  assert.equal(getSnapshot().lineItems.filter((line) => line.caseId === item.id).length, 0);

  const intake = intakeDecision(item.id, "Accepted");
  assert.equal(intake.ok, true);
  const current = getSnapshot().cases.find((entry) => entry.id === item.id);
  const rows = getSnapshot().lineItems.filter((line) => line.caseId === item.id);
  assert.equal(current.status, "Needs User Confirmation");
  assert.equal(rows.length, 5);
  assert.ok(rows.every((line) => line.demoGenerated === true));
  assert.ok(Math.abs(rows.reduce((sum, line) => sum + line.total, 0) - item.billAmount) < 0.01);
});

test("confirming an extracted quantity never overwrites the source bill amount", () => {
  resetMockState();
  const item = createTestCase();
  intakeDecision(item.id, "Accepted");
  const row = getSnapshot().lineItems.find((line) => line.caseId === item.id);
  const originalBillAmount = row.total;
  const result = confirmLine(item.id, row.id, 3);
  assert.equal(result.ok, true);
  const updated = getSnapshot().lineItems.find((line) => line.id === row.id);
  assert.equal(updated.quantity, 3);
  assert.equal(updated.total, originalBillAmount);
  assert.equal(updated.originalQuantity, 1);
});

test("full demo case flow requires extraction confirmation and then enters analyst review", () => {
  resetMockState();
  const item = createTestCase();
  intakeDecision(item.id, "Accepted");
  const rows = getSnapshot().lineItems.filter((line) => line.caseId === item.id);
  assert.equal(runCaseAudit(item.id).ok, false, "audit must not run while extracted rows are pending confirmation");

  for (const row of rows) assert.equal(confirmLine(item.id, row.id, row.quantity).ok, true);
  assert.equal(confirmExtraction(item.id).ok, true);
  assert.equal(getSnapshot().cases.find((entry) => entry.id === item.id).status, "Under Automated Review");

  const audit = runCaseAudit(item.id);
  assert.equal(audit.ok, true);
  assert.equal(getSnapshot().cases.find((entry) => entry.id === item.id).status, "Expert Review");
  assert.ok(getSnapshot().auditChecks.some((check) => check.caseId === item.id));
});

test("an empty case cannot confirm extraction or report a successful audit", () => {
  resetMockState();
  const item = createTestCase();
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    target.status = "Needs User Confirmation";
  });
  assert.equal(confirmExtraction(item.id).ok, false);
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    target.status = "Expert Review";
  });
  const audit = runCaseAudit(item.id);
  assert.equal(audit.ok, false);
  assert.match(audit.message, /No extracted bill lines/);
});

test("draft text and selected findings persist, and submission requires letter approval", () => {
  resetMockState();
  const item = createTestCase();
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    target.reportApproved = true;
    target.status = "Report Ready";
    draft.findings.push({
      id: "F-FRONTEND-1", caseId: item.id, title: "Example finding", category: "Arithmetic",
      severity: "Low", amount: 0, status: "Approved", evidence: "Demo", confidence: "High",
      explanation: "Test-only finding", history: [],
    });
  });
  assert.equal(selectPatientAction(item.id, "Ask hospital for clarification").ok, true);
  assert.equal(saveDraftLetter(item.id, "Please clarify this item.", ["F-FRONTEND-1"]).ok, true);
  const beforeApproval = recordExternalSubmission({
    caseId: item.id, recipient: "Billing desk", organization: "Test Hospital", channel: "Email",
    sentAt: "2026-11-25", reference: "TEST-REF", actor: item.patient,
  });
  assert.equal(beforeApproval.ok, false);
  assert.equal(approveDraftLetter(item.id).ok, true);
  const afterApproval = recordExternalSubmission({
    caseId: item.id, recipient: "Billing desk", organization: "Test Hospital", channel: "Email",
    sentAt: "2026-11-25", reference: "TEST-REF", actor: item.patient,
  });
  assert.equal(afterApproval.ok, true);
  const current = getSnapshot().cases.find((entry) => entry.id === item.id);
  assert.equal(current.draftLetter, "Please clarify this item.");
  assert.deepEqual(current.selectedFindingIds, ["F-FRONTEND-1"]);
  assert.equal(current.approvedLetterText, current.draftLetter);
});
