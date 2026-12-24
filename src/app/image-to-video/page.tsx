"use client";

import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Clapperboard, Loader2, Volume2 } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { CreditEstimatePill } from "@/components/studio/credit-estimate-pill";
import { FileDropzone } from "@/components/studio/file-dropzone";
import { OutputStage } from "@/components/studio/output-stage";
import { WorkspaceLayout } from "@/components/studio/workspace-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useGeneration } from "@/hooks/use-generation";
import { usePersistedUpload } from "@/hooks/use-persisted-upload";
import {
  VIDEO_MODELS,
  findVideoModel,
  type VideoResolution,
} from "@/lib/catalog";
import { consumeToolHandoff } from "@/lib/client/handoff";
import { imageToVideoSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

type FormValues = z.input<typeof imageToVideoSchema>;

export default function ImageToVideoPage() {
  const { state, isBusy, run, stopPolling } = useGeneration();
  const {
    asset: startImage,
    setAsset: setStartImage,
    hydrated,
  } = usePersistedUpload("i2v:start", "image");
  const { asset: endImage, setAsset: setEndImage } = usePersistedUpload(
    "i2v:end",
    "image",
  );

  const form = useForm<FormValues>({
    resolver: zodResolver(imageToVideoSchema),
    defaultValues: {
      tool: "image-to-video",
      name: "",
      prompt: "",
      model: "ltx-2.5",
      resolution: "480p",
      endSeconds: 5,
      audio: false,
      imageFilePath: "",
      endImageFilePath: "",
    },
  });

  const watchedModel = form.watch("model") ?? "ltx-2.5";
  const watchedResolution = form.watch("resolution") ?? "480p";
  const watchedDuration = form.watch("endSeconds") ?? 5;
  const watchedAudio = form.watch("audio") ?? false;
  const watchedPrompt = form.watch("prompt") ?? "";

  const activeModel = findVideoModel(watchedModel);

  useEffect(() => {
    if (
      !activeModel.resolutions.includes(watchedResolution as VideoResolution)
    ) {
      form.setValue("resolution", activeModel.resolutions[0]);
    }
    if (activeModel.audioSupport === "none" && watchedAudio) {
      form.setValue("audio", false);
    }
    if (activeModel.allowedDurations) {
      if (!activeModel.allowedDurations.includes(watchedDuration)) {
        form.setValue("endSeconds", activeModel.allowedDurations[0]);
      }
    } else if (
      watchedDuration < activeModel.minDuration ||
      watchedDuration > activeModel.maxDuration
    ) {
      form.setValue(
        "endSeconds",
        Math.min(activeModel.maxDuration, Math.max(activeModel.minDuration, 5)),
      );
    }
  }, [activeModel, form, watchedAudio, watchedDuration, watchedResolution]);

  // Accept handoff from Text-to-Image / Editor / History
  useEffect(() => {
    if (!hydrated) return;
    const id = window.requestAnimationFrame(() => {
      const handoff = consumeToolHandoff("image-to-video");
      if (handoff?.assetUrl) {
        setStartImage({
          id: `handoff:${Date.now()}`,
          path: handoff.assetUrl,
          previewUrl: handoff.assetUrl,
          remoteUrl: handoff.assetUrl,
          name: handoff.assetLabel || "Studio image",
        });
        form.setValue("imageFilePath", handoff.assetUrl);
      }
      if (handoff?.params) {
        const p = handoff.params;
        if (typeof p.prompt === "string") form.setValue("prompt", p.prompt);
        if (typeof p.model === "string")
          form.setValue("model", p.model as FormValues["model"]);
        if (typeof p.resolution === "string")
          form.setValue("resolution", p.resolution as FormValues["resolution"]);
        if (typeof p.endSeconds === "number")
          form.setValue("endSeconds", p.endSeconds);
        if (typeof p.audio === "boolean") form.setValue("audio", p.audio);
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [form, hydrated, setStartImage]);

  const onSubmit = async (values: FormValues) => {
    if (!startImage) {
      toast.error("Please upload a starting image frame.");
      return;
    }
    const parsed = imageToVideoSchema.parse({
      ...values,
      imageFilePath: startImage.path,
      endImageFilePath:
        activeModel.supportsEndFrame && endImage ? endImage.path : "",
    });
    await run(parsed, {
      tool: "image-to-video",
      name: parsed.name || undefined,
      prompt: parsed.prompt || undefined,
      model: parsed.model,
      resolution: parsed.resolution,
      durationSeconds: parsed.endSeconds,
      params: { ...parsed },
    });
  };

  return (
    <WorkspaceLayout
      tool="image-to-video"
      controls={
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <FileDropzone
            label="Start Frame"
            type="image"
            required
            value={startImage}
            disabled={isBusy}
            onChange={(asset) => {
              setStartImage(asset);
              form.setValue("imageFilePath", asset?.path ?? "", {
                shouldValidate: true,
              });
            }}
          />

          {activeModel.supportsEndFrame && (
            <FileDropzone
              label="End Frame (Optional)"
              hint="Guide the final frame of the clip"
              type="image"
              compact
              value={endImage}
              disabled={isBusy}
              onChange={(asset) => {
                setEndImage(asset);
                form.setValue("endImageFilePath", asset?.path ?? "");
              }}
            />
          )}

          {/* Motion prompt */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="i2v-prompt">Motion Prompt (Optional)</Label>
              <span className="font-mono text-[10px] text-muted-foreground">
                {watchedPrompt.length.toLocaleString()} /{" "}
                {activeModel.promptMaxLength.toLocaleString()}
              </span>
            </div>
            <Textarea
              id="i2v-prompt"
              placeholder="Describe camera movement, motion intensity, wind, lighting shifts..."
              disabled={isBusy}
              className="min-h-22"
              {...form.register("prompt")}
            />
          </div>

          {/* Model */}
          <div className="space-y-2">
            <Label>Model</Label>
            <Controller
              control={form.control}
              name="model"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={isBusy}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {VIDEO_MODELS.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        <div className="flex flex-col text-left">
                          <span className="font-medium">{m.label}</span>
                          <span className="text-[10px] text-muted-foreground">
                            {m.resolutions.join(", ")} · {m.minDuration}–
                            {m.maxDuration}s
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          {/* Resolution */}
          <div className="space-y-2">
            <Label>Resolution</Label>
            <div className="grid grid-cols-4 gap-2">
              {activeModel.resolutions.map((res) => (
                <button
                  key={res}
                  type="button"
                  disabled={isBusy}
                  onClick={() => form.setValue("resolution", res)}
                  className={cn(
                    "rounded-lg border py-2 text-xs font-mono font-medium transition-all cursor-pointer",
                    watchedResolution === res
                      ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                      : "border-border bg-background/40 text-muted-foreground hover:border-primary/40",
                  )}
                >
                  {res}
                </button>
              ))}
            </div>
          </div>

          {/* Duration */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label>Duration</Label>
              <span className="font-mono text-xs font-semibold">
                {watchedDuration}s
              </span>
            </div>
            {activeModel.allowedDurations ? (
              <div className="flex flex-wrap gap-2">
                {activeModel.allowedDurations.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={isBusy}
                    onClick={() => form.setValue("endSeconds", sec)}
                    className={cn(
                      "h-8 min-w-11 rounded-lg border px-2.5 font-mono text-xs font-medium cursor-pointer",
                      watchedDuration === sec
                        ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                        : "border-border bg-background/40 text-muted-foreground hover:border-primary/40",
                    )}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            ) : (
              <Controller
                control={form.control}
                name="endSeconds"
                render={({ field }) => (
                  <Slider
                    min={activeModel.minDuration}
                    max={Math.min(activeModel.maxDuration, 30)}
                    step={1}
                    disabled={isBusy}
                    value={[field.value ?? 5]}
                    onValueChange={(v) => field.onChange(v[0] ?? 5)}
                  />
                )}
              />
            )}
          </div>

          {activeModel.audioSupport !== "none" && (
            <div className="flex items-center justify-between rounded-xl border border-border bg-background/40 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-cyan-500" />
                <span className="text-xs font-semibold text-foreground">
                  Native Audio
                </span>
                <Badge
                  variant={
                    activeModel.audioSupport === "included"
                      ? "success"
                      : "warning"
                  }
                  className="text-[9px]"
                >
                  {activeModel.audioSupport === "included"
                    ? "Included"
                    : "Extra"}
                </Badge>
              </div>
              <Controller
                control={form.control}
                name="audio"
                render={({ field }) => (
                  <Switch
                    checked={Boolean(field.value)}
                    onCheckedChange={field.onChange}
                    disabled={isBusy}
                  />
                )}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="i2v-name">Project Name (Optional)</Label>
            <Input
              id="i2v-name"
              placeholder="e.g. Hero Shot Animation"
              disabled={isBusy}
              {...form.register("name")}
            />
          </div>

          <CreditEstimatePill
            tool="image-to-video"
            model={watchedModel}
            resolution={watchedResolution}
            endSeconds={watchedDuration}
            audio={watchedAudio}
          />

          <Button
            type="submit"
            variant="glow"
            size="lg"
            className="w-full"
            disabled={isBusy || !startImage}
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Animating...
              </>
            ) : (
              <>
                <Clapperboard className="h-4 w-4" />
                Animate Image
              </>
            )}
          </Button>
        </form>
      }
      stage={
        <OutputStage
          tool="image-to-video"
          state={state}
          onStopPolling={stopPolling}
          onRegenerate={() => void form.handleSubmit(onSubmit)()}
          onSelectPrompt={(prompt) => form.setValue("prompt", prompt)}
        />
      }
    />
  );
}
