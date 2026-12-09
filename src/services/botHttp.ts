import { DEFAULT_BOT_API_URL, type PublicPlayerProfile } from '../data/botData';
import { resolveAppApiUrl } from '../engine/apiBase';
import { buildClientCsrfHeaders, readStoredSessionToken } from '../engine/sessionPersistence';
import { loadNativeSessionToken } from './nativeSession';
import { adoptRestoredToken, ensureNativeSessionRestored, getAuthToken, setAuthToken } from './botSession';
import { isValidBotUrl } from '../engine/gameRules';

export class ApiRequestError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

export function cleanBaseUrl(baseUrl?: string): string {
  const candidate = (baseUrl ?? DEFAULT_BOT_API_URL).trim().replace(/\/+$/, '');
  if (candidate && isValidBotUrl(candidate)) return candidate;
  return DEFAULT_BOT_API_URL;
}

export function newIdempotencyKey(): string {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Secure random generator is unavailable.');
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export interface CacheEntry {
  freshUntil: number;
  staleUntil: number;
  data: unknown;
}

export const PUBLIC_FRESH_TTL_MS = 60_000;

export const PUBLIC_STALE_TTL_MS = 600_000;

export const responseCache = new Map<string, CacheEntry>();

export const inFlightGets = new Map<string, Promise<unknown>>();

export function invalidateBotWorldCache(): void {
  responseCache.clear();
  inFlightGets.clear();
  clearPublicPlayerCache();
}

export function invalidateCharactersAndSeasonCache(baseUrl?: string): void {
  const prefix = baseUrl ? `${cleanBaseUrl(baseUrl)}:` : '';
  for (const key of Array.from(responseCache.keys())) {
    if (
      (!prefix || key.startsWith(prefix)) &&
      (key.endsWith(':/season') ||
        key.endsWith(':/characters') ||
        key.endsWith(':/spins') ||
        key.includes(':/characters/'))
    ) {
      responseCache.delete(key);
    }
  }
}

export const PUBLIC_PLAYER_CACHE_TTL_MS = 5 * 60_000;

export const PUBLIC_PLAYER_CACHE_MAX = 200;

export const publicPlayerCache = new Map<string, { expiresAt: number; profile: PublicPlayerProfile }>();

export function getCachedPublicPlayer(uid: string): PublicPlayerProfile | null {
  const entry = publicPlayerCache.get(uid);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    publicPlayerCache.delete(uid);
    return null;
  }
  return entry.profile;
}

export function setCachedPublicPlayer(profile: PublicPlayerProfile): void {
  if (!profile.uid) return;
  if (publicPlayerCache.has(profile.uid)) {
    publicPlayerCache.delete(profile.uid);
  } else if (publicPlayerCache.size >= PUBLIC_PLAYER_CACHE_MAX) {
    const oldestKey = publicPlayerCache.keys().next().value;
    if (oldestKey !== undefined) {
      publicPlayerCache.delete(oldestKey);
    }
  }
  publicPlayerCache.set(profile.uid, {
    expiresAt: Date.now() + PUBLIC_PLAYER_CACHE_TTL_MS,
    profile,
  });
}

export function clearPublicPlayerCache(): void {
  publicPlayerCache.clear();
}

/**
 * A 401 does not always mean the session is gone: right after a cold start the saved token
 * may not have been loaded yet, or the server may have hiccuped. Before signing anyone out
 * we reload the saved token and ask the server once more.
 */
