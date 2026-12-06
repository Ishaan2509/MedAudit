import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Local development with a separate API process: set API_PROXY_TARGET=http://localhost:4000 so the browser
  // talks to one origin (cookies just work). On Vercel leave it unset; vercel.json routes /api/v1/* to the function.
  async rewrites() {
    const target = process.env.API_PROXY_TARGET?.replace(/\/+$/, "");
    return target ? [{ source: "/api/v1/:path*", destination: `${target}/api/v1/:path*` }] : [];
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
