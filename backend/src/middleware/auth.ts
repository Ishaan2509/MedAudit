import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { AuthUser } from "../../../src/lib/actions-meta.ts";
import type { Services } from "../container.js";

export const COOKIE_NAME = "medaudit_session";
declare module "express-serve-static-core" { interface Request { user?: AuthUser } }

/** The session token of a request: the cookie, or a bearer header for API clients. */
export const sessionTokenOf = (req: Request): string | undefined => {
  const header = req.headers.authorization;
  const bearer = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  return (req.cookies as Record<string, string> | undefined)?.[COOKIE_NAME] ?? bearer;
};

export function authenticate(getServices: () => Promise<Services>): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      req.user = await (await getServices()).auth.verify(sessionTokenOf(req));
      next();
    } catch (error) { next(error); }
  };
}

export const requireUser: RequestHandler = (req, res, next) => {
  if (!req.user) {
    res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Please sign in", requestId: res.locals.requestId } });
    return;
  }
  next();
};

/** State-changing requests must be JSON (or an explicit file PUT): a plain cross-site HTML form cannot send that. */
export const requireJson: RequestHandler = (req, res, next) => {
  if (req.is("application/json")) { next(); return; }
  res.status(415).json({ error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "Content-Type must be application/json", requestId: res.locals.requestId } });
};
