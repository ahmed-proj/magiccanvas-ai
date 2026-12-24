import type { AssetType, MediaKind, ToolId } from "./types";

export interface ToolCatalogEntry {
  id: ToolId;
  label: string;
  shortLabel: string;
  description: string;
  href: string;
  kind: MediaKind;
  category: "create" | "transform";
  sdkMethod: string;
  accent: "violet" | "cyan" | "emerald" | "amber" | "rose" | "indigo";
  samplePrompts?: string[];
  badge?: string;
}

export const TOOL_CATALOG: Record<ToolId, ToolCatalogEntry> = {
  "ai-image-generator": {
    id: "ai-image-generator",
    label: "Text to Image",
    shortLabel: "Text to Image",
    description: "Create studio-grade artwork, photos, and concepts from a prompt.",
    href: "/image",
    kind: "image",
    category: "create",
    sdkMethod: "client.v1.aiImageGenerator.create",
    accent: "violet",
    badge: "Popular",
    samplePrompts: [
      "Editorial fashion portrait in brushed silver studio lighting, shallow depth of field, medium format photography, crisp skin texture",
      "Minimalist brutalist concrete villa overlooking a misty fjord at blue hour, warm interior glow reflecting on calm water, architectural digest",
      "Floating bioluminescent glass terrarium inside a futuristic botanical library, volumetric light beams, ultra detailed 8k render",
      "Isometric miniature ramen shop glowing warmly on a rainy Tokyo corner at night, cozy neon signage, stylized 3D diorama",
    ],
  },
  "text-to-video": {
    id: "text-to-video",
    label: "Text to Video",
    shortLabel: "Text to Video",
    description: "Generate cinematic videos with optional audio directly from text.",
    href: "/video",
    kind: "video",
    category: "create",
    sdkMethod: "client.v1.textToVideo.create",
    accent: "cyan",
    badge: "New Models",
    samplePrompts: [
      "Slow drone fly-through above emerald tea terraces at sunrise as golden mist drifts across the valley, cinematic 35mm film",
      "Macro shot of liquid obsidian swirling with iridescent violet light inside a dark void, smooth fluid physics, studio lighting",
      "Cozy coffee shop window on a snowy evening, steam rising from a ceramic latte cup while warm bokeh street lights flicker outside",
      "Astronaut stepping onto a glowing crystalline ridge on an exoplanet beneath twin moons, sweeping parallax camera move",
    ],
  },
  "image-to-video": {
    id: "image-to-video",
    label: "Image to Video",
    shortLabel: "Image to Video",
    description: "Animate any still image with smooth motion and optional end frame.",
    href: "/image-to-video",
    kind: "video",
    category: "create",
    sdkMethod: "client.v1.imageToVideo.create",
    accent: "indigo",
    samplePrompts: [
      "Subtle cinematic push-in as wind gently moves hair and fabric, soft atmospheric dust floating through warm golden sunlight",
      "Slow 180-degree orbital camera pan around the subject with crisp parallax and natural lighting shifts",
      "Bring the scene to life with gentle water ripples, drifting clouds, and soft lens flare",
    ],
  },
  "ai-image-editor": {
    id: "ai-image-editor",
    label: "AI Image Editor",
    shortLabel: "Image Editor",
    description: "Edit, restyle, or remix images using natural language instructions.",
    href: "/editor",
    kind: "image",
    category: "transform",
    sdkMethod: "client.v1.aiImageEditor.create",
    accent: "violet",
    samplePrompts: [
      "Change the lighting to dramatic golden hour sunset with long soft shadows and warm amber highlights",
      "Replace the background with a sleek minimalist concrete art gallery, keeping the subject naturally lit",
      "Restyle into a refined vintage Kodak Portra 400 film photograph with subtle grain and soft pastel tones",
    ],
  },
  "face-swap-photo": {
    id: "face-swap-photo",
    label: "Photo Face Swap",
    shortLabel: "Face Swap",
    description: "Swap faces across portraits and group shots with high fidelity.",
    href: "/face-swap",
    kind: "image",
    category: "transform",
    sdkMethod: "client.v1.faceSwapPhoto.create",
    accent: "rose",
  },
  "face-swap": {
    id: "face-swap",
    label: "Video Face Swap",
    shortLabel: "Video Face Swap",
    description: "Replace faces seamlessly across video clips or YouTube URLs.",
    href: "/face-swap?tab=video",
    kind: "video",
    category: "transform",
    sdkMethod: "client.v1.faceSwap.create",
    accent: "rose",
  },
  "ai-clothes-changer": {
    id: "ai-clothes-changer",
    label: "AI Outfit Swap",
    shortLabel: "Outfit Swap",
    description: "Virtually try on tops, bottoms, or complete outfits on any photo.",
    href: "/outfit-swap",
    kind: "image",
    category: "transform",
    sdkMethod: "client.v1.aiClothesChanger.create",
    accent: "amber",
  },
  "image-background-remover": {
    id: "image-background-remover",
    label: "Background Remover",
    shortLabel: "BG Remover",
    description: "Remove backgrounds cleanly or composite onto a custom backdrop.",
    href: "/background-remover",
    kind: "image",
    category: "transform",
    sdkMethod: "client.v1.imageBackgroundRemover.create",
    accent: "emerald",
  },
  "ai-image-upscaler": {
    id: "ai-image-upscaler",
    label: "Image Upscaler",
    shortLabel: "Upscaler",
    description: "Enhance resolution 2× or 4× with preserve, balanced, or creative modes.",
    href: "/upscaler",
    kind: "image",
    category: "transform",
    sdkMethod: "client.v1.aiImageUpscaler.create",
    accent: "emerald",
  },
  "lip-sync": {
    id: "lip-sync",
    label: "Lip Sync",
    shortLabel: "Lip Sync",
    description: "Sync visible speech in any video clip to a custom audio track.",
    href: "/lip-sync",
    kind: "video",
    category: "transform",
    sdkMethod: "client.v1.lipSync.create",
    accent: "cyan",
  },
};

