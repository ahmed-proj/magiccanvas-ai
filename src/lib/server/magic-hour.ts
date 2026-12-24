import { ApiError, Client } from "magic-hour";
import type {
  AccountStatusResponse,
  ApiErrorPayload,
  AssetType,
  EstimateResponse,
  GenerationStartResponse,
  MediaKind,
  ProjectStatusResponse,
} from "../types";
import type { GenerateRequestPayload } from "../schemas";
import { getServerConfig } from "./env";

const REQUEST_TIMEOUT_MS = 30_000;

let cachedClient: { key: string; client: Client } | null = null;

export class StudioApiError extends Error {
  public readonly status: number;
  public readonly payload: ApiErrorPayload;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = "StudioApiError";
    this.status = status;
    this.payload = payload;
  }
}

function getMagicHourClient(): Client {
  const { apiKey } = getServerConfig();
  if (!apiKey) {
    throw new StudioApiError(503, {
      code: "MISSING_API_KEY",
      message:
        "MAGIC_HOUR_API_KEY is not configured. Add it to .env.local on the server and restart the app.",
    });
  }

  if (cachedClient && cachedClient.key === apiKey) {
    return cachedClient.client;
  }

  const client = new Client({
    token: apiKey,
    timeout: REQUEST_TIMEOUT_MS,
  });
  cachedClient = { key: apiKey, client };
  return client;
}

function sanitizeMessage(raw: string): string {
  // Never leak Bearer tokens or API key fragments in error messages.
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/mhk_[A-Za-z0-9_-]+/gi, "[redacted]")
    .trim()
    .slice(0, 400);
}

export async function normalizeMagicHourError(
  err: unknown
): Promise<StudioApiError> {
  if (err instanceof StudioApiError) {
    return err;
  }

  if (err instanceof ApiError) {
    const status = err.response.status;
    let bodyMessage = "";
    try {
      const text = await err.response.clone().text();
      if (text) {
        const parsed = JSON.parse(text) as {
          message?: string;
          error?: string | { message?: string };
        };
        if (typeof parsed.message === "string") {
          bodyMessage = parsed.message;
        } else if (typeof parsed.error === "string") {
          bodyMessage = parsed.error;
        } else if (parsed.error && typeof parsed.error.message === "string") {
          bodyMessage = parsed.error.message;
        }
      }
    } catch {
      // ignore non-JSON body
    }

    const safeBody = sanitizeMessage(bodyMessage);
    const lower = safeBody.toLowerCase();

    if (status === 401) {
      return new StudioApiError(401, {
        code: "INVALID_API_KEY",
        message:
          safeBody ||
          "Your MAGIC_HOUR_API_KEY was rejected. Verify it in .env.local and your Magic Hour dashboard.",
      });
    }

    if (
      status === 402 ||
      lower.includes("insufficient credit") ||
      lower.includes("not enough credit") ||
      lower.includes("out of credit")
    ) {
      return new StudioApiError(402, {
        code: "INSUFFICIENT_CREDITS",
        message:
          safeBody ||
          "Insufficient Magic Hour credits to complete this generation. Top up your account or choose a lower-cost model/resolution.",
      });
    }

    if (status === 403) {
      return new StudioApiError(403, {
        code: "FORBIDDEN",
        message:
          safeBody ||
          "Your current Magic Hour plan does not support this model, resolution, or duration.",
      });
    }

    if (status === 404) {
      return new StudioApiError(404, {
        code: "NOT_FOUND",
        message: safeBody || "The requested project was not found.",
      });
    }

    if (status === 429) {
      const retryHeader = err.response.headers.get("retry-after");
      const retryAfter = retryHeader ? Number.parseInt(retryHeader, 10) : undefined;
      return new StudioApiError(429, {
        code: "RATE_LIMITED",
        message:
          safeBody ||
          "Magic Hour API rate limit reached. Please wait a moment and try again.",
        retryAfter:
          retryAfter && Number.isFinite(retryAfter) ? retryAfter : undefined,
      });
    }

    if (status === 400 || status === 422) {
      return new StudioApiError(status, {
        code: "VALIDATION_ERROR",
        message:
          safeBody ||
          "Invalid generation parameters for the selected model. Adjust your settings and retry.",
      });
    }

    return new StudioApiError(status >= 400 ? status : 502, {
      code: "GENERATION_FAILED",
      message: safeBody || `Magic Hour API returned HTTP ${status}.`,
    });
  }

  if (err instanceof Error) {
    const msg = sanitizeMessage(err.message);
    if (
      err.name === "AbortError" ||
      msg.toLowerCase().includes("timeout") ||
      msg.toLowerCase().includes("timed out")
    ) {
      return new StudioApiError(504, {
        code: "TIMEOUT",
        message: "The request to Magic Hour timed out. Please try again.",
      });
    }

    return new StudioApiError(500, {
      code: "INTERNAL_ERROR",
      message: msg || "An unexpected error occurred while contacting Magic Hour.",
    });
  }

  return new StudioApiError(500, {
    code: "INTERNAL_ERROR",
    message: "An unexpected error occurred while contacting Magic Hour.",
  });
}

