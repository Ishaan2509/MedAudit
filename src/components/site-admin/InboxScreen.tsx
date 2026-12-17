"use client";
// Contact-form messages and job applications.
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { SUBMISSION_STATUSES, type Submission } from "@/lib/cms/collections";
import { deleteInbox, listInbox, resumeUrl, updateInbox, type Inbox } from "@/lib/cms-client";
import { Header, action, danger, field, secondary, when } from "./ui";

export function InboxScreen({ inbox }: { inbox: Inbox }) {
  const kind = inbox === "enquiries" ? "enquiry" : "application";
  const [entries, setEntries] = useState<Submission[]>();
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState<string>();
  const load = () => listInbox(inbox).then((reply) => { if (reply.data) { setEntries(reply.data.entries); setError(undefined); } else setError(reply.message ?? "Could not load"); });
  useEffect(() => { void load(); }, [inbox]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = async (entry: Submission, patch: { status?: string; note?: string }) => {
    const reply = await updateInbox(inbox, entry.id, patch);
    if (!reply.data) return void toast.error(reply.message ?? "Could not save");
    toast.success("Saved");
    await load();
  };
  const remove = async (entry: Submission) => {
    if (!window.confirm(`Delete the ${kind} from ${entry.data.name}${entry.resume ? " and their CV" : ""}? This cannot be undone.`)) return;
    const reply = await deleteInbox(inbox, entry.id);
    if (reply.data) toast.success("Deleted"); else toast.error(reply.message ?? "Could not delete");
    await load();
  };
  const shown = (entries ?? []).filter((entry) => filter === "all" || entry.status === filter);

  return (
    <div className="mx-auto max-w-[900px]">
      <Link href="/admin/site" className={action}>← Website management</Link>
      <Header title={inbox === "enquiries" ? "Enquiries" : "Job applications"} note="Newest first. Reply from your own email; delete entries you no longer need to keep.">
        <button type="button" className={secondary} onClick={() => void load()}>Refresh</button>
      </Header>
      {error ? <p role="alert" className="surface mt-6 p-5 text-sm">{error}</p> : null}
      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {["all", ...SUBMISSION_STATUSES[kind]].map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`rounded-full px-3 py-1.5 text-sm capitalize ${filter === value ? "bg-[#164d40] text-white" : "border border-[#dce7e1] bg-white text-[#52635d]"}`}>{value}</button>)}
      </div>
      {!entries && !error ? <p role="status" className="mt-4 text-sm text-[#718079]">Loading…</p> : null}
      {entries && !shown.length ? <p className="surface mt-4 p-5 text-sm text-[#718079]">{entries.length ? "None with this status." : "Nothing has arrived yet."}</p> : null}
      <ul className="mt-4 space-y-3">
        {shown.map((entry) => (
          <li key={entry.id} className="surface p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold text-[#164d40]">{entry.data.name} · {entry.data.jobTitle ?? entry.data.topic}</h2>
              <p className="text-xs text-[#718079]">{when(entry.createdAt)}</p>
            </div>
            <p className="mt-1 text-sm"><a className={action} href={`mailto:${entry.data.email}`}>{entry.data.email}</a>{entry.data.phone ? ` · ${entry.data.phone}` : ""}</p>
            {entry.data.profile ? <p className="mt-1 break-all text-sm"><a className={action} href={entry.data.profile} target="_blank" rel="noopener noreferrer">{entry.data.profile}</a></p> : null}
            {entry.data.message || entry.data.cover ? <p className="mt-3 whitespace-pre-line text-sm leading-6">{entry.data.message || entry.data.cover}</p> : null}
            {entry.resume ? <p className="mt-3"><a className={action} href={resumeUrl(entry.id)}>Download CV ({Math.ceil(entry.resume.sizeBytes / 1024)} KB)</a></p> : null}
            <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr]">
              <label className="text-xs font-semibold">Status
                <select className={`${field} capitalize`} value={entry.status} onChange={(event) => void update(entry, { status: event.target.value })}>
                  {SUBMISSION_STATUSES[kind].map((status) => <option key={status}>{status}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Internal note (saved when you leave the box)
                <textarea className={field} rows={2} maxLength={2000} defaultValue={entry.note ?? ""} onBlur={(event) => { if (event.target.value.trim() !== (entry.note ?? "")) void update(entry, { note: event.target.value }); }} />
              </label>
            </div>
            <button type="button" className={`${danger} mt-3`} onClick={() => void remove(entry)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
