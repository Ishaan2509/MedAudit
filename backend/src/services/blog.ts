import { randomUUID } from "node:crypto";
import { BLOG_LIMITS, cleanDoc, hasBody, isLive, safeImage, slugify, summarise, type BlogPost, type BlogSummary } from "../../../src/lib/blog.ts";
import type { BlogStore } from "../store/blog-store.js";

export class BlogError extends Error { constructor(public readonly status: number, message: string) { super(message); } }

export interface PostInput {
  title?: unknown; category?: unknown; excerpt?: unknown; image?: unknown; imageAlt?: unknown; content?: unknown;
  /** draft: hide it (also cancels a schedule). publish: go live now (or stay live). schedule: go live at publishAt. */
  action?: unknown; publishAt?: unknown;
}
const text = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** The picture's real type from its first bytes; the browser's claim is not trusted. SVG is refused (it can run script). */
function imageType(data: Buffer) {
  if (data.length > 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.length > 6 && /^GIF8[79]a/.test(data.subarray(0, 6).toString("latin1"))) return "image/gif";
  if (data.length > 12 && data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return undefined;
}

export class BlogService {
  constructor(private readonly store: BlogStore, private readonly now: () => Date = () => new Date()) {}

  // ── public: only ever live posts ──
  async listPublished(): Promise<BlogSummary[]> { return (await this.store.listLive(this.now().toISOString())).map(summarise); }
  async getPublished(slug: string): Promise<BlogPost | undefined> {
    const post = await this.store.getBySlug(slug);
    return post && isLive(post, this.now().toISOString()) ? post : undefined;
  }
  async getImage(id: string) { return this.store.getImage(id); }

  // ── admin ──
  async listAll(): Promise<BlogSummary[]> { return (await this.store.list()).map(summarise); }
  async get(id: string) {
    const post = await this.store.get(id);
    if (!post) throw new BlogError(404, "That post no longer exists");
    return post;
  }

  async write(input: PostInput, author: string, id?: string): Promise<BlogPost> {
    const existing = id ? await this.get(id) : undefined;
    const now = this.now().toISOString();
    const action = input.action === "publish" || input.action === "schedule" ? input.action : "draft";
    const title = text(input.title, BLOG_LIMITS.title);
    if (!title) throw new BlogError(400, "Give the post a title");
    const wasLive = !!existing && isLive(existing, now);
    const image = typeof input.image === "string" && input.image ? input.image : undefined;
    if (image && !safeImage(image)) throw new BlogError(400, "The featured image must be uploaded here or use an https address");
    const post: BlogPost = {
      id: existing?.id ?? `post-${randomUUID()}`,
      // A published address never changes, so links people shared keep working.
      slug: existing && (wasLive || existing.publishedBefore) ? existing.slug : slugify(title),
      title,
      category: text(input.category, BLOG_LIMITS.category),
      excerpt: text(input.excerpt, BLOG_LIMITS.excerpt),
      ...(image ? { image, imageAlt: text(input.imageAlt, BLOG_LIMITS.alt) } : {}),
      content: cleanDoc(input.content),
      status: "draft",
      publishedBefore: !!existing?.publishedBefore || wasLive || action === "publish",
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      updatedBy: author,
    };
    if (action !== "draft") {
      const missing = [!post.category && "a category", !post.excerpt && "an excerpt", !hasBody(post.content) && "article content"].filter(Boolean);
      if (missing.length) throw new BlogError(400, `Before publishing, add ${missing.join(", ")}`);
    }
    if (action === "publish") { post.status = "published"; post.publishAt = wasLive ? existing.publishAt : now; }
    if (action === "schedule") {
      const when = typeof input.publishAt === "string" ? new Date(input.publishAt) : undefined;
      if (!when || Number.isNaN(when.getTime())) throw new BlogError(400, "Choose the date and time to publish");
      if (when.toISOString() <= now) throw new BlogError(400, "The scheduled time must be in the future");
      post.status = "scheduled"; post.publishAt = when.toISOString();
    }
    const base = post.slug;
    for (let attempt = 1; attempt <= 50; attempt++) {
      if (await (existing ? this.store.save(post) : this.store.create(post))) return post;
      post.slug = `${base}-${attempt + 1}`;
    }
    throw new BlogError(409, "Too many posts share this title. Change it and try again.");
  }

  async remove(id: string) { const post = await this.get(id); await this.store.remove(id); return post; }

  async listImages() { return (await this.store.listImages()).map((image) => ({ ...image, url: `/api/v1/blog/images/${image.id}` })); }
  async removeImage(id: string) { await this.store.removeImage(id); }
  /** Titles of the posts that show a picture. */
  async references(url: string) { return (await this.store.list()).filter((post) => post.image === url || JSON.stringify(post.content).includes(url)).map((post) => `Blog: ${post.title}`); }

  async addImage(data: unknown): Promise<string> {
    if (!Buffer.isBuffer(data) || !data.length) throw new BlogError(400, "Choose an image file");
    if (data.length > BLOG_LIMITS.imageBytes) throw new BlogError(413, "Images must be 3 MB or smaller");
    const mime = imageType(data);
    if (!mime) throw new BlogError(415, "Use a PNG, JPEG, GIF or WebP image");
    const id = randomUUID();
    await this.store.putImage({ id, mime, data, createdAt: this.now().toISOString() });
    return `/api/v1/blog/images/${id}`;
  }
}
