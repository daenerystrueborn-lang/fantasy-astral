import type { ChatChannelTab } from '../components/ChatView';
import type { ProfileSubTab } from '../components/ProfileView';

export type AppTab =
  | 'home'
  | 'shop'
  | 'season'
  | 'guilds'
  | 'pokemon'
  | 'ranks'
  | 'player'
  | 'premium'
  | 'profile'
  | 'chat'
  | 'login';

export type GuildDetailSubTab = 'members' | 'board' | 'shop' | 'chat';

export interface AppRoute {
  tab: AppTab;
  playerUid?: string | null;
  guildId?: string | null;
  guildTab?: GuildDetailSubTab | null;
  characterId?: string | null;
  shopItemId?: string | null;
  pokemonDexId?: number | null;
  profileSubTab?: ProfileSubTab;
  chatChannel?: ChatChannelTab;
  chatTargetUid?: string | null;
}

export function parseAppRoute(pathname: string, search = ''): AppRoute {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  if (cleanPath === '/' || cleanPath === '/home') {
    return { tab: 'home' };
  }
  if (cleanPath === '/shop') {
    const item = params.get('item')?.trim();
    return item ? { tab: 'shop', shopItemId: item } : { tab: 'shop' };
  }
  if (cleanPath === '/season') {
    const ch = params.get('char');
    return { tab: 'season', characterId: ch ? ch.trim() : null };
  }
  if (cleanPath === '/guilds') {
    return { tab: 'guilds', guildId: null };
  }
  if (cleanPath.startsWith('/guilds/')) {
    const gid = decodeURIComponent(cleanPath.slice('/guilds/'.length)).trim();
    const rawTab = params.get('tab')?.trim();
    const guildTab: GuildDetailSubTab | undefined =
      rawTab === 'board' || rawTab === 'shop' || rawTab === 'members' || rawTab === 'chat'
        ? rawTab
        : undefined;
    return guildTab
      ? { tab: 'guilds', guildId: gid || null, guildTab }
      : { tab: 'guilds', guildId: gid || null };
  }
  if (cleanPath === '/pokemon') {
    const rawDex = params.get('dex');
    const dexNum = rawDex ? Number(rawDex) : NaN;
    return Number.isInteger(dexNum) && dexNum > 0
      ? { tab: 'pokemon', pokemonDexId: dexNum }
      : { tab: 'pokemon' };
  }
  if (cleanPath === '/ranks' || cleanPath === '/leaderboard') {
    return { tab: 'ranks' };
  }
  if (cleanPath.startsWith('/players/')) {
    const uid = decodeURIComponent(cleanPath.slice('/players/'.length)).trim();
    return uid ? { tab: 'player', playerUid: uid } : { tab: 'ranks' };
  }
  if (cleanPath === '/premium') {
    return { tab: 'premium' };
  }
  if (cleanPath === '/profile/style') {
    return { tab: 'profile', profileSubTab: 'style' };
  }
  if (cleanPath === '/profile/settings') {
    return { tab: 'profile', profileSubTab: 'settings' };
  }
  if (cleanPath === '/profile') {
    return { tab: 'profile', profileSubTab: 'overview' };
  }
  if (cleanPath === '/chat') {
    const rawChannel = params.get('channel')?.trim();
    const toUid = params.get('to')?.trim() || null;
    const chatChannel: ChatChannelTab =
      rawChannel === 'guild' || rawChannel === 'dm' || rawChannel === 'global'
        ? rawChannel
        : toUid
          ? 'dm'
          : 'global';
    return { tab: 'chat', chatChannel, chatTargetUid: toUid };
  }
  if (cleanPath === '/login') {
    return { tab: 'login' };
  }

  return { tab: 'home' };
}

