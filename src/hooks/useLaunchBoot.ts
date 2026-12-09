import { useEffect, useRef, useState } from 'react';
import {
  CORE_LOCAL_ARTWORK_URLS,
  collectBootPreloadImageUrls,
  computeBootProgressPercent,
  preloadImageAndDecode,
} from '../engine/bootPreload';
import type {
  CharacterEntry,
  GuildSummary,
  LeaderboardEntry,
  ShopEntry,
} from '../data/botData';

interface LaunchBootInput {
  initialWorldDone: boolean;
  playerAvatarUrl?: string | null;
  playerBannerUrl?: string | null;
  seasonRoster: CharacterEntry[];
  characters: CharacterEntry[];
  shopItems: ShopEntry[];
  guilds: GuildSummary[];
  leaderboard: LeaderboardEntry[];
  /** Pre-warm lazy tab chunks so switching views never flashes blank. Must be a stable reference. */
  warmViews: () => Promise<unknown>;
  /** Pre-warm modal chunks after the tabs. Must be a stable reference. */
  warmModals: () => Promise<unknown>;
}

/**
 * Drives the startup splash: fonts, lazy chunks, hero artwork and the first world payload.
 * Lives outside App.tsx so the app shell stays focused on screens and state.
 */
export function useLaunchBoot({
  initialWorldDone,
  playerAvatarUrl,
  playerBannerUrl,
  seasonRoster,
  characters,
  shopItems,
  guilds,
  leaderboard,
  warmViews,
  warmModals,
}: LaunchBootInput) {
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
    void warmViews().then(() => {
      window.clearTimeout(chunkTimeout);
      if (active) setBootChunksReady(true);
      // Warm modal chunks quietly afterwards
      void warmModals();
    });

    return () => {
      active = false;
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
      window.clearTimeout(fontTimeout);
      window.clearTimeout(chunkTimeout);
    };
  }, [warmViews, warmModals]);

  // Once the first world payload settles, preload & decode priority artwork behind LaunchLoader
  useEffect(() => {
    if (!initialWorldDone || bootImagePreloadStartedRef.current) return;
    bootImagePreloadStartedRef.current = true;
    let active = true;

    const urls = collectBootPreloadImageUrls({
      playerAvatarUrl: playerAvatarUrl,
      playerBannerUrl: playerBannerUrl,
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
  }, [characters, guilds, initialWorldDone, leaderboard, playerAvatarUrl, playerBannerUrl, seasonRoster, shopItems]);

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

  return { launchMounted, launchFading, bootProgress, bootStatus };
}
