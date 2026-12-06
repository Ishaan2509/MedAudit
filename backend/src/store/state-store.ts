import mongoose from "mongoose";
import type { StoreSnapshot } from "../../../src/lib/engine/store-core.ts";

/**
 * Persistence for the workflow snapshot. One document holds the case metadata (small); uploaded files live in the
 * FileStore. Writes are compare-and-set on `rev`, so two serverless instances can never silently overwrite each other.
 */
export interface LoadedState { snapshot: StoreSnapshot; rev: number }
export interface StateStore {
  load(): Promise<LoadedState | undefined>;
  /** Returns false when `expectedRev` is stale (someone else wrote first). Pass undefined to create. */
  save(snapshot: StoreSnapshot, expectedRev: number | undefined): Promise<boolean>;
  clear?(): Promise<void>;
}

export interface StoredFile { id: string; caseId?: string; name: string; mimeType: string; sizeBytes: number; data: Buffer; ownerId: string }
export interface FileStore {
  put(file: StoredFile): Promise<void>;
  get(id: string): Promise<StoredFile | undefined>;
  has(id: string): Promise<boolean>;
}

export class MemoryStateStore implements StateStore {
  private state?: LoadedState;
  async load() { return this.state ? { snapshot: structuredClone(this.state.snapshot), rev: this.state.rev } : undefined; }
  async save(snapshot: StoreSnapshot, expectedRev: number | undefined) {
    if ((this.state?.rev) !== expectedRev) return false;
    this.state = { snapshot: structuredClone(snapshot), rev: (expectedRev ?? 0) + 1 };
    return true;
  }
  async clear() { this.state = undefined; }
}

export class MemoryFileStore implements FileStore {
  private files = new Map<string, StoredFile>();
  async put(file: StoredFile) { this.files.set(file.id, file); }
  async get(id: string) { return this.files.get(id); }
  async has(id: string) { return this.files.has(id); }
}

const stateSchema = new mongoose.Schema({ _id: String, rev: { type: Number, required: true }, data: { type: mongoose.Schema.Types.Mixed, required: true } }, { minimize: false, versionKey: false });
const fileSchema = new mongoose.Schema({
  _id: String, caseId: String, ownerId: String, name: String, mimeType: String, sizeBytes: Number, data: Buffer,
}, { versionKey: false, timestamps: true });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyModel = mongoose.Model<any>;
const StateModel = (mongoose.models.AppState ?? mongoose.model("AppState", stateSchema)) as AnyModel;
const FileModel = (mongoose.models.StoredFile ?? mongoose.model("StoredFile", fileSchema)) as AnyModel;
const KEY = "main";

export class MongoStateStore implements StateStore {
  async load() {
    const doc = await StateModel.findById(KEY).lean<{ rev: number; data: StoreSnapshot }>();
    return doc ? { snapshot: doc.data, rev: doc.rev } : undefined;
  }
  async save(snapshot: StoreSnapshot, expectedRev: number | undefined) {
    if (expectedRev === undefined) {
      try { await StateModel.create({ _id: KEY, rev: 1, data: snapshot }); return true; }
      catch (error) { if ((error as { code?: number }).code === 11000) return false; throw error; }
    }
    const result = await StateModel.updateOne({ _id: KEY, rev: expectedRev }, { $set: { data: snapshot, rev: expectedRev + 1 } });
    return result.modifiedCount === 1;
  }
  async clear() { await StateModel.deleteOne({ _id: KEY }); }
}

export class MongoFileStore implements FileStore {
  async put(file: StoredFile) {
    await FileModel.updateOne({ _id: file.id }, { $set: { caseId: file.caseId, ownerId: file.ownerId, name: file.name, mimeType: file.mimeType, sizeBytes: file.sizeBytes, data: file.data } }, { upsert: true });
  }
  async get(id: string) {
    const doc = await FileModel.findById(id).lean<{ _id: string; caseId?: string; ownerId: string; name: string; mimeType: string; sizeBytes: number; data: { buffer?: Uint8Array } | Buffer }>();
    if (!doc) return undefined;
    const raw = doc.data as unknown as { buffer?: Uint8Array } & Uint8Array;
    return { id: doc._id, caseId: doc.caseId, ownerId: doc.ownerId, name: doc.name, mimeType: doc.mimeType, sizeBytes: doc.sizeBytes, data: Buffer.from(raw.buffer ?? raw) };
  }
  async has(id: string) { return (await FileModel.exists({ _id: id })) !== null; }
}
