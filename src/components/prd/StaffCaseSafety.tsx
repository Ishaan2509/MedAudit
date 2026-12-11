"use client";
// Staff view of urgent safety concerns, patient assistance status and (flagged) outbound communication log.
import { act } from "@/lib/actions";
import type { AuditCase } from "@/lib/engine/store-core";
import { negotiationEnabled } from "@/lib/engine/assistance";
import { StaffPaymentControls } from "./PaymentPanel";
import { Badge, Field, Notice, area, formValues, input, primary, show } from "./ui";

export function StaffCaseSafety({ item, actor }: { item: AuditCase; actor: string }) {
  const flags = item.safetyFlags ?? [];
  const active = (item.negotiationAuthorizations ?? []).filter((a) => !a.revokedAt && a.expiresAt >= new Date().toISOString().slice(0, 10));
  const plan = item.assistance?.paymentPlan; const hardship = item.assistance?.hardship;
  if (!flags.length && !active.length && !plan && !hardship && !item.payment) return null;
  return <div className="space-y-3">
    <StaffPaymentControls item={item} actor={actor}/>
    {flags.map((f) => <div key={f.id} className={`rounded-xl border p-3 text-sm ${f.status === "Open" ? "border-[#f0c6bd] bg-[#fdf3f1]" : "border-[#e8efeb]"}`}>
      <p><b>{f.kind}</b> <Badge tone={f.status === "Open" ? "bad" : "ok"}>{f.status}</Badge> <span className="text-xs text-[#718079]">by {f.raisedBy}, {f.raisedAt}</span></p>
      <p className="mt-1">{f.detail}</p>
      {f.status === "Open" ? <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); show(await act.handleSafetyFlag({ caseId: item.id, flagId: f.id, note: formValues(e.currentTarget).note, actor })); }}><input name="note" required aria-label="What was done" placeholder="What was done (call made, escalated, advice given)" className={input}/><button className={primary}>Mark handled</button></form>
        : <p className="mt-1 text-xs text-[#718079]">Handled by {f.handledBy}: {f.handlingNote}</p>}
    </div>)}
    {plan || hardship ? <Notice>Patient assistance: {hardship ? `hardship request (${hardship.requestType}${hardship.approvedAt ? ", approved" : ", draft"})` : ""}{hardship && plan ? " · " : ""}{plan ? `payment plan ${plan.months} × ₹${plan.schedule[0]?.amount} (${plan.status})` : ""}</Notice> : null}
    {negotiationEnabled() && active.length ? <form className="grid gap-2 rounded-xl border border-[#e8efeb] p-3 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; const v = formValues(form); if (show(await act.recordOutboundCommunication({ caseId: item.id, authorizationId: v.auth, channel: v.channel as "Phone", recipient: v.recipient, summary: v.summary, actor }))) form.reset(); }}>
      <p className="text-sm font-semibold sm:col-span-2">Log a contact made on the patient&apos;s behalf</p>
      <Field label="Authorization"><select name="auth" className={input}>{active.map((a) => <option key={a.id} value={a.id}>{a.recipients.join(", ")} · until {a.expiresAt}</option>)}</select></Field>
      <Field label="Channel"><select name="channel" className={input}><option>Phone</option><option>Email</option><option>Letter</option><option>In person</option><option>Portal</option></select></Field>
      <Field label="Recipient (must be authorized)"><input name="recipient" required className={input}/></Field>
      <div className="sm:col-span-2"><Field label="What was said or sent"><textarea name="summary" required className={area}/></Field></div>
      <button className={primary}>Record</button>
    </form> : null}
  </div>;
}
