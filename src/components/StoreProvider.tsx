"use client";

import { useEffect, useState } from "react";
import { initializeServices } from "@/lib/services";
import { API_MODE, refreshRemoteState } from "@/lib/remote";

/**
 * Hydrates the browser store BEFORE any page renders. Pages initialise local state from the store on
 * first render, so rendering them against the seed snapshot (the old behaviour) made refreshed deep
 * links flash "Case not found" and lose saved drafts.
 */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.resolve(initializeServices()).finally(() => setReady(true));
  }, []);
  // API mode: other people (an analyst, the patient) change cases while this tab is open, so re-sync when the user returns.
  useEffect(() => {
    if (!API_MODE || !ready) return;
    const onVisible = () => { if (document.visibilityState === "visible") void refreshRemoteState(); };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(onVisible, 60_000);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.clearInterval(timer); };
  }, [ready]);
  if (!ready) return <p className="p-8 text-sm text-[#6b7f76]" role="status" aria-live="polite">Loading your cases…</p>;
  return <>{children}</>;
}
