import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSeenDex,
  markDexSeen,
  resetSeenDexCacheForTests,
  subscribeSeenDex,
} from './dexSeen';

interface FakeStorage {
  data: Record<string, string>;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function installStorage(seed?: Record<string, string>): FakeStorage {
  const store: FakeStorage = {
    data: { ...(seed ?? {}) },
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(store.data, key) ? store.data[key] : null;
    },
    setItem(key, value) {
      store.data[key] = value;
    },
  };
  (globalThis as { localStorage?: unknown }).localStorage = store;
  return store;
}

test('missing or corrupt storage starts from an empty list', () => {
  installStorage();
  resetSeenDexCacheForTests();
  assert.deepEqual(getSeenDex(), []);

  installStorage({ astral_pokemon_seen_v1: 'not-json' });
  resetSeenDexCacheForTests();
  assert.deepEqual(getSeenDex(), []);

  installStorage({ astral_pokemon_seen_v1: JSON.stringify([3, 'x', -1, 25, 25, 4.5]) });
  resetSeenDexCacheForTests();
  assert.deepEqual(getSeenDex(), [3, 25], 'keeps valid ids, dedupes, drops junk');
});

test('marking a species persists it and skips duplicates', () => {
  const store = installStorage();
  resetSeenDexCacheForTests();

  markDexSeen(7);
  markDexSeen(7);
  markDexSeen(0);
  markDexSeen(-4);
  markDexSeen(1.5);

  assert.deepEqual(getSeenDex(), [7]);
  assert.deepEqual(JSON.parse(store.data['astral_pokemon_seen_v1']), [7]);
});

test('subscribers are notified only when the list grows', () => {
  installStorage();
  resetSeenDexCacheForTests();

  let ticks = 0;
  const unsubscribe = subscribeSeenDex(() => {
    ticks += 1;
  });

  markDexSeen(523);
  markDexSeen(523);
  assert.equal(ticks, 1, 'duplicate marks must not re-render subscribers');

  unsubscribe();
  markDexSeen(150);
  assert.equal(ticks, 1, 'unsubscribed listeners stop firing');
  assert.deepEqual(getSeenDex(), [523, 150]);
});
