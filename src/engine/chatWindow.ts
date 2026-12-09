/** Pure helpers for the chat stream: older-message windowing and the "last read" marker. */

export const CHAT_WINDOW_SIZE = 40;
export const CHAT_WINDOW_STEP = 40;
export const LAST_READ_KEY_PREFIX = 'astral_chat_last_read_v1:';

export function computeWindow<T>(
  items: readonly T[],
  visibleCount: number
): { visible: T[]; hiddenCount: number } {
  const count = Math.max(1, Math.floor(visibleCount));
  if (items.length <= count) return { visible: items.slice(), hiddenCount: 0 };
  return { visible: items.slice(items.length - count), hiddenCount: items.length - count };
}

/** First message newer than `lastReadMs` that was not written by the viewer. */
export function findUnreadAnchorId<T extends { id: string; createdAtMs: number }>(
  items: readonly T[],
  lastReadMs: number,
  isOwn: (item: T) => boolean
): string | null {
  if (!lastReadMs || lastReadMs <= 0) return null;
  for (const item of items) {
    if (item.createdAtMs > lastReadMs && !isOwn(item)) return item.id;
  }
  return null;
}

type ReadStorage = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): ReadStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readLastRead(roomId: string, storage: ReadStorage | null = defaultStorage()): number {
  if (!storage || !roomId) return 0;
  try {
    const n = Number(storage.getItem(LAST_READ_KEY_PREFIX + roomId));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function writeLastRead(
  roomId: string,
  timestampMs: number,
  storage: ReadStorage | null = defaultStorage()
): void {
  if (!storage || !roomId || !Number.isFinite(timestampMs) || timestampMs <= 0) return;
  try {
    if (timestampMs > readLastRead(roomId, storage)) {
      storage.setItem(LAST_READ_KEY_PREFIX + roomId, String(Math.floor(timestampMs)));
    }
  } catch {
    // ignore
  }
}
