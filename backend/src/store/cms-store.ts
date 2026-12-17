import mongoose from "mongoose";
import type { CmsItem, CollectionKey, Submission, SubmissionKind } from "../../../src/lib/cms/collections.ts";
import type { Content } from "../../../src/lib/cms/schema.ts";

export interface CmsPage { key: string; data: Content; updatedAt: string; updatedBy: string }
/** Website content and what visitors send through the public forms. Kept apart from case data. */
export interface CmsStore {
  getPage(key: string): Promise<CmsPage | undefined>;
  savePage(page: CmsPage): Promise<void>;
  removePage(key: string): Promise<void>;
  listPages(): Promise<CmsPage[]>;
  /** Items in display order. */
  listItems(collection?: CollectionKey): Promise<CmsItem[]>;
  getItem(id: string): Promise<CmsItem | undefined>;
  putItem(item: CmsItem): Promise<void>;
  removeItem(id: string): Promise<void>;
  isSeeded(collection: CollectionKey): Promise<boolean>;
  markSeeded(collection: CollectionKey): Promise<void>;
  /** Newest first. */
  listSubmissions(kind: SubmissionKind): Promise<Submission[]>;
  getSubmission(id: string): Promise<Submission | undefined>;
  addSubmission(submission: Submission, senderHash: string): Promise<void>;
  saveSubmission(submission: Submission): Promise<void>;
  removeSubmission(id: string): Promise<void>;
  /** How many were received since a time, from one sender or (without one) from everybody. */
  countSince(kind: SubmissionKind, since: string, senderHash?: string): Promise<number>;
}

const byOrder = (a: CmsItem, b: CmsItem) => a.order - b.order || a.id.localeCompare(b.id);

export class MemoryCmsStore implements CmsStore {
  private pages = new Map<string, CmsPage>();
  private items = new Map<string, CmsItem>();
  private seeded = new Set<string>();
  private submissions = new Map<string, Submission & { senderHash: string }>();
  async getPage(key: string) { return structuredClone(this.pages.get(key)); }
  async savePage(page: CmsPage) { this.pages.set(page.key, structuredClone(page)); }
  async removePage(key: string) { this.pages.delete(key); }
  async listPages() { return structuredClone([...this.pages.values()]); }
  async listItems(collection?: CollectionKey) { return structuredClone([...this.items.values()].filter((item) => !collection || item.collection === collection)).sort(byOrder); }
  async getItem(id: string) { return structuredClone(this.items.get(id)); }
  async putItem(item: CmsItem) { this.items.set(item.id, structuredClone(item)); }
  async removeItem(id: string) { this.items.delete(id); }
  async isSeeded(collection: CollectionKey) { return this.seeded.has(collection); }
  async markSeeded(collection: CollectionKey) { this.seeded.add(collection); }
  private plain({ senderHash: _, ...submission }: Submission & { senderHash: string }): Submission { return structuredClone(submission); }
  async listSubmissions(kind: SubmissionKind) { return [...this.submissions.values()].filter((entry) => entry.kind === kind).map((entry) => this.plain(entry)).reverse(); }
  async getSubmission(id: string) { const found = this.submissions.get(id); return found && this.plain(found); }
  async addSubmission(submission: Submission, senderHash: string) { this.submissions.set(submission.id, { ...structuredClone(submission), senderHash }); }
  async saveSubmission(submission: Submission) { this.submissions.set(submission.id, { ...structuredClone(submission), senderHash: this.submissions.get(submission.id)?.senderHash ?? "" }); }
  async removeSubmission(id: string) { this.submissions.delete(id); }
  async countSince(kind: SubmissionKind, since: string, senderHash?: string) { return [...this.submissions.values()].filter((entry) => entry.kind === kind && entry.createdAt >= since && (!senderHash || entry.senderHash === senderHash)).length; }
}

