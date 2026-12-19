"use client";
// Bill-line extraction for a case accepted at intake (PRD FR-007): run the automated reader when it is configured, or
// type the lines from the itemized bill. Either way every line keeps its source page and the patient confirms the result.
import { useEffect, useState } from "react";
import { Plus, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { CHARGE_CATEGORIES, applyExtraction, useDocuments, useSession, type AuditCase } from "@/lib/services";
import { API_MODE, getAuthOptions, refreshRemoteState, runExtractionRemote } from "@/lib/remote";

interface Row { description: string; quantity: string; unitRate: string; amount: string; page: string; category: string }
const empty = (): Row => ({ description: "", quantity: "1", unitRate: "", amount: "", page: "1", category: "Other" });
const cell = "h-9 w-full rounded-lg border border-[#dce7e1] bg-white px-2 text-sm";

export function ExtractionPanel({ item }: { item: AuditCase }) {
  const session = useSession();
  const bill = useDocuments(item.id).find((document) => document.evidenceType?.trim().toLowerCase() === "itemized bill");
  const [rows, setRows] = useState<Row[]>([empty()]);
  const [invoice, setInvoice] = useState({ number: "", date: "", total: "" });
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<string>("demo");
  useEffect(() => { if (API_MODE) void getAuthOptions().then((options) => setMode(options.extractionMode)); }, []);
  if (item.status !== "Documents Received") return null;
  const update = (index: number, patch: Partial<Row>) => setRows(rows.map((row, i) => {
    if (i !== index) return row;
    const next = { ...row, ...patch };
    // Fill the amount from quantity × rate until someone types an amount themselves.
    if (("quantity" in patch || "unitRate" in patch) && next.quantity && next.unitRate && (!row.amount || Number(row.amount) === Number(row.quantity) * Number(row.unitRate))) next.amount = String(Number(next.quantity) * Number(next.unitRate));
    return next;
  }));
  const save = async () => {
    setBusy(true);
    const result = await applyExtraction({
      caseId: item.id, source: "analyst", actor: session?.name ?? "Analyst",
      rows: rows.filter((row) => row.description.trim()).map((row) => ({ description: row.description.trim(), quantity: Number(row.quantity), unitRate: Number(row.unitRate), amount: Number(row.amount), page: Number(row.page) || undefined, category: row.category, documentId: bill?.id })),
      header: { invoiceNumber: invoice.number.trim() || undefined, invoiceDate: invoice.date || undefined, billTotal: invoice.total === "" ? undefined : Number(invoice.total), documentId: bill?.id },
    });
    setBusy(false);
    if (result.ok) { toast.success(result.message); setRows([empty()]); } else toast.error(result.message);
  };
  const runAuto = async () => {
    setBusy(true);
    const result = await runExtractionRemote(item.id);
    // Even if the request itself timed out, the reading may have finished on the server: pull the latest state.
    await refreshRemoteState();
    setBusy(false);
    if (result.ok) toast.success(result.message); else toast.error(result.message);
  };
  return <section className="surface mt-6 p-6">
    <h2 className="font-semibold">Record bill lines</h2>
    <p className="mt-1 text-sm text-[#65756f]">{bill ? `Source: ${bill.name}.` : "No itemized bill is on file; request one before recording lines."} Lines go to the patient to confirm before any audit check runs.</p>
    {item.automation?.extraction && !item.automation.extraction.ok ? <p role="alert" className="mt-4 rounded-xl bg-[#fdecea] p-3 text-sm text-[#b42318]"><b>Last automated reading failed</b> ({item.automation.extraction.at}): {item.automation.extraction.message}</p> : null}
    {API_MODE && mode === "ai" ? <button disabled={busy} onClick={() => void runAuto()} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#1e7a5f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"><Wand2 size={16}/>{busy ? "Reading the bill… this can take a minute" : item.automation?.extraction ? "Retry automated extraction" : "Run automated extraction"}</button> : null}
    <div className="mt-4 grid gap-2 sm:grid-cols-3">
      <label className="text-xs text-[#718079]">Invoice number<input value={invoice.number} onChange={(event) => setInvoice({ ...invoice, number: event.target.value })} className={cell}/></label>
      <label className="text-xs text-[#718079]">Invoice date<input type="date" value={invoice.date} onChange={(event) => setInvoice({ ...invoice, date: event.target.value })} className={cell}/></label>
      <label className="text-xs text-[#718079]">Printed grand total (₹)<input type="number" min="0" step="0.01" value={invoice.total} onChange={(event) => setInvoice({ ...invoice, total: event.target.value })} className={cell}/></label>
    </div>
    <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="text-[#718079]"><tr><th className="p-1">Description (as printed)</th><th className="p-1 w-16">Qty</th><th className="p-1 w-24">Unit rate</th><th className="p-1 w-28">Amount</th><th className="p-1 w-16">Page</th><th className="p-1 w-40">Category</th><th/></tr></thead>
      <tbody>{rows.map((row, index) => <tr key={index}>
        <td className="p-1"><input value={row.description} onChange={(event) => update(index, { description: event.target.value })} className={cell} aria-label={`Line ${index + 1} description`}/></td>
        <td className="p-1"><input type="number" min="0" step="any" value={row.quantity} onChange={(event) => update(index, { quantity: event.target.value })} className={cell} aria-label={`Line ${index + 1} quantity`}/></td>
        <td className="p-1"><input type="number" min="0" step="0.01" value={row.unitRate} onChange={(event) => update(index, { unitRate: event.target.value })} className={cell} aria-label={`Line ${index + 1} unit rate`}/></td>
        <td className="p-1"><input type="number" min="0" step="0.01" value={row.amount} onChange={(event) => update(index, { amount: event.target.value })} className={cell} aria-label={`Line ${index + 1} amount`}/></td>
        <td className="p-1"><input type="number" min="1" value={row.page} onChange={(event) => update(index, { page: event.target.value })} className={cell} aria-label={`Line ${index + 1} page`}/></td>
        <td className="p-1"><select value={row.category} onChange={(event) => update(index, { category: event.target.value })} className={cell} aria-label={`Line ${index + 1} category`}>{CHARGE_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></td>
        <td className="p-1"><button type="button" onClick={() => setRows(rows.length > 1 ? rows.filter((_, i) => i !== index) : [empty()])} aria-label={`Remove line ${index + 1}`} className="p-2 text-[#b42318]"><Trash2 size={14}/></button></td>
      </tr>)}</tbody></table></div>
    <div className="mt-3 flex flex-wrap gap-3">
      <button type="button" onClick={() => setRows([...rows, empty()])} className="inline-flex items-center gap-1 rounded-lg border border-[#dce7e1] px-3 py-2 text-sm font-semibold"><Plus size={14}/>Add line</button>
      <button type="button" disabled={busy} onClick={() => void save()} className="rounded-lg bg-[#1e7a5f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">Send {rows.filter((row) => row.description.trim()).length} line(s) for patient confirmation</button>
    </div>
  </section>;
}
