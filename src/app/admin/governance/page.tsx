"use client";
// Legal routes by state (shown to patients only after counsel approval), scheme registry checks, service notice,
// retention schedule and legal holds (PRD §2.2, §10.4, FR-030, data retention).
import { useState } from "react";
import { act } from "@/lib/actions";
import { useStore } from "@/lib/store";
import { useSession } from "@/lib/session";
import { Badge, Field, Notice, Section, area, danger, formValues, input, primary, secondary, show } from "@/components/prd/ui";
import { RetentionPanel } from "@/components/prd/RetentionPanel";
import type { StateLegalRoute } from "@/lib/engine/prd-types";

const lines = (value: string) => value.split("\n").map((v) => v.trim()).filter(Boolean);

export default function GovernancePage() {
  const store = useStore();
  const session = useSession();
  const actor = session?.name ?? "Administrator";
  const [tab, setTab] = useState<"states" | "schemes" | "notice" | "retention">("states");
  return <div className="mx-auto max-w-[1200px]">
    <header><p className="text-sm text-[#718079]">Compliance and administration</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Governance</h1></header>
    <div className="mt-4 flex flex-wrap gap-1" role="tablist">{([["states", "State legal routes"], ["schemes", "Scheme registry"], ["retention", "Retention & legal hold"], ["notice", "Service notice"]] as const).map(([key, label]) => <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`rounded-lg px-3 py-2 text-sm ${tab === key ? "bg-[#edf7f2] font-semibold text-[#164d40]" : "text-[#718079]"}`}>{label}</button>)}</div>
    <div className="mt-6">
      {tab === "states" ? <StateRoutes routes={store.stateRoutes ?? []} actor={actor}/> : null}
      {tab === "schemes" ? <Schemes actor={actor}/> : null}
      {tab === "retention" ? <RetentionPanel actor={actor}/> : null}
      {tab === "notice" ? <ServiceNoticeForm actor={actor}/> : null}
    </div>
  </div>;
}

