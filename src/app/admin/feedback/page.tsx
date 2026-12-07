"use client";
// Feedback queue (PRD FR-040): every patient report gets a recorded staff response.
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { reviewFeedback, useFeedback, useSession } from "@/lib/services";

export default function FeedbackQueuePage() {
  const feedback = useFeedback();
  const session = useSession();
  const [filter, setFilter] = useState<"Open" | "All">("Open");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const shown = feedback.filter((entry) => filter === "All" || entry.status === "Open");
  const decide = async (feedbackId: string, status: "Accepted" | "Not accepted") => {
    const result = await reviewFeedback({ feedbackId, status, note: notes[feedbackId] ?? "", actor: session?.name ?? "Staff" });
    if (result.ok) toast.success(result.message); else toast.error(result.message);
  };
  return <div className="mx-auto max-w-[1100px]">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-[#718079]">Patient reports about extraction, findings and guidance</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Feedback</h1></div>
      <div className="flex gap-1">{(["Open", "All"] as const).map((value) => <button key={value} onClick={() => setFilter(value)} className={`rounded-lg px-3 py-2 text-sm ${filter === value ? "bg-[#edf7f2] font-semibold text-[#164d40]" : "text-[#718079]"}`}>{value === "Open" ? `Open (${feedback.filter((entry) => entry.status === "Open").length})` : "All"}</button>)}</div></header>
    <div className="mt-6 space-y-4">{shown.length ? shown.map((entry) => <article key={entry.id} className="surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-semibold">{entry.type}</p><p className="mt-1 text-xs text-[#718079]"><Link href={`/admin/cases/${entry.caseId}`} className="font-semibold text-[#1e7a5f]">{entry.caseId}</Link> · {entry.submittedBy} · {entry.submittedAt}{entry.reportVersion ? ` · report v${entry.reportVersion}` : ""}</p></div><span className="rounded-full bg-[#f0f8f4] px-3 py-1 text-xs">{entry.status}</span></div>
      <p className="mt-3 whitespace-pre-wrap text-sm">{entry.message}</p>
      {entry.status === "Open" ? <div className="mt-4 grid gap-2">
        <textarea value={notes[entry.id] ?? ""} onChange={(event) => setNotes({ ...notes, [entry.id]: event.target.value })} rows={2} maxLength={2000} placeholder="Response to the patient (required)" className="w-full rounded-lg border border-[#dce7e1] p-2 text-sm"/>
        <div className="flex gap-2"><button onClick={() => decide(entry.id, "Accepted")} className="rounded-lg bg-[#1e7a5f] px-3 py-2 text-sm font-semibold text-white">Accept</button><button onClick={() => decide(entry.id, "Not accepted")} className="rounded-lg border border-[#dce7e1] px-3 py-2 text-sm font-semibold">Not accepted</button></div>
      </div> : <p className="mt-3 rounded-lg bg-[#f8fbf9] p-3 text-xs">{entry.reviewedBy} · {entry.reviewedAt}: {entry.reviewNote}</p>}
    </article>) : <p className="surface p-8 text-center text-sm text-[#718079]">No {filter === "Open" ? "open " : ""}feedback.</p>}</div>
  </div>;
}