const options = { versionKey: false, minimize: false } as const;
const pageSchema = new mongoose.Schema({ _id: String, data: mongoose.Schema.Types.Mixed, updatedAt: String, updatedBy: String }, options);
// "collection" is a reserved name in Mongoose, so the field is stored as "list".
const itemSchema = new mongoose.Schema({ _id: String, list: { type: String, index: true }, order: Number, published: Boolean, data: mongoose.Schema.Types.Mixed, updatedAt: String, updatedBy: String }, options);
const submissionSchema = new mongoose.Schema({ _id: String, kind: String, createdAt: String, status: String, data: mongoose.Schema.Types.Mixed, note: String, resume: mongoose.Schema.Types.Mixed, updatedBy: String, updatedAt: String, senderHash: String }, options);
submissionSchema.index({ kind: 1, createdAt: -1 });
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyModel = mongoose.Model<any>;
const PageModel = (mongoose.models.CmsPage ?? mongoose.model("CmsPage", pageSchema)) as AnyModel;
const ItemModel = (mongoose.models.CmsItem ?? mongoose.model("CmsItem", itemSchema)) as AnyModel;
const SubmissionModel = (mongoose.models.CmsSubmission ?? mongoose.model("CmsSubmission", submissionSchema)) as AnyModel;

const toPage = ({ _id, data, updatedAt, updatedBy }: any): CmsPage => ({ key: String(_id), data: data ?? {}, updatedAt, updatedBy });
const toItem = ({ _id, list, order, published, data, updatedAt, updatedBy }: any): CmsItem => ({ id: String(_id), collection: list, order, published, data: data ?? {}, updatedAt, updatedBy });
const toSubmission = ({ _id, senderHash: _, ...rest }: any): Submission => ({ id: String(_id), ...rest });
/* eslint-enable @typescript-eslint/no-explicit-any */

export class MongoCmsStore implements CmsStore {
  async getPage(key: string) { const doc = await PageModel.findById(key).lean(); return doc ? toPage(doc) : undefined; }
  async savePage({ key, ...rest }: CmsPage) { await PageModel.replaceOne({ _id: key }, rest, { upsert: true }); }
  async removePage(key: string) { await PageModel.deleteOne({ _id: key }); }
  // Records beginning "seeded:" only remember that a list's starting entries were created.
  async listPages() { return (await PageModel.find({ _id: { $not: /^seeded:/ } }).lean()).map(toPage); }
  async listItems(collection?: CollectionKey) { return (await ItemModel.find(collection ? { list: collection } : {}).limit(2000).lean()).map(toItem).sort(byOrder); }
  async getItem(id: string) { const doc = await ItemModel.findById(id).lean(); return doc ? toItem(doc) : undefined; }
  async putItem({ id, collection, ...rest }: CmsItem) { await ItemModel.replaceOne({ _id: id }, { list: collection, ...rest }, { upsert: true }); }
  async removeItem(id: string) { await ItemModel.deleteOne({ _id: id }); }
  async isSeeded(collection: CollectionKey) { return !!(await PageModel.exists({ _id: `seeded:${collection}` })); }
  async markSeeded(collection: CollectionKey) { await PageModel.updateOne({ _id: `seeded:${collection}` }, { updatedAt: new Date().toISOString() }, { upsert: true }); }
  async listSubmissions(kind: SubmissionKind) { return (await SubmissionModel.find({ kind }).sort({ createdAt: -1 }).limit(1000).lean()).map(toSubmission); }
  async getSubmission(id: string) { const doc = await SubmissionModel.findById(id).lean(); return doc ? toSubmission(doc) : undefined; }
  async addSubmission({ id, ...rest }: Submission, senderHash: string) { await SubmissionModel.create({ _id: id, ...rest, senderHash }); }
  async saveSubmission({ id, ...rest }: Submission) { await SubmissionModel.updateOne({ _id: id }, { $set: rest }); }
  async removeSubmission(id: string) { await SubmissionModel.deleteOne({ _id: id }); }
  async countSince(kind: SubmissionKind, since: string, senderHash?: string) { return SubmissionModel.countDocuments({ kind, createdAt: { $gte: since }, ...(senderHash ? { senderHash } : {}) }); }
}
