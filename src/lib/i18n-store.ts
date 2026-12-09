import { useSyncExternalStore } from "react";

/** The interface language. The account's saved choice wins when signed in; this browser remembers the last one used. */
export type Language = "English" | "Hindi";
const KEY = "medaudit-language-v1";
const listeners = new Set<() => void>();
let current: Language = "English";
let loaded = false;

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try { if (window.localStorage.getItem(KEY) === "Hindi") current = "Hindi"; } catch { /* storage blocked: stay English */ }
}

export function getLanguage(): Language { load(); return current; }
export function setLanguage(next: Language) {
  load();
  if (next === current) return;
  current = next;
  try { window.localStorage.setItem(KEY, next); } catch { /* storage blocked: the account setting still applies */ }
  listeners.forEach((listener) => listener());
}
export function subscribeLanguage(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function useLanguage(): Language { return useSyncExternalStore(subscribeLanguage, getLanguage, () => "English" as Language); }
