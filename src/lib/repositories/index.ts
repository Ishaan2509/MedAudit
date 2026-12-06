import { mockRepository } from "./mock";
import type { MockRepository } from "./mock";
import { API_MODE, initializeRemote } from "../remote";

export * from "./mock";

export type RepositoryAdapter = Omit<MockRepository, "mode"> & { mode: "mock" | "api" };

export const dataAdapterMode = process.env.NEXT_PUBLIC_DATA_ADAPTER ?? "mock";

if (dataAdapterMode !== "mock" && dataAdapterMode !== "api") {
  throw new Error(`Unsupported NEXT_PUBLIC_DATA_ADAPTER "${dataAdapterMode}". Use "mock" (browser-only demo) or "api" (Express + MongoDB backend).`);
}

/**
 * "mock": the whole workflow runs in the browser with demo data (original behaviour).
 * "api":  the browser holds a read-only copy of what the signed-in user may see; every change goes through the server.
 */
export const repository: RepositoryAdapter = API_MODE
  ? { ...mockRepository, mode: "api", initialize: initializeRemote, reset: () => undefined }
  : mockRepository;
