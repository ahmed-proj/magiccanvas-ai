import {
  Clapperboard,
  Eraser,
  Film,
  ImagePlus,
  Maximize2,
  Mic,
  ScanFace,
  Shirt,
  Sparkles,
  UserRoundCheck,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import type { ToolId } from "@/lib/types";

export const TOOL_ICONS: Record<ToolId, LucideIcon> = {
  "ai-image-generator": ImagePlus,
  "text-to-video": Film,
  "image-to-video": Clapperboard,
  "ai-image-editor": Wand2,
  "face-swap-photo": ScanFace,
  "face-swap": UserRoundCheck,
  "ai-clothes-changer": Shirt,
  "image-background-remover": Eraser,
  "ai-image-upscaler": Maximize2,
  "lip-sync": Mic,
};

export const ACCENT_STYLES: Record<
  "violet" | "cyan" | "emerald" | "amber" | "rose" | "indigo",
  { bg: string; text: string; ring: string; gradient: string }
> = {
  violet: {
    bg: "bg-violet-500/12",
    text: "text-violet-600 dark:text-violet-400",
    ring: "ring-violet-500/20",
    gradient: "from-violet-600 to-indigo-600",
  },
  cyan: {
    bg: "bg-cyan-500/12",
    text: "text-cyan-600 dark:text-cyan-400",
    ring: "ring-cyan-500/20",
    gradient: "from-cyan-500 to-blue-600",
  },
  indigo: {
    bg: "bg-indigo-500/12",
    text: "text-indigo-600 dark:text-indigo-400",
    ring: "ring-indigo-500/20",
    gradient: "from-indigo-500 to-violet-600",
  },
  emerald: {
    bg: "bg-emerald-500/12",
    text: "text-emerald-600 dark:text-emerald-400",
    ring: "ring-emerald-500/20",
    gradient: "from-emerald-500 to-teal-600",
  },
  amber: {
    bg: "bg-amber-500/12",
    text: "text-amber-600 dark:text-amber-400",
    ring: "ring-amber-500/20",
    gradient: "from-amber-500 to-orange-500",
  },
  rose: {
    bg: "bg-rose-500/12",
    text: "text-rose-600 dark:text-rose-400",
    ring: "ring-rose-500/20",
    gradient: "from-rose-500 to-pink-600",
  },
};

export function BrandMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 text-white shadow-md shadow-violet-600/25 shrink-0 ${className}`}
    >
      <Sparkles className="h-4 w-4" />
    </div>
  );
}
