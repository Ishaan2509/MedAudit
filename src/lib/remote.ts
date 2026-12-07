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

export type SignInResult = { ok: true } | { ok: false; message: string } | { ok: false; mfaRequired: true; mobileHint: string; message: string; devCode?: string };

export async function signIn(mobile: string, password: string): Promise<SignInResult> {
  const reply = await request<{ user?: ApiUser; mfaRequired?: boolean; mobileHint?: string; devCode?: string }>("/auth/login", { method: "POST", body: JSON.stringify({ mobile, password }) });
  // Staff with MFA on: the password was right, and a code was sent to the account's number.
  if (reply.status === 202 && reply.data?.mfaRequired) return { ok: false, mfaRequired: true, mobileHint: reply.data.mobileHint ?? "", devCode: reply.data.devCode, message: "Enter the code sent to your mobile" };
  if (reply.status !== 200 || !reply.data?.user) return { ok: false, message: reply.message ?? "Sign-in failed" };
  setSession(toSession(reply.data.user));
  await refreshRemoteState();
  return { ok: true };
}

export async function verifyMfa(code: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const reply = await request<{ user: ApiUser }>("/auth/mfa/verify", { method: "POST", body: JSON.stringify({ code }) });
  if (reply.status !== 200 || !reply.data) return { ok: false, message: reply.message ?? "The code was not accepted" };
  setSession(toSession(reply.data.user));
  await refreshRemoteState();
  return { ok: true };
}

export interface AuthOptions { otp: boolean; staffMfa: boolean; extractionMode: "demo" | "ai" | "manual" }
export async function getAuthOptions(): Promise<AuthOptions> {
  const reply = await request<AuthOptions>("/auth/options");
  return reply.data ?? { otp: false, staffMfa: false, extractionMode: "demo" };
}

export type OtpPurpose = "login" | "register" | "reset";
/** Asks the server to text a one-time code. The reply is the same whether or not an account exists. */
export async function requestOtp(mobile: string, purpose: OtpPurpose): Promise<{ ok: true; devCode?: string } | { ok: false; message: string }> {
  const reply = await request<{ sent: boolean; devCode?: string }>("/auth/otp/request", { method: "POST", body: JSON.stringify({ mobile, purpose }) });
  return reply.status === 200 ? { ok: true, devCode: reply.data?.devCode } : { ok: false, message: reply.message ?? "Could not send the code" };
}

export async function verifyOtp(input: { mobile: string; purpose: OtpPurpose; code: string; name?: string; password?: string }): Promise<{ ok: true; reset?: boolean } | { ok: false; message: string }> {
  const reply = await request<{ user?: ApiUser; reset?: boolean }>("/auth/otp/verify", { method: "POST", body: JSON.stringify(input) });
  if (reply.status !== 200 && reply.status !== 201) return { ok: false, message: reply.message ?? "The code was not accepted" };
  if (reply.data?.reset) return { ok: true, reset: true };
  if (!reply.data?.user) return { ok: false, message: "The code was not accepted" };
  setSession(toSession(reply.data.user));
  await refreshRemoteState();
  return { ok: true };
}

export interface Preferences { language: "English" | "Hindi"; sms: boolean; email: boolean; whatsapp: boolean }
export async function getPreferences(): Promise<Preferences | undefined> {
  const reply = await request<{ preferences: Preferences }>("/auth/me");
  return reply.data?.preferences;
}
export async function savePreferences(preferences: Preferences): Promise<boolean> {
  const reply = await request("/auth/me/preferences", { method: "PUT", body: JSON.stringify(preferences) });
  return reply.status === 200;
}

/** Shares one case with another MedAudit account (PRD FR-004). The server looks the account up by mobile number. */
export async function grantCaregiverRemote(caseId: string, input: { mobile: string; relationship: string; expiresAt: string; attestation: boolean }): Promise<ActionResult> {
  const reply = await request<{ result: ActionResult; snapshot: StoreSnapshot }>(`/cases/${encodeURIComponent(caseId)}/caregivers`, { method: "POST", body: JSON.stringify(input) });
  if (reply.data?.snapshot) setSnapshot(reply.data.snapshot);
  return reply.data?.result ?? { ok: false, message: reply.message ?? "Could not share the case" };
}

export async function runExtractionRemote(caseId: string): Promise<ActionResult> {
  const reply = await request<{ result: ActionResult; snapshot: StoreSnapshot }>(`/cases/${encodeURIComponent(caseId)}/extract`, { method: "POST" });
  if (reply.data?.snapshot) setSnapshot(reply.data.snapshot);
  return reply.data?.result ?? { ok: false, message: reply.message ?? "Extraction could not run" };
}

export function evidencePackUrl(caseId: string) { return `${BASE}/cases/${encodeURIComponent(caseId)}/evidence-pack`; }

export interface AccountSummary { id: string; name: string; role: "patient" | "staff"; mobileHint: string; createdAt?: string; locked: boolean; cases: number; sharedCases: number }
export async function listAccounts(): Promise<AccountSummary[] | undefined> {
  const reply = await request<{ users: AccountSummary[] }>("/admin/users", { cache: "no-store" });
  return reply.data?.users;
}

export interface AuditChainReport { ok: boolean; entries: number; sealed: number; headHash?: string; brokenAt?: { seq?: number; id: string; reason: string } }
export async function verifyAuditChain(): Promise<AuditChainReport | undefined> {
  const reply = await request<AuditChainReport>("/admin/audit-log/verify", { cache: "no-store" });
  return reply.data;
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
