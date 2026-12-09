/**
 * Turn execution: the part that takes two BattleMons and a chosen move each,
 * resolves the turn, and returns an ordered list of events for the UI to
 * animate. Keeping it event-based means the battle screen can play the log
 * back with timing instead of the engine knowing anything about React.
 */

import {
  calculateDamage,
  createBattleMon,
  effectiveStat,
  hpPercent,
  resolveTurnOrder,
  rollCrit,
  rollHit,
  type BattleMon,
  type BattleSide,
  type MoveData,
  type Rng,
  DEFAULT_RNG,
} from './battleMath';
import { describeEffectiveness } from './types';

export type BattleEventKind =
  | 'move-use'
  | 'move-miss'
  | 'damage'
  | 'heal'
  | 'critical'
  | 'super-effective'
  | 'not-very-effective'
  | 'immune'
  | 'status-inflict'
  | 'status-damage'
  | 'status-cured'
  | 'stat-boost'
  | 'stat-drop'
  | 'faint'
  | 'recoil'
  | 'drain'
  | 'turn-start'
  | 'battle-end'
  | 'sleeping'
  | 'frozen'
  | 'cant-move';

export interface BattleEvent {
  kind: BattleEventKind;
  /** Which side the event happened to. */
  side: BattleSide;
  message: string;
  /** Damage/heal amount when relevant. */
  amount?: number;
  /** Move that caused it, for picking the animation. */
  move?: MoveData;
  /** Effectiveness multiplier for the floating hint. */
  effectiveness?: number;
  critical?: boolean;
  /** Remaining HP percent after the event, for bar syncing. */
  hpPercent?: number;
  status?: BattleMon['status'];
  stat?: string;
  stages?: number;
}

export interface TurnResult {
  events: BattleEvent[];
  /** The battle is over if this is set. */
  winner?: BattleSide;
  player: BattleMon;
  foe: BattleMon;
}

const STATUS_LABEL: Record<Exclude<BattleMon['status'], 'none'>, string> = {
  burn: 'burned',
  poison: 'poisoned',
  toxic: 'badly poisoned',
  paralysis: 'paralysed',
  sleep: 'asleep',
  freeze: 'frozen',
};

function cloneMon(mon: BattleMon): BattleMon {
  return {
    ...mon,
    stats: { ...mon.stats },
    stages: { ...mon.stages },
    moves: mon.moves.map((m) => ({ ...m })),
  };
}

function displayName(mon: BattleMon, side: BattleSide): string {
  if (side === 'foe') return `Foe ${mon.nickname || mon.name}`;
  return mon.nickname || mon.name;
}

function applyDamage(mon: BattleMon, amount: number): number {
  const dealt = Math.max(0, Math.min(mon.hp, Math.floor(amount)));
  mon.hp -= dealt;
  if (mon.hp <= 0) {
    mon.hp = 0;
    mon.fainted = true;
  }
  return dealt;
}

function healMon(mon: BattleMon, amount: number): number {
  if (mon.fainted) return 0;
  const healed = Math.max(0, Math.min(mon.maxHp - mon.hp, Math.floor(amount)));
  mon.hp += healed;
  return healed;
}

/** Statuses that block the action at the start of the turn. */
function preMoveStatus(
  mon: BattleMon,
  side: BattleSide,
  events: BattleEvent[],
  rng: Rng
): boolean {
  const name = displayName(mon, side);

  if (mon.status === 'sleep') {
    if (mon.sleepTurns > 0) {
      mon.sleepTurns -= 1;
      if (mon.sleepTurns === 0) {
        mon.status = 'none';
        events.push({
          kind: 'status-cured',
          side,
          status: 'sleep',
          message: `${name} woke up!`,
        });
        return false;
      }
      events.push({ kind: 'sleeping', side, message: `${name} is fast asleep.` });
      return true;
    }
    mon.status = 'none';
    events.push({ kind: 'status-cured', side, status: 'sleep', message: `${name} woke up!` });
    return false;
  }

  if (mon.status === 'freeze') {
    // 20% thaw chance each turn, as in the games.
    if (rng() < 0.2) {
      mon.status = 'none';
      events.push({ kind: 'status-cured', side, status: 'freeze', message: `${name} thawed out!` });
      return false;
    }
    events.push({ kind: 'frozen', side, message: `${name} is frozen solid!` });
    return true;
  }

  if (mon.status === 'paralysis' && rng() < 0.25) {
    events.push({
      kind: 'cant-move',
      side,
      message: `${name} is paralysed and can't move!`,
    });
    return true;
  }

  return false;
}

