import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

/**
 * Background processing for slow document work (PRD NFR-04, NFR-05, NFR-06): reading bills, supporting records,
 * policy / claim documents and classifying uploads. Jobs are idempotent (one open job per type + case + document),
 * retried with back-off, and a stuck job is picked up again once its lock expires.
 *
 * On Vercel a request only enqueues work; the route handler then runs the queue after the response is sent
 * (`after()` in src/app/api/v1/[...path]/route.ts), and a daily cron sweeps anything left over. Elsewhere (tests,
 * the standalone API server) jobs run inline before the response, exactly as before.
 */
export type JobType = "extract-bill" | "read-supporting" | "classify-document" | "read-policy" | "dispatch-notifications" | "purge-case" | "scan-upload";
export interface Job {
  id: string; type: JobType; caseId: string; documentId?: string;
  status: "queued" | "running" | "done" | "failed";
  attempts: number; runAfter: number; lockedUntil?: number; lastError?: string;
  result?: { ok: boolean; message: string; [key: string]: unknown };
  createdAt: number; updatedAt: number;
}
export interface JobStore {
  /** Inserts unless an open (queued / running) job with the same key exists; returns the open or new job. */
  enqueue(job: Job): Promise<Job>;
  claim(now: number, lockMs: number): Promise<Job | undefined>;
  finish(id: string, patch: Partial<Job>): Promise<void>;
  list(filter?: { caseId?: string; status?: Job["status"][] }, limit?: number): Promise<Job[]>;
}

const key = (job: Pick<Job, "type" | "caseId" | "documentId">) => `${job.type}|${job.caseId}|${job.documentId ?? ""}`;
const OPEN: Job["status"][] = ["queued", "running"];

export class MemoryJobStore implements JobStore {
  private jobs: Job[] = [];
  async enqueue(job: Job) {
    const open = this.jobs.find((item) => key(item) === key(job) && OPEN.includes(item.status));
    if (open) return { ...open };
    this.jobs.push({ ...job });
    return { ...job };
  }
  async claim(now: number, lockMs: number) {
    const job = this.jobs.filter((item) => (item.status === "queued" && item.runAfter <= now) || (item.status === "running" && (item.lockedUntil ?? 0) < now)).sort((a, b) => a.runAfter - b.runAfter)[0];
    if (!job) return undefined;
    Object.assign(job, { status: "running", lockedUntil: now + lockMs, attempts: job.attempts + 1, updatedAt: now });
    return { ...job };
  }
  async finish(id: string, patch: Partial<Job>) { const job = this.jobs.find((item) => item.id === id); if (job) Object.assign(job, patch, { updatedAt: Date.now() }); }
  async list(filter: { caseId?: string; status?: Job["status"][] } = {}, limit = 100) {
    return this.jobs.filter((job) => (!filter.caseId || job.caseId === filter.caseId) && (!filter.status || filter.status.includes(job.status))).slice(-limit).reverse().map((job) => ({ ...job }));
  }
}

