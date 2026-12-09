import { normalizeAllowedOrigin } from './apiBase.ts';

export const BEARER_COOKIE_NAME = 'astral_bearer';
export const PERSISTENT_SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 365; // 1 year
export const CSRF_HEADER_NAME = 'X-Requested-With';
export const CSRF_HEADER_VALUE = 'AstralCompanion';
export const CACHED_PROFILE_STORAGE_KEY = 'astral_cached_profile_v1';
export const STORED_SESSION_TOKEN_KEY = 'astral_session_token_v1';

type TokenStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultTokenStorage(): TokenStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * JS-side fallback copy of the session token. Browsers, installed PWAs and TWAs can lose
 * partitioned HttpOnly cookies when the app is swiped away; this lets the next cold start
 * authenticate with an Authorization header instead of signing the person out.
 */
export function readStoredSessionToken(storage: TokenStorage | null = defaultTokenStorage()): string | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORED_SESSION_TOKEN_KEY);
    return isValidBearerTokenValue(raw) ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function writeStoredSessionToken(
  token: string,
  storage: TokenStorage | null = defaultTokenStorage()
): void {
  if (!storage || !isValidBearerTokenValue(token)) return;
  try {
    storage.setItem(STORED_SESSION_TOKEN_KEY, token.trim());
  } catch {
    // storage may be full or blocked
  }
}

