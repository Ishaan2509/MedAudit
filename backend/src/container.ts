import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { EngineRunner } from "./services/engine-runner.js";
import { AuthService } from "./services/auth.js";
import { MemoryFileStore, MemoryStateStore, MongoFileStore, MongoStateStore, type FileStore, type StateStore } from "./store/state-store.js";
import { MemoryUserStore, MongoUserStore, type UserStore } from "./store/user-store.js";

export interface Services { runner: EngineRunner; auth: AuthService; files: FileStore; state: StateStore; users: UserStore }

export interface BuildOptions { store?: "memory" | "mongo"; seedDemoData?: boolean; maxUploadBytes?: number }

export function buildServices(options: BuildOptions = {}): Services {
  const kind = options.store ?? env.STORE;
  const state: StateStore = kind === "memory" ? new MemoryStateStore() : new MongoStateStore();
  const files: FileStore = kind === "memory" ? new MemoryFileStore() : new MongoFileStore();
  const users: UserStore = kind === "memory" ? new MemoryUserStore() : new MongoUserStore();
  const runner = new EngineRunner(state, { maxUploadBytes: options.maxUploadBytes ?? env.maxUploadBytes, seedDemoData: options.seedDemoData ?? env.seedDemoData });
  return { runner, auth: new AuthService(users, env.jwtSecret), files, state, users };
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
