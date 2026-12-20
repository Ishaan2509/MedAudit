// Runs in the browser before the app becomes interactive (Next.js instrumentation-client convention).
// Reports unexpected errors in visitors' browsers to the API, which logs them and emails ALERT_EMAILS (rate-limited).
// Only the page path, the error message and its stack are sent: no query strings, form contents or user details.

const API_MODE = process.env.NEXT_PUBLIC_DATA_ADAPTER === "api";
const ENDPOINT = `${(process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1").replace(/\/+$/, "")}/client-errors`;
const MAX_REPORTS = 5;
// Noise that is not ours to fix: browser extensions, cross-origin scripts with no detail, and a harmless layout warning.
const IGNORED = [/^Script error\.?$/i, /ResizeObserver loop/i, /extension:\/\//i, /^Non-Error promise rejection captured/i];

let sent = 0;
const seen = new Set<string>();

function report(message: string, stack?: string) {
  try {
    const text = message.trim().slice(0, 500);
    if (!text || sent >= MAX_REPORTS || IGNORED.some((pattern) => pattern.test(text) || (stack && /extension:\/\//i.test(stack)))) return;
    const key = `${text}|${window.location.pathname}`;
    if (seen.has(key)) return;
    seen.add(key);
    sent++;
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, where: window.location.pathname, stack: stack?.slice(0, 4000) }),
      keepalive: true,
      credentials: "omit",
    }).catch(() => undefined);
  } catch {
    // Monitoring must never break the page.
  }
}

if (API_MODE && typeof window !== "undefined") {
  try {
    window.addEventListener("error", (event) => {
      const error = event.error as Error | undefined;
      report(error ? `${error.name}: ${error.message}` : String(event.message ?? ""), error?.stack);
    });
    window.addEventListener("unhandledrejection", (event) => {
      const reason = event.reason as unknown;
      if (reason instanceof Error) report(`Unhandled promise: ${reason.name}: ${reason.message}`, reason.stack);
      else report(`Unhandled promise: ${typeof reason === "string" ? reason : JSON.stringify(reason) ?? "unknown"}`);
    });
  } catch {
    // ignore
  }
}