export const TOOL_LIST = Object.values(TOOL_CATALOG);

// ─────────────────────────────────────────────────────────────────
// Verified Image Generator Models (from magic-hour@0.108.0 .d.ts)
// ─────────────────────────────────────────────────────────────────
export type ImageResolution = "640px" | "1k" | "2k" | "4k";
export type ImageAspectRatio = "16:9" | "1:1" | "9:16";
export type EditorAspectRatio =
  | "auto"
  | "1:1"
  | "16:9"
  | "9:16"
  | "4:3"
  | "3:2"
  | "4:5"
  | "2:3";

export interface ImageModelOption {
  id: string;
  label: string;
  description: string;
  baseCredits: string;
  resolutions: ImageResolution[];
  allowedCounts: number[];
  tiers: ("free" | "creator" | "pro" | "business")[];
  maxAdditionalImages?: number;
}

export const IMAGE_GEN_MODELS: ImageModelOption[] = [
  {
    id: "default",
    label: "Auto Recommended",
    description: "Best model selected automatically for your plan.",
    baseCredits: "Plan default",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["free", "creator", "pro", "business"],
  },
  {
    id: "z-image-turbo",
    label: "Z-Image Turbo",
    description: "Ultra-fast, cost-effective everyday generation.",
    baseCredits: "from 5 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["free", "creator", "pro", "business"],
  },
  {
    id: "flux-schnell",
    label: "FLUX Schnell",
    description: "Crisp rapid drafts with balanced aesthetics.",
    baseCredits: "from 5 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["free", "creator", "pro", "business"],
  },
  {
    id: "flux-2-klein",
    label: "FLUX 2 Klein",
    description: "Compact high-fidelity model for single frames.",
    baseCredits: "from 5 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1],
    tiers: ["free", "creator", "pro", "business"],
  },
  {
    id: "flux-3-klein",
    label: "FLUX 3 Klein",
    description: "Latest Klein generation with up to 4 outputs.",
    baseCredits: "from 5 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["free", "creator", "pro", "business"],
  },
  {
    id: "qwen-image-2.1",
    label: "Qwen Image 2.1",
    description: "Strong typography and prompt adherence.",
    baseCredits: "from 10 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["free", "creator", "pro", "business"],
  },
  {
    id: "krea-2",
    label: "Krea 2",
    description: "Rich editorial texture and natural lighting.",
    baseCredits: "from 10 credits/img",
    resolutions: ["640px", "1k"],
    allowedCounts: [1],
    tiers: ["free", "creator", "pro", "business"],
  },
  {
    id: "seedream-v5-flash",
    label: "Seedream v5 Flash",
    description: "Fast creative generation for paid tiers.",
    baseCredits: "from 30 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
  },
  {
    id: "seedream-v4",
    label: "Seedream v4",
    description: "Expressive 4K-capable imagery.",
    baseCredits: "from 40 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
  },
  {
    id: "seedream-v4.5",
    label: "Seedream v4.5",
    description: "Upgraded photorealism and fine detail up to 4K.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
  },
  {
    id: "seedream-v5-pro",
    label: "Seedream v5 Pro",
    description: "Flagship artistic precision from Seedream.",
    baseCredits: "from 75 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
  },
  {
    id: "gpt-image-2",
    label: "GPT Image 2",
    description: "Versatile instruction-following 4K model.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
  },
  {
    id: "gpt-image-2.5-flare",
    label: "GPT Image 2.5 Flare",
    description: "High-detail lighting and complex composition.",
    baseCredits: "from 100 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
  },
  {
    id: "nano-banana",
    label: "Nano Banana",
    description: "Balanced realistic output up to 1K.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
  },
  {
    id: "nano-banana-2-lite",
    label: "Nano Banana 2 Lite",
    description: "Fast lightweight Nano Banana variant.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
  },
  {
    id: "nano-banana-2",
    label: "Nano Banana 2",
    description: "Sharp 4K renders with batch grid options.",
    baseCredits: "from 100 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 4, 9, 16],
    tiers: ["creator", "pro", "business"],
  },
  {
    id: "nano-banana-2.1",
    label: "Nano Banana 2.1",
    description: "Refined coherence up to 4K resolution.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 4, 9, 16],
    tiers: ["creator", "pro", "business"],
  },
  {
    id: "nano-banana-3",
    label: "Nano Banana 3",
    description: "Next-gen realism with up to 16 batch frames.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 4, 9, 16],
    tiers: ["creator", "pro", "business"],
  },
  {
    id: "nano-banana-pro",
    label: "Nano Banana Pro",
    description: "Maximum fidelity studio output (1K–4K).",
    baseCredits: "from 150 credits/img",
    resolutions: ["1k", "2k", "4k"],
    allowedCounts: [1, 4, 9, 16],
    tiers: ["creator", "pro", "business"],
  },
];

