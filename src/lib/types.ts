export type MediaKind = "image" | "video";

export type ToolId =
  | "ai-image-generator"
  | "text-to-video"
  | "image-to-video"
  | "ai-image-editor"
  | "face-swap-photo"
  | "face-swap"
  | "ai-clothes-changer"
  | "image-background-remover"
  | "ai-image-upscaler"
  | "lip-sync";

export type ProjectStatus =
  | "draft"
  | "queued"
  | "rendering"
  | "complete"
  | "error"
  | "canceled";

export interface ProjectDownloadItem {
  url: string;
  expiresAt: string;
}

export interface ProjectErrorInfo {
  code?: string;
  message?: string;
}

export interface ProjectStatusResponse {
  id: string;
  kind: MediaKind;
  type: string;
  name: string | null;
  status: ProjectStatus;
  creditsCharged: number;
  downloads: ProjectDownloadItem[];
  error: ProjectErrorInfo | null;
  createdAt: string;
  width?: number;
  height?: number;
  fps?: number;
  startSeconds?: number;
  endSeconds?: number;
  imageCount?: number;
}

export interface GenerationStartResponse {
  id: string;
  kind: MediaKind;
  tool: ToolId;
  creditsCharged: number;
}

export interface EstimateResponse {
  estimatedCredits: number;
  source: "api" | "docs";
  note?: string;
}

export interface AccountStatusResponse {
  configured: boolean;
  connected: boolean;
  accessProtected: boolean;
  accessUnlocked: boolean;
  account?: {
    id: string;
    email: string | null;
    credits: number;
    tier: "free" | "creator" | "pro" | "business";
    autoReloadEnabled: boolean;
    subscriptionName: string | null;
    subscriptionStatus: string | null;
  };
  error?: ApiErrorPayload;
}

export type ApiErrorCode =
  | "MISSING_API_KEY"
  | "INVALID_API_KEY"
  | "UNAUTHORIZED_ACCESS"
  | "INSUFFICIENT_CREDITS"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "VALIDATION_ERROR"
  | "TIMEOUT"
  | "GENERATION_FAILED"
  | "INTERNAL_ERROR";

export interface ApiErrorPayload {
  code: ApiErrorCode;
  message: string;
  retryAfter?: number;
  details?: Record<string, string[]>;
}

export interface HistoryItem {
  id: string;
  kind: MediaKind;
  tool: ToolId;
  name: string;
  prompt?: string;
  model?: string;
  aspectRatio?: string;
  resolution?: string;
  durationSeconds?: number;
  status: ProjectStatus;
  creditsCharged: number;
  downloads: ProjectDownloadItem[];
  createdAt: string;
  updatedAt: string;
  errorMessage?: string;
  /** Non-sensitive generation settings used for one-click regenerate */
  params?: Record<string, unknown>;
  /** Thumbnail or source image URL (remote URLs only; never huge base64 blobs) */
  previewUrl?: string;
  width?: number;
  height?: number;
}

export interface UploadUrlResponse {
  uploadUrl: string;
  filePath: string;
  expiresAt: string;
}

export type AssetType = "image" | "video" | "audio";
