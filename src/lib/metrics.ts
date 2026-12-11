// Product and quality KPIs (PRD success metrics), computed from the workflow state. Pure; used by the staff dashboard.
import type { StoreSnapshot } from "./engine/store-core.ts";
import { isoDay } from "./engine/reminders.ts";

const day = (value?: string) => (value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : isoDay(value));
const daysBetween = (a?: string, b?: string) => (a && b ? (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000 : undefined);
const median = (values: number[]) => { if (!values.length) return undefined; const s = [...values].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const ratio = (n: number, d: number) => (d ? n / d : undefined);

export interface Metrics {
  cases: { total: number; active: number; published: number; deleted: number; byStatus: Array<[string, number]> };
  turnaround: { medianDaysToReport?: number; withinSevenDays?: number; reports: number };
  extraction: { lines: number; needingConfirmation?: number; correctedByPatient?: number; aiRead: number };
  findings: { reviewed: number; confirmedRate?: number; rejectedRate?: number; falsePositiveReports: number };
  outcomes: { recorded: number; resolvedInFavour: number; amountRecovered: number };
  feedback: { total: number; byType: Array<[string, number]> };
  operations: { openSafetyFlags: number; onLegalHold: number; unassigned: number; feesPaid: number; feesWaived: number; feesDue: number };
}

export function computeMetrics(snap: Pick<StoreSnapshot, "cases" | "lineItems" | "findings" | "reportSnapshots" | "feedback">): Metrics {
  const cases = snap.cases.filter((c) => !c.deletedAt);
  const byStatus = new Map<string, number>();
  for (const c of cases) byStatus.set(c.status, (byStatus.get(c.status) ?? 0) + 1);
  const firstReport = new Map<string, string>();
  for (const r of snap.reportSnapshots) { const d = day(r.approvedAt); if (d && (!firstReport.has(r.caseId) || d < firstReport.get(r.caseId)!)) firstReport.set(r.caseId, d); }
  const turnarounds = cases.flatMap((c) => { const t = daysBetween(day(c.submittedAt), firstReport.get(c.id)); return t !== undefined && t >= 0 ? [t] : []; });
  const lines = snap.lineItems.filter((l) => !l.demoGenerated);
  const reviewed = snap.findings.filter((f) => ["Approved", "Amended", "Rejected"].includes(f.status));
  const outcomes = cases.filter((c) => c.outcome);
  const favourable = outcomes.filter((c) => /reduc|refund|correct|paid|settled|waived|in favour/i.test(c.outcome!.value));
  const feedback = snap.feedback ?? [];
  const fbTypes = new Map<string, number>();
  for (const f of feedback) fbTypes.set(f.type, (fbTypes.get(f.type) ?? 0) + 1);
  return {
    cases: { total: cases.length, active: cases.filter((c) => !["Resolved", "Closed — No Action", "Intake Rejected", "Draft"].includes(c.status)).length, published: cases.filter((c) => c.reportApproved).length, deleted: snap.cases.length - cases.length, byStatus: [...byStatus.entries()].sort((a, b) => b[1] - a[1]) },
    turnaround: { medianDaysToReport: median(turnarounds), withinSevenDays: ratio(turnarounds.filter((t) => t <= 7).length, turnarounds.length), reports: turnarounds.length },
    extraction: { lines: lines.length, needingConfirmation: ratio(lines.filter((l) => l.status !== "Verified" || l.confirmedByUser).length, lines.length), correctedByPatient: ratio(lines.filter((l) => l.correctedQuantity !== undefined || (l.confirmedValue !== undefined && l.confirmedValue !== l.ocrValue)).length, lines.length), aiRead: lines.filter((l) => !l.demoGenerated && l.confidence !== undefined).length },
    findings: { reviewed: reviewed.length, confirmedRate: ratio(reviewed.filter((f) => f.status !== "Rejected").length, reviewed.length), rejectedRate: ratio(reviewed.filter((f) => f.status === "Rejected").length, reviewed.length), falsePositiveReports: feedback.filter((f) => f.type === "False positive").length },
    outcomes: { recorded: outcomes.length, resolvedInFavour: favourable.length, amountRecovered: outcomes.reduce((sum, c) => sum + Math.max(0, (c.billAmount ?? 0) - (c.outcome!.finalAmount ?? c.billAmount ?? 0)), 0) },
    feedback: { total: feedback.length, byType: [...fbTypes.entries()].sort((a, b) => b[1] - a[1]) },
    operations: {
      openSafetyFlags: cases.reduce((n, c) => n + (c.safetyFlags ?? []).filter((f) => f.status === "Open").length, 0),
      onLegalHold: cases.filter((c) => c.legalHold).length,
      unassigned: cases.filter((c) => !c.assignedStaffIds?.length && !["Resolved", "Closed — No Action", "Intake Rejected", "Draft"].includes(c.status)).length,
      feesPaid: cases.filter((c) => c.payment?.status === "paid").length, feesWaived: cases.filter((c) => c.payment?.status === "waived").length, feesDue: cases.filter((c) => c.payment?.status === "due").length,
    },
  };
}
