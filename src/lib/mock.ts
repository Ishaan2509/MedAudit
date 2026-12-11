export type { CaseStatus, CaseEvent, Finding, AuditDocument, ExtractedLine, AuditCase, Notification } from "./engine/store-core.ts";
export { formatINR, now, formatTimestamp, resetMockState, hydrateStore as hydrateMockState, statusNextAction } from "./engine/store-core.ts";

import { getSnapshot, mutateStore, now, demoExtractionEnabled, dateOnly, todayIST, validateUploadFile, CONSENT_NOTICE_VERSION, addManualFinding as storeAddManualFinding, updateCaseStatus as storeUpdateStatus, updateFindingDecision as storeFindingDecision, confirmExtraction as storeConfirmExtraction, prepareReport as storePrepareReport, recordExternalResponse as storeRecordExternalResponse, recordExternalSubmission as storeRecordSubmission, recordCaseOutcome as storeRecordOutcome, type CaseOutcomeValue } from "./engine/store-core.ts";
import type { CaseStatus, Finding, AuditCase } from "./engine/store-core.ts";


export const referenceRules = [
  { id:"RR-01", source:"Hospital tariff", jurisdiction:"Delhi", applicability:"Apollo Indraprastha; inpatient accommodation", effectiveDate:"2026-04-01", expiry:"2027-03-31", version:"1.2", status:"Approved" },
  { id:"RR-02", source:"Delhi CGHS indicative schedule", jurisdiction:"National Capital Territory", applicability:"CGHS-eligible facilities only", effectiveDate:"2025-10-01", expiry:"", version:"2025.4", status:"Needs applicability review" },
];

export const INSURER_GRIEVANCE_ACTION="Submit a grievance to the insurer";
/** Journey B: ask the insurer / TPA to explain each deduction before deciding whether to dispute it. */
export const INSURER_DEDUCTION_REASONS_ACTION="Ask the insurer to explain each deduction";
export const INSURED_CASE_TYPES:AuditCase["caseType"][]=["Cashless insurance","Reimbursement","Rejected claim"];