export function clearStoredSessionToken(storage: TokenStorage | null = defaultTokenStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(STORED_SESSION_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export type SessionProbeStatus = 'signed_in' | 'signed_out' | 'unreachable';

export interface CachedProfileSnapshot {
  uid: string;
  name: string;
  handle: string;
  level: number;
  pfpUrl: string | null;
  bannerUrl: string | null;
  guildId: string | null;
  guildName: string | null;
  role: string;
  premiumActive: boolean;
  needsRegistration: boolean;
  savedAt: number;
}

export function isValidBearerTokenValue(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return trimmed.length >= 8 && trimmed.length <= 4096 && !/[\r\n\0]/.test(trimmed);
}

export function extractAuthTokenFromPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  for (const key of ['token', 'sessionToken', 'accessToken']) {
    const candidate = record[key];
    if (isValidBearerTokenValue(candidate)) {
      return candidate.trim();
    }
  }
  return null;
}

export function parseCookieHeader(rawCookie?: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!rawCookie || typeof rawCookie !== 'string') return out;
  for (const segment of rawCookie.split(';')) {
    const eqIdx = segment.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = segment.slice(0, eqIdx).trim();
    const rawVal = segment.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

export function extractUpstreamAuthFromRequest(
  authHeader?: string | null,
  cookieHeader?: string | null
): { authorization?: string; cookie?: string } {
  const result: { authorization?: string; cookie?: string } = {};
  const trimmedAuth = typeof authHeader === 'string' ? authHeader.trim() : '';

  if (typeof cookieHeader === 'string' && cookieHeader.trim()) {
    const keptSegments: string[] = [];
    for (const seg of cookieHeader.split(';')) {
      const trimmed = seg.trim();
      if (!trimmed) continue;
      const eqIdx = trimmed.indexOf('=');
      const name = eqIdx > 0 ? trimmed.slice(0, eqIdx).trim() : '';
      if (name === BEARER_COOKIE_NAME) {
        if (!trimmedAuth && !result.authorization) {
          const rawVal = trimmed.slice(eqIdx + 1).trim();
          let decoded = rawVal;
          try {
            decoded = decodeURIComponent(rawVal);
          } catch {
            decoded = rawVal;
          }
          if (isValidBearerTokenValue(decoded)) {
            result.authorization = `Bearer ${decoded.trim()}`;
          }
        }
        continue;
      }
      keptSegments.push(trimmed);
    }
    if (keptSegments.length > 0) {
      result.cookie = keptSegments.join('; ');
    }
  }

  if (trimmedAuth && !/[\r\n\0]/.test(trimmedAuth)) {
    result.authorization = trimmedAuth;
  }

  return result;
}

export function buildPersistentBearerCookie(
  token: string,
  isSecureRequest: boolean,
  maxAgeSec = PERSISTENT_SESSION_MAX_AGE_SEC
): string {
  const clean = token.trim();
  const safeMaxAge = Math.max(60, Math.floor(maxAgeSec));
  const attrs = [
    `${BEARER_COOKIE_NAME}=${encodeURIComponent(clean)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${safeMaxAge}`,
  ];
  if (isSecureRequest) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  return attrs.join('; ');
}

export function buildClearBearerCookie(isSecureRequest: boolean): string {
  const attrs = [
    `${BEARER_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];
  if (isSecureRequest) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  return attrs.join('; ');
}

function isClearingCookie(parts: string[]): boolean {
  for (let i = 1; i < parts.length; i += 1) {
    const p = parts[i];
    const maxAgeMatch = /^max-age\s*=\s*(-?\d+)$/i.exec(p);
    if (maxAgeMatch && Number(maxAgeMatch[1]) <= 0) {
      return true;
    }
    const expiresMatch = /^expires\s*=\s*(.+)$/i.exec(p);
    if (expiresMatch) {
      const ts = Date.parse(expiresMatch[1]);
      if (Number.isFinite(ts) && ts <= Date.now()) {
        return true;
      }
    }
  }
  return false;
}

export function hardenUpstreamSetCookie(
  rawCookie: string,
  isSecureRequest: boolean,
  defaultMaxAgeSec = PERSISTENT_SESSION_MAX_AGE_SEC
): string {
  const rawParts = rawCookie
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);
  if (rawParts.length === 0) return '';

  const nameValue = rawParts[0];
  const clearing = isClearingCookie(rawParts);
  const attrs = rawParts.slice(1).filter(
    (p) =>
      !/^domain=/i.test(p) &&
      !/^samesite=/i.test(p) &&
      !/^secure$/i.test(p) &&
      !/^partitioned$/i.test(p) &&
      !/^httponly$/i.test(p)
  );

  if (!attrs.some((p) => /^path=/i.test(p))) {
    attrs.push('Path=/');
  }
  attrs.push('HttpOnly');

  const hasLifetime = attrs.some((p) => /^(max-age|expires)=/i.test(p));
  if (!clearing && !hasLifetime) {
    attrs.push(`Max-Age=${Math.max(60, Math.floor(defaultMaxAgeSec))}`);
  }

  if (isSecureRequest) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }

  return [nameValue, ...attrs].join('; ');
}

export function buildClientCsrfHeaders(
  requestUrl: string,
  method: string,
  currentOrigin?: string | null
): Record<string, string> {
  const upper = String(method || 'GET').toUpperCase();
  if (upper === 'GET' || upper === 'HEAD' || upper === 'OPTIONS') {
    return {};
  }
  const trimmedUrl = String(requestUrl || '').trim();
  if (!trimmedUrl.startsWith('http://') && !trimmedUrl.startsWith('https://')) {
    return { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE };
  }
  const baseOrigin =
    typeof currentOrigin === 'string' && currentOrigin.trim()
      ? currentOrigin.trim()
      : typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
  if (!baseOrigin) {
    return {};
  }
  try {
    if (new URL(trimmedUrl).origin === new URL(baseOrigin).origin) {
      return { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE };
    }
  } catch {
    return {};
  }
  return {};
}

export function isCookieCsrfRequestAllowed(opts: {
  method: string;
  origin?: string | null;
  host?: string | null;
  forwardedHost?: string | null;
  requestedWith?: string | null;
  hasExplicitAuthorization: boolean;
  hasCookieHeader: boolean;
  allowedOrigins: Set<string>;
}): boolean {
  const upper = opts.method.toUpperCase();
  if (upper === 'GET' || upper === 'HEAD' || upper === 'OPTIONS') {
    return true;
  }
  if (!opts.hasCookieHeader || opts.hasExplicitAuthorization) {
    return true;
  }
  if (String(opts.requestedWith ?? '').trim() === CSRF_HEADER_VALUE) {
    return true;
  }
  const normalizedOrigin = normalizeAllowedOrigin(opts.origin);
  if (normalizedOrigin) {
    if (opts.allowedOrigins.has(normalizedOrigin)) {
      return true;
    }
    try {
      const originHost = new URL(normalizedOrigin).host.toLowerCase();
      const targetHosts = [opts.forwardedHost, opts.host]
        .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
        .flatMap((h) => h.split(',').map((s) => s.trim().toLowerCase()));
      if (targetHosts.includes(originHost)) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export function resolveSessionSyncAction(opts: {
  forceSignedIn?: boolean;
  probeStatus: SessionProbeStatus;
  wasSignedIn: boolean;
  hasCachedProfile: boolean;
}): 'signed_in' | 'keep_cached' | 'clear' {
  if (opts.forceSignedIn === false) return 'clear';
  if (opts.forceSignedIn === true) return 'signed_in';
  if (opts.probeStatus === 'signed_in') return 'signed_in';
  if (opts.probeStatus === 'signed_out') return 'clear';
  return opts.wasSignedIn || opts.hasCachedProfile ? 'keep_cached' : 'clear';
}

function isSafeHttpUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseCachedProfileSnapshot(raw: string | null): CachedProfileSnapshot | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data !== 'object') return null;
    const uid = typeof data.uid === 'string' ? data.uid.trim().slice(0, 80) : '';
    if (!uid) return null;
    const name = typeof data.name === 'string' ? data.name.trim().slice(0, 64) : 'Adventurer';
    const handle = typeof data.handle === 'string' ? data.handle.trim().slice(0, 64) : '';
    const level =
      typeof data.level === 'number' && Number.isFinite(data.level) && data.level >= 1
        ? Math.min(9999, Math.floor(data.level))
        : 1;
    const pfpUrl = isSafeHttpUrl(data.pfpUrl) ? data.pfpUrl.trim() : null;
    const bannerUrl = isSafeHttpUrl(data.bannerUrl) ? data.bannerUrl.trim() : null;
    const guildId = typeof data.guildId === 'string' && data.guildId.trim() ? data.guildId.trim().slice(0, 80) : null;
    const guildName =
      typeof data.guildName === 'string' && data.guildName.trim() ? data.guildName.trim().slice(0, 80) : null;
    const role = typeof data.role === 'string' ? data.role.trim().slice(0, 32) : 'player';
    const savedAt =
      typeof data.savedAt === 'number' && Number.isFinite(data.savedAt) ? data.savedAt : Date.now();
    return {
      uid,
      name: name || 'Adventurer',
      handle,
      level,
      pfpUrl,
      bannerUrl,
      guildId,
      guildName,
      role: role || 'player',
      premiumActive: Boolean(data.premiumActive),
      needsRegistration: Boolean(data.needsRegistration),
      savedAt,
    };
  } catch {
    return null;
  }
}

export function serializeCachedProfileSnapshot(
  snapshot: Omit<CachedProfileSnapshot, 'savedAt'>
): string {
  const clean: CachedProfileSnapshot = {
    uid: snapshot.uid.trim().slice(0, 80),
    name: (snapshot.name || 'Adventurer').trim().slice(0, 64),
    handle: (snapshot.handle || '').trim().slice(0, 64),
    level: Number.isFinite(snapshot.level) && snapshot.level >= 1 ? Math.floor(snapshot.level) : 1,
    pfpUrl: isSafeHttpUrl(snapshot.pfpUrl) ? snapshot.pfpUrl.trim() : null,
    bannerUrl: isSafeHttpUrl(snapshot.bannerUrl) ? snapshot.bannerUrl.trim() : null,
    guildId: snapshot.guildId ? snapshot.guildId.trim().slice(0, 80) : null,
    guildName: snapshot.guildName ? snapshot.guildName.trim().slice(0, 80) : null,
    role: (snapshot.role || 'player').trim().slice(0, 32),
    premiumActive: Boolean(snapshot.premiumActive),
    needsRegistration: Boolean(snapshot.needsRegistration),
    savedAt: Date.now(),
  };
  return JSON.stringify(clean);
}
