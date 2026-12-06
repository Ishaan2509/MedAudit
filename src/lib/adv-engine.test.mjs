import assert from "node:assert/strict";
import test from "node:test";
import { auditBill, auditBillTotal, compareBillVersions, reconcileInsurance, summarizeAuditOutcome } from "./audit.ts";

const caseId = "CASE-TEST";
let seq = 0;
const billDocument = { id:"DOC-BILL", name:"itemized-bill.pdf", type:"Itemized bill", evidenceType:"Itemized bill", caseId, date:"02 Jan 2026", size:"1 MB", status:"Completed", version:1, pageCount:8 };
const tariff = { ...billDocument, id:"DOC-TARIFF", caseId:"reference-library", evidenceType:"Hospital tariff" };
const auditCase = { id:caseId, ownerId:"p", patient:"T", hospital:"Test Hospital", city:"X", treatment:"T", billAmount:100, status:"Expert Review", lastUpdated:"", nextAction:"", caseType:"Self-pay", submittedAt:"", events:[] };
const line = (o={}) => ({ id:"LINE-1", caseId, description:"Svc", originalDescription:"Svc", category:"Other", chargeCategory:"Other", quantity:1, unit:10, total:10, confidence:99, status:"Verified", sourcePage:1, ...o });
const link = (o={}) => ({ id:`LINK-${++seq}`, caseId, lineId:"LINE-1", documentId:"DOC-BILL", relationship:"supporting", evidenceType:"Itemized bill", pageNumber:1, extractedFields:{}, matchReason:"ok", confidence:1, reviewStatus:"accepted", createdAt:"", createdBy:"R", ...o });
const input = (o={}) => {
  const lines = o.lines ?? [line()];
  const policies = o.policies ?? [...new Set(lines.map(l=>l.chargeCategory).filter(Boolean))].map(c=>({id:`POL-${c}`,category:c,version:"1.0",requiredDocumentTypes:["Itemized bill"],additionalChecks:[],active:true}));
  return { item:auditCase, lines, documents:[billDocument], evidenceLinks:[link()], evidenceRequests:[], policies, rateRules:[], packageRules:[], executedAt:"x", ...o };
};
const chk = (res, type, i=0) => res.checks.filter(c=>c.type===type)[i];

// ---------- DUPLICATES ----------
test("E1 exact duplicate (same code/date/qty/amount, no accession IDs) should be flagged as a duplicate candidate (FR-012)", () => {
  const svc = { billingCode:"CBC-01", serviceDateTime:"2026-01-02T09:00:00+05:30", chargeCategory:"Laboratory tests", quantity:1, unit:800, total:800 };
  const a = line({ id:"LINE-1", ...svc }), b = line({ id:"LINE-2", ...svc });
  const res = auditBill(input({ lines:[a,b], evidenceLinks:[link(), link({lineId:"LINE-2"})] }));
  assert.equal(chk(res[0],"duplicate").status, "potential", `got ${chk(res[0],"duplicate").status}`);
});
test("E2 line with no code/normalized service must not be 'passed' for duplicates", () => {
  const a = line({ id:"LINE-1" }), b = line({ id:"LINE-2" }); // identical, un-coded
  const res = auditBill(input({ lines:[a,b], evidenceLinks:[link(), link({lineId:"LINE-2"})] }));
  assert.notEqual(chk(res[0],"duplicate").status, "passed", chk(res[0],"duplicate").rationale);
});
test("E3 one distinct sibling must not hide an unresolved sibling", () => {
  const svc = { billingCode:"X1", chargeCategory:"Laboratory tests" };
  const a = line({ id:"LINE-1", ...svc }), b = line({ id:"LINE-2", ...svc }), c = line({ id:"LINE-3", ...svc });
  const links = [ link({extractedFields:{accessionId:"A1"}}), link({lineId:"LINE-2",extractedFields:{accessionId:"A2"}}) /* LINE-3 has no links */ ];
  const res = auditBill(input({ lines:[a,b,c], evidenceLinks:links }));
  assert.notEqual(chk(res[0],"duplicate").status, "passed", chk(res[0],"duplicate").rationale);
});

