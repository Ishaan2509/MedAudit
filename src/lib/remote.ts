"use client";
// Browser side of the API adapter (NEXT_PUBLIC_DATA_ADAPTER=api). The server owns all data and enforces every rule;
// the browser only holds a read-only copy of what the signed-in user may see, so the existing pages keep working.
import { EMPTY_SNAPSHOT, configureEngine, getSnapshot, setSnapshot, type ActionResult, type StoreSnapshot } from "./engine/store-core.ts";
import { setSession, type Session } from "./session.ts";

export const API_MODE = process.env.NEXT_PUBLIC_DATA_ADAPTER === "api";
const BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1").replace(/\/+$/, "");

interface ApiUser { id: string; name: string; role: "patient" | "staff" }
interface Envelope<T> { data?: T; error?: { code?: string; message?: string } }
export interface RemoteReply<T> { status: number; data?: T; message?: string }

const toSession = (user: ApiUser): Session => ({ role: user.role, name: user.name, userId: user.id });

async function request<T>(path: string, init: RequestInit = {}): Promise<RemoteReply<T>> {
  try {
    const response = await fetch(`${BASE}${path}`, { credentials: "include", ...init, headers: { ...(init.body && !(init.body instanceof Blob) && !(init.body instanceof ArrayBuffer) ? { "Content-Type": "application/json" } : {}), ...init.headers } });
    const payload = (await response.json().catch(() => ({}))) as Envelope<T>;
    if (response.status === 401) { setSession(null); setSnapshot(structuredClone(EMPTY_SNAPSHOT)); }
    return { status: response.status, data: payload.data, message: payload.error?.message };
  } catch {
    return { status: 0, message: "Could not reach the server. Check your connection and try again." };
  }
}

/** Call once at startup: restores the browser session from the server cookie and loads the user's data. */
export async function initializeRemote() {
  configureEngine({ persistLocal: false });
  const me = await request<{ user: ApiUser }>("/auth/me");
  if (me.status === 200 && me.data) { setSession(toSession(me.data.user)); await refreshRemoteState(); }
  else { setSession(null); setSnapshot(structuredClone(EMPTY_SNAPSHOT)); }
}

export async function refreshRemoteState() {
  const reply = await request<{ snapshot: StoreSnapshot }>("/state", { cache: "no-store" });
  if (reply.status === 200 && reply.data) setSnapshot(reply.data.snapshot);
  return reply.status === 200;
}

export async function signIn(mobile: string, password: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const reply = await request<{ user: ApiUser }>("/auth/login", { method: "POST", body: JSON.stringify({ mobile, password }) });
  if (reply.status !== 200 || !reply.data) return { ok: false, message: reply.message ?? "Sign-in failed" };
  setSession(toSession(reply.data.user));
  await refreshRemoteState();
  return { ok: true };
}

export async function register(name: string, mobile: string, password: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const reply = await request<{ user: ApiUser }>("/auth/register", { method: "POST", body: JSON.stringify({ name, mobile, password }) });
  if (reply.status !== 201 || !reply.data) return { ok: false, message: reply.message ?? "Could not create the account" };
  setSession(toSession(reply.data.user));
  await refreshRemoteState();
  return { ok: true };
}

export async function signOut() {
  await request("/auth/logout", { method: "POST" });
  setSession(null);
  setSnapshot(structuredClone(EMPTY_SNAPSHOT));
}

/** Runs a workflow action on the server and adopts the refreshed view it returns. */
export async function runRemoteAction(name: string, args: unknown[]): Promise<ActionResult & Record<string, unknown>> {
  const reply = await request<{ result: ActionResult & Record<string, unknown>; snapshot: StoreSnapshot }>(`/actions/${encodeURIComponent(name)}`, { method: "POST", body: JSON.stringify({ args }) });
  if (reply.data?.snapshot) setSnapshot(reply.data.snapshot);
  if (reply.data?.result) return reply.data.result;
  if (reply.status === 401) return { ok: false, message: "Your session has expired. Please sign in again." };
  return { ok: false, message: reply.message ?? "The request could not be completed" };
}

/** Sends the bytes of a file that an action has already registered (the engine stores only metadata). */
export async function uploadDocumentFile(documentId: string, file: File): Promise<{ ok: boolean; message?: string }> {
  const reply = await request<{ id: string }>(`/documents/${encodeURIComponent(documentId)}/file`, { method: "PUT", body: file, headers: { "Content-Type": "application/octet-stream" } });
  return reply.status === 200 ? { ok: true } : { ok: false, message: reply.message ?? "Upload failed" };
}

export function documentFileUrl(documentId: string) { return `${BASE}/documents/${encodeURIComponent(documentId)}/file`; }

/** After a case is created the engine has registered one document record per file; this sends each file's bytes. API mode only. */
export async function uploadCaseFiles(caseId: string, files: File[]): Promise<{ ok: boolean; failed: string[] }> {
  if (!API_MODE) return { ok: true, failed: [] };
  const records = getSnapshot().documents.filter((item) => item.caseId === caseId);
  const used = new Set<string>();
  const failed: string[] = [];
  for (const file of files) {
    const record = records.find((item) => item.name === file.name && !used.has(item.id));
    if (!record) { failed.push(file.name); continue; }
    used.add(record.id);
    const result = await uploadDocumentFile(record.id, file);
    if (!result.ok) failed.push(file.name);
  }
  return { ok: failed.length === 0, failed };
}

/** Signs out in either mode: API mode also clears the server cookie. */
export async function endSession() {
  if (API_MODE) await signOut(); else setSession(null);
}
