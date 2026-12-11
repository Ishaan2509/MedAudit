/**
 * Extraction accuracy on labelled bills (PRD evaluation set / acceptance metrics).
 *
 *   npm run eval:extraction                      # reads every eval/extraction/*.json with Gemini (needs GEMINI_API_KEY)
 *   npm run eval:extraction -- --predictions p.json   # scores saved predictions offline (no API calls)
 *   npm run eval:extraction -- --save p.json     # also writes the predictions for later offline scoring
 *
 * Metrics per case and overall: row recall / precision (matched on amount and description), quantity, unit-rate and
 * amount accuracy on matched rows, category accuracy, bill-total match, and whether the expected audit findings
 * (duplicates, arithmetic errors) are raised. Exits with code 1 when below the PRD launch thresholds.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GeminiBillExtractor, type ExtractionResult } from "../src/services/extraction.js";
import { auditBill } from "../../src/lib/audit.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const evalDir = path.resolve(here, "../../eval/extraction");
const THRESHOLDS = { rowRecall: 0.95, amountAccuracy: 0.98, findingRecall: 1 };

interface LabelRow { code?: string; description: string; quantity: number; unitRate: number; amount: number; category: string; page: number }
interface Label { id: string; files: string[]; billTotal: number; rows: LabelRow[]; expectedFindings: Array<{ type: string; code?: string; codes?: string[]; amountAtIssue?: number }> }
type Predicted = Pick<ExtractionResult, "rows" | "header">;

const args = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const norm = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const similar = (a: string, b: string) => { const x = new Set(norm(a).split(" ")); const y = norm(b).split(" "); return y.filter((w) => x.has(w)).length / Math.max(x.size, y.length); };

function score(label: Label, predicted: Predicted) {
  const left = [...predicted.rows];
  let matched = 0, qty = 0, rate = 0, amount = 0, category = 0;
  const pairs: Array<[LabelRow, (typeof left)[number]]> = [];
  for (const row of label.rows) {
    // Best unused prediction: same amount first, then description similarity.
    let best = -1, bestScore = 0;
    left.forEach((p, i) => { const s = (Math.abs((p.amount ?? 0) - row.amount) < 0.5 ? 1 : 0) + similar(row.description, p.description ?? ""); if (s > bestScore) { bestScore = s; best = i; } });
    if (best < 0 || bestScore < 0.9) continue;
    const p = left.splice(best, 1)[0];
    matched++; pairs.push([row, p]);
    if (p.quantity === row.quantity) qty++;
    if (Math.abs((p.unitRate ?? 0) - row.unitRate) < 0.5) rate++;
    if (Math.abs((p.amount ?? 0) - row.amount) < 0.5) amount++;
    if (p.category === row.category) category++;
  }
  // Run the real audit checks on the predicted lines and see whether the expected findings appear.
  const lines = predicted.rows.map((r, i) => ({ id: `L${i}`, caseId: label.id, description: r.description ?? "", originalDescription: r.description ?? "", category: r.category ?? "Other", quantity: r.quantity ?? 1, unit: r.unitRate ?? 0, total: r.amount ?? 0, chargeCategory: r.category, billingCode: (r as { code?: string }).code, sourcePage: r.page ?? 1, confidence: 95, status: "Verified" as const }));
  let findingHits = 0;
  // As in the app after extraction: each line is linked to the itemized bill it was read from.
  const documents = [{ id: `${label.id}-bill`, caseId: label.id, name: "itemized-bill.pdf", type: "Itemized bill", evidenceType: "Itemized bill", date: "", size: "" }];
  const evidenceLinks = lines.map((line) => ({ id: `EL-${line.id}`, caseId: label.id, lineId: line.id, documentId: `${label.id}-bill`, relationship: "supporting" as const, evidenceType: "Itemized bill", pageNumber: line.sourcePage, extractedFields: {}, matchReason: "extracted from", confidence: 1, reviewStatus: "accepted" as const }));
  const audited = auditBill({ item: { id: label.id, caseType: "Self-pay", billAmount: label.billTotal } as never, lines: lines as never, documents: documents as never, evidenceLinks: evidenceLinks as never, evidenceRequests: [], policies: [], rateRules: [], packageRules: [], executedAt: new Date().toISOString() });
  const raised = audited.flatMap((r) => r.checks).filter((c) => c.status === "potential" || c.status === "confirmed");
  for (const f of label.expectedFindings) if (raised.some((c) => c.type === f.type)) findingHits++;
  const total = predicted.header?.billTotal;
  return {
    id: label.id, labelled: label.rows.length, predicted: predicted.rows.length, matched,
    rowRecall: matched / label.rows.length, rowPrecision: predicted.rows.length ? matched / predicted.rows.length : 0,
    quantityAccuracy: matched ? qty / matched : 0, unitRateAccuracy: matched ? rate / matched : 0, amountAccuracy: matched ? amount / matched : 0, categoryAccuracy: matched ? category / matched : 0,
    billTotalMatch: total !== undefined && Math.abs(total - label.billTotal) < 0.5,
    findingRecall: label.expectedFindings.length ? findingHits / label.expectedFindings.length : 1,
  };
}

async function main() {
  const labels = readdirSync(evalDir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(evalDir, f), "utf8")) as Label);
  const offline = flag("--predictions");
  const saved: Record<string, Predicted> = offline ? JSON.parse(readFileSync(offline, "utf8")) : {};
  const extractor = offline ? undefined : new GeminiBillExtractor();
  const results: Array<ReturnType<typeof score>> = []; const predictions: Record<string, Predicted> = {};
  for (const label of labels) {
    let predicted = saved[label.id];
    if (!predicted && extractor) {
      const files = label.files.map((f, i) => ({ documentId: `${label.id}-${i}`, name: path.basename(f), mimeType: f.endsWith(".pdf") ? "application/pdf" : "image/jpeg", data: readFileSync(path.resolve(evalDir, f)) }));
      const started = Date.now();
      const out = await extractor.extract(files);
      console.log(`${label.id}: read by ${out.model} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
      predicted = { rows: out.rows, header: out.header };
    }
    if (!predicted) { console.warn(`${label.id}: no prediction, skipped`); continue; }
    predictions[label.id] = predicted;
    results.push(score(label, predicted));
  }
  const save = flag("--save");
  if (save) writeFileSync(save, JSON.stringify(predictions, null, 1));
  console.table(results.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "number" && !Number.isInteger(v) ? Number(v.toFixed(3)) : v]))));
  const mean = (key: "rowRecall" | "amountAccuracy" | "findingRecall") => results.reduce((s, r) => s + r[key], 0) / Math.max(1, results.length);
  const overall = { rowRecall: mean("rowRecall"), amountAccuracy: mean("amountAccuracy"), findingRecall: mean("findingRecall") };
  console.log("Overall:", overall, "Thresholds:", THRESHOLDS);
  const pass = Object.entries(THRESHOLDS).every(([k, t]) => overall[k as keyof typeof overall] >= t);
  console.log(pass ? "PASS" : "BELOW THRESHOLD");
  process.exitCode = pass ? 0 : 1;
}
void main();
