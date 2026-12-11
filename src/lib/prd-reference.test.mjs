// PRD FR-014 / FR-015 / §15.1: notified-price and scheme-rate checks apply only when the exact product and the
// beneficiary / provider conditions are established; everything else is "needs verification" or informational.
import assert from "node:assert/strict";
import test from "node:test";
import { auditBill, assessSchemeCoverage } from "./audit.ts";
import { createMemoryReference, medicineKey, parseReferenceCsv } from "./engine/reference-lookup.ts";
import { checkClass, findingClass } from "./labels.ts";

const caseId = "CASE-REF";
const doc = { id: "DOC-BILL", name: "bill.pdf", type: "Itemized bill", evidenceType: "Itemized bill", caseId, date: "02 Jan 2026", size: "1 MB", status: "Completed", version: 1 };
const baseCase = { id: caseId, ownerId: "p", patient: "P", hospital: "Test Hospital", city: "New Delhi", state: "Delhi", treatment: "T", billAmount: 100, status: "Expert Review", lastUpdated: "", nextAction: "", caseType: "Self-pay", submittedAt: "", events: [], admissionDate: "2026-03-01", dischargeDate: "2026-03-04" };
const nppa = { id: "N1", kind: "nppa-ceiling", name: "NPPA test", owner: "NPPA", verifiedOn: "2026-01-01", states: ["All India"], conditions: "Scheduled formulations", effectiveFrom: "2026-01-01", version: "1", status: "approved", draftedBy: "a", draftedAt: "", entryCount: 2, entriesRevision: 1, changeLog: [] };
const cghs = { id: "C1", kind: "cghs-rate", name: "CGHS Delhi test", owner: "CGHS", verifiedOn: "2026-01-01", states: ["Delhi"], cities: ["New Delhi"], conditions: "CGHS beneficiaries at empanelled hospitals", effectiveFrom: "2025-10-13", version: "1", status: "approved", draftedBy: "a", draftedAt: "", entryCount: 1, entriesRevision: 1, changeLog: [] };
const reference = createMemoryReference({
  N1: [
    { datasetId: "N1", key: "paracetamol|500mg|tablet", name: "Paracetamol 500 mg tablet", unit: "per tablet", rate: 2, gstPercent: 12, medicine: { ingredient: "Paracetamol", strength: "500 mg", dosageForm: "Tablet" } },
  ],
  C1: [{ datasetId: "C1", key: "cbc1", code: "CBC1", name: "CBC", unit: "per test", rate: 150, rates: { NABH: 172, "non-NABH": 150 } }],
});
const line = (o = {}) => ({ id: "L1", caseId, description: "Crocin 500", originalDescription: "Crocin 500", category: "Pharmacy", chargeCategory: "Medicines", quantity: 1, unit: 30, total: 30, confidence: 99, status: "Verified", sourcePage: 1, serviceDateTime: "2026-03-02", ...o });
const link = { id: "LK", caseId, lineId: "L1", documentId: "DOC-BILL", relationship: "supporting", evidenceType: "Itemized bill", pageNumber: 1, extractedFields: {}, matchReason: "", confidence: 1, reviewStatus: "accepted", createdAt: "", createdBy: "" };
const run = (o = {}) => auditBill({ item: baseCase, lines: [line()], documents: [doc], evidenceLinks: [link], evidenceRequests: [], policies: [], rateRules: [], packageRules: [], referenceDatasets: [nppa, cghs], reference, executedAt: "x", ...o })[0];
const get = (result, type) => result.checks.find((check) => check.type === type);

test("medicine without an exact formulation is 'needs verification', never a price finding", () => {
  const c = get(run(), "regulated price");
  assert.equal(c.status, "insufficient_evidence");
  assert.match(c.rationale, /Needs verification/);
});

test("exact formulation match without a confirmed pack basis stays 'needs verification'", () => {
  const c = get(run({ lines: [line({ medicine: { ingredient: "paracetamol", strength: "500MG", dosageForm: "Tab" } })] }), "regulated price");
  assert.equal(c.status, "insufficient_evidence");
  assert.match(c.rationale, /pack basis/);
});

