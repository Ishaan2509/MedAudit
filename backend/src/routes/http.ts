import type { Response } from "express";
import { env } from "../config/env.js";
import { COOKIE_NAME } from "../middleware/auth.js";
import { AuthError } from "../services/auth.js";

export function setSessionCookie(res: Response, token: string, maxAgeSeconds: number) {
  res.cookie(COOKIE_NAME, token, { httpOnly: true, sameSite: "lax", secure: env.cookieSecure, maxAge: maxAgeSeconds * 1000, path: "/" });
}
export const bad = (res: Response, status: number, code: string, message: string) =>
  res.status(status).json({ error: { code, message, requestId: res.locals.requestId } });
export const sendAuthError = (res: Response, error: unknown) => {
  if (error instanceof AuthError) { bad(res, error.status, error.code, error.message); return true; }
  return false;
};
