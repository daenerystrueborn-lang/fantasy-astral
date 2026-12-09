import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normaliseActResult,
  normaliseBattleMon,
  normaliseMove,
  normaliseMoves,
  normaliseSnapshot,
  normaliseStats,
  normaliseTowerState,
  normaliseTypes,
} from './pokemonBattleApi';

test('types accept strings, objects, delimiters and bad spellings', () => {
  assert.deepEqual(normaliseTypes(['Fire', 'Flying']), ['fire', 'flying']);
  assert.deepEqual(normaliseTypes([{ name: 'Water' }, { type: 'ground' }]), ['water', 'ground']);
  assert.deepEqual(normaliseTypes('grass,poison'), ['grass', 'poison']);
  assert.deepEqual(normaliseTypes(['elec']), ['electric']);
  assert.deepEqual(normaliseTypes(['electr']), ['electric']);
  assert.deepEqual(normaliseTypes('nonsense'), ['normal'], 'unknown types fall back to normal');
  assert.deepEqual(normaliseTypes(undefined), ['normal']);
  assert.deepEqual(normaliseTypes(['fire', 'fire']), ['fire'], 'deduped');
});

test('stats read canonical names and aliases, and derive when missing', () => {
  const full = normaliseStats(
    { hp: 300, attack: 120, defense: 90, spa: 110, spDef: 95, speed: 130 },
    50
  );
  assert.deepEqual(full, { hp: 300, atk: 120, def: 90, spa: 110, spd: 95, spe: 130 });

  const derived = normaliseStats({}, 50);
  for (const key of ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const) {
    assert.ok(derived[key] > 0, `${key} should be derived`);
  }
  assert.ok(derived.hp > derived.atk, 'hp curve is higher than offence');
});

test('moves normalise from objects, bare names, and always yield at least one', () => {
  const obj = normaliseMove(
    {
      name: 'Flamethrower',
      type: 'Fire',
      category: 'special',
      power: 90,
      accuracy: 100,
      pp: 15,
      status: 'burn',
      statusChance: 10,
    },
    0
  );
  assert.equal(obj.name, 'Flamethrower');
  assert.equal(obj.type, 'fire');
  assert.equal(obj.category, 'special');
  assert.equal(obj.power, 90);
  assert.equal(obj.status, 'burn');

  const bare = normaliseMove('Tackle', 0);
  assert.equal(bare.name, 'Tackle');
  assert.equal(bare.category, 'physical');
  assert.equal(bare.power, 40);

  const statusMove = normaliseMove({ name: 'Growl', category: 'status' }, 0);
  assert.equal(statusMove.category, 'status');
  assert.equal(statusMove.power, 0);

  assert.equal(normaliseMoves([]).length, 1, 'falls back to Struggle');
  assert.equal(normaliseMoves({ moves: ['A', 'B', 'C', 'D', 'E'] }).length, 4, 'capped at four');
});

test('a battle mon normalises from a realistic server record', () => {
  const mon = normaliseBattleMon(
    {
      id: 'mon-1',
      species: 'Garchomp',
      dexId: 445,
      level: 54,
      types: ['Dragon', 'Ground'],
      stats: { hp: 210, atk: 130, def: 95, spa: 80, spd: 85, spe: 102 },
      currentHp: 140,
      moves: [{ name: 'Earthquake', type: 'ground', power: 100, category: 'physical' }],
    },
    'player',
    'fallback'
  );
  assert.ok(mon);
  assert.equal(mon.name, 'Garchomp');
  assert.equal(mon.dexId, 445);
  assert.equal(mon.level, 54);
  assert.deepEqual(mon.types, ['dragon', 'ground']);
  assert.equal(mon.maxHp, 210);
  assert.equal(mon.hp, 140);
  assert.equal(mon.moves[0].name, 'Earthquake');
  assert.equal(mon.fainted, false);
});

