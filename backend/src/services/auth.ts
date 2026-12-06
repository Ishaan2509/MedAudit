import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import type { AuthUser, Role } from "../../../src/lib/actions-meta.ts";
import type { UserRecord, UserStore } from "../store/user-store.js";

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;
const TOKEN_TTL_SECONDS = 8 * 60 * 60;
// Compare against a dummy hash for unknown numbers so response time does not reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export class AuthError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export const normaliseMobile = (raw: string) => raw.replace(/[^\d+]/g, "").replace(/^(\+?91)?(\d{10})$/, "+91$2");
const publicUser = (u: UserRecord): AuthUser => ({ id: u.id, name: u.name, role: u.role });

export class AuthService {
  constructor(private readonly users: UserStore, private readonly secret: string) {}

  /** Self-registration creates patients only. Staff accounts are provisioned by an administrator. */
  async register(input: { name: string; mobile: string; password: string }): Promise<AuthUser> {
    const mobile = normaliseMobile(input.mobile);
    if (!/^\+91\d{10}$/.test(mobile)) throw new AuthError(400, "Enter a valid 10-digit Indian mobile number");
    if (input.name.trim().length < 2) throw new AuthError(400, "Enter your full name");
    if (input.password.length < 8) throw new AuthError(400, "Password must be at least 8 characters");
    const record: UserRecord = { id: `user-${randomUUID().slice(0, 8)}`, name: input.name.trim(), role: "patient", mobile, passwordHash: await bcrypt.hash(input.password, 10), failedAttempts: 0, createdAt: Date.now() };
    if (!(await this.users.create(record))) throw new AuthError(409, "An account with this mobile number already exists");
    return publicUser(record);
  }

  async login(mobileRaw: string, password: string): Promise<{ user: AuthUser; token: string }> {
    const user = await this.users.findByMobile(normaliseMobile(mobileRaw));
    if (user?.lockedUntil && user.lockedUntil > Date.now()) throw new AuthError(429, "Too many failed attempts. Try again in a few minutes.");
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      if (user) {
        const failedAttempts = user.failedAttempts + 1;
        await this.users.update(user.id, failedAttempts >= MAX_FAILED ? { failedAttempts: 0, lockedUntil: Date.now() + LOCK_MS } : { failedAttempts });
      }
      throw new AuthError(401, "Mobile number or password is incorrect");
    }
    if (user.failedAttempts || user.lockedUntil) await this.users.update(user.id, { failedAttempts: 0, lockedUntil: undefined });
    return { user: publicUser(user), token: this.sign(user) };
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
      const id = typeof payload === "object" && typeof payload.sub === "string" ? payload.sub : undefined;
      const user = id ? await this.users.findById(id) : undefined;
      return user ? publicUser(user) : undefined;
    } catch { return undefined; }
  }

  /** Demo accounts matching the seeded cases. Only created when SEED_DEMO_DATA=true. */
  async ensureDemoUsers() {
    const demo: Array<{ id: string; name: string; role: Role; mobile: string }> = [
      { id: "user-ananya", name: "Ananya Sharma", role: "patient", mobile: "+919876543210" },
      { id: "user-vikram", name: "Vikram Sharma", role: "patient", mobile: "+919811120120" },
      { id: "staff-mehra", name: "Dr. K. Mehra", role: "staff", mobile: "+919000000001" },
      { id: "staff-iyer", name: "R. Iyer", role: "staff", mobile: "+919000000002" },
    ];
    const passwordHash = await bcrypt.hash("Demo@12345", 10);
    for (const user of demo) if (!(await this.users.findById(user.id))) await this.users.create({ ...user, passwordHash, failedAttempts: 0, createdAt: Date.now() });
  }

  /** Provision a staff account (CLI / seed script). */
  async createStaff(input: { id?: string; name: string; mobile: string; password: string }) {
    const mobile = normaliseMobile(input.mobile);
    if (input.password.length < 12) throw new AuthError(400, "Staff passwords must be at least 12 characters");
    const record: UserRecord = { id: input.id ?? `staff-${randomUUID().slice(0, 8)}`, name: input.name.trim(), role: "staff", mobile, passwordHash: await bcrypt.hash(input.password, 10), failedAttempts: 0, createdAt: Date.now() };
    if (!(await this.users.create(record))) throw new AuthError(409, "An account with this mobile number already exists");
    return publicUser(record);
  }
}
