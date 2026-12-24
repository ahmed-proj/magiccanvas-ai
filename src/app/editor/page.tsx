"use client";

import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImageOff, Loader2, Plus, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { AspectRatioPicker } from "@/components/studio/aspect-ratio-picker";
import { CreditEstimatePill } from "@/components/studio/credit-estimate-pill";
import { FileDropzone } from "@/components/studio/file-dropzone";
import { OutputStage } from "@/components/studio/output-stage";
import { WorkspaceLayout } from "@/components/studio/workspace-layout";
import { Button } from "@/components/ui/button";
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog";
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
import { usePersistedUploads } from "@/hooks/use-persisted-upload";
import {
  IMAGE_EDITOR_MODELS,
  findImageEditorModel,
  type EditorAspectRatio,
  type ImageResolution,
} from "@/lib/catalog";
import { consumeToolHandoff } from "@/lib/client/handoff";
import { imageEditorSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

type FormValues = z.input<typeof imageEditorSchema>;

const EDITOR_RATIOS: readonly EditorAspectRatio[] = [
  "auto",
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:2",
  "4:5",
  "2:3",
];

export default function ImageEditorPage() {
  const { state, isBusy, run, stopPolling } = useGeneration();
  const {
    assets: images,
    addAsset,
    removeAssetAt,
    replaceAll,
    hydrated,
  } = usePersistedUploads("editor:images", "image");
  const [addingSlot, setAddingSlot] = useState(false);
  const [pendingDeleteIndex, setPendingDeleteIndex] = useState<number | null>(
    null
  );
  const [brokenPreviews, setBrokenPreviews] = useState<Record<string, boolean>>(
    {}
  );

  const form = useForm<FormValues>({
    resolver: zodResolver(imageEditorSchema),
    defaultValues: {
      tool: "ai-image-editor",
      name: "",
      prompt: "",
      model: "qwen-edit",
      aspectRatio: "auto",
      resolution: "1k",
      imageCount: 1,
      imageFilePaths: [],
    },
  });

  const watchedModel = form.watch("model") ?? "qwen-edit";
  const watchedResolution = form.watch("resolution") ?? "1k";
  const watchedImageCount = form.watch("imageCount") ?? 1;
  const watchedPrompt = form.watch("prompt") ?? "";

  const activeModel = findImageEditorModel(watchedModel);
  const maxTotalImages = 1 + (activeModel.maxAdditionalImages ?? 2);

  // Prefer 1k resolution whenever supported by the selected model
  useEffect(() => {
    if (!activeModel.resolutions.includes(watchedResolution as ImageResolution)) {
      const preferred = activeModel.resolutions.includes("1k")
        ? "1k"
        : activeModel.resolutions[0];
      form.setValue("resolution", preferred);
    }
  }, [activeModel, form, watchedResolution]);

  useEffect(() => {
    form.setValue(
      "imageFilePaths",
      images.map((i) => i.path)
    );
  }, [form, images]);

  // Accept handoff from Text-to-Image / OutputStage / History
  useEffect(() => {
    if (!hydrated) return;
    const id = window.requestAnimationFrame(() => {
      const handoff = consumeToolHandoff("ai-image-editor");
      if (handoff?.assetUrl) {
        replaceAll([
          {
            id: `handoff:${Date.now()}`,
            path: handoff.assetUrl,
            previewUrl: handoff.assetUrl,
            remoteUrl: handoff.assetUrl,
            name: handoff.assetLabel || "Studio image",
          },
        ]);
      }
      if (handoff?.params) {
        const p = handoff.params;
        if (typeof p.prompt === "string") form.setValue("prompt", p.prompt);
        if (typeof p.model === "string")
          form.setValue("model", p.model as FormValues["model"]);
        if (typeof p.aspectRatio === "string")
          form.setValue(
            "aspectRatio",
            p.aspectRatio as FormValues["aspectRatio"]
          );
        if (typeof p.resolution === "string")
          form.setValue("resolution", p.resolution as FormValues["resolution"]);
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [form, hydrated, replaceAll]);

  const onSubmit = async (values: FormValues) => {
    if (images.length === 0) {
      toast.error("Upload at least one image to edit.");
      return;
    }
    const parsed = imageEditorSchema.parse({
      ...values,
      imageFilePaths: images.slice(0, maxTotalImages).map((i) => i.path),
    });
    await run(parsed, {
      tool: "ai-image-editor",
      name: parsed.name || undefined,
      prompt: parsed.prompt,
      model: parsed.model,
      aspectRatio: parsed.aspectRatio,
      resolution: parsed.resolution,
      params: { ...parsed },
    });
  };

  const pendingImage =
    pendingDeleteIndex !== null ? images[pendingDeleteIndex] : null;

  return (
    <>
    <WorkspaceLayout
      tool="ai-image-editor"
      controls={
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          {/* Uploaded images list */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label>
                Source &amp; Reference Images ({images.length}/{maxTotalImages})
              </Label>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {images.map((img, idx) => {
                  const key = img.id ?? `${img.path}-${idx}`;
                  const isBroken = !img.previewUrl || brokenPreviews[key];
                  return (
                    <div
                      key={key}
                      className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-muted/40"
                    >
                      {isBroken ? (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-muted-foreground">
                          <ImageOff className="h-4 w-4" />
                          <span className="text-[9px] truncate max-w-full">
                            {img.name}
                          </span>
                        </div>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={img.previewUrl}
                          alt={img.name}
                          onError={() =>
                            setBrokenPreviews((prev) => ({
                              ...prev,
                              [key]: true,
                            }))
                          }
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="absolute left-1.5 bottom-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-mono text-white">
                        {idx === 0 ? "BASE" : `REF ${idx}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteIndex(idx)}
                        disabled={isBusy}
                        className="absolute right-1.5 top-1.5 rounded-full bg-black/75 p-1 text-white opacity-90 sm:opacity-0 transition-opacity group-hover:opacity-100 hover:bg-destructive cursor-pointer"
                        aria-label={`Remove image ${idx + 1}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {images.length === 0 || addingSlot ? (
              <FileDropzone
                label={
                  images.length === 0
                    ? "Upload Base Image"
                    : "Add Reference Image"
                }
                type="image"
                required={images.length === 0}
                compact={images.length > 0}
                value={null}
                disabled={isBusy}
                onChange={(asset) => {
                  if (asset) {
                    addAsset(asset, maxTotalImages);
                    setAddingSlot(false);
                  }
                }}
              />
            ) : (
              images.length < maxTotalImages && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  disabled={isBusy}
                  onClick={() => setAddingSlot(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Reference Image
                </Button>
              )
            )}
          </div>

          {/* Prompt */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="edit-prompt">Edit Instruction</Label>
              <span className="font-mono text-[10px] text-muted-foreground">
                {watchedPrompt.length} / 4,000
              </span>
            </div>
            <Textarea
              id="edit-prompt"
              placeholder="Describe the edit (e.g. 'Replace the sky with a twilight aurora and add warm reflections')..."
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
            <Label>Editing Model</Label>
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
                    {IMAGE_EDITOR_MODELS.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        <div className="flex flex-col text-left">
                          <span className="font-medium">{m.label}</span>
                          <span className="text-[10px] text-muted-foreground">
                            {m.baseCredits} · up to{" "}
                            {1 + (m.maxAdditionalImages ?? 0)} imgs ·{" "}
                            {m.resolutions.join(", ")}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          {/* Aspect ratio */}
          <Controller
            control={form.control}
            name="aspectRatio"
            render={({ field }) => (
              <AspectRatioPicker
                options={EDITOR_RATIOS}
                value={field.value ?? "auto"}
                onChange={field.onChange}
                disabled={isBusy}
              />
            )}
          />

          {/* Resolution */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Resolution</Label>
              <span className="text-[10px] text-muted-foreground">
                1K (1024px) recommended
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {activeModel.resolutions.map((res) => (
                <button
                  key={res}
                  type="button"
                  disabled={isBusy}
                  onClick={() => form.setValue("resolution", res)}
                  className={cn(
                    "rounded-lg border py-2 text-xs font-mono font-medium uppercase cursor-pointer",
                    watchedResolution === res
                      ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                      : "border-border bg-background/40 text-muted-foreground hover:border-primary/40"
                  )}
                >
                  {res}
                </button>
              ))}
            </div>
          </div>

          {/* Count */}
          <div className="space-y-2">
            <Label>Outputs</Label>
            <div className="flex gap-2">
              {[1, 2, 3, 4].map((count) => (
                <button
                  key={count}
                  type="button"
                  disabled={isBusy}
                  onClick={() => form.setValue("imageCount", count)}
                  className={cn(
                    "h-9 flex-1 rounded-lg border font-mono text-xs font-semibold cursor-pointer",
                    watchedImageCount === count
                      ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                      : "border-border bg-background/40 text-muted-foreground hover:border-primary/40"
                  )}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-name">Project Name (Optional)</Label>
            <Input
              id="edit-name"
              placeholder="e.g. Golden Hour Restyle"
              disabled={isBusy}
              {...form.register("name")}
            />
          </div>

          <CreditEstimatePill
            tool="ai-image-editor"
            model={watchedModel}
            resolution={watchedResolution}
            imageCount={watchedImageCount}
          />

          <Button
            type="submit"
            variant="glow"
            size="lg"
            className="w-full"
            disabled={isBusy || images.length === 0}
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Applying Edits...
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                Edit Image ({watchedResolution.toUpperCase()})
              </>
            )}
          </Button>
        </form>
      }
      stage={
        <OutputStage
          tool="ai-image-editor"
          state={state}
          onStopPolling={stopPolling}
          onRegenerate={() => void form.handleSubmit(onSubmit)()}
          onSelectPrompt={(prompt) =>
            form.setValue("prompt", prompt, { shouldValidate: true })
          }
        />
      }
    />
    <ConfirmDeleteDialog
      open={pendingDeleteIndex !== null}
      onOpenChange={(open) => !open && setPendingDeleteIndex(null)}
      title="Remove uploaded image?"
      description={`This will permanently remove "${pendingImage?.name ?? "this image"}" from your editor references and delete its saved local preview.`}
      confirmLabel="Delete"
      onConfirm={() => {
        if (pendingDeleteIndex !== null) {
          removeAssetAt(pendingDeleteIndex);
          toast.success("Image removed from editor");
        }
        setPendingDeleteIndex(null);
      }}
    />
    </>
  );
}
