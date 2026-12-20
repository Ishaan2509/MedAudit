import { Router } from "express";
import { z } from "zod";
import type { Services } from "../container.js";
import { raiseAlert } from "../services/alerts.js";

const report = z.object({
  message: z.string().min(1).max(500),
  where: z.string().max(300).optional(),
  stack: z.string().max(4000).optional(),
  digest: z.string().max(100).optional(),
});

// A browser could be made to send many of these; keep a per-address limit (per function instance, which is enough here).
const WINDOW_MS = 60_000;
const PER_WINDOW = 10;
const recent = new Map<string, { start: number; count: number }>();

/** Errors that happen in visitors' browsers (crashed pages, failed scripts), reported by src/instrumentation-client.ts. */
export function monitoringRouter(getServices: () => Promise<Services>) {
  const router = Router();
  router.post("/", async (req, res) => {
    const body = report.safeParse(req.body);
    if (!body.success) return void res.status(204).end();
    const sender = String(req.headers["x-real-ip"] ?? req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "unknown").split(",")[0].trim();
    const now = Date.now();
    const seen = recent.get(sender);
    if (seen && now - seen.start < WINDOW_MS && seen.count >= PER_WINDOW) return void res.status(204).end();
    recent.set(sender, seen && now - seen.start < WINDOW_MS ? { start: seen.start, count: seen.count + 1 } : { start: now, count: 1 });
    if (recent.size > 5000) recent.clear();
    await getServices(); // makes sure the alert email is configured on a fresh instance
    // Only the page path is kept (no query string, which could hold a reset token or similar).
    const where = (body.data.where ?? "").split(/[?#]/)[0];
    await raiseAlert({ source: "website", message: body.data.message, where, stack: body.data.stack, requestId: body.data.digest });
    res.status(204).end();
  });
  return router;
}
