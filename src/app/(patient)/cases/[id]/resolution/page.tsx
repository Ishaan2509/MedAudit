"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { INSURED_CASE_TYPES, INSURER_DEDUCTION_REASONS_ACTION, INSURER_GRIEVANCE_ACTION, formatINR, useCase, useDocuments, useFindings, useReportSnapshots } from "@/lib/services";
import { NextStepPanel } from "@/components/NextStep";
import { selectPatientAction, saveDraftLetter, approveDraftLetter } from "@/lib/services";

const hospitalActions = ["Ask hospital for clarification", "Request bill correction", "Request reconsideration of selected charges", "Request discount or payment arrangement"];

export default function ResolutionPage() {
  const { id } = useParams<{ id: string }>();
  const router=useRouter();
  const item = useCase(id);
  const documents = useDocuments(id);
  const actions = [...hospitalActions, ...(item && INSURED_CASE_TYPES.includes(item.caseType) ? [INSURER_DEDUCTION_REASONS_ACTION, INSURER_GRIEVANCE_ACTION] : []), "No action"];
  const findings = useFindings(id).filter((finding)=>finding.status==="Approved"||finding.status==="Amended");
  const reports = useReportSnapshots(id);
  const report = [...reports].sort((a,b)=>b.version-a.version)[0];
  // Lines already covered by a confirmed finding are listed through that finding, so nothing is asked twice.
  const reviewedLines = (report?.lines ?? []).filter((line)=>["Confirmed discrepancy","Potential discrepancy"].includes(line.outcome??"")&&!findings.some((finding)=>finding.lineId===line.lineId));
  const reportLine = (lineId?:string) => report?.lines.find((line)=>line.lineId===lineId);
  const sentence = (text?:string) => { const value=(text??"").trim().replace(/\s+/g," "); return value?(/[.!?]$/.test(value)?value:`${value}.`):""; };
  const [action, setAction] = useState(item?.selectedAction || actions[1]);
  // Until the patient changes the selection, every confirmed finding is included (data may arrive after the first render).
  const [chosenFindings,setSelectedFindings]=useState<string[]|null>(item?.selectedFindingIds??null);
  const selectedFindings=chosenFindings??item?.selectedFindingIds??findings.map((finding)=>finding.id);
  const [selectedLines,setSelectedLines]=useState<string[]>(item?.selectedLineIds??[]);
  const [edited,setEdited]=useState(!!item?.draftLetter);
  const [text, setText] = useState(item?.draftLetter ?? "");
  const locked = !!item && !["Report Ready","Action Selected"].includes(item.status);
  const letterFor = (chosen:string, findingIds:string[], lineIds:string[]) => {
    if(!item) return "";
    const refs=[
      ...findings.filter((finding)=>findingIds.includes(finding.id)).map((finding)=>{
        const line=reportLine(finding.lineId);
        const billed=line?` Billed ${line.quantity} × ${formatINR(line.unitRate)} = ${formatINR(line.amount)}.`:finding.amount?` Billed ${formatINR(finding.amount)}.`:"";
        return `- ${line?.description??finding.title} — ${finding.category}.${billed} ${sentence(finding.explanation)}${finding.amountAtIssue!==undefined?` Amount questioned: ${formatINR(finding.amountAtIssue)}.`:""}`.replace(/\s+$/,"");
      }),
      ...reviewedLines.filter((line)=>lineIds.includes(line.lineId)).map((line)=>{
        const reason=sentence(line.review?.rationale);
        return `- ${line.description} — ${line.outcome==="Confirmed discrepancy"?"confirmed discrepancy":"possible discrepancy that needs your explanation"}. Billed ${line.quantity} × ${formatINR(line.unitRate)} = ${formatINR(line.amount)}.${reason?` ${reason}`:""}${line.amountAtIssue!==undefined?` Amount questioned: ${formatINR(line.amountAtIssue)}.`:""}`;
      }),
    ].join("\n") || "- (select the items you want reviewed)";
    const total=[...findings.filter((finding)=>findingIds.includes(finding.id)).map((finding)=>finding.amountAtIssue??0),...reviewedLines.filter((line)=>lineIds.includes(line.lineId)).map((line)=>line.amountAtIssue??0)].reduce((sum,value)=>sum+value,0);
    if(chosen===INSURER_GRIEVANCE_ACTION) return grievanceLetter(refs);
    if(chosen===INSURER_DEDUCTION_REASONS_ACTION) return deductionReasonsLetter();
    const ask = chosen==="Request bill correction" ? "I request that you review the items below and issue a corrected itemized bill where the records show an error."
      : chosen==="Request reconsideration of selected charges" ? "I request that you reconsider the items below in light of the supporting records."
      : chosen==="Request discount or payment arrangement" ? "I am asking, as a courtesy and not as a matter of entitlement, whether a discount or a payment arrangement can be considered for the balance. Separately, please review the items below."
      : "I request an itemized explanation of the items below and the records that support them.";
    return `Dear ${item.hospital},\n\nI am writing about my hospital bill (MedAudit case reference ${item.id}; please add the hospital invoice number here). ${ask}\n\n${refs}\n${total>0?`\nTotal amount questioned: ${formatINR(total)}.\n`:""}\nThis is a patient-generated request. It is not a determination of liability or a guaranteed entitlement.\n\nRegards,\n${item.patient}`;
  };
  // Insurer grievance (PRD FR-023): only facts already recorded on the case; blanks are left for the patient to fill in.
  const grievanceLetter = (refs:string) => {
    if(!item) return "";
    const terms=item.policyTerms; const t=item.claimTimeline; const ins=item.insurance;
    const blank=(value:string|undefined,label:string)=>value?.trim()||`[${label}]`;
    const chronology=[
      item.admissionDate?`- Admitted to ${item.hospital} on ${item.admissionDate}${item.dischargeDate?`, discharged on ${item.dischargeDate}`:""} (${item.treatment}).`:`- Treatment at ${item.hospital} (${item.treatment}).`,
      ins?`- Amount claimed ${formatINR(ins.amountClaimed)}; approved ${formatINR(ins.amountApproved)}; settled ${formatINR(ins.amountSettled)}.`:"",
      t?.claimDecisionAt?`- Your decision on the claim was received on ${t.claimDecisionAt}.`:"",
      terms?.denial?`- Reason stated in your decision: "${terms.denial.statedReason}"${terms.denial.mappedClause?` (citing clause ${terms.denial.mappedClause}${terms.denial.page?`, page ${terms.denial.page}`:""})`:""}.`:"",
    ].filter(Boolean).join("\n");
    const disputed=ins&&ins.amountClaimed>ins.amountSettled?formatINR(ins.amountClaimed-ins.amountSettled):"[amount in dispute]";
    const evidence=documents.map((document)=>`- ${document.name}${document.evidenceType?` (${document.evidenceType})`:""}`).join("\n")||"- [list the documents you are attaching]";
    return `To: The Grievance Redressal Officer, ${blank(terms?.terms.insurer?.value,"insurer name")}\n\nSubject: Grievance about claim ${blank(terms?.claimNumber,"claim number")} under policy ${blank(terms?.terms.product?.value,"policy number / product")}\n\nDear Sir or Madam,\n\nI am writing to register a grievance about the decision on the claim above (MedAudit case reference ${item.id}).\n\nChronology\n${chronology}\n\nWhat I dispute\nThe amount in dispute is ${disputed}. I ask you to review the following points against the policy terms and the attached records:\n${refs}\n${terms?.denial?.evidenceNeeded?`\nI am also providing: ${terms.denial.evidenceNeeded}\n`:""}\nRemedy requested\nPlease reconsider the claim and settle the amount payable under the policy, or give me a written explanation citing the specific policy clause and page for each amount not paid.\n\nDocuments attached\n${evidence}\n\nPlease acknowledge this grievance and send your written reply. This letter does not waive any of my rights, including escalation to IRDAI's grievance system or the Insurance Ombudsman.\n\nRegards,\n${item.patient}\n[your email address]`;
  };
  // Journey B: a neutral request for the reason, clause and page behind every deduction, before disputing anything.
  const deductionReasonsLetter = () => {
    if(!item) return "";
    const terms=item.policyTerms; const ins=item.insurance;
    const blank=(value:string|undefined,label:string)=>value?.trim()||`[${label}]`;
    const rows=(ins?.deductions??[]).map((d,index)=>`${index+1}. ${d.reason} — ${formatINR(d.amount)}${d.reference?` (${d.reference})`:""}`).join("\n")
      ||(ins?`1. Difference between the amount claimed (${formatINR(ins.amountClaimed)}) and the amount settled (${formatINR(ins.amountSettled)}): ${formatINR(Math.max(0,ins.amountClaimed-ins.amountSettled))}`:"1. [each deduction and its amount, as shown on the settlement letter]");
    return `To: ${blank(terms?.terms.insurer?.value,"insurer / TPA name")} — Claims department\n\nSubject: Request for the reasons for deductions — claim ${blank(terms?.claimNumber,"claim number")}, policy ${blank(terms?.terms.product?.value,"policy number")}\n\nDear Sir or Madam,\n\nThank you for processing the above claim for treatment at ${item.hospital} (${item.treatment}${item.admissionDate?`, admitted ${item.admissionDate}`:""}). The settlement shows the following amounts as not paid:\n\n${rows}\n\nFor each item above, please tell me in writing:\n(a) the reason it was not paid;\n(b) the policy clause, with its page number, or the hospital tariff / package term relied on; and\n(c) any document that would allow it to be reconsidered.\n\nPlease also send a copy of the final bill and the deduction sheet as received by you, if they differ from mine.\n\nThis is a request for information. It does not accept the deductions and does not waive any of my rights, including a grievance to you or escalation to IRDAI or the Insurance Ombudsman.\n\nRegards,\n${item.patient}\n[your email address / phone]`;
  };
  const shownText = edited ? text : letterFor(action, selectedFindings, selectedLines);
  const toggleFinding=(id:string,on:boolean)=>setSelectedFindings(on?[...new Set([...selectedFindings,id])]:selectedFindings.filter((entry)=>entry!==id));
  const toggleLine=(id:string,on:boolean)=>setSelectedLines((current)=>on?[...new Set([...current,id])]:current.filter((entry)=>entry!==id));
  if(!item) return <div className="surface p-8"><h1 className="font-serif text-2xl text-[#164d40]">Case not found</h1></div>;
  if(!item.reportApproved) return <div className="surface p-8"><h1 className="font-serif text-2xl text-[#164d40]">Report not ready</h1><p className="mt-2 text-sm text-[#65756f]">Resolution drafts become available after an analyst has approved and published the report.</p><a href={`/cases/${item.id}`} className="mt-4 inline-block text-sm font-semibold text-[#1e7a5f]">Back to case</a></div>;

  return (
    <div className="mx-auto max-w-5xl">
      <header><p className="text-xs text-[#718079]">{item.id}</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Resolution and letter preparation</h1></header><NextStepPanel caseId={item.id} role="patient" compact currentPath={`/cases/${item.id}/resolution`}/>
      <section className="surface mt-6 p-6"><h2 className="font-semibold">1. Select an action</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">{actions.map((option)=><button key={option} onClick={()=>setAction(option)} disabled={locked} aria-pressed={action===option} className={`rounded-xl border p-4 text-left text-sm ${action===option?"border-[#1e7a5f] bg-[#f0f8f4]":"border-[#dce7e1]"}`}>{option}</button>)}</div><button onClick={async ()=>{if(action==="No action"&&!window.confirm("Choosing “No action” closes this case permanently. Close it?"))return;const result=await selectPatientAction(item.id,action);if(result.ok){toast.success(result.message);if(action==="No action")router.push(`/cases/${item.id}`);}else toast.error(result.message);}} className="mt-4 h-10 rounded-xl border border-[#1e7a5f] px-4 text-sm font-semibold text-[#1e7a5f]" disabled={locked}>Save selected action</button>{locked?<p className="mt-2 text-sm text-[#65756f]" role="status">This case is “{item.status}”, so the action can no longer be changed here.</p>:null}</section>
      <section className="surface mt-6 p-6"><div className="flex items-center justify-between"><h2 className="font-semibold">2. Draft for external use</h2><span className="rounded-full bg-[#fff4d8] px-3 py-1 text-xs font-semibold text-[#80611f]">Draft until approved</span></div><div className="mt-4 grid gap-5 lg:grid-cols-[1fr_260px]"><textarea value={shownText} onChange={(event)=>{setText(event.target.value);setEdited(true);}} disabled={locked} aria-label="Draft letter" className="min-h-[360px] rounded-xl border border-[#dce7e1] p-4 text-sm leading-7 outline-none focus:border-[#1e7a5f]"/><aside className="rounded-xl bg-[#f8fbf9] p-4"><p className="text-xs font-semibold uppercase tracking-wide text-[#718079]">Include findings</p><p className="mt-1 text-xs text-[#718079]">Choose only findings you want to ask the hospital to review.</p><div className="mt-3 space-y-3">{findings.length?findings.map((finding)=><label key={finding.id} className="flex gap-2 text-sm"><input type="checkbox" checked={selectedFindings.includes(finding.id)} onChange={(event)=>toggleFinding(finding.id,event.target.checked)}/><span>{finding.title}</span></label>):(reviewedLines.length?null:<p className="text-xs text-[#718079]">The report has no confirmed or possible discrepancies to raise.</p>)}</div>{reviewedLines.length?<div className="mt-3 space-y-2"><p className="text-xs font-semibold text-[#718079]">Other reviewed bill lines</p>{reviewedLines.map((line)=><label key={line.lineId} className="flex items-start gap-2 text-sm"><input type="checkbox" checked={selectedLines.includes(line.lineId)} onChange={(event)=>toggleLine(line.lineId,event.target.checked)} disabled={locked}/><span>{line.description} <span className="text-xs text-[#718079]">({line.outcome})</span></span></label>)}</div>:null}</aside></div>{item.letterApproved&&<div className="mt-4 rounded-xl bg-[#edf7f2] p-4 text-sm text-[#164d40]"><b>Letter approved.</b> The approved text is saved, but MedAudit has not sent it. Use the submission page to record a submission you send yourself.</div>}<div className="mt-5 flex flex-wrap justify-end gap-3"><button disabled={action==="No action"||locked} onClick={async ()=>{if(!item.selectedAction||item.selectedAction!==action){const selected=await selectPatientAction(item.id,action);if(!selected.ok){toast.error(selected.message);return;}}const result=await saveDraftLetter(item.id,shownText,selectedFindings,selectedLines);if(result.ok)toast.success(result.message);else toast.error(result.message);}} className="h-11 rounded-xl border border-[#dce7e1] px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50">Save draft</button><button disabled={action==="No action"||locked||!shownText.trim()} onClick={async ()=>{if(!item.selectedAction||item.selectedAction!==action){const selected=await selectPatientAction(item.id,action);if(!selected.ok){toast.error(selected.message);return;}}const saved=await saveDraftLetter(item.id,shownText,selectedFindings,selectedLines);if(!saved.ok){toast.error(saved.message);return;}const approved=await approveDraftLetter(item.id);if(approved.ok)toast.success(approved.message);else toast.error(approved.message);}} className="h-11 rounded-xl bg-[#1e7a5f] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">Approve final letter</button></div></section>
    </div>
  );
}
