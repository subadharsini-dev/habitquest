export async function requestBrowserNotificationPermission(): Promise<NotificationPermission> {
  if (!("Notification" in window)) return "denied";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  return Notification.requestPermission();
}

export function showLocalNotification(title: string, body: string): void {
  if (!("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(title, {
      body,
      icon: "/icons/icon.svg",
      badge: "/icons/icon.svg",
    });
  } catch {
    // Ignore if blocked in background context
  }
}

export interface ReminderHabit {
  id: string;
  name: string;
  reminderTime?: string | null;
  completedToday?: boolean;
}

const firedKeyPrefix = "hq_notif_fired_";

export function checkAndFireReminders(
  habits: ReminderHabit[],
  enabled: boolean
): void {
  if (!enabled || !("Notification" in window) || Notification.permission !== "granted") {
    return;
  }
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const currentHHMM = `${hh}:${mm}`;
  const todayStr = now.toISOString().slice(0, 10);

  for (const h of habits) {
    if (!h.reminderTime || h.completedToday) continue;
    if (h.reminderTime === currentHHMM) {
      const key = `${firedKeyPrefix}${h.id}_${todayStr}_${currentHHMM}`;
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, "1");
        showLocalNotification(
          `HabitQuest Reminder: ${h.name}`,
          "Time to complete your habit and protect your streak!"
        );
      }
    }
  }
}
