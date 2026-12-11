"use client";
// Patient "Help paying" tab: scheme screening, hardship letter, payment plan, call scripts, assisted negotiation (flagged).
import { useState } from "react";
import { act } from "@/lib/actions";
import { useStore } from "@/lib/store";
import type { AuditCase } from "@/lib/engine/store-core";
import { computePaymentPlan, negotiationEnabled, negotiationScripts } from "@/lib/engine/assistance";
import type { AssistanceAnswers } from "@/lib/engine/prd-types";
import { INDIAN_STATES } from "@/lib/engine/state-routes-data";
import { Badge, Field, Notice, Section, area, danger, formValues, input, primary, secondary, show } from "./ui";

const inr = (v: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(v);
const copy = async (text: string) => { await navigator.clipboard.writeText(text); show({ ok: true, message: "Copied" }); };

export function AssistancePanel({ item, actor, isOwner }: { item: AuditCase; actor: string; isOwner: boolean }) {
  return <div className="space-y-6">
    <SafetyFlagForm item={item} actor={actor}/>
    <SchemeScreening item={item} actor={actor} isOwner={isOwner}/>
    <HardshipRequest item={item} actor={actor}/>
    <PaymentPlanForm item={item} actor={actor}/>
    <Scripts item={item}/>
    {negotiationEnabled() ? <AssistedNegotiation item={item} actor={actor} isOwner={isOwner}/> : null}
  </div>;
}

function SafetyFlagForm({ item, actor }: { item: AuditCase; actor: string }) {
  const open = (item.safetyFlags ?? []).filter((f) => f.status === "Open");
  return <section className="rounded-2xl border border-[#f0c6bd] bg-[#fdf3f1] p-5">
    <h2 className="font-semibold text-[#9c4a3b]">Report an urgent safety concern</h2>
    <p className="mt-1 text-sm text-[#7d3d31]">If someone is in danger or needs emergency care, call <a className="font-semibold underline" href="tel:112">112</a> now. Use this form if, for example, discharge or treatment is being withheld over the bill, or you feel pressured or threatened. Our team sees it first.</p>
    {open.length ? <p className="mt-2 text-sm font-semibold text-[#9c4a3b]" role="status">{open.length} concern(s) reported — the team has been alerted.</p> : null}
    <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-[#9c4a3b]">Report a concern</summary>
      <form className="mt-3 grid gap-3" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; const v = formValues(form); if (show(await act.raiseSafetyFlag({ caseId: item.id, kind: v.kind as "Other safety concern", detail: v.detail, actor }))) form.reset(); }}>
        <Field label="What is happening"><select name="kind" className={input}><option>Urgent care / discharge</option><option>Coercion or threat</option><option>Other safety concern</option></select></Field>
        <Field label="Details"><textarea name="detail" required className={area}/></Field>
        <button className={danger}>Send to the review team</button>
      </form>
    </details>
  </section>;
}

