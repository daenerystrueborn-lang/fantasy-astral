import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BEARER_COOKIE_NAME,
  buildClearBearerCookie,
  buildClientCsrfHeaders,
  buildPersistentBearerCookie,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
  extractAuthTokenFromPayload,
  extractUpstreamAuthFromRequest,
  hardenUpstreamSetCookie,
  isCookieCsrfRequestAllowed,
  parseCachedProfileSnapshot,
  PERSISTENT_SESSION_MAX_AGE_SEC,
  resolveSessionSyncAction,
  serializeCachedProfileSnapshot,
} from './sessionPersistence.ts';

test('buildPersistentBearerCookie emits long-lived HttpOnly cookie for HTTPS cross-origin and HTTP dev', () => {
  const httpsCookie = buildPersistentBearerCookie('tok_abc123456789', true);
  assert.match(httpsCookie, new RegExp(`^${BEARER_COOKIE_NAME}=tok_abc123456789;`));
  assert.ok(httpsCookie.includes('HttpOnly'));
  assert.ok(httpsCookie.includes('Path=/'));
  assert.ok(httpsCookie.includes(`Max-Age=${PERSISTENT_SESSION_MAX_AGE_SEC}`));
  assert.ok(httpsCookie.includes('Secure'));
  assert.ok(httpsCookie.includes('SameSite=None'));
  assert.ok(httpsCookie.includes('Partitioned'));

  const httpCookie = buildPersistentBearerCookie('tok_abc123456789', false);
  assert.ok(httpCookie.includes('HttpOnly'));
  assert.ok(httpCookie.includes('SameSite=Lax'));
  assert.ok(!httpCookie.includes('Secure'));
  assert.ok(!httpCookie.includes('SameSite=None'));

  const cleared = buildClearBearerCookie(true);
  assert.ok(cleared.includes('Max-Age=0'));
  assert.ok(cleared.includes('SameSite=None'));
  assert.ok(cleared.includes('Secure'));
});

test('extractUpstreamAuthFromRequest promotes astral_bearer cookie to Bearer header and strips it from upstream Cookie', () => {
  const extracted = extractUpstreamAuthFromRequest(
    undefined,
    `sid=upstream123; ${BEARER_COOKIE_NAME}=my_secret_tok_987654; theme=gold`
  );
  assert.equal(extracted.authorization, 'Bearer my_secret_tok_987654');
  assert.equal(extracted.cookie, 'sid=upstream123; theme=gold');

  const explicitWins = extractUpstreamAuthFromRequest(
    'Bearer explicit_header_tok',
    `${BEARER_COOKIE_NAME}=cookie_tok_123456`
  );
  assert.equal(explicitWins.authorization, 'Bearer explicit_header_tok');
  assert.equal(explicitWins.cookie, undefined);
});

test('hardenUpstreamSetCookie upgrades volatile SameSite=Lax cookies to persistent cross-origin HttpOnly cookies on HTTPS', () => {
  const hardened = hardenUpstreamSetCookie(
    'astral_sid=xyz123; Domain=astral-bot.up.railway.app; Path=/; SameSite=Lax',
    true
  );
  assert.ok(!/domain=/i.test(hardened));
  assert.ok(hardened.includes('HttpOnly'));
  assert.ok(hardened.includes(`Max-Age=${PERSISTENT_SESSION_MAX_AGE_SEC}`));
  assert.ok(hardened.includes('Secure'));
  assert.ok(hardened.includes('SameSite=None'));
  assert.ok(hardened.includes('Partitioned'));

  const logoutCookie = hardenUpstreamSetCookie(
    'astral_sid=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    true
  );
  assert.ok(logoutCookie.includes('Max-Age=0'));
  assert.ok(!logoutCookie.includes(`Max-Age=${PERSISTENT_SESSION_MAX_AGE_SEC}`));
});

test('isCookieCsrfRequestAllowed verifies Origin or custom header on cookie-authenticated mutations', () => {
  const allowed = new Set(['https://localhost', 'https://alien-gambit.onrender.com']);
  assert.equal(
    isCookieCsrfRequestAllowed({
      method: 'GET',
      origin: 'https://evil.example',
      hasExplicitAuthorization: false,
      hasCookieHeader: true,
      allowedOrigins: allowed,
    }),
    true
  );
  assert.equal(
    isCookieCsrfRequestAllowed({
      method: 'POST',
      origin: 'https://evil.example',
      host: 'alien-gambit.onrender.com',
      hasExplicitAuthorization: false,
      hasCookieHeader: true,
      allowedOrigins: allowed,
    }),
    false
  );
  assert.equal(
    isCookieCsrfRequestAllowed({
      method: 'POST',
      origin: 'https://localhost',
      host: 'alien-gambit.onrender.com',
      hasExplicitAuthorization: false,
      hasCookieHeader: true,
      allowedOrigins: allowed,
    }),
    true
  );
  assert.equal(
    isCookieCsrfRequestAllowed({
      method: 'POST',
      origin: null,
      requestedWith: CSRF_HEADER_VALUE,
      hasExplicitAuthorization: false,
      hasCookieHeader: true,
      allowedOrigins: allowed,
    }),
    true
  );
});

