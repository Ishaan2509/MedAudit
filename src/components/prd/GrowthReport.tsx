"use client";
// Sign-ups and conversions per day, from the server's own records (GET /admin/reports/acquisition).
// Counts everyone, including visitors who declined analytics cookies; Google Analytics covers traffic sources.
import { useEffect, useState } from "react";
import { API_MODE, apiCall } from "@/lib/remote";

interface Day { day: string; signUps: number; signUpsGoogle: number; signUpsEmail: number; casesSubmitted: number; feesPaid: number; feeRevenue: number; feedback: number }
interface Report { from: string; to: string; days: Day[]; totals: Omit<Day, "day">; signUpToCase?: number; allTime: { patients: number; cases: number; feesPaid: number } }

const inr = (v: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v);
const PERIODS = [7, 30, 90] as const;

function Tile({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return <div className="surface p-4"><p className="text-xs text-[#718079]">{label}</p><p className="mt-1 text-2xl font-semibold text-[#164d40]">{value}</p>{hint ? <p className="mt-1 text-xs text-[#718079]">{hint}</p> : null}</div>;
}

export function GrowthReport() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!API_MODE) return;
    let live = true;
    void apiCall<Report>(`/admin/reports/acquisition?days=${days}`, { cache: "no-store" }).then((reply) => {
      if (!live) return;
      if (reply.data) { setReport(reply.data); setError(undefined); } else setError(reply.message ?? "The growth report could not be loaded");
    });
    return () => { live = false; };
  }, [days]);

  const header = <div className="flex flex-wrap items-end justify-between gap-3">
    <div><h2 className="font-serif text-2xl font-semibold text-[#164d40]">Growth</h2><p className="text-sm text-[#718079]">New accounts and conversions per day (India time). Also emailed each morning to REPORT_EMAILS.</p></div>
    {API_MODE ? <div className="flex gap-1 rounded-xl border border-[#dce7e1] bg-white p-1" role="group" aria-label="Period">{PERIODS.map((p) => <button key={p} type="button" aria-pressed={p === days} onClick={() => setDays(p)} className={`rounded-lg px-3 py-1 text-sm ${p === days ? "bg-[#164d40] text-white" : "text-[#52635d]"}`}>{p} days</button>)}</div> : null}
  </div>;

  if (!API_MODE) return <section className="space-y-3">{header}<p className="surface p-4 text-sm text-[#718079]">The growth report reads real accounts, so it appears only when the site runs with the API (NEXT_PUBLIC_DATA_ADAPTER=api).</p></section>;
  if (error) return <section className="space-y-3">{header}<p className="surface p-4 text-sm text-[#b42318]" role="alert">{error}</p></section>;
  if (!report) return <section className="space-y-3">{header}<p className="surface p-4 text-sm text-[#718079]" role="status">Loading…</p></section>;

  const t = report.totals;
  const max = Math.max(1, ...report.days.map((d) => Math.max(d.signUps, d.casesSubmitted)));
  return <section className="space-y-4">
    {header}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Tile label="New accounts" value={t.signUps} hint={`${t.signUpsGoogle} with Google · ${t.signUpsEmail} with email`} />
      <Tile label="Bills submitted" value={t.casesSubmitted} hint={report.signUpToCase === undefined ? "No new accounts in this period" : `${Math.round(report.signUpToCase * 100)}% of new accounts submitted a bill`} />
      <Tile label="Expert-review fees paid" value={t.feesPaid} hint={`${inr(t.feeRevenue)} collected`} />
      <Tile label="Feedback received" value={t.feedback} hint={`All time: ${report.allTime.patients} patients · ${report.allTime.cases} cases`} />
    </div>
    <div className="surface overflow-x-auto p-5">
      <div className="mb-3 flex gap-4 text-xs text-[#52635d]"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#1e7a5f]" />New accounts</span><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#c9a227]" />Bills submitted</span></div>
      <div className="flex h-40 items-end gap-[3px]" role="img" aria-label={`New accounts and bills submitted per day from ${report.from} to ${report.to}`}>
        {report.days.map((d) => <div key={d.day} className="flex h-full min-w-[6px] flex-1 items-end gap-[1px]" title={`${d.day}: ${d.signUps} new accounts, ${d.casesSubmitted} bills, ${d.feesPaid} fees`}>
          <span className="block flex-1 rounded-t-sm bg-[#1e7a5f]" style={{ height: `${(d.signUps / max) * 100}%`, minHeight: d.signUps ? 2 : 0 }} />
          <span className="block flex-1 rounded-t-sm bg-[#c9a227]" style={{ height: `${(d.casesSubmitted / max) * 100}%`, minHeight: d.casesSubmitted ? 2 : 0 }} />
        </div>)}
      </div>
      <div className="mt-2 flex justify-between text-xs text-[#718079]"><span>{report.from}</span><span>{report.to}</span></div>
    </div>
  </section>;
}
