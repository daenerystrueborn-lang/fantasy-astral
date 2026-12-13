import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import {
  BANNER_PRESETS,
  PFP_PRESETS,
  RARITY_COLORS,
  type BotMetaInfo,
  type ShopEntry,
} from '../data/botData';
import {
  getEffectivePlayerCosmetics,
  isPlayerInTopTen,
  resolvePlayerAccessTier,
  type PlayerCosmetics,
  type ProfileThemeId,
} from '../data/goldStylePack';
import {
  ARMOR_SET_SLOTS,
  canDropItemOnSlot,
  computeEquipStatDelta,
  getInventoryItemKey,
  isSafeImageUrl,
  normalizeEquipSlot,
  resolveInventoryStackWithCatalog,
  sumEquippedStatBonuses,
  type ChatModerationLevel,
  type ChatVisualStyle,
  type DisplayTheme,
  type InventoryStack,
  type PlayerSettings,
  type PlayerState,
} from '../engine/gameRules';
import {
  unblockPlayerInFirestore,
  type BlockedUserEntry,
} from '../services/chatService';
import {
  signInWithGoogleForFirebase,
  signOutFirebase,
} from '../services/firebaseClient';
import {
  dispatchSystemNotification,
  getNotificationPermissionState,
  requestSystemNotificationPermission,
} from '../services/notificationService';
import { FadeUp } from './FadeUp';
import { GoldProfileCard } from './GoldElements';
import { AstralBrandMark, GoldIcon, PlayerAvatarImg, ShopItemArtwork } from './Icons';
import { LoginView } from './LoginView';
import { StyleStudio } from './StyleStudio';
import { InventoryFilter } from './profile/profileTypes';
import { useInventoryUiState } from '../hooks/useInventoryUiState';
import { Tabs } from './ui/Tab';

export type ProfileSubTab = 'overview' | 'style' | 'settings';

