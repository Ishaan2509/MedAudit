"use client";
import { useState } from "react";
import { API_MODE, documentFileUrl } from "@/lib/remote";
import { Download, Eye, Upload, Search } from "lucide-react";
import Link from "next/link";
import { hasCaseAccess, useDocuments, useCases, useSession } from "@/lib/services";

export default function DocumentsPage() {
  const allDocuments=useDocuments();
  const session=useSession();
  const caseIds=new Set(useCases().filter((item)=>hasCaseAccess(item,session?.userId??"user-ananya")).map((item)=>item.id));
  const documents=allDocuments.filter((document)=>caseIds.has(document.caseId));
  const [query,setQuery]=useState("");
  const filtered=documents.filter(d=>`${d.name} ${d.type} ${d.caseId}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="mx-auto max-w-[1440px]"><header className="flex items-end justify-between"><div><p className="text-sm text-[#718079]">All uploaded files</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Documents</h1></div><Link href="/cases" className="flex h-11 items-center gap-2 rounded-xl bg-[#1e7a5f] px-4 text-sm font-semibold text-white"><Upload size={17}/>Add to a case</Link></header><div className="surface mt-6 overflow-hidden"><div className="flex border-b border-[#e8efeb] p-4"><label className="flex h-10 flex-1 items-center gap-2 rounded-xl border border-[#dce7e1] px-3"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} className="w-full outline-none text-sm" placeholder="Search documents"/></label></div><div className="divide-y divide-[#edf2f0]">{filtered.map(d=><div key={d.id} className="flex items-center gap-4 p-4"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf7f2] text-xs font-bold text-[#1e7a5f]">{(d.name.split(".").pop()??"file").toUpperCase().slice(0,4)}</div><div className="flex-1"><p className="text-sm font-semibold">{d.name}</p><p className="mt-1 text-xs text-[#718079]">{d.type} · {d.caseId} · {d.date} · {d.size}</p></div>{API_MODE&&d.storageStatus!=="metadata only"?<a href={documentFileUrl(d.id)} target="_blank" rel="noopener noreferrer" className="grid h-9 w-9 place-items-center rounded-lg border border-[#dce7e1]" aria-label="Open document"><Eye size={16}/></a>:<button disabled title={API_MODE?"File not received — upload it again from the case page":"This local preview stores file details only"} className="grid h-9 w-9 place-items-center rounded-lg border border-[#dce7e1]" aria-label="Preview not available"><Eye size={16}/></button>}{API_MODE&&d.storageStatus!=="metadata only"?<a href={documentFileUrl(d.id)+"?download=1"} download className="grid h-9 w-9 place-items-center rounded-lg border border-[#dce7e1]" aria-label="Download document"><Download size={16}/></a>:<button disabled title={API_MODE?"File not received — upload it again from the case page":"This local preview stores file details only"} className="grid h-9 w-9 place-items-center rounded-lg border border-[#dce7e1]" aria-label="Download not available"><Download size={16}/></button>}</div>)}</div></div></div>;
}
