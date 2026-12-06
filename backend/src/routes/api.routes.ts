import express, { Router, type Response } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { COOKIE_NAME, requireJson, requireUser } from "../middleware/auth.js";
import { AuthError } from "../services/auth.js";
import { visibleSnapshot } from "../services/visibility.js";
import type { Services } from "../container.js";
import { validateUploadFile } from "../../../src/lib/engine/store-core.ts";

const credentials = z.object({ mobile: z.string().min(5).max(20), password: z.string().min(1).max(200) });
const registration = credentials.extend({ name: z.string().min(2).max(100) });
const actionBody = z.object({ args: z.array(z.unknown()).max(8) });

function setSessionCookie(res: Response, token: string, maxAgeSeconds: number) {
  res.cookie(COOKIE_NAME, token, { httpOnly: true, sameSite: "lax", secure: env.cookieSecure, maxAge: maxAgeSeconds * 1000, path: "/" });
}
const bad = (res: Response, status: number, code: string, message: string) =>
  res.status(status).json({ error: { code, message, requestId: res.locals.requestId } });

export function apiRouter(getServices: () => Promise<Services>) {
  const router = Router();

  // ── auth ──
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
      if (error instanceof AuthError) return void bad(res, error.status, "AUTH", error.message);
      throw error;
    }
  });

  router.post("/auth/login", requireJson, async (req, res) => {
    const body = credentials.safeParse(req.body);
    if (!body.success) return void bad(res, 400, "VALIDATION", "Mobile number and password are required");
    const { auth } = await getServices();
    try {
      const session = await auth.login(body.data.mobile, body.data.password);
      setSessionCookie(res, session.token, auth.tokenTtlSeconds);
      res.json({ data: { user: session.user } });
    } catch (error) {
      if (error instanceof AuthError) return void bad(res, error.status, "AUTH", error.message);
      throw error;
    }
  });

  router.post("/auth/logout", (_req, res) => {
    res.clearCookie(COOKIE_NAME, { path: "/" });
    res.json({ data: { ok: true } });
  });

  router.get("/auth/me", requireUser, (req, res) => { res.json({ data: { user: req.user } }); });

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
    const { runner } = await getServices();
    const user = req.user!;
    const name = String(req.params.name);
    const outcome = await runner.runAction(name, body.data.args, user);
    // Return the user's refreshed view so the browser never has to guess what changed.
    const snapshot = await runner.read((state) => visibleSnapshot(structuredClone(state), user));
    res.set("Cache-Control", "no-store");
    res.status(outcome.status).json({ data: { result: outcome.body, snapshot } });
  });

  // ── document bytes ──
  router.put("/documents/:id/file", requireUser, express.raw({ type: () => true, limit: env.maxUploadBytes }), async (req, res) => {
    const { runner, files } = await getServices();
    const user = req.user!;
    const id = String(req.params.id);
    const doc = await runner.read((state) => {
      const found = state.documents.find((item) => item.id === id);
      if (!found) return undefined;
      const owner = found.caseId ? state.cases.find((item) => item.id === found.caseId)?.ownerId : undefined;
      return { name: found.name, caseId: found.caseId, owner };
    });
    const allowed = doc && (user.role === "staff" || (doc.owner !== undefined && doc.owner === user.id));
    if (!doc || !allowed) return void bad(res, 404, "NOT_FOUND", "Document not found");
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const problem = validateUploadFile(doc.name, data.length);
    if (problem) return void bad(res, 400, "VALIDATION", problem);
    const mimeType = /\.pdf$/i.test(doc.name) ? "application/pdf" : /\.png$/i.test(doc.name) ? "image/png" : "image/jpeg";
    if (!hasExpectedSignature(data, mimeType)) return void bad(res, 400, "VALIDATION", "The file contents do not match its type");
    await files.put({ id, caseId: doc.caseId, name: doc.name, mimeType, sizeBytes: data.length, data, ownerId: doc.owner ?? user.id });
    await runner.markDocumentStored(id);
    res.json({ data: { id, sizeBytes: data.length } });
  });

  router.get("/documents/:id/file", requireUser, async (req, res) => {
    const { runner, files } = await getServices();
    const user = req.user!;
    const id = String(req.params.id);
    const owner = await runner.read((state) => {
      const found = state.documents.find((item) => item.id === id);
      if (!found) return undefined;
      return { owner: found.caseId ? state.cases.find((item) => item.id === found.caseId)?.ownerId : undefined };
    });
    const allowed = owner && (user.role === "staff" || (owner.owner !== undefined && owner.owner === user.id));
    const file = allowed ? await files.get(id) : undefined;
    if (!file) return void bad(res, 404, "NOT_FOUND", "No file is stored for this document");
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

function hasExpectedSignature(data: Buffer, mime: string) {
  if (mime === "application/pdf") return data.subarray(0, 5).toString("latin1") === "%PDF-";
  if (mime === "image/png") return data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  return data[0] === 0xff && data[1] === 0xd8;
}