// ---------- PACKAGE ----------
test("E4 package-referenced line that the package rule neither includes nor excludes must not be 'passed/Verified'", () => {
  const l = line({ packageId:"PKG-1", chargeCategory:"Consumables", serviceDateTime:"2026-01-02" });
  const rule = { id:"PK", version:"1", hospital:"Test Hospital", packageId:"PKG-1", packageName:"P", effectiveFrom:"2026-01-01", includedCodes:[], includedCategories:["Surgery"], exclusions:[], permittedExceptions:[], sourceDocumentId:"DOC-TARIFF", status:"approved" };
  const res = auditBill(input({ lines:[l], documents:[billDocument,tariff], packageRules:[rule] }))[0];
  assert.notEqual(chk(res,"package overlap").status, "passed", "FR-013 says 'not found/ambiguous' must be distinct");
});
test("E4b unbundling mirrors package overlap (author design) but the amount at issue is not double counted", () => {
  const l = line({ packageId:"PKG-1", chargeCategory:"Consumables", serviceDateTime:"2026-01-02", total:10 });
  const rule = { id:"PK", version:"1", hospital:"Test Hospital", packageId:"PKG-1", packageName:"P", effectiveFrom:"2026-01-01", includedCodes:[], includedCategories:["Consumables"], exclusions:[], permittedExceptions:[], sourceDocumentId:"DOC-TARIFF", status:"approved" };
  const res = auditBill(input({ lines:[l], documents:[billDocument,tariff], packageRules:[rule] }))[0];
  assert.equal(res.amountAtIssue, 10);
});

// ---------- OUTCOME SHAPE ----------
test("E5 a coded line with complete evidence & matching tariff can reach 'Verified legitimate'", () => {
  const room = line({ chargeCategory:"Room charges", category:"Accommodation", unitOfMeasure:"day", serviceDateTime:"2026-01-02", quantity:1, unit:100, total:100, billingCode:"RM-GEN" });
  const occ = link({ evidenceType:"Bed occupancy and transfer logs", serviceEventType:"occupied", extractedFields:{ startDateTime:"2026-01-02T00:00:00+05:30", endDateTime:"2026-01-03T00:00:00+05:30", roomCategory:"General" } });
  const rule = { id:"R", version:"1", hospital:"Test Hospital", category:"Room charges", serviceCode:"RM-GEN", rate:100, unit:"day", effectiveFrom:"2026-01-01", effectiveTo:"2026-12-31", sourceDocumentId:"DOC-TARIFF", sourceReference:"p2", status:"approved", conditions:[] };
  const res = auditBill(input({ lines:[room], evidenceLinks:[link(),occ], documents:[billDocument,tariff], rateRules:[rule],
    policies:[{id:"P",category:"Room charges",version:"1",requiredDocumentTypes:["Itemized bill","Bed occupancy and transfer logs"],additionalChecks:[],active:true}] }))[0];
  assert.equal(res.outcome, "Verified legitimate", `outcome=${res.outcome}; non-passing: ${res.checks.filter(c=>!["passed","not_applicable"].includes(c.status)).map(c=>c.type+":"+c.status)}`);
});
test("E13 an accepted CONTRADICTORY record must influence the outcome", () => {
  const base = () => { 
    const room = line({ chargeCategory:"Room charges", category:"Accommodation", unitOfMeasure:"day", serviceDateTime:"2026-01-02", quantity:1, unit:100, total:100 });
    const occ = link({ evidenceType:"Bed occupancy and transfer logs", serviceEventType:"occupied", extractedFields:{ startDateTime:"2026-01-02T00:00:00+05:30", endDateTime:"2026-01-03T00:00:00+05:30" } });
    const rule = { id:"R", version:"1", hospital:"Test Hospital", category:"Room charges", rate:100, unit:"day", effectiveFrom:"2026-01-01", sourceDocumentId:"DOC-TARIFF", sourceReference:"p2", status:"approved", conditions:[] };
    return { lines:[room], documents:[billDocument,tariff], rateRules:[rule], policies:[{id:"P",category:"Room charges",version:"1",requiredDocumentTypes:["Itemized bill","Bed occupancy and transfer logs"],additionalChecks:[],active:true}], occ };
  };
  const b = base();
  const clean = auditBill(input({ ...b, evidenceLinks:[link(), b.occ] }))[0];
  const contra = link({ relationship:"contradictory", evidenceType:"Bed occupancy and transfer logs", matchReason:"Patient was discharged on 2 Jan per discharge log" });
  const dirty = auditBill(input({ ...b, evidenceLinks:[link(), b.occ, contra] }))[0];
  assert.equal(clean.outcome, "Verified legitimate");
  assert.notEqual(dirty.outcome, "Verified legitimate", "contradictory evidence was ignored");
});
test("E14 interim bills must not yield 'Confirmed discrepancy' (PRD 6.4)", () => {
  const item = { ...auditCase, caseType:"Interim hospital bill" };
  const res = auditBill(input({ item, lines:[line({quantity:2,unit:10,total:25})] }))[0];
  assert.notEqual(res.outcome, "Confirmed discrepancy");
});
test("E15 grand total: lines summing to != declared bill total are flagged (FR-011); interim is provisional", () => {
  assert.equal(auditBillTotal({ billAmount:1000, caseType:"Self-pay" }, [line({total:10})]).status, "mismatch");
  assert.equal(auditBillTotal({ billAmount:10, caseType:"Self-pay" }, [line({total:10})]).status, "reconciled");
  assert.equal(auditBillTotal({ billAmount:1000, caseType:"Interim hospital bill" }, [line({total:10})]).status, "provisional");
  assert.equal(auditBillTotal({ billAmount:1000, caseType:"Self-pay" }, []).status, "unavailable");
});
test("E16 summarizeAuditOutcome([]) must not claim 'Verified legitimate'", () => {
  assert.notEqual(summarizeAuditOutcome([]), "Verified legitimate");
});

