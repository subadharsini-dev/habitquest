import React, { useCallback, useEffect, useState } from "react";
import {
  BellRing,
  Check,
  Clock,
  Flame,
  HeartHandshake,
  Pause,
  Play,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Snowflake,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { formatCountdown, HABIT_CATEGORIES } from "../lib/utils";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
} from "../components/ui/Primitives";
import { DuoPartnersIllustration } from "../components/illustrations/HabitIllustrations";
import { StreakBadge } from "../components/streaks/StreakVisuals";

interface FriendItem {
  id: string;
  username: string;
  friendCode: string;
  displayName: string;
  avatarUrl?: string | null;
  level: number;
  activeDuoCount: number;
}

interface SearchUserItem {
  id: string;
  username: string;
  friendCode: string;
  displayName: string;
  avatarUrl?: string | null;
  level: number;
  relationship: "FRIEND" | "REQUEST_SENT" | "REQUEST_RECEIVED" | "NONE";
}

interface DuoChallengeItem {
  id: string;
  title: string;
  description?: string | null;
  category: string;
  trackingType: "CHECKBOX" | "NUMERIC" | "TIME" | "DURATION" | "LEETCODE";
  frequency: "DAILY" | "WEEKLY";
  targetValue: number;
  targetTime?: string | null;
  timeComparison: "BEFORE" | "AFTER";
  durationMode: "MINIMUM" | "MAXIMUM";
  unit?: string | null;
  startDate: string;
  dailyDeadline: string;
  timezone: string;
  status: "PENDING" | "ACTIVE" | "PAUSED" | "ENDED" | "REJECTED";
  myInviteStatus: string;
  myRole: string;
  todayDate: string;
  remainingSeconds: number;
  streak: {
    currentStreak: number;
    longestStreak: number;
    totalSharedDays: number;
    lastSharedDate: string | null;
  };
  me: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    todayCompletion: { value: number; completed: boolean; usedFreeze: boolean } | null;
  };
  partner: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    inviteStatus: string;
    todayCompletion: { value: number; completed: boolean; usedFreeze: boolean } | null;
  } | null;
  sharedCalendar: Array<{ date: string; me: boolean; partner: boolean; both: boolean }>;
  messages: Array<{
    id: string;
    kind: string;
    content: string;
    createdAt: string;
    sender: { id: string; username: string; profile?: { displayName: string } };
  }>;
}

