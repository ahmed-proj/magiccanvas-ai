import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceAccessGuard, errorResponse } from "@/lib/server/access-guard";
import { checkRateLimit, rateLimitHeaders } from "@/lib/server/rate-limit";

const AIMLAPI_ENDPOINT = "https://api.aimlapi.com/v1/chat/completions";
const UNCENSORED_MODEL = "aimlapi/muse-glimmer-1.5-30b-uncensored";
const CONTEXT_LIMIT_TOKENS = 262_144;
const MAX_OUTPUT_TOKENS = 32_768;
const SAFETY_BUFFER_TOKENS = 1_024;
const REQUEST_TIMEOUT_MS = 90_000;

const chatMessageSchema = z.object({
  role: z.enum(["system", "user", "assistant"]),
  content: z.string().trim().min(1).max(200_000),
});

const uncensoredChatSchema = z.object({
  messages: z
    .array(chatMessageSchema)
    .min(1, "At least one message is required.")
    .max(200, "Conversation exceeded maximum message limit."),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(64).max(MAX_OUTPUT_TOKENS).optional(),
});

function getAimlApiKey(): string | null {
  const raw = process.env.AIMLAPI_KEY?.trim() ?? "";
  if (!raw || raw === "your_aimlapi_key_here") return null;
  return raw;
}

function sanitizeAimlError(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/sk-[A-Za-z0-9._-]+/gi, "[redacted]")
    .trim()
    .slice(0, 450);
}

/**
 * Rough token approximation (~4 chars per token + framing overhead)
 * used to safely trim oldest history messages within the 262,144-token window.
 */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4) + 6;
}

function trimMessagesToContext(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  maxOutputTokens: number
): Array<{ role: "system" | "user" | "assistant"; content: string }> {
  const budget = Math.max(
    1_024,
    CONTEXT_LIMIT_TOKENS - maxOutputTokens - SAFETY_BUFFER_TOKENS
  );

  const systemMessages = messages.filter((m) => m.role === "system");
  const convoMessages = messages.filter((m) => m.role !== "system");

  let usedTokens = systemMessages.reduce(
    (sum, m) => sum + estimateTokens(m.content),
    0
  );

  const kept: Array<{ role: "system" | "user" | "assistant"; content: string }> =
    [];

  // Walk backwards so newest turns (especially latest user prompt) are preserved
  for (let i = convoMessages.length - 1; i >= 0; i -= 1) {
    const msg = convoMessages[i];
    const cost = estimateTokens(msg.content);
    if (kept.length === 0 || usedTokens + cost <= budget) {
      kept.unshift(msg);
      usedTokens += cost;
    } else {
      break;
    }
  }

  return [...systemMessages, ...kept];
}

