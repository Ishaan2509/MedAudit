import assert from "node:assert/strict";
import test from "node:test";
import { createAuditCase, intakeDecision, saveDraftLetter, selectPatientAction, addManualFinding } from "./mock.ts";
import * as S from "./store.ts";
const { getSnapshot, resetMockState, mutateStore } = S;

const mk = (over={}) => { const r = createAuditCase({ type:"Self-pay", patient:"P", hospital:"Test Hospital", city:"Bengaluru", treatment:"T", billAmount:10000,
  documents:[{ name:"bill.pdf", mimeType:"application/pdf", sizeBytes:1024, evidenceType:"Itemized bill" }], consents:{documentProcessing:true,expertReview:true,thirdPartyProcessing:false}, ...over }); assert.equal(r.ok,true); return r.item; };
const cs = (id) => getSnapshot().cases.find(c=>c.id===id);
const rows = (id) => getSnapshot().lineItems.filter(l=>l.caseId===id);
const setStatus = (id, status, extra={}) => mutateStore(d=>{ Object.assign(d.cases.find(c=>c.id===id), {status, ...extra}); });
const toReview = () => { const it = mk(); intakeDecision(it.id,"Accepted"); rows(it.id).forEach(r=>S.confirmLine(it.id,r.id,r.quantity)); assert.equal(S.confirmExtraction(it.id).ok,true); return it; };
const billDoc = (id) => getSnapshot().documents.find(d=>d.caseId===id && d.evidenceType==="Itemized bill");

test("S1 double-clicking 'Accept' on intake must be idempotent (case must not get stuck)", () => {
  resetMockState(); const it = mk();
  intakeDecision(it.id,"Accepted"); const second = intakeDecision(it.id,"Accepted");
  assert.equal(second.ok,false);
  assert.equal(cs(it.id).status, "Needs User Confirmation", `status after 2nd accept = "${cs(it.id).status}"`);
});
test("S1b …and the patient-side recovery button must not be a dead end", () => {
  resetMockState(); const it = mk(); intakeDecision(it.id,"Accepted"); intakeDecision(it.id,"Accepted");
  // patient page offers 'Prepare demo extraction preview' when status === Documents Received
  setStatus(it.id,"Documents Received"); // simulate a case stranded by an older bug
  const rec = require_sim(it.id);
  assert.equal(rec.ok, true, `recovery path result: ${rec.message}`);
  assert.equal(cs(it.id).status,"Needs User Confirmation");
});
import { simulateDemoExtraction } from "./mock.ts";
function require_sim(id){ return simulateDemoExtraction(id); }

