"use client";

import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Sparkles } from "lucide-react";
import type { z } from "zod";
import { AspectRatioPicker } from "@/components/studio/aspect-ratio-picker";
import { CreditEstimatePill } from "@/components/studio/credit-estimate-pill";
import { OutputStage } from "@/components/studio/output-stage";
import { WorkspaceLayout } from "@/components/studio/workspace-layout";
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
import { Textarea } from "@/components/ui/textarea";
import { useGeneration } from "@/hooks/use-generation";
import {
  IMAGE_GEN_MODELS,
  IMAGE_STYLE_TOOLS,
  findImageGenModel,
  type ImageAspectRatio,
  type ImageResolution,
} from "@/lib/catalog";
import { consumeToolHandoff } from "@/lib/client/handoff";
import { textToImageSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

type FormValues = z.input<typeof textToImageSchema>;

const ASPECT_RATIOS: readonly ImageAspectRatio[] = ["1:1", "16:9", "9:16"];

export default function TextToImagePage() {
  const { state, isBusy, run, stopPolling } = useGeneration();

  const form = useForm<FormValues>({
    resolver: zodResolver(textToImageSchema),
    defaultValues: {
      tool: "ai-image-generator",
      name: "",
      prompt: "",
      model: "z-image-turbo",
      aspectRatio: "1:1",
      resolution: "1k",
      imageCount: 1,
      styleTool: "general",
    },
  });

  const watchedModel = form.watch("model") ?? "z-image-turbo";
  const watchedResolution = form.watch("resolution") ?? "1k";
  const watchedImageCount = form.watch("imageCount") ?? 1;
  const watchedPrompt = form.watch("prompt") ?? "";

  const activeModel = findImageGenModel(watchedModel);

  // Sync resolution & image count when switching models
  useEffect(() => {
    if (!activeModel.resolutions.includes(watchedResolution as ImageResolution)) {
      form.setValue(
        "resolution",
        activeModel.resolutions.includes("1k")
          ? "1k"
          : activeModel.resolutions[0]
      );
    }
    if (!activeModel.allowedCounts.includes(watchedImageCount)) {
      form.setValue("imageCount", activeModel.allowedCounts[0]);
    }
  }, [activeModel, form, watchedImageCount, watchedResolution]);

  // Consume regenerate handoff from History
  useEffect(() => {
    const handoff = consumeToolHandoff("ai-image-generator");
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
      if (typeof p.imageCount === "number")
        form.setValue("imageCount", p.imageCount);
      if (typeof p.styleTool === "string")
        form.setValue("styleTool", p.styleTool as FormValues["styleTool"]);
    }
  }, [form]);

  const onSubmit = async (values: FormValues) => {
    const parsed = textToImageSchema.parse(values);
    await run(parsed, {
      tool: "ai-image-generator",
      name: parsed.name || undefined,
      prompt: parsed.prompt,
      model: parsed.model,
      aspectRatio: parsed.aspectRatio,
      resolution: parsed.resolution,
      params: parsed,
    });
  };

  return (
    <WorkspaceLayout
      tool="ai-image-generator"
      controls={
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          {/* Prompt */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="img-prompt">Prompt</Label>
              <span className="font-mono text-[10px] text-muted-foreground">
                {watchedPrompt.length} / 4,000
              </span>
            </div>
            <Textarea
              id="img-prompt"
              placeholder="Describe the subject, lighting, camera lens, mood, and style..."
              maxLength={4000}
              disabled={isBusy}
              {...form.register("prompt")}
            />
            {form.formState.errors.prompt && (
              <p className="text-xs text-destructive">
                {form.formState.errors.prompt.message}
              </p>
            )}
          </div>

          {/* Model selector */}
          <div className="space-y-2">
            <Label>AI Model</Label>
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
                    <SelectValue placeholder="Choose a model" />
                  </SelectTrigger>
                  <SelectContent>
                    {IMAGE_GEN_MODELS.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        <div className="flex flex-col text-left">
                          <span className="font-medium">{m.label}</span>
                          <span className="text-[10px] text-muted-foreground">
                            {m.baseCredits} · {m.resolutions.join(", ")}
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

          {/* Style preset */}
          <div className="space-y-2">
            <Label>Style Preset</Label>
            <Controller
              control={form.control}
              name="styleTool"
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
                    {IMAGE_STYLE_TOOLS.map((style) => (
                      <SelectItem key={style.id} value={style.id}>
                        {style.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          {/* Aspect Ratio */}
          <Controller
            control={form.control}
            name="aspectRatio"
            render={({ field }) => (
              <AspectRatioPicker
                options={ASPECT_RATIOS}
                value={field.value ?? "1:1"}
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
                      "rounded-lg border py-2 text-xs font-mono font-medium uppercase transition-all cursor-pointer",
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

          {/* Image count */}
          <div className="space-y-2">
            <Label>Image Count</Label>
            <div className="flex flex-wrap gap-2">
              {activeModel.allowedCounts.map((count) => {
                const active = watchedImageCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    disabled={isBusy}
                    onClick={() => form.setValue("imageCount", count)}
                    className={cn(
                      "h-9 min-w-[46px] rounded-lg border px-3 text-xs font-mono font-semibold transition-all cursor-pointer",
                      active
                        ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                        : "border-border bg-background/40 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    )}
                  >
                    {count}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional project name */}
          <div className="space-y-2">
            <Label htmlFor="img-name">Project Name (Optional)</Label>
            <Input
              id="img-name"
              placeholder="e.g. Cyberpunk Poster Concept"
              disabled={isBusy}
              {...form.register("name")}
            />
          </div>

          {/* Live Credit Estimate */}
          <CreditEstimatePill
            tool="ai-image-generator"
            model={watchedModel}
            resolution={watchedResolution}
            imageCount={watchedImageCount}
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
                Generating...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate Image{watchedImageCount > 1 ? "s" : ""}
              </>
            )}
          </Button>
        </form>
      }
      stage={
        <OutputStage
          tool="ai-image-generator"
          state={state}
          onStopPolling={stopPolling}
          onRegenerate={() => void form.handleSubmit(onSubmit)()}
          onSelectPrompt={(prompt) => form.setValue("prompt", prompt, { shouldValidate: true })}
        />
      }
    />
  );
}
