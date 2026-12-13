/**
 * Force auto-update for the PWA.
 *
 * vite-plugin-pwa is configured with `registerType: 'autoUpdate'`, which
 * already does the second half of the job: the generated service worker runs
 * `skipWaiting()` + `clients.claim()`, and the registered client reloads the
 * page the moment an updated worker activates (`activated` + `isUpdate`).
 *
 * What browsers do NOT do is check for a new `sw.js` on a tab that has been
 * open for a long time — they only check on navigation (and roughly once a
 * day on their own schedule). This module supplies the missing half:
 * proactive `registration.update()` checks on a timer, whenever the tab
 * regains focus, and whenever the device comes back online. Each check that
 * finds a new build flows straight into install → activate → auto-reload.
 *
 * Everything is dependency-injected so the scheduling/throttling logic is
 * testable without a browser.
 */

export interface SWUpdateRegistration {
  /** Spec resolves with the registration itself; callers only await it. */
  update(): Promise<unknown>;
}

export interface ForceSWUpdateDeps {
  /** Resolves the active service worker registration (null when absent). */
  getRegistration(): Promise<SWUpdateRegistration | null>;
  setInterval(cb: () => void, ms: number): unknown;
  clearInterval(id: unknown): void;
  /** Called when the tab becomes visible again; returns an unsubscribe. */
  addVisibilityListener(cb: () => void): () => void;
  /** Called when the device regains connectivity; returns an unsubscribe. */
  addOnlineListener(cb: () => void): () => void;
  /** Schedules a one-shot delayed callback (boot check); returns a handle. */
  delay(cb: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

export interface ForceSWUpdateOptions {
  /** Poll interval while the tab stays open. Default 5 minutes. */
  checkIntervalMs?: number;
  /** Delay before the first check, so boot isn't competing for bandwidth. Default 20s. */
  bootDelayMs?: number;
  /** Minimum spacing between any two checks (focus/online can burst). Default 30s. */
  minGapMs?: number;
}

const DEFAULT_CHECK_INTERVAL_MS = 5 * 60_000;
const DEFAULT_BOOT_DELAY_MS = 20_000;
const DEFAULT_MIN_GAP_MS = 30_000;

/**
 * Start proactive update checks. Returns a stop function that clears every
 * timer and listener. Safe to call once at boot; every failure is swallowed —
 * update checks must never break the app.
 */
export function startForceSWUpdate(
  deps: ForceSWUpdateDeps,
  options: ForceSWUpdateOptions = {}
): () => void {
  const checkIntervalMs = options.checkIntervalMs ?? DEFAULT_CHECK_INTERVAL_MS;
  const bootDelayMs = options.bootDelayMs ?? DEFAULT_BOOT_DELAY_MS;
  const minGapMs = options.minGapMs ?? DEFAULT_MIN_GAP_MS;

  let stopped = false;
  let inFlight = false;
  let lastCheckAt = 0;
  let bootTimer: unknown = null;
  let intervalId: unknown = null;
  const unsubscribers: Array<() => void> = [];

  const checkNow = async (): Promise<void> => {
    if (stopped || inFlight) return;
    const now = Date.now();
    if (now - lastCheckAt < minGapMs) return;
    lastCheckAt = now;
    inFlight = true;
    try {
      const registration = await deps.getRegistration();
      if (stopped || !registration) return;
      await registration.update();
    } catch {
      // Offline, server unreachable, or update already running — try again
      // on the next tick. Never surface to the user.
    } finally {
      inFlight = false;
    }
  };

  bootTimer = deps.delay(() => {
    void checkNow();
  }, bootDelayMs);

  intervalId = deps.setInterval(() => {
    void checkNow();
  }, checkIntervalMs);

  unsubscribers.push(
    deps.addVisibilityListener(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void checkNow();
    }),
    deps.addOnlineListener(() => {
      void checkNow();
    })
  );

  return () => {
    stopped = true;
    deps.clearTimeout(bootTimer);
    deps.clearInterval(intervalId);
    for (const off of unsubscribers) off();
    unsubscribers.length = 0;
  };
}