function applyStages(
  target: BattleMon,
  side: BattleSide,
  boosts: Partial<Record<'atk' | 'def' | 'spa' | 'spd' | 'spe', number>>,
  events: BattleEvent[]
): void {
  for (const [stat, delta] of Object.entries(boosts) as Array<
    ['atk' | 'def' | 'spa' | 'spd' | 'spe', number]
  >) {
    const before = target.stages[stat];
    const after = Math.max(-6, Math.min(6, before + delta));
    target.stages[stat] = after;
    const change = after - before;
    if (change === 0) continue;
    const label = stat.toUpperCase();
    events.push({
      kind: change > 0 ? 'stat-boost' : 'stat-drop',
      side,
      stat,
      stages: change,
      message:
        change > 0
          ? `${displayName(target, side)}'s ${label} rose${change > 1 ? ' sharply' : ''}!`
          : `${displayName(target, side)}'s ${label} fell${change < -1 ? ' sharply' : ''}!`,
    });
  }
}

function tryInflictStatus(
  target: BattleMon,
  side: BattleSide,
  move: MoveData,
  events: BattleEvent[],
  rng: Rng
): void {
  if (!move.status) return;
  if (target.fainted || target.status !== 'none') return;
  // Status types the target is immune to by typing.
  if (move.status === 'burn' && target.types.includes('fire')) return;
  if (
    (move.status === 'poison' || move.status === 'toxic') &&
    (target.types.includes('poison') || target.types.includes('steel'))
  ) {
    return;
  }
  if (move.status === 'paralysis' && target.types.includes('electric')) return;
  if (move.status === 'freeze' && target.types.includes('ice')) return;

  const chance = move.statusChance ?? 100;
  if (rng() * 100 >= chance) return;

  target.status = move.status;
  if (move.status === 'sleep') target.sleepTurns = 1 + Math.floor(rng() * 2);
  if (move.status === 'toxic') target.toxicCounter = 0;
  events.push({
    kind: 'status-inflict',
    side,
    status: move.status,
    message: `${displayName(target, side)} was ${STATUS_LABEL[move.status]}!`,
  });
}

/** End-of-turn residual damage from burn / poison / toxic. */
function residualDamage(mon: BattleMon, side: BattleSide, events: BattleEvent[]): void {
  if (mon.fainted || mon.status === 'none') return;
  const name = displayName(mon, side);

  if (mon.status === 'burn' || mon.status === 'poison') {
    const dmg = applyDamage(mon, Math.max(1, Math.floor(mon.maxHp / 8)));
    events.push({
      kind: 'status-damage',
      side,
      amount: dmg,
      status: mon.status,
      hpPercent: hpPercent(mon),
      message: mon.status === 'burn'
        ? `${name} is hurt by its burn!`
        : `${name} is hurt by poison!`,
    });
  } else if (mon.status === 'toxic') {
    mon.toxicCounter = Math.min(15, mon.toxicCounter + 1);
    const dmg = applyDamage(mon, Math.max(1, Math.floor((mon.maxHp * mon.toxicCounter) / 16)));
    events.push({
      kind: 'status-damage',
      side,
      amount: dmg,
      status: 'toxic',
      hpPercent: hpPercent(mon),
      message: `${name} is hurt by poison!`,
    });
  }

  if (mon.hp <= 0) {
    mon.fainted = true;
    events.push({
      kind: 'faint',
      side,
      hpPercent: 0,
      message: `${name} fainted!`,
    });
  }
}

