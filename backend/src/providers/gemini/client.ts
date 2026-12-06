import { GoogleGenAI } from "@google/genai";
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
