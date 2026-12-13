/**
 * Turn-based battle engine.
 *
 * Deliberately shaped like Pokemon Showdown's singles rules so the numbers feel
 * right to anyone who has played a real Pokemon game:
 *   - the Gen 5+ damage formula with STAB, type effectiveness, crits and rolls
 *   - stat stages from -6 to +6 (2/8 .. 8/2 style multipliers)
 *   - burn/poison/toxic/paralysis/sleep/freeze status with the usual effects
 *   - speed-then-priority turn order with a speed tie coin flip
 *
 * Everything is pure and deterministic when given a seeded RNG, which is what
 * makes the engine testable without a browser or a server.
 */

import {
  effectivenessAgainst,
  type PokeType,
} from './types';

export type StatKey = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';

export interface StatBlock {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

export interface MoveData {
  id: string;
  name: string;
  type: PokeType;
  /** 'physical' | 'special' | 'status' */
  category: 'physical' | 'special' | 'status';
  power: number;
  accuracy: number;
  /** Remaining PP; hits 0 when the move is spent. */
  pp: number;
  /** Original PP total, kept so the UI can show "PP 12/15". */
  maxPp?: number;
  priority?: number;
  /** Secondary status this move can inflict. */
  status?: 'burn' | 'poison' | 'toxic' | 'paralysis' | 'sleep' | 'freeze';
  statusChance?: number;
  /** Stat changes applied to the target (or self when `self` is true). */
  boosts?: Partial<Record<Exclude<StatKey, 'hp'>, number>>;
  selfBoost?: boolean;
  /** Fraction of damage dealt that heals the user (0.5 = half). */
  drain?: number;
  /** Fraction of max HP the user loses on use (recoil). */
  recoil?: number;
  /** Multi-hit move range. */
  multiHit?: [number, number];
  /** Always lands a critical hit. */
  alwaysCrit?: boolean;
  /** Flags used only for flavour/animations. */
  animation?:
    | 'slash'
    | 'punch'
    | 'beam'
    | 'burst'
    | 'wave'
    | 'spark'
    | 'rock'
    | 'wind'
    | 'shadow'
    | 'aura'
    | 'dance'
    | 'bite';
  description?: string;
}

export interface BattleMon {
  /** Unique id inside the battle (party slot id from the server). */
  uid: string;
  dexId: number;
  name: string;
  nickname?: string;
  level: number;
  types: PokeType[];
  stats: StatBlock;
  maxHp: number;
  hp: number;
  moves: MoveData[];
  status: 'none' | 'burn' | 'poison' | 'toxic' | 'paralysis' | 'sleep' | 'freeze';
  /** Stat stages, -6..+6. */
  stages: Record<Exclude<StatKey, 'hp'>, number>;
  /** Turns remaining for sleep; 0 when awake. */
  sleepTurns: number;
  /** Consecutive turns poisoned with `toxic`, for the ramping damage. */
  toxicCounter: number;
  fainted: boolean;
  shiny?: boolean;
  gender?: 'male' | 'female' | 'genderless';
}

/**
 * Struggle: what a Pokémon resorts to when every move is out of PP. A normal
 * physical hit that costs the user a quarter of the damage it deals.
 */
export const STRUGGLE_MOVE: MoveData = {
  id: 'struggle',
  name: 'Struggle',
  type: 'normal',
  category: 'physical',
  power: 50,
  accuracy: 100,
  pp: 1,
  maxPp: 1,
  recoil: 0.25,
  animation: 'punch',
  description: 'Used when no PP is left. The user takes recoil damage.',
};

export type BattleSide = 'player' | 'foe';

export interface DamageResult {
  damage: number;
  effectiveness: number;
  critical: boolean;
  missed: boolean;
  immune: boolean;
}

/** Small injectable RNG so battles can be replayed in tests. */
export type Rng = () => number;

export const DEFAULT_RNG: Rng = Math.random;

function clampStage(stage: number): number {
  return Math.max(-6, Math.min(6, stage));
}

/** Gen 3+ stat stage multiplier: 2/2 at 0, 8/2 at +6, 2/8 at -6. */
export function stageMultiplier(stage: number): number {
  const s = clampStage(stage);
  return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
}

export function effectiveStat(mon: BattleMon, stat: Exclude<StatKey, 'hp'>): number {
  const raw = mon.stats[stat];
  let value = raw * stageMultiplier(mon.stages[stat] ?? 0);
  if (stat === 'spe' && mon.status === 'paralysis') value *= 0.5;
  if (stat === 'atk' && mon.status === 'burn') value *= 0.5;
  return Math.max(1, Math.floor(value));
}

/** Simple deterministic d20-style accuracy roll. */
export function rollHit(move: MoveData, rng: Rng): boolean {
  if (move.accuracy >= 100) return true;
  if (move.accuracy <= 0) return false;
  return rng() * 100 < move.accuracy;
}

export function rollCrit(rng: Rng, move?: MoveData): boolean {
  if (move?.alwaysCrit) return true;
  // 1/24 like Gen 7+, matching Showdown's default crit ratio.
  return rng() < 1 / 24;
}

/** Random damage roll from 0.85 to 1.00, as in the mainline games. */
export function rollDamageFactor(rng: Rng): number {
  return 0.85 + rng() * 0.15;
}

/**
 * Gen 5+ damage formula:
 *   floor(floor(floor(2*L/5+2) * Power * A/D) / 50) + 2
 * then multiplied by STAB, type, crit and a random roll.
 */
export function calculateDamage(params: {
  attacker: BattleMon;
  defender: BattleMon;
  move: MoveData;
  rng?: Rng;
  critical?: boolean;
  /** Override the random factor, for deterministic tests. */
  damageFactor?: number;
}): DamageResult {
  const { attacker, defender, move } = params;
  const rng = params.rng ?? DEFAULT_RNG;

  if (move.category === 'status' || move.power <= 0) {
    return { damage: 0, effectiveness: 1, critical: false, missed: false, immune: false };
  }
  if (defender.fainted) {
    return { damage: 0, effectiveness: 1, critical: false, missed: false, immune: false };
  }

  const effectiveness = effectivenessAgainst(move.type, defender.types);
  if (effectiveness === 0) {
    return { damage: 0, effectiveness: 0, critical: false, missed: false, immune: true };
  }

  const critical = params.critical ?? rollCrit(rng, move);
  const attackStat = move.category === 'physical' ? 'atk' : 'spa';
  const defenseStat = move.category === 'physical' ? 'def' : 'spd';

  let atk = effectiveStat(attacker, attackStat);
  let def = effectiveStat(defender, defenseStat);

  // Crits ignore the defender's positive boosts and the attacker's negatives.
  if (critical) {
    atk = attacker.stats[attackStat];
    def = defender.stats[defenseStat];
  }

  const level = Math.max(1, attacker.level);
  const base =
    Math.floor(
      (Math.floor((2 * level) / 5 + 2) * move.power * Math.max(1, atk)) / Math.max(1, def)
    ) / 50 + 2;

  const stab = attacker.types.includes(move.type) ? 1.5 : 1;
  const critMult = critical ? 1.5 : 1;
  const factor = params.damageFactor ?? rollDamageFactor(rng);

  let damage = Math.floor(base * stab * effectiveness * critMult * factor);
  damage = Math.max(1, damage);

  return { damage, effectiveness, critical, missed: false, immune: false };
}

/**
 * Damage a move is expected to deal on average — mid damage roll, no crit.
 * Pure and side-effect free, so the AI can score moves with it.
 */
export function estimateDamage(params: {
  attacker: BattleMon;
  defender: BattleMon;
  move: MoveData;
}): number {
  const { attacker, defender, move } = params;
  if (move.category === 'status' || move.power <= 0) return 0;
  if (defender.fainted) return 0;
  return calculateDamage({
    attacker,
    defender,
    move,
    critical: false,
    damageFactor: 0.925,
  }).damage;
}

/** Who moves first. Priority beats speed; ties are broken by the RNG. */
export function resolveTurnOrder(
  a: { side: BattleSide; mon: BattleMon; move: MoveData },
  b: { side: BattleSide; mon: BattleMon; move: MoveData },
  rng: Rng = DEFAULT_RNG
): Array<{ side: BattleSide; mon: BattleMon; move: MoveData }> {
  const prioA = a.move.priority ?? 0;
  const prioB = b.move.priority ?? 0;
  if (prioA !== prioB) return prioA > prioB ? [a, b] : [b, a];

  const speA = effectiveStat(a.mon, 'spe');
  const speB = effectiveStat(b.mon, 'spe');
  if (speA !== speB) return speA > speB ? [a, b] : [b, a];

  return rng() < 0.5 ? [a, b] : [b, a];
}

export function createBattleMon(params: {
  uid: string;
  dexId: number;
  name: string;
  nickname?: string;
  level: number;
  types: PokeType[];
  stats: StatBlock;
  moves: MoveData[];
  currentHp?: number;
  status?: BattleMon['status'];
  shiny?: boolean;
  gender?: BattleMon['gender'];
}): BattleMon {
  const maxHp = Math.max(1, Math.floor(params.stats.hp));
  const hp = params.currentHp === undefined
    ? maxHp
    : Math.max(0, Math.min(maxHp, Math.floor(params.currentHp)));
  return {
    uid: params.uid,
    dexId: params.dexId,
    name: params.name,
    nickname: params.nickname,
    level: params.level,
    types: params.types,
    stats: { ...params.stats },
    maxHp,
    hp,
    moves: params.moves.map((m) => ({ ...m, maxPp: m.maxPp ?? m.pp })),
    status: params.status ?? 'none',
    stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    sleepTurns: params.status === 'sleep' ? 2 : 0,
    toxicCounter: 0,
    fainted: hp <= 0,
    shiny: params.shiny,
    gender: params.gender,
  };
}

/** HP percentage helper shared by the HP bar and the server sync. */
export function hpPercent(mon: BattleMon): number {
  if (mon.maxHp <= 0) return 0;
  return Math.max(0, Math.min(100, (mon.hp / mon.maxHp) * 100));
}

/** Colour ramp for the HP bar: healthy -> caution -> danger. */
export function hpTone(percent: number): 'good' | 'warn' | 'danger' {
  if (percent <= 20) return 'danger';
  if (percent <= 50) return 'warn';
  return 'good';
}
