import { createHash, randomUUID } from "node:crypto";
import { COLLECTIONS, RESUME_MAX_BYTES, SUBMISSION_STATUSES, collectionDef, type CmsItem, type CollectionDef, type Submission, type SubmissionKind } from "../../../src/lib/cms/collections.ts";
import { pageContent, pageDef, type PageDef, type PageKey } from "../../../src/lib/cms/pages.ts";
import { cleanContent, defaultsOf, type Content, type Field } from "../../../src/lib/cms/schema.ts";
import type { CmsStore } from "../store/cms-store.js";
import type { FileStore } from "../store/state-store.js";
import type { Scanner } from "./upload-scan.js";

export class CmsError extends Error { constructor(public readonly status: number, message: string) { super(message); } }

/** Public forms: how many one visitor, and everyone together, may send in an hour. */
const PER_SENDER = 5;
const PER_HOUR = 200;

const enquiryFields: Field[] = [
  { name: "name", label: "Your name", type: "text", required: true, max: 100 },
  { name: "email", label: "Email", type: "email", required: true },
  { name: "phone", label: "Phone", type: "text", max: 30 },
  { name: "topic", label: "Topic", type: "text", max: 80 },
  { name: "message", label: "Message", type: "textarea", required: true, max: 4000 },
  { name: "consent", label: "Your consent", type: "boolean", required: true },
];
const applicationFields: Field[] = [
  { name: "name", label: "Your name", type: "text", required: true, max: 100 },
  { name: "email", label: "Email", type: "email", required: true },
  { name: "phone", label: "Phone", type: "text", required: true, max: 30 },
  { name: "profile", label: "LinkedIn or portfolio", type: "link" },
  { name: "cover", label: "Why you are a good fit", type: "textarea", max: 4000 },
  { name: "consent", label: "Your consent", type: "boolean", required: true },
];

const today = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);

export class CmsService {
  private seeding = new Map<string, Promise<void>>();
  constructor(private readonly store: CmsStore, private readonly files: FileStore, private readonly scan: Scanner, private readonly now: () => Date = () => new Date()) {}

  private page(key: string): PageDef {
    const def = pageDef(key);
    if (!def) throw new CmsError(404, "No such page");
    return def;
  }
  private collection(key: string): CollectionDef {
    const def = collectionDef(key);
    if (!def) throw new CmsError(404, "No such section");
    return def;
  }

  // ── pages ──
  async getPage(key: string) {
    this.page(key);
    const stored = await this.store.getPage(key);
    return { key, data: pageContent(key as PageKey, stored?.data), updatedAt: stored?.updatedAt, updatedBy: stored?.updatedBy };
  }
  /** `seen` is the time of the version being edited, so one admin cannot silently overwrite another's change. */
  async savePage(key: string, input: unknown, seen: unknown, author: string) {
    const def = this.page(key);
    const existing = await this.store.getPage(key);
    if (existing && existing.updatedAt !== seen) throw new CmsError(409, `${existing.updatedBy} changed this page while you were editing. Reload to see their version.`);
    const { data, errors } = cleanContent(def.fields, input);
    if (errors.length) throw new CmsError(400, errors.join(". "));
    const page = { key, data, updatedAt: this.now().toISOString(), updatedBy: author };
    await this.store.savePage(page);
    return page;
  }
  /** Back to the built-in text. */
  async resetPage(key: string) { this.page(key); await this.store.removePage(key); return this.getPage(key); }

