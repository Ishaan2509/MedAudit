import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { EngineRunner } from "./services/engine-runner.js";
import { AuthService } from "./services/auth.js";
import { ResendMailer, type Mailer } from "./services/mailer.js";
import { configureAlerts } from "./services/alerts.js";
import { EncryptedFileStore, MemoryFileStore, MemoryStateStore, MongoFileStore, MongoStateStore, type FileStore, type StateStore } from "./store/state-store.js";
import { GoogleOAuthClient, type GoogleClient } from "./services/google.js";
import { GeminiBillExtractor, GeminiSupportingReader, type BillExtractor, type SupportingReader } from "./services/extraction.js";
import { GeminiTranslator, type Translator } from "./services/translation.js";
import { MemoryUserStore, MongoUserStore, type UserStore } from "./store/user-store.js";
import { MemoryReferenceStore, MongoReferenceStore, ReferenceCache, checksumOf, type ReferenceStore } from "./store/reference-store.js";
import { JobQueue, MemoryJobStore, MongoJobStore } from "./services/jobs.js";
import { GeminiDocumentClassifier, GeminiPolicyReader, type DocumentClassifier, type PolicyReader } from "./services/document-ai.js";
import { registerJobHandlers } from "./services/document-jobs.js";
import { RazorpayClient, type PaymentProvider } from "./services/razorpay.js";
import { MemoryDeliveryLog, MongoDeliveryLog, dispatchNotifications, type DeliveryLog } from "./services/notifier.js";
import { DEMO_REFERENCE_DATASETS, DEMO_REFERENCE_ENTRIES } from "../../src/lib/engine/reference-demo.ts";

import { MemoryBlogStore, MongoBlogStore } from "./store/blog-store.js";
import { BlogService } from "./services/blog.js";
import { MemoryCmsStore, MongoCmsStore } from "./store/cms-store.js";
import { CmsService } from "./services/cms.js";
import { scanUpload } from "./services/upload-scan.js";

/** Actions that read reference entries through the engine's synchronous lookup. */
const REFERENCE_ACTIONS = new Set(["runCaseAudit", "setLineReferenceMatch"]);

export interface Services { cms: CmsService; blog: BlogService; payments?: PaymentProvider; expertReviewFee: number; deliveries: DeliveryLog; jobs: JobQueue; classifier?: DocumentClassifier; policyReader?: PolicyReader; references: ReferenceStore; referenceCache: ReferenceCache; runner: EngineRunner; auth: AuthService; files: FileStore; state: StateStore; users: UserStore; google?: GoogleClient; mailer?: Mailer; extractor?: BillExtractor; reader?: SupportingReader; translator?: Translator; extractionMode: "demo" | "ai" | "manual" }

export interface BuildOptions {
  store?: "memory" | "mongo"; seedDemoData?: boolean; maxUploadBytes?: number;
  /** Tests inject fakes; production builds them from the environment. */
  google?: GoogleClient | null; mailer?: Mailer | null; extractor?: BillExtractor | null; reader?: SupportingReader | null; translator?: Translator | null; extractionMode?: "demo" | "ai" | "manual"; fileKey?: Buffer | null;
  classifier?: DocumentClassifier | null; policyReader?: PolicyReader | null; jobsMode?: "inline" | "deferred";
  payments?: PaymentProvider | null; expertReviewFee?: number;
}