test('a fainted mon with zero hp is flagged', () => {
  const mon = normaliseBattleMon(
    { name: 'Magikarp', dexId: 129, level: 10, hp: 0, stats: { hp: 40 } },
    'foe',
    'x'
  );
  assert.ok(mon);
  assert.equal(mon.hp, 0);
  assert.equal(mon.fainted, true);
});

test('garbage records are rejected instead of producing broken mons', () => {
  assert.equal(normaliseBattleMon(null, 'player', 'x'), null);
  assert.equal(normaliseBattleMon({}, 'player', 'x'), null);
  assert.equal(normaliseBattleMon('nope', 'player', 'x'), null);
});

test('snapshots unwrap nesting and map opponent aliases', () => {
  const flat = normaliseSnapshot({
    player: { name: 'Infernape', dexId: 392, level: 42, stats: { hp: 150 } },
    opponent: { name: 'Gyarados', dexId: 130, level: 38, stats: { hp: 180 } },
  });
  assert.ok(flat);
  assert.equal(flat.player.name, 'Infernape');
  assert.equal(flat.foe.name, 'Gyarados');

  const nested = normaliseSnapshot({
    ok: true,
    battle: {
      me: { name: 'Lucario', dexId: 448, level: 48 },
      wild: { name: 'Togekiss', dexId: 468, level: 45 },
      turn: 3,
      floor: 2,
    },
  });
  assert.ok(nested);
  assert.equal(nested.player.name, 'Lucario');
  assert.equal(nested.foe.name, 'Togekiss');
  assert.equal(nested.turn, 3);
  assert.equal(nested.towerFloor, 2);
});

test('snapshots without both sides return null', () => {
  assert.equal(normaliseSnapshot({}), null);
  assert.equal(normaliseSnapshot({ player: { name: 'Solo', dexId: 1 } }), null);
});

test('bench lists exclude the active mon', () => {
  const snap = normaliseSnapshot({
    player: { name: 'A', dexId: 1, stats: { hp: 100 } },
    foe: { name: 'B', dexId: 2, stats: { hp: 100 } },
    party: [
      { id: 'a', name: 'A', dexId: 1, active: true, stats: { hp: 100 } },
      { id: 'b', name: 'Bench', dexId: 3, currentHp: 50, stats: { hp: 100 } },
    ],
  });
  assert.ok(snap);
  assert.equal(snap.bench?.length, 1);
  assert.equal(snap.bench?.[0].name, 'Bench');
  assert.equal(snap.bench?.[0].hpPercent, 50);
});

test('act results map outcomes, catches, rewards and logs', () => {
  const won = normaliseActResult({
    ok: true,
    outcome: 'You won!',
    log: ['Infernape used Close Combat!'],
    rewards: { coins: 120, exp: 340 },
  });
  assert.equal(won.outcome, 'won');
  assert.deepEqual(won.log, ['Infernape used Close Combat!']);
  assert.equal(won.rewards?.coins, 120);
  assert.equal(won.rewards?.exp, 340);

  const caught = normaliseActResult({
    caught: { dexId: 130, name: 'Gyarados', level: 38 },
  });
  assert.equal(caught.outcome, 'caught');
  assert.equal(caught.caught?.name, 'Gyarados');

  const lost = normaliseActResult({ result: 'lost' });
  assert.equal(lost.outcome, 'lost');

  const message = normaliseActResult({ message: 'No battle in progress.' });
  assert.deepEqual(message.log, ['No battle in progress.']);
  assert.equal(message.snapshot, null);
});

test('tower state normalises aliases', () => {
  assert.deepEqual(normaliseTowerState({ floor: 4, best: 11, canChallenge: true }), {
    floor: 4,
    bestFloor: 11,
    canChallenge: true,
    log: [],
  });
  const empty = normaliseTowerState(null);
  assert.equal(empty.floor, 0);
  assert.equal(empty.canChallenge, true);
});
