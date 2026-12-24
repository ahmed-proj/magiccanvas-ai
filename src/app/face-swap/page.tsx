"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Film, ImageIcon, Loader2, ScanFace, UserRoundCheck } from "lucide-react";
import { toast } from "sonner";
import { CreditEstimatePill } from "@/components/studio/credit-estimate-pill";
import { FileDropzone } from "@/components/studio/file-dropzone";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGeneration } from "@/hooks/use-generation";
import { usePersistedUpload } from "@/hooks/use-persisted-upload";
import { consumeToolHandoff } from "@/lib/client/handoff";
import { faceSwapPhotoSchema, faceSwapVideoSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

const PHOTO_RES = ["640px", "1k", "2k", "4k"] as const;
const VIDEO_RES = ["480p", "720p", "1080p", "4k"] as const;

function FaceSwapContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "video" ? "video" : "photo";
  const [tab, setTab] = useState<"photo" | "video">(initialTab);

  // Photo face swap state (persisted in IndexedDB)
  const photoGen = useGeneration();
  const { asset: sourceFace, setAsset: setSourceFace } = usePersistedUpload(
    "face-swap-photo:source",
    "image"
  );
  const {
    asset: targetImage,
    setAsset: setTargetImage,
    hydrated: targetHydrated,
  } = usePersistedUpload("face-swap-photo:target", "image");
  const [photoResolution, setPhotoResolution] =
    useState<(typeof PHOTO_RES)[number]>("1k");
  const [photoName, setPhotoName] = useState("");

  // Video face swap state (persisted in IndexedDB)
  const videoGen = useGeneration();
  const { asset: videoFace, setAsset: setVideoFace } = usePersistedUpload(
    "face-swap-video:face",
    "image"
  );
  const [videoSource, setVideoSource] = useState<"file" | "youtube">("file");
  const { asset: targetVideo, setAsset: setTargetVideo } = usePersistedUpload(
    "face-swap-video:video",
    "video"
  );
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [startSeconds, setStartSeconds] = useState(0);
  const [endSeconds, setEndSeconds] = useState(5);
  const [videoResolution, setVideoResolution] =
    useState<(typeof VIDEO_RES)[number]>("480p");
  const [version, setVersion] = useState<"default" | "v1" | "v2">("default");
  const [videoName, setVideoName] = useState("");

  useEffect(() => {
    if (!targetHydrated) return;
    const id = window.requestAnimationFrame(() => {
      const handoff = consumeToolHandoff("face-swap-photo");
      if (handoff?.assetUrl) {
        setTargetImage({
          id: `handoff:${Date.now()}`,
          path: handoff.assetUrl,
          previewUrl: handoff.assetUrl,
          remoteUrl: handoff.assetUrl,
          name: handoff.assetLabel || "Studio image",
        });
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [setTargetImage, targetHydrated]);

  const submitPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceFace || !targetImage) {
      toast.error("Please upload both a source face and target image.");
      return;
    }
    const parsed = faceSwapPhotoSchema.safeParse({
      tool: "face-swap-photo",
      name: photoName || undefined,
      sourceFilePath: sourceFace.path,
      targetFilePath: targetImage.path,
      resolution: photoResolution,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "Invalid face swap input.");
      return;
    }
    await photoGen.run(parsed.data, {
      tool: "face-swap-photo",
      name: parsed.data.name || undefined,
      resolution: parsed.data.resolution,
      params: parsed.data,
    });
  };

  const submitVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoFace) {
      toast.error("Please upload the replacement face image.");
      return;
    }
    const parsed = faceSwapVideoSchema.safeParse({
      tool: "face-swap",
      name: videoName || undefined,
      imageFilePath: videoFace.path,
      videoSource,
      videoFilePath: videoSource === "file" ? targetVideo?.path ?? "" : "",
      youtubeUrl: videoSource === "youtube" ? youtubeUrl : "",
      startSeconds: Number(startSeconds),
      endSeconds: Number(endSeconds),
      resolution: videoResolution,
      version,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "Invalid video face swap input.");
      return;
    }
    await videoGen.run(parsed.data, {
      tool: "face-swap",
      name: parsed.data.name || undefined,
      resolution: parsed.data.resolution,
      durationSeconds: Math.max(0, parsed.data.endSeconds - parsed.data.startSeconds),
      params: parsed.data,
    });
  };

  return (
    <WorkspaceLayout
      tool={tab === "photo" ? "face-swap-photo" : "face-swap"}
      headerExtra={
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as "photo" | "video")}
        >
          <TabsList>
            <TabsTrigger value="photo">
              <ImageIcon className="h-3.5 w-3.5" />
              Photo Swap
            </TabsTrigger>
            <TabsTrigger value="video">
              <Film className="h-3.5 w-3.5" />
              Video Swap
            </TabsTrigger>
          </TabsList>
        </Tabs>
      }
      controls={
        tab === "photo" ? (
          <form onSubmit={submitPhoto} className="space-y-5">
            <FileDropzone
              label="Source Face Image"
              hint="Clear, front-facing portrait"
              type="image"
              required
              value={sourceFace}
              disabled={photoGen.isBusy}
              onChange={setSourceFace}
            />
            <FileDropzone
              label="Target Photo"
              hint="Image where the face will be placed"
              type="image"
              required
              value={targetImage}
              disabled={photoGen.isBusy}
              onChange={setTargetImage}
            />
            <div className="space-y-2">
              <Label>Output Resolution</Label>
              <div className="grid grid-cols-4 gap-2">
                {PHOTO_RES.map((res) => (
                  <button
                    key={res}
                    type="button"
                    disabled={photoGen.isBusy}
                    onClick={() => setPhotoResolution(res)}
                    className={cn(
                      "rounded-lg border py-2 text-xs font-mono font-medium uppercase cursor-pointer",
                      photoResolution === res
                        ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                        : "border-border bg-background/40 text-muted-foreground hover:border-primary/40"
                    )}
                  >
                    {res}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                1K and higher require a paid plan or qualifying credit pack.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="fsp-name">Project Name (Optional)</Label>
              <Input
                id="fsp-name"
                value={photoName}
                onChange={(e) => setPhotoName(e.target.value)}
                placeholder="e.g. Editorial Portrait Swap"
                disabled={photoGen.isBusy}
              />
            </div>

            <CreditEstimatePill
              tool="face-swap-photo"
              resolution={photoResolution}
            />

            <Button
              type="submit"
              variant="glow"
              size="lg"
              className="w-full"
              disabled={photoGen.isBusy || !sourceFace || !targetImage}
            >
              {photoGen.isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Swapping Face...
                </>
              ) : (
                <>
                  <ScanFace className="h-4 w-4" />
                  Swap Face in Photo
                </>
              )}
            </Button>
          </form>
        ) : (
          <form onSubmit={submitVideo} className="space-y-5">
            <FileDropzone
              label="Replacement Face Image"
              hint="Clear portrait with good lighting"
              type="image"
              required
              value={videoFace}
              disabled={videoGen.isBusy}
              onChange={setVideoFace}
            />

            <div className="space-y-2">
              <Label>Target Video Source</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setVideoSource("file")}
                  className={cn(
                    "rounded-lg border py-2 text-xs font-semibold cursor-pointer",
                    videoSource === "file"
                      ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                      : "border-border bg-background/40 text-muted-foreground"
                  )}
                >
                  Upload Video / GIF
                </button>
                <button
                  type="button"
                  onClick={() => setVideoSource("youtube")}
                  className={cn(
                    "rounded-lg border py-2 text-xs font-semibold cursor-pointer",
                    videoSource === "youtube"
                      ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                      : "border-border bg-background/40 text-muted-foreground"
                  )}
                >
                  YouTube URL
                </button>
              </div>
            </div>

            {videoSource === "file" ? (
              <FileDropzone
                label="Target Video"
                hint="MP4, MOV, WebM, or GIF"
                type="video"
                required
                value={targetVideo}
                disabled={videoGen.isBusy}
                onChange={setTargetVideo}
              />
            ) : (
              <div className="space-y-2">
                <Label htmlFor="fsv-yt">YouTube URL</Label>
                <Input
                  id="fsv-yt"
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  disabled={videoGen.isBusy}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="fsv-start">Start (sec)</Label>
                <Input
                  id="fsv-start"
                  type="number"
                  min={0}
                  step="0.5"
                  value={startSeconds}
                  onChange={(e) => setStartSeconds(Number(e.target.value))}
                  disabled={videoGen.isBusy}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="fsv-end">End (sec)</Label>
                <Input
                  id="fsv-end"
                  type="number"
                  min={1}
                  step="0.5"
                  value={endSeconds}
                  onChange={(e) => setEndSeconds(Number(e.target.value))}
                  disabled={videoGen.isBusy}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Resolution</Label>
              <div className="grid grid-cols-4 gap-2">
                {VIDEO_RES.map((res) => (
                  <button
                    key={res}
                    type="button"
                    disabled={videoGen.isBusy}
                    onClick={() => setVideoResolution(res)}
                    className={cn(
                      "rounded-lg border py-2 text-xs font-mono font-medium cursor-pointer",
                      videoResolution === res
                        ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                        : "border-border bg-background/40 text-muted-foreground hover:border-primary/40"
                    )}
                  >
                    {res}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Swap Engine Version</Label>
              <Select
                value={version}
                onValueChange={(v) => setVersion(v as "default" | "v1" | "v2")}
                disabled={videoGen.isBusy}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Default (Recommended)</SelectItem>
                  <SelectItem value="v2">v2 — Sharper identity &amp; hair</SelectItem>
                  <SelectItem value="v1">v1 — Soft skin texture</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="fsv-name">Project Name (Optional)</Label>
              <Input
                id="fsv-name"
                value={videoName}
                onChange={(e) => setVideoName(e.target.value)}
                placeholder="e.g. Promo Clip Face Swap"
                disabled={videoGen.isBusy}
              />
            </div>

            <CreditEstimatePill
              tool="face-swap"
              resolution={videoResolution}
              startSeconds={Number(startSeconds)}
              endSeconds={Number(endSeconds)}
            />

            <Button
              type="submit"
              variant="glow"
              size="lg"
              className="w-full"
              disabled={videoGen.isBusy || !videoFace}
            >
              {videoGen.isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Swapping Video...
                </>
              ) : (
                <>
                  <UserRoundCheck className="h-4 w-4" />
                  Swap Face in Video
                </>
              )}
            </Button>
          </form>
        )
      }
      stage={
        tab === "photo" ? (
          <OutputStage
            tool="face-swap-photo"
            state={photoGen.state}
            onStopPolling={photoGen.stopPolling}
            onRegenerate={() =>
              void submitPhoto({ preventDefault: () => {} } as React.FormEvent)
            }
          />
        ) : (
          <OutputStage
            tool="face-swap"
            state={videoGen.state}
            onStopPolling={videoGen.stopPolling}
            onRegenerate={() =>
              void submitVideo({ preventDefault: () => {} } as React.FormEvent)
            }
          />
        )
      }
    />
  );
}

export default function FaceSwapPage() {
  return (
    <Suspense fallback={<div className="h-[540px] rounded-2xl border border-border bg-card animate-pulse" />}>
      <FaceSwapContent />
    </Suspense>
  );
}
