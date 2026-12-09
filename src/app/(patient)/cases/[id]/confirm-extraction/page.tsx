"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, FileText } from "lucide-react";
import { toast } from "sonner";
import { useCase, useLineItems, confirmLine, markLineUnknown, confirmExtraction, formatINR } from "@/lib/services";
import { NextStepPanel } from "@/components/NextStep";

export default function ConfirmExtractionPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const item = useCase(id);
  const rows = useLineItems(id);
  const [quantities,setQuantities] = useState<Record<string,string>>({});
  const [busy,setBusy] = useState(false);
  if(!item) return <div className="surface p-8"><h1 className="font-serif text-2xl text-[#164d40]">Case not found</h1><Link href="/cases" className="mt-4 inline-block text-sm font-semibold text-[#1e7a5f]">Back to cases</Link></div>;
  if(item.status !== "Needs User Confirmation") return <div className="surface p-8"><h1 className="font-serif text-2xl text-[#164d40]">Extraction already reviewed</h1><p className="mt-2 text-sm text-[#65756f]">This case is currently “{item.status}”. No further patient confirmation is needed.</p><Link href={`/cases/${item.id}`} className="mt-4 inline-block rounded-lg bg-[#1e7a5f] px-4 py-2 text-sm font-semibold text-white">View case</Link></div>;
  const caseItem=item;
  const pending = rows.filter((row)=>row.status==="Needs confirmation");
  const ready = rows.length>0 && pending.length===0;
  async function confirmRow(rowId:string) {
    const row=rows.find((entry)=>entry.id===rowId);
    if(!row)return;
    const raw=quantities[rowId] ?? String(row.quantity);
    if(!raw.trim()){toast.error("Enter a quantity or mark this row unknown");return;}
    const quantity=Number(raw);
    if(!Number.isFinite(quantity)||quantity<0){toast.error("Enter a valid non-negative quantity");return;}
    const result=await confirmLine(caseItem.id,rowId,quantity);
    if(result.ok) toast.success(result.message); else toast.error(result.message);
  }
  async function unknownRow(rowId:string) {
    const result=await markLineUnknown(caseItem.id,rowId);
    if(result.ok) toast.success(result.message); else toast.error(result.message);
  }
  async function confirm() {
    if(busy)return;
    setBusy(true);
    const result=await confirmExtraction(caseItem.id);
    if(!result.ok){setBusy(false);toast.error(result.message);return;}
    toast.success("Thank you. Your confirmed bill lines are now with our review team.");
    router.push(`/cases/${caseItem.id}`);
  }
  return <div className="mx-auto max-w-[1440px]"><header className="border-b border-[#e8efeb] pb-5"><p className="text-xs text-[#718079]">{item.id}</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Confirm extracted information</h1></header><NextStepPanel caseId={item.id} role="patient" compact currentPath={`/cases/${item.id}/confirm-extraction`}/>{rows.some((row)=>row.demoGenerated)&&<div className="mt-5 rounded-xl border border-[#e9d4a7] bg-[#fffaf0] p-4 text-sm text-[#80611f]"><b>Simulated demo extraction.</b> These example rows were generated from the bill total so you can test the frontend workflow. The uploaded document was not read or OCR-processed. Do not treat these values as your actual bill data.</div>}<div className="mt-6 grid gap-6 xl:grid-cols-[280px_1fr]"><aside className="surface h-fit p-4"><h2 className="flex items-center gap-2 font-semibold"><FileText size={18}/>Extraction status</h2><div className="mt-4 rounded-xl bg-[#f8fbf9] p-4 text-xs leading-6 text-[#65756f]">{pending.length?<><p className="mb-3 font-semibold text-[#80611f]">{`${pending.length} line${pending.length===1?"":"s"} to check`}</p>{pending.map((row)=><div key={row.id} className="mb-3 border-b border-[#e8efeb] pb-2 last:border-0"><p className="text-[#26352f]">{row.description}</p><p>{`${row.demoGenerated?"Example row · no source page":row.sourcePage?`Page ${row.sourcePage}`:"Page not found"} · confidence ${row.confidence}%`}</p></div>)}</>:<p className="font-semibold text-[#1e7a5f]">{`${rows.length} line${rows.length===1?"":"s"} read · nothing unclear left to check.`}</p>}</div></aside><section className="surface overflow-hidden"><div className="border-b border-[#e8efeb] p-5"><h2 className="font-semibold">Extracted bill lines</h2><p className="mt-1 text-xs text-[#718079]">{rows.some((row)=>row.demoGenerated)?"Synthetic example values — not OCR output":"Original OCR values are preserved"}</p></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-[#fafcfb] text-xs text-[#718079]"><tr><th className="px-4 py-3">Description</th><th className="px-4 py-3">Qty</th><th className="px-4 py-3">Unit</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Action</th></tr></thead><tbody>{rows.map((row)=><tr key={row.id} className={`border-t border-[#edf2f0] ${row.status==="Needs confirmation"?"bg-[#fffaf0]":""}`}><td className="px-4 py-4 font-medium">{row.description}<p className="mt-1 text-xs text-[#718079]">{row.demoGenerated?"Synthetic example — not extracted from the uploaded file":`Original OCR: ${row.ocrValue??row.quantity}`}</p></td><td className="px-4 py-4"><input aria-label={`Quantity for ${row.description}`} className="w-20 rounded-lg border border-[#dce7e1] px-2 py-2" type="number" min="0" step="any" value={quantities[row.id] ?? String(row.quantity)} disabled={row.status!=="Needs confirmation"} onChange={(event)=>setQuantities((state)=>({...state,[row.id]:event.target.value}))}/></td><td className="px-4 py-4">{formatINR(row.unit)}</td><td className="px-4 py-4"><b>{formatINR(row.total)}</b><p className="mt-1 text-[11px] text-[#718079]">Bill amount</p><p className="mt-1 text-xs text-[#65756f]">Recalculated: {formatINR((Number(quantities[row.id] ?? row.quantity)||0)*row.unit+(row.taxAmount??0)-(row.discountAmount??0))}</p></td><td className="px-4 py-4">{row.status==="Verified"?<span className="flex items-center gap-1 text-xs text-[#1e7a5f]"><CheckCircle2 size={14}/>Confirmed</span>:row.status==="Unknown"?<span className="text-xs text-[#80611f]">Marked unknown</span>:<div className="flex gap-2"><button onClick={()=>confirmRow(row.id)} className="rounded-lg border border-[#1e7a5f] px-3 py-1.5 text-xs font-semibold text-[#1e7a5f]">Confirm</button><button onClick={()=>unknownRow(row.id)} className="rounded-lg border border-[#80611f] px-3 py-1.5 text-xs font-semibold text-[#80611f]">Mark unknown</button></div>}</td></tr>)}</tbody></table></div><div className="m-5 flex items-start gap-3 rounded-xl bg-[#fff4d8] p-4 text-sm"><AlertTriangle className="shrink-0 text-[#80611f]" size={18}/><p className="text-[#65756f]">{pending.length?<><b className="text-[#80611f]">Lines to check</b><br/>{`${pending.length} line${pending.length===1?"":"s"} could not be read clearly. Confirm or correct the quantity, or mark the line unknown for an analyst to check.`}</>:<><b className="text-[#80611f]">Before you confirm</b><br/>Compare each line with your paper bill. After you confirm, the lines go to our review team.</>}</p></div><div className="flex justify-end border-t border-[#e8efeb] p-5"><button onClick={confirm} disabled={!ready||busy} className="h-11 rounded-xl bg-[#1e7a5f] px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy?"Sending… this can take a minute":"Confirm and send for review"}</button></div></section></div></div>;
}
