import express, { Router, type Request, type Response } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { env } from "../config/env.js";
import { COOKIE_NAME, requireJson, requireUser } from "../middleware/auth.js";
import { AuthError, maskMobile, normaliseMobile } from "../services/auth.js";
import { visibleSnapshot } from "../services/visibility.js";
import { verifyAuditLogs } from "../services/audit-chain.js";
import { buildZip } from "../utils/zip.js";
import type { Services } from "../container.js";
import type { AuthUser } from "../../../src/lib/actions-meta.ts";
import { hasCaseAccess, todayIST, validateUploadFile, type StoreSnapshot } from "../../../src/lib/engine/store-core.ts";
import { renderReportHtml } from "../../../src/lib/report-export.ts";

const credentials = z.object({ mobile: z.string().min(5).max(20), password: z.string().min(1).max(200) });
const registration = credentials.extend({ name: z.string().min(2).max(100) });
const actionBody = z.object({ args: z.array(z.unknown()).max(8) });
const otpRequest = z.object({ mobile: z.string().min(5).max(20), purpose: z.enum(["login", "register", "reset"]) });
const otpVerify = otpRequest.extend({ code: z.string().min(4).max(10), name: z.string().max(100).optional(), password: z.string().max(200).optional() });
const preferencesBody = z.object({ language: z.enum(["English", "Hindi"]), sms: z.boolean(), email: z.boolean(), whatsapp: z.boolean() });
const caregiverBody = z.object({ mobile: z.string().min(5).max(20), relationship: z.string().min(1).max(60), expiresAt: z.string().max(10), attestation: z.boolean() });

const MFA_COOKIE = "medaudit_mfa";
const SYSTEM_USER: AuthUser = { id: "system-document-service", name: "Document service", role: "staff" };

function setSessionCookie(res: Response, token: string, maxAgeSeconds: number) {
  res.cookie(COOKIE_NAME, token, { httpOnly: true, sameSite: "lax", secure: env.cookieSecure, maxAge: maxAgeSeconds * 1000, path: "/" });
}
const bad = (res: Response, status: number, code: string, message: string) =>
  res.status(status).json({ error: { code, message, requestId: res.locals.requestId } });
const sendAuthError = (res: Response, error: unknown) => {
  if (error instanceof AuthError) { bad(res, error.status, "AUTH", error.message); return true; }
  return false;
};

/** Owner, active caregiver or staff. Everyone else gets the same 404 as for a case that does not exist. */
function canSeeCase(snapshot: StoreSnapshot, caseId: string | undefined, user: AuthUser) {
  const item = caseId ? snapshot.cases.find((entry) => entry.id === caseId) : undefined;
  if (!item) return undefined;
  return user.role === "staff" || hasCaseAccess(item, user.id) ? item : undefined;
}

