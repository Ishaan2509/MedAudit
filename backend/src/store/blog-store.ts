import mongoose from "mongoose";
import type { BlogPost } from "../../../src/lib/blog.ts";

export interface BlogImage { id: string; mime: string; data: Buffer; createdAt: string }
/** Blog posts and their pictures. Kept apart from case data: everything here is meant to be public once published. */
export interface BlogStore {
  init?(): Promise<void>;
  list(): Promise<BlogPost[]>;
  /** Posts whose publish time has passed, newest first. Drafts and future posts are never returned. */
  listLive(now: string): Promise<BlogPost[]>;
  get(id: string): Promise<BlogPost | undefined>;
  getBySlug(slug: string): Promise<BlogPost | undefined>;
  /** False when the slug is already taken. */
  create(post: BlogPost): Promise<boolean>;
  save(post: BlogPost): Promise<boolean>;
  remove(id: string): Promise<void>;
  putImage(image: BlogImage): Promise<void>;
  getImage(id: string): Promise<BlogImage | undefined>;
  /** Newest first, without the picture bytes. */
  listImages(): Promise<Array<Omit<BlogImage, "data">>>;
  removeImage(id: string): Promise<void>;
}

export class MemoryBlogStore implements BlogStore {
  private posts = new Map<string, BlogPost>();
  private images = new Map<string, BlogImage>();
  async list() { return [...this.posts.values()].map((post) => structuredClone(post)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); }
  async listLive(now: string) { return (await this.list()).filter((post) => post.status !== "draft" && !!post.publishAt && post.publishAt <= now).sort((a, b) => b.publishAt!.localeCompare(a.publishAt!)); }
  async get(id: string) { return structuredClone(this.posts.get(id)); }
  async getBySlug(slug: string) { return structuredClone([...this.posts.values()].find((post) => post.slug === slug)); }
  async create(post: BlogPost) { if (await this.getBySlug(post.slug)) return false; this.posts.set(post.id, structuredClone(post)); return true; }
  async save(post: BlogPost) { const other = await this.getBySlug(post.slug); if (other && other.id !== post.id) return false; this.posts.set(post.id, structuredClone(post)); return true; }
  async remove(id: string) { this.posts.delete(id); }
  async putImage(image: BlogImage) { this.images.set(image.id, image); }
  async getImage(id: string) { return this.images.get(id); }
  async listImages() { return [...this.images.values()].map(({ data: _, ...image }) => image).reverse(); }
  async removeImage(id: string) { this.images.delete(id); }
}

const postSchema = new mongoose.Schema({
  _id: String, slug: String, title: String, category: String, excerpt: String, image: String, imageAlt: String,
  content: mongoose.Schema.Types.Mixed, status: String, publishAt: String, publishedBefore: Boolean, createdAt: String, updatedAt: String, updatedBy: String,
}, { versionKey: false, autoIndex: false, minimize: false });
const imageSchema = new mongoose.Schema({ _id: String, mime: String, data: Buffer, createdAt: String }, { versionKey: false, autoIndex: false });
/* eslint-disable @typescript-eslint/no-explicit-any */
const PostModel = (mongoose.models.BlogPost ?? mongoose.model("BlogPost", postSchema)) as mongoose.Model<any>;
const ImageModel = (mongoose.models.BlogImage ?? mongoose.model("BlogImage", imageSchema)) as mongoose.Model<any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

const toPost = (doc: Record<string, unknown> | null): BlogPost | undefined => {
  if (!doc) return undefined;
  const { _id, ...rest } = doc;
  return { id: String(_id), ...(rest as Omit<BlogPost, "id">) };
};
const duplicate = (error: unknown) => (error as { code?: number }).code === 11000;

export class MongoBlogStore implements BlogStore {
  private ready?: Promise<unknown>;
  async init() {
    this.ready ??= Promise.all([PostModel.collection.createIndex({ slug: 1 }, { unique: true }), PostModel.collection.createIndex({ status: 1, publishAt: -1 })])
      .catch((error: unknown) => { this.ready = undefined; throw error; });
    await this.ready;
  }
  async list() { return (await PostModel.find().sort({ updatedAt: -1 }).limit(500).lean()).map((doc) => toPost(doc as Record<string, unknown>)!); }
  async listLive(now: string) { return (await PostModel.find({ status: { $in: ["published", "scheduled"] }, publishAt: { $lte: now } }).sort({ publishAt: -1 }).limit(500).lean()).map((doc) => toPost(doc as Record<string, unknown>)!); }
  async get(id: string) { return toPost(await PostModel.findById(id).lean()); }
  async getBySlug(slug: string) { return toPost(await PostModel.findOne({ slug }).lean()); }
  async create(post: BlogPost) {
    await this.init();
    const { id, ...rest } = post;
    try { await PostModel.create({ _id: id, ...rest }); return true; } catch (error) { if (duplicate(error)) return false; throw error; }
  }
  async save(post: BlogPost) {
    const { id, ...rest } = post;
    try { await PostModel.replaceOne({ _id: id }, rest); return true; } catch (error) { if (duplicate(error)) return false; throw error; }
  }
  async remove(id: string) { await PostModel.deleteOne({ _id: id }); }
  async putImage(image: BlogImage) { const { id, ...rest } = image; await ImageModel.create({ _id: id, ...rest }); }
  async getImage(id: string) {
    const doc = await ImageModel.findById(id);
    return doc ? { id, mime: doc.get("mime") as string, data: Buffer.from(doc.get("data") as Buffer), createdAt: doc.get("createdAt") as string } : undefined;
  }
  async listImages() { return (await ImageModel.find({}, { data: 0 }).sort({ createdAt: -1 }).limit(500).lean() as Array<{ _id: string; mime: string; createdAt: string }>).map(({ _id, mime, createdAt }) => ({ id: String(_id), mime, createdAt })); }
  async removeImage(id: string) { await ImageModel.deleteOne({ _id: id }); }
}
