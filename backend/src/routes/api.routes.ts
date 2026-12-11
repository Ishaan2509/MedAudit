import express, { Router, type Request, type Response } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { env } from "../config/env.js";
import { COOKIE_NAME, requireJson, requireUser } from "../middleware/auth.js";
import { AuthError, maskEmail } from "../services/auth.js";
import { passwordResetEmail, verificationEmail } from "../services/mailer.js";
import { newPkce } from "../services/google.js";
import { randomBytes } from "node:crypto";
import { visibleSnapshot } from "../services/visibility.js";
import { verifyAuditLogs } from "../services/audit-chain.js";
import { buildZip } from "../utils/zip.js";
import type { Services } from "../container.js";
import type { AuthUser } from "../../../src/lib/actions-meta.ts";
import { hasCaseAccess, todayIST, validateUploadFile, type StoreSnapshot } from "../../../src/lib/engine/store-core.ts";
import { renderReportHtml } from "../../../src/lib/report-export.ts";
import { prdRouter } from "./prd.routes.js";

const credentials = z.object({ email: z.string().min(3).max(254), password: z.string().min(1).max(200) });
const registration = credentials.extend({ name: z.string().min(2).max(100) });
const actionBody = z.object({ args: z.array(z.unknown()).max(8) });
const preferencesBody = z.object({ language: z.enum(["English", "Hindi"]), email: z.boolean() });
const emailOnly = z.object({ email: z.string().min(3).max(254) });
const resetBody = z.object({ token: z.string().min(10).max(2000), password: z.string().min(1).max(200) });
const passwordOnly = z.object({ password: z.string().min(1).max(200) });
const translateBody = z.object({ texts: z.array(z.string().max(2_000)).min(1).max(30) });
const caregiverBody = z.object({ email: z.string().min(3).max(254), relationship: z.string().min(1).max(60), expiresAt: z.string().max(10), attestation: z.boolean() });

const GOOGLE_COOKIE = "medaudit_google";
/** Only same-site paths are accepted as the place to land after Google sign-in. */
const safeNext = (value: unknown) => typeof value === "string" && /^\/(?!\/)[\w\-./?=&%]*$/.test(value) ? value : undefined;
const SYSTEM_USER: AuthUser = { id: "system-document-service", name: "Document service", role: "staff" };

function setSessionCookie(res: Response, token: string, maxAgeSeconds: number) {
  res.cookie(COOKIE_NAME, token, { httpOnly: true, sameSite: "lax", secure: env.cookieSecure, maxAge: maxAgeSeconds * 1000, path: "/" });
}
const bad = (res: Response, status: number, code: string, message: string) =>
  res.status(status).json({ error: { code, message, requestId: res.locals.requestId } });
