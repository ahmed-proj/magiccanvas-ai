"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Film,
  History as HistoryIcon,
  Image as ImageIcon,
  ImageOff,
  Loader2,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { TOOL_CATALOG } from "@/lib/catalog";
import {
  buildDownloadHref,
  deleteProjectRemote,
  fetchProjectStatus,
} from "@/lib/client/api";
import { setToolHandoff } from "@/lib/client/handoff";
import {
  clearAllHistory,
  clearTextHistory,
  deleteHistoryItem,
  deleteTextHistory,
  getAllHistoryItems,
  getAllTextHistory,
  saveHistoryItem,
  type TextHistoryRecord,
} from "@/lib/client/storage";
import type { HistoryItem } from "@/lib/types";
import {
  buildDownloadFilename,
  formatCredits,
  formatExpiryStatus,
  formatRelativeTime,
  isUrlExpired,
} from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

type HistoryFilter = "all" | "image" | "video" | "chat";

function HistoryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab");
  const defaultFilter: HistoryFilter =
    initialTab === "chat"
      ? "chat"
      : initialTab === "image"
        ? "image"
        : initialTab === "video"
          ? "video"
          : "all";

  const [items, setItems] = useState<HistoryItem[]>([]);
  const [chatItems, setChatItems] = useState<TextHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterKind, setFilterKind] = useState<HistoryFilter>(defaultFilter);
  const [search, setSearch] = useState("");
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<HistoryItem | null>(null);
  const [selectedChat, setSelectedChat] = useState<TextHistoryRecord | null>(
    null
  );
  const [copiedChatId, setCopiedChatId] = useState<string | null>(null);
  const [brokenMap, setBrokenMap] = useState<Record<string, boolean>>({});
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [clearChatDialogOpen, setClearChatDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    item: HistoryItem;
    alsoRemote: boolean;
  } | null>(null);
  const [pendingDeleteChat, setPendingDeleteChat] =
    useState<TextHistoryRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [mediaData, regularChats] = await Promise.all([
        getAllHistoryItems(),
        getAllTextHistory(),
      ]);
      setItems(mediaData);
      // Strictly regular workspace chats only — Uncensored chats stay isolated
      setChatItems(regularChats);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const listener = () => void loadAll();
    window.addEventListener("magiccanvas:history-updated", listener);
    window.addEventListener("magiccanvas:text-history-updated", listener);
    return () => {
      window.removeEventListener("magiccanvas:history-updated", listener);
      window.removeEventListener("magiccanvas:text-history-updated", listener);
    };
  }, [loadAll]);

  const filteredMedia = useMemo(() => {
    if (filterKind === "chat") return [];
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filterKind !== "all" && item.kind !== filterKind) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.prompt ?? "").toLowerCase().includes(q) ||
        (item.model ?? "").toLowerCase().includes(q) ||
        TOOL_CATALOG[item.tool].label.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [filterKind, items, search]);

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chatItems.filter((chat) => {
      if (!q) return true;
      return (
        chat.prompt.toLowerCase().includes(q) ||
        chat.response.toLowerCase().includes(q) ||
        chat.model.toLowerCase().includes(q)
      );
    });
  }, [chatItems, search]);

  const handleRefreshFromApi = async (item: HistoryItem) => {
    setRefreshingId(item.id);
    try {
      const status = await fetchProjectStatus(item.kind, item.id);
      const updated: HistoryItem = {
        ...item,
        status: status.status,
        creditsCharged: status.creditsCharged,
        downloads: status.downloads,
        updatedAt: new Date().toISOString(),
        errorMessage: status.error?.message,
        width: status.width ?? item.width,
        height: status.height ?? item.height,
      };
      await saveHistoryItem(updated);
      setBrokenMap((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      if (selected?.id === item.id) setSelected(updated);
      toast.success(
        status.status === "complete"
          ? "Refreshed fresh download links from Magic Hour"
          : `Status updated: ${status.status}`
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Could not refresh project from Magic Hour."
      );
    } finally {
      setRefreshingId(null);
    }
  };

  const handleRegenerate = (item: HistoryItem) => {
    setToolHandoff({
      targetTool: item.tool,
      params: item.params,
    });
    toast.info(`Loaded settings in ${TOOL_CATALOG[item.tool].label}`);
    router.push(TOOL_CATALOG[item.tool].href);
  };

  const handleCopyChat = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedChatId(id);
      toast.success("Copied to clipboard");
      setTimeout(
        () => setCopiedChatId((prev) => (prev === id ? null : prev)),
        1800
      );
    } catch {
      toast.error("Failed to copy text.");
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!pendingDelete) return;
    const { item, alsoRemote } = pendingDelete;
    setDeleting(true);
    try {
      if (alsoRemote) {
        await deleteProjectRemote(item.kind, item.id);
      }
      await deleteHistoryItem(item.id);
      if (selected?.id === item.id) setSelected(null);
      setPendingDelete(null);
      toast.success(
        alsoRemote
          ? "Deleted locally and from Magic Hour"
          : "Removed from local history"
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete project."
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteChatConfirmed = async () => {
    if (!pendingDeleteChat) return;
    await deleteTextHistory(pendingDeleteChat.id);
    if (selectedChat?.id === pendingDeleteChat.id) setSelectedChat(null);
    setPendingDeleteChat(null);
    toast.success("Chat entry deleted");
  };

  const handleClearAllMedia = async () => {
    await clearAllHistory();
    setClearDialogOpen(false);
    toast.success("Local image & video history cleared");
  };

  const handleClearAllChats = async () => {
    await clearTextHistory();
    setClearChatDialogOpen(false);
    toast.success("Local chat history cleared");
  };

  const imageCount = items.filter((i) => i.kind === "image").length;
  const videoCount = items.filter((i) => i.kind === "video").length;
  const isChatTab = filterKind === "chat";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/12 text-primary ring-1 ring-primary/20">
            <HistoryIcon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
              Generation &amp; Chat History
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Regular workspace history stored privately in IndexedDB ·{" "}
              {items.length} media · {chatItems.length} chat
              {chatItems.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        {isChatTab ? (
          chatItems.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setClearChatDialogOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Chat History
            </Button>
          )
        ) : (
          items.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setClearDialogOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Media History
            </Button>
          )
        )}
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={filterKind}
          onValueChange={(v) => setFilterKind(v as HistoryFilter)}
        >
          <TabsList>
            <TabsTrigger value="all">All ({items.length})</TabsTrigger>
            <TabsTrigger value="image">
              <ImageIcon className="h-3.5 w-3.5" />
              Images ({imageCount})
            </TabsTrigger>
            <TabsTrigger value="video">
              <Film className="h-3.5 w-3.5" />
              Videos ({videoCount})
            </TabsTrigger>
            <TabsTrigger value="chat">
              <MessageSquareText className="h-3.5 w-3.5" />
              Chat History ({chatItems.length})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isChatTab
                ? "Search prompts or responses..."
                : "Search prompts, models, IDs..."
            }
            className="pl-9"
          />
        </div>
      </div>

      {/* Dedicated Chat History Panel (Regular Workspace ONLY) */}
      {isChatTab ? (
        loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
        ) : filteredChats.length === 0 ? (
          <Card className="flex flex-col items-center justify-center gap-3 p-14 text-center border-dashed">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
              <MessageSquareText className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-foreground">
                {chatItems.length === 0
                  ? "No regular chat history yet"
                  : "No matching chats"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground max-w-sm">
                {chatItems.length === 0
                  ? "Responses generated in the AI Text Assistant are saved here. Uncensored workspace chats are stored separately."
                  : "Try clearing your search term."}
              </p>
            </div>
            {chatItems.length === 0 && (
              <Button asChild size="sm">
                <Link href="/text">Open AI Text Assistant</Link>
              </Button>
            )}
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredChats.map((chat) => (
              <Card
                key={chat.id}
                className="p-4 sm:p-5 space-y-3 transition-all hover:border-primary/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {chat.model}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {formatRelativeTime(chat.createdAt)}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-foreground line-clamp-2">
                      {chat.prompt}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Preview full response"
                      onClick={() => setSelectedChat(chat)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Copy response"
                      onClick={() => void handleCopyChat(chat.id, chat.response)}
                    >
                      {copiedChatId === chat.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      title="Delete chat entry"
                      onClick={() => setPendingDeleteChat(chat)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground line-clamp-4">
                  {chat.response}
                </p>
              </Card>
            ))}
          </div>
        )
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-80 rounded-2xl" />
          ))}
        </div>
      ) : filteredMedia.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-3 p-14 text-center border-dashed">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
            <HistoryIcon className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">
              {items.length === 0
                ? "No generations saved yet"
                : "No matching items"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground max-w-sm">
              {items.length === 0
                ? "Create an image or video in any studio tool and it will appear here automatically."
                : "Try clearing your search term or switching the media filter."}
            </p>
          </div>
          {items.length === 0 && (
            <div className="flex gap-2 pt-2">
              <Button asChild size="sm">
                <Link href="/image">Text to Image</Link>
              </Button>
              <Button asChild variant="secondary" size="sm">
                <Link href="/video">Text to Video</Link>
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredMedia.map((item) => {
            const first = item.downloads[0];
            const expired = isUrlExpired(first?.expiresAt) || brokenMap[item.id];
            const expiry = formatExpiryStatus(first?.expiresAt);
            const filename = first
              ? buildDownloadFilename(item.name, item.tool, 0, first.url)
              : "";
            const toolLabel = TOOL_CATALOG[item.tool]?.label ?? item.tool;

            return (
              <Card
                key={item.id}
                className="group flex flex-col overflow-hidden transition-all hover:border-primary/40"
              >
                {/* Thumbnail */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted/50">
                  {first?.url && !expired ? (
                    item.kind === "video" ? (
                      <video
                        src={first.url}
                        muted
                        playsInline
                        onError={() =>
                          setBrokenMap((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={first.url}
                        alt={item.name}
                        onError={() =>
                          setBrokenMap((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    )
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-muted-foreground">
                      <ImageOff className="h-6 w-6" />
                      <span className="text-xs font-medium">
                        {expired
                          ? "Remote link expired"
                          : item.status === "error"
                            ? "Generation failed"
                            : item.status === "queued" ||
                                item.status === "rendering"
                              ? `Status: ${item.status}`
                              : "No media preview"}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={refreshingId === item.id}
                        onClick={() => void handleRefreshFromApi(item)}
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${refreshingId === item.id ? "animate-spin" : ""}`}
                        />
                        Refresh URL
                      </Button>
                    </div>
                  )}

                  <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                    <Badge
                      variant="secondary"
                      className="bg-background/85 backdrop-blur-sm text-[10px] uppercase"
                    >
                      {item.kind}
                    </Badge>
                    <Badge
                      variant={
                        item.status === "complete"
                          ? "success"
                          : item.status === "error" || item.status === "canceled"
                            ? "danger"
                            : "info"
                      }
                      className="bg-background/85 backdrop-blur-sm text-[10px] capitalize"
                    >
                      {item.status}
                    </Badge>
                  </div>
                </div>

                {/* Metadata */}
                <div className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground truncate">
                        {toolLabel}
                      </span>
                      <span className="shrink-0">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2 min-h-[2rem]">
                      {item.prompt || item.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {item.model && (
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {item.model}
                        </Badge>
                      )}
                      {item.resolution && (
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {item.resolution}
                        </Badge>
                      )}
                      <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                        {formatCredits(item.creditsCharged)} cr
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 border-t border-border pt-2.5">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Preview"
                      onClick={() => setSelected(item)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    {first?.url && !expired && (
                      <Button
                        asChild
                        variant="ghost"
                        size="icon-sm"
                        title="Download"
                      >
                        <a
                          href={buildDownloadHref(first.url, filename)}
                          download={filename}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Regenerate in tool"
                      onClick={() => handleRegenerate(item)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Refresh status / link from Magic Hour"
                      disabled={refreshingId === item.id}
                      onClick={() => void handleRefreshFromApi(item)}
                    >
                      {refreshingId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="ml-auto text-muted-foreground hover:text-destructive"
                      title="Delete from local history"
                      onClick={() =>
                        setPendingDelete({ item, alsoRemote: false })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  {first?.expiresAt && (
                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      <span>{expiry.label}</span>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Media Preview Dialog */}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelected(null)}
      >
        <DialogContent className="max-w-3xl">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.name}</DialogTitle>
                <DialogDescription className="font-mono text-[11px]">
                  {TOOL_CATALOG[selected.tool]?.label} · ID: {selected.id} ·{" "}
                  {formatCredits(selected.creditsCharged)} credits
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                {selected.downloads[0]?.url &&
                !isUrlExpired(selected.downloads[0].expiresAt) ? (
                  selected.kind === "video" ? (
                    <video
                      src={selected.downloads[0].url}
                      controls
                      autoPlay
                      className="max-h-[420px] w-full rounded-xl bg-black object-contain"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selected.downloads[0].url}
                      alt={selected.name}
                      className="max-h-[420px] w-full rounded-xl bg-muted/40 object-contain"
                    />
                  )
                ) : (
                  <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border text-center text-muted-foreground">
                    <ImageOff className="h-7 w-7" />
                    <p className="text-xs">
                      Remote media URL expired or unavailable.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={refreshingId === selected.id}
                      onClick={() => void handleRefreshFromApi(selected)}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${refreshingId === selected.id ? "animate-spin" : ""}`}
                      />
                      Refresh from Magic Hour
                    </Button>
                  </div>
                )}

                {selected.prompt && (
                  <div className="rounded-xl border border-border bg-secondary/40 p-3 text-xs leading-relaxed text-foreground">
                    {selected.prompt}
                  </div>
                )}

                {selected.errorMessage && (
                  <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                    {selected.errorMessage}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    {selected.downloads[0]?.url &&
                      !isUrlExpired(selected.downloads[0].expiresAt) && (
                        <>
                          <Button asChild size="sm">
                            <a
                              href={buildDownloadHref(
                                selected.downloads[0].url,
                                buildDownloadFilename(
                                  selected.name,
                                  selected.tool,
                                  0,
                                  selected.downloads[0].url
                                )
                              )}
                              download
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </a>
                          </Button>
                          <Button asChild variant="outline" size="sm">
                            <a
                              href={selected.downloads[0].url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Open
                            </a>
                          </Button>
                        </>
                      )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleRegenerate(selected)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Regenerate
                    </Button>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPendingDelete({ item: selected, alsoRemote: true })
                      }
                    >
                      Delete Remote
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() =>
                        setPendingDelete({ item: selected, alsoRemote: false })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Regular Chat Preview Dialog */}
      <Dialog
        open={Boolean(selectedChat)}
        onOpenChange={(open) => !open && setSelectedChat(null)}
      >
        <DialogContent className="max-w-2xl">
          {selectedChat && (
            <>
              <DialogHeader>
                <DialogTitle>Chat Generation</DialogTitle>
                <DialogDescription className="font-mono text-[11px]">
                  {selectedChat.model} ·{" "}
                  {formatRelativeTime(selectedChat.createdAt)}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
                <div className="rounded-xl border border-border bg-secondary/40 p-3 text-xs leading-relaxed">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Prompt
                  </div>
                  <div className="whitespace-pre-wrap text-foreground">
                    {selectedChat.prompt}
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-card p-3.5 text-sm leading-relaxed">
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Response
                  </div>
                  <div className="whitespace-pre-wrap text-foreground">
                    {selectedChat.response}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void handleCopyChat(selectedChat.id, selectedChat.response)
                  }
                >
                  {copiedChatId === selectedChat.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Response
                    </>
                  )}
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setPendingDeleteChat(selectedChat)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Media Item */}
      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        loading={deleting}
        title={
          pendingDelete?.alsoRemote
            ? "Permanently delete from Magic Hour?"
            : "Delete from local history?"
        }
        description={
          pendingDelete?.alsoRemote
            ? `This will permanently delete "${pendingDelete.item.name}" from both your Magic Hour account and your local browser history. This action cannot be undone.`
            : `This will permanently remove "${pendingDelete?.item.name ?? "this item"}" from IndexedDB in this browser. Your remote project on Magic Hour will not be deleted.`
        }
        confirmLabel={
          pendingDelete?.alsoRemote ? "Delete Permanently" : "Delete"
        }
        onConfirm={handleDeleteConfirmed}
      />

      {/* Confirm Clear All Media */}
      <ConfirmDeleteDialog
        open={clearDialogOpen}
        onOpenChange={setClearDialogOpen}
        title="Clear all media history?"
        description={`This will permanently delete all ${items.length} image and video entries from IndexedDB in this browser. Your remote projects on Magic Hour and your chat history will not be deleted.`}
        confirmLabel="Delete All"
        onConfirm={handleClearAllMedia}
      />

      {/* Confirm Delete Regular Chat Item */}
      <ConfirmDeleteDialog
        open={Boolean(pendingDeleteChat)}
        onOpenChange={(open) => !open && setPendingDeleteChat(null)}
        title="Delete chat entry?"
        description="This will permanently delete this regular chat prompt and response from your local browser history."
        confirmLabel="Delete"
        onConfirm={handleDeleteChatConfirmed}
      />

      {/* Confirm Clear All Regular Chats */}
      <ConfirmDeleteDialog
        open={clearChatDialogOpen}
        onOpenChange={setClearChatDialogOpen}
        title="Clear all regular chat history?"
        description={`This will permanently delete all ${chatItems.length} regular chat entries from IndexedDB. Your image/video history and Uncensored workspace conversations will not be affected.`}
        confirmLabel="Delete All"
        onConfirm={handleClearAllChats}
      />
    </div>
  );
}

export default function HistoryPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-14 w-72 rounded-xl" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-64 rounded-2xl" />
            ))}
          </div>
        </div>
      }
    >
      <HistoryContent />
    </Suspense>
  );
}
