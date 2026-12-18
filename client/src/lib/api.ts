import {
  cacheApiResponse,
  enqueueOfflineAction,
  getCachedApiResponse,
  getOfflineQueue,
  removeOfflineAction,
} from "./offlineDb";

const TOKEN_KEY = "habitquest_token";

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { cacheKey?: string; offlineLabel?: string } = {}
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const method = (options.method || "GET").toUpperCase();

  try {
    const res = await fetch(`/api${path}`, {
      ...options,
      headers,
    });

    const text = await res.text();
    const json = text ? JSON.parse(text) : {};

    if (!res.ok) {
      throw new ApiError(json.error || `Request failed (${res.status})`, res.status);
    }

    if (method === "GET" && options.cacheKey) {
      await cacheApiResponse(options.cacheKey, json);
    }
    return json as T;
  } catch (err) {
    // Offline fallback for GET requests: serve cached snapshot
    if (err instanceof ApiError) throw err;

    if (method === "GET" && options.cacheKey) {
      const cached = await getCachedApiResponse<T>(options.cacheKey);
      if (cached) return cached;
    }

    // Offline fallback for habit/duo completion POSTs: queue safely with idempotent clientSyncId
    if (
      method === "POST" &&
      options.offlineLabel &&
      (path.includes("/entries") || path.includes("/complete")) &&
      options.body
    ) {
      const parsedBody = JSON.parse(String(options.body));
      const clientSyncId = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await enqueueOfflineAction({
        id: clientSyncId,
        endpoint: `/api${path}`,
        method: "POST",
        body: { ...parsedBody, clientSyncId },
        createdAt: new Date().toISOString(),
        label: options.offlineLabel,
      });
      return { queuedOffline: true, clientSyncId } as unknown as T;
    }

    throw new ApiError(
      navigator.onLine
        ? "Could not reach HabitQuest server."
        : "You are offline and no cached copy is available.",
      0
    );
  }
}

export async function flushOfflineSyncQueue(): Promise<{
  synced: number;
  conflicts: number;
  remaining: number;
}> {
  if (!navigator.onLine) {
    const q = await getOfflineQueue();
    return { synced: 0, conflicts: 0, remaining: q.length };
  }

  const token = getAuthToken();
  if (!token) return { synced: 0, conflicts: 0, remaining: 0 };

  const queue = await getOfflineQueue();
  let synced = 0;
  let conflicts = 0;

  for (const item of queue) {
    try {
      const res = await fetch(item.endpoint, {
        method: item.method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(item.body),
      });

      if (res.ok) {
        await removeOfflineAction(item.id);
        synced++;
      } else if (res.status === 409 || res.status === 400 || res.status === 404) {
        // Safe conflict handling: duplicate or stale offline action is cleanly discarded
        await removeOfflineAction(item.id);
        conflicts++;
      }
    } catch {
      break; // Network dropped mid-sync
    }
  }

  const remaining = (await getOfflineQueue()).length;
  return { synced, conflicts, remaining };
}
