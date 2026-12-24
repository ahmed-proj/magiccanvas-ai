import { z } from "zod";
import { ALLOWED_EXTENSIONS } from "./catalog";

// Accepts either a Magic Hour uploaded filePath (e.g. "api-assets/id/file.png")
// or a valid http/https URL. Rejects javascript:, data:, or path traversal.
const assetPathSchema = z
  .string()
  .trim()
  .min(1, "Asset path is required")
  .max(2048, "Asset path is too long")
  .refine((val) => {
    if (val.includes("..")) return false;
    if (/^https?:\/\//i.test(val)) {
      try {
        new URL(val);
        return true;
      } catch {
        return false;
      }
    }
    return /^[a-zA-Z0-9][a-zA-Z0-9/_\-.]*$/.test(val);
  }, "Provide a valid uploaded file path or HTTPS URL");

const optionalAssetPathSchema = assetPathSchema.optional().or(z.literal(""));

const youtubeUrlSchema = z
  .string()
  .trim()
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        /(^|\.)(youtube\.com|youtu\.be)$/i.test(parsed.hostname)
      );
    } catch {
      return false;
    }
  }, "Enter a valid YouTube URL");

const projectNameSchema = z.string().trim().max(120).optional();

export const imageGenModelEnum = z.enum([
  "default",
  "flux-2-klein",
  "flux-3-klein",
  "flux-schnell",
  "gpt-image-2",
  "gpt-image-2.5-flare",
  "krea-2",
  "nano-banana",
  "nano-banana-2",
  "nano-banana-2-lite",
  "nano-banana-2.1",
  "nano-banana-3",
  "nano-banana-pro",
  "qwen-image-2.1",
  "seedream-v4",
  "seedream-v4.5",
  "seedream-v5-flash",
  "seedream-v5-pro",
  "z-image-turbo",
]);

export const imageEditorModelEnum = z.enum([
  "default",
  "flux-2-klein",
  "flux-3-klein",
  "gpt-image-2",
  "gpt-image-2.5-flare",
  "krea-2",
  "nano-banana",
  "nano-banana-2",
  "nano-banana-2-lite",
  "nano-banana-2.1",
  "nano-banana-3",
  "nano-banana-pro",
  "qwen-edit",
  "qwen-image-2.1",
  "seedream-v4",
  "seedream-v4.5",
  "seedream-v5-flash",
  "seedream-v5-pro",
]);

export const videoModelEnum = z.enum([
  "default",
  "gemini-omni-1.2",
  "happywan",
  "kling-2.6",
  "kling-3.0",
  "kling-4.0",
  "kling-4.5-preview",
  "ltx-2.5",
  "minimax-h3",
  "seedance-1.5",
  "seedance-2.0",
  "seedance-2.0-fast",
  "seedance-2.0-mini",
  "seedance-2.5",
  "veo3.1",
  "veo3.1-lite",
  "wan-2.2",
  "wan-3.0",
]);

export const imageStyleToolEnum = z.enum([
  "general",
  "ai-photo-generator",
  "ai-art-generator",
  "ai-anime-generator",
  "ai-illustration-generator",
  "ai-character-generator",
  "ai-fashion-generator",
  "ai-interior-design-generator",
  "architecture-generator",
  "ai-landscape-generator",
  "ai-logo-generator",
  "ai-icon-generator",
  "ai-background-generator",
  "movie-poster-generator",
  "album-cover-generator",
  "book-cover-generator",
  "comic-book-generator",
  "dark-fantasy-ai",
  "thumbnail-maker",
  "ai-sketch-generator",
]);

export const imageResolutionEnum = z.enum(["640px", "1k", "2k", "4k"]);
export const videoResolutionEnum = z.enum(["360p", "480p", "720p", "1080p", "4k"]);
export const faceVideoResolutionEnum = z.enum(["480p", "720p", "1080p", "4k"]);
export const imageAspectRatioEnum = z.enum(["16:9", "1:1", "9:16"]);
export const editorAspectRatioEnum = z.enum([
  "auto",
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:2",
  "4:5",
  "2:3",
]);

