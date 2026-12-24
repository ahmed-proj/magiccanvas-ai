"use client";

import { useEffect, useState } from "react";
import { Loader2, Maximize2 } from "lucide-react";
import { toast } from "sonner";
import { CreditEstimatePill } from "@/components/studio/credit-estimate-pill";
import { FileDropzone } from "@/components/studio/file-dropzone";
import { OutputStage } from "@/components/studio/output-stage";
import { WorkspaceLayout } from "@/components/studio/workspace-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useGeneration } from "@/hooks/use-generation";
import { usePersistedUpload } from "@/hooks/use-persisted-upload";
import { consumeToolHandoff } from "@/lib/client/handoff";
import { imageUpscalerSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

const MODES = [
  {
    id: "preserve",
    label: "Preserve",
    desc: "Fastest faithful upscale (1× credit multiplier)",
  },
  {
    id: "balanced",
    label: "Balanced",
    desc: "Natural enhancement with crisp detail (2×)",
  },
  {
    id: "creative",
    label: "Creative",
    desc: "Re-imagines fine textures guided by prompt (2×)",
  },
] as const;

export default function ImageUpscalerPage() {
  const { state, isBusy, run, stopPolling } = useGeneration();
  const {
    asset: image,
    setAsset: setImage,
    hydrated,
  } = usePersistedUpload("upscaler:image", "image");
  const [scaleFactor, setScaleFactor] = useState<2 | 4>(2);
  const [mode, setMode] = useState<"preserve" | "balanced" | "creative">(
    "balanced"
  );
  const [prompt, setPrompt] = useState("");
  const [name, setName] = useState("");

  useEffect(() => {
    if (!hydrated) return;
    const id = window.requestAnimationFrame(() => {
      const handoff = consumeToolHandoff("ai-image-upscaler");
      if (handoff?.assetUrl) {
        setImage({
          id: `handoff:${Date.now()}`,
          path: handoff.assetUrl,
          previewUrl: handoff.assetUrl,
          remoteUrl: handoff.assetUrl,
          name: handoff.assetLabel || "Studio image",
        });
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [hydrated, setImage]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!image) {
      toast.error("Please upload an image to upscale.");
      return;
    }
    const parsed = imageUpscalerSchema.safeParse({
      tool: "ai-image-upscaler",
      name: name || undefined,
      imageFilePath: image.path,
      scaleFactor,
      mode,
      prompt: mode === "creative" && prompt.trim() ? prompt.trim() : undefined,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "Invalid upscale settings.");
      return;
    }
    await run(parsed.data, {
      tool: "ai-image-upscaler",
      name: parsed.data.name || undefined,
      prompt: parsed.data.prompt,
      params: parsed.data,
    });
  };

  return (
    <WorkspaceLayout
      tool="ai-image-upscaler"
      controls={
        <form onSubmit={handleSubmit} className="space-y-5">
          <FileDropzone
            label="Image to Upscale"
            hint="Up to 4096px per side"
            type="image"
            required
            value={image}
            disabled={isBusy}
            onChange={setImage}
          />

          <div className="space-y-2">
            <Label>Scale Factor</Label>
            <div className="grid grid-cols-2 gap-2.5">
              {([2, 4] as const).map((factor) => (
                <button
                  key={factor}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setScaleFactor(factor)}
                  className={cn(
                    "rounded-xl border py-3 text-center transition-all cursor-pointer",
                    scaleFactor === factor
                      ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                      : "border-border bg-background/40 text-muted-foreground hover:border-primary/40"
                  )}
                >
                  <div className="font-mono text-base font-bold">{factor}×</div>
                  <div className="text-[10px] opacity-80">
                    {factor === 2 ? "All plans" : "Paid / Credit Pack"}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Enhancement Mode</Label>
            <div className="space-y-2">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setMode(m.id)}
                  className={cn(
                    "flex w-full flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer",
                    mode === m.id
                      ? "border-primary bg-primary/12 text-foreground"
                      : "border-border bg-background/40 text-muted-foreground hover:border-primary/40"
                  )}
                >
                  <span className="text-xs font-semibold">{m.label}</span>
                  <span className="text-[11px] opacity-80">{m.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {mode === "creative" && (
            <div className="space-y-2">
              <Label htmlFor="upscale-prompt">Guiding Prompt (Optional)</Label>
              <Textarea
                id="upscale-prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Guide added texture details, e.g. crisp fabric weave, sharp pores..."
                className="min-h-[80px]"
                disabled={isBusy}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="up-name">Project Name (Optional)</Label>
            <Input
              id="up-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Print Resolution Master"
              disabled={isBusy}
            />
          </div>

          <CreditEstimatePill
            tool="ai-image-upscaler"
            scaleFactor={scaleFactor}
            mode={mode}
          />

          <Button
            type="submit"
            variant="glow"
            size="lg"
            className="w-full"
            disabled={isBusy || !image}
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Upscaling...
              </>
            ) : (
              <>
                <Maximize2 className="h-4 w-4" />
                Upscale {scaleFactor}×
              </>
            )}
          </Button>
        </form>
      }
      stage={
        <OutputStage
          tool="ai-image-upscaler"
          state={state}
          onStopPolling={stopPolling}
          onRegenerate={() =>
            void handleSubmit({ preventDefault: () => {} } as React.FormEvent)
          }
        />
      }
    />
  );
}
