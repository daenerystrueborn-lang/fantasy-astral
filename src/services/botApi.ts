import {
  DEFAULT_BOT_API_URL,
  RARITY_COLORS,
  type BotMetaInfo,
  type CharacterDetailInfo,
  type CharacterEntry,
  type GemPackage,
  type GuildActiveJob,
  type GuildBoardData,
  type GuildBoardSlip,
  type GuildDetail,
  type GuildMember,
  type GuildShopData,
  type GuildSummary,
  type LeaderboardEntry,
  type MyGuildMemberInfo,
  type MyGuildResponse,
  type PokemonRegion,
  type PokemonStarter,
  type PremiumPlan,
  type PublicPlayerProfile,
  type SeasonEntry,
  type SeasonTierItem,
  type ShopEntry,
} from '../data/botData';
import {
  sanitizePlayerCosmetics,
  type PlayerCosmetics,
} from '../data/goldStylePack';
import { resolveAppApiUrl } from '../engine/apiBase';
import {
  buildClientCsrfHeaders,
  extractAuthTokenFromPayload,
  type SessionProbeStatus,
} from '../engine/sessionPersistence';
import {
  clearNativeSessionToken,
  flushNativeWebViewCookies,
  loadNativeSessionToken,
  saveNativeSessionToken,
} from './nativeSession';
import {
  cleanServerText,
  isSafeImageUrl,
  isValidBotUrl,
  resolveItemArtUrl,
  safeNumber,
  sanitizePlayerSettings,
  type InventoryStack,
  type PlayerState,
  type QuestProgressItem,
} from '../engine/gameRules';

class ApiRequestError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

export interface LookupAccountResult {
  handle: string;
  name: string;
  username?: string | null;
  level?: number;
  rank?: { title?: string; emoji?: string } | null;
  avatarUrl?: string | null;
  maskedPhone?: string | null;
}

export interface LiveBotSyncResult {
  connected: boolean;
  serverName?: string;
  meta?: BotMetaInfo;
  season?: SeasonEntry;
  seasonRoster?: CharacterEntry[];
  characters?: CharacterEntry[];
  shopItems?: ShopEntry[];
  leaderboard?: LeaderboardEntry[];
  premiumPlans?: PremiumPlan[];
  gemPackages?: GemPackage[];
  pokemonRegions?: PokemonRegion[];
  pokemonStarters?: PokemonStarter[];
  guilds?: GuildSummary[];
  playerPatch?: Partial<PlayerState>;
  quests?: QuestProgressItem[];
  rankings?: Record<string, { position: number; of: number }>;
  error?: string;
}

let sessionToken: string | null = null;
let tokenGeneration = 0;
let nativeRestoreDone = false;
let nativeRestorePromise: Promise<void> | null = null;

export function getAuthToken(): string | null {
  return sessionToken;
}

export function setAuthToken(
  next: string | null,
  options?: { skipNativeClear?: boolean }
): void {
  tokenGeneration += 1;
  nativeRestoreDone = true;
  sessionToken = next ? String(next) : null;
  if (!sessionToken && !options?.skipNativeClear) {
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
        if (startGen === tokenGeneration && !sessionToken && restored) {
          sessionToken = restored;
        }
      })
      .catch(() => {})
      .finally(() => {
        nativeRestoreDone = true;
      });
  }
  await nativeRestorePromise;
}

function cleanBaseUrl(baseUrl?: string): string {
  const candidate = (baseUrl ?? DEFAULT_BOT_API_URL).trim().replace(/\/+$/, '');
  if (candidate && isValidBotUrl(candidate)) return candidate;
  return DEFAULT_BOT_API_URL;
}

