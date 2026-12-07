import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAssetLinksPayload,
  normalizeAndroidPackageName,
  normalizeSha256Fingerprint,
  parseSha256Fingerprints,
} from './twa';

test('normalizeAndroidPackageName accepts valid package IDs and falls back safely', () => {
  assert.equal(normalizeAndroidPackageName('com.astralfantasy.twa'), 'com.astralfantasy.twa');
  assert.equal(normalizeAndroidPackageName('io.astral.rpg_app'), 'io.astral.rpg_app');
  assert.equal(normalizeAndroidPackageName('invalid'), 'com.astralfantasy.twa');
  assert.equal(normalizeAndroidPackageName(''), 'com.astralfantasy.twa');
});

test('normalizeSha256Fingerprint normalizes compact hex and colon-delimited fingerprints', () => {
  const compact = 'a1'.repeat(32);
  const expected = Array.from({ length: 32 }, () => 'A1').join(':');
  assert.equal(normalizeSha256Fingerprint(compact), expected);
  assert.equal(normalizeSha256Fingerprint(expected.toLowerCase()), expected);
  assert.equal(normalizeSha256Fingerprint('not-a-fingerprint'), null);
});

test('parseSha256Fingerprints deduplicates and falls back to placeholder when empty', () => {
  const fp1 = Array.from({ length: 32 }, () => 'AB').join(':');
  const fp2 = 'cd'.repeat(32);
  const parsed = parseSha256Fingerprints(`${fp1}, ${fp1.toLowerCase()}, ${fp2}, bad`);
  assert.deepEqual(parsed, [fp1, Array.from({ length: 32 }, () => 'CD').join(':')]);

  const fallback = parseSha256Fingerprints('');
  assert.equal(fallback.length, 1);
  assert.match(fallback[0], /^00:/);
});

test('buildAssetLinksPayload emits valid Android TWA assetlinks JSON structure', () => {
  const fp = Array.from({ length: 32 }, () => '1F').join(':');
  const payload = buildAssetLinksPayload({
    packageName: 'com.astral.companion',
    fingerprintsRaw: fp,
  });
  assert.equal(payload.length, 1);
  assert.deepEqual(payload[0].relation, ['delegate_permission/common.handle_all_urls']);
  assert.equal(payload[0].target.namespace, 'android_app');
  assert.equal(payload[0].target.package_name, 'com.astral.companion');
  assert.deepEqual(payload[0].target.sha256_cert_fingerprints, [fp]);
});
