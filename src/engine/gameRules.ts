import {
  DEFAULT_BOT_API_URL,
  HUNTER_RANKS,
  type HunterRank,
  type ShopEntry,
} from '../data/botData.ts';
import { resolveAppApiUrl } from './apiBase.ts';

export type DisplayTheme = 'dark' | 'light' | 'auto';
export type ChatVisualStyle = 'glass' | 'compact';
export type ChatModerationLevel = 'strict' | 'standard' | 'off';

export interface PlayerSettings {
  name: string;
  handle: string;
  bio: string;
  sfx: boolean;
  volume: number;
  displayTheme: DisplayTheme;
  reduceMotion: boolean;
  floatingNavBar: boolean;
  botApiUrl: string;
  // Chat, Privacy & Notifications
  allowPrivateDms: boolean;
  browserNotifications: boolean;
  notificationSound: boolean;
  notifyDms: boolean;
  notifyMentions: boolean;
  notifyGuild: boolean;
  notifyGlobal: boolean;
  chatStyle: ChatVisualStyle;
  enableMarkdown: boolean;
  largeEmotes: boolean;
  showChatImages: boolean;
  blurChatImages: boolean;
  moderationFilter: ChatModerationLevel;
  enterToSend: boolean;
}

export interface PlayerStats {
  str: number;
  agi: number;
  int: number;
  def: number;
  lck: number;
}

export interface InventoryStack {
  id: string;
  instanceId?: string;
  name: string;
  type: string;
  slot?: string | null;
  rarity: string;
  qty: number;
  sellPrice?: number | null;
  description?: string;
  image?: string;
  statBonuses?: Record<string, number> | null;
}

export interface QuestProgressItem {
  id: string;
  name: string;
  desc: string;
  track: string;
  current: number;
  goal: number;
  claimed: boolean;
  ready: boolean;
  rewardLabel: string;
}

export interface PlayerState {
  signedIn: boolean;
  needsRegistration: boolean;
  uid?: string;
  solars: number;
  gems: number;
  vault: number;
  xp: number;
  xpIntoLevel: number;
  xpForLevel: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  stamina: number;
  maxStamina: number;
  seasonXp: number;
  seasonPoints: number;
  level: number;
  fame: number;
  fameTitle?: string;
  wins: number;
  losses: number;
  premiumActive: boolean;
  title?: string;
  role?: string;
  isMod?: boolean;
  isStaff?: boolean;
  isAdmin?: boolean;
  guildId?: string | null;
  rankTitle?: string;
  stats: PlayerStats;
  inventory: InventoryStack[];
  equippedGear: Record<string, InventoryStack | null>;
  ownedCharacters: string[];
  equippedCharacter: string | null;
  pfpUrl?: string | null;
  bannerUrl?: string | null;
  settings: PlayerSettings;
}

export const EMPTY_PLAYER_STATE: PlayerState = {
  signedIn: false,
  needsRegistration: false,
  solars: 0,
  gems: 0,
  vault: 0,
  xp: 0,
  xpIntoLevel: 0,
  xpForLevel: 100,
  xpToNext: 100,
  hp: 0,
  maxHp: 100,
  mp: 0,
  maxMp: 100,
  stamina: 0,
  maxStamina: 100,
  seasonXp: 0,
  seasonPoints: 0,
  level: 1,
  fame: 0,
  wins: 0,
  losses: 0,
  premiumActive: false,
  role: undefined,
  isMod: false,
  isStaff: false,
  isAdmin: false,
  guildId: null,
  stats: { str: 0, agi: 0, int: 0, def: 0, lck: 0 },
  inventory: [],
  equippedGear: {},
  ownedCharacters: [],
  equippedCharacter: null,
  pfpUrl: null,
  bannerUrl: null,
  settings: {
    name: '',
    handle: '',
    bio: '',
    sfx: true,
    volume: 70,
    displayTheme: 'dark',
    reduceMotion: false,
    floatingNavBar: true,
    botApiUrl: DEFAULT_BOT_API_URL,
    allowPrivateDms: true,
    browserNotifications: true,
    notificationSound: true,
    notifyDms: true,
    notifyMentions: true,
    notifyGuild: true,
    notifyGlobal: false,
    chatStyle: 'glass',
    enableMarkdown: true,
    largeEmotes: true,
    showChatImages: true,
    blurChatImages: false,
    moderationFilter: 'standard',
    enterToSend: true,
  },
};

