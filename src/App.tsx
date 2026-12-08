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
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import type { ProfileSubTab } from './components/ProfileView';
import type { RewardSummaryPayload } from './components/RewardSummaryModal';

const loadChatView = () => import('./components/ChatView').then((m) => ({ default: m.ChatView }));
const loadGuildsView = () => import('./components/GuildsView').then((m) => ({ default: m.GuildsView }));
const loadLeaderboardView = () => import('./components/LeaderboardView').then((m) => ({ default: m.LeaderboardView }));
const loadLoginView = () => import('./components/LoginView').then((m) => ({ default: m.LoginView }));
const loadPlayerProfileView = () => import('./components/PlayerProfileView').then((m) => ({ default: m.PlayerProfileView }));
const loadPokemonView = () => import('./components/PokemonView').then((m) => ({ default: m.PokemonView }));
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
const PremiumView = lazy(loadPremiumView);
const ProfileView = lazy(loadProfileView);
const SeasonView = lazy(loadSeasonView);
const ShopView = lazy(loadShopView);
const GlobalSearchModal = lazy(loadGlobalSearchModal);
const NotificationCenterModal = lazy(loadNotificationCenterModal);
const RewardSummaryModal = lazy(loadRewardSummaryModal);
import {
  CORE_LOCAL_ARTWORK_URLS,
  collectBootPreloadImageUrls,
  computeBootProgressPercent,
  preloadImageAndDecode,
} from './engine/bootPreload';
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
  countUnreadNotifications,
  loadNotificationsFromStorage,
  markAllNotificationsRead,
  markNotificationRead,
  pushAppNotification,
  syncQuestReadyNotifications,
  type AppNotification,
} from './engine/notifications';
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
  playSoftNotificationChime,
  registerNotificationServiceWorker,
  requestSystemNotificationPermission,
} from './services/notificationService';

