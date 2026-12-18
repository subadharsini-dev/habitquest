import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  apiRequest,
  flushOfflineSyncQueue,
  getAuthToken,
  setAuthToken,
} from "../lib/api";
import { getOfflineQueue } from "../lib/offlineDb";
import type { CelebrationData } from "../components/gamification/CelebrationOverlay";

export interface UserSession {
  id: string;
  email: string;
  username: string;
  friendCode: string;
  profile: {
    displayName: string;
    avatarUrl?: string | null;
    bio?: string | null;
    timezone: string;
    totalXp: number;
    level: number;
    coins: number;
    personalStreakFreezes: number;
    duoStreakFreezes: number;
  };
  settings?: {
    theme: "SYSTEM" | "LIGHT" | "DARK";
    dailyResetTime: string;
    weekStart: "MONDAY" | "SUNDAY";
    notificationsEnabled: boolean;
    habitReminders: boolean;
    pendingReminders: boolean;
    weeklyReminders: boolean;
    monthlyReminders: boolean;
    duoReminders: boolean;
    motivationalNotifs: boolean;
    streakRescueAlerts: boolean;
    xpBonusMultiplier: number;
    soundEffects: boolean;
  };
  levelInfo: {
    level: number;
    currentLevelXp: number;
    nextLevelXp: number;
    progressPct: number;
  };
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface AuthContextValue {
  user: UserSession | null;
  loading: boolean;
  theme: "SYSTEM" | "LIGHT" | "DARK";
  setThemeMode: (mode: "SYSTEM" | "LIGHT" | "DARK") => void;
  isOnline: boolean;
  pendingSyncCount: number;
  syncNow: () => Promise<void>;
  canInstallPwa: boolean;
  installPwa: () => Promise<void>;
  refreshUser: () => Promise<void>;
  loginWithToken: (token: string, user: UserSession) => void;
  logout: () => Promise<void>;
  celebrate: (data: CelebrationData) => void;
  celebration: CelebrationData | null;
  clearCelebration: () => void;
  toast: { message: string; type: "success" | "error" | "info" } | null;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<"SYSTEM" | "LIGHT" | "DARK">(
    () => (localStorage.getItem("hq_theme") as "SYSTEM" | "LIGHT" | "DARK") || "SYSTEM"
  );
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [celebration, setCelebration] = useState<CelebrationData | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(
    null
  );

  const showToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "info") => {
      setToast({ message, type });
      setTimeout(() => {
        setToast((cur) => (cur?.message === message ? null : cur));
      }, 3800);
    },
    []
  );

  const applyTheme = useCallback((mode: "SYSTEM" | "LIGHT" | "DARK") => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = mode === "DARK" || (mode === "SYSTEM" && prefersDark);
    root.classList.toggle("dark", isDark);
  }, []);

  const setThemeMode = useCallback(
    (mode: "SYSTEM" | "LIGHT" | "DARK") => {
      setTheme(mode);
      localStorage.setItem("hq_theme", mode);
      applyTheme(mode);
    },
    [applyTheme]
  );

  useEffect(() => {
    applyTheme(theme);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => {
      if (theme === "SYSTEM") applyTheme("SYSTEM");
    };
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [theme, applyTheme]);

  const refreshQueueCount = useCallback(async () => {
    const q = await getOfflineQueue();
    setPendingSyncCount(q.length);
  }, []);

  const syncNow = useCallback(async () => {
    const res = await flushOfflineSyncQueue();
    setPendingSyncCount(res.remaining);
    if (res.synced > 0) {
      showToast(`Synced ${res.synced} offline completion${res.synced > 1 ? "s" : ""}!`, "success");
    }
    if (res.conflicts > 0) {
      showToast(`${res.conflicts} duplicate offline record(s) safely skipped.`, "info");
    }
  }, [showToast]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const onOffline = () => setIsOnline(false);
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    void refreshQueueCount();

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
    };
  }, [refreshQueueCount, syncNow]);

  const refreshUser = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<UserSession>("/auth/me", { cacheKey: "auth_me" });
      setUser(me);
      if (me.settings?.theme) {
        setThemeMode(me.settings.theme);
      }
    } catch {
      setAuthToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [setThemeMode]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const loginWithToken = (token: string, nextUser: UserSession) => {
    setAuthToken(token);
    setUser(nextUser);
    if (nextUser.settings?.theme) setThemeMode(nextUser.settings.theme);
  };

  const logout = async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // ignore offline logout
    }
    setAuthToken(null);
    setUser(null);
  };

  const installPwa = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        theme,
        setThemeMode,
        isOnline,
        pendingSyncCount,
        syncNow,
        canInstallPwa: Boolean(deferredPrompt),
        installPwa,
        refreshUser,
        loginWithToken,
        logout,
        celebrate: setCelebration,
        celebration,
        clearCelebration: () => setCelebration(null),
        toast,
        showToast,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