const schema = new mongoose.Schema({
  _id: String, key: String, type: String, caseId: String, documentId: String, status: String, attempts: Number, runAfter: Number,
  lockedUntil: Number, lastError: String, result: mongoose.Schema.Types.Mixed, createdAt: Number, updatedAt: Number,
}, { versionKey: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const JobModel = (mongoose.models.Job ?? mongoose.model("Job", schema, "jobs")) as mongoose.Model<any>;
const toJob = (doc: Record<string, unknown> | null): Job | undefined => {
  if (!doc) return undefined;
  const { _id, key: _key, ...rest } = doc;
  void _key;
  return { id: String(_id), ...(rest as Omit<Job, "id">) };
};

export class MongoJobStore implements JobStore {
  private ready?: Promise<void>;
  private init() {
    this.ready ??= (async () => {
      // At most one open job per key; finished jobs are removed after 30 days.
      await JobModel.collection.createIndex({ key: 1 }, { unique: true, partialFilterExpression: { status: { $in: OPEN } } });
      await JobModel.collection.createIndex({ status: 1, runAfter: 1 });
      await JobModel.collection.createIndex({ updatedAtDate: 1 }, { expireAfterSeconds: 30 * 24 * 3600 }).catch(() => undefined);
    })().catch((error: unknown) => { this.ready = undefined; throw error; });
    return this.ready;
  }
  async enqueue(job: Job) {
    await this.init();
    try { await JobModel.create({ _id: job.id, key: key(job), ...job }); return job; }
    catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      return toJob(await JobModel.findOne({ key: key(job), status: { $in: OPEN } }).lean()) ?? job;
    }
  }
  async claim(now: number, lockMs: number) {
    await this.init();
    const doc = await JobModel.findOneAndUpdate(
      { $or: [{ status: "queued", runAfter: { $lte: now } }, { status: "running", lockedUntil: { $lt: now } }] },
      { $set: { status: "running", lockedUntil: now + lockMs, updatedAt: now }, $inc: { attempts: 1 } },
      { sort: { runAfter: 1 }, returnDocument: "after" },
    ).lean();
    return toJob(doc as Record<string, unknown> | null);
  }
  async finish(id: string, patch: Partial<Job>) {
    const done = patch.status === "done" || patch.status === "failed";
    await JobModel.updateOne({ _id: id }, { $set: { ...patch, updatedAt: Date.now(), ...(done ? { updatedAtDate: new Date() } : {}) }, ...(patch.lockedUntil === undefined && patch.status !== "running" ? { $unset: { lockedUntil: 1 } } : {}) });
  }
  async list(filter: { caseId?: string; status?: Job["status"][] } = {}, limit = 100) {
    const query: Record<string, unknown> = {};
    if (filter.caseId) query.caseId = filter.caseId;
    if (filter.status) query.status = { $in: filter.status };
    return (await JobModel.find(query).sort({ createdAt: -1 }).limit(limit).lean()).map((doc) => toJob(doc as Record<string, unknown>)!).filter(Boolean);
  }
}

export type JobHandler = (job: Job) => Promise<{ ok: boolean; message: string; retry?: boolean; [key: string]: unknown }>;
const MAX_ATTEMPTS = 3;
const LOCK_MS = 6 * 60 * 1000;

export class JobQueue {
  private handlers = new Map<JobType, JobHandler>();
  constructor(private readonly store: JobStore, readonly mode: "inline" | "deferred") {}
  register(type: JobType, handler: JobHandler) { this.handlers.set(type, handler); }

  async enqueue(type: JobType, caseId: string, documentId?: string, delayMs = 0) {
    const now = Date.now();
    return this.store.enqueue({ id: `JOB-${randomUUID().slice(0, 12)}`, type, caseId, documentId, status: "queued", attempts: 0, runAfter: now + delayMs, createdAt: now, updatedAt: now });
  }

  /** Runs due jobs until none are left or the time budget is used. Returns what each job reported. */
  async runDue(budgetMs = 240_000): Promise<Job[]> {
    const started = Date.now();
    const ran: Job[] = [];
    while (Date.now() - started < budgetMs - 10_000) {
      const job = await this.store.claim(Date.now(), LOCK_MS);
      if (!job) break;
      const handler = this.handlers.get(job.type);
      let result: Awaited<ReturnType<JobHandler>>;
      try { result = handler ? await handler(job) : { ok: false, message: `No handler for ${job.type}` }; }
      catch (error) { result = { ok: false, retry: true, message: error instanceof Error ? error.message.slice(0, 400) : "Job failed" }; }
      const retry = !result.ok && result.retry && job.attempts < MAX_ATTEMPTS;
      const patch: Partial<Job> = retry
        ? { status: "queued", runAfter: Date.now() + 60_000 * 2 ** (job.attempts - 1), lastError: result.message, result, lockedUntil: undefined }
        : { status: result.ok ? "done" : "failed", result, lastError: result.ok ? undefined : result.message, lockedUntil: undefined };
      await this.store.finish(job.id, patch);
      ran.push({ ...job, ...patch } as Job);
    }
    return ran;
  }
  list(filter?: { caseId?: string; status?: Job["status"][] }, limit?: number) { return this.store.list(filter, limit); }
}