test("reviewer-confirmed match above ceiling + GST is a possible regulated-price issue with the source cited", () => {
  // Strip of 10 at ₹30: allowed 10 × ₹2 × 1.12 = ₹22.40 → ₹7.60 over.
  const result = run({ lines: [line({ referenceMatch: { datasetId: "N1", key: "paracetamol|500mg|tablet", unitsPerBilledUnit: 10, matchedBy: "R", matchedAt: "", method: "reviewer" } })] });
  const c = get(result, "regulated price");
  assert.equal(c.status, "potential");
  assert.equal(c.amountAtIssue, 7.6);
  assert.equal(c.inputs.datasetVersion, "1");
  assert.equal(c.inputs.effectiveFrom, "2026-01-01");
  assert.match(c.rationale, /may exceed the applicable notified price/);
  assert.equal(checkClass(c), "Applicable regulated-price issue");
});

test("price within ceiling passes; a dataset not yet in force is not used", () => {
  const match = { datasetId: "N1", key: "paracetamol|500mg|tablet", unitsPerBilledUnit: 10, matchedBy: "R", matchedAt: "", method: "reviewer" };
  assert.equal(get(run({ lines: [line({ unit: 22, total: 22, referenceMatch: match })] }), "regulated price").status, "passed");
  const future = { ...nppa, effectiveFrom: "2027-01-01" };
  assert.equal(get(run({ referenceDatasets: [future], lines: [line({ referenceMatch: match })] }), "regulated price").status, "not_applicable");
});

test("draft or retired datasets are never applied", () => {
  const match = { datasetId: "N1", key: "paracetamol|500mg|tablet", unitsPerBilledUnit: 10, matchedBy: "R", matchedAt: "", method: "reviewer" };
  for (const status of ["draft", "retired"]) {
    assert.equal(get(run({ referenceDatasets: [{ ...nppa, status }], lines: [line({ referenceMatch: match })] }), "regulated price").status, "not_applicable");
  }
});

test("CGHS rate is informational for a private patient and never produces a finding", () => {
  const lab = line({ chargeCategory: "Laboratory tests", billingCode: "CBC1", unit: 900, total: 900 });
  const c = get(run({ lines: [lab] }), "scheme tariff");
  assert.equal(c.status, "not_applicable");
  assert.equal(c.inputs.informational, true);
  assert.match(c.rationale, /Informational only/);
  assert.equal(checkClass(c), "Indicative pricing anomaly");
});

test("CGHS rate applies only when membership and empanelment are verified, using the accreditation variant", () => {
  const lab = line({ chargeCategory: "Laboratory tests", billingCode: "CBC1", unit: 900, total: 900 });
  const declaredOnly = { ...baseCase, schemeContext: { cghsBeneficiary: true, cghsEmpanelled: true, beneficiaryVerified: false } };
  assert.equal(get(run({ item: declaredOnly, lines: [lab] }), "scheme tariff").status, "not_applicable");
  const verified = { ...baseCase, schemeContext: { cghsBeneficiary: true, cghsEmpanelled: true, beneficiaryVerified: true, accreditation: "NABH" } };
  const c = get(run({ item: verified, lines: [lab] }), "scheme tariff");
  assert.equal(c.status, "potential");
  assert.equal(c.inputs.referenceRate, 172);
  assert.equal(c.amountAtIssue, 728);
  assert.match(c.rationale, /applies because/);
});

test("CGHS city schedule is not used in another city", () => {
  const lab = line({ chargeCategory: "Laboratory tests", billingCode: "CBC1", unit: 900, total: 900 });
  const elsewhere = { ...baseCase, city: "Mumbai", state: "Maharashtra", schemeContext: { cghsBeneficiary: true, cghsEmpanelled: true, beneficiaryVerified: true } };
  assert.match(get(run({ item: elsewhere, lines: [lab] }), "scheme tariff").rationale, /No approved scheme rate schedule/);
});

