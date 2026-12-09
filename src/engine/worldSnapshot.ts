/**
 * Last-known world data, kept in localStorage so a cold start (e.g. after the app was swiped
 * away) paints real content immediately and revalidates in the background, instead of sitting
 * on a loader until the server answers.
 */
export const WORLD_SNAPSHOT_KEY = 'astral_world_snapshot_v1';
export const WORLD_SNAPSHOT_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7;
const WORLD_SNAPSHOT_MAX_BYTES = 1_500_000;

export const WORLD_SNAPSHOT_FIELDS = [
  'meta',
  'season',
  'seasonRoster',
  'characters',
  'shopItems',
  'leaderboard',
  'premiumPlans',
  'gemPackages',
  'pokemonRegions',
  'pokemonStarters',
  'guilds',
] as const;

export type WorldSnapshotField = (typeof WORLD_SNAPSHOT_FIELDS)[number];
export type WorldSnapshot = Partial<Record<WorldSnapshotField, unknown>>;

type SnapshotStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): SnapshotStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function pickWorldSnapshot(source: Record<string, unknown>): WorldSnapshot {
  const out: WorldSnapshot = {};
  for (const key of WORLD_SNAPSHOT_FIELDS) {
    const value = source[key];
    if (value !== undefined && value !== null) out[key] = value;
  }
  return out;
}

export function serializeWorldSnapshot(snapshot: WorldSnapshot, now = Date.now()): string | null {
  const picked = pickWorldSnapshot(snapshot as Record<string, unknown>);
  if (Object.keys(picked).length === 0) return null;
  const json = JSON.stringify({ savedAt: now, data: picked });
  return json.length > WORLD_SNAPSHOT_MAX_BYTES ? null : json;
}

export function parseWorldSnapshot(raw: string | null, now = Date.now()): WorldSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { savedAt?: unknown; data?: unknown };
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.savedAt !== 'number' || now - parsed.savedAt > WORLD_SNAPSHOT_MAX_AGE_MS) {
      return null;
    }
    if (!parsed.data || typeof parsed.data !== 'object') return null;
    const picked = pickWorldSnapshot(parsed.data as Record<string, unknown>);
    return Object.keys(picked).length > 0 ? picked : null;
  } catch {
    return null;
  }
}

export function loadWorldSnapshot(storage: SnapshotStorage | null = defaultStorage()): WorldSnapshot | null {
  if (!storage) return null;
  try {
    return parseWorldSnapshot(storage.getItem(WORLD_SNAPSHOT_KEY));
  } catch {
    return null;
  }
}

export function saveWorldSnapshot(
  snapshot: WorldSnapshot,
  storage: SnapshotStorage | null = defaultStorage()
): void {
  if (!storage) return;
  // Merge so a partially failed refresh never erases fields that were cached earlier.
  const merged = { ...(loadWorldSnapshot(storage) ?? {}), ...pickWorldSnapshot(snapshot as Record<string, unknown>) };
  const json = serializeWorldSnapshot(merged);
  if (!json) return;
  try {
    storage.setItem(WORLD_SNAPSHOT_KEY, json);
  } catch {
    // quota exceeded or blocked: skip silently, the app still works without the cache
  }
}

export function clearWorldSnapshot(storage: SnapshotStorage | null = defaultStorage()): void {
  try {
    storage?.removeItem(WORLD_SNAPSHOT_KEY);
  } catch {
    // ignore
  }
}

/**
 * Returns `prev` when `next` is structurally identical, so React skips a re-render and the
 * screen does not flicker on a background refresh that changed nothing.
 */
export function keepIfEqual<T>(prev: T, next: T): T {
  if (prev === next) return prev;
  try {
    return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
  } catch {
    return next;
  }
}
