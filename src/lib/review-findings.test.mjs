import assert from "node:assert/strict";
import test from "node:test";
import { createAuditCase, intakeDecision } from "./mock.ts";
import * as S from "./store.ts";
import { buildGuidance } from "./guidance.ts";
const { getSnapshot, resetMockState, mutateStore } = S;

const mk = () => { const r = createAuditCase({ type:"Self-pay", patient:"P", hospital:"Test Hospital", city:"Pune", treatment:"T", billAmount:10000,
  documents:[{ name:"bill.pdf", mimeType:"application/pdf", sizeBytes:1024, evidenceType:"Itemized bill" }], consents:{documentProcessing:true,expertReview:true,thirdPartyProcessing:false} }); assert.equal(r.ok,true); return r.item; };
const rows = (id) => getSnapshot().lineItems.filter(l=>l.caseId===id);
const toChecked = () => { resetMockState(); const it = mk(); intakeDecision(it.id,"Accepted"); rows(it.id).forEach(r=>S.confirmLine(it.id,r.id,r.quantity)); S.confirmExtraction(it.id); S.runCaseAudit(it.id); return it; };
const review = (it, line, decision, extra={}) => S.recordAuditReview({caseId:it.id,lineId:line.id,reviewer:"Dr",reviewerRole:"analyst",decision,rationale:"Same CT scan billed twice on the same date",...extra});

test("a reviewer-confirmed discrepancy needs an amount when the checks calculated none", () => {
  const it = toChecked(); const line = rows(it.id)[0];
  assert.equal(line.amountAtIssue, undefined);
  assert.equal(review(it,line,"Confirmed discrepancy").ok, false);
  assert.equal(review(it,line,"Confirmed discrepancy",{amountAtIssue:line.total+100}).ok, false, "more than the line total");
  assert.equal(review(it,line,"Potential discrepancy",{amountAtIssue:10}).ok, false, "amount only for confirmed");
});

test("confirming adds an approved finding with the amount, and the published report counts it", () => {
  const it = toChecked(); const [line, ...rest] = rows(it.id);
  assert.equal(review(it,line,"Confirmed discrepancy",{amountAtIssue:line.total}).ok, true);
  const finding = getSnapshot().findings.find(f=>f.caseId===it.id && f.lineId===line.id);
  assert.ok(finding?.fromReviewId);
  assert.equal(finding.status, "Approved");
  assert.equal(finding.amountAtIssue, line.total);
  rest.forEach(l=>review(it,l,"Verified legitimate"));
  S.updateCaseStatus(it.id,"Report Pending Approval","x");
  S.QUALITY_REVIEW_ITEMS.forEach(k=>S.setQualityChecklistItem(it.id,k,true)); S.completeQualityReview(it.id,"QA");
  assert.equal(S.prepareReport({caseId:it.id,action:"approve",actor:"R"}).ok, true);
  const report = getSnapshot().reportSnapshots.find(r=>r.caseId===it.id);
  assert.equal(report.lines.find(l=>l.lineId===line.id).amountAtIssue, line.total);
  assert.ok(report.findings.some(f=>f.id===finding.id));
});

test("a later review that no longer confirms withdraws the finding; re-confirming reuses it", () => {
  const it = toChecked(); const line = rows(it.id)[0];
  review(it,line,"Confirmed discrepancy",{amountAtIssue:100});
  const id = getSnapshot().findings.find(f=>f.lineId===line.id).id;
  review(it,line,"Verified legitimate");
  assert.equal(getSnapshot().findings.find(f=>f.id===id).status, "Rejected");
  review(it,line,"Confirmed discrepancy",{amountAtIssue:200});
  const again = getSnapshot().findings.filter(f=>f.lineId===line.id);
  assert.equal(again.length, 1);
  assert.equal(again[0].status, "Approved");
  assert.equal(again[0].amountAtIssue, 200);
});

test("the evidence step is not shown as done when nothing is linked", () => {
  const it = toChecked();
  // Remove the bill-page links the extraction adds, so no line has an accepted source record.
  mutateStore((d)=>{ d.evidenceLinks = d.evidenceLinks.filter(l=>l.caseId!==it.id); });
  const s = getSnapshot();
  const g = buildGuidance("analyst", { item:s.cases.find(c=>c.id===it.id), lines:rows(it.id), documents:s.documents.filter(d=>d.caseId===it.id), evidenceLinks:[], evidenceRequests:[], auditChecks:s.auditChecks, auditReviews:s.auditReviews, findings:[], reports:[] });
  const step = g.steps.find(st=>st.key==="evidence");
  assert.notEqual(step.state, "done");
  assert.match(step.detail, /0 of \d+ lines have an accepted source record/);
});

test("new case numbers start at 1001 for the year on an empty system", () => {
  resetMockState(); mutateStore((d)=>{ d.cases = []; });
  const it = mk();
  assert.match(it.id, /^MA-\d{4}-1001$/);
});
