import mongoose from "mongoose";
import type { Role } from "../../../src/lib/actions-meta.ts";

export interface UserPreferences { language: "English" | "Hindi"; email: boolean }
export interface UserRecord {
  id: string; name: string; role: Role;
  /** Lower-case; the account's sign-in identity. */
  email: string;
  /** Absent for accounts that only sign in with Google. */
  passwordHash?: string;
  /** Google's stable account id ("sub"), set the first time the person signs in with Google. */
  googleSub?: string;
  failedAttempts: number; lockedUntil?: number; createdAt: number;
  preferences?: UserPreferences;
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
}

export class MemoryUserStore implements UserStore {
  private users = new Map<string, UserRecord>();
  async findByEmail(email: string) { return [...this.users.values()].find((u) => u.email === email); }
  async findByGoogleSub(sub: string) { return [...this.users.values()].find((u) => u.googleSub === sub); }
  async findById(id: string) { return this.users.get(id); }
  async create(user: UserRecord) { if (await this.findByEmail(user.email) || this.users.has(user.id)) return false; this.users.set(user.id, { ...user }); return true; }
  async update(id: string, patch: Partial<UserRecord>) {
    const user = this.users.get(id) as unknown as Record<string, unknown> | undefined;
    if (!user) return;
    for (const [key, value] of Object.entries(patch)) { if (value === undefined) delete user[key]; else user[key] = value; }
  }
  async list() { return [...this.users.values()].map((u) => ({ ...u })); }
}

const userSchema = new mongoose.Schema({
  _id: String, name: String, role: String, email: String, passwordHash: String, googleSub: String,
  failedAttempts: Number, lockedUntil: Number, createdAt: Number,
  preferences: { language: String, email: Boolean },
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
      await UserModel.collection.createIndex({ googleSub: 1 }, { unique: true, partialFilterExpression: { googleSub: { $type: "string" } } });
    })().catch((error: unknown) => { this.ready = undefined; throw error; });
    return this.ready;
  }
  async findByEmail(email: string) { return toRecord(await UserModel.findOne({ email }).lean()); }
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
  async list() { return (await UserModel.find({}, { passwordHash: 0 }).sort({ createdAt: -1 }).limit(1000).lean()).map((doc) => toRecord(doc as Record<string, unknown>)!).filter(Boolean); }
}
