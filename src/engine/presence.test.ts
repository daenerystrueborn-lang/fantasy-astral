import test from 'node:test';
import assert from 'node:assert/strict';
import { isPeerTyping, isSeen, shouldSendTyping, TYPING_EXPIRE_MS } from './presence.ts';

test('typing is throttled and ignores empty drafts', () => {
  assert.equal(shouldSendTyping(0, 10_000, 'hi'), true);
  assert.equal(shouldSendTyping(9_000, 10_000, 'hi'), false);
  assert.equal(shouldSendTyping(0, 10_000, '   '), false);
});

test('peer typing expires', () => {
  assert.equal(isPeerTyping(10_000, 12_000), true);
  assert.equal(isPeerTyping(10_000, 10_000 + TYPING_EXPIRE_MS + 1), false);
  assert.equal(isPeerTyping(null, 1), false);
});

test('seen requires a read at or after the last own message', () => {
  assert.equal(isSeen(200, 100), true);
  assert.equal(isSeen(50, 100), false);
  assert.equal(isSeen(null, 100), false);
});
