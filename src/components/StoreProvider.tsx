"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { initializeServices } from "@/lib/services";
import { API_MODE, refreshRemoteState } from "@/lib/remote";
import { getSnapshot } from "@/lib/store";

/**
 * Hydrates the browser store BEFORE any page renders. Pages initialise local state from the store on
 * first render, so rendering them against the seed snapshot (the old behaviour) made refreshed deep
 * links flash "Case not found" and lose saved drafts.
 */
/**
 * Only the signed-in app waits for case data. Every other page (marketing, blog, guides, "not found") must render on
 * the server, or search engines and AI crawlers would receive only the loading message.
 */
const APP_PATHS = /^\/(admin|cases|dashboard|documents|new-audit|notifications|reports|settings|welcome)(\/|$)/;
/** Sign-in pages need no case data either, but still restore the session in the background for what comes next. */
const AUTH_PATHS = new Set(["/login", "/forgot-password", "/reset-password"]);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const waitForData = APP_PATHS.test(pathname);
  const isPublic = !waitForData && !AUTH_PATHS.has(pathname);
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (isPublic || started.current) return;
    started.current = true;
    const timer = window.setTimeout(() => setSlow(true), 15_000);
    Promise.resolve(initializeServices()).finally(() => { window.clearTimeout(timer); setReady(true); });
  }, [isPublic]);
  // API mode: other people (an analyst, the patient) change cases while this tab is open, so re-sync when the user returns.
  useEffect(() => {
    if (!API_MODE || !ready) return;
    const onVisible = () => { if (document.visibilityState === "visible") void refreshRemoteState(); };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(onVisible, 60_000);
    // While a bill is being read in the background (it can take a few minutes) check every few seconds, so the screen
    // moves on by itself instead of looking stuck until someone reloads.
    const fast = window.setInterval(() => { if (getSnapshot().cases.some((item) => item.status === "Documents Received")) onVisible(); }, 4_000);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.clearInterval(timer); window.clearInterval(fast); };
  }, [ready]);
  if (!ready && waitForData) return <div className="p-8 text-sm text-[#6b7f76]" role="status" aria-live="polite"><p>Loading your cases…</p>{slow ? <p className="mt-2">This is taking longer than usual. <button type="button" onClick={() => window.location.reload()} className="font-semibold text-[#1e7a5f] underline">Reload the page</button></p> : null}</div>;
  return <>{children}</>;
}
