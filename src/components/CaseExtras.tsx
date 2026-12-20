"use client";
// Case-page panels added for the MVP: caregiver access (FR-004), feedback (FR-040), policy terms and claim dates
// (FR-020, FR-022), the escalation guide (FR-024, FR-025) and report downloads (FR-018).
import { useState, type FormEvent } from "react";
import { Download, FileArchive, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  CAREGIVER_RELATIONSHIPS, FEEDBACK_TYPES, POLICY_TERM_FIELDS, grantCaregiver, revokeCaregiverAccess, saveClaimTimeline, savePolicyTerms, submitFeedback,
  todayIST, useDeadlineRules, useDocuments, useFeedback, useReportSnapshots, formatINR,
  type AuditCase, type ClaimTimeline, type FeedbackItem, type PolicyTerm, type PolicyTermKey,
} from "@/lib/services";
import { escalationSteps, disputedAmount, type StepState } from "@/lib/escalation";
import { renderReportHtml } from "@/lib/report-export";
import { API_MODE, evidencePackUrl } from "@/lib/remote";
import { analytics } from "@/lib/analytics";

const input = "mt-1 h-10 w-full rounded-lg border border-[#dce7e1] bg-white px-3 text-sm font-normal";
const button = "rounded-lg bg-[#1e7a5f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60";
const notify = (result: { ok: boolean; message: string }) => (result.ok ? toast.success(result.message) : toast.error(result.message));

