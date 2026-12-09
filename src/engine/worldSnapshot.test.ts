import test from 'node:test';
import assert from 'node:assert/strict';
import {
  keepIfEqual,
  parseWorldSnapshot,
  serializeWorldSnapshot,
  WORLD_SNAPSHOT_MAX_AGE_MS,
} from './worldSnapshot.ts';

test('snapshot round-trips only whitelisted world fields', () => {
  const json = serializeWorldSnapshot({ shopItems: [{ id: 'a' }], secret: 'x' } as never, 1000);
  assert.ok(json);
  const back = parseWorldSnapshot(json, 2000);
  assert.deepEqual(back, { shopItems: [{ id: 'a' }] });
});

test('stale or malformed snapshots are ignored', () => {
  const json = serializeWorldSnapshot({ guilds: [1] }, 1000)!;
  assert.equal(parseWorldSnapshot(json, 1000 + WORLD_SNAPSHOT_MAX_AGE_MS + 1), null);
  assert.equal(parseWorldSnapshot('{nope', 1), null);
  assert.equal(parseWorldSnapshot(null, 1), null);
  assert.equal(serializeWorldSnapshot({}), null);
});

test('keepIfEqual preserves identity for identical data', () => {
  const a = [{ id: 1 }];
  assert.equal(keepIfEqual(a, [{ id: 1 }]), a);
  const b = [{ id: 2 }];
  assert.equal(keepIfEqual(a, b), b);
});
