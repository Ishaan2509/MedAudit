import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createHash, randomUUID } from "node:crypto";
import type { AuthUser, Role } from "../../../src/lib/actions-meta.ts";
import { emailKeyOf, holdsPrivilegedRole, rolesOf, type UserPreferences, type UserRecord, type UserStore } from "../store/user-store.js";
import type { GoogleProfile } from "./google.js";
import { newTotpSecret, openSecret, otpauthUrl, sealSecret, verifyTotp } from "./totp.js";
import type { StaffRole } from "../../../src/lib/engine/prd-types.ts";
import type { AdminRole } from "../../../src/lib/cms/schema.ts";

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;
const TOKEN_TTL_SECONDS = 8 * 60 * 60;
/** "Keep me signed in": the session (and its cookie) lasts 30 days instead of 8 hours. */
const REMEMBER_TTL_SECONDS = 30 * 24 * 60 * 60;
const ttlFor = (remember?: boolean) => (remember ? REMEMBER_TTL_SECONDS : TOKEN_TTL_SECONDS);
const VERIFY_TTL_SECONDS = 24 * 60 * 60;
const RESET_TTL_SECONDS = 60 * 60;
/** Minimum gap between two emails of the same kind to the same account. */
const EMAIL_COOLDOWN_MS = 60 * 1000;
// Compare against a dummy hash for unknown emails so response time does not reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AuthError extends Error {
  constructor(public readonly status: number, message: string, public readonly code = "AUTH") { super(message); }
}

export const normaliseEmail = (raw: string) => raw.trim().toLowerCase();
export const isEmail = (value: string) => value.length <= 254 && EMAIL.test(value);
/** For staff screens: enough to recognise an account, not the full address. */
export const maskEmail = (email: string | undefined) => {
  if (!email || !email.includes("@")) return "no email on file";
  const [local, domain] = email.split("@");
  return `${local.slice(0, 2)}•••@${domain}`;
};
/** The role a session acts as: the one asked for if the account holds it, otherwise where the person last was, otherwise the main role. */
const activeRoleOf = (u: UserRecord, wanted?: Role): Role => {
  const held = rolesOf(u);
  return wanted && held.includes(wanted) ? wanted : u.lastRole && held.includes(u.lastRole) ? u.lastRole : u.role;
};
const publicUser = (u: UserRecord, wanted?: Role): AuthUser => {
  const role = activeRoleOf(u, wanted);
  return { id: u.id, name: u.name, role, roles: rolesOf(u), ...(role === "staff" ? { staffRole: u.staffRole ?? "admin" } : {}), ...(role === "admin" ? { adminRole: u.adminRole ?? "super" } : {}) };
};
const keyOf = (u: UserRecord) => u.emailKey ?? emailKeyOf(u.email);
const fingerprint = (hash: string | undefined) => createHash("sha256").update(hash ?? "").digest("hex").slice(0, 16);
const BAD_LINK = "This link has expired or is not valid. Request a new one.";

export interface AppReturn { redirect: string; challenge: string }
const APP_CODE_TTL_SECONDS = 2 * 60;

export interface Onboarding { language: boolean; password: boolean }

export class AuthService {
  constructor(private readonly users: UserStore, private readonly secret: string, private readonly options: { emailEnabled?: boolean } = {}) {}
  get emailEnabled() { return !!this.options.emailEnabled; }

  /**
   * Self-registration creates patients only. Staff accounts are provisioned by an administrator.
   * When email is configured the account must confirm its address before it can sign in.
   */
  async register(input: { name: string; email: string; password: string }): Promise<{ user: UserRecord; needsVerification: boolean }> {
    const email = normaliseEmail(input.email);
    if (!isEmail(email)) throw new AuthError(400, "Enter a valid email address");
    if (input.name.trim().length < 2) throw new AuthError(400, "Enter your full name");
    if (input.password.length < 8) throw new AuthError(400, "Password must be at least 8 characters");
    const needsVerification = this.emailEnabled;
    const record: UserRecord = {
      id: `user-${randomUUID().slice(0, 8)}`, name: input.name.trim(), role: "patient", email, emailKey: emailKeyOf(email),
      emailVerified: !needsVerification, passwordHash: await bcrypt.hash(input.password, 10), failedAttempts: 0, createdAt: Date.now(),
    };
    if (!(await this.users.create(record))) throw new AuthError(409, "An account with this email already exists. Sign in instead, or use “Continue with Google” if that is how you signed up.", "EMAIL_TAKEN");
    return { user: record, needsVerification };
  }