/** Saves the latest approved report as an HTML file (opens in any browser; Print → Save as PDF for a PDF). */
export function useReportDownload(item: AuditCase) {
  const reports = useReportSnapshots(item.id);
  const documents = useDocuments(item.id);
  const report = [...reports].sort((a, b) => b.version - a.version)[0];
  const download = () => {
    if (!report) return;
    const html = renderReportHtml({ item, report, documents, generatedAt: new Date().toISOString() });
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: `Daavios-${item.id}-report-v${report.version}.html` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return { report, download };
}

/** Small icon button for lists and headers. */
export function ReportDownloadButton({ item, label }: { item: AuditCase; label?: string }) {
  const { report, download } = useReportDownload(item);
  if (!item.reportApproved || !report) return <button disabled title="The published report is still loading" aria-label="Download (not available yet)" className={label ? "inline-flex items-center gap-2 rounded-xl border border-[#dce7e1] px-4 py-2 text-sm font-semibold opacity-50" : "grid h-9 w-9 place-items-center rounded-lg border border-[#dce7e1] opacity-50"}><Download size={16}/>{label}</button>;
  return <button type="button" onClick={download} title="Download report" aria-label={`Download report ${item.id}`} className={label ? "inline-flex items-center gap-2 rounded-xl border border-[#dce7e1] bg-white px-4 py-2 text-sm font-semibold text-[#164d40]" : "grid h-9 w-9 place-items-center rounded-lg border border-[#dce7e1] hover:bg-[#f2f7f4]"}><Download size={16}/>{label}</button>;
}

export function ReportDownloads({ item }: { item: AuditCase }) {
  const { report, download } = useReportDownload(item);
  if (!item.reportApproved || !report) return null;
  return <div className="mt-5 rounded-xl border border-[#e8efeb] bg-[#f8fbf9] p-4">
    <p className="text-sm font-semibold text-[#164d40]">Download</p>
    <p className="mt-1 text-xs text-[#65756f]">The report opens in any browser; use Print → Save as PDF for a PDF copy.{API_MODE ? " The evidence pack also contains your stored documents and a checksum list." : ""}</p>
    <div className="mt-3 flex flex-wrap gap-3">
      <button type="button" onClick={download} className="inline-flex items-center gap-2 rounded-xl border border-[#dce7e1] bg-white px-4 py-2 text-sm font-semibold text-[#164d40]"><Download size={16}/>Download report (v{report.version})</button>
      {API_MODE ? <a href={evidencePackUrl(item.id)} className="inline-flex items-center gap-2 rounded-xl border border-[#dce7e1] bg-white px-4 py-2 text-sm font-semibold text-[#164d40]"><FileArchive size={16}/>Download evidence pack (.zip)</a> : null}
    </div>
  </div>;
}

export function CaregiverPanel({ item, isOwner, actor, actorId }: { item: AuditCase; isOwner: boolean; actor: string; actorId: string }) {
  const [busy, setBusy] = useState(false);
  const today = todayIST();
  const grants = item.caregivers ?? [];
  const active = grants.filter((grant) => !grant.revokedAt && grant.expiresAt >= today);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget; const data = new FormData(form);
    setBusy(true);
    const result = await grantCaregiver({ caseId: item.id, email: String(data.get("email") ?? ""), relationship: String(data.get("relationship") ?? ""), expiresAt: String(data.get("expiresAt") ?? ""), attestation: data.get("attestation") === "on", actor, actorId });
    setBusy(false);
    notify(result);
    if (result.ok) form.reset();
  };
  return <section className="surface p-6">
    <h2 className="flex items-center gap-2 font-semibold"><Share2 size={18}/>Caregiver access</h2>
    <p className="mt-1 text-sm text-[#65756f]">A family member or representative with their own Daavios account can view and act on this case only. They cannot change your consent choices or who has access. You can remove access at any time.</p>
    <div className="mt-4 divide-y divide-[#edf2f0] rounded-xl border border-[#e8efeb]">
      {grants.length ? grants.map((grant) => {
        const live = !grant.revokedAt && grant.expiresAt >= today;
        return <div key={grant.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
          <div><p className="font-semibold">{grant.name} <span className="font-normal text-[#718079]">· {grant.relationship}{grant.contactHint ? ` · ${grant.contactHint}` : ""}</span></p>
            <p className="mt-1 text-xs text-[#718079]">{grant.revokedAt ? `Removed ${grant.revokedAt} by ${grant.revokedBy}` : live ? `Access until ${grant.expiresAt}` : `Expired ${grant.expiresAt}`} · granted {grant.grantedAt} by {grant.grantedBy}</p></div>
          {live && isOwner ? <button type="button" onClick={async () => notify(await revokeCaregiverAccess({ caseId: item.id, grantId: grant.id, actor }))} className="inline-flex items-center gap-1 rounded-lg border border-[#f0c9c4] px-3 py-1.5 text-xs font-semibold text-[#b42318]"><Trash2 size={14}/>Remove access</button> : null}
        </div>;
      }) : <p className="p-3 text-sm text-[#65756f]">No one else has access to this case.</p>}
    </div>
    {isOwner ? <form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-3">
      <label className="text-sm font-medium">Their email address<input name="email" type="email" required maxLength={254} autoComplete="off" className={input} placeholder="name@example.com"/></label>
      <label className="text-sm font-medium">Relationship to the patient<select name="relationship" required className={input}>{CAREGIVER_RELATIONSHIPS.map((relationship) => <option key={relationship}>{relationship}</option>)}</select></label>
      <label className="text-sm font-medium">Access ends on<input name="expiresAt" type="date" required min={today} className={input}/></label>
      <label className="flex items-start gap-2 text-sm sm:col-span-3"><input name="attestation" type="checkbox" required className="mt-1"/>I am the patient, or the patient&apos;s guardian or lawful representative, and I authorise this person to access this case.</label>
      <div className="sm:col-span-3"><button disabled={busy} className={button}>Share this case</button>{API_MODE ? <p className="mt-2 text-xs text-[#718079]">The person must already have a Daavios account with this email (or sign in once with Google using it). {active.length} active.</p> : <p className="mt-2 text-xs text-[#80611f]">Demo: no other accounts exist here, so a demo caregiver is recorded.</p>}</div>
    </form> : <p className="mt-4 text-xs text-[#718079]">Only the account that created this case can change who has access.</p>}
  </section>;
}

export function FeedbackPanel({ item, actor }: { item: AuditCase; actor: string }) {
  const feedback = useFeedback(item.id);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget; const data = new FormData(form);
    setBusy(true);
    const result = await submitFeedback({ caseId: item.id, type: String(data.get("type")) as FeedbackItem["type"], message: String(data.get("message") ?? ""), actor });
    setBusy(false);
    notify(result);
    if (result.ok) { analytics.feedbackSent(String(data.get("type"))); form.reset(); }
  };
  return <section className="surface p-6">
    <h2 className="font-semibold">Report a problem with this case</h2>
    <p className="mt-1 text-sm text-[#65756f]">Tell us if a bill line was read wrongly, a finding looks wrong, evidence is missing or guidance is inaccurate. The review team records a response to every report.</p>
    <form onSubmit={submit} className="mt-4 grid gap-3">
      <label className="text-sm font-medium">Type of problem<select name="type" className={input}>{FEEDBACK_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
      <label className="text-sm font-medium">What is wrong? (10–2000 characters)<textarea name="message" required minLength={10} maxLength={2000} rows={4} className="mt-1 w-full rounded-lg border border-[#dce7e1] p-3 text-sm font-normal"/></label>
      <div><button disabled={busy} className={button}>Send feedback</button></div>
    </form>
    {feedback.length ? <div className="mt-5 space-y-3">{feedback.map((entry) => <div key={entry.id} className="rounded-xl border border-[#e8efeb] p-3 text-sm">
      <p className="font-semibold">{entry.type} <span className="ml-2 rounded-full bg-[#f0f8f4] px-2 py-0.5 text-xs font-normal">{entry.status}</span></p>
      <p className="mt-1 text-[#65756f]">{entry.message}</p>
      <p className="mt-1 text-xs text-[#718079]">Sent {entry.submittedAt}{entry.reportVersion ? ` · about report v${entry.reportVersion}` : ""}</p>
      {entry.reviewNote ? <p className="mt-2 rounded-lg bg-[#f8fbf9] p-2 text-xs">Response from {entry.reviewedBy}: {entry.reviewNote}</p> : null}
    </div>)}</div> : null}
  </section>;
}

const STATE_STYLE: Record<StepState, string> = {
  done: "bg-[#e5f4ec] text-[#164d40]", due: "bg-[#fff4d8] text-[#80611f]", waiting: "bg-[#eef2f6] text-[#475467]",
  available: "bg-[#e5f4ec] text-[#164d40]", "not-available": "bg-[#f2f4f7] text-[#667085]", closed: "bg-[#fde8e6] text-[#b42318]",
};
const STATE_LABEL: Record<StepState, string> = { done: "Done", due: "Action needed", waiting: "Waiting", available: "Available", "not-available": "Not applicable", closed: "Closed" };

export function ClaimPanel({ item, actor, isStaff = false }: { item: AuditCase; actor: string; isStaff?: boolean }) {
  const rules = useDeadlineRules();
  const today = todayIST();
  const steps = escalationSteps(item, item.claimTimeline, rules, today);
  const amount = disputedAmount(item);
  const terms = item.policyTerms;
  const saveTerms = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next: Partial<Record<PolicyTermKey, PolicyTerm>> = {};
    for (const [key] of POLICY_TERM_FIELDS) {
      const value = String(data.get(`${key}.value`) ?? "").trim();
      if (!value) continue;
      const page = Number(data.get(`${key}.page`)) || undefined;
      next[key] = { value, page, clause: String(data.get(`${key}.clause`) ?? "").trim() || undefined };
    }
    const reason = String(data.get("denial.reason") ?? "").trim();
    notify(await savePolicyTerms({
      caseId: item.id, terms: next, claimNumber: String(data.get("claimNumber") ?? "").trim() || undefined,
      denial: reason ? { statedReason: reason, mappedClause: String(data.get("denial.clause") ?? "").trim() || undefined, page: Number(data.get("denial.page")) || undefined, evidenceNeeded: String(data.get("denial.evidence") ?? "").trim() || undefined } : undefined,
      actor, role: isStaff ? "staff" : "patient",
    }));
  };
  const saveDates = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const day = (key: string) => String(data.get(key) ?? "") || undefined;
    const reply = String(data.get("replySatisfactory") ?? "");
    const timeline: Omit<ClaimTimeline, "updatedAt" | "updatedBy"> = {
      claimDecisionAt: day("claimDecisionAt"), grievanceSubmittedAt: day("grievanceSubmittedAt"), insurerReplyAt: day("insurerReplyAt"),
      replySatisfactory: reply === "" ? undefined : reply === "yes", pendingElsewhere: data.get("pendingElsewhere") === "on",
    };
    notify(await saveClaimTimeline({ caseId: item.id, timeline, actor }));
  };
  const t = item.claimTimeline;
  return <div className="space-y-6">
    <section className="surface p-6">
      <h2 className="font-semibold">Complaint route and deadlines</h2>
      <p className="mt-1 text-sm text-[#65756f]">Dates are worked out from what you record below and the rules listed with each step (India time). They are a guide only: the insurer, IRDAI or the Ombudsman decide admissibility and outcomes. This is not legal advice.</p>
      {amount !== undefined ? <p className="mt-2 text-xs text-[#718079]">Disputed amount used for checks: {formatINR(amount)} (claimed minus settled, as recorded).</p> : null}
      <ol className="mt-5 space-y-4">{steps.map((step, index) => <li key={step.key} className="rounded-xl border border-[#e8efeb] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{index + 1}. {step.title}</p><span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATE_STYLE[step.state]}`}>{STATE_LABEL[step.state]}</span></div>
        <p className="mt-2 text-sm text-[#65756f]">{step.detail}</p>
        {step.date ? <p className="mt-2 text-sm"><b>{step.dateLabel}:</b> {step.date}</p> : null}
        {step.rule ? <p className="mt-1 text-[11px] text-[#718079]">Rule: {step.rule.label} · Source: {step.rule.source} · last checked {step.rule.lastVerified}</p> : null}
      </li>)}</ol>
    </section>
    <section className="surface p-6">
      <h2 className="font-semibold">Claim dates</h2>
      <form onSubmit={saveDates} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Insurer&apos;s decision letter received<input type="date" name="claimDecisionAt" max={today} defaultValue={t?.claimDecisionAt} className={input}/></label>
        <label className="text-sm font-medium">Grievance sent to the insurer<input type="date" name="grievanceSubmittedAt" max={today} defaultValue={t?.grievanceSubmittedAt} className={input}/></label>
        <label className="text-sm font-medium">Insurer&apos;s reply received (if any)<input type="date" name="insurerReplyAt" max={today} defaultValue={t?.insurerReplyAt} className={input}/></label>
        <label className="text-sm font-medium">Did the reply resolve it?<select name="replySatisfactory" defaultValue={t?.replySatisfactory === undefined ? "" : t.replySatisfactory ? "yes" : "no"} className={input}><option value="">No reply / not decided</option><option value="no">No</option><option value="yes">Yes</option></select></label>
        <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" name="pendingElsewhere" defaultChecked={t?.pendingElsewhere} className="mt-1"/>The same matter is pending before a court, consumer commission or arbitrator</label>
        <div className="sm:col-span-2"><button className={button}>Save dates</button></div>
      </form>
    </section>
    <section className="surface p-6">
      <h2 className="font-semibold">Policy terms and claim decision</h2>
      <p className="mt-1 text-sm text-[#65756f]">Copy only what is printed in your policy schedule or wording and the insurer&apos;s letter, with the page and clause, so every point can be checked. {terms ? (terms.verifiedBy ? `Checked by ${terms.verifiedBy}.` : "Not yet checked by the review team.") : ""}</p>
      {terms?.automatedFrom?.length ? <div role="status" className="mt-3 rounded-xl border border-[#e9d4a7] bg-[#fffaf0] p-3 text-sm text-[#80611f]"><b>Read automatically from {terms.automatedFrom.join(", ")}.</b> Each value shows the page and the exact text it came from. Please check them against your documents and correct anything that is wrong; saving makes them yours.{terms.ambiguousKeys?.length ? <span className="mt-1 block">Unclear in the document — an expert will look at: {terms.ambiguousKeys.map((key) => POLICY_TERM_FIELDS.find(([k]) => k === key)?.[1] ?? key).join(", ")}.</span> : null}</div> : null}
      <form onSubmit={saveTerms} className="mt-4 space-y-3">
        <label className="block text-sm font-medium">Claim number<input name="claimNumber" defaultValue={terms?.claimNumber} maxLength={60} className={input}/></label>
        <div className="space-y-2">{POLICY_TERM_FIELDS.map(([key, label]) => { const term = terms?.terms[key]; return <div key={key} className="grid gap-2 sm:grid-cols-[1fr_90px_140px]">
          <label className="text-sm font-medium">{label}<input name={`${key}.value`} defaultValue={term?.value} maxLength={300} className={input}/></label>
          <label className="text-sm font-medium">Page<input name={`${key}.page`} type="number" min={1} defaultValue={term?.page} className={input}/></label>
          <label className="text-sm font-medium">Clause<input name={`${key}.clause`} defaultValue={term?.automated ? "" : term?.clause} maxLength={60} className={input}/></label>
          {term?.quote ? <p className="text-xs text-[#718079] sm:col-span-3">“{term.quote}”{term.page ? ` — page ${term.page}` : ""}{term.ambiguous ? " · unclear" : ""}</p> : null}
        </div>; })}</div>
        <fieldset className="rounded-xl border border-[#e8efeb] p-4"><legend className="px-1 text-sm font-semibold">Rejection or deduction (if any)</legend>
          <label className="block text-sm font-medium">Reason stated by the insurer<textarea name="denial.reason" defaultValue={terms?.denial?.statedReason} maxLength={1000} rows={2} className="mt-1 w-full rounded-lg border border-[#dce7e1] p-2 text-sm font-normal"/></label>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <label className="text-sm font-medium">Policy clause it cites<input name="denial.clause" defaultValue={terms?.denial?.mappedClause} className={input}/></label>
            <label className="text-sm font-medium">Page<input name="denial.page" type="number" min={1} defaultValue={terms?.denial?.page} className={input}/></label>
            <label className="text-sm font-medium">Evidence that may answer it<input name="denial.evidence" defaultValue={terms?.denial?.evidenceNeeded} className={input}/></label>
          </div>
        </fieldset>
        <button className={button}>Save policy details</button>
      </form>
    </section>
  </div>;
}

