import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";
import { env } from "../../config/env.js";

let client: GoogleGenAI | undefined;

/**
 * Server-only Gemini client. It is deliberately lazy: local development and health checks do not
 * require a model key. Never import this module from the Next.js frontend.
 */
export function getGeminiClient() {
  if (!env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured on the backend");
  }
  client ??= new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  return client;
}

export function getConfiguredGeminiModel() {
  if (!env.GEMINI_MODEL?.trim()) {
    throw new Error("GEMINI_MODEL must be selected explicitly before enabling AI document processing");
  }
  return env.GEMINI_MODEL.trim();
}

/**
 * Models tried when the main one is busy or unavailable, in order. GEMINI_FALLBACK_MODELS (comma-separated)
 * overrides the default list; set it to "none" to use only GEMINI_MODEL.
 */
export const DEFAULT_FALLBACK_MODELS = ["gemini-3.6-flash", "gemini-3.7-flash", "gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-2.5-flash"];

/** Environment values often arrive with stray quotes, spaces, line breaks or a "models/" prefix; the API rejects those as "unexpected model". */
export function cleanModelName(raw: string): string {
  return raw.replace(/\\n|\\r/g, "").replace(/["'`\s]/g, "").replace(/^models\//, "");
}

export function getGeminiModels(primary = getConfiguredGeminiModel(), fallbackSetting = env.GEMINI_FALLBACK_MODELS): string[] {
  const fallbacks = fallbackSetting === undefined
    ? DEFAULT_FALLBACK_MODELS
    : fallbackSetting.trim().toLowerCase() === "none" ? [] : fallbackSetting.split(/[,;\n]/).map(cleanModelName).filter(Boolean);
  return [...new Set([cleanModelName(primary), ...fallbacks])].filter(Boolean);
}

type Failure = "retry" | "next-model" | "fatal";
/** Busy / rate-limited / timed out → retry then move on; model missing or retired → move on; anything else (bad input) → stop. */
export function classifyGeminiError(error: unknown): Failure {
  const status = typeof (error as { status?: unknown })?.status === "number" ? (error as { status: number }).status : undefined;
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  if (status === 404 || /not found|no longer available|is not supported for generateContent|deprecated|unexpected model|invalid model|unknown model|model name/i.test(message)) return "next-model";
  if (status === 429 || (status !== undefined && status >= 500)) return "retry";
  if (/UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand|try again later|quota|deadline|timed? ?out|aborted|AbortError|fetch failed|ECONNRESET|ETIMEDOUT|socket hang up|network/i.test(message)) return "retry";
  if (/no data|unexpected shape|JSON|Unexpected token|Unterminated/i.test(message)) return "retry"; // a garbled reply is worth another try
  return "fatal";
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface FallbackOptions {
  /** Stop trying new models after this long overall (the serverless function has a hard limit). */
  budgetMs?: number;
  /** Abort a single model call after this long. */
  callTimeoutMs?: number;
  /** Attempts per model for busy / rate-limit errors. */
  attemptsPerModel?: number;
  models?: string[];
}

/**
 * Calls Gemini with the configured model and falls back to the next model when one is busy, rate-limited, timed out
 * or retired. `parse` runs on each reply so a malformed answer also counts as a failed attempt.
 */
export async function generateWithFallback<T>(
  request: Omit<GenerateContentParameters, "model">,
  parse: (text: string | undefined) => T,
  options: FallbackOptions = {},
): Promise<{ model: string; value: T; attempts: string[] }> {
  const ai = getGeminiClient();
  const models = options.models ?? getGeminiModels();
  const budgetMs = options.budgetMs ?? 200_000;
  const callTimeoutMs = options.callTimeoutMs ?? 90_000;
  const attemptsPerModel = options.attemptsPerModel ?? 2;
  const started = Date.now();
  const attempts: string[] = [];
  let lastError: unknown;
  for (const model of models) {
    for (let attempt = 1; attempt <= attemptsPerModel; attempt++) {
      const remaining = budgetMs - (Date.now() - started);
      if (remaining < 5_000) throw withAttempts(lastError ?? new Error("Ran out of time waiting for the reading service"), attempts);
      try {
        const response = await ai.models.generateContent({
          ...request,
          model,
          config: { ...request.config, abortSignal: AbortSignal.timeout(Math.min(callTimeoutMs, remaining)) },
        });
        return { model, value: parse(response.text), attempts };
      } catch (error) {
        lastError = error;
        const kind = classifyGeminiError(error);
        attempts.push(`${model}: ${shortError(error)}`);
        if (kind === "fatal") throw withAttempts(error, attempts);
        if (kind === "next-model") break;
        if (attempt < attemptsPerModel) await sleep(Math.min(1_500 * attempt, Math.max(0, budgetMs - (Date.now() - started) - 5_000)));
      }
    }
  }
  throw withAttempts(lastError ?? new Error("No Gemini model is configured"), attempts);
}

function shortError(error: unknown) {
  const status = (error as { status?: unknown })?.status;
  const message = error instanceof Error ? error.message : String(error);
  const reason = /high demand|overloaded|UNAVAILABLE/i.test(message) ? "busy" : /RESOURCE_EXHAUSTED|quota|429/i.test(message) ? "rate limited" : /abort|timed? ?out|deadline/i.test(message) ? "timed out" : message.replace(/\s+/g, " ").slice(0, 80);
  return typeof status === "number" ? `${status} ${reason}` : reason;
}

function withAttempts(error: unknown, attempts: string[]) {
  const message = attempts.length > 1 ? `every model was busy or failed (${attempts.join("; ")})` : attempts[0] ?? (error instanceof Error ? error.message : String(error));
  const wrapped = new Error(message.slice(0, 400));
  (wrapped as Error & { cause?: unknown }).cause = error;
  return wrapped;
}