// ---------- ARITHMETIC ----------
test("E9 a ₹1 arithmetic error is reported (tolerance must be configurable/documented, FR-011)", () => {
  const res = auditBill(input({ lines:[line({quantity:1,unit:100,total:101})] }))[0];
  assert.notEqual(chk(res,"arithmetic").status, "passed");
});
test("E9b arithmetic is only called when the billed row is source-linked (author design, tests A/B)", () => {
  const res = auditBill(input({ lines:[line({quantity:2,unit:10,total:25})], evidenceLinks:[] }))[0];
  assert.equal(chk(res,"arithmetic").status, "insufficient_evidence");
});
test("E9c a tolerance override is honoured and the default is documented", () => {
  const res = auditBill(input({ toleranceRupees:5, lines:[line({quantity:1,unit:100,total:103})] }))[0];
  assert.equal(chk(res,"arithmetic").status, "passed");
});
test("E9d a patient-edited quantity gives a provisional (potential) arithmetic result until validated", () => {
  const edited = line({ quantity:3, unit:10, total:10, originalQuantity:1, correctedQuantity:3 });
  assert.equal(chk(auditBill(input({ lines:[edited] }))[0],"arithmetic").status, "potential");
  const validated = { ...edited, quantityValidated:true };
  assert.equal(chk(auditBill(input({ lines:[validated] }))[0],"arithmetic").status, "confirmed");
});