export function createAuditCase(input:{
  type:AuditCase["caseType"];patient:string;hospital:string;city:string;treatment:string;billAmount:number;
  documents:Array<{name:string;mimeType:string;sizeBytes:number;evidenceType?:string}>;payer?:string;policyNumber?:string;
  state?:string;admissionDate?:string;dischargeDate?:string;paymentStatus?:string;
  /** Set by the API server from the signed-in user. The browser demo always uses its single demo patient. */
  ownerId?:string;
  consents:{documentProcessing:boolean;expertReview:boolean;thirdPartyProcessing:boolean};
}):{ok:true;item:AuditCase}|{ok:false;message:string} {
  if(!input.consents.documentProcessing)return {ok:false,message:"Document-processing consent is required"};
  if(!input.patient.trim()||!input.hospital.trim()||!input.city.trim()||!input.treatment.trim())return {ok:false,message:"Patient, hospital, city and treatment details are required"};
  if(!Number.isFinite(input.billAmount)||input.billAmount<=0)return {ok:false,message:"Enter a valid bill amount"};
  if(!input.documents.length)return {ok:false,message:"Add at least one source document"};
  if(!input.documents.some((document)=>document.evidenceType?.trim().toLowerCase()==="itemized bill"))return {ok:false,message:"Add at least one itemized hospital bill to start an audit"};
  for(const document of input.documents){const error=validateUploadFile(document.name,document.sizeBytes);if(error)return {ok:false,message:`${document.name||"A document"}: ${error}`};}
  const isoOnly=(value?:string)=>!value||/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value));
  if(!isoOnly(input.admissionDate)||!isoOnly(input.dischargeDate))return {ok:false,message:"Admission and discharge dates must be valid dates"};
  if(input.admissionDate&&input.admissionDate>todayIST())return {ok:false,message:"The admission date cannot be in the future"};
  if(input.dischargeDate&&input.dischargeDate>todayIST())return {ok:false,message:"The discharge date cannot be in the future"};
  if(input.admissionDate&&input.dischargeDate&&input.dischargeDate<input.admissionDate)return {ok:false,message:"The discharge date cannot be before the admission date"};
  if(input.billAmount>1e9)return {ok:false,message:"Enter a valid bill amount"};
  const snapshot=getSnapshot();
  // Numbers run per year from 1001: MA-2026-1001, MA-2026-1002, … (the year is the submission year in India).
  const year=todayIST().slice(0,4);
  const max=Math.max(1000,...snapshot.cases.filter((item)=>item.id.startsWith(`MA-${year}-`)).map((item)=>Number(item.id.match(/(\d+)$/)?.[1]||0)));
  const id=`MA-${year}-${max+1}`;
  const timestamp=now();
  const item:AuditCase={
    id,ownerId:input.ownerId||"user-ananya",patient:input.patient.trim(),hospital:input.hospital.trim(),city:input.city.trim(),
    treatment:input.treatment.trim(),billAmount:input.billAmount,status:"Submitted / Intake Pending",
    lastUpdated:dateOnly(timestamp),nextAction:"Waiting for intake review",caseType:input.type,
    submittedAt:timestamp,payer:input.payer?.trim()||undefined,policyNumber:input.policyNumber?.trim()||undefined,
    consents:{...input.consents},state:input.state?.trim()||undefined,paymentStatus:input.paymentStatus?.trim()||undefined,
    admissionDate:input.admissionDate||undefined,dischargeDate:input.dischargeDate||undefined,
    consentLog:(["documentProcessing","expertReview","thirdPartyProcessing"] as const).map((purpose)=>({purpose,granted:input.consents[purpose],at:timestamp,noticeVersion:CONSENT_NOTICE_VERSION,method:"checkbox at submission",actor:input.patient})),
    events:[{id:crypto.randomUUID(),title:"Case submitted",detail:"Patient submitted the case. Each consent choice was recorded separately.",actor:input.patient,timestamp,type:"patient"}],
  };
  mutateStore((draft)=>{
    draft.cases.unshift(item);
    input.documents.forEach((file,index)=>{
      const size=file.sizeBytes>=1024*1024?`${(file.sizeBytes/(1024*1024)).toFixed(1)} MB`:`${Math.max(1,Math.round(file.sizeBytes/1024))} KB`;
      const evidenceType=file.evidenceType?.trim() || (index===0?"Itemized bill":"Other supporting document");
      draft.documents.unshift({
        id:`DOC-${crypto.randomUUID().slice(0,8)}-${index}`,name:file.name.trim(),
        type:evidenceType,evidenceType,
        caseId:id,date:dateOnly(timestamp),size,sizeBytes:file.sizeBytes,mimeType:file.mimeType,
        status:"Uploaded",version:1,source:"patient upload",uploadTimestamp:timestamp,
        qualityStatus:"not assessed",storageStatus:"metadata only",
      });
    });
    draft.notifications.unshift({id:`N-${crypto.randomUUID().slice(0,8)}`,caseId:id,title:"Audit submitted",text:"Your case is in the intake review queue.",unread:true,date:dateOnly(timestamp),recipientId:item.ownerId});
    draft.auditLogs.unshift({id:`LOG-${crypto.randomUUID().slice(0,8)}`,title:"Consent recorded",detail:`${id}: document-processing (${input.consents.documentProcessing}), expert-review (${input.consents.expertReview}) and third-party-processing (${input.consents.thirdPartyProcessing}) choices recorded separately.`,actor:input.patient,timestamp,type:"patient"});
  });
  return {ok:true,item};
}

export function updateCaseStatus(caseId:string,status:CaseStatus,nextAction:string,detail?:string) { return storeUpdateStatus(caseId,status,nextAction,detail); }

