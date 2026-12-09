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
  readStoredSessionToken,
  type SessionProbeStatus,
} from '../engine/sessionPersistence';
import {
  clearNativeSessionToken,
  flushNativeWebViewCookies,
  loadNativeSessionToken,
  saveNativeSessionToken,
} from './nativeSession';
import {
  adoptRestoredToken,
  ensureNativeSessionRestored,
  getAuthToken,
  hasAuthToken,
  setAuthToken,
} from './botSession';

export * from './botGuildApi';
export { invalidateBotWorldCache, invalidateCharactersAndSeasonCache, setUnauthorizedHandler } from './botHttp';
export {
  ensureNativeSessionRestored,
  flushSessionToDisk,
  getAuthToken,
  hasAuthToken,
  installSessionLifecycleFlush,
  setAuthToken,
} from './botSession';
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
import { mapCharacterRecord, mapPlayerToPatch, mapQuestsPayload, mapGuildSummary, mapGuildBoardData } from './botMappers';
import { ApiRequestError, cleanBaseUrl, PUBLIC_FRESH_TTL_MS, PUBLIC_STALE_TTL_MS, invalidateBotWorldCache, invalidateCharactersAndSeasonCache, getCachedPublicPlayer, setCachedPublicPlayer, handleDirectUnauthorized, apiRequest } from './botHttp';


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
  const sentToken = getAuthToken();
  type SessionResponse = {
    signedIn?: boolean;
    needsRegistration?: boolean;
    player?: Record<string, any>;
  };
  try {
    let out = await apiRequest<SessionResponse>(base, '/auth/session', { timeoutMs: 22_000 });
    if (!out.signedIn && sentToken) {
      // One more look before we believe a "signed out" answer to a request that carried a token.
      await new Promise((r) => window.setTimeout(r, 1_200));
      out = await apiRequest<SessionResponse>(base, '/auth/session', { timeoutMs: 22_000 });
    }
    const signedIn = Boolean(out.signedIn);
    if (signedIn) {
      void flushNativeWebViewCookies();
    } else {
      setAuthToken(null, { keepPersisted: !sentToken });
    }
    return {
      status: signedIn ? 'signed_in' : 'signed_out',
      signedIn,
      needsRegistration: Boolean(out.needsRegistration),
      playerPatch: out.player ? mapPlayerToPatch(out.player, base) : undefined,
    };
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 401) {
      setAuthToken(null, { keepPersisted: !sentToken });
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
    const [
      healthRes,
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
      apiRequest<{ ok?: boolean; players?: number; bots?: { connected?: number } }>(base, '/health', {
        auth: false,
        timeoutMs: 8_000,
      }),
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
      connected:
        healthRes.status === 'fulfilled'
          ? Boolean(healthRes.value?.ok ?? true)
          : [metaRes, shopRes, seasonRes, charsRes, guildsRes].some((r) => r.status === 'fulfilled'),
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
      ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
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
    await handleDirectUnauthorized(base);
  }
  if (!res.ok || data?.ok === false || !data.style || !data.uid) {
    throw new Error(data?.error || 'Couldn’t save profile style. Check your connection and try again.');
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
      ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; uid?: string; error?: string };
  if (res.status === 401) {
    await handleDirectUnauthorized(base);
  }
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || 'Couldn’t reset profile style. Check your connection and try again.');
  }
  if (data.uid) {
    writeLocalStyleFallback(data.uid, null);
  }
  return { uid: data.uid ?? '' };
}


export async function fetchAdventureChest(baseUrl: string): Promise<InventoryStack[]> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const res = await fetch(resolveAppApiUrl('/api/adventure-box'), {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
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
      ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
    },
    body: JSON.stringify({ direction, item, qty }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    chest?: InventoryStack[];
    error?: string;
  };
  if (res.status === 401) {
    await handleDirectUnauthorized(base);
  }
  if (!res.ok || data?.ok === false || !Array.isArray(data.chest)) {
    throw new Error(data?.error || 'Couldn’t move item. Check your connection and try again.');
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
      ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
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
    throw new Error(data?.error || 'Couldn’t upload image. Check your connection and try again.');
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
        ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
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


