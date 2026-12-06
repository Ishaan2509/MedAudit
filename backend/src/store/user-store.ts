import mongoose from "mongoose";
import type { Role } from "../../../src/lib/actions-meta.ts";

export interface UserRecord {
  id: string; name: string; role: Role; mobile: string; passwordHash: string;
  failedAttempts: number; lockedUntil?: number; createdAt: number;
}
export interface UserStore {
  findByMobile(mobile: string): Promise<UserRecord | undefined>;
  findById(id: string): Promise<UserRecord | undefined>;
  create(user: UserRecord): Promise<boolean>;
  update(id: string, patch: Partial<UserRecord>): Promise<void>;
}

export class MemoryUserStore implements UserStore {
  private users = new Map<string, UserRecord>();
  async findByMobile(mobile: string) { return [...this.users.values()].find((u) => u.mobile === mobile); }
  async findById(id: string) { return this.users.get(id); }
  async create(user: UserRecord) { if (await this.findByMobile(user.mobile) || this.users.has(user.id)) return false; this.users.set(user.id, { ...user }); return true; }
  async update(id: string, patch: Partial<UserRecord>) { const u = this.users.get(id); if (u) Object.assign(u, patch); }
}

const userSchema = new mongoose.Schema({
  _id: String, name: String, role: String, mobile: { type: String, unique: true, index: true }, passwordHash: String,
  failedAttempts: Number, lockedUntil: Number, createdAt: Number,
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
  async update(id: string, patch: Partial<UserRecord>) { await UserModel.updateOne({ _id: id }, { $set: patch }); }
}
