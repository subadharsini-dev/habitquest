import React, { useCallback, useEffect, useState } from "react";
import { Award, Check, Coins, Lock, ShoppingBag, Sparkles, Trophy } from "lucide-react";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Badge, Button, Card, Input, ProgressBar } from "../components/ui/Primitives";
import { TrophyIllustration } from "../components/illustrations/HabitIllustrations";

interface GamificationData {
  profile: {
    totalXp: number;
    level: number;
    coins: number;
    personalStreakFreezes: number;
    duoStreakFreezes: number;
  };
  levelInfo: {
    level: number;
    currentLevelXp: number;
    nextLevelXp: number;
    progressPct: number;
  };
  achievements: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    scope: "PERSONAL" | "DUO" | "CODING" | "WELLNESS";
    xpReward: number;
    coinReward: number;
    conditionValue: number;
    unlocked: boolean;
    unlockedAt: string | null;
    currentProgress: number;
    progressPct: number;
  }>;
  rewards: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    category: string;
    costCoins: number;
  }>;
  purchases: Array<{
    id: string;
    costCoins: number;
    customLabel?: string | null;
    redeemed: boolean;
    createdAt: string;
    reward: { title: string };
  }>;
}

export function AchievementsPage() {
  const { refreshUser, showToast } = useAuth();
  const [data, setData] = useState<GamificationData | null>(null);
  const [customLabels, setCustomLabels] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<GamificationData>("/gamification", {
        cacheKey: "gamification",
      });
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load achievements", "error");
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const buyReward = async (rewardId: string, code: string) => {
    try {
      await apiRequest("/gamification/shop/buy", {
        method: "POST",
        body: JSON.stringify({
          rewardId,
          customLabel: code === "CUSTOM_REWARD" ? customLabels[rewardId] : undefined,
        }),
      });
      showToast("Reward purchased!", "success");
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Purchase failed", "error");
    }
  };

  const redeemPurchase = async (id: string) => {
    await apiRequest(`/gamification/shop/purchases/${id}/redeem`, { method: "POST" });
    showToast("Reward redeemed — enjoy!", "success");
    await load();
  };

  const personalBadges = data?.achievements.filter((a) => a.scope !== "DUO") ?? [];
  const duoBadges = data?.achievements.filter((a) => a.scope === "DUO") ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">Achievements &amp; Reward Shop</h1>
        <p className="text-xs text-[var(--hq-muted)] mt-0.5">
          Earn XP to level up, unlock personal &amp; duo badges, and spend coins on streak freezes or treats.
        </p>
      </div>

      {/* XP, Level, Coins & Freezes Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-5 lg:col-span-2 flex items-center gap-5">
          <TrophyIllustration className="w-16 h-16 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[var(--hq-primary)] uppercase">
                  Level {data?.levelInfo.level ?? 1}
                </div>
                <div className="text-xl font-extrabold">
                  {data?.profile.totalXp ?? 0} Total XP
                </div>
              </div>
              <span className="text-xs font-semibold text-[var(--hq-muted)]">
                {data?.levelInfo.currentLevelXp ?? 0} / {data?.levelInfo.nextLevelXp ?? 100} XP to Lv.
                {(data?.levelInfo.level ?? 1) + 1}
              </span>
            </div>
            <ProgressBar
              value={data?.levelInfo.currentLevelXp ?? 0}
              max={data?.levelInfo.nextLevelXp ?? 100}
            />
          </div>
        </Card>

        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--hq-muted)]">Coin Balance</span>
            <Coins className="w-5 h-5 text-[var(--hq-warning)]" />
          </div>
          <div className="text-3xl font-extrabold">{data?.profile.coins ?? 0}</div>
          <div className="text-xs text-[var(--hq-muted)]">
            {data?.profile.personalStreakFreezes ?? 0} Personal Freezes •{" "}
            {data?.profile.duoStreakFreezes ?? 0} Duo Freezes
          </div>
        </Card>
      </div>

      {/* Personal & Coding Badges */}
      <div className="space-y-3">
        <h2 className="font-extrabold text-base flex items-center gap-2">
          <Award className="w-5 h-5 text-[var(--hq-primary)]" /> Personal &amp; Coding Badges
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {personalBadges.map((b) => (
            <Card
              key={b.id}
              className={`p-4 space-y-2.5 ${
                b.unlocked
                  ? "border-[var(--hq-success)]/50 bg-[#65B98A]/[0.04]"
                  : "opacity-80"
              }`}
            >
              <div className="flex items-center justify-between">
                <Badge variant={b.unlocked ? "success" : "muted"}>
                  {b.unlocked ? (
                    <>
                      <Trophy className="w-3 h-3" /> Unlocked
                    </>
                  ) : (
                    <>
                      <Lock className="w-3 h-3" /> Locked
                    </>
                  )}
                </Badge>
                <span className="text-[11px] font-bold text-[var(--hq-primary)]">
                  +{b.xpReward} XP
                </span>
              </div>
              <div>
                <div className="font-bold text-sm">{b.title}</div>
                <div className="text-xs text-[var(--hq-muted)] mt-0.5">{b.description}</div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-[var(--hq-muted)]">
                  <span>Progress</span>
                  <span>
                    {b.currentProgress}/{b.conditionValue}
                  </span>
                </div>
                <ProgressBar
                  value={b.currentProgress}
                  max={b.conditionValue}
                  color={b.unlocked ? "var(--hq-success)" : "var(--hq-primary)"}
                />
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Duo Badges */}
      <div className="space-y-3">
        <h2 className="font-extrabold text-base flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[var(--hq-success)]" /> Mutual Duo Badges
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {duoBadges.map((b) => (
            <Card
              key={b.id}
              className={`p-4 space-y-2.5 ${
                b.unlocked ? "border-[var(--hq-success)]/50 bg-[#65B98A]/[0.04]" : "opacity-80"
              }`}
            >
              <div className="flex items-center justify-between">
                <Badge variant={b.unlocked ? "success" : "muted"}>
                  {b.unlocked ? "Unlocked" : "Locked"}
                </Badge>
                <span className="text-[11px] font-bold text-[var(--hq-primary)]">
                  +{b.xpReward} XP
                </span>
              </div>
              <div>
                <div className="font-bold text-sm">{b.title}</div>
                <div className="text-xs text-[var(--hq-muted)] mt-0.5">{b.description}</div>
              </div>
              <ProgressBar
                value={b.currentProgress}
                max={b.conditionValue}
                color={b.unlocked ? "var(--hq-success)" : "var(--hq-primary)"}
              />
            </Card>
          ))}
        </div>
      </div>

      {/* Reward Shop */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-3">
          <h2 className="font-extrabold text-base flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[var(--hq-warning)]" /> Reward Shop
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {data?.rewards.map((r) => (
              <Card key={r.id} className="p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm">{r.title}</h3>
                    <Badge variant="warning">{r.costCoins} coins</Badge>
                  </div>
                  <p className="text-xs text-[var(--hq-muted)] mt-1">{r.description}</p>
                </div>
                {r.code === "CUSTOM_REWARD" && (
                  <Input
                    placeholder="Name your reward (e.g., Boba Tea)"
                    value={customLabels[r.id] || ""}
                    onChange={(e) =>
                      setCustomLabels({ ...customLabels, [r.id]: e.target.value })
                    }
                    className="h-8 text-xs"
                  />
                )}
                <Button
                  size="sm"
                  disabled={(data.profile.coins ?? 0) < r.costCoins}
                  onClick={() => buyReward(r.id, r.code)}
                >
                  Purchase ({r.costCoins} coins)
                </Button>
              </Card>
            ))}
          </div>
        </div>

        <Card className="p-5 space-y-3">
          <h3 className="font-bold text-base">Purchased Rewards</h3>
          {!data || data.purchases.length === 0 ? (
            <p className="text-xs text-[var(--hq-muted)]">No rewards purchased yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.purchases.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl border border-[var(--hq-border)] flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold">{p.customLabel || p.reward.title}</div>
                    <div className="text-[11px] text-[var(--hq-muted)]">{p.costCoins} coins</div>
                  </div>
                  {p.redeemed ? (
                    <Badge variant="success">
                      <Check className="w-3 h-3" /> Redeemed
                    </Badge>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => redeemPurchase(p.id)}>
                      Redeem
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
