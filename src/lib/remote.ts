"use client";
// Browser side of the API adapter (NEXT_PUBLIC_DATA_ADAPTER=api). The server owns all data and enforces every rule;
// the browser only holds a read-only copy of what the signed-in user may see, so the existing pages keep working.
import { EMPTY_SNAPSHOT, configureEngine, getSnapshot, setSnapshot, type ActionResult, type StoreSnapshot } from "./engine/store-core.ts";
import { useSyncExternalStore } from "react";
import { getSession, maybeSignedIn, setSession, type Session } from "./session.ts";
import type { BlogPost, BlogSummary } from "./blog.ts";
import { setLanguage, type Language } from "./i18n-store.ts";
import { analytics } from "./analytics.ts";

export const API_MODE = process.env.NEXT_PUBLIC_DATA_ADAPTER === "api";
const BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1").replace(/\/+$/, "");
/** Largest file the server accepts. Uploads pass through a Vercel function, whose request body limit is 4.5 MB. */
export const MAX_UPLOAD_MB = API_MODE ? 4 : 20;

interface ApiUser { id: string; name: string; role: Session["role"]; roles?: Session["role"][]; staffRole?: import("./engine/prd-types.ts").StaffRole; adminRole?: import("./cms/schema.ts").AdminRole }
interface Envelope<T> { data?: T; error?: { code?: string; message?: string } }
export interface RemoteReply<T> { status: number; data?: T; message?: string; code?: string }

const toSession = (user: ApiUser): Session => ({ role: user.role, ...(user.roles ? { roles: user.roles } : {}), name: user.name, userId: user.id, ...(user.staffRole ? { staffRole: user.staffRole } : {}), ...(user.adminRole ? { adminRole: user.adminRole } : {}) });

/** Bumped on every sign-in, so a "not signed in" answer to a request sent before it cannot sign the person out again. */
let authEpoch = 0;

async function request<T>(path: string, init: RequestInit = {}): Promise<RemoteReply<T>> {
  const epoch = authEpoch;
  try {
    const response = await fetch(`${BASE}${path}`, { credentials: "include", ...init, headers: { ...(init.body && !(init.body instanceof Blob) && !(init.body instanceof ArrayBuffer) ? { "Content-Type": "application/json" } : {}), ...init.headers } });
    const payload = (await response.json().catch(() => ({}))) as Envelope<T>;
    if (response.status === 401 && epoch === authEpoch) { setSession(null); setSnapshot(structuredClone(EMPTY_SNAPSHOT)); }
    return { status: response.status, data: payload.data, message: payload.error?.message, code: payload.error?.code };
  } catch {
    return { status: 0, message: "Could not reach the server. Check your connection and try again." };
  }
}

/** Call once at startup: restores the browser session from the server cookie and loads the user's data. */
export async function initializeRemote() {
  configureEngine({ persistLocal: false });
  const epoch = authEpoch;
  // Asked for together: waiting for one before requesting the other doubled the time to open any page.
  const [me, state] = await Promise.all([
    request<MeReply>("/auth/me"),
    request<{ snapshot: StoreSnapshot }>("/state", { cache: "no-store" }),
  ]);
  // The sign-in page is usable while this runs; if someone signed in meanwhile, that result is newer than this one.
  if (epoch !== authEpoch) return;
  if (me.status === 200 && me.data) {
    applyMe(me.data);
    if (state.status === 200 && state.data) setSnapshot(state.data.snapshot);
    setSession(toSession(me.data.user));
  } else { setSession(null); setSnapshot(structuredClone(EMPTY_SNAPSHOT)); }
}

let quietCheck: Promise<void> | undefined;
/**
 * Public pages do not load the app, but their header shows "Dashboard" to someone still signed in. This asks the server
 * once per page load, and only when this browser was signed in before (anonymous visitors cause no request).
 */
export function restoreSessionQuietly(): Promise<void> {
  if (!API_MODE || getSession() || !maybeSignedIn()) return Promise.resolve();
  quietCheck ??= request<MeReply>("/auth/me").then((me) => {
    if (me.status === 200 && me.data) { applyMe(me.data); setSession(toSession(me.data.user)); }
    else if (me.status === 401) setSession(null);
  });
  return quietCheck;
}

