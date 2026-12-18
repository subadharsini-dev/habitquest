import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Award,
  BarChart3,
  Bell,
  CalendarDays,
  CheckCircle2,
  Coins,
  Download,
  Flame,
  LayoutDashboard,
  LogOut,
  Moon,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
  Target,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { Avatar, Button } from "../ui/Primitives";
import { apiRequest } from "../../lib/api";
import { CelebrationOverlay } from "../gamification/CelebrationOverlay";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/habits", label: "My Habits", icon: CheckCircle2 },
  { to: "/streaks", label: "My Streaks", icon: CalendarDays },
  { to: "/friends", label: "Friends & Duo", icon: Users },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/achievements", label: "Achievements", icon: Award },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings },
];

const MOBILE_NAV = [
  { to: "/", label: "Home", icon: LayoutDashboard },
  { to: "/habits", label: "Habits", icon: CheckCircle2 },
  { to: "/friends", label: "Duo", icon: Users },
  { to: "/streaks", label: "Streaks", icon: CalendarDays },
  { to: "/analytics", label: "Stats", icon: BarChart3 },
];

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export function AppShell() {
  const {
    user,
    theme,
    setThemeMode,
    isOnline,
    pendingSyncCount,
    syncNow,
    canInstallPwa,
    installPwa,
    logout,
    celebration,
    clearCelebration,
    toast,
  } = useAuth();
  const location = useLocation();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = async () => {
    try {
      const res = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>(
        "/notifications",
        { cacheKey: "notifications" }
      );
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, [location.pathname]);

  const markAllRead = async () => {
    try {
      await apiRequest("/notifications/read-all", { method: "POST" });
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore
    }
  };

  const toggleDark = () => {
    const isDark = document.documentElement.classList.contains("dark");
    setThemeMode(isDark ? "LIGHT" : "DARK");
  };

  return (
    <div className="min-h-screen flex bg-[var(--hq-bg)] text-[var(--hq-text)]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-[var(--hq-border)] bg-[var(--hq-card)] z-30">
        <div className="p-5 flex items-center gap-3 border-b border-[var(--hq-border)]">
          <div className="w-10 h-10 rounded-2xl bg-[var(--hq-primary)] flex items-center justify-center text-white shadow-sm">
            <Flame className="w-5 h-5 fill-current" />
          </div>
          <div>
            <div className="font-extrabold text-lg tracking-tight leading-none">
              HabitQuest
            </div>
            <div className="text-[11px] text-[var(--hq-muted)] mt-1">
              Personal &amp; Duo Streaks
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto hq-scrollbar">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? "bg-[var(--hq-secondary)] text-[var(--hq-primary)]"
                      : "text-[var(--hq-muted)] hover:bg-[var(--hq-secondary)]/50 hover:text-[var(--hq-text)]"
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {user && (
          <div className="p-4 border-t border-[var(--hq-border)] space-y-3">
            <div className="flex items-center gap-3">
              <Avatar
                name={user.profile.displayName}
                src={user.profile.avatarUrl}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold truncate">{user.profile.displayName}</div>
                <div className="text-[11px] text-[var(--hq-muted)] truncate">
                  @{user.username} • {user.friendCode}
                </div>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={logout}
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </Button>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-20 bg-[var(--hq-bg)]/85 backdrop-blur-md border-b border-[var(--hq-border)] px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-xl bg-[var(--hq-primary)] flex items-center justify-center text-white">
              <Flame className="w-4 h-4 fill-current" />
            </div>
            <span className="font-extrabold text-base">HabitQuest</span>
          </div>

          {/* Sync & PWA Status */}
          <div className="hidden sm:flex items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold ${
                isOnline
                  ? "bg-[#65B98A]/15 text-[#3B9463] dark:text-[#7CD3A2]"
                  : "bg-[#F2A65A]/20 text-[#C47425]"
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isOnline ? "Synced" : "Offline Mode"}
            </span>
            {pendingSyncCount > 0 && (
              <Button size="sm" variant="secondary" onClick={syncNow}>
                <RefreshCw className="w-3 h-3" /> Sync {pendingSyncCount} queued
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {canInstallPwa && (
              <Button size="sm" variant="secondary" onClick={installPwa}>
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Install App</span>
              </Button>
            )}

            {user && (
              <div className="flex items-center gap-2">
                <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--hq-secondary)] text-[var(--hq-primary)] text-xs font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  Lv.{user.levelInfo.level} • {user.profile.totalXp} XP
                </div>
                <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F2A65A]/15 text-[#C47425] dark:text-[#F6BA7E] text-xs font-bold">
                  <Coins className="w-3.5 h-3.5" />
                  {user.profile.coins}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={toggleDark}
              aria-label="Toggle theme"
              className="p-2 rounded-xl border border-[var(--hq-border)] bg-[var(--hq-card)] text-[var(--hq-muted)] hover:text-[var(--hq-text)] cursor-pointer"
            >
              {theme === "DARK" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  if (!notifOpen) void loadNotifications();
                }}
                aria-label="Notifications"
                className="relative p-2 rounded-xl border border-[var(--hq-border)] bg-[var(--hq-card)] text-[var(--hq-muted)] hover:text-[var(--hq-text)] cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[var(--hq-primary)] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 hq-card p-3 z-40 shadow-xl">
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--hq-border)]">
                    <span className="text-xs font-bold">Notifications</span>
                    <button
                      onClick={markAllRead}
                      className="text-[11px] font-semibold text-[var(--hq-primary)] cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[var(--hq-border)] hq-scrollbar">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[var(--hq-muted)]">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`py-2.5 text-xs ${n.isRead ? "opacity-70" : "font-medium"}`}
                        >
                          <div className="font-bold text-[var(--hq-text)]">{n.title}</div>
                          <div className="text-[var(--hq-muted)] mt-0.5">{n.body}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <NavLink to="/settings" className="lg:hidden">
              <Avatar
                name={user?.profile.displayName || "HQ"}
                src={user?.profile.avatarUrl}
                size="sm"
              />
            </NavLink>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--hq-card)]/95 backdrop-blur-md border-t border-[var(--hq-border)] flex items-center justify-around h-16 px-2">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-semibold ${
                  isActive ? "text-[var(--hq-primary)]" : "text-[var(--hq-muted)]"
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-20 lg:bottom-6 right-4 z-50 px-4 py-3 rounded-xl shadow-lg text-xs font-bold text-white ${
            toast.type === "error"
              ? "bg-[var(--hq-danger)]"
              : toast.type === "success"
                ? "bg-[var(--hq-success)]"
                : "bg-[var(--hq-primary)]"
          }`}
        >
          {toast.message}
        </div>
      )}

      <CelebrationOverlay data={celebration} onClose={clearCelebration} />
    </div>
  );
}
