import { Router, type Response } from "express";
import { z } from "zod";
import { requireJson, requireUser } from "../middleware/auth.js";
import { visibleSnapshot } from "../services/visibility.js";
import { checksumOf } from "../store/reference-store.js";
import type { Services } from "../container.js";
import { parseReferenceCsv } from "../../../src/lib/engine/reference-lookup.ts";

export const bad = (res: Response, status: number, code: string, message: string) =>
  res.status(status).json({ error: { code, message, requestId: res.locals.requestId } });

const importBody = z.object({ csv: z.string().min(10).max(4_000_000) });

/** Routes added for the PRD completion work. Mounted under /api/v1 by apiRouter. */
export function prdRouter(getServices: () => Promise<Services>) {
  const router = Router();

  // ── reference data: import entries for a DRAFT dataset (FR-038) ──
  router.put("/reference/datasets/:id/entries", requireUser, requireJson, async (req, res) => {
    const user = req.user!;
    if (user.role !== "staff") return void bad(res, 403, "FORBIDDEN", "Staff only");
    const body = importBody.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Send { csv: \"...\" } with the file contents");
    const services = await getServices();
    const datasetId = String(req.params.id);
    const dataset = await services.runner.read((state) => state.referenceDatasets.find((item) => item.id === datasetId));
    if (!dataset) return void bad(res, 404, "NOT_FOUND", "Dataset not found");
    if (dataset.status !== "draft") return void bad(res, 409, "NOT_DRAFT", "Only a draft dataset can be changed. Create a new version to replace an approved one.");
    const parsed = parseReferenceCsv(body.data.csv, datasetId);
    if (!parsed.entries.length) return void res.status(400).json({ data: { result: { ok: false, message: "No valid rows were found", problems: parsed.problems.slice(0, 50) } } });
    const checksum = checksumOf(parsed.entries);
    await services.references.put(datasetId, parsed.entries, checksum);
    const outcome = await services.runner.runAction("recordReferenceImport", [{ datasetId, count: parsed.entries.length, checksum, actor: user.name, problems: parsed.problems.length }], user, { internal: true });
    const snapshot = await services.runner.read((state) => visibleSnapshot(structuredClone(state), user));
    res.status(outcome.status).json({ data: { result: { ...outcome.body, problems: parsed.problems.slice(0, 50), problemCount: parsed.problems.length }, snapshot } });
  });

  // ── reference data: search one dataset (analysts map bill lines to exact entries) ──
  router.get("/reference/datasets/:id/entries", requireUser, async (req, res) => {
    const user = req.user!;
    if (user.role !== "staff") return void bad(res, 403, "FORBIDDEN", "Staff only");
    const services = await getServices();
    const datasets = await services.runner.read((state) => state.referenceDatasets);
    const datasetId = String(req.params.id);
    if (!datasets.some((item) => item.id === datasetId)) return void bad(res, 404, "NOT_FOUND", "Dataset not found");
    await services.referenceCache.sync(datasets);
    const q = typeof req.query.q === "string" ? req.query.q.slice(0, 100) : "";
    res.set("Cache-Control", "no-store");
    res.json({ data: { entries: services.referenceCache.lookup.search(datasetId, q, 25), total: services.referenceCache.lookup.count(datasetId) } });
  });

  return router;
}
