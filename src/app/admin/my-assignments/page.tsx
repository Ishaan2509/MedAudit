"use client";

import Link from "next/link";
import { formatINR, useCases, useSession } from "@/lib/services";
import { NextStepCell } from "@/components/NextStep";

export default function MyAssignmentsPage() {
 const session=useSession();
 const me=session?.name??"";
 const cases=useCases();
 const assigned=cases.filter((item)=>item.analyst===me);
 return <div className="mx-auto max-w-[1440px]"><header><p className="text-sm text-[#718079]">{me}</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">My assignments</h1></header><div className="surface mt-6 overflow-hidden"><table className="w-full text-left text-sm"><thead className="bg-[#fafcfb] text-xs text-[#718079]"><tr><th className="px-5 py-3">Case</th><th className="px-5 py-3">Patient</th><th className="px-5 py-3">Bill</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">What to do next</th><th className="px-5 py-3"/></tr></thead><tbody>{assigned.length?assigned.map((item)=><tr key={item.id} className="border-t border-[#edf2f0]"><td className="px-5 py-4 font-semibold">{item.id}</td><td className="px-5 py-4">{item.patient}</td><td className="px-5 py-4">{formatINR(item.billAmount)}</td><td className="px-5 py-4">{item.status}</td><td className="px-5 py-4"><NextStepCell caseId={item.id} role="analyst"/></td><td className="px-5 py-4"><Link href={`/admin/cases/${item.id}`} className="font-semibold text-[#1e7a5f]">Open review</Link></td></tr>):<tr><td colSpan={6} className="p-8 text-center text-sm text-[#718079]">No cases are assigned to {me}.</td></tr>}</tbody></table></div></div>;
}
