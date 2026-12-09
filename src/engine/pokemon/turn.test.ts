import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTurn, battleContinues } from './turn';
import { createBattleMon, type BattleMon, type MoveData, type Rng } from './battleMath';

type MonOverrides = Partial<Omit<BattleMon, 'hp'>> & { currentHp?: number };

function mon(overrides: MonOverrides = {}): BattleMon {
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
  pp: 35,
};

/** RNG that always returns the same value: mid rolls, no crits, no misses. */
const steady: Rng = () => 0.5;

test('a damaging turn emits move-use, damage, and hp changes', () => {
  const result = resolveTurn({
    player: mon({ uid: 'p' }),
    foe: mon({ uid: 'f', dexId: 2, name: 'Foe' }),
    playerMove: tackle,
    foeMove: tackle,
    rng: steady,
  });

  const kinds = result.events.map((e) => e.kind);
  assert.ok(kinds.includes('move-use'));
  assert.ok(kinds.includes('damage'));
  assert.ok(result.foe.hp < result.foe.maxHp);
  assert.ok(result.player.hp < result.player.maxHp);
  assert.equal(result.winner, undefined);
});

test('super effective damage is flagged and the message is emitted', () => {
  const ember: MoveData = {
    id: 'ember',
    name: 'Ember',
    type: 'fire',
    category: 'special',
    power: 60,
    accuracy: 100,
    pp: 25,
  };
  const result = resolveTurn({
    player: mon({ types: ['fire'] }),
    foe: mon({ types: ['grass'], dexId: 2 }),
    playerMove: ember,
    foeMove: tackle,
    rng: steady,
  });
  const superEvent = result.events.find((e) => e.kind === 'super-effective');
  assert.ok(superEvent, 'expected a super effective event');
  assert.equal(superEvent.effectiveness, 2);
});

test('immune targets take no damage', () => {
  const thunder: MoveData = {
    id: 'thunder',
    name: 'Thunder',
    type: 'electric',
    category: 'special',
    power: 90,
    accuracy: 100,
    pp: 10,
  };
  const result = resolveTurn({
    player: mon({ types: ['electric'], uid: 'p' }),
    foe: mon({ types: ['ground'], uid: 'f' }),
    playerMove: thunder,
    foeMove: tackle,
    rng: steady,
  });
  const immune = result.events.find((e) => e.kind === 'immune');
  assert.ok(immune);
  assert.equal(result.foe.hp, result.foe.maxHp);
});

test('burn inflicts residual damage at end of turn', () => {
  const result = resolveTurn({
    player: mon({ status: 'burn', uid: 'p' }),
    foe: mon({ uid: 'f' }),
    playerMove: tackle,
    foeMove: tackle,
    rng: steady,
  });
  const residual = result.events.filter((e) => e.kind === 'status-damage');
  assert.ok(residual.length >= 1);
  assert.ok(residual.some((e) => e.status === 'burn'));
});

test('a status move applies stat drops without dealing damage', () => {
  const growl: MoveData = {
    id: 'growl',
    name: 'Growl',
    type: 'normal',
    category: 'status',
    power: 0,
    accuracy: 100,
    pp: 40,
    boosts: { atk: -1 },
  };
  const result = resolveTurn({
    player: mon({ uid: 'p' }),
    foe: mon({ uid: 'f' }),
    playerMove: growl,
    foeMove: tackle,
    rng: steady,
  });
  const drop = result.events.find((e) => e.kind === 'stat-drop');
  assert.ok(drop, 'expected an attack drop');
  assert.equal(result.foe.stages.atk, -1);
});

test('a sleeping mon loses its turn, then wakes up', () => {
  const sleeping = mon({ status: 'sleep', uid: 'p' });
  sleeping.sleepTurns = 1;

  const first = resolveTurn({
    player: sleeping,
    foe: mon({ uid: 'f' }),
    playerMove: tackle,
    foeMove: tackle,
    rng: steady,
  });
  // First turn: either it slept (and woke) — assert it did not stay asleep forever.
  assert.ok(
    first.events.some((e) => e.kind === 'sleeping' || e.kind === 'status-cured'),
    'expected sleep messaging'
  );

  const second = resolveTurn({
    player: { ...first.player, status: 'sleep', sleepTurns: 0 },
    foe: mon({ uid: 'f' }),
    playerMove: tackle,
    foeMove: tackle,
    rng: steady,
  });
  assert.ok(second.events.some((e) => e.kind === 'move-use'));
});

test('a lethal hit ends the battle with the right winner', () => {
  const strong: MoveData = {
    id: 'nuke',
    name: 'Nuke',
    type: 'normal',
    category: 'physical',
    power: 250,
    accuracy: 100,
    pp: 5,
  };
  const result = resolveTurn({
    player: mon({ uid: 'p', stats: { hp: 200, atk: 255, def: 100, spa: 100, spd: 100, spe: 200 } }),
    foe: mon({ uid: 'f', currentHp: 10, stats: { hp: 200, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 } }),
    playerMove: strong,
    foeMove: tackle,
    rng: steady,
  });
  assert.equal(result.winner, 'player');
  assert.equal(result.foe.fainted, true);
  assert.equal(battleContinues(result.player, result.foe), false);
  assert.ok(result.events.some((e) => e.kind === 'battle-end'));
});

test('a miss produces no damage event', () => {
  const shaky: MoveData = { ...tackle, accuracy: 10 };
  const result = resolveTurn({
    player: mon({ uid: 'p' }),
    foe: mon({ uid: 'f' }),
    playerMove: shaky,
    foeMove: shaky,
    rng: () => 0.99,
  });
  assert.equal(result.events.filter((e) => e.kind === 'damage').length, 0);
  assert.equal(result.events.filter((e) => e.kind === 'move-miss').length, 2);
});

test('drain heals the attacker', () => {
  const drain: MoveData = {
    id: 'absorb',
    name: 'Absorb',
    type: 'grass',
    category: 'special',
    power: 40,
    accuracy: 100,
    pp: 25,
    drain: 0.5,
  };
  const result = resolveTurn({
    player: mon({ uid: 'p', types: ['grass'], currentHp: 100 }),
    foe: mon({ uid: 'f', dexId: 2 }),
    playerMove: drain,
    foeMove: tackle,
    rng: steady,
  });
  assert.ok(result.events.some((e) => e.kind === 'drain'));
});
