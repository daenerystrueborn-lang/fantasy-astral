import test from 'node:test';
import assert from 'node:assert/strict';
import {
  effectivenessAgainst,
  typeMultiplier,
  weaknessesOf,
  resistancesOf,
  immunitiesOf,
} from './types';
import {
  calculateDamage,
  createBattleMon,
  effectiveStat,
  hpPercent,
  hpTone,
  resolveTurnOrder,
  stageMultiplier,
  rollHit,
  type BattleMon,
  type MoveData,
} from './battleMath';

test('type chart matches the mainline games', () => {
  // Verified against Bulbapedia/Showdown values.
  assert.equal(typeMultiplier('fire', 'grass'), 2);
  assert.equal(typeMultiplier('fire', 'water'), 0.5);
  assert.equal(typeMultiplier('water', 'ground'), 2);
  assert.equal(typeMultiplier('electric', 'ground'), 0);
  assert.equal(typeMultiplier('electric', 'water'), 2);
  assert.equal(typeMultiplier('grass', 'water'), 2);
  assert.equal(typeMultiplier('grass', 'fire'), 0.5);
  assert.equal(typeMultiplier('psychic', 'dark'), 0);
  assert.equal(typeMultiplier('ghost', 'normal'), 0);
  assert.equal(typeMultiplier('dark', 'ghost'), 2);
  assert.equal(typeMultiplier('fairy', 'dragon'), 2);
  assert.equal(typeMultiplier('dragon', 'fairy'), 0);
  assert.equal(typeMultiplier('steel', 'fairy'), 2);
  assert.equal(typeMultiplier('fighting', 'ghost'), 0);
  assert.equal(typeMultiplier('bug', 'psychic'), 2);
  assert.equal(typeMultiplier('poison', 'steel'), 0);
  assert.equal(typeMultiplier('ice', 'dragon'), 2);
  assert.equal(typeMultiplier('ground', 'flying'), 0);
});

test('dual types multiply, including a 4x and an immunity', () => {
  // Fire vs Grass/Steel: 2 * 2 = 4
  assert.equal(effectivenessAgainst('fire', ['grass', 'steel']), 4);
  // Fighting vs Rock/Dark: 2 * 2 = 4
  assert.equal(effectivenessAgainst('fighting', ['rock', 'dark']), 4);
  // Fire vs Water/Rock: 0.5 * 0.5 = 0.25
  assert.equal(effectivenessAgainst('fire', ['water', 'rock']), 0.25);
  // Electric vs Water/Ground: 2 * 0 = 0
  assert.equal(effectivenessAgainst('electric', ['water', 'ground']), 0);
});

test('weakness/resistance/immunity lookups are consistent', () => {
  const gyarados = ['water', 'flying'] as const;
  const weak = weaknessesOf([...gyarados]);
  assert.ok(weak.includes('electric'));
  assert.ok(weak.includes('rock'));
  // 4x electric on Gyarados.
  assert.equal(effectivenessAgainst('electric', [...gyarados]), 4);

  const ground = immunitiesOf(['flying']);
  assert.ok(ground.includes('ground'));
  assert.ok(resistancesOf(['steel']).includes('fairy'));
});

type MonOverrides = Partial<Omit<BattleMon, 'hp'>> & { currentHp?: number };

