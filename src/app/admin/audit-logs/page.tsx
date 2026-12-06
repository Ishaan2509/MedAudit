"use client";
import { useState } from "react";
import { Search } from "lucide-react";
import { compareTimestampsDesc, useAuditLogs } from "@/lib/services";

export default function AuditLogsPage(){
 const [query,setQuery]=useState("");
 const logs=useAuditLogs();
 const filtered=logs.filter(l=>`${l.timestamp} ${l.actor} ${l.title} ${l.detail}`.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>compareTimestampsDesc(a.timestamp,b.timestamp));
 return <div className="mx-auto max-w-[1440px]"><header><p className="text-sm text-[#718079]">Security and change history</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Audit logs</h1></header><div className="surface mt-6 overflow-hidden"><div className="border-b border-[#e8efeb] p-4"><label className="flex h-10 items-center gap-2 rounded-xl border border-[#dce7e1] px-3"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} className="w-full outline-none text-sm" placeholder="Search audit events"/></label></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-[#fafcfb] text-xs text-[#718079]"><tr><th className="px-5 py-3">Timestamp</th><th className="px-5 py-3">Actor</th><th className="px-5 py-3">Action</th><th className="px-5 py-3">Details</th></tr></thead><tbody>{filtered.map(log=><tr key={log.id} className="border-t border-[#edf2f0]"><td className="px-5 py-4 text-xs text-[#718079]">{log.timestamp}</td><td className="px-5 py-4">{log.actor}</td><td className="px-5 py-4 font-semibold">{log.title}</td><td className="px-5 py-4 text-[#65756f]">{log.detail}</td></tr>)}</tbody></table></div></div></div>;
}
