export interface ApiEnvelope<T> {
  data: T;
  meta?: { requestId?: string; pagination?: { page: number; pageSize: number; total: number } };
}

export type OperationStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "needs_user_input"
  | "needs_analyst_review";

export interface AsyncOperation<T> {
  id: string;
  status: OperationStatus;
  result?: T;
  error?: { code: string; message: string };
  submittedAt: string;
  updatedAt?: string;
}

export interface UploadProgress {
  loaded: number;
  total: number;
  percent: number;
}

export interface UploadRequest {
  file: File;
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
}