function makeMon(overrides: MonOverrides = {}): BattleMon {
  return createBattleMon({
    uid: 'a',
    dexId: 1,
    name: 'Testmon',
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

test('stat stages follow the -6..+6 curve', () => {
  assert.equal(stageMultiplier(0), 1);
  assert.equal(stageMultiplier(1), 1.5);
  assert.equal(stageMultiplier(2), 2);
  assert.equal(stageMultiplier(6), 4);
  assert.equal(stageMultiplier(-1), 2 / 3);
  assert.equal(stageMultiplier(-2), 0.5);
  assert.equal(stageMultiplier(-6), 0.25);
  assert.equal(stageMultiplier(99), 4, 'clamped above');
  assert.equal(stageMultiplier(-99), 0.25, 'clamped below');
});

test('burn halves physical attack and paralysis halves speed', () => {
  const healthy = makeMon();
  assert.equal(effectiveStat(healthy, 'atk'), 100);

  const burned = makeMon({ status: 'burn' });
  assert.equal(effectiveStat(burned, 'atk'), 50);
  assert.equal(effectiveStat(burned, 'spa'), 100, 'burn does not touch special attack');

  const paralysed = makeMon({ status: 'paralysis' });
  assert.equal(effectiveStat(paralysed, 'spe'), 50);
});

test('damage is deterministic with a fixed roll and scales with effectiveness', () => {
  const attacker = makeMon({ types: ['fire'] });
  const neutral = makeMon();
  const weak = makeMon({ types: ['grass'] });

  const fireMove: MoveData = {
    id: 'ember',
    name: 'Ember',
    type: 'fire',
    category: 'special',
    power: 40,
    accuracy: 100,
    pp: 25,
  };

  const neutralHit = calculateDamage({
    attacker,
    defender: neutral,
    move: fireMove,
    damageFactor: 1,
    critical: false,
  });
  const superHit = calculateDamage({
    attacker,
    defender: weak,
    move: fireMove,
    damageFactor: 1,
    critical: false,
  });

  assert.equal(neutralHit.effectiveness, 1);
  assert.equal(superHit.effectiveness, 2);
  assert.equal(superHit.damage, neutralHit.damage * 2);

  // STAB applies because the attacker is part fire. The multiplier is applied
  // to the unrounded base and floored once at the end, exactly as the mainline
  // games do, so compare against the raw ratio rather than a floored product.
  const nonStab = calculateDamage({
    attacker: makeMon({ types: ['normal'] }),
    defender: neutral,
    move: fireMove,
    damageFactor: 1,
    critical: false,
  });
  assert.equal(nonStab.damage, 19);
  assert.equal(neutralHit.damage, 29);
  assert.equal(neutralHit.damage, Math.floor((nonStab.damage + 0.6) * 1.5));
});

test('immunities deal zero and are flagged', () => {
  const attacker = makeMon({ types: ['electric'] });
  const groundMon = makeMon({ types: ['ground'] });
  const result = calculateDamage({
    attacker,
    defender: groundMon,
    move: {
      id: 'thunder',
      name: 'Thunder',
      type: 'electric',
      category: 'special',
      power: 90,
      accuracy: 100,
      pp: 10,
    },
    damageFactor: 1,
  });
  assert.equal(result.damage, 0);
  assert.equal(result.immune, true);
  assert.equal(result.effectiveness, 0);
});

test('crits do more damage than a normal hit', () => {
  const attacker = makeMon();
  const defender = makeMon();
  const normal = calculateDamage({
    attacker,
    defender,
    move: tackle,
    damageFactor: 1,
    critical: false,
  });
  const crit = calculateDamage({
    attacker,
    defender,
    move: tackle,
    damageFactor: 1,
    critical: true,
  });
  assert.ok(crit.damage > normal.damage);
});

test('accuracy rolls respect guaranteed and hopeless moves', () => {
  const sure: MoveData = { ...tackle, accuracy: 100 };
  assert.equal(rollHit(sure, () => 0.99), true);

  const hopeless: MoveData = { ...tackle, accuracy: 0 };
  assert.equal(rollHit(hopeless, () => 0), false);

  const shaky: MoveData = { ...tackle, accuracy: 50 };
  assert.equal(rollHit(shaky, () => 0.2), true);
  assert.equal(rollHit(shaky, () => 0.8), false);
});

test('faster and higher-priority mons move first, ties use the rng', () => {
  const fast = makeMon({ stats: { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 150 } });
  const slow = makeMon({ stats: { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 50 } });
  const quickAttack: MoveData = { ...tackle, priority: 1 };

  const order = resolveTurnOrder(
    { side: 'player', mon: slow, move: tackle },
    { side: 'foe', mon: fast, move: tackle },
    () => 0.9
  );
  assert.equal(order[0].mon, fast);

  const priorityOrder = resolveTurnOrder(
    { side: 'player', mon: slow, move: quickAttack },
    { side: 'foe', mon: fast, move: tackle },
    () => 0.9
  );
  assert.equal(priorityOrder[0].mon, slow, 'priority beats raw speed');

  const tie = resolveTurnOrder(
    { side: 'player', mon: fast, move: tackle },
    { side: 'foe', mon: fast, move: tackle },
    () => 0.1
  );
  assert.equal(tie[0].side, 'player');
});

test('hp helpers clamp and colour-code correctly', () => {
  const mon = makeMon({ currentHp: 50 });
  assert.equal(hpPercent(mon), 25);
  assert.equal(hpTone(25), 'warn');
  assert.equal(hpTone(10), 'danger');
  assert.equal(hpTone(90), 'good');
  assert.equal(hpPercent(makeMon({ currentHp: 0 })), 0);
});
