"use client";
import Link from "next/link";
import { Eye } from "lucide-react";
import { ReportDownloadButton } from "@/components/CaseExtras";
import { hasCaseAccess, useCases, useSession } from "@/lib/services";

export default function ReportsPage() {
  const session=useSession();
  const reports=useCases().filter((item)=>hasCaseAccess(item,session?.userId??"user-ananya") && (item.reportApproved || item.status==="Report Pending Approval"));
  return <div className="mx-auto max-w-[1440px]"><header><p className="text-sm text-[#718079]">Evidence-backed summaries</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Reports</h1></header><div className="surface mt-6 overflow-hidden"><table className="w-full text-left text-sm"><thead className="bg-[#fafcfb] text-xs text-[#718079]"><tr><th className="px-5 py-3">Report</th><th className="px-5 py-3">Hospital</th><th className="px-5 py-3">Generated</th><th className="px-5 py-3">Status</th><th className="px-5 py-3"></th></tr></thead><tbody>{reports.map((item)=><tr key={item.id} className="border-t border-[#edf2f0]"><td className="px-5 py-4"><p className="font-semibold">{item.treatment} audit</p><p className="mt-1 text-xs text-[#718079]">{item.id}-R{item.reportVersion||1}</p></td><td className="px-5 py-4">{item.hospital}</td><td className="px-5 py-4">{item.lastUpdated}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.reportApproved?"bg-[#dff3ea] text-[#164d40]":"bg-[#fff4d8] text-[#80611f]"}`}>{item.reportApproved?"Published":"Draft / Pending"}</span></td><td className="px-5 py-4">{item.reportApproved?<div className="flex gap-2"><Link href={`/cases/${item.id}/report`} className="grid h-9 w-9 place-items-center rounded-lg border border-[#dce7e1]" aria-label="View"><Eye size={16}/></Link><ReportDownloadButton item={item}/></div>:<span className="text-xs text-[#718079]">Not downloadable</span>}</td></tr>)}</tbody></table></div></div>;
}
