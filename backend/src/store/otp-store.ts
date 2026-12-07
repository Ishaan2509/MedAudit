import mongoose from "mongoose";

/** One pending one-time code per mobile number and purpose. Only a keyed hash of the code is stored. */
export type OtpPurpose = "login" | "register" | "reset" | "mfa";
export interface OtpRecord {
  key: string; // `${purpose}:${mobile}`
  codeHash: string;
  expiresAt: number;
  attempts: number;
  /** Send times in the last hour, for rate limiting. */
  sends: number[];
}
export interface OtpStore {
  get(key: string): Promise<OtpRecord | undefined>;
  put(record: OtpRecord): Promise<void>;
  delete(key: string): Promise<void>;
}

export class MemoryOtpStore implements OtpStore {
  private items = new Map<string, OtpRecord>();
  async get(key: string) { const item = this.items.get(key); return item ? { ...item, sends: [...item.sends] } : undefined; }
  async put(record: OtpRecord) { this.items.set(record.key, { ...record, sends: [...record.sends] }); }
  async delete(key: string) { this.items.delete(key); }
}

const otpSchema = new mongoose.Schema({ _id: String, codeHash: String, expiresAt: Number, attempts: Number, sends: [Number] }, { versionKey: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const OtpModel = (mongoose.models.OtpCode ?? mongoose.model("OtpCode", otpSchema)) as mongoose.Model<any>;

export class MongoOtpStore implements OtpStore {
  async get(key: string) {
    const doc = await OtpModel.findById(key).lean<{ _id: string; codeHash: string; expiresAt: number; attempts: number; sends: number[] }>();
    return doc ? { key: doc._id, codeHash: doc.codeHash, expiresAt: doc.expiresAt, attempts: doc.attempts, sends: doc.sends ?? [] } : undefined;
  }
  async put(record: OtpRecord) {
    await OtpModel.updateOne({ _id: record.key }, { $set: { codeHash: record.codeHash, expiresAt: record.expiresAt, attempts: record.attempts, sends: record.sends } }, { upsert: true });
  }
  async delete(key: string) { await OtpModel.deleteOne({ _id: key }); }
}
