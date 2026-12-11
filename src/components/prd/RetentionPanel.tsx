"use client";
// Retention schedule, legal holds and compliance deletion (PRD privacy and retention requirements).
import { act } from "@/lib/actions";
import { useStore } from "@/lib/store";
import { Badge, Field, Section, danger, formValues, input, primary, secondary, show } from "./ui";

export function RetentionPanel({ actor }: { actor: string }) {
  const store = useStore();
  const held = store.cases.filter((c) => c.legalHold && !c.deletedAt);
  const live = store.cases.filter((c) => !c.deletedAt);
  return <div className="space-y-6">
    <Section title="Retention schedule" hint="Applied every night by the scheduler. Cases on legal hold are never deleted. A deleted case leaves only a record with no personal details.">
      <div className="space-y-3">{(store.retentionRules ?? []).map((rule) => <form key={rule.id} className="grid gap-2 rounded-xl border border-[#e8efeb] p-4 sm:grid-cols-[1fr_140px_auto_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); const v = formValues(e.currentTarget); show(await act.updateRetentionRule({ ruleId: rule.id, days: Number(v.days), active: v.active === "on", actor })); }}>
        <div><p className="font-semibold capitalize">{rule.category}</p><p className="text-xs text-[#718079]">{rule.description}</p>{rule.updatedBy ? <p className="text-xs text-[#718079]">Changed by {rule.updatedBy}, {rule.updatedAt}</p> : null}</div>
        <Field label="Days"><input name="days" type="number" min={30} max={3650} defaultValue={rule.days} className={input}/></Field>
        <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={rule.active}/>Active</label>
        <button className={secondary}>Save</button>
      </form>)}</div>
    </Section>
    <Section title="Legal holds" hint="Place a hold when a case is part of a dispute, complaint or legal request. Holds block both scheduled deletion and patient deletion requests.">
      {held.length ? <ul className="mb-4 space-y-2">{held.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e8efeb] p-3 text-sm"><span><b>{c.id}</b> · {c.legalHold!.reason} <span className="text-xs text-[#718079]">({c.legalHold!.by}, {c.legalHold!.at})</span></span><button type="button" className={secondary} onClick={async () => show(await act.setLegalHold({ caseId: c.id, hold: false, reason: "Released", actor }))}>Release</button></li>)}</ul> : <p className="mb-4 text-sm text-[#718079]">No cases are on hold.</p>}
      <form className="grid gap-2 sm:grid-cols-[220px_1fr_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; const v = formValues(form); if (show(await act.setLegalHold({ caseId: v.caseId, hold: true, reason: v.reason, actor }))) form.reset(); }}>
        <Field label="Case"><select name="caseId" required className={input}>{live.map((c) => <option key={c.id} value={c.id}>{c.id} · {c.patient}</option>)}</select></Field>
        <Field label="Reason"><input name="reason" required className={input}/></Field>
        <button className={primary}>Place hold</button>
      </form>
    </Section>
    <Section title="Delete a case now" hint="For a verified erasure request received outside the app. Files and personal details are deleted permanently; this cannot be undone.">
      <form className="grid gap-2 sm:grid-cols-[220px_1fr_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; const v = formValues(form); if (!window.confirm(`Permanently delete case ${v.caseId} and its files? This cannot be undone.`)) return; if (show(await act.purgeCaseNow({ caseId: v.caseId, reason: v.reason, actor }))) form.reset(); }}>
        <Field label="Case"><select name="caseId" required className={input}>{live.filter((c) => !c.legalHold).map((c) => <option key={c.id} value={c.id}>{c.id} · {c.patient}</option>)}</select></Field>
        <Field label="Reason (recorded in the audit log)"><input name="reason" required className={input}/></Field>
        <button className={danger}>Delete permanently</button>
      </form>
      <p className="mt-3 text-xs text-[#718079]">Deleted cases kept as records: {store.cases.filter((c) => c.deletedAt).length} <Badge>no personal details</Badge></p>
    </Section>
  </div>;
}
