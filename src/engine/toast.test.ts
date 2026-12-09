import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyToast, toastDurationMs, TOAST_ERROR_MS, TOAST_SUCCESS_MS } from './toast.ts';

test('classifyToast flags failures and keeps confirmations as success', () => {
  assert.equal(classifyToast('Message not sent. Check your connection.'), 'error');
  assert.equal(classifyToast('Unable to save changes.'), 'error');
  assert.equal(classifyToast('Saved'), 'success');
});

test('errors stay on screen longer', () => {
  assert.equal(toastDurationMs('error'), TOAST_ERROR_MS);
  assert.equal(toastDurationMs('success'), TOAST_SUCCESS_MS);
  assert.ok(TOAST_ERROR_MS > TOAST_SUCCESS_MS);
});
