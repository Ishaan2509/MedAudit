"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { escalateFinding, useSession } from "@/lib/services";
import {
  createEvidenceRequest, formatINR, updateFindingDecision, useDocuments,
  useEvidenceLinks, useFindings, useLineItems,
} from "@/lib/services";

export default function FindingDetailPage() {
  const findingSession=useSession();
  const findingActor=findingSession?.name??"Analyst";
  const { id }=useParams<{id:string}>();
  const finding=useFindings().find((entry)=>entry.id===id);
  const documents=useDocuments(finding?.caseId);
  const evidenceLinks=useEvidenceLinks(finding?.caseId,finding?.lineId);
  const line=useLineItems(finding?.caseId).find((entry)=>entry.id===finding?.lineId);
  const [rationale,setRationale]=useState("");
  const [evidenceType,setEvidenceType]=useState("");
  const [team,setTeam]=useState("Medical specialist review");
  const findingId=finding?.id;
  const findingCaseId=finding?.caseId;
  const findingLineId=finding?.lineId;
  if(!finding)return <div className="surface p-8"><h1 className="font-serif text-2xl text-[#164d40]">Finding not found</h1><Link href="/admin/cases" className="mt-4 inline-block text-sm font-semibold text-[#1e7a5f]">Back to cases</Link></div>;

  async function decide(decision:"Approved"|"Amended"|"Rejected"|"Needs More Evidence"|"Escalated") {
    if(!findingId||!findingCaseId){toast.error("Finding is no longer available");return;}
    if(!rationale.trim()){toast.error("A decision rationale is required");return;}
    if(decision==="Needs More Evidence"){
      if(!findingLineId){toast.error("Link this finding to a bill line before requesting evidence");return;}
      const request=await createEvidenceRequest({caseId:findingCaseId,lineId:findingLineId,evidenceType,reason:rationale,actor:findingActor});
      if(!request.ok){toast.error(request.message);return;}
    }
    const result=await updateFindingDecision(findingId,decision,rationale,findingActor);
    if(result.ok)toast.success(result.message);
    else toast.error(result.message);
  }

  return <div className="mx-auto max-w-5xl">
    <header><p className="text-xs text-[#718079]">{finding.caseId} · {finding.id}</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">{finding.title}</h1></header>
    <section className="surface mt-6 p-6"><div className="grid gap-5 sm:grid-cols-4">{[["Classification",finding.category],["Severity",finding.severity],["Confidence",finding.confidence],["Amount at issue",finding.amountAtIssue===undefined?"Not quantified":formatINR(finding.amountAtIssue)]].map(([key,value])=><div key={key}><p className="text-xs text-[#718079]">{key}</p><p className="mt-1 font-semibold">{value}</p></div>)}</div>{line?<p className="mt-4 rounded-lg bg-[#f8fbf9] p-3 text-sm">Linked bill line: <b>{line.description}</b> · billed amount {formatINR(line.total)} · automated outcome {line.auditOutcome??"not audited"}</p>:<p className="mt-4 rounded-lg bg-[#fffaf0] p-3 text-sm text-[#80611f]">No bill line is linked. Amount at issue is not quantified.</p>}<p className="mt-4 rounded-xl bg-[#f8fbf9] p-4 text-sm leading-7 text-[#65756f]">{finding.explanation}</p><div className="mt-5 rounded-xl border border-[#e8efeb] p-4"><p className="text-xs font-semibold text-[#718079]">Source evidence linked to line</p><div className="mt-2 space-y-2">{evidenceLinks.length?evidenceLinks.map((link)=><p key={link.id} className="text-sm">{link.relationship} · {documents.find((document)=>document.id===link.documentId)?.name??"Source document"}{link.pageNumber?` · page ${link.pageNumber}`:""}{link.recordReference?` · ${link.recordReference}`:""} · {link.reviewStatus}<span className="block text-xs text-[#65756f]">{link.matchReason}</span></p>):<p className="text-sm text-[#65756f]">No source records are linked to this line.</p>}</div></div></section>

    <section aria-label="What to do next" className="mt-6 rounded-2xl border border-[#cfe3d9] bg-[#f4faf7] p-5" data-testid="next-step">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#164d40]">What to do next</p>
      <p className="mt-2 text-base font-semibold text-[#164d40]" data-testid="next-step-headline">{["Needs review","Escalated"].includes(finding.status)?"This finding still needs your decision — it blocks report publication until you record one.":`A decision is recorded (“${finding.status}”). You can change it, or go back to the workbench to continue the case.`}</p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-[#3e4f48]">
        <li>Read the explanation and check the linked bill line and source records above. A missing record is an information gap, not proof that a service did not happen.</li>
        <li>Write a short rationale that cites the source (required for every decision).</li>
        <li><b>Approve</b> if the classification is right and evidence supports it · <b>Amend</b> if it is right in part · <b>Reject</b> if the evidence does not support it · <b>Request evidence</b> to ask the patient for a specific record (also fill “Evidence type to request”) · <b>Escalate</b> for medical, legal or insurance interpretation (choose the team).</li>
        <li>Return to the workbench to finish the remaining review steps.</li>
      </ol>
      <Link href={`/admin/cases/${finding.caseId}`} className="mt-4 inline-flex h-10 items-center rounded-xl border border-[#1e7a5f] px-4 text-sm font-semibold text-[#1e7a5f]">Back to the case workbench</Link>
    </section>

    <section className="surface mt-6 p-6"><label className="block text-sm font-semibold">Decision rationale<textarea value={rationale} onChange={(event)=>setRationale(event.target.value)} className="mt-2 h-28 w-full rounded-xl border border-[#dce7e1] p-3 font-normal"/></label><label className="mt-4 block text-sm font-semibold">Evidence type to request<input value={evidenceType} onChange={(event)=>setEvidenceType(event.target.value)} className="mt-2 h-10 w-full rounded-xl border border-[#dce7e1] px-3 font-normal" placeholder="e.g. itemized pharmacy issue record"/></label><p className="mt-2 text-xs text-[#718079]">Finding classification and line-level audit outcome are separate decisions. Approving this finding does not automatically quantify an amount or change the line outcome.</p><div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><button onClick={()=>decide("Approved")} className="h-11 rounded-xl bg-[#1e7a5f] text-sm font-semibold text-white">Approve classification</button><button onClick={()=>decide("Amended")} className="h-11 rounded-xl border border-[#1e7a5f] text-sm font-semibold text-[#1e7a5f]">Amend</button><button onClick={()=>decide("Rejected")} className="h-11 rounded-xl border border-[#b56555] text-sm font-semibold text-[#b56555]">Reject</button><button onClick={()=>decide("Needs More Evidence")} className="h-11 rounded-xl border border-[#80611f] text-sm font-semibold text-[#80611f]">Request evidence</button><button onClick={async ()=>{if(!rationale.trim()){toast.error("A rationale is required");return;}await escalateFinding(finding.id,"Specialist",rationale,team,findingActor);toast.success("Finding escalated");}} className="h-11 rounded-xl border border-[#718079] text-sm font-semibold">Escalate</button></div><label className="mt-5 block text-sm font-semibold">Escalation team<select value={team} onChange={(event)=>setTeam(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3"><option>Medical specialist review</option><option>Legal review</option><option>Insurance specialist review</option></select></label></section>

    <section className="surface mt-6 p-6"><h2 className="font-semibold">Decision history</h2><div className="mt-4 space-y-3">{finding.history.length?finding.history.map((event)=><div key={event.id} className="border-l-2 border-[#a7d7c5] pl-4"><p className="text-sm font-semibold">{event.title}</p><p className="mt-1 text-xs text-[#718079]">{event.actor} · {event.timestamp}</p><p className="mt-1 text-xs text-[#65756f]">{event.detail}</p></div>):<p className="text-sm text-[#718079]">No decisions recorded.</p>}</div></section>
  </div>;
}
