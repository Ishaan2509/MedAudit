"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { recordExternalSubmission, useCase } from "@/lib/services";
import { NextStepPanel } from "@/components/NextStep";

export default function SubmissionPage() {
  const { id }=useParams<{id:string}>();
  const item=useCase(id);
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [recipient,setRecipient]=useState("");
  const [organization,setOrganization]=useState("");
  const [channel,setChannel]=useState("Email");
  const [sentAt,setSentAt]=useState("");
  const [reference,setReference]=useState("");
  const [proof,setProof]=useState<File | undefined>(undefined);
  const patient=item?.patient??"Patient";
  if(!item)return <div className="surface p-8"><h1 className="font-serif text-2xl text-[#164d40]">Case not found</h1></div>;

  async function submit() {
    if(busy)return;
    setBusy(true);
    const result=await recordExternalSubmission({
      caseId:id,recipient,organization,channel,sentAt,reference,actor:patient,
      proof:proof?{name:proof.name,mimeType:proof.type,sizeBytes:proof.size}:undefined,
    });
    setBusy(false);
    if(result.ok){toast.success(result.message);router.push(`/cases/${id}`);}
    else toast.error(result.message);
  }

  return <div className="mx-auto max-w-3xl"><header><p className="text-xs text-[#718079]">{item.id}</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Record external submission</h1><p className="mt-2 text-sm text-[#65756f]">This records a patient-reported action only. MedAudit does not send the submission or verify delivery.</p></header><NextStepPanel caseId={item.id} role="patient" compact currentPath={`/cases/${item.id}/submission`}/>
    {!item.letterApproved?<div className="mt-5 rounded-xl border border-[#e9d4a7] bg-[#fffaf0] p-4 text-sm text-[#80611f]">Approve and save the draft letter before recording that you sent it. MedAudit does not send the letter.</div>:null}
    <section className="surface mt-6 p-6"><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">Recipient<input value={recipient} onChange={(event)=>setRecipient(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label><label className="text-sm font-semibold">Organization<input value={organization} onChange={(event)=>setOrganization(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label><label className="text-sm font-semibold">Submission channel<select value={channel} onChange={(event)=>setChannel(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] bg-white px-3 font-normal"><option>Email</option><option>Insurer portal</option><option>Hospital portal</option><option>Postal mail</option><option>In person</option><option>Other</option></select></label><label className="text-sm font-semibold">Date sent<input type="date" max={new Date().toISOString().slice(0,10)} value={sentAt} onChange={(event)=>setSentAt(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label><label className="text-sm font-semibold sm:col-span-2">Reference / grievance number<input value={reference} onChange={(event)=>setReference(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label></div>
      <label className="mt-5 block rounded-xl border-2 border-dashed border-[#b7cec3] p-6 text-center text-sm font-semibold">Optional proof metadata (file contents are not stored)<input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event)=>setProof(event.target.files?.[0])} className="mt-3 block w-full text-xs"/></label>
      {proof?<p className="mt-2 text-xs text-[#718079]">Selected: {proof.name} · {(proof.size/1024/1024).toFixed(2)} MB · metadata only</p>:null}
      <div className="mt-5 flex justify-end"><button onClick={submit} disabled={busy||!item.letterApproved||item.status!=="Action Selected"} className="h-11 rounded-xl bg-[#1e7a5f] px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy?"Saving…":"Save submission record"}</button></div>
    </section>
    {item.externalSubmission?<section className="surface mt-5 p-6"><h2 className="font-semibold text-[#164d40]">Recorded submission</h2><p className="mt-3 text-sm">{item.externalSubmission.organization} · {item.externalSubmission.channel} · {item.externalSubmission.sentAt}</p><p className="mt-1 text-sm text-[#65756f]">To {item.externalSubmission.recipient} · reference {item.externalSubmission.reference}</p><p className="mt-3 text-xs text-[#718079]">Patient-reported; delivery is not verified by MedAudit.</p></section>:null}
    <Link href={`/cases/${item.id}`} className="mt-4 inline-block text-sm font-semibold text-[#1e7a5f]">Back to case</Link>
  </div>;
}
