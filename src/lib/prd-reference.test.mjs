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
