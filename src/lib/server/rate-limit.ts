import { getServerConfig } from "./env";

interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();
let lastCleanup = Date.now();

function cleanupBuckets(now: number, windowMs: number) {
  if (now - lastCleanup < 60_000) return;
  lastCleanup = now;
  const cutoff = now - windowMs;
  for (const [key, bucket] of buckets.entries()) {
    const active = bucket.timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      bucket.timestamps = active;
    }
  }
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * In-memory sliding-window rate limiter per IP & route bucket.
 * Suitable for single-instance/dev and basic edge protection;
 * for multi-region high-traffic Vercel production, back with Upstash Redis / KV.
 */
export function checkRateLimit(
  request: Request,
  group: "generate" | "upload" | "poll" | "account" | "estimate",
  multiplier = 1
): RateLimitResult {
  const { rateLimitMax, rateLimitWindowMs } = getServerConfig();
  const limit = Math.max(1, Math.floor(rateLimitMax * multiplier));
  const now = Date.now();
  cleanupBuckets(now, rateLimitWindowMs);

  const ip = extractClientIp(request);
  const key = `${group}:${ip}`;
  const cutoff = now - rateLimitWindowMs;

  const existing = buckets.get(key) ?? { timestamps: [] };
  const active = existing.timestamps.filter((ts) => ts > cutoff);

  if (active.length >= limit) {
    const oldest = active[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + rateLimitWindowMs - now) / 1000)
    );
    buckets.set(key, { timestamps: active });
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  active.push(now);
  buckets.set(key, { timestamps: active });

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - active.length),
    retryAfterSeconds: 0,
  };
}

export function rateLimitHeaders(result: RateLimitResult): HeadersInit {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
  };
  if (!result.allowed) {
    headers["Retry-After"] = String(result.retryAfterSeconds);
  }
  return headers;
}
