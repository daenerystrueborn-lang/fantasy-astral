import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllUnreadChat,
  clearUnreadChat,
  countUnreadNotifications,
  incrementUnreadChat,
  loadUnreadChatMapFromStorage,
  totalUnreadChatCount,
  loadNotificationsFromStorage,
  markAllNotificationsRead,
  markNotificationRead,
  pushAppNotification,
  syncQuestReadyNotifications,
  type AppNotification,
} from './notifications';

test('pushAppNotification deduplicates by id, sorts newest first, and caps max items', () => {
  const n1: AppNotification = {
    id: 'n1',
    kind: 'dm',
    title: 'DM from Aria',
    body: 'Hey!',
    createdAtMs: 1000,
    read: false,
  };
  const n2: AppNotification = {
    id: 'n2',
    kind: 'mention',
    title: 'Mention in #global',
    body: '@Test',
    createdAtMs: 2000,
    read: false,
  };
  const n3: AppNotification = {
    id: 'n3',
    kind: 'level',
    title: 'Level Up',
    body: 'Reached Level 5',
    createdAtMs: 3000,
    read: true,
  };

  let list = pushAppNotification([], n1, 2);
  list = pushAppNotification(list, n2, 2);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'n2');

  list = pushAppNotification(list, n3, 2);
  assert.equal(list.length, 2);
  assert.deepEqual(
    list.map((i) => i.id),
    ['n3', 'n2']
  );

  // Deduplicating updates existing record cleanly
  list = pushAppNotification(list, { ...n2, title: 'Updated Mention' }, 2);
  assert.equal(list.length, 2);
  assert.equal(list[1].title, 'Updated Mention');
});

test('markNotificationRead, markAllNotificationsRead, and countUnreadNotifications work accurately', () => {
  const list: AppNotification[] = [
    { id: 'a', kind: 'dm', title: 'A', body: '1', createdAtMs: 10, read: false },
    { id: 'b', kind: 'quest', title: 'B', body: '2', createdAtMs: 20, read: false },
    { id: 'c', kind: 'system', title: 'C', body: '3', createdAtMs: 30, read: true },
  ];
  assert.equal(countUnreadNotifications(list), 2);
  const afterOne = markNotificationRead(list, 'a');
  assert.equal(countUnreadNotifications(afterOne), 1);
  const afterAll = markAllNotificationsRead(afterOne);
  assert.equal(countUnreadNotifications(afterAll), 0);
});

test('loadNotificationsFromStorage handles malformed JSON safely', () => {
  assert.deepEqual(loadNotificationsFromStorage('not-json'), []);
  const loaded = loadNotificationsFromStorage(
    JSON.stringify([
      { id: '1', kind: 'dm', title: 'Hi', body: 'World', createdAtMs: 500, read: false },
      { id: '', title: 'Invalid' },
    ])
  );
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, '1');
});

test('syncQuestReadyNotifications adds ready quests and marks claimed ones read', () => {
  const quests = [
    {
      id: 'q1',
      name: 'Slay Goblins',
      desc: 'Hunt 5',
      track: 'combat',
      current: 5,
      goal: 5,
      claimed: false,
      ready: true,
      rewardLabel: '500 Solars',
    },
  ];
  const added = syncQuestReadyNotifications([], quests, 999);
  assert.equal(added.length, 1);
  assert.equal(added[0].id, 'quest-ready-q1');
  assert.equal(added[0].read, false);

  const afterClaim = syncQuestReadyNotifications(
    added,
    [{ ...quests[0], claimed: true, ready: false }],
    1000
  );
  assert.equal(afterClaim[0].read, true);
});

test('unread chat map increments, clears per thread, and totals correctly', () => {
  let map = loadUnreadChatMapFromStorage(null);
  assert.deepEqual(map, {});

  map = incrementUnreadChat(map, 'global');
  map = incrementUnreadChat(map, 'global');
  map = incrementUnreadChat(map, 'roomA');
  assert.equal(map.global, 2);
  assert.equal(map.roomA, 1);
  assert.equal(totalUnreadChatCount(map), 3);

  map = clearUnreadChat(map, 'global');
  assert.equal(map.global, undefined);
  assert.equal(totalUnreadChatCount(map), 1);

  map = incrementUnreadChat(map, '');
  assert.equal(totalUnreadChatCount(map), 1, 'blank thread keys are ignored');
});

test('unread chat map survives storage round-trip and drops junk', () => {
  const loaded = loadUnreadChatMapFromStorage(
    JSON.stringify({ global: 4, roomA: 0, roomB: 'nope', '': 9, roomC: 900 })
  );
  assert.deepEqual(loaded, { global: 4, roomC: 900 });
  assert.deepEqual(loadUnreadChatMapFromStorage(JSON.stringify({ roomD: 5000 })), {
    roomD: 999,
  });
  assert.deepEqual(loadUnreadChatMapFromStorage('not-json'), {});
  assert.deepEqual(loadUnreadChatMapFromStorage(JSON.stringify([1, 2])), {});
  assert.deepEqual(clearAllUnreadChat(), {});
});
