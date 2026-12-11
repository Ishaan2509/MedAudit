// Reference-data entries (NPPA ceiling prices, CGHS rates, PM-JAY / state-scheme packages, hospital tariffs).
// Entries can number in the thousands, so they are NOT kept in the workflow snapshot (which is loaded and saved on
// every request). Dataset metadata and governance live in the snapshot; the entries live behind this lookup:
//   * browser demo: an in-memory map (seeded with clearly labelled demo samples), saved to localStorage;
//   * API server: a cache of the `reference_entries` MongoDB collection, refreshed when a dataset's revision changes.
// Framework-free and synchronous, so the audit engine can call it inside runCaseAudit.

export interface ReferenceEntry {
  datasetId: string;
  /** Exact-match key: a CGHS / PM-JAY code, a hospital tariff code, or a medicine key (see medicineKey). */
  key: string;
  code?: string;
  name: string;
  /** What one `rate` buys: "per tablet", "per ml", "per procedure", "per day", "per package" … */
  unit: string;
  /** Rupees. For CGHS this is the default (non-NABH) rate; `rates` holds the variants. */
  rate: number;
  /** Rate variants by provider class, e.g. { "NABH": 1150, "non-NABH": 1000, "tier-2": 900 }. */
  rates?: Record<string, number>;
  /** Medicines (NPPA): the exact formulation the ceiling price applies to. */
  medicine?: { ingredient: string; strength: string; dosageForm: string; packSize?: string };
  /** GST is added to NPPA ceiling prices at sale; the notification states the price excluding GST. */
  gstPercent?: number;
  includes?: string;
  excludes?: string;
  notes?: string;
}

export interface ReferenceLookup {
  get(datasetId: string, key: string): ReferenceEntry | undefined;
  /** All entries in a dataset that share a medicine key (usually one; more means the match is ambiguous). */
  byMedicineKey(datasetId: string, key: string): ReferenceEntry[];
  search(datasetId: string, query: string, limit?: number): ReferenceEntry[];
  count(datasetId: string): number;
}

const norm = (value: string | undefined) => (value ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9.%/+]+/g, " ").trim().replace(/\s+/g, " ");

const FORM_SYNONYMS: Array<[RegExp, string]> = [
  [/^(tab|tabs|tablet|tablets|tablet ip|film coated tablet|fc tablet)$/, "tablet"],
  [/^(cap|caps|capsule|capsules)$/, "capsule"],
  [/^(inj|injection|injectable|vial|ampoule|amp)$/, "injection"],
  [/^(syp|syrup|oral suspension|suspension|susp)$/, "oral liquid"],
  [/^(oint|ointment)$/, "ointment"],
  [/^(cream)$/, "cream"],
  [/^(drops|eye drops|ear drops|eye drop)$/, "drops"],
  [/^(inhaler|mdi|rotacap)$/, "inhaler"],
  [/^(iv fluid|infusion|iv infusion)$/, "infusion"],
];
export function normalizeDosageForm(value: string) {
  const v = norm(value);
  for (const [pattern, canonical] of FORM_SYNONYMS) if (pattern.test(v)) return canonical;
  return v;
}
/** "500 mg" / "500MG" / "500 mg." → "500mg"; "0.5 g" stays "0.5g" (unit conversions are never guessed). */
export function normalizeStrength(value: string) {
  return norm(value).replace(/\s+/g, "").replace(/\.$/, "").replace(/(\d)\.0+(?=[a-z%])/g, "$1");
}
/** Exact formulation key: active ingredient(s) + strength + dosage form. Brand names never form part of the key. */
export function medicineKey(input: { ingredient: string; strength: string; dosageForm: string }) {
  const ingredient = norm(input.ingredient).split(/\s*\+\s*|\s+and\s+/).map((part) => part.trim()).filter(Boolean).sort().join("+");
  return `${ingredient}|${normalizeStrength(input.strength)}|${normalizeDosageForm(input.dosageForm)}`;
}
export function normalizeCode(value: string) { return (value ?? "").normalize("NFKD").trim().toLowerCase().replace(/\s+/g, ""); }

export interface MemoryReference extends ReferenceLookup {
  replace(datasetId: string, entries: ReferenceEntry[]): void;
  remove(datasetId: string): void;
  datasets(): string[];
  dump(): Record<string, ReferenceEntry[]>;
}

export function createMemoryReference(initial: Record<string, ReferenceEntry[]> = {}): MemoryReference {
  const byDataset = new Map<string, Map<string, ReferenceEntry>>();
  const byMedicine = new Map<string, Map<string, ReferenceEntry[]>>();
  const replace = (datasetId: string, entries: ReferenceEntry[]) => {
    const keyed = new Map<string, ReferenceEntry>();
    const medicines = new Map<string, ReferenceEntry[]>();
    for (const entry of entries) {
      const item = { ...entry, datasetId };
      keyed.set(item.key, item);
      if (item.medicine) {
        const key = medicineKey(item.medicine);
        medicines.set(key, [...(medicines.get(key) ?? []), item]);
      }
    }
    byDataset.set(datasetId, keyed);
    byMedicine.set(datasetId, medicines);
  };
  for (const [datasetId, entries] of Object.entries(initial)) replace(datasetId, entries);
  return {
    replace,
    remove(datasetId) { byDataset.delete(datasetId); byMedicine.delete(datasetId); },
    datasets() { return [...byDataset.keys()]; },
    dump() { return Object.fromEntries([...byDataset.entries()].map(([id, map]) => [id, [...map.values()]])); },
    get(datasetId, key) { return byDataset.get(datasetId)?.get(key) ?? byDataset.get(datasetId)?.get(normalizeCode(key)); },
    byMedicineKey(datasetId, key) { return byMedicine.get(datasetId)?.get(key) ?? []; },
    count(datasetId) { return byDataset.get(datasetId)?.size ?? 0; },
    search(datasetId, query, limit = 20) {
      const map = byDataset.get(datasetId);
      if (!map) return [];
      const words = norm(query).split(" ").filter(Boolean);
      if (!words.length) return [...map.values()].slice(0, limit);
      const out: ReferenceEntry[] = [];
      for (const entry of map.values()) {
        const hay = `${norm(entry.code)} ${norm(entry.name)} ${entry.medicine ? norm(`${entry.medicine.ingredient} ${entry.medicine.strength} ${entry.medicine.dosageForm}`) : ""}`;
        if (words.every((word) => hay.includes(word))) { out.push(entry); if (out.length >= limit) break; }
      }
      return out;
    },
  };
}

