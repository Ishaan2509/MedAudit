"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, AlertCircle, FileCheck2, FolderClock, Plus, IndianRupee } from "lucide-react";
import { hasCaseAccess, useCases, useFindings, formatINR, compareTimestampsDesc, useSession } from "@/lib/services";
import { StatusBadge } from "@/components/StatusBadge";

export default function DashboardPage() {
  const [runtime,setRuntime] = useState<{ greeting:string; dateLine:string } | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const currentDate = new Date();
      const hour = Number(new Intl.DateTimeFormat("en-IN",{hour:"numeric",hourCycle:"h23",timeZone:"Asia/Kolkata"}).format(currentDate));
      setRuntime({
        greeting:hour<12?"Good morning":hour<17?"Good afternoon":"Good evening",
        dateLine:new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"long",timeZone:"Asia/Kolkata"}).format(currentDate),
      });
    },0);
    return () => window.clearTimeout(timer);
  }, []);
  const session = useSession();
  const allCases = useCases();
  const cases = allCases.filter((item)=>hasCaseAccess(item,session?.userId ?? "user-ananya"));
  const findings = useFindings();
  const activeCases = cases.filter((item)=>!["Resolved","Closed — No Action"].includes(item.status));
  const actionCases = cases.filter((item)=>["Needs User Confirmation","Under Automated Review","More Information Required","Report Ready","Action Selected"].includes(item.status));
  const reportsReady = cases.filter((item)=>item.reportApproved).length;
  // Only findings from published reports are counted, and as a count: summing line totals would present whole bill lines as amounts "at issue".
  const openFindings = findings.filter((finding)=>cases.some((item)=>item.id===finding.caseId&&item.reportApproved) && ["Approved","Amended","Needs More Evidence","Needs clarification"].includes(finding.status)).length;
  const nextCase = actionCases[0];
  const recentEvents = cases.flatMap((item)=>item.events.map((event)=>({...event,caseId:item.id}))).sort((a,b)=>compareTimestampsDesc(a.timestamp,b.timestamp)).slice(0,3);
  const stats = [
    { label: "Active cases", value: String(activeCases.length), icon: FolderClock, tone: "bg-[#edf7f2]" },
    { label: "Require action", value: String(actionCases.length), icon: AlertCircle, tone: "bg-[#fff4d8]" },
    { label: "Reports ready", value: String(reportsReady), icon: FileCheck2, tone: "bg-[#edf7f2]" },
    { label: "Findings to review", value: String(openFindings), icon: IndianRupee, tone: "bg-[#fff0ec]" },
  ];

  return (
    <div className="mx-auto max-w-[1440px]">
      <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-sm font-medium text-[#718079]">{runtime?.dateLine ?? "Today"}</p>
          <h1 className="font-serif text-3xl font-semibold text-[#164d40]">{runtime?.greeting ?? "Good day"}, {(session?.name ?? "there").split(" ")[0]}</h1>
          <p className="mt-2 text-[#65756f]">Let&apos;s make sense of your medical bills.</p>
        </div>
        <Link href="/new-audit" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1e7a5f] px-5 text-sm font-semibold text-white hover:bg-[#164d40]">
          <Plus size={18} /> Start new audit
        </Link>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="surface flex items-center gap-4 p-5">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${stat.tone}`}><stat.icon size={20} className="text-[#164d40]" /></span>
            <div><p className="text-xs text-[#718079]">{stat.label}</p><p className="mt-1 text-xl font-bold text-[#26352f]">{stat.value}</p></div>
          </div>
        ))}
      </section>

      <section className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#e8efeb] px-5 py-4">
            <h2 className="font-semibold">Your cases</h2>
            <Link href="/cases" className="flex items-center gap-1 text-sm font-semibold text-[#1e7a5f]">View all <ArrowRight size={14} /></Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#fafcfb] text-xs text-[#718079]"><tr><th className="px-5 py-3 font-medium">Hospital / Treatment</th><th className="px-5 py-3 font-medium">Bill amount</th><th className="px-5 py-3 font-medium">Status</th><th className="px-5 py-3 font-medium">Next action</th></tr></thead>
              <tbody>
                {cases.map((item) => (
                  <tr key={item.id} className="border-t border-[#edf2f0] hover:bg-[#f8fbf9]">
                    <td className="px-5 py-4"><Link href={`/cases/${item.id}`} className="font-semibold text-[#26352f] hover:text-[#1e7a5f]">{item.hospital}</Link><p className="mt-1 text-xs text-[#718079]">{item.treatment} · {item.id}</p></td>
                    <td className="px-5 py-4 font-semibold">{formatINR(item.billAmount)}</td>
                    <td className="px-5 py-4"><StatusBadge status={item.status} /></td>
                    <td className="px-5 py-4 text-xs text-[#65756f]">{item.nextAction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="space-y-6">
          <div className="surface p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#718079]">Next step</p>
            <h3 className="mt-3 font-serif text-xl font-semibold text-[#164d40]">{nextCase?.nextAction || "No immediate action"}</h3>
            <p className="mt-2 text-sm leading-6 text-[#65756f]">{nextCase ? `Next action for ${nextCase.hospital}.` : "Your active cases do not need patient action."}</p>
            {nextCase && <Link href={nextCase.status==="Needs User Confirmation"?`/cases/${nextCase.id}/confirm-extraction`:nextCase.status==="Report Ready"?`/cases/${nextCase.id}/report`:`/cases/${nextCase.id}`} className="mt-5 flex h-10 items-center justify-center rounded-xl border border-[#1e7a5f] text-sm font-semibold text-[#1e7a5f] hover:bg-[#edf7f2]">Continue review</Link>}
          </div>
          <div className="surface p-5">
            <h3 className="font-semibold">Recent activity</h3>
            <div className="mt-4 space-y-4 text-sm">
              {recentEvents.map((event) => (
                <div key={event.id} className="flex gap-3"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#a7d7c5]" /><div><p className="text-[#52635d]">{event.title}</p><p className="mt-1 text-xs text-[#98a49f]">{event.timestamp}</p></div></div>
              ))}
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}
