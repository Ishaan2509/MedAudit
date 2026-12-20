"use client";
// Product and quality metrics (PRD success metrics). Figures come from the cases this staff member can see.
import { useStore } from "@/lib/store";
import { computeMetrics } from "@/lib/metrics";
import { GrowthReport } from "@/components/prd/GrowthReport";

const pct = (v?: number) => (v === undefined ? "—" : `${Math.round(v * 100)}%`);
const inr = (v: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v);

function Tile({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return <div className="surface p-4"><p className="text-xs text-[#718079]">{label}</p><p className="mt-1 text-2xl font-semibold text-[#164d40]">{value}</p>{hint ? <p className="mt-1 text-xs text-[#718079]">{hint}</p> : null}</div>;
}
function Bars({ title, rows }: { title: string; rows: Array<[string, number]> }) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return <section className="surface p-5"><h2 className="font-semibold">{title}</h2>{rows.length ? <ul className="mt-4 space-y-2">{rows.map(([label, n]) => <li key={label} className="grid grid-cols-[180px_1fr_40px] items-center gap-3 text-sm"><span className="truncate text-[#52635d]">{label}</span><span className="h-2.5 rounded-full bg-[#edf2f0]"><span className="block h-2.5 rounded-full bg-[#1e7a5f]" style={{ width: `${(n / max) * 100}%` }}/></span><span className="text-right tabular-nums">{n}</span></li>)}</ul> : <p className="mt-3 text-sm text-[#718079]">No data yet.</p>}</section>;
}

export default function MetricsPage() {
  const m = computeMetrics(useStore());
  return <div className="mx-auto max-w-[1200px] space-y-6">
    <header><p className="text-sm text-[#718079]">Product and quality</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Metrics</h1></header>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Tile label="Cases (active)" value={`${m.cases.total} (${m.cases.active})`} hint={`${m.cases.published} with a published report`}/>
      <Tile label="Median days to report" value={m.turnaround.medianDaysToReport ?? "—"} hint={`${pct(m.turnaround.withinSevenDays)} within 7 days · ${m.turnaround.reports} reports`}/>
      <Tile label="Findings upheld by reviewers" value={pct(m.findings.confirmedRate)} hint={`${m.findings.reviewed} reviewed · ${m.findings.falsePositiveReports} false-positive reports from patients`}/>
      <Tile label="Outcomes in the patient's favour" value={`${m.outcomes.resolvedInFavour} / ${m.outcomes.recorded}`} hint={`${inr(m.outcomes.amountRecovered)} reduction recorded`}/>
      <Tile label="Bill lines needing the patient" value={pct(m.extraction.needingConfirmation)} hint={`${m.extraction.lines} lines read`}/>
      <Tile label="Lines corrected by patients" value={pct(m.extraction.correctedByPatient)} hint="Lower is better (extraction accuracy)"/>
      <Tile label="Open safety concerns" value={m.operations.openSafetyFlags} hint={`${m.operations.onLegalHold} on legal hold · ${m.operations.unassigned} unassigned`}/>
      <Tile label="Expert-review fees" value={`${m.operations.feesPaid} paid`} hint={`${m.operations.feesDue} due · ${m.operations.feesWaived} waived`}/>
    </div>
    <div className="grid gap-6 lg:grid-cols-2"><Bars title="Cases by status" rows={m.cases.byStatus}/><Bars title="Patient feedback by type" rows={m.feedback.byType}/></div>
    <GrowthReport/>
    <p className="text-xs text-[#718079]">Extraction accuracy against labelled bills is measured separately with <code>npm run eval:extraction</code>.</p>
  </div>;
}