function newIdempotencyKey(): string {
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

interface CacheEntry {
  freshUntil: number;
  staleUntil: number;
  data: unknown;
}

const PUBLIC_FRESH_TTL_MS = 60_000;
const PUBLIC_STALE_TTL_MS = 600_000;
const responseCache = new Map<string, CacheEntry>();
const inFlightGets = new Map<string, Promise<unknown>>();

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

async function executeNetworkRequest<T>(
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

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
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
          ...(options.auth !== false && sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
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
        setAuthToken(null);
        invalidateBotWorldCache();
        if (options.auth !== false && !normalizedPath.startsWith('/auth/')) {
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

async function apiRequest<T>(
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

function mapCharacterRecord(raw: Record<string, any>, apiBase: string): CharacterEntry {
  const abilityObj = raw.ability && typeof raw.ability === 'object' ? raw.ability : null;
  const abilityName = cleanServerText(
    abilityObj?.name ?? (typeof raw.ability === 'string' ? raw.ability : ''),
    'Unique Trait'
  );
  const abilityFlavor = cleanServerText(abilityObj?.flavor ?? raw.abilityFlavor, '');
  const rarity = cleanServerText(raw.rarity, 'kindled').toLowerCase();
  const claimed = Boolean(raw.claimed || raw.claimedBy);
  const locked = Boolean(raw.locked ?? raw.frozen);
  const unreleased = Boolean(raw.unreleased);
  const owned = Boolean(raw.owned);
  const spinsLeft = raw.spinsLeft != null ? safeNumber(raw.spinsLeft, 0) : undefined;
  return {
    id: String(raw.id ?? ''),
    name: cleanServerText(raw.name, 'Character'),
    emoji: typeof raw.emoji === 'string' ? raw.emoji : undefined,
    rarity,
    stars: safeNumber(raw.stars, 3),
    tag: typeof raw.tag === 'string' ? raw.tag : null,
    atkType: raw.atkType === 'int' || raw.atkType === 'agi' ? raw.atkType : 'str',
    atk: raw.statBonuses?.atk != null ? safeNumber(raw.statBonuses.atk, 0) : undefined,
    def: raw.statBonuses?.def != null ? safeNumber(raw.statBonuses.def, 0) : undefined,
    agi: raw.statBonuses?.agi != null ? safeNumber(raw.statBonuses.agi, 0) : undefined,
    ability: abilityName,
    abilityFlavor,
    description: cleanServerText(raw.description, ''),
    image: resolveItemArtUrl(raw.image ?? raw.spinImage ?? raw.infoImage, apiBase),
    seasonId: typeof raw.seasonId === 'string' ? raw.seasonId : null,
    characterTier: typeof raw.characterTier === 'string' ? raw.characterTier : null,
    exclusive: Boolean(raw.exclusive),
    spinOnly: Boolean(raw.spinOnly),
    claimed,
    claimedBy: typeof raw.claimedBy === 'string' ? raw.claimedBy : null,
    claimedByYou: Boolean(raw.claimedByYou),
    locked,
    frozen: Boolean(raw.frozen),
    unreleased,
    owned,
    equipped: Boolean(raw.equipped),
    spinCurrency: raw.currency === 'solars' ? 'solars' : 'gems',
    spinCost:
      raw.cost != null
        ? safeNumber(raw.cost, 0)
        : raw.mondPrice != null
          ? safeNumber(raw.mondPrice, 0)
          : undefined,
    spinsLeft,
    maxSpins: raw.maxSpins != null ? safeNumber(raw.maxSpins, 0) : undefined,
    canSpin:
      Boolean(raw.canSpin) &&
      !claimed &&
      !locked &&
      !unreleased &&
      !owned &&
      (spinsLeft == null || spinsLeft > 0),
  };
}

function mapPlayerToPatch(p: Record<string, any>, apiBase: string): Partial<PlayerState> {
  const wallet = p.wallet && typeof p.wallet === 'object' ? p.wallet : {};
  const xpProgress = p.xpProgress && typeof p.xpProgress === 'object' ? p.xpProgress : {};
  const fameObj = p.fame && typeof p.fame === 'object' ? p.fame : null;
  const record = p.record && typeof p.record === 'object' ? p.record : {};
  const statsObj = p.stats && typeof p.stats === 'object' ? p.stats : {};
  const staminaObj = p.stamina && typeof p.stamina === 'object' ? p.stamina : {};

  const invRaw: Array<Record<string, any>> = Array.isArray(p.inventory) ? p.inventory : [];
  const inventory: InventoryStack[] = invRaw
    .filter((item): item is Record<string, any> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id ?? item.itemId ?? ''),
      instanceId: item.instanceId ? String(item.instanceId) : item.id ? String(item.id) : undefined,
      name: cleanServerText(item.name, String(item.id ?? 'Item')),
      type: cleanServerText(item.type, 'item').toLowerCase(),
      slot: typeof item.slot === 'string' ? item.slot : null,
      rarity: cleanServerText(item.rarity, 'common').toLowerCase(),
      qty: Math.max(1, safeNumber(item.qty ?? item.quantity, 1)),
      sellPrice:
        item.sellPrice != null
          ? safeNumber(item.sellPrice, 0)
          : item.salePrice != null
            ? safeNumber(item.salePrice, 0)
            : null,
      description: cleanServerText(item.description ?? item.desc, ''),
      image: resolveItemArtUrl(item.image ?? item.icon, apiBase),
      statBonuses: item.statBonuses && typeof item.statBonuses === 'object' ? item.statBonuses : null,
    }));

  const equippedGear: Record<string, InventoryStack | null> = {};
  if (p.equipment && typeof p.equipment === 'object') {
    const rawSlots = p.equipment.slots && typeof p.equipment.slots === 'object' ? p.equipment.slots : p.equipment;
    for (const [slotKey, val] of Object.entries(rawSlots)) {
      if (val && typeof val === 'object') {
        const it = val as Record<string, any>;
        equippedGear[slotKey] = {
          id: String(it.id ?? ''),
          instanceId: it.instanceId ? String(it.instanceId) : undefined,
          name: cleanServerText(it.name, slotKey),
          type: cleanServerText(it.type, 'gear').toLowerCase(),
          slot: slotKey,
          rarity: cleanServerText(it.rarity, 'common').toLowerCase(),
          qty: 1,
          image: resolveItemArtUrl(it.image ?? it.icon, apiBase),
          statBonuses: it.statBonuses && typeof it.statBonuses === 'object' ? it.statBonuses : null,
        };
      } else {
        equippedGear[slotKey] = null;
      }
    }
  }

  return {
    signedIn: true,
    needsRegistration: false,
    uid: typeof p.uid === 'string' ? p.uid : undefined,
    level: Math.max(1, safeNumber(p.level, 1)),
    solars: safeNumber(wallet.solars ?? p.solars, 0),
    gems: safeNumber(wallet.gems ?? p.gems, 0),
    vault: safeNumber(wallet.vault ?? p.vault, 0),
    xp: safeNumber(p.xp ?? xpProgress.intoLevel, 0),
    xpIntoLevel: safeNumber(xpProgress.intoLevel, 0),
    xpForLevel: Math.max(1, safeNumber(xpProgress.forLevel, 100)),
    xpToNext: safeNumber(xpProgress.xpToNext, 0),
    hp: safeNumber(p.hp, 100),
    maxHp: Math.max(1, safeNumber(p.maxHp, 100)),
    mp: safeNumber(p.mp, 0),
    maxMp: Math.max(1, safeNumber(p.maxMp, 100)),
    stamina: safeNumber(staminaObj.current ?? p.stamina, 0),
    maxStamina: Math.max(1, safeNumber(staminaObj.max, 100)),
    fame: safeNumber(fameObj ? fameObj.value : p.fame, 0),
    fameTitle: fameObj?.tier?.title ? cleanServerText(fameObj.tier.title) : undefined,
    wins: safeNumber(record.wins ?? p.wins, 0),
    losses: safeNumber(record.losses ?? p.losses, 0),
    premiumActive: Boolean(p.premium?.active ?? p.premium),
    title: typeof p.title === 'string' && p.title.trim() ? cleanServerText(p.title) : undefined,
    role: typeof p.role === 'string' ? cleanServerText(p.role) : undefined,
    isMod: Boolean(p.isMod ?? p.mod),
    isStaff: Boolean(p.isStaff ?? p.staff),
    isAdmin: Boolean(p.isAdmin ?? p.admin ?? p.isOwner ?? p.owner ?? p.founder),
    guildId: typeof p.guildId === 'string' ? p.guildId : null,
    rankTitle: p.rank?.title ? cleanServerText(p.rank.title) : undefined,
    stats: {
      str: safeNumber(statsObj.str, 0),
      agi: safeNumber(statsObj.agi, 0),
      int: safeNumber(statsObj.int, 0),
      def: safeNumber(statsObj.def, 0),
      lck: safeNumber(statsObj.lck, 0),
    },
    inventory,
    equippedGear,
    seasonXp: safeNumber(p.season?.passXp ?? p.seasonXp, 0),
    seasonPoints: safeNumber(p.seasonPoints ?? p.season?.points, 0),
    ownedCharacters: Array.isArray(p.ownedCharacters)
      ? p.ownedCharacters.map((c: any) => (typeof c === 'string' ? c : String(c?.id ?? ''))).filter(Boolean)
      : [],
    equippedCharacter:
      typeof p.equippedCharacter === 'string'
        ? p.equippedCharacter
        : p.equippedCharacter?.id
          ? String(p.equippedCharacter.id)
          : null,
    pfpUrl: (() => {
      const rawAvatar =
        p.avatarUrl ?? p.pfpUrl ?? p.pfp ?? p.avatar ?? p.selectedPfp ?? p.profile?.avatarUrl;
      return typeof rawAvatar === 'string' && rawAvatar.trim()
        ? resolveItemArtUrl(rawAvatar, apiBase)
        : null;
    })(),
    bannerUrl: (() => {
      const rawBanner =
        p.bannerUrl ?? p.banner ?? p.selectedBanner ?? p.profile?.bannerUrl;
      return typeof rawBanner === 'string' && rawBanner.trim()
        ? resolveItemArtUrl(rawBanner, apiBase)
        : null;
    })(),
    settings: sanitizePlayerSettings({
      name: cleanServerText(p.name, 'Adventurer'),
      handle: cleanServerText(p.username ?? p.handle, ''),
      bio: cleanServerText(p.bio, ''),
      sfx: true,
      volume: 70,
      displayTheme: 'dark',
      reduceMotion: false,
      botApiUrl: apiBase,
    }),
  };
}

/* ────────────────────────────── AUTH FLOW ───────────────────────────────── */

export async function lookupBotAccount(baseUrl: string, name: string): Promise<LookupAccountResult> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<Record<string, any>>(base, '/auth/lookup', {
    method: 'POST',
    auth: false,
    body: { name: name.trim() },
  });
  return {
    handle: String(res.handle ?? ''),
    name: cleanServerText(res.name, name.trim()),
    username: typeof res.username === 'string' ? res.username : null,
    level: res.level != null ? Number(res.level) : undefined,
    rank: res.rank && typeof res.rank === 'object' ? res.rank : null,
    avatarUrl: typeof res.avatarUrl === 'string' ? resolveItemArtUrl(res.avatarUrl, base) : null,
    maskedPhone: typeof res.maskedPhone === 'string' ? res.maskedPhone : null,
  };
}

export async function requestBotOtp(
  baseUrl: string,
  target: { handle?: string; phone?: string }
): Promise<{ ok: boolean; message?: string; maskedPhone?: string | null; expiresAt?: string; devCode?: string }> {
  const body = target.handle ? { handle: target.handle } : { phone: target.phone };
  return apiRequest(baseUrl, '/auth/request-otp', {
    method: 'POST',
    auth: false,
    body,
  });
}

export async function verifyBotOtp(
  baseUrl: string,
  target: { handle?: string; phone?: string },
  code: string
): Promise<{
  ok: boolean;
  needsRegistration: boolean;
  playerPatch?: Partial<PlayerState>;
}> {
  const body = { ...(target.handle ? { handle: target.handle } : { phone: target.phone }), code: code.trim() };
  const out = await apiRequest<{
    ok: boolean;
    token?: string;
    needsRegistration?: boolean;
    player?: Record<string, any>;
  }>(baseUrl, '/auth/verify-otp', {
    method: 'POST',
    auth: false,
    body,
  });
  const issuedToken = extractAuthTokenFromPayload(out);
  if (issuedToken) {
    setAuthToken(issuedToken);
  }
  await saveNativeSessionToken(issuedToken);
  const base = cleanBaseUrl(baseUrl);
  return {
    ok: true,
    needsRegistration: Boolean(out.needsRegistration),
    playerPatch: out.player ? mapPlayerToPatch(out.player, base) : undefined,
  };
}

export async function registerBotAccount(
  baseUrl: string,
  payload: { name: string; classId: string; raceId: string }
): Promise<{ ok: boolean; playerPatch?: Partial<PlayerState> }> {
  const out = await apiRequest<{
    ok: boolean;
    token?: string;
    player?: Record<string, any>;
  }>(baseUrl, '/auth/register', {
    method: 'POST',
    body: payload,
  });
  const issuedToken = extractAuthTokenFromPayload(out);
  if (issuedToken) {
    setAuthToken(issuedToken);
  }
  await saveNativeSessionToken(issuedToken);
  const base = cleanBaseUrl(baseUrl);
  return {
    ok: true,
    playerPatch: out.player ? mapPlayerToPatch(out.player, base) : undefined,
  };
}

export async function checkBotSession(baseUrl: string): Promise<{
  status: SessionProbeStatus;
  signedIn: boolean;
  needsRegistration: boolean;
  playerPatch?: Partial<PlayerState>;
}> {
  const base = cleanBaseUrl(baseUrl);
  await ensureNativeSessionRestored();
  try {
    const out = await apiRequest<{
      signedIn?: boolean;
      needsRegistration?: boolean;
      player?: Record<string, any>;
    }>(base, '/auth/session', { timeoutMs: 22_000 });
    const signedIn = Boolean(out.signedIn);
    if (signedIn) {
      void flushNativeWebViewCookies();
    } else {
      setAuthToken(null);
    }
    return {
      status: signedIn ? 'signed_in' : 'signed_out',
      signedIn,
      needsRegistration: Boolean(out.needsRegistration),
      playerPatch: out.player ? mapPlayerToPatch(out.player, base) : undefined,
    };
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 401) {
      setAuthToken(null);
      return {
        status: 'signed_out',
        signedIn: false,
        needsRegistration: false,
      };
    }
    return {
      status: 'unreachable',
      signedIn: false,
      needsRegistration: false,
    };
  }
}

export async function logoutBotSession(baseUrl: string): Promise<void> {
  try {
    await apiRequest(baseUrl, '/auth/logout', { method: 'POST', body: {} });
  } finally {
    setAuthToken(null, { skipNativeClear: true });
    await clearNativeSessionToken();
    invalidateBotWorldCache();
  }
}

/* ────────────────────────────── MUTATIONS ───────────────────────────────── */

export async function buyBotShopItem(baseUrl: string, id: string, qty = 1) {
  return apiRequest<{ ok: boolean; message?: string; solars?: number; gems?: number }>(
    baseUrl,
    '/shop/buy',
    { method: 'POST', body: { id, qty } }
  );
}

export async function spinBotBanner(baseUrl: string, characterId: string, count = 1) {
  return apiRequest<{
    ok: boolean;
    won?: boolean;
    message?: string;
    rewardLabel?: string;
    character?: { id?: string; name?: string; rarity?: string; image?: string } | null;
  }>(
    baseUrl,
    `/characters/${encodeURIComponent(characterId)}/spin`,
    { method: 'POST', body: { count } }
  );
}

export async function useBotInventoryItem(baseUrl: string, itemInstanceId: string) {
  return apiRequest<{ ok: boolean; message?: string }>(baseUrl, '/me/inventory/use', {
    method: 'POST',
    body: { itemInstanceId },
  });
}

export async function equipBotItem(baseUrl: string, itemInstanceId: string, slot: string) {
  return apiRequest<{ ok: boolean; message?: string }>(baseUrl, '/me/equipment/equip', {
    method: 'POST',
    body: { itemInstanceId, slot },
  });
}

export async function unequipBotSlot(baseUrl: string, slot: string) {
  return apiRequest<{ ok: boolean; message?: string }>(baseUrl, '/me/equipment/unequip', {
    method: 'POST',
    body: { slot },
  });
}

export async function claimBotQuest(baseUrl: string, id: string) {
  return apiRequest<{ ok: boolean; message?: string }>(baseUrl, '/quests/claim', {
    method: 'POST',
    body: { id },
  });
}

export async function patchBotProfile(
  baseUrl: string,
  patch: { name?: string; bio?: string }
) {
  return apiRequest<{ ok: boolean }>(baseUrl, '/me', {
    method: 'PATCH',
    body: patch,
  });
}