function SchemeScreening({ item, actor, isOwner }: { item: AuditCase; actor: string; isOwner: boolean }) {
  const rules = useStore().schemeRules ?? [];
  const a = item.assistance; const ans = a?.answers ?? {};
  const results = a?.results ?? [];
  const sel = (name: keyof AssistanceAnswers, label: string, options: Array<[string, string]>) => <Field label={label}><select name={name} defaultValue={String(ans[name] ?? "")} className={input}><option value="">Prefer not to say</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>;
  return <Section title="Schemes and assistance you could check" hint="Answer only what you are comfortable sharing. This is not an eligibility decision — the scheme or hospital decides. Your answers are used only for this screening, and you can delete them.">
    {isOwner ? <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault(); const v = formValues(e.currentTarget);
      show(await act.saveAssistanceScreening({ caseId: item.id, consent: v.consent === "on", actor, answers: { state: v.state, ageOfPatient: v.ageOfPatient ? Number(v.ageOfPatient) : undefined, employment: v.employment as AssistanceAnswers["employment"], monthlyHouseholdIncome: v.monthlyHouseholdIncome as AssistanceAnswers["monthlyHouseholdIncome"], rationCard: v.rationCard as AssistanceAnswers["rationCard"], pmjayCard: v.pmjayCard as AssistanceAnswers["pmjayCard"], hospitalType: v.hospitalType as AssistanceAnswers["hospitalType"], householdSize: v.householdSize ? Number(v.householdSize) : undefined } }));
    }}>
      <Field label="State / UT where treated"><select name="state" defaultValue={ans.state ?? ""} className={input}><option value="">Prefer not to say</option>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
      <Field label="Patient's age"><input name="ageOfPatient" type="number" min={0} max={120} defaultValue={ans.ageOfPatient} className={input}/></Field>
      {sel("employment", "Work / coverage", [["central-government", "Central government employee"], ["central-pensioner", "Central government pensioner"], ["esic-insured", "Covered by ESI (ESIC)"], ["state-government", "State government employee"], ["private", "Private sector employee"], ["self-employed", "Self-employed"], ["unemployed", "Not working"], ["other", "Other"]])}
      {sel("monthlyHouseholdIncome", "Household income (approximate)", [["under-10k", "Under ₹10,000 a month"], ["10k-25k", "₹10,000–25,000"], ["25k-50k", "₹25,000–50,000"], ["50k-1L", "₹50,000–1,00,000"], ["over-1L", "Over ₹1,00,000"]])}
      {sel("rationCard", "Ration card", [["AAY", "Antyodaya (AAY)"], ["PHH/BPL", "Priority household / BPL"], ["APL", "APL / other"], ["none", "None"]])}
      {sel("pmjayCard", "Ayushman (PM-JAY) card", [["yes", "Yes"], ["no", "No"], ["unsure", "Not sure"]])}
      {sel("hospitalType", "Hospital type", [["government", "Government"], ["private", "Private"], ["charitable-trust", "Charitable trust"], ["unsure", "Not sure"]])}
      <Field label="People in household"><input name="householdSize" type="number" min={1} max={30} defaultValue={ans.householdSize} className={input}/></Field>
      <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" name="consent" required defaultChecked={!!a?.consentAt} className="mt-1"/>I agree that MedAudit may use these answers to suggest schemes and assistance for this case.</label>
      <div className="flex flex-wrap gap-2 sm:col-span-2"><button className={primary}>Show options</button>{a?.answers ? <button type="button" className={secondary} onClick={async () => show(await act.clearAssistanceData({ caseId: item.id, actor }))}>Delete my answers</button> : null}</div>
    </form> : <Notice>Only the account owner can answer these questions.</Notice>}
    {results.length ? <div className="mt-5 space-y-3">{results.map((r) => { const rule = rules.find((x) => x.id === r.schemeId); if (!rule) return null; return <article key={r.schemeId} className="rounded-xl border border-[#e8efeb] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-semibold">{rule.name}</p><p className="text-xs text-[#718079]">{rule.authority} · {rule.scope}</p></div><Badge tone={r.verdict === "potentially relevant" ? "ok" : r.verdict === "unlikely" ? "neutral" : "warn"}>{r.verdict}</Badge></div>
      <p className="mt-2 text-sm text-[#52635d]">{rule.summary}</p>
      <details className="mt-2 text-sm"><summary className="cursor-pointer font-medium text-[#164d40]">Conditions, documents and how to apply</summary>
        <ul className="mt-2 list-disc pl-5 text-[#52635d]">{rule.conditions.map((c) => <li key={c}>{c}</li>)}</ul>
        <p className="mt-2"><b>Why this result:</b> {r.reasons.join("; ")}</p>
        <p className="mt-2"><b>Documents usually needed:</b> {rule.documents.join(", ")}</p>
        <p className="mt-2"><b>How to apply:</b> {rule.applyRoute}</p>
        <p className="mt-2 text-xs text-[#718079]"><a className="text-[#1e7a5f] underline" href={rule.officialUrl} target="_blank" rel="noreferrer">Official source</a> · {rule.sourceVersion}{rule.lastVerified ? ` · checked ${rule.lastVerified}` : " · not yet re-checked by our team"}</p>
      </details>
    </article>; })}</div> : null}
  </Section>;
}