/** What the person still has to do after signing in: pick a language, and (Google sign-ups) add a password. */
export interface Onboarding { language: boolean; password: boolean }
interface MeReply { user: ApiUser; preferences: Preferences; onboarding: Onboarding }
let onboardingState: Onboarding | null = null;
const onboardingListeners = new Set<() => void>();
function setOnboarding(next: Onboarding | null) { onboardingState = next; onboardingListeners.forEach((listener) => listener()); }
function applyMe(me: MeReply) {
  setOnboarding(me.onboarding);
  if (me.preferences?.language) setLanguage(me.preferences.language);
}
export function useOnboarding(): Onboarding | null { return useSyncExternalStore(subscribeOnboarding, getOnboarding, () => null); }
export function getOnboarding() { return onboardingState; }
export function subscribeOnboarding(listener: () => void) { onboardingListeners.add(listener); return () => { onboardingListeners.delete(listener); }; }
/** Re-reads the account after a sign-in (or after onboarding is completed). */
export async function refreshMe(): Promise<boolean> {
  const me = await request<MeReply>("/auth/me");
  if (me.status === 200 && me.data) { applyMe(me.data); return true; }
  return false;
}

export async function refreshRemoteState() {
  const epoch = authEpoch;
  const reply = await request<{ snapshot: StoreSnapshot; user?: ApiUser }>("/state", { cache: "no-store" });
  if (reply.status === 200 && reply.data) {
    setSnapshot(reply.data.snapshot);
    // The role is kept in a cookie shared by every tab: if another tab switched roles, this one follows.
    const current = getSession();
    if (reply.data.user && epoch === authEpoch && current && (current.role !== reply.data.user.role || current.roles?.join() !== reply.data.user.roles?.join())) setSession(toSession(reply.data.user));
  }
  return reply.status === 200;
}

export type SwitchRoleResult = { ok: true; role: Session["role"] } | { ok: false; message: string };
/** Moves to another role the account holds, without signing out. Reloads what that role may see. */
export async function switchRole(role: Session["role"]): Promise<SwitchRoleResult> {
  const reply = await request<{ user?: ApiUser } & Partial<MeReply>>("/auth/switch-role", { method: "POST", body: JSON.stringify({ role }) });
  if (reply.status !== 200 || !reply.data?.user) return { ok: false, message: reply.message ?? "Could not switch role" };
  authEpoch++;
  setSession(toSession(reply.data.user));
  if (reply.data.onboarding) applyMe({ user: reply.data.user, preferences: reply.data.preferences as Preferences, onboarding: reply.data.onboarding });
  await refreshRemoteState();
  return { ok: true, role: reply.data.user.role };
}

export type SignInResult = { ok: true } | { ok: false; message: string; code?: string } | { ok: false; mfa: { token: string; enrolled: boolean }; message: string };
/** remember: "keep me signed in" — the session lasts 30 days instead of 8 hours. */
export async function signIn(email: string, password: string, remember = false): Promise<SignInResult> {
  const reply = await request<{ user?: ApiUser; mfaRequired?: boolean; enrolled?: boolean; mfaToken?: string }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password, remember }) });
  // Staff with an authenticator app: the password was right, the 6-digit code comes next.
  if (reply.status === 200 && reply.data?.mfaRequired && reply.data.mfaToken) return { ok: false, mfa: { token: reply.data.mfaToken, enrolled: !!reply.data.enrolled }, message: "Enter the code from your authenticator app" };
  if (reply.status !== 200 || !reply.data?.user) return { ok: false, message: reply.message ?? "Sign-in failed", code: reply.code };
  authEpoch++;
  setSession(toSession(reply.data.user));
  await Promise.all([refreshRemoteState(), refreshMe()]);
  return { ok: true };
}

export interface AuthOptions { google: boolean; email: boolean; extractionMode: "demo" | "ai" | "manual" }
export async function getAuthOptions(): Promise<AuthOptions> {
  const reply = await request<AuthOptions>("/auth/options");
  return reply.data ?? { google: false, email: false, extractionMode: "demo" };
}

/** Full-page address that starts "Continue with Google"; the server sends the browser back to `next` afterwards. */
export function googleSignInUrl(next?: string | null, remember = false) {
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;
  const query = new URLSearchParams();
  if (safe) query.set("next", safe);
  if (remember) query.set("remember", "1");
  const text = query.toString();
  return `${BASE}/auth/google${text ? `?${text}` : ""}`;
}

export interface Preferences { language?: Language; email: boolean }
export async function getPreferences(): Promise<Preferences | undefined> {
  const reply = await request<{ preferences: Preferences }>("/auth/me");
  return reply.data?.preferences;
}
export async function savePreferences(preferences: Preferences & { language: Language }): Promise<boolean> {
  const reply = await request("/auth/me/preferences", { method: "PUT", body: JSON.stringify(preferences) });
  if (reply.status === 200) { setLanguage(preferences.language); await refreshMe(); }
  return reply.status === 200;
}

