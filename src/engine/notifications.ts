import type { QuestProgressItem } from './gameRules';
import type { AppRoute } from './navigation';

export type AppNotificationKind =
  | 'dm'
  | 'mention'
  | 'chat'
  | 'guild'
  | 'quest'
  | 'level'
  | 'system';

export interface AppNotification {
  id: string;
  kind: AppNotificationKind;
  title: string;
  body: string;
  createdAtMs: number;
  read: boolean;
  avatarUrl?: string | null;
  route?: AppRoute;
  /** Conversation this alert belongs to ('global' | 'guild' | DM room id). */
  threadKey?: string;
}

/**
 * Unread counts keyed by conversation id.
 * Keys are `global`, `guild`, or a DM room id.
 */
export type UnreadChatMap = Record<string, number>;

export const GLOBAL_CHAT_THREAD_KEY = 'global';
export const GUILD_CHAT_THREAD_KEY = 'guild';

function isUnreadThreadKeyValid(key: unknown): key is string {
  return typeof key === 'string' && key.trim().length > 0 && key.length <= 128;
}

export function loadUnreadChatMapFromStorage(raw: string | null): UnreadChatMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: UnreadChatMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!isUnreadThreadKeyValid(key)) continue;
      const count = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 0;
      if (count > 0) out[key] = Math.min(count, 999);
    }
    return out;
  } catch {
    return {};
  }
}

export function incrementUnreadChat(map: UnreadChatMap, threadKey: string, by = 1): UnreadChatMap {
  if (!isUnreadThreadKeyValid(threadKey) || by <= 0) return map;
  return { ...map, [threadKey]: Math.min((map[threadKey] ?? 0) + by, 999) };
}

export function clearUnreadChat(map: UnreadChatMap, threadKey: string): UnreadChatMap {
  if (!(threadKey in map)) return map;
  const next = { ...map };
  delete next[threadKey];
  return next;
}

export function clearAllUnreadChat(): UnreadChatMap {
  return {};
}

export function totalUnreadChatCount(map: UnreadChatMap): number {
  let total = 0;
  for (const count of Object.values(map)) {
    if (Number.isFinite(count) && count > 0) total += count;
  }
  return total;
}

const VALID_KINDS = new Set<AppNotificationKind>([
  'dm',
  'mention',
  'chat',
  'guild',
  'quest',
  'level',
  'system',
]);

export function loadNotificationsFromStorage(raw: string | null): AppNotification[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: AppNotification[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      const title = typeof obj.title === 'string' ? obj.title.trim() : '';
      const body = typeof obj.body === 'string' ? obj.body.trim() : '';
      const kind =
        typeof obj.kind === 'string' && VALID_KINDS.has(obj.kind as AppNotificationKind)
          ? (obj.kind as AppNotificationKind)
          : 'system';
      if (!id || !title || seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        kind,
        title,
        body,
        createdAtMs:
          typeof obj.createdAtMs === 'number' && Number.isFinite(obj.createdAtMs)
            ? obj.createdAtMs
            : Date.now(),
        read: Boolean(obj.read),
        avatarUrl: typeof obj.avatarUrl === 'string' ? obj.avatarUrl : null,
        route:
          obj.route && typeof obj.route === 'object'
            ? (obj.route as AppRoute)
            : undefined,
        threadKey:
          typeof obj.threadKey === 'string' && obj.threadKey.trim()
            ? obj.threadKey.trim().slice(0, 128)
            : undefined,
      });
    }
    return out.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 40);
  } catch {
    return [];
  }
}

export function pushAppNotification(
  list: readonly AppNotification[],
  incoming: AppNotification,
  maxItems = 40
): AppNotification[] {
  const existingIdx = list.findIndex((n) => n.id === incoming.id);
  let next: AppNotification[];
  if (existingIdx >= 0) {
    next = list.map((item, idx) => (idx === existingIdx ? { ...item, ...incoming } : item));
  } else {
    next = [incoming, ...list];
  }
  return next.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, Math.max(1, maxItems));
}

export function markNotificationRead(
  list: readonly AppNotification[],
  id: string
): AppNotification[] {
  return list.map((item) => (item.id === id && !item.read ? { ...item, read: true } : item));
}

export function markAllNotificationsRead(
  list: readonly AppNotification[]
): AppNotification[] {
  return list.map((item) => (item.read ? item : { ...item, read: true }));
}

export function countUnreadNotifications(list: readonly AppNotification[]): number {
  let count = 0;
  for (const item of list) {
    if (!item.read) count += 1;
  }
  return count;
}

export function syncQuestReadyNotifications(
  list: readonly AppNotification[],
  quests: readonly QuestProgressItem[],
  nowMs = Date.now()
): AppNotification[] {
  const readyIds = new Set(quests.filter((q) => q.ready && !q.claimed).map((q) => q.id));
  const claimedIds = new Set(quests.filter((q) => q.claimed).map((q) => q.id));

  let changed = false;
  let next = list.map((n) => {
    if (n.kind === 'quest' && !n.read) {
      const qId = n.id.replace(/^quest-ready-/, '');
      if (claimedIds.has(qId)) {
        changed = true;
        return { ...n, read: true };
      }
    }
    return n;
  });

  const existingIds = new Set(next.map((n) => n.id));
  for (const q of quests) {
    if (!readyIds.has(q.id)) continue;
    const notifId = `quest-ready-${q.id}`;
    if (!existingIds.has(notifId)) {
      changed = true;
      next = pushAppNotification(next, {
        id: notifId,
        kind: 'quest',
        title: `Quest Ready: ${q.name}`,
        body: `Reward ready to claim (${q.rewardLabel}).`,
        createdAtMs: nowMs,
        read: false,
        route: { tab: 'home' },
      });
    }
  }

  return changed ? next : [...list];
}