function HardshipRequest({ item, actor }: { item: AuditCase; actor: string }) {
  const h = item.assistance?.hardship;
  const [letter, setLetter] = useState<string | null>(null);
  return <Section title="Ask the hospital for a discount or charity review" hint="Share only what you choose. Income is left out unless you tick the box. MedAudit never sends this for you.">
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault(); const v = formValues(e.currentTarget);
      if (show(await act.saveHardshipRequest({ caseId: item.id, requestType: v.requestType as "discount", householdSize: v.householdSize ? Number(v.householdSize) : undefined, incomeBand: v.incomeBand as AssistanceAnswers["monthlyHouseholdIncome"], circumstances: v.circumstances, requestedRemedy: v.requestedRemedy, includeIncome: v.includeIncome === "on", letter: letter ?? undefined, actor }))) setLetter(null);
    }}>
      <Field label="What you are asking for"><select name="requestType" defaultValue={h?.requestType ?? "discount"} className={input}><option value="discount">A discount</option><option value="charity-review">Charity / free-treatment scheme review</option><option value="hardship-review">Financial hardship review</option></select></Field>
      <Field label="People in household (optional)"><input name="householdSize" type="number" min={1} max={30} defaultValue={h?.householdSize} className={input}/></Field>
      <div className="sm:col-span-2"><Field label="Your circumstances (in your words)"><textarea name="circumstances" required defaultValue={h?.circumstances} className={area} placeholder="e.g. I am the only earning member and the treatment costs were far above what we expected."/></Field></div>
      <div className="sm:col-span-2"><Field label="The outcome you would like"><input name="requestedRemedy" required defaultValue={h?.requestedRemedy} className={input} placeholder="e.g. a 30% reduction, or review under your charity scheme"/></Field></div>
      <Field label="Household income band"><select name="incomeBand" defaultValue={h?.incomeBand ?? ""} className={input}><option value="">—</option><option value="under-10k">Under ₹10,000 a month</option><option value="10k-25k">₹10,000–25,000</option><option value="25k-50k">₹25,000–50,000</option><option value="50k-1L">₹50,000–1,00,000</option><option value="over-1L">Over ₹1,00,000</option></select></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="includeIncome" defaultChecked={h?.includeIncome}/>Include my income band in the letter</label>
      {h ? <div className="sm:col-span-2"><Field label="Letter (you can edit it)"><textarea className={area + " min-h-64 font-mono text-xs"} value={letter ?? h.letter} onChange={(e) => setLetter(e.target.value)}/></Field></div> : null}
      <div className="flex flex-wrap gap-2 sm:col-span-2"><button className={primary}>{h ? "Save changes" : "Create draft letter"}</button>
        {h ? <><button type="button" className={secondary} onClick={() => copy(h.letter)}>Copy letter</button><button type="button" disabled={!!h.approvedAt} className={secondary} onClick={async () => show(await act.approveHardshipLetter({ caseId: item.id, actor }))}>{h.approvedAt ? `Approved ${h.approvedAt}` : "Approve final text"}</button></> : null}</div>
    </form>
  </Section>;
}

