"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Film,
  History,
  ImagePlus,
  Loader2,
  MessageSquareText,
  Send,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { setToolHandoff } from "@/lib/client/handoff";
import {
  readAccessToken,
  saveTextHistory,
  type TextHistoryRecord,
} from "@/lib/client/storage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";

const MODELS = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite",
    desc: "Fast text generation",
  },
  {
    id: "gemini-3.1-flash-lite",
    label: "Gemini 3.1 Flash-Lite",
    desc: "Lightweight text generation",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    desc: "Text generation and reasoning",
  },
] as const;

const PRESETS = [
  {
    label: "Enhance Image Prompt",
    system:
      "You are an expert AI image prompt engineer. Expand the user's idea into a vivid, detailed, photorealistic single-paragraph prompt suitable for FLUX, Seedream, or GPT Image. Return only the prompt.",
    prompt:
      "A futuristic glass library floating above misty pine mountains at dawn",
  },
  {
    label: "Video Scene Script",
    system:
      "You write concise cinematic shot descriptions (subject, motion, camera move, lighting, audio cues) ideal for AI text-to-video models.",
    prompt: "A 10-second luxury espresso commercial shot in slow motion",
  },
  {
    label: "Social Captions",
    system:
      "Write 3 crisp, engaging social media captions with subtle emojis and 5 relevant hashtags.",
    prompt:
      "Launching a new dark-mode AI creative studio for designers and filmmakers",
  },
  {
    label: "Summarize & Polish",
    system:
      "Rewrite the provided text so it is concise, clear, and professional while preserving every key detail.",
    prompt:
      "We built a new tool that lets you create images and videos in one place without needing a backend server or database and everything saves in your browser.",
  },
];