// ── Account Verification ────────────────────────────────────────
export async function verifyMagicHourAccount(
  accessProtected: boolean,
  accessUnlocked: boolean
): Promise<AccountStatusResponse> {
  const { apiKey } = getServerConfig();
  if (!apiKey) {
    return {
      configured: false,
      connected: false,
      accessProtected,
      accessUnlocked,
      error: {
        code: "MISSING_API_KEY",
        message:
          "No MAGIC_HOUR_API_KEY found in server environment (.env.local).",
      },
    };
  }

  try {
    const client = getMagicHourClient();
    const res = await client.v1.account.list();
    return {
      configured: true,
      connected: true,
      accessProtected,
      accessUnlocked,
      account: {
        id: res.id,
        email: res.email,
        credits: res.credits,
        tier: res.tier,
        autoReloadEnabled: res.autoReload?.status === "active",
        subscriptionName: res.subscription?.name ?? null,
        subscriptionStatus: res.subscription?.status ?? null,
      },
    };
  } catch (err) {
    const normalized = await normalizeMagicHourError(err);
    return {
      configured: true,
      connected: false,
      accessProtected,
      accessUnlocked,
      error: normalized.payload,
    };
  }
}

// ── Upload URL Creation ─────────────────────────────────────────
export async function createUploadUrl(params: {
  type: AssetType;
  extension: string;
}) {
  const client = getMagicHourClient();
  const res = await client.v1.files.uploadUrls.create({
    items: [
      {
        type: params.type,
        extension: params.extension,
      },
    ],
  });
  const item = res.items[0];
  if (!item) {
    throw new StudioApiError(502, {
      code: "INTERNAL_ERROR",
      message: "Magic Hour did not return an upload URL.",
    });
  }
  return item;
}

// ── Live Credit Estimation ──────────────────────────────────────
const IMAGE_ESTIMATE_TOOLS = new Set([
  "ai-clothes-changer",
  "ai-image-editor",
  "ai-image-generator",
  "ai-image-upscaler",
  "face-swap-photo",
  "image-background-remover",
]);

const VIDEO_ESTIMATE_TOOLS = new Set([
  "face-swap",
  "image-to-video",
  "text-to-video",
]);

const LIP_SYNC_CREDITS_PER_SECOND: Record<string, Record<string, number>> = {
  lite: { "480p": 25, "720p": 40, "1080p": 60, "4k": 100 },
  standard: { "480p": 25, "720p": 40, "1080p": 60, "4k": 100 },
  pro: { "480p": 50, "720p": 80, "1080p": 120, "4k": 200 },
};

