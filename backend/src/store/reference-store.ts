import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { createMemoryReference, setReferenceProvider, type MemoryReference, type ReferenceEntry } from "../../../src/lib/engine/reference-lookup.ts";
import type { ReferenceDataset } from "../../../src/lib/engine/prd-types.ts";

/**
 * Reference entries (NPPA, CGHS, PM-JAY, state schemes, hospital tariffs) live in their own collection, one document
 * per dataset, so the workflow snapshot that is read and written on every request stays small.
 */
export interface ReferenceStore {
  put(datasetId: string, entries: ReferenceEntry[], checksum: string): Promise<void>;
  get(datasetId: string): Promise<ReferenceEntry[] | undefined>;
  has(datasetId: string): Promise<boolean>;
}

export class MemoryReferenceStore implements ReferenceStore {
  private data = new Map<string, ReferenceEntry[]>();
  async put(datasetId: string, entries: ReferenceEntry[]) { this.data.set(datasetId, structuredClone(entries)); }
  async get(datasetId: string) { const found = this.data.get(datasetId); return found && structuredClone(found); }
  async has(datasetId: string) { return this.data.has(datasetId); }
}

const schema = new mongoose.Schema({ _id: String, entries: { type: mongoose.Schema.Types.Mixed, required: true }, checksum: String, count: Number }, { versionKey: false, timestamps: true, minimize: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Model = (mongoose.models.ReferenceEntries ?? mongoose.model("ReferenceEntries", schema, "reference_entries")) as mongoose.Model<any>;

export class MongoReferenceStore implements ReferenceStore {
  async put(datasetId: string, entries: ReferenceEntry[], checksum: string) {
    await Model.updateOne({ _id: datasetId }, { $set: { entries, checksum, count: entries.length } }, { upsert: true });
  }
  async get(datasetId: string) {
    const doc = await Model.findById(datasetId).lean<{ entries: ReferenceEntry[] }>();
    return doc?.entries;
  }
  async has(datasetId: string) { return (await Model.exists({ _id: datasetId })) !== null; }
}

export function checksumOf(entries: ReferenceEntry[]) {
  return createHash("sha256").update(JSON.stringify(entries.map((entry) => [entry.key, entry.rate, entry.rates ?? null, entry.unit]))).digest("hex");
}

/**
 * In-memory copy of the entries the engine reads synchronously during an audit run. `sync` reloads only datasets whose
 * revision changed, so a warm serverless instance does no extra database work.
 */
export class ReferenceCache {
  readonly lookup: MemoryReference = createMemoryReference();
  private loaded = new Map<string, number>();
  constructor(private readonly store: ReferenceStore) { setReferenceProvider(this.lookup); }

  async sync(datasets: ReferenceDataset[]) {
    const wanted = datasets.filter((dataset) => dataset.status !== "retired");
    for (const dataset of wanted) {
      if (this.loaded.get(dataset.id) === dataset.entriesRevision) continue;
      const entries = await this.store.get(dataset.id);
      this.lookup.replace(dataset.id, entries ?? []);
      this.loaded.set(dataset.id, dataset.entriesRevision);
    }
    for (const id of [...this.loaded.keys()]) if (!wanted.some((dataset) => dataset.id === id)) { this.lookup.remove(id); this.loaded.delete(id); }
  }
}
