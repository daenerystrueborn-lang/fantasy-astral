/**
 * Pokémon battle / hunt / tower API client.
 *
 * Endpoints (on the bot API, reached through /bot-proxy):
 *   GET  /pokemon/battle        current battle state
 *   POST /pokemon/battle/act    choose a move / switch / run
 *   POST /pokemon/battle/forfeit
 *   POST /pokemon/hunt          start a wild encounter
 *   GET  /pokemon/tower         tower progress
 *   POST /pokemon/tower/challenge
 *   GET  /pokemon/party         party (needed to seed a battle)
 *   GET  /pokemon/mons/:id/moves, GET /pokemon/mons/:id
 *
 * The server shapes are not documented in this repo, so every response goes
 * through a normaliser that tolerates the likely variations (`ok`, nested
 * `battle`/`state` keys, numeric or named stats). Anything unrecognised throws
 * a readable error instead of producing a broken battle screen.
 */

import { apiRequest } from './botHttp';
import type { PokeType } from '../engine/pokemon/types';
import type { MoveData, StatBlock, BattleMon } from '../engine/pokemon/battleMath';
import { createBattleMon } from '../engine/pokemon/battleMath';

export type BattleActionKind = 'move' | 'switch' | 'run';

export interface WildOpponent {
  dexId: number;
  name: string;
  level: number;
  types: PokeType[];
  stats: StatBlock;
  currentHp?: number;
  shiny?: boolean;
  gender?: BattleMon['gender'];
  moves: MoveData[];
}

export interface BattleSnapshot {
  /** Which mon is on the field for each side. */
  player: BattleMon;
  foe: BattleMon;
  /** Party members still able to switch in. */
  bench?: Array<{ uid: string; name: string; dexId: number; hpPercent: number }>;
  /** Server-side turn number, if it reports one. */
  turn?: number;
  canRun?: boolean;
  towerFloor?: number;
  raw: unknown;
}

export interface BattleActResult {
  snapshot: BattleSnapshot | null;
  /** Optional server-authored log lines, played after our own events. */
  log: string[];
  outcome?: 'won' | 'lost' | 'caught' | 'ran';
  caught?: { dexId: number; name: string; level: number };
  rewards?: { coins?: number; exp?: number; items?: string[] };
  /** Set when the request never reached the server (offline / network down). */
  offline?: boolean;
}

/** Stat keys the API might use, mapped onto our canonical names. */
const STAT_ALIASES: Record<keyof StatBlock, string[]> = {
  hp: ['hp', 'health', 'maxHp', 'max_hp'],
  atk: ['atk', 'attack', 'Attack'],
  def: ['def', 'defense', 'Defense'],
  spa: ['spa', 'spAtk', 'specialAttack', 'special_attack', 'spatk'],
  spd: ['spd', 'spDef', 'specialDefense', 'special_defense', 'spdef'],
  spe: ['spe', 'speed', 'Speed'],
};

const TYPE_NAMES = new Set<string>([
  'normal',
  'fire',
  'water',
  'electric',
  'grass',
  'ice',
  'fighting',
  'poison',
  'ground',
  'flying',
  'psychic',
  'bug',
  'rock',
  'ghost',
  'dragon',
  'dark',
  'steel',
  'fairy',
]);

function isRecord(v: unknown): v is Record<string, any> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback: number): number {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

/** Normalise the many possible type spellings onto our 18-type union. */
export function normaliseTypes(raw: unknown): PokeType[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,/|]/)
      : [];
  const out: PokeType[] = [];
  for (const entry of list) {
    const name =
      typeof entry === 'string'
        ? entry
        : isRecord(entry) && typeof entry.name === 'string'
          ? entry.name
          : isRecord(entry) && typeof entry.type === 'string'
            ? entry.type
            : '';
    const clean = name.trim().toLowerCase();
    const mapped = clean === 'electr' || clean === 'elec' ? 'electric' : clean;
    if (TYPE_NAMES.has(mapped) && !out.includes(mapped as PokeType)) {
      out.push(mapped as PokeType);
    }
  }
  return out.length > 0 ? out : ['normal'];
}

