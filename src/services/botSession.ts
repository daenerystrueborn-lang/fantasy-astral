import {
  clearStoredSessionToken,
  readStoredSessionToken,
  writeStoredSessionToken,
} from '../engine/sessionPersistence';
import {
  clearNativeSessionToken,
  flushNativeWebViewCookies,
  loadNativeSessionToken,
  saveNativeSessionToken,
} from './nativeSession';

/**
 * In-memory session token plus its persistence (encrypted native storage and a local fallback).
 * Kept apart from the HTTP layer so auth persistence can be reasoned about on its own.
 */
let sessionToken: string | null = null;
let tokenGeneration = 0;
let nativeRestoreDone = false;
let nativeRestorePromise: Promise<void> | null = null;

export function getAuthToken(): string | null {
  return sessionToken;
}

export function setAuthToken(
  next: string | null,
  options?: { skipNativeClear?: boolean; keepPersisted?: boolean }
): void {
  tokenGeneration += 1;
  nativeRestoreDone = true;
  sessionToken = next ? String(next) : null;
  if (sessionToken) {
    writeStoredSessionToken(sessionToken);
    return;
  }
  // keepPersisted: only drop the in-memory token. Used when we are not sure the server
  // actually rejected a credential (restore raced, offline, cold start) so a swipe-away
  // never destroys a perfectly good saved session.
  if (options?.keepPersisted) return;
  clearStoredSessionToken();
  if (!options?.skipNativeClear) {
    void clearNativeSessionToken();
  }
}

export function hasAuthToken(): boolean {
  return Boolean(sessionToken);
}

export async function ensureNativeSessionRestored(): Promise<void> {
  if (nativeRestoreDone || sessionToken) {
    nativeRestoreDone = true;
    return;
  }
  if (!nativeRestorePromise) {
    const startGen = tokenGeneration;
    nativeRestorePromise = loadNativeSessionToken()
      .then((restored) => {
        const candidate = restored ?? readStoredSessionToken();
        if (startGen === tokenGeneration && !sessionToken && candidate) {
          sessionToken = candidate;
        }
      })
      .catch(() => {})
      .finally(() => {
        nativeRestoreDone = true;
      });
  }
  await nativeRestorePromise;
}


/** Adopts a token that was restored from storage without re-persisting or bumping the generation. */
export function adoptRestoredToken(token: string): void {
  if (!sessionToken) sessionToken = token;
}

/**
 * Flushes WebView cookies and re-commits the token to encrypted storage. Android can kill the
 * process right after a swipe-away, before cookies reach disk, which is what signed people out.
 */
export function flushSessionToDisk(): void {
  if (!sessionToken && !readStoredSessionToken()) return;
  void flushNativeWebViewCookies();
  if (sessionToken) {
    writeStoredSessionToken(sessionToken);
    void saveNativeSessionToken(sessionToken);
  }
}

export function installSessionLifecycleFlush(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => {};
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') flushSessionToDisk();
  };
  const onPageHide = () => flushSessionToDisk();
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);
  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onPageHide);
  };
}
