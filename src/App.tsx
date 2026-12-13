import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  DEFAULT_BOT_API_URL,
  type BotMetaInfo,
  type CharacterEntry,
  type GemPackage,
  type GuildSummary,
  type LeaderboardEntry,
  type PokemonRegion,
  type PokemonStarter,
  type PremiumPlan,
  type SeasonEntry,
  type ShopEntry,
} from './data/botData';
import {
  DEFAULT_PLAYER_COSMETICS,
  resolveActiveAppTheme,
  resolvePlayerAccessTier,
  type PlayerCosmetics,
  type ProfileThemeId,
} from './data/goldStylePack';
import type { ChatChannelTab } from './components/ChatView';
import { HomeView } from './components/HomeView';
import {
  AstralBrandMark,
  GoldIcon,
  PlayerAvatarImg,
  type GoldIconName,
} from './components/Icons';
import { LaunchLoader } from './components/LaunchLoader';
import { Toast } from './components/ui/Toast';
import { useLaunchBoot } from './hooks/useLaunchBoot';
import { useToast } from './hooks/useToast';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import type { ProfileSubTab } from './components/ProfileView';
import type { RewardSummaryPayload } from './components/RewardSummaryModal';

const loadChatView = () => import('./components/ChatView').then((m) => ({ default: m.ChatView }));
const loadGuildsView = () => import('./components/GuildsView').then((m) => ({ default: m.GuildsView }));
const loadLeaderboardView = () => import('./components/LeaderboardView').then((m) => ({ default: m.LeaderboardView }));
const loadLoginView = () => import('./components/LoginView').then((m) => ({ default: m.LoginView }));
const loadPlayerProfileView = () => import('./components/PlayerProfileView').then((m) => ({ default: m.PlayerProfileView }));
const loadPokemonView = () => import('./components/PokemonView').then((m) => ({ default: m.PokemonView }));
const loadPokemonBattleScreen = () =>
  import('./components/pokemon/PokemonBattleScreen').then((m) => ({
    default: m.PokemonBattleScreen,
  }));
const loadPokemonGameShell = () =>
  import('./components/pokemon/PokemonGameShell').then((m) => ({
    default: m.PokemonGameShell,
  }));
const loadPremiumView = () => import('./components/PremiumView').then((m) => ({ default: m.PremiumView }));
const loadProfileView = () => import('./components/ProfileView').then((m) => ({ default: m.ProfileView }));
const loadSeasonView = () => import('./components/SeasonView').then((m) => ({ default: m.SeasonView }));
const loadShopView = () => import('./components/ShopView').then((m) => ({ default: m.ShopView }));
const loadGlobalSearchModal = () => import('./components/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }));
const loadNotificationCenterModal = () => import('./components/NotificationCenterModal').then((m) => ({ default: m.NotificationCenterModal }));
const loadRewardSummaryModal = () => import('./components/RewardSummaryModal').then((m) => ({ default: m.RewardSummaryModal }));

const ChatView = lazy(loadChatView);
const GuildsView = lazy(loadGuildsView);
const LeaderboardView = lazy(loadLeaderboardView);
const LoginView = lazy(loadLoginView);
const PlayerProfileView = lazy(loadPlayerProfileView);
const PokemonView = lazy(loadPokemonView);
const PokemonBattleScreen = lazy(loadPokemonBattleScreen);
const PokemonGameShell = lazy(loadPokemonGameShell);
const PremiumView = lazy(loadPremiumView);
const ProfileView = lazy(loadProfileView);
const SeasonView = lazy(loadSeasonView);
const ShopView = lazy(loadShopView);
const GlobalSearchModal = lazy(loadGlobalSearchModal);
const NotificationCenterModal = lazy(loadNotificationCenterModal);
const RewardSummaryModal = lazy(loadRewardSummaryModal);

const warmCoreViews = () =>
  Promise.allSettled([
    loadShopView(),
    loadSeasonView(),
    loadGuildsView(),
    loadChatView(),
    loadProfileView(),
    loadLeaderboardView(),
    loadPokemonView(),
    loadLoginView(),
    loadPlayerProfileView(),
    loadPremiumView(),
  ]);
const warmModalViews = () =>
  Promise.allSettled([loadGlobalSearchModal(), loadNotificationCenterModal(), loadRewardSummaryModal()]);
import {
  clearWorldSnapshot,
  keepIfEqual,
  loadWorldSnapshot,
  saveWorldSnapshot,
} from './engine/worldSnapshot';
import { getSeenDex, subscribeSeenDex } from './engine/pokemon/dexSeen';
import {
  buildAppRouteUrl,
  getScreenKey,
  isSameScreenRoute,
  parseAppRoute,
  popScreenRoute,
  pushScreenRoute,
  replaceTopScreenRoute,
  resolveFloatingNavVisibility,
  type AppRoute,
  type AppTab,
  type GuildDetailSubTab,
} from './engine/navigation';
import {
  computeViewportKeyboardState,
  isTextEditableElement,
  shouldHideMobileBottomNav,
} from './engine/viewportSync';
import {
  CACHED_PROFILE_STORAGE_KEY,
  parseCachedProfileSnapshot,
  resolveSessionSyncAction,
  serializeCachedProfileSnapshot,
} from './engine/sessionPersistence';
import {
  applyAdventureBoxTransfer,
  applyOptimisticPurchase,
  applyOptimisticQuestClaim,
  computeEffectiveBagFromChest,
  detectLevelUp,
  EMPTY_PLAYER_STATE,
  getAccountNavLabel,
  isSafeImageUrl,
  isValidBotUrl,
  sanitizePlayerSettings,
  type InventoryStack,
  type PlayerSettings,
  type PlayerState,
  type QuestProgressItem,
} from './engine/gameRules';
import {
  clearUnreadChat,
  countUnreadNotifications,
  GUILD_CHAT_THREAD_KEY,
  incrementUnreadChat,
  loadNotificationsFromStorage,
  loadUnreadChatMapFromStorage,
  markAllNotificationsRead,
  markNotificationRead,
  pushAppNotification,
  syncQuestReadyNotifications,
  totalUnreadChatCount,
  type AppNotification,
  type UnreadChatMap,
} from './engine/notifications';
import { buildChatNotificationTag, decideChatAlert, isMentioned } from './engine/chatAlerts';
import {
  buyBotShopItem,
  checkBotSession,
  claimBotQuest,
  deleteBotProfileImage,
  equipBotItem,
  fetchAdventureChest,
  fetchAllPlayerStyles,
  fetchBotWorldData,
  fetchGuildChatMessages,
  invalidateBotWorldCache,
  logoutBotSession,
  patchBotProfile,
  resetMyPlayerStyle,
  saveMyPlayerStyle,
  installSessionLifecycleFlush,
  setUnauthorizedHandler,
  spinBotBanner,
  syncBotCharactersAndSeason,
  syncBotPlayerOnly,
  transferAdventureChestItem,
  unequipBotSlot,
  updateBotProfileImage,
  useBotInventoryItem,
  type LookupAccountResult,
} from './services/botApi';
import {
  deleteStyleFromFirestore,
  ensureGlobalChatRoom,
  loadStyleFromFirestore,
  subscribeBlockedUsers,
  subscribeMyDmRooms,
  subscribeRoomMessages,
  syncFirebasePlayerBootstrap,
  syncStyleToFirestore,
  updateDmPrivacyInFirestore,
  type BlockedUserEntry,
} from './services/chatService';
import {
  signInAnonymouslyForFirebase,
  subscribeFirebaseAuth,
  testFirestoreConnection,
} from './services/firebaseClient';
import {
  dispatchSystemNotification,
  getNotificationPermissionState,
  playSoftNotificationChime,
  registerNotificationServiceWorker,
  requestSystemNotificationPermission,
} from './services/notificationService';
import { useWorldState } from './hooks/useWorldState';

const PREFS_KEY = 'astral_fantasy_prefs_v1';
const NOTIFICATIONS_KEY = 'astral_fantasy_notifications_v1';
const UNREAD_CHAT_KEY = 'astral_fantasy_unread_chat_v1';

const DESKTOP_NAV_ITEMS: {
  id: 'home' | 'shop' | 'season' | 'guilds' | 'pokemon' | 'ranks' | 'chat';
  label: string;
}[] = [
  { id: 'home', label: 'Home' },
  { id: 'shop', label: 'Shop' },
  { id: 'season', label: 'Season' },
  { id: 'guilds', label: 'Guilds' },
  { id: 'pokemon', label: 'Dex' },
  { id: 'ranks', label: 'Ranks' },
  { id: 'chat', label: 'Chats' },
];

const MOBILE_NAV_ITEMS: {
  id: 'home' | 'shop' | 'season' | 'guilds' | 'pokemon' | 'chat' | 'profile';
  label: string;
  icon: GoldIconName;
}[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'shop', label: 'Shop', icon: 'cart' },
  { id: 'season', label: 'Season', icon: 'sparkle' },
  { id: 'guilds', label: 'Guilds', icon: 'castle' },
  { id: 'pokemon', label: 'Dex', icon: 'target' },
  { id: 'chat', label: 'Chats', icon: 'chat' },
  { id: 'profile', label: 'Profile', icon: 'user' },
];