export function intakeDecision(caseId:string,decision:"Accepted"|"More information requested"|"Rejected",missingItems:string[]=[],reason=""):{ok:boolean;message:string} {
  const current=getSnapshot().cases.find((entry)=>entry.id===caseId);
  if(!current) return {ok:false,message:"Case not found"};
  if(!["Submitted / Intake Pending","More Information Required","Intake Rejected"].includes(current.status)) return {ok:false,message:`This case is already “${current.status}” and is past intake, so an intake decision can no longer be recorded.`};
  if(decision==="Rejected"&&!reason.trim()) return {ok:false,message:"A plain-language reason is required"};
  if(decision==="More information requested"&&!missingItems.some((entry)=>entry.trim())) return {ok:false,message:"List the missing information or document"};
  const timestamp=now();
  if(decision==="Accepted") {
    const itemizedBill=getSnapshot().documents.find((document)=>document.caseId===caseId&&document.evidenceType?.trim().toLowerCase()==="itemized bill");
    if(!itemizedBill) {
      mutateStore((draft)=>{
        const item=draft.cases.find((entry)=>entry.id===caseId); if(!item)return;
        item.status="More Information Required";item.intakeDecision="More information requested";
        item.missingItems=["An itemized hospital bill is required before extraction can begin."];
        item.nextAction="Upload the itemized hospital bill";item.lastUpdated=dateOnly(timestamp);
        item.events.unshift({id:`EV-${crypto.randomUUID().slice(0,8)}`,title:"Itemized bill required",detail:"The intake reviewer could not find an itemized bill. The case cannot proceed to extraction yet.",actor:"Intake reviewer",timestamp,type:"intake"});
        draft.notifications.unshift({id:`N-${crypto.randomUUID().slice(0,8)}`,caseId,title:"Itemized bill required",text:"Please upload an itemized hospital bill to continue.",unread:true,date:dateOnly(timestamp),recipientId:item.ownerId});
      });
      return {ok:false,message:"An itemized bill is required before this case can enter extraction."};
    }
  }
  mutateStore((draft)=>{
    const item=draft.cases.find((entry)=>entry.id===caseId); if(!item)return;
    item.intakeDecision=decision;item.missingItems=missingItems;
    if(decision==="Accepted") { item.status="Documents Received";item.nextAction="Preparing extracted bill lines"; }
    else if(decision==="More information requested") { item.status="More Information Required";item.nextAction="Upload the requested document"; }
    else { item.status="Intake Rejected";item.nextAction="View intake outcome"; }
    item.lastUpdated=dateOnly(timestamp);
    item.events.unshift({id:`EV-${crypto.randomUUID().slice(0,8)}`,title:decision==="Accepted"?"Documents accepted for processing":decision==="Rejected"?"Intake rejection recorded":"Missing information requested",detail:decision==="Rejected"?reason:missingItems.join("; ")||"Intake review completed.",actor:"Intake reviewer",timestamp,type:"intake"});
    draft.notifications.unshift({id:`N-${crypto.randomUUID().slice(0,8)}`,caseId,title:decision==="Accepted"?"Case accepted":decision==="Rejected"?"Intake outcome recorded":"Information requested",text:decision==="Rejected"?reason:missingItems.join("; ")||"Intake review completed.",unread:true,date:dateOnly(timestamp),recipientId:item.ownerId});
  });
  if(decision==="Accepted"&&!demoExtractionEnabled()) {
    mutateStore((draft)=>{const item=draft.cases.find((entry)=>entry.id===caseId);if(item)item.nextAction="Bill lines are being extracted from the itemized bill";});
    return {ok:true,message:"Case accepted. Bill lines will be extracted from the uploaded itemized bill."};
  }
  if(decision==="Accepted") {
    const extraction=simulateDemoExtraction(caseId);
    return extraction.ok?{ok:true,message:"Case accepted. A clearly labelled demo extraction preview is ready."}:extraction;
  }
  return {ok:true,message:decision==="Rejected"?"Intake outcome recorded":"Patient task and notification created"};
}

/**
 * Frontend-only extraction fixture. It intentionally does not inspect the uploaded file bytes.
 * The generated rows are synthetic examples so the UI workflow can be exercised before OCR exists.
 */