export function buildAppRouteUrl(route: AppRoute): string {
  switch (route.tab) {
    case 'home':
      return '/';
    case 'shop':
      return route.shopItemId ? `/shop?item=${encodeURIComponent(route.shopItemId)}` : '/shop';
    case 'season':
      return route.characterId
        ? `/season?char=${encodeURIComponent(route.characterId)}`
        : '/season';
    case 'guilds':
      if (!route.guildId) return '/guilds';
      return route.guildTab && route.guildTab !== 'members'
        ? `/guilds/${encodeURIComponent(route.guildId)}?tab=${encodeURIComponent(route.guildTab)}`
        : `/guilds/${encodeURIComponent(route.guildId)}`;
    case 'pokemon':
      return route.pokemonDexId && route.pokemonDexId > 0
        ? `/pokemon?dex=${route.pokemonDexId}`
        : '/pokemon';
    case 'ranks':
      return '/ranks';
    case 'player':
      return route.playerUid
        ? `/players/${encodeURIComponent(route.playerUid)}`
        : '/ranks';
    case 'premium':
      return '/premium';
    case 'profile':
      if (route.profileSubTab === 'style') return '/profile/style';
      if (route.profileSubTab === 'settings') return '/profile/settings';
      return '/profile';
    case 'chat': {
      const qs = new URLSearchParams();
      if (route.chatChannel && route.chatChannel !== 'global') {
        qs.set('channel', route.chatChannel);
      }
      if (route.chatChannel === 'dm' && route.chatTargetUid) {
        qs.set('to', route.chatTargetUid);
      }
      const queryStr = qs.toString();
      return queryStr ? `/chat?${queryStr}` : '/chat';
    }
    case 'login':
      return '/login';
    default:
      return '/';
  }
}

export function getScreenKey(route: AppRoute): string {
  switch (route.tab) {
    case 'guilds':
      return route.guildId ? `guilds:detail:${route.guildId}` : 'guilds:directory';
    case 'player':
      return `player:${route.playerUid ?? ''}`;
    case 'chat':
      return 'chat';
    case 'profile':
      return 'profile';
    case 'shop':
      return 'shop';
    case 'season':
      return 'season';
    case 'pokemon':
      return 'pokemon';
    default:
      return route.tab;
  }
}

export function isSameScreenRoute(a: AppRoute, b: AppRoute): boolean {
  return getScreenKey(a) === getScreenKey(b);
}

export function pushScreenRoute(stack: readonly AppRoute[], next: AppRoute): {
  nextStack: AppRoute[];
  didPushScreen: boolean;
} {
  if (stack.length === 0) {
    return { nextStack: [next], didPushScreen: true };
  }
  const top = stack[stack.length - 1];
  if (isSameScreenRoute(top, next)) {
    const nextStack = [...stack];
    nextStack[nextStack.length - 1] = next;
    return { nextStack, didPushScreen: false };
  }
  const nextStack = [...stack, next].slice(-24);
  return { nextStack, didPushScreen: true };
}

export function replaceTopScreenRoute(stack: readonly AppRoute[], updated: AppRoute): AppRoute[] {
  if (stack.length === 0) return [updated];
  const nextStack = [...stack];
  nextStack[nextStack.length - 1] = updated;
  return nextStack;
}

export function popScreenRoute(stack: readonly AppRoute[]): {
  nextStack: AppRoute[];
  targetRoute: AppRoute;
  hadPrevious: boolean;
} {
  if (stack.length <= 1) {
    const fallback: AppRoute = { tab: 'home' };
    return { nextStack: [fallback], targetRoute: fallback, hadPrevious: false };
  }
  const nextStack = stack.slice(0, stack.length - 1);
  return {
    nextStack,
    targetRoute: nextStack[nextStack.length - 1],
    hadPrevious: true,
  };
}

export function resolveFloatingNavVisibility(params: {
  scrollY: number;
  anchorY: number;
  currentlyHidden: boolean;
}): { hidden: boolean; nextAnchorY: number } {
  const y = Math.max(0, Number.isFinite(params.scrollY) ? params.scrollY : 0);
  if (y <= 40) {
    return { hidden: false, nextAnchorY: y };
  }
  const delta = y - params.anchorY;
  if (delta > 8 && y > 72) {
    return { hidden: true, nextAnchorY: y };
  }
  if (delta < -6) {
    return { hidden: false, nextAnchorY: y };
  }
  if (
    (params.currentlyHidden && y > params.anchorY) ||
    (!params.currentlyHidden && y < params.anchorY)
  ) {
    return { hidden: params.currentlyHidden, nextAnchorY: y };
  }
  return { hidden: params.currentlyHidden, nextAnchorY: params.anchorY };
}
