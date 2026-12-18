import React, { useState } from "react";
import { Flame, Sparkles, ShieldCheck, Users } from "lucide-react";
import { apiRequest } from "../lib/api";
import { useAuth, type UserSession } from "../context/AuthContext";
import { Button, Card, Input } from "../components/ui/Primitives";
import {
  CodingLaptopIllustration,
  DuoPartnersIllustration,
  SunriseIllustration,
  WaterDropIllustration,
} from "../components/illustrations/HabitIllustrations";

export function AuthPage() {
  const { loginWithToken, showToast } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    email: "",
    username: "",
    displayName: "",
    identifier: "",
    password: "",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "signup") {
        const res = await apiRequest<{ token: string; user: UserSession }>("/auth/signup", {
          method: "POST",
          body: JSON.stringify({
            email: form.email,
            username: form.username,
            displayName: form.displayName || form.username,
            password: form.password,
            timezone: form.timezone,
          }),
        });
        loginWithToken(res.token, res.user);
        showToast("Welcome to HabitQuest!", "success");
      } else {
        const res = await apiRequest<{ token: string; user: UserSession }>("/auth/login", {
          method: "POST",
          body: JSON.stringify({
            identifier: form.identifier,
            password: form.password,
          }),
        });
        loginWithToken(res.token, res.user);
        showToast("Welcome back!", "success");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--hq-bg)] flex items-center justify-center p-4 sm:p-8">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        {/* Left: Onboarding / Brand Vision */}
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--hq-secondary)] text-[var(--hq-primary)] text-xs font-bold">
            <Flame className="w-4 h-4 fill-current" /> HabitQuest
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--hq-text)] leading-tight">
            Build unstoppable daily routines — alone and with friends.
          </h1>
          <p className="text-sm sm:text-base text-[var(--hq-muted)] leading-relaxed">
            Track hydration, early mornings, LeetCode practice, and wellness goals in one calm workspace, while keeping mutual Duo Streaks completely independent from your personal habits.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <Card className="p-4 flex items-center gap-3">
              <WaterDropIllustration className="w-10 h-10 shrink-0" />
              <div>
                <div className="text-xs font-bold">5 Tracking Types</div>
                <div className="text-[11px] text-[var(--hq-muted)]">Water, Time, LeetCode</div>
              </div>
            </Card>
            <Card className="p-4 flex items-center gap-3">
              <DuoPartnersIllustration className="w-10 h-10 shrink-0" />
              <div>
                <div className="text-xs font-bold">Mutual Duo Streaks</div>
                <div className="text-[11px] text-[var(--hq-muted)]">Both must complete</div>
              </div>
            </Card>
            <Card className="p-4 flex items-center gap-3">
              <SunriseIllustration className="w-10 h-10 shrink-0" />
              <div>
                <div className="text-xs font-bold">Smart Timezones</div>
                <div className="text-[11px] text-[var(--hq-muted)]">Custom daily reset</div>
              </div>
            </Card>
            <Card className="p-4 flex items-center gap-3">
              <CodingLaptopIllustration className="w-10 h-10 shrink-0" />
              <div>
                <div className="text-xs font-bold">XP, Levels &amp; Shop</div>
                <div className="text-[11px] text-[var(--hq-muted)]">Badges &amp; Freezes</div>
              </div>
            </Card>
          </div>
        </div>

        {/* Right: Auth Card */}
        <Card className="p-6 sm:p-8">
          <div className="flex rounded-xl bg-[var(--hq-secondary)] p-1 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError("");
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                mode === "signup"
                  ? "bg-[var(--hq-card)] text-[var(--hq-primary)] shadow-xs"
                  : "text-[var(--hq-muted)]"
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                mode === "login"
                  ? "bg-[var(--hq-card)] text-[var(--hq-primary)] shadow-xs"
                  : "text-[var(--hq-muted)]"
              }`}
            >
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl bg-[#E06C75]/15 px-3.5 py-2.5 text-xs font-semibold text-[#C64954]">
                {error}
              </div>
            )}

            {mode === "signup" ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                    Display Name
                  </label>
                  <Input
                    required
                    placeholder="Alex Rivera"
                    value={form.displayName}
                    onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                    Username (unique)
                  </label>
                  <Input
                    required
                    placeholder="alex_builds"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                    Email Address
                  </label>
                  <Input
                    required
                    type="email"
                    placeholder="alex@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                  Email or Username
                </label>
                <Input
                  required
                  placeholder="alex@example.com or alex_builds"
                  value={form.identifier}
                  onChange={(e) => setForm({ ...form, identifier: e.target.value })}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Password
              </label>
              <Input
                required
                type="password"
                minLength={6}
                placeholder="At least 6 characters"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading
                ? "Please wait..."
                : mode === "signup"
                  ? "Start My HabitQuest"
                  : "Sign In to HabitQuest"}
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-[var(--hq-border)] flex items-center justify-between text-[11px] text-[var(--hq-muted)]">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--hq-success)]" /> Isolated personal data
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[var(--hq-primary)]" /> Unique Friend IDs
            </span>
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[var(--hq-warning)]" /> Offline PWA
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}