test("PM-JAY: verified beneficiary at an empanelled hospital is flagged for cashless review; declared-only is not", () => {
  assert.equal(assessSchemeCoverage({ ...baseCase, schemeContext: { pmjayBeneficiary: true, pmjayEmpanelled: true, beneficiaryVerified: true } }).status, "review");
  assert.equal(assessSchemeCoverage({ ...baseCase, schemeContext: { pmjayBeneficiary: true } }).status, "unverified");
});

test("CSV import: keys by exact formulation or code, rejects bad rows", () => {
  const csv = "code,name,unit,rate,rate_nabh,ingredient,strength,dosage_form\n,Para 500,per tablet,1.5,,Paracetamol,500 mg,Tablet\nX1,CBC,per test,150,172,,,\nY,Bad,per test,-1,,,,\n";
  const { entries, problems } = parseReferenceCsv(csv, "D");
  assert.equal(entries.length, 2);
  assert.equal(entries[0].key, medicineKey({ ingredient: "paracetamol", strength: "500mg", dosageForm: "tablets" }));
  assert.equal(entries[1].rates.NABH, 172);
  assert.equal(problems.length, 1);
});

test("finding classes follow the PRD taxonomy", () => {
  assert.equal(findingClass({ category: "Duplicate charge", title: "x", outcome: "Potential discrepancy" }), "Duplicate / quantity anomaly");
  assert.equal(findingClass({ category: "Incorrect pricing", title: "x", outcome: "Confirmed discrepancy" }), "Policy / authorization mismatch");
  assert.equal(findingClass({ category: "Anything", title: "x", outcome: "Insufficient evidence" }), "Insufficient evidence");
});

// ── financial assistance (FR-028 – FR-032) ──
const A = await import("./engine/assistance.ts");
test("payment plan schedule adds up to the paisa, with and without interest", () => {
  const flat = A.computePaymentPlan({ principal: 10000, months: 3, annualInterestPercent: 0, upfrontFee: 0, firstDueDate: "2027-01-31" });
  assert.deepEqual(flat.schedule.map((r) => r.amount), [3333.33, 3333.33, 3333.34]);
  assert.deepEqual(flat.schedule.map((r) => r.dueDate), ["2027-01-31", "2027-02-28", "2027-03-31"]);
  assert.equal(flat.totalPayable, 10000);
  const withInterest = A.computePaymentPlan({ principal: 50000, months: 12, annualInterestPercent: 12, upfrontFee: 500, firstDueDate: "2027-01-05" });
  const principalSum = Math.round(withInterest.schedule.reduce((s, r) => s + r.principal * 100, 0));
  assert.equal(principalSum, 5000000);
  assert.equal(withInterest.schedule[0].interest, 500);
  assert.ok(Math.abs(withInterest.schedule[0].amount - 4442.44) < 0.02);
  assert.equal(withInterest.totalPayable, Math.round((50000 + withInterest.totalInterest + 500) * 100) / 100);
  assert.equal(A.computePaymentPlan({ principal: 100, months: 0, annualInterestPercent: 0, upfrontFee: 0, firstDueDate: "2027-01-01" }).error, "Choose between 1 and 60 monthly instalments");
});
test("scheme screening never rules out on unknown answers", async () => {
  const { DEFAULT_SCHEME_RULES } = await import("./engine/scheme-data.ts");
  const none = A.screenSchemes(DEFAULT_SCHEME_RULES, {});
  assert.ok(none.every((r) => r.verdict !== "unlikely"));
  const senior = A.screenSchemes(DEFAULT_SCHEME_RULES, { ageOfPatient: 74 });
  assert.equal(senior.find((r) => r.schemeId === "SCH-VAYVANDANA").verdict, "potentially relevant");
  const young = A.screenSchemes(DEFAULT_SCHEME_RULES, { ageOfPatient: 30, employment: "private" });
  assert.equal(young.find((r) => r.schemeId === "SCH-VAYVANDANA").verdict, "unlikely");
  assert.equal(young.find((r) => r.schemeId === "SCH-CGHS").verdict, "unlikely");
  assert.ok(!young.some((r) => r.schemeId === "SCH-CMCHIS"), "state schemes only for that state");
  assert.ok(A.screenSchemes(DEFAULT_SCHEME_RULES, { state: "Tamil Nadu" }).some((r) => r.schemeId === "SCH-CMCHIS"));
});
test("hardship letter leaves income out unless the patient opts in; scripts avoid accusations", () => {
  const item = { id: "C1", hospital: "City Hospital", patient: "Asha", billAmount: 90000, treatment: "Surgery", caseType: "Self-pay" };
  const base = { requestType: "discount", circumstances: "I am the only earner in my family.", requestedRemedy: "A 30% reduction", incomeBand: "10k-25k", householdSize: 4, includeIncome: false, letter: "", updatedAt: "" };
  assert.ok(!A.hardshipLetter(item, base).includes("income"));
  assert.match(A.hardshipLetter(item, { ...base, includeIncome: true }), /₹10,000–25,000/);
  const scripts = A.negotiationScripts(item, [{ description: "Pharmacy", amountAtIssue: 400 }]);
  assert.ok(scripts.every((s) => !/fraud|cheat|\bsue\b|police/i.test(s.lines.join(" "))));
  assert.ok(!scripts.some((s) => s.id === "insurer-deductions"));
});

