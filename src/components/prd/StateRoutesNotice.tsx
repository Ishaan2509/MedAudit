"use client";
// PRD §2.2 / §10.4: state-specific complaint routes are shown only for states counsel has approved (enabled).
import { useStore } from "@/lib/store";
import { NATIONAL_CONSUMER_ROUTES } from "@/lib/engine/state-routes-data";
import { Section } from "./ui";

export function StateRoutesNotice({ state }: { state?: string }) {
  const route = (useStore().stateRoutes ?? []).find((entry) => entry.enabled && entry.state === state);
  return <Section title="Where you can raise a complaint" hint="MedAudit does not file complaints for you. These are the official routes; you decide whether to use them.">
    {route ? <div className="mb-4 rounded-xl border border-[#e8efeb] p-4 text-sm">
      <p className="font-semibold">{route.state}</p>
      <p className="mt-1 text-[#52635d]">{route.ceaStatus}{route.stateLaw ? ` · ${route.stateLaw}` : ""}{route.healthAuthority ? ` · ${route.healthAuthority}` : ""}</p>
      {route.rateDisclosureRule ? <p className="mt-1 text-[#52635d]">{route.rateDisclosureRule}</p> : null}
      <ul className="mt-2 list-disc pl-5">{route.grievanceChannels.map((c) => <li key={c.name}>{c.url ? <a className="text-[#1e7a5f] underline" href={c.url} target="_blank" rel="noreferrer">{c.name}</a> : c.name}{c.phone ? ` · ${c.phone}` : ""}{c.note ? ` — ${c.note}` : ""}</li>)}</ul>
      <p className="mt-2 text-xs text-[#718079]">Checked {route.lastVerified}; approved for display by {route.counselApprovedBy}.</p>
    </div> : <p className="mb-4 text-sm text-[#65756f]">State-specific hospital complaint routes{state ? ` for ${state}` : ""} are not shown yet while we confirm them with legal review. The national routes below apply everywhere.</p>}
    <ul className="space-y-2 text-sm">{NATIONAL_CONSUMER_ROUTES.map((r) => <li key={r.name}><a className="font-medium text-[#1e7a5f] underline" href={r.url} target="_blank" rel="noreferrer">{r.name}</a>{r.phone ? ` · call ${r.phone}` : ""}<span className="block text-xs text-[#718079]">{r.note}</span></li>)}</ul>
  </Section>;
}
