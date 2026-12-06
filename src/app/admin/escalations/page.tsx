"use client";

import { useFindings } from "@/lib/services";

export default function EscalationsPage() {
 const findings=useFindings();
 const escalated=findings.filter((finding)=>finding.status==="Escalated");
 return <div className="mx-auto max-w-[1440px]"><header><p className="text-sm text-[#718079]">Specialist operations</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Escalations</h1></header><div className="mt-6 grid gap-4">{escalated.length?escalated.map((finding)=><article key={finding.id} className="surface p-5"><p className="font-semibold">{finding.title}</p><p className="mt-1 text-sm text-[#718079]">{finding.caseId} · {finding.category}</p><p className="mt-3 text-sm text-[#65756f]">{finding.history[0]?.detail||"Specialist decision pending."}</p></article>):<div className="surface p-10 text-center text-sm text-[#718079]">No specialist escalations are currently recorded.</div>}</div></div>;
}