export async function GET(request: Request) {
  const limit = checkRateLimit(request, "account", 2);
  if (!limit.allowed) {
    return errorResponse(
      {
        code: "RATE_LIMITED",
        message: "Too many status requests. Please wait a moment.",
        retryAfter: limit.retryAfterSeconds,
      },
      429,
      rateLimitHeaders(limit)
    );
  }

  return NextResponse.json(
    {
      configured: Boolean(getAimlApiKey()),
      model: UNCENSORED_MODEL,
      contextLength: CONTEXT_LIMIT_TOKENS,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
    },
    { headers: { ...rateLimitHeaders(limit), "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  const guardError = enforceAccessGuard(request);
  if (guardError) return guardError;

  const limit = checkRateLimit(request, "generate", 1.5);
  if (!limit.allowed) {
    return errorResponse(
      {
        code: "RATE_LIMITED",
        message: `Rate limit reached. Please wait ${limit.retryAfterSeconds}s before sending another message.`,
        retryAfter: limit.retryAfterSeconds,
      },
      429,
      rateLimitHeaders(limit)
    );
  }

  const apiKey = getAimlApiKey();
  if (!apiKey) {
    return errorResponse(
      {
        code: "MISSING_API_KEY",
        message:
          "AIMLAPI_KEY is not configured. Add it to .env.local on the server and restart the app.",
      },
      503,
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

  const parsed = uncensoredChatSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid chat request.",
      },
      400,
      rateLimitHeaders(limit)
    );
  }

  const maxTokens = parsed.data.maxTokens ?? 2048;
  const trimmedMessages = trimMessagesToContext(parsed.data.messages, maxTokens);

  const hasUserMessage = trimmedMessages.some((m) => m.role === "user");
  if (!hasUserMessage) {
    return errorResponse(
      {
        code: "VALIDATION_ERROR",
        message: "Include at least one user message.",
      },
      400,
      rateLimitHeaders(limit)
    );
  }

  const payload: Record<string, unknown> = {
    model: UNCENSORED_MODEL,
    messages: trimmedMessages,
    max_tokens: maxTokens,
  };
  if (parsed.data.temperature !== undefined) {
    payload.temperature = parsed.data.temperature;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const upstream = await fetch(AIMLAPI_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      let errMsg = "";
      try {
        const errJson = (await upstream.json()) as {
          message?: string;
          error?: string | { message?: string };
        };
        if (typeof errJson.message === "string") {
          errMsg = errJson.message;
        } else if (typeof errJson.error === "string") {
          errMsg = errJson.error;
        } else if (errJson.error && typeof errJson.error.message === "string") {
          errMsg = errJson.error.message;
        }
      } catch {
        // ignore JSON parse failure
      }

      const safeMessage = sanitizeAimlError(errMsg);

      if (upstream.status === 401) {
        return errorResponse(
          {
            code: "INVALID_API_KEY",
            message:
              safeMessage ||
              "AIMLAPI_KEY was rejected. Verify your AI/ML API key in .env.local.",
          },
          401,
          rateLimitHeaders(limit)
        );
      }

      if (upstream.status === 403) {
        return errorResponse(
          {
            code: "INSUFFICIENT_CREDITS",
            message:
              safeMessage ||
              "Access denied or insufficient AI/ML API credits. Check your billing and key permissions.",
          },
          403,
          rateLimitHeaders(limit)
        );
      }

      if (upstream.status === 429) {
        const retryHeader = upstream.headers.get("retry-after");
        const retryAfter = retryHeader
          ? Number.parseInt(retryHeader, 10)
          : undefined;
        return errorResponse(
          {
            code: "RATE_LIMITED",
            message:
              safeMessage ||
              "AI/ML API rate limit reached. Please wait a moment and try again.",
            retryAfter:
              retryAfter && Number.isFinite(retryAfter) ? retryAfter : undefined,
          },
          429,
          rateLimitHeaders(limit)
        );
      }

      if (upstream.status === 400 || upstream.status === 422) {
        return errorResponse(
          {
            code: "VALIDATION_ERROR",
            message:
              safeMessage ||
              "The model rejected the request parameters. Try shortening the message or adjusting settings.",
          },
          upstream.status,
          rateLimitHeaders(limit)
        );
      }

      return errorResponse(
        {
          code: "GENERATION_FAILED",
          message:
            safeMessage || `AI/ML API returned HTTP ${upstream.status}.`,
        },
        upstream.status >= 400 && upstream.status < 600
          ? upstream.status
          : 502,
        rateLimitHeaders(limit)
      );
    }

    const data = (await upstream.json()) as {
      model?: string;
      choices?: Array<{
        message?: {
          role?: string;
          content?: string | Array<{ type?: string; text?: string }>;
        };
        finish_reason?: string;
      }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
      };
    };

    const rawContent = data.choices?.[0]?.message?.content;
    const text =
      typeof rawContent === "string"
        ? rawContent.trim()
        : Array.isArray(rawContent)
          ? rawContent
              .map((part) => (typeof part.text === "string" ? part.text : ""))
              .join("")
              .trim()
          : "";

    if (!text) {
      return errorResponse(
        {
          code: "GENERATION_FAILED",
          message: "The model returned an empty response. Please try again.",
        },
        502,
        rateLimitHeaders(limit)
      );
    }

    return NextResponse.json(
      {
        message: text,
        model: data.model ?? UNCENSORED_MODEL,
        finishReason: data.choices?.[0]?.finish_reason ?? "stop",
        trimmed: trimmedMessages.length < parsed.data.messages.length,
        usage: data.usage
          ? {
              promptTokens: data.usage.prompt_tokens,
              completionTokens: data.usage.completion_tokens,
              totalTokens: data.usage.total_tokens,
            }
          : null,
      },
      { headers: { ...rateLimitHeaders(limit), "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return errorResponse(
        {
          code: "TIMEOUT",
          message:
            "The request to AI/ML API timed out (90s limit). Try a shorter prompt or lower max output tokens.",
        },
        504,
        rateLimitHeaders(limit)
      );
    }
    return errorResponse(
      {
        code: "INTERNAL_ERROR",
        message:
          "Could not reach the AI/ML API endpoint. Please check your network and try again.",
      },
      502,
      rateLimitHeaders(limit)
    );
  } finally {
    clearTimeout(timer);
  }
}