  async login(emailRaw: string, password: string, remember = false): Promise<{ user: AuthUser; token: string; expiresInSeconds: number }> {
    const user = await this.users.findByEmail(emailKeyOf(emailRaw));
    if (user?.lockedUntil && user.lockedUntil > Date.now()) throw new AuthError(429, "Too many failed attempts. Try again in a few minutes.");
    // Google-only accounts have no password, so the comparison always fails for them (with the same timing).
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.passwordHash || !ok) {
      if (user) {
        const failedAttempts = user.failedAttempts + 1;
        await this.users.update(user.id, failedAttempts >= MAX_FAILED ? { failedAttempts: 0, lockedUntil: Date.now() + LOCK_MS } : { failedAttempts });
      }
      throw new AuthError(401, "Email or password is incorrect. If you signed up with Google, use “Continue with Google”.");
    }
    if (user.emailVerified === false) throw new AuthError(403, "Confirm your email address first. We emailed you a link; check your inbox and spam folder.", "EMAIL_NOT_VERIFIED");
    if (user.failedAttempts || user.lockedUntil) await this.users.update(user.id, { failedAttempts: 0, lockedUntil: undefined });
    return this.sessionFor(user, remember);
  }

  // ── email links: stateless signed tokens, one purpose each ──
  private signPurpose(purpose: "verify" | "reset" | "mfa" | "app", claims: Record<string, string>, ttl: number) {
    return jwt.sign({ p: purpose, ...claims }, this.secret, { expiresIn: ttl, algorithm: "HS256" });
  }
  private readPurpose(token: string | undefined, purpose: "verify" | "reset" | "mfa" | "app") {
    if (!token) return undefined;
    try {
      const payload = jwt.verify(token, this.secret, { algorithms: ["HS256"] });
      return typeof payload === "object" && payload.p === purpose ? payload as Record<string, string> : undefined;
    } catch { return undefined; }
  }

  /** A fresh verification link for this account, or undefined when none should be sent (already verified, no password, or sent a moment ago). */
  async startVerification(user: UserRecord, options: { ignoreCooldown?: boolean } = {}): Promise<string | undefined> {
    if (user.emailVerified !== false) return undefined;
    if (!options.ignoreCooldown && user.verificationSentAt && Date.now() - user.verificationSentAt < EMAIL_COOLDOWN_MS) return undefined;
    await this.users.update(user.id, { verificationSentAt: Date.now() });
    return this.signPurpose("verify", { u: user.id, k: keyOf(user) }, VERIFY_TTL_SECONDS);
  }
  async resendVerification(emailRaw: string): Promise<{ user: UserRecord; token: string } | undefined> {
    const user = await this.users.findByEmail(emailKeyOf(emailRaw));
    const token = user ? await this.startVerification(user) : undefined;
    return user && token ? { user, token } : undefined;
  }
  async confirmEmail(token: string | undefined): Promise<AuthUser> {
    const claims = this.readPurpose(token, "verify");
    const user = claims?.u ? await this.users.findById(claims.u) : undefined;
    if (!claims || !user || claims.k !== keyOf(user)) throw new AuthError(400, BAD_LINK, "BAD_LINK");
    if (user.emailVerified === false) await this.users.update(user.id, { emailVerified: true });
    return publicUser(user);
  }

  /** A password-reset link for the account with this email, if any (callers answer identically either way). */
  async startPasswordReset(emailRaw: string): Promise<{ user: UserRecord; token: string } | undefined> {
    const user = await this.users.findByEmail(emailKeyOf(emailRaw));
    if (!user) return undefined;
    if (user.resetSentAt && Date.now() - user.resetSentAt < EMAIL_COOLDOWN_MS) return undefined;
    await this.users.update(user.id, { resetSentAt: Date.now() });
    return { user, token: this.signPurpose("reset", { u: user.id, f: fingerprint(user.passwordHash) }, RESET_TTL_SECONDS) };
  }
  /** The link carries a fingerprint of the current password, so it stops working once used. Following it also proves the mailbox is theirs. */
  async resetPassword(token: string | undefined, password: string) {
    const claims = this.readPurpose(token, "reset");
    const user = claims?.u ? await this.users.findById(claims.u) : undefined;
    if (!claims || !user || claims.f !== fingerprint(user.passwordHash)) throw new AuthError(400, BAD_LINK, "BAD_LINK");
    this.checkNewPassword(password, user);
    await this.users.update(user.id, { passwordHash: await bcrypt.hash(password, 10), emailVerified: true, failedAttempts: 0, lockedUntil: undefined });
  }
  private checkNewPassword(password: string, user: UserRecord) {
    const min = holdsPrivilegedRole(user) ? 12 : 8;
    if (password.length < min) throw new AuthError(400, `Password must be at least ${min} characters`);
    if (password.length > 200) throw new AuthError(400, "Password is too long");
  }
  /** For people who signed up with Google and have no password yet. Changing an existing password goes through the reset email. */
  async setInitialPassword(userId: string, password: string) {
    const user = await this.users.findById(userId);
    if (!user) throw new AuthError(404, "Account not found");
    if (user.passwordHash) throw new AuthError(409, "This account already has a password. Use “Forgot password” to change it.");
    this.checkNewPassword(password, user);
    await this.users.update(user.id, { passwordHash: await bcrypt.hash(password, 10) });
  }

  /**
   * Signs in with a Google account. Google must have verified the email. One email is one account: an existing account
   * with the same mailbox is linked to the Google identity, otherwise a new patient account is created (never staff).
   */
  async signInWithGoogle(profile: GoogleProfile, remember = false): Promise<{ user: AuthUser; token: string; expiresInSeconds: number; created: boolean; onboarding: Onboarding }> {
    if (!profile.emailVerified) throw new AuthError(403, "Your Google account's email address is not verified");
    const email = normaliseEmail(profile.email);
    if (!isEmail(email)) throw new AuthError(403, "Your Google account has no usable email address");
    const finish = (record: UserRecord, created: boolean) => ({ ...this.sessionFor(record, remember), created, onboarding: this.onboardingFor(record) });
    const linked = await this.users.findByGoogleSub(profile.sub);
    if (linked) return finish(linked, false);
    const key = emailKeyOf(email);
    const link = async (existing: UserRecord) => {
      if (existing.googleSub && existing.googleSub !== profile.sub) throw new AuthError(409, "This email is already linked to a different Google account");
      const patch: Partial<UserRecord> = { googleSub: profile.sub, emailVerified: true, emailKey: key, failedAttempts: 0, lockedUntil: undefined };
      // A password set on a never-verified account may belong to someone who does not own the mailbox: drop it. The real owner just proved the mailbox with Google.
      if (existing.emailVerified === false) patch.passwordHash = undefined;
      await this.users.update(existing.id, patch);
      return finish({ ...existing, ...patch } as UserRecord, false);
    };
    const existing = await this.users.findByEmail(key);
    if (existing) return link(existing);
    const record: UserRecord = { id: `user-${randomUUID().slice(0, 8)}`, name: profile.name.trim().slice(0, 100) || email.split("@")[0], role: "patient", email, emailKey: key, emailVerified: true, googleSub: profile.sub, failedAttempts: 0, createdAt: Date.now() };
    if (await this.users.create(record)) return finish(record, true);
    // Lost a race with another request creating the same account: use the one that won.
    const winner = (await this.users.findByGoogleSub(profile.sub)) ?? (await this.users.findByEmail(key));
    if (winner) return winner.googleSub === profile.sub ? finish(winner, false) : link(winner);
    throw new AuthError(409, "Could not create the account. Try signing in again.");
  }

  async findUserByEmail(emailRaw: string) { return this.users.findByEmail(emailKeyOf(emailRaw)); }
  /** A new session. remember: "keep me signed in" (30 days instead of 8 hours). expiresInSeconds is the cookie lifetime to set. */
  sessionFor(user: UserRecord, remember = false) { const expiresInSeconds = ttlFor(remember); return { user: publicUser(user), token: this.sign(user, undefined, expiresInSeconds), expiresInSeconds }; }

  /** What the person still has to do after their first sign-in (patients only): pick a language, and set a password if they came through Google. */
  onboardingFor(user: UserRecord, role?: Role): Onboarding {
    return activeRoleOf(user, role) === "patient" ? { language: !user.preferences?.language, password: !user.passwordHash } : { language: false, password: false };
  }
  async getMe(userId: string, role?: Role): Promise<{ preferences: UserPreferences; onboarding: Onboarding }> {
    const user = await this.users.findById(userId);
    return { preferences: { language: user?.preferences?.language, email: user?.preferences?.email ?? true }, onboarding: user ? this.onboardingFor(user, role) : { language: false, password: false } };
  }
  async setPreferences(userId: string, preferences: UserPreferences) { await this.users.update(userId, { preferences }); }

  async listUsers() {
    return (await this.users.list()).map((user) => ({
      id: user.id, name: user.name, role: user.role, roles: rolesOf(user), emailHint: maskEmail(user.email), createdAt: user.createdAt,
      signIn: [user.passwordHash ? "password" : "", user.googleSub ? "Google" : ""].filter(Boolean).join(" + ") || "none",
      locked: !!user.lockedUntil && user.lockedUntil > Date.now(),
      staffRole: rolesOf(user).includes("staff") ? (user.staffRole ?? "admin") : undefined, mfa: holdsPrivilegedRole(user) ? !!user.mfa?.enabledAt : undefined,
    }));
  }

  /** A session token. It names the role being acted as (`r`); verify() re-checks it against the account on every request. */
  sign(user: UserRecord, role?: Role, ttlSeconds = TOKEN_TTL_SECONDS) {
    return jwt.sign({ sub: user.id, r: activeRoleOf(user, role) }, this.secret, { expiresIn: ttlSeconds, algorithm: "HS256" });
  }
  get tokenTtlSeconds() { return TOKEN_TTL_SECONDS; }

  /** Reads a session token and re-reads the account behind it. Other signed tokens (Google state, email links) are not sessions. */
  private async readSession(token: string | undefined): Promise<{ user: UserRecord; role: Role; exp: number } | undefined> {
    if (!token) return undefined;
    try {
      const payload = jwt.verify(token, this.secret, { algorithms: ["HS256"] });
      if (typeof payload !== "object" || typeof payload.sub !== "string" || typeof payload.exp !== "number") return undefined;
      if (!Object.keys(payload).every((key) => ["sub", "r", "iat", "exp"].includes(key))) return undefined;
      const user = await this.users.findById(payload.sub);
      if (!user) return undefined;
      // Tokens issued before accounts could hold several roles carry no role: they act as the main role, as they always did.
      // A role that has since been taken away falls back to one the account still holds.
      return { user, role: activeRoleOf(user, typeof payload.r === "string" ? payload.r as Role : user.role), exp: payload.exp };
    } catch { return undefined; }
  }

  /** Verifies the token AND re-reads the account, so deleted or role-changed users lose access immediately. */
  async verify(token: string | undefined): Promise<AuthUser | undefined> {
    const session = await this.readSession(token);
    return session ? publicUser(session.user, session.role) : undefined;
  }

  /**
   * Moves a signed-in person to another role they hold, without signing out. The new token expires when the old one
   * would have, so switching never lengthens a session. Roles that need a second factor were already covered at
   * sign-in: an account holding one is asked for its code however it starts.
   */
  async switchRole(token: string | undefined, role: Role): Promise<{ user: AuthUser; token: string; expiresInSeconds: number }> {
    const session = await this.readSession(token);
    if (!session) throw new AuthError(401, "Please sign in");
    if (!rolesOf(session.user).includes(role)) throw new AuthError(403, "This account does not have that role", "ROLE_NOT_HELD");
    const expiresInSeconds = session.exp - Math.floor(Date.now() / 1000);
    if (expiresInSeconds <= 0) throw new AuthError(401, "Please sign in");
    await this.users.update(session.user.id, { lastRole: role });
    return { user: publicUser(session.user, role), token: jwt.sign({ sub: session.user.id, r: role, exp: session.exp }, this.secret, { algorithm: "HS256" }), expiresInSeconds };
  }

  /** Short-lived signed state for the Google round trip (CSRF state, PKCE verifier, where to land afterwards). */
  signGoogleState(input: { state: string; verifier: string; next?: string; app?: AppReturn; remember?: boolean }) { return jwt.sign({ g: input }, this.secret, { expiresIn: 10 * 60, algorithm: "HS256" }); }
  readGoogleState(token: string | undefined): { state: string; verifier: string; next?: string; app?: AppReturn; remember?: boolean } | undefined {
    if (!token) return undefined;
    try {
      const payload = jwt.verify(token, this.secret, { algorithms: ["HS256"] });
      const g = typeof payload === "object" ? (payload as { g?: { state?: unknown; verifier?: unknown; next?: unknown; app?: AppReturn; remember?: unknown } }).g : undefined;
      return g && typeof g.state === "string" && typeof g.verifier === "string" ? { state: g.state, verifier: g.verifier, next: typeof g.next === "string" ? g.next : undefined, app: typeof g.app?.redirect === "string" && typeof g.app.challenge === "string" ? g.app : undefined, remember: g.remember === true } : undefined;
    } catch { return undefined; }
  }

  /**
   * The mobile app signs in with Google through the system browser, whose cookies it cannot read. The browser is sent back
   * to the app with this short-lived code, which only the app holding the matching secret can redeem, and only once.
   */
  async issueAppCode(userId: string, challenge: string): Promise<string> {
    const nonce = randomUUID();
    await this.users.update(userId, { appSignInNonce: nonce });
    return this.signPurpose("app", { u: userId, c: challenge, n: nonce }, APP_CODE_TTL_SECONDS);
  }
  async redeemAppCode(code: string, verifier: string): Promise<{ user: AuthUser; token: string; expiresInSeconds: number }> {
    const claims = this.readPurpose(code, "app");
    const user = claims?.u ? await this.users.findById(claims.u) : undefined;
    if (!claims || !user || claims.n !== user.appSignInNonce || claims.c !== createHash("sha256").update(verifier).digest("base64url")) {
      throw new AuthError(400, "That Google sign-in attempt expired. Please try again.", "BAD_CODE");
    }
    await this.users.update(user.id, { appSignInNonce: undefined });
    // The installed app keeps people signed in, like other phone apps; they can still sign out from it.
    return this.sessionFor(user, true);
  }

  /** Demo accounts matching the seeded cases. Only created when SEED_DEMO_DATA=true. Older demo accounts get their email added. */
  async ensureDemoUsers() {
    // The demo password is public (it is in this file), so these accounts must never be created on a live site.
    if (process.env.NODE_ENV === "production" || process.env.VERCEL) return;
    const demo: Array<{ id: string; name: string; role: Role; roles?: Role[]; email: string }> = [
      { id: "user-ananya", name: "Ananya Sharma", role: "patient", email: "ananya.demo@example.com" },
      { id: "user-vikram", name: "Vikram Sharma", role: "patient", email: "vikram.demo@example.com" },
      { id: "staff-mehra", name: "Dr. K. Mehra", role: "staff", email: "mehra.demo@example.com" },
      { id: "staff-iyer", name: "R. Iyer", role: "staff", email: "iyer.demo@example.com" },
      { id: "admin-demo", name: "Blog Admin", role: "admin", email: "admin.demo@example.com" },
      // One person holding a patient and a staff role, to try the role switcher.
      { id: "user-multi", name: "Meera Kapoor", role: "patient", roles: ["staff"], email: "multi.demo@example.com" },
    ];
    const passwordHash = await bcrypt.hash("Demo@12345", 10);
    for (const user of demo) {
      const existing = await this.users.findById(user.id);
      if (!existing) await this.users.create({ ...user, emailKey: emailKeyOf(user.email), emailVerified: true, passwordHash, preferences: { language: "English", email: true }, failedAttempts: 0, createdAt: Date.now() });
      else if (!existing.email) await this.users.update(user.id, { email: user.email, emailKey: emailKeyOf(user.email), emailVerified: true });
    }
  }

  // ── staff second factor (TOTP) ──
  /**
   * Whether this account must pass a second factor before it gets a session. STAFF_MFA_REQUIRED is the only switch:
   * off, nobody is asked (even accounts that set up an app earlier; their setup is kept for when it is turned back on);
   * on, staff and admins without an app are asked to set one up, and those with one enter its code. Patients never are.
   */
  async mfaStatus(userId: string, required: boolean) {
    const user = await this.users.findById(userId);
    const enrolled = !!user?.mfa?.enabledAt;
    return { needed: required && !!user && holdsPrivilegedRole(user), enrolled };
  }
  /** A 10-minute token proving the password step passed; it is not a session token. */
  signMfaToken(userId: string, remember = false) { return this.signPurpose("mfa", remember ? { uid: userId, rm: "1" } : { uid: userId }, 10 * 60); }
  readMfaToken(token: string | undefined) { return this.readPurpose(token, "mfa")?.uid; }
  /** Whether the person ticked "keep me signed in" before the code step. */
  mfaRemember(token: string | undefined) { return this.readPurpose(token, "mfa")?.rm === "1"; }
  async startMfaSetup(userId: string) {
    const user = await this.users.findById(userId);
    if (!user || !holdsPrivilegedRole(user)) throw new AuthError(403, "Only staff and admin accounts use an authenticator app");
    if (user.mfa?.enabledAt) throw new AuthError(409, "An authenticator app is already set up for this account");
    const secret = newTotpSecret();
    await this.users.update(userId, { mfa: { secret: sealSecret(secret, this.secret) } });
    return { secret, otpauthUrl: otpauthUrl(secret, user.email) };
  }
  /** Checks a 6-digit code; the first correct code also completes enrolment. Locks after repeated failures like passwords. */
  async verifyMfa(userId: string, code: string, remember = false) {
    const user = await this.users.findById(userId);
    if (!user?.mfa?.secret) throw new AuthError(400, "Set up an authenticator app first");
    if (user.lockedUntil && user.lockedUntil > Date.now()) throw new AuthError(429, "Too many failed attempts. Try again in a few minutes.");
    const step = verifyTotp(openSecret(user.mfa.secret, this.secret), code.trim(), user.mfa.lastStep ?? -1);
    if (step === undefined) {
      const failedAttempts = user.failedAttempts + 1;
      await this.users.update(user.id, failedAttempts >= MAX_FAILED ? { failedAttempts: 0, lockedUntil: Date.now() + LOCK_MS } : { failedAttempts });
      throw new AuthError(401, "That code is not correct. Check the time on your phone and use the newest code.");
    }
    await this.users.update(user.id, { failedAttempts: 0, mfa: { ...user.mfa, lastStep: step, enabledAt: user.mfa.enabledAt ?? Date.now() } });
    return this.sessionFor(user, remember);
  }
  /** Admin reset (lost phone): the person enrols again at next sign-in. */
  async resetMfa(userId: string) { await this.users.update(userId, { mfa: undefined }); }

  async contactOf(userId: string) {
    const user = await this.users.findById(userId);
    return user ? { email: user.email, staffRole: rolesOf(user).includes("staff") ? (user.staffRole ?? "admin") : undefined, mfaEnabled: !!user.mfa?.enabledAt } : undefined;
  }
  async setStaffRole(userId: string, role: StaffRole) {
    const user = await this.users.findById(userId);
    if (!user || !rolesOf(user).includes("staff")) throw new AuthError(404, "Staff account not found");
    await this.users.update(userId, { staffRole: role });
  }
  async staffRoleOf(userId: string): Promise<StaffRole | undefined> {
    const user = await this.users.findById(userId);
    return user && rolesOf(user).includes("staff") ? (user.staffRole ?? "admin") : undefined;
  }
  async deleteAccount(userId: string) { await this.users.remove(userId); }

  // ── website admins (managed from the admin panel by a super admin) ──
  async listAdmins() {
    return (await this.users.list()).filter((user) => rolesOf(user).includes("admin"))
      .map((user) => ({ id: user.id, name: user.name, email: user.email, adminRole: user.adminRole ?? "super", mfa: !!user.mfa?.enabledAt, createdAt: user.createdAt }));
  }
  /**
   * A new email gets a new account with the password given. An email that already has an account is only given access
   * when `existing` says so, and keeps its own password: whoever registered it is the one who gains access.
   */
  async addAdmin(input: { email: string; name?: string; password?: string; adminRole: AdminRole; existing?: boolean }) {
    const email = normaliseEmail(input.email);
    const found = isEmail(email) ? await this.users.findByEmail(emailKeyOf(email)) : undefined;
    if (found && !input.existing) throw new AuthError(409, "An account with this email already exists. Tick “use the existing account” if it belongs to this person.");
    if (!found && input.existing) throw new AuthError(404, "No account uses this email");
    const user = await this.createAdmin(found ? { email } : { email, name: input.name, password: input.password });
    await this.users.update(user.id, { adminRole: input.adminRole });
  }
  private async admin(userId: string) {
    const user = await this.users.findById(userId);
    if (!user || !rolesOf(user).includes("admin")) throw new AuthError(404, "Admin account not found");
    return user;
  }
  async setAdminRole(userId: string, adminRole: AdminRole) { await this.admin(userId); await this.users.update(userId, { adminRole }); }
  /** Takes panel access away. An account that only ever was an admin is removed; other roles are kept. */
  async removeAdmin(userId: string) {
    const user = await this.admin(userId);
    if (rolesOf(user).length < 2) await this.users.remove(userId);
    else await this.revokeRole(user.email, "admin");
  }

  /**
   * Gives staff access (CLI / seed script). A new email gets a new account; an email that already has one gets the staff
   * role added to it, so one person signs in once and switches between roles. A staff member may also link Google.
   */
  async createStaff(input: { id?: string; name?: string; email: string; password?: string; staffRole?: StaffRole }) {
    return this.provision("staff", input);
  }

  /** Gives blog administration (seed script), on a new account or by adding the role to an existing one. The role has no access to cases. */
  async createAdmin(input: { name?: string; email: string; password?: string }) {
    return this.provision("admin", input);
  }

  /** Adds the patient role to an existing account (for example a staff member who also has cases of their own). */
  async grantPatientRole(emailRaw: string) {
    const existing = await this.users.findByEmail(emailKeyOf(normaliseEmail(emailRaw)));
    if (!existing) throw new AuthError(404, "No account uses this email");
    return this.addRole(existing, "patient", {});
  }

  /** Takes one role away from an account that holds several. The account always keeps at least one. */
  async revokeRole(emailRaw: string, role: Role) {
    const user = await this.users.findByEmail(emailKeyOf(normaliseEmail(emailRaw)));
    if (!user) throw new AuthError(404, "No account uses this email");
    const held = rolesOf(user);
    if (!held.includes(role)) throw new AuthError(404, "This account does not have that role");
    if (held.length < 2) throw new AuthError(409, "An account needs at least one role. Delete the account instead.");
    const remaining = held.filter((item) => item !== role);
    const patch: Partial<UserRecord> = { role: remaining[0], roles: remaining.slice(1) };
    if (role === "staff") patch.staffRole = undefined;
    if (role === "admin") patch.adminRole = undefined;
    if (user.lastRole === role) patch.lastRole = undefined;
    // With no privileged role left there is no authenticator app to keep.
    if (!remaining.some((item) => item !== "patient")) patch.mfa = undefined;
    await this.users.update(user.id, patch);
    return publicUser({ ...user, ...patch } as UserRecord);
  }

  private async addRole(existing: UserRecord, role: Role, input: { password?: string; staffRole?: StaffRole }) {
    if (rolesOf(existing).includes(role)) throw new AuthError(409, `This account already has the ${role} role`);
    // Someone who has not confirmed their mailbox must not be handed access to other people's data.
    if (role !== "patient" && existing.emailVerified === false) throw new AuthError(409, "This account has not confirmed its email address yet, so it cannot be given this role");
    const patch: Partial<UserRecord> = { roles: [...(existing.roles ?? []).filter((item) => item !== existing.role), role] };
    if (role === "staff") patch.staffRole = input.staffRole ?? existing.staffRole;
    if (input.password !== undefined) {
      if (input.password.length < 12) throw new AuthError(400, "Passwords for staff and admin access must be at least 12 characters");
      patch.passwordHash = await bcrypt.hash(input.password, 10);
    }
    await this.users.update(existing.id, patch);
    return publicUser({ ...existing, ...patch } as UserRecord);
  }

  private async provision(role: "staff" | "admin", input: { id?: string; name?: string; email: string; password?: string; staffRole?: StaffRole }) {
    const email = normaliseEmail(input.email);
    if (!isEmail(email)) throw new AuthError(400, "Enter a valid email address");
    const existing = await this.users.findByEmail(emailKeyOf(email));
    if (existing) return this.addRole(existing, role, input);
    const label = role === "staff" ? "Staff" : "Admin";
    if (!input.name || input.name.trim().length < 2) throw new AuthError(400, "A new account needs a name");
    if (!input.password || input.password.length < 12) throw new AuthError(400, `${label} passwords must be at least 12 characters`);
    const record: UserRecord = { id: input.id ?? `${role}-${randomUUID().slice(0, 8)}`, name: input.name.trim(), role, email, emailKey: emailKeyOf(email), emailVerified: true, passwordHash: await bcrypt.hash(input.password, 10), failedAttempts: 0, createdAt: Date.now(), ...(role === "staff" ? { staffRole: input.staffRole } : {}) };
    if (!(await this.users.create(record))) throw new AuthError(409, "An account with this email already exists");
    return publicUser(record);
  }
}
