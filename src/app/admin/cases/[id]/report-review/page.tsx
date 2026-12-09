"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  formatINR, prepareReport, useAuditChecks, useAuditReviews, useCase, useFindings,
  useLineItems, useSession,
} from "@/lib/services";
import { NextStepPanel } from "@/components/NextStep";
import { humanReviewFor, reportBlockers } from "@/lib/guidance";

export default function ReportReviewPage() {
  const { id } = useParams<{ id:string }>();
  const item = useCase(id);
  const lines = useLineItems(id);
  const reviews = useAuditReviews(id);
  const checks = useAuditChecks(id);
  const session = useSession();
  const findings = useFindings(id).filter((finding)=>finding.status!=="Rejected");
  const [wording,setWording] = useState("This report records source-linked checks and reviewer conclusions. Information gaps are not evidence that a service was not performed. It does not establish legal liability or guarantee savings.");
  if (!item) return <div className="surface p-8"><h1 className="font-serif text-2xl text-[#164d40]">Case not found</h1></div>;

  const humanReview=(line:(typeof lines)[number])=>humanReviewFor(line,reviews,checks);
  const blockers=reportBlockers({item,lines,evidenceLinks:[],evidenceRequests:[],auditChecks:checks,auditReviews:reviews,findings});
  async function submit(action:"return"|"approve") {
    const result=await prepareReport({caseId:id,action,actor:session?.name??"Report reviewer",explanatoryWording:wording});
    if(result.ok) toast.success(result.message);
    else toast.error(result.message);
  }

  return <div className="mx-auto max-w-5xl">
    <header><p className="text-xs text-[#718079]">{item.id} · Report v{(item.reportVersion??0)+1}</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Report approval</h1><p className="mt-2 text-sm text-[#65756f]">Publication preserves the current line checks, accepted source links, reviewer decisions and unresolved items as an immutable version.</p></header>
    <NextStepPanel caseId={item.id} role="analyst" currentPath={`/admin/cases/${item.id}/report-review`}/><section className="surface mt-6 p-6"><h2 className="font-semibold">Report preview</h2><div className="mt-5 grid gap-4 sm:grid-cols-3">{[["Patient",item.patient],["Hospital",item.hospital],["Bill",formatINR(item.billAmount)],["Case type",item.caseType],["Quality review",item.qualityReviewed?"Completed":"Incomplete"],["Lines reviewed",`${reviews.length} review record(s)`]].map(([key,value])=><div key={key} className="rounded-xl bg-[#f8fbf9] p-4"><p className="text-xs text-[#718079]">{key}</p><p className="mt-1 font-semibold">{value}</p></div>)}</div>
      <label className="mt-5 block text-sm font-semibold">Explanatory wording<textarea value={wording} onChange={(event)=>setWording(event.target.value)} className="mt-2 h-28 w-full rounded-xl border border-[#dce7e1] p-3 font-normal"/></label>
      {blockers.length?<div className="mt-4 rounded-xl border border-[#e9d4a7] bg-[#fffaf0] p-4 text-sm text-[#80611f]" role="status"><p className="font-semibold">Before this report can be published</p><ul className="mt-2 list-disc pl-5">{blockers.map((blocker)=><li key={blocker}>{blocker}</li>)}</ul></div>:null}<h3 className="mt-6 font-semibold">Line-by-line reviewer decisions</h3><div className="mt-3 space-y-3">{lines.map((line)=>{const review=humanReview(line);return <article key={line.id} className="rounded-xl border border-[#e8efeb] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{line.description}</p><span className="text-xs text-[#718079]">{review?.decision??"No human review"}</span></div><p className="mt-1 text-xs text-[#718079]">Automated: {line.auditOutcome??"No automated outcome"} · amount at issue {line.amountAtIssue===undefined?"not quantified":formatINR(line.amountAtIssue)}</p>{review?<p className="mt-2 text-sm text-[#65756f]">{review.reviewerRole} · {review.reviewer}: {review.rationale}</p>:null}</article>;})}</div>
      <h3 className="mt-6 font-semibold">Findings and unresolved questions</h3><div className="mt-3 space-y-2">{findings.length?findings.map((finding)=><div key={finding.id} className="rounded-xl border border-[#e8efeb] p-3 text-sm"><p className="font-medium">{finding.title}</p><p className="mt-1 text-xs text-[#718079]">{finding.outcome??"Outcome not reviewed"} · {finding.status}{finding.amountAtIssue===undefined?"":` · ${formatINR(finding.amountAtIssue)} at issue`}</p><p className="mt-1 text-xs text-[#65756f]">{finding.explanation}</p></div>):<p className="text-sm text-[#718079]">No findings are attached. Confirmed discrepancies from human review appear here.</p>}</div>
    </section>
    <section className="mt-6 flex flex-wrap justify-between gap-3"><Link href={`/admin/cases/${item.id}`} className="rounded-xl border border-[#dce7e1] px-5 py-3 text-sm font-semibold text-[#164d40]">Back to workbench</Link><div className="flex flex-wrap gap-3"><button disabled={!["Report Pending Approval","Report Ready"].includes(item.status)} onClick={()=>submit("return")} className="h-11 rounded-xl border border-[#80611f] px-5 text-sm font-semibold text-[#80611f]">Return for correction</button><button disabled={blockers.length>0} onClick={()=>submit("approve")} className="h-11 rounded-xl bg-[#1e7a5f] px-5 text-sm font-semibold text-white">Approve report for publication</button></div></section>
  </div>;
}
