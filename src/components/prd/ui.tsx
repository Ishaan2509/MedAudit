"use client";
// Small shared building blocks for the PRD feature panels (same look as the rest of the app).
import type { ReactNode } from "react";
import { toast } from "sonner";

export const input = "h-10 w-full rounded-lg border border-[#dce7e1] bg-white px-3 text-sm";
export const area = "min-h-20 w-full rounded-lg border border-[#dce7e1] bg-white p-3 text-sm";
export const primary = "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#1e7a5f] px-4 text-sm font-semibold text-white disabled:opacity-50";
export const secondary = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#1e7a5f] px-4 text-sm font-semibold text-[#1e7a5f] disabled:opacity-50";
export const danger = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#b56555] px-4 text-sm font-semibold text-[#9c4a3b] disabled:opacity-50";

export function show(result: { ok: boolean; message: string }) {
  if (result.ok) toast.success(result.message); else toast.error(result.message);
  return result.ok;
}

export function Section({ title, hint, children, id }: { title: string; hint?: ReactNode; children: ReactNode; id?: string }) {
  return <section id={id} className="surface p-5"><h2 className="font-semibold text-[#164d40]">{title}</h2>{hint ? <div className="mt-1 text-sm text-[#65756f]">{hint}</div> : null}<div className="mt-4">{children}</div></section>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block text-sm font-medium text-[#26352f]">{label}<div className="mt-1">{children}</div>{hint ? <span className="mt-1 block text-xs font-normal text-[#718079]">{hint}</span> : null}</label>;
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "ok"; children: ReactNode }) {
  const styles = tone === "warn" ? "border-[#e9d4a7] bg-[#fffaf0] text-[#80611f]" : tone === "ok" ? "border-[#a7d7c5] bg-[#edf7f2] text-[#164d40]" : "border-[#dce7e1] bg-[#f8fbf9] text-[#52635d]";
  return <div role="status" className={`rounded-xl border p-3 text-sm ${styles}`}>{children}</div>;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "ok" | "warn" | "bad" }) {
  const styles = tone === "ok" ? "bg-[#e3f4ec] text-[#16613f]" : tone === "warn" ? "bg-[#fff4d8] text-[#80611f]" : tone === "bad" ? "bg-[#fbe9e5] text-[#9c4a3b]" : "bg-[#eef2f0] text-[#52635d]";
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${styles}`}>{children}</span>;
}

/** Reads every named field of a form as trimmed strings. */
export function formValues(form: HTMLFormElement) {
  const data = new FormData(form);
  const out: Record<string, string> = {};
  for (const [key, value] of data.entries()) if (typeof value === "string") out[key] = value.trim();
  return out;
}
