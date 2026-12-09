"use client";
// Free text written on a case (an analyst's explanation, a reviewer's note) is not in the phrase book, so for Hindi
// readers it is translated by the server on demand. Requests are batched and cached; English is shown until it arrives.
import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n-store";
import { API_MODE } from "@/lib/remote";

const BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1").replace(/\/+$/, "");
const cache = new Map<string, string>();
const waiting = new Map<string, Array<(value: string) => void>>();
let timer: ReturnType<typeof setTimeout> | undefined;

function flush() {
  timer = undefined;
  const texts = [...waiting.keys()].slice(0, 30);
  const callbacks = texts.map((text) => { const list = waiting.get(text) ?? []; waiting.delete(text); return list; });
  if (waiting.size) timer = setTimeout(flush, 50);
  void fetch(`${BASE}/translate`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texts }) })
    .then((response) => response.ok ? response.json() as Promise<{ data?: { translations?: string[] } }> : undefined)
    .catch(() => undefined)
    .then((payload) => texts.forEach((text, index) => {
      const value = payload?.data?.translations?.[index];
      if (value) cache.set(text, value);
      callbacks[index].forEach((resolve) => resolve(value ?? text));
    }));
}

function translate(text: string): Promise<string> {
  const known = cache.get(text);
  if (known) return Promise.resolve(known);
  return new Promise((resolve) => {
    waiting.set(text, [...(waiting.get(text) ?? []), resolve]);
    timer ??= setTimeout(flush, 50);
  });
}

/** Renders `text`, translated into Hindi when the reader has chosen Hindi. */
export function AutoText({ text }: { text?: string }) {
  const language = useLanguage();
  const value = text?.trim() ?? "";
  const wanted = API_MODE && language === "Hindi" && /[A-Za-z]{3}/.test(value);
  const [translated, setTranslated] = useState<{ source: string; value: string } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void translate(value).then((result) => { if (live) setTranslated({ source: value, value: result }); });
    return () => { live = false; };
  }, [wanted, value]);
  if (!value) return null;
  if (wanted && translated?.source === value && translated.value !== value) return <span lang="hi" title="Translated automatically from English">{translated.value}</span>;
  return <>{value}</>;
}
