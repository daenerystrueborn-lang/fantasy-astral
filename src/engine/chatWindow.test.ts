import test from 'node:test';
import assert from 'node:assert/strict';
import { computeWindow, findUnreadAnchorId, readLastRead, writeLastRead } from './chatWindow.ts';

test('computeWindow keeps the newest messages and reports hidden count', () => {
  const items = Array.from({ length: 100 }, (_, i) => i);
  const { visible, hiddenCount } = computeWindow(items, 40);
  assert.equal(visible.length, 40);
  assert.equal(visible[0], 60);
  assert.equal(hiddenCount, 60);
  assert.deepEqual(computeWindow([1, 2], 40), { visible: [1, 2], hiddenCount: 0 });
});

test('findUnreadAnchorId skips own messages and read history', () => {
  const msgs = [
    { id: 'a', createdAtMs: 10, own: false },
    { id: 'b', createdAtMs: 20, own: true },
    { id: 'c', createdAtMs: 30, own: false },
  ];
  assert.equal(findUnreadAnchorId(msgs, 15, (m) => m.own), 'c');
  assert.equal(findUnreadAnchorId(msgs, 0, (m) => m.own), null);
  assert.equal(findUnreadAnchorId(msgs, 30, (m) => m.own), null);
});

test('last read marker only moves forward', () => {
  const map = new Map<string, string>();
  const store = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
  writeLastRead('r1', 100, store);
  writeLastRead('r1', 50, store);
  assert.equal(readLastRead('r1', store), 100);
  assert.equal(readLastRead('other', store), 0);
});