function performMove(params: {
  attacker: BattleMon;
  attackerSide: BattleSide;
  defender: BattleMon;
  defenderSide: BattleSide;
  move: MoveData;
  events: BattleEvent[];
  rng: Rng;
}): void {
  const { attacker, attackerSide, defender, defenderSide, move, events, rng } = params;
  const attackerName = displayName(attacker, attackerSide);
  const defenderName = displayName(defender, defenderSide);

  events.push({
    kind: 'move-use',
    side: attackerSide,
    move,
    message: `${attackerName} used ${move.name}!`,
  });

  if (!rollHit(move, rng)) {
    events.push({
      kind: 'move-miss',
      side: attackerSide,
      move,
      message: `${attackerName}'s attack missed!`,
    });
    return;
  }

  if (move.category === 'status' || move.power <= 0) {
    if (move.boosts) {
      const target = move.selfBoost ? attacker : defender;
      const targetSide = move.selfBoost ? attackerSide : defenderSide;
      applyStages(target, targetSide, move.boosts, events);
    }
    tryInflictStatus(defender, defenderSide, move, events, rng);
    return;
  }

  const critical = rollCrit(rng, move);
  const result = calculateDamage({
    attacker,
    defender,
    move,
    rng,
    critical,
  });

  if (result.immune) {
    events.push({
      kind: 'immune',
      side: defenderSide,
      move,
      effectiveness: 0,
      message: `It doesn't affect ${defenderName}…`,
    });
    return;
  }

  const dealt = applyDamage(defender, result.damage);

  if (critical) {
    events.push({
      kind: 'critical',
      side: defenderSide,
      move,
      message: 'A critical hit!',
    });
  }

  const label = describeEffectiveness(result.effectiveness);
  if (label === 'super') {
    events.push({
      kind: 'super-effective',
      side: defenderSide,
      move,
      effectiveness: result.effectiveness,
      message: "It's super effective!",
    });
  } else if (label === 'resisted') {
    events.push({
      kind: 'not-very-effective',
      side: defenderSide,
      move,
      effectiveness: result.effectiveness,
      message: "It's not very effective…",
    });
  }

  events.push({
    kind: 'damage',
    side: defenderSide,
    move,
    amount: dealt,
    effectiveness: result.effectiveness,
    critical: critical || undefined,
    hpPercent: hpPercent(defender),
    message: `Dealt ${dealt} damage.`,
  });

  if (move.drain) {
    const healed = healMon(attacker, Math.floor(dealt * move.drain));
    if (healed > 0) {
      events.push({
        kind: 'drain',
        side: attackerSide,
        amount: healed,
        hpPercent: hpPercent(attacker),
        message: `${attackerName} drained health!`,
      });
    }
  }

  if (move.recoil) {
    const recoil = applyDamage(attacker, Math.max(1, Math.floor(dealt * move.recoil)));
    events.push({
      kind: 'recoil',
      side: attackerSide,
      amount: recoil,
      hpPercent: hpPercent(attacker),
      message: `${attackerName} is hit by recoil!`,
    });
  }

  tryInflictStatus(defender, defenderSide, move, events, rng);

  if (move.boosts) {
    const target = move.selfBoost ? attacker : defender;
    const targetSide = move.selfBoost ? attackerSide : defenderSide;
    applyStages(target, targetSide, move.boosts, events);
  }

  if (defender.hp <= 0) {
    defender.fainted = true;
    events.push({
      kind: 'faint',
      side: defenderSide,
      hpPercent: 0,
      message: `${defenderName} fainted!`,
    });
  }
  if (attacker.hp <= 0) {
    attacker.fainted = true;
    events.push({
      kind: 'faint',
      side: attackerSide,
      hpPercent: 0,
      message: `${attackerName} fainted!`,
    });
  }
}

/**
 * Resolve one full turn. Both mons chosen a move; priority and speed decide who
 * goes first. Returns the ordered events for the UI plus the resulting mons.
 */
export function resolveTurn(params: {
  player: BattleMon;
  foe: BattleMon;
  playerMove: MoveData;
  foeMove: MoveData;
  rng?: Rng;
}): TurnResult {
  const rng = params.rng ?? DEFAULT_RNG;
  const player = cloneMon(params.player);
  const foe = cloneMon(params.foe);
  const events: BattleEvent[] = [];

  events.push({
    kind: 'turn-start',
    side: 'player',
    message: 'Turn start',
  });

  const order = resolveTurnOrder(
    { side: 'player', mon: player, move: params.playerMove },
    { side: 'foe', mon: foe, move: params.foeMove },
    rng
  );

  for (const actor of order) {
    if (player.fainted || foe.fainted) break;

    const isPlayer = actor.side === 'player';
    const attacker = isPlayer ? player : foe;
    const defender = isPlayer ? foe : player;
    const attackerSide: BattleSide = isPlayer ? 'player' : 'foe';
    const defenderSide: BattleSide = isPlayer ? 'foe' : 'player';

    if (attacker.fainted) continue;
    if (preMoveStatus(attacker, attackerSide, events, rng)) continue;

    performMove({
      attacker,
      attackerSide,
      defender,
      defenderSide,
      move: actor.move === params.playerMove && isPlayer ? params.playerMove : actor.move,
      events,
      rng,
    });
  }

  if (!player.fainted && !foe.fainted) {
    residualDamage(player, 'player', events);
    residualDamage(foe, 'foe', events);
  }

  let winner: BattleSide | undefined;
  if (foe.fainted && !player.fainted) winner = 'player';
  else if (player.fainted && !foe.fainted) winner = 'foe';
  else if (player.fainted && foe.fainted) winner = 'player';

  if (winner) {
    events.push({
      kind: 'battle-end',
      side: winner,
      message: winner === 'player' ? 'You won the battle!' : 'You lost the battle…',
    });
  }

  return { events, winner, player, foe };
}

/** Are both sides still able to fight? */
export function battleContinues(player: BattleMon, foe: BattleMon): boolean {
  return !player.fainted && !foe.fainted;
}

/** Convenience re-export so screens only import from one module. */
export { createBattleMon, hpPercent, effectiveStat };