// ── reminders (FR-025, FR-035) ──
test("reminders: ombudsman deadline, waiting on the patient, instalments; ids are stable", async () => {
  const R = await import("./engine/reminders.ts");
  const { DEFAULT_DEADLINE_RULES } = await import("./engine/store-core.ts");
  assert.equal(R.isoDay("23 Nov 2026, 09:40"), "2026-11-23");
  const base = { id: "C1", ownerId: "u1", status: "Needs User Confirmation", lastUpdated: "01 Dec 2026", events: [] };
  const plan = { status: "agreed by provider", schedule: [{ number: 1, dueDate: "2026-12-07", principal: 1, interest: 0, amount: 1 }] };
  const snap = { deadlineRules: DEFAULT_DEADLINE_RULES, cases: [{ ...base, assistance: { paymentPlan: plan } }, { ...base, id: "C2", status: "Resolved" }] };
  const due = R.computeReminders(snap, "2026-12-04");
  assert.deepEqual(due.map((r) => r.id).sort(), ["REM-C1-instalment-1-2026-12-07", "REM-C1-waiting-confirm-2026-12-01-3"]);
  assert.deepEqual(R.computeReminders(snap, "2026-12-05"), []);
});

test("metrics: turnaround, finding precision, fees and statuses", async () => {
  const { computeMetrics } = await import("./metrics.ts");
  const m = computeMetrics({
    cases: [
      { id: "A", status: "Report Ready", submittedAt: "01 Dec 2026, 10:00", reportApproved: true, payment: { status: "paid" }, events: [] },
      { id: "B", status: "Resolved", submittedAt: "01 Dec 2026", billAmount: 1000, outcome: { value: "Bill reduced", finalAmount: 600, evidence: "", note: "" }, events: [] },
      { id: "C", status: "Resolved", deletedAt: "2026-12-02", events: [] },
    ],
    lineItems: [], feedback: [{ type: "False positive" }],
    findings: [{ status: "Approved" }, { status: "Rejected" }, { status: "Needs review" }],
    reportSnapshots: [{ caseId: "A", approvedAt: "05 Dec 2026, 12:00" }],
  });
  assert.equal(m.cases.total, 2);
  assert.equal(m.cases.deleted, 1);
  assert.equal(m.turnaround.medianDaysToReport, 4);
  assert.equal(m.findings.confirmedRate, 0.5);
  assert.equal(m.outcomes.amountRecovered, 400);
  assert.equal(m.operations.feesPaid, 1);
});