/** Google sign-ups (and anyone without a password) add one so they can also sign in with email and password. */
export async function setInitialPassword(password: string): Promise<{ ok: boolean; message?: string }> {
  const reply = await request("/auth/set-password", { method: "POST", body: JSON.stringify({ password }) });
  if (reply.status === 200) await refreshMe();
  return { ok: reply.status === 200, message: reply.message };
}
export async function resendVerification(email: string) { return (await request("/auth/resend-verification", { method: "POST", body: JSON.stringify({ email }) })).status === 200; }
export async function forgotPassword(email: string): Promise<{ ok: boolean; message?: string }> {
  const reply = await request("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
  return { ok: reply.status === 200, message: reply.message };
}
export async function resetPassword(token: string, password: string): Promise<{ ok: boolean; message?: string }> {
  const reply = await request("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) });
  return { ok: reply.status === 200, message: reply.message };
}

/** Shares one case with another Daavios account (PRD FR-004). The server looks the account up by email. */
export async function grantCaregiverRemote(caseId: string, input: { email: string; relationship: string; expiresAt: string; attestation: boolean }): Promise<ActionResult> {
  const reply = await request<{ result: ActionResult; snapshot: StoreSnapshot }>(`/cases/${encodeURIComponent(caseId)}/caregivers`, { method: "POST", body: JSON.stringify(input) });
  if (reply.data?.snapshot) setSnapshot(reply.data.snapshot);
  return reply.data?.result ?? { ok: false, message: reply.message ?? "Could not share the case" };
}

export async function runExtractionRemote(caseId: string): Promise<ActionResult> {
  const reply = await request<{ result: ActionResult; snapshot: StoreSnapshot }>(`/cases/${encodeURIComponent(caseId)}/extract`, { method: "POST" });
  if (reply.data?.snapshot) setSnapshot(reply.data.snapshot);
  return reply.data?.result ?? { ok: false, message: reply.message ?? "Extraction could not run" };
}

export async function readEvidenceRemote(caseId: string): Promise<ActionResult> {
  const reply = await request<{ result: ActionResult; snapshot: StoreSnapshot }>(`/cases/${encodeURIComponent(caseId)}/read-evidence`, { method: "POST" });
  if (reply.data?.snapshot) setSnapshot(reply.data.snapshot);
  return reply.data?.result ?? { ok: false, message: reply.message ?? "Automated reading could not run" };
}

export function evidencePackUrl(caseId: string) { return `${BASE}/cases/${encodeURIComponent(caseId)}/evidence-pack`; }

export interface AccountSummary { id: string; name: string; role: Session["role"]; roles?: Session["role"][]; emailHint: string; signIn: string; createdAt?: string; locked: boolean; cases: number; sharedCases: number; staffRole?: string; mfa?: boolean }
export async function setStaffRole(userId: string, role: string) { const r = await request(`/admin/users/${encodeURIComponent(userId)}/role`, { method: "PUT", body: JSON.stringify({ role }) }); return { ok: r.status === 200, message: r.status === 200 ? "Role updated" : r.message ?? "Could not change the role" }; }
export async function resetStaffMfa(userId: string) { const r = await request(`/admin/users/${encodeURIComponent(userId)}/mfa-reset`, { method: "POST", body: "{}" }); return { ok: r.status === 200, message: r.status === 200 ? "Authenticator reset; they set it up again at next sign-in" : r.message ?? "Could not reset" }; }
export async function listAccounts(): Promise<AccountSummary[] | undefined> {
  const reply = await request<{ users: AccountSummary[] }>("/admin/users", { cache: "no-store" });
  return reply.data?.users;
}

export interface AuditChainReport { ok: boolean; entries: number; sealed: number; headHash?: string; brokenAt?: { seq?: number; id: string; reason: string } }
export async function verifyAuditChain(): Promise<AuditChainReport | undefined> {
  const reply = await request<AuditChainReport>("/admin/audit-log/verify", { cache: "no-store" });
  return reply.data;
}

export type RegisterResult = { ok: true; needsVerification: false } | { ok: true; needsVerification: true; emailSent: boolean } | { ok: false; message: string; code?: string };
export async function register(name: string, email: string, password: string, remember = false): Promise<RegisterResult> {
  const reply = await request<{ needsVerification: boolean; emailSent?: boolean; user?: ApiUser }>("/auth/register", { method: "POST", body: JSON.stringify({ name, email, password, remember }) });
  if (reply.status !== 201 || !reply.data) return { ok: false, message: reply.message ?? "Could not create the account", code: reply.code };
  analytics.signUp("email");
  if (reply.data.needsVerification) return { ok: true, needsVerification: true, emailSent: !!reply.data.emailSent };
  if (reply.data.user) { authEpoch++; setSession(toSession(reply.data.user)); }
  await Promise.all([refreshRemoteState(), refreshMe()]);
  return { ok: true, needsVerification: false };
}

export async function signOut() {
  await request("/auth/logout", { method: "POST" });
  setOnboarding(null);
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
  // A dropped connection or a busy server is retried twice; a rejected file (wrong type, too large) is not.
  let reply: RemoteReply<{ id: string }> = { status: 0 };
  for (let attempt = 1; attempt <= 3; attempt++) {
    reply = await request<{ id: string }>(`/documents/${encodeURIComponent(documentId)}/file`, { method: "PUT", body: file, headers: { "Content-Type": "application/octet-stream" } });
    if (reply.status === 200) { await refreshRemoteState(); return { ok: true }; }
    if (reply.status !== 0 && reply.status < 500 && reply.status !== 408 && reply.status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
  }
  return { ok: false, message: reply.status === 413 ? `The file is larger than ${MAX_UPLOAD_MB} MB` : reply.message ?? "Upload failed" };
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

/** Generic JSON call to the API (used by the PRD feature clients in prd-client.ts). */
export function apiCall<T>(path: string, init: RequestInit = {}) { return request<T>(path, init); }
/** Calls an endpoint that returns { result, snapshot } and adopts the snapshot. */
export async function apiResultCall<R extends ActionResult = ActionResult>(path: string, init: RequestInit = {}): Promise<R & Record<string, unknown>> {
  const reply = await request<{ result: R & Record<string, unknown>; snapshot?: StoreSnapshot }>(path, init);
  if (reply.data?.snapshot) setSnapshot(reply.data.snapshot);
  return reply.data?.result ?? ({ ok: false, message: reply.message ?? "The request could not be completed" } as R & Record<string, unknown>);
}
export const API_BASE = BASE;

/** Staff authenticator app: returns the secret to add to the app (setup), then a code finishes sign-in or enrolment. */
export async function startMfaSetup(mfaToken?: string): Promise<{ ok: true; secret: string; otpauthUrl: string } | { ok: false; message: string }> {
  const reply = await request<{ secret: string; otpauthUrl: string }>("/auth/mfa/setup", { method: "POST", body: JSON.stringify({ mfaToken }) });
  return reply.status === 200 && reply.data ? { ok: true, ...reply.data } : { ok: false, message: reply.message ?? "Could not start the setup" };
}
export async function verifyMfaCode(code: string, mfaToken?: string): Promise<{ ok: boolean; message: string }> {
  const reply = await request<{ user: ApiUser }>("/auth/mfa/verify", { method: "POST", body: JSON.stringify({ mfaToken, code }) });
  if (reply.status !== 200 || !reply.data?.user) return { ok: false, message: reply.message ?? "That code did not work" };
  authEpoch++;
  setSession(toSession(reply.data.user));
  await Promise.all([refreshRemoteState(), refreshMe()]);
  return { ok: true, message: "Signed in" };
}
export async function deleteAccount(): Promise<{ ok: boolean; message: string }> {
  const reply = await request<{ deletedCases: number }>("/auth/me", { method: "DELETE", body: JSON.stringify({ confirm: "DELETE" }) });
  if (reply.status !== 200) return { ok: false, message: reply.message ?? "Could not delete the account" };
  authEpoch++; setSession(null); setSnapshot(structuredClone(EMPTY_SNAPSHOT));
  return { ok: true, message: `Account deleted with ${reply.data?.deletedCases ?? 0} case(s)` };
}
export async function getMfaStatus() { return (await request<{ needed: boolean; enrolled: boolean; required: boolean }>("/auth/mfa/status")).data; }

// ── blog administration (role "admin") ──
export const listBlogPosts = () => request<{ posts: BlogSummary[] }>("/blog/admin/posts", { cache: "no-store" });
export const getBlogPost = (id: string) => request<{ post: BlogPost }>(`/blog/admin/posts/${encodeURIComponent(id)}`, { cache: "no-store" });
export type BlogDraft = Pick<BlogPost, "title" | "category" | "excerpt" | "image" | "imageAlt" | "content"> & { action: "draft" | "publish" | "schedule"; publishAt?: string };
export const saveBlogPost = (draft: BlogDraft, id?: string) => request<{ post: BlogPost }>(id ? `/blog/admin/posts/${encodeURIComponent(id)}` : "/blog/admin/posts", { method: id ? "PUT" : "POST", body: JSON.stringify(draft) });
export const deleteBlogPost = (id: string) => request<{ ok: boolean }>(`/blog/admin/posts/${encodeURIComponent(id)}`, { method: "DELETE" });
export const uploadBlogImage = (file: File) => request<{ url: string }>("/blog/admin/images", { method: "PUT", body: file, headers: { "Content-Type": file.type } });
