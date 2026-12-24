"use client";

import { useEffect, useState } from "react";
import { Coins, Loader2 } from "lucide-react";
import { fetchCreditEstimate } from "@/lib/client/api";
import type { ToolId } from "@/lib/types";
import { useStudio } from "@/components/providers";
import { formatCredits } from "@/lib/utils";

interface CreditEstimatePillProps {
  tool: ToolId;
  model?: string;
  resolution?: string;
  imageCount?: number;
  scaleFactor?: 2 | 4;
  mode?: string;
  startSeconds?: number;
  endSeconds?: number;
  audio?: boolean;
  generationMode?: "lite" | "standard" | "pro";
}

export function CreditEstimatePill(props: CreditEstimatePillProps) {
  const { accountStatus } = useStudio();
  const [estimate, setEstimate] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const key = JSON.stringify({
    tool: props.tool,
    model: props.model,
    resolution: props.resolution,
    imageCount: props.imageCount,
    scaleFactor: props.scaleFactor,
    mode: props.mode,
    startSeconds: props.startSeconds,
    endSeconds: props.endSeconds,
    audio: props.audio,
    generationMode: props.generationMode,
  });

  const canEstimate =
    Boolean(accountStatus?.configured) &&
    !(accountStatus?.accessProtected && !accountStatus?.accessUnlocked);

  useEffect(() => {
    if (!canEstimate) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const parsed = JSON.parse(key) as CreditEstimatePillProps;
        const res = await fetchCreditEstimate(parsed);
        if (!cancelled) {
          setEstimate(res.estimatedCredits);
          setNote(res.note ?? null);
        }
      } catch {
        if (!cancelled) {
          setEstimate(null);
          setNote(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canEstimate, key]);

  const activeEstimate = canEstimate ? estimate : null;
  const activeNote = canEstimate ? note : null;

  const insufficient =
    activeEstimate !== null &&
    accountStatus?.account !== undefined &&
    activeEstimate > accountStatus.account.credits;

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
        insufficient
          ? "border-amber-500/35 bg-amber-500/8 text-amber-700 dark:text-amber-300"
          : "border-border bg-secondary/45 text-muted-foreground"
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Coins className="h-3.5 w-3.5 text-amber-500 shrink-0" />
        <span className="font-medium text-foreground">Estimated cost</span>
        {activeNote && (
          <span className="truncate text-[10px] text-muted-foreground hidden sm:inline">
            · {activeNote}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 font-mono font-semibold text-foreground shrink-0">
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
        ) : activeEstimate !== null ? (
          <>
            <span className={insufficient ? "text-amber-600 dark:text-amber-300" : ""}>
              {formatCredits(activeEstimate)}
            </span>
            <span className="font-sans text-[11px] font-normal text-muted-foreground">
              credits
            </span>
          </>
        ) : (
          <span className="font-sans text-[11px] font-normal text-muted-foreground">
            {accountStatus?.configured ? "Unavailable" : "Connect API key"}
          </span>
        )}
      </div>
    </div>
  );
}
