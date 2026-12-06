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

export const env = {
  ...parsed.data,
  jwtSecret: parsed.data.JWT_SECRET ?? "dev-only-secret-change-me-dev-only-secret",
  maxUploadBytes: Math.floor(parsed.data.MAX_UPLOAD_MB * 1024 * 1024),
  seedDemoData: parsed.data.SEED_DEMO_DATA === "true",
  cookieSecure: parsed.data.COOKIE_SECURE ? parsed.data.COOKIE_SECURE === "true" : parsed.data.NODE_ENV === "production",
  corsOrigins: parsed.data.CORS_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean),
};
