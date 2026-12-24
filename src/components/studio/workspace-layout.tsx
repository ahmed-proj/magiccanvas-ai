"use client";

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { TOOL_CATALOG } from "@/lib/catalog";
import type { ToolId } from "@/lib/types";
import { ACCENT_STYLES, TOOL_ICONS } from "./tool-icons";

interface WorkspaceLayoutProps {
  tool: ToolId;
  controls: ReactNode;
  stage: ReactNode;
  headerExtra?: ReactNode;
}

export function WorkspaceLayout({
  tool,
  controls,
  stage,
  headerExtra,
}: WorkspaceLayoutProps) {
  const entry = TOOL_CATALOG[tool];
  const Icon = TOOL_ICONS[tool];
  const accent = ACCENT_STYLES[entry.accent];

  return (
    <div className="space-y-5">
      {/* Tool header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ${accent.bg} ${accent.text} ${accent.ring}`}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
                {entry.label}
              </h1>
              {entry.badge && <Badge>{entry.badge}</Badge>}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground truncate">
              {entry.description}
            </p>
          </div>
        </div>
        {headerExtra}
      </div>

      {/* Split panel */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[420px_1fr] items-start">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm shadow-black/5 dark:shadow-black/20">
          {controls}
        </div>
        <div className="min-w-0 xl:sticky xl:top-22">{stage}</div>
      </div>
    </div>
  );
}