interface ProfileViewProps {
  state: PlayerState;
  meta?: BotMetaInfo;
  rankings?: Record<string, { position: number; of: number }>;
  shopItems?: ShopEntry[];
  chestItems?: InventoryStack[];
  playerStyles: Record<string, PlayerCosmetics>;
  firebaseUser?: User | null;
  blockedUsers?: BlockedUserEntry[];
  subTab: ProfileSubTab;
  onChangeSubTab: (tab: ProfileSubTab) => void;
  onPreviewThemeChange?: (theme: ProfileThemeId | null) => void;
  onSyncBot: () => Promise<void>;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onSaveProfileText: (patch: { name?: string; bio?: string }) => Promise<void>;
  onUpdateMedia: (kind: 'pfp' | 'banner', value: string | null) => Promise<void>;
  onSaveCosmetics: (next: PlayerCosmetics) => Promise<void>;
  onResetCosmetics: () => Promise<void>;
  onOpenPremium: () => void;
  onOpenLogin?: () => void;
  onOpenShop?: () => void;
  onEquipItem: (stack: InventoryStack, slotOverride?: string) => Promise<void>;
  onUnequipSlot: (slot: string) => Promise<void>;
  onUseItem: (stack: InventoryStack) => Promise<void>;
  onTransferAdventureBox?: (
    direction: 'to_chest' | 'to_bag',
    item: InventoryStack,
    qty: number
  ) => Promise<void>;
  onLogout: () => Promise<void>;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const SLOT_META: Record<string, { label: string; icon: 'shield' | 'crown' | 'sparkle' | 'swords' | 'gem' | 'sliders' }> = {
  helmet: { label: 'Helmet', icon: 'crown' },
  chestplate: { label: 'Chestplate', icon: 'shield' },
  boots: { label: 'Boots', icon: 'sparkle' },
  weapon: { label: 'Weapon', icon: 'swords' },
  offhand: { label: 'Offhand', icon: 'gem' },
  tool: { label: 'Tool', icon: 'sliders' },
  armor: { label: 'Armor', icon: 'shield' },
  relic: { label: 'Relic', icon: 'gem' },
};

/** SVG donut showing the win rate with the record in the middle. */
function WinRateDonut({ wins, losses }: { wins: number; losses: number }) {
  const total = wins + losses;
  const rate = total > 0 ? wins / total : 0;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative shrink-0 w-[136px] h-[136px]" role="img" aria-label={`Win rate ${Math.round(rate * 100)} percent`}>
      <svg viewBox="0 0 136 136" className="w-full h-full -rotate-90">
        <circle
          cx="68"
          cy="68"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="13"
        />
        <circle
          cx="68"
          cy="68"
          r={radius}
          fill="none"
          stroke={rate >= 0.5 ? '#34d399' : '#f87171'}
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={`${(rate * circumference).toFixed(2)} ${circumference.toFixed(2)}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-2xl font-black text-white tabular-nums leading-none">
          {total > 0 ? `${Math.round(rate * 100)}%` : '—'}
        </div>
        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)] mt-1">
          Win rate
        </div>
        <div className="text-[11px] font-extrabold text-[var(--gold-ink)] tabular-nums mt-0.5">
          {wins}W · {losses}L
        </div>
      </div>
    </div>
  );
}

/** Two-tone bar splitting the record into wins and losses. */
function BattleFormBar({ wins, losses }: { wins: number; losses: number }) {
  const total = wins + losses;
  if (total === 0) {
    return (
      <div className="h-2 rounded-full overflow-hidden bg-[var(--surface)] flex items-center justify-center">
        <span className="text-[9px] font-bold text-[var(--muted)]">Battle to start your form</span>
      </div>
    );
  }
  const winPct = (wins / total) * 100;
  return (
    <div
      className="h-2 rounded-full overflow-hidden flex bg-[var(--surface)]"
      role="img"
      aria-label={`${wins} wins, ${losses} losses`}
    >
      <div
        className="h-full bg-emerald-400 transition-all duration-500"
        style={{ width: `${winPct}%` }}
      />
      <div className="h-full bg-red-400/80 flex-1" />
    </div>
  );
}

export function ProfileView({
  state,
  meta,
  rankings,
  shopItems = [],
  chestItems = [],
  playerStyles,
  firebaseUser,
  blockedUsers = [],
  subTab,
  onChangeSubTab,
  onPreviewThemeChange,
  onSyncBot,
  onUpdateSettings,
  onSaveProfileText,
  onUpdateMedia,
  onSaveCosmetics,
  onResetCosmetics,
  onOpenPremium,
  onOpenLogin,
  onOpenShop,
  onEquipItem,
  onUnequipSlot,
  onUseItem,
  onTransferAdventureBox,
  onLogout,
  onBack,
  onToast,
}: ProfileViewProps) {
  const [nameDraft, setNameDraft] = useState(state.settings.name);
  const [bioDraft, setBioDraft] = useState(state.settings.bio);
  const [pfpDraft, setPfpDraft] = useState('');
  const [bannerDraft, setBannerDraft] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [savingProfileText, setSavingProfileText] = useState(false);
  const { busyKeys, setBusyKeys, invFilter, setInvFilter, slotFilter, setSlotFilter, pickerSlot, setPickerSlot, adventureBoxOpen, setAdventureBoxOpen, boxDragItem, setBoxDragItem, bagBoxDropActive, setBagBoxDropActive, chestBoxDropActive, setChestBoxDropActive, boxBusyKey, setBoxBusyKey, draggingBagItem, setDraggingBagItem, hoveredBagItem, setHoveredBagItem, draggingEquippedSlot, setDraggingEquippedSlot, hoveredDropSlot, setHoveredDropSlot, hoveredBagDrop, setHoveredBagDrop } = useInventoryUiState();
  const slotPickerDialogRef = useRef<HTMLDialogElement>(null);
  const adventureBoxDialogRef = useRef<HTMLDialogElement>(null);
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermissionState());
  const [unblockingUid, setUnblockingUid] = useState<string | null>(null);

  const enrichedInventory = useMemo(
    () => state.inventory.map((st) => resolveInventoryStackWithCatalog(st, shopItems)),
    [state.inventory, shopItems]
  );

  const enrichedChest = useMemo(
    () => chestItems.map((st) => resolveInventoryStackWithCatalog(st, shopItems)),
    [chestItems, shopItems]
  );

  const raritySummary = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of [...enrichedInventory, ...enrichedChest]) {
      const r = (item.rarity || 'common').toLowerCase();
      counts[r] = (counts[r] ?? 0) + Math.max(1, item.qty);
    }
    return counts;
  }, [enrichedChest, enrichedInventory]);

  const armorSlotKeys = useMemo(() => {
    const keys: string[] = [...ARMOR_SET_SLOTS];
    for (const [k, v] of Object.entries(state.equippedGear)) {
      if (v && !keys.includes(k)) keys.push(k);
    }
    return keys;
  }, [state.equippedGear]);

  const setBonusTotals = useMemo(
    () => sumEquippedStatBonuses(state.equippedGear),
    [state.equippedGear]
  );

  useEffect(() => {
    setNameDraft(state.settings.name);
    setBioDraft(state.settings.bio);
  }, [state.settings.name, state.settings.bio]);

  useEffect(() => {
    const dlg = slotPickerDialogRef.current;
    if (!dlg) return;
    if (pickerSlot) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [pickerSlot]);

  useEffect(() => {
    const dlg = adventureBoxDialogRef.current;
    if (!dlg) return;
    if (adventureBoxOpen) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [adventureBoxOpen]);

  if (!state.signedIn && subTab !== 'settings') {
    if (subTab === 'style') {
      return (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-bold text-[var(--ink)] cursor-pointer transition-colors"
              >
                <GoldIcon name="back" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
                Back
              </button>
              <span className="px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--gold2)]/35 text-[length:var(--fs-2xs)] font-bold text-[var(--gold-ink)]">
                Try Style Studio · Live Preview
              </span>
            </div>

            <div className="flex items-center gap-2">
              {onOpenLogin && (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                >
                  Sign in to Sync
                </button>
              )}
              <button
                type="button"
                onClick={onOpenPremium}
                className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
              >
                Premium Plans
              </button>
            </div>
          </div>

          <StyleStudio
            state={state}
            rankings={rankings}
            isTopTen={false}
            savedCosmetics={undefined}
            onSaveCosmetics={onSaveCosmetics}
            onResetCosmetics={onResetCosmetics}
            onPreviewThemeChange={onPreviewThemeChange}
            onOpenPremium={onOpenPremium}
            onOpenLogin={onOpenLogin}
            onToast={onToast}
          />
        </div>
      );
    }

    return (
      <LoginView
        botApiUrl={state.settings.botApiUrl}
        meta={meta}
        initialNeedsRegistration={state.needsRegistration}
        onAuthComplete={onSyncBot}
        onCancel={onBack}
        onOpenSettings={() => onChangeSubTab('settings')}
        onToast={onToast}
      />
    );
  }

  const handleApplyMediaUrl = async (kind: 'pfp' | 'banner', raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      onToast('Enter an image URL or tap Clear.');
      return;
    }
    if (!isSafeImageUrl(trimmed)) {
      onToast('Enter a valid https:// image URL.');
      return;
    }
    try {
      setBusyAction(true);
      await onUpdateMedia(kind, trimmed);
      if (kind === 'pfp') setPfpDraft('');
      else setBannerDraft('');
    } finally {
      setBusyAction(false);
    }
  };

  const handleFilePick = (kind: 'pfp' | 'banner', input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      onToast('Choose a PNG, JPG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 5_000_000) {
      onToast('Image must be smaller than 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string' && isSafeImageUrl(reader.result)) {
        try {
          setBusyAction(true);
          await onUpdateMedia(kind, reader.result);
        } finally {
          setBusyAction(false);
        }
      } else {
        onToast('Couldn’t read image. Check your connection and try again.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSyncAccount = async () => {
    try {
      setBusyAction(true);
      await onSyncBot();
      onToast('Account synced.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleItemAction = async (key: string, fn: () => Promise<void>) => {
    if (busyKeys.has(key)) return;
    setBusyKeys((prev) => new Set(prev).add(key));
    try {
      await fn();
    } finally {
      setBusyKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const xpPct = Math.min(100, Math.round((state.xpIntoLevel / Math.max(1, state.xpForLevel)) * 100));
  const rankEntries = Object.entries(rankings ?? {}).filter(
    (entry): entry is [string, { position: number; of: number }] =>
      Boolean(entry[1] && typeof entry[1].position === 'number')
  );
  const displayName = state.settings.name || 'Hunter';
  const isTopTen = isPlayerInTopTen(rankings);
  const profileAccess = resolvePlayerAccessTier({
    role: state.role,
    isMod: state.isMod,
    isStaff: state.isStaff,
    isAdmin: state.isAdmin,
    isTopTen,
    premiumActive: state.premiumActive,
    level: state.level,
    title: state.rankTitle,
    handle: state.settings.handle,
    name: displayName,
    rankings,
  });
  const hasSavedCosmetics = Boolean(state.uid && playerStyles[state.uid]);
  const activeCosmetics = getEffectivePlayerCosmetics(
    state.uid,
    state.premiumActive,
    playerStyles,
    profileAccess.isOwner
  );

  const topControls = (overBanner: boolean) => (
    <div className="flex items-center justify-between gap-2 sm:gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className={`inline-flex items-center justify-center w-9 h-9 sm:w-auto sm:px-3 sm:py-2 sm:gap-2 rounded-full text-xs font-bold cursor-pointer transition-colors shrink-0 ${
            overBanner
              ? 'bg-black/60 hover:bg-black/75 backdrop-blur-md border border-white/12 text-white'
              : 'bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-[var(--ink)]'
          }`}
        >
          <GoldIcon name="back" className="w-4 h-4 text-[var(--gold-ink)]" />
          <span className="hidden sm:inline">Back</span>
        </button>

        <Tabs variant="segmented" tone={overBanner ? 'overBanner' : 'default'} label="Profile sections" items={((['overview', 'style', 'settings'] as const).map((t) => ({ id: t, label: <span className="capitalize">{t}</span> })))} value={subTab as ProfileSubTab} onChange={onChangeSubTab} />
      </div>

      <button
        type="button"
        onClick={onOpenPremium}
        className={`btn-outline-gold px-3 py-2 text-xs cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-xl ${
          overBanner ? 'bg-black/55 backdrop-blur-md' : ''
        }`}
      >
        <GoldIcon name="crown" className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{state.premiumActive ? 'Sovereign Pass' : 'Premium Plans'}</span>
        <span className="sm:hidden">{state.premiumActive ? 'Pass' : 'Plans'}</span>
      </button>
    </div>
  );

  return (
    <div className="pb-6">
      {subTab === 'overview' && (
        <div className="space-y-5">
          <GoldProfileCard
            engraved
            name={displayName}
            handle={state.settings.handle}
            level={state.level}
            subtitle={`Lv ${state.level}${state.rankTitle ? ` · ${state.rankTitle}` : ''}`}
            bio={state.settings.bio}
            title={state.rankTitle}
            avatarUrl={state.pfpUrl}
            bannerUrl={state.bannerUrl}
            premiumActive={state.premiumActive}
            role={state.role}
            isMod={state.isMod}
            isStaff={state.isStaff}
            isAdmin={state.isAdmin}
            isTopTen={isTopTen}
            rankings={rankings}
            cosmetics={activeCosmetics}
            hasSavedCosmetics={hasSavedCosmetics}
            headerSlot={topControls(true)}
            stats={[
              { label: 'Solars', value: state.solars.toLocaleString('en-US') },
              { label: 'Gems', value: state.gems.toLocaleString('en-US') },
              { label: 'PvP Record', value: `${state.wins}W / ${state.losses}L` },
            ]}
            actions={
              <>
                <button
                  type="button"
                  onClick={() => onChangeSubTab('style')}
                  className="btn-gold px-4 py-2 text-xs cursor-pointer inline-flex items-center gap-2"
                >
                  <GoldIcon name="sparkle" className="w-3.5 h-3.5" />
                  Customize Style
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSubTab('settings')}
                  className="btn-outline-gold px-4 py-2 text-xs cursor-pointer inline-flex items-center gap-2"
                >
                  <GoldIcon name="sliders" className="w-3.5 h-3.5" />
                  Edit Bio &amp; Media
                </button>
                {!state.premiumActive && !profileAccess.isOwner && (
                  <button
                    type="button"
                    onClick={onOpenPremium}
                    className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-bold text-[var(--gold-ink)] cursor-pointer transition-colors"
                  >
                    Unlock Gold Styles →
                  </button>
                )}
              </>
            }
          />

          <FadeUp index={1} className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
            {/* XP + Base Stats */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[var(--card)]/70 backdrop-blur-sm border border-[var(--border-soft)] p-4 space-y-3 tabular-nums">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--gold-ink)]">Level {state.level} XP</span>
                <span className="text-[var(--muted)]">
                  {state.xpIntoLevel.toLocaleString('en-US')} /{' '}
                  {state.xpForLevel.toLocaleString('en-US')}
                </span>
              </div>
              <div className="h-2.5 theme-progress-track">
                <div
                  className="theme-progress-fill"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-1">
                <span>
                  HP {state.hp}/{state.maxHp}
                </span>
                <span>
                  MP {state.mp}/{state.maxMp}
                </span>
                <span>
                  Stamina {state.stamina}/{state.maxStamina}
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-4 grid grid-cols-5 gap-2 text-center tabular-nums">
              {(
                [
                  ['STR', state.stats.str],
                  ['AGI', state.stats.agi],
                  ['INT', state.stats.int],
                  ['DEF', state.stats.def],
                  ['LCK', state.stats.lck],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="rounded-xl bg-[var(--surface)] py-2">
                  <div className="text-[length:var(--fs-2xs)] font-bold text-[var(--muted)]">{k}</div>
                  <div className="text-base font-extrabold text-[var(--gold-ink)] mt-0.5">{v}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Battle record: win-rate donut + form bar */}
          <FadeUp index={2} className="max-w-6xl mx-auto px-4 sm:px-6 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
              Battle Record
            </h2>
            <div className="rounded-2xl bg-[var(--card)]/70 backdrop-blur-sm border border-[var(--border-soft)] p-4 flex flex-col sm:flex-row items-center gap-5">
              <WinRateDonut wins={state.wins} losses={state.losses} />
              <div className="flex-1 w-full space-y-3">
                <div className="grid grid-cols-3 gap-2 tabular-nums">
                  <div className="rounded-xl bg-[var(--surface)] py-2 text-center">
                    <div className="text-[length:var(--fs-2xs)] font-bold text-[var(--muted)]">
                      Wins
                    </div>
                    <div className="text-base font-extrabold text-emerald-400 mt-0.5">
                      {state.wins}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[var(--surface)] py-2 text-center">
                    <div className="text-[length:var(--fs-2xs)] font-bold text-[var(--muted)]">
                      Losses
                    </div>
                    <div className="text-base font-extrabold text-red-400 mt-0.5">
                      {state.losses}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[var(--surface)] py-2 text-center">
                    <div className="text-[length:var(--fs-2xs)] font-bold text-[var(--muted)]">
                      Streak
                    </div>
                    <div className="text-base font-extrabold text-[var(--gold-ink)] mt-0.5">
                      {state.wins > state.losses ? 'W' : state.losses > state.wins ? 'L' : '—'}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[length:var(--fs-2xs)] font-bold text-[var(--muted)] mb-1">
                    <span>Form</span>
                    <span className="tabular-nums">
                      {state.wins + state.losses > 0
                        ? `${Math.round((state.wins / (state.wins + state.losses)) * 100)}% win rate`
                        : 'No battles yet'}
                    </span>
                  </div>
                  <BattleFormBar wins={state.wins} losses={state.losses} />
                </div>
              </div>
            </div>
          </FadeUp>

          {/* Live Board Rankings */}
          {rankEntries.length > 0 && (
            <section aria-labelledby="profile-rankings-heading" className="space-y-3">
              <h2
                id="profile-rankings-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
              >
                Your Rankings
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums">
                {rankEntries.map(([board, r]) => (
                  <div key={board} className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-3 text-center">
                    <div className="text-[length:var(--fs-2xs)] uppercase text-[var(--muted)]">{board}</div>
                    <div className="text-base font-extrabold text-[var(--gold-ink)] mt-0.5">
                      {r?.position != null ? `#${r.position}` : '—'}
                    </div>
                    <div className="text-[length:var(--fs-2xs)] text-[var(--muted)]">
                      {r?.of != null ? `of ${r.of}` : 'Unranked'}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Interactive Armor Set & Loadout + Live Inventory Drag-and-Drop */}
          <section aria-labelledby="equipped-gear-heading" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  id="equipped-gear-heading"
                  className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
                >
                  Armor Set &amp; Loadout
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  Drag gear from your Inventory or tap any Armor Set slot to compare stat deltas and equip.
                </p>
              </div>
              {Object.keys(setBonusTotals).length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {Object.entries(setBonusTotals).map(([statKey, val]) => (
                    <span
                      key={statKey}
                      className="px-3 py-[var(--sp-0)] rounded-full bg-[var(--surface)] border border-[var(--gold2)]/30 text-[length:var(--fs-2xs)] font-bold text-[var(--gold-ink)] uppercase tabular-nums"
                    >
                      +{val} {statKey}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {armorSlotKeys.map((slot) => {
                const eqRaw = state.equippedGear[slot];
                const eq = eqRaw ? resolveInventoryStackWithCatalog(eqRaw, shopItems) : null;
                const unequipKey = `unequip:${slot}`;
                const metaSlot = SLOT_META[slot] ?? { label: slot, icon: 'shield' as const };
                const activeCompareItem = draggingBagItem ?? hoveredBagItem;
                const dragCheck = activeCompareItem
                  ? canDropItemOnSlot(activeCompareItem, slot, shopItems)
                  : null;
                const isCompatibleTarget = Boolean(dragCheck?.allowed);
                const isIncompatibleTarget = Boolean(draggingBagItem && !dragCheck?.allowed);
                const isHoveringThis = hoveredDropSlot === slot;
                const isSelectedSlotFilter = slotFilter === slot;
                const dragDeltas =
                  isCompatibleTarget && activeCompareItem
                    ? computeEquipStatDelta(activeCompareItem, eq).filter((d) => d.delta !== 0).slice(0, 3)
                    : [];

                return (
                  <div
                    key={slot}
                    data-armor-slot={slot}
                    draggable={Boolean(eq)}
                    onDragStart={(e) => {
                      if (!eq) return;
                      setDraggingEquippedSlot(slot);
                      setDraggingBagItem(null);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'unequip', slot }));
                    }}
                    onDragEnd={() => {
                      setDraggingEquippedSlot(null);
                      setHoveredBagDrop(false);
                    }}
                    onDragOver={(e) => {
                      if (draggingBagItem || e.dataTransfer.types.includes('text/plain')) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                      }
                    }}
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setHoveredDropSlot(slot);
                    }}
                    onDragLeave={() => {
                      setHoveredDropSlot((prev) => (prev === slot ? null : prev));
                    }}
                    onDrop={async (e) => {
                      e.preventDefault();
                      setHoveredDropSlot(null);
                      let droppedStack = draggingBagItem;
                      if (!droppedStack) {
                        try {
                          const raw = e.dataTransfer.getData('text/plain');
                          const parsed = raw ? JSON.parse(raw) : null;
                          if (parsed?.kind === 'equip' && parsed.key) {
                            droppedStack =
                              enrichedInventory.find(
                                (it, i) => `${it.instanceId ?? it.id}_${i}` === parsed.key || it.id === parsed.id
                              ) ?? null;
                          }
                        } catch {
                          // ignore malformed drag payload
                        }
                      }
                      setDraggingBagItem(null);
                      if (!droppedStack) return;
                      const check = canDropItemOnSlot(droppedStack, slot, shopItems);
                      if (!check.allowed) {
                        const expectedLabel = check.expectedSlot
                          ? SLOT_META[check.expectedSlot]?.label ?? check.expectedSlot
                          : 'another';
                        onToast(`${droppedStack.name} belongs in the ${expectedLabel} slot.`);
                        return;
                      }
                      await handleItemAction(`equip:${droppedStack.instanceId ?? droppedStack.id}`, () =>
                        onEquipItem(droppedStack!, slot)
                      );
                    }}
                    onClick={() => setPickerSlot(slot)}
                    className={`rounded-2xl border p-4 flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      isCompatibleTarget
                        ? isHoveringThis
                          ? 'bg-[var(--gold2)]/18 border-dashed border-2 border-[var(--gold1)] scale-[1.01]'
                          : 'bg-[var(--gold2)]/10 border-dashed border-2 border-[var(--gold2)]/70'
                        : isIncompatibleTarget
                          ? 'bg-[var(--card)]/70 border-[var(--border-soft)] opacity-45'
                          : isSelectedSlotFilter || pickerSlot === slot
                            ? 'bg-[var(--card-hover)] border-[var(--gold1)]/75'
                            : 'bg-[var(--card)]/70 border-[var(--border-soft)] hover:border-[var(--gold2)]/45'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {eq ? (
                        <ShopItemArtwork
                          item={{
                            id: eq.id,
                            name: eq.name,
                            type: eq.type,
                            image: eq.image,
                            colors: RARITY_COLORS[eq.rarity] ?? RARITY_COLORS.common,
                          }}
                          className="w-12 h-12"
                        />
                      ) : (
                        <span
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                            isCompatibleTarget
                              ? 'bg-[var(--gold2)]/20 text-[var(--gold1)]'
                              : 'bg-[var(--surface)] text-[var(--muted)]'
                          }`}
                        >
                          <GoldIcon name={metaSlot.icon} className="w-5 h-5" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--gold-ink)]">
                          {metaSlot.label}
                        </div>
                        <div className="font-bold text-sm truncate">
                          {eq
                            ? eq.name
                            : isCompatibleTarget
                              ? 'Drop to Equip'
                              : 'Tap to Equip'}
                        </div>
                        {dragDeltas.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[length:var(--fs-2xs)] font-bold uppercase tabular-nums">
                            {dragDeltas.map((d) => (
                              <span
                                key={d.stat}
                                className={d.delta > 0 ? 'text-[var(--ok)]' : 'text-[var(--bad)]'}
                              >
                                {d.delta > 0 ? `+${d.delta}` : d.delta} {d.stat}
                              </span>
                            ))}
                          </div>
                        ) : eq?.statBonuses ? (
                          <div className="text-[length:var(--fs-2xs)] text-[var(--muted)] truncate mt-0.5 uppercase">
                            {Object.entries(eq.statBonuses)
                              .filter(([, v]) => Number(v) > 0)
                              .slice(0, 3)
                              .map(([k, v]) => `+${v} ${k}`)
                              .join(' · ')}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    {eq && (
                      <button
                        type="button"
                        disabled={busyKeys.has(unequipKey)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleItemAction(unequipKey, () => onUnequipSlot(slot));
                        }}
                        className="btn-outline-gold px-3 py-1 text-[length:var(--fs-2xs)] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {busyKeys.has(unequipKey) ? '...' : 'Unequip'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Engraved + Frosted Glass Inventory Summary -> Launches Interactive Adventure Box */}
          <section
            aria-labelledby="profile-bag-heading"
            onDragOver={(e) => {
              if (draggingEquippedSlot) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setHoveredBagDrop(true);
              }
            }}
            onDragLeave={() => setHoveredBagDrop(false)}
            onDrop={async (e) => {
              e.preventDefault();
              setHoveredBagDrop(false);
              const slotToRemove = draggingEquippedSlot;
              setDraggingEquippedSlot(null);
              if (slotToRemove) {
                await handleItemAction(`unequip:${slotToRemove}`, () => onUnequipSlot(slotToRemove));
              }
            }}
            className={`rounded-3xl border backdrop-blur-md transition-all p-5 sm:p-6 ${
              draggingEquippedSlot
                ? hoveredBagDrop
                  ? 'border-2 border-dashed border-[var(--gold1)] bg-[var(--gold2)]/12'
                  : 'border-2 border-dashed border-[var(--gold2)]/60 bg-white/[0.04]'
                : 'bg-[var(--panel)]/85 border-white/[0.08]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <div className="text-[length:var(--fs-2xs)] font-extrabold uppercase tracking-[0.16em] text-[var(--gold1)]">
                  Hunter Armory &amp; Storage
                </div>
                <h2 id="profile-bag-heading" className="text-lg sm:text-xl font-extrabold text-white">
                  Inventory Summary
                </h2>
                <p className="text-xs text-white/55">
                  {enrichedInventory.reduce((acc, i) => acc + Math.max(1, i.qty), 0).toLocaleString('en-US')} items in Bag ·{' '}
                  {enrichedChest.reduce((acc, i) => acc + Math.max(1, i.qty), 0).toLocaleString('en-US')} stored in Adventure Chest
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenShop && (
                  <button
                    type="button"
                    onClick={onOpenShop}
                    className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.09] text-xs font-semibold text-white/80 cursor-pointer transition-colors"
                  >
                    Shop
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAdventureBoxOpen(true)}
                  className="btn-gold px-4 py-2 text-xs cursor-pointer inline-flex items-center gap-2"
                >
                  <GoldIcon name="gem" className="w-3.5 h-3.5" />
                  Open Adventure Box
                </button>
              </div>
            </div>

            {/* Rarity & Category Summary Metrics */}
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-[var(--panel)]/85 border border-white/[0.06] px-4 py-3">
                <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-white/45">Bag Stacks</div>
                <div className="text-base font-extrabold text-white tabular-nums mt-0.5">
                  {enrichedInventory.length}
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--panel)]/85 border border-white/[0.06] px-4 py-3">
                <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-white/45">Adventure Chest</div>
                <div className="text-base font-extrabold text-[var(--gold1)] tabular-nums mt-0.5">
                  {enrichedChest.length}
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--panel)]/85 border border-white/[0.06] px-4 py-3">
                <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-white/45">Mythic / Leg.</div>
                <div className="text-base font-extrabold text-white tabular-nums mt-0.5">
                  {(raritySummary.mythic ?? 0) + (raritySummary.legendary ?? 0) + (raritySummary.divine ?? 0)}
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--panel)]/85 border border-white/[0.06] px-4 py-3">
                <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-white/45">Equipped Slots</div>
                <div className="text-base font-extrabold text-white tabular-nums mt-0.5">
                  {Object.values(state.equippedGear).filter(Boolean).length} / {armorSlotKeys.length}
                </div>
              </div>
            </div>

            {/* Compact Thumbnail Strip Preview */}
            {enrichedInventory.length > 0 || enrichedChest.length > 0 ? (
              <div className="mt-4 pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {enrichedInventory.slice(0, 6).map((stack, i) => (
                    <button
                      key={`${stack.instanceId ?? stack.id}_${i}`}
                      type="button"
                      onClick={() => setAdventureBoxOpen(true)}
                      title={`${stack.name} (×${stack.qty})`}
                      className="relative group rounded-2xl bg-[var(--panel)] border border-white/[0.07] hover:border-[color-mix(in_srgb,var(--gold2)_45%,transparent)] p-2 cursor-pointer transition-colors"
                    >
                      <ShopItemArtwork
                        item={{
                          id: stack.id,
                          name: stack.name,
                          type: stack.type,
                          image: stack.image,
                          colors: RARITY_COLORS[stack.rarity] ?? RARITY_COLORS.common,
                        }}
                        className="w-10 h-10"
                      />
                      {stack.qty > 1 && (
                        <span className="absolute -bottom-1 -right-1 px-2 py-0.2 rounded-full bg-[var(--gold2)] text-[#0b0a07] text-[length:var(--fs-2xs)] font-extrabold tabular-nums">
                          {stack.qty}
                        </span>
                      )}
                    </button>
                  ))}
                  {enrichedInventory.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setAdventureBoxOpen(true)}
                      className="h-12 px-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-bold text-white/70 cursor-pointer"
                    >
                      +{enrichedInventory.length - 6} more
                    </button>
                  )}
                </div>

                <span className="text-[length:var(--fs-2xs)] text-white/45">
                  Drag items between your Bag &amp; Adventure Chest inside the Adventure Box.
                </span>
              </div>
            ) : (
              <div className="mt-4 pt-4 border-t border-white/[0.06] text-xs text-white/45">
                Your Bag &amp; Adventure Chest are empty. Visit the Shop to pick up weapons, armor, or potions.
              </div>
            )}
          </section>
          </FadeUp>

          {/* Interactive Adventure Box Modal (Bag <-> Adventure Chest Drag-and-Drop + Quick Transfers) */}
          <dialog
            ref={adventureBoxDialogRef}
            aria-label="Adventure Box Inventory & Storage"
            className="gold-dialog max-w-5xl w-[min(96vw,1040px)] bg-[var(--panel)]/95 backdrop-blur-xl border border-white/[0.1]"
            onClick={(e) => {
              if (e.target === adventureBoxDialogRef.current) setAdventureBoxOpen(false);
            }}
            onCancel={(e) => {
              e.preventDefault();
              setAdventureBoxOpen(false);
            }}
          >
            {adventureBoxOpen && (() => {
              const handleBoxMove = async (
                direction: 'to_chest' | 'to_bag',
                item: InventoryStack,
                qty: number
              ) => {
                if (!onTransferAdventureBox) return;
                const key = getInventoryItemKey(item);
                setBoxBusyKey(`${direction}:${key}`);
                try {
                  await onTransferAdventureBox(direction, item, qty);
                } finally {
                  setBoxBusyKey(null);
                }
              };

              const filterBoxList = (list: InventoryStack[]) =>
                list.filter((stack) => {
                  const slotNorm = normalizeEquipSlot(stack.slot, stack.type);
                  if (slotFilter) return slotNorm === slotFilter;
                  if (invFilter === 'armor') {
                    return (
                      slotNorm === 'helmet' ||
                      slotNorm === 'chestplate' ||
                      slotNorm === 'boots' ||
                      slotNorm === 'offhand'
                    );
                  }
                  if (invFilter === 'weapons') return slotNorm === 'weapon' || slotNorm === 'tool';
                  if (invFilter === 'consumables') return !slotNorm;
                  return true;
                });

              const bagList = filterBoxList(enrichedInventory);
              const chestList = filterBoxList(enrichedChest);

              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[length:var(--fs-2xs)] font-extrabold uppercase tracking-[0.16em] text-[var(--gold1)]">
                        Drag &amp; Drop Storage Vault
                      </div>
                      <h3 className="text-lg sm:text-xl font-extrabold text-white">
                        Adventure Box
                      </h3>
                      <p className="text-xs text-white/50">
                        Drag items between your Carried Bag and Adventure Chest, or tap transfer arrows.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-full bg-white/[0.04] border border-white/[0.08]">
                        {(
                          [
                            ['all', 'All'],
                            ['armor', 'Armor'],
                            ['weapons', 'Weapons'],
                            ['consumables', 'Potions'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              setInvFilter(id);
                              setSlotFilter(null);
                            }}
                            className={`px-3 py-1 rounded-full text-[length:var(--fs-2xs)] font-bold cursor-pointer whitespace-nowrap ${
                              invFilter === id && !slotFilter
                                ? 'gold-fill'
                                : 'text-white/60 hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setAdventureBoxOpen(false)}
                        aria-label="Close Adventure Box"
                        className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-white cursor-pointer"
                      >
                        <GoldIcon name="close" className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Left Pane: Carried Inventory Bag */}
                    <div
                      onDragOver={(e) => {
                        if (boxDragItem?.source === 'chest' || e.dataTransfer.types.includes('text/plain')) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          setBagBoxDropActive(true);
                        }
                      }}
                      onDragLeave={() => setBagBoxDropActive(false)}
                      onDrop={async (e) => {
                        e.preventDefault();
                        setBagBoxDropActive(false);
                        const payload = boxDragItem;
                        setBoxDragItem(null);
                        if (payload?.source === 'chest') {
                          await handleBoxMove('to_bag', payload.item, 1);
                        }
                      }}
                      className={`rounded-2xl border p-4 sm:p-4 flex flex-col min-h-[280px] max-h-[58vh] transition-colors ${
                        bagBoxDropActive
                          ? 'bg-[var(--gold2)]/12 border-2 border-dashed border-[var(--gold1)]'
                          : 'bg-[var(--panel)] border-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.06]">
                        <div>
                          <div className="text-xs font-extrabold text-white">Carried Bag</div>
                          <div className="text-[length:var(--fs-2xs)] text-white/45">
                            Ready to equip or use · Drag from Chest to withdraw
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[var(--gold1)] tabular-nums">
                          {bagList.length} stacks
                        </span>
                      </div>

                      <div className="flex-1 overflow-y-auto pt-3 space-y-2 pr-1">
                        {bagList.length === 0 ? (
                          <div className="py-12 text-center text-xs text-white/40">
                            Bag has no matching items. Drop items here from your Adventure Chest.
                          </div>
                        ) : (
                          bagList.map((stack, idx) => {
                            const resolvedSlot = normalizeEquipSlot(stack.slot, stack.type);
                            const instanceKey = stack.instanceId ?? stack.id;
                            const equipKey = `equip:${instanceKey}`;
                            const useKey = `use:${instanceKey}`;
                            const itemKey = getInventoryItemKey(stack);
                            const canEquip = Boolean(resolvedSlot && instanceKey);
                            const movingThis = boxBusyKey === `to_chest:${itemKey}`;

                            return (
                              <div
                                key={`${itemKey}_${idx}`}
                                draggable
                                onDragStart={(e) => {
                                  setBoxDragItem({ source: 'bag', item: stack });
                                  e.dataTransfer.effectAllowed = 'move';
                                  e.dataTransfer.setData('text/plain', itemKey);
                                }}
                                onDragEnd={() => {
                                  setBoxDragItem(null);
                                  setChestBoxDropActive(false);
                                }}
                                className="rounded-xl bg-white/[0.03] hover:bg-white/[0.055] border border-white/[0.07] p-3 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <ShopItemArtwork
                                    item={{
                                      id: stack.id,
                                      name: stack.name,
                                      type: stack.type,
                                      image: stack.image,
                                      colors: RARITY_COLORS[stack.rarity] ?? RARITY_COLORS.common,
                                    }}
                                    className="w-10 h-10 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-bold text-white truncate">
                                        {stack.name}
                                      </span>
                                      <span className="text-[length:var(--fs-2xs)] font-extrabold text-[var(--gold1)] tabular-nums shrink-0">
                                        ×{stack.qty}
                                      </span>
                                    </div>
                                    <div className="text-[length:var(--fs-2xs)] text-white/45 capitalize truncate">
                                      {stack.rarity}
                                      {resolvedSlot ? ` · ${SLOT_META[resolvedSlot]?.label ?? resolvedSlot}` : ''}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {canEquip && (
                                    <button
                                      type="button"
                                      disabled={busyKeys.has(equipKey)}
                                      onClick={() =>
                                        handleItemAction(equipKey, () => onEquipItem(stack, resolvedSlot!))
                                      }
                                      className="px-3 py-1 rounded-lg bg-[var(--gold2)]/20 hover:bg-[var(--gold2)]/30 border border-[var(--gold1)]/35 text-[length:var(--fs-2xs)] font-bold text-[var(--gold1)] cursor-pointer disabled:opacity-50"
                                    >
                                      {busyKeys.has(equipKey) ? '...' : 'Equip'}
                                    </button>
                                  )}
                                  {stack.type === 'consumable' && stack.instanceId && (
                                    <button
                                      type="button"
                                      disabled={busyKeys.has(useKey)}
                                      onClick={() => handleItemAction(useKey, () => onUseItem(stack))}
                                      className="px-3 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-[length:var(--fs-2xs)] font-bold text-white cursor-pointer disabled:opacity-50"
                                    >
                                      Use
                                    </button>
                                  )}
                                  {onTransferAdventureBox && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={movingThis}
                                        onClick={() => void handleBoxMove('to_chest', stack, 1)}
                                        title="Store 1 in Adventure Chest"
                                        className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[length:var(--fs-2xs)] font-bold text-white/85 cursor-pointer disabled:opacity-50"
                                      >
                                        {movingThis ? '...' : 'Chest →'}
                                      </button>
                                      {stack.qty > 1 && (
                                        <button
                                          type="button"
                                          disabled={movingThis}
                                          onClick={() => void handleBoxMove('to_chest', stack, stack.qty)}
                                          title="Store full stack in Adventure Chest"
                                          className="px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-[length:var(--fs-2xs)] font-bold text-white/65 cursor-pointer disabled:opacity-50"
                                        >
                                          All
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Right Pane: Adventure Chest */}
                    <div
                      onDragOver={(e) => {
                        if (boxDragItem?.source === 'bag' || e.dataTransfer.types.includes('text/plain')) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          setChestBoxDropActive(true);
                        }
                      }}
                      onDragLeave={() => setChestBoxDropActive(false)}
                      onDrop={async (e) => {
                        e.preventDefault();
                        setChestBoxDropActive(false);
                        const payload = boxDragItem;
                        setBoxDragItem(null);
                        if (payload?.source === 'bag') {
                          await handleBoxMove('to_chest', payload.item, 1);
                        }
                      }}
                      className={`rounded-2xl border p-4 sm:p-4 flex flex-col min-h-[280px] max-h-[58vh] transition-colors ${
                        chestBoxDropActive
                          ? 'bg-[var(--gold2)]/12 border-2 border-dashed border-[var(--gold1)]'
                          : 'bg-[var(--panel)] border-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.06]">
                        <div>
                          <div className="text-xs font-extrabold text-[var(--gold1)]">Adventure Chest</div>
                          <div className="text-[length:var(--fs-2xs)] text-white/45">
                            Safe vault storage · Drag items from Bag to deposit
                          </div>
                        </div>
                        <span className="text-xs font-bold text-white/75 tabular-nums">
                          {chestList.length} stacks
                        </span>
                      </div>

                      <div className="flex-1 overflow-y-auto pt-3 space-y-2 pr-1">
                        {chestList.length === 0 ? (
                          <div className="py-12 text-center text-xs text-white/40">
                            Adventure Chest is empty. Drag gear or potions here to store them safely.
                          </div>
                        ) : (
                          chestList.map((stack, idx) => {
                            const resolvedSlot = normalizeEquipSlot(stack.slot, stack.type);
                            const itemKey = getInventoryItemKey(stack);
                            const movingThis = boxBusyKey === `to_bag:${itemKey}`;

                            return (
                              <div
                                key={`${itemKey}_chest_${idx}`}
                                draggable
                                onDragStart={(e) => {
                                  setBoxDragItem({ source: 'chest', item: stack });
                                  e.dataTransfer.effectAllowed = 'move';
                                  e.dataTransfer.setData('text/plain', itemKey);
                                }}
                                onDragEnd={() => {
                                  setBoxDragItem(null);
                                  setBagBoxDropActive(false);
                                }}
                                className="rounded-xl bg-white/[0.03] hover:bg-white/[0.055] border border-white/[0.07] p-3 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <ShopItemArtwork
                                    item={{
                                      id: stack.id,
                                      name: stack.name,
                                      type: stack.type,
                                      image: stack.image,
                                      colors: RARITY_COLORS[stack.rarity] ?? RARITY_COLORS.common,
                                    }}
                                    className="w-10 h-10 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-bold text-white truncate">
                                        {stack.name}
                                      </span>
                                      <span className="text-[length:var(--fs-2xs)] font-extrabold text-[var(--gold1)] tabular-nums shrink-0">
                                        ×{stack.qty}
                                      </span>
                                    </div>
                                    <div className="text-[length:var(--fs-2xs)] text-white/45 capitalize truncate">
                                      {stack.rarity}
                                      {resolvedSlot ? ` · ${SLOT_META[resolvedSlot]?.label ?? resolvedSlot}` : ''}
                                    </div>
                                  </div>
                                </div>

                                {onTransferAdventureBox && (
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      disabled={movingThis}
                                      onClick={() => void handleBoxMove('to_bag', stack, 1)}
                                      title="Move 1 back to Bag"
                                      className="px-3 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-[length:var(--fs-2xs)] font-bold text-white cursor-pointer disabled:opacity-50"
                                    >
                                      {movingThis ? '...' : '← Bag'}
                                    </button>
                                    {stack.qty > 1 && (
                                      <button
                                        type="button"
                                        disabled={movingThis}
                                        onClick={() => void handleBoxMove('to_bag', stack, stack.qty)}
                                        title="Withdraw full stack"
                                        className="px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-[length:var(--fs-2xs)] font-bold text-white/70 cursor-pointer disabled:opacity-50"
                                      >
                                        All
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </dialog>

          {/* Mobile & Desktop Slot Picker Drawer/Dialog with Stat-Delta Comparison */}
          <dialog
            ref={slotPickerDialogRef}
            aria-label="Armor set slot picker"
            className="gold-dialog gold-sheet-dialog max-w-lg"
            onClick={(e) => {
              if (e.target === slotPickerDialogRef.current) setPickerSlot(null);
            }}
            onCancel={(e) => {
              e.preventDefault();
              setPickerSlot(null);
            }}
          >
            {pickerSlot && (() => {
              const metaSlot = SLOT_META[pickerSlot] ?? { label: pickerSlot, icon: 'shield' as const };
              const rawEq = state.equippedGear[pickerSlot];
              const eq = rawEq ? resolveInventoryStackWithCatalog(rawEq, shopItems) : null;
              const candidates = enrichedInventory.filter(
                (st) => canDropItemOnSlot(st, pickerSlot, shopItems).allowed
              );

              return (
                <div className="space-y-4">
                  <div className="sm:hidden flex justify-center -mt-2 pb-1">
                    <span className="w-10 h-1 rounded-full bg-white/20" aria-hidden="true" />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-[var(--surface)] border border-[var(--gold2)]/40 flex items-center justify-center text-[var(--gold-ink)]">
                        <GoldIcon name={metaSlot.icon} className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--gold-ink)]">
                          Choose Gear For
                        </div>
                        <h3 className="text-lg font-extrabold leading-tight">{metaSlot.label}</h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPickerSlot(null)}
                      aria-label="Close slot picker"
                      className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center cursor-pointer"
                    >
                      <GoldIcon name="close" className="w-4 h-4" />
                    </button>
                  </div>

                  {eq && (
                    <div className="rounded-2xl bg-[var(--surface)] border border-[var(--gold2)]/45 p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <ShopItemArtwork
                          item={{
                            id: eq.id,
                            name: eq.name,
                            type: eq.type,
                            image: eq.image,
                            colors: RARITY_COLORS[eq.rarity] ?? RARITY_COLORS.common,
                          }}
                          className="w-11 h-11 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-[length:var(--fs-2xs)] font-extrabold uppercase tracking-wider text-[var(--gold1)]">
                            Currently Equipped
                          </div>
                          <div className="text-sm font-bold truncate">{eq.name}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyKeys.has(`unequip:${pickerSlot}`)}
                        onClick={async () => {
                          await handleItemAction(`unequip:${pickerSlot}`, () => onUnequipSlot(pickerSlot));
                          setPickerSlot(null);
                        }}
                        className="btn-outline-gold px-3 py-2 text-xs cursor-pointer shrink-0"
                      >
                        {busyKeys.has(`unequip:${pickerSlot}`) ? '...' : 'Unequip'}
                      </button>
                    </div>
                  )}

                  <div className="space-y-2 max-h-[48vh] overflow-y-auto pr-1">
                    <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--muted)]">
                      Compatible in Inventory ({candidates.length})
                    </div>
                    {candidates.length === 0 ? (
                      <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] p-5 text-center space-y-2">
                        <p className="text-xs text-[var(--muted)]">
                          No compatible {metaSlot.label.toLowerCase()} gear in your inventory bag.
                        </p>
                        {onOpenShop && (
                          <button
                            type="button"
                            onClick={() => {
                              setPickerSlot(null);
                              onOpenShop();
                            }}
                            className="btn-outline-gold px-4 py-2 text-xs cursor-pointer"
                          >
                            Browse Shop →
                          </button>
                        )}
                      </div>
                    ) : (
                      candidates.map((cand, cIdx) => {
                        const instanceKey = cand.instanceId ?? cand.id;
                        const equipKey = `equip:${instanceKey}`;
                        const deltas = computeEquipStatDelta(cand, eq);
                        return (
                          <div
                            key={`${instanceKey}_${cIdx}`}
                            className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-3 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <ShopItemArtwork
                                item={{
                                  id: cand.id,
                                  name: cand.name,
                                  type: cand.type,
                                  image: cand.image,
                                  colors: RARITY_COLORS[cand.rarity] ?? RARITY_COLORS.common,
                                }}
                                className="w-11 h-11 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-sm truncate">{cand.name}</div>
                                {deltas.length > 0 ? (
                                  <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[length:var(--fs-2xs)] font-extrabold uppercase tabular-nums">
                                    {deltas.map((d) => (
                                      <span
                                        key={d.stat}
                                        className={
                                          d.delta > 0
                                            ? 'text-[var(--ok)]'
                                            : d.delta < 0
                                              ? 'text-[var(--bad)]'
                                              : 'text-[var(--muted)]'
                                        }
                                      >
                                        {d.delta > 0 ? `+${d.delta}` : d.delta} {d.stat}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="text-[length:var(--fs-2xs)] text-[var(--muted)] capitalize">
                                    {cand.rarity}
                                  </div>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyKeys.has(equipKey)}
                              onClick={async () => {
                                await handleItemAction(equipKey, () => onEquipItem(cand, pickerSlot));
                                setPickerSlot(null);
                              }}
                              className="btn-gold px-4 py-2 text-xs cursor-pointer shrink-0"
                            >
                              {busyKeys.has(equipKey) ? '...' : eq ? 'Swap' : 'Equip'}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })()}
          </dialog>
        </div>
      )}

      {subTab === 'style' && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 space-y-5">
          {topControls(false)}
          <StyleStudio
            state={state}
            rankings={rankings}
            isTopTen={isTopTen}
            savedCosmetics={state.uid ? playerStyles[state.uid] : undefined}
            onSaveCosmetics={onSaveCosmetics}
            onResetCosmetics={onResetCosmetics}
            onPreviewThemeChange={onPreviewThemeChange}
            onOpenPremium={onOpenPremium}
            onToast={onToast}
          />
        </div>
      )}

      {subTab === 'settings' && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
          {state.signedIn ? (
            topControls(false)
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-bold text-[var(--ink)] cursor-pointer transition-colors"
                >
                  <GoldIcon name="back" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
                  Back
                </button>
                <span className="px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--gold2)]/35 text-[length:var(--fs-2xs)] font-bold text-[var(--gold-ink)] inline-flex items-center gap-2">
                  <GoldIcon name="sliders" className="w-3.5 h-3.5" />
                  App Settings
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangeSubTab('style')}
                  className="px-4 py-2 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-bold text-[var(--ink)] cursor-pointer whitespace-nowrap"
                >
                  Try Style Studio
                </button>
                {onOpenLogin && (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                  >
                    Sign in
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="space-y-6">
          {/* PFP & Banner Appearance Editor (Signed in) */}
          {state.signedIn && (
          <section aria-labelledby="appearance-heading" className="space-y-4">
            <h2 id="appearance-heading" className="text-lg font-extrabold">
              Profile Avatar &amp; Banner
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Avatar Editor */}
              <div className="rounded-3xl bg-[var(--card)]/75 border border-[var(--border-soft)] p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-12 h-12 rounded-full overflow-hidden ring-1 ring-[var(--gold2)]/60 shrink-0 flex items-center justify-center font-extrabold text-sm text-[var(--gold-text)]"
                      style={{
                        background:
                          'var(--gold2)',
                      }}
                    >
                      <PlayerAvatarImg src={state.pfpUrl} name={displayName} />
                    </div>
                    <div>
                      <div className="font-bold text-sm">Profile Picture</div>
                      <div className="text-xs text-[var(--muted)]">Upload or choose preset</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="btn-outline-gold px-3 py-2 text-xs cursor-pointer whitespace-nowrap">
                      Upload
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        onChange={(e) => handleFilePick('pfp', e.currentTarget)}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => onUpdateMedia('pfp', null)}
                      className="px-3 py-2 rounded-full bg-[var(--surface)] border border-[var(--border-soft)] text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={pfpDraft}
                    onChange={(e) => setPfpDraft(e.target.value)}
                    placeholder="https://..."
                    aria-label="Profile Picture URL"
                    className="flex-1 px-4 py-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] text-xs text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleApplyMediaUrl('pfp', pfpDraft)}
                    className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {PFP_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateMedia('pfp', preset.url)}
                      className={`flex items-center gap-2 pr-3 pl-1 py-1 rounded-full text-xs font-semibold cursor-pointer border ${
                        state.pfpUrl === preset.url
                          ? 'gold-fill border-transparent'
                          : 'bg-[var(--surface)] border-[var(--border-soft)] text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover"
                      />
                      <span>{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Banner Editor */}
              <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm">Profile Banner</div>
                    <div className="text-xs text-[var(--muted)]">Header backdrop artwork</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="btn-outline-gold px-3 py-2 text-xs cursor-pointer whitespace-nowrap">
                      Upload
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        onChange={(e) => handleFilePick('banner', e.currentTarget)}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => onUpdateMedia('banner', null)}
                      className="px-3 py-2 rounded-full bg-[var(--surface)] border border-[var(--border-soft)] text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={bannerDraft}
                    onChange={(e) => setBannerDraft(e.target.value)}
                    placeholder="https://..."
                    aria-label="Profile Banner URL"
                    className="flex-1 px-4 py-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] text-xs text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleApplyMediaUrl('banner', bannerDraft)}
                    className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {BANNER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateMedia('banner', preset.url)}
                      className={`relative h-12 rounded-xl overflow-hidden text-left cursor-pointer ${
                        state.bannerUrl === preset.url
                          ? 'ring-2 ring-[var(--gold1)]'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                      <span className="absolute bottom-1 left-2 right-1 text-[length:var(--fs-2xs)] font-bold text-white truncate">
                        {preset.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
          )}

          {/* Profile Info & Display Settings */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section
              aria-labelledby="player-settings-heading"
              className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 space-y-4"
            >
              <h2 id="player-settings-heading" className="text-lg font-extrabold">
                {state.signedIn ? 'Profile & Display' : 'Display & Navigation'}
              </h2>

              <div className="space-y-4">
                {state.signedIn && (
                  <>
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="set-name" className="text-sm font-semibold">
                    Display name
                  </label>
                  <input
                    id="set-name"
                    type="text"
                    maxLength={20}
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="w-48 px-3 py-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] text-sm text-[var(--ink)]"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="set-bio" className="block text-sm font-semibold">
                    Bio
                  </label>
                  <textarea
                    id="set-bio"
                    rows={2}
                    maxLength={120}
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] text-sm text-[var(--ink)] resize-none"
                  />
                </div>

                <button
                  type="button"
                  disabled={savingProfileText}
                  onClick={async () => {
                    const cleanName = nameDraft.trim();
                    if (cleanName.length < 2) {
                      onToast('Display name must be at least 2 characters.');
                      return;
                    }
                    setSavingProfileText(true);
                    try {
                      await onSaveProfileText({ name: cleanName, bio: bioDraft.trim() });
                    } finally {
                      setSavingProfileText(false);
                    }
                  }}
                  className="btn-gold px-4 py-2 text-xs cursor-pointer disabled:opacity-50"
                >
                  {savingProfileText ? 'Saving…' : 'Save changes'}
                </button>
                  </>
                )}

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold">Reduce motion</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.reduceMotion}
                    aria-label="Reduce motion"
                    onClick={() =>
                      onUpdateSettings({ reduceMotion: !state.settings.reduceMotion })
                    }
                    className="tg-switch"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--border-soft)]">
                  <div>
                    <div className="text-sm font-semibold text-[var(--ink)]">Floating bottom bar</div>
                    <div className="text-[length:var(--fs-2xs)] text-[var(--muted)]">
                      Float mobile navigation pill and hide on scroll; turn off for a fixed bottom dock.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.floatingNavBar}
                    aria-label="Floating bottom bar"
                    onClick={() =>
                      onUpdateSettings({ floatingNavBar: !state.settings.floatingNavBar })
                    }
                    className="tg-switch shrink-0"
                  />
                </div>
              </div>
            </section>

            <section
              aria-labelledby="account-session-heading"
              className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <h2 id="account-session-heading" className="text-lg font-extrabold">
                  Account &amp; Sync
                </h2>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  {state.signedIn
                    ? 'Your character inventory, currency, quests, and standings stay synced with your WhatsApp hunter account.'
                    : 'Sign in with your WhatsApp hunter account to sync your character, inventory, quests, and profile customization.'}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {state.signedIn ? (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleSyncAccount}
                      className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      Refresh Sync
                    </button>
                  ) : (
                    onOpenLogin && (
                      <button
                        type="button"
                        onClick={onOpenLogin}
                        className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                      >
                        Sign in with WhatsApp
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={onOpenPremium}
                    className="px-4 py-2 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-bold text-[var(--gold-ink)] cursor-pointer whitespace-nowrap"
                  >
                    Membership &amp; Pricing →
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-soft)] flex items-center justify-between gap-3">
                <span className="text-xs text-[var(--muted)]">
                  {state.signedIn ? 'Signed in via WhatsApp OTP' : 'Browsing as guest'}
                </span>
                {state.signedIn ? (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                  >
                    Sign out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onChangeSubTab('style')}
                    className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                  >
                    Style Studio
                  </button>
                )}
              </div>
            </section>
          </div>

          {/* Chat, Privacy & Notifications Suite */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section
              aria-labelledby="chat-privacy-heading"
              className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 space-y-4"
            >
              <div>
                <h2 id="chat-privacy-heading" className="text-lg font-extrabold text-[var(--ink)]">
                  Chat &amp; DM Privacy
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  Control who can message you, visual density, formatting, and content filtering.
                </p>
              </div>

              {firebaseUser && !firebaseUser.isAnonymous ? (
                <div
                  role="status"
                  className="rounded-2xl bg-[var(--panel2)] border border-[var(--border-soft)] p-4 flex flex-wrap items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-[var(--gold-ink)] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="text-xs leading-relaxed">
                      <div className="font-bold text-[var(--ink)]">
                        Cloud Chat linked to Google
                      </div>
                      <p className="text-[var(--muted)] mt-0.5">
                        Signed in as{' '}
                        <span className="text-[var(--ink)] font-semibold">
                          {firebaseUser.email || 'Google account'}
                        </span>
                        . Your DMs and blocked list follow this Google account across devices.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void signOutFirebase()
                        .then(() => onToast('Signed out of Google Cloud Chat.'))
                        .catch(() => onToast('Couldn’t sign out right now. Check your connection and try again.'));
                    }}
                    className="btn-outline-gold px-3 py-2 text-[length:var(--fs-2xs)] font-bold cursor-pointer shrink-0"
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <div
                  role="note"
                  aria-label="Anonymous chat storage warning"
                  className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-4 space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="text-xs leading-relaxed">
                      <div className="font-bold text-amber-300">
                        Chats &amp; DMs won&apos;t save across devices
                      </div>
                      <p className="text-[var(--muted)] mt-0.5">
                        Cloud Chat signs you in automatically as an anonymous guest so no Google account is required.{' '}
                        <strong className="text-[var(--ink)] font-semibold">
                          Your private DM history and blocked list stay on this device only and will be lost if you uninstall the app, clear app data, or switch phones.
                        </strong>{' '}
                        Public Global Realm and Guild chats remain saved.
                      </p>
                    </div>
                  </div>
                  <div className="pl-6">
                    <button
                      type="button"
                      onClick={() => {
                        void signInWithGoogleForFirebase()
                          .then(() => onToast('Cloud Chat connected with Google!'))
                          .catch((err) => {
                            const msg =
                              err instanceof Error
                                ? err.message
                                : 'Unable to sign in with Google.';
                            onToast(msg);
                          });
                      }}
                      className="btn-outline-gold px-3 py-2 text-[length:var(--fs-2xs)] font-bold cursor-pointer"
                    >
                      Optional: Sign in with Google
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-[var(--ink)]">Allow Private DMs</div>
                    <div className="text-[length:var(--fs-2xs)] text-[var(--muted)]">
                      When off, random hunters see that your DMs are closed.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.allowPrivateDms}
                    aria-label="Allow Private DMs"
                    onClick={() =>
                      onUpdateSettings({ allowPrivateDms: !state.settings.allowPrivateDms })
                    }
                    className="tg-switch"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--border-soft)]">
                  <span className="text-sm font-semibold text-[var(--ink)]">Chat Visual Theme</span>
                  <div className="inline-flex p-1 rounded-full bg-[var(--surface)] border border-[var(--border-soft)]">
                    {(
                      [
                        ['glass', 'Glassmorphic'],
                        ['compact', 'Compact'],
                      ] as [ChatVisualStyle, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onUpdateSettings({ chatStyle: id })}
                        className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                          state.settings.chatStyle === id ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-[var(--ink)]">Discord Markdown &amp; Spoilers</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.enableMarkdown}
                    aria-label="Discord Markdown and Spoilers"
                    onClick={() =>
                      onUpdateSettings({ enableMarkdown: !state.settings.enableMarkdown })
                    }
                    className="tg-switch"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-[var(--ink)]">Jumbo Standalone Emotes</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.largeEmotes}
                    aria-label="Jumbo Standalone Emotes"
                    onClick={() => onUpdateSettings({ largeEmotes: !state.settings.largeEmotes })}
                    className="tg-switch"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-[var(--ink)]">Show Global Images</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.showChatImages}
                    aria-label="Show Global Images"
                    onClick={() =>
                      onUpdateSettings({ showChatImages: !state.settings.showChatImages })
                    }
                    className="tg-switch"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-[var(--ink)]">Blur Images Until Tapped</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.blurChatImages}
                    aria-label="Blur Images Until Tapped"
                    onClick={() =>
                      onUpdateSettings({ blurChatImages: !state.settings.blurChatImages })
                    }
                    className="tg-switch"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-[var(--ink)]">Enter Key Sends Message</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.enterToSend}
                    aria-label="Enter Key Sends Message"
                    onClick={() => onUpdateSettings({ enterToSend: !state.settings.enterToSend })}
                    className="tg-switch"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--border-soft)]">
                  <span className="text-sm font-semibold text-[var(--ink)]">Global Content Moderation</span>
                  <div className="inline-flex p-1 rounded-full bg-[var(--surface)] border border-[var(--border-soft)]">
                    {(['strict', 'standard', 'off'] as ChatModerationLevel[]).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => onUpdateSettings({ moderationFilter: lvl })}
                        className={`px-3 py-1 rounded-full text-xs font-bold capitalize cursor-pointer ${
                          state.settings.moderationFilter === lvl ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section
              aria-labelledby="notifications-blocked-heading"
              className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div>
                  <h2 id="notifications-blocked-heading" className="text-lg font-extrabold text-[var(--ink)]">
                    Notifications &amp; Blocked List
                  </h2>
                  <p className="text-xs text-[var(--muted)] mt-0.5">
                    Receive system notifications even when switching tabs or outside the app.
                  </p>
                </div>

                <div className="rounded-2xl bg-[var(--panel2)] border border-[var(--border-soft)] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[var(--ink)]">
                      System Alerts ({notifPerm === 'unsupported' ? 'Unsupported' : notifPerm})
                    </div>
                    <div className="text-[length:var(--fs-2xs)] text-[var(--muted)]">
                      {notifPerm === 'granted'
                        ? 'Outside-of-app alerts are active on this device.'
                        : 'Allow browser permission for background alerts.'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const next = await requestSystemNotificationPermission();
                          setNotifPerm(next);
                          if (next === 'granted') {
                            onUpdateSettings({ browserNotifications: true });
                            onToast('Outside-of-app notifications enabled.');
                          }
                        }}
                        className="btn-gold px-3 py-2 text-[length:var(--fs-2xs)] cursor-pointer"
                      >
                        Enable Alerts
                      </button>
                    )}
                    {notifPerm === 'granted' && (
                      <button
                        type="button"
                        onClick={() => {
                          void dispatchSystemNotification({
                            title: 'Astral Realm Comms',
                            body: 'Outside-of-app notifications are working properly.',
                            tag: 'astral-test-notif',
                            url: '/chat',
                          });
                        }}
                        className="px-3 py-2 rounded-xl bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[length:var(--fs-2xs)] font-semibold text-[var(--ink)] cursor-pointer"
                      >
                        Test Alert
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-[var(--ink)]">Outside-of-App Alerts</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.browserNotifications}
                    aria-label="Outside-of-App Alerts"
                    onClick={() =>
                      onUpdateSettings({
                        browserNotifications: !state.settings.browserNotifications,
                      })
                    }
                    className="tg-switch"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-[var(--ink)]">Soft Notification Chime</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.notificationSound}
                    aria-label="Soft Notification Chime"
                    onClick={() =>
                      onUpdateSettings({ notificationSound: !state.settings.notificationSound })
                    }
                    className="tg-switch"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--border-soft)]">
                  {(
                    [
                      ['notifyDms', 'DM Alerts'],
                      ['notifyMentions', '@Mention Alerts'],
                      ['notifyGuild', 'Guild Alerts'],
                      ['notifyGlobal', 'All Global Chat'],
                    ] as const
                  ).map(([field, label]) => (
                    <button
                      key={field}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ [field]: !state.settings[field] })
                      }
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        state.settings[field]
                          ? 'bg-[var(--gold2)]/15 border-[var(--gold1)]/45 text-[var(--gold-ink)]'
                          : 'bg-[var(--surface)] border-[var(--border-soft)] text-[var(--muted)]'
                      }`}
                    >
                      <span>{label}</span>
                      <span>{state.settings[field] ? 'On' : 'Off'}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-soft)] space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--ink)]">
                  <span>Blocked Hunters ({blockedUsers.length})</span>
                  <span className="text-[length:var(--fs-2xs)] font-normal text-[var(--muted)]">
                    Owners &amp; Mods are protected
                  </span>
                </div>
                {blockedUsers.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">No blocked hunters.</p>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-2 pr-1">
                    {blockedUsers.map((entry) => (
                      <div
                        key={entry.uid}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] px-3 py-2"
                      >
                        <span className="text-xs font-semibold text-[var(--ink)] truncate">
                          {entry.displayName}
                        </span>
                        <button
                          type="button"
                          disabled={!firebaseUser || unblockingUid === entry.uid}
                          onClick={async () => {
                            if (!firebaseUser) return;
                            setUnblockingUid(entry.uid);
                            try {
                              await unblockPlayerInFirestore(firebaseUser.uid, entry.uid);
                              onToast(`Unblocked ${entry.displayName}.`);
                            } catch (err) {
                              onToast(
                                err instanceof Error ? err.message : 'Couldn’t unblock hunter. Check your connection and try again.'
                              );
                            } finally {
                              setUnblockingUid(null);
                            }
                          }}
                          className="px-3 py-1 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[length:var(--fs-2xs)] font-bold text-[var(--ink)] cursor-pointer disabled:opacity-50"
                        >
                          {unblockingUid === entry.uid ? '...' : 'Unblock'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* App Brand Mark */}
          <section
            aria-label="Astral Fantasy Brand"
            className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <AstralBrandMark className="w-11 h-11 shrink-0" />
              <div>
                <div className="font-display text-base font-black text-[var(--ink)] tracking-tight">
                  Astral Fantasy
                </div>
                <div className="text-xs text-[var(--muted)] mt-0.5">
                  Astral Gaming · Synced Companion
                </div>
              </div>
            </div>
          </section>
          </div>
        </div>
      )}
    </div>
  );
}