/** Pull a stat block out of whatever shape the server used. */
export function normaliseStats(raw: unknown, level: number): StatBlock {
  const source = isRecord(raw) ? raw : {};
  const pick = (key: keyof StatBlock): number | undefined => {
    for (const alias of STAT_ALIASES[key]) {
      if (source[alias] !== undefined) return num(source[alias], NaN);
    }
    return undefined;
  };

  const levelSafe = Math.max(1, Math.min(100, Math.floor(level)));
  // Approximate the mainline curve when the server omits a stat entirely.
  const derived = (base: number) => Math.floor(((2 * base + 31) * levelSafe) / 100) + 5;
  const derivedHp = (base: number) => Math.floor(((2 * base + 31) * levelSafe) / 100) + levelSafe + 10;

  const hp = pick('hp');
  return {
    hp: Number.isFinite(hp as number) ? (hp as number) : derivedHp(60),
    atk: pick('atk') ?? derived(60),
    def: pick('def') ?? derived(60),
    spa: pick('spa') ?? derived(60),
    spd: pick('spd') ?? derived(60),
    spe: pick('spe') ?? derived(60),
  };
}

/**
 * Normalise a move. Accepts either a full object or the bare name the server
 * sometimes returns, in which case a generic Normal-type move is synthesised so
 * the battle can still run.
 */
export function normaliseMove(raw: unknown, index: number): MoveData {
  if (typeof raw === 'string') {
    return {
      id: `move-${index}-${raw.toLowerCase().replace(/\s+/g, '-')}`,
      name: raw,
      type: 'normal',
      category: 'physical',
      power: 40,
      accuracy: 100,
      pp: 20,
      description: 'A basic attack.',
    };
  }
  const o = isRecord(raw) ? raw : {};
  const name = typeof o.name === 'string' ? o.name : typeof o.id === 'string' ? o.id : `Move ${index + 1}`;
  const categoryRaw = String(o.category ?? o.damageClass ?? '').toLowerCase();
  const category: MoveData['category'] =
    categoryRaw.includes('status') || categoryRaw === 'status'
      ? 'status'
      : categoryRaw.includes('special')
        ? 'special'
        : categoryRaw.includes('phys')
          ? 'physical'
          : num(o.power, 0) > 0
            ? 'physical'
            : 'status';

  return {
    id: typeof o.id === 'string' ? o.id : `move-${index}-${name.toLowerCase().replace(/\s+/g, '-')}`,
    name,
    type: normaliseTypes([o.type ?? o.moveType ?? 'normal'])[0],
    category,
    power: num(o.power ?? o.basePower, category === 'status' ? 0 : 40),
    accuracy: num(o.accuracy, 100),
    pp: num(o.pp ?? o.maxPp, 20),
    maxPp: num(o.maxPp ?? o.pp, 20),
    priority: num(o.priority, 0),
    status: (o.status ?? o.inflicts) as MoveData['status'],
    statusChance: num(o.statusChance ?? o.effectChance, o.status ? 100 : 0),
    boosts: isRecord(o.boosts) ? (o.boosts as MoveData['boosts']) : undefined,
    selfBoost: Boolean(o.selfBoost ?? o.target === 'self'),
    drain: typeof o.drain === 'number' ? o.drain : undefined,
    recoil: typeof o.recoil === 'number' ? o.recoil : undefined,
    description: typeof o.description === 'string' ? o.description : undefined,
  };
}

export function normaliseMoves(raw: unknown): MoveData[] {
  const list =
    Array.isArray(raw)
      ? raw
      : isRecord(raw) && Array.isArray(raw.moves)
        ? raw.moves
        : isRecord(raw) && Array.isArray(raw.data)
          ? raw.data
          : [];
  const moves = list.slice(0, 4).map((m, i) => normaliseMove(m, i));
  // A battle is unplayable without at least one move.
  if (moves.length === 0) moves.push(normaliseMove('Struggle', 0));
  return moves;
}

/** Turn one server-side or party mon record into a fresh BattleMon. */
export function normaliseBattleMon(
  raw: unknown,
  side: 'player' | 'foe',
  fallbackUid: string
): BattleMon | null {
  if (!isRecord(raw)) return null;
  const name =
    (typeof raw.nickname === 'string' && raw.nickname) ||
    (typeof raw.name === 'string' && raw.name) ||
    (typeof raw.species === 'string' && raw.species) ||
    '';
  const dexId = num(raw.dexId ?? raw.dex ?? raw.speciesId ?? raw.pokedexId, 0);
  if (!name && !dexId) return null;

  const level = num(raw.level, 50);
  const stats = normaliseStats(raw.stats ?? raw.stat ?? raw, level);
  const currentHp = num(
    raw.currentHp ?? raw.hp ?? raw.current_hp,
    stats.hp
  );

  return createBattleMon({
    uid: String(raw.uid ?? raw.id ?? raw.instanceId ?? fallbackUid),
    dexId: dexId || 0,
    name: name || `#${dexId}`,
    nickname: typeof raw.nickname === 'string' ? raw.nickname : undefined,
    level,
    types: normaliseTypes(raw.types ?? raw.type ?? raw.typeNames),
    stats,
    moves: normaliseMoves(raw.moves ?? raw.attacks),
    currentHp,
    status: (raw.status as BattleMon['status']) ?? 'none',
    shiny: Boolean(raw.shiny ?? raw.isShiny),
    gender: raw.gender === 'male' || raw.gender === 'female' ? raw.gender : undefined,
  });
}

