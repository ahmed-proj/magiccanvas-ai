import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCredits(credits: number | null | undefined): string {
  if (credits === null || credits === undefined || Number.isNaN(credits)) {
    return "—";
  }
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(credits);
}

export function formatRelativeTime(isoDate: string): string {
  const timestamp = new Date(isoDate).getTime();
  if (Number.isNaN(timestamp)) return "";
  const diffSeconds = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSeconds < 10) return "just now";
  if (diffSeconds < 60) return `${diffSeconds}s ago`;
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function isUrlExpired(expiresAt?: string | null): boolean {
  if (!expiresAt) return false;
  const ts = new Date(expiresAt).getTime();
  if (Number.isNaN(ts)) return false;
  return ts <= Date.now();
}

export function formatExpiryStatus(expiresAt?: string | null): {
  expired: boolean;
  label: string;
} {
  if (!expiresAt) return { expired: false, label: "Available" };
  const ts = new Date(expiresAt).getTime();
  if (Number.isNaN(ts)) return { expired: false, label: "Available" };
  const diffMs = ts - Date.now();
  if (diffMs <= 0) return { expired: true, label: "Link expired" };
  const diffHours = Math.floor(diffMs / 3_600_000);
  if (diffHours < 1) {
    const mins = Math.max(1, Math.floor(diffMs / 60_000));
    return { expired: false, label: `Expires in ${mins}m` };
  }
  if (diffHours < 24) {
    return { expired: false, label: `Expires in ${diffHours}h` };
  }
  const diffDays = Math.floor(diffHours / 24);
  return { expired: false, label: `Expires in ${diffDays}d` };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split(".");
  if (parts.length < 2) return "";
  return parts[parts.length - 1] ?? "";
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins === 0) return `${secs}s`;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function buildDownloadFilename(
  name: string | undefined,
  tool: string,
  index: number,
  url: string
): string {
  const base = (name || `magiccanvas-${tool}`)
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  let ext = "bin";
  try {
    const pathname = new URL(url).pathname;
    const matched = pathname.match(/\.([a-z0-9]{2,5})$/i);
    if (matched?.[1]) ext = matched[1].toLowerCase();
  } catch {
    // ignore
  }
  const suffix = index > 0 ? `-${index + 1}` : "";
  return `${base || "magiccanvas-output"}${suffix}.${ext}`;
}
