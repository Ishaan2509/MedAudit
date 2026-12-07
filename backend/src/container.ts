import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { EngineRunner } from "./services/engine-runner.js";
import { AuthService } from "./services/auth.js";
import { EncryptedFileStore, MemoryFileStore, MemoryStateStore, MongoFileStore, MongoStateStore, type FileStore, type StateStore } from "./store/state-store.js";
import { MemoryOtpStore, MongoOtpStore } from "./store/otp-store.js";
import { OtpService } from "./services/otp.js";
import { createSmsSender, type SmsSender } from "./services/sms.js";
import { GeminiBillExtractor, type BillExtractor } from "./services/extraction.js";
import { MemoryUserStore, MongoUserStore, type UserStore } from "./store/user-store.js";

export interface Services { runner: EngineRunner; auth: AuthService; files: FileStore; state: StateStore; users: UserStore; otp: OtpService; extractor?: BillExtractor; extractionMode: "demo" | "ai" | "manual" }

export interface BuildOptions {
  store?: "memory" | "mongo"; seedDemoData?: boolean; maxUploadBytes?: number;
  /** Tests inject fakes; production builds them from the environment. */
  sms?: SmsSender | null; extractor?: BillExtractor | null; extractionMode?: "demo" | "ai" | "manual"; fileKey?: Buffer | null;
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
  const sms = options.sms === undefined ? createSmsSender() : options.sms ?? undefined;
  const otp = new OtpService(kind === "memory" ? new MemoryOtpStore() : new MongoOtpStore(), sms, env.jwtSecret, env.NODE_ENV !== "production" && sms?.name === "console");
  return { runner, auth: new AuthService(users, env.jwtSecret), files, state, users, otp, extractor, extractionMode };
}

let shared: Promise<Services> | undefined;
/** One set of services per process, created lazily so serverless cold starts connect once. */
export function getServices(): Promise<Services> {
  if (!shared) {
    shared = (async () => {
      await connectDatabase();
      const services = buildServices();
      await services.runner.ensureInitialised();
      if (env.seedDemoData) await services.auth.ensureDemoUsers();
      return services;
    })().catch((error: unknown) => { shared = undefined; throw error; });
  }
  return shared;
}

/** Tests only: run the app against services built with injected fakes (SMS, extraction, encryption key). */
export function useServicesForTesting(services: Services) { shared = Promise.resolve(services); }
