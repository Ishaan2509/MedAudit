import { Router, type Response } from "express";
import { z } from "zod";
import { requireJson, requireUser } from "../middleware/auth.js";
import { visibleSnapshot } from "../services/visibility.js";
import { checksumOf } from "../store/reference-store.js";
import type { Services } from "../container.js";
import { env } from "../config/env.js";
import { timingSafeEqual } from "node:crypto";
import { dispatchNotifications } from "../services/notifier.js";
import { sendAuthError } from "./http.js";
import { COOKIE_NAME as COOKIE_NAME_FOR_DELETE } from "../middleware/auth.js";
import { STAFF_ROLES, type StaffRole } from "../../../src/lib/engine/prd-types.ts";
import { hasCaseAccess } from "../../../src/lib/engine/store-core.ts";
import { computeAcquisition, dailyReportEmail, istDay } from "../services/acquisition-report.js";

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
  ["retention", async (services) => {
    const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
    const outcome = await services.runner.runAction("runRetention", [{ today }], { id: "system-scheduler", name: "Retention scheduler", role: "staff" }, { internal: true });
    const ids = (outcome.body as { documentIds?: string[] }).documentIds ?? [];
    for (const fileId of ids) await services.files.remove(fileId);
    return outcome.body.message;
  }],
  // Yesterday's sign-ups, bills, fees and feedback (plus the last 7 days) to REPORT_EMAILS.
  ["acquisition-report", async (services) => {
    if (!env.reportEmails.length) return "skipped: REPORT_EMAILS not set";
    if (!services.mailer) return "skipped: email is off (RESEND_API_KEY)";
    const yesterday = istDay(Date.now() - 86_400_000);
    const [users, snapshot] = await Promise.all([services.users.list(), services.runner.read((state) => ({ cases: state.cases, feedback: state.feedback }))]);
    const week = computeAcquisition(users, snapshot, { days: 7, to: yesterday });
    const mail = dailyReportEmail(week.days[week.days.length - 1], week, env.appUrl ? `${env.appUrl}/admin/metrics` : undefined);
    await Promise.all(env.reportEmails.map((to) => services.mailer!.send({ to, ...mail })));
    return `sent to ${env.reportEmails.length} address(es)`;
  }],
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

  // ── growth report: sign-ups and conversions per day, for staff and super admins (admin Metrics page) ──
  router.get("/admin/reports/acquisition", requireUser, async (req, res) => {
    const user = req.user!;
    if (user.role !== "staff" && !(user.role === "admin" && (user.adminRole ?? "super") === "super")) return void bad(res, 403, "FORBIDDEN", "Staff or super admins only");
    const days = Number(req.query.days ?? 30);
    const services = await getServices();
    const [users, snapshot] = await Promise.all([services.users.list(), services.runner.read((state) => ({ cases: state.cases, feedback: state.feedback }))]);
    res.set("Cache-Control", "no-store");
    res.json({ data: computeAcquisition(users, snapshot, { days: Number.isFinite(days) ? days : 30 }) });
  });

  // ── expert-review fee (Razorpay) ──
  const PAYER = { id: "system-billing", name: "Billing", role: "staff" as const };
  router.post("/payments/orders", requireUser, requireJson, async (req, res) => {
    const services = await getServices();
    if (!services.payments) return void bad(res, 503, "PAYMENTS_OFF", "Online payment is not available");
    const caseId = String((req.body as { caseId?: unknown }).caseId ?? "");
    const item = await services.runner.read((state) => state.cases.find((c) => c.id === caseId));
    if (!item || req.user!.role !== "patient" || !hasCaseAccess(item, req.user!.id)) return void bad(res, 404, "NOT_FOUND", "Case not found");
    if (item.payment?.status !== "due") return void bad(res, 409, "NOT_DUE", "No fee is due on this case");
    try {
      const order = await services.payments.createOrder({ amountPaise: item.payment.amount * 100, receipt: caseId, notes: { caseId } });
      await services.runner.runAction("recordPaymentOrder", [{ caseId, orderId: order.id }], PAYER, { internal: true });
      res.json({ data: { orderId: order.id, amount: order.amount, currency: order.currency, keyId: services.payments.keyId, description: item.payment.description } });
    } catch (error) {
      console.error(`[payments] ${error instanceof Error ? error.message : String(error)}`);
      bad(res, 502, "PAYMENT_PROVIDER", "Could not start the payment. Please try again.");
    }
  });
  router.post("/payments/verify", requireUser, requireJson, async (req, res) => {
    const services = await getServices();
    if (!services.payments) return void bad(res, 503, "PAYMENTS_OFF", "Online payment is not available");
    const body = req.body as { caseId?: string; orderId?: string; paymentId?: string; signature?: string };
    if (!body.orderId || !body.paymentId || !body.signature || !services.payments.verifyCheckout(body.orderId, body.paymentId, body.signature)) return void bad(res, 400, "BAD_SIGNATURE", "The payment could not be confirmed. If money was taken, it will be matched automatically or refunded.");
    const item = await services.runner.read((state) => state.cases.find((c) => c.payment?.orderId === body.orderId));
    if (!item || !hasCaseAccess(item, req.user!.id)) return void bad(res, 404, "NOT_FOUND", "Case not found");
    const outcome = await services.runner.runAction("markPaymentPaid", [{ orderId: body.orderId, paymentId: body.paymentId }], PAYER, { internal: true });
    res.json({ data: { result: outcome.body, snapshot: await services.runner.read((state) => visibleSnapshot(state, req.user!)) } });
  });
  // Razorpay → server confirmation, so a closed browser tab never loses a payment. Signed with the webhook secret.
  router.post("/payments/webhook", async (req, res) => {
    const services = await getServices();
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!services.payments || !services.payments.verifyWebhook(raw, String(req.get("x-razorpay-signature") ?? ""))) return void bad(res, 400, "BAD_SIGNATURE", "Invalid signature");
    let event: { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number; status?: string } } } };
    try { event = JSON.parse(raw.toString("utf8")); } catch { return void bad(res, 400, "VALIDATION", "Invalid JSON"); }
    const payment = event.payload?.payment?.entity;
    if ((event.event === "payment.captured" || event.event === "order.paid") && payment?.id && payment.order_id) {
      const outcome = await services.runner.runAction("markPaymentPaid", [{ orderId: payment.order_id, paymentId: payment.id, amountPaise: payment.amount }], PAYER, { internal: true });
      if (!outcome.body.ok) console.error(`[payments] webhook: ${outcome.body.message} (${payment.order_id})`);
    }
    res.json({ data: { ok: true } });
  });

  // Account deletion (patients): every owned case is deleted first; refused while any of them is on legal hold.
  router.delete("/auth/me", requireUser, async (req, res) => {
    const user = req.user!;
    if (user.role !== "patient") return void bad(res, 403, "FORBIDDEN", "Staff accounts are removed by an administrator");
    // Deleting the account would also remove the person's staff or admin access, which only an administrator does.
    if ((user.roles?.length ?? 1) > 1) return void bad(res, 403, "FORBIDDEN", "This account also has a staff or admin role. Ask an administrator to remove that role first.");
    if ((req.body as { confirm?: unknown } | undefined)?.confirm !== "DELETE") return void bad(res, 400, "VALIDATION", "Type DELETE to confirm");
    const services = await getServices();
    const owned = await services.runner.read((state) => state.cases.filter((item) => item.ownerId === user.id && !item.deletedAt).map((item) => ({ id: item.id, hold: !!item.legalHold })));
    if (owned.some((item) => item.hold)) return void bad(res, 409, "LEGAL_HOLD", "One of your cases is under a legal hold, so the account cannot be deleted yet. Contact us.");
    for (const item of owned) {
      const outcome = await services.runner.runAction("requestCaseDeletion", [{ caseId: item.id, confirm: true }], user);
      for (const fileId of (outcome.body as { documentIds?: string[] }).documentIds ?? []) await services.files.remove(fileId);
    }
    // Caregiver access granted to this person on other people's cases ends with the account.
    await services.auth.deleteAccount(user.id);
    res.clearCookie(COOKIE_NAME_FOR_DELETE, { path: "/" });
    res.json({ data: { ok: true, deletedCases: owned.length } });
  });

  // Staff sub-roles and second-factor resets: administrators only.
  const isAdmin = (req: import("express").Request) => req.user?.role === "staff" && (req.user.staffRole ?? "admin") === "admin";
  router.put("/admin/users/:id/role", requireUser, async (req, res) => {
    if (!isAdmin(req)) return void bad(res, 403, "FORBIDDEN", "Administrators only");
    const role = (req.body as { role?: unknown } | undefined)?.role;
    if (typeof role !== "string" || !(STAFF_ROLES as string[]).includes(role)) return void bad(res, 400, "VALIDATION", "Choose a staff role");
    if (req.params.id === req.user!.id && role !== "admin") return void bad(res, 400, "VALIDATION", "You cannot remove your own administrator role");
    const services = await getServices();
    try { await services.auth.setStaffRole(String(req.params.id), role as StaffRole); }
    catch (error) { if (sendAuthError(res, error)) return; throw error; }
    await services.runner.runAction("recordAccessEvent", [{ action: "Staff role changed", detail: `${req.params.id} → ${role}`, actor: req.user!.name }], req.user!, { internal: true }).catch(() => undefined);
    res.json({ data: { ok: true, role } });
  });
  router.post("/admin/users/:id/mfa-reset", requireUser, async (req, res) => {
    if (!isAdmin(req)) return void bad(res, 403, "FORBIDDEN", "Administrators only");
    const services = await getServices();
    await services.auth.resetMfa(String(req.params.id));
    res.json({ data: { ok: true } });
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