export async function probeSessionWithToken(base: string, token: string | null): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9_000);
  try {
    const targetUrl = resolveAppApiUrl('/bot-proxy/api/auth/session');
    const res = await fetch(targetUrl, {
      method: 'GET',
      credentials: 'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => ({}))) as { signedIn?: boolean };
    return Boolean(data.signedIn);
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function tryRecoverSession(base: string, sentToken: string | null): Promise<boolean> {
  if (!sentToken) {
    const restored = (await loadNativeSessionToken().catch(() => null)) ?? readStoredSessionToken();
    if (!restored) return false;
    adoptRestoredToken(restored);
    return true;
  }
  return probeSessionWithToken(base, sentToken);
}

/**
 * For direct fetch() callers: only sign the person out if the server confirms the session is gone.
 */
export async function handleDirectUnauthorized(base: string): Promise<void> {
  const sent = getAuthToken();
  if (!sent) {
    const restored = (await loadNativeSessionToken().catch(() => null)) ?? readStoredSessionToken();
    if (restored) {
      adoptRestoredToken(restored);
      return;
    }
  } else if (await probeSessionWithToken(base, sent)) {
    return;
  }
  setAuthToken(null, { keepPersisted: !sent });
  invalidateBotWorldCache();
  unauthorizedHandler?.();
}

export async function executeNetworkRequest<T>(
  base: string,
  normalizedPath: string,
  method: string,
  options: {
    body?: unknown;
    auth?: boolean;
    timeoutMs?: number;
    idempotencyKey?: string;
  }
): Promise<T> {
  const mutating = !['GET', 'HEAD'].includes(method);
  const idempKey = mutating ? (options.idempotencyKey ?? newIdempotencyKey()) : undefined;
  const maxAttempts = !mutating ? 2 : 1;

  if (options.auth !== false) {
    await ensureNativeSessionRestored();
  }

  let reauthTried = false;
  let sessionConfirmed = false;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const sentToken = options.auth !== false ? getAuthToken() : null;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 12_000);

    let res: Response;
    const targetUrl = resolveAppApiUrl(`/bot-proxy/api${normalizedPath}`);
    try {
      res = await fetch(targetUrl, {
        method,
        credentials: 'include',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...buildClientCsrfHeaders(targetUrl, method),
          ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
          ...(options.body !== undefined || mutating ? { 'Content-Type': 'application/json' } : {}),
          ...(idempKey ? { 'Idempotency-Key': idempKey } : {}),
          ...(options.auth !== false && getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } catch (err) {
      window.clearTimeout(timer);
      if (attempt < maxAttempts) {
        await new Promise((r) => window.setTimeout(r, 350));
        continue;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('The Bot Server took too long to respond.');
      }
      throw new Error('Unable to reach the Bot Server.');
    }
    window.clearTimeout(timer);

    if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < maxAttempts) {
      await new Promise((r) => window.setTimeout(r, 400));
      continue;
    }

    const text = await res.text();
    let data: Record<string, unknown> = {};
    if (text) {
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        data = { error: text };
      }
    }

    if (!res.ok || data?.ok === false) {
      if (res.status === 401) {
        const isAuthedCall = options.auth !== false && !normalizedPath.startsWith('/auth/');
        if (isAuthedCall && !reauthTried) {
          reauthTried = true;
          const recovered = await tryRecoverSession(base, sentToken);
          if (recovered) {
            sessionConfirmed = Boolean(sentToken);
            attempt -= 1;
            continue;
          }
        }
        if (isAuthedCall && sessionConfirmed) {
          // The server says we are still signed in; this endpoint just refused the request.
          throw new ApiRequestError(
            typeof data?.error === 'string' ? data.error : 'You are not allowed to do that.',
            401
          );
        }
        setAuthToken(null, { keepPersisted: !sentToken });
        invalidateBotWorldCache();
        if (isAuthedCall) {
          unauthorizedHandler?.();
        }
      }
      const errMsg =
        typeof data?.error === 'string'
          ? data.error
          : typeof data?.message === 'string'
            ? data.message
            : `Request failed (${res.status})`;
      throw new ApiRequestError(errMsg, res.status);
    }

    return data as T;
  }

  throw new Error('Unable to reach the Bot Server.');
}

export async function apiRequest<T>(
  baseUrl: string,
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    timeoutMs?: number;
    idempotencyKey?: string;
    cacheTtlMs?: number;
    staleTtlMs?: number;
  } = {}
): Promise<T> {
  const base = cleanBaseUrl(baseUrl);
  const method = options.method ?? 'GET';
  const mutating = !['GET', 'HEAD'].includes(method);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const cacheKey = `${base}:${normalizedPath}`;
  const now = Date.now();
  const freshMs = options.cacheTtlMs ?? 0;
  const staleMs = options.staleTtlMs ?? (freshMs > 0 ? Math.max(freshMs, PUBLIC_STALE_TTL_MS) : 0);

  if (!mutating && freshMs > 0) {
    const cached = responseCache.get(cacheKey);
    if (cached && cached.freshUntil > now) {
      return cached.data as T;
    }
    if (cached && cached.staleUntil > now) {
      // Stale-while-revalidate: return stale immediately and refresh in background
      if (!inFlightGets.has(cacheKey)) {
        const bg = executeNetworkRequest<T>(base, normalizedPath, method, options)
          .then((freshData) => {
            responseCache.set(cacheKey, {
              freshUntil: Date.now() + freshMs,
              staleUntil: Date.now() + staleMs,
              data: freshData,
            });
            return freshData;
          })
          .catch(() => cached.data)
          .finally(() => {
            inFlightGets.delete(cacheKey);
          });
        inFlightGets.set(cacheKey, bg);
      }
      return cached.data as T;
    }
  }

  if (!mutating) {
    const existing = inFlightGets.get(cacheKey);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const reqPromise = executeNetworkRequest<T>(base, normalizedPath, method, options)
    .then((data) => {
      if (!mutating && freshMs > 0) {
        responseCache.set(cacheKey, {
          freshUntil: Date.now() + freshMs,
          staleUntil: Date.now() + staleMs,
          data,
        });
      }
      return data;
    })
    .finally(() => {
      if (!mutating) {
        inFlightGets.delete(cacheKey);
      }
    });

  if (!mutating) {
    inFlightGets.set(cacheKey, reqPromise);
  }

  return reqPromise;
}