export function FriendsDuoPage() {
  const { user, refreshUser, celebrate, showToast } = useAuth();
  const [tab, setTab] = useState<"duo" | "friends">("duo");
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incomingReqs, setIncomingReqs] = useState<Array<{ id: string; sender: { id: string; username: string; friendCode: string; profile?: { displayName: string; avatarUrl?: string | null } } }>>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<Array<{ id: string; receiver: { id: string; username: string; friendCode: string; profile?: { displayName: string } } }>>([]);
  const [challenges, setChallenges] = useState<DuoChallengeItem[]>([]);
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<SearchUserItem[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedDuo, setSelectedDuo] = useState<DuoChallengeItem | null>(null);
  const [chatText, setChatText] = useState("");
  const [duoInputs, setDuoInputs] = useState<Record<string, string>>({});

  const [newDuo, setNewDuo] = useState({
    friendId: "",
    title: "",
    description: "",
    category: "HEALTH",
    trackingType: "CHECKBOX" as DuoChallengeItem["trackingType"],
    frequency: "DAILY" as "DAILY" | "WEEKLY",
    targetValue: 1,
    targetTime: "06:30",
    timeComparison: "BEFORE" as "BEFORE" | "AFTER",
    durationMode: "MINIMUM" as "MINIMUM" | "MAXIMUM",
    unit: "",
    dailyDeadline: "23:59",
  });

  const loadAll = useCallback(async () => {
    try {
      const [frRes, duoRes] = await Promise.all([
        apiRequest<{ friends: FriendItem[]; incoming: typeof incomingReqs; outgoing: typeof outgoingReqs }>(
          "/friends",
          { cacheKey: "friends" }
        ),
        apiRequest<{ challenges: DuoChallengeItem[] }>("/duo", { cacheKey: "duo_challenges" }),
      ]);
      setFriends(frRes.friends);
      setIncomingReqs(frRes.incoming);
      setOutgoingReqs(frRes.outgoing);
      setChallenges(duoRes.challenges);
      if (selectedDuo) {
        const refreshed = duoRes.challenges.find((c) => c.id === selectedDuo.id);
        if (refreshed) setSelectedDuo(refreshed);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load friends/duo", "error");
    }
  }, [selectedDuo, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQ.trim()) return;
    try {
      const res = await apiRequest<{ results: SearchUserItem[] }>(
        `/friends/search?q=${encodeURIComponent(searchQ)}`
      );
      setSearchResults(res.results);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Search failed", "error");
    }
  };

  const sendRequest = async (receiverId: string) => {
    try {
      await apiRequest("/friends/requests", {
        method: "POST",
        body: JSON.stringify({ receiverId }),
      });
      showToast("Friend request sent!", "success");
      setSearchResults((prev) =>
        prev.map((u) => (u.id === receiverId ? { ...u, relationship: "REQUEST_SENT" } : u))
      );
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not send request", "error");
    }
  };

  const respondFriendReq = async (id: string, action: "ACCEPT" | "REJECT") => {
    await apiRequest(`/friends/requests/${id}/respond`, {
      method: "POST",
      body: JSON.stringify({ action }),
    });
    showToast(action === "ACCEPT" ? "Friend added!" : "Request declined", "success");
    await loadAll();
  };

  const handleRemoveFriend = async (friendId: string) => {
    if (!window.confirm("Remove this friend?")) return;
    await apiRequest(`/friends/${friendId}`, { method: "DELETE" });
    showToast("Friend removed", "info");
    await loadAll();
  };

  const handleBlockUser = async (targetId: string) => {
    if (!window.confirm("Block this user?")) return;
    await apiRequest(`/friends/${targetId}/block`, { method: "POST" });
    showToast("User blocked", "info");
    await loadAll();
  };

  const handleCreateDuo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDuo.friendId) {
      showToast("Please select a friend", "error");
      return;
    }
    try {
      await apiRequest("/duo", {
        method: "POST",
        body: JSON.stringify(newDuo),
      });
      showToast("Duo challenge invitation sent!", "success");
      setCreateOpen(false);
      setNewDuo({
        friendId: "",
        title: "",
        description: "",
        category: "HEALTH",
        trackingType: "CHECKBOX",
        frequency: "DAILY",
        targetValue: 1,
        targetTime: "06:30",
        timeComparison: "BEFORE",
        durationMode: "MINIMUM",
        unit: "",
        dailyDeadline: "23:59",
      });
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to create challenge", "error");
    }
  };

  const respondDuoInvite = async (id: string, action: "ACCEPT" | "REJECT") => {
    await apiRequest(`/duo/${id}/respond`, {
      method: "POST",
      body: JSON.stringify({ action }),
    });
    showToast(action === "ACCEPT" ? "Duo challenge is now active!" : "Invite declined", "success");
    await loadAll();
  };

  const completeDuoToday = async (ch: DuoChallengeItem) => {
    try {
      const rawVal = duoInputs[ch.id];
      const payload: Record<string, unknown> = { value: 1 };
      if (ch.trackingType === "NUMERIC" || ch.trackingType === "DURATION") {
        payload.value = Number(rawVal) || ch.targetValue;
      } else if (ch.trackingType === "TIME") {
        payload.recordedTime = rawVal || ch.targetTime || "06:15";
      }

      const res = await apiRequest<{
        queuedOffline?: boolean;
        mutualCelebration?: boolean;
        streak?: { currentStreak: number };
      }>(`/duo/${ch.id}/complete`, {
        method: "POST",
        body: JSON.stringify(payload),
        offlineLabel: `Duo: ${ch.title}`,
      });

      if (res.queuedOffline) {
        showToast("Duo completion saved offline — will sync automatically!", "info");
        return;
      }

      if (res.mutualCelebration) {
        celebrate({
          title: `Shared Duo Streak! ${res.streak?.currentStreak ?? 1} Days`,
          subtitle: `You and ${ch.partner?.displayName || "your partner"} both completed "${ch.title}" today!`,
          xp: 35,
          coins: 15,
        });
      } else {
        showToast("Your completion is logged! Waiting for your partner.", "success");
      }

      await Promise.all([loadAll(), refreshUser()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not record completion", "error");
    }
  };

  const sendDuoMessage = async (
    challengeId: string,
    kind: "MESSAGE" | "REACTION" | "REMINDER" | "RESCUE",
    content: string
  ) => {
    if (!content.trim()) return;
    await apiRequest(`/duo/${challengeId}/messages`, {
      method: "POST",
      body: JSON.stringify({ kind, content }),
    });
    setChatText("");
    showToast(
      kind === "RESCUE"
        ? "Streak Rescue ping sent!"
        : kind === "REMINDER"
          ? "Friendly reminder sent!"
          : "Sent!",
      "success"
    );
    await loadAll();
  };

  const updateDuoStatus = async (id: string, status: "ACTIVE" | "PAUSED" | "ENDED") => {
    await apiRequest(`/duo/${id}/status`, {
      method: "POST",
      body: JSON.stringify({ status }),
    });
    showToast(`Challenge ${status.toLowerCase()}`, "info");
    await loadAll();
  };

  const applyDuoFreeze = async (id: string) => {
    try {
      await apiRequest(`/duo/${id}/freeze`, { method: "POST" });
      showToast("Duo Streak Freeze applied!", "success");
      await Promise.all([loadAll(), refreshUser()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "No duo freezes available", "error");
    }
  };

  const pendingInvites = challenges.filter(
    (c) => c.status === "PENDING" && c.myInviteStatus === "PENDING"
  );
  const activeChallenges = challenges.filter((c) => c.status === "ACTIVE" || c.status === "PAUSED");
  const historyChallenges = challenges.filter(
    (c) => c.status === "ENDED" || c.status === "REJECTED" || (c.status === "PENDING" && c.myInviteStatus === "ACCEPTED")
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Friends &amp; Duo Streaks</h1>
          <p className="text-xs text-[var(--hq-muted)] mt-0.5">
            Your Friend ID:{" "}
            <strong className="text-[var(--hq-primary)]">{user?.friendCode}</strong> • Mutual challenges require BOTH partners to complete each day.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={tab === "duo" ? "primary" : "outline"}
            size="sm"
            onClick={() => setTab("duo")}
          >
            <HeartHandshake className="w-4 h-4" /> Duo Challenges ({activeChallenges.length})
          </Button>
          <Button
            variant={tab === "friends" ? "primary" : "outline"}
            size="sm"
            onClick={() => setTab("friends")}
          >
            <Users className="w-4 h-4" /> Friends ({friends.length})
            {incomingReqs.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-white text-[var(--hq-primary)] text-[10px] font-bold">
                {incomingReqs.length}
              </span>
            )}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setNewDuo((d) => ({ ...d, friendId: friends[0]?.id || "" }));
              setCreateOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> New Duo Challenge
          </Button>
        </div>
      </div>

      {tab === "duo" && (
        <div className="space-y-6">
          {/* Pending Duo Invitations */}
          {pendingInvites.length > 0 && (
            <Card className="p-5 border-[var(--hq-primary)]/40 bg-[var(--hq-secondary)]/30 space-y-3">
              <h2 className="font-bold text-sm text-[var(--hq-primary)]">
                Pending Duo Challenge Invitations
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingInvites.map((c) => (
                  <div
                    key={c.id}
                    className="hq-card p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm">{c.title}</div>
                      <div className="text-xs text-[var(--hq-muted)]">
                        From {c.partner?.displayName} (@{c.partner?.username}) • Deadline{" "}
                        {c.dailyDeadline}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() => respondDuoInvite(c.id, "ACCEPT")}
                      >
                        <Check className="w-3.5 h-3.5" /> Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => respondDuoInvite(c.id, "REJECT")}
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Active & Paused Duo Challenges */}
          {activeChallenges.length === 0 ? (
            <Card className="p-10 text-center space-y-3">
              <div className="flex justify-center">
                <DuoPartnersIllustration className="w-20 h-20" />
              </div>
              <h3 className="text-lg font-extrabold">Start Your First Mutual Duo Streak</h3>
              <p className="text-xs text-[var(--hq-muted)] max-w-md mx-auto">
                Invite a friend to drink 2L water daily, wake up before 6:30 AM, or solve 1 LeetCode problem together. Both partners must check in independently!
              </p>
              <Button
                onClick={() => {
                  setNewDuo((d) => ({ ...d, friendId: friends[0]?.id || "" }));
                  setCreateOpen(true);
                }}
              >
                <Plus className="w-4 h-4" /> Create Duo Challenge
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {activeChallenges.map((c) => {
                const meDone = Boolean(c.me.todayCompletion?.completed || c.me.todayCompletion?.usedFreeze);
                const partnerDone = Boolean(
                  c.partner?.todayCompletion?.completed || c.partner?.todayCompletion?.usedFreeze
                );
                const bothDone = meDone && partnerDone;

                return (
                  <Card
                    key={c.id}
                    className={`p-5 space-y-4 ${
                      bothDone ? "border-[var(--hq-success)]/60" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-extrabold text-base">{c.title}</h3>
                          {c.status === "PAUSED" && <Badge variant="warning">Paused</Badge>}
                        </div>
                        <p className="text-xs text-[var(--hq-muted)] mt-0.5">
                          Target:{" "}
                          {c.trackingType === "TIME"
                            ? `${c.timeComparison === "BEFORE" ? "Before" : "After"} ${c.targetTime}`
                            : `${c.targetValue} ${c.unit || (c.trackingType === "CHECKBOX" ? "done" : "")}`}{" "}
                          • Daily deadline {c.dailyDeadline} ({c.timezone})
                        </p>
                      </div>
                      <StreakBadge days={c.streak.currentStreak} tone="duo" />
                    </div>

                    {/* Mutual Progress Panel */}
                    <div className="rounded-2xl bg-[var(--hq-secondary)]/45 p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={c.me.displayName} src={c.me.avatarUrl} size="md" />
                        <div>
                          <div className="text-xs font-bold">{c.me.displayName} (You)</div>
                          <Badge variant={meDone ? "success" : "warning"}>
                            {meDone ? "Completed" : "Pending"}
                          </Badge>
                        </div>
                      </div>

                      <motion.div
                        animate={bothDone ? { scale: [1, 1.15, 1] } : {}}
                        transition={{ repeat: bothDone ? Infinity : 0, duration: 2 }}
                        className={`flex flex-col items-center text-center px-2 ${
                          bothDone ? "text-[var(--hq-warning)]" : "text-[var(--hq-muted)]"
                        }`}
                      >
                        <Flame className={`w-6 h-6 ${bothDone ? "fill-current" : ""}`} />
                        <span className="text-[10px] font-extrabold mt-0.5">
                          {bothDone
                            ? "BOTH DONE!"
                            : meDone
                              ? "Waiting for partner"
                              : "Waiting for both"}
                        </span>
                      </motion.div>

                      {c.partner && (
                        <div className="flex items-center gap-2.5 text-right">
                          <div>
                            <div className="text-xs font-bold">{c.partner.displayName}</div>
                            <Badge variant={partnerDone ? "success" : "warning"}>
                              {partnerDone ? "Completed" : "Pending"}
                            </Badge>
                          </div>
                          <Avatar
                            name={c.partner.displayName}
                            src={c.partner.avatarUrl}
                            size="md"
                          />
                        </div>
                      )}
                    </div>

                    {/* My Completion Controls (Never allows marking partner!) */}
                    {c.status === "ACTIVE" && !meDone && (
                      <div className="flex flex-wrap items-center gap-2">
                        {(c.trackingType === "NUMERIC" || c.trackingType === "DURATION") && (
                          <Input
                            type="number"
                            placeholder={String(c.targetValue)}
                            value={duoInputs[c.id] ?? String(c.targetValue)}
                            onChange={(e) =>
                              setDuoInputs({ ...duoInputs, [c.id]: e.target.value })
                            }
                            className="w-28 h-9 text-xs"
                          />
                        )}
                        {c.trackingType === "TIME" && (
                          <Input
                            type="time"
                            value={duoInputs[c.id] ?? (c.targetTime || "06:15")}
                            onChange={(e) =>
                              setDuoInputs({ ...duoInputs, [c.id]: e.target.value })
                            }
                            className="w-32 h-9 text-xs"
                          />
                        )}
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() => completeDuoToday(c)}
                        >
                          <Check className="w-3.5 h-3.5" /> Complete My Part
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => applyDuoFreeze(c.id)}
                          title="Use Duo Streak Freeze"
                        >
                          <Snowflake className="w-3.5 h-3.5" /> Freeze
                        </Button>
                      </div>
                    )}

                    {/* Quick Reactions, Rescue Nudge, Stats & Details */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--hq-border)] text-xs text-[var(--hq-muted)]">
                      <div className="flex items-center gap-3">
                        <span>Longest: {c.streak.longestStreak}d</span>
                        <span>Shared days: {c.streak.totalSharedDays}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {formatCountdown(c.remainingSeconds)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {meDone && !partnerDone && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              sendDuoMessage(
                                c.id,
                                "RESCUE",
                                "Streak Rescue! Don't forget our duo challenge before the deadline!"
                              )
                            }
                          >
                            <BellRing className="w-3.5 h-3.5" /> Rescue Nudge
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedDuo(c)}
                        >
                          Calendar &amp; Chat
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Challenge History / Sent Invites */}
          {historyChallenges.length > 0 && (
            <Card className="p-5 space-y-3">
              <h3 className="font-bold text-sm">Challenge History &amp; Sent Invites</h3>
              <div className="divide-y divide-[var(--hq-border)]">
                {historyChallenges.map((c) => (
                  <div
                    key={c.id}
                    className="py-2.5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold">{c.title}</span> with{" "}
                      <span>{c.partner?.displayName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="muted">{c.status}</Badge>
                      <span>Longest: {c.streak.longestStreak}d</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {tab === "friends" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Search & Add Friends */}
          <Card className="p-5 space-y-4">
            <h2 className="font-extrabold text-base">Find Friends</h2>
            <p className="text-xs text-[var(--hq-muted)]">
              Search by username or unique Friend ID (e.g., HQ-ABC123).
            </p>
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--hq-muted)] absolute left-3 top-3" />
                <Input
                  placeholder="Username or HQ-..."
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Button type="submit" size="md">
                Search
              </Button>
            </form>

            <div className="space-y-2.5">
              {searchResults.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[var(--hq-border)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={u.displayName} src={u.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{u.displayName}</div>
                      <div className="text-[11px] text-[var(--hq-muted)] truncate">
                        @{u.username} • {u.friendCode}
                      </div>
                    </div>
                  </div>
                  {u.relationship === "NONE" ? (
                    <Button size="sm" onClick={() => sendRequest(u.id)}>
                      <UserPlus className="w-3.5 h-3.5" /> Add
                    </Button>
                  ) : (
                    <Badge variant="muted">{u.relationship.replace("_", " ")}</Badge>
                  )}
                </div>
              ))}
            </div>
          </Card>

          {/* Friends List & Pending Requests */}
          <div className="lg:col-span-2 space-y-6">
            {incomingReqs.length > 0 && (
              <Card className="p-5 space-y-3">
                <h3 className="font-extrabold text-base">Pending Friend Requests</h3>
                <div className="space-y-2.5">
                  {incomingReqs.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-[var(--hq-secondary)]/40"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar
                          name={r.sender.profile?.displayName || r.sender.username}
                          src={r.sender.profile?.avatarUrl}
                          size="sm"
                        />
                        <div>
                          <div className="text-sm font-bold">
                            {r.sender.profile?.displayName || r.sender.username}
                          </div>
                          <div className="text-xs text-[var(--hq-muted)]">
                            @{r.sender.username} • {r.sender.friendCode}
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() => respondFriendReq(r.id, "ACCEPT")}
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => respondFriendReq(r.id, "REJECT")}
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <Card className="p-5 space-y-4">
              <h3 className="font-extrabold text-base">My Friends ({friends.length})</h3>
              {friends.length === 0 ? (
                <p className="text-xs text-[var(--hq-muted)] py-4">
                  No friends added yet. Search by username or share your Friend ID ({user?.friendCode}).
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {friends.map((f) => (
                    <div
                      key={f.id}
                      className="p-3.5 rounded-xl border border-[var(--hq-border)] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={f.displayName} src={f.avatarUrl} size="md" />
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">{f.displayName}</div>
                          <div className="text-[11px] text-[var(--hq-muted)] truncate">
                            @{f.username} • Lv.{f.level} • {f.activeDuoCount} active duo
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setNewDuo((d) => ({ ...d, friendId: f.id }));
                            setCreateOpen(true);
                          }}
                          title="Start Duo Challenge"
                          className="p-1.5 rounded-lg text-[var(--hq-primary)] hover:bg-[var(--hq-secondary)] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleRemoveFriend(f.id)}
                          title="Remove friend"
                          className="p-1.5 rounded-lg text-[var(--hq-muted)] hover:text-[#E06C75] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleBlockUser(f.id)}
                          title="Block user"
                          className="p-1.5 rounded-lg text-[var(--hq-muted)] hover:text-[#E06C75] cursor-pointer"
                        >
                          <ShieldAlert className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {outgoingReqs.length > 0 && (
                <div className="pt-3 border-t border-[var(--hq-border)]">
                  <div className="text-xs font-bold text-[var(--hq-muted)] mb-2">
                    Sent Requests
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {outgoingReqs.map((r) => (
                      <Badge key={r.id} variant="muted">
                        @{r.receiver.username} (Pending)
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* Create Duo Challenge Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Shared Duo Challenge"
        subtitle="Your friend must accept the invitation before the duo streak begins."
      >
        <form onSubmit={handleCreateDuo} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Select Friend *
            </label>
            <Select
              value={newDuo.friendId}
              onChange={(e) => setNewDuo({ ...newDuo, friendId: e.target.value })}
              required
            >
              <option value="">Choose an accepted friend...</option>
              {friends.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.displayName} (@{f.username})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Shared Habit Title *
            </label>
            <Input
              required
              placeholder="e.g., Both solve 1 LeetCode daily, Both drink 2L water"
              value={newDuo.title}
              onChange={(e) => setNewDuo({ ...newDuo, title: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Category
              </label>
              <Select
                value={newDuo.category}
                onChange={(e) => setNewDuo({ ...newDuo, category: e.target.value })}
              >
                {HABIT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Tracking Type
              </label>
              <Select
                value={newDuo.trackingType}
                onChange={(e) =>
                  setNewDuo({
                    ...newDuo,
                    trackingType: e.target.value as DuoChallengeItem["trackingType"],
                  })
                }
              >
                <option value="CHECKBOX">Checkbox</option>
                <option value="NUMERIC">Numeric Target</option>
                <option value="TIME">Time Target (Wake Early)</option>
                <option value="DURATION">Duration (Minutes)</option>
                <option value="LEETCODE">LeetCode Problem</option>
              </Select>
            </div>
          </div>

          {(newDuo.trackingType === "NUMERIC" || newDuo.trackingType === "DURATION") && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                  Target Value
                </label>
                <Input
                  type="number"
                  min={1}
                  value={newDuo.targetValue}
                  onChange={(e) =>
                    setNewDuo({ ...newDuo, targetValue: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                  Unit
                </label>
                <Input
                  placeholder="ml / min"
                  value={newDuo.unit}
                  onChange={(e) => setNewDuo({ ...newDuo, unit: e.target.value })}
                />
              </div>
            </div>
          )}

          {newDuo.trackingType === "TIME" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                  Target Time
                </label>
                <Input
                  type="time"
                  value={newDuo.targetTime}
                  onChange={(e) => setNewDuo({ ...newDuo, targetTime: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                  Rule
                </label>
                <Select
                  value={newDuo.timeComparison}
                  onChange={(e) =>
                    setNewDuo({
                      ...newDuo,
                      timeComparison: e.target.value as "BEFORE" | "AFTER",
                    })
                  }
                >
                  <option value="BEFORE">Before target</option>
                  <option value="AFTER">After target</option>
                </Select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Frequency
              </label>
              <Select
                value={newDuo.frequency}
                onChange={(e) =>
                  setNewDuo({ ...newDuo, frequency: e.target.value as "DAILY" | "WEEKLY" })
                }
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Daily Deadline
              </label>
              <Input
                type="time"
                value={newDuo.dailyDeadline}
                onChange={(e) => setNewDuo({ ...newDuo, dailyDeadline: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Send Duo Invitation</Button>
          </div>
        </form>
      </Modal>

      {/* Duo Detail Modal: Shared Calendar, Reactions, Messages, Pause/End */}
      <Modal
        open={Boolean(selectedDuo)}
        onClose={() => setSelectedDuo(null)}
        title={selectedDuo?.title || "Duo Challenge"}
        subtitle={`Partner: ${selectedDuo?.partner?.displayName || ""} • Current Streak: ${selectedDuo?.streak.currentStreak || 0} days`}
        maxWidth="max-w-2xl"
      >
        {selectedDuo && (
          <div className="space-y-5">
            {/* Shared Calendar */}
            <div>
              <div className="text-xs font-bold text-[var(--hq-muted)] mb-2">
                Shared Completion Calendar
              </div>
              {selectedDuo.sharedCalendar.length === 0 ? (
                <p className="text-xs text-[var(--hq-muted)]">No completions logged yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedDuo.sharedCalendar.slice(0, 28).map((d) => (
                    <div
                      key={d.date}
                      title={`${d.date}: You=${d.me ? "Done" : "Miss"}, Partner=${d.partner ? "Done" : "Miss"}`}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                        d.both
                          ? "bg-[#65B98A]/20 text-[#3B9463] dark:text-[#7CD3A2]"
                          : "bg-[#F2A65A]/20 text-[#C47425]"
                      }`}
                    >
                      {d.date.slice(5)} {d.both ? "✓✓" : d.me ? "You" : "Partner"}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Reactions */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[var(--hq-muted)]">Quick Reactions:</span>
              {["🔥 Let's go!", "💪 Proud of us!", "⚡ You got this!", "🏆 Unstoppable!"].map(
                (r) => (
                  <Button
                    key={r}
                    size="sm"
                    variant="secondary"
                    onClick={() => sendDuoMessage(selectedDuo.id, "REACTION", r)}
                  >
                    {r}
                  </Button>
                )
              )}
            </div>

            {/* Messages Feed */}
            <div className="space-y-2 max-h-52 overflow-y-auto hq-scrollbar border border-[var(--hq-border)] rounded-xl p-3">
              {selectedDuo.messages.length === 0 ? (
                <p className="text-xs text-[var(--hq-muted)] text-center py-4">
                  Send a motivational message or reaction to your partner!
                </p>
              ) : (
                selectedDuo.messages.map((m) => (
                  <div key={m.id} className="text-xs">
                    <span className="font-bold text-[var(--hq-primary)]">
                      {m.sender.profile?.displayName || m.sender.username}:{" "}
                    </span>
                    <span>{m.content}</span>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendDuoMessage(selectedDuo.id, "MESSAGE", chatText);
              }}
              className="flex gap-2"
            >
              <Input
                placeholder="Write a motivational message..."
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
              />
              <Button type="submit" size="md">
                <Send className="w-4 h-4" />
              </Button>
            </form>

            <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-[var(--hq-border)]">
              <div className="flex gap-2">
                {selectedDuo.status === "ACTIVE" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => updateDuoStatus(selectedDuo.id, "PAUSED")}
                  >
                    <Pause className="w-3.5 h-3.5" /> Pause Challenge
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => updateDuoStatus(selectedDuo.id, "ACTIVE")}
                  >
                    <Play className="w-3.5 h-3.5" /> Resume
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    void updateDuoStatus(selectedDuo.id, "ENDED");
                    setSelectedDuo(null);
                  }}
                >
                  End Challenge
                </Button>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setSelectedDuo(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
