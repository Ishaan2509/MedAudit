import assert from "node:assert/strict";
import test from "node:test";
import { auditBill, compareBillVersions, reconcileInsurance } from "./audit.ts";

const caseId = "CASE-TEST";
let linkSequence = 0;
const billDocument = {
  id: "DOC-BILL", name: "itemized-bill.pdf", type: "Itemized bill", evidenceType: "Itemized bill",
  caseId, date: "02 Jan 2026", size: "1 MB", status: "Completed", version: 1, pageCount: 8,
};
const auditCase = {
  id: caseId, ownerId: "patient", patient: "Test Patient", hospital: "Test Hospital",
  city: "Test City", treatment: "Test procedure", billAmount: 100, status: "Expert Review",
  lastUpdated: "02 Jan 2026", nextAction: "Review", caseType: "Self-pay",
  submittedAt: "02 Jan 2026", events: [],
};

function line(overrides = {}) {
  return {
    id: "LINE-1", caseId, description: "Test service", originalDescription: "Test service",
    category: "Other", chargeCategory: "Other", quantity: 1, unit: 10, total: 10,
    confidence: 99, status: "Verified", sourcePage: 1, normalizedService: undefined,
    ...overrides,
  };
}

function link(overrides = {}) {
  return {
    id: `LINK-${++linkSequence}`, caseId, lineId: "LINE-1", documentId: billDocument.id,
    relationship: "supporting", evidenceType: "Itemized bill", pageNumber: 1,
    extractedFields: {}, matchReason: "Source row checked", confidence: 1,
    reviewStatus: "accepted", createdAt: "02 Jan 2026", createdBy: "Reviewer",
    ...overrides,
  };
}

function input(overrides = {}) {
  const lines = overrides.lines ?? [line()];
  const policies = overrides.policies ?? [...new Set(lines.map((item) => item.chargeCategory).filter(Boolean))]
    .map((category) => ({ id: `POL-${category}`, category, version: "1.0", requiredDocumentTypes: ["Itemized bill"], additionalChecks: [], active: true }));
  return {
    item: auditCase, lines, documents: [billDocument], evidenceLinks: [link()],
    evidenceRequests: [], policies, rateRules: [], packageRules: [],
    executedAt: "02 Jan 2026, 12:00", ...overrides,
  };
}

test("A: reports arithmetic mismatch only when the billed row is source-linked", () => {
  const result = auditBill(input({ lines: [line({ quantity: 2, unit: 10, total: 25 })] }))[0];
  const arithmetic = result.checks.find((check) => check.type === "arithmetic");
  assert.equal(arithmetic.status, "confirmed");
  assert.equal(result.amountAtIssue, 5);
});

test("B: unlinked extracted values remain insufficient evidence", () => {
  const result = auditBill(input({ lines: [line({ quantity: 2, unit: 10, total: 25 })], evidenceLinks: [] }))[0];
  assert.equal(result.checks.find((check) => check.type === "arithmetic").status, "insufficient_evidence");
  assert.equal(result.amountAtIssue, undefined);
});

test("C: absence of a service-delivery record is not treated as non-performance", () => {
  const result = auditBill(input())[0];
  const delivery = result.checks.find((check) => check.type === "phantom billing");
  assert.equal(delivery.status, "insufficient_evidence");
  assert.match(delivery.rationale, /information gap/i);
});

test("D: medicine events remain separate and missing returns prevent a final quantity conclusion", () => {
  const medicine = line({ chargeCategory: "Medicines", category: "Medicines", medicineBillingBasis: "issued" });
  const links = [
    link({ evidenceType: "Itemized bill" }),
    link({ id: "PRESCRIPTION", evidenceType: "Prescription", serviceEventType: "prescribed", extractedFields: { quantity: 5 } }),
    link({ id: "ISSUE", evidenceType: "Pharmacy issue record", serviceEventType: "issued", extractedFields: { quantity: 5 } }),
    link({ id: "MAR", evidenceType: "Medication administration record", serviceEventType: "administered", extractedFields: { quantity: 4 } }),
  ];
  const result = auditBill(input({ lines: [medicine], evidenceLinks: links }))[0];
  assert.equal(result.checks.find((check) => check.type === "incorrect quantity").status, "insufficient_evidence");
  assert.equal(result.amountAtIssue, undefined);
});

