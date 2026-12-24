import { NextResponse, type NextRequest } from "next/server";
import { projectIdSchema } from "@/lib/schemas";
import type { MediaKind } from "@/lib/types";
import { enforceAccessGuard, errorResponse } from "@/lib/server/access-guard";
import {
  deleteRemoteProject,
  getProjectStatus,
  normalizeMagicHourError,
} from "@/lib/server/magic-hour";
import { checkRateLimit, rateLimitHeaders } from "@/lib/server/rate-limit";

function parseKind(raw: string): MediaKind | null {
  if (raw === "image" || raw === "video") return raw;
  return null;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ kind: string; id: string }> }
) {
  const guardError = enforceAccessGuard(request);
  if (guardError) return guardError;

  const limit = checkRateLimit(request, "poll", 6);
  if (!limit.allowed) {
    return errorResponse(
      {
        code: "RATE_LIMITED",
        message: "Polling too frequently. Please wait a moment.",
        retryAfter: limit.retryAfterSeconds,
      },
      429,
      rateLimitHeaders(limit)
    );
  }

  const { kind: rawKind, id: rawId } = await context.params;
  const kind = parseKind(rawKind);
  if (!kind) {
    return errorResponse(
      { code: "VALIDATION_ERROR", message: "Invalid project kind." },
      400,
      rateLimitHeaders(limit)
    );
  }

  const parsedId = projectIdSchema.safeParse(rawId);
  if (!parsedId.success) {
    return errorResponse(
      { code: "VALIDATION_ERROR", message: "Invalid project ID." },
      400,
      rateLimitHeaders(limit)
    );
  }

  try {
    const status = await getProjectStatus(kind, parsedId.data);
    return NextResponse.json(status, {
      headers: { ...rateLimitHeaders(limit), "Cache-Control": "no-store" },
    });
  } catch (err) {
    const normalized = await normalizeMagicHourError(err);
    return errorResponse(normalized.payload, normalized.status, rateLimitHeaders(limit));
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ kind: string; id: string }> }
) {
  const guardError = enforceAccessGuard(request);
  if (guardError) return guardError;

  const limit = checkRateLimit(request, "account", 1.5);
  if (!limit.allowed) {
    return errorResponse(
      {
        code: "RATE_LIMITED",
        message: "Too many delete requests. Please wait a moment.",
        retryAfter: limit.retryAfterSeconds,
      },
      429,
      rateLimitHeaders(limit)
    );
  }

  const { kind: rawKind, id: rawId } = await context.params;
  const kind = parseKind(rawKind);
  if (!kind) {
    return errorResponse(
      { code: "VALIDATION_ERROR", message: "Invalid project kind." },
      400,
      rateLimitHeaders(limit)
    );
  }

  const parsedId = projectIdSchema.safeParse(rawId);
  if (!parsedId.success) {
    return errorResponse(
      { code: "VALIDATION_ERROR", message: "Invalid project ID." },
      400,
      rateLimitHeaders(limit)
    );
  }

  try {
    await deleteRemoteProject(kind, parsedId.data);
    return NextResponse.json(
      { deleted: true, id: parsedId.data },
      { headers: rateLimitHeaders(limit) }
    );
  } catch (err) {
    const normalized = await normalizeMagicHourError(err);
    return errorResponse(normalized.payload, normalized.status, rateLimitHeaders(limit));
  }
}
