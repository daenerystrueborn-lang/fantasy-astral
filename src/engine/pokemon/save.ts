/**
 * Save file + play-time bookkeeping.
 *
 * The game shell needs a "Continue" card that shows trainer name, playtime,
 * badges, Pokédex count and last location. Badges and location are new
 * concepts, so they live here alongside the playtime accumulator. Everything is
 * plain data with forgiving parsers, because a corrupt save must never stop the
 * game from booting.
 */

export interface PokeSaveSummary {
  trainerName: string;
  /** Total play time in seconds. */
  playtimeSeconds: number;
  badges: number;
  dexSeen: number;
  dexCaught: number;
  lastLocation: string;
  level: number;
  /** Epoch ms of the last time this save was written. */
  updatedAtMs: number;
}

export const BADGE_COUNT = 8;

export const DEFAULT_SAVE_SUMMARY: PokeSaveSummary = {
  trainerName: '',
  playtimeSeconds: 0,
  badges: 0,
  dexSeen: 0,
  dexCaught: 0,
  lastLocation: 'Astral Town',
  level: 1,
  updatedAtMs: 0,
};

/** Human-readable play time: "0m", "3h 12m", "41h 5m". */
export function formatPlaytime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${safe}s`;
}

/** "2m ago", "3h ago", "4d ago" — used on the save card. */
export function formatSaveAge(updatedAtMs: number, now = Date.now()): string {
  if (!Number.isFinite(updatedAtMs) || updatedAtMs <= 0) return 'never';
  const diff = Math.max(0, now - updatedAtMs);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function finiteInt(value: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function cleanString(value: unknown, fallback: string, maxLength = 48): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed || fallback;
}

/** Parse a stored save blob, tolerating missing and malformed fields. */
export function parseSaveSummary(raw: string | null): PokeSaveSummary | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const o = parsed as Record<string, unknown>;

  // A save only counts as "existing" if it has some identity.
  const trainerName = cleanString(o.trainerName, '', 24);
  const hasProgress =
    Boolean(trainerName) ||
    finiteInt(o.playtimeSeconds, 0) > 0 ||
    finiteInt(o.dexCaught, 0) > 0 ||
    finiteInt(o.badges, 0) > 0;
  if (!hasProgress) return null;

  return {
    trainerName: trainerName || 'Trainer',
    playtimeSeconds: finiteInt(o.playtimeSeconds, 0),
    badges: finiteInt(o.badges, 0, 0, BADGE_COUNT),
    dexSeen: finiteInt(o.dexSeen, 0),
    dexCaught: finiteInt(o.dexCaught, 0),
    lastLocation: cleanString(o.lastLocation, DEFAULT_SAVE_SUMMARY.lastLocation, 40),
    level: finiteInt(o.level, 1, 1, 100),
    updatedAtMs: finiteInt(o.updatedAtMs, 0),
  };
}

export function serializeSaveSummary(save: PokeSaveSummary): string {
  return JSON.stringify(save);
}

/** Advance play time by a wall-clock delta, capped so a sleeping tab can't inflate it. */
export function addPlaytime(
  save: PokeSaveSummary,
  deltaMs: number,
  maxDeltaMs = 120_000
): PokeSaveSummary {
  const safeDelta = Math.max(0, Math.min(Math.floor(deltaMs) || 0, maxDeltaMs));
  if (safeDelta === 0) return save;
  return {
    ...save,
    playtimeSeconds: save.playtimeSeconds + Math.floor(safeDelta / 1000),
  };
}

/** Merge live game state into the save before writing it. */
export function withProgress(
  save: PokeSaveSummary,
  patch: Partial<Omit<PokeSaveSummary, 'updatedAtMs'>>,
  now = Date.now()
): PokeSaveSummary {
  return {
    ...save,
    ...patch,
    trainerName: cleanString(patch.trainerName ?? save.trainerName, save.trainerName || 'Trainer', 24),
    badges: finiteInt(patch.badges ?? save.badges, save.badges, 0, BADGE_COUNT),
    playtimeSeconds: finiteInt(patch.playtimeSeconds ?? save.playtimeSeconds, save.playtimeSeconds),
    updatedAtMs: now,
  };
}

/** Fresh save for "New Game". */
export function createNewSave(trainerName: string, now = Date.now()): PokeSaveSummary {
  return {
    ...DEFAULT_SAVE_SUMMARY,
    trainerName: cleanString(trainerName, 'Trainer', 24),
    updatedAtMs: now,
  };
}

/* ───────────────────────────── badges ───────────────────────────── */

export interface GymBadge {
  id: string;
  name: string;
  leader: string;
  type: string;
  /** Minimum badge index required to challenge (0 = first gym). */
  order: number;
}

/** The eight milestones that gate progression, mirroring the Sinnoh league. */
export const GYM_BADGES: GymBadge[] = [
  { id: 'coal', name: 'Coal Badge', leader: 'Roark', type: 'rock', order: 0 },
  { id: 'forest', name: 'Forest Badge', leader: 'Gardenia', type: 'grass', order: 1 },
  { id: 'cobble', name: 'Cobble Badge', leader: 'Maylene', type: 'fighting', order: 2 },
  { id: 'fen', name: 'Fen Badge', leader: 'Crasher Wake', type: 'water', order: 3 },
  { id: 'relic', name: 'Relic Badge', leader: 'Fantina', type: 'ghost', order: 4 },
  { id: 'mine', name: 'Mine Badge', leader: 'Byron', type: 'steel', order: 5 },
  { id: 'icicle', name: 'Icicle Badge', leader: 'Candice', type: 'ice', order: 6 },
  { id: 'beacon', name: 'Beacon Badge', leader: 'Volkner', type: 'electric', order: 7 },
];

export function earnedBadges(badges: number): GymBadge[] {
  return GYM_BADGES.slice(0, Math.max(0, Math.min(GYM_BADGES.length, badges)));
}

/** Which gym can be challenged next, or null once the league is cleared. */
export function nextGym(badges: number): GymBadge | null {
  if (badges >= GYM_BADGES.length) return null;
  return GYM_BADGES[Math.max(0, Math.min(GYM_BADGES.length - 1, badges))];
}