test("E: a quantity difference is a potential discrepancy, not an assigned amount", () => {
  const medicine = line({ chargeCategory: "Medicines", category: "Medicines", quantity: 5, unit: 1, total: 5, medicineBillingBasis: "issued" });
  const links = [
    link({ evidenceType: "Itemized bill" }),
    link({ id: "PRESCRIPTION", evidenceType: "Prescription", serviceEventType: "prescribed", quantityUnit: "tablets", extractedFields: { quantity: 8 } }),
    link({ id: "ISSUE", evidenceType: "Pharmacy issue record", serviceEventType: "issued", quantityUnit: "tablets", extractedFields: { quantity: 8 } }),
    link({ id: "MAR", evidenceType: "Medication administration record", serviceEventType: "administered", quantityUnit: "tablets", extractedFields: { quantity: 6 } }),
    link({ id: "RETURN", evidenceType: "Pharmacy return record", serviceEventType: "returned", quantityUnit: "tablets", extractedFields: { quantity: 2 } }),
  ];
  const result = auditBill(input({ lines: [medicine], evidenceLinks: links }))[0];
  const quantityCheck = result.checks.find((check) => check.type === "incorrect quantity");
  assert.equal(quantityCheck.status, "potential");
  assert.equal(quantityCheck.amountAtIssue, undefined);
});

test("F: duplicate candidates require a shared unique service identifier", () => {
  const lines = [
    line({ id: "LINE-1", billingCode: "LAB-CBC" }),
    line({ id: "LINE-2", billingCode: "LAB-CBC", description: "CBC test repeat" }),
  ];
  const links = [
    link({ lineId: "LINE-1", extractedFields: { accessionId: "ACC-42" } }),
    link({ id: "LINK-2", lineId: "LINE-2", extractedFields: { accessionId: "ACC-42" } }),
  ];
  const result = auditBill(input({ lines, evidenceLinks: links }))[0];
  const duplicate = result.checks.find((check) => check.type === "duplicate");
  assert.equal(duplicate.status, "potential");
  assert.equal(duplicate.amountAtIssue, undefined);
});

test("G: rate comparisons require an approved matching source and effective date", () => {
  const item = { ...auditCase, hospital: "Test Hospital", payer: "Payer A" };
  const service = line({ serviceDateTime: "2026-03-15", chargeCategory: "Other", quantity: 2, unit: 14, total: 28 });
  const tariff = { ...billDocument, id: "DOC-TARIFF", caseId: "reference-library", evidenceType: "Hospital tariff" };
  const rule = {
    id: "RATE-1", version: "1.0", hospital: "Test Hospital", payer: "Payer A", category: "Other",
    rate: 10, unit: "each", effectiveFrom: "2026-01-01", effectiveTo: "2026-12-31",
    sourceDocumentId: tariff.id, sourceReference: "page 4", status: "approved", conditions: [],
  };
  const result = auditBill(input({ item, lines: [service], documents: [billDocument, tariff], rateRules: [rule] }))[0];
  const pricing = result.checks.find((check) => check.type === "incorrect pricing");
  assert.equal(pricing.status, "confirmed");
  assert.equal(pricing.amountAtIssue, 8);

  const expiredResult = auditBill(input({ item, lines: [line({ ...service, serviceDateTime: "2027-01-01" })], documents: [billDocument, tariff], rateRules: [rule] }))[0];
  assert.equal(expiredResult.checks.find((check) => check.type === "incorrect pricing").status, "insufficient_evidence");
});