export async function updateBotProfileImage(
  baseUrl: string,
  kind: 'pfp' | 'banner',
  payload: { url?: string; image?: string }
) {
  const candidate = payload.url ?? payload.image ?? '';
  if (!isSafeImageUrl(candidate)) {
    throw new Error('Invalid image URL or file.');
  }
  return apiRequest<{ ok: boolean; url?: string }>(baseUrl, `/me/${kind}`, {
    method: 'POST',
    body: payload,
  });
}

export async function deleteBotProfileImage(baseUrl: string, kind: 'pfp' | 'banner') {
  return apiRequest<{ ok: boolean }>(baseUrl, `/me/${kind}`, {
    method: 'DELETE',
  });
}

const PUBLIC_PLAYER_CACHE_TTL_MS = 5 * 60_000;
const PUBLIC_PLAYER_CACHE_MAX = 200;
const publicPlayerCache = new Map<string, { expiresAt: number; profile: PublicPlayerProfile }>();

function getCachedPublicPlayer(uid: string): PublicPlayerProfile | null {
  const entry = publicPlayerCache.get(uid);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    publicPlayerCache.delete(uid);
    return null;
  }
  return entry.profile;
}

function setCachedPublicPlayer(profile: PublicPlayerProfile): void {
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

function clearPublicPlayerCache(): void {
  publicPlayerCache.clear();
}

export async function fetchBotPublicPlayer(
  baseUrl: string,
  uid: string
): Promise<PublicPlayerProfile> {
  const cleanUid = uid.trim();
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<{
    ok: boolean;
    player?: Record<string, any>;
    rankings?: Record<string, { position: number; of: number } | null>;
    isSelf?: boolean;
  }>(base, `/players/${encodeURIComponent(cleanUid)}`);

  const p = res.player ?? {};
  const statsObj = p.stats && typeof p.stats === 'object' ? p.stats : {};
  const recordObj = p.record && typeof p.record === 'object' ? p.record : {};
  const fameObj = p.fame && typeof p.fame === 'object' ? p.fame : null;
  const xpProg = p.xpProgress && typeof p.xpProgress === 'object' ? p.xpProgress : {};
  const dungeonObj = p.dungeon && typeof p.dungeon === 'object' ? p.dungeon : {};
  const eqChar = p.equippedCharacter && typeof p.equippedCharacter === 'object' ? p.equippedCharacter : null;

  const cleanRankings: Record<string, { position: number; of: number }> = {};
  if (res.rankings && typeof res.rankings === 'object') {
    for (const [k, v] of Object.entries(res.rankings)) {
      if (v && typeof v === 'object' && typeof v.position === 'number' && Number.isFinite(v.position)) {
        cleanRankings[k] = { position: v.position, of: safeNumber(v.of, 0) };
      }
    }
  }

  const rawAvatar =
    p.avatarUrl ?? p.pfpUrl ?? p.pfp ?? p.avatar ?? p.selectedPfp ?? p.profile?.avatarUrl;
  const rawBanner = p.bannerUrl ?? p.banner ?? p.selectedBanner ?? p.profile?.bannerUrl;

  const profile: PublicPlayerProfile = {
    uid: String(p.uid ?? cleanUid),
    name: cleanServerText(p.name, 'Hunter'),
    handle: typeof p.username === 'string' ? p.username : undefined,
    title: p.title ? cleanServerText(p.title) : undefined,
    bio: p.bio ? cleanServerText(p.bio) : undefined,
    avatarUrl:
      typeof rawAvatar === 'string' && rawAvatar.trim()
        ? resolveItemArtUrl(rawAvatar, base)
        : null,
    bannerUrl:
      typeof rawBanner === 'string' && rawBanner.trim()
        ? resolveItemArtUrl(rawBanner, base)
        : null,
    level: Math.max(1, safeNumber(p.level, 1)),
    classId: typeof p.classId === 'string' ? p.classId : undefined,
    raceId: typeof p.raceId === 'string' ? p.raceId : undefined,
    rankTitle: p.rank?.title ? cleanServerText(p.rank.title) : undefined,
    rankEpithet: p.rank?.epithet ? cleanServerText(p.rank.epithet) : undefined,
    xpIntoLevel: safeNumber(xpProg.intoLevel, 0),
    xpForLevel: Math.max(1, safeNumber(xpProg.forLevel, 100)),
    xpMaxed: Boolean(xpProg.maxed),
    hp: safeNumber(p.hp, 100),
    maxHp: Math.max(1, safeNumber(p.maxHp, 100)),
    mp: safeNumber(p.mp, 0),
    maxMp: Math.max(1, safeNumber(p.maxMp, 100)),
    stats: {
      str: safeNumber(statsObj.str, 0),
      agi: safeNumber(statsObj.agi, 0),
      int: safeNumber(statsObj.int, 0),
      def: safeNumber(statsObj.def, 0),
      lck: safeNumber(statsObj.lck, 0),
    },
    wins: safeNumber(recordObj.wins, 0),
    losses: safeNumber(recordObj.losses, 0),
    fame: safeNumber(fameObj ? fameObj.value : p.fame, 0),
    fameDisplay: fameObj?.formatted ? String(fameObj.formatted) : undefined,
    fameTitle: fameObj?.tier?.label
      ? cleanServerText(fameObj.tier.label)
      : fameObj?.tier?.title
        ? cleanServerText(fameObj.tier.title)
        : undefined,
    deepestFloor: safeNumber(dungeonObj.deepestFloor, 0),
    conquered: safeNumber(dungeonObj.conquered, 0),
    premiumActive: Boolean(p.premium?.active ?? p.premium),
    role: typeof p.role === 'string' ? cleanServerText(p.role) : undefined,
    isMod: Boolean(p.isMod ?? p.mod),
    isStaff: Boolean(p.isStaff ?? p.staff),
    isAdmin: Boolean(p.isAdmin ?? p.admin ?? p.isOwner ?? p.owner ?? p.founder),
    guildId: typeof p.guildId === 'string' ? p.guildId : null,
    badges: Array.isArray(p.badges)
      ? p.badges
          .filter((b: unknown): b is Record<string, any> => Boolean(b && typeof b === 'object'))
          .map((b) => ({
            id: String(b.id ?? ''),
            name: cleanServerText(b.name, 'Badge'),
            emoji: typeof b.emoji === 'string' ? b.emoji : undefined,
            image: typeof b.image === 'string' ? resolveItemArtUrl(b.image, base) : undefined,
          }))
      : [],
    isSelf: Boolean(res.isSelf),
    registeredAt: typeof p.registeredAt === 'string' ? p.registeredAt : undefined,
    equippedCharacter: eqChar
      ? {
          id: String(eqChar.id ?? ''),
          name: cleanServerText(eqChar.name, 'Character'),
          rarity: typeof eqChar.rarity === 'string' ? eqChar.rarity : undefined,
          ability: cleanServerText(
            eqChar.ability?.name ?? (typeof eqChar.ability === 'string' ? eqChar.ability : ''),
            ''
          ),
          image: resolveItemArtUrl(eqChar.image ?? eqChar.spinImage, base),
        }
      : null,
    rankings: cleanRankings,
  };

  setCachedPublicPlayer(profile);
  return profile;
}

export async function fetchBotCharacterDetail(
  baseUrl: string,
  characterId: string
): Promise<CharacterDetailInfo> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<{
    ok: boolean;
    wielderCount?: number;
    wielders?: Array<Record<string, any>>;
  }>(base, `/characters/${encodeURIComponent(characterId)}`);
  return {
    wielderCount: safeNumber(res.wielderCount, 0),
    wielders: Array.isArray(res.wielders)
      ? res.wielders.map((w) => ({
          uid: String(w.uid ?? ''),
          name: cleanServerText(w.name, 'Hunter'),
          level: Math.max(1, safeNumber(w.level, 1)),
          avatarUrl:
            typeof w.avatarUrl === 'string' && w.avatarUrl.trim()
              ? resolveItemArtUrl(w.avatarUrl, base)
              : null,
        }))
      : [],
  };
}

export async function hydrateLeaderboardAvatars(
  baseUrl: string,
  rows: LeaderboardEntry[],
  maxFetch = 15
): Promise<LeaderboardEntry[]> {
  const base = cleanBaseUrl(baseUrl);
  const targets = rows
    .slice(0, maxFetch)
    .filter((r) => r.uid && !r.uid.startsWith('row_') && !r.avatarUrl);
  if (targets.length === 0) return rows;

  await Promise.allSettled(
    targets.map(async (r) => {
      if (getCachedPublicPlayer(r.uid)) return;
      await fetchBotPublicPlayer(base, r.uid);
    })
  );

  return rows.map((r) => {
    const cached = getCachedPublicPlayer(r.uid);
    if (!r.avatarUrl && cached?.avatarUrl) {
      return { ...r, avatarUrl: cached.avatarUrl };
    }
    return r;
  });
}

export async function fetchBotLeaderboard(
  baseUrl: string,
  board = 'wealth',
  limit = 50
): Promise<{ rows: LeaderboardEntry[]; you: LeaderboardEntry | null }> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<{
    ok: boolean;
    rows?: Array<Record<string, any>>;
    you?: Record<string, any> | null;
  }>(base, `/leaderboard?board=${encodeURIComponent(board)}&limit=${limit}`);

  const palette = ['#e08a6a', '#6aa8e0', '#c06ae0', '#6ae0b0', '#e0c46a', '#e06a8a'];
  const mapRow = (r: Record<string, any>, idx: number): LeaderboardEntry => {
    const uid = String(r.uid ?? `row_${idx}`);
    const cachedAvatar = getCachedPublicPlayer(uid)?.avatarUrl ?? null;
    const rawAvatar =
      typeof r.avatarUrl === 'string'
        ? resolveItemArtUrl(r.avatarUrl, base)
        : typeof r.pfp === 'string'
          ? resolveItemArtUrl(r.pfp, base)
          : cachedAvatar;
    return {
      uid,
      position: safeNumber(r.position, idx + 1),
      name: cleanServerText(r.name, 'Hunter'),
      handle: typeof r.username === 'string' ? r.username : undefined,
      title: r.title ? cleanServerText(r.title) : undefined,
      level: Math.max(1, safeNumber(r.level, 1)),
      score: safeNumber(r.score, 0),
      display: cleanServerText(r.display, String(safeNumber(r.score, 0))),
      rankTitle: r.rank?.title ? cleanServerText(r.rank.title) : undefined,
      premium: Boolean(r.premium),
      role: typeof r.role === 'string' ? cleanServerText(r.role) : undefined,
      isMod: Boolean(r.isMod ?? r.mod),
      isStaff: Boolean(r.isStaff ?? r.staff),
      isAdmin: Boolean(r.isAdmin ?? r.admin ?? r.isOwner ?? r.owner ?? r.founder),
      accent: palette[idx % palette.length],
      avatarUrl: rawAvatar,
    };
  };

  return {
    rows: (res.rows ?? []).map(mapRow),
    you: res.you ? mapRow(res.you, 0) : null,
  };
}