const sendAuthError = (res: Response, error: unknown) => {
  if (error instanceof AuthError) { bad(res, error.status, error.code, error.message); return true; }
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

  // ── auth: email + password, or Google ──
  const googleRedirectUri = (req: Request) => {
    const base = env.appUrl ?? `${String(req.headers["x-forwarded-proto"] ?? req.protocol).split(",")[0]}://${String(req.headers["x-forwarded-host"] ?? req.headers.host)}`;
    return `${base}/api/v1/auth/google/callback`;
  };
  const appBase = (req: Request) => googleRedirectUri(req).replace(/\/api\/v1\/auth\/google\/callback$/, "");

  router.get("/auth/options", async (_req, res) => {
    const { google, extractionMode, mailer } = await getServices();
    res.json({ data: { google: !!google, email: !!mailer, extractionMode } });
  });

  /** Sends one of the account emails. A failed send is logged, never shown to the person (it would reveal whether an account exists). */
  const sendMail = async (to: string, build: Omit<import("../services/mailer.js").MailMessage, "to">) => {
    const { mailer } = await getServices();
    if (!mailer) return false;
    try { await mailer.send({ to, ...build }); return true; }
    catch (error) { console.error(`[mail] ${error instanceof Error ? error.message : String(error)}`); return false; }
  };

  router.post("/auth/register", requireJson, async (req, res) => {
    const body = registration.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Name, email and password are required");
    const { auth } = await getServices();
    try {
      const { user, needsVerification } = await auth.register(body.data);
      if (needsVerification) {
        const token = await auth.startVerification(user, { ignoreCooldown: true });
        const sent = token ? await sendMail(user.email, verificationEmail(user.name, `${appBase(req)}/api/v1/auth/verify-email?token=${encodeURIComponent(token)}`)) : false;
        return void res.status(201).json({ data: { needsVerification: true, emailSent: sent, email: user.email } });
      }
      const session = auth.sessionFor(user);
      setSessionCookie(res, session.token, auth.tokenTtlSeconds);
      res.status(201).json({ data: { needsVerification: false, user: session.user } });
    } catch (error) {
      if (sendAuthError(res, error)) return;
      throw error;
    }
  });

  // The link in the verification email: confirm, then send the person to the sign-in page.
  router.get("/auth/verify-email", async (req, res) => {
    const { auth } = await getServices();
    try { await auth.confirmEmail(typeof req.query.token === "string" ? req.query.token : undefined); res.redirect(302, `${appBase(req)}/login?verified=1`); }
    catch { res.redirect(302, `${appBase(req)}/login?error=link-expired`); }
  });

  // Same answer whether or not the address has an account, so this cannot be used to look people up.
  router.post("/auth/resend-verification", requireJson, async (req, res) => {
    const body = emailOnly.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Enter your email address");
    const { auth } = await getServices();
    const pending = await auth.resendVerification(body.data.email);
    if (pending) await sendMail(pending.user.email, verificationEmail(pending.user.name, `${appBase(req)}/api/v1/auth/verify-email?token=${encodeURIComponent(pending.token)}`));
    res.json({ data: { ok: true } });
  });

  router.post("/auth/forgot-password", requireJson, async (req, res) => {
    const body = emailOnly.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Enter your email address");
    const { auth, mailer } = await getServices();
    if (!mailer) return void bad(res, 503, "EMAIL_OFF", "Password reset by email is not available yet.");
    const pending = await auth.startPasswordReset(body.data.email);
    if (pending) await sendMail(pending.user.email, passwordResetEmail(pending.user.name, `${appBase(req)}/reset-password?token=${encodeURIComponent(pending.token)}`));
    res.json({ data: { ok: true } });
  });

  router.post("/auth/reset-password", requireJson, async (req, res) => {
    const body = resetBody.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "A reset link and a new password are required");
    const { auth } = await getServices();
    try { await auth.resetPassword(body.data.token, body.data.password); res.json({ data: { ok: true } }); }
    catch (error) { if (sendAuthError(res, error)) return; throw error; }
  });

  // People who joined with Google have no password yet; this lets them add one so they can also sign in with email.
  router.post("/auth/set-password", requireUser, requireJson, async (req, res) => {
    const body = passwordOnly.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Enter a password");
    const { auth } = await getServices();
    try { await auth.setInitialPassword(req.user!.id, body.data.password); res.json({ data: { ok: true } }); }
    catch (error) { if (sendAuthError(res, error)) return; throw error; }
  });

  router.post("/auth/login", requireJson, async (req, res) => {
    const body = credentials.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Email and password are required");
    const { auth } = await getServices();
    try {
      const session = await auth.login(body.data.email, body.data.password);
      setSessionCookie(res, session.token, auth.tokenTtlSeconds);
      res.json({ data: { user: session.user } });
    } catch (error) {
      if (sendAuthError(res, error)) return;
      throw error;
    }
  });

  // "Continue with Google": a full-page redirect to Google and back. Errors come back to the login page as ?error=…
  router.get("/auth/google", async (req, res) => {
    const { google, auth } = await getServices();
    if (!google) return void res.redirect(302, `${appBase(req)}/login?error=google-unavailable`);
    const state = randomBytes(16).toString("base64url");
    const pkce = newPkce();
    res.cookie(GOOGLE_COOKIE, auth.signGoogleState({ state, verifier: pkce.verifier, next: safeNext(req.query.next) }), { httpOnly: true, sameSite: "lax", secure: env.cookieSecure, maxAge: 10 * 60 * 1000, path: "/api/v1/auth/google" });
    res.redirect(302, google.authorizeUrl({ redirectUri: googleRedirectUri(req), state, codeChallenge: pkce.challenge }));
  });

  router.get("/auth/google/callback", async (req, res) => {
    const { google, auth } = await getServices();
    const fail = (reason: string) => res.redirect(302, `${appBase(req)}/login?error=${reason}`);
    const saved = auth.readGoogleState((req.cookies as Record<string, string> | undefined)?.[GOOGLE_COOKIE]);
    res.clearCookie(GOOGLE_COOKIE, { path: "/api/v1/auth/google" });
    if (!google) return void fail("google-unavailable");
    if (req.query.error) return void fail("google-cancelled");
    if (!saved || typeof req.query.state !== "string" || req.query.state !== saved.state || typeof req.query.code !== "string") return void fail("google-expired");
    try {
      const profile = await google.exchange({ code: req.query.code, redirectUri: googleRedirectUri(req), codeVerifier: saved.verifier });
      const session = await auth.signInWithGoogle(profile);
      setSessionCookie(res, session.token, auth.tokenTtlSeconds);
      const home = session.user.role === "staff" ? "/admin/dashboard" : "/dashboard";
      const next = saved.next && (session.user.role === "staff") === saved.next.startsWith("/admin") ? saved.next : home;
      // New Google accounts still need a language and a password; the welcome page collects both and then continues to `next`.
      const welcome = session.onboarding.language || session.onboarding.password;
      res.redirect(302, `${appBase(req)}${welcome ? `/welcome?next=${encodeURIComponent(next)}` : next}`);
    } catch (error) {
      if (error instanceof AuthError) return void fail(error.status === 403 ? "google-unverified" : "google-conflict");
      console.error(`[google] ${error instanceof Error ? error.message : String(error)}`);
      fail("google-failed");
    }
  });

  router.post("/auth/logout", (_req, res) => {
    res.clearCookie(COOKIE_NAME, { path: "/" });
    res.json({ data: { ok: true } });
  });

  router.get("/auth/me", requireUser, async (req, res) => {
    const { auth } = await getServices();
    res.json({ data: { user: req.user, ...(await auth.getMe(req.user!.id)) } });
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
    // Once the patient has confirmed the bill lines, read the other uploaded records and propose evidence links.
    if (name === "confirmExtraction" && outcome.body.ok && services.reader) {
      const reading = await runSupportingRead(services, String(body.data.args[0]));
      outcome.body = { ...outcome.body, supportingRead: reading };
    }
    // Return the user's refreshed view so the browser never has to guess what changed.
    const snapshot = await runner.read((state) => visibleSnapshot(structuredClone(state), user));
    res.set("Cache-Control", "no-store");
    res.status(outcome.status).json({ data: { result: outcome.body, snapshot } });
  });

  // ── Hindi translation of free text written on a case (analyst explanations, reviewer notes) ──
  router.post("/translate", requireUser, requireJson, async (req, res) => {
    const body = translateBody.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Send { texts: [...] } with at most 30 short texts");
    if (body.data.texts.reduce((sum, text) => sum + text.length, 0) > 12_000) return void bad(res, 413, "TOO_LARGE", "Too much text in one request");
    const { translator } = await getServices();
    if (!translator) return void bad(res, 503, "UNAVAILABLE", "Translation is not switched on");
    try {
      res.set("Cache-Control", "no-store");
      res.json({ data: { translations: await translator.toHindi(body.data.texts) } });
    } catch (error) {
      bad(res, 503, "UNAVAILABLE", `Translation is busy right now: ${error instanceof Error ? error.message.slice(0, 120) : "unknown error"}`);
    }
  });

  // ── caregiver access (PRD FR-004): the owner names an existing account by email ──
  router.post("/cases/:id/caregivers", requireUser, requireJson, async (req, res) => {
    const user = req.user!;
    if (user.role !== "patient") return void bad(res, 403, "FORBIDDEN", "Only the patient's account can share a case");
    const body = caregiverBody.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Email, relationship, expiry date and confirmation are required");
    const { auth, runner } = await getServices();
    const caseId = String(req.params.id);
    const owner = await runner.read((state) => state.cases.find((item) => item.id === caseId)?.ownerId);
    if (owner !== user.id) return void bad(res, 404, "NOT_FOUND", "Case not found");
    const caregiver = await auth.findUserByEmail(body.data.email);
    if (!caregiver || caregiver.role !== "patient") return void bad(res, 404, "NOT_FOUND", "No MedAudit account uses this email. Ask the person to create an account first, then try again.");
    const outcome = await runner.runAction("grantCaregiverAccess", [{
      caseId, caregiverId: caregiver.id, caregiverName: caregiver.name, contactHint: maskEmail(caregiver.email),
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

  // ── automated reading of supporting records: staff can re-run it; matches arrive as reviewable evidence links ──
  router.post("/cases/:id/read-evidence", requireUser, async (req, res) => {
    const user = req.user!;
    if (user.role !== "staff") return void bad(res, 403, "FORBIDDEN", "Only staff can run automated reading");
    const services = await getServices();
    const result = await runSupportingRead(services, String(req.params.id));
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

  router.use(prdRouter(getServices));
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
  const missing = target.bills.length - bills.length;
  if (!bills.length) return record(services, caseId, "extraction", { ok: false, message: "The itemized bill file was not received by the server, so it cannot be read. Ask the patient to upload it again from the case page." });
  try {
    const result = await extractor.extract(bills);
    if (missing) result.warnings.push(`${missing} itemized bill file(s) were not received and were skipped`);
    if (!result.rows.length) return record(services, caseId, "extraction", { ok: false, message: `No bill lines could be read${result.warnings.length ? ` (${result.warnings.slice(0, 2).join("; ")})` : ""}. Retry, or enter the lines by hand.` });
    const outcome = await runner.runAction("applyExtraction", [{ caseId, source: "ai", model: result.model, actor: SYSTEM_USER.name, rows: result.rows, header: result.header, warnings: result.warnings }], SYSTEM_USER, { internal: true });
    return record(services, caseId, "extraction", { ok: outcome.body.ok, message: outcome.body.message, model: result.model });
  } catch (error) {
    return record(services, caseId, "extraction", { ok: false, message: `Automated reading of the bill failed: ${error instanceof Error ? error.message.slice(0, 300) : "unknown error"}. Click “Retry automated extraction”, or enter the lines by hand.` });
  }
}

/** Saves the outcome of an automated step on the case (staff see it and can retry) and passes it back to the caller. */
async function record<T extends { ok: boolean; message: string; linked?: number; pending?: number; model?: string }>(services: Services, caseId: string, kind: "extraction" | "supportingRead", result: T): Promise<T> {
  await services.runner.runAction("recordAutomationResult", [{ caseId, kind, ...result }], SYSTEM_USER, { internal: true });
  return result;
}

function hasExpectedSignature(data: Buffer, mime: string) {
  if (mime === "application/pdf") return data.subarray(0, 5).toString("latin1") === "%PDF-";
  if (mime === "image/png") return data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  return data[0] === 0xff && data[1] === 0xd8;
}

const EVENT_FOR_TYPE: Record<string, string> = {
  "prescription": "prescribed", "pharmacy issue record": "issued", "medication administration record (mar)": "administered",
  "lab report": "performed", "radiology report": "performed", "operative note": "performed", "operating theatre record": "performed",
  "session notes/logs": "performed", "transfusion record": "performed", "bed occupancy and transfer logs": "occupied",
};
const AUTO_ACCEPT_AT = 0.85;

/**
 * Reads every uploaded supporting record (anything other than the itemized bill) and links it to the bill lines it
 * supports. Strong matches are accepted; weaker ones wait as "pending" for an analyst. The model never decides an audit outcome.
 */
export async function runSupportingRead(services: Services, caseId: string): Promise<{ ok: boolean; message: string; linked?: number; pending?: number }> {
  const { reader, runner, files } = services;
  if (!reader) return { ok: false, message: "Automated reading is not switched on (EXTRACTION_MODE=ai). An analyst can link records by hand." };
  const view = await runner.read((state) => {
    const item = state.cases.find((entry) => entry.id === caseId);
    if (!item) return undefined;
    return {
      lines: state.lineItems.filter((line) => line.caseId === caseId).map((line) => ({ id: line.id, description: line.description })),
      docs: state.documents.filter((doc) => doc.caseId === caseId && (doc.evidenceType ?? "").trim() && (doc.evidenceType ?? "").trim().toLowerCase() !== "itemized bill").map((doc) => ({ id: doc.id, name: doc.name, evidenceType: String(doc.evidenceType), pageCount: doc.pageCount })),
    };
  });
  if (!view) return { ok: false, message: "Case not found" };
  if (!view.lines.length) return { ok: false, message: "Bill lines must be confirmed before records can be matched to them" };
  if (!view.docs.length) return record(services, caseId, "supportingRead", { ok: true, linked: 0, pending: 0, message: "No supporting records (discharge summary, lab, pharmacy …) were uploaded, so there was nothing to read." });
  let linked = 0, pending = 0; const notes: string[] = [];
  // Read the records side by side so the whole step fits in one request.
  const reads = await Promise.all(view.docs.map(async (doc) => {
    const stored = await files.get(doc.id);
    if (!stored) return { doc, missing: true as const };
    try {
      return { doc, read: await reader.readSupporting({ documentId: doc.id, name: doc.name, mimeType: stored.mimeType, data: stored.data, evidenceType: doc.evidenceType }, view.lines, 200_000) };
    } catch (error) {
      return { doc, error: error instanceof Error ? error.message.slice(0, 200) : "failed" };
    }
  }));
  for (const entry of reads) {
    const { doc } = entry;
    if ("missing" in entry) { notes.push(`${doc.name}: file not received — ask the patient to upload it again`); continue; }
    if ("error" in entry) { notes.push(`${doc.name}: ${entry.error}`); continue; }
    const read = entry.read;
    if (!read.readable) { notes.push(`${doc.name} could not be read`); continue; }
    for (const match of read.matches) {
      if (match.confidence < 0.5) continue;
      const accepted = match.confidence >= AUTO_ACCEPT_AT;
      const page = match.page && (!doc.pageCount || match.page <= doc.pageCount) ? match.page : undefined;
      const outcome = await runner.runAction("addEvidenceLink", [{
        caseId, lineId: match.lineId, documentId: doc.id, relationship: "supporting", evidenceType: doc.evidenceType,
        pageNumber: page, recordReference: match.reference ?? (page ? undefined : doc.name), extractedText: match.quote,
        matchReason: `Read automatically from ${doc.name}${match.reference ? ` (${match.reference})` : ""}; an analyst can reject this match.`,
        confidence: match.confidence, reviewStatus: accepted ? "accepted" : "pending",
        serviceEventType: EVENT_FOR_TYPE[doc.evidenceType.trim().toLowerCase()], actor: "Automated reading",
      }], SYSTEM_USER, { internal: true });
      if (outcome.body.ok) { if (accepted) linked++; else pending++; }
      else if (!notes.includes(outcome.body.message)) notes.push(outcome.body.message);
    }
  }
  const failedAll = reads.length > 0 && notes.length >= reads.length && linked + pending === 0;
  return record(services, caseId, "supportingRead", { ok: !failedAll, linked, pending, message: `${linked} record match(es) linked, ${pending} waiting for analyst review${notes.length ? `; ${notes.join("; ")}` : ""}.` });
}
