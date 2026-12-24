"use client";

import { useCallback, useRef, useState } from "react";
import {
  FileAudio,
  Film,
  Image as ImageIcon,
  ImageOff,
  Link2,
  Loader2,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  ACCEPT_MIME,
  ALLOWED_EXTENSIONS,
  CLIENT_MAX_UPLOAD_MB,
} from "@/lib/catalog";
import { uploadAssetFile } from "@/lib/client/api";
import type { AssetType } from "@/lib/types";
import {
  cn,
  formatFileSize,
  getFileExtension,
  isSafeHttpUrl,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface UploadedAsset {
  /** Stable identifier for IndexedDB persistence */
  id?: string;
  /** Magic Hour filePath from upload OR direct HTTPS URL */
  path: string;
  /** Preview URL (fresh object URL or direct HTTPS URL) */
  previewUrl: string;
  /** Human-readable name */
  name: string;
  sizeBytes?: number;
  mimeType?: string;
  /** Original Blob stored in IndexedDB so previews survive page refreshes */
  blob?: Blob;
  /** Direct remote HTTPS URL if provided via URL mode or handoff */
  remoteUrl?: string;
}

interface FileDropzoneProps {
  label: string;
  hint?: string;
  type: AssetType;
  value: UploadedAsset | null;
  onChange: (asset: UploadedAsset | null) => void;
  required?: boolean;
  disabled?: boolean;
  compact?: boolean;
}

export function FileDropzone({
  label,
  hint,
  type,
  value,
  onChange,
  required,
  disabled,
  compact = false,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [urlMode, setUrlMode] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [previewErrorFor, setPreviewErrorFor] = useState<string | null>(null);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  const handleFile = useCallback(
    async (file: File) => {
      const ext = getFileExtension(file.name);
      const allowed = ALLOWED_EXTENSIONS[type];
      if (!allowed.includes(ext)) {
        toast.error(
          `Unsupported ${type} format (.${ext || "unknown"}). Allowed: ${allowed.slice(0, 6).join(", ")}`
        );
        return;
      }

      const maxBytes = CLIENT_MAX_UPLOAD_MB[type] * 1024 * 1024;
      if (file.size > maxBytes) {
        toast.error(
          `File is too large (${formatFileSize(file.size)}). Max ${type} size is ${CLIENT_MAX_UPLOAD_MB[type]} MB.`
        );
        return;
      }

      setUploading(true);
      setUploadStatus("Preparing upload...");

      try {
        const res = await uploadAssetFile(file, type, setUploadStatus);
        // Create the preview blob URL and transfer ownership to the parent/hook.
        // We intentionally do NOT revoke it on FileDropzone unmount, which was
        // causing broken blob: previews whenever the parent swapped out the dropzone.
        const preview = URL.createObjectURL(file);
        setPreviewErrorFor(null);

        onChange({
          id: `${type}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
          path: res.filePath,
          previewUrl: preview,
          name: file.name,
          sizeBytes: file.size,
          mimeType: file.type || undefined,
          blob: file,
        });
        toast.success(`${file.name} uploaded`);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to upload file."
        );
      } finally {
        setUploading(false);
        setUploadStatus("");
        if (inputRef.current) inputRef.current.value = "";
      }
    },
    [onChange, type]
  );

  const handleApplyUrl = () => {
    const trimmed = urlInput.trim();
    if (!isSafeHttpUrl(trimmed)) {
      toast.error("Please enter a valid HTTPS media URL.");
      return;
    }
    setPreviewErrorFor(null);
    onChange({
      id: `${type}:url:${Date.now()}`,
      path: trimmed,
      previewUrl: trimmed,
      remoteUrl: trimmed,
      name: trimmed.split("/").pop()?.split("?")[0] || "Remote media URL",
    });
    setUrlMode(false);
    setUrlInput("");
  };

  const handleConfirmedClear = () => {
    setPreviewErrorFor(null);
    setConfirmRemoveOpen(false);
    onChange(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const Icon =
    type === "image" ? ImageIcon : type === "video" ? Film : FileAudio;

  const previewBroken =
    Boolean(value) &&
    (!value?.previewUrl || previewErrorFor === value?.previewUrl);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label>
          {label}
          {required && <span className="ml-1 text-rose-500">*</span>}
        </Label>
        {!value && !uploading && (
          <button
            type="button"
            onClick={() => setUrlMode((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-primary transition-colors cursor-pointer"
          >
            <Link2 className="h-3 w-3" />
            {urlMode ? "Upload file" : "Use URL"}
          </button>
        )}
      </div>

      {value ? (
        <div className="relative overflow-hidden rounded-xl border border-border bg-muted/40">
          {type === "image" && (
            <div
              className={cn(
                "relative w-full bg-black/5 dark:bg-black/30 flex items-center justify-center",
                compact ? "h-28" : "h-40"
              )}
            >
              {previewBroken ? (
                <div className="flex flex-col items-center gap-1.5 p-3 text-center text-muted-foreground">
                  <ImageOff className="h-6 w-6" />
                  <p className="text-[11px] font-medium text-foreground">
                    Preview unavailable in browser
                  </p>
                  <p className="text-[10px]">
                    Asset uploaded and ready to process
                  </p>
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={value.previewUrl}
                  alt={value.name}
                  onError={() => setPreviewErrorFor(value.previewUrl)}
                  className="h-full w-full object-contain"
                />
              )}
            </div>
          )}
          {type === "video" && (
            previewBroken ? (
              <div className="flex h-28 flex-col items-center justify-center gap-1 text-center text-muted-foreground p-3">
                <Film className="h-6 w-6" />
                <span className="text-[11px]">Video ready (preview unavailable)</span>
              </div>
            ) : (
              <video
                src={value.previewUrl}
                controls
                onError={() => setPreviewErrorFor(value.previewUrl)}
                className={cn(
                  "w-full bg-black object-contain",
                  compact ? "max-h-32" : "max-h-44"
                )}
              />
            )
          )}
          {type === "audio" && (
            <div className="p-3 bg-secondary/40">
              {previewBroken ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <FileAudio className="h-4 w-4" />
                  <span>Audio ready (preview unavailable)</span>
                </div>
              ) : (
                <audio
                  src={value.previewUrl}
                  controls
                  onError={() => setPreviewErrorFor(value.previewUrl)}
                  className="w-full h-9"
                />
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-border bg-card/80 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-foreground">
                {value.name}
              </p>
              {value.sizeBytes !== undefined && (
                <p className="font-mono text-[10px] text-muted-foreground">
                  {formatFileSize(value.sizeBytes)}
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setConfirmRemoveOpen(true)}
              disabled={disabled}
              aria-label={`Remove ${label}`}
              className="hover:text-destructive"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : urlMode ? (
        <div className="flex gap-2">
          <Input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder={`https://example.com/file.${type === "image" ? "png" : type === "video" ? "mp4" : "mp3"}`}
            disabled={disabled}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleApplyUrl();
              }
            }}
          />
          <Button
            type="button"
            variant="secondary"
            onClick={handleApplyUrl}
            disabled={disabled || !urlInput.trim()}
          >
            Add
          </Button>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => !disabled && !uploading && inputRef.current?.click()}
          onKeyDown={(e) => {
            if (
              (e.key === "Enter" || e.key === " ") &&
              !disabled &&
              !uploading
            ) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled && !uploading) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (disabled || uploading) return;
            const file = e.dataTransfer.files[0];
            if (file) void handleFile(file);
          }}
          className={cn(
            "group relative flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-center transition-all cursor-pointer",
            compact ? "px-3 py-4" : "px-4 py-6",
            dragging
              ? "border-primary bg-primary/8 scale-[1.01]"
              : "border-border bg-background/40 hover:border-primary/60 hover:bg-primary/4",
            (disabled || uploading) && "pointer-events-none opacity-65"
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT_MIME[type]}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
            }}
          />

          {uploading ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-foreground">
                  {uploadStatus || "Uploading..."}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Securely transferring to Magic Hour
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-muted-foreground group-hover:bg-primary/12 group-hover:text-primary transition-colors">
                {dragging ? (
                  <UploadCloud className="h-5 w-5" />
                ) : (
                  <Icon className="h-5 w-5" />
                )}
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-foreground">
                  Drop {type} or{" "}
                  <span className="text-primary underline underline-offset-2">
                    browse
                  </span>
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {hint ||
                    `Max ${CLIENT_MAX_UPLOAD_MB[type]} MB · ${ALLOWED_EXTENSIONS[type].slice(0, 4).join(", ").toUpperCase()}`}
                </p>
              </div>
            </>
          )}
        </div>
      )}

      <ConfirmDeleteDialog
        open={confirmRemoveOpen}
        onOpenChange={setConfirmRemoveOpen}
        title={`Remove uploaded ${type}?`}
        description={`This will permanently remove "${value?.name ?? "this file"}" from this workspace and clear its local preview from your browser.`}
        confirmLabel="Delete"
        onConfirm={handleConfirmedClear}
      />
    </div>
  );
}
