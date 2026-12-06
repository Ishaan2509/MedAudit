"use client";

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { useCases, formatINR, parseTimestamp, useSession } from "@/lib/services";
import { ApiConnectionPanel } from "@/components/ApiConnectionPanel";
import { NextStepCell } from "@/components/NextStep";
import Link from "next/link";

export default function AdminDashboard() {
  const cases=useCases();
  const session=useSession();
  const monthKey=(value:string)=>{const time=parseTimestamp(value);if(!time)return undefined;const date=new Date(time);return {sort:date.getUTCFullYear()*12+date.getUTCMonth(),label:`${date.toLocaleString("en-IN",{month:"short",timeZone:"UTC"})} ${date.getUTCFullYear()}`};};
  const monthly=new Map<number,{month:string;volume:number}>();
  for(const item of cases){const key=monthKey(item.submittedAt);if(!key)continue;const entry=monthly.get(key.sort)??{month:key.label,volume:0};entry.volume+=1;monthly.set(key.sort,entry);}
  const volume=[...monthly.entries()].sort((a,b)=>a[0]-b[0]).slice(-6).map(([,entry])=>entry);
  const awaiting=cases.filter((item)=>item.status==="Expert Review"||item.status==="Report Pending Approval").length;
  const automated=cases.filter((item)=>item.status==="Under Automated Review").length;
  const information=cases.filter((item)=>item.status==="More Information Required").length;
  const completed=cases.filter((item)=>item.reportApproved).length;
  const closedStatuses=["Resolved","Closed — No Action","Intake Rejected"];
  const queue=cases.filter((item)=>!closedStatuses.includes(item.status)).sort((a,b)=>(a.priority==="High"?-1:1)-(b.priority==="High"?-1:1)||parseTimestamp(a.submittedAt)-parseTimestamp(b.submittedAt));
  const count=(names:string[])=>cases.filter((item)=>names.includes(item.status)).length;
  const status=[{name:"Intake",value:count(["Draft","Submitted / Intake Pending","Documents Received","More Information Required"]),color:"#d9c9b0"},{name:"Automated",value:automated,color:"#a7d7c5"},{name:"Analyst review",value:awaiting,color:"#1e7a5f"},{name:"User action",value:count(["Needs User Confirmation","Report Ready","Action Selected"]),color:"#e9b45f"},{name:"Awaiting hospital",value:count(["Awaiting External Response"]),color:"#7fa8c9"},{name:"Closed",value:count(closedStatuses),color:"#164d40"}].filter((entry)=>entry.value>0);
  return <div className="mx-auto max-w-[1440px]"><header><p className="text-sm text-[#718079]">Operations overview</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Hello, {(session?.name??"").replace("Dr. ","")}</h1></header><ApiConnectionPanel/><section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{[["Total cases",String(cases.length)],["Awaiting review",String(awaiting)],["Automated review",String(automated)],["More information",String(information)],["Reports published",String(completed)]].map(([k,v])=><div key={k} className="surface p-5"><p className="text-xs text-[#718079]">{k}</p><p className="mt-2 text-2xl font-bold">{v}</p></div>)}</section><section className="mt-6 grid gap-6 xl:grid-cols-[1fr_360px]"><div className="surface p-5"><h2 className="font-semibold">Cases submitted per month</h2><div className="mt-5 h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={volume}><XAxis dataKey="month" axisLine={false} tickLine={false}/><YAxis axisLine={false} tickLine={false}/><Tooltip/><Bar dataKey="volume" fill="#1e7a5f" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer></div></div><div className="surface p-5"><h2 className="font-semibold">Case status distribution</h2><div className="mt-3 h-52"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={status} dataKey="value" innerRadius={55} outerRadius={78} paddingAngle={3}>{status.map(s=><Cell key={s.name} fill={s.color}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></div></div></section><section className="surface mt-6 overflow-hidden"><div className="border-b border-[#e8efeb] p-4"><h2 className="font-semibold">Priority review queue</h2></div><table className="w-full text-left text-sm"><thead className="bg-[#fafcfb] text-xs text-[#718079]"><tr><th className="px-5 py-3">Case</th><th className="px-5 py-3">Patient</th><th className="px-5 py-3">Bill</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">What to do next</th></tr></thead><tbody>{queue.map(c=><tr key={c.id} className="border-t border-[#edf2f0]"><td className="px-5 py-4 font-semibold"><Link href={`/admin/cases/${c.id}`} className="text-[#1e7a5f]">{c.id}</Link></td><td className="px-5 py-4">{c.patient}</td><td className="px-5 py-4">{formatINR(c.billAmount)}</td><td className="px-5 py-4">{c.status}</td><td className="px-5 py-4"><NextStepCell caseId={c.id} role="analyst"/></td></tr>)}</tbody></table></section></div>;
}
