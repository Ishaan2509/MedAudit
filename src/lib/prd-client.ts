"use client";
// Browser-side helpers for the PRD completion features that are not plain engine actions (file imports, searches,
// payments, account security). Each works in both modes: the demo runs locally; API mode calls the server.
import { act } from "./actions";
import { API_MODE, apiCall, apiResultCall } from "./remote";
import { getSnapshot, replaceDemoReferenceEntries, type ActionResult } from "./engine/store-core";
import { parseReferenceCsv, referenceLookup, type ReferenceEntry } from "./engine/reference-lookup";

export async function importReferenceCsv(datasetId: string, csv: string, actor: string): Promise<ActionResult & { problems?: string[]; problemCount?: number }> {
  if (API_MODE) return apiResultCall(`/reference/datasets/${encodeURIComponent(datasetId)}/entries`, { method: "PUT", body: JSON.stringify({ csv }) });
  const dataset = getSnapshot().referenceDatasets.find((item) => item.id === datasetId);
  if (!dataset) return { ok: false, message: "Dataset not found" };
  if (dataset.status !== "draft") return { ok: false, message: "Only a draft dataset can be changed" };
  const parsed = parseReferenceCsv(csv, datasetId);
  if (!parsed.entries.length) return { ok: false, message: "No valid rows were found", problems: parsed.problems.slice(0, 50) };
  replaceDemoReferenceEntries(datasetId, parsed.entries);
  const checksum = String(parsed.entries.reduce((hash, entry) => (hash * 31 + [...`${entry.key}${entry.rate}`].reduce((s, c) => s + c.charCodeAt(0), 0)) >>> 0, 7));
  const result = await act.recordReferenceImport({ datasetId, count: parsed.entries.length, checksum, actor, problems: parsed.problems.length });
  return { ...result, problems: parsed.problems.slice(0, 50), problemCount: parsed.problems.length };
}

export async function searchReference(datasetId: string, query: string): Promise<{ entries: ReferenceEntry[]; total: number }> {
  if (!API_MODE) return { entries: referenceLookup().search(datasetId, query, 25), total: referenceLookup().count(datasetId) };
  const reply = await apiCall<{ entries: ReferenceEntry[]; total: number }>(`/reference/datasets/${encodeURIComponent(datasetId)}/entries?q=${encodeURIComponent(query)}`, { cache: "no-store" });
  return reply.data ?? { entries: [], total: 0 };
}
