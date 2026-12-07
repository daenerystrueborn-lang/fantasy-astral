import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFadeUpDelayMs,
  getStructuralScreenTitle,
  isWithinInitialFold,
} from './motion';

test('computeFadeUpDelayMs computes bounded vertical stagger delays cleanly', () => {
  assert.equal(computeFadeUpDelayMs(0), 0);
  assert.equal(computeFadeUpDelayMs(-2), 0);
  assert.equal(computeFadeUpDelayMs(1), 55);
  assert.equal(computeFadeUpDelayMs(3), 165);
  assert.equal(computeFadeUpDelayMs(12), 320);
  assert.equal(computeFadeUpDelayMs(4, 40, 200), 160);
});

test('isWithinInitialFold accurately detects above-fold vs below-fold elements', () => {
  assert.equal(isWithinInitialFold(120, 900), true);
  assert.equal(isWithinInitialFold(960, 900), true);
  assert.equal(isWithinInitialFold(1150, 900), false);
  assert.equal(isWithinInitialFold(NaN, 900), true);
});

test('getStructuralScreenTitle resolves consistent structural page titles', () => {
  assert.equal(getStructuralScreenTitle('home'), 'Astral Fantasy');
  assert.equal(getStructuralScreenTitle('shop'), 'Game Shop');
  assert.equal(getStructuralScreenTitle('guilds', { hasGuildDetail: false }), 'Guilds & Halls');
  assert.equal(getStructuralScreenTitle('guilds', { hasGuildDetail: true }), 'Guild Hall');
  assert.equal(getStructuralScreenTitle('profile', { profileSubTab: 'style' }), 'Style Studio');
  assert.equal(getStructuralScreenTitle('profile', { profileSubTab: 'settings' }), 'Account Settings');
  assert.equal(getStructuralScreenTitle('ranks'), 'Leaderboard');
});
