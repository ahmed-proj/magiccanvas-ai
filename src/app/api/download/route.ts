import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/server/access-guard";
import { checkRateLimit, rateLimitHeaders } from "@/lib/server/rate-limit";

const ALLOWED_HOST_SUFFIXES = [".magichour.ai", ".magichour-cdn.com"];
const ALLOWED_EXACT_HOSTS = new Set(["magichour.ai", "videos.magichour.ai"]);

function isAllowedMediaUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      ALLOWED_EXACT_HOSTS.has(host) ||
      ALLOWED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeFilename(raw: string | null): string {
  const cleaned = (raw ?? "magiccanvas-output")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/\.{2,}/g, ".")
    .slice(0, 80);
  return cleaned || "magiccanvas-output";
}

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(request, "poll", 3);
  if (!limit.allowed) {
    return errorResponse(
      {
        code: "RATE_LIMITED",
        message: "Too many download requests. Please wait a moment.",
        retryAfter: limit.retryAfterSeconds,
      },
      429,
      rateLimitHeaders(limit)
    );
  }

  const rawUrl = request.nextUrl.searchParams.get("url");
  const filename = sanitizeFilename(request.nextUrl.searchParams.get("filename"));
  if (!rawUrl) {
    return errorResponse(
      { code: "VALIDATION_ERROR", message: "Missing download URL." },
      400
    );
  }

  const target = isAllowedMediaUrl(rawUrl);
  if (!target) {
    return errorResponse(
      {
        code: "FORBIDDEN",
        message: "Download proxy only allows official Magic Hour HTTPS media URLs.",
      },
      403
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);

  try {
    const upstream = await fetch(target.toString(), {
      signal: controller.signal,
      cache: "no-store",
    });

    if (!upstream.ok) {
      return errorResponse(
        {
          code: upstream.status === 404 || upstream.status === 403 ? "NOT_FOUND" : "GENERATION_FAILED",
          message:
            upstream.status === 403 || upstream.status === 404
              ? "This media link has expired or is no longer available. Try refreshing the project from Magic Hour."
              : "Failed to fetch media file from storage.",
        },
        upstream.status === 403 || upstream.status === 404 ? 410 : 502
      );
    }

    const contentType =
      upstream.headers.get("content-type") || "application/octet-stream";
    const contentLength = upstream.headers.get("content-length");

    const headers = new Headers();
    headers.set("Content-Type", contentType);
    headers.set("Content-Disposition", `attachment; filename="${filename}"`);
    headers.set("Cache-Control", "no-store");
    if (contentLength) headers.set("Content-Length", contentLength);

    return new Response(upstream.body, {
      status: 200,
      headers,
    });
  } catch {
    return errorResponse(
      {
        code: "TIMEOUT",
        message: "Download timed out or media link is unreachable.",
      },
      504
    );
  } finally {
    clearTimeout(timer);
  }
}
