"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { initializeServices } from "@/lib/services";
import { API_MODE, refreshRemoteState } from "@/lib/remote";

/**
 * Hydrates the browser store BEFORE any page renders. Pages initialise local state from the store on
 * first render, so rendering them against the seed snapshot (the old behaviour) made refreshed deep
 * links flash "Case not found" and lose saved drafts.
 */
/** Public marketing pages need no case data, so they render immediately (and server-side) instead of waiting. */
const PUBLIC_PATHS = new Set(["/", "/about", "/contact", "/privacy", "/terms"]);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPublic = PUBLIC_PATHS.has(pathname);
  const [ready, setReady] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (isPublic || started.current) return;
    started.current = true;
    Promise.resolve(initializeServices()).finally(() => setReady(true));
  }, [isPublic]);
  // API mode: other people (an analyst, the patient) change cases while this tab is open, so re-sync when the user returns.
  useEffect(() => {
    if (!API_MODE || !ready) return;
    const onVisible = () => { if (document.visibilityState === "visible") void refreshRemoteState(); };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(onVisible, 60_000);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.clearInterval(timer); };
  }, [ready]);
  if (!ready && !isPublic) return <p className="p-8 text-sm text-[#6b7f76]" role="status" aria-live="polite">Loading your cases…</p>;
  return <>{children}</>;
}