test('resolveSessionSyncAction preserves cached sign-in during network outages and only clears on explicit sign-out', () => {
  assert.equal(
    resolveSessionSyncAction({
      probeStatus: 'unreachable',
      wasSignedIn: false,
      hasCachedProfile: true,
    }),
    'keep_cached'
  );
  assert.equal(
    resolveSessionSyncAction({
      probeStatus: 'unreachable',
      wasSignedIn: true,
      hasCachedProfile: false,
    }),
    'keep_cached'
  );
  assert.equal(
    resolveSessionSyncAction({
      probeStatus: 'signed_out',
      wasSignedIn: true,
      hasCachedProfile: true,
    }),
    'clear'
  );
  assert.equal(
    resolveSessionSyncAction({
      forceSignedIn: false,
      probeStatus: 'signed_in',
      wasSignedIn: true,
      hasCachedProfile: true,
    }),
    'clear'
  );
});

test('cached profile snapshot stores only safe display fields and rejects unsafe URLs', () => {
  const serialized = serializeCachedProfileSnapshot({
    uid: 'hunter_42',
    name: 'Shadow',
    handle: 'shadow',
    level: 55,
    pfpUrl: 'javascript:alert(1)',
    bannerUrl: 'https://example.com/banner.png',
    guildId: 'g1',
    guildName: 'Vanguard',
    role: 'player',
    premiumActive: true,
    needsRegistration: false,
  });
  const parsed = parseCachedProfileSnapshot(serialized);
  assert.ok(parsed);
  assert.equal(parsed.uid, 'hunter_42');
  assert.equal(parsed.pfpUrl, null);
  assert.equal(parsed.bannerUrl, 'https://example.com/banner.png');
  assert.equal(parseCachedProfileSnapshot('not-json'), null);
});

test('buildClientCsrfHeaders omits header on GETs and cross-origin Capacitor calls, sets it on same-origin writes', () => {
  assert.deepEqual(
    buildClientCsrfHeaders('/bot-proxy/api/guilds', 'GET', 'https://alien-gambit.onrender.com'),
    {}
  );
  assert.deepEqual(
    buildClientCsrfHeaders(
      'https://alien-gambit.onrender.com/bot-proxy/api/guilds',
      'GET',
      'https://localhost'
    ),
    {}
  );
  assert.deepEqual(
    buildClientCsrfHeaders('/bot-proxy/api/auth/logout', 'POST', 'https://alien-gambit.onrender.com'),
    { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE }
  );
  assert.deepEqual(
    buildClientCsrfHeaders(
      'https://alien-gambit.onrender.com/bot-proxy/api/auth/logout',
      'POST',
      'https://alien-gambit.onrender.com'
    ),
    { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE }
  );
  assert.deepEqual(
    buildClientCsrfHeaders(
      'https://alien-gambit.onrender.com/bot-proxy/api/auth/logout',
      'POST',
      'https://localhost'
    ),
    {}
  );
});

test('extractAuthTokenFromPayload reads token/sessionToken/accessToken and rejects malformed values', () => {
  assert.equal(extractAuthTokenFromPayload({ token: 'tok_abcdef123456' }), 'tok_abcdef123456');
  assert.equal(extractAuthTokenFromPayload({ sessionToken: 'sess_1234567890' }), 'sess_1234567890');
  assert.equal(extractAuthTokenFromPayload({ accessToken: 'acc_9876543210' }), 'acc_9876543210');
  assert.equal(extractAuthTokenFromPayload({ token: 'short' }), null);
  assert.equal(extractAuthTokenFromPayload({ token: 'bad\r\ninjection123' }), null);
  assert.equal(extractAuthTokenFromPayload(null), null);
});

import {
  clearStoredSessionToken,
  readStoredSessionToken,
  STORED_SESSION_TOKEN_KEY,
  writeStoredSessionToken,
} from './sessionPersistence.ts';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

test('stored session token survives write/read and is removed on clear', () => {
  const store = memoryStorage();
  assert.equal(readStoredSessionToken(store), null);
  writeStoredSessionToken('  tok_abcdefgh12345  ', store);
  assert.equal(store.getItem(STORED_SESSION_TOKEN_KEY), 'tok_abcdefgh12345');
  assert.equal(readStoredSessionToken(store), 'tok_abcdefgh12345');
  clearStoredSessionToken(store);
  assert.equal(readStoredSessionToken(store), null);
});

test('stored session token rejects invalid values', () => {
  const store = memoryStorage();
  writeStoredSessionToken('short', store);
  writeStoredSessionToken('bad\nvalue12345', store);
  assert.equal(readStoredSessionToken(store), null);
});
