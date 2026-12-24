"use client";

import { useEffect, useState } from "react";
import { Eraser, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { CreditEstimatePill } from "@/components/studio/credit-estimate-pill";
import { FileDropzone } from "@/components/studio/file-dropzone";
import { OutputStage } from "@/components/studio/output-stage";
import { WorkspaceLayout } from "@/components/studio/workspace-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useGeneration } from "@/hooks/use-generation";
import { usePersistedUpload } from "@/hooks/use-persisted-upload";
import { consumeToolHandoff } from "@/lib/client/handoff";
import { backgroundRemoverSchema } from "@/lib/schemas";

export default function BackgroundRemoverPage() {
  const { state, isBusy, run, stopPolling } = useGeneration();
  const {
    asset: image,
    setAsset: setImage,
    hydrated,
  } = usePersistedUpload("bg-remover:fg", "image");
  const { asset: background, setAsset: setBackground } = usePersistedUpload(
    "bg-remover:bg",
    "image"
  );
  const [name, setName] = useState("");

  useEffect(() => {
    if (!hydrated) return;
    const id = window.requestAnimationFrame(() => {
      const handoff = consumeToolHandoff("image-background-remover");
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
      toast.error("Please upload an image first.");
      return;
    }
    const parsed = backgroundRemoverSchema.safeParse({
      tool: "image-background-remover",
      name: name || undefined,
      imageFilePath: image.path,
      backgroundImageFilePath: background?.path ?? "",
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "Invalid input.");
      return;
    }
    await run(parsed.data, {
      tool: "image-background-remover",
      name: parsed.data.name || undefined,
      params: parsed.data,
    });
  };

  return (
    <WorkspaceLayout
      tool="image-background-remover"
      controls={
        <form onSubmit={handleSubmit} className="space-y-5">
          <FileDropzone
            label="Foreground Image"
            hint="Subject will be isolated cleanly"
            type="image"
            required
            value={image}
            disabled={isBusy}
            onChange={setImage}
          />

          <FileDropzone
            label="Replacement Background (Optional)"
            hint="Leave empty for a transparent PNG cutout"
            type="image"
            compact
            value={background}
            disabled={isBusy}
            onChange={setBackground}
          />

          <div className="space-y-2">
            <Label htmlFor="bg-name">Project Name (Optional)</Label>
            <Input
              id="bg-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Product Cutout"
              disabled={isBusy}
            />
          </div>

          <CreditEstimatePill tool="image-background-remover" />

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
                Removing Background...
              </>
            ) : (
              <>
                <Eraser className="h-4 w-4" />
                Remove Background
              </>
            )}
          </Button>
        </form>
      }
      stage={
        <OutputStage
          tool="image-background-remover"
          state={state}
          checkerboard={!background}
          onStopPolling={stopPolling}
          onRegenerate={() =>
            void handleSubmit({ preventDefault: () => {} } as React.FormEvent)
          }
        />
      }
    />
  );
}
