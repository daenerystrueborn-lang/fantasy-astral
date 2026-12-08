export interface DmIdentityCandidate {
  source: 'preferred' | 'server_verified' | 'global_live' | 'firestore_profile' | 'direct_user';
  firebaseUid: string;
  updatedAtMs: number;
  displayName?: string;
  avatarUrl?: string;
  allowPrivateDms?: boolean;
  isProtectedStaff?: boolean;
}

export interface ResolvedDmIdentity {
  firebaseUid: string;
  source: DmIdentityCandidate['source'];
  displayName?: string;
  avatarUrl?: string;
  allowPrivateDms: boolean;
  isProtectedStaff: boolean;
}

function cleanUid(raw: string | undefined | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || trimmed === 'unknown') return '';
  return /^[a-zA-Z0-9_-]{1,128}$/.test(trimmed) ? trimmed : '';
}

/**
 * Picks the freshest valid Firebase UID for a DM recipient so reinstalled anonymous
 * sessions still receive DMs instead of getting routed to a stale frozen profile UID.
 */
export function resolveFreshestDmCandidate(
  candidates: ReadonlyArray<DmIdentityCandidate | null | undefined>
): ResolvedDmIdentity | null {
  const valid = candidates.filter(
    (c): c is DmIdentityCandidate => Boolean(c && cleanUid(c.firebaseUid))
  );
  if (valid.length === 0) return null;

  const bySource = new Map<DmIdentityCandidate['source'], DmIdentityCandidate>();
  for (const c of valid) {
    const prev = bySource.get(c.source);
    if (!prev || c.updatedAtMs >= prev.updatedAtMs) {
      bySource.set(c.source, { ...c, firebaseUid: cleanUid(c.firebaseUid) });
    }
  }

  const preferred = bySource.get('preferred');
  const server = bySource.get('server_verified');
  const globalLive = bySource.get('global_live');
  const firestoreProfile = bySource.get('firestore_profile');
  const directUser = bySource.get('direct_user');

  let winner: DmIdentityCandidate | undefined = preferred;
  if (!winner && server) {
    winner =
      globalLive && globalLive.updatedAtMs > server.updatedAtMs + 60_000
        ? globalLive
        : server;
  }
  if (!winner) {
    if (globalLive && firestoreProfile) {
      winner =
        globalLive.updatedAtMs >= firestoreProfile.updatedAtMs
          ? globalLive
          : firestoreProfile;
    } else {
      winner = globalLive ?? firestoreProfile ?? directUser;
    }
  }
  if (!winner) return null;

  const metaOrder = [winner, server, firestoreProfile, globalLive, directUser].filter(
    (c): c is DmIdentityCandidate => Boolean(c)
  );
  const displayName = metaOrder.find((c) => c.displayName && c.displayName.trim())?.displayName?.trim();
  const avatarUrl = metaOrder.find((c) => c.avatarUrl && c.avatarUrl.trim())?.avatarUrl?.trim();
  const allowPrivateDms =
    winner.allowPrivateDms === false ||
    server?.allowPrivateDms === false ||
    firestoreProfile?.allowPrivateDms === false
      ? false
      : true;
  const isProtectedStaff = Boolean(
    metaOrder.some((c) => c.isProtectedStaff === true)
  );

  return {
    firebaseUid: winner.firebaseUid,
    source: winner.source,
    displayName,
    avatarUrl,
    allowPrivateDms,
    isProtectedStaff,
  };
}

export const CORE_LOCAL_ARTWORK_URLS: readonly string[] = [
  '/assets/aistudio/_____on_Twitter_67e83173.jpeg',
  '/assets/aistudio/1077415910894143311_aa7a9504.jpeg',
  '/assets/aistudio/WhatsApp_Image_2026-12-01_at_09.10.25_880debab.jpeg',
  '/pwa-192x192.png',
];

function isPreloadableImageUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Collects a deduplicated, bounded list of priority artwork URLs to preload and decode
 * while the startup loading screen is visible so the first frame paints with zero black boxes.
 */
export function collectBootPreloadImageUrls(input: {
  localHeroUrls?: ReadonlyArray<string>;
  playerAvatarUrl?: string | null;
  playerBannerUrl?: string | null;
  seasonRosterUrls?: ReadonlyArray<string | null | undefined>;
  characterUrls?: ReadonlyArray<string | null | undefined>;
  shopItemUrls?: ReadonlyArray<string | null | undefined>;
  guildUrls?: ReadonlyArray<string | null | undefined>;
  leaderboardAvatarUrls?: ReadonlyArray<string | null | undefined>;
  maxImages?: number;
}): string[] {
  const maxImages = Math.max(4, Math.min(80, input.maxImages ?? 32));
  const out: string[] = [];
  const seen = new Set<string>();

  const push = (raw: unknown) => {
    if (out.length >= maxImages) return;
    if (!isPreloadableImageUrl(raw)) return;
    const url = raw.trim();
    if (seen.has(url)) return;
    seen.add(url);
    out.push(url);
  };

  for (const u of input.localHeroUrls ?? CORE_LOCAL_ARTWORK_URLS) push(u);
  push(input.playerAvatarUrl);
  push(input.playerBannerUrl);
  for (const u of (input.seasonRosterUrls ?? []).slice(0, 8)) push(u);
  for (const u of (input.characterUrls ?? []).slice(0, 8)) push(u);
  for (const u of (input.shopItemUrls ?? []).slice(0, 8)) push(u);
  for (const u of (input.guildUrls ?? []).slice(0, 6)) push(u);
  for (const u of (input.leaderboardAvatarUrls ?? []).slice(0, 8)) push(u);

  return out;
}

export function computeBootProgressPercent(opts: {
  worldReady: boolean;
  fontsReady: boolean;
  chunksReady: boolean;
  loadedImages: number;
  totalImages: number;
}): number {
  let pct = 10;
  if (opts.worldReady) pct += 40;
  if (opts.fontsReady) pct += 10;
  if (opts.chunksReady) pct += 10;
  if (opts.totalImages > 0) {
    const ratio = Math.max(0, Math.min(1, opts.loadedImages / opts.totalImages));
    pct += Math.round(ratio * 30);
  } else if (opts.worldReady) {
    pct += 30;
  }
  return Math.max(10, Math.min(100, pct));
}

export function preloadImageAndDecode(url: string, timeoutMs = 4500): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(true);
  }
  return new Promise<boolean>((resolve) => {
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => finish(true)).catch(() => finish(true));
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = url;
    if (img.complete && img.naturalWidth > 0) {
      if (typeof img.decode === 'function') {
        img.decode().then(() => finish(true)).catch(() => finish(true));
      } else {
        finish(true);
      }
    }
  });
}
