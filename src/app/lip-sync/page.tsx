"use client";

import { useState } from "react";
import { Loader2, Mic } from "lucide-react";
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
import { lipSyncSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

const VIDEO_RES = ["480p", "720p", "1080p", "4k"] as const;
const MODES = [
  { id: "lite", label: "Lite", desc: "Fast · 25 cr/s @480p" },
  { id: "standard", label: "Standard", desc: "Natural · 25 cr/s @480p" },
  { id: "pro", label: "Pro", desc: "Paid · 50 cr/s @480p" },
] as const;

export default function LipSyncPage() {
  const { state, isBusy, run, stopPolling } = useGeneration();
  const [videoSource, setVideoSource] = useState<"file" | "youtube">("file");
  const { asset: video, setAsset: setVideo } = usePersistedUpload(
    "lip-sync:video",
    "video"
  );
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const { asset: audio, setAsset: setAudio } = usePersistedUpload(
    "lip-sync:audio",
    "audio"
  );
  const [startSeconds, setStartSeconds] = useState(0);
  const [endSeconds, setEndSeconds] = useState(5);
  const [resolution, setResolution] =
    useState<(typeof VIDEO_RES)[number]>("480p");
  const [generationMode, setGenerationMode] =
    useState<"lite" | "standard" | "pro">("standard");
  const [name, setName] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!audio) {
      toast.error("Please upload an audio track.");
      return;
    }
    const parsed = lipSyncSchema.safeParse({
      tool: "lip-sync",
      name: name || undefined,
      videoSource,
      videoFilePath: videoSource === "file" ? video?.path ?? "" : "",
      youtubeUrl: videoSource === "youtube" ? youtubeUrl : "",
      audioFilePath: audio.path,
      startSeconds: Number(startSeconds),
      endSeconds: Number(endSeconds),
      resolution,
      generationMode,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "Invalid lip sync input.");
      return;
    }
    await run(parsed.data, {
      tool: "lip-sync",
      name: parsed.data.name || undefined,
      resolution: parsed.data.resolution,
      durationSeconds: Math.max(0, parsed.data.endSeconds - parsed.data.startSeconds),
      params: parsed.data,
    });
  };

  return (
    <WorkspaceLayout
      tool="lip-sync"
      controls={
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label>Video Source</Label>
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
                Upload Video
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
              label="Speaker Video"
              hint="Clip with visible speaking face"
              type="video"
              required
              value={video}
              disabled={isBusy}
              onChange={setVideo}
            />
          ) : (
            <div className="space-y-2">
              <Label htmlFor="ls-yt">YouTube URL</Label>
              <Input
                id="ls-yt"
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                disabled={isBusy}
              />
            </div>
          )}

          <FileDropzone
            label="Replacement Audio Track"
            hint="MP3, WAV, AAC, M4A, FLAC, OGG"
            type="audio"
            required
            value={audio}
            disabled={isBusy}
            onChange={setAudio}
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="ls-start">Start (sec)</Label>
              <Input
                id="ls-start"
                type="number"
                min={0}
                step="0.5"
                value={startSeconds}
                onChange={(e) => setStartSeconds(Number(e.target.value))}
                disabled={isBusy}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ls-end">End (sec)</Label>
              <Input
                id="ls-end"
                type="number"
                min={1}
                step="0.5"
                value={endSeconds}
                onChange={(e) => setEndSeconds(Number(e.target.value))}
                disabled={isBusy}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Lip Sync Mode</Label>
            <div className="grid grid-cols-3 gap-2">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setGenerationMode(m.id)}
                  className={cn(
                    "rounded-xl border px-2 py-2.5 text-center transition-all cursor-pointer",
                    generationMode === m.id
                      ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                      : "border-border bg-background/40 text-muted-foreground hover:border-primary/40"
                  )}
                >
                  <div className="text-xs font-semibold">{m.label}</div>
                  <div className="text-[9px] opacity-80 mt-0.5">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Resolution</Label>
            <div className="grid grid-cols-4 gap-2">
              {VIDEO_RES.map((res) => (
                <button
                  key={res}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setResolution(res)}
                  className={cn(
                    "rounded-lg border py-2 font-mono text-xs font-medium cursor-pointer",
                    resolution === res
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
            <Label htmlFor="ls-name">Project Name (Optional)</Label>
            <Input
              id="ls-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dubbed Keynote Clip"
              disabled={isBusy}
            />
          </div>

          <CreditEstimatePill
            tool="lip-sync"
            resolution={resolution}
            startSeconds={Number(startSeconds)}
            endSeconds={Number(endSeconds)}
            generationMode={generationMode}
          />

          <Button
            type="submit"
            variant="glow"
            size="lg"
            className="w-full"
            disabled={isBusy || !audio}
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Syncing Audio...
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" />
                Generate Lip Sync
              </>
            )}
          </Button>
        </form>
      }
      stage={
        <OutputStage
          tool="lip-sync"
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
