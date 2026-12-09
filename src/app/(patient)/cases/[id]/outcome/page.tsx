"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { CASE_OUTCOME_OPTIONS, formatINR, recordCaseOutcome, useCase } from "@/lib/services";
import { NextStepPanel } from "@/components/NextStep";

export default function OutcomePage() {
  const { id }=useParams<{id:string}>();
  const item=useCase(id);
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [value,setValue]=useState<(typeof CASE_OUTCOME_OPTIONS)[number]>(CASE_OUTCOME_OPTIONS[0]);
  const [finalAmount,setFinalAmount]=useState("");
  const [note,setNote]=useState("");
  const [evidence,setEvidence]=useState<File | undefined>(undefined);
  const patient=item?.patient??"Patient";
  if(!item)return <div className="surface p-8"><h1 className="font-serif text-2xl text-[#164d40]">Case not found</h1></div>;

  async function submit() {
    if(busy)return;
    setBusy(true);
    const result=await recordCaseOutcome({
      caseId:id,value,finalAmount:finalAmount.trim()?Number(finalAmount):undefined,note,actor:patient,
      evidence:evidence?{name:evidence.name,mimeType:evidence.type,sizeBytes:evidence.size}:undefined,
    });
    setBusy(false);
    if(result.ok){toast.success(result.message);router.push(`/cases/${id}`);}
    else toast.error(result.message);
  }

  return <div className="mx-auto max-w-3xl"><header><p className="text-xs text-[#718079]">{item.id}</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Record final outcome</h1><p className="mt-2 text-sm text-[#65756f]">Record what happened after the audit. An optional file is represented by metadata only; it is not reviewed or verified by MedAudit.</p></header><NextStepPanel caseId={item.id} role="patient" compact currentPath={`/cases/${item.id}/outcome`}/>
    <section className="surface mt-6 space-y-5 p-6"><label className="block text-sm font-semibold">Outcome<select value={value} onChange={(event)=>{const selected=CASE_OUTCOME_OPTIONS.find((outcome)=>outcome===event.target.value);if(selected)setValue(selected);}} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] bg-white px-3 font-normal">{CASE_OUTCOME_OPTIONS.map((outcome)=><option key={outcome}>{outcome}</option>)}</select></label>
      <label className="block text-sm font-semibold">Final amount you were asked to pay (required for a corrected bill)<input type="number" min="0" step="0.01" value={finalAmount} onChange={(event)=>setFinalAmount(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label>
      <label className="block text-sm font-semibold">Notes<textarea value={note} onChange={(event)=>setNote(event.target.value)} rows={4} className="mt-2 w-full rounded-xl border border-[#dce7e1] p-3 font-normal"/></label>
      <label className="block rounded-xl border-2 border-dashed border-[#b7cec3] p-6 text-center text-sm font-semibold">Optional supporting document (metadata only)<input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event)=>setEvidence(event.target.files?.[0])} className="mt-3 block w-full text-xs"/></label>
      {evidence?<p className="text-xs text-[#718079]">Selected: {evidence.name} · {(evidence.size/1024/1024).toFixed(2)} MB · metadata only</p>:null}
      <div className="flex justify-end"><button onClick={submit} disabled={busy} className="h-11 rounded-xl bg-[#1e7a5f] px-5 text-sm font-semibold text-white disabled:opacity-60">{busy?"Saving…":"Save outcome"}</button></div>
    </section>
    {item.outcome?<section className="surface mt-5 p-6"><h2 className="font-semibold text-[#164d40]">Recorded outcome</h2><p className="mt-3 text-sm font-medium">{item.outcome.value}</p>{item.outcome.finalAmount!==undefined?<p className="mt-1 text-sm text-[#65756f]">User-reported final amount: {formatINR(item.outcome.finalAmount)}</p>:null}<p className="mt-2 text-sm text-[#65756f]">{item.outcome.note}</p><p className="mt-2 text-xs text-[#718079]">Evidence: {item.outcome.evidence} · not independently verified.</p></section>:null}
    <Link href={`/cases/${item.id}`} className="mt-4 inline-block text-sm font-semibold text-[#1e7a5f]">Back to case</Link>
  </div>;
}