export async function searchBotPlayers(
  baseUrl: string,
  query: string
): Promise<{
  matches: LeaderboardEntry[];
  lookupMatch: LookupAccountResult | null;
}> {
  const q = query.trim().toLowerCase();
  if (!q) return { matches: [], lookupMatch: null };
  const base = cleanBaseUrl(baseUrl);

  const boardsToScan = ['level', 'wealth', 'fame', 'floor', 'wins'];
  const boardResults = await Promise.allSettled(
    boardsToScan.map((b) => fetchBotLeaderboard(base, b, 100))
  );

  const seen = new Map<string, LeaderboardEntry>();
  for (const res of boardResults) {
    if (res.status !== 'fulfilled') continue;
    for (const r of res.value.rows) {
      if (
        !seen.has(r.uid) &&
        (r.name.toLowerCase().includes(q) ||
          (r.handle && r.handle.toLowerCase().includes(q)) ||
          (r.title && r.title.toLowerCase().includes(q)))
      ) {
        seen.set(r.uid, r);
      }
    }
  }

  let matches = Array.from(seen.values()).sort((a, b) => b.level - a.level);
  let lookupMatch: LookupAccountResult | null = null;
  if (matches.length === 0) {
    try {
      lookupMatch = await lookupBotAccount(base, query.trim());
    } catch {
      lookupMatch = null;
    }
  } else {
    matches = await hydrateLeaderboardAvatars(base, matches, 12);
  }

  return { matches, lookupMatch };
}

export async function fetchBotWorldData(
  baseUrl: string,
  currentSignedIn: boolean,
  forceRefresh = false
): Promise<LiveBotSyncResult> {
  const base = cleanBaseUrl(baseUrl);
  if (forceRefresh) {
    invalidateBotWorldCache();
  }

  try {
    const health = await apiRequest<{ ok?: boolean; players?: number; bots?: { connected?: number } }>(
      base,
      '/health',
      { auth: false }
    );

    const [
      metaRes,
      shopRes,
      seasonRes,
      charsRes,
      spinsRes,
      boardRes,
      premiumRes,
      pokeMetaRes,
      guildsRes,
      meRes,
      questsRes,
      ranksRes,
    ] = await Promise.allSettled([
      apiRequest<Record<string, any>>(base, '/meta', {
        auth: false,
        cacheTtlMs: PUBLIC_FRESH_TTL_MS,
        staleTtlMs: PUBLIC_STALE_TTL_MS,
      }),
      apiRequest<Record<string, any>>(base, '/shop', {
        cacheTtlMs: PUBLIC_FRESH_TTL_MS,
        staleTtlMs: PUBLIC_STALE_TTL_MS,
      }),
      apiRequest<Record<string, any>>(base, '/season'),
      apiRequest<{ ok: boolean; characters?: Array<Record<string, any>> }>(base, '/characters'),
      apiRequest<{ ok: boolean; banners?: Array<Record<string, any>> }>(base, '/spins'),
      fetchBotLeaderboard(base, 'wealth', 15),
      apiRequest<Record<string, any>>(base, '/premium', {
        auth: false,
        cacheTtlMs: PUBLIC_FRESH_TTL_MS,
        staleTtlMs: PUBLIC_STALE_TTL_MS,
      }),
      apiRequest<Record<string, any>>(base, '/pokemon/meta', {
        auth: false,
        cacheTtlMs: PUBLIC_FRESH_TTL_MS,
        staleTtlMs: PUBLIC_STALE_TTL_MS,
      }),
      apiRequest<{ guilds?: Array<Record<string, any>> }>(base, '/guilds', {
        auth: false,
        cacheTtlMs: 45_000,
        staleTtlMs: 300_000,
      }),
      currentSignedIn || hasAuthToken()
        ? apiRequest<{ ok: boolean; player?: Record<string, any> }>(base, '/me')
        : Promise.resolve(null),
      currentSignedIn || hasAuthToken()
        ? apiRequest<Record<string, any>>(base, '/quests')
        : Promise.resolve(null),
      currentSignedIn || hasAuthToken()
        ? apiRequest<{ ok: boolean; rankings?: Record<string, { position: number; of: number }> }>(
            base,
            '/me/rankings'
          )
        : Promise.resolve(null),
    ]);

    const result: LiveBotSyncResult = {
      connected: Boolean(health?.ok ?? true),
    };

    if (metaRes.status === 'fulfilled' && metaRes.value) {
      const m = metaRes.value;
      result.serverName = cleanServerText(m.botName, 'Astral Fantasy');
      result.meta = {
        botName: cleanServerText(m.botName, 'Astral Fantasy'),
        prefix: String(m.prefix ?? '.'),
        botNumber: typeof m.botNumber === 'string' ? m.botNumber : null,
        supportGroupLink: typeof m.supportGroupLink === 'string' ? m.supportGroupLink : null,
        classes: Array.isArray(m.classes) ? m.classes : [],
        races: Array.isArray(m.races) ? m.races : [],
        ranks: Array.isArray(m.ranks) ? m.ranks : [],
        boards: Array.isArray(m.boards) ? m.boards : [],
      };
    }

    if (shopRes.status === 'fulfilled' && Array.isArray(shopRes.value?.shelves)) {
      const flat: ShopEntry[] = [];
      for (const shelf of shopRes.value.shelves) {
        const shelfKey = String(shelf.key ?? shelf.label ?? 'other').toLowerCase();
        const shelfLabel = cleanServerText(shelf.label ?? shelf.title, 'Items');

        const pushRow = (row: Record<string, any>, groupLabel?: string) => {
          if (!row?.id || !row?.name || row.buyPrice == null) return;
          const rarity = cleanServerText(row.rarity, 'common').toLowerCase();
          flat.push({
            id: String(row.id),
            name: cleanServerText(row.name),
            shelfKey,
            shelfLabel,
            groupLabel,
            type: cleanServerText(row.type, shelfKey).toLowerCase(),
            slot: typeof row.slot === 'string' ? row.slot : null,
            currency: row.currency === 'gems' ? 'gems' : 'solars',
            price: Number(row.buyPrice),
            sellPrice: row.sellPrice != null ? Number(row.sellPrice) : null,
            levelReq: Number(row.levelReq ?? 1),
            rarity,
            desc: cleanServerText(row.description ?? row.effectSummary, 'Available in the Astral Bot Shop.'),
            effectSummary: typeof row.effectSummary === 'string' ? cleanServerText(row.effectSummary) : null,
            image: resolveItemArtUrl(row.image ?? `/assets/items/${row.id}.png`, base),
            statBonuses: row.statBonuses && typeof row.statBonuses === 'object' ? row.statBonuses : null,
            damage: row.damage != null ? Number(row.damage) : null,
            colors: RARITY_COLORS[rarity] ?? RARITY_COLORS.common,
          });
        };

        if (Array.isArray(shelf.groups)) {
          for (const group of shelf.groups) {
            const gLabel = cleanServerText(group.label, '');
            for (const row of group.rows ?? []) {
              pushRow(row, gLabel);
            }
          }
        }
        if (Array.isArray(shelf.items)) {
          for (const row of shelf.items) {
            pushRow(row);
          }
        }
      }
      result.shopItems = flat;
    }

    const spinsMap = new Map<string, Record<string, any>>();
    if (spinsRes.status === 'fulfilled' && Array.isArray(spinsRes.value?.banners)) {
      for (const b of spinsRes.value.banners) {
        const cid = String(b.character?.id ?? '');
        if (cid) spinsMap.set(cid, b);
      }
    }

    if (charsRes.status === 'fulfilled' && Array.isArray(charsRes.value?.characters)) {
      result.characters = charsRes.value.characters.map((c) => {
        const mapped = mapCharacterRecord(c, base);
        const banner = spinsMap.get(mapped.id);
        if (banner) {
          const claimed = Boolean(banner.claimed || banner.claimedBy || mapped.claimed || mapped.claimedBy);
          const locked = Boolean(banner.locked ?? mapped.locked);
          const unreleased = Boolean(banner.unreleased);
          const owned = Boolean(banner.owned ?? mapped.owned);
          const spinsLeft = banner.spinsLeft != null ? Number(banner.spinsLeft) : mapped.spinsLeft;
          return {
            ...mapped,
            claimed,
            claimedBy: typeof banner.claimedBy === 'string' ? banner.claimedBy : mapped.claimedBy,
            claimedByYou: Boolean(banner.claimedByYou),
            locked,
            unreleased,
            owned,
            canSpin:
              Boolean(banner.canSpin) &&
              !claimed &&
              !locked &&
              !unreleased &&
              !owned &&
              !mapped.frozen &&
              (spinsLeft == null || spinsLeft > 0),
            spinCost: banner.cost != null ? Number(banner.cost) : mapped.spinCost,
            spinCurrency: banner.currency === 'solars' ? 'solars' : 'gems',
            spinsLeft,
            maxSpins: banner.maxSpins != null ? Number(banner.maxSpins) : undefined,
          };
        }
        return mapped;
      });
    }

    // Include spin-only characters from /spins not already in /characters
    if (spinsRes.status === 'fulfilled' && Array.isArray(spinsRes.value?.banners)) {
      const existingIds = new Set((result.characters ?? []).map((c) => c.id));
      for (const b of spinsRes.value.banners) {
        const cid = String(b.character?.id ?? '');
        if (cid && !existingIds.has(cid) && b.character) {
          const extra = mapCharacterRecord({ ...b.character, ...b }, base);
          result.characters = [...(result.characters ?? []), extra];
        }
      }
    }

    if (seasonRes.status === 'fulfilled' && seasonRes.value?.season) {
      const sv = seasonRes.value;
      const s = sv.season;
      const tiersRaw: Array<Record<string, any>> = Array.isArray(sv.tiers) ? sv.tiers : [];
      const tiers: SeasonTierItem[] = tiersRaw.map((t) => ({
        tier: Number(t.tier ?? 0),
        reached: Boolean(t.reached),
        claimed: Boolean(t.claimed),
        freeLabel: cleanServerText(t.free?.label ?? t.free?.name, 'Reward'),
        premiumLabel: cleanServerText(t.premium?.label ?? t.premium?.name, 'Premium Bonus'),
        freeImage: resolveItemArtUrl(t.free?.image, base),
        premiumImage: resolveItemArtUrl(t.premium?.image, base),
      }));

      result.season = {
        id: String(s.id ?? 'season_02'),
        number: Number(s.number ?? 2),
        name: cleanServerText(s.name, 'Active Season'),
        tag: sv.active ? 'ACTIVE SEASON' : 'SEASON PASS',
        description: cleanServerText(s.description, ''),
        durationDays: Number(s.durationDays ?? 65),
        tierCount: Number(s.tierCount ?? 40),
        currencyLabel: cleanServerText(sv.currencyLabel ?? s.currencyLabel, 'Stars'),
        remainingMs: Number(sv.runtime?.remainingMs ?? 0),
        arcs: Array.isArray(s.arcs) ? s.arcs.map((a: unknown) => cleanServerText(a)) : [],
        tiers,
        playerTier: sv.player?.tier != null ? Number(sv.player.tier) : 0,
        playerPoints: sv.player?.points != null ? Number(sv.player.points) : 0,
        playerPassXp: sv.player?.passXp != null ? Number(sv.player.passXp) : 0,
        progressPercent: sv.player?.progressPercent != null ? Number(sv.player.progressPercent) : 0,
      };

      if (Array.isArray(s.roster)) {
        const byCharId = new Map((result.characters ?? []).map((c) => [c.id, c]));
        result.seasonRoster = s.roster.map((c: Record<string, any>) => {
          const mapped = mapCharacterRecord(c, base);
          const merged = byCharId.get(mapped.id);
          return merged ? { ...mapped, ...merged, image: merged.image || mapped.image } : mapped;
        });
      }
    }

    if (boardRes.status === 'fulfilled' && boardRes.value) {
      result.leaderboard = await hydrateLeaderboardAvatars(base, boardRes.value.rows, 6).catch(
        () => boardRes.value.rows
      );
    }

    if (premiumRes.status === 'fulfilled' && premiumRes.value) {
      const p = premiumRes.value;
      const perksMap: Record<string, string[]> = {
        weekly: ['2x Daily Solar Stipend', 'Priority Command Queue', 'Custom Profile Banner'],
        monthly: ['Everything in Weekly', '+25% Season Pass XP & Fame', 'Daily Auto-Revive'],
        yearly: ['Everything in Monthly', 'Lowest Daily Cost', 'Full Year Sovereign Coverage'],
      };
      if (Array.isArray(p.plans)) {
        result.premiumPlans = p.plans.map((pl: Record<string, any>) => ({
          id: String(pl.id),
          label: cleanServerText(pl.label),
          priceNaira: Number(pl.priceNaira ?? 0),
          durationDays: Number(pl.durationDays ?? 30),
          perDayNaira: pl.perDayNaira != null ? Number(pl.perDayNaira) : undefined,
          popular: pl.id === 'monthly',
          perks: perksMap[String(pl.id)] ?? ['Season Pass Bonus', 'Custom Profile Media'],
        }));
      }
      if (Array.isArray(p.gemPackages)) {
        result.gemPackages = p.gemPackages.map((g: Record<string, any>) => ({
          id: String(g.id),
          gems: Number(g.gems ?? 0),
          priceNaira: Number(g.priceNaira ?? 0),
          perGemNaira: g.perGemNaira != null ? Number(g.perGemNaira) : undefined,
        }));
      }
    }

    if (pokeMetaRes.status === 'fulfilled' && pokeMetaRes.value) {
      result.pokemonRegions = Array.isArray(pokeMetaRes.value.regions) ? pokeMetaRes.value.regions : [];
      result.pokemonStarters = Array.isArray(pokeMetaRes.value.starters) ? pokeMetaRes.value.starters : [];
    }

    if (guildsRes.status === 'fulfilled' && Array.isArray(guildsRes.value?.guilds)) {
      result.guilds = guildsRes.value.guilds.map((g, idx) => mapGuildSummary(g, base, idx));
    }

    if (meRes.status === 'fulfilled' && meRes.value?.player) {
      const patch = mapPlayerToPatch(meRes.value.player, base);
      if (patch.uid && (!patch.pfpUrl || !patch.bannerUrl)) {
        const pub = await fetchBotPublicPlayer(base, patch.uid).catch(() => null);
        if (pub) {
          if (!patch.pfpUrl && pub.avatarUrl) patch.pfpUrl = pub.avatarUrl;
          if (!patch.bannerUrl && pub.bannerUrl) patch.bannerUrl = pub.bannerUrl;
        }
      }
      result.playerPatch = patch;
    }

    if (questsRes.status === 'fulfilled' && questsRes.value) {
      const rawList = Array.isArray(questsRes.value.quests)
        ? questsRes.value.quests
        : Array.isArray(questsRes.value.daily)
          ? [...questsRes.value.daily, ...(questsRes.value.weekly ?? [])]
          : [];
      result.quests = rawList.map((q: Record<string, any>) => ({
        id: String(q.id ?? ''),
        name: cleanServerText(q.name ?? q.title, 'Quest'),
        desc: cleanServerText(q.description ?? q.desc, ''),
        track: cleanServerText(q.track ?? q.period, 'daily'),
        current: Number(q.progress ?? q.current ?? 0),
        goal: Number(q.goal ?? q.target ?? 1),
        claimed: Boolean(q.claimed),
        ready: Boolean(q.ready ?? (!q.claimed && Number(q.progress ?? 0) >= Number(q.goal ?? 1))),
        rewardLabel: cleanServerText(q.rewardLabel, ''),
      }));
    }

    if (ranksRes.status === 'fulfilled' && ranksRes.value?.rankings && typeof ranksRes.value.rankings === 'object') {
      const cleanRankings: Record<string, { position: number; of: number }> = {};
      for (const [boardKey, val] of Object.entries(ranksRes.value.rankings)) {
        if (val && typeof val === 'object' && typeof val.position === 'number') {
          cleanRankings[boardKey] = {
            position: val.position,
            of: Number(val.of ?? 0),
          };
        }
      }
      result.rankings = cleanRankings;
    }

    return result;
  } catch (err) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : 'Unable to reach Bot Server.',
    };
  }
}

