import React, { useEffect, useState } from "react";
import { Bell, Copy, Download, RotateCcw, Upload } from "lucide-react";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { requestBrowserNotificationPermission } from "../lib/notifications";
import { Avatar, Button, Card, Input, Select, Switch, Textarea } from "../components/ui/Primitives";

export function SettingsPage() {
  const { user, refreshUser, setThemeMode, showToast } = useAuth();
  const [profileForm, setProfileForm] = useState({
    displayName: "",
    username: "",
    bio: "",
    timezone: "Asia/Kolkata",
    avatarUrl: "",
  });
  const [settingsForm, setSettingsForm] = useState({
    theme: "SYSTEM" as "SYSTEM" | "LIGHT" | "DARK",
    dailyResetTime: "00:00",
    weekStart: "MONDAY" as "MONDAY" | "SUNDAY",
    notificationsEnabled: true,
    habitReminders: true,
    pendingReminders: true,
    weeklyReminders: true,
    monthlyReminders: true,
    duoReminders: true,
    motivationalNotifs: true,
    streakRescueAlerts: true,
    xpBonusMultiplier: 1.0,
    soundEffects: true,
  });
  const [notifPerm, setNotifPerm] = useState<NotificationPermission>(
    "Notification" in window ? Notification.permission : "denied"
  );
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");

  useEffect(() => {
    if (user) {
      setProfileForm({
        displayName: user.profile.displayName,
        username: user.username,
        bio: user.profile.bio || "",
        timezone: user.profile.timezone || "Asia/Kolkata",
        avatarUrl: user.profile.avatarUrl || "",
      });
      if (user.settings) {
        setSettingsForm({
          theme: user.settings.theme,
          dailyResetTime: user.settings.dailyResetTime,
          weekStart: user.settings.weekStart,
          notificationsEnabled: user.settings.notificationsEnabled,
          habitReminders: user.settings.habitReminders,
          pendingReminders: user.settings.pendingReminders,
          weeklyReminders: user.settings.weeklyReminders,
          monthlyReminders: user.settings.monthlyReminders,
          duoReminders: user.settings.duoReminders,
          motivationalNotifs: user.settings.motivationalNotifs,
          streakRescueAlerts: user.settings.streakRescueAlerts,
          xpBonusMultiplier: user.settings.xpBonusMultiplier,
          soundEffects: user.settings.soundEffects,
        });
      }
    }
  }, [user]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/profile", {
        method: "PUT",
        body: JSON.stringify({
          ...profileForm,
          avatarUrl: profileForm.avatarUrl || null,
        }),
      });
      await refreshUser();
      showToast("Profile updated!", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save profile", "error");
    }
  };

  const saveSettings = async (next: typeof settingsForm) => {
    setSettingsForm(next);
    setThemeMode(next.theme);
    try {
      await apiRequest("/settings", {
        method: "PUT",
        body: JSON.stringify(next),
      });
      await refreshUser();
      showToast("Preferences saved", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save preferences", "error");
    }
  };

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setProfileForm((p) => ({ ...p, avatarUrl: String(reader.result || "") }));
    };
    reader.readAsDataURL(file);
  };

  const handleExport = async () => {
    const data = await apiRequest("/settings/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `habitquest-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Backup exported!", "success");
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await apiRequest<{ importedHabits: number }>("/settings/import", {
        method: "POST",
        body: JSON.stringify(json),
      });
      showToast(`Imported ${res.importedHabits} habit(s) successfully!`, "success");
    } catch {
      showToast("Invalid backup JSON file", "error");
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/settings/reset", {
        method: "POST",
        body: JSON.stringify({ password: resetPassword, confirmText: resetConfirm }),
      });
      setResetPassword("");
      setResetConfirm("");
      await refreshUser();
      showToast("Account habit data has been reset.", "info");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Reset failed", "error");
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-extrabold">Settings &amp; Profile</h1>
        <p className="text-xs text-[var(--hq-muted)] mt-0.5">
          Manage your account, timezone reset rules, reminders, theme, and data backups.
        </p>
      </div>

      {/* Profile Settings */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar
              name={profileForm.displayName || "HQ"}
              src={profileForm.avatarUrl}
              size="lg"
            />
            <div>
              <h2 className="font-extrabold text-base">Profile Identity</h2>
              <div className="flex items-center gap-2 text-xs text-[var(--hq-muted)] mt-0.5">
                <span>
                  Friend ID: <strong className="text-[var(--hq-primary)]">{user?.friendCode}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (user?.friendCode) {
                      void navigator.clipboard.writeText(user.friendCode);
                      showToast("Friend ID copied!", "success");
                    }
                  }}
                  className="p-1 rounded hover:bg-[var(--hq-secondary)] cursor-pointer"
                  title="Copy Friend ID"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <label className="text-xs font-semibold text-[var(--hq-primary)] cursor-pointer px-3 py-1.5 rounded-xl bg-[var(--hq-secondary)]">
            Upload Avatar
            <input type="file" accept="image/*" className="hidden" onChange={handleAvatarFile} />
          </label>
        </div>

        <form onSubmit={saveProfile} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Display Name
              </label>
              <Input
                value={profileForm.displayName}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, displayName: e.target.value })
                }
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Username
              </label>
              <Input
                value={profileForm.username}
                onChange={(e) => setProfileForm({ ...profileForm, username: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Timezone
              </label>
              <Select
                value={profileForm.timezone}
                onChange={(e) => setProfileForm({ ...profileForm, timezone: e.target.value })}
              >
                <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                <option value="UTC">UTC</option>
                <option value="America/New_York">America/New_York</option>
                <option value="America/Los_Angeles">America/Los_Angeles</option>
                <option value="Europe/London">Europe/London</option>
                <option value="Asia/Tokyo">Asia/Tokyo</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Avatar URL (optional)
              </label>
              <Input
                placeholder="https://..."
                value={profileForm.avatarUrl}
                onChange={(e) => setProfileForm({ ...profileForm, avatarUrl: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Bio
            </label>
            <Textarea
              rows={2}
              value={profileForm.bio}
              onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
            />
          </div>
          <Button type="submit">Save Profile</Button>
        </form>
      </Card>

      {/* Theme, Reset Time, Week Start */}
      <Card className="p-6 space-y-4">
        <h2 className="font-extrabold text-base">Appearance &amp; Schedule Rules</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Theme Mode
            </label>
            <Select
              value={settingsForm.theme}
              onChange={(e) =>
                void saveSettings({
                  ...settingsForm,
                  theme: e.target.value as "SYSTEM" | "LIGHT" | "DARK",
                })
              }
            >
              <option value="SYSTEM">System Default</option>
              <option value="LIGHT">Light Mode</option>
              <option value="DARK">Dark Mode</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Daily Reset Time
            </label>
            <Input
              type="time"
              value={settingsForm.dailyResetTime}
              onChange={(e) =>
                void saveSettings({ ...settingsForm, dailyResetTime: e.target.value })
              }
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Week Start
            </label>
            <Select
              value={settingsForm.weekStart}
              onChange={(e) =>
                void saveSettings({
                  ...settingsForm,
                  weekStart: e.target.value as "MONDAY" | "SUNDAY",
                })
              }
            >
              <option value="MONDAY">Monday</option>
              <option value="SUNDAY">Sunday</option>
            </Select>
          </div>
        </div>
      </Card>

      {/* Notifications */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-extrabold text-base flex items-center gap-2">
              <Bell className="w-4 h-4 text-[var(--hq-primary)]" /> Notifications &amp; Reminders
            </h2>
            <p className="text-xs text-[var(--hq-muted)]">
              Browser notification permission: <strong>{notifPerm}</strong>
            </p>
          </div>
          {notifPerm !== "granted" && (
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                const perm = await requestBrowserNotificationPermission();
                setNotifPerm(perm);
                showToast(
                  perm === "granted"
                    ? "Browser notifications enabled!"
                    : "Notification permission declined",
                  perm === "granted" ? "success" : "info"
                );
              }}
            >
              Enable Browser Alerts
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {(
            [
              ["notificationsEnabled", "Master Notifications"],
              ["habitReminders", "Habit Reminders"],
              ["pendingReminders", "Pending Habit Reminders"],
              ["weeklyReminders", "Weekly Goal Reminders"],
              ["monthlyReminders", "Monthly Goal Reminders"],
              ["duoReminders", "Duo Challenge Reminders"],
              ["motivationalNotifs", "Motivational Alerts"],
              ["streakRescueAlerts", "Streak Rescue Notifications"],
            ] as const
          ).map(([key, label]) => (
            <div
              key={key}
              className="flex items-center justify-between p-3 rounded-xl border border-[var(--hq-border)]"
            >
              <span className="font-semibold">{label}</span>
              <Switch
                checked={Boolean(settingsForm[key])}
                onChange={(val) => void saveSettings({ ...settingsForm, [key]: val })}
                label={label}
              />
            </div>
          ))}
        </div>
      </Card>

      {/* Data Backup & Reset */}
      <Card className="p-6 space-y-5">
        <h2 className="font-extrabold text-base">Data Backup, Import &amp; Account Reset</h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={handleExport}>
            <Download className="w-4 h-4" /> Export Full Backup (JSON)
          </Button>
          <label className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-[var(--hq-border)] text-sm font-semibold cursor-pointer hover:bg-[var(--hq-secondary)]/40">
            <Upload className="w-4 h-4" /> Import Habits Backup
            <input type="file" accept="application/json" className="hidden" onChange={handleImport} />
          </label>
        </div>

        <form
          onSubmit={handleReset}
          className="pt-4 border-t border-[var(--hq-border)] space-y-3"
        >
          <div className="text-xs font-bold text-[#C64954]">
            Danger Zone — Reset Personal Habits, Streaks, Goals &amp; XP
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              type="password"
              placeholder="Confirm your password"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
            />
            <Input
              placeholder='Type "RESET" to confirm'
              value={resetConfirm}
              onChange={(e) => setResetConfirm(e.target.value)}
            />
          </div>
          <Button type="submit" variant="danger" size="sm">
            <RotateCcw className="w-3.5 h-3.5" /> Reset Account Data
          </Button>
        </form>
      </Card>
    </div>
  );
}