export default function App() {
  const [state, setState] = useState<PlayerState>(() => {
    let baseSettings = EMPTY_PLAYER_STATE.settings;
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<PlayerSettings>;
        const botApiUrl =
          parsed.botApiUrl && isValidBotUrl(parsed.botApiUrl)
            ? parsed.botApiUrl
            : DEFAULT_BOT_API_URL;
        baseSettings = sanitizePlayerSettings(
          { ...parsed, botApiUrl },
          EMPTY_PLAYER_STATE.settings
        );
      }
    } catch {
      // ignore invalid stored prefs
    }
    try {
      const cached = parseCachedProfileSnapshot(
        localStorage.getItem(CACHED_PROFILE_STORAGE_KEY)
      );
      if (cached) {
        return {
          ...EMPTY_PLAYER_STATE,
          signedIn: true,
          needsRegistration: cached.needsRegistration,
          uid: cached.uid,
          level: cached.level,
          pfpUrl: cached.pfpUrl,
          bannerUrl: cached.bannerUrl,
          guildId: cached.guildId,
          role: cached.role,
          premiumActive: cached.premiumActive,
          settings: {
            ...baseSettings,
            name: cached.name,
            handle: cached.handle,
          },
        };
      }
    } catch {
      // ignore invalid cached profile snapshot
    }
    return {
      ...EMPTY_PLAYER_STATE,
      settings: baseSettings,
    };
  });
  const pendingReconnectSyncRef = useRef(false);

  const initialRoute = parseAppRoute(
    typeof window !== 'undefined' ? window.location.pathname : '/',
    typeof window !== 'undefined' ? window.location.search : ''
  );

  const [tab, setTab] = useState<AppTab>(initialRoute.tab);
  const [selectedPlayerUid, setSelectedPlayerUid] = useState<string | null>(
    initialRoute.playerUid ?? null
  );
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(
    initialRoute.guildId ?? null
  );
  const [selectedGuildTab, setSelectedGuildTab] = useState<GuildDetailSubTab | null>(
    initialRoute.guildTab ?? null
  );
  const [selectedLookupFallback, setSelectedLookupFallback] = useState<LookupAccountResult | null>(null);
  const [initialCharacterId, setInitialCharacterId] = useState<string | null>(
    initialRoute.characterId ?? null
  );
  const [initialShopItemId, setInitialShopItemId] = useState<string | null>(
    initialRoute.shopItemId ?? null
  );
  const [initialPokemonDexId, setInitialPokemonDexId] = useState<number | null>(
    initialRoute.pokemonDexId ?? null
  );
  const [pokemonBattleOpen, setPokemonBattleOpen] = useState(false);
  const [pokemonGameOpen, setPokemonGameOpen] = useState(false);
  /** One-shot request: mount the game shell directly into story mode. */
  const [pokemonStoryRequested, setPokemonStoryRequested] = useState(false);
  const [gameAutosaveSignal, setGameAutosaveSignal] = useState(0);
  const [profileSubTab, setProfileSubTab] = useState<ProfileSubTab>(
    initialRoute.profileSubTab ?? 'overview'
  );
  const [chatChannel, setChatChannel] = useState<ChatChannelTab>(
    initialRoute.chatChannel ?? 'global'
  );
  const [chatTargetUid, setChatTargetUid] = useState<string | null>(
    initialRoute.chatTargetUid ?? null
  );
  const [chatTargetName, setChatTargetName] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [firebaseAutoConnecting, setFirebaseAutoConnecting] = useState(false);
  const [firebaseAutoConnectError, setFirebaseAutoConnectError] = useState<string | null>(null);
  const autoAnonAttemptedRef = useRef(false);
  const [previewProfileTheme, setPreviewProfileTheme] = useState<ProfileThemeId | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [activeChatThread, setActiveChatThread] = useState<{
    channel: ChatChannelTab;
    threadKey: string;
    roomId?: string;
  } | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    try {
      return loadNotificationsFromStorage(localStorage.getItem(NOTIFICATIONS_KEY));
    } catch {
      return [];
    }
  });
  const [floatingNavHidden, setFloatingNavHidden] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [inActiveDmThread, setInActiveDmThread] = useState<boolean>(
    initialRoute.tab === 'chat' &&
      initialRoute.chatChannel === 'dm' &&
      Boolean(initialRoute.chatTargetUid)
  );
  const { toast, showToast, dismissToast } = useToast();
  const { loadingWorld, setLoadingWorld, initialWorldDone, setInitialWorldDone, meta, setMeta, season, setSeason, seasonRoster, setSeasonRoster, characters, setCharacters, shopItems, setShopItems, leaderboard, setLeaderboard, premiumPlans, setPremiumPlans, gemPackages, setGemPackages, pokemonRegions, setPokemonRegions, pokemonStarters, setPokemonStarters, guilds, setGuilds } = useWorldState();
  const [claimingQuestIds, setClaimingQuestIds] = useState<Set<string>>(() => new Set());
  const [rewardSummary, setRewardSummary] = useState<RewardSummaryPayload | null>(null);
  const syncSeqRef = useRef(0);
  const internalHistoryCountRef = useRef(0);
  const screenStackRef = useRef<AppRoute[]>(
    initialRoute.tab === 'home' ? [{ tab: 'home' }] : [{ tab: 'home' }, initialRoute]
  );
  const lastSignedInUidRef = useRef<string>('');
  const prevLevelRef = useRef<number | null>(null);
  const bootstrappedFirebaseKeyRef = useRef<string>('');
  const scrollAnchorYRef = useRef(0);
  const floatingNavHiddenRef = useRef(false);

  const [quests, setQuests] = useState<QuestProgressItem[]>([]);
  const [playerStyles, setPlayerStyles] = useState<Record<string, PlayerCosmetics>>({});
  const [rankings, setRankings] = useState<Record<string, { position: number; of: number }> | undefined>(
    undefined
  );
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserEntry[]>([]);
  const [unreadChatByThread, setUnreadChatByThread] = useState<UnreadChatMap>(() => {
    try {
      return loadUnreadChatMapFromStorage(localStorage.getItem(UNREAD_CHAT_KEY));
    } catch {
      return {};
    }
  });
  const unreadChatCount = totalUnreadChatCount(unreadChatByThread);
  // Distinct species caught (dexId stacks in the account inventory), used by the
  // game shell's save card and the Boxes panel.
  const caughtMons = (() => {
    const byDex = new Map<number, { dexId: number; name: string; qty: number }>();
    for (const stack of state.inventory) {
      const id = Number((stack as { dexId?: number }).dexId);
      if (!Number.isFinite(id) || id <= 0) continue;
      const existing = byDex.get(id);
      if (existing) existing.qty += stack.qty;
      else byDex.set(id, { dexId: id, name: stack.name, qty: stack.qty });
    }
    return Array.from(byDex.values()).sort((a, b) => a.dexId - b.dexId);
  })();
  const countCaughtDex = caughtMons.length;
  // Species the player has actually seen (dex opens + battles), persisted by
  // the dexSeen engine — replaces the old fake where seen always equalled caught.
  const [seenDexCount, setSeenDexCount] = useState(() => getSeenDex().length);
  useEffect(() => subscribeSeenDex(() => setSeenDexCount(getSeenDex().length)), []);
  const [rawBotInventory, setRawBotInventory] = useState<InventoryStack[]>([]);
  const [adventureChestItems, setAdventureChestItems] = useState<InventoryStack[]>([]);
  const stateRef = useRef(state);
  const tabRef = useRef(tab);
  const playerStylesRef = useRef(playerStyles);
  const blockedUsersRef = useRef(blockedUsers);
  const adventureChestRef = useRef(adventureChestItems);
  const rawBotInventoryRef = useRef(rawBotInventory);
  const activeThreadRef = useRef<{ channel: ChatChannelTab; threadKey: string } | null>(null);
  const dmTimestampsRef = useRef<Map<string, number> | null>(null);
  const lastGlobalMsgMsRef = useRef<number>(Date.now());
  const lastGuildMsgTsRef = useRef<number | null>(null);
  const notificationPromptedRef = useRef(false);
  const selfSentDmRoomsRef = useRef<Map<string, number>>(new Map());
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);

  useEffect(() => {
    activeThreadRef.current = activeChatThread
      ? { channel: activeChatThread.channel, threadKey: activeChatThread.threadKey }
      : null;
  }, [activeChatThread]);

  // Leaving the chat tab means nothing is on screen anymore.
  useEffect(() => {
    if (tab === 'chat') return;
    setActiveChatThread(null);
  }, [tab]);

  // Persist per-conversation unread badges so they survive a reload.
  useEffect(() => {
    try {
      localStorage.setItem(UNREAD_CHAT_KEY, JSON.stringify(unreadChatByThread));
    } catch {
      // ignore storage quota errors
    }
  }, [unreadChatByThread]);

  // The conversation on screen is read: clear its badge and drop any
  // notification-center entries pointing at it.
  const activeThreadKey =
    tab === 'chat' ? activeChatThread?.threadKey ?? null : null;
  useEffect(() => {
    if (!activeThreadKey) return;
    setUnreadChatByThread((prev) => clearUnreadChat(prev, activeThreadKey));
    setNotifications((prev) =>
      prev.some((n) => !n.read && n.threadKey === activeThreadKey)
        ? prev.map((n) =>
            !n.read && n.threadKey === activeThreadKey ? { ...n, read: true } : n
          )
        : prev
    );
  }, [activeThreadKey]);
  useEffect(() => {
    playerStylesRef.current = playerStyles;
  }, [playerStyles]);
  useEffect(() => {
    blockedUsersRef.current = blockedUsers;
  }, [blockedUsers]);
  useEffect(() => {
    adventureChestRef.current = adventureChestItems;
  }, [adventureChestItems]);
  useEffect(() => {
    rawBotInventoryRef.current = rawBotInventory;
  }, [rawBotInventory]);

  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          displayTheme: state.settings.displayTheme,
          reduceMotion: state.settings.reduceMotion,
          floatingNavBar: state.settings.floatingNavBar,
          sfx: state.settings.sfx,
          volume: state.settings.volume,
          botApiUrl: state.settings.botApiUrl,
          allowPrivateDms: state.settings.allowPrivateDms,
          browserNotifications: state.settings.browserNotifications,
          notificationSound: state.settings.notificationSound,
          notifyDms: state.settings.notifyDms,
          notifyMentions: state.settings.notifyMentions,
          notifyGuild: state.settings.notifyGuild,
          notifyGlobal: state.settings.notifyGlobal,
          chatStyle: state.settings.chatStyle,
          enableMarkdown: state.settings.enableMarkdown,
          largeEmotes: state.settings.largeEmotes,
          showChatImages: state.settings.showChatImages,
          blurChatImages: state.settings.blurChatImages,
          moderationFilter: state.settings.moderationFilter,
          enterToSend: state.settings.enterToSend,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [state.settings]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(notifications));
    } catch {
      // ignore storage quota errors
    }
  }, [notifications]);

  const unreadNotifCount = countUnreadNotifications(notifications);

  const isOwnerAccount = resolvePlayerAccessTier({
    role: state.role,
    isMod: state.isMod,
    isStaff: state.isStaff,
    isAdmin: state.isAdmin,
    handle: state.settings.handle,
    name: state.settings.name,
  }).isOwner;

  const allowGuestThemePreview =
    (tab === 'profile' && profileSubTab === 'style') || tab === 'premium';

  const activeAppTheme = resolveActiveAppTheme(
    state.signedIn,
    state.premiumActive,
    state.uid,
    playerStyles,
    allowGuestThemePreview ? previewProfileTheme : null,
    isOwnerAccount,
    allowGuestThemePreview
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('rm', state.settings.reduceMotion);
    root.setAttribute('data-profile-theme', activeAppTheme);
    // The UI is pure black only — display theme is no longer switchable.
    root.setAttribute('data-theme', 'dark');
  }, [state.settings.reduceMotion, activeAppTheme]);

  const { launchMounted, launchFading, bootProgress, bootStatus } = useLaunchBoot({
    initialWorldDone,
    playerAvatarUrl: state.pfpUrl,
    playerBannerUrl: state.bannerUrl,
    seasonRoster,
    characters,
    shopItems,
    guilds,
    leaderboard,
    warmViews: warmCoreViews,
    warmModals: warmModalViews,
  });

  useEffect(() => {
    floatingNavHiddenRef.current = false;
    setFloatingNavHidden(false);
    scrollAnchorYRef.current = typeof window !== 'undefined' ? window.scrollY || 0 : 0;
  }, [tab, selectedPlayerUid, selectedGuildId, profileSubTab, state.settings.floatingNavBar]);

  useEffect(() => {
    if (!state.settings.floatingNavBar || tab === 'chat') {
      floatingNavHiddenRef.current = false;
      setFloatingNavHidden(false);
      return;
    }
    const onScroll = () => {
      const next = resolveFloatingNavVisibility({
        scrollY: window.scrollY || 0,
        anchorY: scrollAnchorYRef.current,
        currentlyHidden: floatingNavHiddenRef.current,
      });
      scrollAnchorYRef.current = next.nextAnchorY;
      if (next.hidden !== floatingNavHiddenRef.current) {
        floatingNavHiddenRef.current = next.hidden;
        setFloatingNavHidden(next.hidden);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [state.settings.floatingNavBar, tab]);

  // Synchronize live viewport height & soft-keyboard state (WhatsApp-style pinned chat)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    let baselineHeight = Math.max(window.innerHeight || 0, vv?.height || 0);
    let prevWidth = vv?.width || window.innerWidth || 0;
    let wasKeyboardOpen = false;

    const syncViewport = () => {
      const layoutH = window.innerHeight || 0;
      const visualH = vv?.height || layoutH;
      const width = vv?.width || window.innerWidth || 0;
      const offsetTop = vv?.offsetTop || 0;
      const focused = isTextEditableElement(document.activeElement);

      const next = computeViewportKeyboardState({
        layoutHeight: layoutH,
        visualHeight: visualH,
        viewportWidth: width,
        prevWidth,
        baselineHeight,
        visualOffsetTop: offsetTop,
        isTextInputFocused: focused,
        wasKeyboardOpen,
      });

      baselineHeight = next.baselineHeight;
      prevWidth = width;

      if (next.effectiveHeight > 0) {
        root.style.setProperty('--app-vh', `${next.effectiveHeight}px`);
      }
      root.style.setProperty('--app-vtop', `${next.offsetTop}px`);

      if (next.keyboardOpen !== wasKeyboardOpen) {
        wasKeyboardOpen = next.keyboardOpen;
        if (next.keyboardOpen) {
          root.setAttribute('data-keyboard-open', 'true');
        } else {
          root.removeAttribute('data-keyboard-open');
        }
        setKeyboardOpen(next.keyboardOpen);
      }

      if (tab === 'chat' && (window.scrollY > 0 || window.scrollX > 0)) {
        window.scrollTo(0, 0);
      }
    };

    const onFocusChange = () => {
      syncViewport();
      window.setTimeout(syncViewport, 80);
      window.setTimeout(syncViewport, 260);
    };

    syncViewport();
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', onFocusChange);
    document.addEventListener('focusin', onFocusChange);
    document.addEventListener('focusout', onFocusChange);

    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', onFocusChange);
      document.removeEventListener('focusin', onFocusChange);
      document.removeEventListener('focusout', onFocusChange);
    };
  }, [tab]);

  // Lock root document scroll while inside Chat so headers stay pinned during keyboard movement
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (tab === 'chat') {
      root.setAttribute('data-chat-locked', 'true');
      window.scrollTo(0, 0);
    } else {
      root.removeAttribute('data-chat-locked');
      setInActiveDmThread(false);
    }
    return () => {
      root.removeAttribute('data-chat-locked');
    };
  }, [tab]);

  const syncRouteToUrl = useCallback((route: AppRoute, replace = false) => {
    try {
      const nextUrl = buildAppRouteUrl(route);
      const curUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl === curUrl) return;
      if (replace) {
        window.history.replaceState(window.history.state, '', nextUrl);
      } else {
        internalHistoryCountRef.current += 1;
        window.history.pushState({ astralNav: true }, '', nextUrl);
      }
    } catch {
      // ignore history API failures
    }
  }, []);

  const applyRouteState = useCallback((route: AppRoute) => {
    setTab(route.tab);
    setSelectedPlayerUid(route.playerUid ?? null);
    setSelectedGuildId(route.guildId ?? null);
    setSelectedGuildTab(route.guildTab ?? null);
    setInitialCharacterId(route.characterId ?? null);
    setInitialShopItemId(route.shopItemId ?? null);
    setInitialPokemonDexId(route.pokemonDexId ?? null);
    setChatChannel(route.chatChannel ?? 'global');
    setChatTargetUid(route.chatTargetUid ?? null);
    if (route.tab !== 'chat') {
      setChatTargetName(null);
    }
    if (route.profileSubTab) {
      setProfileSubTab(route.profileSubTab);
    } else if (route.tab === 'profile') {
      setProfileSubTab('overview');
    }
    if (route.tab !== 'profile' && route.tab !== 'premium') {
      setPreviewProfileTheme(null);
    }
  }, []);

  const navigateToRoute = useCallback(
    (nextRoute: AppRoute, options?: { replace?: boolean }) => {
      applyRouteState(nextRoute);
      if (options?.replace) {
        screenStackRef.current = replaceTopScreenRoute(screenStackRef.current, nextRoute);
        syncRouteToUrl(nextRoute, true);
        return;
      }
      const { nextStack, didPushScreen } = pushScreenRoute(screenStackRef.current, nextRoute);
      screenStackRef.current = nextStack;
      syncRouteToUrl(nextRoute, !didPushScreen);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [applyRouteState, syncRouteToUrl]
  );

  const updateInScreenRoute = useCallback(
    (nextRoute: AppRoute) => {
      screenStackRef.current = replaceTopScreenRoute(screenStackRef.current, nextRoute);
      syncRouteToUrl(nextRoute, true);
    },
    [syncRouteToUrl]
  );

  useEffect(() => {
    const onPopState = () => {
      internalHistoryCountRef.current = Math.max(0, internalHistoryCountRef.current - 1);
      const parsed = parseAppRoute(window.location.pathname, window.location.search);
      const popped = popScreenRoute(screenStackRef.current);
      if (isSameScreenRoute(popped.targetRoute, parsed)) {
        screenStackRef.current = replaceTopScreenRoute(popped.nextStack, parsed);
      } else {
        screenStackRef.current = pushScreenRoute(screenStackRef.current, parsed).nextStack;
      }
      applyRouteState(parsed);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [applyRouteState]);

  useEffect(() => {
    void testFirestoreConnection();
    void registerNotificationServiceWorker();
    return subscribeFirebaseAuth((user) => {
      dmTimestampsRef.current = null;
      lastGlobalMsgMsRef.current = Date.now();
      setFirebaseUser(user);
      setFirebaseAuthReady(true);
      if (user) {
        setFirebaseAutoConnectError(null);
      }
    });
  }, []);

  useEffect(() => {
    if (!state.signedIn) {
      autoAnonAttemptedRef.current = false;
      setFirebaseAutoConnecting(false);
      setFirebaseAutoConnectError(null);
      return;
    }
    if (!firebaseAuthReady || firebaseUser || autoAnonAttemptedRef.current) {
      return;
    }
    autoAnonAttemptedRef.current = true;
    let active = true;
    setFirebaseAutoConnecting(true);
    setFirebaseAutoConnectError(null);
    signInAnonymouslyForFirebase()
      .catch((err) => {
        if (!active) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Could not start anonymous Cloud Chat session.';
        setFirebaseAutoConnectError(msg);
      })
      .finally(() => {
        if (active) setFirebaseAutoConnecting(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseAuthReady, firebaseUser, state.signedIn]);

  useEffect(() => {
    if (!firebaseUser) {
      setBlockedUsers([]);
      return;
    }
    return subscribeBlockedUsers(firebaseUser.uid, setBlockedUsers);
  }, [firebaseUser]);

  useEffect(() => {
    if (!state.signedIn) {
      setRawBotInventory([]);
      setAdventureChestItems([]);
      return;
    }
    let cancelled = false;
    fetchAdventureChest(state.settings.botApiUrl)
      .then((chest) => {
        if (cancelled) return;
        setAdventureChestItems(chest);
        setState((prev) => ({
          ...prev,
          inventory: computeEffectiveBagFromChest(rawBotInventoryRef.current, chest),
        }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [state.signedIn, state.uid, state.settings.botApiUrl]);

  /**
   * Single funnel for every incoming chat message, shared by the DM, global and
   * guild watchers. It decides whether to stay silent (thread already open),
   * bump a per-conversation badge, pop an in-app notification, and/or ask the
   * OS for a push. Suppression is per-conversation, not per-tab, so a DM that
   * lands while you read #global still reaches you.
   */
  const raiseChatAlert = useCallback(
    (input: {
      threadKey: string;
      threadLabel: string;
      messageId: string;
      senderName: string;
      body: string;
      createdAtMs: number;
      avatarUrl?: string | null;
      isOwnMessage: boolean;
      isBlocked: boolean;
      isNew: boolean;
      alertsEnabled: boolean;
      kind: 'dm' | 'mention' | 'chat' | 'guild';
      route: AppRoute;
      /** Tag used for the OS push so a busy thread replaces its own alert. */
      pushUrl?: string;
    }) => {
      const onChatTab = tabRef.current === 'chat';
      const viewingThisThread =
        onChatTab && activeThreadRef.current?.threadKey === input.threadKey;
      const decision = decideChatAlert({
        isOwnMessage: input.isOwnMessage,
        isBlocked: input.isBlocked,
        isNew: input.isNew,
        onChatTab,
        documentVisible: !document.hidden,
        viewingThisThread,
        alertsEnabled: input.alertsEnabled,
      });

      if (decision.action === 'ignore') return;

      setUnreadChatByThread((prev) => incrementUnreadChat(prev, input.threadKey));
      if (decision.action === 'unread-only') return;

      const settingsNow = stateRef.current.settings;
      const safeBody =
        input.body.trim() ||
        (input.kind === 'dm' ? 'Sent you a private message.' : 'New message.');

      setNotifications((prev) =>
        pushAppNotification(prev, {
          id: `${input.threadKey}-${input.messageId}`,
          kind: input.kind,
          title: input.threadLabel,
          body: safeBody,
          createdAtMs: input.createdAtMs,
          read: false,
          avatarUrl: input.avatarUrl,
          route: input.route,
          threadKey: input.threadKey,
        })
      );

      if (decision.playSound && settingsNow.notificationSound && settingsNow.sfx) {
        playSoftNotificationChime(settingsNow.volume);
      }
      if (decision.showToast) {
        showToast(
          input.kind === 'mention'
            ? `${input.senderName} mentioned you`
            : `${input.threadLabel}: ${safeBody}`
        );
      }
      // First time a chat alert actually needs the OS, ask once. Browsers only
      // allow this from a user-gesture-adjacent moment, so it is deferred until
      // something real arrives rather than nagging on launch.
      if (
        settingsNow.browserNotifications &&
        getNotificationPermissionState() === 'default' &&
        !notificationPromptedRef.current
      ) {
        notificationPromptedRef.current = true;
        void requestSystemNotificationPermission().then((nextPerm) => {
          if (nextPerm === 'denied') return;
          showToast('System alerts enabled for chat notifications.');
        });
      }
      if (decision.action === 'notify-and-push' && settingsNow.browserNotifications) {
        void dispatchSystemNotification({
          title: input.threadLabel,
          body: safeBody,
          icon: input.avatarUrl || undefined,
          tag: buildChatNotificationTag(input.threadKey),
          url: input.pushUrl || '/chat',
        });
      }
    },
    [showToast]
  );

  // Room docs only carry `updatedAt`, not the last author, so a send of your
  // own looks identical to an incoming message one snapshot later. Remember
  // which rooms you just wrote to and swallow exactly that one echo.
  const noteDmActivity = useCallback((roomId: string) => {
    if (!roomId) return;
    selfSentDmRoomsRef.current.set(roomId, Date.now());
  }, []);

  // Outside-of-app & in-app unread DM notifications watcher
  useEffect(() => {
    if (!firebaseUser) return;
    return subscribeMyDmRooms(
      firebaseUser.uid,
      (rooms) => {
        const prevMap = dmTimestampsRef.current;
        const nextMap = new Map<string, number>();
        for (const r of rooms) {
          nextMap.set(r.id, r.updatedAtMs);
        }
        if (!prevMap) {
          dmTimestampsRef.current = nextMap;
          return;
        }
        dmTimestampsRef.current = nextMap;
        const settingsNow = stateRef.current.settings;

        // Every DM room whose updatedAt advanced is a real arrival. Handling
        // all of them (not just the first) means a burst of DMs can no longer
        // leave later rooms silently unread.
        for (const r of rooms) {
          const oldTs = prevMap.get(r.id);
          if (oldTs !== undefined && r.updatedAtMs <= oldTs) continue;
          if (oldTs === undefined && Date.now() - r.updatedAtMs > 15_000) continue;

          // Our own send: drop the echo once, then let later arrivals through.
          const selfSentAt = selfSentDmRoomsRef.current.get(r.id);
          if (selfSentAt !== undefined) {
            selfSentDmRoomsRef.current.delete(r.id);
            if (Date.now() - selfSentAt < 20_000) continue;
          }

          const otherUid =
            r.memberAUid === firebaseUser.uid ? r.memberBUid : r.memberAUid;
          const isBlocked = blockedUsersRef.current.some(
            (b) => b.uid === otherUid || (r.otherAstralUid && b.astralUid === r.otherAstralUid)
          );

          raiseChatAlert({
            threadKey: r.id,
            threadLabel: r.title || 'Direct Message',
            messageId: String(r.updatedAtMs),
            senderName: r.title || 'Hunter',
            body: 'Sent you a private message.',
            createdAtMs: r.updatedAtMs || Date.now(),
            avatarUrl: r.otherAvatar,
            isOwnMessage: false,
            isBlocked,
            isNew: true,
            alertsEnabled: Boolean(settingsNow.notifyDms),
            kind: 'dm',
            route: {
              tab: 'chat',
              chatChannel: 'dm',
              chatTargetUid: r.otherAstralUid || otherUid,
            },
            pushUrl: `/chat?channel=dm&target=${encodeURIComponent(r.otherAstralUid || otherUid || '')}`,
          });
        }
      },
      () => {}
    );
  }, [firebaseUser, raiseChatAlert]);

  // Global mention / Global stream notifications watcher
  useEffect(() => {
    if (!firebaseUser) return;
    if (!state.settings.notifyMentions && !state.settings.notifyGlobal) return;
    let active = true;
    let unsub: (() => void) | null = null;
    ensureGlobalChatRoom(firebaseUser.uid)
      .then((room) => {
        if (!active) return;
        unsub = subscribeRoomMessages(
          room,
          firebaseUser.uid,
          (msgs) => {
            const settingsNow = stateRef.current.settings;
            const myName = (stateRef.current.settings.name || '').trim().replace(/\s+/g, '').toLowerCase();
            let newest = lastGlobalMsgMsRef.current;
            for (const m of msgs) {
              if (m.createdAtMs <= lastGlobalMsgMsRef.current) continue;
              if (m.createdAtMs > newest) newest = m.createdAtMs;
              if (m.senderUid === firebaseUser.uid) continue;
              const isBlocked = blockedUsersRef.current.some(
                (b) => b.uid === m.senderUid || (m.senderAstralUid && b.astralUid === m.senderAstralUid)
              );
              const mentioned = isMentioned(m.body, myName);
              // Mentions always alert; ordinary global chatter only when the
              // user opted into global notifications.
              if (!mentioned && !settingsNow.notifyGlobal) continue;

              raiseChatAlert({
                threadKey: 'global',
                threadLabel: mentioned ? `${m.senderName} mentioned you` : `#global-realm · ${m.senderName}`,
                messageId: m.id,
                senderName: m.senderName,
                body: m.body || 'Shared an attachment in realm chat.',
                createdAtMs: m.createdAtMs || Date.now(),
                avatarUrl: m.senderAvatar,
                isOwnMessage: false,
                isBlocked,
                isNew: true,
                alertsEnabled: mentioned || Boolean(settingsNow.notifyGlobal),
                kind: mentioned ? 'mention' : 'chat',
                route: { tab: 'chat', chatChannel: 'global' },
                pushUrl: '/chat?channel=global',
              });
            }
            lastGlobalMsgMsRef.current = newest;
          },
          () => {}
        );
      })
      .catch(() => {});

    return () => {
      active = false;
      unsub?.();
    };
  }, [firebaseUser, state.settings.notifyGlobal, state.settings.notifyMentions, raiseChatAlert]);

  // Guild chat live alerts watcher
  useEffect(() => {
    lastGuildMsgTsRef.current = null;
    if (!state.signedIn || !state.guildId) return;
    let active = true;
    const pollGuildChat = async () => {
      if (!active || !state.guildId) return;
      const since = lastGuildMsgTsRef.current ?? 0;
      const msgs = await fetchGuildChatMessages(state.settings.botApiUrl, state.guildId, since).catch(
        () => []
      );
      if (!active) return;
      if (lastGuildMsgTsRef.current === null) {
        lastGuildMsgTsRef.current =
          msgs.length > 0 ? msgs[msgs.length - 1].createdAt : Date.now();
        return;
      }
      if (msgs.length === 0) return;
      let newest = lastGuildMsgTsRef.current;
      const settingsNow = stateRef.current.settings;
      for (const m of msgs) {
        if (m.createdAt > newest) newest = m.createdAt;
        if (m.senderUid === stateRef.current.uid) continue;
        raiseChatAlert({
          threadKey: GUILD_CHAT_THREAD_KEY,
          threadLabel: `Guild Chat · ${m.senderName}`,
          messageId: m.id,
          senderName: m.senderName,
          body: m.body || 'New message in your guild hall.',
          createdAtMs: m.createdAt || Date.now(),
          avatarUrl: m.senderAvatar,
          isOwnMessage: false,
          isBlocked: false,
          isNew: true,
          alertsEnabled: Boolean(settingsNow.notifyGuild),
          kind: 'guild',
          route: { tab: 'chat', chatChannel: 'guild' },
          pushUrl: '/chat?channel=guild',
        });
      }
      lastGuildMsgTsRef.current = newest;
    };
    void pollGuildChat();
    const timer = window.setInterval(() => {
      void pollGuildChat();
    }, 10_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
    // Note: notifyGuild is read live from stateRef so toggling it does not
    // tear down the poller (which would re-seed and lose messages).
  }, [state.signedIn, state.guildId, state.settings.botApiUrl, raiseChatAlert]);

  // Keep claimable quests synced in Notification Center
  useEffect(() => {
    if (!state.signedIn || quests.length === 0) return;
    setNotifications((prev) => syncQuestReadyNotifications(prev, quests));
  }, [quests, state.signedIn]);

  useEffect(() => {
    const myUid = state.uid;
    if (!firebaseUser) {
      bootstrappedFirebaseKeyRef.current = '';
      return;
    }
    if (!state.signedIn || !myUid) return;
    const syncKey = `${firebaseUser.uid}:${myUid}:${state.settings.name}:${state.pfpUrl ?? ''}`;
    if (bootstrappedFirebaseKeyRef.current === syncKey) return;
    bootstrappedFirebaseKeyRef.current = syncKey;

    syncFirebasePlayerBootstrap(firebaseUser, stateRef.current).catch(() => {});

    if (!playerStylesRef.current[myUid]) {
      loadStyleFromFirestore(firebaseUser.uid)
        .then((remoteStyle) => {
          if (remoteStyle) {
            setPlayerStyles((prev) => (prev[myUid] ? prev : { ...prev, [myUid]: remoteStyle }));
          }
        })
        .catch(() => {});
    }
  }, [firebaseUser, state.signedIn, state.uid, state.settings.name, state.pfpUrl]);

  useEffect(() => installSessionLifecycleFlush(), []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      let clearedActiveSession = false;
      setState((prev) => {
        if (!prev.signedIn) return prev;
        clearedActiveSession = true;
        return {
          ...EMPTY_PLAYER_STATE,
          settings: sanitizePlayerSettings(
            { ...prev.settings, name: '', handle: '', bio: '' },
            EMPTY_PLAYER_STATE.settings
          ),
        };
      });
      if (clearedActiveSession) {
        try {
          localStorage.removeItem(CACHED_PROFILE_STORAGE_KEY);
        } catch {
          // ignore storage failure
        }
        clearWorldSnapshot();
        lastSignedInUidRef.current = '';
        prevLevelRef.current = null;
        setRawBotInventory([]);
        setAdventureChestItems([]);
        setQuests([]);
        setRankings(undefined);
        setPreviewProfileTheme(null);
        setTab('login');
        syncRouteToUrl({ tab: 'login' }, true);
        showToast('Session expired. Sign in again to continue.');
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [syncRouteToUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable ||
        document.querySelector('dialog[open]')
      ) {
        return;
      }
      e.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const syncWorld = useCallback(
    async (forceSignedIn?: boolean, forceRefresh = false) => {
      const seq = ++syncSeqRef.current;
      setLoadingWorld(true);
      try {
        const url = state.settings.botApiUrl || DEFAULT_BOT_API_URL;
        const [sessionInfo, stylesMap] = await Promise.all([
          forceSignedIn === false
            ? Promise.resolve({
                status: 'signed_out' as const,
                signedIn: false,
                needsRegistration: false,
                playerPatch: undefined,
              })
            : checkBotSession(url),
          fetchAllPlayerStyles().catch(() => ({})),
        ]);
        const hadCachedProfile = Boolean(
          (() => {
            try {
              return parseCachedProfileSnapshot(
                localStorage.getItem(CACHED_PROFILE_STORAGE_KEY)
              );
            } catch {
              return null;
            }
          })()
        );
        const sessionAction = resolveSessionSyncAction({
          forceSignedIn,
          probeStatus: sessionInfo.status,
          wasSignedIn: stateRef.current.signedIn,
          hasCachedProfile: hadCachedProfile,
        });
        pendingReconnectSyncRef.current = sessionAction === 'keep_cached';
        const isSigned = sessionAction === 'signed_in';
        const world = await fetchBotWorldData(url, isSigned, forceRefresh);
        if (seq !== syncSeqRef.current) return;

        setPlayerStyles((prev) => ({ ...prev, ...stylesMap }));
        // Only swap in data that actually changed, so a quiet background refresh never re-renders
        // (or flashes) a screen that already shows the same content.
        if (world.meta) setMeta((prev) => keepIfEqual(prev, world.meta));
        if (world.season) setSeason((prev) => keepIfEqual(prev, world.season));
        if (world.seasonRoster) setSeasonRoster((prev) => keepIfEqual(prev, world.seasonRoster!));
        if (world.characters) setCharacters((prev) => keepIfEqual(prev, world.characters!));
        if (world.shopItems) setShopItems((prev) => keepIfEqual(prev, world.shopItems!));
        if (world.leaderboard) setLeaderboard((prev) => keepIfEqual(prev, world.leaderboard!));
        if (world.premiumPlans) setPremiumPlans((prev) => keepIfEqual(prev, world.premiumPlans!));
        if (world.gemPackages) setGemPackages((prev) => keepIfEqual(prev, world.gemPackages!));
        if (world.pokemonRegions) setPokemonRegions((prev) => keepIfEqual(prev, world.pokemonRegions!));
        if (world.pokemonStarters) setPokemonStarters((prev) => keepIfEqual(prev, world.pokemonStarters!));
        if (world.guilds) setGuilds((prev) => keepIfEqual(prev, world.guilds!));
        if (world.connected) {
          saveWorldSnapshot({
            meta: world.meta,
            season: world.season,
            seasonRoster: world.seasonRoster,
            characters: world.characters,
            shopItems: world.shopItems,
            leaderboard: world.leaderboard,
            premiumPlans: world.premiumPlans,
            gemPackages: world.gemPackages,
            pokemonRegions: world.pokemonRegions,
            pokemonStarters: world.pokemonStarters,
            guilds: world.guilds,
          });
        }
        if (world.quests) setQuests(world.quests);
        if (world.rankings) setRankings(world.rankings);

        if (sessionAction === 'clear') {
          setQuests([]);
          setRankings(undefined);
          try {
            localStorage.removeItem(CACHED_PROFILE_STORAGE_KEY);
          } catch {
            // ignore storage failure
          }
        }

        let leveledUpTo: number | null = null;
        const incomingPatch = isSigned ? world.playerPatch ?? sessionInfo.playerPatch : undefined;
        if (sessionAction === 'clear') {
          setRawBotInventory([]);
        } else if (incomingPatch?.inventory) {
          setRawBotInventory(incomingPatch.inventory);
        }

        setState((prev) => {
          if (sessionAction === 'keep_cached') {
            return prev;
          }
          if (sessionAction === 'clear') {
            lastSignedInUidRef.current = '';
            prevLevelRef.current = null;
            return {
              ...EMPTY_PLAYER_STATE,
              needsRegistration: sessionInfo.needsRegistration,
              settings: sanitizePlayerSettings(
                { ...prev.settings, name: '', handle: '', bio: '' },
                EMPTY_PLAYER_STATE.settings
              ),
            };
          }
          const patch = incomingPatch;
          if (!patch) return { ...prev, signedIn: true, needsRegistration: sessionInfo.needsRegistration };
          const nextUid = patch.uid || prev.uid || '';
          const nextLevel = typeof patch.level === 'number' ? patch.level : prev.level;
          if (
            lastSignedInUidRef.current &&
            lastSignedInUidRef.current === nextUid &&
            prevLevelRef.current !== null &&
            detectLevelUp(prevLevelRef.current, nextLevel).leveledUp
          ) {
            leveledUpTo = nextLevel;
          }
          lastSignedInUidRef.current = nextUid;
          prevLevelRef.current = nextLevel;
          const effectiveInv = patch.inventory
            ? computeEffectiveBagFromChest(patch.inventory, adventureChestRef.current)
            : prev.inventory;
          const nextState: PlayerState = {
            ...prev,
            ...patch,
            inventory: effectiveInv,
            signedIn: true,
            needsRegistration: sessionInfo.needsRegistration,
            settings: {
              ...prev.settings,
              ...(patch.settings
                ? {
                    name: patch.settings.name,
                    handle: patch.settings.handle,
                    bio: patch.settings.bio,
                  }
                : {}),
            },
          };
          if (nextState.uid) {
            try {
              localStorage.setItem(
                CACHED_PROFILE_STORAGE_KEY,
                serializeCachedProfileSnapshot({
                  uid: nextState.uid,
                  name: nextState.settings.name || 'Adventurer',
                  handle: nextState.settings.handle || '',
                  level: nextState.level,
                  pfpUrl: nextState.pfpUrl ?? null,
                  bannerUrl: nextState.bannerUrl ?? null,
                  guildId: nextState.guildId ?? null,
                  guildName: null,
                  role: nextState.role || 'player',
                  premiumActive: Boolean(nextState.premiumActive),
                  needsRegistration: Boolean(nextState.needsRegistration),
                })
              );
            } catch {
              // ignore storage quota errors
            }
          }
          return nextState;
        });
        if (leveledUpTo !== null) {
          setRewardSummary({
            kind: 'levelup',
            title: `Reached Level ${leveledUpTo}!`,
            subtitle: 'Hunter Ascension Unlocked',
            rewards: [`Combat stats & max HP boosted`, `Hunter Level ${leveledUpTo} verified`],
          });
          setNotifications((prev) =>
            pushAppNotification(prev, {
              id: `level-up-${leveledUpTo}`,
              kind: 'level',
              title: `Reached Level ${leveledUpTo}!`,
              body: 'Hunter Ascension unlocked. Combat stats & max HP boosted.',
              createdAtMs: Date.now(),
              read: false,
              route: { tab: 'profile' },
            })
          );
        }
      } finally {
        if (seq === syncSeqRef.current) {
          setLoadingWorld(false);
          setInitialWorldDone(true);
        }
      }
    },
    [state.settings.botApiUrl]
  );

  // If the initial startup session check ran while offline or during a cold start,
  // re-sync quietly as soon as the device reconnects or returns to the foreground.
  useEffect(() => {
    const retryIfNeeded = () => {
      if (!pendingReconnectSyncRef.current) return;
      void syncWorld(undefined, true);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        retryIfNeeded();
      }
    };
    window.addEventListener('online', retryIfNeeded);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('online', retryIfNeeded);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [syncWorld]);

  const syncPlayerOnlyInner = useCallback(async () => {
    const url = state.settings.botApiUrl || DEFAULT_BOT_API_URL;
    const res = await syncBotPlayerOnly(url);
    if (res.quests) setQuests(res.quests);
    if (res.rankings) setRankings(res.rankings);
    if (res.playerPatch) {
      const patch = res.playerPatch;
      if (patch.inventory) {
        setRawBotInventory(patch.inventory);
      }
      let leveledUpTo: number | null = null;
      setState((prev) => {
        const nextUid = patch.uid || prev.uid || '';
        const nextLevel = typeof patch.level === 'number' ? patch.level : prev.level;
        if (
          lastSignedInUidRef.current &&
          lastSignedInUidRef.current === nextUid &&
          prevLevelRef.current !== null &&
          detectLevelUp(prevLevelRef.current, nextLevel).leveledUp
        ) {
          leveledUpTo = nextLevel;
        }
        lastSignedInUidRef.current = nextUid;
        prevLevelRef.current = nextLevel;
        const effectiveInv = patch.inventory
          ? computeEffectiveBagFromChest(patch.inventory, adventureChestRef.current)
          : prev.inventory;
        return {
          ...prev,
          ...patch,
          inventory: effectiveInv,
          signedIn: true,
          settings: {
            ...prev.settings,
            ...(patch.settings
              ? {
                  name: patch.settings.name,
                  handle: patch.settings.handle,
                  bio: patch.settings.bio,
                }
              : {}),
          },
        };
      });
      if (leveledUpTo !== null) {
        setRewardSummary({
          kind: 'levelup',
          title: `Reached Level ${leveledUpTo}!`,
          subtitle: 'Hunter Ascension Unlocked',
          rewards: [`Combat stats & max HP boosted`, `Hunter Level ${leveledUpTo} verified`],
        });
        setNotifications((prev) =>
          pushAppNotification(prev, {
            id: `level-up-${leveledUpTo}`,
            kind: 'level',
            title: `Reached Level ${leveledUpTo}!`,
            body: 'Hunter Ascension unlocked. Combat stats & max HP boosted.',
            createdAtMs: Date.now(),
            read: false,
            route: { tab: 'profile' },
          })
        );
      }
    }
  }, [state.settings.botApiUrl]);

  // Public wrapper: a refresh failure after a successful mutation must never
  // reject — callers treat it as part of the action and would otherwise show a
  // false error toast and revert state the server already accepted.
  const syncPlayerOnly = useCallback(async () => {
    try {
      await syncPlayerOnlyInner();
    } catch {
      // Quiet: the next full sync will pick the data up.
    }
  }, [syncPlayerOnlyInner]);

  useEffect(() => {
    syncWorld().catch(() => {});
  }, [syncWorld]);

  const handleNavigate = (next: AppTab) => {
    if (next === 'chat') {
      setChatTargetName(null);
    }
    const nextRoute: AppRoute = {
      tab: next,
      profileSubTab: next === 'profile' ? 'overview' : undefined,
      guildId: next === 'guilds' ? null : undefined,
      chatChannel: next === 'chat' ? 'global' : undefined,
    };
    navigateToRoute(nextRoute);
  };

  const handleBack = () => {
    const popped = popScreenRoute(screenStackRef.current);
    screenStackRef.current = popped.nextStack;
    applyRouteState(popped.targetRoute);
    syncRouteToUrl(popped.targetRoute, true);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenPlayer = (uid: string, lookupFallback?: LookupAccountResult | null) => {
    setSelectedLookupFallback(lookupFallback ?? null);
    if (uid) {
      navigateToRoute({ tab: 'player', playerUid: uid });
    } else {
      setSelectedPlayerUid(null);
      setTab('player');
    }
  };

  const handleOpenGuild = (guildId: string) => {
    navigateToRoute({ tab: 'guilds', guildId, guildTab: 'members' });
  };

  const handleOpenChat = (channel: ChatChannelTab = 'global', targetUid?: string | null, targetName?: string | null) => {
    setChatTargetName(channel === 'dm' ? targetName ?? null : null);
    navigateToRoute({
      tab: 'chat',
      chatChannel: channel,
      chatTargetUid: channel === 'dm' ? targetUid ?? null : null,
    });
  };

  const handleOpenCharacter = (characterId: string) => {
    navigateToRoute({ tab: 'season', characterId });
  };

  const handleAuthComplete = async () => {
    await syncWorld(true);
    navigateToRoute({ tab: 'profile', profileSubTab: 'overview' }, { replace: true });
  };

  const handleOpenPremium = () => {
    handleNavigate('premium');
  };

  const handleOpenStyleStudio = () => {
    navigateToRoute({ tab: 'profile', profileSubTab: 'style' });
  };

  const handleBuyItem = async (item: ShopEntry): Promise<boolean> => {
    if (!state.signedIn) {
      handleNavigate('login');
      return false;
    }
    // Snapshot only the fields the optimistic purchase touches; on failure we
    // restore those, never the whole state object (a full restore used to wipe
    // unrelated updates — chat, syncs, notifications — that landed meanwhile).
    const prevSolars = state.solars;
    const prevGems = state.gems;
    const prevInventory = state.inventory;
    setState((prev) => applyOptimisticPurchase(prev, item));
    try {
      const res = await buyBotShopItem(state.settings.botApiUrl, item.id, 1);
      await syncPlayerOnly();
      const currencyUnit = item.currency === 'gems' ? 'Gems' : 'Solars';
      showToast(res.message ?? `Purchased ${item.name}.`);
      setRewardSummary({
        kind: 'purchase',
        title: item.name,
        subtitle: `${item.rarity} ${item.type}`,
        imageUrl: item.image,
        rewards: [
          'Added to Inventory (+1)',
          `${item.price.toLocaleString('en-US')} ${currencyUnit} spent`,
        ],
        note: res.message,
        actionLabel: item.slot ? 'View Armor Set' : undefined,
        onAction: item.slot ? () => handleNavigate('profile') : undefined,
      });
      return true;
    } catch (err) {
      setState((prev) => ({
        ...prev,
        solars: prevSolars,
        gems: prevGems,
        inventory: prevInventory,
      }));
      showToast(err instanceof Error ? err.message : 'Purchase failed.');
      return false;
    }
  };

  const handleSpinBanner = async (
    characterId: string,
    count: number
  ): Promise<{ won?: boolean; message?: string; rewardLabel?: string } | void> => {
    if (!state.signedIn) {
      handleNavigate('login');
      return;
    }
    try {
      const url = state.settings.botApiUrl;
      const res = await spinBotBanner(url, characterId, count);
      await Promise.all([
        syncPlayerOnly(),
        res.won
          ? syncBotCharactersAndSeason(url).then((sRes) => {
              if (sRes.season) setSeason(sRes.season);
              if (sRes.seasonRoster) setSeasonRoster(sRes.seasonRoster);
              if (sRes.characters) setCharacters(sRes.characters);
            })
          : Promise.resolve(),
      ]);
      const message = res.message ?? (res.won ? 'Character unlocked!' : 'Spin completed!');
      showToast(message);
      if (res.won) {
        const matchedChar =
          characters.find((c) => c.id === characterId) ||
          seasonRoster.find((c) => c.id === characterId);
        setRewardSummary({
          kind: 'spin',
          title: matchedChar?.name ?? 'Character Unlocked!',
          subtitle: matchedChar
            ? `${matchedChar.rarity} · ${'★'.repeat(Math.max(1, matchedChar.stars || 1))}`
            : undefined,
          imageUrl: matchedChar?.image,
          rewards: [res.rewardLabel || 'Added to your Roster'],
          note: message,
        });
      }
      return {
        won: res.won,
        message,
        rewardLabel: res.rewardLabel,
      };
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Couldn’t spin banner. Check your connection and try again.');
    }
  };

  const handleClaimQuest = async (questId: string) => {
    if (!state.signedIn) {
      handleNavigate('login');
      return;
    }
    if (claimingQuestIds.has(questId)) return;
    const targetQuest = quests.find((q) => q.id === questId);
    const prevQuests = quests;
    setClaimingQuestIds((prev) => new Set(prev).add(questId));
    setQuests((prev) => applyOptimisticQuestClaim(prev, questId));
    try {
      const res = await claimBotQuest(state.settings.botApiUrl, questId);
      await syncPlayerOnly();
      const message = res.message ?? 'Quest reward claimed!';
      showToast(message);
      setRewardSummary({
        kind: 'quest',
        title: targetQuest?.name ?? 'Quest Claimed',
        rewards: [targetQuest?.rewardLabel || 'Reward delivered to your account'],
        note: message,
      });
    } catch (err) {
      setQuests(prevQuests);
      showToast(err instanceof Error ? err.message : 'Could not claim quest.');
    } finally {
      setClaimingQuestIds((prev) => {
        const next = new Set(prev);
        next.delete(questId);
        return next;
      });
    }
  };

  const handleEquipItem = async (stack: InventoryStack, slotOverride?: string) => {
    const itemInstanceId = stack.instanceId || stack.id;
    const targetSlot = slotOverride || stack.slot;
    if (!itemInstanceId || !targetSlot) return;

    const prevGear = state.equippedGear;
    const prevInv = state.inventory;
    const previouslyEquipped = prevGear[targetSlot] ?? null;

    // Optimistic loadout swap
    setState((prev) => {
      let removedOne = false;
      const nextInv: InventoryStack[] = [];
      for (const it of prev.inventory) {
        const matches =
          (stack.instanceId && it.instanceId === stack.instanceId) ||
          (!stack.instanceId && it.id === stack.id);
        if (!removedOne && matches) {
          removedOne = true;
          if (it.qty > 1) nextInv.push({ ...it, qty: it.qty - 1 });
        } else {
          nextInv.push(it);
        }
      }
      if (previouslyEquipped) {
        nextInv.unshift({ ...previouslyEquipped, qty: 1 });
      }
      return {
        ...prev,
        equippedGear: { ...prev.equippedGear, [targetSlot]: { ...stack, slot: targetSlot, qty: 1 } },
        inventory: nextInv,
      };
    });

    try {
      const res = await equipBotItem(state.settings.botApiUrl, itemInstanceId, targetSlot);
      await syncPlayerOnly();
      showToast(res.message ?? `Equipped ${stack.name}.`);
    } catch (err) {
      setState((prev) => ({ ...prev, equippedGear: prevGear, inventory: prevInv }));
      showToast(err instanceof Error ? err.message : 'Couldn’t equip item. Check your connection and try again.');
    }
  };

  const handleUnequipSlot = async (slot: string) => {
    const prevGear = state.equippedGear;
    const prevInv = state.inventory;
    const removedPiece = prevGear[slot] ?? null;

    if (removedPiece) {
      setState((prev) => ({
        ...prev,
        equippedGear: { ...prev.equippedGear, [slot]: null },
        inventory: [{ ...removedPiece, qty: 1 }, ...prev.inventory],
      }));
    }

    try {
      const res = await unequipBotSlot(state.settings.botApiUrl, slot);
      await syncPlayerOnly();
      showToast(res.message ?? `Unequipped ${slot}.`);
    } catch (err) {
      setState((prev) => ({ ...prev, equippedGear: prevGear, inventory: prevInv }));
      showToast(err instanceof Error ? err.message : 'Couldn’t unequip. Check your connection and try again.');
    }
  };

  const handleUseItem = async (stack: InventoryStack) => {
    if (!stack.instanceId) return;
    try {
      const res = await useBotInventoryItem(state.settings.botApiUrl, stack.instanceId);
      await syncPlayerOnly();
      showToast(res.message ?? `Used ${stack.name}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Couldn’t use item. Check your connection and try again.');
    }
  };

  const handleTransferAdventureBox = async (
    direction: 'to_chest' | 'to_bag',
    item: InventoryStack,
    qty: number
  ) => {
    const prevBag = state.inventory;
    const prevChest = adventureChestItems;
    const transfer = applyAdventureBoxTransfer(prevBag, prevChest, item, direction, qty);
    if (!transfer.ok) {
      showToast(transfer.error || 'Couldn’t move item. Check your connection and try again.');
      return;
    }
    setState((prev) => ({ ...prev, inventory: transfer.nextBag }));
    setAdventureChestItems(transfer.nextChest);
    try {
      const savedChest = await transferAdventureChestItem(
        state.settings.botApiUrl,
        direction,
        item,
        transfer.movedQty
      );
      setAdventureChestItems(savedChest);
      setState((prev) => ({
        ...prev,
        inventory: computeEffectiveBagFromChest(rawBotInventoryRef.current, savedChest),
      }));
      showToast(
        direction === 'to_chest'
          ? `Stored ${transfer.movedQty}× ${item.name} in Adventure Chest.`
          : `Moved ${transfer.movedQty}× ${item.name} back to Bag.`
      );
    } catch (err) {
      setState((prev) => ({ ...prev, inventory: prevBag }));
      setAdventureChestItems(prevChest);
      showToast(err instanceof Error ? err.message : 'Unable to sync Adventure Box.');
    }
  };

  const handleUpdateSettings = (patch: Partial<PlayerSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
    if (typeof patch.allowPrivateDms === 'boolean' && firebaseUser) {
      updateDmPrivacyInFirestore(firebaseUser, state.uid, patch.allowPrivateDms).catch(() => {});
    }
  };

  const handleSaveProfileText = async (patch: { name?: string; bio?: string }) => {
    try {
      await patchBotProfile(state.settings.botApiUrl, patch);
      await syncPlayerOnly();
      showToast('Saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Couldn’t update profile. Check your connection and try again.');
    }
  };

  const handleUpdateMedia = async (kind: 'pfp' | 'banner', value: string | null) => {
    if (value && !isSafeImageUrl(value)) {
      showToast('Invalid image URL or file.');
      return;
    }
    try {
      if (!value) {
        await deleteBotProfileImage(state.settings.botApiUrl, kind);
      } else if (value.startsWith('data:image/')) {
        await updateBotProfileImage(state.settings.botApiUrl, kind, { image: value });
      } else {
        await updateBotProfileImage(state.settings.botApiUrl, kind, { url: value });
      }
      await syncPlayerOnly();
      showToast(kind === 'pfp' ? 'Profile picture updated.' : 'Profile banner updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed to update ${kind}.`);
    }
  };

  const handleSaveCosmetics = async (next: PlayerCosmetics) => {
    try {
      const saved = await saveMyPlayerStyle(state.settings.botApiUrl, next);
      setPlayerStyles((prev) => ({ ...prev, [saved.uid]: saved.style }));
      if (firebaseUser) {
        syncStyleToFirestore(firebaseUser.uid, saved.style).catch(() => {});
      }
      setPreviewProfileTheme(null);
      showToast('Saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Couldn’t save style. Check your connection and try again.');
    }
  };

  const handleResetCosmetics = async () => {
    try {
      const res = await resetMyPlayerStyle(state.settings.botApiUrl);
      const targetUid = res.uid || state.uid;
      if (targetUid) {
        setPlayerStyles((prev) => ({ ...prev, [targetUid]: DEFAULT_PLAYER_COSMETICS }));
      }
      if (firebaseUser) {
        deleteStyleFromFirestore(firebaseUser.uid).catch(() => {});
      }
      setPreviewProfileTheme(null);
      showToast('Profile style reset to default Gold.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Couldn’t reset style. Check your connection and try again.');
    }
  };

  const handleLogout = async () => {
    pendingReconnectSyncRef.current = false;
    try {
      localStorage.removeItem(CACHED_PROFILE_STORAGE_KEY);
    } catch {
      // ignore storage failure
    }
    clearWorldSnapshot();
    await logoutBotSession(state.settings.botApiUrl).catch(() => {});
    invalidateBotWorldCache();
    setQuests([]);
    setRankings(undefined);
    setPreviewProfileTheme(null);
    await syncWorld(false);
    setTab('home');
    syncRouteToUrl({ tab: 'home' });
    showToast('Signed out.');
  };

  const activeScreenKey = getScreenKey({
    tab,
    playerUid: selectedPlayerUid,
    guildId: selectedGuildId,
  });

  const showMobileFloatingTop =
    tab !== 'chat' &&
    tab !== 'profile' &&
    tab !== 'player' &&
    !(tab === 'guilds' && Boolean(selectedGuildId));

  const hideMobileBottomNav = shouldHideMobileBottomNav({
    tab,
    chatChannel,
    inActiveDmThread,
    keyboardOpen,
  });

  return (
    <div
      className={`${
        tab === 'chat'
          ? 'fixed inset-x-0 top-[var(--app-vtop,0px)] h-[var(--app-vh,100dvh)] md:relative md:top-0 md:h-[100dvh] overflow-hidden'
          : 'min-h-screen relative'
      } flex flex-col transition-colors duration-300 app-ambient-canvas`}
    >
      {/* Desktop / Tablet Top Bar — Theme-Synced */}
      <header className="hidden md:block sticky top-0 z-40 border-b border-[color-mix(in_srgb,var(--gold2)_18%,var(--border-soft))] bg-[var(--bg)]/88 backdrop-blur-xl shadow-[0_1px_0_rgba(255,255,255,0.03),0_10px_30px_rgba(0,0,0,0.55)]">
          <div className="flex max-w-6xl mx-auto px-4 sm:px-6 h-14 items-center justify-between gap-4">
            {/* Left Zone: Brand + Contextual Back on detail routes */}
            <div className="flex items-center gap-3 min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                aria-label="Astral Fantasy Home"
                className="flex items-center gap-3 cursor-pointer group shrink-0 whitespace-nowrap"
              >
                <AstralBrandMark className="w-8 h-8 shrink-0" />
                <span className="font-display text-base font-black tracking-tight text-[var(--ink)] group-hover:text-[var(--gold-ink)] transition-colors">
                  Astral Fantasy
                </span>
              </button>

              {(tab === 'player' || tab === 'premium' || tab === 'login' || (tab === 'guilds' && selectedGuildId)) && (
                <button
                  type="button"
                  onClick={() => {
                    if (tab === 'guilds' && selectedGuildId) {
                      const popped = popScreenRoute(screenStackRef.current);
                      if (popped.hadPrevious && popped.targetRoute.tab === 'guilds' && !popped.targetRoute.guildId) {
                        handleBack();
                      } else {
                        navigateToRoute({ tab: 'guilds', guildId: null });
                      }
                      return;
                    }
                    handleBack();
                  }}
                  className="inline-flex items-center gap-1 pl-3 pr-3 py-1 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-semibold text-[var(--ink)] cursor-pointer whitespace-nowrap transition-colors"
                >
                  <GoldIcon name="back" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
                  <span>Back</span>
                </button>
              )}
            </div>

            {/* Center Zone: Standard Single-Line Navigation Links */}
            <nav aria-label="Primary desktop navigation" className="flex items-center gap-1 min-w-0">
              {DESKTOP_NAV_ITEMS.map((item) => {
                const active = tab === item.id;
                const showBadge = item.id === 'chat' && unreadChatCount > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => (item.id === 'chat' ? handleOpenChat('global') : handleNavigate(item.id))}
                    aria-current={active ? 'page' : undefined}
                    className={`relative px-3 py-2 rounded-lg text-[length:var(--fs-sm)] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-2 ${
                      active
                        ? 'text-[var(--gold-ink)] bg-[var(--surface)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {showBadge && (
                      <span className="px-2 py-0.2 rounded-full bg-[var(--gold2)] text-[var(--gold-text)] text-[length:var(--fs-2xs)] font-extrabold tabular-nums">
                        {unreadChatCount > 9 ? '9+' : unreadChatCount}
                      </span>
                    )}
                    {active && (
                      <span
                        className="atsu-indicator absolute inset-x-2.5 -bottom-[11px] h-[2px] rounded-full"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right Zone: Search + Account */}
            <div className="flex items-center gap-3 shrink-0">
              {state.signedIn && (
                <button
                  type="button"
                  onClick={() => handleNavigate('shop')}
                  title="Solars & Gems"
                  className="hidden xl:inline-flex items-center gap-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] tabular-nums whitespace-nowrap cursor-pointer px-2 py-1 rounded-lg hover:bg-[var(--surface)] transition-colors"
                >
                  <span className="text-[var(--gold-ink)]">{state.gems.toLocaleString('en-US')} Gems</span>
                  <span className="opacity-35" aria-hidden="true">·</span>
                  <span>{state.solars.toLocaleString('en-US')} Solars</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                aria-label={
                  unreadNotifCount > 0 ? `Notifications (${unreadNotifCount} unread)` : 'Notifications'
                }
                title="Notifications"
                className="relative w-8 h-8 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] inline-flex items-center justify-center text-[var(--ink)] cursor-pointer transition-colors shrink-0"
              >
                <GoldIcon name="bell" className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full gold-fill text-[length:var(--fs-2xs)] font-extrabold flex items-center justify-center tabular-nums">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
              </button>

              <PWAInstallButton />

              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Quick search across realm"
                title="Quick Search (/)"
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-semibold text-[var(--ink)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <GoldIcon name="search" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
                <span>Search</span>
              </button>

              {state.signedIn ? (
                <button
                  type="button"
                  onClick={() => handleNavigate('profile')}
                  aria-label={`Open profile for ${state.settings.name}`}
                  aria-current={tab === 'profile' ? 'page' : undefined}
                  className={`flex items-center gap-2 pl-2 pr-3 py-1 rounded-lg border cursor-pointer shrink-0 transition-colors ${
                    tab === 'profile'
                      ? 'bg-[var(--surface)] border-[color-mix(in_srgb,var(--gold2)_45%,transparent)]'
                      : 'bg-[var(--card)] hover:bg-[var(--card-hover)] border-[var(--border-soft)]'
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-full p-[1.5px] shrink-0"
                    style={{ background: 'var(--gold-grad)' }}
                  >
                    <span className="w-full h-full rounded-full flex items-center justify-center text-[length:var(--fs-2xs)] font-extrabold text-[var(--gold-ink)] overflow-hidden bg-[var(--panel2)]">
                      <PlayerAvatarImg src={state.pfpUrl} name={state.settings.name || 'A'} />
                    </span>
                  </span>
                  <span className="text-left leading-tight min-w-0">
                    <span className="block text-xs font-bold text-[var(--ink)] max-w-[110px] truncate">
                      {state.settings.name}
                    </span>
                    <span className="block text-[length:var(--fs-2xs)] font-semibold text-[var(--gold-ink)] tabular-nums">
                      Lv {state.level}
                    </span>
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleNavigate('login')}
                  className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  Sign in
                </button>
              )}
            </div>
          </div>
        </header>

      {/* Mobile Corner Controls — Scroll naturally with the hero (not pinned over content) */}
      {showMobileFloatingTop && (
        <div className="md:hidden absolute top-0 inset-x-0 z-30 pointer-events-none px-3 pt-3 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center">
            {tab === 'home' ? (
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                aria-label="Astral Fantasy Home"
                className="inline-flex items-center gap-2 cursor-pointer drop-shadow-[0_4px_12px_rgba(0,0,0,0.7)]"
              >
                <AstralBrandMark className="w-9 h-9" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Back"
                className="inline-flex items-center gap-1 pl-3 pr-4 py-2 rounded-full bg-[var(--panel)]/75 hover:bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--border-soft)] text-xs font-bold text-[var(--ink)] shadow-[0_6px_18px_rgba(0,0,0,0.45)] cursor-pointer"
              >
                <GoldIcon name="back" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
                <span>Back</span>
              </button>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label={
                unreadNotifCount > 0 ? `Notifications (${unreadNotifCount} unread)` : 'Notifications'
              }
              title="Notifications"
              className="relative w-9 h-9 rounded-full bg-[var(--panel)]/75 hover:bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--border-soft)] inline-flex items-center justify-center text-[var(--ink)] shadow-[0_6px_18px_rgba(0,0,0,0.45)] cursor-pointer"
            >
              <GoldIcon name="bell" className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full gold-fill text-[length:var(--fs-2xs)] font-extrabold flex items-center justify-center tabular-nums">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Quick search across realm"
              className="w-9 h-9 rounded-full bg-[var(--panel)]/75 hover:bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--border-soft)] inline-flex items-center justify-center text-[var(--gold-ink)] shadow-[0_6px_18px_rgba(0,0,0,0.45)] cursor-pointer"
            >
              <GoldIcon name="search" className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main
        key={activeScreenKey}
        className={`flex-1 w-full ${
          tab === 'chat'
            ? 'flex flex-col min-h-0 chat-shell-enter'
            : tab === 'home'
              ? state.settings.floatingNavBar
                ? 'app-screen-enter'
                : 'app-screen-enter pb-[calc(64px+env(safe-area-inset-bottom,0px))] md:pb-0'
              : 'app-screen-enter pb-20 md:pb-6'
        }`}
      >
        <Suspense
          fallback={
            <div className="flex-1 min-h-[240px] flex items-center justify-center">
              <div
                className="w-6 h-6 rounded-full border-2 border-[var(--gold2)]/25 border-t-[var(--gold2)] animate-spin"
                role="status"
                aria-label="Loading view"
              />
            </div>
          }
        >
        {tab === 'login' && (
          <LoginView
            botApiUrl={state.settings.botApiUrl}
            meta={meta}
            initialNeedsRegistration={state.needsRegistration}
            onAuthComplete={handleAuthComplete}
            onCancel={handleBack}
            onOpenSettings={() => {
              setProfileSubTab('settings');
              navigateToRoute({ tab: 'profile', profileSubTab: 'settings' });
            }}
            onToast={showToast}
          />
        )}
        {tab === 'home' && (
          <HomeView
            state={state}
            season={season}
            seasonRoster={seasonRoster}
            shopItems={shopItems}
            guilds={guilds}
            leaderboard={leaderboard}
            premiumPlans={premiumPlans}
            quests={quests}
            claimingQuestIds={claimingQuestIds}
            playerStyles={playerStyles}
            onClaimQuest={handleClaimQuest}
            onNavigate={handleNavigate}
            onOpenPlayer={(uid) => handleOpenPlayer(uid)}
            onOpenPremium={handleOpenPremium}
            onOpenLogin={() => handleNavigate('login')}
            worldReady={initialWorldDone}
            onRetryWorld={() => void syncWorld(undefined, true)}
          />
        )}
        {tab === 'shop' && (
          <ShopView
            state={state}
            items={shopItems}
            loading={loadingWorld && shopItems.length === 0}
            initialItemId={initialShopItemId}
            onSelectItemChange={(itemId) => {
              setInitialShopItemId(itemId);
              updateInScreenRoute({ tab: 'shop', shopItemId: itemId });
            }}
            onRefresh={() => syncWorld(undefined, true)}
            onBuyItem={handleBuyItem}
            onRequireLogin={() => handleNavigate('login')}
            onOpenPremium={handleOpenPremium}
            onBack={handleBack}
          />
        )}
        {tab === 'season' && (
          <SeasonView
            state={state}
            season={season}
            seasonRoster={seasonRoster}
            characters={characters}
            initialCharacterId={initialCharacterId}
            onClearInitialCharacter={() => setInitialCharacterId(null)}
            onSelectCharacterChange={(charId) => {
              setInitialCharacterId(charId);
              updateInScreenRoute({ tab: 'season', characterId: charId });
            }}
            onSpinBanner={handleSpinBanner}
            onRequireLogin={() => handleNavigate('login')}
            onOpenPlayer={(uid) => handleOpenPlayer(uid)}
            onBack={handleBack}
          />
        )}
        {tab === 'guilds' && (
          <GuildsView
            state={state}
            initialGuilds={guilds}
            initialGuildId={selectedGuildId}
            initialGuildTab={selectedGuildTab}
            playerStyles={playerStyles}
            onSelectGuildChange={(gid, gTab) => {
              if (!gid) {
                const popped = popScreenRoute(screenStackRef.current);
                if (popped.hadPrevious && popped.targetRoute.tab === 'guilds' && !popped.targetRoute.guildId) {
                  handleBack();
                  return;
                }
                navigateToRoute({ tab: 'guilds', guildId: null });
                return;
              }
              navigateToRoute({ tab: 'guilds', guildId: gid, guildTab: gTab ?? 'members' });
            }}
            onSelectGuildTabChange={(gTab) => {
              setSelectedGuildTab(gTab);
              if (selectedGuildId) {
                updateInScreenRoute({ tab: 'guilds', guildId: selectedGuildId, guildTab: gTab });
              }
            }}
            onRequireLogin={() => handleNavigate('login')}
            onOpenPlayer={(uid) => handleOpenPlayer(uid)}
            onToast={showToast}
            onBack={handleBack}
          />
        )}
        {tab === 'pokemon' && pokemonGameOpen && (
          <PokemonGameShell
            trainerName={state.settings.name || 'Trainer'}
            level={state.level}
            dexCaught={countCaughtDex}
            dexSeen={seenDexCount}
            autosaveSignal={gameAutosaveSignal}
            startInStory={pokemonStoryRequested}
            caughtMons={caughtMons}
            onToast={showToast}
            onExit={() => {
              setPokemonGameOpen(false);
              setPokemonStoryRequested(false);
            }}
            onOpenTab={(nextTab) => {
              setPokemonGameOpen(false);
              setPokemonStoryRequested(false);
              handleNavigate(nextTab);
            }}
          />
        )}
        {tab === 'pokemon' && !pokemonGameOpen && pokemonBattleOpen && (
          <PokemonBattleScreen
            baseUrl={state.settings.botApiUrl}
            onExit={() => {
              setPokemonBattleOpen(false);
              setGameAutosaveSignal((n) => n + 1);
            }}
            onToast={showToast}
            onNotify={(title, body) =>
              setNotifications((prev) =>
                pushAppNotification(prev, {
                  id: `pokemon-${Date.now()}`,
                  kind: 'system',
                  title,
                  body,
                  createdAtMs: Date.now(),
                  read: false,
                  route: { tab: 'pokemon' },
                })
              )
            }
          />
        )}
        {tab === 'pokemon' && !pokemonGameOpen && !pokemonBattleOpen && (
          <PokemonView
            state={state}
            regions={pokemonRegions}
            starters={pokemonStarters}
            initialDexId={initialPokemonDexId}
            onSelectDexChange={(dexId) => {
              setInitialPokemonDexId(dexId);
              updateInScreenRoute({ tab: 'pokemon', pokemonDexId: dexId });
            }}
            onRequireLogin={() => handleNavigate('login')}
            onStartBattle={() => setPokemonBattleOpen(true)}
            onOpenGame={() => setPokemonGameOpen(true)}
            onOpenStory={() => {
              setPokemonStoryRequested(true);
              setPokemonGameOpen(true);
            }}
            onBack={handleBack}
          />
        )}
        {tab === 'ranks' && (
          <LeaderboardView
            state={state}
            initialRows={leaderboard}
            boards={meta?.boards}
            playerStyles={playerStyles}
            onBack={handleBack}
            onOpenPlayer={handleOpenPlayer}
          />
        )}
        {tab === 'player' && (
          <PlayerProfileView
            botApiUrl={state.settings.botApiUrl}
            playerUid={selectedPlayerUid}
            myFirebaseUid={firebaseUser?.uid ?? null}
            blockedUsers={blockedUsers}
            lookupFallback={selectedLookupFallback}
            playerStyles={playerStyles}
            onBack={handleBack}
            onOpenCharacter={handleOpenCharacter}
            onMessagePlayer={(uid, name) => handleOpenChat('dm', uid, name)}
            onToast={showToast}
          />
        )}
        {tab === 'chat' && (
          <ChatView
            state={state}
            firebaseUser={firebaseUser}
            autoConnectingCloud={firebaseAutoConnecting}
            cloudConnectError={firebaseAutoConnectError}
            guilds={guilds}
            leaderboard={leaderboard}
            playerStyles={playerStyles}
            blockedUsers={blockedUsers}
            initialChannel={chatChannel}
            initialDmTargetUid={chatTargetUid}
            initialDmTargetName={chatTargetName}
            floatingNavBar={state.settings.floatingNavBar}
            hideBottomNav={hideMobileBottomNav}
            onActiveDmChange={setInActiveDmThread}
            onActiveThreadChange={setActiveChatThread}
            unreadByThread={unreadChatByThread}
            onDmActivity={noteDmActivity}
            onChannelUrlChange={(channel, targetUid) => {
              setChatChannel(channel);
              if (channel === 'dm' && targetUid !== undefined) {
                setChatTargetUid(targetUid);
              }
              updateInScreenRoute({
                tab: 'chat',
                chatChannel: channel,
                chatTargetUid: channel === 'dm' ? targetUid : null,
              });
            }}
            onRequireLogin={() => handleNavigate('login')}
            onOpenPlayer={(uid) => handleOpenPlayer(uid)}
            onOpenGuilds={() => handleNavigate('guilds')}
            onBack={handleBack}
            onToast={showToast}
          />
        )}
        {tab === 'premium' && (
          <PremiumView
            state={state}
            plans={premiumPlans}
            gemPackages={gemPackages}
            onBack={handleBack}
            onOpenLogin={() => handleNavigate('login')}
            onOpenStyleStudio={handleOpenStyleStudio}
            onPreviewThemeChange={setPreviewProfileTheme}
            onToast={showToast}
          />
        )}
        {tab === 'profile' && (
          <ProfileView
            state={state}
            meta={meta}
            rankings={rankings}
            shopItems={shopItems}
            chestItems={adventureChestItems}
            playerStyles={playerStyles}
            firebaseUser={firebaseUser}
            blockedUsers={blockedUsers}
            subTab={profileSubTab}
            onChangeSubTab={(nextSub) => {
              setProfileSubTab(nextSub);
              if (nextSub !== 'style') setPreviewProfileTheme(null);
              updateInScreenRoute({ tab: 'profile', profileSubTab: nextSub });
            }}
            onPreviewThemeChange={setPreviewProfileTheme}
            onSyncBot={() => syncWorld(undefined, true)}
            onUpdateSettings={handleUpdateSettings}
            onSaveProfileText={handleSaveProfileText}
            onUpdateMedia={handleUpdateMedia}
            onSaveCosmetics={handleSaveCosmetics}
            onResetCosmetics={handleResetCosmetics}
            onOpenPremium={handleOpenPremium}
            onOpenLogin={() => handleNavigate('login')}
            onOpenShop={() => handleNavigate('shop')}
            onEquipItem={handleEquipItem}
            onUnequipSlot={handleUnequipSlot}
            onUseItem={handleUseItem}
            onTransferAdventureBox={handleTransferAdventureBox}
            onLogout={handleLogout}
            onBack={handleBack}
            onToast={showToast}
          />
        )}
        </Suspense>
      </main>

      {/* Mobile Bottom Navigation (< md) — Hidden inside active DMs and whenever the soft keyboard is open */}
      {!hideMobileBottomNav && (
        <nav
          aria-label="Primary mobile navigation"
          aria-hidden={(state.settings.floatingNavBar && floatingNavHidden && tab !== 'chat') || undefined}
          className={
            state.settings.floatingNavBar
              ? `md:hidden fixed left-1/2 -translate-x-1/2 bottom-[calc(12px+env(safe-area-inset-bottom,0px))] w-[min(410px,calc(100%-24px))] z-40 rounded-full p-2 flex items-center gap-1 bg-[var(--panel)]/96 backdrop-blur-xl border border-[color-mix(in_srgb,var(--gold2)_30%,transparent)] shadow-[0_18px_44px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.05)] transition-transform duration-200 ease-out ${
                  floatingNavHidden && tab !== 'chat'
                    ? 'translate-y-24 opacity-0 pointer-events-none'
                    : 'translate-y-0 opacity-100'
                }`
              : 'md:hidden fixed bottom-0 inset-x-0 z-40 px-3 pt-2 pb-[calc(8px+env(safe-area-inset-bottom,0px))] flex items-center gap-1 bg-[var(--panel)]/96 backdrop-blur-xl border-t border-[var(--border-soft)] shadow-[0_-8px_28px_rgba(0,0,0,0.45)]'
          }
        >
          {MOBILE_NAV_ITEMS.map((item) => {
            const active =
              item.id === 'profile'
                ? tab === 'profile' || tab === 'login'
                : tab === item.id;
            const label = item.id === 'profile' ? getAccountNavLabel(state.signedIn) : item.label;
            const showBadge = item.id === 'chat' && unreadChatCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => (item.id === 'chat' ? handleOpenChat('global') : handleNavigate(item.id))}
                aria-current={active ? 'page' : undefined}
                aria-label={label}
                style={active ? { background: 'var(--gold-grad)' } : undefined}
                className={`relative h-10 rounded-full flex items-center justify-center cursor-pointer transition-all duration-200 ${
                  active
                    ? 'flex-[2.3] px-3 gap-2 text-[var(--gold-text)] font-extrabold shadow-none'
                    : 'flex-1 text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <span className="relative inline-flex items-center justify-center shrink-0">
                  <GoldIcon name={item.icon} className="w-[18px] h-[18px]" />
                  {showBadge && !active && (
                    <span className="absolute -top-1.5 -right-2 min-w-[14px] h-3.5 px-1 rounded-full bg-[var(--gold2)] text-[var(--gold-text)] text-[length:var(--fs-2xs)] font-extrabold flex items-center justify-center tabular-nums">
                      {unreadChatCount > 9 ? '9+' : unreadChatCount}
                    </span>
                  )}
                </span>
                {active && (
                  <span className="text-[length:var(--fs-2xs)] font-extrabold tracking-tight leading-none truncate">
                    {label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}

      {/* Notifications Center Modal (lazy-loaded on open) */}
      {notificationsOpen && (
        <Suspense fallback={null}>
          <NotificationCenterModal
            open={notificationsOpen}
            notifications={notifications}
            browserNotificationsEnabled={state.settings.browserNotifications}
            onClose={() => setNotificationsOpen(false)}
            onSelectNotification={(notif) => {
              setNotifications((prev) => markNotificationRead(prev, notif.id));
              setNotificationsOpen(false);
              if (notif.route) {
                navigateToRoute(notif.route);
              }
            }}
            onMarkAllRead={() => setNotifications((prev) => markAllNotificationsRead(prev))}
            onClearAll={() => setNotifications([])}
            onEnableBrowserNotifications={() => {
              handleUpdateSettings({ browserNotifications: true });
              void requestSystemNotificationPermission().then((perm) => {
                if (perm === 'granted') showToast('System alerts enabled.');
              });
            }}
            onOpenNotificationSettings={() =>
              navigateToRoute({ tab: 'profile', profileSubTab: 'settings' })
            }
            onOpenRanks={() => handleNavigate('ranks')}
          />
        </Suspense>
      )}

      {/* Quick Realm Search Modal (lazy-loaded on open) */}
      {searchOpen && (
        <Suspense fallback={null}>
          <GlobalSearchModal
            open={searchOpen}
            botApiUrl={state.settings.botApiUrl}
            leaderboard={leaderboard}
            guilds={guilds}
            shopItems={shopItems}
            characters={characters}
            onClose={() => setSearchOpen(false)}
            onOpenPlayer={handleOpenPlayer}
            onOpenGuild={handleOpenGuild}
            onOpenShopItem={(itemId) => {
              navigateToRoute({ tab: 'shop', shopItemId: itemId });
            }}
            onOpenCharacter={handleOpenCharacter}
            onOpenPokemon={(dexId) => {
              navigateToRoute({ tab: 'pokemon', pokemonDexId: dexId });
            }}
            onOpenChat={() => handleOpenChat('global')}
            onOpenRanks={() => handleNavigate('ranks')}
          />
        </Suspense>
      )}

      {/* Reward Summary Celebration Overlay (lazy-loaded when triggered) */}
      {rewardSummary && (
        <Suspense fallback={null}>
          <RewardSummaryModal reward={rewardSummary} onClose={() => setRewardSummary(null)} />
        </Suspense>
      )}

      <Toast toast={toast} raised={keyboardOpen} onDismiss={dismissToast} />

      {/* Offline Connectivity Banner */}
      <OfflineIndicator />

      {/* Initial Launch Splash Screen — Blinking SVG Cat & Preload Progress */}
      {launchMounted && (
        <LaunchLoader
          fadingOut={launchFading}
          progress={bootProgress}
          statusLabel={bootStatus}
        />
      )}
    </div>
  );
}
