import mongoose from "mongoose";
import type { Role } from "../../../src/lib/actions-meta.ts";
import type { StaffRole } from "../../../src/lib/engine/prd-types.ts";
import type { AdminRole } from "../../../src/lib/cms/schema.ts";

/** Lower-cases, and for Gmail / Googlemail removes dots and "+tags" (they all deliver to the same mailbox). */
export function emailKeyOf(raw: string) {
  const email = raw.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1) return email;
  const local = email.slice(0, at), domain = email.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") return `${local.split("+")[0].replace(/\./g, "")}@gmail.com`;
  return email;
}

/** Every role an account holds, main role first, without repeats. */
export const rolesOf = (user: Pick<UserRecord, "role" | "roles">): Role[] => [user.role, ...(user.roles ?? []).filter((role) => role !== user.role)].filter((role, index, all) => all.indexOf(role) === index);
/** True when the account holds any role that can see other people's data or manage the site. */
export const holdsPrivilegedRole = (user: Pick<UserRecord, "role" | "roles">) => rolesOf(user).some((role) => role !== "patient");

/** `language` stays unset until the person picks one on first sign-in. */
export interface UserPreferences { language?: "English" | "Hindi"; email: boolean }
export interface UserRecord {
  id: string; name: string;
  /** The account's main role. Other roles the same person holds are in `roles`; see rolesOf(). */
  role: Role;
  /** Additional roles on the same email account (the main role is not repeated here). */
  roles?: Role[];
  /** The role the person last switched to; their next sign-in starts there. */
  lastRole?: Role;
  /** Lower-case; the account's sign-in identity. */
  email: string;
  /** The address with provider aliases folded together (Gmail ignores dots and "+tags"), so one mailbox is one account. */
  emailKey?: string;
  /** False until the person opens the link we email. Accounts created before verification existed have no value and count as verified. */
  emailVerified?: boolean;
  /** When we last sent a verification / reset link, to stop people (or bots) flooding one mailbox. */
  verificationSentAt?: number; resetSentAt?: number;
  /** Absent for accounts that only sign in with Google. */
  passwordHash?: string;
  /** Google's stable account id ("sub"), set the first time the person signs in with Google. */
  googleSub?: string;
  /** Set while a Google sign-in is being handed to the mobile app; cleared when the app redeems it. */
  appSignInNonce?: string;
  failedAttempts: number; lockedUntil?: number; createdAt: number;
  preferences?: UserPreferences;
  /** Staff sub-role (PRD §5.2). Staff accounts created before roles existed act as "admin". */
  staffRole?: StaffRole;
  /** What a website admin may manage. Admin accounts made before roles existed act as "super". */
  adminRole?: AdminRole;
  /** TOTP second factor for staff: the secret is encrypted at rest; lastStep blocks code reuse. */
  mfa?: { secret: string; enabledAt?: number; lastStep?: number };
}
export interface UserStore {
  /** Prepares storage (indexes). Safe to call more than once. */
  init?(): Promise<void>;
  findByEmail(email: string): Promise<UserRecord | undefined>;
  findByGoogleSub(sub: string): Promise<UserRecord | undefined>;
  findById(id: string): Promise<UserRecord | undefined>;
  create(user: UserRecord): Promise<boolean>;
  update(id: string, patch: Partial<UserRecord>): Promise<void>;
  list(): Promise<UserRecord[]>;
  /** Permanently removes the account (account deletion, PRD privacy requirements). */
  remove(id: string): Promise<void>;
}

export class MemoryUserStore implements UserStore {
  private users = new Map<string, UserRecord>();
  async findByEmail(key: string) { return [...this.users.values()].find((u) => u.emailKey === key || u.email === key); }
  async findByGoogleSub(sub: string) { return [...this.users.values()].find((u) => u.googleSub === sub); }
  async findById(id: string) { return this.users.get(id); }
  async create(user: UserRecord) { if (await this.findByEmail(user.emailKey ?? user.email) || this.users.has(user.id)) return false; this.users.set(user.id, { ...user }); return true; }
  async update(id: string, patch: Partial<UserRecord>) {
    const user = this.users.get(id) as unknown as Record<string, unknown> | undefined;
    if (!user) return;
    for (const [key, value] of Object.entries(patch)) { if (value === undefined) delete user[key]; else user[key] = value; }
  }
  async list() { return [...this.users.values()].map((u) => ({ ...u })); }
  async remove(id: string) { this.users.delete(id); }
}