export function simulateDemoExtraction(caseId:string):{ok:true;message:string}|{ok:false;message:string} {
  const current=getSnapshot().cases.find((entry)=>entry.id===caseId);
  if(!current)return {ok:false,message:"Case not found"};
  if(current.status!=="Documents Received")return {ok:false,message:"Documents must be accepted before extraction can be simulated"};
  if(!demoExtractionEnabled())return {ok:false,message:"Synthetic demo rows are disabled here. Bill lines come from automated extraction or analyst entry from the uploaded bill."};
  if(getSnapshot().lineItems.some((line)=>line.caseId===caseId)){
    // Recovery: rows exist but the status never advanced. Move on instead of leaving the case stuck.
    mutateStore((draft)=>{const item=draft.cases.find((entry)=>entry.id===caseId);if(!item)return;item.status="Needs User Confirmation";item.nextAction="Review the simulated extracted bill lines";item.lastUpdated=dateOnly(now());});
    return {ok:true,message:"Extracted rows already existed; the case is ready for your confirmation."};
  }
  const billDocument=getSnapshot().documents.find((document)=>document.caseId===caseId&&document.evidenceType?.trim().toLowerCase()==="itemized bill");
  if(!billDocument)return {ok:false,message:"An itemized bill is required before extraction can begin"};

  const totalPaise=Math.max(1,Math.round(current.billAmount*100));
  const definitions=[
    {key:"ROOM",description:"Room and nursing charges",category:"Room charges" as const,share:0.28,confidence:91},
    {key:"DOCTOR",description:"Doctor consultation charges",category:"Doctor visits" as const,share:0.12,confidence:88},
    {key:"LAB",description:"Laboratory and diagnostic tests",category:"Laboratory tests" as const,share:0.16,confidence:79},
    {key:"MED",description:"Medicines and pharmacy items",category:"Medicines" as const,share:0.14,confidence:76},
    {key:"OTHER",description:"Procedure and consumable charges",category:"Consumables" as const,share:0.30,confidence:83},
  ];
  let allocated=0;
  const rows=definitions.map((definition,index)=>{
    const amountPaise=index===definitions.length-1?totalPaise-allocated:Math.round(totalPaise*definition.share);
    allocated+=amountPaise;
    const amount=amountPaise/100;
    return {
      id:`LINE-${crypto.randomUUID().slice(0,8)}`,caseId,description:definition.description,category:definition.category,
      chargeCategory:definition.category,quantity:1,unit:amount,total:amount,confidence:definition.confidence,
      status:"Needs confirmation" as const,sourcePage:0,originalDescription:definition.description,originalQuantity:1,
      invoiceId:billDocument.id,billVersion:1,provider:current.hospital,demoGenerated:true as const,
      originalExtractedText:"DEMO ONLY — synthetic example row generated from the bill total; this value was not read from the uploaded document.",
      ...(definition.category==="Medicines"?{medicineBillingBasis:"unknown" as const}:{}),
    };
  });
  const timestamp=now();
  mutateStore((draft)=>{
    const item=draft.cases.find((entry)=>entry.id===caseId); if(!item)return;
    draft.lineItems=[...rows,...draft.lineItems];
    draft.documents=draft.documents.map((document)=>document.id===billDocument.id?{...document,status:"Needs confirmation"}:document);
    item.status="Needs User Confirmation";item.nextAction="Review the simulated extracted bill lines";item.lastUpdated=dateOnly(timestamp);
    item.events.unshift({id:`EV-${crypto.randomUUID().slice(0,8)}`,title:"Demo extraction prepared",detail:`${rows.length} synthetic example rows were generated to exercise the confirmation workflow. The uploaded document was not OCR-processed.`,actor:"Frontend demo processor",timestamp,type:"system"});
    draft.notifications.unshift({id:`N-${crypto.randomUUID().slice(0,8)}`,caseId,title:"Review extracted bill lines",text:"A simulated extraction preview is ready. Check each example row against your original bill before continuing.",unread:true,date:dateOnly(timestamp),recipientId:item.ownerId});
  });
  return {ok:true,message:"Demo extraction preview prepared. The uploaded file was not read."};
}

export function confirmExtraction(caseId:string) { return storeConfirmExtraction(caseId); }

export function updateFindingDecision(findingId:string,decision:"Approved"|"Amended"|"Rejected"|"Needs More Evidence"|"Escalated",detail:string,actor="Analyst") { return storeFindingDecision(findingId,decision,detail,actor); }