const RATING_PREFIX = "Service rating:";
const RATING_LABELS = ["Very poor", "Poor", "Okay", "Good", "Excellent"];

/** Once a report is published, asks the patient for a 1–5 rating and an optional comment. Saved as feedback ("Other"),
 *  so it appears in the staff Feedback queue and the metrics, and asked only once per case. */
export function RatingPrompt({ item, actor }: { item: AuditCase; actor: string }) {
  const feedback = useFeedback(item.id);
  const [rating, setRating] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  if (!item.reportApproved || feedback.some((entry) => entry.message.startsWith(RATING_PREFIX))) return done ? <p className="surface p-5 text-sm font-semibold text-[#164d40]" role="status">Thank you for your rating.</p> : null;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rating) { toast.error("Choose a rating from 1 to 5"); return; }
    const comment = String(new FormData(event.currentTarget).get("comment") ?? "").trim();
    setBusy(true);
    const result = await submitFeedback({ caseId: item.id, type: "Other", message: `${RATING_PREFIX} ${rating}/5 (${RATING_LABELS[rating - 1]}).${comment ? ` ${comment}` : ""}`.slice(0, 2000), actor });
    setBusy(false);
    if (!result.ok) { notify(result); return; }
    analytics.feedbackSent(`rating_${rating}`);
    setDone(true);
  };
  return <section className="surface p-6">
    <h2 className="font-semibold">How useful was this review?</h2>
    <p className="mt-1 text-sm text-[#65756f]">Your answer helps us improve. It takes a few seconds.</p>
    <form onSubmit={submit} className="mt-4 grid gap-3">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Rating from 1 to 5">
        {RATING_LABELS.map((label, index) => <button key={label} type="button" role="radio" aria-checked={rating === index + 1} onClick={() => setRating(index + 1)} className={`rounded-xl border px-3 py-2 text-sm ${rating === index + 1 ? "border-[#1e7a5f] bg-[#1e7a5f] text-white" : "border-[#dce7e1] text-[#52635d]"}`}>{index + 1} · {label}</button>)}
      </div>
      <label className="text-sm font-medium">Anything we could do better? (optional)<textarea name="comment" maxLength={1500} rows={3} className="mt-1 w-full rounded-lg border border-[#dce7e1] p-3 text-sm font-normal"/></label>
      <div><button disabled={busy} className={button}>Send rating</button></div>
    </form>
  </section>;
}