function PaymentPlanForm({ item, actor }: { item: AuditCase; actor: string }) {
  const plan = item.assistance?.paymentPlan;
  const docs = useStore().documents.filter((d) => d.caseId === item.id);
  const [draft, setDraft] = useState(() => ({ principal: String(plan?.principal ?? item.billAmount), months: String(plan?.months ?? 6), annualInterestPercent: String(plan?.annualInterestPercent ?? 0), upfrontFee: String(plan?.upfrontFee ?? 0), firstDueDate: plan?.firstDueDate ?? new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10) }));
  const preview = computePaymentPlan({ principal: Number(draft.principal), months: Number(draft.months), annualInterestPercent: Number(draft.annualInterestPercent), upfrontFee: Number(draft.upfrontFee), firstDueDate: draft.firstDueDate });
  const set = (k: keyof typeof draft) => (e: React.ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, [k]: e.target.value });
  return <Section title="Plan to pay in instalments" hint="An estimate to discuss with the hospital. The hospital or lender sets the real terms; get them in writing.">
    <div className="grid gap-3 sm:grid-cols-5">
      <Field label="Balance (₹)"><input type="number" min={1} value={draft.principal} onChange={set("principal")} className={input}/></Field>
      <Field label="Months"><input type="number" min={1} max={60} value={draft.months} onChange={set("months")} className={input}/></Field>
      <Field label="Interest % a year"><input type="number" min={0} max={36} step="0.1" value={draft.annualInterestPercent} onChange={set("annualInterestPercent")} className={input}/></Field>
      <Field label="Upfront fee (₹)"><input type="number" min={0} value={draft.upfrontFee} onChange={set("upfrontFee")} className={input}/></Field>
      <Field label="First payment"><input type="date" value={draft.firstDueDate} onChange={set("firstDueDate")} className={input}/></Field>
    </div>
    {"error" in preview ? <div className="mt-3"><Notice tone="warn">{preview.error}</Notice></div> : <div className="mt-4">
      <p className="text-sm"><b>{preview.months} × about {inr(preview.schedule[0].amount)}</b> · total {inr(preview.totalPayable)} (interest {inr(preview.totalInterest)}{preview.upfrontFee ? `, fee ${inr(preview.upfrontFee)}` : ""})</p>
      <ul className="mt-1 list-disc pl-5 text-xs text-[#718079]">{preview.assumptions.map((x) => <li key={x}>{x}</li>)}</ul>
      <details className="mt-2 text-xs"><summary className="cursor-pointer font-semibold text-[#164d40]">Show the schedule</summary><table className="mt-2 w-full text-left"><thead><tr className="text-[#718079]"><th>#</th><th>Due</th><th>Principal</th><th>Interest</th><th>Amount</th></tr></thead><tbody>{preview.schedule.map((r) => <tr key={r.number} className="border-t border-[#e8efeb]"><td>{r.number}</td><td>{r.dueDate}</td><td>{inr(r.principal)}</td><td>{inr(r.interest)}</td><td>{inr(r.amount)}</td></tr>)}</tbody></table></details>
      <button type="button" className={primary + " mt-3"} onClick={async () => show(await act.savePaymentPlan({ caseId: item.id, principal: Number(draft.principal), months: Number(draft.months), annualInterestPercent: Number(draft.annualInterestPercent), upfrontFee: Number(draft.upfrontFee), firstDueDate: draft.firstDueDate, actor }))}>{plan ? "Replace saved plan" : "Save plan and draft a request letter"}</button>
    </div>}
    {plan ? <div className="mt-5 rounded-xl border border-[#e8efeb] p-4">
      <div className="flex flex-wrap items-center gap-2"><b className="text-sm">Saved plan</b><Badge tone={plan.status === "agreed by provider" ? "ok" : plan.status === "declined by provider" ? "bad" : "warn"}>{plan.status}</Badge></div>
      <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-[#f8fbf9] p-3 text-xs">{plan.letter}</pre>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <button type="button" className={secondary} onClick={() => copy(plan.letter)}>Copy letter</button>
        <button type="button" className={secondary} onClick={async () => show(await act.updatePaymentPlanStatus({ caseId: item.id, status: "requested", actor }))}>I have sent the request</button>
        <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); const v = formValues(e.currentTarget); show(await act.updatePaymentPlanStatus({ caseId: item.id, status: "agreed by provider", providerConfirmationDocumentId: v.doc, actor })); }}>
          <Field label="Hospital's written confirmation (upload it under Documents first)"><select name="doc" required className={input}><option value="">Choose a document</option>{docs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
          <button className={primary}>Mark as agreed</button>
        </form>
        <button type="button" className={secondary} onClick={async () => show(await act.updatePaymentPlanStatus({ caseId: item.id, status: "declined by provider", actor }))}>Hospital declined</button>
      </div>
    </div> : null}
  </Section>;
}

