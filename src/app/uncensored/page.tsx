"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "next-themes";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Flame,
  Loader2,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings2,
  Square,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_UNCENSORED_PREFS,
  clearAllUncensoredConversations,
  deleteUncensoredConversation,
  getAllUncensoredConversations,
  readAccessToken,
  readUncensoredPrefs,
  saveUncensoredConversation,
  writeUncensoredPrefs,
  type UncensoredChatMessage,
  type UncensoredConversation,
  type UncensoredPreferences,
} from "@/lib/client/storage";
import { cn, formatRelativeTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";

const MODEL_ID = "aimlapi/muse-glimmer-1.5-30b-uncensored";
const CONTEXT_LIMIT = 262_144;
const MAX_OUTPUT_LIMIT = 32_768;

const STARTER_PROMPTS = [
  "Write a haiku about the ocean.",
  "Outline a gritty neo-noir thriller opening scene set in a rainy harbor.",
  "Compare three different philosophical views on creative freedom.",
  "Help me brainstorm edgy but clever brand taglines for a midnight coffee roaster.",
];

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4) + 6;
}

function makeTitleFromPrompt(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New Chat";
  return cleaned.length > 44 ? `${cleaned.slice(0, 44).trim()}…` : cleaned;
}

function createEmptyConversation(
  systemPrompt?: string
): UncensoredConversation {
  const now = new Date().toISOString();
  return {
    id: `unc:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
    title: "New Chat",
    messages: [],
    systemPrompt: systemPrompt?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export default function UncensoredWorkspacePage() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const [configured, setConfigured] = useState<boolean | null>(null);
  const [conversations, setConversations] = useState<UncensoredConversation[]>(
    []
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [prefs, setPrefs] = useState<UncensoredPreferences>(
    DEFAULT_UNCENSORED_PREFS
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [renameTarget, setRenameTarget] =
    useState<UncensoredConversation | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] =
    useState<UncensoredConversation | null>(null);
  const [clearAllOpen, setClearAllOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [activeId, conversations]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, searchQuery]);

  // Estimate current conversation context usage
  const estimatedContextTokens = useMemo(() => {
    let total = 0;
    const sys = activeConversation?.systemPrompt ?? prefs.systemPrompt;
    if (sys.trim()) total += estimateTokens(sys);
    for (const m of activeConversation?.messages ?? []) {
      total += estimateTokens(m.content);
    }
    if (draft.trim()) total += estimateTokens(draft);
    return total;
  }, [activeConversation, draft, prefs.systemPrompt]);

  const contextPercent = Math.min(
    100,
    (estimatedContextTokens / CONTEXT_LIMIT) * 100
  );

  // Hydrate isolated prefs, conversations, and server config status
  useEffect(() => {
    let active = true;
    const frame = window.requestAnimationFrame(() => {
      setPrefs(readUncensoredPrefs());
    });

    void getAllUncensoredConversations()
      .then((list) => {
        if (!active) return;
        setConversations(list);
        if (list.length > 0) {
          setActiveId(list[0].id);
        }
      })
      .finally(() => {
        if (active) setHydrated(true);
      });

    void fetch("/api/uncensored/chat", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { configured?: boolean }) => {
        if (active) setConfigured(Boolean(data.configured));
      })
      .catch(() => {
        if (active) setConfigured(false);
      });

    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
      abortRef.current?.abort();
    };
  }, []);

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConversation?.messages.length, sending]);

  const updatePrefs = useCallback((patch: Partial<UncensoredPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      writeUncensoredPrefs(next);
      return next;
    });
  }, []);

  const handleNewChat = useCallback(() => {
    abortRef.current?.abort();
    setSending(false);
    setErrorMsg(null);
    setLastFailedPrompt(null);
    setActiveId(null);
    setMobileDrawerOpen(false);
    composerRef.current?.focus();
  }, []);

  const handleSelectConversation = useCallback((id: string) => {
    abortRef.current?.abort();
    setSending(false);
    setErrorMsg(null);
    setLastFailedPrompt(null);
    setActiveId(id);
    setMobileDrawerOpen(false);
  }, []);

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success("Message copied");
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      toast.error("Failed to copy message.");
    }
  };

  const handleSend = useCallback(
    async (overridePrompt?: string) => {
      const content = (overridePrompt ?? draft).trim();
      if (!content || sending) return;

      setErrorMsg(null);
      setLastFailedPrompt(null);
      if (!overridePrompt) setDraft("");

      const now = new Date().toISOString();
      const baseConvo =
        activeConversation ?? createEmptyConversation(prefs.systemPrompt);

      const userMessage: UncensoredChatMessage = {
        id: `msg:${Date.now()}:u`,
        role: "user",
        content,
        createdAt: now,
      };

      const isFirstMessage = baseConvo.messages.length === 0;
      const updatedWithUser: UncensoredConversation = {
        ...baseConvo,
        title: isFirstMessage ? makeTitleFromPrompt(content) : baseConvo.title,
        systemPrompt: baseConvo.systemPrompt ?? (prefs.systemPrompt.trim() || undefined),
        messages: [...baseConvo.messages, userMessage],
        updatedAt: now,
      };

      setActiveId(updatedWithUser.id);
      setConversations((prev) => {
        const rest = prev.filter((c) => c.id !== updatedWithUser.id);
        return [updatedWithUser, ...rest];
      });
      await saveUncensoredConversation(updatedWithUser);

      // Prepare multi-turn messages for the API
      const apiMessages: Array<{
        role: "system" | "user" | "assistant";
        content: string;
      }> = [];

      const activeSystem = (
        updatedWithUser.systemPrompt ?? prefs.systemPrompt
      ).trim();
      if (activeSystem) {
        apiMessages.push({ role: "system", content: activeSystem });
      }
      for (const m of updatedWithUser.messages) {
        apiMessages.push({ role: m.role, content: m.content });
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setSending(true);

      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        const token = readAccessToken();
        if (token) headers["x-studio-access-token"] = token;

        const res = await fetch("/api/uncensored/chat", {
          method: "POST",
          headers,
          body: JSON.stringify({
            messages: apiMessages,
            temperature: prefs.temperature,
            maxTokens: prefs.maxTokens,
          }),
          signal: controller.signal,
        });

        const data = (await res.json()) as {
          message?: string;
          trimmed?: boolean;
          usage?: {
            promptTokens?: number;
            completionTokens?: number;
            totalTokens?: number;
          } | null;
          error?: { message?: string };
        };

        if (!res.ok || !data.message) {
          const msg =
            data.error?.message || "Failed to generate a response.";
          setErrorMsg(msg);
          setLastFailedPrompt(content);
          toast.error(msg);
          return;
        }

        if (data.trimmed) {
          toast.info(
            "Older messages were trimmed to stay inside the 262,144-token context window."
          );
        }

        const assistantMessage: UncensoredChatMessage = {
          id: `msg:${Date.now()}:a`,
          role: "assistant",
          content: data.message,
          createdAt: new Date().toISOString(),
          usage: data.usage ?? undefined,
        };

        const finalConvo: UncensoredConversation = {
          ...updatedWithUser,
          messages: [...updatedWithUser.messages, assistantMessage],
          updatedAt: new Date().toISOString(),
        };

        setConversations((prev) => {
          const rest = prev.filter((c) => c.id !== finalConvo.id);
          return [finalConvo, ...rest];
        });
        await saveUncensoredConversation(finalConvo);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          toast.info("Generation stopped.");
          return;
        }
        const msg =
          "Network error while contacting the Uncensored chat endpoint.";
        setErrorMsg(msg);
        setLastFailedPrompt(content);
        toast.error(msg);
      } finally {
        setSending(false);
        abortRef.current = null;
      }
    },
    [activeConversation, draft, prefs, sending]
  );

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleOpenRename = (convo: UncensoredConversation) => {
    setRenameTarget(convo);
    setRenameValue(convo.title);
  };

  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      toast.error("Conversation title cannot be empty.");
      return;
    }
    const updated: UncensoredConversation = {
      ...renameTarget,
      title: trimmed.slice(0, 100),
      updatedAt: new Date().toISOString(),
    };
    setConversations((prev) =>
      prev
        .map((c) => (c.id === updated.id ? updated : c))
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        )
    );
    await saveUncensoredConversation(updated);
    setRenameTarget(null);
    toast.success("Conversation renamed");
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteUncensoredConversation(deleteTarget.id);
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== deleteTarget.id);
      if (activeId === deleteTarget.id) {
        setActiveId(next[0]?.id ?? null);
      }
      return next;
    });
    setDeleteTarget(null);
    toast.success("Conversation deleted");
  };

  const handleConfirmClearAll = async () => {
    await clearAllUncensoredConversations();
    setConversations([]);
    setActiveId(null);
    setClearAllOpen(false);
    toast.success("All Uncensored conversations deleted");
  };

  const sidebarCollapsed = prefs.sidebarCollapsed;

  const renderSidebarBody = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col bg-sidebar text-foreground">
      {/* Brand header */}
      <div
        className={cn(
          "flex h-16 items-center border-b border-sidebar-border px-4",
          isCollapsed ? "justify-center px-2" : "justify-between"
        )}
      >
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-600 to-orange-500 text-white shadow-md shadow-rose-600/25">
            <Flame className="h-4 w-4" />
          </div>
          {!isCollapsed && (
            <div className="flex flex-col leading-tight min-w-0">
              <span className="font-display text-[15px] font-bold tracking-tight truncate">
                Uncensored
              </span>
              <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-rose-500 dark:text-rose-400">
                Isolated Chat
              </span>
            </div>
          )}
        </div>
      </div>

      {/* New Chat button */}
      <div className={cn("p-3", isCollapsed && "px-2")}>
        <Button
          onClick={handleNewChat}
          size={isCollapsed ? "icon" : "default"}
          className={cn(
            "w-full bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-600/25",
            isCollapsed && "mx-auto flex"
          )}
          title="New Chat"
        >
          <Plus className="h-4 w-4" />
          {!isCollapsed && <span>New Chat</span>}
        </Button>
      </div>

      {/* Search & Conversations list */}
      {!isCollapsed ? (
        <>
          <div className="px-3 pb-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1">
            {!hydrated ? (
              <div className="space-y-2 px-1 py-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-10 rounded-xl bg-muted animate-pulse"
                  />
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-muted-foreground">
                {conversations.length === 0
                  ? "No Uncensored conversations yet."
                  : "No matching chats."}
              </div>
            ) : (
              filteredConversations.map((convo) => {
                const isActive = convo.id === activeId;
                return (
                  <div
                    key={convo.id}
                    className={cn(
                      "group relative flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs transition-colors",
                      isActive
                        ? "bg-rose-500/14 text-foreground font-medium"
                        : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectConversation(convo.id)}
                      className="flex flex-1 items-center gap-2 min-w-0 text-left cursor-pointer"
                    >
                      <MessageSquare
                        className={cn(
                          "h-3.5 w-3.5 shrink-0",
                          isActive && "text-rose-500"
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{convo.title}</div>
                        <div className="text-[10px] text-muted-foreground/80">
                          {convo.messages.length} msg
                          {convo.messages.length === 1 ? "" : "s"} ·{" "}
                          {formatRelativeTime(convo.updatedAt)}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenRename(convo)}
                        className="rounded-md p-1 text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
                        aria-label={`Rename ${convo.title}`}
                        title="Rename"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(convo)}
                        className="rounded-md p-1 text-muted-foreground hover:bg-background hover:text-destructive cursor-pointer"
                        aria-label={`Delete ${convo.title}`}
                        title="Delete"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        <div className="flex-1 overflow-y-auto px-2 py-1 space-y-1">
          {conversations.slice(0, 12).map((convo) => (
            <button
              key={convo.id}
              type="button"
              onClick={() => handleSelectConversation(convo.id)}
              title={convo.title}
              className={cn(
                "flex h-9 w-full items-center justify-center rounded-xl transition-colors cursor-pointer",
                convo.id === activeId
                  ? "bg-rose-500/15 text-rose-500"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              <MessageSquare className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      {/* Footer controls */}
      <div className="border-t border-sidebar-border p-3 space-y-2">
        {!isCollapsed && (
          <div className="rounded-xl border border-border bg-card/80 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-medium">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    configured ? "bg-emerald-500" : "bg-amber-500"
                  )}
                />
                {configured === null
                  ? "Checking API..."
                  : configured
                    ? "AIML API Ready"
                    : "AIMLAPI_KEY Missing"}
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">
                262K
              </span>
            </div>
            <p className="truncate font-mono text-[10px] text-muted-foreground">
              {MODEL_ID}
            </p>
          </div>
        )}

        <div
          className={cn(
            "flex gap-1.5",
            isCollapsed ? "flex-col items-center" : "items-center"
          )}
        >
          <Button
            variant="outline"
            size={isCollapsed ? "icon-sm" : "sm"}
            onClick={() => setSettingsOpen(true)}
            className={cn(!isCollapsed && "flex-1")}
            title="Uncensored chat settings"
          >
            <Settings2 className="h-3.5 w-3.5" />
            {!isCollapsed && <span>Settings</span>}
          </Button>
          {!isCollapsed && conversations.length > 0 && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setClearAllOpen(true)}
              className="text-muted-foreground hover:text-destructive"
              title="Delete all Uncensored chats"
              aria-label="Delete all Uncensored chats"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        <Button
          asChild
          variant="ghost"
          size={isCollapsed ? "icon-sm" : "sm"}
          className={cn("w-full text-muted-foreground", isCollapsed && "mx-auto flex")}
          title="Back to MagicCanvas Studio"
        >
          <Link href="/">
            <ArrowLeft className="h-3.5 w-3.5" />
            {!isCollapsed && <span>Back to Studio</span>}
          </Link>
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden lg:flex lg:flex-col lg:shrink-0 border-r border-sidebar-border transition-[width] duration-200 ease-out",
          sidebarCollapsed ? "lg:w-[70px]" : "lg:w-[280px]"
        )}
      >
        {renderSidebarBody(sidebarCollapsed)}
      </aside>

      {/* Mobile slide-over drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="fixed inset-y-0 left-0 z-50 w-[284px] border-r border-sidebar-border shadow-2xl lg:hidden"
            >
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="absolute right-3 top-4 z-10 rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                aria-label="Close chat sidebar"
              >
                <X className="h-4 w-4" />
              </button>
              {renderSidebarBody(false)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main chat stage */}
      <div className="flex flex-1 flex-col min-w-0 h-screen">
        {/* Top bar */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-background/85 px-4 sm:px-6 backdrop-blur-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open chat history sidebar"
            >
              <Menu className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden lg:inline-flex"
              onClick={() =>
                updatePrefs({ sidebarCollapsed: !sidebarCollapsed })
              }
              aria-label={
                sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
              }
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>

            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() =>
                  activeConversation && handleOpenRename(activeConversation)
                }
                disabled={!activeConversation}
                className="font-display text-sm sm:text-base font-semibold tracking-tight truncate hover:text-rose-500 transition-colors disabled:hover:text-foreground cursor-pointer disabled:cursor-default"
                title={
                  activeConversation ? "Click to rename conversation" : undefined
                }
              >
                {activeConversation?.title ?? "New Uncensored Chat"}
              </button>
              <Badge
                variant="outline"
                className="hidden sm:inline-flex border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-[10px]"
              >
                Text Only
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className="hidden md:flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-mono text-muted-foreground"
              title="Estimated conversation tokens out of 262,144 context window"
            >
              <span>
                ~{estimatedContextTokens.toLocaleString()} / 262K
              </span>
              <span className="h-1.5 w-12 overflow-hidden rounded-full bg-secondary">
                <span
                  className={cn(
                    "block h-full transition-all",
                    contextPercent > 80 ? "bg-amber-500" : "bg-rose-500"
                  )}
                  style={{ width: `${contextPercent}%` }}
                />
              </span>
            </div>

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              aria-label="Toggle color theme"
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        {/* Scrollable message thread */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          <div className="mx-auto max-w-3xl space-y-5">
            {configured === false && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/8 p-4 text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-semibold text-sm">
                    AIMLAPI_KEY not configured on server
                  </p>
                  <p className="opacity-90 leading-relaxed">
                    Add <code className="font-mono">AIMLAPI_KEY</code> to{" "}
                    <code className="font-mono">.env.local</code> and restart the
                    server to chat with{" "}
                    <code className="font-mono">{MODEL_ID}</code>.
                  </p>
                </div>
                <Button asChild variant="outline" size="sm" className="shrink-0">
                  <a
                    href="https://docs.aimlapi.com/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    AI/ML API Docs
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              </div>
            )}

            {!activeConversation || activeConversation.messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 sm:py-20 text-center space-y-6">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-500 ring-1 ring-rose-500/25 shadow-lg shadow-rose-500/10">
                  <Flame className="h-8 w-8" />
                </div>
                <div className="space-y-2 max-w-lg">
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                    Uncensored Text Workspace
                  </h1>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Dedicated multi-turn text chat powered by{" "}
                    <code className="font-mono text-xs text-foreground">
                      {MODEL_ID}
                    </code>
                    . Conversations and settings here are completely isolated
                    from the regular studio.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono text-muted-foreground">
                  <Badge variant="outline">262,144 token context</Badge>
                  <Badge variant="outline">32,768 max output</Badge>
                  <Badge variant="outline">Server-side API auth</Badge>
                </div>

                <div className="grid w-full max-w-2xl gap-2.5 sm:grid-cols-2 pt-2">
                  {STARTER_PROMPTS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void handleSend(starter)}
                      disabled={sending}
                      className="rounded-xl border border-border bg-card p-3.5 text-left text-xs leading-relaxed text-muted-foreground hover:border-rose-500/45 hover:text-foreground hover:bg-secondary/50 transition-all cursor-pointer"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {activeConversation.messages.map((msg) => {
                  const isUser = msg.role === "user";
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={cn(
                        "flex w-full",
                        isUser ? "justify-end" : "justify-start"
                      )}
                    >
                      <div
                        className={cn(
                          "group relative max-w-[88%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm",
                          isUser
                            ? "bg-rose-600 text-white rounded-br-md"
                            : "border border-border bg-card text-foreground rounded-bl-md"
                        )}
                      >
                        <div className="whitespace-pre-wrap break-words">
                          {msg.content}
                        </div>

                        <div
                          className={cn(
                            "mt-2 flex items-center justify-between gap-3 text-[10px]",
                            isUser
                              ? "text-white/75"
                              : "text-muted-foreground"
                          )}
                        >
                          <div className="flex items-center gap-2">
                            <span>{formatRelativeTime(msg.createdAt)}</span>
                            {msg.usage?.totalTokens !== undefined && (
                              <span className="font-mono">
                                · {msg.usage.totalTokens.toLocaleString()} tok
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyMessage(msg.id, msg.content)
                            }
                            className={cn(
                              "inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors cursor-pointer",
                              isUser
                                ? "hover:bg-white/15"
                                : "hover:bg-secondary hover:text-foreground"
                            )}
                            aria-label="Copy message"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}

                {sending && (
                  <div className="flex justify-start">
                    <div className="flex items-center gap-2.5 rounded-2xl rounded-bl-md border border-border bg-card px-4 py-3 text-xs text-muted-foreground shadow-sm">
                      <Loader2 className="h-4 w-4 animate-spin text-rose-500" />
                      <span>Thinking with Muse Glimmer 1.5…</span>
                    </div>
                  </div>
                )}
              </>
            )}

            {errorMsg && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/8 p-4 text-xs">
                <div className="flex items-start gap-2.5 text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{errorMsg}</span>
                </div>
                {lastFailedPrompt && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleSend(lastFailedPrompt)}
                    className="shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry
                  </Button>
                )}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Composer footer */}
        <div className="shrink-0 border-t border-border bg-background/90 px-4 sm:px-6 py-3.5 backdrop-blur-xl">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="mx-auto max-w-3xl space-y-2"
          >
            <div className="flex items-end gap-2 rounded-2xl border border-input bg-card p-2 shadow-sm focus-within:ring-2 focus-within:ring-rose-500/40 focus-within:border-rose-500/50 transition-all">
              <Textarea
                ref={composerRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Message Muse Glimmer 1.5 30B Uncensored… (Enter to send, Shift+Enter for new line)"
                rows={2}
                disabled={sending}
                className="min-h-[48px] max-h-[200px] border-0 bg-transparent px-2.5 py-2 shadow-none focus-visible:ring-0 resize-none"
              />

              {sending ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  onClick={handleStop}
                  aria-label="Stop generating"
                  title="Stop generating"
                  className="mb-0.5 shrink-0"
                >
                  <Square className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="icon"
                  disabled={!draft.trim()}
                  aria-label="Send message"
                  title="Send message"
                  className="mb-0.5 shrink-0 bg-rose-600 hover:bg-rose-500 text-white"
                >
                  <Send className="h-4 w-4" />
                </Button>
              )}
            </div>

            <div className="flex items-center justify-between px-1 text-[10px] text-muted-foreground">
              <span>
                Text-to-text only · Isolated history saved in this browser
              </span>
              <span className="font-mono">
                max out: {prefs.maxTokens.toLocaleString()} / 32,768
              </span>
            </div>
          </form>
        </div>
      </div>

      {/* Uncensored Settings Dialog (isolated from regular workspace) */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Uncensored Workspace Settings</DialogTitle>
            <DialogDescription>
              Saved separately from the regular AI Text Assistant.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 pt-1">
            <div className="space-y-2">
              <Label htmlFor="unc-system">Default System Prompt</Label>
              <Textarea
                id="unc-system"
                value={prefs.systemPrompt}
                onChange={(e) => updatePrefs({ systemPrompt: e.target.value })}
                placeholder="Optional instructions sent at the start of conversations..."
                className="min-h-[96px]"
                maxLength={8000}
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Label>Temperature</Label>
                <span className="font-mono text-xs font-semibold">
                  {prefs.temperature.toFixed(1)}
                </span>
              </div>
              <Slider
                min={0}
                max={2}
                step={0.1}
                value={[prefs.temperature]}
                onValueChange={(v) =>
                  updatePrefs({ temperature: v[0] ?? 0.8 })
                }
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Label>Max Output Tokens</Label>
                <span className="font-mono text-xs font-semibold">
                  {prefs.maxTokens.toLocaleString()}
                </span>
              </div>
              <Slider
                min={256}
                max={MAX_OUTPUT_LIMIT}
                step={256}
                value={[prefs.maxTokens]}
                onValueChange={(v) =>
                  updatePrefs({ maxTokens: v[0] ?? 2048 })
                }
              />
              <p className="text-[11px] text-muted-foreground">
                Model supports up to 32,768 output tokens and 262,144 total
                context tokens.
              </p>
            </div>

            <div className="flex justify-end">
              <Button onClick={() => setSettingsOpen(false)}>Done</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Rename Conversation Dialog */}
      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => !open && setRenameTarget(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename conversation</DialogTitle>
            <DialogDescription>
              Choose a new title for this Uncensored chat.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmRename} className="space-y-4">
            <Input
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              maxLength={100}
              autoFocus
              placeholder="Conversation title"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenameTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!renameValue.trim()}>
                Save Name
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Single Conversation Confirmation */}
      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Uncensored conversation?"
        description={`This will permanently delete "${deleteTarget?.title ?? "this chat"}" and all of its messages from your local browser storage.`}
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
      />

      {/* Delete All Uncensored Chats Confirmation */}
      <ConfirmDeleteDialog
        open={clearAllOpen}
        onOpenChange={setClearAllOpen}
        title="Delete all Uncensored chats?"
        description={`This will permanently delete all ${conversations.length} Uncensored conversations from IndexedDB. Your regular studio image, video, and chat history will not be affected.`}
        confirmLabel="Delete All"
        onConfirm={handleConfirmClearAll}
      />
    </div>
  );
}
