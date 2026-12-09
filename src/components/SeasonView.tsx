import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CharacterDetailInfo, CharacterEntry, SeasonEntry } from '../data/botData';
import {
  canSpinCharacter,
  formatSeasonTagline,
  formatTimeRemaining,
  getSpinConfirmationSummary,
  isCharacterClaimed,
  safeNumber,
  type PlayerState,
} from '../engine/gameRules';
import { fetchBotCharacterDetail } from '../services/botApi';
import { FadeUp } from './FadeUp';
import {
  CharacterPortraitImg,
  GoldIcon,
  PlayerAvatarImg,
  RegressorBackdropSlider,
} from './Icons';

interface SeasonViewProps {
  state: PlayerState;
  season?: SeasonEntry;
  seasonRoster: CharacterEntry[];
  characters: CharacterEntry[];
  initialCharacterId?: string | null;
  onClearInitialCharacter?: () => void;
  onSelectCharacterChange?: (characterId: string | null) => void;
  onSpinBanner: (
    characterId: string,
    count: number
  ) => Promise<{ won?: boolean; message?: string; rewardLabel?: string } | void>;
  onRequireLogin: () => void;
  onOpenPlayer: (uid: string) => void;
  onBack: () => void;
}

const RARITY_COLOR: Record<string, string> = {
  wisp: '#9A9283',
  spark: '#4FB3FF',
  kindled: '#FF8A3D',
  starlit: '#B084FF',
  ascendant: '#FF6FA5',
  radiant: '#F7DE86',
  boundless: '#FFE89E',
  divinity: '#F7DE86',
};

