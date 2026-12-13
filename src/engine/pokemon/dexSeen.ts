/**
 * Dex "seen" tracking — which species the player has actually encountered
 * (opened in the dex or met in battle). Persisted to localStorage and kept in
 * a module-level cache so any component can mark a species as seen while
 * React subscribers re-render the counts wherever they are displayed.
 */

const STORAGE_KEY = 'astral_pokemon_seen_v1';

let cached: number[] | null = null;
const listeners = new Set<() => void>();

function readFromStorage(): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const ids: number[] = [];
    for (const entry of parsed) {
      const id = typeof entry === 'string' ? Number(entry) : entry;
      if (
        typeof id === 'number' &&
        Number.isInteger(id) &&
        id > 0 &&
        id <= 9999 &&
        !ids.includes(id)
      ) {
        ids.push(id);
      }
    }
    return ids;
  } catch {
    // Missing storage or corrupt JSON — start from empty.
    return [];
  }
}

function persist(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cached ?? []));
  } catch {
    // Storage may be full or blocked; the in-memory list still works.
  }
}

/** Current seen list (loaded once, then kept in sync by markDexSeen). */
export function getSeenDex(): number[] {
  if (!cached) cached = readFromStorage();
  return cached;
}

/** Record a species as seen; notifies subscribers when the list grows. */
export function markDexSeen(dexId: number): void {
  if (!Number.isInteger(dexId) || dexId <= 0 || dexId > 9999) return;
  const list = getSeenDex();
  if (list.includes(dexId)) return;
  cached = [...list, dexId];
  persist();
  for (const listener of listeners) listener();
}

/** Subscribe to changes; returns an unsubscribe function. */
export function subscribeSeenDex(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test seam: drop the cached list without touching storage. */
export function resetSeenDexCacheForTests(): void {
  cached = null;
}
