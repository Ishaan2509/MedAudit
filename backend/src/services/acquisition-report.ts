/**
 * User acquisition and conversion figures per day (India time), read from our own records: accounts, cases, payments
 * and feedback. This works without Google Analytics and counts every person, including those who declined cookies.
 * Pure functions, so the admin report, the daily email and the tests all share one calculation.
 */
import type { UserRecord } from "../store/user-store.js";
import type { StoreSnapshot } from "../../../src/lib/engine/store-core.ts";
import { isoDay } from "../../../src/lib/engine/reminders.ts";

export interface DayFigures {
  day: string; // YYYY-MM-DD, India time
  signUps: number;
  signUpsGoogle: number;
  signUpsEmail: number;
  casesSubmitted: number;
  feesPaid: number;
  feeRevenue: number; // INR
  feedback: number;
}

export interface AcquisitionReport {
  from: string;
  to: string;
  days: DayFigures[];
  totals: Omit<DayFigures, "day">;
  /** Share of accounts created in the period that submitted at least one case in the period. */
  signUpToCase?: number;
  allTime: { patients: number; cases: number; feesPaid: number };
}

const IST_OFFSET_MS = 5.5 * 3_600_000;
/** YYYY-MM-DD in India time for a millisecond timestamp. */
export const istDay = (ms: number) => new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
const shiftDay = (day: string, by: number) => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
/** Our records store display dates such as "22 Nov 2026, 09:40" (India time); some newer fields are ISO. */
const dayOf = (value?: string) => (value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : isoDay(value));

type Snapshot = Pick<StoreSnapshot, "cases" | "feedback">;

/** Figures for the `days` days ending on `to` (inclusive; default: today in India). */
export function computeAcquisition(users: UserRecord[], snapshot: Snapshot, options: { days?: number; to?: string; now?: number } = {}): AcquisitionReport {
  const count = Math.min(Math.max(Math.floor(options.days ?? 30), 1), 366);
  const to = options.to ?? istDay(options.now ?? Date.now());
  const from = shiftDay(to, -(count - 1));
  const empty = (day: string): DayFigures => ({ day, signUps: 0, signUpsGoogle: 0, signUpsEmail: 0, casesSubmitted: 0, feesPaid: 0, feeRevenue: 0, feedback: 0 });
  const byDay = new Map<string, DayFigures>();
  for (let index = 0; index < count; index++) { const day = shiftDay(from, index); byDay.set(day, empty(day)); }
  const bucket = (day?: string) => (day ? byDay.get(day) : undefined);

  const patients = users.filter((user) => user.role === "patient");
  const newAccounts = new Set<string>();
  for (const user of patients) {
    const row = bucket(istDay(user.createdAt));
    if (!row) continue;
    row.signUps++;
    if (user.googleSub && !user.passwordHash) row.signUpsGoogle++; else row.signUpsEmail++;
    newAccounts.add(user.id);
  }

  const submitted = snapshot.cases.filter((item) => item.status !== "Draft");
  const convertedAccounts = new Set<string>();
  for (const item of submitted) {
    const row = bucket(dayOf(item.submittedAt));
    if (!row) continue;
    row.casesSubmitted++;
    if (newAccounts.has(item.ownerId)) convertedAccounts.add(item.ownerId);
  }
  let paidAllTime = 0;
  for (const item of snapshot.cases) {
    if (item.payment?.status !== "paid") continue;
    paidAllTime++;
    const row = bucket(dayOf(item.payment.paidAt));
    if (row) { row.feesPaid++; row.feeRevenue += item.payment.amount; }
  }
  for (const entry of snapshot.feedback ?? []) { const row = bucket(dayOf(entry.submittedAt)); if (row) row.feedback++; }

  const days = [...byDay.values()];
  const totals = days.reduce((sum, row) => {
    for (const key of Object.keys(sum) as Array<keyof typeof sum>) sum[key] += row[key];
    return sum;
  }, { signUps: 0, signUpsGoogle: 0, signUpsEmail: 0, casesSubmitted: 0, feesPaid: 0, feeRevenue: 0, feedback: 0 });
  return {
    from, to, days, totals,
    signUpToCase: newAccounts.size ? convertedAccounts.size / newAccounts.size : undefined,
    allTime: { patients: patients.length, cases: submitted.filter((item) => !item.deletedAt).length, feesPaid: paidAllTime },
  };
}

const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

/** The daily email: yesterday's figures, then the last 7 days. `week` must end on the same day as `yesterday`. */
export function dailyReportEmail(yesterday: DayFigures, week: AcquisitionReport, link?: string) {
  const rows: Array<[string, string, string]> = [
    ["New accounts", String(yesterday.signUps), String(week.totals.signUps)],
    ["  with Google / email", `${yesterday.signUpsGoogle} / ${yesterday.signUpsEmail}`, `${week.totals.signUpsGoogle} / ${week.totals.signUpsEmail}`],
    ["Bills submitted for audit", String(yesterday.casesSubmitted), String(week.totals.casesSubmitted)],
    ["Expert-review fees paid", `${yesterday.feesPaid} (${inr(yesterday.feeRevenue)})`, `${week.totals.feesPaid} (${inr(week.totals.feeRevenue)})`],
    ["Feedback received", String(yesterday.feedback), String(week.totals.feedback)],
  ];
  const conversion = week.signUpToCase === undefined ? "no new accounts" : `${Math.round(week.signUpToCase * 100)}%`;
  const text = [
    `Daavios daily report for ${yesterday.day} (India time)`,
    "",
    ...rows.map(([label, day, total]) => `${label}: ${day} yesterday, ${total} in the last 7 days`),
    "",
    `New accounts in the last 7 days that submitted a bill: ${conversion}`,
    `All time: ${week.allTime.patients} patient accounts, ${week.allTime.cases} cases, ${week.allTime.feesPaid} fees paid`,
    link ? `\nFull report: ${link}` : "",
  ].join("\n");
  const cell = "padding:6px 10px;border-bottom:1px solid #e3ebe7";
  const html = `<!DOCTYPE html><html><body style="font-family:Helvetica,Arial,sans-serif;color:#26352f;background:#f4f7f5;padding:24px">
<div style="max-width:560px;margin:auto;background:#fff;border-radius:14px;padding:24px">
<h2 style="margin:0 0 4px;color:#164d40">Daily report</h2><p style="margin:0 0 16px;color:#65756f">${escapeHtml(yesterday.day)} (India time)</p>
<table cellspacing="0" style="width:100%;font-size:14px;border-collapse:collapse"><tr><th style="${cell};text-align:left"></th><th style="${cell};text-align:right">Yesterday</th><th style="${cell};text-align:right">Last 7 days</th></tr>
${rows.map(([label, day, total]) => `<tr><td style="${cell}">${escapeHtml(label.trim())}</td><td style="${cell};text-align:right">${escapeHtml(day)}</td><td style="${cell};text-align:right">${escapeHtml(total)}</td></tr>`).join("")}
</table>
<p style="font-size:14px">New accounts in the last 7 days that submitted a bill: <b>${escapeHtml(conversion)}</b></p>
<p style="font-size:13px;color:#65756f">All time: ${week.allTime.patients} patient accounts, ${week.allTime.cases} cases, ${week.allTime.feesPaid} fees paid.</p>
${link ? `<p><a href="${escapeHtml(link)}" style="color:#1e7a5f;font-weight:bold">Open the full report</a></p>` : ""}
</div></body></html>`;
  return { subject: `Daavios daily report ${yesterday.day}: ${yesterday.signUps} sign-ups, ${yesterday.casesSubmitted} bills`, text, html };
}