function mapQuestsPayload(raw: Record<string, any> | null | undefined): QuestProgressItem[] {
  if (!raw) return [];
  const rawList = Array.isArray(raw.quests)
    ? raw.quests
    : Array.isArray(raw.daily)
      ? [...raw.daily, ...(raw.weekly ?? [])]
      : [];
  return rawList.map((q: Record<string, any>) => ({
    id: String(q.id ?? ''),
    name: cleanServerText(q.name ?? q.title, 'Quest'),
    desc: cleanServerText(q.description ?? q.desc, ''),
    track: cleanServerText(q.track ?? q.period, 'daily'),
    current: Number(q.progress ?? q.current ?? 0),
    goal: Number(q.goal ?? q.target ?? 1),
    claimed: Boolean(q.claimed),
    ready: Boolean(q.ready ?? (!q.claimed && Number(q.progress ?? 0) >= Number(q.goal ?? 1))),
    rewardLabel: cleanServerText(q.rewardLabel, ''),
  }));
}

export async function syncBotPlayerOnly(baseUrl: string): Promise<{
  playerPatch?: Partial<PlayerState>;
  quests?: QuestProgressItem[];
  rankings?: Record<string, { position: number; of: number }>;
}> {
  const base = cleanBaseUrl(baseUrl);
  const [meRes, questsRes, ranksRes] = await Promise.allSettled([
    apiRequest<{ ok: boolean; player?: Record<string, any> }>(base, '/me'),
    apiRequest<Record<string, any>>(base, '/quests'),
    apiRequest<{ ok: boolean; rankings?: Record<string, { position: number; of: number }> }>(
      base,
      '/me/rankings'
    ),
  ]);

  let playerPatch: Partial<PlayerState> | undefined;
  if (meRes.status === 'fulfilled' && meRes.value?.player) {
    playerPatch = mapPlayerToPatch(meRes.value.player, base);
    if (playerPatch.uid && (!playerPatch.pfpUrl || !playerPatch.bannerUrl)) {
      const pub = await fetchBotPublicPlayer(base, playerPatch.uid).catch(() => null);
      if (pub) {
        if (!playerPatch.pfpUrl && pub.avatarUrl) playerPatch.pfpUrl = pub.avatarUrl;
        if (!playerPatch.bannerUrl && pub.bannerUrl) playerPatch.bannerUrl = pub.bannerUrl;
      }
    }
  }

  let quests: QuestProgressItem[] | undefined;
  if (questsRes.status === 'fulfilled' && questsRes.value) {
    quests = mapQuestsPayload(questsRes.value);
  }

  let rankings: Record<string, { position: number; of: number }> | undefined;
  if (ranksRes.status === 'fulfilled' && ranksRes.value?.rankings && typeof ranksRes.value.rankings === 'object') {
    const cleanRankings: Record<string, { position: number; of: number }> = {};
    for (const [boardKey, val] of Object.entries(ranksRes.value.rankings)) {
      if (val && typeof val === 'object' && typeof val.position === 'number') {
        cleanRankings[boardKey] = {
          position: val.position,
          of: Number(val.of ?? 0),
        };
      }
    }
    rankings = cleanRankings;
  }

  return { playerPatch, quests, rankings };
}

