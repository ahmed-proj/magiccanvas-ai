"use client";

import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Film, Loader2, Volume2 } from "lucide-react";
import type { z } from "zod";
import { AspectRatioPicker } from "@/components/studio/aspect-ratio-picker";
import { CreditEstimatePill } from "@/components/studio/credit-estimate-pill";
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
import {
  VIDEO_MODELS,
  findVideoModel,
  type VideoAspectRatio,
  type VideoResolution,
} from "@/lib/catalog";
import { consumeToolHandoff } from "@/lib/client/handoff";
import { textToVideoSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

type FormValues = z.input<typeof textToVideoSchema>;

export default function TextToVideoPage() {
  const { state, isBusy, run, stopPolling } = useGeneration();

  const form = useForm<FormValues>({
    resolver: zodResolver(textToVideoSchema),
    defaultValues: {
      tool: "text-to-video",
      name: "",
      prompt: "",
      model: "ltx-2.5",
      aspectRatio: "16:9",
      resolution: "480p",
      endSeconds: 5,
      audio: false,
    },
  });

  const watchedModel = form.watch("model") ?? "ltx-2.5";
  const watchedAspect = form.watch("aspectRatio") ?? "16:9";
  const watchedResolution = form.watch("resolution") ?? "480p";
  const watchedDuration = form.watch("endSeconds") ?? 5;
  const watchedAudio = form.watch("audio") ?? false;
  const watchedPrompt = form.watch("prompt") ?? "";

  const activeModel = findVideoModel(watchedModel);

  // Keep options valid when switching models
  useEffect(() => {
    if (!activeModel.aspectRatios.includes(watchedAspect as VideoAspectRatio)) {
      form.setValue("aspectRatio", activeModel.aspectRatios[0]);
    }
    if (!activeModel.resolutions.includes(watchedResolution as VideoResolution)) {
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
        Math.min(
          activeModel.maxDuration,
          Math.max(activeModel.minDuration, 5)
        )
      );
    }
  }, [
    activeModel,
    form,
    watchedAspect,
    watchedAudio,
    watchedDuration,
    watchedResolution,
  ]);

  useEffect(() => {
    const handoff = consumeToolHandoff("text-to-video");
    if (handoff?.params) {
      const p = handoff.params;
      if (typeof p.prompt === "string") form.setValue("prompt", p.prompt);
      if (typeof p.name === "string") form.setValue("name", p.name);
      if (typeof p.model === "string")
        form.setValue("model", p.model as FormValues["model"]);
      if (typeof p.aspectRatio === "string")
        form.setValue(
          "aspectRatio",
          p.aspectRatio as FormValues["aspectRatio"]
        );
      if (typeof p.resolution === "string")
        form.setValue("resolution", p.resolution as FormValues["resolution"]);
      if (typeof p.endSeconds === "number")
        form.setValue("endSeconds", p.endSeconds);
      if (typeof p.audio === "boolean") form.setValue("audio", p.audio);
    }
  }, [form]);

  const onSubmit = async (values: FormValues) => {
    if (values.prompt.length > activeModel.promptMaxLength) {
      form.setError("prompt", {
        message: `${activeModel.label} allows up to ${activeModel.promptMaxLength.toLocaleString()} characters.`,
      });
      return;
    }
    const parsed = textToVideoSchema.parse(values);
    await run(parsed, {
      tool: "text-to-video",
      name: parsed.name || undefined,
      prompt: parsed.prompt,
      model: parsed.model,
      aspectRatio: parsed.aspectRatio,
      resolution: parsed.resolution,
      durationSeconds: parsed.endSeconds,
      params: parsed,
    });
  };

  return (
    <WorkspaceLayout
      tool="text-to-video"
      controls={
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          {/* Prompt */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="vid-prompt">Scene Prompt</Label>
              <span
                className={cn(
                  "font-mono text-[10px]",
                  watchedPrompt.length > activeModel.promptMaxLength
                    ? "text-destructive"
                    : "text-muted-foreground"
                )}
              >
                {watchedPrompt.length.toLocaleString()} /{" "}
                {activeModel.promptMaxLength.toLocaleString()}
              </span>
            </div>
            <Textarea
              id="vid-prompt"
              placeholder="Describe the scene, subject action, camera motion, lighting, and atmosphere..."
              disabled={isBusy}
              {...form.register("prompt")}
            />
            {form.formState.errors.prompt && (
              <p className="text-xs text-destructive">
                {form.formState.errors.prompt.message}
              </p>
            )}
          </div>

          {/* Model */}
          <div className="space-y-2">
            <Label>Video Model</Label>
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
                            {m.audioSupport !== "none" ? " · Audio" : ""}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <p className="text-[11px] text-muted-foreground">
              {activeModel.description}
            </p>
          </div>

          {/* Aspect ratio */}
          <Controller
            control={form.control}
            name="aspectRatio"
            render={({ field }) => (
              <AspectRatioPicker
                options={activeModel.aspectRatios}
                value={field.value ?? activeModel.aspectRatios[0]}
                onChange={field.onChange}
                disabled={isBusy}
              />
            )}
          />

          {/* Resolution */}
          <div className="space-y-2">
            <Label>Resolution</Label>
            <div className="grid grid-cols-4 gap-2">
              {activeModel.resolutions.map((res) => {
                const active = watchedResolution === res;
                return (
                  <button
                    key={res}
                    type="button"
                    disabled={isBusy}
                    onClick={() => form.setValue("resolution", res)}
                    className={cn(
                      "rounded-lg border py-2 text-xs font-mono font-medium transition-all cursor-pointer",
                      active
                        ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                        : "border-border bg-background/40 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    )}
                  >
                    {res}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Duration */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Duration</Label>
              <span className="font-mono text-xs font-semibold text-foreground">
                {watchedDuration}s
              </span>
            </div>
            {activeModel.allowedDurations ? (
              <div className="flex flex-wrap gap-2">
                {activeModel.allowedDurations.map((sec) => {
                  const active = watchedDuration === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={isBusy}
                      onClick={() => form.setValue("endSeconds", sec)}
                      className={cn(
                        "h-8 min-w-[44px] rounded-lg border px-2.5 font-mono text-xs font-medium transition-all cursor-pointer",
                        active
                          ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                          : "border-border bg-background/40 text-muted-foreground hover:border-primary/40"
                      )}
                    >
                      {sec}s
                    </button>
                  );
                })}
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
            <p className="text-[11px] text-muted-foreground">
              Free accounts support up to 10s unless a credit pack is purchased.
            </p>
          </div>

          {/* Native audio toggle */}
          {activeModel.audioSupport !== "none" && (
            <div className="flex items-center justify-between rounded-xl border border-border bg-background/40 px-3.5 py-3">
              <div className="flex items-center gap-2.5">
                <Volume2 className="h-4 w-4 text-cyan-500" />
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    Generate Audio
                    <Badge
                      variant={
                        activeModel.audioSupport === "included"
                          ? "success"
                          : "warning"
                      }
                      className="text-[9px]"
                    >
                      {activeModel.audioSupport === "included"
                        ? "No extra cost"
                        : "Extra credits"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Include synchronized ambient sound or SFX
                  </p>
                </div>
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

          {/* Optional name */}
          <div className="space-y-2">
            <Label htmlFor="vid-name">Project Name (Optional)</Label>
            <Input
              id="vid-name"
              placeholder="e.g. Emerald Valley Drone Shot"
              disabled={isBusy}
              {...form.register("name")}
            />
          </div>

          <CreditEstimatePill
            tool="text-to-video"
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
            disabled={isBusy}
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Rendering Video...
              </>
            ) : (
              <>
                <Film className="h-4 w-4" />
                Generate Video
              </>
            )}
          </Button>
        </form>
      }
      stage={
        <OutputStage
          tool="text-to-video"
          state={state}
          onStopPolling={stopPolling}
          onRegenerate={() => void form.handleSubmit(onSubmit)()}
          onSelectPrompt={(prompt) =>
            form.setValue("prompt", prompt, { shouldValidate: true })
          }
        />
      }
    />
  );
}