export function buildServices(options: BuildOptions = {}): Services {
  const kind = options.store ?? env.STORE;
  const state: StateStore = kind === "memory" ? new MemoryStateStore() : new MongoStateStore();
  const baseFiles: FileStore = kind === "memory" ? new MemoryFileStore() : new MongoFileStore();
  const fileKey = options.fileKey === undefined ? env.fileEncryptionKey : options.fileKey ?? undefined;
  const files: FileStore = fileKey ? new EncryptedFileStore(baseFiles, fileKey) : baseFiles;
  const users: UserStore = kind === "memory" ? new MemoryUserStore() : new MongoUserStore();
  const extractionMode = options.extractionMode ?? env.EXTRACTION_MODE;
  const extractor = options.extractor === undefined ? (extractionMode === "ai" ? new GeminiBillExtractor() : undefined) : options.extractor ?? undefined;
  const runner = new EngineRunner(state, { maxUploadBytes: options.maxUploadBytes ?? env.maxUploadBytes, seedDemoData: options.seedDemoData ?? env.seedDemoData, demoExtraction: extractionMode === "demo" });
  const google = options.google === undefined ? (env.googleEnabled ? new GoogleOAuthClient(env.GOOGLE_CLIENT_ID!, env.GOOGLE_CLIENT_SECRET!) : undefined) : options.google ?? undefined;
  const mailer = options.mailer === undefined ? (env.emailEnabled ? new ResendMailer(env.RESEND_API_KEY!, env.EMAIL_FROM!) : undefined) : options.mailer ?? undefined;
  configureAlerts({ mailer, to: env.alertEmails });
  const reader = options.reader === undefined ? (extractionMode === "ai" ? new GeminiSupportingReader() : undefined) : options.reader ?? undefined;
  const translator = options.translator === undefined ? (env.GEMINI_API_KEY && env.GEMINI_MODEL ? new GeminiTranslator() : undefined) : options.translator ?? undefined;
  const references: ReferenceStore = kind === "memory" ? new MemoryReferenceStore() : new MongoReferenceStore();
  const referenceCache = new ReferenceCache(references);
  runner.setPrepareHook(async (action, snapshot) => { if (REFERENCE_ACTIONS.has(action)) await referenceCache.sync(snapshot.referenceDatasets ?? []); });
  const jobs = new JobQueue(kind === "memory" ? new MemoryJobStore() : new MongoJobStore(), options.jobsMode ?? env.jobsMode);
  const classifier = options.classifier === undefined ? (extractionMode === "ai" ? new GeminiDocumentClassifier() : undefined) : options.classifier ?? undefined;
  const policyReader = options.policyReader === undefined ? (extractionMode === "ai" ? new GeminiPolicyReader() : undefined) : options.policyReader ?? undefined;
  const deliveries = kind === "memory" ? new MemoryDeliveryLog() : new MongoDeliveryLog();
  const payments = options.payments === undefined ? (env.razorpay ? new RazorpayClient(env.razorpay.keyId, env.razorpay.keySecret, env.razorpay.webhookSecret) : undefined) : options.payments ?? undefined;
  const expertReviewFee = payments ? (options.expertReviewFee ?? env.razorpay?.feeInr ?? 0) : 0;
  const blog = new BlogService(kind === "memory" ? new MemoryBlogStore() : new MongoBlogStore());
  const cms = new CmsService(kind === "memory" ? new MemoryCmsStore() : new MongoCmsStore(), files, scanUpload);
  const services: Services = { cms, blog, payments, expertReviewFee, deliveries, jobs, classifier, policyReader, references, referenceCache, runner, auth: new AuthService(users, env.jwtSecret, { emailEnabled: !!mailer }), files, state, users, google, mailer, extractor, reader, translator, extractionMode };
  registerJobHandlers(services);
  jobs.register("dispatch-notifications", () => dispatchNotifications(services));
  return services;
}

let shared: Promise<Services> | undefined;
/** One set of services per process, created lazily so serverless cold starts connect once. */
export function getServices(): Promise<Services> {
  if (!shared) {
    shared = (async () => {
      await connectDatabase();
      const services = buildServices();
      await services.runner.ensureInitialised();
      await services.users.init?.();
      if (env.seedDemoData) { await services.auth.ensureDemoUsers(); await ensureDemoReferences(services); }
      return services;
    })().catch((error: unknown) => { shared = undefined; throw error; });
  }
  return shared;
}

/** Tests only: run the app against services built with injected fakes (Google, extraction, encryption key). */
export function useServicesForTesting(services: Services) { shared = Promise.resolve(services); }

/** Demo databases get the fictional demo reference entries (only when SEED_DEMO_DATA=true). */
export async function ensureDemoReferences(services: Pick<Services, "references">) {
  for (const dataset of DEMO_REFERENCE_DATASETS) {
    if (await services.references.has(dataset.id)) continue;
    const entries = DEMO_REFERENCE_ENTRIES[dataset.id] ?? [];
    await services.references.put(dataset.id, entries, checksumOf(entries));
  }
}
