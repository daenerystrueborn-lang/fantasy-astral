import { registerSW } from 'virtual:pwa-register';

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = new Promise<ServiceWorkerRegistration | null>((resolve) => {
      let settled = false;
      const finish = (reg: ServiceWorkerRegistration | null) => {
        if (!settled) {
          settled = true;
          resolve(reg);
        }
      };

      try {
        registerSW({
          immediate: true,
          onRegisteredSW(_swUrl, registration) {
            if (registration) finish(registration);
          },
          onRegisterError() {
            finish(null);
          },
        });
      } catch {
        // fallback if virtual:pwa-register is unavailable
      }

      void navigator.serviceWorker
        .getRegistration('/')
        .then((existing) => {
          if (existing) {
            finish(existing);
            return;
          }
          return navigator.serviceWorker.ready.then((readyReg) => finish(readyReg));
        })
        .catch(() => finish(null));

      window.setTimeout(() => finish(null), 4000);
    });
  }
  return swRegistrationPromise;
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestSystemNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    await registerNotificationServiceWorker();
    if (Notification.permission === 'granted') return 'granted';
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission ?? 'denied';
  }
}

export function playSoftNotificationChime(volume = 70): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const gainLevel = Math.min(0.14, Math.max(0.01, (volume / 100) * 0.09));

    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.09);

    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(gainLevel, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 400);
  } catch {
    // ignore Web Audio restrictions prior to user gesture
  }
}

export async function dispatchSystemNotification(opts: {
  title: string;
  body: string;
  icon?: string;
  tag?: string;
  url?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }
  try {
    const reg = await registerNotificationServiceWorker();
    const cleanBody = opts.body.slice(0, 160);
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(opts.title, {
        body: cleanBody,
        icon: opts.icon || '/assets/login-art.jpg',
        tag: opts.tag || 'astral-chat',
        data: { url: opts.url || '/chat' },
      });
      return true;
    }
    const n = new Notification(opts.title, {
      body: cleanBody,
      icon: opts.icon,
      tag: opts.tag || 'astral-chat',
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
