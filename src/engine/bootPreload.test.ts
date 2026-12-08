import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectBootPreloadImageUrls,
  computeBootProgressPercent,
  resolveFreshestDmCandidate,
} from './bootPreload.ts';

test('resolveFreshestDmCandidate prioritizes verified server UID over stale frozen Firestore chatProfile', () => {
  const resolved = resolveFreshestDmCandidate([
    {
      source: 'firestore_profile',
      firebaseUid: 'old_deleted_anon_uid',
      updatedAtMs: 1_000,
      displayName: 'Kael',
      avatarUrl: 'https://example.com/old.png',
      allowPrivateDms: true,
    },
    {
      source: 'server_verified',
      firebaseUid: 'new_phone_anon_uid',
      updatedAtMs: 5_000,
      displayName: 'Kael',
      avatarUrl: 'https://example.com/new.png',
      allowPrivateDms: true,
    },
  ]);
  assert.ok(resolved);
  assert.equal(resolved.firebaseUid, 'new_phone_anon_uid');
  assert.equal(resolved.source, 'server_verified');
  assert.equal(resolved.avatarUrl, 'https://example.com/new.png');
});

test('resolveFreshestDmCandidate picks newer live Global Chat UID when backend directory is unavailable', () => {
  const resolved = resolveFreshestDmCandidate([
    {
      source: 'firestore_profile',
      firebaseUid: 'stale_browser_uid',
      updatedAtMs: 10_000,
      displayName: 'Nova',
      allowPrivateDms: true,
    },
    {
      source: 'global_live',
      firebaseUid: 'fresh_apk_uid',
      updatedAtMs: 25_000,
      displayName: 'Nova',
    },
  ]);
  assert.ok(resolved);
  assert.equal(resolved.firebaseUid, 'fresh_apk_uid');
  assert.equal(resolved.source, 'global_live');
});

test('resolveFreshestDmCandidate respects explicit preferred UID and preserves DM-disabled privacy flag', () => {
  const resolved = resolveFreshestDmCandidate([
    {
      source: 'preferred',
      firebaseUid: 'tapped_sender_uid',
      updatedAtMs: 500,
    },
    {
      source: 'firestore_profile',
      firebaseUid: 'stale_uid',
      updatedAtMs: 1_000,
      displayName: 'Astra',
      allowPrivateDms: false,
      isProtectedStaff: true,
    },
  ]);
  assert.ok(resolved);
  assert.equal(resolved.firebaseUid, 'tapped_sender_uid');
  assert.equal(resolved.allowPrivateDms, false);
  assert.equal(resolved.isProtectedStaff, true);
});

test('resolveFreshestDmCandidate falls back to direct_user Firebase UID for notification deep links', () => {
  const resolved = resolveFreshestDmCandidate([
    {
      source: 'direct_user',
      firebaseUid: 'bFGZc5wlJRZDU49ff1dBS4yqUYE2',
      updatedAtMs: 3_000,
      displayName: 'Iris',
    },
  ]);
  assert.ok(resolved);
  assert.equal(resolved.firebaseUid, 'bFGZc5wlJRZDU49ff1dBS4yqUYE2');
  assert.equal(resolved.displayName, 'Iris');
});

test('collectBootPreloadImageUrls deduplicates, skips unsafe URLs, and respects maxImages', () => {
  const urls = collectBootPreloadImageUrls({
    localHeroUrls: ['/assets/hero1.jpeg', '/assets/hero1.jpeg'],
    playerAvatarUrl: 'javascript:alert(1)',
    playerBannerUrl: 'data:image/png;base64,abc',
    seasonRosterUrls: ['https://cdn.example.com/a.png', '//evil.example.com/x.png'],
    shopItemUrls: ['https://cdn.example.com/b.png', 'https://cdn.example.com/a.png'],
    guildUrls: ['https://cdn.example.com/c.png'],
    leaderboardAvatarUrls: ['https://cdn.example.com/d.png'],
    maxImages: 4,
  });
  assert.deepEqual(urls, [
    '/assets/hero1.jpeg',
    'https://cdn.example.com/a.png',
    'https://cdn.example.com/b.png',
    'https://cdn.example.com/c.png',
  ]);
});

test('computeBootProgressPercent progresses smoothly from 10% to 100%', () => {
  assert.equal(
    computeBootProgressPercent({
      worldReady: false,
      fontsReady: false,
      chunksReady: false,
      loadedImages: 0,
      totalImages: 10,
    }),
    10
  );
  assert.equal(
    computeBootProgressPercent({
      worldReady: true,
      fontsReady: true,
      chunksReady: false,
      loadedImages: 5,
      totalImages: 10,
    }),
    75
  );
  assert.equal(
    computeBootProgressPercent({
      worldReady: true,
      fontsReady: true,
      chunksReady: true,
      loadedImages: 10,
      totalImages: 10,
    }),
    100
  );
});
