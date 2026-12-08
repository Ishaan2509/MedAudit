import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import type { AuthUser, Role } from "../../../src/lib/actions-meta.ts";
import type { UserPreferences, UserRecord, UserStore } from "../store/user-store.js";
import type { GoogleProfile } from "./google.js";

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;
const TOKEN_TTL_SECONDS = 8 * 60 * 60;
// Compare against a dummy hash for unknown emails so response time does not reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AuthError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export const normaliseEmail = (raw: string) => raw.trim().toLowerCase();
export const isEmail = (value: string) => value.length <= 254 && EMAIL.test(value);
/** For staff screens: enough to recognise an account, not the full address. */
export const maskEmail = (email: string | undefined) => {
  if (!email || !email.includes("@")) return "no email on file";
  const [local, domain] = email.split("@");
  return `${local.slice(0, 2)}•••@${domain}`;
};
const publicUser = (u: UserRecord): AuthUser => ({ id: u.id, name: u.name, role: u.role });

export class AuthService {
  constructor(private readonly users: UserStore, private readonly secret: string) {}

  /** Self-registration creates patients only. Staff accounts are provisioned by an administrator. */
  async register(input: { name: string; email: string; password: string }): Promise<AuthUser> {
    const email = normaliseEmail(input.email);
    if (!isEmail(email)) throw new AuthError(400, "Enter a valid email address");
    if (input.name.trim().length < 2) throw new AuthError(400, "Enter your full name");
    if (input.password.length < 8) throw new AuthError(400, "Password must be at least 8 characters");
    const record: UserRecord = { id: `user-${randomUUID().slice(0, 8)}`, name: input.name.trim(), role: "patient", email, passwordHash: await bcrypt.hash(input.password, 10), failedAttempts: 0, createdAt: Date.now() };
    if (!(await this.users.create(record))) throw new AuthError(409, "An account with this email already exists. Sign in instead.");
    return publicUser(record);
  }

  async login(emailRaw: string, password: string): Promise<{ user: AuthUser; token: string }> {
    const user = await this.users.findByEmail(normaliseEmail(emailRaw));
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
    if (user.failedAttempts || user.lockedUntil) await this.users.update(user.id, { failedAttempts: 0, lockedUntil: undefined });
    return { user: publicUser(user), token: this.sign(user) };
  }

  /**
   * Signs in with a Google account. Google must have verified the email. An existing account with the same email is
   * linked to the Google account; otherwise a new patient account is created (staff accounts are never created here).
   */
  async signInWithGoogle(profile: GoogleProfile): Promise<{ user: AuthUser; token: string; created: boolean }> {
    if (!profile.emailVerified) throw new AuthError(403, "Your Google account's email address is not verified");
    const email = normaliseEmail(profile.email);
    if (!isEmail(email)) throw new AuthError(403, "Your Google account has no usable email address");
    const linked = await this.users.findByGoogleSub(profile.sub);
    if (linked) return { user: publicUser(linked), token: this.sign(linked), created: false };
    const existing = await this.users.findByEmail(email);
    if (existing) {
      if (existing.googleSub && existing.googleSub !== profile.sub) throw new AuthError(409, "This email is already linked to a different Google account");
      await this.users.update(existing.id, { googleSub: profile.sub, failedAttempts: 0, lockedUntil: undefined });
      return { user: publicUser(existing), token: this.sign(existing), created: false };
    }
    const record: UserRecord = { id: `user-${randomUUID().slice(0, 8)}`, name: profile.name.trim().slice(0, 100) || email.split("@")[0], role: "patient", email, googleSub: profile.sub, failedAttempts: 0, createdAt: Date.now() };
    if (!(await this.users.create(record))) throw new AuthError(409, "Could not create the account. Try signing in again.");
    return { user: publicUser(record), token: this.sign(record), created: true };
  }

  async findUserByEmail(emailRaw: string) { return this.users.findByEmail(normaliseEmail(emailRaw)); }
  sessionFor(user: UserRecord) { return { user: publicUser(user), token: this.sign(user) }; }

  async getPreferences(userId: string): Promise<UserPreferences> {
    const user = await this.users.findById(userId);
    return { language: user?.preferences?.language ?? "English", email: user?.preferences?.email ?? true };
  }
  async setPreferences(userId: string, preferences: UserPreferences) { await this.users.update(userId, { preferences }); }

