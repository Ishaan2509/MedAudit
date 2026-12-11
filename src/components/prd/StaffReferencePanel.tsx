"use client";
// Analyst tools on a case: record exact medicine formulations and map lines to reference entries (FR-014, FR-015).
import { useState } from "react";
import { act } from "@/lib/actions";
import { useStore } from "@/lib/store";
import { searchReference } from "@/lib/prd-client";
import type { AuditCase } from "@/lib/engine/store-core";
import type { ReferenceEntry } from "@/lib/engine/reference-lookup";
import { REFERENCE_KIND_LABELS } from "@/lib/engine/prd-types";
import { Badge, Field, Notice, formValues, input, primary, secondary, show } from "./ui";
import { SchemeContextForm } from "./SchemeContextForm";

export function StaffReferencePanel({ item, actor }: { item: AuditCase; actor: string }) {
  const store = useStore();
  const lines = store.lineItems.filter((line) => line.caseId === item.id);
  const datasets = (store.referenceDatasets ?? []).filter((d) => d.status === "approved");
  const [lineId, setLineId] = useState(lines[0]?.id ?? "");
  const line = lines.find((entry) => entry.id === lineId) ?? lines[0];
  const [datasetId, setDatasetId] = useState(datasets[0]?.id ?? "");
  const [results, setResults] = useState<ReferenceEntry[]>([]);
  const [picked, setPicked] = useState<ReferenceEntry | null>(null);
  const editable = ["Under Automated Review", "Expert Review", "More Information Required"].includes(item.status);
  const medicine = line?.chargeCategory === "Medicines" || line?.chargeCategory === "Implants / devices";
  const mapped = line?.referenceMatch ? datasets.find((d) => d.id === line.referenceMatch?.datasetId) : undefined;

  return <div className="space-y-5">
    <SchemeContextForm item={item} actor={actor} staff/>
    {!lines.length ? <p className="text-sm text-[#718079]">No bill lines yet.</p> : <div className="rounded-xl border border-[#e8efeb] p-4">
      <h3 className="text-sm font-semibold">Map a bill line to an official reference</h3>
      <p className="mt-1 text-xs text-[#718079]">Only an exact product / code is mapped. Similar names are never treated as the same item (PRD §8.4). Re-run the automated checks afterwards.</p>
      {!editable ? <div className="mt-2"><Notice tone="warn">Mapping is possible only while the case is under review.</Notice></div> : null}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Field label="Bill line"><select className={input} value={line?.id} onChange={(e) => { setLineId(e.target.value); setPicked(null); setResults([]); }}>{lines.map((l) => <option key={l.id} value={l.id}>{l.description} · ₹{l.unit} × {l.quantity}</option>)}</select></Field>
        <div className="text-xs text-[#52635d]">{line?.medicine ? <p><b>Formulation:</b> {line.medicine.ingredient} · {line.medicine.strength} · {line.medicine.dosageForm}{line.medicine.packSize ? ` · ${line.medicine.packSize}` : ""}{line.medicine.brand ? ` (${line.medicine.brand})` : ""}</p> : medicine ? <p>No formulation recorded.</p> : null}
          {line?.referenceMatch ? <p className="mt-1"><Badge tone="ok">Mapped</Badge> {line.referenceMatch.key} in {mapped?.name ?? line.referenceMatch.datasetId}; {line.referenceMatch.unitsPerBilledUnit} unit(s) per billed unit{line.referenceMatch.variant ? `, ${line.referenceMatch.variant}` : ""} · by {line.referenceMatch.matchedBy}
            <button type="button" disabled={!editable} className="ml-2 underline" onClick={async () => show(await act.clearLineReferenceMatch({ caseId: item.id, lineId: line.id, actor }))}>remove</button></p> : null}
        </div>
      </div>
      {medicine && line ? <form className="mt-3 grid gap-2 sm:grid-cols-5" onSubmit={async (e) => { e.preventDefault(); const v = formValues(e.currentTarget); show(await act.setLineMedicine({ caseId: item.id, lineId: line.id, medicine: { ingredient: v.ingredient, strength: v.strength, dosageForm: v.dosageForm, packSize: v.packSize, brand: v.brand }, actor })); }}>
        <input name="ingredient" aria-label="Ingredient" placeholder="Generic ingredient" defaultValue={line.medicine?.ingredient} className={input}/>
        <input name="strength" aria-label="Strength" placeholder="Strength e.g. 500 mg" defaultValue={line.medicine?.strength} className={input}/>
        <input name="dosageForm" aria-label="Dosage form" placeholder="Form e.g. tablet" defaultValue={line.medicine?.dosageForm} className={input}/>
        <input name="packSize" aria-label="Pack size" placeholder="Pack e.g. strip of 10" defaultValue={line.medicine?.packSize} className={input}/>
        <button disabled={!editable} className={secondary}>Save formulation</button>
      </form> : null}
      {datasets.length ? <>
        <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_2fr_auto]" onSubmit={async (e) => { e.preventDefault(); const q = formValues(e.currentTarget).q; setPicked(null); setResults((await searchReference(datasetId, q)).entries); }}>
          <select aria-label="Dataset" className={input} value={datasetId} onChange={(e) => setDatasetId(e.target.value)}>{datasets.map((d) => <option key={d.id} value={d.id}>{REFERENCE_KIND_LABELS[d.kind]}: {d.name}</option>)}</select>
          <input name="q" aria-label="Search" placeholder="Code, name or ingredient" defaultValue={line?.billingCode ?? line?.medicine?.ingredient ?? ""} className={input}/>
          <button className={secondary}>Search</button>
        </form>
        {results.length ? <ul className="mt-2 max-h-56 divide-y divide-[#edf2f0] overflow-auto rounded-lg border border-[#e8efeb] text-xs">{results.map((r) => <li key={r.key}><button type="button" onClick={() => setPicked(r)} className={`w-full px-3 py-2 text-left ${picked?.key === r.key ? "bg-[#edf7f2]" : "hover:bg-[#f8fbf9]"}`}><b>{r.code ?? r.key}</b> · {r.name} · ₹{r.rate} {r.unit}{r.rates ? ` · ${Object.entries(r.rates).map(([k, v]) => `${k} ₹${v}`).join(", ")}` : ""}</button></li>)}</ul> : null}
        {picked && line ? <form className="mt-3 grid gap-2 sm:grid-cols-4" onSubmit={async (e) => { e.preventDefault(); const v = formValues(e.currentTarget); if (show(await act.setLineReferenceMatch({ caseId: item.id, lineId: line.id, datasetId, key: picked.key, unitsPerBilledUnit: Number(v.units), variant: v.variant || undefined, note: v.note, actor }))) setPicked(null); }}>
          <Field label={`${picked.unit.replace(/^per /, "")}s per billed unit`}><input name="units" type="number" min="0.001" step="any" required defaultValue={1} className={input}/></Field>
          <Field label="Rate variant"><select name="variant" className={input}><option value="">Default (₹{picked.rate})</option>{Object.entries(picked.rates ?? {}).map(([k, v]) => <option key={k} value={k}>{k} (₹{v})</option>)}</select></Field>
          <Field label="Note"><input name="note" className={input} placeholder="Why this is the exact item"/></Field>
          <div className="flex items-end"><button disabled={!editable} className={primary}>Map to {picked.code ?? "entry"}</button></div>
        </form> : null}
      </> : <p className="mt-3 text-xs text-[#718079]">No approved reference datasets yet (Reference data page).</p>}
    </div>}
  </div>;
}