const PREFS_KEY = 'astral_fantasy_prefs_v1';
const NOTIFICATIONS_KEY = 'astral_fantasy_notifications_v1';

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
  id: 'home' | 'shop' | 'season' | 'guilds' | 'chat' | 'profile';
  label: string;
  icon: GoldIconName;
}[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'shop', label: 'Shop', icon: 'cart' },
  { id: 'season', label: 'Season', icon: 'sparkle' },
  { id: 'guilds', label: 'Guilds', icon: 'castle' },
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
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [loadingWorld, setLoadingWorld] = useState(true);
  const [initialWorldDone, setInitialWorldDone] = useState(false);
  const [bootFontsReady, setBootFontsReady] = useState(false);
  const [bootChunksReady, setBootChunksReady] = useState(false);
  const [bootImagesReady, setBootImagesReady] = useState(false);
  const [bootImageCounts, setBootImageCounts] = useState<{ loaded: number; total: number }>({
    loaded: 0,
    total: 0,
  });
  const bootImagePreloadStartedRef = useRef(false);
  const [minBootElapsed, setMinBootElapsed] = useState(false);
  const [launchFading, setLaunchFading] = useState(false);
  const [launchMounted, setLaunchMounted] = useState(true);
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

  const [meta, setMeta] = useState<BotMetaInfo | undefined>(undefined);
  const [season, setSeason] = useState<SeasonEntry | undefined>(undefined);
  const [seasonRoster, setSeasonRoster] = useState<CharacterEntry[]>([]);
  const [characters, setCharacters] = useState<CharacterEntry[]>([]);
  const [shopItems, setShopItems] = useState<ShopEntry[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [premiumPlans, setPremiumPlans] = useState<PremiumPlan[]>([]);
  const [gemPackages, setGemPackages] = useState<GemPackage[]>([]);
  const [pokemonRegions, setPokemonRegions] = useState<PokemonRegion[]>([]);
  const [pokemonStarters, setPokemonStarters] = useState<PokemonStarter[]>([]);
  const [guilds, setGuilds] = useState<GuildSummary[]>([]);
  const [quests, setQuests] = useState<QuestProgressItem[]>([]);
  const [playerStyles, setPlayerStyles] = useState<Record<string, PlayerCosmetics>>({});
  const [rankings, setRankings] = useState<Record<string, { position: number; of: number }> | undefined>(
    undefined
  );
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserEntry[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [rawBotInventory, setRawBotInventory] = useState<InventoryStack[]>([]);
  const [adventureChestItems, setAdventureChestItems] = useState<InventoryStack[]>([]);
  const stateRef = useRef(state);
  const tabRef = useRef(tab);
  const playerStylesRef = useRef(playerStyles);
  const blockedUsersRef = useRef(blockedUsers);
  const adventureChestRef = useRef(adventureChestItems);
  const rawBotInventoryRef = useRef(rawBotInventory);
  const dmTimestampsRef = useRef<Map<string, number> | null>(null);
  const lastGlobalMsgMsRef = useRef<number>(Date.now());
  const lastGuildMsgTsRef = useRef<number | null>(null);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  useEffect(() => {
    tabRef.current = tab;
    if (tab === 'chat') setUnreadChatCount(0);
  }, [tab]);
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
    if (state.settings.displayTheme === 'auto') {
      const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
      root.setAttribute('data-theme', prefersLight ? 'light' : 'dark');
    } else {
      root.setAttribute('data-theme', state.settings.displayTheme);
    }
  }, [state.settings.displayTheme, state.settings.reduceMotion, activeAppTheme]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 2800);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    let active = true;
    const minTimer = window.setTimeout(() => {
      if (active) setMinBootElapsed(true);
    }, 320);

    // Hard safety cap so slow or offline phones never stay stuck on the splash screen
    const maxTimer = window.setTimeout(() => {
      if (!active) return;
      setMinBootElapsed(true);
      setBootFontsReady(true);
      setBootChunksReady(true);
      setBootImagesReady(true);
      setLaunchFading(true);
    }, 9000);

    // Warm typography
    const fontsReadyPromise =
      typeof document !== 'undefined' && document.fonts?.ready
        ? document.fonts.ready.catch(() => undefined)
        : Promise.resolve();
    const fontTimeout = window.setTimeout(() => {
      if (active) setBootFontsReady(true);
    }, 1800);
    void fontsReadyPromise.then(() => {
      window.clearTimeout(fontTimeout);
      if (active) setBootFontsReady(true);
    });

    // Immediately warm core local hero art while world API loads
    for (const heroUrl of CORE_LOCAL_ARTWORK_URLS) {
      void preloadImageAndDecode(heroUrl, 3200);
    }

    // Pre-warm all core lazy tab chunks so switching views never flashes blank screens
    const chunkTimeout = window.setTimeout(() => {
      if (active) setBootChunksReady(true);
    }, 3500);
    void Promise.allSettled([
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
    ]).then(() => {
      window.clearTimeout(chunkTimeout);
      if (active) setBootChunksReady(true);
      // Warm modal chunks quietly afterwards
      void Promise.allSettled([
        loadGlobalSearchModal(),
        loadNotificationCenterModal(),
        loadRewardSummaryModal(),
      ]);
    });

    return () => {
      active = false;
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
      window.clearTimeout(fontTimeout);
      window.clearTimeout(chunkTimeout);
    };
  }, []);

  // Once the first world payload settles, preload & decode priority artwork behind LaunchLoader
  useEffect(() => {
    if (!initialWorldDone || bootImagePreloadStartedRef.current) return;
    bootImagePreloadStartedRef.current = true;
    let active = true;

    const urls = collectBootPreloadImageUrls({
      playerAvatarUrl: stateRef.current.pfpUrl,
      playerBannerUrl: stateRef.current.bannerUrl,
      seasonRosterUrls: seasonRoster.map((c) => c.image),
      characterUrls: characters.map((c) => c.image),
      shopItemUrls: shopItems.map((i) => i.image),
      guildUrls: guilds.flatMap((g) => [g.images?.banner, g.images?.pfp, g.image]),
      leaderboardAvatarUrls: leaderboard.map((l) => l.avatarUrl),
      maxImages: 36,
    });

    if (urls.length === 0) {
      setBootImagesReady(true);
      return;
    }

    setBootImageCounts({ loaded: 0, total: urls.length });
    const safetyTimer = window.setTimeout(() => {
      if (active) setBootImagesReady(true);
    }, 5200);

    let cursor = 0;
    let completed = 0;
    const concurrency = Math.min(6, urls.length);

    const runWorker = async () => {
      while (active && cursor < urls.length) {
        const nextUrl = urls[cursor++];
        await preloadImageAndDecode(nextUrl, 3200);
        if (!active) return;
        completed += 1;
        setBootImageCounts({ loaded: completed, total: urls.length });
      }
    };

    void Promise.all(Array.from({ length: concurrency }, () => runWorker())).then(() => {
      window.clearTimeout(safetyTimer);
      if (active) setBootImagesReady(true);
    });

    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
    };
  }, [characters, guilds, initialWorldDone, leaderboard, seasonRoster, shopItems]);

  useEffect(() => {
    if (!launchMounted || launchFading) return;
    if (
      minBootElapsed &&
      initialWorldDone &&
      bootFontsReady &&
      bootChunksReady &&
      bootImagesReady
    ) {
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setLaunchFading(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
  }, [
    bootChunksReady,
    bootFontsReady,
    bootImagesReady,
    initialWorldDone,
    launchFading,
    launchMounted,
    minBootElapsed,
  ]);

  useEffect(() => {
    if (!launchFading || !launchMounted) return;
    const unmountTimer = window.setTimeout(() => setLaunchMounted(false), 230);
    return () => window.clearTimeout(unmountTimer);
  }, [launchFading, launchMounted]);

  const bootProgress = launchFading
    ? 100
    : computeBootProgressPercent({
        worldReady: initialWorldDone,
        fontsReady: bootFontsReady,
        chunksReady: bootChunksReady,
        loadedImages: bootImageCounts.loaded,
        totalImages: bootImageCounts.total,
      });

  const bootStatus = launchFading || bootProgress >= 100
    ? 'Ready'
    : !initialWorldDone
      ? 'Connecting to realm…'
      : !bootChunksReady || !bootFontsReady
        ? 'Preparing screens…'
        : bootImageCounts.total > 0 && bootImageCounts.loaded < bootImageCounts.total
          ? 'Loading artwork…'
          : 'Finalizing display…';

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

  const showToast = (msg: string) => setToastMsg(msg);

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
        if (!settingsNow.notifyDms) return;

        for (const r of rooms) {
          const oldTs = prevMap.get(r.id);
          if (oldTs !== undefined && r.updatedAtMs <= oldTs) continue;
          if (oldTs === undefined && Date.now() - r.updatedAtMs > 15_000) continue;

          const otherUid =
            r.memberAUid === firebaseUser.uid ? r.memberBUid : r.memberAUid;
          const isBlocked = blockedUsersRef.current.some(
            (b) => b.uid === otherUid || (r.otherAstralUid && b.astralUid === r.otherAstralUid)
          );
          if (isBlocked) continue;

          const viewingChat = tabRef.current === 'chat' && !document.hidden;
          if (!viewingChat) {
            setUnreadChatCount((c) => c + 1);
            setNotifications((prev) =>
              pushAppNotification(prev, {
                id: `dm-${r.id}-${r.updatedAtMs}`,
                kind: 'dm',
                title: `New DM · ${r.title}`,
                body: 'Tap to open direct conversation and reply.',
                createdAtMs: r.updatedAtMs || Date.now(),
                read: false,
                avatarUrl: r.otherAvatar,
                route: {
                  tab: 'chat',
                  chatChannel: 'dm',
                  chatTargetUid: r.otherAstralUid || otherUid,
                },
              })
            );
            if (settingsNow.notificationSound && settingsNow.sfx) {
              playSoftNotificationChime(settingsNow.volume);
            }
            if (settingsNow.browserNotifications) {
              void dispatchSystemNotification({
                title: `New DM · ${r.title}`,
                body: 'Open Astral Chats to read and reply.',
                tag: `dm-${r.id}`,
                url: '/chat?channel=dm',
              });
            }
          }
          break;
        }
      },
      () => {}
    );
  }, [firebaseUser]);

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
              if (isBlocked) continue;
              const mentioned = Boolean(myName && m.body.toLowerCase().includes(`@${myName}`));
              if (!mentioned && !settingsNow.notifyGlobal) continue;
              const viewingChat = tabRef.current === 'chat' && !document.hidden;
              if (!viewingChat) {
                setUnreadChatCount((c) => c + 1);
                setNotifications((prev) =>
                  pushAppNotification(prev, {
                    id: `global-${m.id}`,
                    kind: mentioned ? 'mention' : 'chat',
                    title: mentioned ? `${m.senderName} mentioned you` : `#global-realm · ${m.senderName}`,
                    body: m.body || 'Shared an attachment in realm chat.',
                    createdAtMs: m.createdAtMs || Date.now(),
                    read: false,
                    avatarUrl: m.senderAvatar,
                    route: { tab: 'chat', chatChannel: 'global' },
                  })
                );
                if (settingsNow.notificationSound && settingsNow.sfx) {
                  playSoftNotificationChime(settingsNow.volume);
                }
                if (settingsNow.browserNotifications) {
                  void dispatchSystemNotification({
                    title: mentioned ? `${m.senderName} mentioned you` : `#global-realm · ${m.senderName}`,
                    body: m.body || 'Shared an attachment in realm chat.',
                    tag: `global-${m.id}`,
                    url: '/chat?channel=global',
                  });
                }
              }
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
  }, [firebaseUser, state.settings.notifyGlobal, state.settings.notifyMentions]);

  // Guild chat live alerts watcher
  useEffect(() => {
    lastGuildMsgTsRef.current = null;
    if (!state.signedIn || !state.guildId || !state.settings.notifyGuild) return;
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
      const viewingChat = tabRef.current === 'chat' && !document.hidden;
      for (const m of msgs) {
        if (m.createdAt > newest) newest = m.createdAt;
        if (m.senderUid === stateRef.current.uid) continue;
        if (!viewingChat) {
          setUnreadChatCount((c) => c + 1);
          setNotifications((prev) =>
            pushAppNotification(prev, {
              id: `guild-${m.id}`,
              kind: 'guild',
              title: `Guild Chat · ${m.senderName}`,
              body: m.body || 'New message in your guild hall.',
              createdAtMs: m.createdAt || Date.now(),
              read: false,
              avatarUrl: m.senderAvatar,
              route: { tab: 'chat', chatChannel: 'guild' },
            })
          );
          if (settingsNow.notificationSound && settingsNow.sfx) {
            playSoftNotificationChime(settingsNow.volume);
          }
          if (settingsNow.browserNotifications) {
            void dispatchSystemNotification({
              title: `Guild Chat · ${m.senderName}`,
              body: m.body || 'New message in your guild hall.',
              tag: `guild-${m.id}`,
              url: '/chat?channel=guild',
            });
          }
        }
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
  }, [state.signedIn, state.guildId, state.settings.botApiUrl, state.settings.notifyGuild]);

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
        lastSignedInUidRef.current = '';
        prevLevelRef.current = null;
        setRawBotInventory([]);
        setAdventureChestItems([]);
        setQuests([]);
        setRankings(undefined);
        setPreviewProfileTheme(null);
        setTab('login');
        syncRouteToUrl({ tab: 'login' }, true);
        setToastMsg('Session expired. Please sign in again.');
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [syncRouteToUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
        if (world.meta) setMeta(world.meta);
        if (world.season) setSeason(world.season);
        if (world.seasonRoster) setSeasonRoster(world.seasonRoster);
        if (world.characters) setCharacters(world.characters);
        if (world.shopItems) setShopItems(world.shopItems);
        if (world.leaderboard) setLeaderboard(world.leaderboard);
        if (world.premiumPlans) setPremiumPlans(world.premiumPlans);
        if (world.gemPackages) setGemPackages(world.gemPackages);
        if (world.pokemonRegions) setPokemonRegions(world.pokemonRegions);
        if (world.pokemonStarters) setPokemonStarters(world.pokemonStarters);
        if (world.guilds) setGuilds(world.guilds);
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

  const syncPlayerOnly = useCallback(async () => {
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

  const handleBuyItem = async (item: ShopEntry) => {
    if (!state.signedIn) {
      handleNavigate('login');
      return;
    }
    const prevState = state;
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
    } catch (err) {
      setState(prevState);
      showToast(err instanceof Error ? err.message : 'Purchase failed.');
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
      showToast(err instanceof Error ? err.message : 'Unable to spin banner.');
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
      showToast(err instanceof Error ? err.message : 'Unable to equip item.');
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
      showToast(err instanceof Error ? err.message : 'Unable to unequip.');
    }
  };

  const handleUseItem = async (stack: InventoryStack) => {
    if (!stack.instanceId) return;
    try {
      const res = await useBotInventoryItem(state.settings.botApiUrl, stack.instanceId);
      await syncPlayerOnly();
      showToast(res.message ?? `Used ${stack.name}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to use item.');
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
      showToast(transfer.error || 'Unable to move item.');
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
      showToast('Profile updated on Bot Server.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update profile.');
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
      showToast('Profile style saved and applied across the app.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save style.');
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
      showToast(err instanceof Error ? err.message : 'Unable to reset style.');
    }
  };

  const handleLogout = async () => {
    pendingReconnectSyncRef.current = false;
    try {
      localStorage.removeItem(CACHED_PROFILE_STORAGE_KEY);
    } catch {
      // ignore storage failure
    }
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
      <header className="hidden md:block sticky top-0 z-40 border-b border-[var(--border-soft)] bg-[var(--bg)]/85 backdrop-blur-xl">
          <div className="flex max-w-6xl mx-auto px-4 sm:px-6 h-14 items-center justify-between gap-4">
            {/* Left Zone: Brand + Contextual Back on detail routes */}
            <div className="flex items-center gap-3 min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                aria-label="Astral Fantasy Home"
                className="flex items-center gap-2.5 cursor-pointer group shrink-0 whitespace-nowrap"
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
                  className="inline-flex items-center gap-1 pl-2.5 pr-3 py-1 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-semibold text-[var(--ink)] cursor-pointer whitespace-nowrap transition-colors"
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
                    className={`relative px-3 py-1.5 rounded-lg text-[13px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
                      active
                        ? 'text-[var(--gold-ink)] bg-[var(--surface)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {showBadge && (
                      <span className="px-1.5 py-0.2 rounded-full bg-[var(--gold2)] text-[var(--gold-text)] text-[10px] font-extrabold tabular-nums">
                        {unreadChatCount > 9 ? '9+' : unreadChatCount}
                      </span>
                    )}
                    {active && (
                      <span
                        className="absolute inset-x-2.5 -bottom-[11px] h-[2px] rounded-full bg-[var(--gold1)]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right Zone: Search + Account */}
            <div className="flex items-center gap-2.5 shrink-0">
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
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full gold-fill text-[9px] font-extrabold flex items-center justify-center tabular-nums">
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-semibold text-[var(--ink)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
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
                  className={`flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border cursor-pointer shrink-0 transition-colors ${
                    tab === 'profile'
                      ? 'bg-[var(--surface)] border-[var(--gold2)]/45'
                      : 'bg-[var(--card)] hover:bg-[var(--card-hover)] border-[var(--border-soft)]'
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-full p-[1.5px] shrink-0"
                    style={{ background: 'var(--gold-grad)' }}
                  >
                    <span className="w-full h-full rounded-full flex items-center justify-center text-[11px] font-extrabold text-[var(--gold-text)] overflow-hidden bg-[#17110a]">
                      <PlayerAvatarImg src={state.pfpUrl} name={state.settings.name || 'A'} />
                    </span>
                  </span>
                  <span className="text-left leading-tight min-w-0">
                    <span className="block text-xs font-bold text-[var(--ink)] max-w-[110px] truncate">
                      {state.settings.name}
                    </span>
                    <span className="block text-[10px] font-semibold text-[var(--gold-ink)] tabular-nums">
                      Lv {state.level}
                    </span>
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleNavigate('login')}
                  className="btn-gold px-4 py-1.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  Sign in
                </button>
              )}
            </div>
          </div>
        </header>

      {/* Mobile Corner Controls — Scroll naturally with the hero (not pinned over content) */}
      {showMobileFloatingTop && (
        <div className="md:hidden absolute top-0 inset-x-0 z-30 pointer-events-none px-3 pt-2.5 flex items-center justify-between gap-2">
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
                className="inline-flex items-center gap-1 pl-2.5 pr-3.5 py-1.5 rounded-full bg-[var(--panel)]/75 hover:bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--border-soft)] text-xs font-bold text-[var(--ink)] shadow-[0_6px_18px_rgba(0,0,0,0.45)] cursor-pointer"
              >
                <GoldIcon name="back" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
                <span>Back</span>
              </button>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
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
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full gold-fill text-[9px] font-extrabold flex items-center justify-center tabular-nums">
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
          />
        )}
        {tab === 'shop' && (
          <ShopView
            state={state}
            items={shopItems}
            loading={loadingWorld}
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
        {tab === 'pokemon' && (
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
              ? `md:hidden fixed left-1/2 -translate-x-1/2 bottom-[calc(12px+env(safe-area-inset-bottom,0px))] w-[min(410px,calc(100%-24px))] z-40 rounded-full p-1.5 flex items-center gap-1 bg-[var(--panel)]/95 md:bg-[var(--panel)]/92 backdrop-blur-xl border border-[var(--gold2)]/25 shadow-[0_12px_34px_rgba(0,0,0,0.62)] transition-transform duration-200 ease-out ${
                  floatingNavHidden && tab !== 'chat'
                    ? 'translate-y-24 opacity-0 pointer-events-none'
                    : 'translate-y-0 opacity-100'
                }`
              : 'md:hidden fixed bottom-0 inset-x-0 z-40 px-2.5 pt-1.5 pb-[calc(8px+env(safe-area-inset-bottom,0px))] flex items-center gap-1 bg-[var(--panel)]/96 backdrop-blur-xl border-t border-[var(--border-soft)] shadow-[0_-8px_28px_rgba(0,0,0,0.45)]'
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
                    ? 'flex-[2.3] px-3 gap-1.5 text-[var(--gold-text)] font-extrabold shadow-[0_4px_14px_color-mix(in_srgb,var(--gold2)_35%,transparent)]'
                    : 'flex-1 text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <span className="relative inline-flex items-center justify-center shrink-0">
                  <GoldIcon name={item.icon} className="w-[18px] h-[18px]" />
                  {showBadge && !active && (
                    <span className="absolute -top-1.5 -right-2 min-w-[14px] h-3.5 px-1 rounded-full bg-[var(--gold2)] text-[var(--gold-text)] text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                      {unreadChatCount > 9 ? '9+' : unreadChatCount}
                    </span>
                  )}
                </span>
                {active && (
                  <span className="text-[11px] font-extrabold tracking-tight leading-none truncate">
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

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-4 py-2.5 rounded-full bg-[var(--panel2)] text-[var(--ink)] border border-[var(--gold2)] shadow-[0_12px_36px_rgba(0,0,0,0.7)] text-xs sm:text-sm font-medium flex items-center gap-2.5 ${
            keyboardOpen ? 'top-[calc(14px+env(safe-area-inset-top,0px))] md:top-auto md:bottom-20' : 'bottom-20'
          }`}
        >
          {/\b(error|failed|unable|denied|blocked|not authorized|unauthorized)\b/i.test(toastMsg) ? (
            <span className="w-5 h-5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-400/40 flex items-center justify-center shrink-0 text-xs font-extrabold">
              !
            </span>
          ) : (
            <span className="w-5 h-5 rounded-full gold-fill flex items-center justify-center shrink-0">
              <GoldIcon name="check" className="w-3 h-3" />
            </span>
          )}
          <span className="truncate sm:whitespace-normal">{toastMsg}</span>
        </div>
      )}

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