export function addManualFinding(caseId:string,input:{title:string;category:string;severity:Finding["severity"];amount:number;explanation:string;evidence:string;lineId?:string},actor="Analyst") { return storeAddManualFinding(caseId,input,actor); }

export function escalateFinding(findingId:string,category:string,reason:string,team:string,actor="Analyst") {
  if(!reason.trim())return {ok:false as const,message:"A reason is required to escalate"};
  let found=false;
  mutateStore((draft)=>{const finding=draft.findings.find((item)=>item.id===findingId);if(!finding)return;found=true;finding.status="Escalated";finding.history.unshift({id:`EV-${crypto.randomUUID().slice(0,8)}`,title:`Escalated to ${team}`,detail:`${category}: ${reason}`,actor,timestamp:now(),type:"analyst"});});
  return found?{ok:true as const,message:"Finding escalated"}:{ok:false as const,message:"Finding not found"};
}

export function setFindingResponse(findingId:string,response:string) {
  if(!response.trim())return {ok:false as const,message:"Enter a response"};
  let found=false;
  mutateStore((draft)=>{const finding=draft.findings.find((item)=>item.id===findingId);if(!finding)return;found=true;const owner=draft.cases.find((entry)=>entry.id===finding.caseId);finding.status="Needs review";finding.history.unshift({id:`EV-${crypto.randomUUID().slice(0,8)}`,title:"Patient response recorded",detail:response,actor:owner?.patient??"Patient",timestamp:now(),type:"patient"});});
  return found?{ok:true as const,message:"Response recorded"}:{ok:false as const,message:"Finding not found"};
}

export function prepareReport(caseId:string,action:"return"|"approve",actor="Report reviewer") {
  return storePrepareReport({caseId,action,actor});
}

export function selectPatientAction(caseId:string,action:string):{ok:true;message:string}|{ok:false;message:string} {
  const allowed=["Ask hospital for clarification","Request bill correction","Request reconsideration of selected charges","Request discount or payment arrangement",INSURER_GRIEVANCE_ACTION,INSURER_DEDUCTION_REASONS_ACTION,"No action"];
  if(!allowed.includes(action))return {ok:false,message:"Select a valid next action"};
  const item=getSnapshot().cases.find((entry)=>entry.id===caseId);
  if(!item)return {ok:false,message:"Case not found"};
  if((action===INSURER_GRIEVANCE_ACTION||action===INSURER_DEDUCTION_REASONS_ACTION)&&!INSURED_CASE_TYPES.includes(item.caseType))return {ok:false,message:"An insurer letter applies only to insurance cases"};
  if(!item.reportApproved)return {ok:false,message:"The report must be published before selecting a resolution action"};
  if(!["Report Ready","Action Selected"].includes(item.status))return {ok:false,message:`An action can no longer be changed while the case is “${item.status}”.`};
  mutateStore((draft)=>{const target=draft.cases.find((entry)=>entry.id===caseId);if(!target)return;target.selectedAction=action;target.status=action==="No action"?"Closed — No Action":"Action Selected";target.nextAction=action==="No action"?"Case closed without action":"Prepare a draft letter for review";target.letterApproved=false;target.approvedLetterText=undefined;target.letterApprovedAt=undefined;target.events.unshift({id:`EV-${crypto.randomUUID().slice(0,8)}`,title:"Patient selected next action",detail:action,actor:target.patient,timestamp:now(),type:"patient"});});
  return {ok:true,message:action==="No action"?"Case closed without further action":"Next action saved"};
}

