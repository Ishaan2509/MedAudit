// Every /api/v1/* request lands here, on the same origin as the app (the sign-in cookie relies on that).
// Vercel does not build the root-level api/ folder in a Next.js project, so the Express API is served from
// this route handler instead. The Express app is bundled at build time into api/_bundle.cjs (npm run build:api)
// and loaded at runtime rather than imported, so Turbopack does not bundle it again; next.config.ts ships the
// file with this function. Express needs Node's own request and response objects, so it runs on a loopback
// port inside the function instance and each request is forwarded to it unchanged.
import { createRequire } from "node:module";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { after } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Reading bills and records with Gemini (including retries on backup models) can take a few minutes.
export const maxDuration = 300;

type NodeHandler = (req: IncomingMessage, res: ServerResponse) => void;

let expressOrigin: Promise<string> | undefined;
// Lets this function instance ask its own Express app to run queued document jobs after a response (see backend jobs.ts).
const INTERNAL_TOKEN = randomUUID();
process.env.MEDAUDIT_INTERNAL_TOKEN = INTERNAL_TOKEN;

function startExpress(): Promise<string> {
  const requireAtRuntime = createRequire(path.join(process.cwd(), "package.json"));
  const bundle = requireAtRuntime(path.join(process.cwd(), "api", "_bundle.cjs")) as { default?: NodeHandler } & NodeHandler;
  const app = bundle.default ?? bundle;
  return new Promise((resolve, reject) => {
    const server = createServer(app);
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
  });
}

async function forward(request: Request): Promise<Response> {
  expressOrigin ??= startExpress().catch((error: unknown) => {
    expressOrigin = undefined;
    throw error;
  });
  const origin = await expressOrigin;
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  // Only this process may send the internal header.
  headers.delete("x-medaudit-internal");
  // fetch replaces Host with the loopback address; Express reads X-Forwarded-Host for its same-origin check.
  if (!headers.has("x-forwarded-host")) headers.set("x-forwarded-host", request.headers.get("host") ?? url.host);
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const upstream = await fetch(`${origin}${url.pathname}${url.search}`, {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    redirect: "manual",
    // Required by Node's fetch to stream a request body.
    ...(hasBody ? { duplex: "half" } : {}),
  } as RequestInit);
  const responseHeaders = new Headers(upstream.headers);
  if (responseHeaders.get("x-medaudit-run-jobs")) {
    responseHeaders.delete("x-medaudit-run-jobs");
    // Keeps the function alive (up to maxDuration) to read bills and records after the user already has their answer.
    after(async () => {
      try { await fetch(`${origin}/api/v1/internal/jobs/run`, { method: "POST", headers: { "x-medaudit-internal": INTERNAL_TOKEN } }); }
      catch (error) { console.error(`[jobs] ${error instanceof Error ? error.message : String(error)}`); }
    });
  }
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE, forward as OPTIONS, forward as HEAD };