export function isValidBotUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 7_000_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Re-bases legacy item/avatar/banner/guild hosts (animeastral.qzz.io / play.astral.qzz.io)
 * and Bot-hosted /assets, /uploads, or /api paths through the same-origin /bot-proxy
 * so artwork, season banners, PFPs, avatars, and guild images load cleanly with redirects
 * and query parameters (?type=banner, ?type=pfp) intact.
 */
export function resolveItemArtUrl(rawUrl: string | null | undefined, apiBase: string): string {
  const s = String(rawUrl ?? '').trim();
  if (!s) return '';
  const cleanBase = apiBase.trim().replace(/\/+$/, '');
  const isCustomBase = Boolean(cleanBase && cleanBase !== DEFAULT_BOT_API_URL);
  const proxySuffix = isCustomBase ? `?botBase=${encodeURIComponent(cleanBase)}` : '';

  const buildProxiedApiPath = (pathWithSearch: string): string => {
    const cleanPath = pathWithSearch.split('#')[0];
    if (!isCustomBase) return resolveAppApiUrl(`/bot-proxy${cleanPath}`);
    const sep = cleanPath.includes('?') ? '&' : '?';
    return resolveAppApiUrl(`/bot-proxy${cleanPath}${sep}botBase=${encodeURIComponent(cleanBase)}`);
  };

  const plateMatch = /^(?:https?:)?\/\/[^/]+(\/(?:assets|uploads)\/[^?#]+)/i.exec(s);
  if (plateMatch) {
    return resolveAppApiUrl(`/bot-proxy${plateMatch[1]}${proxySuffix}`);
  }

  const apiHostMatch = /^(?:https?:)?\/\/([^/]+)(\/api\/[^#]+)$/i.exec(s);
  if (apiHostMatch) {
    const host = apiHostMatch[1].toLowerCase();
    let baseHost = '';
    try {
      baseHost = cleanBase ? new URL(cleanBase).host.toLowerCase() : '';
    } catch {
      baseHost = '';
    }
    if (
      host === 'animeastral.qzz.io' ||
      host === 'play.astral.qzz.io' ||
      host === 'astral-bot-production-afb0.up.railway.app' ||
      (baseHost && host === baseHost)
    ) {
      return buildProxiedApiPath(apiHostMatch[2]);
    }
  }

  if (/^\.?\/?(?:assets|uploads)\//.test(s)) {
    const rel = `/${s.replace(/^\.?\//, '')}`;
    if (rel === '/assets/login-art.jpg') return rel;
    return resolveAppApiUrl(`/bot-proxy${rel}${proxySuffix}`);
  }

  if (/^\.?\/?api\//.test(s)) {
    const rel = `/${s.replace(/^\.?\//, '')}`;
    return buildProxiedApiPath(rel);
  }

  if (cleanBase && s.startsWith(`${cleanBase}/`)) {
    const rel = s.slice(cleanBase.length);
    if (/^\/(?:assets|uploads)\//.test(rel)) {
      return resolveAppApiUrl(`/bot-proxy${rel.split('?')[0]}${proxySuffix}`);
    }
    if (/^\/api\//.test(rel)) {
      return buildProxiedApiPath(rel);
    }
  }

  if (/^(https?:)?\/\//i.test(s) || s.startsWith('data:')) {
    return s;
  }
  if (cleanBase) {
    const rel = `${s.startsWith('/') ? '' : '/'}${s}`;
    if (/^\/(?:assets|uploads)\//.test(rel)) {
      return resolveAppApiUrl(`/bot-proxy${rel}${proxySuffix}`);
    }
    if (/^\/api\//.test(rel)) {
      return buildProxiedApiPath(rel);
    }
    return `${cleanBase}${rel}`;
  }
  return s;
}

export function cleanServerText(value: unknown, fallback = ''): string {
  if (value == null) return fallback;
  const cleaned = String(value)
    .replace(/\{\{\s*([^{}]*?)\s*\}\}/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

export function getHunterRank(level: number, ranks = HUNTER_RANKS): HunterRank {
  return (
    ranks.find((r) => level >= r.min && level <= r.max) ??
    ranks[ranks.length - 1]
  );
}

export function getBattlePassProgress(
  seasonXp: number,
  maxTier = 40,
  baseCost = 150,
  step = 10
): {
  tier: number;
  currentTierXp: number;
  nextTierCost: number;
  percent: number;
} {
  let remaining = Math.max(0, seasonXp);
  let tier = 0;
  let cost = baseCost;
  while (tier < maxTier && remaining >= cost) {
    remaining -= cost;
    tier += 1;
    cost = baseCost + tier * step;
  }
  const percent = tier >= maxTier ? 100 : Math.min(100, Math.round((remaining / cost) * 100));
  return {
    tier,
    currentTierXp: remaining,
    nextTierCost: cost,
    percent,
  };
}

export function filterShopItems(
  items: ShopEntry[],
  shelfKey: string,
  rarityFilter: string,
  query: string
): ShopEntry[] {
  const q = query.trim().toLowerCase();
  const rFilter = rarityFilter.trim().toLowerCase();
  return items.filter((item) => {
    const shelfOk = shelfKey === 'all' || item.shelfKey === shelfKey;
    const rarityOk = rFilter === 'all' || item.rarity.toLowerCase() === rFilter;
    const qOk =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.desc.toLowerCase().includes(q) ||
      item.type.toLowerCase().includes(q);
    return shelfOk && rarityOk && qOk;
  });
}

export function formatTimeRemaining(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'Ended';
  const totalHours = Math.floor(ms / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h left`;
  const mins = Math.floor((ms % 3_600_000) / 60_000);
  return hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;
}

export function toggleMonsterInTeam(
  team: number[],
  monsterId: number
): { ok: boolean; error?: string; nextTeam: number[] } {
  const idx = team.indexOf(monsterId);
  if (idx > -1) {
    return { ok: true, nextTeam: team.filter((id) => id !== monsterId) };
  }
  if (team.length >= 6) {
    return { ok: false, error: 'Active team is full (max 6).', nextTeam: team };
  }
  return { ok: true, nextTeam: [...team, monsterId] };
}

export function normalizePhoneInput(raw: string): string {
  return raw.replace(/[^\d+]/g, '').trim();
}

export function isValidPhoneInput(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 16;
}

export interface CharacterSpinInput {
  id: string;
  claimed?: boolean;
  claimedBy?: string | null;
  claimedByYou?: boolean;
  owned?: boolean;
  locked?: boolean;
  frozen?: boolean;
  unreleased?: boolean;
  canSpin?: boolean;
  spinsLeft?: number;
}

export function isCharacterClaimed(c: CharacterSpinInput): boolean {
  return Boolean(c.claimed || c.claimedBy || c.claimedByYou);
}

export function canSpinCharacter(
  c: CharacterSpinInput,
  ownedIds: readonly string[] = []
): boolean {
  const owned = Boolean(c.owned || ownedIds.includes(c.id));
  return Boolean(
    c.canSpin &&
      !isCharacterClaimed(c) &&
      !owned &&
      !c.locked &&
      !c.frozen &&
      !c.unreleased &&
      (c.spinsLeft == null || c.spinsLeft > 0)
  );
}

export function formatSeasonTagline(
  rawDesc?: string | null,
  fallback = 'Climb the Grand Tower of Gates.'
): string {
  const cleaned = cleanServerText(rawDesc, '');
  if (!cleaned) return fallback;
  if (cleaned.length <= 72) return cleaned;
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const candidate =
    sentences.find((s) => s.length >= 24 && s.length <= 72) ??
    sentences[sentences.length - 1] ??
    cleaned;
  if (candidate.length <= 72) return candidate;
  return `${candidate.slice(0, 69).trimEnd()}...`;
}

export function getAccountNavLabel(signedIn: boolean): 'Profile' | 'Sign in' {
  return signedIn ? 'Profile' : 'Sign in';
}

export const ARMOR_SET_SLOTS = [
  'helmet',
  'chestplate',
  'boots',
  'weapon',
  'offhand',
  'tool',
] as const;

export type ArmorSetSlot = (typeof ARMOR_SET_SLOTS)[number];

export function normalizeEquipSlot(rawSlot?: string | null, itemType?: string | null): string | null {
  const s = String(rawSlot ?? '').trim().toLowerCase();
  if (s === 'helmet' || s === 'helm' || s === 'head') return 'helmet';
  if (s === 'chestplate' || s === 'chest' || s === 'armor' || s === 'body') return 'chestplate';
  if (s === 'boots' || s === 'boot' || s === 'feet' || s === 'greaves') return 'boots';
  if (s === 'weapon' || s === 'sword' || s === 'bow' || s === 'spear' || s === 'staff') return 'weapon';
  if (s === 'offhand' || s === 'shield' || s === 'relic' || s === 'accessory') return 'offhand';
  if (s === 'tool' || s === 'pickaxe' || s === 'rod') return 'tool';
  if (s) return s;

  const t = String(itemType ?? '').trim().toLowerCase();
  if (t === 'weapon') return 'weapon';
  if (t === 'tool') return 'tool';
  return null;
}

export function resolveInventoryStackWithCatalog(
  stack: InventoryStack,
  catalog: readonly ShopEntry[] = []
): InventoryStack {
  const match = catalog.find(
    (c) =>
      c.id === stack.id ||
      c.name.toLowerCase() === stack.name.toLowerCase()
  );
  const rawSlot = stack.slot ?? match?.slot ?? null;
  const resolvedSlot = normalizeEquipSlot(rawSlot, stack.type || match?.type);
  return {
    ...stack,
    slot: stack.slot ?? resolvedSlot,
    image: stack.image || match?.image,
    description: stack.description || match?.desc,
    statBonuses: stack.statBonuses ?? match?.statBonuses ?? null,
    rarity: stack.rarity || match?.rarity || 'common',
    type: stack.type || match?.type || 'item',
  };
}

export function canDropItemOnSlot(
  stack: InventoryStack,
  targetSlot: string,
  catalog: readonly ShopEntry[] = []
): { allowed: boolean; targetSlot: string; expectedSlot: string | null } {
  const enriched = resolveInventoryStackWithCatalog(stack, catalog);
  const expected = normalizeEquipSlot(enriched.slot, enriched.type);
  const normalizedTarget = normalizeEquipSlot(targetSlot, targetSlot) ?? targetSlot.toLowerCase();
  return {
    allowed: Boolean(expected && expected === normalizedTarget),
    targetSlot: normalizedTarget,
    expectedSlot: expected,
  };
}

export function sumEquippedStatBonuses(
  equippedGear: Record<string, InventoryStack | null>
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const item of Object.values(equippedGear)) {
    if (!item?.statBonuses) continue;
    for (const [k, v] of Object.entries(item.statBonuses)) {
      const n = Number(v);
      if (Number.isFinite(n) && n !== 0) {
        totals[k] = (totals[k] ?? 0) + n;
      }
    }
  }
  return totals;
}

export interface StatDeltaEntry {
  stat: string;
  current: number;
  next: number;
  delta: number;
}

const STAT_KEY_ORDER = ['str', 'agi', 'int', 'def', 'lck', 'maxHp', 'maxMp', 'atk'];

export function computeEquipStatDelta(
  candidate: InventoryStack,
  currentlyEquipped?: InventoryStack | null
): StatDeltaEntry[] {
  const nextStats = candidate.statBonuses ?? {};
  const prevStats = currentlyEquipped?.statBonuses ?? {};
  const allKeys = new Set<string>([
    ...Object.keys(prevStats),
    ...Object.keys(nextStats),
  ]);
  const sortedKeys = Array.from(allKeys).sort((a, b) => {
    const ia = STAT_KEY_ORDER.indexOf(a);
    const ib = STAT_KEY_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  const entries: StatDeltaEntry[] = [];
  for (const stat of sortedKeys) {
    const current = Number(prevStats[stat] ?? 0);
    const next = Number(nextStats[stat] ?? 0);
    if (!Number.isFinite(current) || !Number.isFinite(next)) continue;
    if (current === 0 && next === 0) continue;
    entries.push({ stat, current, next, delta: next - current });
  }
  return entries;
}

export interface ShopPurchaseEligibility {
  canBuy: boolean;
  levelLocked: boolean;
  insufficientFunds: boolean;
  currencyLabel: 'Solars' | 'Gems';
  missingAmount: number;
  reason?: string;
}

export function checkShopPurchaseEligibility(
  item: Pick<ShopEntry, 'price' | 'currency' | 'levelReq'>,
  player: Pick<PlayerState, 'signedIn' | 'level' | 'solars' | 'gems'>
): ShopPurchaseEligibility {
  const currencyLabel = item.currency === 'gems' ? 'Gems' : 'Solars';
  if (!player.signedIn) {
    return {
      canBuy: true,
      levelLocked: false,
      insufficientFunds: false,
      currencyLabel,
      missingAmount: 0,
    };
  }
  const levelLocked = player.level < item.levelReq;
  const balance = item.currency === 'gems' ? player.gems : player.solars;
  const missingAmount = Math.max(0, item.price - balance);
  const insufficientFunds = missingAmount > 0;
  let reason: string | undefined;
  if (levelLocked) {
    reason = `Requires Lv ${item.levelReq}`;
  } else if (insufficientFunds) {
    reason = `Need ${missingAmount.toLocaleString('en-US')} more ${currencyLabel}`;
  }
  return {
    canBuy: !levelLocked && !insufficientFunds,
    levelLocked,
    insufficientFunds,
    currencyLabel,
    missingAmount,
    reason,
  };
}

export function applyOptimisticPurchase(
  state: PlayerState,
  item: Pick<
    ShopEntry,
    'id' | 'name' | 'type' | 'slot' | 'rarity' | 'price' | 'currency' | 'sellPrice' | 'desc' | 'image' | 'statBonuses'
  >,
  qty = 1
): PlayerState {
  const count = Math.max(1, Math.floor(qty));
  const totalCost = Math.max(0, Number(item.price) * count);
  const nextSolars = item.currency === 'solars' ? Math.max(0, state.solars - totalCost) : state.solars;
  const nextGems = item.currency === 'gems' ? Math.max(0, state.gems - totalCost) : state.gems;

  const existingIdx = state.inventory.findIndex((s) => s.id === item.id);
  const nextInventory = [...state.inventory];
  if (existingIdx >= 0) {
    const existing = nextInventory[existingIdx];
    nextInventory[existingIdx] = { ...existing, qty: existing.qty + count };
  } else {
    nextInventory.unshift({
      id: item.id,
      instanceId: item.id,
      name: item.name,
      type: item.type,
      slot: item.slot ?? null,
      rarity: item.rarity,
      qty: count,
      sellPrice: item.sellPrice ?? null,
      description: item.desc,
      image: item.image,
      statBonuses: item.statBonuses ?? null,
    });
  }

  return {
    ...state,
    solars: nextSolars,
    gems: nextGems,
    inventory: nextInventory,
  };
}

export function applyOptimisticQuestClaim(
  quests: QuestProgressItem[],
  questId: string
): QuestProgressItem[] {
  return quests.map((q) =>
    q.id === questId ? { ...q, claimed: true, ready: false } : q
  );
}

export interface SpinConfirmationSummary {
  count: number;
  unitCost: number;
  totalCost: number;
  currencyLabel: 'Gems' | 'Solars';
  currentBalance: number;
  balanceAfter: number;
  canAfford: boolean;
  missingAmount: number;
  spinsLeft: number | null;
  maxSpins: number | null;
  exclusivityLabel: string;
}

export function getSpinConfirmationSummary(
  char: {
    spinCost?: number;
    spinCurrency?: 'gems' | 'solars';
    spinsLeft?: number;
    maxSpins?: number;
    exclusive?: boolean;
    spinOnly?: boolean;
  },
  count: number,
  player: Pick<PlayerState, 'signedIn' | 'solars' | 'gems'>
): SpinConfirmationSummary {
  const safeCount = Math.max(1, Math.floor(count));
  const unitCost = Math.max(0, Number(char.spinCost ?? 10));
  const totalCost = unitCost * safeCount;
  const currencyLabel = char.spinCurrency === 'solars' ? 'Solars' : 'Gems';
  const currentBalance = currencyLabel === 'Solars' ? player.solars : player.gems;
  const canAfford = !player.signedIn || currentBalance >= totalCost;
  const missingAmount = player.signedIn ? Math.max(0, totalCost - currentBalance) : 0;
  const balanceAfter = player.signedIn ? Math.max(0, currentBalance - totalCost) : 0;
  const exclusivityLabel = char.exclusive
    ? '1-of-1 Server Exclusive'
    : char.spinOnly
      ? 'Spin-Only Banner'
      : 'Limited Banner';

  return {
    count: safeCount,
    unitCost,
    totalCost,
    currencyLabel,
    currentBalance,
    balanceAfter,
    canAfford,
    missingAmount,
    spinsLeft: char.spinsLeft != null ? Number(char.spinsLeft) : null,
    maxSpins: char.maxSpins != null ? Number(char.maxSpins) : null,
    exclusivityLabel,
  };
}

export function detectLevelUp(
  prevLevel: number,
  nextLevel: number
): { leveledUp: boolean; previousLevel: number; newLevel: number; levelsGained: number } {
  const prev = Math.max(1, Math.floor(prevLevel));
  const next = Math.max(1, Math.floor(nextLevel));
  const levelsGained = Math.max(0, next - prev);
  return {
    leveledUp: levelsGained > 0,
    previousLevel: prev,
    newLevel: next,
    levelsGained,
  };
}

export function safeNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : fallback;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function formatFriendlyFirestoreError(
  err: unknown,
  fallback = 'Unable to sync Cloud Chat right now.'
): string {
  let raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw.trim()) return fallback;

  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        raw = parsed.error.trim();
      }
    } catch {
      // keep raw if JSON parsing fails
    }
  }

  const lower = raw.toLowerCase();
  if (lower.includes('permission_denied') || lower.includes('missing or insufficient permissions')) {
    return 'You do not have permission for that Cloud Chat action. Try reconnecting your Google Chat session.';
  }
  if (lower.includes('the client is offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Cloud Chat is temporarily offline. Check your connection and try again.';
  }
  if (lower.includes('unauthenticated') || lower.includes('auth')) {
    return 'Please connect Cloud Chat with Google first.';
  }
  if (lower.includes('quota')) {
    return 'Cloud Chat daily quota has been reached. Please try again later.';
  }
  if (lower.includes('not-found') || lower.includes('not found')) {
    return 'That chat thread could not be found.';
  }

  return raw.length > 180 ? `${raw.slice(0, 177).trimEnd()}...` : raw;
}

export function sanitizePlayerSettings(
  raw: Partial<PlayerSettings> | null | undefined,
  fallback: PlayerSettings = EMPTY_PLAYER_STATE.settings
): PlayerSettings {
  const s = raw ?? {};
  const boolVal = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
  const displayTheme: DisplayTheme =
    s.displayTheme === 'dark' || s.displayTheme === 'light' || s.displayTheme === 'auto'
      ? s.displayTheme
      : fallback.displayTheme;
  const chatStyle: ChatVisualStyle =
    s.chatStyle === 'glass' || s.chatStyle === 'compact' ? s.chatStyle : fallback.chatStyle;
  const moderationFilter: ChatModerationLevel =
    s.moderationFilter === 'strict' || s.moderationFilter === 'standard' || s.moderationFilter === 'off'
      ? s.moderationFilter
      : fallback.moderationFilter;
  const vol = typeof s.volume === 'number' && Number.isFinite(s.volume) ? Math.min(100, Math.max(0, Math.round(s.volume))) : fallback.volume;

  return {
    name: typeof s.name === 'string' ? s.name : fallback.name,
    handle: typeof s.handle === 'string' ? s.handle : fallback.handle,
    bio: typeof s.bio === 'string' ? s.bio : fallback.bio,
    sfx: boolVal(s.sfx, fallback.sfx),
    volume: vol,
    displayTheme,
    reduceMotion: boolVal(s.reduceMotion, fallback.reduceMotion),
    floatingNavBar: boolVal(s.floatingNavBar, fallback.floatingNavBar),
    botApiUrl: typeof s.botApiUrl === 'string' && s.botApiUrl.trim() ? s.botApiUrl : fallback.botApiUrl,
    allowPrivateDms: boolVal(s.allowPrivateDms, fallback.allowPrivateDms),
    browserNotifications: boolVal(s.browserNotifications, fallback.browserNotifications),
    notificationSound: boolVal(s.notificationSound, fallback.notificationSound),
    notifyDms: boolVal(s.notifyDms, fallback.notifyDms),
    notifyMentions: boolVal(s.notifyMentions, fallback.notifyMentions),
    notifyGuild: boolVal(s.notifyGuild, fallback.notifyGuild),
    notifyGlobal: boolVal(s.notifyGlobal, fallback.notifyGlobal),
    chatStyle,
    enableMarkdown: boolVal(s.enableMarkdown, fallback.enableMarkdown),
    largeEmotes: boolVal(s.largeEmotes, fallback.largeEmotes),
    showChatImages: boolVal(s.showChatImages, fallback.showChatImages),
    blurChatImages: boolVal(s.blurChatImages, fallback.blurChatImages),
    moderationFilter,
    enterToSend: boolVal(s.enterToSend, fallback.enterToSend),
  };
}

export interface BlockTargetDescriptor {
  uid?: string | null;
  selfUid?: string | null;
  name?: string | null;
  role?: string | null;
  isOwner?: boolean;
  isMod?: boolean;
  isStaff?: boolean;
  isAdmin?: boolean;
  isProtectedStaff?: boolean;
}

const PROTECTED_ROLE_NAMES = new Set(['owner', 'mod', 'moderator', 'staff', 'admin', 'celestial']);

export function canBlockPlayer(target: BlockTargetDescriptor): {
  allowed: boolean;
  reason?: string;
} {
  if (target.uid && target.selfUid && target.uid === target.selfUid) {
    return { allowed: false, reason: 'You cannot block yourself.' };
  }
  const normalizedRole = String(target.role ?? '').trim().toLowerCase();
  const normalizedName = String(target.name ?? '').trim().toLowerCase();
  if (
    target.isProtectedStaff ||
    target.isOwner ||
    target.isMod ||
    target.isStaff ||
    target.isAdmin ||
    PROTECTED_ROLE_NAMES.has(normalizedRole) ||
    normalizedName === 'nieves1'
  ) {
    return { allowed: false, reason: 'Owners and Moderators cannot be blocked.' };
  }
  return { allowed: true };
}

export function getInventoryItemKey(item: Pick<InventoryStack, 'id' | 'instanceId' | 'name'>): string {
  const inst = String(item.instanceId ?? '').trim();
  const baseId = String(item.id || item.name || '').trim();
  return inst && inst !== baseId ? `${baseId}::${inst}` : baseId;
}

export function computeEffectiveBagFromChest(
  botBag: readonly InventoryStack[],
  chestItems: readonly InventoryStack[]
): InventoryStack[] {
  if (!chestItems.length) return [...botBag];
  const chestQtyByKey = new Map<string, number>();
  for (const c of chestItems) {
    const key = getInventoryItemKey(c);
    chestQtyByKey.set(key, (chestQtyByKey.get(key) ?? 0) + Math.max(0, Math.floor(c.qty)));
  }
  const result: InventoryStack[] = [];
  for (const item of botBag) {
    const key = getInventoryItemKey(item);
    const inChest = chestQtyByKey.get(key) ?? 0;
    const remaining = Math.max(0, Math.floor(item.qty) - inChest);
    if (inChest > 0) {
      chestQtyByKey.set(key, Math.max(0, inChest - Math.floor(item.qty)));
    }
    if (remaining > 0) {
      result.push({ ...item, qty: remaining });
    }
  }
  return result;
}

export function applyAdventureBoxTransfer(
  bag: readonly InventoryStack[],
  chest: readonly InventoryStack[],
  item: InventoryStack,
  direction: 'to_chest' | 'to_bag',
  requestedQty = 1
): {
  ok: boolean;
  error?: string;
  nextBag: InventoryStack[];
  nextChest: InventoryStack[];
  movedQty: number;
} {
  const key = getInventoryItemKey(item);
  const nextBag = bag.map((s) => ({ ...s }));
  const nextChest = chest.map((s) => ({ ...s }));
  const desired = Math.max(1, Math.floor(requestedQty));

  if (direction === 'to_chest') {
    const idx = nextBag.findIndex((s) => getInventoryItemKey(s) === key);
    if (idx === -1 || nextBag[idx].qty <= 0) {
      return { ok: false, error: 'Item is not in your Inventory Bag.', nextBag, nextChest, movedQty: 0 };
    }
    const movedQty = Math.min(desired, nextBag[idx].qty);
    nextBag[idx].qty -= movedQty;
    const template = { ...nextBag[idx], qty: movedQty };
    if (nextBag[idx].qty <= 0) nextBag.splice(idx, 1);

    const chestIdx = nextChest.findIndex((s) => getInventoryItemKey(s) === key);
    if (chestIdx >= 0) {
      nextChest[chestIdx].qty += movedQty;
    } else {
      nextChest.unshift(template);
    }
    return { ok: true, nextBag, nextChest, movedQty };
  }

  const chestIdx = nextChest.findIndex((s) => getInventoryItemKey(s) === key);
  if (chestIdx === -1 || nextChest[chestIdx].qty <= 0) {
    return { ok: false, error: 'Item is not in your Adventure Chest.', nextBag, nextChest, movedQty: 0 };
  }
  const movedQty = Math.min(desired, nextChest[chestIdx].qty);
  nextChest[chestIdx].qty -= movedQty;
  const template = { ...nextChest[chestIdx], qty: movedQty };
  if (nextChest[chestIdx].qty <= 0) nextChest.splice(chestIdx, 1);

  const bagIdx = nextBag.findIndex((s) => getInventoryItemKey(s) === key);
  if (bagIdx >= 0) {
    nextBag[bagIdx].qty += movedQty;
  } else {
    nextBag.unshift(template);
  }
  return { ok: true, nextBag, nextChest, movedQty };
}