export function saveDraftLetter(caseId:string,text:string,selectedFindingIds:string[],selectedLineIds:string[]=[]):{ok:true;message:string}|{ok:false;message:string} {
  const item=getSnapshot().cases.find((entry)=>entry.id===caseId);
  if(!item)return {ok:false,message:"Case not found"};
  if(!item.reportApproved)return {ok:false,message:"The report must be published before preparing a resolution letter"};
  if(item.status!=="Action Selected")return {ok:false,message:"Select a resolution action before preparing a letter"};
  if(!item.selectedAction||item.selectedAction==="No action")return {ok:false,message:"Select a resolution action before preparing a letter"};
  if(!text.trim())return {ok:false,message:"Draft letter cannot be empty"};
  const caseFindingIds=new Set(getSnapshot().findings.filter((finding)=>finding.caseId===caseId).map((finding)=>finding.id));
  if(selectedFindingIds.some((id)=>!caseFindingIds.has(id)))return {ok:false,message:"A selected finding does not belong to this case"};
  const report=[...getSnapshot().reportSnapshots].filter((entry)=>entry.caseId===caseId).sort((a,b)=>b.version-a.version)[0];
  const reportLineIds=new Set(report?.lines.map((line)=>line.lineId)??[]);
  if(selectedLineIds.some((id)=>!reportLineIds.has(id)))return {ok:false,message:"A selected bill line is not part of the published report"};
  const insuranceGrounds=(item.selectedAction===INSURER_GRIEVANCE_ACTION||item.selectedAction===INSURER_DEDUCTION_REASONS_ACTION)&&!!(item.insurance||item.policyTerms?.denial);
  if(!selectedFindingIds.length&&!selectedLineIds.length&&!insuranceGrounds)return {ok:false,message:item.selectedAction===INSURER_GRIEVANCE_ACTION?"Enter the insurer's settlement figures or stated rejection reason first, so the grievance has documented grounds":"Select at least one finding or reviewed bill line for the letter to refer to"};
  mutateStore((draft)=>{const target=draft.cases.find((entry)=>entry.id===caseId);if(!target)return;target.draftLetter=text;target.selectedFindingIds=[...new Set(selectedFindingIds)];target.selectedLineIds=[...new Set(selectedLineIds)];target.letterApproved=false;target.approvedLetterText=undefined;target.letterApprovedAt=undefined;target.events.unshift({id:`EV-${crypto.randomUUID().slice(0,8)}`,title:"Draft letter saved",detail:"The patient saved a draft for review. It has not been sent.",actor:target.patient,timestamp:now(),type:"patient"});});
  return {ok:true,message:"Draft letter saved"};
}

export function approveDraftLetter(caseId:string) {
  const item=getSnapshot().cases.find((entry)=>entry.id===caseId);
  if(!item)return {ok:false as const,message:"Case not found"};
  if(item.status!=="Action Selected")return {ok:false as const,message:"Select a resolution action before approving a letter"};
  if(item.selectedAction==="No action")return {ok:false as const,message:"No letter is needed when no action is selected"};
  if(!item.selectedAction)return {ok:false as const,message:"Save a next action before approving a letter"};
  if(!item.draftLetter?.trim())return {ok:false as const,message:"Save the draft letter before approving it"};
  const timestamp=now();
  mutateStore((draft)=>{const target=draft.cases.find((entry)=>entry.id===caseId);if(!target)return;target.letterApproved=true;target.approvedLetterText=target.draftLetter;target.letterApprovedAt=timestamp;target.nextAction="Send the approved letter externally and record the submission";target.events.unshift({id:`EV-${crypto.randomUUID().slice(0,8)}`,title:"Draft letter approved",detail:"Patient approved the saved letter version. The platform has not sent it.",actor:target.patient,timestamp,type:"patient"});});
  return {ok:true as const,message:"Letter approved. It has not been sent."};
}

export function recordExternalSubmission(caseId:string,input:{recipient:string;organization:string;channel:string;sentAt:string;reference:string}) { return storeRecordSubmission({...input,caseId,actor:getSnapshot().cases.find((item)=>item.id===caseId)?.patient??"Patient"}); }

export function recordExternalResponse(caseId:string,response:string,revisedBillName?:string) { const document=getSnapshot().documents.find((entry)=>entry.caseId===caseId&&entry.name===revisedBillName);return storeRecordExternalResponse(caseId,response,document?.id); }

export function recordOutcome(caseId:string,input:{value:CaseOutcomeValue;finalAmount?:number;note:string;evidence?:{name:string;mimeType:string;sizeBytes:number}}) { return storeRecordOutcome({...input,caseId,actor:getSnapshot().cases.find((item)=>item.id===caseId)?.patient??"Patient"}); }
