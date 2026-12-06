import assert from "node:assert/strict";
import test from "node:test";
import { createAuditCase, intakeDecision, selectPatientAction, saveDraftLetter, approveDraftLetter } from "./mock.ts";
import * as S from "./store.ts";

test("E2E full lifecycle through the same functions the UI calls", () => {
  S.resetMockState();
  const created = createAuditCase({ type:"Self-pay", patient:"Ananya Sharma", hospital:"Test Hospital", city:"Bengaluru", state:"Karnataka", treatment:"Knee arthroscopy", billAmount:100000,
    admissionDate:"2026-10-24", dischargeDate:"2026-10-29", paymentStatus:"Not paid yet",
    documents:[{ name:"bill.pdf", mimeType:"application/pdf", sizeBytes:5000, evidenceType:"Itemized bill" }],
    consents:{ documentProcessing:true, expertReview:true, thirdPartyProcessing:false } });
  assert.equal(created.ok,true); const id = created.item.id;
  const cs = () => S.getSnapshot().cases.find(c=>c.id===id);
  const rows = () => S.getSnapshot().lineItems.filter(l=>l.caseId===id);
  assert.equal(intakeDecision(id,"Accepted").ok,true);
  assert.equal(cs().status,"Needs User Confirmation");
  rows().forEach(r=>assert.equal(S.confirmLine(id,r.id,r.quantity).ok,true));
  assert.equal(S.confirmExtraction(id).ok,true);
  // analyst completes the line details the checks need, through the UI-reachable function
  const doc = S.getSnapshot().documents.find(d=>d.caseId===id).id;
  const policies = S.getSnapshot().evidencePolicies;
  const ref = S.createReferenceDocument({name:"tariff.pdf",evidenceType:"Hospital tariff",mimeType:"application/pdf",sizeBytes:100,actor:"Admin A"}).documentId;
  for (const l of rows()) {
    assert.equal(S.correctBillLine({caseId:id,lineId:l.id,field:"serviceDateTime",value:"2026-10-26",reason:"bill page 2",actor:"Dr. K. Mehra"}).ok,true);
    const p = policies.find(x=>x.category===l.chargeCategory&&x.active);
    for (const t of ["Itemized bill",...p.requiredDocumentTypes]) {
      const r = S.addEvidenceLink({caseId:id,lineId:l.id,documentId:doc,relationship:"supporting",evidenceType:t.toLowerCase(),pageNumber:1,matchReason:"checked",confidence:1,reviewStatus:"accepted",serviceEventType:"performed",actor:"Dr. K. Mehra"});
      assert.equal(r.ok,true,r.message); assert.equal(r.recognizedType,true,"case-insensitive type should canonicalise: "+t);
    }
    // tariff at exactly the billed rate, approved by a different person than the drafter
    S.createRateRule({version:"1",hospital:"test hospital",category:l.chargeCategory,rate:l.unit,unit:"each",effectiveFrom:"2020-01-01",sourceDocumentId:ref,sourceReference:"p1",conditions:[],draftedBy:"Admin A"});
    const rule = S.getSnapshot().rateRules[0];
    assert.equal(S.reviewRateRule({ruleId:rule.id,decision:"approved",rationale:"ok",actor:"Admin A"}).ok,false,"self approval");
    assert.equal(S.reviewRateRule({ruleId:rule.id,decision:"approved",rationale:"ok",actor:"R. Iyer"}).ok,true);
  }
  assert.equal(S.runCaseAudit(id).ok,true);
  const outcomes = rows().map(l=>`${l.chargeCategory}:${l.auditOutcome}`);
  console.log("   outcomes:", outcomes.join(" | ")); for (const l of rows().filter(x=>x.auditOutcome!=="Verified legitimate")) console.log("   ", l.chargeCategory, S.getSnapshot().auditChecks.filter(c=>l.auditCheckIds.includes(c.id)&&!["passed","not_applicable"].includes(c.status)).map(c=>c.type+":"+c.status+" ("+c.rationale.slice(0,90)+")").join(" ; "));
  assert.equal(cs().billTotalCheck.status,"reconciled");
  assert.ok(rows().some(l=>l.auditOutcome==="Verified legitimate"), "at least one line should now be able to verify: "+outcomes.join(", "));
  // human review → publish
  S.updateCaseStatus(id,"Report Pending Approval","x");
  S.QUALITY_REVIEW_ITEMS.forEach(k=>S.setQualityChecklistItem(id,k,true)); S.completeQualityReview(id,"QA");
  rows().forEach(l=>assert.equal(S.recordAuditReview({caseId:id,lineId:l.id,reviewer:"Dr. K. Mehra",reviewerRole:"analyst",decision:l.auditOutcome==="Verified legitimate"?"Verified legitimate":"Insufficient evidence",rationale:"reviewed against sources"}).ok,true));
  assert.equal(S.prepareReport({caseId:id,action:"approve",actor:"R. Iyer"}).ok,true);
  assert.equal(cs().status,"Report Ready");
  // patient side
  assert.equal(selectPatientAction(id,"Ask hospital for clarification").ok,true);
  const snap = S.getSnapshot().reportSnapshots.find(r=>r.caseId===id);
  const lineId = snap.lines[0].lineId;
  assert.equal(saveDraftLetter(id,"Dear Hospital, please explain.",[]).ok,false,"letter must reference something");
  assert.equal(saveDraftLetter(id,"Dear Hospital, please explain.",[],[lineId]).ok,true);
  assert.equal(approveDraftLetter(id).ok,true);
  assert.equal(S.recordExternalSubmission({caseId:id,recipient:"Billing",organization:"Test Hospital",channel:"Email",sentAt:S.todayIST(),reference:"REF1",actor:"Ananya Sharma"}).ok,true);
  assert.equal(cs().status,"Awaiting External Response");
  assert.equal(selectPatientAction(id,"No action").ok,false,"cannot change action once submitted");
  assert.equal(S.recordCaseOutcome({caseId:id,value:"Resolved — full correction",note:"corrected",finalAmount:90000,actor:"Ananya Sharma"}).ok,true);
  assert.equal(cs().status,"Resolved");
  assert.equal(S.prepareReport({caseId:id,action:"return",actor:"x"}).ok,false,"resolved case cannot be reopened");
});
