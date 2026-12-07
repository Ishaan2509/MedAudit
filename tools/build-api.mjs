// Bundles the Express API (backend/src/app.ts plus the shared src/lib modules it imports)
// into one plain CommonJS file that the Vercel function at api/v1/[...path].js requires.
import { build } from "esbuild";

await build({
  entryPoints: ["backend/src/app.ts"],
  outfile: "api/_bundle.cjs",
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  logLevel: "info",
  // Optional MongoDB driver add-ons that this project never uses. The driver loads them lazily.
  // @mongodb-js/saslprep is deliberately NOT here: the driver requires it at load time, so it must be bundled.
  // gcp-metadata is NOT here either: the Gemini SDK (bill extraction) loads it through google-auth-library at start-up.
  external: [
    "kerberos",
    "@mongodb-js/zstd",
    "@aws-sdk/credential-providers",
    "snappy",
    "socks",
    "aws4",
    "mongodb-client-encryption",
  ],
});
