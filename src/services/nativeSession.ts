import { Capacitor, registerPlugin } from '@capacitor/core';
import { getConfiguredApiBase } from '../engine/apiBase';
import { isValidBearerTokenValue } from '../engine/sessionPersistence';

interface AstralSecureSessionPlugin {
  saveSession(options: { token?: string; apiOrigin?: string }): Promise<{
    savedToken: boolean;
    savedCookies: boolean;
  }>;
  restoreSession(options: { apiOrigin?: string }): Promise<{
    token: string | null;
    restoredCookies: boolean;
  }>;
  clearSession(options: { apiOrigin?: string }): Promise<void>;
  flushCookies(options: { apiOrigin?: string }): Promise<void>;
}

const AstralSecureSession = registerPlugin<AstralSecureSessionPlugin>('AstralSecureSession');

function isNativeAndroidOrIos(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function resolveNativeApiOrigin(): string {
  return getConfiguredApiBase() || 'https://alien-gambit.onrender.com';
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false;
    const timer = globalThis.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          globalThis.clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          globalThis.clearTimeout(timer);
          resolve(fallback);
        }
      });
  });
}

/**
 * Restores hardware-encrypted session state (re-injecting persistent HttpOnly cookies
 * directly into Android WebView CookieManager inside native Java and returning any saved
 * bearer token) before the first startup request runs. Strictly a no-op on web browsers.
 */
export async function loadNativeSessionToken(): Promise<string | null> {
  if (!isNativeAndroidOrIos()) return null;
  const res = await withTimeout(
    AstralSecureSession.restoreSession({ apiOrigin: resolveNativeApiOrigin() }),
    2500,
    { token: null, restoredCookies: false }
  );
  return isValidBearerTokenValue(res?.token) ? res.token.trim() : null;
}

/**
 * Encrypts and synchronously commits the session token AND snapshots any active HttpOnly
 * auth cookies inside native Android Keystore (never exposing cookie values to JS).
 */
export async function saveNativeSessionToken(token?: string | null): Promise<void> {
  if (!isNativeAndroidOrIos()) return;
  const validToken = isValidBearerTokenValue(token) ? token.trim() : undefined;
  await withTimeout(
    AstralSecureSession.saveSession({
      ...(validToken ? { token: validToken } : {}),
      apiOrigin: resolveNativeApiOrigin(),
    }),
    2500,
    { savedToken: false, savedCookies: false }
  );
}

/**
 * Clears the encrypted native session token and expires saved WebView auth cookies on sign-out or 401.
 */
export async function clearNativeSessionToken(): Promise<void> {
  if (!isNativeAndroidOrIos()) return;
  await withTimeout(
    AstralSecureSession.clearSession({ apiOrigin: resolveNativeApiOrigin() }),
    2000,
    undefined
  );
}

/**
 * Captures and flushes Android WebView auth cookies to encrypted storage and disk immediately.
 */
export async function flushNativeWebViewCookies(): Promise<void> {
  if (!isNativeAndroidOrIos()) return;
  await withTimeout(
    AstralSecureSession.flushCookies({ apiOrigin: resolveNativeApiOrigin() }),
    1800,
    undefined
  );
}
