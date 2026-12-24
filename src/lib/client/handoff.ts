"use client";

import type { ToolId } from "../types";

export interface HandoffPayload {
  targetTool: ToolId;
  params?: Record<string, unknown>;
  assetUrl?: string;
  assetLabel?: string;
  createdAt: number;
}

const HANDOFF_KEY = "magiccanvas:handoff";

export function setToolHandoff(payload: Omit<HandoffPayload, "createdAt">): void {
  if (typeof window === "undefined") return;
  try {
    const wrapped: HandoffPayload = { ...payload, createdAt: Date.now() };
    window.sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(wrapped));
  } catch {
    // ignore storage errors
  }
}

export function consumeToolHandoff(targetTool: ToolId): HandoffPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(HANDOFF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HandoffPayload;
    if (parsed.targetTool !== targetTool) return null;
    // Expire handoff after 5 minutes
    if (Date.now() - parsed.createdAt > 5 * 60_000) {
      window.sessionStorage.removeItem(HANDOFF_KEY);
      return null;
    }
    window.sessionStorage.removeItem(HANDOFF_KEY);
    return parsed;
  } catch {
    return null;
  }
}