export async function syncBotCharactersAndSeason(baseUrl: string): Promise<{
  season?: SeasonEntry;
  seasonRoster?: CharacterEntry[];
  characters?: CharacterEntry[];
}> {
  const base = cleanBaseUrl(baseUrl);
  invalidateCharactersAndSeasonCache(base);

  const [seasonRes, charsRes, spinsRes] = await Promise.allSettled([
    apiRequest<Record<string, any>>(base, '/season'),
    apiRequest<{ ok: boolean; characters?: Array<Record<string, any>> }>(base, '/characters'),
    apiRequest<{ ok: boolean; banners?: Array<Record<string, any>> }>(base, '/spins'),
  ]);

  const spinsMap = new Map<string, Record<string, any>>();
  if (spinsRes.status === 'fulfilled' && Array.isArray(spinsRes.value?.banners)) {
    for (const b of spinsRes.value.banners) {
      const cid = String(b.character?.id ?? '');
      if (cid) spinsMap.set(cid, b);
    }
  }

  let characters: CharacterEntry[] | undefined;
  if (charsRes.status === 'fulfilled' && Array.isArray(charsRes.value?.characters)) {
    characters = charsRes.value.characters.map((c) => {
      const mapped = mapCharacterRecord(c, base);
      const banner = spinsMap.get(mapped.id);
      if (banner) {
        const claimed = Boolean(banner.claimed || banner.claimedBy || mapped.claimed || mapped.claimedBy);
        const locked = Boolean(banner.locked ?? mapped.locked);
        const unreleased = Boolean(banner.unreleased);
        const owned = Boolean(banner.owned ?? mapped.owned);
        const spinsLeft = banner.spinsLeft != null ? Number(banner.spinsLeft) : mapped.spinsLeft;
        return {
          ...mapped,
          claimed,
          claimedBy: typeof banner.claimedBy === 'string' ? banner.claimedBy : mapped.claimedBy,
          claimedByYou: Boolean(banner.claimedByYou),
          locked,
          unreleased,
          owned,
          canSpin:
            Boolean(banner.canSpin) &&
            !claimed &&
            !locked &&
            !unreleased &&
            !owned &&
            !mapped.frozen &&
            (spinsLeft == null || spinsLeft > 0),
          spinCost: banner.cost != null ? Number(banner.cost) : mapped.spinCost,
          spinCurrency: banner.currency === 'solars' ? 'solars' : 'gems',
          spinsLeft,
          maxSpins: banner.maxSpins != null ? Number(banner.maxSpins) : undefined,
        };
      }
      return mapped;
    });
  }

  if (spinsRes.status === 'fulfilled' && Array.isArray(spinsRes.value?.banners)) {
    const existingIds = new Set((characters ?? []).map((c) => c.id));
    for (const b of spinsRes.value.banners) {
      const cid = String(b.character?.id ?? '');
      if (cid && !existingIds.has(cid) && b.character) {
        const extra = mapCharacterRecord({ ...b.character, ...b }, base);
        characters = [...(characters ?? []), extra];
      }
    }
  }

  let season: SeasonEntry | undefined;
  let seasonRoster: CharacterEntry[] | undefined;
  if (seasonRes.status === 'fulfilled' && seasonRes.value?.season) {
    const sv = seasonRes.value;
    const s = sv.season;
    const tiersRaw: Array<Record<string, any>> = Array.isArray(sv.tiers) ? sv.tiers : [];
    const tiers: SeasonTierItem[] = tiersRaw.map((t) => ({
      tier: Number(t.tier ?? 0),
      reached: Boolean(t.reached),
      claimed: Boolean(t.claimed),
      freeLabel: cleanServerText(t.free?.label ?? t.free?.name, 'Reward'),
      premiumLabel: cleanServerText(t.premium?.label ?? t.premium?.name, 'Premium Bonus'),
      freeImage: resolveItemArtUrl(t.free?.image, base),
      premiumImage: resolveItemArtUrl(t.premium?.image, base),
    }));

    season = {
      id: String(s.id ?? 'season_02'),
      number: Number(s.number ?? 2),
      name: cleanServerText(s.name, 'Active Season'),
      tag: sv.active ? 'ACTIVE SEASON' : 'SEASON PASS',
      description: cleanServerText(s.description, ''),
      durationDays: Number(s.durationDays ?? 65),
      tierCount: Number(s.tierCount ?? 40),
      currencyLabel: cleanServerText(sv.currencyLabel ?? s.currencyLabel, 'Stars'),
      remainingMs: Number(sv.runtime?.remainingMs ?? 0),
      arcs: Array.isArray(s.arcs) ? s.arcs.map((a: unknown) => cleanServerText(a)) : [],
      tiers,
      playerTier: sv.player?.tier != null ? Number(sv.player.tier) : 0,
      playerPoints: sv.player?.points != null ? Number(sv.player.points) : 0,
      playerPassXp: sv.player?.passXp != null ? Number(sv.player.passXp) : 0,
      progressPercent: sv.player?.progressPercent != null ? Number(sv.player.progressPercent) : 0,
    };

    if (Array.isArray(s.roster)) {
      const byCharId = new Map((characters ?? []).map((c) => [c.id, c]));
      seasonRoster = s.roster.map((c: Record<string, any>) => {
        const mapped = mapCharacterRecord(c, base);
        const merged = byCharId.get(mapped.id);
        return merged ? { ...mapped, ...merged, image: merged.image || mapped.image } : mapped;
      });
    }
  }

  return { season, seasonRoster, characters };
}

/* ────────────────────────────── GUILDS (READ-ONLY) ──────────────────────── */

function mapGuildSummary(raw: Record<string, any>, apiBase: string, idx = 0): GuildSummary {
  const id = String(raw.id ?? '');
  const rawImage =
    typeof raw.image === 'string' && raw.image.trim()
      ? raw.image
      : `/api/guilds/${encodeURIComponent(id)}/image`;
  const rawBanner =
    typeof raw.images?.banner === 'string' && raw.images.banner.trim()
      ? raw.images.banner
      : null;
  const rawPfp =
    typeof raw.images?.pfp === 'string' && raw.images.pfp.trim()
      ? raw.images.pfp
      : null;

  return {
    id,
    name: cleanServerText(raw.name, id || 'Guild'),
    emoji: typeof raw.emoji === 'string' ? raw.emoji : undefined,
    image: resolveItemArtUrl(rawImage, apiBase),
    images: {
      banner: rawBanner ? resolveItemArtUrl(rawBanner, apiBase) : null,
      pfp: rawPfp ? resolveItemArtUrl(rawPfp, apiBase) : null,
      updatedAt: raw.images?.updatedAt != null ? Number(raw.images.updatedAt) : undefined,
    },
    rank: raw.rank != null ? safeNumber(raw.rank, 0) : idx >= 0 ? idx + 1 : 0,
    power: safeNumber(raw.power, 0),
    memberCount: safeNumber(raw.memberCount, Array.isArray(raw.members) ? raw.members.length : 0),
    leader:
      raw.leader && typeof raw.leader === 'object'
        ? {
            id: String(raw.leader.id ?? ''),
            name: cleanServerText(raw.leader.name, 'Guild Leader'),
            level: Math.max(1, safeNumber(raw.leader.level, 1)),
          }
        : null,
    tier:
      raw.tier && typeof raw.tier === 'object'
        ? {
            id: String(raw.tier.id ?? ''),
            name: cleanServerText(raw.tier.name, 'Outpost'),
            rank: safeNumber(raw.tier.rank, 0),
            emoji: typeof raw.tier.emoji === 'string' ? raw.tier.emoji : null,
            blurb: typeof raw.tier.blurb === 'string' ? cleanServerText(raw.tier.blurb) : undefined,
          }
        : null,
    treasury: safeNumber(raw.treasury, 0),
    donations: raw.donations != null ? safeNumber(raw.donations, 0) : undefined,
    nextTier:
      raw.nextTier && typeof raw.nextTier === 'object'
        ? {
            id: String(raw.nextTier.id ?? ''),
            name: cleanServerText(raw.nextTier.name, 'Next Tier'),
            rank: safeNumber(raw.nextTier.rank, 0),
            treasury: safeNumber(raw.nextTier.treasury, 0),
            toGo: safeNumber(raw.nextTier.toGo, 0),
          }
        : null,
    perks:
      raw.perks && typeof raw.perks === 'object'
        ? {
            spoilsPct: safeNumber(raw.perks.spoilsPct, 0),
            duelSlots: safeNumber(raw.perks.duelSlots, 0),
            restPct: safeNumber(raw.perks.restPct, 0),
          }
        : null,
    description: typeof raw.description === 'string' ? cleanServerText(raw.description) : undefined,
    oath: typeof raw.oath === 'string' ? cleanServerText(raw.oath) : undefined,
    tag: typeof raw.tag === 'string' ? cleanServerText(raw.tag) : undefined,
    motd:
      raw.motd && typeof raw.motd === 'object' && typeof raw.motd.text === 'string'
        ? {
            text: cleanServerText(raw.motd.text),
            by: typeof raw.motd.by === 'string' ? raw.motd.by : undefined,
            at: raw.motd.at != null ? safeNumber(raw.motd.at, 0) : undefined,
          }
        : null,
  };
}

function mapGuildSlip(raw: Record<string, any>): GuildBoardSlip {
  const rewardObj = raw.reward && typeof raw.reward === 'object' ? raw.reward : null;
  const fallbackRewardParts: string[] = [];
  if (rewardObj?.solars) fallbackRewardParts.push(`${safeNumber(rewardObj.solars, 0).toLocaleString('en-US')} Solars`);
  if (rewardObj?.fame) fallbackRewardParts.push(`${safeNumber(rewardObj.fame, 0).toLocaleString('en-US')} Fame`);
  if (rewardObj?.gems) fallbackRewardParts.push(`${safeNumber(rewardObj.gems, 0).toLocaleString('en-US')} Gems`);

  return {
    id: String(raw.id ?? ''),
    name: cleanServerText(raw.name, 'Noticeboard Job'),
    rank: cleanServerText(raw.rank, 'copper').toLowerCase(),
    rankLabel: cleanServerText(raw.rankLabel ?? raw.rank, 'Job'),
    minLevel: Math.max(1, safeNumber(raw.minLevel, 1)),
    summary: cleanServerText(raw.summary ?? raw.description, ''),
    rewardLabel: cleanServerText(raw.rewardLabel, fallbackRewardParts.join(' · ') || 'Guild Reward'),
    sharedElsewhere: Boolean(raw.sharedElsewhere),
    steps: Array.isArray(raw.steps)
      ? raw.steps.map((st: Record<string, any>, idx: number) => ({
          index: safeNumber(st.index, idx),
          kind: cleanServerText(st.kind, 'step'),
          label: cleanServerText(st.label, 'Complete task'),
          done: typeof st.done === 'boolean' ? st.done : undefined,
          progress: st.progress != null ? safeNumber(st.progress, 0) : undefined,
          goal: st.goal != null ? safeNumber(st.goal, 0) : undefined,
        }))
      : [],
  };
}

