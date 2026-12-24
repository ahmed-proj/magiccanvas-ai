"use client";

import type {
  AccountStatusResponse,
  ApiErrorPayload,
  AssetType,
  EstimateResponse,
  GenerationStartResponse,
  MediaKind,
  ProjectStatusResponse,
  ToolId,
  UploadUrlResponse,
} from "../types";
import type { GenerateRequestPayload } from "../schemas";
import { getFileExtension } from "../utils";
import { readAccessToken } from "./storage";

export class ClientApiError extends Error {
  public readonly status: number;
  public readonly payload: ApiErrorPayload;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = "ClientApiError";
    this.status = status;
    this.payload = payload;
  }
}

function buildHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  const token = readAccessToken();
  if (token) {
    headers.set("x-studio-access-token", token);
  }
  return headers;
}

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let payload: ApiErrorPayload = {
      code: "INTERNAL_ERROR",
      message: `Request failed with status ${response.status}.`,
    };
    try {
      const data = (await response.json()) as { error?: ApiErrorPayload };
      if (data?.error?.message) {
        payload = data.error;
      }
    } catch {
      // ignore parse failure
    }
    throw new ClientApiError(response.status, payload);
  }
  return (await response.json()) as T;
}

export async function fetchAccountStatus(): Promise<AccountStatusResponse> {
  const response = await fetch("/api/account", {
    method: "GET",
    headers: buildHeaders(),
    cache: "no-store",
  });
  return parseJsonOrThrow<AccountStatusResponse>(response);
}

export async function fetchCreditEstimate(params: {
  tool: ToolId;
  model?: string;
  resolution?: string;
  imageCount?: number;
  scaleFactor?: 2 | 4;
  mode?: string;
  startSeconds?: number;
  endSeconds?: number;
  audio?: boolean;
  generationMode?: "lite" | "standard" | "pro";
}): Promise<EstimateResponse> {
  const response = await fetch("/api/estimate", {
    method: "POST",
    headers: buildHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(params),
    cache: "no-store",
  });
  return parseJsonOrThrow<EstimateResponse>(response);
}

export async function uploadAssetFile(
  file: File,
  type: AssetType,
  onProgress?: (label: string) => void
): Promise<UploadUrlResponse> {
  const extension = getFileExtension(file.name);
  if (!extension) {
    throw new ClientApiError(400, {
      code: "VALIDATION_ERROR",
      message: "File must have a valid extension (e.g. .png, .jpg, .mp4, .mp3).",
    });
  }

  onProgress?.("Requesting upload URL...");
  const metaResponse = await fetch("/api/upload-url", {
    method: "POST",
    headers: buildHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      type,
      extension,
      sizeBytes: file.size,
    }),
  });
  const uploadMeta = await parseJsonOrThrow<UploadUrlResponse>(metaResponse);

  onProgress?.("Uploading asset...");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  try {
    const putResponse = await fetch(uploadMeta.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
      },
      body: file,
      signal: controller.signal,
    });
    if (!putResponse.ok) {
      throw new ClientApiError(putResponse.status, {
        code: "INTERNAL_ERROR",
        message: "Failed to upload file to Magic Hour storage. Please retry.",
      });
    }
  } catch (err) {
    if (err instanceof ClientApiError) throw err;
    throw new ClientApiError(504, {
      code: "TIMEOUT",
      message: "File upload timed out or was interrupted. Please retry.",
    });
  } finally {
    clearTimeout(timeout);
  }

  return uploadMeta;
}

export async function submitGeneration(
  payload: GenerateRequestPayload
): Promise<GenerationStartResponse> {
  const response = await fetch("/api/generate", {
    method: "POST",
    headers: buildHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<GenerationStartResponse>(response);
}

export async function fetchProjectStatus(
  kind: MediaKind,
  id: string
): Promise<ProjectStatusResponse> {
  const response = await fetch(
    `/api/projects/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`,
    {
      method: "GET",
      headers: buildHeaders(),
      cache: "no-store",
    }
  );
  return parseJsonOrThrow<ProjectStatusResponse>(response);
}

export async function deleteProjectRemote(
  kind: MediaKind,
  id: string
): Promise<void> {
  const response = await fetch(
    `/api/projects/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: buildHeaders(),
    }
  );
  await parseJsonOrThrow<{ deleted: boolean }>(response);
}

export interface PollOptions {
  kind: MediaKind;
  id: string;
  signal?: AbortSignal;
  onUpdate?: (status: ProjectStatusResponse, attempt: number) => void;
  maxAttempts?: number;
  intervalMs?: number;
}

export async function pollProjectUntilDone({
  kind,
  id,
  signal,
  onUpdate,
  maxAttempts = 120,
  intervalMs = 2500,
}: PollOptions): Promise<ProjectStatusResponse> {
  let attempt = 0;

  while (attempt < maxAttempts) {
    if (signal?.aborted) {
      throw new ClientApiError(499, {
        code: "INTERNAL_ERROR",
        message: "Polling stopped. Your project may still finish on Magic Hour — check History to refresh it.",
      });
    }

    attempt += 1;
    const status = await fetchProjectStatus(kind, id);
    onUpdate?.(status, attempt);

    if (
      status.status === "complete" ||
      status.status === "error" ||
      status.status === "canceled"
    ) {
      return status;
    }

    // Gentle backoff for long video renders (caps at 6s)
    const waitMs =
      attempt < 6 ? intervalMs : attempt < 20 ? 3500 : Math.min(6000, intervalMs * 2.4);

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, waitMs);
      if (signal) {
        const onAbort = () => {
          clearTimeout(timer);
          reject(
            new ClientApiError(499, {
              code: "INTERNAL_ERROR",
              message:
                "Polling stopped. Your project may still finish on Magic Hour — check History to refresh it.",
            })
          );
        };
        signal.addEventListener("abort", onAbort, { once: true });
      }
    });
  }

  throw new ClientApiError(504, {
    code: "TIMEOUT",
    message:
      "Polling limit reached while waiting for render. Your project is still running on Magic Hour — open History to check its status.",
  });
}

export function buildDownloadHref(url: string, filename: string): string {
  const params = new URLSearchParams({ url, filename });
  return `/api/download?${params.toString()}`;
}
