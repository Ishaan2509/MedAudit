import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  /** "mongo" (default, required in production) or "memory" (tests and quick local demos; data is lost on restart). */
  STORE: z.enum(["mongo", "memory"]).default("mongo"),
  MONGODB_URI: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  /** Uploads are stored in MongoDB and travel through a Vercel function, whose request body limit is 4.5 MB. */
  MAX_UPLOAD_MB: z.coerce.number().positive().max(15).default(4),
  /** Seeds the fictional demo cases + demo accounts. Never enable with real patient data. */
  SEED_DEMO_DATA: z.enum(["true", "false"]).default("false"),
  COOKIE_SECURE: z.enum(["true", "false"]).optional(),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().optional(),
  /** Models tried in order when GEMINI_MODEL is busy or unavailable (comma-separated; "none" disables fallbacks). */
  GEMINI_FALLBACK_MODELS: z.string().optional(),
  /** How bill lines are produced after intake: "demo" (synthetic rows, original behaviour), "ai" (Gemini reads the uploaded bill), "manual" (analysts type them). */
  EXTRACTION_MODE: z.enum(["demo", "ai", "manual"]).default("demo"),
  /** "Sign in with Google": both values come from a Google Cloud OAuth client (type "Web application"). */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  /** Public address of the app, e.g. https://www.daavios.cv. Google's redirect URI is APP_URL/api/v1/auth/google/callback. */
  APP_URL: z.preprocess((value) => (value === "" ? undefined : value), z.string().url().optional()),
  /** Resend (https://resend.com) sends the verification and password-reset emails. EMAIL_FROM must use a domain verified in Resend. */
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  /** 32-byte key (64 hex characters or base64) that encrypts stored document files with AES-256-GCM. */
  FILE_ENCRYPTION_KEY: z.string().optional(),
  /** "inline" runs document jobs inside the request (tests, standalone server); "deferred" runs them after the response (Vercel). */
  JOBS_MODE: z.enum(["inline", "deferred"]).optional(),
  /** Vercel Cron sends "Authorization: Bearer <CRON_SECRET>" to /api/v1/cron/daily. */
  CRON_SECRET: z.string().optional(),
  /** Comma-separated addresses emailed when the server or the site hits an unexpected error (needs RESEND_API_KEY). */
  ALERT_EMAILS: z.string().optional(),
  /** Comma-separated addresses that receive the daily sign-up and conversion report (needs RESEND_API_KEY and CRON_SECRET). */
  REPORT_EMAILS: z.string().optional(),
  /** "true" makes every staff account set up an authenticator app before it can use the workbench. */
  STAFF_MFA_REQUIRED: z.enum(["true", "false"]).default("false"),
  /** Razorpay (test or live keys) for the expert-review fee. Without keys expert review is free. */
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  EXPERT_REVIEW_FEE_INR: z.coerce.number().min(0).max(100_000).default(0),
  /** Optional malware scanner (e.g. a ClamAV REST service) called with each upload. Built-in PDF/image checks always run. */
  MALWARE_SCAN_URL: z.preprocess((value) => (value === "" ? undefined : value), z.string().url().optional()),
  MALWARE_SCAN_TOKEN: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
  throw new Error(`Invalid backend environment: ${details}`);
}

if (parsed.data.STORE === "mongo" && !parsed.data.MONGODB_URI) throw new Error("Invalid backend environment: MONGODB_URI is required when STORE=mongo");
if (parsed.data.NODE_ENV === "production" && (!parsed.data.JWT_SECRET || parsed.data.JWT_SECRET.length < 32)) {
  throw new Error("Invalid backend environment: JWT_SECRET (at least 32 characters) is required in production");
}
if (parsed.data.NODE_ENV === "production" && parsed.data.STORE === "memory") {
  throw new Error("Invalid backend environment: STORE=memory cannot be used in production");
}

if (!!parsed.data.GOOGLE_CLIENT_ID !== !!parsed.data.GOOGLE_CLIENT_SECRET) {
  throw new Error("Invalid backend environment: set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither");
}
if (parsed.data.RESEND_API_KEY && !parsed.data.EMAIL_FROM) {
  throw new Error("Invalid backend environment: EMAIL_FROM is required with RESEND_API_KEY (for example \"Daavios <hello@yourdomain.com>\")");
}
if (parsed.data.EXTRACTION_MODE === "ai" && (!parsed.data.GEMINI_API_KEY || !parsed.data.GEMINI_MODEL)) {
  throw new Error("Invalid backend environment: GEMINI_API_KEY and GEMINI_MODEL are required when EXTRACTION_MODE=ai");
}
function emailList(raw: string | undefined) {
  return (raw ?? "").split(",").map((address) => address.trim()).filter((address) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address));
}

function parseKey(raw: string | undefined) {
  if (!raw) return undefined;
  const key = /^[0-9a-f]{64}$/i.test(raw.trim()) ? Buffer.from(raw.trim(), "hex") : Buffer.from(raw.trim(), "base64");
  if (key.length !== 32) throw new Error("Invalid backend environment: FILE_ENCRYPTION_KEY must be 32 bytes (64 hex characters or base64)");
  return key;
}

export const env = {
  ...parsed.data,
  jwtSecret: parsed.data.JWT_SECRET ?? "dev-only-secret-change-me-dev-only-secret",
  maxUploadBytes: Math.floor(parsed.data.MAX_UPLOAD_MB * 1024 * 1024),
  seedDemoData: parsed.data.SEED_DEMO_DATA === "true",
  cookieSecure: parsed.data.COOKIE_SECURE ? parsed.data.COOKIE_SECURE === "true" : parsed.data.NODE_ENV === "production",
  corsOrigins: parsed.data.CORS_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean),
  fileEncryptionKey: parseKey(parsed.data.FILE_ENCRYPTION_KEY),
  emailEnabled: !!parsed.data.RESEND_API_KEY,
  alertEmails: emailList(parsed.data.ALERT_EMAILS),
  reportEmails: emailList(parsed.data.REPORT_EMAILS),
  googleEnabled: !!parsed.data.GOOGLE_CLIENT_ID && !!parsed.data.GOOGLE_CLIENT_SECRET,
  appUrl: (parsed.data.APP_URL as string | undefined)?.replace(/\/+$/, ""),
  jobsMode: parsed.data.JOBS_MODE ?? (process.env.VERCEL ? "deferred" : "inline"),
  staffMfaRequired: parsed.data.STAFF_MFA_REQUIRED === "true",
  razorpay: parsed.data.RAZORPAY_KEY_ID && parsed.data.RAZORPAY_KEY_SECRET && parsed.data.EXPERT_REVIEW_FEE_INR > 0 ? { keyId: parsed.data.RAZORPAY_KEY_ID, keySecret: parsed.data.RAZORPAY_KEY_SECRET, webhookSecret: parsed.data.RAZORPAY_WEBHOOK_SECRET, feeInr: parsed.data.EXPERT_REVIEW_FEE_INR } : undefined,
};