function unwrap(data: unknown): Record<string, any> {
  const root = isRecord(data) ? data : {};
  // The API sometimes nests the payload one level down.
  for (const key of ['battle', 'state', 'data', 'result']) {
    if (isRecord(root[key])) return { ...root, ...root[key] };
  }
  return root;
}

/**
 * Read a battle snapshot out of any of the plausible response shapes:
 * `{ player, foe }`, `{ battle: { player, opponent } }`, `{ active, wild }`...
 */
export function normaliseSnapshot(data: unknown): BattleSnapshot | null {
  const root = unwrap(data);

  const playerRaw =
    root.player ?? root.me ?? root.active ?? root.pokemon ?? root.attacker;
  const foeRaw =
    root.foe ?? root.opponent ?? root.enemy ?? root.wild ?? root.defender;

  const player = normaliseBattleMon(playerRaw, 'player', 'player-active');
  const foe = normaliseBattleMon(foeRaw, 'foe', 'foe-active');
  if (!player || !foe) return null;

  const benchRaw = root.bench ?? root.party ?? root.team;
  const bench = Array.isArray(benchRaw)
    ? benchRaw
        .filter((m) => isRecord(m) && !m.active && !m.fainted)
        .map((m) => {
          const o = m as Record<string, any>;
          const stats = normaliseStats(o.stats ?? o, num(o.level, 50));
          const hp = num(o.currentHp ?? o.hp, stats.hp);
          return {
            uid: String(o.uid ?? o.id ?? o.instanceId ?? ''),
            name: String(o.nickname ?? o.name ?? 'Mon'),
            dexId: num(o.dexId ?? o.dex, 0),
            hpPercent: stats.hp > 0 ? Math.max(0, Math.min(100, (hp / stats.hp) * 100)) : 0,
          };
        })
        .filter((b) => b.uid)
    : undefined;

  return {
    player,
    foe,
    bench,
    turn: num(root.turn ?? root.turnNumber, 0) || undefined,
    canRun: root.canRun === undefined ? true : Boolean(root.canRun),
    towerFloor: num(root.floor ?? root.towerFloor, 0) || undefined,
    raw: data,
  };
}

function apiErrorMessage(err: unknown, fallback: string): Error {
  if (err instanceof Error) return err;
  return new Error(fallback);
}

async function request<T>(
  baseUrl: string,
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  return apiRequest<T>(baseUrl, path, {
    method: options.method ?? 'GET',
    body: options.body,
    cacheTtlMs: 0,
    timeoutMs: 20_000,
  });
}

/* ────────────────────────────── battle ────────────────────────────── */

export async function fetchBattleState(baseUrl: string): Promise<BattleSnapshot | null> {
  try {
    const data = await request<unknown>(baseUrl, '/pokemon/battle');
    return normaliseSnapshot(data);
  } catch (err) {
    // A 404 simply means "no battle in progress".
    const status = (err as { status?: number }).status;
    if (status === 404) return null;
    throw apiErrorMessage(err, 'Could not load the battle.');
  }
}

export async function submitBattleMove(
  baseUrl: string,
  moveId: string
): Promise<BattleActResult> {
  return submitBattleAction(baseUrl, { action: 'move', moveId });
}

export async function submitBattleAction(
  baseUrl: string,
  payload: {
    action: BattleActionKind;
    moveId?: string;
    /** Party uid when switching. */
    targetUid?: string;
    /** Ask to catch instead of fight. */
    ball?: string;
  }
): Promise<BattleActResult> {
  const data = await request<unknown>(baseUrl, '/pokemon/battle/act', {
    method: 'POST',
    body: {
      action: payload.action,
      ...(payload.moveId ? { moveId: payload.moveId, move: payload.moveId } : {}),
      ...(payload.targetUid ? { targetUid: payload.targetUid, switchTo: payload.targetUid } : {}),
      ...(payload.ball ? { ball: payload.ball } : {}),
    },
  });
  return normaliseActResult(data);
}

