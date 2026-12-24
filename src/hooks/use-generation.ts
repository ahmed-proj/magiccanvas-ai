"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ClientApiError,
  pollProjectUntilDone,
  submitGeneration,
} from "@/lib/client/api";
import { saveHistoryItem } from "@/lib/client/storage";
import type { GenerateRequestPayload } from "@/lib/schemas";
import type {
  HistoryItem,
  MediaKind,
  ProjectStatus,
  ProjectStatusResponse,
  ToolId,
} from "@/lib/types";
import { TOOL_CATALOG } from "@/lib/catalog";
import { useStudio } from "@/components/providers";

export interface GenerationMeta {
  tool: ToolId;
  name?: string;
  prompt?: string;
  model?: string;
  aspectRatio?: string;
  resolution?: string;
  durationSeconds?: number;
  params?: Record<string, unknown>;
  previewUrl?: string;
}

export interface GenerationState {
  phase: "idle" | "submitting" | "polling" | "complete" | "error" | "canceled";
  projectId: string | null;
  kind: MediaKind | null;
  status: ProjectStatus | null;
  result: ProjectStatusResponse | null;
  errorMessage: string | null;
  errorCode: string | null;
  elapsedSeconds: number;
  pollAttempt: number;
  creditsCharged: number;
}

const INITIAL_STATE: GenerationState = {
  phase: "idle",
  projectId: null,
  kind: null,
  status: null,
  result: null,
  errorMessage: null,
  errorCode: null,
  elapsedSeconds: 0,
  pollAttempt: 0,
  creditsCharged: 0,
};

export function useGeneration() {
  const { refreshAccount, setAccessDialogOpen } = useStudio();
  const [state, setState] = useState<GenerationState>(INITIAL_STATE);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopPolling = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopTimer();
  }, [stopTimer]);

  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, [stopPolling]);

  const reset = useCallback(() => {
    stopPolling();
    setState(INITIAL_STATE);
  }, [stopPolling]);

  const run = useCallback(
    async (payload: GenerateRequestPayload, meta: GenerationMeta) => {
      stopPolling();
      const controller = new AbortController();
      abortRef.current = controller;

      const startedAt = Date.now();
      const defaultKind = TOOL_CATALOG[meta.tool].kind;

      setState({
        phase: "submitting",
        projectId: null,
        kind: defaultKind,
        status: "queued",
        result: null,
        errorMessage: null,
        errorCode: null,
        elapsedSeconds: 0,
        pollAttempt: 0,
        creditsCharged: 0,
      });

      timerRef.current = setInterval(() => {
        setState((prev) => ({
          ...prev,
          elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
        }));
      }, 1000);

      try {
        const started = await submitGeneration(payload);
        const nowIso = new Date().toISOString();

        const initialRecord: HistoryItem = {
          id: started.id,
          kind: started.kind,
          tool: started.tool,
          name: meta.name?.trim() || TOOL_CATALOG[meta.tool].label,
          prompt: meta.prompt,
          model: meta.model,
          aspectRatio: meta.aspectRatio,
          resolution: meta.resolution,
          durationSeconds: meta.durationSeconds,
          status: "queued",
          creditsCharged: started.creditsCharged,
          downloads: [],
          createdAt: nowIso,
          updatedAt: nowIso,
          params: meta.params,
          previewUrl: meta.previewUrl,
        };
        await saveHistoryItem(initialRecord);

        setState((prev) => ({
          ...prev,
          phase: "polling",
          projectId: started.id,
          kind: started.kind,
          status: "queued",
          creditsCharged: started.creditsCharged,
        }));

        toast.info(
          `${TOOL_CATALOG[meta.tool].label} queued (${started.creditsCharged} credits)`
        );

        const finalStatus = await pollProjectUntilDone({
          kind: started.kind,
          id: started.id,
          signal: controller.signal,
          onUpdate: (update, attempt) => {
            setState((prev) => ({
              ...prev,
              status: update.status,
              pollAttempt: attempt,
              creditsCharged: update.creditsCharged || prev.creditsCharged,
            }));
          },
        });

        stopTimer();

        const updatedRecord: HistoryItem = {
          ...initialRecord,
          status: finalStatus.status,
          creditsCharged: finalStatus.creditsCharged,
          downloads: finalStatus.downloads,
          updatedAt: new Date().toISOString(),
          errorMessage: finalStatus.error?.message,
          width: finalStatus.width,
          height: finalStatus.height,
        };
        await saveHistoryItem(updatedRecord);

        if (finalStatus.status === "complete") {
          setState((prev) => ({
            ...prev,
            phase: "complete",
            status: "complete",
            result: finalStatus,
            creditsCharged: finalStatus.creditsCharged,
          }));
          toast.success(`${TOOL_CATALOG[meta.tool].label} complete!`);
        } else if (finalStatus.status === "canceled") {
          setState((prev) => ({
            ...prev,
            phase: "canceled",
            status: "canceled",
            result: finalStatus,
            errorMessage: "Generation was canceled.",
          }));
          toast.warning("Generation was canceled.");
        } else {
          const errMsg =
            finalStatus.error?.message || "Generation failed on Magic Hour.";
          setState((prev) => ({
            ...prev,
            phase: "error",
            status: "error",
            result: finalStatus,
            errorMessage: errMsg,
            errorCode: finalStatus.error?.code ?? "GENERATION_FAILED",
          }));
          toast.error(errMsg);
        }

        void refreshAccount(false);
      } catch (err) {
        stopTimer();
        if (err instanceof ClientApiError) {
          if (err.payload.code === "UNAUTHORIZED_ACCESS") {
            setAccessDialogOpen(true);
          }
          setState((prev) => ({
            ...prev,
            phase: "error",
            status: "error",
            errorMessage: err.payload.message,
            errorCode: err.payload.code,
          }));
          toast.error(err.payload.message);
        } else {
          const msg =
            err instanceof Error ? err.message : "Failed to generate media.";
          setState((prev) => ({
            ...prev,
            phase: "error",
            status: "error",
            errorMessage: msg,
            errorCode: "INTERNAL_ERROR",
          }));
          toast.error(msg);
        }
      }
    },
    [refreshAccount, setAccessDialogOpen, stopPolling, stopTimer]
  );

  return {
    state,
    isBusy: state.phase === "submitting" || state.phase === "polling",
    run,
    stopPolling,
    reset,
  };
}
