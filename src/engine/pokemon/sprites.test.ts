import test from 'node:test';
import assert from 'node:assert/strict';
import {
  battleSpriteCandidates,
  miniSpriteUrl,
  officialArtworkUrl,
  spritePlacement,
  toShowdownSlug,
} from './sprites';

test('showdown slugs strip punctuation and use overrides', () => {
  assert.equal(toShowdownSlug('Infernape', 392), 'infernape');
  assert.equal(toShowdownSlug('Mr. Mime', 122), 'mrmime');
  assert.equal(toShowdownSlug('Farfetch’d', 83), 'farfetchd');
  assert.equal(toShowdownSlug('Nidoran♀', 29), 'nidoranf');
  assert.equal(toShowdownSlug('Porygon-Z', 474), 'porygonz');
  assert.equal(toShowdownSlug('Ho-Oh', 250), 'hooh');
  // Override wins over the name.
  assert.equal(toShowdownSlug('Wrong Name', 122), 'mrmime');
});

test('battle sprites use back view for the player and front for the foe', () => {
  const player = battleSpriteCandidates({ name: 'Garchomp', dexId: 445, side: 'player' });
  const foe = battleSpriteCandidates({ name: 'Garchomp', dexId: 445, side: 'foe' });

  // The player's mon shows its back, whichever directory layout resolves.
  assert.ok(player.every((u) => u.includes('back') || u.includes('official-artwork')));
  assert.ok(player.some((u) => u.includes('ani-back') || u.includes('back-anim')));
  assert.ok(foe.some((u) => u.includes('/ani/')));
  assert.ok(foe.every((u) => !u.includes('-back')));
});

test('every ladder ends with official artwork as a last resort', () => {
  const urls = battleSpriteCandidates({ name: 'Pikachu', dexId: 25, side: 'foe' });
  assert.equal(urls[urls.length - 1], officialArtworkUrl(25));
  assert.ok(urls.some((u) => u.endsWith('.gif')), 'animated gif is attempted first');
  assert.ok(urls.some((u) => u.endsWith('.png')), 'static png is attempted before artwork');
});

test('shiny mons try shiny sprites before falling back to normal', () => {
  const urls = battleSpriteCandidates({
    name: 'Charizard',
    dexId: 6,
    side: 'foe',
    shiny: true,
  });
  assert.ok(urls[0].includes('charizard-shiny.gif'));
  assert.ok(urls.some((u) => u.endsWith('/charizard.gif')));
  assert.equal(new Set(urls).size, urls.length, 'no duplicate candidates');
});

test('without a dexId we never invent an artwork url', () => {
  const urls = battleSpriteCandidates({ name: 'Mysterymon', side: 'foe' });
  assert.ok(urls.every((u) => !u.includes('official-artwork')));
  assert.ok(urls[0].endsWith('mysterymon.gif'));
});

test('artwork and mini sprites are clamped to valid ids', () => {
  assert.ok(officialArtworkUrl(25).endsWith('/25.png'));
  assert.ok(officialArtworkUrl(-5).endsWith('/1.png'));
  assert.ok(officialArtworkUrl(25, true).includes('/shiny/'));
  assert.ok(miniSpriteUrl(392).endsWith('/392.png'));
});

test('placement puts the player low-left and the foe high-right', () => {
  const player = spritePlacement('player');
  const foe = spritePlacement('foe');
  assert.equal(player.anchor, 'left');
  assert.equal(foe.anchor, 'right');
  assert.ok(player.groundOffset < foe.groundOffset, 'player stands lower on the field');
  assert.ok(player.scale > foe.scale, 'back sprites read larger');
  assert.ok(player.zIndex > foe.zIndex);
});