function mapGuildActiveJob(raw: Record<string, any> | null | undefined): GuildActiveJob | null {
  if (!raw || typeof raw !== 'object') return null;
  const slip = raw.slip && typeof raw.slip === 'object' ? raw.slip : raw;
  const name = cleanServerText(slip.name ?? raw.name, '');
  if (!name) return null;

  const progress =
    raw.progress != null
      ? safeNumber(raw.progress, 0)
      : raw.current != null
        ? safeNumber(raw.current, 0)
        : undefined;
  const goal =
    raw.goal != null
      ? safeNumber(raw.goal, 0)
      : raw.target != null
        ? safeNumber(raw.target, 0)
        : undefined;

  return {
    id: typeof slip.id === 'string' ? slip.id : typeof raw.id === 'string' ? raw.id : undefined,
    name,
    rankLabel: cleanServerText(slip.rankLabel ?? slip.rank ?? raw.rankLabel, ''),
    summary: cleanServerText(slip.summary ?? raw.summary, ''),
    rewardLabel: cleanServerText(slip.rewardLabel ?? raw.rewardLabel, ''),
    stepIndex: raw.stepIndex != null ? safeNumber(raw.stepIndex, 0) : undefined,
    progress,
    goal,
    progressLabel: cleanServerText(raw.progressLabel ?? raw.statusLabel, ''),
    completed: Boolean(raw.completed ?? raw.done ?? (goal != null && progress != null && progress >= goal)),
    steps: Array.isArray(slip.steps)
      ? slip.steps.map((st: Record<string, any>, idx: number) => ({
          index: safeNumber(st.index, idx),
          kind: cleanServerText(st.kind, 'step'),
          label: cleanServerText(st.label, 'Step'),
          done: typeof st.done === 'boolean' ? st.done : undefined,
          progress: st.progress != null ? safeNumber(st.progress, 0) : undefined,
          goal: st.goal != null ? safeNumber(st.goal, 0) : undefined,
        }))
      : [],
  };
}

function mapGuildBoardData(raw: Record<string, any> | null | undefined): GuildBoardData | null {
  if (!raw || typeof raw !== 'object') return null;
  const slips = Array.isArray(raw.slips) ? raw.slips.map(mapGuildSlip) : [];
  const activeRaw = raw.activeJob ?? raw.active ?? raw.job ?? raw.current ?? null;
  return {
    dayStart: raw.dayStart != null ? safeNumber(raw.dayStart, 0) : undefined,
    postedCount: safeNumber(raw.postedCount, slips.length),
    turninCap: Math.max(1, safeNumber(raw.turninCap, 3)),
    gemCap: raw.gemCap != null ? safeNumber(raw.gemCap, 0) : undefined,
    turninsToday: raw.turninsToday != null ? safeNumber(raw.turninsToday, 0) : undefined,
    slips,
    activeJob: mapGuildActiveJob(activeRaw),
  };
}

export async function fetchBotGuilds(baseUrl: string): Promise<GuildSummary[]> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<{ guilds?: Array<Record<string, any>> }>(base, '/guilds', {
    auth: false,
  });
  return Array.isArray(res.guilds)
    ? res.guilds.map((g, idx) => mapGuildSummary(g, base, idx))
    : [];
}

export async function fetchBotGuildDetail(baseUrl: string, guildId: string): Promise<GuildDetail> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<Record<string, any>>(
    base,
    `/guilds/${encodeURIComponent(guildId)}`,
    { auth: false }
  );
  const summary = mapGuildSummary(res, base, -1);
  const members: GuildMember[] = Array.isArray(res.members)
    ? res.members.map((m: Record<string, any>) => ({
        id: String(m.id ?? ''),
        name: cleanServerText(m.name, 'Hunter'),
        level: Math.max(1, safeNumber(m.level, 1)),
        tag: typeof m.tag === 'string' ? cleanServerText(m.tag) : undefined,
        role: {
          id: String(m.role?.id ?? 'recruit'),
          name: cleanServerText(m.role?.name, 'Recruit'),
          emoji: typeof m.role?.emoji === 'string' ? m.role.emoji : undefined,
          min: m.role?.min != null ? safeNumber(m.role.min, 0) : undefined,
        },
        score: safeNumber(m.score, 0),
        floors: safeNumber(m.floors, 0),
        donated: safeNumber(m.donated, 0),
        avatarUrl:
          typeof m.avatarUrl === 'string' && m.avatarUrl.trim()
            ? resolveItemArtUrl(m.avatarUrl, base)
            : null,
        bannerUrl:
          typeof m.bannerUrl === 'string' && m.bannerUrl.trim()
            ? resolveItemArtUrl(m.bannerUrl, base)
            : null,
        joinedAt: m.joinedAt != null ? safeNumber(m.joinedAt, 0) : undefined,
      }))
    : [];

  return {
    ...summary,
    members,
    board: mapGuildBoardData(res.board),
  };
}

export async function fetchBotGuildBoard(baseUrl: string, guildId: string): Promise<GuildBoardData> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<Record<string, any>>(
    base,
    `/guilds/${encodeURIComponent(guildId)}/board`,
    { auth: false }
  );
  return (
    mapGuildBoardData(res) ?? {
      postedCount: 0,
      turninCap: 3,
      slips: [],
    }
  );
}

export async function fetchBotGuildShop(baseUrl: string, guildId: string): Promise<GuildShopData> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<Record<string, any>>(
    base,
    `/guilds/${encodeURIComponent(guildId)}/shop`,
    { auth: false }
  );
  const rawBanner =
    typeof res.shopBanner === 'string' && res.shopBanner.trim()
      ? res.shopBanner
      : typeof res.guild?.shopBanner === 'string' && res.guild.shopBanner.trim()
        ? res.guild.shopBanner
        : typeof res.guild?.image === 'string'
          ? res.guild.image
          : `/api/guilds/${encodeURIComponent(guildId)}/image`;

  const items = Array.isArray(res.items)
    ? res.items.map((item: Record<string, any>) => {
        const rarity = cleanServerText(item.rarity, 'common').toLowerCase();
        const buyPrice = item.buyPrice != null ? safeNumber(item.buyPrice, 0) : undefined;
        return {
          id: String(item.id ?? ''),
          name: cleanServerText(item.name, 'Guild Item'),
          image: resolveItemArtUrl(item.image ?? `/assets/items/${item.id}.png`, base),
          description: cleanServerText(item.description, ''),
          rarity,
          type: cleanServerText(item.type, 'equipment').toLowerCase(),
          slot: typeof item.slot === 'string' ? item.slot : null,
          levelReq: Math.max(1, safeNumber(item.levelReq, 1)),
          priceLabel: cleanServerText(
            item.priceLabel,
            buyPrice != null ? `${buyPrice.toLocaleString('en-US')} Solars` : 'Guild Armory'
          ),
          buyPrice,
          statBonuses:
            item.statBonuses && typeof item.statBonuses === 'object' ? item.statBonuses : null,
          guildBound: Boolean(item.guildBound),
          colors: RARITY_COLORS[rarity] ?? RARITY_COLORS.common,
        };
      })
    : [];

  return {
    guildId: String(res.guild?.id ?? guildId),
    guildName: cleanServerText(res.guild?.name, 'Guild Armory'),
    shopBanner: resolveItemArtUrl(rawBanner, base),
    items,
  };
}

export async function fetchBotMyGuild(baseUrl: string): Promise<MyGuildResponse> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<Record<string, any>>(base, '/guilds/me');

  const guild =
    res.guild && typeof res.guild === 'object'
      ? mapGuildSummary(res.guild, base, 0)
      : null;

  let me: MyGuildMemberInfo | null = null;
  if (res.me && typeof res.me === 'object') {
    const rawNext = res.me.toNextRole;
    let toNextRole: MyGuildMemberInfo['toNextRole'] = null;
    if (rawNext && typeof rawNext === 'object') {
      toNextRole = {
        name: cleanServerText(rawNext.name ?? rawNext.role?.name, ''),
        emoji: typeof (rawNext.emoji ?? rawNext.role?.emoji) === 'string'
          ? String(rawNext.emoji ?? rawNext.role?.emoji)
          : undefined,
        toGo:
          rawNext.toGo != null
            ? safeNumber(rawNext.toGo, 0)
            : rawNext.remaining != null
              ? safeNumber(rawNext.remaining, 0)
              : undefined,
        label: typeof rawNext.label === 'string' ? cleanServerText(rawNext.label) : undefined,
      };
    } else if (typeof rawNext === 'number' || typeof rawNext === 'string') {
      toNextRole = { label: String(rawNext) };
    }

    me = {
      name: res.me.name ? cleanServerText(res.me.name) : undefined,
      level: res.me.level != null ? Math.max(1, safeNumber(res.me.level, 1)) : undefined,
      role:
        res.me.role && typeof res.me.role === 'object'
          ? {
              id: String(res.me.role.id ?? ''),
              name: cleanServerText(res.me.role.name, 'Member'),
              emoji: typeof res.me.role.emoji === 'string' ? res.me.role.emoji : undefined,
              min: res.me.role.min != null ? safeNumber(res.me.role.min, 0) : undefined,
            }
          : null,
      score: res.me.score != null ? safeNumber(res.me.score, 0) : undefined,
      floors: res.me.floors != null ? safeNumber(res.me.floors, 0) : undefined,
      donated: res.me.donated != null ? safeNumber(res.me.donated, 0) : undefined,
      isLeader: Boolean(res.me.isLeader),
      toNextRole,
    };
  }

  return {
    guild,
    me,
    board: mapGuildBoardData(res.board),
    guilds: Array.isArray(res.guilds)
      ? res.guilds.map((g: Record<string, any>, idx: number) => mapGuildSummary(g, base, idx))
      : [],
  };
}

/* ────────────────────── PLAYER COSMETICS (DURABLE + CLIENT FALLBACK) ─────── */

const LOCAL_STYLES_KEY = 'astral_player_styles_backup_v1';