let provider: ReferenceLookup = createMemoryReference();
/** The browser demo and the API server each install their own source of entries at start-up. */
export function setReferenceProvider(next: ReferenceLookup) { provider = next; }
export function referenceLookup(): ReferenceLookup { return provider; }

/**
 * Parses a reference CSV (header row required). Recognised columns (case-insensitive):
 *   code, name, unit, rate, rate_<variant> (e.g. rate_nabh, rate_non_nabh), ingredient, strength, dosage_form, pack_size,
 *   gst_percent, includes, excludes, notes.
 * Medicine rows (ingredient + strength + dosage_form) are keyed by formulation; other rows by code.
 * Returns the rows that parsed and a list of problems (row numbers are 1-based, counting the header).
 */
export function parseReferenceCsv(text: string, datasetId: string): { entries: ReferenceEntry[]; problems: string[] } {
  const rows = splitCsv(text);
  const problems: string[] = [];
  if (rows.length < 2) return { entries: [], problems: ["The file needs a header row and at least one data row"] };
  const header = rows[0].map((cell) => cell.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const col = (name: string) => header.indexOf(name);
  const required = ["name", "unit", "rate"];
  for (const name of required) if (col(name) < 0) problems.push(`Missing column “${name}”`);
  if (problems.length) return { entries: [], problems };
  const variantCols = header.map((name, index) => [name, index] as const).filter(([name]) => name.startsWith("rate_"));
  const entries: ReferenceEntry[] = [];
  const seen = new Set<string>();
  rows.slice(1).forEach((row, index) => {
    const line = index + 2;
    if (row.every((cell) => !cell.trim())) return;
    const get = (name: string) => { const i = col(name); return i >= 0 ? (row[i] ?? "").trim() : ""; };
    const money = (raw: string) => { const cleaned = raw.replace(/[₹,\s]/g, ""); return cleaned && /^\d+(\.\d{1,2})?$/.test(cleaned) ? Number(cleaned) : Number.NaN; };
    const name = get("name"); const unit = get("unit"); const rate = money(get("rate"));
    if (!name || !unit) { problems.push(`Row ${line}: name and unit are required`); return; }
    if (!Number.isFinite(rate) || rate <= 0) { problems.push(`Row ${line}: rate must be a positive rupee amount`); return; }
    const ingredient = get("ingredient"), strength = get("strength"), dosageForm = get("dosage_form");
    const isMedicine = !!(ingredient || strength || dosageForm);
    if (isMedicine && !(ingredient && strength && dosageForm)) { problems.push(`Row ${line}: medicines need ingredient, strength and dosage_form`); return; }
    const code = get("code");
    if (!isMedicine && !code) { problems.push(`Row ${line}: a code is required for non-medicine rows`); return; }
    const medicine = isMedicine ? { ingredient, strength, dosageForm, packSize: get("pack_size") || undefined } : undefined;
    // Medicine keys include the code when present, so two notified pack variants of one formulation stay distinct.
    const key = medicine ? (code ? `${medicineKey(medicine)}#${normalizeCode(code)}` : medicineKey(medicine)) : normalizeCode(code);
    if (seen.has(key)) { problems.push(`Row ${line}: duplicate entry for ${code || name}`); return; }
    seen.add(key);
    const rates: Record<string, number> = {};
    for (const [colName, i] of variantCols) {
      const value = money((row[i] ?? "").trim());
      if (Number.isFinite(value) && value > 0) rates[colName.slice(5).replace(/_/g, "-").replace(/^non-nabh$/, "non-NABH").replace(/^nabh$/, "NABH")] = value;
    }
    const gst = get("gst_percent");
    const gstPercent = gst ? Number(gst) : undefined;
    if (gstPercent !== undefined && (!Number.isFinite(gstPercent) || gstPercent < 0 || gstPercent > 28)) { problems.push(`Row ${line}: gst_percent must be between 0 and 28`); return; }
    entries.push({
      datasetId, key, code: code || undefined, name, unit, rate, rates: Object.keys(rates).length ? rates : undefined, medicine, gstPercent,
      includes: get("includes") || undefined, excludes: get("excludes") || undefined, notes: get("notes") || undefined,
    });
  });
  if (entries.length > 20_000) return { entries: [], problems: ["A dataset can hold at most 20,000 entries; split it by state or category"] };
  return { entries, problems };
}

function splitCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  const body = text.replace(/^﻿/, "");
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quoted) {
      if (ch === "\"" && body[i + 1] === "\"") { cell += "\""; i++; }
      else if (ch === "\"") quoted = false;
      else cell += ch;
    } else if (ch === "\"") quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && body[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
