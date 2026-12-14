import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Local development with a separate API process: set API_PROXY_TARGET=http://localhost:4000 so the browser
  // talks to one origin (cookies just work). It runs before the filesystem, so it takes over from the
  // src/app/api/v1 route handler. On Vercel leave it unset; that route serves /api/v1/* from the bundled Express app.
  async rewrites() {
    const target = process.env.API_PROXY_TARGET?.replace(/\/+$/, "");
    return { beforeFiles: target ? [{ source: "/api/v1/:path*", destination: `${target}/api/v1/:path*` }] : [] };
  },
  // Customer registration is the "create account" mode of the existing sign-in page.
  async redirects() {
    return [{ source: "/signup", destination: "/login?mode=signup", permanent: false }];
  },
  // Browsers must always check for a new service worker rather than use a cached copy.
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }] }];
  },
  // The Express bundle is loaded at runtime (not imported), so tell output tracing to ship it with the API route.
  outputFileTracingIncludes: {
    "/api/v1/**": ["./api/_bundle.cjs"],
    // The public blog pages and sitemap read published posts from the same bundle.
    "/blog": ["./api/_bundle.cjs"],
    "/blog/**": ["./api/_bundle.cjs"],
    "/sitemap.xml": ["./api/_bundle.cjs"],
    "/llms.txt": ["./api/_bundle.cjs"],
  },
  cacheComponents: false,
  partialPrefetching: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