  async listUsers() {
    return (await this.users.list()).map((user) => ({
      id: user.id, name: user.name, role: user.role, emailHint: maskEmail(user.email), createdAt: user.createdAt,
      signIn: [user.passwordHash ? "password" : "", user.googleSub ? "Google" : ""].filter(Boolean).join(" + ") || "none",
      locked: !!user.lockedUntil && user.lockedUntil > Date.now(),
    }));
  }

  sign(user: UserRecord) {
    return jwt.sign({ sub: user.id }, this.secret, { expiresIn: TOKEN_TTL_SECONDS, algorithm: "HS256" });
  }
  get tokenTtlSeconds() { return TOKEN_TTL_SECONDS; }

  /** Verifies the token AND re-reads the account, so deleted or role-changed users lose access immediately. */
  async verify(token: string | undefined): Promise<AuthUser | undefined> {
    if (!token) return undefined;
    try {
      const payload = jwt.verify(token, this.secret, { algorithms: ["HS256"] });
      // Only session tokens (a bare "sub") are accepted; other signed tokens (e.g. the Google sign-in state) are not.
      const id = typeof payload === "object" && typeof payload.sub === "string" && Object.keys(payload).every((key) => ["sub", "iat", "exp"].includes(key)) ? payload.sub : undefined;
      const user = id ? await this.users.findById(id) : undefined;
      return user ? publicUser(user) : undefined;
    } catch { return undefined; }
  }

  /** Short-lived signed state for the Google round trip (CSRF state, PKCE verifier, where to land afterwards). */
  signGoogleState(input: { state: string; verifier: string; next?: string }) { return jwt.sign({ g: input }, this.secret, { expiresIn: 10 * 60, algorithm: "HS256" }); }
  readGoogleState(token: string | undefined): { state: string; verifier: string; next?: string } | undefined {
    if (!token) return undefined;
    try {
      const payload = jwt.verify(token, this.secret, { algorithms: ["HS256"] });
      const g = typeof payload === "object" ? (payload as { g?: { state?: unknown; verifier?: unknown; next?: unknown } }).g : undefined;
      return g && typeof g.state === "string" && typeof g.verifier === "string" ? { state: g.state, verifier: g.verifier, next: typeof g.next === "string" ? g.next : undefined } : undefined;
    } catch { return undefined; }
  }

  /** Demo accounts matching the seeded cases. Only created when SEED_DEMO_DATA=true. Older demo accounts get their email added. */
  async ensureDemoUsers() {
    const demo: Array<{ id: string; name: string; role: Role; email: string }> = [
      { id: "user-ananya", name: "Ananya Sharma", role: "patient", email: "ananya.demo@example.com" },
      { id: "user-vikram", name: "Vikram Sharma", role: "patient", email: "vikram.demo@example.com" },
      { id: "staff-mehra", name: "Dr. K. Mehra", role: "staff", email: "mehra.demo@example.com" },
      { id: "staff-iyer", name: "R. Iyer", role: "staff", email: "iyer.demo@example.com" },
    ];
    const passwordHash = await bcrypt.hash("Demo@12345", 10);
    for (const user of demo) {
      const existing = await this.users.findById(user.id);
      if (!existing) await this.users.create({ ...user, passwordHash, failedAttempts: 0, createdAt: Date.now() });
      else if (!existing.email) await this.users.update(user.id, { email: user.email });
    }
  }

  /** Provision a staff account (CLI / seed script). A staff member may later also link Google with the same email. */
  async createStaff(input: { id?: string; name: string; email: string; password: string }) {
    const email = normaliseEmail(input.email);
    if (!isEmail(email)) throw new AuthError(400, "Enter a valid email address");
    if (input.password.length < 12) throw new AuthError(400, "Staff passwords must be at least 12 characters");
    const record: UserRecord = { id: input.id ?? `staff-${randomUUID().slice(0, 8)}`, name: input.name.trim(), role: "staff", email, passwordHash: await bcrypt.hash(input.password, 10), failedAttempts: 0, createdAt: Date.now() };
    if (!(await this.users.create(record))) throw new AuthError(409, "An account with this email already exists");
    return publicUser(record);
  }
}