export default function TextAssistantPage() {
  const router = useRouter();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [prompt, setPrompt] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [model, setModel] = useState<(typeof MODELS)[number]["id"]>(
    "gemini-3.5-flash-lite",
  );
  const [temperature, setTemperature] = useState(0.7);
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<string | null>(null);
  const [usageText, setUsageText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch("/api/text", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { configured?: boolean }) => {
        if (active) setConfigured(Boolean(data.configured));
      })
      .catch(() => {
        if (active) setConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) {
      toast.error("Please enter a prompt first.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setUsageText(null);
    setCopied(false);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      const token = readAccessToken();
      if (token) headers["x-studio-access-token"] = token;

      const res = await fetch("/api/text", {
        method: "POST",
        headers,
        body: JSON.stringify({
          prompt: prompt.trim(),
          systemPrompt: systemPrompt.trim() || undefined,
          model,
          temperature,
        }),
      });

      const data = (await res.json()) as {
        text?: string;
        model?: string;
        usage?: { totalTokenCount?: number } | null;
        error?: { message?: string };
      };

      if (!res.ok || !data.text) {
        const msg = data.error?.message || "Failed to generate text response.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      setResponse(data.text);
      if (data.usage?.totalTokenCount) {
        setUsageText(
          `${data.usage.totalTokenCount} tokens · ${data.model ?? model}`,
        );
      } else {
        setUsageText(data.model ?? model);
      }

      const record: TextHistoryRecord = {
        id: `txt:${Date.now()}`,
        prompt: prompt.trim(),
        systemPrompt: systemPrompt.trim() || undefined,
        response: data.text,
        model: data.model ?? model,
        createdAt: new Date().toISOString(),
      };
      await saveTextHistory(record);
      toast.success("Response generated");
    } catch {
      const msg = "Network error while contacting the text AI API.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Response copied to clipboard");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy text.");
    }
  };

  const handleSendTo = (
    target: "ai-image-generator" | "text-to-video",
    text: string,
  ) => {
    setToolHandoff({
      targetTool: target,
      params: { prompt: text.slice(0, 2000) },
    });
    toast.success(
      target === "ai-image-generator"
        ? "Prompt sent to Text to Image"
        : "Prompt sent to Text to Video",
    );
    router.push(target === "ai-image-generator" ? "/image" : "/video");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400 ring-1 ring-violet-500/20">
            <MessageSquareText className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                AI Text Assistant
              </h1>
              <Badge variant={configured ? "success" : "warning"}>
                {configured === null
                  ? "Checking..."
                  : configured
                    ? "Gemini Connected"
                    : "Key Missing"}
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Generate, rewrite, brainstorm, and craft studio-ready prompts via
              the Google Gemini API (free tier available).
            </p>
          </div>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link href="/history?tab=chat">
            <History className="h-3.5 w-3.5" />
            Chat History
          </Link>
        </Button>
      </div>

      {/* Main split workspace */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[420px_1fr] items-start">
        {/* Controls */}
        <Card className="p-5">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Presets */}
            <div className="space-y-2">
              <Label>Quick Templates</Label>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setSystemPrompt(preset.system);
                      setPrompt(preset.prompt);
                    }}
                    className="rounded-lg border border-border bg-secondary/50 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Prompt */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="text-prompt">Prompt</Label>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {prompt.length.toLocaleString()} / 12,000
                </span>
              </div>
              <Textarea
                id="text-prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                maxLength={12000}
                placeholder="Ask anything — enhance an image prompt, draft a video script, brainstorm ideas, summarize text..."
                className="min-h-[140px]"
                disabled={loading}
              />
            </div>

            {/* Optional system prompt */}
            <div className="space-y-2">
              <Label htmlFor="text-system">System Instruction (Optional)</Label>
              <Textarea
                id="text-system"
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                maxLength={2000}
                placeholder="e.g. You are a concise creative director..."
                className="min-h-[72px]"
                disabled={loading}
              />
            </div>

            {/* Model selector */}
            <div className="space-y-2">
              <Label>Model</Label>
              <Select
                value={model}
                onValueChange={(v) =>
                  setModel(v as (typeof MODELS)[number]["id"])
                }
                disabled={loading}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MODELS.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      <div className="flex flex-col text-left">
                        <span className="font-medium">{m.label}</span>
                        <span className="text-[10px] text-muted-foreground">
                          {m.desc}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Temperature */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Label>Creativity (Temperature)</Label>
                <span className="font-mono text-xs font-semibold">
                  {temperature.toFixed(1)}
                </span>
              </div>
              <Slider
                min={0}
                max={2}
                step={0.1}
                disabled={loading}
                value={[temperature]}
                onValueChange={(v) => setTemperature(v[0] ?? 0.7)}
              />
            </div>

            <Button
              type="submit"
              variant="glow"
              size="lg"
              className="w-full"
              disabled={loading || !prompt.trim()}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Generate Response
                </>
              )}
            </Button>

            {configured === false && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-3 text-xs text-amber-800 dark:text-amber-300 space-y-1.5">
                <p className="font-semibold">Setup required for Text AI</p>
                <p className="text-[11px] opacity-90">
                  Add <code className="font-mono">GEMINI_API_KEY</code> to{" "}
                  <code className="font-mono">.env.local</code> using a free key
                  from Google AI Studio and restart the server.
                </p>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
                >
                  Get free Gemini API key
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </form>
        </Card>

        {/* Response Output */}
        <div className="space-y-5 min-w-0">
          <Card className="min-h-[360px] flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">
                  Generated Response
                </span>
                {usageText && (
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {usageText}
                  </Badge>
                )}
              </div>

              {response && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCopy(response)}
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleSendTo("ai-image-generator", response)}
                    title="Send to Text to Image"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">To Image</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleSendTo("text-to-video", response)}
                    title="Send to Text to Video"
                  >
                    <Film className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">To Video</span>
                  </Button>
                </div>
              )}
            </div>

            <div className="flex-1 p-5">
              {loading ? (
                <div className="space-y-3 py-4">
                  <div className="h-4 w-3/4 rounded-md bg-muted animate-pulse" />
                  <div className="h-4 w-full rounded-md bg-muted animate-pulse" />
                  <div className="h-4 w-5/6 rounded-md bg-muted animate-pulse" />
                  <div className="h-4 w-2/3 rounded-md bg-muted animate-pulse" />
                </div>
              ) : errorMsg ? (
                <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/12 text-destructive">
                    <AlertCircle className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    Could not generate response
                  </p>
                  <p className="max-w-md text-xs text-muted-foreground leading-relaxed">
                    {errorMsg}
                  </p>
                </div>
              ) : response ? (
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                  {response}
                </div>
              ) : (
                <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-center text-muted-foreground">
                  <MessageSquareText className="h-8 w-8 opacity-60" />
                  <p className="text-sm font-medium text-foreground">
                    Ready when you are
                  </p>
                  <p className="max-w-sm text-xs">
                    Enter a prompt or pick a template on the left to generate
                    text, copy it, or send it straight into Image/Video Studio.
                  </p>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
