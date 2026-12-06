"use client";

import { useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { apiClient, isApiError } from "@/lib/api";

type ApiHealth = {
  status: "ok" | "degraded";
  database: "connected" | "disconnected";
  timestamp: string;
  uptimeSeconds: number;
};

type ConnectionState =
  | { status: "checking" }
  | { status: "connected"; details: ApiHealth }
  | { status: "failed"; message: string };

/** Development-only diagnostic. It verifies the API/DB boundary without changing the mock data adapter. */
export function ApiConnectionPanel() {
  const [state, setState] = useState<ConnectionState>({ status: "checking" });
  const [attempt, setAttempt] = useState(0);

  const enabled = process.env.NODE_ENV === "development" && Boolean(process.env.NEXT_PUBLIC_API_BASE_URL);
  const live = (process.env.NEXT_PUBLIC_DATA_ADAPTER ?? "mock") === "api";

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      try {
        const details = await apiClient.request<ApiHealth>("/api/v1/health");
        if (!details) throw new Error("The API returned an empty health response");
        if (!cancelled) setState({ status: "connected", details });
      } catch (error) {
        const message = isApiError(error) ? error.message : error instanceof Error ? error.message : "Could not reach the API";
        if (!cancelled) setState({ status: "failed", message });
      }
    })();
    return () => { cancelled = true; };
  }, [enabled, attempt]);

  if (!enabled) return null;

  return (
    <section className="surface mt-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" aria-live="polite">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#edf7f2] text-[#164d40]"><Activity size={17}/></span>
        <div>
          <p className="text-sm font-semibold text-[#164d40]">Backend connectivity check</p>
          {state.status === "checking" ? <p className="mt-1 text-xs text-[#718079]">Checking the API and MongoDB readiness…</p> : null}
          {state.status === "connected" ? <p className="mt-1 text-xs text-[#52635d]">API reachable · MongoDB {state.details.database} · uptime {state.details.uptimeSeconds}s</p> : null}
          {state.status === "failed" ? <p className="mt-1 text-xs text-[#9b4a3f]">Not ready: {state.message}</p> : null}
          <p className="mt-1 text-xs text-[#718079]">{live ? "The app is using the live API adapter. This check only reads service health." : "The app is still using the mock data adapter. This check does not send or store patient data in MongoDB."}</p>
        </div>
      </div>
      <button type="button" onClick={() => { setState({ status: "checking" }); setAttempt((value) => value + 1); }} disabled={state.status === "checking"} className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-[#dce7e1] px-3 text-xs font-semibold text-[#1e7a5f] disabled:opacity-50">
        <RefreshCw size={13} className={state.status === "checking" ? "animate-spin" : ""}/>
        Check again
      </button>
    </section>
  );
}
