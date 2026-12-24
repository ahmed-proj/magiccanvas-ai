import type { AssetType } from "../types";

export interface ServerConfig {
  apiKey: string | null;
  accessToken: string | null;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  maxUploadBytes: Record<AssetType, number>;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

export function getServerConfig(): ServerConfig {
  const rawKey = process.env.MAGIC_HOUR_API_KEY?.trim() ?? "";
  const apiKey =
    rawKey.length > 0 && rawKey !== "your_magic_hour_api_key_here"
      ? rawKey
      : null;

  const rawToken = process.env.STUDIO_ACCESS_TOKEN?.trim() ?? "";
  const accessToken = rawToken.length > 0 ? rawToken : null;

  return {
    apiKey,
    accessToken,
    rateLimitMax: parsePositiveInt(process.env.RATE_LIMIT_MAX_REQUESTS, 20),
    rateLimitWindowMs: parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 60_000),
    maxUploadBytes: {
      image: parsePositiveInt(process.env.MAX_UPLOAD_IMAGE_MB, 20) * 1024 * 1024,
      video: parsePositiveInt(process.env.MAX_UPLOAD_VIDEO_MB, 100) * 1024 * 1024,
      audio: parsePositiveInt(process.env.MAX_UPLOAD_AUDIO_MB, 30) * 1024 * 1024,
    },
  };
}
