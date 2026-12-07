import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAllowedOrigins,
  normalizeAllowedOrigin,
  normalizeConfiguredApiBase,
  resolveAppApiUrl,
} from './apiBase.ts';

test('normalizeConfiguredApiBase accepts http(s) origins and rejects invalid or non-http values', () => {
  assert.equal(
    normalizeConfiguredApiBase('https://astral-app.onrender.com/some/path'),
    'https://astral-app.onrender.com'
  );
  assert.equal(normalizeConfiguredApiBase('http://localhost:3000/'), 'http://localhost:3000');
  assert.equal(normalizeConfiguredApiBase('javascript:alert(1)'), '');
  assert.equal(normalizeConfiguredApiBase('   '), '');
  assert.equal(normalizeConfiguredApiBase(undefined), '');
});

test('resolveAppApiUrl preserves relative paths without configured base and prefixes when configured', () => {
  assert.equal(resolveAppApiUrl('/api/emotes?q=cat', ''), '/api/emotes?q=cat');
  assert.equal(resolveAppApiUrl('api/player-styles', null), '/api/player-styles');
  assert.equal(
    resolveAppApiUrl('/bot-proxy/api/season', 'https://astral-app.onrender.com/'),
    'https://astral-app.onrender.com/bot-proxy/api/season'
  );
  assert.equal(
    resolveAppApiUrl('https://pokeapi.co/api/v2/pokemon/1', 'https://astral-app.onrender.com'),
    'https://pokeapi.co/api/v2/pokemon/1'
  );
});

test('buildAllowedOrigins includes alien-gambit.onrender.com, normalizes env entries, and rejects wildcards', () => {
  const origins = buildAllowedOrigins({
    appUrl: 'https://example.run.app/trailing/',
    extraOriginsRaw: 'https://custom.example.com/path, *, javascript:alert(1), capacitor://localhost',
  });
  assert.equal(origins.has('https://alien-gambit.onrender.com'), true);
  assert.equal(origins.has('https://example.run.app'), true);
  assert.equal(origins.has('https://custom.example.com'), true);
  assert.equal(origins.has('capacitor://localhost'), true);
  assert.equal(origins.has('*'), false);
  assert.equal(origins.has('https://evil.example.com'), false);
  assert.equal(normalizeAllowedOrigin('https://alien-gambit.onrender.com/'), 'https://alien-gambit.onrender.com');
  assert.equal(normalizeAllowedOrigin('*'), '');
});
