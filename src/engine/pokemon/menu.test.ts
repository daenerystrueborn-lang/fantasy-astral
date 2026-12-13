import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLOURBLIND_CLASS,
  DEFAULT_GAME_SETTINGS,
  MENU_SECTIONS,
  TEXT_SPEED_MS,
  TEXT_SIZE_CLASS,
  menuSectionById,
  moveSelection,
  parseGameSettings,
  resolveKeyAction,
  serializeGameSettings,
} from './menu';

test('the hub has exactly the eleven sections, in order', () => {
  assert.deepEqual(
    MENU_SECTIONS.map((s) => s.id),
    [
      'story',
      'pokedex',
      'party',
      'bag',
      'trainer',
      'map',
      'boxes',
      'save',
      'options',
      'online',
      'journal',
    ]
  );
  assert.equal(menuSectionById('pokedex')?.label, 'Pokédex');
  assert.equal(menuSectionById('nope' as never), undefined);
});

test('every section is labelled, hinted, iconed and gettable', () => {
  for (const section of MENU_SECTIONS) {
    assert.ok(section.label.length > 0, `${section.id} needs a label`);
    assert.ok(section.hint.length > 0, `${section.id} needs a hint`);
    assert.ok(section.icon.length > 0, `${section.id} needs an icon`);
    assert.ok(section.shortcut, `${section.id} needs a shortcut`);
    // A row either navigates to an app screen or opens a view in place.
    const inPlace = new Set(['save', 'options', 'story', 'map', 'journal', 'boxes']);
    assert.ok(
      section.tab !== undefined || inPlace.has(section.id),
      `${section.id} must navigate or open in place`
    );
  }
});

test('shortcuts within the hub are unique', () => {
  const shortcuts = MENU_SECTIONS.map((s) => s.shortcut);
  assert.equal(new Set(shortcuts).size, shortcuts.length);
});

test('selection wraps at both ends and survives empty lists', () => {
  assert.equal(moveSelection(0, 1, 10), 1);
  assert.equal(moveSelection(9, 1, 10), 0, 'wraps forward');
  assert.equal(moveSelection(0, -1, 10), 9, 'wraps backward');
  assert.equal(moveSelection(3, 0, 10), 3);
  assert.equal(moveSelection(5, 1, 0), 0, 'empty list is safe');
  assert.equal(moveSelection(99, 1, 3), 0, 'out-of-range start is clamped then advanced');
  assert.equal(moveSelection(2, 4, 5), 1, 'large jumps wrap');
});

test('key bindings map to the documented controls', () => {
  assert.equal(resolveKeyAction('Enter'), 'confirm');
  assert.equal(resolveKeyAction('a'), 'confirm');
  assert.equal(resolveKeyAction('Escape'), 'back');
  assert.equal(resolveKeyAction('b'), 'back');
  assert.equal(resolveKeyAction('x'), 'menu');
  assert.equal(resolveKeyAction('e'), 'next', 'shoulder right');
  assert.equal(resolveKeyAction('q'), 'prev', 'shoulder left');
  assert.equal(resolveKeyAction('ArrowUp'), 'up');
  assert.equal(resolveKeyAction('ArrowDown'), 'down');
  assert.equal(resolveKeyAction('F13'), null, 'unknown keys are ignored');
});

test('settings default to a playable, accessible baseline', () => {
  assert.deepEqual(DEFAULT_GAME_SETTINGS, {
    textSpeed: 'normal',
    battleAnimations: true,
    volume: 70,
    soundEffects: true,
    music: true,
    textSize: 'md',
    colourblind: 'off',
    reducedEffects: false,
    autosave: true,
  });
});

test('missing settings fall back, present ones are kept', () => {
  assert.deepEqual(parseGameSettings(null), DEFAULT_GAME_SETTINGS);
  assert.deepEqual(parseGameSettings('not-json'), DEFAULT_GAME_SETTINGS);

  const custom = parseGameSettings(
    JSON.stringify({ textSpeed: 'fast', volume: 30, colourblind: 'deuteranopia' })
  );
  assert.equal(custom.textSpeed, 'fast');
  assert.equal(custom.volume, 30);
  assert.equal(custom.colourblind, 'deuteranopia');
  assert.equal(custom.textSize, 'md', 'unset fields fall back');
});

test('bad setting values are rejected, not trusted', () => {
  const parsed = parseGameSettings(
    JSON.stringify({
      textSpeed: 'warp-speed',
      volume: 900,
      textSize: 'xl',
      colourblind: 'rainbow',
      battleAnimations: 'yes',
    })
  );
  assert.equal(parsed.textSpeed, 'normal');
  assert.equal(parsed.volume, 100, 'volume clamps to 100');
  assert.equal(parsed.textSize, 'md');
  assert.equal(parsed.colourblind, 'off');
  assert.equal(parsed.battleAnimations, true, 'non-boolean falls back');

  const negative = parseGameSettings(JSON.stringify({ volume: -20 }));
  assert.equal(negative.volume, 0, 'volume clamps to 0');
});

test('settings round-trip through storage', () => {
  const settings = { ...DEFAULT_GAME_SETTINGS, textSpeed: 'instant' as const, volume: 12 };
  assert.deepEqual(parseGameSettings(serializeGameSettings(settings)), settings);
});

test('text speed and size maps cover every option', () => {
  assert.deepEqual(Object.keys(TEXT_SPEED_MS), ['slow', 'normal', 'fast', 'instant']);
  assert.equal(TEXT_SPEED_MS.instant, 0, 'instant text has no delay');
  assert.ok(TEXT_SPEED_MS.slow > TEXT_SPEED_MS.normal);
  assert.ok(TEXT_SPEED_MS.normal > TEXT_SPEED_MS.fast);

  assert.deepEqual(Object.keys(TEXT_SIZE_CLASS), ['sm', 'md', 'lg']);
  assert.equal(COLOURBLIND_CLASS.off, '');
  assert.ok(COLOURBLIND_CLASS.deuteranopia.startsWith('cb-'));
});
