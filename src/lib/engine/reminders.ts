// Deadline and follow-up reminders (PRD FR-025, FR-035). Pure computation plus one server-only action that records
// each reminder once as an in-app notification; the server then delivers it by the person's chosen channels.
import { getSnapshot, mutateStore, now, dateOnly, type ActionResult, type StoreSnapshot } from "./store-core.ts";
import { escalationSteps, addDays } from "../escalation.ts";

export interface Reminder { id: string; caseId: string; recipientId: string; title: string; text: string }
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const CLOSED = ["Resolved", "Closed — No Action"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "23 Nov 2026" (or "23 Nov 2026, 09:40") → "2026-11-23". */
export function isoDay(display?: string) {
  const m = /^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})/.exec(display?.trim() ?? "");
  const month = m ? MONTHS.indexOf(m[2]) : -1;
  return m && month >= 0 ? `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}` : undefined;
}

/** Pure: reminders due on `today` (YYYY-MM-DD, India time). Ids are deterministic so each is sent once. */
export function computeReminders(snap: Pick<StoreSnapshot, "cases" | "deadlineRules">, today: string): Reminder[] {
  const out: Reminder[] = [];
  for (const item of snap.cases) {
    if (CLOSED.includes(item.status) || item.deletedAt) continue;
    const push = (key: string, title: string, text: string) => out.push({ id: `REM-${item.id}-${key}`, caseId: item.id, recipientId: item.ownerId, title, text });
    // Escalation dates from the admin-maintained deadline rules.
    if (item.claimTimeline) {
      for (const step of escalationSteps(item, item.claimTimeline, snap.deadlineRules, today)) {
        if (!step.date) continue;
        const left = daysBetween(today, step.date);
        if (step.key === "insurer-reply" && step.state === "due" && left >= -1 && left <= 0) push(`reply-overdue-${step.date}`, "The insurer's reply is overdue", "The response target for your grievance has passed. Open your case to see the next options.");
        if (step.key === "ombudsman" && step.state === "available" && [30, 7, 1].includes(left)) push(`ombudsman-${left}-${step.date}`, `Ombudsman time limit in ${left} day(s)`, "The calculated last day to complain to the Insurance Ombudsman is approaching. Open your case for details.");
        if (step.key === "ombudsman" && step.state === "waiting" && left === 0) push(`ombudsman-opens-${step.date}`, "The Ombudsman route may now be open", "Based on the dates you recorded, you may now be able to complain to the Insurance Ombudsman.");
      }
    }
    // Something waiting on the patient for three days.
    const lastUpdate = isoDay(item.lastUpdated);
    if (lastUpdate && ["Needs User Confirmation", "More Information Required"].includes(item.status)) {
      const waited = daysBetween(lastUpdate, today);
      if (waited === 3 || waited === 10) push(`waiting-${item.status === "More Information Required" ? "info" : "confirm"}-${lastUpdate}-${waited}`, item.status === "More Information Required" ? "We still need a document from you" : "Please confirm your bill lines", "Your case is waiting for you. Open it to continue.");
    }
    // Agreed payment-plan instalments: three days before each due date.
    const plan = item.assistance?.paymentPlan;
    if (plan?.status === "agreed by provider") for (const row of plan.schedule) if (daysBetween(today, row.dueDate) === 3) push(`instalment-${row.number}-${row.dueDate}`, `Instalment ${row.number} due on ${row.dueDate}`, "A payment-plan instalment is due in 3 days.");
  }
  return out;
}

/** Server-only (daily cron): stores today's reminders as notifications, skipping any already recorded. */
export function recordReminders(input: { today: string }): ActionResult & { created?: number } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.today ?? "")) return { ok: false, message: "today must be YYYY-MM-DD" };
  const due = computeReminders(getSnapshot(), input.today);
  const existing = new Set(getSnapshot().notifications.map((n) => n.id));
  const fresh = due.filter((r) => !existing.has(r.id));
  if (fresh.length) mutateStore((draft) => {
    for (const r of fresh) draft.notifications.unshift({ id: r.id, caseId: r.caseId, title: r.title, text: r.text, unread: true, date: dateOnly(now()), recipientId: r.recipientId });
  });
  return { ok: true, message: `${fresh.length} reminder(s) recorded`, created: fresh.length };
}
export { addDays };
