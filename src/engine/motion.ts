import type { AppTab } from './navigation';

export function computeFadeUpDelayMs(
  index = 0,
  stepMs = 55,
  maxDelayMs = 320
): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  const safeStep = Number.isFinite(stepMs) && stepMs > 0 ? stepMs : 55;
  const safeMax = Number.isFinite(maxDelayMs) && maxDelayMs >= 0 ? maxDelayMs : 320;
  return Math.min(safeMax, Math.round(index * safeStep));
}

export function isWithinInitialFold(
  rectTop: number,
  viewportHeight: number,
  thresholdRatio = 1.08
): boolean {
  if (!Number.isFinite(rectTop) || !Number.isFinite(viewportHeight) || viewportHeight <= 0) {
    return true;
  }
  return rectTop <= viewportHeight * thresholdRatio;
}

export function getStructuralScreenTitle(
  tab: AppTab,
  options?: {
    hasGuildDetail?: boolean;
    profileSubTab?: 'overview' | 'style' | 'settings';
  }
): string {
  switch (tab) {
    case 'home':
      return 'Astral Fantasy';
    case 'shop':
      return 'Game Shop';
    case 'season':
      return 'Season & Cast';
    case 'guilds':
      return options?.hasGuildDetail ? 'Guild Hall' : 'Guilds & Halls';
    case 'pokemon':
      return 'Sinnoh Dex';
    case 'ranks':
      return 'Leaderboard';
    case 'player':
      return 'Hunter Dossier';
    case 'premium':
      return 'Sovereign Pass';
    case 'profile':
      if (options?.profileSubTab === 'style') return 'Style Studio';
      if (options?.profileSubTab === 'settings') return 'Account Settings';
      return 'Hunter Profile';
    case 'chat':
      return 'Realm Chats';
    case 'login':
      return 'Sign In';
    default:
      return 'Astral Fantasy';
  }
}
