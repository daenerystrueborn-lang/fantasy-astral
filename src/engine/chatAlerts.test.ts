import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChatNotificationId,
  buildChatNotificationTag,
  decideChatAlert,
  isMentioned,
} from './chatAlerts';

const base = {
  isOwnMessage: false,
  isBlocked: false,
  isNew: true,
  onChatTab: false,
  documentVisible: true,
  viewingThisThread: false,
  alertsEnabled: true,
};

test('ignores own messages, blocked senders, and pre-baseline messages', () => {
  assert.deepEqual(decideChatAlert({ ...base, isOwnMessage: true }), { action: 'ignore' });
  assert.deepEqual(decideChatAlert({ ...base, isBlocked: true }), { action: 'ignore' });
  assert.deepEqual(decideChatAlert({ ...base, isNew: false }), { action: 'ignore' });
});

test('the conversation already on screen never alerts', () => {
  const decision = decideChatAlert({
    ...base,
    onChatTab: true,
    viewingThisThread: true,
  });
  assert.deepEqual(decision, { action: 'ignore' });
});

test('a different conversation inside the chat tab pops silently', () => {
  const decision = decideChatAlert({ ...base, onChatTab: true });
  assert.deepEqual(decision, { action: 'notify', playSound: false, showToast: true });
});

test('elsewhere in the app notifies with sound', () => {
  const decision = decideChatAlert(base);
  assert.deepEqual(decision, { action: 'notify', playSound: true, showToast: true });
});

test('backgrounded app also fires an OS push and suppresses the toast', () => {
  const decision = decideChatAlert({ ...base, documentVisible: false });
  assert.deepEqual(decision, { action: 'notify-and-push', playSound: true, showToast: false });
});

test('muted sources still track unread without popping', () => {
  const decision = decideChatAlert({
    ...base,
    alertsEnabled: false,
    onChatTab: false,
  });
  assert.deepEqual(decision, { action: 'unread-only' });
});

test('own message in an open thread is ignored, not counted unread', () => {
  const decision = decideChatAlert({
    ...base,
    isOwnMessage: true,
    onChatTab: true,
    viewingThisThread: true,
  });
  assert.equal(decision.action, 'ignore');
});

test('notification ids stay stable per message', () => {
  assert.equal(buildChatNotificationId('room1', 'msg9', 111), 'room1-msg9');
  assert.equal(buildChatNotificationId('', '', 111), 'chat-111');
  assert.equal(buildChatNotificationTag('room1'), 'astral-chat-room1');
});

test('mention matching handles case and inner whitespace', () => {
  assert.equal(isMentioned('yo @Aria look', ' Aria '), true);
  assert.equal(isMentioned('hey @ar ia', 'Ar Ia'), true);
  assert.equal(isMentioned('hey @aria there', 'Ar Ia'), true);
  assert.equal(isMentioned('hello there', 'Aria'), false);
  assert.equal(isMentioned('@Aria', ''), false);
});