export const IMAGE_STYLE_TOOLS = [
  { id: "general", label: "General" },
  { id: "ai-photo-generator", label: "Photography" },
  { id: "ai-art-generator", label: "Fine Art" },
  { id: "ai-anime-generator", label: "Anime" },
  { id: "ai-illustration-generator", label: "Illustration" },
  { id: "ai-character-generator", label: "Character" },
  { id: "ai-fashion-generator", label: "Fashion" },
  { id: "ai-interior-design-generator", label: "Interior" },
  { id: "architecture-generator", label: "Architecture" },
  { id: "ai-landscape-generator", label: "Landscape" },
  { id: "ai-logo-generator", label: "Logo" },
  { id: "ai-icon-generator", label: "Icon" },
  { id: "ai-background-generator", label: "Background" },
  { id: "movie-poster-generator", label: "Movie Poster" },
  { id: "album-cover-generator", label: "Album Cover" },
  { id: "book-cover-generator", label: "Book Cover" },
  { id: "comic-book-generator", label: "Comic Book" },
  { id: "dark-fantasy-ai", label: "Dark Fantasy" },
  { id: "thumbnail-maker", label: "Thumbnail" },
  { id: "ai-sketch-generator", label: "Sketch" },
] as const;

// ─────────────────────────────────────────────────────────────────
// Verified Image Editor Models (from magic-hour@0.108.0 .d.ts)
// ─────────────────────────────────────────────────────────────────
export const IMAGE_EDITOR_MODELS: ImageModelOption[] = [
  {
    id: "default",
    label: "Auto Recommended",
    description: "Best editor selected for your plan.",
    baseCredits: "Plan default",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["free", "creator", "pro", "business"],
    maxAdditionalImages: 2,
  },
  {
    id: "qwen-edit",
    label: "Qwen Edit",
    description: "Fast instruction-based edits with up to 3 inputs.",
    baseCredits: "from 10 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["free", "creator", "pro", "business"],
    maxAdditionalImages: 2,
  },
  {
    id: "qwen-image-2.1",
    label: "Qwen Image 2.1",
    description: "Updated Qwen editing precision.",
    baseCredits: "from 10 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["free", "creator", "pro", "business"],
    maxAdditionalImages: 2,
  },
  {
    id: "flux-2-klein",
    label: "FLUX 2 Klein",
    description: "Supports up to 5 additional reference images.",
    baseCredits: "from 5 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["free", "creator", "pro", "business"],
    maxAdditionalImages: 5,
  },
  {
    id: "flux-3-klein",
    label: "FLUX 3 Klein",
    description: "Fast refined single-reference edit.",
    baseCredits: "from 5 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["free", "creator", "pro", "business"],
    maxAdditionalImages: 1,
  },
  {
    id: "krea-2",
    label: "Krea 2",
    description: "Natural photographic restyling.",
    baseCredits: "from 10 credits/img",
    resolutions: ["640px", "1k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["free", "creator", "pro", "business"],
    maxAdditionalImages: 1,
  },
  {
    id: "gpt-image-2",
    label: "GPT Image 2",
    description: "Multi-reference editing up to 10 total images.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
  {
    id: "gpt-image-2.5-flare",
    label: "GPT Image 2.5 Flare",
    description: "High-precision lighting & multi-image composition.",
    baseCredits: "from 100 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
  {
    id: "nano-banana",
    label: "Nano Banana",
    description: "Consistent realistic edits.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
  {
    id: "nano-banana-2-lite",
    label: "Nano Banana 2 Lite",
    description: "Fast lightweight Nano Banana editing up to 1K.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
  {
    id: "nano-banana-2",
    label: "Nano Banana 2",
    description: "Sharp 1K–4K editing with up to 9 reference images.",
    baseCredits: "from 100 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
  {
    id: "nano-banana-2.1",
    label: "Nano Banana 2.1",
    description: "Upgraded Nano Banana with 4K output.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
  {
    id: "nano-banana-3",
    label: "Nano Banana 3",
    description: "Flagship realistic edits with 9 extra inputs.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
  {
    id: "nano-banana-pro",
    label: "Nano Banana Pro",
    description: "Studio-grade precision edits (1K–4K).",
    baseCredits: "from 150 credits/img",
    resolutions: ["1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
  {
    id: "seedream-v4",
    label: "Seedream v4",
    description: "Creative 4K edits with multi-image support.",
    baseCredits: "from 40 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
  {
    id: "seedream-v4.5",
    label: "Seedream v4.5",
    description: "Enhanced Seedream fidelity up to 4K.",
    baseCredits: "from 50 credits/img",
    resolutions: ["640px", "1k", "2k", "4k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
  {
    id: "seedream-v5-flash",
    label: "Seedream v5 Flash",
    description: "Rapid creative editing.",
    baseCredits: "from 30 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
  {
    id: "seedream-v5-pro",
    label: "Seedream v5 Pro",
    description: "Pro-grade artistic control.",
    baseCredits: "from 75 credits/img",
    resolutions: ["640px", "1k", "2k"],
    allowedCounts: [1, 2, 3, 4],
    tiers: ["creator", "pro", "business"],
    maxAdditionalImages: 9,
  },
];

// ─────────────────────────────────────────────────────────────────
// Verified Video Models (from magic-hour@0.108.0 .d.ts)
// ─────────────────────────────────────────────────────────────────
export type VideoResolution = "360p" | "480p" | "720p" | "1080p" | "4k";
export type VideoAspectRatio = "16:9" | "9:16" | "1:1";

export interface VideoModelOption {
  id: string;
  label: string;
  description: string;
  aspectRatios: VideoAspectRatio[];
  resolutions: VideoResolution[];
  audioSupport: "none" | "included" | "extra";
  minDuration: number;
  maxDuration: number;
  allowedDurations?: number[];
  promptMaxLength: number;
  supportsEndFrame: boolean;
}

export const VIDEO_MODELS: VideoModelOption[] = [
  {
    id: "default",
    label: "Auto Recommended",
    description: "Selects optimal model based on your plan & settings.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p", "1080p"],
    audioSupport: "included",
    minDuration: 3,
    maxDuration: 10,
    promptMaxLength: 2500,
    supportsEndFrame: true,
  },
  {
    id: "ltx-2.5",
    label: "LTX 2.5",
    description: "Fastest for general scenes, long clips, and native audio.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p", "1080p"],
    audioSupport: "included",
    minDuration: 1,
    maxDuration: 60,
    promptMaxLength: 10000,
    supportsEndFrame: true,
  },
  {
    id: "seedance-2.5",
    label: "Seedance 2.5",
    description: "Premium realism, fine detail, and natural motion.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p", "1080p", "4k"],
    audioSupport: "included",
    minDuration: 4,
    maxDuration: 30,
    promptMaxLength: 10000,
    supportsEndFrame: true,
  },
  {
    id: "seedance-2.0",
    label: "Seedance 2.0",
    description: "Reference-led clips with precise subject control.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p", "1080p", "4k"],
    audioSupport: "included",
    minDuration: 4,
    maxDuration: 15,
    promptMaxLength: 10000,
    supportsEndFrame: true,
  },
  {
    id: "seedance-2.0-fast",
    label: "Seedance 2.0 Fast",
    description: "Quick clips with consistent motion and free audio.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p"],
    audioSupport: "included",
    minDuration: 4,
    maxDuration: 15,
    promptMaxLength: 10000,
    supportsEndFrame: true,
  },
  {
    id: "seedance-2.0-mini",
    label: "Seedance 2.0 Mini",
    description: "Lightweight fast iteration with audio.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p"],
    audioSupport: "included",
    minDuration: 4,
    maxDuration: 15,
    promptMaxLength: 10000,
    supportsEndFrame: false,
  },
  {
    id: "seedance-1.5",
    label: "Seedance 1.5",
    description: "Smooth consistent motion with end-frame control.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p", "1080p"],
    audioSupport: "extra",
    minDuration: 4,
    maxDuration: 12,
    promptMaxLength: 10000,
    supportsEndFrame: true,
  },
  {
    id: "kling-4.5-preview",
    label: "Kling 4.5 Preview",
    description: "Up to 45s with native dialogue, music & SFX.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "1080p"],
    audioSupport: "included",
    minDuration: 3,
    maxDuration: 45,
    promptMaxLength: 16000,
    supportsEndFrame: true,
  },
  {
    id: "kling-4.0",
    label: "Kling 4.0",
    description: "Cinematic videos with optional audio up to 30s.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["720p", "1080p"],
    audioSupport: "included",
    minDuration: 3,
    maxDuration: 30,
    promptMaxLength: 10000,
    supportsEndFrame: true,
  },
  {
    id: "kling-3.0",
    label: "Kling 3.0",
    description: "Cinematic storytelling up to 4K resolution.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["720p", "1080p", "4k"],
    audioSupport: "extra",
    minDuration: 3,
    maxDuration: 15,
    promptMaxLength: 2500,
    supportsEndFrame: true,
  },
  {
    id: "kling-2.6",
    label: "Kling 2.6",
    description: "Action, motion blur, and controlled camera moves.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["720p", "1080p"],
    audioSupport: "none",
    minDuration: 5,
    maxDuration: 10,
    allowedDurations: [5, 10],
    promptMaxLength: 2500,
    supportsEndFrame: true,
  },
  {
    id: "veo3.1",
    label: "Veo 3.1",
    description: "Expressive realism with optional audio.",
    aspectRatios: ["16:9", "9:16"],
    resolutions: ["720p", "1080p"],
    audioSupport: "extra",
    minDuration: 4,
    maxDuration: 56,
    allowedDurations: [4, 6, 8, 16, 24, 32, 40, 48, 56],
    promptMaxLength: 2500,
    supportsEndFrame: true,
  },
  {
    id: "veo3.1-lite",
    label: "Veo 3.1 Lite",
    description: "Balanced Veo realism at lower credit cost.",
    aspectRatios: ["16:9", "9:16"],
    resolutions: ["720p", "1080p"],
    audioSupport: "extra",
    minDuration: 4,
    maxDuration: 56,
    allowedDurations: [4, 6, 8, 16, 24, 32, 40, 48, 56],
    promptMaxLength: 2500,
    supportsEndFrame: true,
  },
  {
    id: "gemini-omni-1.2",
    label: "Gemini Omni 1.2",
    description: "Precise clips up to 15s and 4K output.",
    aspectRatios: ["16:9", "9:16"],
    resolutions: ["360p", "720p", "1080p", "4k"],
    audioSupport: "included",
    minDuration: 3,
    maxDuration: 15,
    promptMaxLength: 10000,
    supportsEndFrame: true,
  },
  {
    id: "minimax-h3",
    label: "MiniMax H3",
    description: "Longer clips with native audio & 20k prompt limit.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p", "1080p"],
    audioSupport: "included",
    minDuration: 1,
    maxDuration: 30,
    promptMaxLength: 20000,
    supportsEndFrame: true,
  },
  {
    id: "happywan",
    label: "HappyWan",
    description: "Clips up to 45s with native audio & end frame.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p", "1080p"],
    audioSupport: "included",
    minDuration: 2,
    maxDuration: 45,
    promptMaxLength: 10000,
    supportsEndFrame: true,
  },
  {
    id: "wan-3.0",
    label: "Wan 3.0",
    description: "High-quality video with native audio up to 30s.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p", "1080p"],
    audioSupport: "included",
    minDuration: 2,
    maxDuration: 30,
    promptMaxLength: 10000,
    supportsEndFrame: true,
  },
  {
    id: "wan-2.2",
    label: "Wan 2.2",
    description: "Strong physical motion and camera dynamics.",
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p", "1080p"],
    audioSupport: "none",
    minDuration: 3,
    maxDuration: 15,
    allowedDurations: [3, 4, 5, 6, 7, 8, 9, 10, 15],
    promptMaxLength: 10000,
    supportsEndFrame: false,
  },
];

export const ALLOWED_EXTENSIONS: Record<AssetType, readonly string[]> = {
  image: [
    "png",
    "jpg",
    "jpeg",
    "jpe",
    "jfif",
    "heic",
    "heif",
    "webp",
    "avif",
    "jp2",
    "tiff",
    "tif",
    "bmp",
  ],
  video: ["mp4", "m4v", "mov", "webm", "gif"],
  audio: [
    "mp3",
    "wav",
    "aac",
    "flac",
    "webm",
    "weba",
    "m4a",
    "opus",
    "ogg",
    "oga",
    "aiff",
    "amr",
  ],
};

export const ACCEPT_MIME: Record<AssetType, string> = {
  image: "image/png,image/jpeg,image/webp,image/avif,image/heic,image/heif,image/bmp,image/tiff",
  video: "video/mp4,video/quicktime,video/webm,video/x-m4v",
  audio: "audio/mpeg,audio/wav,audio/aac,audio/flac,audio/mp4,audio/ogg,audio/webm,audio/opus",
};

export const CLIENT_MAX_UPLOAD_MB: Record<AssetType, number> = {
  image: 20,
  video: 100,
  audio: 30,
};

export function findImageGenModel(id?: string): ImageModelOption {
  return IMAGE_GEN_MODELS.find((m) => m.id === id) ?? IMAGE_GEN_MODELS[0];
}

export function findImageEditorModel(id?: string): ImageModelOption {
  return IMAGE_EDITOR_MODELS.find((m) => m.id === id) ?? IMAGE_EDITOR_MODELS[0];
}

export function findVideoModel(id?: string): VideoModelOption {
  return VIDEO_MODELS.find((m) => m.id === id) ?? VIDEO_MODELS[0];
}
