import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { ApiErrorPayload } from "../types";
import { getServerConfig } from "./env";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isAccessProtected(): boolean {
  return getServerConfig().accessToken !== null;
}

export function isAccessGranted(request: Request): boolean {
  const { accessToken } = getServerConfig();
  if (!accessToken) return true;
  const provided = request.headers.get("x-studio-access-token")?.trim() ?? "";
  if (!provided) return false;
  return safeEqual(provided, accessToken);
}

/**
 * Checks optional deployment access token on credit-consuming / mutating routes.
 * Returns a NextResponse error if unauthorized, or null when allowed.
 */
export function enforceAccessGuard(request: Request): NextResponse | null {
  if (!isAccessGranted(request)) {
    const error: ApiErrorPayload = {
      code: "UNAUTHORIZED_ACCESS",
      message:
        "This deployment is access-protected. Enter the Studio access passcode in Settings or the top bar to continue.",
    };
    return NextResponse.json({ error }, { status: 401 });
  }
  return null;
}

export function errorResponse(
  error: ApiErrorPayload,
  status: number,
  extraHeaders?: HeadersInit
): NextResponse {
  return NextResponse.json(
    { error },
    {
      status,
      headers: extraHeaders,
    }
  );
}