export async function estimateGenerationCredits(params: {
  tool: string;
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
  if (params.tool === "lip-sync") {
    const start = params.startSeconds ?? 0;
    const end = params.endSeconds ?? 5;
    const seconds = Math.max(1, Math.ceil(end - start));
    const genMode = params.generationMode ?? "standard";
    const res = params.resolution ?? "480p";
    const perSec = LIP_SYNC_CREDITS_PER_SECOND[genMode]?.[res] ?? 25;
    return {
      estimatedCredits: seconds * perSec,
      source: "docs",
      note:
        res === "480p"
          ? `Official 480p rate: ${perSec} credits/sec × ${seconds}s`
          : `Estimated for ${res} (480p official rate is ${LIP_SYNC_CREDITS_PER_SECOND[genMode]?.["480p"] ?? 25}/s; final cost confirmed by API)`,
    };
  }

  const client = getMagicHourClient();

  if (IMAGE_ESTIMATE_TOOLS.has(params.tool)) {
    const res = await client.v1.estimate.image.list({
      tool: params.tool as
        | "ai-clothes-changer"
        | "ai-image-editor"
        | "ai-image-generator"
        | "ai-image-upscaler"
        | "face-swap-photo"
        | "image-background-remover",
      model:
        params.tool === "ai-image-generator" ||
        params.tool === "ai-image-editor"
          ? params.model
          : undefined,
      resolution:
        params.tool === "ai-image-generator" ||
        params.tool === "ai-image-editor" ||
        params.tool === "face-swap-photo"
          ? params.resolution
          : undefined,
      imageCount:
        params.tool === "ai-image-generator" ||
        params.tool === "ai-image-editor"
          ? params.imageCount ?? 1
          : undefined,
      scaleFactor:
        params.tool === "ai-image-upscaler" ? params.scaleFactor ?? 2 : undefined,
      mode:
        params.tool === "ai-image-upscaler" ? params.mode ?? "balanced" : undefined,
    });
    return {
      estimatedCredits: res.estimatedCredits,
      source: "api",
    };
  }

  if (VIDEO_ESTIMATE_TOOLS.has(params.tool)) {
    const res = await client.v1.estimate.video.list({
      tool: params.tool as "face-swap" | "image-to-video" | "text-to-video",
      model: params.tool === "face-swap" ? undefined : params.model,
      resolution: params.resolution,
      startSeconds:
        params.tool === "face-swap" ? params.startSeconds ?? 0 : undefined,
      endSeconds: params.endSeconds ?? 5,
      audio:
        params.tool === "face-swap" ? undefined : Boolean(params.audio),
    });
    return {
      estimatedCredits: res.estimatedCredits,
      source: "api",
    };
  }

  throw new StudioApiError(400, {
    code: "VALIDATION_ERROR",
    message: `Unsupported tool for estimation: ${params.tool}`,
  });
}

// ── Generation Dispatch ─────────────────────────────────────────
export async function startGeneration(
  payload: GenerateRequestPayload
): Promise<GenerationStartResponse> {
  const client = getMagicHourClient();

  switch (payload.tool) {
    case "ai-image-generator": {
      const res = await client.v1.aiImageGenerator.create({
        name: payload.name || undefined,
        aspectRatio: payload.aspectRatio,
        imageCount: payload.imageCount,
        model: payload.model,
        resolution: payload.resolution,
        style: {
          prompt: payload.prompt,
          tool: payload.styleTool,
        },
      });
      return {
        id: res.id,
        kind: "image",
        tool: payload.tool,
        creditsCharged: res.creditsCharged,
      };
    }

    case "text-to-video": {
      const res = await client.v1.textToVideo.create({
        name: payload.name || undefined,
        aspectRatio: payload.aspectRatio,
        audio: payload.audio,
        endSeconds: payload.endSeconds,
        model: payload.model,
        resolution: payload.resolution,
        style: {
          prompt: payload.prompt,
        },
      });
      return {
        id: res.id,
        kind: "video",
        tool: payload.tool,
        creditsCharged: res.creditsCharged,
      };
    }

    case "image-to-video": {
      const res = await client.v1.imageToVideo.create({
        name: payload.name || undefined,
        audio: payload.audio,
        endSeconds: payload.endSeconds,
        model: payload.model,
        resolution: payload.resolution,
        assets: {
          imageFilePath: payload.imageFilePath,
          endImageFilePath: payload.endImageFilePath || undefined,
        },
        style: payload.prompt ? { prompt: payload.prompt } : undefined,
      });
      return {
        id: res.id,
        kind: "video",
        tool: payload.tool,
        creditsCharged: res.creditsCharged,
      };
    }

    case "ai-image-editor": {
      const res = await client.v1.aiImageEditor.create({
        name: payload.name || undefined,
        aspectRatio: payload.aspectRatio,
        imageCount: payload.imageCount,
        model: payload.model,
        resolution: payload.resolution,
        assets: {
          imageFilePaths: payload.imageFilePaths,
        },
        style: {
          prompt: payload.prompt,
        },
      });
      return {
        id: res.id,
        kind: "image",
        tool: payload.tool,
        creditsCharged: res.creditsCharged,
      };
    }

    case "face-swap-photo": {
      const res = await client.v1.faceSwapPhoto.create({
        name: payload.name || undefined,
        resolution: payload.resolution,
        assets: {
          faceSwapMode: "all-faces",
          sourceFilePath: payload.sourceFilePath,
          targetFilePath: payload.targetFilePath,
        },
      });
      return {
        id: res.id,
        kind: "image",
        tool: payload.tool,
        creditsCharged: res.creditsCharged,
      };
    }

    case "face-swap": {
      const res = await client.v1.faceSwap.create({
        name: payload.name || undefined,
        startSeconds: payload.startSeconds,
        endSeconds: payload.endSeconds,
        resolution: payload.resolution,
        assets: {
          faceSwapMode: "all-faces",
          imageFilePath: payload.imageFilePath,
          videoSource: payload.videoSource,
          videoFilePath:
            payload.videoSource === "file"
              ? payload.videoFilePath || undefined
              : undefined,
          youtubeUrl:
            payload.videoSource === "youtube"
              ? payload.youtubeUrl || undefined
              : undefined,
        },
        style: {
          version: payload.version,
        },
      });
      return {
        id: res.id,
        kind: "video",
        tool: payload.tool,
        creditsCharged: res.creditsCharged,
      };
    }

    case "ai-clothes-changer": {
      const res = await client.v1.aiClothesChanger.create({
        name: payload.name || undefined,
        assets: {
          personFilePath: payload.personFilePath,
          garmentFilePath: payload.garmentFilePath,
          garmentType: payload.garmentType,
        },
      });
      return {
        id: res.id,
        kind: "image",
        tool: payload.tool,
        creditsCharged: res.creditsCharged,
      };
    }

    case "image-background-remover": {
      const res = await client.v1.imageBackgroundRemover.create({
        name: payload.name || undefined,
        assets: {
          imageFilePath: payload.imageFilePath,
          backgroundImageFilePath: payload.backgroundImageFilePath || undefined,
        },
      });
      return {
        id: res.id,
        kind: "image",
        tool: payload.tool,
        creditsCharged: res.creditsCharged,
      };
    }

    case "ai-image-upscaler": {
      const res = await client.v1.aiImageUpscaler.create({
        name: payload.name || undefined,
        scaleFactor: payload.scaleFactor,
        assets: {
          imageFilePath: payload.imageFilePath,
        },
        style: {
          mode: payload.mode,
          prompt:
            payload.mode === "creative" && payload.prompt
              ? payload.prompt
              : undefined,
        },
      });
      return {
        id: res.id,
        kind: "image",
        tool: payload.tool,
        creditsCharged: res.creditsCharged,
      };
    }

    case "lip-sync": {
      const res = await client.v1.lipSync.create({
        name: payload.name || undefined,
        startSeconds: payload.startSeconds,
        endSeconds: payload.endSeconds,
        resolution: payload.resolution,
        maxFpsLimit: payload.maxFpsLimit,
        assets: {
          audioFilePath: payload.audioFilePath,
          videoSource: payload.videoSource,
          videoFilePath:
            payload.videoSource === "file"
              ? payload.videoFilePath || undefined
              : undefined,
          youtubeUrl:
            payload.videoSource === "youtube"
              ? payload.youtubeUrl || undefined
              : undefined,
        },
        style: {
          generationMode: payload.generationMode,
        },
      });
      return {
        id: res.id,
        kind: "video",
        tool: payload.tool,
        creditsCharged: res.creditsCharged,
      };
    }
  }
}

// ── Project Status Polling ──────────────────────────────────────
export async function getProjectStatus(
  kind: MediaKind,
  id: string
): Promise<ProjectStatusResponse> {
  const client = getMagicHourClient();

  if (kind === "image") {
    const res = await client.v1.imageProjects.get({ id });
    return {
      id: res.id,
      kind: "image",
      type: res.type,
      name: res.name,
      status: res.status,
      creditsCharged: res.creditsCharged,
      downloads: res.downloads.map((d) => ({
        url: d.url,
        expiresAt: d.expiresAt,
      })),
      error: res.error
        ? {
            code: res.error.code,
            message: sanitizeMessage(res.error.message),
          }
        : null,
      createdAt: res.createdAt,
      imageCount: res.imageCount,
    };
  }

  const res = await client.v1.videoProjects.get({ id });
  return {
    id: res.id,
    kind: "video",
    type: res.type,
    name: res.name,
    status: res.status,
    creditsCharged: res.creditsCharged,
    downloads:
      res.downloads && res.downloads.length > 0
        ? res.downloads.map((d) => ({
            url: d.url,
            expiresAt: d.expiresAt,
          }))
        : res.download
          ? [{ url: res.download.url, expiresAt: res.download.expiresAt }]
          : [],
    error: res.error
      ? {
          code: res.error.code,
          message: sanitizeMessage(res.error.message),
        }
      : null,
    createdAt: res.createdAt,
    width: res.width > 0 ? res.width : undefined,
    height: res.height > 0 ? res.height : undefined,
    fps: res.fps,
    startSeconds: res.startSeconds,
    endSeconds: res.endSeconds,
  };
}

export async function deleteRemoteProject(
  kind: MediaKind,
  id: string
): Promise<void> {
  const client = getMagicHourClient();
  if (kind === "image") {
    await client.v1.imageProjects.delete({ id });
    return;
  }
  await client.v1.videoProjects.delete({ id });
}
