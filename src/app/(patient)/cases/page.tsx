"use client";

import Link from "next/link";
import { Search, SlidersHorizontal, Plus } from "lucide-react";
import { useState } from "react";
import { hasCaseAccess, useCases, formatINR, useSession } from "@/lib/services";
import { StatusBadge } from "@/components/StatusBadge";
import { NextStepCell } from "@/components/NextStep";

export default function CasesPage() {
  const session=useSession();
  const cases=useCases().filter((item)=>hasCaseAccess(item,session?.userId??"user-ananya"));
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const filtered = cases.filter((item) => (status === "All" || item.status === status) && `${item.hospital} ${item.treatment} ${item.id}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="mx-auto max-w-[1440px]">
      <header className="flex items-end justify-between"><div><p className="text-sm text-[#718079]">Case management</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">My cases</h1></div><Link href="/new-audit" className="hidden h-11 items-center gap-2 rounded-xl bg-[#1e7a5f] px-4 text-sm font-semibold text-white sm:flex"><Plus size={17}/>New audit</Link></header>
      <div className="surface mt-6 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#e8efeb] p-4 sm:flex-row">
          <label className="flex h-10 flex-1 items-center gap-2 rounded-xl border border-[#dce7e1] bg-white px-3"><Search size={16} className="text-[#718079]"/><input value={query} onChange={(e)=>setQuery(e.target.value)} className="w-full outline-none text-sm" placeholder="Search hospital, treatment or case ID"/></label>
          <label className="flex h-10 items-center gap-2 rounded-xl border border-[#dce7e1] bg-white px-3"><SlidersHorizontal size={15}/><select value={status} onChange={(e)=>setStatus(e.target.value)} className="bg-transparent text-sm outline-none"><option>All</option>{Array.from(new Set(cases.map(c=>c.status))).map(s=><option key={s}>{s}</option>)}</select></label>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-[#fafcfb] text-xs text-[#718079]"><tr><th className="px-5 py-3">Case</th><th className="px-5 py-3">Hospital</th><th className="px-5 py-3">Bill amount</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">What to do next</th><th className="px-5 py-3">Updated</th></tr></thead><tbody>{filtered.map(item=><tr key={item.id} className="border-t border-[#edf2f0] hover:bg-[#f8fbf9]"><td className="px-5 py-4"><Link href={`/cases/${item.id}`} className="font-semibold text-[#1e7a5f]">{item.id}</Link><p className="mt-1 text-xs text-[#718079]">{item.treatment}</p></td><td className="px-5 py-4">{item.hospital}<p className="mt-1 text-xs text-[#718079]">{item.city}</p></td><td className="px-5 py-4 font-semibold">{formatINR(item.billAmount)}</td><td className="px-5 py-4"><StatusBadge status={item.status}/></td><td className="px-5 py-4"><NextStepCell caseId={item.id} role="patient"/></td><td className="px-5 py-4 text-[#718079]">{item.lastUpdated}</td></tr>)}</tbody></table></div>
        {filtered.length === 0 ? <div className="p-12 text-center"><p className="font-semibold">No matching cases</p><p className="mt-2 text-sm text-[#718079]">Try changing your search or status filter.</p></div> : null}
      </div>
    </div>
  );
}
