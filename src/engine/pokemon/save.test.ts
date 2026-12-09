import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BADGE_COUNT,
  DEFAULT_SAVE_SUMMARY,
  GYM_BADGES,
  addPlaytime,
  createNewSave,
  earnedBadges,
  formatPlaytime,
  formatSaveAge,
  nextGym,
  parseSaveSummary,
  serializeSaveSummary,
  withProgress,
} from './save';

test('play time formatting covers seconds, minutes and hours', () => {
  assert.equal(formatPlaytime(0), '0s');
  assert.equal(formatPlaytime(45), '45s');
  assert.equal(formatPlaytime(60), '1m');
  assert.equal(formatPlaytime(3599), '59m');
  assert.equal(formatPlaytime(3600), '1h 0m');
  assert.equal(formatPlaytime(11_472), '3h 11m');
  assert.equal(formatPlaytime(-50), '0s', 'negative clamps to zero');
  assert.equal(formatPlaytime(Number.NaN), '0s');
});

test('save age reads naturally', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatSaveAge(0, now), 'never');
  assert.equal(formatSaveAge(now - 20_000, now), 'just now');
  assert.equal(formatSaveAge(now - 5 * 60_000, now), '5m ago');
  assert.equal(formatSaveAge(now - 3 * 3_600_000, now), '3h ago');
  assert.equal(formatSaveAge(now - 4 * 86_400_000, now), '4d ago');
});

test('a fresh install has no save', () => {
  assert.equal(parseSaveSummary(null), null);
  assert.equal(parseSaveSummary(''), null);
  assert.equal(parseSaveSummary('not json'), null);
  assert.equal(parseSaveSummary('[]'), null);
  assert.equal(parseSaveSummary('{}'), null, 'empty object is not progress');
  assert.equal(
    parseSaveSummary(JSON.stringify({ trainerName: '   ' })),
    null,
    'whitespace name with no progress is not a save'
  );
});

test('a real save round-trips through storage', () => {
  const save = createNewSave('Aria');
  save.playtimeSeconds = 3600;
  save.badges = 3;
  save.dexSeen = 40;
  save.dexCaught = 22;
  save.lastLocation = 'Eterna City';

  const restored = parseSaveSummary(serializeSaveSummary(save));
  assert.deepEqual(restored, save);
});

test('malformed fields are clamped rather than trusted', () => {
  const parsed = parseSaveSummary(
    JSON.stringify({
      trainerName: 'A'.repeat(80),
      playtimeSeconds: -500,
      badges: 99,
      dexSeen: 'many',
      dexCaught: 12.7,
      lastLocation: '',
      level: 0,
      updatedAtMs: 123,
    })
  );
  assert.ok(parsed);
  assert.equal(parsed.trainerName.length, 24, 'name is truncated');
  assert.equal(parsed.playtimeSeconds, 0, 'negative play time clamps');
  assert.equal(parsed.badges, BADGE_COUNT, 'badges cannot exceed the league');
  assert.equal(parsed.dexSeen, 0, 'unparseable counts become zero');
  assert.equal(parsed.dexCaught, 12, 'fractions floor');
  assert.equal(parsed.lastLocation, 'Astral Town', 'blank location falls back');
  assert.equal(parsed.level, 1, 'level is at least 1');
});

test('play time accumulates but a sleeping tab cannot inflate it', () => {
  const base = { ...DEFAULT_SAVE_SUMMARY, playtimeSeconds: 100 };
  assert.equal(addPlaytime(base, 5000).playtimeSeconds, 105);
  // A tab left open for an hour only credits the capped delta.
  assert.equal(addPlaytime(base, 3_600_000, 120_000).playtimeSeconds, 220);
  assert.equal(addPlaytime(base, 0).playtimeSeconds, 100);
  assert.equal(addPlaytime(base, -1000).playtimeSeconds, 100);
});

test('withProgress stamps the save and sanitises the patch', () => {
  const now = 999;
  const next = withProgress(
    { ...DEFAULT_SAVE_SUMMARY, playtimeSeconds: 10 },
    { trainerName: '  Ash  ', badges: 42, lastLocation: 'Canalave' },
    now
  );
  assert.equal(next.trainerName, 'Ash');
  assert.equal(next.badges, BADGE_COUNT);
  assert.equal(next.lastLocation, 'Canalave');
  assert.equal(next.updatedAtMs, now);
  assert.equal(next.playtimeSeconds, 10, 'untouched fields survive');
});

test('new saves start at zero with a name', () => {
  const save = createNewSave('Dawn', 5);
  assert.equal(save.trainerName, 'Dawn');
  assert.equal(save.badges, 0);
  assert.equal(save.playtimeSeconds, 0);
  assert.equal(save.updatedAtMs, 5);
  assert.equal(createNewSave('   ').trainerName, 'Trainer');
});

test('badges gate the league in order', () => {
  assert.equal(GYM_BADGES.length, 8);
  assert.deepEqual(
    GYM_BADGES.map((b) => b.order),
    [0, 1, 2, 3, 4, 5, 6, 7]
  );
  assert.equal(earnedBadges(0).length, 0);
  assert.equal(earnedBadges(3).length, 3);
  assert.equal(earnedBadges(3)[2].leader, 'Maylene');
  assert.equal(earnedBadges(99).length, 8, 'clamped');
  assert.equal(nextGym(0)?.id, 'coal');
  assert.equal(nextGym(7)?.id, 'beacon');
  assert.equal(nextGym(8), null, 'league cleared');
});