test("H: package inclusion is source- and date-dependent, with an explicit rule trace", () => {
  const service = line({ packageId: "PKG-1", serviceDateTime: "2026-03-15", unit: 50, total: 50 });
  const agreement = { ...billDocument, id: "DOC-PACK", caseId: "reference-library", evidenceType: "Package agreement" };
  const rule = {
    id: "PACK-1", version: "2.0", hospital: auditCase.hospital, packageId: "PKG-1",
    packageName: "Test package", effectiveFrom: "2026-01-01", includedCodes: [],
    includedCategories: ["Other"], exclusions: [], permittedExceptions: [],
    sourceDocumentId: agreement.id, sourceReference: "clause 5", status: "approved",
  };
  const result = auditBill(input({ lines: [service], documents: [billDocument, agreement], packageRules: [rule] }))[0];
  const packageCheck = result.checks.find((check) => check.type === "package overlap");
  const unbundling = result.checks.find((check) => check.type === "unbundling");
  assert.equal(packageCheck.status, "confirmed");
  assert.equal(packageCheck.inputs.sourceDocumentId, agreement.id);
  assert.equal(unbundling.status, "confirmed");
  assert.equal(result.amountAtIssue, 50);
});

test("I: bill versions expose additions, modifications, removals and unresolved insurance figures", () => {
  const previous = {
    id: "BILL-1", caseId, documentId: "DOC-1", version: 1, kind: "original",
    createdAt: "01 Jan 2026", createdBy: "Patient", lines: [
      { lineId: "A", description: "Room", quantity: 1, unit: "day", unitRate: 100, amount: 100 },
      { lineId: "B", description: "Lab", quantity: 1, unit: "test", unitRate: 20, amount: 20 },
    ],
  };
  const current = {
    ...previous, id: "BILL-2", documentId: "DOC-2", version: 2, kind: "revised",
    lines: [
      { lineId: "A", description: "Room", quantity: 1, unit: "day", unitRate: 80, amount: 80 },
      { lineId: "C", description: "Imaging", quantity: 1, unit: "study", unitRate: 40, amount: 40 },
    ],
  };
  const comparison = compareBillVersions(previous, current);
  assert.deepEqual(comparison.changes.map((change) => change.changeType), ["modified", "added", "removed"]);
  assert.equal(comparison.previousTotal, 120);
  assert.equal(comparison.currentTotal, 120);
  assert.deepEqual(comparison.unresolvedMappings, ["C"]);
  assert.equal(reconcileInsurance({ billTotal: 100, insurerSettled: 80 }).status, "unresolved");
});

test("J: a complete source-linked room-charge workflow can pass without an unsupported conclusion", () => {
  const room = line({
    chargeCategory: "Room charges", category: "Accommodation", unitOfMeasure: "day",
    serviceDateTime: "2026-01-02", quantity: 1, unit: 100, total: 100,
  });
  const occupancy = link({
    id: "OCCUPANCY", evidenceType: "Bed occupancy and transfer logs",
    serviceEventType: "occupied",
    extractedFields: {
      startDateTime: "2026-01-02T00:00:00+05:30",
      endDateTime: "2026-01-03T00:00:00+05:30",
      roomCategory: "General",
    },
  });
  const tariff = { ...billDocument, id: "DOC-TARIFF", caseId: "reference-library", evidenceType: "Hospital tariff" };
  const rule = {
    id: "RATE-ROOM", version: "1.0", hospital: auditCase.hospital, category: "Room charges",
    rate: 100, unit: "day", effectiveFrom: "2026-01-01", effectiveTo: "2026-12-31",
    sourceDocumentId: tariff.id, sourceReference: "page 2", status: "approved", conditions: [],
  };
  const result = auditBill(input({
    lines: [room],
    evidenceLinks: [link(), occupancy],
    documents: [billDocument, tariff],
    policies: [{
      id: "POL-ROOM", category: "Room charges", version: "1.0",
      requiredDocumentTypes: ["Itemized bill", "Bed occupancy and transfer logs"],
      additionalChecks: [], active: true,
    }],
    rateRules: [rule],
  }))[0];
  assert.equal(result.outcome, "Verified legitimate");
  assert.equal(result.amountAtIssue, undefined);
  assert.ok(result.checks.every((check) => check.status === "passed" || check.status === "not_applicable"));
});
