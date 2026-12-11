"use client";
// Reference datasets: create, import (CSV), maker–checker approval, retirement (PRD FR-014, FR-015, FR-038, §8.3).
import { useState } from "react";
import { useStore } from "@/lib/store";
import { useSession } from "@/lib/session";
import { act } from "@/lib/actions";
import { importReferenceCsv, searchReference } from "@/lib/prd-client";
import { REFERENCE_KIND_LABELS, type ReferenceKind } from "@/lib/engine/prd-types";
import { INDIAN_STATES } from "@/lib/engine/state-routes-data";
import type { ReferenceEntry } from "@/lib/engine/reference-lookup";
import { Badge, Field, Notice, Section, area, danger, formValues, input, primary, secondary, show } from "./ui";

const TEMPLATE = {
  medicine: "code,name,unit,rate,ingredient,strength,dosage_form,pack_size,gst_percent,notes\n,Paracetamol tablet 500 mg,per tablet,1.80,Paracetamol,500 mg,Tablet,,12,S.O. number and date\n",
  procedure: "code,name,unit,rate,rate_nabh,rate_non_nabh,includes,excludes,notes\nCODE-1,Complete blood count,per test,150,172,150,,,Circular page 12\n",
};

export function ReferenceDatasetsPanel() {
  const datasets = useStore().referenceDatasets ?? [];
  const session = useSession();
  const actor = session?.name ?? "Reference administrator";
  const [kind, setKind] = useState<ReferenceKind>("nppa-ceiling");
  const [busy, setBusy] = useState("");
  const [problems, setProblems] = useState<Record<string, string[]>>({});
  const [browse, setBrowse] = useState<{ id: string; q: string; entries: ReferenceEntry[]; total: number } | null>(null);

  async function importFile(datasetId: string, file: File) {
    if (file.size > 3_900_000) { show({ ok: false, message: "The file is larger than 3.9 MB. Split it by state or category." }); return; }
    setBusy(datasetId);
    const result = await importReferenceCsv(datasetId, await file.text(), actor);
    setBusy("");
    setProblems((prev) => ({ ...prev, [datasetId]: result.problems ?? [] }));
    show(result.problemCount ? { ...result, message: `${result.message} ${result.problemCount} row(s) were rejected — see the list below.` } : result);
  }
  async function openBrowse(id: string, q = "") { setBrowse({ id, q, ...(await searchReference(id, q)) }); }

  return <Section title="Official reference datasets" hint={<>NPPA ceiling prices, CGHS rates, PM-JAY and state-scheme packages, and hospital tariffs. A dataset is used by audits only after a <b>different</b> reviewer approves it, only between its effective dates, and only where its conditions apply. Rates are never applied as universal price caps (PRD §8.4).</>}>
    <details className="rounded-xl border border-[#e8efeb] p-4">
      <summary className="cursor-pointer text-sm font-semibold text-[#164d40]">Add a dataset (draft)</summary>
      <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget; const v = formValues(form);
        const states = new FormData(form).getAll("states").map(String);
        const ok = show(await act.createReferenceDataset({
          kind, name: v.name, owner: v.owner, sourceUrl: v.sourceUrl, sourceDocumentRef: v.sourceDocumentRef, verifiedOn: v.verifiedOn,
          states, cities: v.cities ? v.cities.split(",").map((c) => c.trim()) : undefined, hospital: v.hospital, conditions: v.conditions,
          effectiveFrom: v.effectiveFrom, effectiveTo: v.effectiveTo || undefined, publishedOn: v.publishedOn || undefined, version: v.version,
          supersedes: v.supersedes || undefined, nextReviewDate: v.nextReviewDate || undefined, actor,
        }));
        if (ok) form.reset();
      }}>
        <Field label="Type"><select className={input} value={kind} onChange={(e) => setKind(e.target.value as ReferenceKind)}>{Object.entries(REFERENCE_KIND_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></Field>
        <Field label="Name"><input name="name" required className={input} placeholder="e.g. NPPA ceiling prices — S.O. 1234(E)"/></Field>
        <Field label="Owner / issuing body"><input name="owner" required className={input} placeholder="NPPA / DGHS (CGHS) / NHA / State Health Agency / hospital"/></Field>
        <Field label="Version"><input name="version" required className={input} placeholder="e.g. 2026-04"/></Field>
        <Field label="Official URL (https)"><input name="sourceUrl" type="url" className={input}/></Field>
        <Field label="Notification / circular / document number"><input name="sourceDocumentRef" className={input}/></Field>
        <Field label="Source checked on"><input name="verifiedOn" type="date" required className={input}/></Field>
        <Field label="Published on (optional)"><input name="publishedOn" type="date" className={input}/></Field>
        <Field label="Effective from"><input name="effectiveFrom" type="date" required className={input}/></Field>
        <Field label="Effective to (blank = open)"><input name="effectiveTo" type="date" className={input}/></Field>
        <Field label="States / UTs" hint="Hold Ctrl / Cmd to choose several."><select name="states" multiple required className="h-28 w-full rounded-lg border border-[#dce7e1] bg-white px-2 text-sm"><option>All India</option>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <div className="space-y-3">
          {kind === "cghs-rate" ? <Field label="Cities (comma-separated)"><input name="cities" className={input} placeholder="Delhi, New Delhi"/></Field> : null}
          {kind === "hospital-tariff" ? <Field label="Hospital (exact name)"><input name="hospital" required className={input}/></Field> : null}
          <Field label="Next review date"><input name="nextReviewDate" type="date" className={input}/></Field>
          <Field label="Replaces dataset (optional)"><select name="supersedes" className={input}><option value="">—</option>{datasets.filter((d) => d.status === "approved" && d.kind === kind).map((d) => <option key={d.id} value={d.id}>{d.name} v{d.version}</option>)}</select></Field>
        </div>
        <div className="md:col-span-2"><Field label="When it applies (shown with every comparison)"><textarea name="conditions" required className={area} placeholder="e.g. Scheduled formulations only; price excludes GST. / CGHS beneficiaries at CGHS-empanelled hospitals in this city only."/></Field></div>
        <div className="md:col-span-2"><button className={primary}>Save draft dataset</button></div>
      </form>
      <p className="mt-3 text-xs text-[#718079]">CSV templates: <a className="underline" download="medicine-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE.medicine)}`}>medicines (NPPA)</a> · <a className="underline" download="rate-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE.procedure)}`}>procedures / packages (CGHS, PM-JAY, tariffs)</a>. Medicines are matched only on exact ingredient + strength + dosage form.</p>
    </details>

    <div className="mt-4 space-y-3">
      {datasets.length ? datasets.map((d) => <article key={d.id} className="rounded-xl border border-[#e8efeb] p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><p className="font-semibold">{d.name} <span className="text-xs font-normal text-[#718079]">v{d.version}</span></p>
            <p className="mt-1 text-xs text-[#718079]">{REFERENCE_KIND_LABELS[d.kind]} · {d.owner} · {d.states.join(", ")}{d.cities?.length ? ` (${d.cities.join(", ")})` : ""}{d.hospital ? ` · ${d.hospital}` : ""} · effective {d.effectiveFrom}{d.effectiveTo ? ` to ${d.effectiveTo}` : " onward"} · checked {d.verifiedOn}{d.nextReviewDate ? ` · next review ${d.nextReviewDate}` : ""}</p>
            <p className="mt-1 text-xs text-[#52635d]">{d.conditions}</p>
            {d.sourceUrl ? <a href={d.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs text-[#1e7a5f] underline">Official source</a> : <p className="mt-1 text-xs text-[#718079]">{d.sourceDocumentRef}</p>}
          </div>
          <div className="flex flex-wrap gap-1">{d.demo ? <Badge tone="warn">Demo values</Badge> : null}<Badge tone={d.status === "approved" ? "ok" : d.status === "retired" ? "bad" : "warn"}>{d.status}</Badge><Badge>{d.entryCount} entries</Badge></div>
        </div>
        <p className="mt-2 text-xs text-[#718079]">Drafted by {d.draftedBy}{d.importedBy ? ` · imported by ${d.importedBy}` : ""}{d.reviewedBy ? ` · approved by ${d.reviewedBy} (${d.reviewNote})` : ""}{d.retiredReason ? ` · retired: ${d.retiredReason}` : ""}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {d.status === "draft" ? <label className={secondary + " cursor-pointer"}>{busy === d.id ? "Importing…" : "Import CSV"}<input type="file" accept=".csv,text/csv" className="sr-only" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(d.id, f); e.target.value = ""; }}/></label> : null}
          {d.entryCount ? <button type="button" className={secondary} onClick={() => openBrowse(d.id)}>Browse entries</button> : null}
          {d.status === "draft" ? <form className="flex flex-wrap gap-2" onSubmit={async (event) => { event.preventDefault(); const form = event.currentTarget; const v = formValues(form); const decision = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "reject" ? "reject" : "approve"; if (show(await act.reviewReferenceDataset({ datasetId: d.id, decision, note: v.note, actor }))) form.reset(); }}>
            <input name="note" required placeholder="What you checked against the source" className={input + " w-72"} aria-label="Review note"/>
            <button value="approve" className={primary}>Approve</button><button value="reject" className={secondary}>Return</button>
          </form> : null}
          {d.status !== "retired" ? <button type="button" className={danger} onClick={async () => { const reason = window.prompt("Why is this dataset being retired? It stops being used immediately."); if (reason) show(await act.retireReferenceDataset({ datasetId: d.id, reason, actor })); }}>Retire now</button> : null}
        </div>
        {problems[d.id]?.length ? <div className="mt-3"><Notice tone="warn"><b>Rejected rows</b><ul className="mt-1 list-disc pl-5 text-xs">{problems[d.id].map((p) => <li key={p}>{p}</li>)}</ul></Notice></div> : null}
        {browse?.id === d.id ? <div className="mt-3 rounded-xl bg-[#f8fbf9] p-3">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void openBrowse(d.id, formValues(e.currentTarget).q); }}><input name="q" defaultValue={browse.q} placeholder="Search code, name or ingredient" className={input} aria-label="Search entries"/><button className={secondary}>Search</button><button type="button" className={secondary} onClick={() => setBrowse(null)}>Close</button></form>
          <p className="mt-2 text-xs text-[#718079]">Showing {browse.entries.length} of {browse.total}</p>
          <div className="mt-2 max-h-72 overflow-auto"><table className="w-full text-left text-xs"><thead><tr className="text-[#718079]"><th className="py-1">Code / key</th><th>Name</th><th>Rate</th><th>Unit</th></tr></thead><tbody>{browse.entries.map((e) => <tr key={e.key} className="border-t border-[#e8efeb]"><td className="py-1 pr-2 font-mono">{e.code ?? e.key}</td><td className="pr-2">{e.name}</td><td className="pr-2">₹{e.rate}{e.rates ? ` (${Object.entries(e.rates).map(([k, r]) => `${k} ₹${r}`).join(", ")})` : ""}</td><td>{e.unit}</td></tr>)}</tbody></table></div>
        </div> : null}
      </article>) : <p className="text-sm text-[#718079]">No datasets yet. Add one, import the official list as CSV, then have a second reviewer approve it.</p>}
    </div>
  </Section>;
}