export function readLocalStyleFallbackMap(): Record<string, PlayerCosmetics> {
  try {
    const raw = localStorage.getItem(LOCAL_STYLES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<PlayerCosmetics>>;
    const out: Record<string, PlayerCosmetics> = {};
    for (const [uid, style] of Object.entries(parsed)) {
      if (uid && style && typeof style === 'object') {
        out[uid] = sanitizePlayerCosmetics(style);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeLocalStyleFallback(uid: string, style: PlayerCosmetics | null): void {
  if (!uid) return;
  try {
    const map = readLocalStyleFallbackMap();
    if (style) {
      map[uid] = sanitizePlayerCosmetics(style);
    } else {
      delete map[uid];
    }
    localStorage.setItem(LOCAL_STYLES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchAllPlayerStyles(): Promise<Record<string, PlayerCosmetics>> {
  const localFallback = readLocalStyleFallbackMap();
  try {
    const res = await fetch(resolveAppApiUrl('/api/player-styles'), {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return localFallback;
    const data = (await res.json()) as { ok?: boolean; styles?: Record<string, Partial<PlayerCosmetics>> };
    const out: Record<string, PlayerCosmetics> = { ...localFallback };
    if (data?.styles && typeof data.styles === 'object') {
      for (const [uid, style] of Object.entries(data.styles)) {
        out[uid] = sanitizePlayerCosmetics(style);
      }
    }
    return out;
  } catch {
    return localFallback;
  }
}

export async function saveMyPlayerStyle(
  baseUrl: string,
  style: PlayerCosmetics
): Promise<{ uid: string; style: PlayerCosmetics }> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const cleanStyle = sanitizePlayerCosmetics(style);
  const targetUrl = resolveAppApiUrl('/api/player-styles/me');
  const res = await fetch(targetUrl, {
    method: 'PUT',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'PUT'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    },
    body: JSON.stringify(cleanStyle),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    uid?: string;
    style?: PlayerCosmetics;
    error?: string;
  };
  if (res.status === 401) {
    setAuthToken(null);
    unauthorizedHandler?.();
  }
  if (!res.ok || data?.ok === false || !data.style || !data.uid) {
    throw new Error(data?.error || 'Unable to save profile style.');
  }
  const normalized = sanitizePlayerCosmetics(data.style);
  writeLocalStyleFallback(data.uid, normalized);
  return { uid: data.uid, style: normalized };
}

export async function resetMyPlayerStyle(baseUrl: string): Promise<{ uid: string }> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const targetUrl = resolveAppApiUrl('/api/player-styles/me');
  const res = await fetch(targetUrl, {
    method: 'DELETE',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'DELETE'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; uid?: string; error?: string };
  if (res.status === 401) {
    setAuthToken(null);
    unauthorizedHandler?.();
  }
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || 'Unable to reset profile style.');
  }
  if (data.uid) {
    writeLocalStyleFallback(data.uid, null);
  }
  return { uid: data.uid ?? '' };
}

export interface GuildChatMessage {
  id: string;
  guildId: string;
  senderUid: string;
  senderName: string;
  senderAvatar?: string;
  body: string;
  replyToId?: string;
  replyToSender?: string;
  replyToSnippet?: string;
  createdAt: number;
}

export async function fetchGuildChatMessages(
  baseUrl: string,
  guildId: string,
  afterTs = 0
): Promise<GuildChatMessage[]> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const qs = afterTs > 0 ? `?after=${encodeURIComponent(String(afterTs))}` : '';
  const res = await fetch(
    resolveAppApiUrl(`/api/guild-chat/${encodeURIComponent(guildId)}${qs}`),
    {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    messages?: GuildChatMessage[];
    error?: string;
  };
  if (res.status === 401) {
    setAuthToken(null);
    unauthorizedHandler?.();
  }
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || 'Unable to load guild chat.');
  }
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function postGuildChatMessage(
  baseUrl: string,
  guildId: string,
  body: string,
  reply?: { replyToId?: string; replyToSender?: string; replyToSnippet?: string }
): Promise<GuildChatMessage> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const targetUrl = resolveAppApiUrl(`/api/guild-chat/${encodeURIComponent(guildId)}`);
  const res = await fetch(targetUrl, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'POST'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    },
    body: JSON.stringify({
      body,
      ...(reply?.replyToId ? { replyToId: reply.replyToId } : {}),
      ...(reply?.replyToSender ? { replyToSender: reply.replyToSender } : {}),
      ...(reply?.replyToSnippet ? { replyToSnippet: reply.replyToSnippet } : {}),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: GuildChatMessage;
    error?: string;
  };
  if (res.status === 401) {
    setAuthToken(null);
    unauthorizedHandler?.();
  }
  if (!res.ok || data?.ok === false || !data.message) {
    throw new Error(data?.error || 'Unable to send guild message.');
  }
  return data.message;
}

export async function deleteGuildChatMessage(
  baseUrl: string,
  guildId: string,
  messageId: string
): Promise<void> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const targetUrl = resolveAppApiUrl(
    `/api/guild-chat/${encodeURIComponent(guildId)}/${encodeURIComponent(messageId)}`
  );
  const res = await fetch(targetUrl, {
    method: 'DELETE',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'DELETE'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (res.status === 401) {
    setAuthToken(null);
    unauthorizedHandler?.();
  }
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || 'Unable to delete guild message.');
  }
}

export interface GuildBoardPost {
  id: string;
  guildId: string;
  authorUid: string;
  authorName: string;
  authorAvatar?: string;
  title: string;
  caption: string;
  category: 'announcement' | 'raid' | 'event';
  imageUrl?: string;
  createdAt: number;
}

export async function fetchGuildBoardPosts(guildId: string): Promise<GuildBoardPost[]> {
  const res = await fetch(resolveAppApiUrl(`/api/guild-board/${encodeURIComponent(guildId)}`), {
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    posts?: GuildBoardPost[];
  };
  if (!res.ok || data?.ok === false) return [];
  return Array.isArray(data.posts) ? data.posts : [];
}

export async function createGuildBoardPost(
  baseUrl: string,
  guildId: string,
  payload: {
    title: string;
    caption: string;
    category: 'announcement' | 'raid' | 'event';
    imageDataUrl?: string;
    imageUrl?: string;
  }
): Promise<GuildBoardPost> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const targetUrl = resolveAppApiUrl(`/api/guild-board/${encodeURIComponent(guildId)}`);
  const res = await fetch(targetUrl, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'POST'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    post?: GuildBoardPost;
    error?: string;
  };
  if (res.status === 401) {
    setAuthToken(null);
    unauthorizedHandler?.();
  }
  if (!res.ok || data?.ok === false || !data.post) {
    throw new Error(data?.error || 'Unable to post guild notice.');
  }
  return data.post;
}

export async function deleteGuildBoardPost(
  baseUrl: string,
  guildId: string,
  postId: string
): Promise<void> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const targetUrl = resolveAppApiUrl(
    `/api/guild-board/${encodeURIComponent(guildId)}/${encodeURIComponent(postId)}`
  );
  const res = await fetch(targetUrl, {
    method: 'DELETE',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'DELETE'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (res.status === 401) {
    setAuthToken(null);
    unauthorizedHandler?.();
  }
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || 'Unable to delete guild notice.');
  }
}

export async function fetchAdventureChest(baseUrl: string): Promise<InventoryStack[]> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const res = await fetch(resolveAppApiUrl('/api/adventure-box'), {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    },
  });
  if (!res.ok) return [];
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; chest?: InventoryStack[] };
  return Array.isArray(data.chest) ? data.chest : [];
}

export async function transferAdventureChestItem(
  baseUrl: string,
  direction: 'to_chest' | 'to_bag',
  item: InventoryStack,
  qty = 1
): Promise<InventoryStack[]> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const targetUrl = resolveAppApiUrl('/api/adventure-box/transfer');
  const res = await fetch(targetUrl, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'POST'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    },
    body: JSON.stringify({ direction, item, qty }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    chest?: InventoryStack[];
    error?: string;
  };
  if (res.status === 401) {
    setAuthToken(null);
    unauthorizedHandler?.();
  }
  if (!res.ok || data?.ok === false || !Array.isArray(data.chest)) {
    throw new Error(data?.error || 'Unable to move item.');
  }
  return data.chest;
}

export async function uploadChatImageDataUrl(
  baseUrl: string,
  dataUrl: string,
  firebaseUid?: string
): Promise<string> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const targetUrl = resolveAppApiUrl('/api/chat-images');
  const res = await fetch(targetUrl, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'POST'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      ...(firebaseUid ? { 'X-Firebase-Uid': firebaseUid } : {}),
    },
    body: JSON.stringify({ dataUrl }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    imageUrl?: string;
    error?: string;
  };
  if (!res.ok || data?.ok === false || !data.imageUrl) {
    throw new Error(data?.error || 'Unable to upload image.');
  }
  return resolveAppApiUrl(data.imageUrl);
}

export interface ServerChatDirectoryEntry {
  astralUid: string;
  firebaseUid: string;
  displayName: string;
  avatarUrl?: string;
  allowPrivateDms: boolean;
  updatedAt: number;
}

export async function upsertServerChatDirectory(
  baseUrl: string,
  payload: {
    firebaseUid: string;
    displayName: string;
    avatarUrl?: string;
    allowPrivateDms: boolean;
  }
): Promise<void> {
  try {
    await ensureNativeSessionRestored();
    const base = cleanBaseUrl(baseUrl);
    const targetUrl = resolveAppApiUrl('/api/chat-directory/me');
    await fetch(targetUrl, {
      method: 'PUT',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...buildClientCsrfHeaders(targetUrl, 'PUT'),
        ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // non-fatal if backend is still rolling out /api/chat-directory
  }
}

export async function lookupServerChatDirectory(
  astralUid: string
): Promise<ServerChatDirectoryEntry | null> {
  const clean = astralUid.trim();
  if (!clean || !/^[a-zA-Z0-9_-]{1,64}$/.test(clean)) return null;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      resolveAppApiUrl(`/api/chat-directory/${encodeURIComponent(clean)}`),
      {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      entry?: ServerChatDirectoryEntry | null;
    };
    if (data?.ok && data.entry && typeof data.entry.firebaseUid === 'string' && data.entry.firebaseUid.trim()) {
      return {
        astralUid: String(data.entry.astralUid || clean),
        firebaseUid: data.entry.firebaseUid.trim(),
        displayName: String(data.entry.displayName || clean).slice(0, 64),
        avatarUrl: typeof data.entry.avatarUrl === 'string' ? data.entry.avatarUrl : undefined,
        allowPrivateDms: data.entry.allowPrivateDms !== false,
        updatedAt: Number(data.entry.updatedAt) || 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}


