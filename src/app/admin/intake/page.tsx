"use client";

import Link from "next/link";
import { formatINR, useCases } from "@/lib/services";

export default function IntakeQueuePage() {
  const cases=useCases();
  const queue=cases.filter((item)=>item.status==="Submitted / Intake Pending"||item.status==="More Information Required"||item.status==="Intake Rejected");
  return <div className="mx-auto max-w-[1440px]"><header><p className="text-sm text-[#718079]">Case registration</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Intake queue</h1></header><div className="surface mt-6 overflow-hidden"><table className="w-full text-left text-sm"><thead className="bg-[#fafcfb] text-xs text-[#718079]"><tr><th className="px-5 py-3">Case</th><th className="px-5 py-3">Patient / Hospital</th><th className="px-5 py-3">Type</th><th className="px-5 py-3">Bill</th><th className="px-5 py-3">Status</th><th className="px-5 py-3"/></tr></thead><tbody>{queue.length?queue.map((item)=><tr key={item.id} className="border-t border-[#edf2f0]"><td className="px-5 py-4 font-semibold"><Link className="text-[#1e7a5f]" href={`/admin/intake/${item.id}`}>{item.id}</Link></td><td className="px-5 py-4">{item.patient}<p className="mt-1 text-xs text-[#718079]">{item.hospital}</p></td><td className="px-5 py-4">{item.caseType}</td><td className="px-5 py-4">{formatINR(item.billAmount)}</td><td className="px-5 py-4">{item.status}</td><td className="px-5 py-4"><Link href={`/admin/intake/${item.id}`} className="text-sm font-semibold text-[#1e7a5f]">Review</Link></td></tr>):<tr><td colSpan={6} className="p-10 text-center text-[#718079]">No cases in the intake queue.</td></tr>}</tbody></table></div></div>;
}