// ── Individual generation schemas (discriminated by `tool`) ──────

export const textToImageSchema = z.object({
  tool: z.literal("ai-image-generator"),
  name: projectNameSchema,
  prompt: z.string().trim().min(3, "Prompt must be at least 3 characters").max(4000),
  model: imageGenModelEnum.default("default"),
  aspectRatio: imageAspectRatioEnum.default("1:1"),
  resolution: imageResolutionEnum.default("1k"),
  imageCount: z.number().int().min(1).max(16).default(1),
  styleTool: imageStyleToolEnum.default("general"),
});

export const textToVideoSchema = z.object({
  tool: z.literal("text-to-video"),
  name: projectNameSchema,
  prompt: z.string().trim().min(3, "Prompt must be at least 3 characters").max(20000),
  model: videoModelEnum.default("default"),
  aspectRatio: imageAspectRatioEnum.default("16:9"),
  resolution: videoResolutionEnum.default("720p"),
  endSeconds: z.number().int().min(1).max(60).default(5),
  audio: z.boolean().default(false),
});

export const imageToVideoSchema = z.object({
  tool: z.literal("image-to-video"),
  name: projectNameSchema,
  prompt: z.string().trim().max(20000).optional(),
  model: videoModelEnum.default("default"),
  resolution: videoResolutionEnum.default("720p"),
  endSeconds: z.number().int().min(1).max(60).default(5),
  audio: z.boolean().default(false),
  imageFilePath: assetPathSchema,
  endImageFilePath: optionalAssetPathSchema,
});

export const imageEditorSchema = z.object({
  tool: z.literal("ai-image-editor"),
  name: projectNameSchema,
  prompt: z.string().trim().min(2, "Edit instruction is required").max(4000),
  model: imageEditorModelEnum.default("default"),
  aspectRatio: editorAspectRatioEnum.default("auto"),
  resolution: imageResolutionEnum.default("1k"),
  imageCount: z.number().int().min(1).max(4).default(1),
  imageFilePaths: z
    .array(assetPathSchema)
    .min(1, "Upload at least one source image")
    .max(10, "Maximum 10 images allowed"),
});

export const faceSwapPhotoSchema = z.object({
  tool: z.literal("face-swap-photo"),
  name: projectNameSchema,
  sourceFilePath: assetPathSchema,
  targetFilePath: assetPathSchema,
  resolution: imageResolutionEnum.optional(),
});

export const faceSwapVideoSchema = z
  .object({
    tool: z.literal("face-swap"),
    name: projectNameSchema,
    imageFilePath: assetPathSchema,
    videoSource: z.enum(["file", "youtube"]).default("file"),
    videoFilePath: optionalAssetPathSchema,
    youtubeUrl: z.string().trim().optional().or(z.literal("")),
    startSeconds: z.number().min(0).default(0),
    endSeconds: z.number().positive("End time must be greater than 0").max(600),
    resolution: faceVideoResolutionEnum.default("480p"),
    version: z.enum(["default", "v1", "v2"]).default("default"),
  })
  .superRefine((data, ctx) => {
    if (data.endSeconds <= data.startSeconds) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End time must be greater than start time",
        path: ["endSeconds"],
      });
    }
    if (data.videoSource === "file" && !data.videoFilePath) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please upload a target video file",
        path: ["videoFilePath"],
      });
    }
    if (data.videoSource === "youtube") {
      const check = youtubeUrlSchema.safeParse(data.youtubeUrl ?? "");
      if (!check.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a valid YouTube URL",
          path: ["youtubeUrl"],
        });
      }
    }
  });

export const outfitSwapSchema = z.object({
  tool: z.literal("ai-clothes-changer"),
  name: projectNameSchema,
  personFilePath: assetPathSchema,
  garmentFilePath: assetPathSchema,
  garmentType: z
    .enum(["entire_outfit", "upper_body", "lower_body"])
    .default("entire_outfit"),
});

