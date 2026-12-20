import cors from "cors";
import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { healthRouter } from "./routes/health.routes.js";
import { apiRouter } from "./routes/api.routes.js";
import { blogRouter } from "./routes/blog.routes.js";
import { cmsRouter } from "./routes/cms.routes.js";
import { monitoringRouter } from "./routes/monitoring.routes.js";
import type { PageKey } from "../../src/lib/cms/pages.ts";
import type { CollectionKey } from "../../src/lib/cms/collections.ts";
import { authenticate } from "./middleware/auth.js";
import { getServices } from "./container.js";

export const app = express();

app.disable("x-powered-by");
app.use(requestIdMiddleware);
app.use(helmet());
// Same-origin requests (the browser app and the API served from one Vercel project, or via the Next dev proxy) always pass.
// Any other browser origin must be listed in CORS_ORIGINS. Requests without an Origin header (curl, server-to-server) pass.
app.use(cors((req, callback) => {
  const origin = req.headers.origin;
  const host = (req.headers["x-forwarded-host"] as string | undefined) ?? req.headers.host;
  let sameOrigin = false;
  if (origin && host) { try { sameOrigin = new URL(origin).host === host; } catch { sameOrigin = false; } }
  const allowed = !origin || sameOrigin || env.corsOrigins.includes(origin);
  callback(null, { credentials: true, origin: allowed ? (origin ?? false) : false });
}));
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const host = (req.headers["x-forwarded-host"] as string | undefined) ?? req.headers.host;
  let ok = !origin || env.corsOrigins.includes(origin);
  if (!ok && origin && host) { try { ok = new URL(origin).host === host; } catch { ok = false; } }
  if (ok) { next(); return; }
  res.status(403).json({ error: { code: "ORIGIN_NOT_ALLOWED", message: "This origin is not allowed", requestId: res.locals.requestId } });
});

app.use(cookieParser());
// Reference-data imports (official rate lists as CSV) may be a few MB; everything else stays at 1 MB.
const smallJson = express.json({ limit: "1mb", strict: true });
const largeJson = express.json({ limit: "4.4mb", strict: true });
// The payment webhook is verified against its exact bytes, so it is read raw.
const webhookRaw = express.raw({ type: "*/*", limit: "256kb" });
app.use((req, res, next) => {
  // Blog images arrive as raw bytes and are parsed by their own route.
  if (req.path === "/api/v1/blog/admin/images") return next();
  return (req.path === "/api/v1/payments/webhook" ? webhookRaw : req.path.startsWith("/api/v1/reference/") || req.path.startsWith("/api/v1/blog/") || req.path.startsWith("/api/v1/site/") ? largeJson : smallJson)(req, res, next);
});

app.get("/", (_req, res) => {
  res.status(200).json({ data: { service: "medaudit-api", apiVersion: "v1" } });
});
app.use("/api/v1/health", healthRouter);
app.use("/api/v1/client-errors", monitoringRouter(getServices));
app.use("/api/v1/blog", authenticate(getServices), blogRouter(getServices));
app.use("/api/v1/site", authenticate(getServices), cmsRouter(getServices));
app.use("/api/v1", authenticate(getServices), apiRouter(getServices));

app.use(notFoundHandler);
app.use(errorHandler);

// Read by the public blog pages, which render on the server in the same process (src/lib/server/api-bundle.ts).
export const publicBlog = {
  list: async () => (await getServices()).blog.listPublished(),
  get: async (slug: string) => (await getServices()).blog.getPublished(slug),
};

// Read by the public website pages in the same way. Only published content is exposed.
export const publicSite = {
  page: async (key: PageKey) => (await (await getServices()).cms.getPage(key)).data,
  list: async (key: CollectionKey) => (await getServices()).cms.listPublished(key),
};

export default app;
