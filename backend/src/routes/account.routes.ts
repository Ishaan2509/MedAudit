import { Router } from "express";
import { z } from "zod";
import type { Services } from "../container.js";
import { env } from "../config/env.js";
import { requireJson, requireUser } from "../middleware/auth.js";
import { bad, sendAuthError, setSessionCookie } from "./http.js";

/** The staff authenticator-app (TOTP) second step: set up, then a 6-digit code at every sign-in. */
const mfaBody = z.object({ mfaToken: z.string().min(10).max(2000).optional(), code: z.string().regex(/^\d{6}$/).optional() });

export function accountRouter(getServices: () => Promise<Services>) {
  const router = Router();

  // The token from the password step (or a signed-in staff session, to set it up from Settings) identifies the account.
  const mfaUser = async (req: import("express").Request, token?: string) => {
    const { auth } = await getServices();
    // Any signed-in account holding a staff or admin role may set it up, whichever role it is acting as right now.
    return auth.readMfaToken(token) ?? (req.user?.roles?.some((role) => role !== "patient") ? req.user.id : undefined);
  };
  router.post("/auth/mfa/setup", requireJson, async (req, res) => {
    const body = mfaBody.safeParse(req.body);
    const userId = body.success ? await mfaUser(req, body.data.mfaToken) : undefined;
    if (!userId) return void bad(res, 401, "UNAUTHENTICATED", "Sign in again to set up your authenticator app");
    const { auth } = await getServices();
    try { res.json({ data: await auth.startMfaSetup(userId) }); }
    catch (error) { if (sendAuthError(res, error)) return; throw error; }
  });
  router.post("/auth/mfa/verify", requireJson, async (req, res) => {
    const body = mfaBody.safeParse(req.body);
    const userId = body.success ? await mfaUser(req, body.data.mfaToken) : undefined;
    if (!userId || !body.data?.code) return void bad(res, 401, "UNAUTHENTICATED", "Sign in again");
    const { auth } = await getServices();
    try {
      const session = await auth.verifyMfa(userId, body.data.code, auth.mfaRemember(body.data.mfaToken));
      setSessionCookie(res, session.token, session.expiresInSeconds);
      res.json({ data: { user: session.user } });
    } catch (error) { if (sendAuthError(res, error)) return; throw error; }
  });
  router.get("/auth/mfa/status", requireUser, async (req, res) => {
    const { auth } = await getServices();
    res.json({ data: { ...(await auth.mfaStatus(req.user!.id, env.staffMfaRequired)), required: env.staffMfaRequired } });
  });

  return router;
}
