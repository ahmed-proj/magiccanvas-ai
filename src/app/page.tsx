"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Film,
  History,
  Image as ImageIcon,
  ImageOff,
  KeyRound,
  Lock,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useStudio } from "@/components/providers";
import { ACCENT_STYLES, TOOL_ICONS } from "@/components/studio/tool-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { TOOL_CATALOG, TOOL_LIST } from "@/lib/catalog";
import { getAllHistoryItems } from "@/lib/client/storage";
import type { HistoryItem } from "@/lib/types";
import {
  cn,
  formatCredits,
  formatRelativeTime,
  isUrlExpired,
} from "@/lib/utils";

export default function StudioHomePage() {
  const { accountStatus, accountLoading, refreshAccount, setAccessDialogOpen } =
    useStudio();
  const [recentItems, setRecentItems] = useState<HistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const all = await getAllHistoryItems();
        setRecentItems(all.slice(0, 6));
      } finally {
        setLoadingHistory(false);
      }
    };
    void load();
    const listener = () => void load();
    window.addEventListener("magiccanvas:history-updated", listener);
    return () =>
      window.removeEventListener("magiccanvas:history-updated", listener);
  }, []);

  const createTools = TOOL_LIST.filter((t) => t.category === "create");
  const transformTools = TOOL_LIST.filter((t) => t.category === "transform");
  const connected = Boolean(accountStatus?.connected && accountStatus.account);
  const locked = Boolean(
    accountStatus?.accessProtected && !accountStatus?.accessUnlocked,
  );

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 sm:p-10 shadow-sm">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-violet-600/18 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-cyan-500/14 blur-3xl" />

        <div className="relative z-10 grid gap-6 lg:grid-cols-[1fr_320px] lg:items-center">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary dark:text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              Powered by official Magic Hour SDK
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground leading-[1.08]">
              One creative studio for{" "}
              <span className="bg-linear-to-r from-violet-500 via-indigo-400 to-cyan-400 bg-clip-text text-transparent">
                images, video &amp; motion
              </span>
            </h1>

            <p className="max-w-2xl text-sm sm:text-base text-muted-foreground leading-relaxed">
              Generate cinema-grade visuals with FLUX, Seedream, GPT Image,
              Kling, Veo 3.1, Seedance, and LTX 2.5 — swap faces and outfits,
              upscale to 4×, remove backgrounds, and lip-sync audio with zero
              database setup.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button asChild variant="glow" size="lg">
                <Link href="/image">
                  Generate Image
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/video">
                  <Film className="h-4 w-4" />
                  Create Video
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/text">
                  <MessageSquareText className="h-4 w-4" />
                  Text AI
                </Link>
              </Button>
              <Button asChild variant="ghost" size="lg">
                <Link href="/history">
                  <History className="h-4 w-4" />
                  View History
                </Link>
              </Button>
            </div>
          </div>

          {/* Live Account Verification Card */}
          <div className="rounded-2xl border border-border bg-background/70 backdrop-blur-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                API Connection
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => void refreshAccount(true)}
                disabled={accountLoading}
                aria-label="Verify Magic Hour account"
              >
                <RefreshCw
                  className={cn(
                    "h-3.5 w-3.5",
                    accountLoading && "animate-spin",
                  )}
                />
              </Button>
            </div>

            {accountLoading && !accountStatus ? (
              <div className="space-y-3">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-9 w-24" />
                <Skeleton className="h-4 w-44" />
              </div>
            ) : connected && accountStatus?.account ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Connected &amp; Verified
                </div>
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="font-mono text-3xl font-bold text-foreground">
                      {formatCredits(accountStatus.account.credits)}
                    </div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Coins className="h-3 w-3 text-amber-500" />
                      available credits
                    </div>
                  </div>
                  <Badge className="uppercase">
                    {accountStatus.account.tier}
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-1 border-t border-border">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  API key secured server-side only
                </div>
              </div>
            ) : locked ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-600 dark:text-amber-400">
                  <Lock className="h-4 w-4" />
                  Access Passcode Required
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  This deployment is protected by `STUDIO_ACCESS_TOKEN`. Unlock
                  to verify credits and run generations.
                </p>
                <Button
                  size="sm"
                  className="w-full"
                  onClick={() => setAccessDialogOpen(true)}
                >
                  Unlock Studio
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-600 dark:text-amber-400">
                  <KeyRound className="h-4 w-4" />
                  Connect Magic Hour Key
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {accountStatus?.error?.message ||
                    "Add MAGIC_HOUR_API_KEY to .env.local to unlock live generation and credit verification."}
                </p>
                <Button
                  asChild
                  size="sm"
                  variant="secondary"
                  className="w-full"
                >
                  <Link href="/settings">Open Setup Guide</Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Create Suite */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
              Create from Scratch
            </h2>
            <p className="text-xs text-muted-foreground">
              Generate images, videos, and animated clips with real-time polling
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {createTools.map((tool) => {
            const Icon = TOOL_ICONS[tool.id];
            const accent = ACCENT_STYLES[tool.accent];
            return (
              <Link
                key={tool.id}
                href={tool.href}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card p-5 transition-all hover:border-primary/45 hover:shadow-lg hover:shadow-primary/5 hover:-translate-y-0.5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div
                      className={cn(
                        "flex h-11 w-11 items-center justify-center rounded-xl ring-1",
                        accent.bg,
                        accent.text,
                        accent.ring,
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {tool.badge && <Badge>{tool.badge}</Badge>}
                      <Badge variant="outline" className="capitalize">
                        {tool.kind}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-foreground group-hover:text-primary transition-colors">
                      {tool.label}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {tool.description}
                    </p>
                  </div>
                </div>
                <div className="mt-5 flex items-center justify-between text-xs font-medium text-muted-foreground group-hover:text-primary transition-colors">
                  <span>Open studio</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Transform Suite */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
            Edit &amp; Transform
          </h2>
          <p className="text-xs text-muted-foreground">
            Precision editing, swaps, enhancement, and audio synchronization
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {transformTools.map((tool) => {
            const Icon = TOOL_ICONS[tool.id];
            const accent = ACCENT_STYLES[tool.accent];
            return (
              <Link
                key={tool.id}
                href={tool.href}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-4 transition-all hover:border-primary/40 hover:bg-secondary/35"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div
                      className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-lg ring-1",
                        accent.bg,
                        accent.text,
                        accent.ring,
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <Badge variant="outline" className="text-[10px] capitalize">
                      {tool.kind}
                    </Badge>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                      {tool.label}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                      {tool.description}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Recent IndexedDB Creations */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
              Recent Generations
            </h2>
            <p className="text-xs text-muted-foreground">
              Stored locally in your browser with IndexedDB
            </p>
          </div>
          {recentItems.length > 0 && (
            <Button asChild variant="ghost" size="sm">
              <Link href="/history">
                See all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
        </div>

        {loadingHistory ? (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square rounded-2xl" />
            ))}
          </div>
        ) : recentItems.length === 0 ? (
          <Card className="flex flex-col items-center justify-center gap-3 p-10 text-center border-dashed">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
              <ImageIcon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">
                No creations yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground max-w-sm">
                Start generating images or videos and they will appear here
                automatically for preview, download, and regeneration.
              </p>
            </div>
            <Button asChild size="sm">
              <Link href="/image">Create your first image</Link>
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
            {recentItems.map((item) => {
              const firstDownload = item.downloads[0];
              const expired = isUrlExpired(firstDownload?.expiresAt);
              return (
                <Link
                  key={item.id}
                  href="/history"
                  className="group relative overflow-hidden rounded-2xl border border-border bg-card transition-all hover:border-primary/40"
                >
                  <div className="relative aspect-square bg-muted/50 overflow-hidden">
                    {firstDownload?.url && !expired ? (
                      item.kind === "video" ? (
                        <video
                          src={firstDownload.url}
                          muted
                          playsInline
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={firstDownload.url}
                          alt={item.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-muted-foreground">
                        <ImageOff className="h-5 w-5" />
                        <span className="text-[10px]">
                          {expired
                            ? "Link expired"
                            : item.status === "complete"
                              ? "No preview"
                              : item.status}
                        </span>
                      </div>
                    )}
                    <Badge
                      variant="secondary"
                      className="absolute left-2 top-2 text-[9px] uppercase bg-background/85 backdrop-blur-sm"
                    >
                      {item.kind}
                    </Badge>
                  </div>
                  <div className="p-2.5">
                    <p className="truncate text-xs font-medium text-foreground">
                      {item.prompt || TOOL_CATALOG[item.tool].label}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
