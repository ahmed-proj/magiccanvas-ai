import { NextResponse } from "next/server";
import { estimateRequestSchema } from "@/lib/schemas";
import { enforceAccessGuard, errorResponse } from "@/lib/server/access-guard";
import {
  estimateGenerationCredits,
  normalizeMagicHourError,
} from "@/lib/server/magic-hour";
import { checkRateLimit, rateLimitHeaders } from "@/lib/server/rate-limit";

export async function POST(request: Request) {
  const guardError = enforceAccessGuard(request);
  if (guardError) return guardError;

  const limit = checkRateLimit(request, "estimate", 3);
  if (!limit.allowed) {
    return errorResponse(
      {
        code: "RATE_LIMITED",
        message: "Too many estimate requests. Please wait a moment.",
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

  const parsed = estimateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      {
        code: "VALIDATION_ERROR",
        message: "Invalid estimate parameters.",
        details: parsed.error.flatten().fieldErrors as Record<string, string[]>,
      },
      400,
      rateLimitHeaders(limit)
    );
  }

  try {
    const result = await estimateGenerationCredits(parsed.data);
    return NextResponse.json(result, {
      headers: { ...rateLimitHeaders(limit), "Cache-Control": "no-store" },
    });
  } catch (err) {
    const normalized = await normalizeMagicHourError(err);
    return errorResponse(normalized.payload, normalized.status, rateLimitHeaders(limit));
  }
}