export function SeasonView({
  state,
  season,
  seasonRoster,
  characters,
  initialCharacterId,
  onClearInitialCharacter,
  onSelectCharacterChange,
  onSpinBanner,
  onRequireLogin,
  onOpenPlayer,
  onBack,
}: SeasonViewProps) {
  const [subTab, setSubTab] = useState<'season' | 'all' | 'pass'>('season');
  const [charSearch, setCharSearch] = useState('');
  const [selectedChar, setSelectedChar] = useState<CharacterEntry | null>(null);
  const [charDetail, setCharDetail] = useState<CharacterDetailInfo | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [spinningIds, setSpinningIds] = useState<Set<string>>(() => new Set());
  const [pendingSpinConfirm, setPendingSpinConfirm] = useState<{
    char: CharacterEntry;
    count: 1 | 5;
  } | null>(null);
  const [spinResult, setSpinResult] = useState<{
    won?: boolean;
    message: string;
    rewardLabel?: string;
  } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);

  const openCharacterModal = (char: CharacterEntry | null) => {
    setSelectedChar(char);
    onSelectCharacterChange?.(char?.id ?? null);
  };

  useEffect(() => {
    if (!initialCharacterId) return;
    const match =
      characters.find((c) => c.id === initialCharacterId) ??
      seasonRoster.find((c) => c.id === initialCharacterId);
    if (match) {
      setSelectedChar(match);
      onClearInitialCharacter?.();
    } else if (characters.length > 0 || seasonRoster.length > 0) {
      onClearInitialCharacter?.();
    }
  }, [characters, initialCharacterId, onClearInitialCharacter, seasonRoster]);

  const displayedCast = useMemo(() => {
    const baseList =
      subTab === 'all'
        ? characters
        : seasonRoster.length > 0
          ? seasonRoster
          : season?.id
            ? characters.filter((c) => c.seasonId === season.id)
            : characters;
    const q = charSearch.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.ability.toLowerCase().includes(q) ||
        c.rarity.toLowerCase().includes(q)
    );
  }, [charSearch, characters, season?.id, seasonRoster, subTab]);

  const openSpinBanners = useMemo(
    () => characters.filter((c) => canSpinCharacter(c, state.ownedCharacters)),
    [characters, state.ownedCharacters]
  );

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (selectedChar) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [selectedChar]);

  useEffect(() => {
    setSpinResult(null);
    if (!selectedChar) {
      setCharDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    fetchBotCharacterDetail(state.settings.botApiUrl, selectedChar.id)
      .then((res) => {
        if (active) setCharDetail(res);
      })
      .catch(() => {
        if (active) setCharDetail(null);
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedChar, state.settings.botApiUrl]);

  useEffect(() => {
    const dlg = confirmDialogRef.current;
    if (!dlg) return;
    if (pendingSpinConfirm) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [pendingSpinConfirm]);

  const requestSpin = (char: CharacterEntry, count: 1 | 5) => {
    if (!state.signedIn) {
      openCharacterModal(null);
      onRequireLogin();
      return;
    }
    if (spinningIds.has(char.id)) return;
    setPendingSpinConfirm({ char, count });
  };

  const executeConfirmedSpin = async (char: CharacterEntry, count: 1 | 5) => {
    if (spinningIds.has(char.id)) return;
    setPendingSpinConfirm(null);
    setSpinningIds((prev) => new Set(prev).add(char.id));
    try {
      const res = await onSpinBanner(char.id, count);
      if (res && (res.message || res.rewardLabel)) {
        setSpinResult({
          won: res.won,
          message: res.message ?? (res.won ? 'Character unlocked!' : 'Spin completed!'),
          rewardLabel: res.rewardLabel,
        });
      }
    } finally {
      setSpinningIds((prev) => {
        const next = new Set(prev);
        next.delete(char.id);
        return next;
      });
    }
  };

  return (
    <div className="space-y-6 pb-6">
      {/* Structured Full-Bleed Season Hero */}
      <section
        aria-label="Season header"
        className="w-full pt-14 sm:pt-16 pb-7 sm:pb-9 min-h-[280px] sm:min-h-[340px] flex items-end relative overflow-hidden border-b border-[var(--border-soft)]"
      >
        <RegressorBackdropSlider align="center" />

        <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <FadeUp immediate index={0} className="space-y-4 max-w-2xl">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold1)]">
                <span>{season ? `Season ${season.number} · ${season.tag}` : 'Active Season'}</span>
                {season?.remainingMs ? (
                  <span className="text-white/75 font-semibold tracking-normal normal-case tabular-nums">
                    · {formatTimeRemaining(season.remainingMs)}
                  </span>
                ) : null}
              </div>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                {season?.name ?? 'Season & Characters'}
              </h1>
              <p className="text-sm text-white/85 max-w-lg leading-snug drop-shadow-[0_1px_8px_rgba(0,0,0,0.8)]">
                {formatSeasonTagline(season?.description)}
              </p>
            </div>

            {state.signedIn && season && (
              <div className="space-y-2.5 max-w-xl">
                <div className="flex flex-wrap items-center gap-5 text-xs sm:text-sm tabular-nums">
                  <div>
                    <span className="text-white/70">Pass Tier </span>
                    <span className="font-extrabold text-[var(--gold1)]">
                      {season.playerTier ?? 0} / {season.tierCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-white/70">{season.currencyLabel} </span>
                    <span className="font-extrabold text-white">
                      {(season.playerPoints ?? 0).toLocaleString('en-US')}
                    </span>
                  </div>
                  <div>
                    <span className="text-white/70">Gems </span>
                    <span className="font-extrabold text-[var(--gold1)]">
                      {state.gems.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>

                <div className="h-2.5 theme-progress-track">
                  <div
                    className="theme-progress-fill"
                    style={{
                      width: `${Math.min(100, season.progressPercent ?? 0)}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </FadeUp>
        </div>
      </section>

      {/* Page Switcher Tabs */}
      <FadeUp index={1} className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
      <div>
        <div
          className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex p-1 rounded-xl bg-[var(--card)] border border-[var(--border-soft)]"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'season'}
            onClick={() => setSubTab('season')}
            className={`px-2.5 sm:px-4 py-2 rounded-full text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap text-center ${
              subTab === 'season' ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Season ({seasonRoster.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'all'}
            onClick={() => setSubTab('all')}
            className={`px-2.5 sm:px-4 py-2 rounded-full text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap text-center ${
              subTab === 'all' ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Characters ({characters.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'pass'}
            onClick={() => setSubTab('pass')}
            className={`px-2.5 sm:px-4 py-2 rounded-full text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap text-center ${
              subTab === 'pass' ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Pass ({season?.tiers.length ?? 0})
          </button>
        </div>
      </div>

      {subTab !== 'pass' ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs">
              <GoldIcon
                name={openSpinBanners.length > 0 ? 'sparkle' : 'lock'}
                className="w-4 h-4 text-[var(--gold-ink)]"
              />
              <span className="font-bold text-[var(--ink)]">
                {openSpinBanners.length > 0
                  ? `${openSpinBanners.length} Live Spin Banner${openSpinBanners.length > 1 ? 's' : ''} Open`
                  : state.signedIn
                    ? 'No open spin banners available right now'
                    : 'Sign in to check live spin eligibility'}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[var(--muted)] tabular-nums">
              {openSpinBanners.length} Open
            </span>
          </div>

          {openSpinBanners.length > 0 && (
            <section aria-labelledby="open-spins-heading" className="space-y-4">
              <h2
                id="open-spins-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]"
              >
                Open Spin Banners
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {openSpinBanners.map((c) => (
                  <div
                    key={c.id}
                    className="group relative aspect-[9/16] rounded-3xl overflow-hidden bg-[#000000]"
                  >
                    <CharacterPortraitImg src={c.image} alt={c.name} className="w-full h-full" />
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(0,0,0,0.18) 0%, transparent 35%, rgba(0,0,0,0.95) 100%)',
                      }}
                    />
                    <div className="absolute top-2.5 sm:top-3 left-2.5 sm:left-3 right-2.5 sm:right-3 flex items-center justify-between gap-1.5">
                      <span
                        className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider bg-black/70 backdrop-blur-sm whitespace-nowrap truncate min-w-0 leading-none"
                        style={{ color: RARITY_COLOR[c.rarity] ?? '#F7DE86' }}
                      >
                        {c.rarity}
                      </span>
                      {c.spinCost != null && (
                        <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold bg-black/75 text-[var(--gold-ink)] tabular-nums whitespace-nowrap shrink-0 leading-none">
                          {c.spinCost} {c.spinCurrency === 'solars' ? 'Solars' : 'Gems'}
                        </span>
                      )}
                    </div>

                    <div className="absolute inset-x-0 bottom-0 p-3.5 space-y-2.5">
                      <div>
                        <h3 className="text-base font-extrabold text-white leading-tight">
                          {c.name}
                        </h3>
                        <p className="text-[11px] text-white/75 line-clamp-1">{c.ability}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {(() => {
                          const isSpinning = spinningIds.has(c.id);
                          const unitCost = c.spinCost ?? 10;
                          const bal = c.spinCurrency === 'solars' ? state.solars : state.gems;
                          const canAfford1 = !state.signedIn || bal >= unitCost;
                          const canAfford5 = !state.signedIn || bal >= unitCost * 5;
                          return (
                            <>
                              <button
                                type="button"
                                disabled={isSpinning || !canAfford1}
                                onClick={() => requestSpin(c, 1)}
                                className="btn-outline-gold flex-1 py-1.5 text-xs cursor-pointer"
                              >
                                {isSpinning ? '...' : !canAfford1 ? `Need ${unitCost}` : 'Spin 1×'}
                              </button>
                              <button
                                type="button"
                                disabled={isSpinning || !canAfford5}
                                onClick={() => requestSpin(c, 5)}
                                className="btn-gold flex-1 py-1.5 text-xs cursor-pointer"
                              >
                                {isSpinning ? '...' : 'Spin 5×'}
                              </button>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Phone-Aspect Portrait Grid */}
          <section aria-labelledby="season-cast-heading" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-baseline gap-2.5">
                <h2
                  id="season-cast-heading"
                  className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
                >
                  {subTab === 'all' ? 'All Characters' : `Season ${season?.number ?? 2} Portraits`}
                </h2>
                <span className="text-xs text-[var(--muted)] tabular-nums">
                  {displayedCast.length} Characters
                </span>
              </div>
              <div className="w-full sm:w-64">
                <label htmlFor="season-char-search" className="sr-only">
                  Search characters
                </label>
                <input
                  id="season-char-search"
                  type="search"
                  value={charSearch}
                  onChange={(e) => setCharSearch(e.target.value)}
                  placeholder="Search name, ability, rarity..."
                  className="w-full px-3.5 py-2 rounded-full bg-[var(--card)] border border-[var(--border-soft)] text-xs text-[var(--ink)] placeholder:text-[var(--muted)]"
                />
              </div>
            </div>

            {displayedCast.length === 0 ? (
              charSearch.trim() ? (
                <div className="py-12 px-4 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
                  <p className="text-sm text-[var(--muted)]">
                    No characters matched &ldquo;{charSearch.trim()}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCharSearch('')}
                    className="btn-outline-gold px-4 py-1.5 text-xs cursor-pointer"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <p className="py-12 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
                  Loading characters...
                </p>
              )
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                {displayedCast.map((c) => {
                  const ownedByYou = c.owned || state.ownedCharacters.includes(c.id);
                  const equipped = c.equipped || state.equippedCharacter === c.id;
                  const claimed = isCharacterClaimed(c);
                  const spinnable = canSpinCharacter(c, state.ownedCharacters);
                  const statusLabel = ownedByYou
                    ? equipped
                      ? 'Equipped'
                      : 'Owned'
                    : c.claimedBy
                      ? `Claimed · ${c.claimedBy}`
                      : claimed
                        ? 'Claimed'
                        : c.unreleased
                          ? 'Unreleased'
                          : c.locked || c.frozen
                            ? 'Closed'
                            : spinnable
                              ? 'Open Spin'
                              : c.spinOnly
                                ? 'Spin Exclusive'
                                : c.exclusive
                                  ? 'Exclusive'
                                  : c.characterTier
                                    ? c.characterTier
                                    : 'Catalog';

                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openCharacterModal(c)}
                      className="group relative aspect-[9/16] rounded-3xl overflow-hidden text-left cursor-pointer bg-[#000000] transition-transform duration-300 hover:-translate-y-1"
                    >
                      <CharacterPortraitImg
                        src={c.image}
                        alt={c.name}
                        className="w-full h-full transition-transform duration-500 group-hover:scale-105"
                      />

                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(0,0,0,0.38) 0%, transparent 32%, rgba(0,0,0,0.55) 66%, rgba(0,0,0,0.96) 100%)',
                        }}
                      />

                      <div className="absolute top-2.5 sm:top-3 left-2.5 sm:left-3 right-2.5 sm:right-3 flex items-center justify-between gap-1.5">
                        <span
                          className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider bg-black/70 backdrop-blur-sm whitespace-nowrap shrink-0 leading-none"
                          style={{ color: RARITY_COLOR[c.rarity] ?? '#F7DE86' }}
                        >
                          {'★'.repeat(Math.max(1, Math.min(5, Math.floor(safeNumber(c.stars, 1)))))}
                        </span>
                        <span
                          className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold backdrop-blur-sm truncate max-w-[66%] whitespace-nowrap capitalize leading-none ${
                            ownedByYou ? 'gold-fill' : 'bg-black/75 text-white/85'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 space-y-1">
                        <div
                          className="text-[10px] font-extrabold uppercase tracking-wider"
                          style={{ color: RARITY_COLOR[c.rarity] ?? '#F7DE86' }}
                        >
                          {c.rarity}
                        </div>
                        <h3 className="text-base sm:text-lg font-extrabold text-white leading-tight truncate">
                          {c.name}
                        </h3>
                        <div className="text-[11px] text-white/75 truncate">{c.ability}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-8">
          {season?.arcs && season.arcs.length > 0 && (
            <section aria-label="Season story arcs" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {season.arcs.map((arc, i) => (
                <div key={arc} className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--gold-ink)] tabular-nums">
                    Arc 0{i + 1}
                  </div>
                  <div className="font-bold text-sm mt-1">{arc}</div>
                </div>
              ))}
            </section>
          )}

          <section aria-labelledby="pass-tiers-heading" className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2
                id="pass-tiers-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
              >
                Astral Pass Track
              </h2>
              <span className="text-xs text-[var(--muted)] tabular-nums">
                {season?.tiers.length ?? 0} Tiers
              </span>
            </div>

            {!season?.tiers.length ? (
              <p className="py-10 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
                Loading season tiers...
              </p>
            ) : (
              <div className="space-y-2.5">
                {season.tiers.map((row) => (
                  <div
                    key={row.tier}
                    className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-full flex items-center justify-center font-extrabold text-sm tabular-nums shrink-0 ${
                          row.reached ? 'gold-fill' : 'bg-[var(--surface)] text-[var(--muted)]'
                        }`}
                      >
                        {row.tier}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-sm sm:text-base truncate">
                          Free: {row.freeLabel}
                        </div>
                        <div className="text-xs text-[var(--muted)] truncate">
                          Premium: {row.premiumLabel}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`text-xs font-bold tabular-nums shrink-0 ${
                        row.claimed
                          ? 'text-[var(--ok)]'
                          : row.reached
                            ? 'text-[var(--gold-ink)]'
                            : 'text-[var(--muted)]'
                      }`}
                    >
                      {row.claimed ? 'Claimed' : row.reached ? 'Unlocked' : `Tier ${row.tier}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Portrait Detail Modal */}
      <dialog
        ref={dialogRef}
        className="gold-dialog overflow-hidden p-0"
        onClick={(e) => {
          if (e.target === dialogRef.current) openCharacterModal(null);
        }}
        onCancel={(e) => {
          e.preventDefault();
          openCharacterModal(null);
        }}
      >
        {selectedChar && (
          <div>
            <div className="relative h-72 w-full bg-black">
              <CharacterPortraitImg
                src={selectedChar.image}
                alt={selectedChar.name}
                className="w-full h-full"
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(0,0,0,0.3) 0%, transparent 40%, #000000 100%)',
                }}
              />
              <button
                type="button"
                onClick={() => openCharacterModal(null)}
                aria-label="Close modal"
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
              >
                <GoldIcon name="close" className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-3">
                <div>
                  <div
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{ color: RARITY_COLOR[selectedChar.rarity] ?? '#F7DE86' }}
                  >
                    {selectedChar.rarity} · {'★'.repeat(Math.max(1, Math.min(10, Math.floor(safeNumber(selectedChar.stars, 1)))))}
                  </div>
                  <h3 className="text-2xl font-extrabold text-white mt-0.5">{selectedChar.name}</h3>
                </div>
                {isCharacterClaimed(selectedChar) && (
                  <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-black/75 text-[var(--gold-ink)]">
                    {selectedChar.claimedBy ? `Claimed by ${selectedChar.claimedBy}` : 'Claimed'}
                  </span>
                )}
              </div>
            </div>

            <div className="p-5 space-y-4">
              {selectedChar.description && (
                <p className="text-sm text-[var(--ink)]/85">{selectedChar.description}</p>
              )}

              <div className="py-3 border-y border-[var(--border-soft)]">
                <div className="text-xs font-bold text-[var(--gold-ink)]">
                  Ability: {selectedChar.ability}
                </div>
                {selectedChar.abilityFlavor && (
                  <div className="text-xs text-[var(--muted)] mt-1">{selectedChar.abilityFlavor}</div>
                )}
              </div>

              {loadingDetail ? (
                <p className="text-xs text-[var(--muted)]">Checking wielders...</p>
              ) : charDetail && charDetail.wielders.length > 0 ? (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                    {selectedChar.exclusive ? 'Claimed Wielder' : `Wielders (${charDetail.wielderCount})`}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {charDetail.wielders.slice(0, 8).map((w) => (
                      <button
                        key={w.uid}
                        type="button"
                        onClick={() => {
                          setSelectedChar(null);
                          onOpenPlayer(w.uid);
                        }}
                        className="inline-flex items-center gap-2 pr-3 pl-1 py-1 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] text-xs font-semibold text-[var(--ink)] cursor-pointer transition-colors"
                      >
                        <span className="w-6 h-6 rounded-full overflow-hidden bg-[var(--gold-text)] flex items-center justify-center text-[10px] font-bold text-[var(--gold-ink)] shrink-0">
                          <PlayerAvatarImg src={w.avatarUrl} name={w.name} />
                        </span>
                        <span className="truncate max-w-[120px]">{w.name}</span>
                        <span className="text-[10px] text-[var(--muted)] tabular-nums">Lv {w.level}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {spinResult && (
                <div
                  className={`rounded-2xl p-3 border text-xs ${
                    spinResult.won
                      ? 'bg-[var(--ok)]/12 border-[var(--ok)]/40 text-[var(--ink)]'
                      : 'bg-[var(--surface)] border-[var(--gold2)]/40 text-[var(--ink)]'
                  }`}
                >
                  <div className="font-extrabold text-[var(--gold-ink)]">
                    {spinResult.won ? 'Banner Unlocked!' : 'Spin Result'}
                  </div>
                  <div className="mt-0.5">{spinResult.message}</div>
                  {spinResult.rewardLabel && (
                    <div className="mt-0.5 text-[11px] font-bold text-[var(--gold1)]">
                      Reward: {spinResult.rewardLabel}
                    </div>
                  )}
                </div>
              )}

              {canSpinCharacter(selectedChar, state.ownedCharacters) ? (
                (() => {
                  const unitCost = selectedChar.spinCost ?? 10;
                  const useSolars = selectedChar.spinCurrency === 'solars';
                  const currencyLabel = useSolars ? 'Solars' : 'Gems';
                  const currentBalance = useSolars ? state.solars : state.gems;
                  const canAfford1 = !state.signedIn || currentBalance >= unitCost;
                  const canAfford5 = !state.signedIn || currentBalance >= unitCost * 5;
                  return (
                    <div className="space-y-2.5 pt-1">
                      {state.signedIn && (
                        <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] px-3 py-2 flex items-center justify-between text-[11px] tabular-nums">
                          <span className="text-[var(--muted)]">
                            Balance: <strong className="text-[var(--ink)]">{currentBalance.toLocaleString('en-US')} {currencyLabel}</strong>
                          </span>
                          <span className={canAfford1 ? 'text-[var(--gold-ink)] font-semibold' : 'text-[var(--bad)] font-semibold'}>
                            After 1×: {Math.max(0, currentBalance - unitCost).toLocaleString('en-US')}
                          </span>
                        </div>
                      )}
                      <div className="flex gap-2.5">
                        <button
                          type="button"
                          disabled={spinningIds.has(selectedChar.id) || (state.signedIn && !canAfford1)}
                          onClick={() => requestSpin(selectedChar, 1)}
                          className="btn-outline-gold flex-1 py-2.5 text-xs font-extrabold cursor-pointer"
                        >
                          {state.signedIn
                            ? spinningIds.has(selectedChar.id)
                              ? 'Spinning...'
                              : !canAfford1
                                ? `Need ${unitCost} ${currencyLabel}`
                                : `Spin 1× (${unitCost} ${currencyLabel})`
                            : 'Sign in to Spin'}
                        </button>
                        {state.signedIn && (
                          <button
                            type="button"
                            disabled={spinningIds.has(selectedChar.id) || !canAfford5}
                            onClick={() => requestSpin(selectedChar, 5)}
                            className="btn-gold flex-1 py-2.5 text-xs font-extrabold cursor-pointer"
                          >
                            {spinningIds.has(selectedChar.id)
                              ? '...'
                              : `Spin 5× (${(unitCost * 5).toLocaleString('en-US')})`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => openCharacterModal(null)}
                    className="btn-outline-gold flex-1 py-2.5 text-sm cursor-pointer"
                  >
                    {selectedChar.owned || state.ownedCharacters.includes(selectedChar.id)
                      ? 'Owned'
                      : selectedChar.claimedBy
                        ? `Claimed by ${selectedChar.claimedBy}`
                        : isCharacterClaimed(selectedChar)
                          ? 'Claimed'
                          : 'Close'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </dialog>

      {/* Pre-Spin Confirmation & Odds Drawer */}
      <dialog
        ref={confirmDialogRef}
        aria-label="Confirm banner spin"
        className="gold-dialog gold-sheet-dialog"
        onClick={(e) => {
          if (e.target === confirmDialogRef.current) setPendingSpinConfirm(null);
        }}
        onCancel={(e) => {
          e.preventDefault();
          setPendingSpinConfirm(null);
        }}
      >
        {pendingSpinConfirm && (() => {
          const { char, count } = pendingSpinConfirm;
          const summary = getSpinConfirmationSummary(char, count, state);
          const isSpinning = spinningIds.has(char.id);
          return (
            <div className="space-y-4">
              <div className="sm:hidden flex justify-center -mt-2 pb-1">
                <span className="w-10 h-1 rounded-full bg-white/20" aria-hidden="true" />
              </div>

              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                    Banner Spin Odds &amp; Confirmation
                  </div>
                  <h3 className="text-lg font-extrabold mt-0.5">
                    {char.name} · {count}× Pull
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingSpinConfirm(null)}
                  aria-label="Cancel spin"
                  className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <GoldIcon name="close" className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] p-3.5 space-y-2 text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--muted)]">Pull Cost</span>
                  <span className="font-extrabold text-[var(--gold-ink)]">
                    {summary.totalCost.toLocaleString('en-US')} {summary.currencyLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--muted)]">Current Balance</span>
                  <span className="font-bold text-[var(--ink)]">
                    {summary.currentBalance.toLocaleString('en-US')} {summary.currencyLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1.5 border-t border-white/[0.06]">
                  <span className="text-[var(--muted)]">Balance After Pull</span>
                  <span
                    className={`font-extrabold ${
                      summary.canAfford ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                    }`}
                  >
                    {summary.balanceAfter.toLocaleString('en-US')} {summary.currencyLabel}
                  </span>
                </div>
                {char.spinsLeft != null && (
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--muted)]">Banner Spins Left</span>
                    <span className="font-bold text-[var(--ink)]">
                      {char.spinsLeft}{char.maxSpins ? ` / ${char.maxSpins}` : ''}
                    </span>
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-[var(--panel)] border border-[var(--gold2)]/25 px-3.5 py-2.5 text-xs text-[var(--muted)] leading-relaxed">
                <strong className="text-[var(--gold-ink)] capitalize">{char.rarity} Banner Odds:</strong>{' '}
                {char.exclusive
                  ? 'Limited exclusive slot — winning locks the hero directly to your roster and grants bonus Pass XP on non-jackpot pulls.'
                  : 'Every pull rolls for the featured hero or grants Solar/Pass XP consolation rewards on near-misses.'}
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setPendingSpinConfirm(null)}
                  className="btn-outline-gold flex-1 py-2.5 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!summary.canAfford || isSpinning}
                  onClick={() => void executeConfirmedSpin(char, count)}
                  className="btn-gold flex-1 py-2.5 text-xs font-extrabold cursor-pointer"
                >
                  {isSpinning
                    ? 'Spinning...'
                    : `Confirm ${count}× Spin (${summary.totalCost.toLocaleString('en-US')} ${summary.currencyLabel})`}
                </button>
              </div>
            </div>
          );
        })()}
      </dialog>
      </FadeUp>
    </div>
  );
}
