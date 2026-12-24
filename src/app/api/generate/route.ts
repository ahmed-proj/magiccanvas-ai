import { NextResponse } from "next/server";
import { generateRequestSchema } from "@/lib/schemas";
import { enforceAccessGuard, errorResponse } from "@/lib/server/access-guard";
import {
  normalizeMagicHourError,
  startGeneration,
} from "@/lib/server/magic-hour";
import { checkRateLimit, rateLimitHeaders } from "@/lib/server/rate-limit";

export async function POST(request: Request) {
  const guardError = enforceAccessGuard(request);
  if (guardError) return guardError;

  const limit = checkRateLimit(request, "generate", 1);
  if (!limit.allowed) {
    return errorResponse(
      {
        code: "RATE_LIMITED",
        message: `Rate limit reached. Please wait ${limit.retryAfterSeconds}s before starting another generation.`,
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

  const parsed = generateRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Invalid generation parameters.";
    return errorResponse(
      {
        code: "VALIDATION_ERROR",
        message: firstIssue,
      },
      400,
      rateLimitHeaders(limit)
    );
  }

  try {
    const result = await startGeneration(parsed.data);
    return NextResponse.json(result, {
      status: 201,
      headers: { ...rateLimitHeaders(limit), "Cache-Control": "no-store" },
    });
  } catch (err) {
    const normalized = await normalizeMagicHourError(err);
    return errorResponse(normalized.payload, normalized.status, rateLimitHeaders(limit));
  }
}
