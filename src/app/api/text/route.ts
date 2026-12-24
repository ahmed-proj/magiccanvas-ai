import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceAccessGuard, errorResponse } from "@/lib/server/access-guard";
import { checkRateLimit, rateLimitHeaders } from "@/lib/server/rate-limit";

const ALLOWED_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
] as const;

const textRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(1, "Please enter a prompt.")
    .max(12000, "Prompt must be under 12,000 characters."),
  systemPrompt: z.string().trim().max(2000).optional(),
  model: z.enum(ALLOWED_MODELS).optional(),
  temperature: z.number().min(0).max(2).default(0.7),
  maxOutputTokens: z.number().int().min(64).max(4096).default(1024),
});

function getGeminiConfig() {
  const rawKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  const apiKey =
    rawKey.length > 0 && rawKey !== "your_gemini_api_key_here" ? rawKey : null;
  const envModel = process.env.GEMINI_MODEL?.trim();
  const defaultModel =
    envModel && envModel.length > 0 ? envModel : "gemini-3.5-flash-lite";
  return { apiKey, defaultModel };
}

function sanitizeTextError(raw: string): string {
  return raw
    .replace(/AIza[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/key=[A-Za-z0-9_-]+/gi, "key=[redacted]")
    .trim()
    .slice(0, 400);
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
      rateLimitHeaders(limit),
    );
  }

  const { apiKey, defaultModel } = getGeminiConfig();
  return NextResponse.json(
    {
      configured: Boolean(apiKey),
      provider: "Google Gemini API (Free Tier Available)",
      defaultModel,
      models: ALLOWED_MODELS,
    },
    { headers: { ...rateLimitHeaders(limit), "Cache-Control": "no-store" } },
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
        message: `Rate limit reached. Please wait ${limit.retryAfterSeconds}s before trying again.`,
        retryAfter: limit.retryAfterSeconds,
      },
      429,
      rateLimitHeaders(limit),
    );
  }

  const { apiKey, defaultModel } = getGeminiConfig();
  if (!apiKey) {
    return errorResponse(
      {
        code: "MISSING_API_KEY",
        message:
          "GEMINI_API_KEY is not configured. Add a free Google AI Studio key to .env.local and restart the server.",
      },
      503,
      rateLimitHeaders(limit),
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(
      { code: "VALIDATION_ERROR", message: "Invalid JSON request body." },
      400,
      rateLimitHeaders(limit),
    );
  }

  const parsed = textRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid text request.",
      },
      400,
      rateLimitHeaders(limit),
    );
  }

  const selectedModel = parsed.data.model ?? defaultModel;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(selectedModel)}:generateContent`;

  const requestBody: Record<string, unknown> = {
    contents: [
      {
        role: "user",
        parts: [{ text: parsed.data.prompt }],
      },
    ],
    generationConfig: {
      temperature: parsed.data.temperature,
      maxOutputTokens: parsed.data.maxOutputTokens,
    },
    safetySettings: [
      { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
      { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
      { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
      { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
    ],
  };

  if (parsed.data.systemPrompt) {
    requestBody.systemInstruction = {
      parts: [{ text: parsed.data.systemPrompt }],
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);

  try {
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      let msg = "";
      try {
        const errJson = (await upstream.json()) as {
          error?: { message?: string };
        };
        msg = errJson.error?.message ?? "";
      } catch {
        // ignore JSON parse error
      }
      const safeMsg = sanitizeTextError(msg);

      if (upstream.status === 401 || upstream.status === 403) {
        return errorResponse(
          {
            code: "INVALID_API_KEY",
            message:
              safeMsg ||
              "GEMINI_API_KEY was rejected. Verify your key from Google AI Studio in .env.local.",
          },
          401,
          rateLimitHeaders(limit),
        );
      }

      if (upstream.status === 429) {
        return errorResponse(
          {
            code: "RATE_LIMITED",
            message:
              safeMsg ||
              "Gemini API free-tier quota or rate limit reached. Please wait a moment and try again.",
          },
          429,
          rateLimitHeaders(limit),
        );
      }

      return errorResponse(
        {
          code: "GENERATION_FAILED",
          message:
            safeMsg || `Text generation failed (HTTP ${upstream.status}).`,
        },
        upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502,
        rateLimitHeaders(limit),
      );
    }

    const data = (await upstream.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
        finishReason?: string;
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    };

    const firstCandidate = data.candidates?.[0];
    const parts = firstCandidate?.content?.parts ?? [];
    const text = parts
      .map((p) => p.text ?? "")
      .join("")
      .trim();

    if (!text) {
      const reason = firstCandidate?.finishReason;
      return errorResponse(
        {
          code: "GENERATION_FAILED",
          message: reason
            ? `No text returned (reason: ${reason}). Try rephrasing your prompt.`
            : "The model returned an empty response.",
        },
        502,
        rateLimitHeaders(limit),
      );
    }

    return NextResponse.json(
      {
        text,
        model: selectedModel,
        finishReason: firstCandidate?.finishReason ?? "STOP",
        usage: data.usageMetadata ?? null,
      },
      { headers: { ...rateLimitHeaders(limit), "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return errorResponse(
        {
          code: "TIMEOUT",
          message: "The text generation request timed out. Please try again.",
        },
        504,
        rateLimitHeaders(limit),
      );
    }
    return errorResponse(
      {
        code: "INTERNAL_ERROR",
        message:
          "Could not reach the Gemini API. Please check your connection and try again.",
      },
      502,
      rateLimitHeaders(limit),
    );
  } finally {
    clearTimeout(timer);
  }
}
