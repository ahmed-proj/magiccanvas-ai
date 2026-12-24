import { NextResponse } from "next/server";
import {
  errorResponse,
  isAccessGranted,
  isAccessProtected,
} from "@/lib/server/access-guard";
import { verifyMagicHourAccount } from "@/lib/server/magic-hour";
import { checkRateLimit, rateLimitHeaders } from "@/lib/server/rate-limit";

export async function GET(request: Request) {
  const limit = checkRateLimit(request, "account", 1.5);
  if (!limit.allowed) {
    return errorResponse(
      {
        code: "RATE_LIMITED",
        message: "Too many account verification requests. Please wait a moment.",
        retryAfter: limit.retryAfterSeconds,
      },
      429,
      rateLimitHeaders(limit)
    );
  }

  const protectedFlag = isAccessProtected();
  const unlocked = isAccessGranted(request);

  // If deployment is access-protected and passcode is not yet provided,
  // avoid leaking account email/credits while still reporting configured state.
  if (protectedFlag && !unlocked) {
    return NextResponse.json(
      {
        configured: Boolean(process.env.MAGIC_HOUR_API_KEY?.trim()),
        connected: false,
        accessProtected: true,
        accessUnlocked: false,
      },
      { headers: { ...rateLimitHeaders(limit), "Cache-Control": "no-store" } }
    );
  }

  const status = await verifyMagicHourAccount(protectedFlag, unlocked);
  return NextResponse.json(status, {
    headers: { ...rateLimitHeaders(limit), "Cache-Control": "no-store" },
  });
}
