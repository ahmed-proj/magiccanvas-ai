"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ThemeProvider } from "next-themes";
import { Toaster, toast } from "sonner";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import type { AccountStatusResponse } from "@/lib/types";
import { fetchAccountStatus } from "@/lib/client/api";
import {
  getHistoryCount,
  getTextHistoryCount,
  readShowUncensored,
  readSidebarCollapsed,
  writeAccessToken,
  writeShowUncensored,
  writeSidebarCollapsed,
} from "@/lib/client/storage";

interface StudioContextValue {
  accountStatus: AccountStatusResponse | null;
  accountLoading: boolean;
  refreshAccount: (showToast?: boolean) => Promise<void>;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  historyCount: number;
  refreshHistoryCount: () => Promise<void>;
  showUncensored: boolean;
  setShowUncensored: (show: boolean) => void;
  accessDialogOpen: boolean;
  setAccessDialogOpen: (open: boolean) => void;
  saveAccessPasscode: (token: string) => Promise<boolean>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error("useStudio must be used inside StudioProvider");
  }
  return ctx;
}

function StudioStateProvider({ children }: { children: ReactNode }) {
  const [accountStatus, setAccountStatus] =
    useState<AccountStatusResponse | null>(null);
  const [accountLoading, setAccountLoading] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [historyCount, setHistoryCount] = useState(0);
  const [showUncensored, setShowUncensoredState] = useState(false);
  const [accessDialogOpen, setAccessDialogOpen] = useState(false);

  const refreshHistoryCount = useCallback(async () => {
    try {
      const [mediaCount, chatCount] = await Promise.all([
        getHistoryCount(),
        getTextHistoryCount(),
      ]);
      // Regular workspace count only (strictly excludes Uncensored conversations)
      setHistoryCount(mediaCount + chatCount);
    } catch {
      // ignore IndexedDB errors
    }
  }, []);

  const refreshAccount = useCallback(async (showToast = false) => {
    setAccountLoading(true);
    try {
      const status = await fetchAccountStatus();
      setAccountStatus(status);
      if (showToast) {
        if (status.connected && status.account) {
          toast.success(
            `Connected to Magic Hour (${status.account.credits.toLocaleString()} credits)`
          );
        } else if (status.accessProtected && !status.accessUnlocked) {
          toast.info("Enter the Studio access passcode to unlock this deployment.");
          setAccessDialogOpen(true);
        } else if (status.error) {
          toast.error(status.error.message);
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to verify Magic Hour account.";
      if (showToast) toast.error(msg);
    } finally {
      setAccountLoading(false);
    }
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeSidebarCollapsed(next);
      return next;
    });
  }, []);

  const setShowUncensored = useCallback((show: boolean) => {
    setShowUncensoredState(show);
    writeShowUncensored(show);
  }, []);

  const saveAccessPasscode = useCallback(
    async (token: string): Promise<boolean> => {
      writeAccessToken(token);
      setAccountLoading(true);
      try {
        const status = await fetchAccountStatus();
        setAccountStatus(status);
        if (status.accessProtected && !status.accessUnlocked) {
          toast.error("Invalid access passcode.");
          return false;
        }
        toast.success(
          status.connected ? "Studio unlocked & verified!" : "Passcode saved."
        );
        setAccessDialogOpen(false);
        return true;
      } catch {
        toast.error("Could not verify passcode right now.");
        return false;
      } finally {
        setAccountLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setSidebarCollapsed(readSidebarCollapsed());
      setShowUncensoredState(readShowUncensored());
      void refreshAccount(false);
      void refreshHistoryCount();
    });

    const onHistoryChange = () => {
      void refreshHistoryCount();
    };
    window.addEventListener("magiccanvas:history-updated", onHistoryChange);
    window.addEventListener("magiccanvas:text-history-updated", onHistoryChange);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("magiccanvas:history-updated", onHistoryChange);
      window.removeEventListener(
        "magiccanvas:text-history-updated",
        onHistoryChange
      );
    };
  }, [refreshAccount, refreshHistoryCount]);

  const value = useMemo<StudioContextValue>(
    () => ({
      accountStatus,
      accountLoading,
      refreshAccount,
      sidebarCollapsed,
      toggleSidebar,
      mobileNavOpen,
      setMobileNavOpen,
      historyCount,
      refreshHistoryCount,
      showUncensored,
      setShowUncensored,
      accessDialogOpen,
      setAccessDialogOpen,
      saveAccessPasscode,
    }),
    [
      accountStatus,
      accountLoading,
      refreshAccount,
      sidebarCollapsed,
      toggleSidebar,
      mobileNavOpen,
      historyCount,
      refreshHistoryCount,
      showUncensored,
      setShowUncensored,
      accessDialogOpen,
      saveAccessPasscode,
    ]
  );

  return (
    <StudioContext.Provider value={value}>{children}</StudioContext.Provider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem
      disableTransitionOnChange
    >
      <TooltipProvider delayDuration={200}>
        <StudioStateProvider>
          {children}
          <Toaster
            position="bottom-right"
            richColors
            closeButton
            toastOptions={{
              className: "font-sans text-sm",
            }}
          />
        </StudioStateProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
}
