import { Router, type Response } from "express";
import { z } from "zod";
import { requireJson, requireUser } from "../middleware/auth.js";
import { visibleSnapshot } from "../services/visibility.js";
import { checksumOf } from "../store/reference-store.js";
import type { Services } from "../container.js";
import { env } from "../config/env.js";
import { timingSafeEqual } from "node:crypto";
import { dispatchNotifications } from "../services/notifier.js";

const safeEqual = (a: string | undefined, b: string | undefined) => !!a && !!b && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** Daily housekeeping steps registered by later features (reminders, retention). Each returns a short summary. */
export type DailyTask = (services: Services) => Promise<string>;
export const dailyTasks: Array<[string, DailyTask]> = [
  ["reminders", async (services) => {
    const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
    const outcome = await services.runner.runAction("recordReminders", [{ today }], { id: "system-scheduler", name: "Scheduler", role: "staff" }, { internal: true });
    return outcome.body.message;
  }],
  ["notifications", async (services) => (await dispatchNotifications(services)).message],
];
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

  // ── background jobs ──
  // Called by the Next route handler (after()) inside the same function instance; the token never leaves the process.
  router.post("/internal/jobs/run", async (req, res) => {
    if (!safeEqual(req.get("x-medaudit-internal"), process.env.MEDAUDIT_INTERNAL_TOKEN)) return void bad(res, 404, "NOT_FOUND", "Not found");
    const services = await getServices();
    const ran = await services.jobs.runDue(270_000);
    res.json({ data: { ran: ran.map((job) => ({ id: job.id, type: job.type, status: job.status })) } });
  });

  // Vercel Cron (vercel.json) — retries leftover jobs, then runs the daily housekeeping tasks.
  router.get("/cron/daily", async (req, res) => {
    if (!env.CRON_SECRET || !safeEqual(req.get("authorization"), `Bearer ${env.CRON_SECRET}`)) return void bad(res, 401, "UNAUTHENTICATED", "Cron secret required");
    const services = await getServices();
    const ran = await services.jobs.runDue(120_000);
    const summary: Record<string, string> = { jobs: `${ran.length} job(s) run` };
    for (const [name, task] of dailyTasks) {
      try { summary[name] = await task(services); } catch (error) { summary[name] = `failed: ${error instanceof Error ? error.message.slice(0, 200) : "error"}`; }
    }
    console.log(`[cron] ${JSON.stringify(summary)}`);
    res.json({ data: summary });
  });

  router.get("/admin/jobs", requireUser, async (req, res) => {
    if (req.user!.role !== "staff") return void bad(res, 403, "FORBIDDEN", "Staff only");
    const services = await getServices();
    const caseId = typeof req.query.caseId === "string" ? req.query.caseId : undefined;
    res.set("Cache-Control", "no-store");
    res.json({ data: { jobs: await services.jobs.list({ caseId }, 50) } });
  });

  return router;
}