function Scripts({ item }: { item: AuditCase }) {
  const store = useStore();
  const findings = store.findings.filter((f) => f.caseId === item.id && (f.status === "Approved" || f.status === "Amended"));
  const scripts = negotiationScripts(item, findings.map((f) => ({ description: f.title, amountAtIssue: f.amountAtIssue })));
  return <Section title="What to say when you call or visit" hint="Calm, factual scripts. Ask for every answer in writing, and note who you spoke to and when.">
    <div className="grid gap-3 md:grid-cols-2">{scripts.map((s) => <article key={s.id} className="rounded-xl border border-[#e8efeb] p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#718079]">{s.audience}</p>
      <p className="mt-1 font-semibold">{s.title}</p><p className="text-xs text-[#718079]">{s.when}</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">{s.lines.map((l) => <li key={l}>{l}</li>)}</ol>
      <p className="mt-2 text-xs text-[#9c4a3b]"><b>Avoid:</b> {s.avoid.join("; ")}.</p>
      <button type="button" className={secondary + " mt-3"} onClick={() => copy(s.lines.join("\n"))}>Copy script</button>
    </article>)}</div>
  </Section>;
}

function AssistedNegotiation({ item, actor, isOwner }: { item: AuditCase; actor: string; isOwner: boolean }) {
  const auths = item.negotiationAuthorizations ?? [];
  return <Section title="Let our team contact the hospital or insurer for you (pilot)" hint="Optional. You choose exactly who we may contact and about what, for a limited time. You can revoke it at any time. We never accept a settlement for you.">
    {auths.map((a) => <div key={a.id} className="mb-3 rounded-xl border border-[#e8efeb] p-3 text-sm"><p><b>{a.recipients.join(", ")}</b> about {a.scope.join("; ")} · until {a.expiresAt} {a.revokedAt ? <Badge tone="bad">revoked</Badge> : <Badge tone="ok">active</Badge>}</p>
      {!a.revokedAt && isOwner ? <button type="button" className={danger + " mt-2"} onClick={async () => show(await act.revokeNegotiationAuthorization({ caseId: item.id, authorizationId: a.id, actor }))}>Revoke</button> : null}</div>)}
    {(item.outboundCommunications ?? []).length ? <div className="mb-3"><b className="text-sm">What our team did</b><ul className="mt-1 space-y-1 text-xs">{item.outboundCommunications!.map((c) => <li key={c.id}>{c.at} · {c.channel} with {c.recipient} by {c.by}: {c.summary}</li>)}</ul></div> : null}
    {isOwner ? <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; const v = formValues(form); if (show(await act.grantNegotiationAuthorization({ caseId: item.id, recipients: v.recipients.split(","), scope: v.scope.split(";"), days: Number(v.days), signedName: v.signedName, feeDisclosureAccepted: v.fee === "on", actor }))) form.reset(); }}>
      <Field label="Who we may contact (comma-separated)"><input name="recipients" required defaultValue={item.hospital} className={input}/></Field>
      <Field label="For how many days"><input name="days" type="number" min={1} max={90} defaultValue={30} className={input}/></Field>
      <div className="sm:col-span-2"><Field label="What we may discuss (separate with ;)"><input name="scope" required className={input} placeholder="Explanation of disputed charges; corrected bill; payment plan"/></Field></div>
      <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" name="fee" required className="mt-1"/>I understand there is no success fee, and any expert-review fee is shown before I pay.</label>
      <Field label={`Sign by typing your full name (${item.patient})`}><input name="signedName" required className={input}/></Field>
      <div className="flex items-end"><button className={primary}>Sign authorization</button></div>
    </form> : null}
  </Section>;
}
