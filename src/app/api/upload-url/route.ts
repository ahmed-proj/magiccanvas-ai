import { NextResponse } from "next/server";
import { uploadUrlRequestSchema } from "@/lib/schemas";
import { formatFileSize } from "@/lib/utils";
import { enforceAccessGuard, errorResponse } from "@/lib/server/access-guard";
import { getServerConfig } from "@/lib/server/env";
import {
  createUploadUrl,
  normalizeMagicHourError,
} from "@/lib/server/magic-hour";
import { checkRateLimit, rateLimitHeaders } from "@/lib/server/rate-limit";

export async function POST(request: Request) {
  const guardError = enforceAccessGuard(request);
  if (guardError) return guardError;

  const limit = checkRateLimit(request, "upload", 2);
  if (!limit.allowed) {
    return errorResponse(
      {
        code: "RATE_LIMITED",
        message: "Too many upload requests. Please wait a moment.",
        retryAfter: limit.retryAfterSeconds,
      },
      429,
      rateLimitHeaders(limit)
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(
      { code: "VALIDATION_ERROR", message: "Invalid JSON request body." },
      400,
      rateLimitHeaders(limit)
    );
  }

  const parsed = uploadUrlRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid file metadata.";
    return errorResponse(
      {
        code: "VALIDATION_ERROR",
        message: firstIssue,
        details: parsed.error.flatten().fieldErrors as Record<string, string[]>,
      },
      400,
      rateLimitHeaders(limit)
    );
  }

  const { maxUploadBytes } = getServerConfig();
  const limitBytes = maxUploadBytes[parsed.data.type];
  if (parsed.data.sizeBytes > limitBytes) {
    return errorResponse(
      {
        code: "VALIDATION_ERROR",
        message: `${parsed.data.type.toUpperCase()} file exceeds the maximum allowed size of ${formatFileSize(limitBytes)}.`,
      },
      413,
      rateLimitHeaders(limit)
    );
  }

  try {
    const item = await createUploadUrl({
      type: parsed.data.type,
      extension: parsed.data.extension,
    });
    return NextResponse.json(
      {
        uploadUrl: item.uploadUrl,
        filePath: item.filePath,
        expiresAt: item.expiresAt,
      },
      { headers: { ...rateLimitHeaders(limit), "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const normalized = await normalizeMagicHourError(err);
    return errorResponse(normalized.payload, normalized.status, rateLimitHeaders(limit));
  }
}
