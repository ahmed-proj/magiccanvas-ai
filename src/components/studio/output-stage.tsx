"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Clapperboard,
  Download,
  Eraser,
  ExternalLink,
  ImageOff,
  Loader2,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Wand2,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import type { GenerationState } from "@/hooks/use-generation";
import { TOOL_CATALOG } from "@/lib/catalog";
import { buildDownloadHref } from "@/lib/client/api";
import { setToolHandoff } from "@/lib/client/handoff";
import type { ToolId } from "@/lib/types";
import {
  buildDownloadFilename,
  cn,
  formatCredits,
  formatDuration,
  formatExpiryStatus,
} from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ACCENT_STYLES, TOOL_ICONS } from "./tool-icons";

interface OutputStageProps {
  tool: ToolId;
  state: GenerationState;
  onStopPolling: () => void;
  onRegenerate?: () => void;
  onSelectPrompt?: (prompt: string) => void;
  checkerboard?: boolean;
  outputLabel?: string;
}

const STEPS = [
  { id: "submitting", label: "Submitting" },
  { id: "queued", label: "Queued" },
  { id: "rendering", label: "Rendering" },
  { id: "complete", label: "Ready" },
] as const;

export function OutputStage({
  tool,
  state,
  onStopPolling,
  onRegenerate,
  onSelectPrompt,
  checkerboard = false,
  outputLabel,
}: OutputStageProps) {
  const router = useRouter();
  const entry = TOOL_CATALOG[tool];
  const Icon = TOOL_ICONS[tool];
  const accent = ACCENT_STYLES[entry.accent];

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});

  const downloads = state.result?.downloads ?? [];
  const activeStepIndex =
    state.phase === "submitting"
      ? 0
      : state.status === "queued"
        ? 1
        : state.status === "rendering"
          ? 2
          : state.phase === "complete"
            ? 3
            : -1;

  const handleSendTo = (targetTool: ToolId, assetUrl: string) => {
    setToolHandoff({
      targetTool,
      assetUrl,
      assetLabel: `${entry.label} output`,
    });
    toast.success(`Sent to ${TOOL_CATALOG[targetTool].label}`);
    router.push(TOOL_CATALOG[targetTool].href);
  };

  // ── Idle Empty State ───────────────────────────────────────────
  if (state.phase === "idle") {
    return (
      <div className="studio-canvas-grid relative flex min-h-[480px] lg:min-h-[600px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-border bg-card/50 p-6 sm:p-10 text-center">
        <div
          className={cn(
            "mb-5 flex h-16 w-16 items-center justify-center rounded-2xl ring-1 shadow-lg",
            accent.bg,
            accent.text,
            accent.ring
          )}
        >
          <Icon className="h-7 w-7" />
        </div>

        <h3 className="font-display text-xl font-semibold tracking-tight text-foreground">
          {outputLabel || `Your ${entry.kind} canvas awaits`}
        </h3>
        <p className="mt-2 max-w-md text-sm text-muted-foreground leading-relaxed">
          {entry.description} Configure your parameters on the left and click
          Generate to render live via Magic Hour.
        </p>

        {entry.samplePrompts && onSelectPrompt && (
          <div className="mt-7 w-full max-w-lg space-y-2.5">
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Sparkles className="h-3 w-3 text-primary" />
              Try a starter prompt
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {entry.samplePrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSelectPrompt(prompt)}
                  className="rounded-xl border border-border bg-card/90 p-3 text-left text-xs leading-relaxed text-muted-foreground hover:border-primary/40 hover:text-foreground hover:bg-secondary/60 transition-all cursor-pointer line-clamp-3"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Submitting / Polling Active State ──────────────────────────
  if (state.phase === "submitting" || state.phase === "polling") {
    return (
      <div className="relative flex min-h-[480px] lg:min-h-[600px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-border bg-card p-6 sm:p-10">
        <div className="animate-shimmer pointer-events-none absolute inset-0 opacity-60" />

        <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center space-y-6">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/25">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>

          <div className="space-y-1.5">
            <h3 className="font-display text-lg font-semibold text-foreground">
              {state.phase === "submitting"
                ? "Submitting job to Magic Hour..."
                : state.status === "queued"
                  ? "Queued — waiting for GPU worker"
                  : `Rendering your ${entry.kind}...`}
            </h3>
            <p className="text-xs text-muted-foreground">
              Elapsed{" "}
              <span className="font-mono font-medium text-foreground">
                {formatDuration(state.elapsedSeconds)}
              </span>
              {state.pollAttempt > 0 && (
                <>
                  {" "}
                  · Poll #{state.pollAttempt}
                </>
              )}
              {state.creditsCharged > 0 && (
                <>
                  {" "}
                  · {formatCredits(state.creditsCharged)} credits reserved
                </>
              )}
            </p>
          </div>

          {/* Real-time status steps */}
          <div className="grid w-full grid-cols-4 gap-2">
            {STEPS.map((step, idx) => {
              const done = idx < activeStepIndex;
              const current = idx === activeStepIndex;
              return (
                <div key={step.id} className="space-y-1.5">
                  <div
                    className={cn(
                      "h-1.5 w-full rounded-full transition-colors",
                      done
                        ? "bg-primary"
                        : current
                          ? "bg-primary/60 animate-pulse"
                          : "bg-secondary"
                    )}
                  />
                  <div
                    className={cn(
                      "text-[10px] font-medium",
                      current || done
                        ? "text-foreground"
                        : "text-muted-foreground/70"
                    )}
                  >
                    {step.label}
                  </div>
                </div>
              );
            })}
          </div>

          {state.projectId && (
            <div className="rounded-lg border border-border bg-background/70 px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
              Project ID: {state.projectId}
            </div>
          )}

          <Button variant="outline" size="sm" onClick={onStopPolling}>
            <Square className="h-3 w-3" />
            Stop waiting
          </Button>
          <p className="text-[11px] text-muted-foreground">
            Results are saved automatically to your local History.
          </p>
        </div>
      </div>
    );
  }

  // ── Error / Canceled State ─────────────────────────────────────
  if (state.phase === "error" || state.phase === "canceled") {
    return (
      <div className="flex min-h-[480px] lg:min-h-[600px] flex-col items-center justify-center rounded-2xl border border-destructive/25 bg-destructive/5 p-6 sm:p-10 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/15 text-destructive">
          <AlertCircle className="h-7 w-7" />
        </div>
        <h3 className="font-display text-lg font-semibold text-foreground">
          {state.phase === "canceled"
            ? "Generation canceled"
            : "Generation could not finish"}
        </h3>
        <p className="mt-2 max-w-md text-sm text-muted-foreground leading-relaxed">
          {state.errorMessage || "An unexpected error occurred."}
        </p>
        {state.errorCode && (
          <Badge variant="danger" className="mt-3 font-mono text-[10px]">
            {state.errorCode}
          </Badge>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {onRegenerate && (
            <Button onClick={onRegenerate}>
              <RotateCcw className="h-4 w-4" />
              Try again
            </Button>
          )}
        </div>
      </div>
    );
  }

  // ── Complete Media Stage ───────────────────────────────────────
  const firstExpiry = downloads[0]?.expiresAt;
  const expiryInfo = formatExpiryStatus(firstExpiry);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.99 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.25 }}
      className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
    >
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          <span className="text-sm font-semibold text-foreground">
            {entry.label} Complete
          </span>
          <Badge variant={expiryInfo.expired ? "danger" : "secondary"}>
            <Clock className="h-3 w-3" />
            {expiryInfo.label}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          {onRegenerate && (
            <Button variant="outline" size="sm" onClick={onRegenerate}>
              <RefreshCw className="h-3.5 w-3.5" />
              Regenerate
            </Button>
          )}
        </div>
      </div>

      {/* Media gallery / player */}
      <div
        className={cn(
          "p-4 sm:p-5",
          checkerboard && entry.kind === "image"
            ? "bg-checkerboard"
            : "bg-muted/25"
        )}
      >
        {downloads.length === 0 ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 text-center text-muted-foreground">
            <ImageOff className="h-8 w-8" />
            <p className="text-sm">No downloadable outputs returned.</p>
          </div>
        ) : entry.kind === "video" ? (
          <div className="space-y-4">
            {downloads.map((item, idx) => {
              const filename = buildDownloadFilename(
                state.result?.name ?? undefined,
                tool,
                idx,
                item.url
              );
              const isBroken = brokenUrls[item.url];

              return (
                <div key={item.url} className="space-y-3">
                  {isBroken ? (
                    <div className="flex min-h-[300px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card p-6 text-center">
                      <ImageOff className="h-8 w-8 text-muted-foreground" />
                      <p className="text-sm font-medium text-foreground">
                        Video link expired or unavailable
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Visit History to refresh this project from Magic Hour.
                      </p>
                    </div>
                  ) : (
                    <video
                      src={item.url}
                      controls
                      autoPlay
                      loop
                      playsInline
                      onError={() =>
                        setBrokenUrls((prev) => ({ ...prev, [item.url]: true }))
                      }
                      className="max-h-[560px] w-full rounded-xl bg-black object-contain shadow-lg"
                    />
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild size="sm">
                      <a
                        href={buildDownloadHref(item.url, filename)}
                        download={filename}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download Video
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={item.url} target="_blank" rel="noreferrer">
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open Original
                      </a>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className={cn(
              "grid gap-4",
              downloads.length === 1
                ? "grid-cols-1"
                : downloads.length === 2
                  ? "grid-cols-1 sm:grid-cols-2"
                  : "grid-cols-1 sm:grid-cols-2"
            )}
          >
            {downloads.map((item, idx) => {
              const filename = buildDownloadFilename(
                state.result?.name ?? undefined,
                tool,
                idx,
                item.url
              );
              const isBroken = brokenUrls[item.url];

              return (
                <div
                  key={item.url}
                  className={cn(
                    "group relative overflow-hidden rounded-xl border border-border bg-card shadow-sm",
                    checkerboard && "bg-checkerboard"
                  )}
                >
                  {isBroken ? (
                    <div className="flex aspect-square flex-col items-center justify-center gap-2 p-6 text-center">
                      <ImageOff className="h-7 w-7 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">
                        Image link expired. Refresh from History.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.url}
                        alt={`${entry.label} result ${idx + 1}`}
                        onClick={() => setLightboxUrl(item.url)}
                        onError={() =>
                          setBrokenUrls((prev) => ({
                            ...prev,
                            [item.url]: true,
                          }))
                        }
                        className="max-h-[560px] w-full cursor-zoom-in object-contain mx-auto"
                      />
                      <button
                        type="button"
                        onClick={() => setLightboxUrl(item.url)}
                        className="absolute right-2.5 top-2.5 rounded-lg bg-black/60 p-1.5 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 cursor-pointer"
                        aria-label="Zoom preview"
                      >
                        <ZoomIn className="h-4 w-4" />
                      </button>
                    </>
                  )}

                  {/* Per-image action bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card/95 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button asChild size="sm">
                        <a
                          href={buildDownloadHref(item.url, filename)}
                          download={filename}
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </a>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSendTo("image-to-video", item.url)}
                        title="Animate this image into a video"
                      >
                        <Clapperboard className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Animate</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSendTo("ai-image-editor", item.url)}
                        title="Edit this image"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSendTo("ai-image-upscaler", item.url)}
                        title="Upscale 2x or 4x"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          handleSendTo("image-background-remover", item.url)
                        }
                        title="Remove background"
                      >
                        <Eraser className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Metadata footer */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-border bg-muted/20 px-4 py-2.5 text-[11px] text-muted-foreground">
        {state.projectId && (
          <span className="font-mono">ID: {state.projectId}</span>
        )}
        <span>
          Charged:{" "}
          <strong className="font-mono text-foreground">
            {formatCredits(state.creditsCharged)}
          </strong>{" "}
          credits
        </span>
        {state.result?.width && state.result?.height && (
          <span className="font-mono">
            {state.result.width}×{state.result.height}
          </span>
        )}
        {state.result?.fps && state.result.fps > 0 && (
          <span className="font-mono">{state.result.fps} fps</span>
        )}
        <span>Rendered in {formatDuration(state.elapsedSeconds)}</span>
      </div>

      {/* Fullscreen Lightbox */}
      <Dialog
        open={Boolean(lightboxUrl)}
        onOpenChange={(open) => !open && setLightboxUrl(null)}
      >
        <DialogContent className="max-w-5xl bg-black/95 border-white/10 p-3">
          <DialogTitle className="sr-only">Full resolution preview</DialogTitle>
          {lightboxUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={lightboxUrl}
              alt="Full resolution output"
              className="max-h-[85vh] w-full rounded-xl object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
