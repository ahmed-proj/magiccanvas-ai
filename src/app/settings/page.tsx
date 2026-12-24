"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Database,
  ExternalLink,
  Flame,
  KeyRound,
  Lock,
  RefreshCw,
  Settings as SettingsIcon,
  ShieldCheck,
  Terminal,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useStudio } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { clearAllHistory } from "@/lib/client/storage";
import { cn, formatCredits } from "@/lib/utils";

function CodeSnippet({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success(`${label} copied`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Failed to copy to clipboard.");
    }
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-zinc-950 text-zinc-100">
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2 text-[11px] text-zinc-400">
        <span>{label}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/10 transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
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
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

const MCP_CONFIG = `{
  "mcpServers": {
    "magic-hour": {
      "url": "https://mcp.magichour.ai/"
    }
  }
}`;

const CLI_INSTALL_COMMANDS = `# macOS / Linux installer
curl -fsSL https://magichour.ai/install.sh | sh

# Authenticate interactively (never paste keys in chat)
mh login

# Verify CLI account & credit balance
mh whoami`;

const ENV_SNIPPET = `# .env.local (kept strictly server-side, gitignored)
MAGIC_HOUR_API_KEY=your_magic_hour_api_key_here

# Optional: Free-tier Google Gemini API key for AI Text Assistant (/text)
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-4-neon

# Optional: AI/ML API key for the isolated Uncensored workspace (/uncensored)
AIMLAPI_KEY=your_aimlapi_key_here

# Optional deployment access protection (e.g. Vercel)
STUDIO_ACCESS_TOKEN=choose_a_strong_random_passcode`;

export default function SettingsPage() {
  const {
    accountStatus,
    accountLoading,
    refreshAccount,
    historyCount,
    showUncensored,
    setShowUncensored,
    saveAccessPasscode,
  } = useStudio();
  const [passcodeInput, setPasscodeInput] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  const connected = Boolean(accountStatus?.connected && accountStatus.account);
  const locked = Boolean(
    accountStatus?.accessProtected && !accountStatus?.accessUnlocked
  );

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcodeInput.trim()) return;
    setUnlocking(true);
    const ok = await saveAccessPasscode(passcodeInput);
    setUnlocking(false);
    if (ok) setPasscodeInput("");
  };

  const handleClearStorage = async () => {
    await clearAllHistory();
    setClearDialogOpen(false);
    toast.success("IndexedDB history cleared.");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3.5">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/12 text-primary ring-1 ring-primary/20">
          <SettingsIcon className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Settings &amp; Account Verification
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Verify your Magic Hour SDK connection, credit balance, deployment
            protection, and local storage.
          </p>
        </div>
      </div>

      {/* Account Verification Card */}
      <Card className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Official Account Verification
            </h2>
            <p className="text-xs text-muted-foreground">
              Queries <code className="font-mono">GET /v1/account</code> via{" "}
              <code className="font-mono">client.v1.account.list()</code>{" "}
              server-side. Your API key never leaves the server.
            </p>
          </div>
          <Button
            onClick={() => void refreshAccount(true)}
            disabled={accountLoading}
            variant="secondary"
          >
            <RefreshCw
              className={cn("h-4 w-4", accountLoading && "animate-spin")}
            />
            Verify Connection
          </Button>
        </div>

        <Separator />

        {connected && accountStatus?.account ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Status
              </div>
              <div className="font-display text-lg font-bold text-foreground">
                Connected
              </div>
              <p className="text-[11px] text-muted-foreground truncate">
                {accountStatus.account.email || `ID: ${accountStatus.account.id}`}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Coins className="h-4 w-4 text-amber-500" />
                Available Credits
              </div>
              <div className="font-mono text-2xl font-bold text-foreground">
                {formatCredits(accountStatus.account.credits)}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Auto-reload:{" "}
                {accountStatus.account.autoReloadEnabled ? "Enabled" : "Off"}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-1">
              <div className="text-xs font-medium text-muted-foreground">
                Subscription Tier
              </div>
              <div className="flex items-center gap-2">
                <span className="font-display text-xl font-bold capitalize text-foreground">
                  {accountStatus.account.tier}
                </span>
                <Badge variant="outline" className="text-[10px] capitalize">
                  {accountStatus.account.subscriptionStatus || "active"}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground truncate">
                {accountStatus.account.subscriptionName || "Standard account"}
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-foreground">
                  {locked
                    ? "Deployment access passcode required"
                    : accountStatus?.configured
                      ? "API key verification failed"
                      : "MAGIC_HOUR_API_KEY not configured"}
                </div>
                <p className="text-xs text-muted-foreground">
                  {locked
                    ? "Enter the deployment passcode below to unlock API calls."
                    : accountStatus?.error?.message ||
                      "Create a .env.local file in the project root with your Magic Hour API key and restart the dev server."}
                </p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <a
                href="https://magichour.ai/developer"
                target="_blank"
                rel="noreferrer"
              >
                Get API Key
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          </div>
        )}

        <CodeSnippet code={ENV_SNIPPET} label=".env.local template" />
      </Card>

      {/* Uncensored Workspace Navigation Toggle */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/12 text-rose-500 ring-1 ring-rose-500/20">
              <Flame className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-semibold">
                  Uncensored Workspace
                </h2>
                <Badge variant={showUncensored ? "success" : "outline"}>
                  {showUncensored ? "Visible in nav" : "Hidden"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground max-w-xl leading-relaxed">
                Show or hide the <strong>Uncensored</strong> navigation item in
                the sidebar. Uses its own isolated sidebar, settings, and chat
                history powered by{" "}
                <code className="font-mono">
                  aimlapi/muse-glimmer-1.5-30b-uncensored
                </code>{" "}
                via server-side <code className="font-mono">AIMLAPI_KEY</code>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Label htmlFor="toggle-uncensored" className="text-xs normal-case tracking-normal font-medium text-foreground">
              {showUncensored ? "Shown" : "Hidden"}
            </Label>
            <Switch
              id="toggle-uncensored"
              checked={showUncensored}
              onCheckedChange={(checked) => {
                setShowUncensored(checked);
                toast.success(
                  checked
                    ? "Uncensored workspace added to sidebar"
                    : "Uncensored workspace hidden from sidebar"
                );
              }}
            />
          </div>
        </div>

        {showUncensored && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/8 px-4 py-3 text-xs">
            <span className="text-foreground">
              Uncensored chats are stored separately from your regular image,
              video, and chat history.
            </span>
            <Button asChild size="sm" variant="secondary">
              <Link href="/uncensored">
                Open Uncensored
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        )}
      </Card>

      {/* Deployment Access Protection */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold flex items-center gap-2">
              <Lock className="h-5 w-5 text-primary" />
              Deployment Access Protection
            </h2>
            <p className="text-xs text-muted-foreground">
              Set <code className="font-mono">STUDIO_ACCESS_TOKEN</code> in
              Vercel environment variables to guard credit-consuming endpoints.
            </p>
          </div>
          <Badge variant={accountStatus?.accessProtected ? "success" : "outline"}>
            {accountStatus?.accessProtected
              ? accountStatus.accessUnlocked
                ? "Protected · Unlocked"
                : "Protected · Locked"
              : "Unrestricted"}
          </Badge>
        </div>

        {accountStatus?.accessProtected && (
          <form onSubmit={handleUnlock} className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1 space-y-1">
              <Label htmlFor="access-passcode" className="sr-only">
                Access Passcode
              </Label>
              <Input
                id="access-passcode"
                type="password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter deployment access passcode"
                autoComplete="off"
              />
            </div>
            <Button type="submit" disabled={unlocking || !passcodeInput.trim()}>
              <KeyRound className="h-4 w-4" />
              {unlocking ? "Checking..." : "Apply Passcode"}
            </Button>
          </form>
        )}
      </Card>

      {/* Optional MCP & CLI Setup */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Card className="p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              Magic Hour MCP (Optional)
            </h2>
            <p className="text-xs text-muted-foreground">
              Connect AI coding assistants directly to Magic Hour via the
              official MCP server.
            </p>
          </div>
          <CodeSnippet code={MCP_CONFIG} label="mcp.json" />
          <Button asChild variant="outline" size="sm">
            <a
              href="https://docs.magichour.ai/get-started/quick-start"
              target="_blank"
              rel="noreferrer"
            >
              Read Official Docs
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Button>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold flex items-center gap-2">
              <Terminal className="h-4 w-4 text-primary" />
              Magic Hour CLI (Optional)
            </h2>
            <p className="text-xs text-muted-foreground">
              Install the official CLI, authenticate via browser, and verify
              your account securely.
            </p>
          </div>
          <CodeSnippet code={CLI_INSTALL_COMMANDS} label="Shell commands" />
        </Card>
      </div>

      {/* Local Storage Management */}
      <Card className="p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Database className="h-5 w-5 text-primary mt-0.5 shrink-0" />
          <div className="space-y-0.5">
            <h2 className="font-display text-base font-semibold">
              Local IndexedDB History
            </h2>
            <p className="text-xs text-muted-foreground">
              Currently storing{" "}
              <strong className="font-mono text-foreground">
                {historyCount}
              </strong>{" "}
              generation record{historyCount === 1 ? "" : "s"} strictly on this
              device. No external database is used.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={historyCount === 0}
          onClick={() => setClearDialogOpen(true)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear Local History
        </Button>
      </Card>

      <ConfirmDeleteDialog
        open={clearDialogOpen}
        onOpenChange={setClearDialogOpen}
        title="Clear all local history?"
        description={`This will permanently delete all ${historyCount} generation records from IndexedDB in this browser. Your remote projects on Magic Hour will not be deleted.`}
        confirmLabel="Delete All"
        onConfirm={handleClearStorage}
      />
    </div>
  );
}
