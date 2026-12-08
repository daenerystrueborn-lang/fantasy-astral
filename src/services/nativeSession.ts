import { Capacitor, registerPlugin } from '@capacitor/core';
import { isValidBearerTokenValue } from '../engine/sessionPersistence';

interface AstralSecureSessionPlugin {
  saveToken(options: { token: string }): Promise<{ saved: boolean }>;
  getToken(): Promise<{ token: string | null }>;
  clearToken(): Promise<void>;
  flushCookies(): Promise<void>;
}

const AstralSecureSession = registerPlugin<AstralSecureSessionPlugin>('AstralSecureSession');

function isNativeAndroidOrIos(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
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
 * Loads the hardware-encrypted session token on native mobile builds (Android Keystore).
 * On web browsers this is always a no-op; web relies exclusively on HttpOnly cookies.
 */
export async function loadNativeSessionToken(): Promise<string | null> {
  if (!isNativeAndroidOrIos()) return null;
  const res = await withTimeout(
    AstralSecureSession.getToken(),
    1500,
    { token: null }
  );
  return isValidBearerTokenValue(res?.token) ? res.token.trim() : null;
}

/**
 * Encrypts and synchronously commits the session token in Android Keystore and flushes
 * WebView cookies so immediately swiping the app closed never loses sign-in.
 */
export async function saveNativeSessionToken(token: string): Promise<void> {
  if (!isNativeAndroidOrIos() || !isValidBearerTokenValue(token)) return;
  await withTimeout(
    AstralSecureSession.saveToken({ token: token.trim() }),
    1500,
    { saved: false }
  );
}

/**
 * Clears the encrypted native session token and flushes WebView cookies on sign-out or 401.
 */
export async function clearNativeSessionToken(): Promise<void> {
  if (!isNativeAndroidOrIos()) return;
  await withTimeout(AstralSecureSession.clearToken(), 1500, undefined);
}

/**
 * Forces Android WebView CookieManager to persist updated cookies to disk right away.
 */
export async function flushNativeWebViewCookies(): Promise<void> {
  if (!isNativeAndroidOrIos()) return;
  await withTimeout(AstralSecureSession.flushCookies(), 1200, undefined);
}
