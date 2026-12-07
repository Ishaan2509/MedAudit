import mongoose from "mongoose";
import type { Role } from "../../../src/lib/actions-meta.ts";

export interface UserPreferences { language: "English" | "Hindi"; sms: boolean; email: boolean; whatsapp: boolean }
export interface UserRecord {
  id: string; name: string; role: Role; mobile: string; passwordHash: string;
  failedAttempts: number; lockedUntil?: number; createdAt: number;
  preferences?: UserPreferences;
  /** Accounts created by SMS code have no password until the user sets one. */
  passwordSet?: boolean;
}
export interface UserStore {
  findByMobile(mobile: string): Promise<UserRecord | undefined>;
  findById(id: string): Promise<UserRecord | undefined>;
  create(user: UserRecord): Promise<boolean>;
  update(id: string, patch: Partial<UserRecord>): Promise<void>;
  list(): Promise<UserRecord[]>;
}

export class MemoryUserStore implements UserStore {
  private users = new Map<string, UserRecord>();
  async findByMobile(mobile: string) { return [...this.users.values()].find((u) => u.mobile === mobile); }
  async findById(id: string) { return this.users.get(id); }
  async create(user: UserRecord) { if (await this.findByMobile(user.mobile) || this.users.has(user.id)) return false; this.users.set(user.id, { ...user }); return true; }
  async update(id: string, patch: Partial<UserRecord>) { const u = this.users.get(id); if (u) Object.assign(u, patch); }
  async list() { return [...this.users.values()].map((u) => ({ ...u })); }
}

const userSchema = new mongoose.Schema({
  _id: String, name: String, role: String, mobile: { type: String, unique: true, index: true }, passwordHash: String,
  failedAttempts: Number, lockedUntil: Number, createdAt: Number, passwordSet: Boolean,
  preferences: { language: String, sms: Boolean, email: Boolean, whatsapp: Boolean },
}, { versionKey: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const UserModel = (mongoose.models.AppUser ?? mongoose.model("AppUser", userSchema)) as mongoose.Model<any>;

function toRecord(doc: Record<string, unknown> | null): UserRecord | undefined {
  if (!doc) return undefined;
  const { _id, ...rest } = doc;
  return { id: String(_id), ...(rest as Omit<UserRecord, "id">) };
}
export class MongoUserStore implements UserStore {
  async findByMobile(mobile: string) { return toRecord(await UserModel.findOne({ mobile }).lean()); }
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