const userSchema = new mongoose.Schema({
  _id: String, name: String, role: String, roles: [String], lastRole: String, email: String, emailKey: String, emailVerified: Boolean, verificationSentAt: Number, resetSentAt: Number, passwordHash: String, googleSub: String, appSignInNonce: String,
  failedAttempts: Number, lockedUntil: Number, createdAt: Number,
  preferences: { language: String, email: Boolean },
  staffRole: String, adminRole: String, mfa: { secret: String, enabledAt: Number, lastStep: Number },
}, { versionKey: false, autoIndex: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const UserModel = (mongoose.models.AppUser ?? mongoose.model("AppUser", userSchema)) as mongoose.Model<any>;

function toRecord(doc: Record<string, unknown> | null): UserRecord | undefined {
  if (!doc) return undefined;
  const { _id, ...rest } = doc;
  return { id: String(_id), ...(rest as Omit<UserRecord, "id">) };
}
export class MongoUserStore implements UserStore {
  private ready?: Promise<void>;
  /**
   * Accounts used to be keyed by mobile number. The old unique "mobile_1" index would reject every new account that
   * has no number, so it is dropped; email and Google ids get unique indexes that apply only where the field is set.
   */
  init() {
    this.ready ??= (async () => {
      await UserModel.collection.dropIndex("mobile_1").catch(() => undefined);
      await UserModel.collection.createIndex({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: "string" } } });
      // Accounts made before aliases were folded together get their key now, so they cannot be duplicated.
      const legacy = await UserModel.find({ emailKey: { $exists: false }, email: { $type: "string" } }, { email: 1 }).lean();
      for (const doc of legacy as Array<{ _id: string; email: string }>) await UserModel.updateOne({ _id: doc._id }, { $set: { emailKey: emailKeyOf(doc.email) } });
      await UserModel.collection.createIndex({ emailKey: 1 }, { unique: true, partialFilterExpression: { emailKey: { $type: "string" } } })
        .catch((error: unknown) => console.error(`[users] could not create the unique emailKey index (two accounts may share a mailbox): ${error instanceof Error ? error.message : String(error)}`));
      await UserModel.collection.createIndex({ googleSub: 1 }, { unique: true, partialFilterExpression: { googleSub: { $type: "string" } } });
    })().catch((error: unknown) => { this.ready = undefined; throw error; });
    return this.ready;
  }
  async findByEmail(key: string) { return toRecord(await UserModel.findOne({ $or: [{ emailKey: key }, { email: key }] }).lean()); }
  async findByGoogleSub(sub: string) { return toRecord(await UserModel.findOne({ googleSub: sub }).lean()); }
  async findById(id: string) { return toRecord(await UserModel.findById(id).lean()); }
  async create(user: UserRecord) {
    const { id, ...rest } = user;
    try { await UserModel.create({ _id: id, ...rest }); return true; }
    catch (error) { if ((error as { code?: number }).code === 11000) return false; throw error; }
  }
  async update(id: string, patch: Partial<UserRecord>) {
    const set: Record<string, unknown> = {}; const unset: Record<string, 1> = {};
    for (const [key, value] of Object.entries(patch)) { if (value === undefined) unset[key] = 1; else set[key] = value; }
    await UserModel.updateOne({ _id: id }, { ...(Object.keys(set).length ? { $set: set } : {}), ...(Object.keys(unset).length ? { $unset: unset } : {}) });
  }
  async remove(id: string) { await UserModel.deleteOne({ _id: id }); }
  async list() { return (await UserModel.find({}, { passwordHash: 0, mfa: 0 }).sort({ createdAt: -1 }).limit(1000).lean()).map((doc) => toRecord(doc as Record<string, unknown>)!).filter(Boolean); }
}
