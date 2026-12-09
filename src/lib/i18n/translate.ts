import { HI_PATTERNS, HI_PHRASES } from "./hi";
import type { Language } from "../i18n-store";

const squash = (value: string) => value.replace(/\s+/g, " ").trim();

/**
 * Looks a piece of interface text up in the Hindi phrase book. Whole phrases match exactly; text with numbers or names
 * in it matches a pattern. Anything unknown is returned unchanged, so a missing phrase shows English, never a blank.
 */
export function translate(text: string, language: Language): string {
  if (language !== "Hindi") return text;
  const core = squash(text);
  if (!core) return text;
  const lead = text.slice(0, text.length - text.trimStart().length);
  const trail = text.slice(text.trimEnd().length);
  const exact = HI_PHRASES[core];
  if (exact) return lead + exact + trail;
  for (const [pattern, build] of HI_PATTERNS) {
    const match = core.match(pattern);
    if (match) return lead + build(...match.slice(1)) + trail;
  }
  return text;
}

export function isTranslatable(text: string) { return /[A-Za-z]{2,}/.test(text); }