export const backgroundRemoverSchema = z.object({
  tool: z.literal("image-background-remover"),
  name: projectNameSchema,
  imageFilePath: assetPathSchema,
  backgroundImageFilePath: optionalAssetPathSchema,
});

export const imageUpscalerSchema = z.object({
  tool: z.literal("ai-image-upscaler"),
  name: projectNameSchema,
  imageFilePath: assetPathSchema,
  scaleFactor: z.union([z.literal(2), z.literal(4)]).default(2),
  mode: z.enum(["preserve", "balanced", "creative"]).default("balanced"),
  prompt: z.string().trim().max(1000).optional(),
});

export const lipSyncSchema = z
  .object({
    tool: z.literal("lip-sync"),
    name: projectNameSchema,
    videoSource: z.enum(["file", "youtube"]).default("file"),
    videoFilePath: optionalAssetPathSchema,
    youtubeUrl: z.string().trim().optional().or(z.literal("")),
    audioFilePath: assetPathSchema,
    startSeconds: z.number().min(0).default(0),
    endSeconds: z.number().positive("End time must be greater than 0").max(600),
    resolution: faceVideoResolutionEnum.default("480p"),
    generationMode: z.enum(["lite", "standard", "pro"]).default("standard"),
    maxFpsLimit: z.number().int().min(12).max(60).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.endSeconds <= data.startSeconds) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End time must be greater than start time",
        path: ["endSeconds"],
      });
    }
    if (data.videoSource === "file" && !data.videoFilePath) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please upload a video file",
        path: ["videoFilePath"],
      });
    }
    if (data.videoSource === "youtube") {
      const check = youtubeUrlSchema.safeParse(data.youtubeUrl ?? "");
      if (!check.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a valid YouTube URL",
          path: ["youtubeUrl"],
        });
      }
    }
  });

export const generateRequestSchema = z.union([
  textToImageSchema,
  textToVideoSchema,
  imageToVideoSchema,
  imageEditorSchema,
  faceSwapPhotoSchema,
  faceSwapVideoSchema,
  outfitSwapSchema,
  backgroundRemoverSchema,
  imageUpscalerSchema,
  lipSyncSchema,
]);

export type GenerateRequestPayload = z.infer<typeof generateRequestSchema>;

// ── Upload URL Request Schema ───────────────────────────────────
export const uploadUrlRequestSchema = z
  .object({
    type: z.enum(["image", "video", "audio"]),
    extension: z.string().trim().toLowerCase().min(2).max(10),
    sizeBytes: z.number().int().positive("File cannot be empty"),
  })
  .superRefine((data, ctx) => {
    const allowed = ALLOWED_EXTENSIONS[data.type];
    if (!allowed.includes(data.extension)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Unsupported ${data.type} format (.${data.extension}). Allowed: ${allowed.join(", ")}`,
        path: ["extension"],
      });
    }
  });

// ── Estimate Request Schema ─────────────────────────────────────
export const estimateRequestSchema = z.object({
  tool: z.enum([
    "ai-image-generator",
    "text-to-video",
    "image-to-video",
    "ai-image-editor",
    "face-swap-photo",
    "face-swap",
    "ai-clothes-changer",
    "image-background-remover",
    "ai-image-upscaler",
    "lip-sync",
  ]),
  model: z.string().trim().max(64).optional(),
  resolution: z.string().trim().max(24).optional(),
  imageCount: z.number().int().min(1).max(16).optional(),
  scaleFactor: z.union([z.literal(2), z.literal(4)]).optional(),
  mode: z.string().trim().max(32).optional(),
  startSeconds: z.number().min(0).optional(),
  endSeconds: z.number().positive().max(600).optional(),
  audio: z.boolean().optional(),
  generationMode: z.enum(["lite", "standard", "pro"]).optional(),
});

export const projectIdSchema = z
  .string()
  .trim()
  .min(4)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid project ID format");
