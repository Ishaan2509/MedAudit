"use client";
import { API_MODE, uploadDocumentFile } from "@/lib/remote";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { compareBillVersions } from "@/lib/audit";
import {
  createBillVersion, createEvidenceDocument, formatINR, recordExternalResponse,
  saveBillVersionLines, useBillVersions, useCase, useDocuments,
} from "@/lib/services";
import type { BillVersion } from "@/lib/services";

const versionKinds:BillVersion["kind"][]=["revised","credit note","reversal","refund","claim resubmission"];

export default function VersionsPage() {
  const { id } = useParams<{ id:string }>();
  const item=useCase(id);
  const versions=useBillVersions(id);
  const documents=useDocuments(id);
  const [kind,setKind]=useState<BillVersion["kind"]>("revised");
  if(!item)return <div className="surface p-8"><h1 className="font-serif text-2xl text-[#164d40]">Case not found</h1></div>;
  const ordered=[...versions].sort((a,b)=>a.version-b.version);
  const latest=ordered[ordered.length-1];
  const prior=ordered[ordered.length-2];
  const comparison=latest&&prior&&latest.extractionStatus==="complete"&&prior.extractionStatus==="complete"?compareBillVersions(prior,latest):undefined;

  return <div className="mx-auto max-w-5xl">
    <header><p className="text-xs text-[#718079]">{item.id}</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Document versions</h1></header>
    <section className="surface mt-6 p-6"><h2 className="font-semibold">Record a revised bill or response document</h2><p className="mt-2 text-sm text-[#65756f]">{API_MODE?"The file is stored securely. It is not read automatically, so line-by-line changes are not inferred from it; the review team compares versions.":"In this local preview only the file details are recorded; the file is not uploaded, kept, previewed or read. Line-by-line changes are not inferred from a filename."}</p>
      <form className="mt-4 grid gap-3 md:grid-cols-3" onSubmit={async (event)=>{event.preventDefault();const form=event.currentTarget;const data=new FormData(form);const file=data.get("versionFile");if(!(file instanceof File)){toast.error("Choose a document first");return;}const documentResult=await createEvidenceDocument({caseId:item.id,name:file.name,evidenceType:kind==="revised"?"Revised itemized bill":kind,mimeType:file.type,sizeBytes:file.size,actor:item.patient});if(!documentResult.ok||!documentResult.documentId){toast.error(documentResult.message);return;}if(API_MODE){const sent=await uploadDocumentFile(documentResult.documentId,file);if(!sent.ok){toast.error(sent.message??"The file could not be uploaded");return;}}const versionResult=await createBillVersion({caseId:item.id,documentId:documentResult.documentId,kind,actor:item.patient,reason:String(data.get("reason")??"")});if(!versionResult.ok){toast.error(versionResult.message);return;}const responseResult=await recordExternalResponse(item.id,`Patient recorded a ${kind} document.`,documentResult.documentId,item.patient);if(!responseResult.ok){toast.error(responseResult.message);return;}form.reset();setKind("revised");toast.success(versionResult.message);}}>
        <select value={kind} onChange={(event)=>setKind(event.target.value as BillVersion["kind"])} className="h-10 rounded-lg border border-[#dce7e1] bg-white px-3 text-sm">{versionKinds.map((value)=><option key={value}>{value}</option>)}</select><input name="versionFile" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required className="rounded-lg border border-[#dce7e1] p-2 text-sm"/><input name="reason" placeholder="Reason / response reference (optional)" className="h-10 rounded-lg border border-[#dce7e1] px-3 text-sm"/><button className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#1e7a5f] px-4 text-sm font-semibold text-white md:col-span-3"><Upload size={16}/>Record document metadata</button>
      </form>
    </section>

    <section className="surface mt-6 p-5"><h2 className="font-semibold">Bill-version history</h2>{ordered.length?<div className="mt-4 space-y-3">{ordered.map((version)=><article key={version.id} className="rounded-xl border border-[#e8efeb] p-4"><div className="flex flex-wrap justify-between gap-2"><b>Version {version.version} · {version.kind}</b><span className="text-xs text-[#718079]">{version.extractionStatus==="complete"?"Line extraction complete":"Line extraction pending"}</span></div><p className="mt-1 text-xs text-[#718079]">{documents.find((document)=>document.id===version.documentId)?.name??version.documentId} · {version.createdAt} · {version.createdBy}</p>{version.reason?<p className="mt-2 text-sm text-[#65756f]">{version.reason}</p>:null}{version.lines.length?<div className="mt-3 space-y-1 text-sm">{version.lines.map((line)=><p key={line.lineId}>{line.description} · qty {line.quantity} · {formatINR(line.amount)}{line.sourceReference?` · ${line.sourceReference}`:""}</p>)}</div>:<><p className="mt-3 text-sm text-[#65756f]">No line values were extracted from this document.</p><VersionLinesForm version={version} previous={ordered.find((entry)=>entry.version<version.version&&entry.extractionStatus==="complete"&&entry.version===version.version-1)} actor={item.patient}/></>}</article>)}</div>:<p className="mt-4 text-sm text-[#65756f]">No bill-version record exists yet for this case.</p>}</section>

    <section className="surface mt-6 p-5"><h2 className="font-semibold">Version comparison</h2>{comparison?<div className="mt-4 space-y-2">{comparison.changes.map((change)=><div key={change.lineId} className="flex flex-wrap justify-between gap-2 border-t border-[#edf2f0] py-3 text-sm"><span>{change.description} · {change.changeType}{change.changedFields.length?` (${change.changedFields.join(", ")})`:""}</span><span>{change.previousAmount===undefined?"New":formatINR(change.previousAmount)} → {formatINR(change.currentAmount)}</span></div>)}<p className="mt-3 text-sm font-semibold">Total: {formatINR(comparison.previousTotal)} → {formatINR(comparison.currentTotal)}</p>{comparison.unresolvedMappings.length?<p className="mt-2 text-xs text-[#80611f]">Unresolved line mappings: {comparison.unresolvedMappings.join(", ")}</p>:null}</div>:<p className="mt-3 text-sm text-[#65756f]">Comparison is unavailable until both versions have their lines recorded. Enter the lines of the new version above (they are typed by you, not read from the file). No revised values or savings are assumed.</p>}</section>
    <Link href={`/cases/${item.id}`} className="mt-5 inline-block text-sm font-semibold text-[#1e7a5f]">Back to case</Link>
  </div>;
}


