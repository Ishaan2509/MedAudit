import { ApiError, apiErrorFromStatus } from "./errors.ts";
import type { ApiEnvelope, UploadProgress } from "./types.ts";

export interface ApiClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  fetcher?: typeof fetch;
  getAccessToken?: () => string | undefined;
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetcher: typeof fetch;
  private tokenProvider: (() => string | undefined) | undefined;

  constructor(options: ApiClientOptions = {}) {
    this.tokenProvider = options.getAccessToken;
    this.baseUrl = (options.baseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.fetcher = options.fetcher ?? fetch;
  }

  async request<TResponse>(path: string, options: RequestOptions = {}): Promise<TResponse | undefined> {
    if (!this.baseUrl) throw new ApiError("NEXT_PUBLIC_API_BASE_URL is required for the API adapter", "configuration");
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error("Request timed out"));
    }, this.timeoutMs);
    const externalSignal = options.signal;
    const abortFromExternal = () => controller.abort(externalSignal?.reason);
    if (externalSignal?.aborted) abortFromExternal();
    externalSignal?.addEventListener("abort", abortFromExternal, { once: true });
    const token = this.tokenProvider?.();
    const headers = new Headers(options.headers);
    if (options.body !== undefined) headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);

    try {
      const response = await this.fetcher(`${this.baseUrl}${path}`, {
        ...options,
        headers,
        signal: controller.signal,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      });
      if (response.status === 204) return undefined;
      const payload: unknown = await response.json().catch(() => undefined);
      if (!response.ok) {
        const errorBody = payload as { error?: { code?: string; message?: string; details?: unknown }; message?: string } | undefined;
        const error = apiErrorFromStatus(
          response.status,
          errorBody?.error?.message ?? errorBody?.message,
          errorBody?.error?.details,
        );
        if (errorBody?.error?.code) {
          throw new ApiError(error.message, error.kind, error.status, errorBody.error.code, error.details);
        }
        throw error;
      }
      if (!payload || typeof payload !== "object" || !("data" in payload)) {
        throw new ApiError("The API returned an invalid response envelope", "http", response.status, "invalid_response");
      }
      return (payload as ApiEnvelope<TResponse>).data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (controller.signal.aborted) {
        throw new ApiError(timedOut ? "The request timed out" : "The request was cancelled", timedOut ? "timeout" : "cancelled");
      }
      throw new ApiError(error instanceof Error ? error.message : "Network request failed", "network");
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", abortFromExternal);
    }
  }

  upload<TResponse>(
    path: string,
    file: File,
    fields: Record<string, string>,
    onProgress?: (progress: UploadProgress) => void,
    signal?: AbortSignal,
  ): Promise<TResponse> {
    if (!this.baseUrl) return Promise.reject(new ApiError("NEXT_PUBLIC_API_BASE_URL is required for the API adapter", "configuration"));
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        xhr.abort();
      }, this.timeoutMs);
      const cleanup = () => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
      };
      const abort = () => xhr.abort();
      const token = this.tokenProvider?.();
      const form = new FormData();
      form.append("file", file, file.name);
      Object.entries(fields).forEach(([key, value]) => form.append(key, value));
      xhr.open("POST", `${this.baseUrl}${path}`);
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.responseType = "json";
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.({ loaded: event.loaded, total: event.total, percent: Math.round(event.loaded * 100 / event.total) });
      };
      xhr.onload = () => {
        cleanup();
        const body = xhr.response as ApiEnvelope<TResponse> | { error?: { code?: string; message?: string; details?: unknown } } | undefined;
        if (xhr.status >= 200 && xhr.status < 300 && body && "data" in body) resolve(body.data);
        else {
          const error = apiErrorFromStatus(xhr.status, body && "error" in body ? body.error?.message : undefined, body && "error" in body ? body.error?.details : undefined);
          reject(body && "error" in body && body.error?.code
            ? new ApiError(error.message, error.kind, error.status, body.error.code, error.details)
            : error);
        }
      };
      xhr.onerror = () => { cleanup(); reject(new ApiError("Network request failed", "network")); };
      xhr.ontimeout = () => { cleanup(); reject(new ApiError("Upload timed out", "timeout")); };
      xhr.onabort = () => {
        cleanup();
        reject(new ApiError(timedOut ? "Upload timed out" : "Upload was cancelled", timedOut ? "timeout" : "cancelled"));
      };
      if (signal?.aborted) {
        cleanup();
        reject(new ApiError("Upload was cancelled", "cancelled"));
        return;
      }
      signal?.addEventListener("abort", abort, { once: true });
      xhr.send(form);
    });
  }

  setAccessTokenProvider(provider?: () => string | undefined) {
    this.tokenProvider = provider;
  }
}

export const apiClient = new ApiClient();