// ---------- MEDICINE QUANTITY ----------
const medLinks = (o) => ["prescribed","issued","administered","returned"].flatMap(ev => (o[ev]??[]).map(q => link({ serviceEventType:ev, quantityUnit:"dose", extractedFields:{quantity:q}, evidenceType: ev==="prescribed"?"Prescription":ev==="issued"?"Pharmacy issue record":ev==="administered"?"Medication administration record (MAR)":"Pharmacy return record" })));
const medLine = (o={}) => line({ chargeCategory:"Medicines", category:"Pharmacy", medicineBillingBasis:"administered", ...o });
test("E6 a medicine needs an explicit return record (even 0); with it, fully-administered reconciles (author design, test D)", () => {
  const without = auditBill(input({ lines:[medLine({quantity:3,unit:10,total:30})], evidenceLinks:[link(),...medLinks({prescribed:[3],issued:[3],administered:[3]})] }))[0];
  assert.equal(chk(without,"incorrect quantity").status, "insufficient_evidence");
  const withZero = auditBill(input({ lines:[medLine({quantity:3,unit:10,total:30})], evidenceLinks:[link(),...medLinks({prescribed:[3],issued:[3],administered:[3],returned:[0]})] }))[0];
  assert.equal(chk(withZero,"incorrect quantity").status, "passed", chk(withZero,"incorrect quantity").rationale);
});
test("E7 fractional doses must not cause float false-positives (0.1+0.2 vs 0.3)", () => {
  const res = auditBill(input({ lines:[medLine({quantity:0.3,unit:10,total:3})], evidenceLinks:[link(),...medLinks({prescribed:[0.3],issued:[0.3],administered:[0.1,0.2],returned:[0]})] }))[0];
  assert.equal(chk(res,"incorrect quantity").status, "passed", `status=${chk(res,"incorrect quantity").status}`);
});
test("E8 'per-package' basis must not auto-pass any billed quantity", () => {
  const res = auditBill(input({ lines:[medLine({medicineBillingBasis:"per-package",quantity:99,unit:10,total:990})], evidenceLinks:[link(),...medLinks({prescribed:[1],issued:[1],administered:[1],returned:[0]})] }))[0];
  assert.notEqual(chk(res,"incorrect quantity").status, "passed", "billed 99 vs 1 administered reported as passed");
});

// ---------- PRICING ----------
const rateRule = (o) => ({ id:"R1", version:"1", hospital:"Test Hospital", category:"Other", rate:100, unit:"each", effectiveFrom:"2026-01-01", sourceDocumentId:"DOC-TARIFF", sourceReference:"p1", status:"approved", conditions:[], ...o });
const priced = (rules, lineO={}, itemO={}) => auditBill(input({ item:{...auditCase,...itemO}, lines:[line({serviceDateTime:"2026-03-01",...lineO})], documents:[billDocument,tariff], rateRules:rules }))[0];
test("E10 most specific (payer-negotiated) rate must win regardless of rule order", () => {
  const general = rateRule({ id:"GEN", rate:100 }), negotiated = rateRule({ id:"NEG", rate:150, payer:"Payer X" });
  const a = priced([general,negotiated],{unit:150,total:150},{payer:"Payer X"});
  const b = priced([negotiated,general],{unit:150,total:150},{payer:"Payer X"});
  assert.equal(chk(b,"incorrect pricing").status, "passed");
  assert.equal(chk(a,"incorrect pricing").status, "passed", `order-dependent: general-first gives ${chk(a,"incorrect pricing").status} (₹${chk(a,"incorrect pricing").amountAtIssue})`);
});
test("E11 rate unit must be compared (per-day rule vs per-hour billed line)", () => {
  const r = rateRule({ category:"Room charges", rate:2400, unit:"day" });
  const res = priced([r],{ chargeCategory:"Room charges", unitOfMeasure:"hour", quantity:24, unit:150, total:3600 });
  assert.notEqual(chk(res,"incorrect pricing").status, "confirmed", `false 'confirmed' from comparing hourly ₹150 against daily ₹2400? status=${chk(res,"incorrect pricing").status}`);
  const r2 = rateRule({ category:"Room charges", rate:150, unit:"hour" });
  const res2 = priced([r2],{ chargeCategory:"Room charges", unitOfMeasure:"day", quantity:1, unit:3600, total:3600 });
  assert.notEqual(chk(res2,"incorrect pricing").status, "confirmed", `daily ₹3600 (=24×₹150/h) flagged as ₹${chk(res2,"incorrect pricing").amountAtIssue} overcharge`);
});
test("E12 hospital name matching must tolerate case/whitespace", () => {
  const res = priced([rateRule({ hospital:"test hospital " })],{unit:200,total:200});
  assert.equal(chk(res,"incorrect pricing").status, "confirmed", "rule silently ignored due to string mismatch");
});
test("E12b a non-ISO service date makes pricing insufficient and says why", () => {
  const res = priced([rateRule({})],{ serviceDateTime:"15/03/2026", unit:200,total:200 });
  assert.equal(chk(res,"incorrect pricing").status, "insufficient_evidence");
  assert.match(chk(res,"incorrect pricing").rationale, /ISO/);
});

