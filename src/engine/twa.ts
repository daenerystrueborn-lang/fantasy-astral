export interface DigitalAssetLinkEntry {
  relation: string[];
  target: {
    namespace: 'android_app';
    package_name: string;
    sha256_cert_fingerprints: string[];
  };
}

const DEFAULT_PACKAGE_NAME = 'com.astralfantasy.twa';
const DEFAULT_PLACEHOLDER_SHA256 =
  '00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00';

const ANDROID_PACKAGE_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;
const SHA256_COLON_RE = /^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/;
const SHA256_HEX_RE = /^[0-9A-Fa-f]{64}$/;

export function normalizeAndroidPackageName(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (trimmed && ANDROID_PACKAGE_RE.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_PACKAGE_NAME;
}

export function normalizeSha256Fingerprint(raw: string): string | null {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return null;
  if (SHA256_COLON_RE.test(trimmed)) {
    return trimmed;
  }
  const compact = trimmed.replace(/[:\s-]/g, '');
  if (SHA256_HEX_RE.test(compact)) {
    return compact.match(/.{2}/g)!.join(':');
  }
  return null;
}

export function parseSha256Fingerprints(raw?: string | null): string[] {
  if (!raw || !raw.trim()) {
    return [DEFAULT_PLACEHOLDER_SHA256];
  }
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const part of raw.split(',')) {
    const normalized = normalizeSha256Fingerprint(part);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      valid.push(normalized);
    }
  }
  return valid.length > 0 ? valid : [DEFAULT_PLACEHOLDER_SHA256];
}

export function buildAssetLinksPayload(opts?: {
  packageName?: string | null;
  fingerprintsRaw?: string | null;
}): DigitalAssetLinkEntry[] {
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: normalizeAndroidPackageName(opts?.packageName),
        sha256_cert_fingerprints: parseSha256Fingerprints(opts?.fingerprintsRaw),
      },
    },
  ];
}
