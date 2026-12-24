"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "next-themes";
import {
  Clapperboard,
  Coins,
  Eraser,
  Film,
  Flame,
  History,
  Home,
  ImagePlus,
  KeyRound,
  Lock,
  Maximize2,
  Menu,
  MessageSquareText,
  Mic,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  ScanFace,
  Settings,
  Shirt,
  Sun,
  Wand2,
  X,
} from "lucide-react";
import { useStudio } from "@/components/providers";
import { BrandMark } from "@/components/studio/tool-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn, formatCredits } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: typeof Home;
  badge?: "history";
  requiresUncensoredToggle?: boolean;
}

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Create",
    items: [
      { label: "Studio Home", href: "/", icon: Home },
      { label: "Text to Image", href: "/image", icon: ImagePlus },
      { label: "Text to Video", href: "/video", icon: Film },
      { label: "Image to Video", href: "/image-to-video", icon: Clapperboard },
      { label: "AI Text Assistant", href: "/text", icon: MessageSquareText },
    ],
  },
  {
    title: "Transform",
    items: [
      { label: "AI Image Editor", href: "/editor", icon: Wand2 },
      { label: "Face Swap", href: "/face-swap", icon: ScanFace },
      { label: "Outfit Swap", href: "/outfit-swap", icon: Shirt },
      {
        label: "Background Remover",
        href: "/background-remover",
        icon: Eraser,
      },
      { label: "Image Upscaler", href: "/upscaler", icon: Maximize2 },
      { label: "Lip Sync", href: "/lip-sync", icon: Mic },
    ],
  },
  {
    title: "Workspace",
    items: [
      { label: "History", href: "/history", icon: History, badge: "history" },
      {
        label: "Uncensored",
        href: "/uncensored",
        icon: Flame,
        requiresUncensoredToggle: true,
      },
      { label: "Settings & API", href: "/settings", icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  "/": "Studio Overview",
  "/image": "Text to Image",
  "/video": "Text to Video",
  "/image-to-video": "Image to Video",
  "/text": "AI Text Assistant",
  "/editor": "AI Image Editor",
  "/face-swap": "Face Swap Studio",
  "/outfit-swap": "AI Outfit Swap",
  "/background-remover": "Background Remover",
  "/upscaler": "Image Upscaler",
  "/lip-sync": "Lip Sync Studio",
  "/history": "Generation History",
  "/settings": "Settings & Account",
};

function SidebarContent({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const {
    accountStatus,
    accountLoading,
    refreshAccount,
    historyCount,
    showUncensored,
    setAccessDialogOpen,
  } = useStudio();

  const connected = Boolean(accountStatus?.connected && accountStatus.account);
  const locked = Boolean(
    accountStatus?.accessProtected && !accountStatus?.accessUnlocked,
  );

  return (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div
        className={cn(
          "flex h-16 items-center border-b border-sidebar-border px-4",
          collapsed ? "justify-center px-2" : "justify-between",
        )}
      >
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          <BrandMark className="h-8 w-8" />
          {!collapsed && (
            <div className="flex flex-col leading-tight">
              <span className="font-display text-[15px] font-bold tracking-tight text-foreground">
                MagicCanvas
              </span>
              <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                AI Studio
              </span>
            </div>
          )}
        </Link>
      </div>

      {/* Navigation links */}
      <nav
        aria-label="Studio navigation"
        className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5"
      >
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="space-y-1">
            {!collapsed && (
              <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
                {section.title}
              </div>
            )}
            {section.items
              .filter(
                (item) => !item.requiresUncensoredToggle || showUncensored,
              )
              .map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);

                const linkContent = (
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium transition-all",
                      collapsed && "justify-center px-2",
                      active
                        ? "bg-primary/12 text-primary dark:bg-primary/18 dark:text-violet-200"
                        : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-active-indicator"
                        className="absolute left-0 top-1.5 bottom-1.5 w-0.75 rounded-full bg-primary"
                        transition={{
                          type: "spring",
                          stiffness: 380,
                          damping: 30,
                        }}
                      />
                    )}
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-colors",
                        active
                          ? "text-primary dark:text-violet-300"
                          : "text-muted-foreground group-hover:text-foreground",
                      )}
                    />
                    {!collapsed && (
                      <>
                        <span className="truncate flex-1">{item.label}</span>
                        {item.badge === "history" && historyCount > 0 && (
                          <span className="rounded-full bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {historyCount}
                          </span>
                        )}
                      </>
                    )}
                  </Link>
                );

                if (collapsed) {
                  return (
                    <Tooltip key={item.href}>
                      <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                      <TooltipContent side="right">{item.label}</TooltipContent>
                    </Tooltip>
                  );
                }
                return <div key={item.href}>{linkContent}</div>;
              })}
          </div>
        ))}
      </nav>

      {/* Bottom credits & connection card */}
      <div className="border-t border-sidebar-border p-3">
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                href="/settings"
                onClick={onNavigate}
                className="flex h-10 w-full items-center justify-center rounded-xl border border-border bg-card hover:bg-secondary transition-colors"
                aria-label="Account & credits"
              >
                <span
                  className={cn(
                    "h-2.5 w-2.5 rounded-full",
                    connected
                      ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]"
                      : locked
                        ? "bg-amber-500"
                        : "bg-zinc-500",
                  )}
                />
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right">
              {connected && accountStatus?.account
                ? `${formatCredits(accountStatus.account.credits)} credits (${accountStatus.account.tier})`
                : locked
                  ? "Access passcode required"
                  : "API key not connected"}
            </TooltipContent>
          </Tooltip>
        ) : (
          <div className="rounded-xl border border-border bg-card/80 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full shrink-0",
                    connected
                      ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]"
                      : locked
                        ? "bg-amber-500"
                        : "bg-zinc-500",
                  )}
                />
                <span className="text-[11px] font-semibold text-foreground">
                  {connected
                    ? "Magic Hour Live"
                    : locked
                      ? "Locked Deployment"
                      : "Setup Required"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void refreshAccount(true)}
                disabled={accountLoading}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                title="Verify connection & refresh credits"
                aria-label="Refresh credit balance"
              >
                <RefreshCw
                  className={cn(
                    "h-3.5 w-3.5",
                    accountLoading && "animate-spin",
                  )}
                />
              </button>
            </div>

            {connected && accountStatus?.account ? (
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Credits
                  </div>
                  <div className="font-mono text-lg font-semibold leading-tight text-foreground">
                    {formatCredits(accountStatus.account.credits)}
                  </div>
                </div>
                <span className="rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary dark:text-violet-300">
                  {accountStatus.account.tier}
                </span>
              </div>
            ) : locked ? (
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => setAccessDialogOpen(true)}
              >
                <Lock className="h-3.5 w-3.5" />
                Unlock Studio
              </Button>
            ) : (
              <Button asChild variant="secondary" size="sm" className="w-full">
                <Link href="/settings" onClick={onNavigate}>
                  <KeyRound className="h-3.5 w-3.5" />
                  Configure API Key
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function AccessPasscodeDialog() {
  const { accessDialogOpen, setAccessDialogOpen, saveAccessPasscode } =
    useStudio();
  const [passcode, setPasscode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) return;
    setSubmitting(true);
    const ok = await saveAccessPasscode(passcode);
    setSubmitting(false);
    if (ok) setPasscode("");
  };

  return (
    <Dialog open={accessDialogOpen} onOpenChange={setAccessDialogOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-primary" />
            Unlock Protected Studio
          </DialogTitle>
          <DialogDescription>
            This deployment has `STUDIO_ACCESS_TOKEN` enabled to prevent
            unauthorized credit consumption. Enter your passcode to continue.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Enter Studio access passcode"
            autoComplete="off"
            autoFocus
          />
          <p className="text-[11px] text-muted-foreground">
            Stored only in this browser tab&apos;s session memory and cleared
            when the tab closes.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setAccessDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !passcode.trim()}>
              {submitting ? "Verifying..." : "Unlock"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function StudioShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const {
    accountStatus,
    sidebarCollapsed,
    toggleSidebar,
    mobileNavOpen,
    setMobileNavOpen,
    setAccessDialogOpen,
  } = useStudio();

  const currentTitle = ROUTE_TITLES[pathname] ?? "MagicCanvas AI";
  const connected = Boolean(accountStatus?.connected && accountStatus.account);
  const locked = Boolean(
    accountStatus?.accessProtected && !accountStatus?.accessUnlocked,
  );

  // Render the dedicated Uncensored workspace with its own isolated shell,
  // sidebar navigation, and chat history.
  if (pathname === "/uncensored" || pathname.startsWith("/uncensored/")) {
    return (
      <>
        {children}
        <AccessPasscodeDialog />
      </>
    );
  }

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          "hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 z-30 border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out",
          sidebarCollapsed ? "lg:w-17.5" : "lg:w-62",
        )}
      >
        <SidebarContent collapsed={sidebarCollapsed} />
      </aside>

      {/* Mobile slide-over drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="fixed inset-y-0 left-0 z-50 w-66 border-r border-sidebar-border bg-sidebar shadow-2xl lg:hidden"
            >
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="absolute right-3 top-4 rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
              <SidebarContent
                collapsed={false}
                onNavigate={() => setMobileNavOpen(false)}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main area */}
      <div
        className={cn(
          "flex flex-1 flex-col min-w-0 transition-[padding] duration-200 ease-out",
          sidebarCollapsed ? "lg:pl-17.5" : "lg:pl-62",
        )}
      >
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/80 px-4 sm:px-6 backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden lg:inline-flex"
              onClick={toggleSidebar}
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
              <span className="font-display text-sm sm:text-base font-semibold tracking-tight truncate">
                {currentTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {connected && accountStatus?.account ? (
              <Link
                href="/settings"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-secondary transition-colors"
                title="Available Magic Hour credits"
              >
                <Coins className="h-3.5 w-3.5 text-amber-500" />
                <span className="font-mono font-semibold">
                  {formatCredits(accountStatus.account.credits)}
                </span>
                <span className="hidden sm:inline text-muted-foreground">
                  credits
                </span>
              </Link>
            ) : locked ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAccessDialogOpen(true)}
              >
                <Lock className="h-3.5 w-3.5 text-amber-500" />
                <span className="hidden sm:inline">Unlock</span>
              </Button>
            ) : (
              <Link
                href="/settings"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 transition-colors"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Connect Key</span>
              </Link>
            )}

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

        {/* Page content with smooth transitions */}
        <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <AccessPasscodeDialog />
    </div>
  );
}