  // ── lists ──
  private async ensureSeeded(def: CollectionDef) {
    if (!def.defaults?.length) return;
    let running = this.seeding.get(def.key);
    if (!running) {
      running = (async () => {
        if (await this.store.isSeeded(def.key)) return;
        const now = this.now().toISOString();
        // Fixed ids, so two servers starting together write the same entries rather than duplicates.
        for (const [index, entry] of def.defaults!.entries()) {
          await this.store.putItem({ id: `${def.key}-default-${index + 1}`, collection: def.key, order: index + 1, published: true, data: { ...defaultsOf(def.fields), ...entry }, updatedAt: now, updatedBy: "Daavios" });
        }
        await this.store.markSeeded(def.key);
      })().finally(() => this.seeding.delete(def.key));
      this.seeding.set(def.key, running);
    }
    await running;
  }
  async listItems(key: string) {
    const def = this.collection(key);
    await this.ensureSeeded(def);
    return this.store.listItems(def.key);
  }
  /** What visitors may see: published entries only, and openings only until their closing date. */
  async listPublished(key: string) {
    const items = (await this.listItems(key)).filter((item) => item.published);
    return key === "jobs" ? items.filter((item) => !item.data.closingDate || item.data.closingDate >= today(this.now())) : items;
  }
  private async item(key: string, id: string) {
    const item = await this.store.getItem(id);
    if (!item || item.collection !== key) throw new CmsError(404, "That entry no longer exists");
    return item;
  }
  async saveItem(key: string, input: { data?: unknown; published?: unknown; seen?: unknown }, author: string, id?: string): Promise<CmsItem> {
    const def = this.collection(key);
    await this.ensureSeeded(def);
    const existing = id ? await this.item(key, id) : undefined;
    if (existing && existing.updatedAt !== input.seen) throw new CmsError(409, `${existing.updatedBy} changed this entry while you were editing. Reload to see their version.`);
    const published = input.published === true;
    const { data, errors } = cleanContent(def.fields, input.data);
    // A draft may be incomplete; only its title is needed to find it again.
    const problems = published ? errors : errors.filter((error) => !error.endsWith("is required"));
    const titleProblem = `${def.fields.find((field) => field.name === def.titleField)!.label} is required`;
    if (!data[def.titleField] && !problems.includes(titleProblem)) problems.push(titleProblem);
    if (problems.length) throw new CmsError(400, `${published ? "Before publishing: " : ""}${problems.join(". ")}`);
    const item: CmsItem = {
      id: existing?.id ?? `${def.key}-${randomUUID()}`, collection: def.key,
      order: existing?.order ?? Math.max(0, ...(await this.store.listItems(def.key)).map((entry) => entry.order)) + 1,
      published, data, updatedAt: this.now().toISOString(), updatedBy: author,
    };
    await this.store.putItem(item);
    return item;
  }
  async moveItem(key: string, id: string, direction: "up" | "down") {
    const items = await this.listItems(key);
    const from = items.findIndex((item) => item.id === id);
    if (from < 0) throw new CmsError(404, "That entry no longer exists");
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= items.length) return;
    [items[from], items[to]] = [items[to], items[from]];
    for (const [index, item] of items.entries()) if (item.order !== index + 1) await this.store.putItem({ ...item, order: index + 1 });
  }
  async removeItem(key: string, id: string) { const item = await this.item(key, id); await this.store.removeItem(id); return item; }

  /** True when any page or entry points at this address (used before deleting a picture). */
  async references(url: string) {
    const [pages, items] = await Promise.all([this.store.listPages(), this.store.listItems()]);
    return [
      ...pages.filter((page) => JSON.stringify(page.data).includes(url)).map((page) => pageDef(page.key)?.title ?? page.key),
      ...items.filter((item) => JSON.stringify(item.data).includes(url)).map((item) => `${COLLECTIONS.find((def) => def.key === item.collection)?.title}: ${item.data.name ?? item.data.title ?? item.data.question}`),
    ];
  }

  // ── public forms ──
  private async accept(kind: SubmissionKind, sender: string) {
    const since = new Date(this.now().getTime() - 60 * 60 * 1000).toISOString();
    const senderHash = createHash("sha256").update(sender).digest("hex").slice(0, 32);
    if (await this.store.countSince(kind, since, senderHash) >= PER_SENDER || await this.store.countSince(kind, since) >= PER_HOUR) throw new CmsError(429, "Too many messages just now. Please try again in an hour.");
    return senderHash;
  }
  private checked(fields: Field[], input: unknown) {
    const { data, errors } = cleanContent(fields, input);
    if (errors.length) throw new CmsError(400, errors.join(". "));
    return data;
  }
  private submission(kind: SubmissionKind, data: Content): Submission {
    return { id: `${kind}-${randomUUID()}`, kind, createdAt: this.now().toISOString(), status: "new", data };
  }
  async enquire(input: unknown, sender: string) {
    // A field people never see: anything in it was filled by a bot, which is told all went well.
    if ((input as Content)?.website) return;
    const data = this.checked(enquiryFields, input);
    const hash = await this.accept("enquiry", sender);
    await this.store.addSubmission(this.submission("enquiry", data), hash);
  }
  async apply(input: unknown, sender: string) {
    const body = (input ?? {}) as Content;
    if (body.website) return;
    const data = this.checked(applicationFields, body);
    const job = (await this.listPublished("jobs")).find((item) => item.id === body.jobId);
    if (!job) throw new CmsError(404, "This opening is no longer accepting applications");
    const resume = typeof body.resume?.data === "string" ? Buffer.from(body.resume.data, "base64") : Buffer.alloc(0);
    if (!resume.length) throw new CmsError(400, "Attach your CV as a PDF");
    if (resume.length > RESUME_MAX_BYTES) throw new CmsError(413, "Your CV must be 3 MB or smaller");
    if (resume.subarray(0, 5).toString("latin1") !== "%PDF-") throw new CmsError(415, "Your CV must be a PDF file");
    const scan = await this.scan(resume, "application/pdf");
    if (!scan.ok) throw new CmsError(scan.retry ? 503 : 422, scan.retry ? "We could not check the file just now. Please try again." : `That file was not accepted: it ${scan.detail}`);
    const hash = await this.accept("application", sender);
    const name = (typeof body.resume.name === "string" ? body.resume.name : "cv.pdf").replace(/[^\p{L}\p{N} ._-]+/gu, "_").slice(-120) || "cv.pdf";
    const entry = this.submission("application", { ...data, jobId: job.id, jobTitle: job.data.title });
    entry.resume = { fileId: `resume-${randomUUID()}`, name, sizeBytes: resume.length };
    await this.files.put({ id: entry.resume.fileId, caseId: "careers", ownerId: "public", name, mimeType: "application/pdf", sizeBytes: resume.length, data: resume });
    await this.store.addSubmission(entry, hash);
  }

  // ── inbox ──
  listSubmissions(kind: SubmissionKind) { return this.store.listSubmissions(kind); }
  private async found(kind: SubmissionKind, id: string) {
    const entry = await this.store.getSubmission(id);
    if (!entry || entry.kind !== kind) throw new CmsError(404, "That message no longer exists");
    return entry;
  }
  async updateSubmission(kind: SubmissionKind, id: string, input: { status?: unknown; note?: unknown }, author: string) {
    const entry = await this.found(kind, id);
    if (typeof input.status === "string") {
      if (!SUBMISSION_STATUSES[kind].includes(input.status)) throw new CmsError(400, "Choose a status");
      entry.status = input.status;
    }
    if (typeof input.note === "string") entry.note = input.note.trim().slice(0, 2000);
    entry.updatedBy = author;
    entry.updatedAt = this.now().toISOString();
    await this.store.saveSubmission(entry);
    return entry;
  }
  async resumeOf(id: string) {
    const entry = await this.found("application", id);
    const file = entry.resume && await this.files.get(entry.resume.fileId);
    if (!file) throw new CmsError(404, "No CV is stored for this application");
    return file;
  }
  async removeSubmission(kind: SubmissionKind, id: string) {
    const entry = await this.found(kind, id);
    if (entry.resume) await this.files.remove(entry.resume.fileId);
    await this.store.removeSubmission(id);
    return entry;
  }
}