// ---------- INSURANCE ----------
test("E17 reconcileInsurance must not double count patient payments (paid copay+non-payable)", () => {
  const r = reconcileInsurance({ billTotal:100000, insurerSettled:80000, copayment:10000, nonPayable:10000, patientPaid:20000, deductible:0 });
  assert.equal(r.status, "reconciled", `status=${r.status}, variance=${r.unexplainedVariance}`);
});
test("E18 args actually passed by runCaseAudit (no patientPaid/deductible) can never reconcile", () => {
  const r = reconcileInsurance({ billTotal:100, insurerSettled:80, copayment:10, nonPayable:10, approved:90 });
  assert.equal(r.status, "reconciled", `status=${r.status}`);
});
test("E18b patientResponsibility must include non-payable amounts", () => {
  const r = reconcileInsurance({ billTotal:100, insurerSettled:80, copayment:10, nonPayable:10, patientPaid:0, deductible:0 });
  assert.equal(r.patientResponsibility, 20, `got ${r.patientResponsibility}`);
});

// ---------- VERSIONS ----------
const ver = (lines) => ({ id:"v", caseId, documentId:"d", version:1, kind:"original", createdAt:"", createdBy:"", lines });
test("E19 compareBillVersions must surface changed quantity/rate even if amount equal (README: 'changed quantities')", () => {
  const prev = ver([{lineId:"L1",description:"X",quantity:2,unit:"each",unitRate:50,amount:100}]);
  const cur  = ver([{lineId:"L1",description:"X",quantity:1,unit:"each",unitRate:100,amount:100}]);
  assert.equal(compareBillVersions(prev,cur).changes[0].changeType, "modified");
});
test("E19b version totals must be rupee-exact (no float residue)", () => {
  const cur = ver([{lineId:"A",description:"a",quantity:1,unit:"e",unitRate:0.1,amount:0.1},{lineId:"B",description:"b",quantity:1,unit:"e",unitRate:0.2,amount:0.2}]);
  assert.equal(compareBillVersions(cur,cur).currentTotal, 0.3);
});

test("E20 a package item the rule neither includes nor excludes is 'ambiguous', not verified", () => {
  const l = line({ packageId:"PKG-1", chargeCategory:"Consumables", serviceDateTime:"2026-01-02" });
  const rule = { id:"PK", version:"1", hospital:"Test Hospital", packageId:"PKG-1", packageName:"P", effectiveFrom:"2026-01-01", includedCodes:[], includedCategories:["Surgery"], exclusions:[], permittedExceptions:[], sourceDocumentId:"DOC-TARIFF", status:"approved" };
  assert.equal(chk(auditBill(input({ lines:[l], documents:[billDocument,tariff], packageRules:[rule] }))[0],"package overlap").status, "insufficient_evidence");
});
test("E21 conflicting equally-specific rate rules never auto-pick one", () => {
  const a = rateRule({ id:"A", rate:100 }), b = rateRule({ id:"B", rate:150 });
  assert.equal(chk(priced([a,b],{unit:150,total:150}),"incorrect pricing").status, "insufficient_evidence");
});
test("E22 a line with an accepted contradictory record can never be Verified legitimate (also for interim cases)", () => {
  const contra = link({ relationship:"contradictory", evidenceType:"Other" });
  const res = auditBill(input({ evidenceLinks:[link(), contra] }))[0];
  assert.notEqual(res.outcome, "Verified legitimate");
});