type Row = { key: number; lineId?: string; description: string; quantity: string; unitRate: string; amount: string };

function VersionLinesForm({ version, previous, actor }: { version: BillVersion; previous?: BillVersion; actor: string }) {
  const [rows, setRows] = useState<Row[]>(() => (previous?.lines ?? []).map((line, index) => ({ key: index, lineId: line.lineId, description: line.description, quantity: String(line.quantity), unitRate: String(line.unitRate), amount: String(line.amount) })));
  const [nextKey, setNextKey] = useState(1000);
  if (version.extractionStatus === "complete") return null;
  const set = (key: number, field: keyof Row, value: string) => setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
  const submit = async () => {
    const parsed = rows.map((row) => ({ lineId: row.lineId, description: row.description, quantity: row.quantity.trim() === "" ? NaN : Number(row.quantity), unitRate: row.unitRate.trim() === "" ? NaN : Number(row.unitRate), amount: row.amount.trim() === "" ? NaN : Number(row.amount) }));
    const result = await saveBillVersionLines({ versionId: version.id, actor, lines: parsed });
    if (result.ok) toast.success(result.message); else toast.error(result.message);
  };
  const input = "h-9 min-w-0 rounded-lg border border-[#dce7e1] px-2 text-sm";
  return <div className="mt-3 rounded-xl bg-[#f8fbf9] p-3">
    <p className="text-sm font-semibold">Enter this version&apos;s lines</p>
    <p className="mt-1 text-xs text-[#65756f]">{previous ? "Rows start from the previous version so you only change what differs. Remove lines that are gone and add new ones." : "There is no earlier version with recorded lines to start from."}</p>
    <div className="mt-3 space-y-2">{rows.map((row) => <div key={row.key} className="grid grid-cols-[1fr_70px_90px_100px_auto] items-center gap-2">
      <input aria-label="Description" className={input} value={row.description} onChange={(event) => set(row.key, "description", event.target.value)} placeholder="Description" />
      <input aria-label="Quantity" className={input} type="number" min="0" step="any" value={row.quantity} onChange={(event) => set(row.key, "quantity", event.target.value)} placeholder="Qty" />
      <input aria-label="Unit rate" className={input} type="number" min="0" step="0.01" value={row.unitRate} onChange={(event) => set(row.key, "unitRate", event.target.value)} placeholder="Rate" />
      <input aria-label="Amount" className={input} type="number" min="0" step="0.01" value={row.amount} onChange={(event) => set(row.key, "amount", event.target.value)} placeholder="Amount" />
      <button type="button" className="text-xs font-semibold text-[#b56555]" onClick={() => setRows((current) => current.filter((entry) => entry.key !== row.key))}>Remove</button>
    </div>)}</div>
    <div className="mt-3 flex gap-3"><button type="button" className="rounded-lg border border-[#1e7a5f] px-3 py-1.5 text-sm font-semibold text-[#1e7a5f]" onClick={() => { setRows((current) => [...current, { key: nextKey, description: "", quantity: "1", unitRate: "", amount: "" }]); setNextKey((key) => key + 1); }}>Add a new line</button><button type="button" className="rounded-lg bg-[#1e7a5f] px-3 py-1.5 text-sm font-semibold text-white" onClick={submit}>Save lines</button></div>
  </div>;
}