test("S2 updateCaseStatus('Report Ready') must not bypass quality/human-review gates or report snapshot", () => {
  resetMockState(); const it = toReview(); S.runCaseAudit(it.id);
  assert.equal(S.updateCaseStatus(it.id,"Report Pending Approval","x").ok,true);
  const r = S.updateCaseStatus(it.id,"Report Ready","x");
  assert.equal(r.ok,false);
  assert.equal(cs(it.id).status,"Report Pending Approval");
  assert.ok(!S.manualTransitions("Report Pending Approval").includes("Report Ready"));
});
test("S3 prepareReport('return') must respect the state machine (cannot reopen a Closed case)", () => {
  resetMockState(); const it = toReview(); setStatus(it.id,"Closed — No Action",{reportApproved:true});
  const r = S.prepareReport({caseId:it.id,action:"return",actor:"x"}); assert.equal(r.ok,false);
  assert.equal(cs(it.id).status, "Closed — No Action", `closed case moved to "${cs(it.id).status}"; r.ok=${r.ok}`);
});
test("S4 selectPatientAction must not reopen a Closed/Resolved case", () => {
  for (const st of ["Closed — No Action","Resolved"]) {
    resetMockState(); const it = toReview(); setStatus(it.id,st,{reportApproved:true});
    selectPatientAction(it.id,"Request bill correction");
    assert.equal(cs(it.id).status, st, `${st} -> ${cs(it.id).status}`);
  }
});
test("S5 intake 'Accept' on a case already past intake must be refused", () => {
  resetMockState(); const it = toReview(); S.runCaseAudit(it.id); // Expert Review
  const before = cs(it.id).status; intakeDecision(it.id,"Accepted");
  assert.equal(cs(it.id).status, before, `status regressed ${before} -> ${cs(it.id).status}`);
});
test("S6 confirmLine/markLineUnknown must be blocked once the case is past confirmation (published/resolved)", () => {
  resetMockState(); const it = toReview(); S.runCaseAudit(it.id); setStatus(it.id,"Resolved",{reportApproved:true});
  const r0 = rows(it.id)[0]; assert.ok(r0.auditOutcome);
  const res = S.confirmLine(it.id,r0.id,r0.quantity+1);
  assert.equal(res.ok,false,`edit accepted on Resolved case; audit outcome now: ${rows(it.id)[0].auditOutcome}`);
});
test("S7 a patient quantity edit must not become a 'Confirmed discrepancy' against the hospital", () => {
  resetMockState(); const it = mk(); intakeDecision(it.id,"Accepted"); const rs = rows(it.id);
  rs.forEach((r,i)=>S.confirmLine(it.id,r.id, i===0?3:r.quantity));  // patient types 3 instead of 1
  S.confirmExtraction(it.id);
  S.addEvidenceLink({caseId:it.id,lineId:rs[0].id,documentId:billDoc(it.id).id,relationship:"supporting",evidenceType:"Itemized bill",pageNumber:1,matchReason:"row checked",confidence:1,reviewStatus:"accepted",actor:"A"});
  const run = S.runCaseAudit(it.id); assert.equal(run.ok,true);
  const ar = getSnapshot().auditChecks.find(c=>c.lineId===rs[0].id && c.type==="arithmetic");
  assert.equal(ar.status,"potential",`patient edit qty 1→3 produced arithmetic "${ar.status}"`); assert.equal(ar.amountAtIssue,undefined);
});
test("S8 findings must not be creatable without evidence or for a non-existent case", () => {
  resetMockState();
  assert.equal(addManualFinding("NO-SUCH-CASE",{title:"Overcharge",category:"x",severity:"High",amount:99,explanation:"because",evidence:"p3"}).ok,false);
  const it = toReview(); S.runCaseAudit(it.id);
  assert.equal(addManualFinding(it.id,{title:"Overcharge",category:"x",severity:"High",amount:99,explanation:"because",evidence:""}).ok,false,"evidence-less finding accepted");
  assert.equal(addManualFinding(it.id,{title:"Overcharge",category:"x",severity:"High",amount:99999999,explanation:"because",evidence:"p3"}).ok,false,"amount above bill accepted");
  assert.equal(addManualFinding(it.id,{title:"Overcharge",category:"x",severity:"High",amount:99,explanation:"because",evidence:"p3"}).ok,true);
});
test("S8b an evidence-less seed finding cannot be approved", () => {
  resetMockState();
  const f = getSnapshot().findings.find(x=>!x.evidence.trim());
  assert.ok(f); assert.equal(S.updateFindingDecision(f.id,"Approved","looks right","A").ok,false);
});
test("S9 draft letter must map to ≥1 audit finding (FR-026)", () => {
  resetMockState(); const it = toReview(); setStatus(it.id,"Action Selected",{reportApproved:true,selectedAction:"Request bill correction"});
  assert.equal(saveDraftLetter(it.id,"Dear hospital…",[]).ok,false);
});
test("S10 external-submission record must reject future dates and non-document proof files", () => {
  resetMockState(); const it = toReview(); setStatus(it.id,"Action Selected",{reportApproved:true,letterApproved:true,selectedAction:"Request bill correction"});
  const future = S.recordExternalSubmission({caseId:it.id,recipient:"r",organization:"o",channel:"email",sentAt:"2031-01-01",reference:"ref",actor:"a"});
  assert.equal(future.ok,false,"future 'sent' date accepted");
});
test("S10b proof/outcome evidence files must follow the same type/size rules as other uploads (PDF/JPG/PNG, 20 MB)", () => {
  resetMockState(); const it = toReview(); setStatus(it.id,"Action Selected",{reportApproved:true,letterApproved:true,selectedAction:"x"});
  const r = S.recordExternalSubmission({caseId:it.id,recipient:"r",organization:"o",channel:"email",sentAt:"2026-11-01",reference:"ref",actor:"a",proof:{name:"payload.exe",mimeType:"application/x-msdownload",sizeBytes:24*1024*1024}});
  assert.equal(r.ok,false,"payload.exe @24MB accepted as proof");
});
test("S10c service layer must validate file type on case creation too", () => {
  resetMockState();
  const r = createAuditCase({type:"Self-pay",patient:"P",hospital:"H",city:"C",treatment:"T",billAmount:1,documents:[{name:"virus.exe",mimeType:"application/x-msdownload",sizeBytes:100,evidenceType:"Itemized bill"}],consents:{documentProcessing:true,expertReview:false,thirdPartyProcessing:false}});
  assert.equal(r.ok,false,"virus.exe accepted as the itemized bill");
});
test("S11 'Resolved — full correction' must not be recordable without a published report or any evidence", () => {
  resetMockState(); const it = toReview(); S.runCaseAudit(it.id); // Expert Review, no report published
  const r = S.recordCaseOutcome({caseId:it.id,value:"Resolved — full correction",note:"done",actor:"p"});
  assert.equal(r.ok,false,`case now "${cs(it.id).status}" with outcome evidence="${cs(it.id).outcome?.evidence}"`);
});
test("S12 linking the same source record twice (double-click) must be idempotent", () => {
  resetMockState(); const it = toReview(); const med = rows(it.id).find(l=>l.chargeCategory==="Medicines");
  const args = {caseId:it.id,lineId:med.id,documentId:billDoc(it.id).id,relationship:"supporting",evidenceType:"Medication administration record (MAR)",pageNumber:1,matchReason:"dose",confidence:1,reviewStatus:"accepted",serviceEventType:"administered",quantityUnit:"dose",extractedFields:{quantity:2},actor:"A"};
  S.addEvidenceLink(args); S.addEvidenceLink(args);
  assert.equal(getSnapshot().evidenceLinks.filter(l=>l.lineId===med.id).length,1,"same page/record linked twice → administered qty 4 instead of 2");
});
test("S15 service date/time corrections must be validated as dates", () => {
  resetMockState(); const it = toReview(); const r0 = rows(it.id)[0];
  assert.equal(S.correctBillLine({caseId:it.id,lineId:r0.id,field:"serviceDateTime",value:"tomorrow-ish",reason:"typo",actor:"A"}).ok,false);
});
test("S16 rate rules: ISO-date and positive-rate validation", () => {
  resetMockState(); const doc = S.createReferenceDocument({name:"tariff.pdf",evidenceType:"Hospital tariff",mimeType:"application/pdf",sizeBytes:1000,actor:"A"});
  const base = {version:"1",hospital:"Test Hospital",category:"Room charges",unit:"day",sourceDocumentId:doc.documentId,sourceReference:"p1",conditions:[]};
  assert.equal(S.createRateRule({...base,rate:100,effectiveFrom:"01/04/2026"}).ok,false,"non-ISO effectiveFrom accepted");
});
test("S16b a ₹0 rate rule (e.g. empty field coerced by Number('')) must be rejected — it turns every line into a full-amount 'Confirmed discrepancy'", () => {
  resetMockState(); const doc = S.createReferenceDocument({name:"tariff.pdf",evidenceType:"Hospital tariff",mimeType:"application/pdf",sizeBytes:1000,actor:"A"});
  const r = S.createRateRule({version:"1",hospital:"Test Hospital",category:"Room charges",unit:"day",rate:Number(""),effectiveFrom:"2026-01-01",sourceDocumentId:doc.documentId,sourceReference:"p1",conditions:[]});
  assert.equal(r.ok,false,"rate Number('')=0 accepted");
});
test("S17 two approved, overlapping rate rules for the same hospital/service must be rejected as a conflict", () => {
  resetMockState(); const doc = S.createReferenceDocument({name:"tariff.pdf",evidenceType:"Hospital tariff",mimeType:"application/pdf",sizeBytes:1000,actor:"A"});
  const mkRule = (rate)=>{ S.createRateRule({version:"1",hospital:"Test Hospital",category:"Room charges",unit:"day",rate,effectiveFrom:"2026-01-01",sourceDocumentId:doc.documentId,sourceReference:"p1",conditions:[]}); return getSnapshot().rateRules[0].id; };
  const a = mkRule(100), b = mkRule(200);
  S.reviewRateRule({ruleId:a,decision:"approved",rationale:"ok",actor:"X"});
  const second = S.reviewRateRule({ruleId:b,decision:"approved",rationale:"ok",actor:"X"});
  assert.equal(second.ok,false,"two overlapping approved rules (₹100 and ₹200) coexist; engine silently picks first");
});
test("S17b maker-checker: the drafter must not be able to approve their own rule", () => {
  resetMockState(); const doc = S.createReferenceDocument({name:"tariff.pdf",evidenceType:"Hospital tariff",mimeType:"application/pdf",sizeBytes:1000,actor:"A"});
  S.createRateRule({version:"1",hospital:"H",category:"Room charges",unit:"day",rate:1,effectiveFrom:"2026-01-01",sourceDocumentId:doc.documentId,sourceReference:"p",conditions:[]});
  const rule = getSnapshot().rateRules[0];
  const log = getSnapshot().auditLogs.find(l=>l.title==="Rate rule drafted");
  const r = S.reviewRateRule({ruleId:rule.id,decision:"approved",rationale:"ok",actor:log.actor});
  assert.equal(r.ok,false,`drafter "${log.actor}" approved own rule`);
});
test("S18 approving a rate rule for hospital X must not wipe audit results of other hospitals' / finished cases", () => {
  resetMockState(); const it = toReview(); S.runCaseAudit(it.id); setStatus(it.id,"Resolved",{reportApproved:true});
  const before = rows(it.id).filter(l=>l.auditOutcome).length; assert.ok(before>0);
  const doc = S.createReferenceDocument({name:"t.pdf",evidenceType:"Hospital tariff",mimeType:"application/pdf",sizeBytes:1000,actor:"A"});
  S.createRateRule({version:"1",hospital:"Some Other Hospital",category:"Room charges",unit:"day",rate:1,effectiveFrom:"2026-01-01",sourceDocumentId:doc.documentId,sourceReference:"p",conditions:[]});
  S.reviewRateRule({ruleId:getSnapshot().rateRules[0].id,decision:"approved",rationale:"ok",actor:"B"});
  assert.equal(rows(it.id).filter(l=>l.auditOutcome).length, before, "audit outcomes of a Resolved case at a different hospital were erased");
});
test("S20 a 'patient'-role review must not satisfy the human-review publication gate", () => {
  resetMockState(); const it = toReview(); S.runCaseAudit(it.id);
  S.updateCaseStatus(it.id,"Report Pending Approval","x");
  S.QUALITY_REVIEW_ITEMS.forEach(k=>S.setQualityChecklistItem(it.id,k,true)); S.completeQualityReview(it.id,"QA");
  rows(it.id).forEach(l=>S.recordAuditReview({caseId:it.id,lineId:l.id,reviewer:"Ananya",reviewerRole:"patient",decision:"Verified legitimate",rationale:"looks fine"}));
  const r = S.prepareReport({caseId:it.id,action:"approve",actor:"Reviewer"});
  assert.equal(r.ok,false,"report published with only patient-role 'reviews'");
});
const reviewAll = (it, decision) => {
  S.updateCaseStatus(it.id,"Report Pending Approval","x");
  S.QUALITY_REVIEW_ITEMS.forEach(k=>S.setQualityChecklistItem(it.id,k,true)); S.completeQualityReview(it.id,"QA");
  rows(it.id).forEach(l=>S.recordAuditReview({caseId:it.id,lineId:l.id,reviewer:"Dr",reviewerRole:"analyst",decision,rationale:"manual override"}));
};
test("S21 published snapshot carries the human decision, keeps the automated outcome, and drops unquantified amounts", () => {
  resetMockState(); const it = toReview(); S.runCaseAudit(it.id); reviewAll(it,"Potential discrepancy");
  assert.equal(S.prepareReport({caseId:it.id,action:"approve",actor:"R"}).ok,true);
  const snap = getSnapshot().reportSnapshots[0];
  assert.ok(snap.lines.every(l=>l.outcome===l.review.decision && l.automatedOutcome!==undefined));
  assert.ok(snap.lines.every(l=>l.amountAtIssue===undefined));
});
test("S21b publication is blocked while a finding still needs a reviewer decision", () => {
  resetMockState(); const it = toReview(); S.runCaseAudit(it.id);
  assert.equal(addManualFinding(it.id,{title:"Possible duplicate",category:"Duplicate",severity:"High",amount:5000,explanation:"unreviewed",evidence:"p3"}).ok,true);
  reviewAll(it,"Insufficient evidence");
  const blocked = S.prepareReport({caseId:it.id,action:"approve",actor:"R"});
  assert.equal(blocked.ok,false); assert.match(blocked.message,/reviewer decision/);
  const f = getSnapshot().findings.find(x=>x.caseId===it.id);
  assert.equal(S.updateFindingDecision(f.id,"Needs More Evidence","need the lab report","A").ok,true);
  assert.equal(S.prepareReport({caseId:it.id,action:"approve",actor:"R"}).ok,true);
  assert.ok(getSnapshot().reportSnapshots[0].findings.every(x=>x.status!=="Needs review"));
});
test("S25 expert-review consent is enforced for analyst actions and can be granted later", () => {
  resetMockState(); const it = mk({ consents:{documentProcessing:true,expertReview:false,thirdPartyProcessing:false} });
  intakeDecision(it.id,"Accepted"); rows(it.id).forEach(r=>S.confirmLine(it.id,r.id,r.quantity)); S.confirmExtraction(it.id);
  const r0 = rows(it.id)[0];
  const args = {caseId:it.id,lineId:r0.id,documentId:billDoc(it.id).id,relationship:"supporting",evidenceType:"Itemized bill",pageNumber:1,matchReason:"x",confidence:1,reviewStatus:"accepted",actor:"A"};
  assert.equal(S.addEvidenceLink(args).ok,false);
  assert.equal(S.setConsent({caseId:it.id,purpose:"expertReview",granted:true,actor:"P"}).ok,true);
  assert.equal(S.addEvidenceLink(args).ok,true);
  assert.equal(cs(it.id).consentLog[0].purpose,"expertReview");
});
test("S26 a human review by a patient is refused; a stale-run review does not satisfy the gate", () => {
  resetMockState(); const it = toReview(); S.runCaseAudit(it.id);
  const l = rows(it.id)[0];
  assert.equal(S.recordAuditReview({caseId:it.id,lineId:l.id,reviewer:"P",reviewerRole:"patient",decision:"Verified legitimate",rationale:"x"}).ok,false);
});
test("S27 insured case: entered insurance figures reconcile after the audit (deductible + patientPaid wired through)", () => {
  resetMockState(); const it = mk({ type:"Cashless insurance", payer:"Payer X" }); intakeDecision(it.id,"Accepted");
  rows(it.id).forEach(r=>S.confirmLine(it.id,r.id,r.quantity)); S.confirmExtraction(it.id);
  assert.equal(S.saveInsuranceDetails({caseId:it.id,amountClaimed:10000,amountApproved:8000,amountSettled:7000,nonPayable:1500,copayment:1000,deductible:500,patientPaid:1000}).ok,true);
  S.runCaseAudit(it.id);
  assert.equal(cs(it.id).insurance.reconciliationStatus,"reconciled");
  assert.equal(S.saveInsuranceDetails({caseId:it.id,amountClaimed:10,amountApproved:20,amountSettled:5,nonPayable:0,copayment:0,deductible:0}).ok,false);
});
test("S28 an original bill version is created at confirmation and revised-version lines can be entered and compared", () => {
  resetMockState(); const it = toReview();
  const v1 = getSnapshot().billVersions.find(v=>v.caseId===it.id);
  assert.ok(v1 && v1.extractionStatus==="complete" && v1.lines.length===5);
  const doc = S.createEvidenceDocument({caseId:it.id,name:"revised.pdf",evidenceType:"Revised itemized bill",mimeType:"application/pdf",sizeBytes:1000,actor:"P"});
  const v2 = S.createBillVersion({caseId:it.id,documentId:doc.documentId,kind:"revised",actor:"P",reason:"r"});
  assert.equal(S.createBillVersion({caseId:it.id,documentId:doc.documentId,kind:"revised",actor:"P",reason:"r"}).versionId, v2.versionId, "same document registered twice");
  const lines = v1.lines.map((l,i)=>({lineId:l.lineId,description:l.description,quantity:l.quantity,unitRate:l.unitRate,amount:i===0?l.amount-100:l.amount}));
  assert.equal(S.saveBillVersionLines({versionId:v2.versionId,actor:"P",lines}).ok,true);
  assert.equal(S.saveBillVersionLines({versionId:v2.versionId,actor:"P",lines}).ok,false,"lines overwritten");
});
test("S29 case creation validates dates and keeps new fields", () => {
  resetMockState();
  const base = { type:"Self-pay",patient:"P",hospital:"H",city:"C",treatment:"T",billAmount:100,documents:[{name:"b.pdf",mimeType:"application/pdf",sizeBytes:100,evidenceType:"Itemized bill"}],consents:{documentProcessing:true,expertReview:true,thirdPartyProcessing:false} };
  assert.equal(createAuditCase({...base,admissionDate:"2026-05-10",dischargeDate:"2026-05-01"}).ok,false);
  assert.equal(createAuditCase({...base,admissionDate:"2999-01-01"}).ok,false);
  const ok = createAuditCase({...base,state:"Karnataka",admissionDate:"2026-05-01",dischargeDate:"2026-05-04",paymentStatus:"Fully paid"});
  assert.equal(ok.ok,true); assert.equal(ok.item.state,"Karnataka"); assert.equal(ok.item.consentLog.length,3);
});
test("S30 only the case-owner workflow states may use patient actions; outcomes need an amount for corrections", () => {
  resetMockState(); const it = toReview(); setStatus(it.id,"Report Ready",{reportApproved:true});
  assert.equal(S.recordCaseOutcome({caseId:it.id,value:"Resolved — full correction",note:"done",actor:"p"}).ok,false,"no final amount");
  assert.equal(S.recordCaseOutcome({caseId:it.id,value:"Resolved — full correction",note:"done",finalAmount:99999999,actor:"p"}).ok,false,"amount above bill");
  assert.equal(S.recordCaseOutcome({caseId:it.id,value:"Resolved — full correction",note:"done",finalAmount:5000,actor:"p"}).ok,true);
});
test("S22 seed case 1048 (bill 248,000 = 205,800 settled + 31,500 non-payable + 10,700 copay) must reconcile after an audit run", () => {
  resetMockState(); const id="MA-2026-1048";
  rows(id).filter(l=>l.status==="Needs confirmation").forEach(l=>S.confirmLine(id,l.id,l.quantity));
  assert.equal(S.confirmExtraction(id).ok,true); assert.equal(S.runCaseAudit(id).ok,true);
  assert.equal(cs(id).insurance.reconciliationStatus,"reconciled",`status="${cs(id).insurance.reconciliationStatus}", patientResponsibility=${cs(id).insurance.patientResponsibility}`);
});
test("S23 intake: 'More information requested' / 'Rejected' require a stated reason", () => {
  resetMockState(); const a = mk(), b = mk();
  assert.equal(intakeDecision(a.id,"Rejected",[],"").ok,false,"rejected with blank reason → patient gets an empty notification");
  assert.equal(intakeDecision(b.id,"More information requested",[],"").ok,false,"info requested with nothing listed");
});
test("S13 dateOnly keeps the full date for every month (incl. 'Sept')", () => {
  const bad = [];
  for (let m=0;m<12;m++){ const s = S.formatTimestamp(new Date(Date.UTC(2026,m,15,6,0))); if (!/^\d{2} [A-Za-z]{3,4} 2026$/.test(S.dateOnly(s))) bad.push(s); }
  assert.deepEqual(bad,[]);
  assert.equal(S.dateOnly("05 Sept 2026, 14:30"),"05 Sept 2026");
});
test("S14 formatINR must keep paise (₹1,234.50 must not display as ₹1,235)", () => {
  assert.match(S.formatINR(1234.5), /1,234\.50/);
});
test("S24 timeline comparator is chronological across months and handles 'Sept'", () => {
  const ev = [{timestamp:"25 Nov 2026, 10:00"},{timestamp:"02 Dec 2026, 09:00"},{timestamp:"30 Oct 2026, 08:00"},{timestamp:"05 Sept 2026, 08:00"}];
  const shown = [...ev].sort((a,b)=>S.compareTimestampsDesc(a.timestamp,b.timestamp)).map(e=>e.timestamp);
  assert.deepEqual(shown,["02 Dec 2026, 09:00","25 Nov 2026, 10:00","30 Oct 2026, 08:00","05 Sept 2026, 08:00"]);
});
