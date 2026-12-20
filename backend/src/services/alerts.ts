/**
 * Error monitoring without a third-party service: every unexpected error is logged as one "[alert]" line (searchable in the
 * Vercel logs), and the people in ALERT_EMAILS get an email. To keep a bad deploy from flooding their inbox, the same error
 * is emailed at most once every 30 minutes, and no more than 20 alert emails go out an hour.
 * Alerts carry the error, the route and the request id, never request bodies, names or bill details.
 */
import type { Mailer } from "./mailer.js";

export interface AlertInput {
  source: "server" | "website";
  /** What failed, e.g. "TypeError: x is undefined". */
  message: string;
  /** Where: "POST /api/v1/cases" or a page path. */
  where?: string;
  requestId?: string;
  stack?: string;
}

const REPEAT_MS = 30 * 60_000;
const HOURLY_CAP = 20;

let mailer: Mailer | undefined;
let recipients: string[] = [];
const lastSent = new Map<string, number>();
let windowStart = 0;
let sentThisWindow = 0;

/** Called once when the services start. Without a mailer or recipients, alerts are only logged. */
export function configureAlerts(options: { mailer?: Mailer; to: string[] }) {
  mailer = options.mailer;
  recipients = options.to;
}

const clip = (value: string | undefined, max: number) => (value ?? "").replace(/\s+$/, "").slice(0, max);
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

/** Logs the error and, when allowed, emails it. Never throws. Returns whether an email was sent (for tests). */
export async function raiseAlert(input: AlertInput, now = Date.now()): Promise<boolean> {
  const message = clip(input.message, 300) || "Unknown error";
  const where = clip(input.where, 200);
  console.error(`[alert] ${input.source} ${where || "-"} ${input.requestId ?? "-"}: ${message}`);
  if (!mailer || !recipients.length) return false;

  const signature = `${input.source}|${where.replace(/[0-9a-f-]{8,}|\d+/gi, ":id")}|${message.slice(0, 120)}`;
  if (now - (lastSent.get(signature) ?? 0) < REPEAT_MS) return false;
  if (now - windowStart > 3_600_000) { windowStart = now; sentThisWindow = 0; }
  if (sentThisWindow >= HOURLY_CAP) return false;
  lastSent.set(signature, now);
  sentThisWindow++;
  if (lastSent.size > 500) lastSent.delete(lastSent.keys().next().value!);

  const lines = [
    `Source: ${input.source === "server" ? "API server" : "Website (a visitor's browser)"}`,
    `Where: ${where || "unknown"}`,
    `Error: ${message}`,
    input.requestId ? `Request id: ${input.requestId}` : "",
    `Time: ${new Date(now).toISOString()}`,
    "",
    "Repeats of this error are not emailed again for 30 minutes. Search the Vercel logs for [alert] to see every occurrence.",
  ].filter((line, index, all) => line || all[index - 1]);
  const stack = clip(input.stack, 3000);
  try {
    await Promise.all(recipients.map((to) => mailer!.send({
      to,
      subject: `[Daavios alert] ${input.source === "server" ? "Server" : "Website"} error: ${message.slice(0, 80)}`,
      text: `${lines.join("\n")}${stack ? `\n\n${stack}` : ""}`,
      html: `<pre style="font:13px/1.5 Menlo,Consolas,monospace;white-space:pre-wrap">${escapeHtml(lines.join("\n"))}${stack ? `\n\n${escapeHtml(stack)}` : ""}</pre>`,
    })));
    return true;
  } catch (error) {
    console.error(`[alert] could not email the alert: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

/** Test helper: forget what was sent. */
export function resetAlerts() { lastSent.clear(); windowStart = 0; sentThisWindow = 0; }