function StateRoutes({ routes, actor }: { routes: StateLegalRoute[]; actor: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const enabled = routes.filter((r) => r.enabled).length;
  return <Section title="State and UT legal routes" hint={<>Hospital-complaint routes differ by state. Each row stays hidden from patients until it has official sources, a check date, and an approval recorded by someone other than the last editor (legal counsel review). {enabled} of {routes.length} are shown to patients.</>}>
    <Notice tone="warn">Starting data: the Clinical Establishments Act adoption list was checked on clinicalestablishments.mohfw.gov.in (12 Dec 2026). Other state laws are marked “to confirm”. Do not approve a state without counsel’s review.</Notice>
    <div className="mt-4 divide-y divide-[#edf2f0] rounded-xl border border-[#e8efeb]">{routes.map((r) => <div key={r.id} className="p-3">
      <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
        <span><b>{r.state}</b> <span className="text-xs text-[#718079]">{r.kind} · {r.ceaStatus}{r.stateLaw ? ` · ${r.stateLaw}` : ""}</span></span>
        <span className="flex gap-1">{r.lastVerified ? <Badge>checked {r.lastVerified}</Badge> : <Badge tone="warn">not checked</Badge>}<Badge tone={r.enabled ? "ok" : "neutral"}>{r.enabled ? "shown to patients" : "hidden"}</Badge></span>
      </button>
      {open === r.id ? <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <form className="grid gap-2" onSubmit={async (e) => {
          e.preventDefault(); const v = formValues(e.currentTarget);
          const channels = lines(v.channels).map((line) => { const [name, url, phone, note] = line.split("|").map((x) => x?.trim()); return { name, url: url || undefined, phone: phone || undefined, note: note || undefined }; });
          show(await act.updateStateRoute({ routeId: r.id, actor, patch: { ceaStatus: v.ceaStatus as StateLegalRoute["ceaStatus"], stateLaw: v.stateLaw, healthAuthority: v.healthAuthority, rateDisclosureRule: v.rateDisclosureRule, stateSchemes: v.stateSchemes.split(","), grievanceChannels: channels, sources: lines(v.sources), lastVerified: v.lastVerified } }));
        }}>
          <Field label="Clinical Establishments Act status"><select name="ceaStatus" defaultValue={r.ceaStatus} className={input}>{["Central Act adopted", "State law", "Not adopted / unclear", "Needs verification"].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="State law (name and year)"><input name="stateLaw" defaultValue={r.stateLaw} className={input}/></Field>
          <Field label="Registering / health authority"><input name="healthAuthority" defaultValue={r.healthAuthority} className={input}/></Field>
          <Field label="Rate display / disclosure rule"><textarea name="rateDisclosureRule" defaultValue={r.rateDisclosureRule} className={area}/></Field>
          <Field label="State schemes (comma-separated)"><input name="stateSchemes" defaultValue={r.stateSchemes.join(", ")} className={input}/></Field>
          <Field label="Complaint routes — one per line: name | https link | phone | note"><textarea name="channels" defaultValue={r.grievanceChannels.map((c) => [c.name, c.url ?? "", c.phone ?? "", c.note ?? ""].join(" | ")).join("\n")} className={area + " font-mono text-xs"}/></Field>
          <Field label="Official sources (https, one per line)"><textarea name="sources" defaultValue={r.sources.join("\n")} className={area + " font-mono text-xs"}/></Field>
          <Field label="Sources checked on"><input name="lastVerified" type="date" defaultValue={r.lastVerified} className={input}/></Field>
          <button className={secondary}>Save (hides it until re-approved)</button>
          {r.updatedBy ? <p className="text-xs text-[#718079]">Last edited by {r.updatedBy}, {r.updatedAt}</p> : null}
        </form>
        <div className="space-y-3">
          {r.enabled ? <><Notice tone="ok">Shown to patients · approved by {r.counselApprovedBy}, {r.counselApprovedAt}</Notice>
            <button type="button" className={danger} onClick={async () => { const reason = window.prompt("Why hide this state's routes?"); if (reason) show(await act.disableStateRoute({ routeId: r.id, reason, actor })); }}>Hide from patients</button></>
            : <form className="grid gap-2 rounded-xl bg-[#f8fbf9] p-3" onSubmit={async (e) => { e.preventDefault(); const v = formValues(e.currentTarget); show(await act.approveStateRoute({ routeId: r.id, counselName: v.counselName, note: v.note, actor })); }}>
              <p className="text-sm font-semibold">Record legal approval</p>
              <Field label="Reviewed by (counsel)"><input name="counselName" required className={input}/></Field>
              <Field label="What was checked"><textarea name="note" required className={area}/></Field>
              <button className={primary}>Approve and show to patients</button>
            </form>}
        </div>
      </div> : null}
    </div>)}</div>
  </Section>;
}

function Schemes({ actor }: { actor: string }) {
  const rules = useStore().schemeRules ?? [];
  return <Section title="Scheme and assistance registry" hint="Entries used for patient screening. Re-check each against its official source and record the date; switch off anything outdated.">
    <div className="space-y-3">{rules.map((rule) => <form key={rule.id} className="rounded-xl border border-[#e8efeb] p-4" onSubmit={async (e) => { e.preventDefault(); const v = formValues(e.currentTarget); show(await act.verifySchemeRule({ schemeId: rule.id, lastVerified: v.lastVerified, sourceVersion: v.sourceVersion, officialUrl: v.officialUrl, active: v.active === "on", actor })); }}>
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{rule.name} <span className="text-xs font-normal text-[#718079]">{rule.states.join(", ")}</span></p>{rule.lastVerified ? <Badge tone="ok">checked {rule.lastVerified}</Badge> : <Badge tone="warn">not yet checked</Badge>}</div>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_160px_auto_auto] sm:items-end">
        <Field label="Official link"><input name="officialUrl" defaultValue={rule.officialUrl} className={input}/></Field>
        <Field label="Source / version checked"><input name="sourceVersion" required defaultValue={rule.sourceVersion} className={input}/></Field>
        <Field label="Checked on"><input name="lastVerified" type="date" required defaultValue={rule.lastVerified} className={input}/></Field>
        <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={rule.active}/>Active</label>
        <button className={secondary}>Save</button>
      </div>
      {rule.updatedBy ? <p className="mt-1 text-xs text-[#718079]">Updated by {rule.updatedBy}, {rule.updatedAt}</p> : null}
    </form>)}</div>
  </Section>;
}

function ServiceNoticeForm({ actor }: { actor: string }) {
  const notice = useStore().serviceNotice;
  return <Section title="Service notice" hint="A banner shown to everyone at the top of every page — for planned maintenance, slower reviews, or an outage.">
    {notice ? <Notice tone="warn">Showing now: “{notice.message}” ({notice.level}) · set by {notice.setBy}, {notice.setAt}</Notice> : <p className="text-sm text-[#718079]">No notice is shown.</p>}
    <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); const v = formValues(e.currentTarget); show(await act.setServiceNotice({ message: v.message, level: v.level as "info", actor })); }}>
      <Field label="Message"><input name="message" maxLength={300} className={input} placeholder="e.g. Expert reviews are taking about 3 working days this week."/></Field>
      <Field label="Level"><select name="level" className={input}><option value="info">Information</option><option value="warning">Delay / warning</option><option value="outage">Outage</option></select></Field>
      <button className={primary}>Show notice</button>
    </form>
    {notice ? <button type="button" className={secondary + " mt-3"} onClick={async () => show(await act.setServiceNotice({ message: "", level: "info", actor }))}>Clear notice</button> : null}
  </Section>;
}