export async function forfeitBattle(baseUrl: string): Promise<void> {
  await request(baseUrl, '/pokemon/battle/forfeit', { method: 'POST', body: {} });
}

/**
 * Attempt to catch the current wild mon. The API has no dedicated catch route,
 * so this rides on the action endpoint with `action: 'catch'`, which is the
 * convention the bot uses. Failure is non-fatal: the caller keeps battling.
 */
export async function attemptCatch(
  baseUrl: string,
  ball = 'pokeball'
): Promise<BattleActResult> {
  try {
    const data = await request<unknown>(baseUrl, '/pokemon/battle/act', {
      method: 'POST',
      body: { action: 'catch', ball },
    });
    return normaliseActResult(data);
  } catch (err) {
    return {
      snapshot: null,
      log: [apiErrorMessage(err, 'Could not throw a ball.').message],
      // An HTTP status means the server answered (and refused); only a
      // transport-level failure counts as offline.
      offline: !(err as { status?: number }).status,
    };
  }
}

export function normaliseActResult(data: unknown): BattleActResult {
  const root = unwrap(data);
  const log = Array.isArray(root.log)
    ? root.log.filter((l): l is string => typeof l === 'string')
    : typeof root.message === 'string'
      ? [root.message]
      : [];

  const outcomeRaw = String(root.outcome ?? root.result ?? '').toLowerCase();
  // Check 'lost' before 'won' is unnecessary, but 'won' and 'win' are both
  // common spellings, so match on the stem rather than one exact word.
  const outcome: BattleActResult['outcome'] =
    /\bwon\b|\bwin\b|victor/.test(outcomeRaw)
      ? 'won'
      : /\blos[ts]?\b|faint|defeat/.test(outcomeRaw)
        ? 'lost'
        : /catch|caught|captur/.test(outcomeRaw)
          ? 'caught'
          : /\bran\b|\bfled\b|escape/.test(outcomeRaw)
            ? 'ran'
            : root.caught
              ? 'caught'
              : undefined;

  const caughtRaw = root.caught ?? root.captured;
  const caught = isRecord(caughtRaw)
    ? {
        dexId: num(caughtRaw.dexId ?? caughtRaw.dex, 0),
        name: String(caughtRaw.name ?? caughtRaw.species ?? 'Pokémon'),
        level: num(caughtRaw.level, 1),
      }
    : undefined;

  const rewardsRaw = isRecord(root.rewards) ? root.rewards : {};
  return {
    snapshot: normaliseSnapshot(root),
    log,
    outcome,
    caught,
    rewards:
      Object.keys(rewardsRaw).length > 0
        ? {
            coins: num(rewardsRaw.coins ?? rewardsRaw.currency, 0) || undefined,
            exp: num(rewardsRaw.exp ?? rewardsRaw.xp, 0) || undefined,
            items: Array.isArray(rewardsRaw.items)
              ? rewardsRaw.items.filter((i: unknown): i is string => typeof i === 'string')
              : undefined,
          }
        : undefined,
  };
}

/* ─────────────────────────────── hunt ─────────────────────────────── */

export async function startHunt(baseUrl: string): Promise<BattleSnapshot | null> {
  const data = await request<unknown>(baseUrl, '/pokemon/hunt', {
    method: 'POST',
    body: {},
  });
  const snapshot = normaliseSnapshot(data);
  if (snapshot) return snapshot;

  // Some deployments start the hunt and return no payload; re-read the battle.
  return fetchBattleState(baseUrl);
}

/* ─────────────────────────────── tower ────────────────────────────── */

export interface TowerState {
  floor: number;
  bestFloor: number;
  canChallenge: boolean;
  log: string[];
}

export function normaliseTowerState(data: unknown): TowerState {
  const root = unwrap(data);
  return {
    floor: num(root.floor ?? root.currentFloor, 0),
    bestFloor: num(root.bestFloor ?? root.record ?? root.best, 0),
    canChallenge: root.canChallenge === undefined ? true : Boolean(root.canChallenge),
    log: Array.isArray(root.log) ? root.log.filter((l): l is string => typeof l === 'string') : [],
  };
}

export async function fetchTowerState(baseUrl: string): Promise<TowerState> {
  const data = await request<unknown>(baseUrl, '/pokemon/tower');
  return normaliseTowerState(data);
}

export async function challengeTower(baseUrl: string): Promise<BattleSnapshot | null> {
  const data = await request<unknown>(baseUrl, '/pokemon/tower/challenge', {
    method: 'POST',
    body: {},
  });
  return normaliseSnapshot(data) ?? fetchBattleState(baseUrl);
}
