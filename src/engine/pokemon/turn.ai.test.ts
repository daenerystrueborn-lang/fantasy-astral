import test from 'node:test';
import assert from 'node:assert/strict';
import { attemptEscape, chooseFoeMove, resolveTurn } from './turn';
import {
  createBattleMon,
  STRUGGLE_MOVE,
  type BattleMon,
  type MoveData,
  type Rng,
} from './battleMath';

function mon(overrides: Partial<Omit<BattleMon, 'hp'>> & { currentHp?: number } = {}): BattleMon {
  return createBattleMon({
    uid: 'p1',
    dexId: 1,
    name: 'Mon',
    level: 50,
    types: ['normal'],
    stats: { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
    moves: [],
    ...overrides,
  });
}

const tackle: MoveData = {
  id: 'tackle',
  name: 'Tackle',
  type: 'normal',
  category: 'physical',
  power: 40,
  accuracy: 100,
  pp: 5,
};

/** RNG that always returns the same value: mid rolls, no crits, no misses. */
const steady: Rng = () => 0.5;

test('using a move spends one PP on the resulting mon', () => {
  const player = mon({ uid: 'p', moves: [{ ...tackle }] });
  const foe = mon({ uid: 'f', dexId: 2, name: 'Foe', moves: [{ ...tackle }] });

  const result = resolveTurn({
    player,
    foe,
    playerMove: player.moves[0],
    foeMove: foe.moves[0],
    rng: steady,
  });

  assert.equal(result.player.moves[0].pp, 4);
  assert.equal(result.foe.moves[0].pp, 4);
  // The caller's objects are never mutated mid-turn.
  assert.equal(player.moves[0].pp, 5);
  assert.equal(foe.moves[0].pp, 5);
});

test('a move with no PP left turns into Struggle with recoil', () => {
  const empty: MoveData = { ...tackle, pp: 0 };
  const player = mon({ uid: 'p', moves: [{ ...empty }] });
  const foe = mon({ uid: 'f', dexId: 2, name: 'Foe', moves: [{ ...tackle }] });

  const result = resolveTurn({
    player,
    foe,
    playerMove: player.moves[0],
    foeMove: foe.moves[0],
    rng: steady,
  });

  const used = result.events.find((e) => e.kind === 'move-use' && e.side === 'player');
  assert.ok(used);
  assert.equal(used.move?.name, STRUGGLE_MOVE.name);
  // Struggle's 25% recoil bites the user.
  assert.ok(result.player.hp < result.player.maxHp);
  assert.ok(result.events.some((e) => e.kind === 'recoil'));
});

test('a failed catch turn (synthetic Wait) does not spend real PP', () => {
  const player = mon({ uid: 'p', moves: [{ ...tackle }] });
  const foe = mon({ uid: 'f', dexId: 2, name: 'Foe', moves: [{ ...tackle }] });
  const wait: MoveData = { ...player.moves[0], id: 'wait', name: 'Wait', power: 0, category: 'status' };

  const result = resolveTurn({
    player,
    foe,
    playerMove: wait,
    foeMove: foe.moves[0],
    rng: steady,
  });

  assert.equal(result.player.moves[0].pp, 5);
  assert.equal(result.foe.moves[0].pp, 4);
});

test('chooseFoeMove scores by expected damage and respects immunities', () => {
  const foe = mon({
    uid: 'f',
    dexId: 2,
    name: 'Foe',
    moves: [
      { ...tackle, id: 'tackle', pp: 5 },
      { ...tackle, id: 'quake', name: 'Earthquake', type: 'ground', power: 100, pp: 5 },
    ],
  });
  // A pure Flying type is immune to Ground, so the AI must fall back to Tackle.
  const flyingTarget = mon({ uid: 'p', types: ['flying'], moves: [{ ...tackle }] });
  const pick = chooseFoeMove(foe, flyingTarget, steady);
  assert.equal(pick.id, 'tackle');

  // Against a Fire type the super-effective Earthquake wins comfortably.
  const fireTarget = mon({ uid: 'p', types: ['fire'], moves: [{ ...tackle }] });
  const pick2 = chooseFoeMove(foe, fireTarget, steady);
  assert.equal(pick2.id, 'quake');
});

test('chooseFoeMove returns Struggle when every move is dry', () => {
  const foe = mon({ uid: 'f', moves: [{ ...tackle, pp: 0 }] });
  const target = mon({ uid: 'p', moves: [{ ...tackle }] });
  const pick = chooseFoeMove(foe, target, steady);
  assert.equal(pick.id, STRUGGLE_MOVE.id);
});

test('chooseFoeMove may go for a status move on a healthy target', () => {
  const thunderWave: MoveData = {
    id: 'thunder-wave',
    name: 'Thunder Wave',
    type: 'electric',
    category: 'status',
    power: 0,
    accuracy: 100,
    pp: 20,
    status: 'paralysis',
    statusChance: 100,
  };
  const foe = mon({
    uid: 'f',
    moves: [
      { ...tackle, pp: 5 },
      { ...thunderWave },
    ],
  });
  const target = mon({ uid: 'p', types: ['water'], moves: [{ ...tackle }] });

  // rng < 0.15 → status branch; the same call must still return a legal move.
  const statusPick = chooseFoeMove(foe, target, () => 0.05);
  assert.equal(statusPick.id, 'thunder-wave');

  // rng >= 0.15 → damage branch.
  const damagePick = chooseFoeMove(foe, target, () => 0.5);
  assert.equal(damagePick.id, 'tackle');

  // A Fire type is immune to burn, so the status line must not be offered
  // for a burn move — paralysis on Electric types likewise.
  const electricTarget = mon({ uid: 'p', types: ['electric'], moves: [{ ...tackle }] });
  const noStatus = chooseFoeMove(foe, electricTarget, () => 0.05);
  assert.equal(noStatus.id, 'tackle');
});

test('attemptEscape: faster always escapes, slower rolls improve with tries', () => {
  const fast = mon({ uid: 'p', stats: { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 200 } });
  const slowFoe = mon({ uid: 'f', stats: { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 } });
  assert.equal(attemptEscape(fast, slowFoe, 0, () => 0.99), true);

  const slow = mon({ uid: 'p', stats: { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 } });
  const fastFoe = mon({ uid: 'f', stats: { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 200 } });

  // Terrible luck still fails…
  assert.equal(attemptEscape(slow, fastFoe, 0, () => 0.99), false);
  // …but perfect luck succeeds, and each retry widens the window.
  assert.equal(attemptEscape(slow, fastFoe, 0, () => 0.0), true);
  assert.equal(attemptEscape(slow, fastFoe, 5, () => 0.9), false);
  assert.equal(attemptEscape(slow, fastFoe, 8, () => 0.9), true);
});
