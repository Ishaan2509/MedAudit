import { useSyncExternalStore } from "react";

/**
 * Frontend-only demo session. It exists so each area (patient / internal) has one place that knows
 * who is acting, instead of hard-coded names. It is NOT security: real authentication (passwords, Google sign-in,
 * server-side authorization) belongs to the backend and must replace this before any real use.
 */
/** "admin" manages the public website only. */
export type Role = "patient" | "staff" | "admin";
/** Each role has its own home area. */
export const homeFor = (role: Role | undefined) => (role === "admin" ? "/admin/site" : role === "staff" ? "/admin/dashboard" : "/dashboard");
/** `role` is the role being acted as; `roles` lists every role the account holds (more than one means the person can switch). */
export type Session = { role: Role; roles?: Role[]; name: string; userId: string; staffRole?: import("./engine/prd-types.ts").StaffRole; adminRole?: import("./cms/schema.ts").AdminRole };
/** What a role is called in the interface. */
export const ROLE_LABELS: Record<Role, string> = { patient: "Patient", staff: "Staff", admin: "Website admin" };

const KEY = "medaudit-session-v1";
const listeners = new Set<() => void>();
let memory: Session | null | undefined;
let lastRaw: string | null = null;
let lastParsed: Session | null = null;

function readRaw(): string | null {
  if (memory !== undefined) return memory ? JSON.stringify(memory) : null;
  try { return typeof window === "undefined" ? null : window.sessionStorage.getItem(KEY); } catch { return null; }
}

const SIGNED_IN_HINT = "daavios-signed-in";
/** Whether this browser was signed in last time (the session cookie itself cannot be read by scripts). */
export function maybeSignedIn() {
  try { return typeof window !== "undefined" && window.localStorage.getItem(SIGNED_IN_HINT) === "1"; } catch { return false; }
}

export function getSession(): Session | null {
  const raw = readRaw();
  if (raw === lastRaw) return lastParsed;
  lastRaw = raw;
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    lastParsed = parsed && ["patient", "staff", "admin"].includes(parsed.role) && typeof parsed.name === "string" ? parsed : null;
  } catch { lastParsed = null; }
  return lastParsed;
}

export function setSession(session: Session | null) {
  try {
    if (session) window.sessionStorage.setItem(KEY, JSON.stringify(session)); else window.sessionStorage.removeItem(KEY);
    memory = undefined;
  } catch { memory = session; }
  // A hint (no personal data) that this browser had a session, so public pages know whether checking with the server is worth it.
  try { if (session) window.localStorage.setItem(SIGNED_IN_HINT, "1"); else window.localStorage.removeItem(SIGNED_IN_HINT); } catch { /* private mode */ }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, getSession, () => null);
}

export const DEMO_PATIENT: Session = { role: "patient", name: "Ananya Sharma", userId: "user-ananya" };
export const DEMO_STAFF: Session = { role: "staff", name: "Dr. K. Mehra", userId: "staff-mehra" };
export const DEMO_REVIEWER: Session = { role: "staff", name: "R. Iyer", userId: "staff-iyer" };