export function apiRouter(getServices: () => Promise<Services>) {
  const router = Router();

  // ── auth ──
  router.get("/auth/options", async (_req, res) => {
    const { otp, extractionMode } = await getServices();
    res.json({ data: { otp: otp.enabled, staffMfa: env.staffMfa, extractionMode } });
  });

  router.post("/auth/register", requireJson, async (req, res) => {
    const body = registration.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Name, mobile number and password are required");
    const { auth } = await getServices();
    try {
      await auth.register(body.data);
      const session = await auth.login(body.data.mobile, body.data.password);
      setSessionCookie(res, session.token, auth.tokenTtlSeconds);
      res.status(201).json({ data: { user: session.user } });
    } catch (error) {
      if (sendAuthError(res, error)) return;
      throw error;
    }
  });

  router.post("/auth/login", requireJson, async (req, res) => {
    const body = credentials.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Mobile number and password are required");
    const { auth, otp } = await getServices();
    try {
      const session = await auth.login(body.data.mobile, body.data.password);
      // Staff MFA (PRD NFR-01): the password alone does not create a session; an SMS code to the account's number must follow.
      if (session.user.role === "staff" && env.staffMfa) {
        const record = await auth.findUserByMobile(body.data.mobile);
        const sent = await otp.request(record!.mobile, "mfa");
        res.cookie(MFA_COOKIE, auth.signMfaChallenge(session.user), { httpOnly: true, sameSite: "lax", secure: env.cookieSecure, maxAge: 10 * 60 * 1000, path: "/" });
        return void res.status(202).json({ data: { mfaRequired: true, mobileHint: maskMobile(record!.mobile), ...sent } });
      }
      setSessionCookie(res, session.token, auth.tokenTtlSeconds);
      res.json({ data: { user: session.user } });
    } catch (error) {
      if (sendAuthError(res, error)) return;
      throw error;
    }
  });

  router.post("/auth/mfa/verify", requireJson, async (req, res) => {
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    const { auth, otp } = await getServices();
    const record = await auth.verifyMfaChallenge((req.cookies as Record<string, string> | undefined)?.[MFA_COOKIE]);
    if (!record) return void bad(res, 401, "AUTH", "Your sign-in attempt expired. Enter your password again.");
    try {
      await otp.verify(record.mobile, "mfa", code);
      const session = auth.sessionFor(record);
      res.clearCookie(MFA_COOKIE, { path: "/" });
      setSessionCookie(res, session.token, auth.tokenTtlSeconds);
      res.json({ data: { user: session.user } });
    } catch (error) {
      if (sendAuthError(res, error)) return;
      throw error;
    }
  });

  // One-time SMS codes (PRD FR-001): sign in, create an account, or reset a password.
  router.post("/auth/otp/request", requireJson, async (req, res) => {
    const body = otpRequest.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Enter your mobile number");
    const mobile = normaliseMobile(body.data.mobile);
    if (!/^\+91\d{10}$/.test(mobile)) return void bad(res, 400, "VALIDATION", "Enter a valid 10-digit Indian mobile number");
    const { auth, otp } = await getServices();
    try {
      const existing = await auth.findUserByMobile(mobile);
      if (body.data.purpose === "register" && existing) return void bad(res, 409, "AUTH", "An account with this mobile number already exists. Sign in instead.");
      // Staff sign in with password (+ MFA); a code alone never opens a staff session.
      const deliver = body.data.purpose === "register" ? true : !!existing && (body.data.purpose === "reset" || existing.role === "patient");
      // Same reply whether or not the account exists, so the endpoint cannot be used to discover who has an account.
      const sent = await otp.request(mobile, body.data.purpose, deliver);
      res.json({ data: { sent: true, ...sent } });
    } catch (error) {
      if (sendAuthError(res, error)) return;
      throw error;
    }
  });

  router.post("/auth/otp/verify", requireJson, async (req, res) => {
    const body = otpVerify.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Enter the 6-digit code");
    const mobile = normaliseMobile(body.data.mobile);
    const { auth, otp } = await getServices();
    try {
      if (body.data.purpose === "register" && (body.data.name ?? "").trim().length < 2) return void bad(res, 400, "VALIDATION", "Enter your full name");
      if (body.data.purpose === "reset" && (body.data.password ?? "").length < 8) return void bad(res, 400, "VALIDATION", "Choose a new password of at least 8 characters");
      await otp.verify(mobile, body.data.purpose, body.data.code.trim());
      if (body.data.purpose === "reset") {
        await auth.resetPassword(mobile, body.data.password ?? "");
        return void res.json({ data: { reset: true } });
      }
      const session = body.data.purpose === "register"
        ? await auth.registerVerified({ name: body.data.name ?? "", mobile })
        : await auth.loginVerified(mobile);
      if (session.user.role !== "patient") return void bad(res, 403, "AUTH", "Staff accounts sign in with their password");
      setSessionCookie(res, session.token, auth.tokenTtlSeconds);
      res.status(body.data.purpose === "register" ? 201 : 200).json({ data: { user: session.user } });
    } catch (error) {
      if (sendAuthError(res, error)) return;
      throw error;
    }
  });

  router.post("/auth/logout", (_req, res) => {
    res.clearCookie(COOKIE_NAME, { path: "/" });
    res.clearCookie(MFA_COOKIE, { path: "/" });
    res.json({ data: { ok: true } });
  });

  router.get("/auth/me", requireUser, async (req, res) => {
    const { auth } = await getServices();
    res.json({ data: { user: req.user, preferences: await auth.getPreferences(req.user!.id) } });
  });

  // Language and notification channels are saved on the account, not in one browser (PRD FR-035, FR-036).
  router.put("/auth/me/preferences", requireUser, requireJson, async (req, res) => {
    const body = preferencesBody.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Invalid preferences");
    const { auth } = await getServices();
    await auth.setPreferences(req.user!.id, body.data);
    res.json({ data: { preferences: body.data } });
  });

  // ── state: everything the signed-in user is allowed to see ──
  router.get("/state", requireUser, async (req, res) => {
    const { runner } = await getServices();
    const user = req.user!;
    const snapshot = await runner.read((state) => visibleSnapshot(structuredClone(state), user));
    res.set("Cache-Control", "no-store");
    res.json({ data: { snapshot, user } });
  });

  // ── workflow actions: the engine enforces every gate; the registry enforces who may call what ──
  router.post("/actions/:name", requireUser, requireJson, async (req, res) => {
    const body = actionBody.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Body must be { args: [...] }");
    const services = await getServices();
    const { runner } = services;
    const user = req.user!;
    const name = String(req.params.name);
    const outcome = await runner.runAction(name, body.data.args, user);
    // Accepting a case at intake starts automated extraction straight away when it is enabled.
    if (name === "intakeDecision" && body.data.args[1] === "Accepted" && outcome.body.ok && services.extractionMode === "ai") {
      const extraction = await runExtraction(services, String(body.data.args[0]));
      outcome.body = { ...outcome.body, extraction };
      if (extraction.ok) outcome.body.message = `${outcome.body.message} ${extraction.message}`;
    }
    // Return the user's refreshed view so the browser never has to guess what changed.
    const snapshot = await runner.read((state) => visibleSnapshot(structuredClone(state), user));
    res.set("Cache-Control", "no-store");
    res.status(outcome.status).json({ data: { result: outcome.body, snapshot } });
  });

  // ── caregiver access (PRD FR-004): the owner names an existing account by mobile number ──
  router.post("/cases/:id/caregivers", requireUser, requireJson, async (req, res) => {
    const user = req.user!;
    if (user.role !== "patient") return void bad(res, 403, "FORBIDDEN", "Only the patient's account can share a case");
    const body = caregiverBody.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Mobile number, relationship, expiry date and confirmation are required");
    const { auth, runner } = await getServices();
    const caseId = String(req.params.id);
    const owner = await runner.read((state) => state.cases.find((item) => item.id === caseId)?.ownerId);
    if (owner !== user.id) return void bad(res, 404, "NOT_FOUND", "Case not found");
    const caregiver = await auth.findUserByMobile(body.data.mobile);
    if (!caregiver || caregiver.role !== "patient") return void bad(res, 404, "NOT_FOUND", "No MedAudit account uses this mobile number. Ask the person to create an account first, then try again.");
    const outcome = await runner.runAction("grantCaregiverAccess", [{
      caseId, caregiverId: caregiver.id, caregiverName: caregiver.name, mobileHint: maskMobile(caregiver.mobile),
      relationship: body.data.relationship, expiresAt: body.data.expiresAt, attestation: body.data.attestation, actor: user.name, actorId: user.id,
    }], user, { internal: true });
    const snapshot = await runner.read((state) => visibleSnapshot(structuredClone(state), user));
    res.status(outcome.status).json({ data: { result: outcome.body, snapshot } });
  });

  // ── automated extraction (PRD FR-007): staff can (re)run it for a case waiting for bill lines ──
  router.post("/cases/:id/extract", requireUser, async (req, res) => {
    const user = req.user!;
    if (user.role !== "staff") return void bad(res, 403, "FORBIDDEN", "Only staff can run extraction");
    const services = await getServices();
    const result = await runExtraction(services, String(req.params.id));
    const snapshot = await services.runner.read((state) => visibleSnapshot(structuredClone(state), user));
    res.status(result.ok ? 200 : 400).json({ data: { result, snapshot } });
  });

  // ── evidence pack (PRD FR-018): report, approved letter, stored source files and a checksum manifest ──
  router.get("/cases/:id/evidence-pack", requireUser, async (req, res) => {
    const user = req.user!;
    const { runner, files } = await getServices();
    const caseId = String(req.params.id);
    const view = await runner.read((state) => {
      const item = canSeeCase(state, caseId, user);
      if (!item) return undefined;
      const report = state.reportSnapshots.filter((entry) => entry.caseId === caseId).sort((a, b) => b.version - a.version)[0];
      return { item: structuredClone(item), report: report && structuredClone(report), documents: state.documents.filter((entry) => entry.caseId === caseId).map((entry) => ({ ...entry })) };
    });
    if (!view) return void bad(res, 404, "NOT_FOUND", "Case not found");
    if (!view.item.reportApproved || !view.report) return void bad(res, 409, "NOT_READY", "The evidence pack is available once the report is published");
    const generatedAt = new Date().toISOString();
    const entries: Array<{ name: string; data: Buffer }> = [];
    entries.push({ name: "report.html", data: Buffer.from(renderReportHtml({ ...view, report: view.report, generatedAt }), "utf8") });
    if (view.item.approvedLetterText) entries.push({ name: "approved-letter.txt", data: Buffer.from(`${view.item.approvedLetterText}\n\n---\nApproved by the patient on ${view.item.letterApprovedAt ?? "date not recorded"}. MedAudit does not send letters.\n`, "utf8") });
    const included: Array<{ file: string; documentId: string; type?: string; sha256: string; bytes: number }> = [];
    const missing: string[] = [];
    for (const [index, document] of view.documents.entries()) {
      const stored = await files.get(document.id);
      if (!stored) { missing.push(document.name); continue; }
      const safe = document.name.replace(/[^\w.\- ]+/g, "_").slice(0, 120);
      const name = `documents/${String(index + 1).padStart(2, "0")}-${safe}`;
      entries.push({ name, data: stored.data });
      included.push({ file: name, documentId: document.id, type: document.evidenceType, sha256: createHash("sha256").update(stored.data).digest("hex"), bytes: stored.data.length });
    }
    entries.push({ name: "manifest.json", data: Buffer.from(JSON.stringify({ caseId, reportVersion: view.report.version, generatedAt, generatedFor: user.role, files: included, notStored: missing }, null, 2), "utf8") });
    entries.unshift({ name: "README.txt", data: Buffer.from(`MedAudit evidence pack for case ${caseId} (report version ${view.report.version}).\n\nreport.html — the published audit report (open in a browser; print to save as PDF).\n${view.item.approvedLetterText ? "approved-letter.txt — the letter you approved. MedAudit has not sent it.\n" : ""}documents/ — your stored source documents, unchanged.\nmanifest.json — SHA-256 checksums so anyone can confirm the files were not altered.\n${missing.length ? `\nNot included (no stored file): ${missing.join(", ")}\n` : ""}\nThis pack is not legal advice and does not guarantee any outcome.\n`, "utf8") });
    await runner.runAction("recordAccessEvent", [{ caseId, action: "Evidence pack exported", detail: `${included.length} file(s) by ${user.role} ${user.id}`, actor: user.name }], user, { internal: true });
    res.set({ "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="MedAudit-${caseId}-evidence-pack.zip"`, "Cache-Control": "private, no-store" });
    res.send(buildZip(entries));
  });

  // ── staff administration ──
  router.get("/admin/users", requireUser, async (req, res) => {
    if (req.user!.role !== "staff") return void bad(res, 403, "FORBIDDEN", "Staff only");
    const { auth, runner } = await getServices();
    const counts = await runner.read((state) => {
      const owned = new Map<string, number>(); const shared = new Map<string, number>(); const today = todayIST();
      for (const item of state.cases) {
        owned.set(item.ownerId, (owned.get(item.ownerId) ?? 0) + 1);
        for (const grant of item.caregivers ?? []) if (!grant.revokedAt && grant.expiresAt >= today) shared.set(grant.userId, (shared.get(grant.userId) ?? 0) + 1);
      }
      return { owned: Object.fromEntries(owned), shared: Object.fromEntries(shared) };
    });
    const users = (await auth.listUsers()).map((user) => ({ ...user, cases: counts.owned[user.id] ?? 0, sharedCases: counts.shared[user.id] ?? 0 }));
    res.set("Cache-Control", "no-store");
    res.json({ data: { users } });
  });

  router.get("/admin/audit-log/verify", requireUser, async (req, res) => {
    if (req.user!.role !== "staff") return void bad(res, 403, "FORBIDDEN", "Staff only");
    const { runner } = await getServices();
    const report = await runner.read((state) => verifyAuditLogs(state.auditLogs));
    res.json({ data: report });
  });

  // ── document bytes ──
  router.put("/documents/:id/file", requireUser, express.raw({ type: () => true, limit: env.maxUploadBytes }), async (req, res) => {
    const { runner, files } = await getServices();
    const user = req.user!;
    const id = String(req.params.id);
    const doc = await runner.read((state) => {
      const found = state.documents.find((item) => item.id === id);
      if (!found) return undefined;
      const item = canSeeCase(state, found.caseId, user);
      return { name: found.name, caseId: found.caseId, owner: item?.ownerId, allowed: user.role === "staff" || !!item };
    });
    if (!doc || !doc.allowed) return void bad(res, 404, "NOT_FOUND", "Document not found");
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const problem = validateUploadFile(doc.name, data.length);
    if (problem) return void bad(res, 400, "VALIDATION", problem);
    const mimeType = /\.pdf$/i.test(doc.name) ? "application/pdf" : /\.png$/i.test(doc.name) ? "image/png" : "image/jpeg";
    if (!hasExpectedSignature(data, mimeType)) return void bad(res, 400, "VALIDATION", "The file contents do not match its type");
    await files.put({ id, caseId: doc.caseId, name: doc.name, mimeType, sizeBytes: data.length, data, ownerId: doc.owner ?? user.id });
    await runner.markDocumentStored(id);
    res.json({ data: { id, sizeBytes: data.length } });
  });

  router.get("/documents/:id/file", requireUser, async (req: Request, res) => {
    const { runner, files } = await getServices();
    const user = req.user!;
    const id = String(req.params.id);
    const doc = await runner.read((state) => {
      const found = state.documents.find((item) => item.id === id);
      if (!found) return undefined;
      return { caseId: found.caseId, allowed: user.role === "staff" || !!canSeeCase(state, found.caseId, user) };
    });
    const file = doc?.allowed ? await files.get(id) : undefined;
    if (!file) return void bad(res, 404, "NOT_FOUND", "No file is stored for this document");
    // Every view or download of a stored document is recorded in the audit log (PRD FR-037).
    await runner.runAction("recordAccessEvent", [{ caseId: doc?.caseId, action: req.query.download ? "Document downloaded" : "Document viewed", detail: `${file.name} (${id}) by ${user.role} ${user.id}`, actor: user.name }], user, { internal: true });
    res.set({
      "Content-Type": file.mimeType,
      "Content-Disposition": `${req.query.download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    });
    res.send(file.data);
  });

  return router;
}

/** Sends the stored itemized bill(s) to the extraction service and records the proposed lines through the engine. */
async function runExtraction(services: Services, caseId: string): Promise<{ ok: boolean; message: string }> {
  const { extractor, runner, files } = services;
  if (!extractor) return { ok: false, message: "Automated extraction is not switched on (EXTRACTION_MODE=ai). An analyst can enter the bill lines by hand." };
  const target = await runner.read((state) => {
    const item = state.cases.find((entry) => entry.id === caseId);
    if (!item) return undefined;
    return { status: item.status, bills: state.documents.filter((entry) => entry.caseId === caseId && entry.evidenceType?.trim().toLowerCase() === "itemized bill").map((entry) => ({ id: entry.id, name: entry.name })) };
  });
  if (!target) return { ok: false, message: "Case not found" };
  if (target.status !== "Documents Received") return { ok: false, message: "Extraction runs only after intake acceptance and before bill lines exist" };
  const bills = [];
  for (const bill of target.bills) {
    const stored = await files.get(bill.id);
    if (stored) bills.push({ documentId: bill.id, name: bill.name, mimeType: stored.mimeType, data: stored.data });
  }
  if (!bills.length) return { ok: false, message: "The itemized bill file has not been uploaded, so it cannot be read. Ask the patient to upload it again." };
  try {
    const result = await extractor.extract(bills);
    if (!result.rows.length) return { ok: false, message: `No bill lines could be read${result.warnings.length ? ` (${result.warnings.slice(0, 2).join("; ")})` : ""}. An analyst can enter them by hand.` };
    const outcome = await runner.runAction("applyExtraction", [{ caseId, source: "ai", model: result.model, actor: SYSTEM_USER.name, rows: result.rows, header: result.header, warnings: result.warnings }], SYSTEM_USER, { internal: true });
    return { ok: outcome.body.ok, message: outcome.body.message };
  } catch (error) {
    return { ok: false, message: `Automated extraction failed (${error instanceof Error ? error.message.slice(0, 160) : "unknown error"}). Retry, or enter the lines by hand.` };
  }
}

function hasExpectedSignature(data: Buffer, mime: string) {
  if (mime === "application/pdf") return data.subarray(0, 5).toString("latin1") === "%PDF-";
  if (mime === "image/png") return data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  return data[0] === 0xff && data[1] === 0xd8;
}
