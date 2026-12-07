import React, { useEffect, useState } from 'react';
import type { BotMetaBoard, LeaderboardEntry } from '../data/botData';
import {
  getEffectivePlayerCosmetics,
  getGoldTagById,
  resolvePlayerAccessTier,
  resolvePlayerRoleBadge,
  type PlayerCosmetics,
} from '../data/goldStylePack';
import type { PlayerState } from '../engine/gameRules';
import {
  fetchBotLeaderboard,
  hydrateLeaderboardAvatars,
  searchBotPlayers,
  type LookupAccountResult,
} from '../services/botApi';
import { FadeUp } from './FadeUp';
import { GoldTagChip, StyledPlayerName } from './GoldElements';
import { GoldIcon, GoldSwirlCrest, PlayerAvatarImg } from './Icons';

interface LeaderboardViewProps {
  state: PlayerState;
  initialRows: LeaderboardEntry[];
  boards?: BotMetaBoard[];
  playerStyles?: Record<string, PlayerCosmetics>;
  onBack: () => void;
  onOpenPlayer: (uid: string, lookupFallback?: LookupAccountResult | null) => void;
}

const DEFAULT_BOARDS: BotMetaBoard[] = [
  { id: 'wealth', label: 'Wealth', unit: 'Solars' },
  { id: 'level', label: 'Level', unit: 'Lv' },
  { id: 'fame', label: 'Fame', unit: 'Fame' },
  { id: 'floor', label: 'Floor', unit: 'Floor' },
  { id: 'wins', label: 'PvP Wins', unit: 'Wins' },
];

export function LeaderboardView({
  state,
  initialRows,
  boards,
  playerStyles,
  onBack,
  onOpenPlayer,
}: LeaderboardViewProps) {
  const boardTabs = boards && boards.length > 0 ? boards : DEFAULT_BOARDS;
  const [activeBoard, setActiveBoard] = useState<string>('wealth');
  const [rows, setRows] = useState<LeaderboardEntry[]>(initialRows);
  const [rowsBoard, setRowsBoard] = useState<string>('wealth');
  const [youRow, setYouRow] = useState<LeaderboardEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchSubmitted, setSearchSubmitted] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchMatches, setSearchMatches] = useState<LeaderboardEntry[]>([]);
  const [lookupFallback, setLookupFallback] = useState<LookupAccountResult | null>(null);

  useEffect(() => {
    if (activeBoard === 'wealth' && initialRows.length > 0 && rows.length === 0 && !boardError) {
      setRows(initialRows);
      setRowsBoard('wealth');
    }
  }, [activeBoard, boardError, initialRows, rows.length]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setBoardError(null);
    if (rowsBoard !== activeBoard) {
      setRows(activeBoard === 'wealth' ? initialRows : []);
      setYouRow(null);
    }

    fetchBotLeaderboard(state.settings.botApiUrl, activeBoard, 25)
      .then(async (res) => {
        if (!active) return;
        setRows(res.rows);
        setRowsBoard(activeBoard);
        setYouRow(res.you);
        const hydrated = await hydrateLeaderboardAvatars(
          state.settings.botApiUrl,
          res.rows,
          15
        ).catch(() => res.rows);
        if (active) {
          setRows(hydrated);
          setRowsBoard(activeBoard);
        }
      })
      .catch((err) => {
        if (!active) return;
        setBoardError(err instanceof Error ? err.message : 'Unable to load leaderboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeBoard, retryNonce, state.settings.botApiUrl, state.signedIn]);

  const handleSearchPlayers = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) {
      setSearchSubmitted(false);
      setSearchError(null);
      setSearchMatches([]);
      setLookupFallback(null);
      return;
    }
    try {
      setSearching(true);
      setSearchError(null);
      setSearchSubmitted(true);
      const res = await searchBotPlayers(state.settings.botApiUrl, q);
      setSearchMatches(res.matches);
      setLookupFallback(res.lookupMatch);
    } catch (err) {
      setSearchMatches([]);
      setLookupFallback(null);
      setSearchError(err instanceof Error ? err.message : 'Unable to search players right now.');
    } finally {
      setSearching(false);
    }
  };

  const clearSearch = () => {
    setSearchInput('');
    setSearchSubmitted(false);
    setSearchError(null);
    setSearchMatches([]);
    setLookupFallback(null);
  };

  const currentBoardMeta = boardTabs.find((b) => b.id === activeBoard) ?? boardTabs[0];
  const topThree = rows.slice(0, 3);
  const remainingRows = rows.slice(3);
  const topScore = rows[0]?.score || 1;

  return (
    <div className="space-y-6 pb-8">
      {/* Structured Full-Bleed Leaderboard Hero */}
      <section
        aria-label="Leaderboard"
        className="relative w-full overflow-hidden pt-14 sm:pt-16 pb-7 sm:pb-9 min-h-[245px] sm:min-h-[275px] flex items-end border-b border-[var(--border-soft)]"
      >
        <div
          className="absolute inset-0 pointer-events-none select-none overflow-hidden"
          aria-hidden="true"
        >
          <div
            className="absolute inset-y-0 right-0 w-full sm:w-[74%] lg:w-[62%]"
            style={{
              WebkitMaskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 26%, rgba(0,0,0,0.92) 56%, rgba(0,0,0,1) 100%)',
              maskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 26%, rgba(0,0,0,0.92) 56%, rgba(0,0,0,1) 100%)',
            }}
          >
            <img
              src="/assets/aistudio/vila_396dbd18.jpeg"
              alt=""
              loading="eager"
              decoding="async"
              className="w-full h-full object-cover object-[62%_22%] sm:object-[55%_20%] brightness-[0.84] contrast-[1.04] opacity-90"
            />
          </div>

          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, var(--bg) 0%, color-mix(in srgb, var(--bg) 82%, transparent) 38%, color-mix(in srgb, var(--bg) 32%, transparent) 72%, color-mix(in srgb, var(--bg) 16%, transparent) 100%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(10, 9, 8, 0.2) 0%, transparent 26%, color-mix(in srgb, var(--bg) 35%, transparent) 72%, var(--bg) 100%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 68% 95% at 78% 36%, color-mix(in srgb, var(--gold2) 18%, transparent), transparent 72%)',
            }}
          />
        </div>

        <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-end justify-between gap-4">
          <FadeUp immediate index={0}>
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--gold-ink)]">
              Global Standings
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight mt-0.5">Leaderboard</h1>
            <p className="text-xs sm:text-sm text-[var(--muted)] mt-1">
              Tap any player to inspect their banner &amp; mini-profile
            </p>
          </FadeUp>

          <FadeUp immediate index={1}>
            <div
              className="flex flex-wrap p-1 rounded-xl bg-[var(--surface)]/90 backdrop-blur-md border border-[var(--border-soft)] gap-1"
              role="tablist"
            >
              {boardTabs.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="tab"
                  aria-selected={activeBoard === b.id}
                  onClick={() => setActiveBoard(b.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                    activeBoard === b.id ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </FadeUp>
        </div>
      </section>

      <FadeUp index={1} className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">

      {/* Player Search Bar */}
      <form onSubmit={handleSearchPlayers} className="flex items-center gap-2.5">
        <div className="relative flex-1">
          <GoldIcon
            name="search"
            className="w-4 h-4 text-[var(--muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <label htmlFor="player-search-input" className="sr-only">
            Search players by name
          </label>
          <input
            id="player-search-input"
            type="search"
            value={searchInput}
            onChange={(e) => {
              const val = e.target.value;
              setSearchInput(val);
              if (!val.trim()) {
                setSearchSubmitted(false);
                setSearchError(null);
                setSearchMatches([]);
                setLookupFallback(null);
              }
            }}
            placeholder="Search player name or @username..."
            className="w-full pl-11 pr-4 py-2.5 rounded-xl bg-[var(--card)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] border border-[var(--border-soft)]"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="btn-gold px-5 py-2.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
        >
          {searching ? 'Searching...' : 'Search'}
        </button>
        {searchSubmitted && (
          <button
            type="button"
            onClick={clearSearch}
            className="px-4 py-2.5 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer whitespace-nowrap shrink-0"
          >
            Clear
          </button>
        )}
      </form>

      {/* Player Search Results */}
      {searchSubmitted && (
        <section aria-label="Player search results" className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[var(--muted)]">
            <span className="font-bold uppercase tracking-wider text-[var(--gold-ink)]">
              Search Results
            </span>
            <span>
              {searching
                ? 'Scanning leaderboards...'
                : searchError
                  ? 'Search error'
                  : `${searchMatches.length + (searchMatches.length === 0 && lookupFallback ? 1 : 0)} found`}
            </span>
          </div>

          {!searching && searchError ? (
            <p className="py-6 px-4 text-center text-xs text-[var(--bad)] rounded-2xl bg-[var(--card)] border border-[var(--border-soft)]">
              {searchError}
            </p>
          ) : !searching && searchMatches.length === 0 && !lookupFallback ? (
            <p className="py-6 px-4 text-center text-xs text-[var(--muted)] rounded-2xl bg-[var(--card)] border border-[var(--border-soft)]">
              No hunter matched &ldquo;{searchInput.trim()}&rdquo;. Check spelling or try their exact display name.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {searchMatches.map((m, idx) => {
                const cosmetics = getEffectivePlayerCosmetics(m.uid, Boolean(m.premium), playerStyles);
                const roleTag =
                  m.premium || m.isMod || m.isAdmin || m.isStaff
                    ? resolvePlayerRoleBadge({
                        role: m.role,
                        isMod: m.isMod,
                        isStaff: m.isStaff,
                        isAdmin: m.isAdmin,
                        premiumActive: Boolean(m.premium),
                        level: m.level,
                      })
                    : null;
                return (
                  <button
                    key={`match_${m.uid}_${idx}`}
                    type="button"
                    onClick={() => onOpenPlayer(m.uid)}
                    className="rounded-2xl bg-[var(--card)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors"
                  >
                    <span
                      className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center font-extrabold text-sm text-[#0b0a09] shrink-0"
                      style={{
                        background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.65), ${m.accent} 45%, #0b0a09 135%)`,
                        border: '1.5px solid rgba(221, 174, 60, 0.5)',
                      }}
                    >
                      <PlayerAvatarImg src={m.avatarUrl} name={m.name} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-sm truncate min-w-0">
                          <StyledPlayerName
                            name={m.name}
                            styleId={cosmetics?.nameStyleId}
                            enabled={Boolean(cosmetics)}
                            compact
                          />
                        </span>
                        {roleTag && (
                          <span className="shrink-0">
                            <GoldTagChip tag={roleTag} size="sm" />
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--muted)] truncate">
                        Lv {m.level}
                        {m.rankTitle ? ` · ${m.rankTitle}` : ''}
                      </div>
                    </div>
                    <GoldIcon name="chev" className="w-4 h-4 text-[var(--gold-ink)] shrink-0" />
                  </button>
                );
              })}

              {searchMatches.length === 0 && lookupFallback && (
                <button
                  type="button"
                  onClick={() => onOpenPlayer('', lookupFallback)}
                  className="rounded-2xl bg-[var(--card)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors"
                >
                  <span
                    className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center font-extrabold text-sm text-[#0b0a09] shrink-0"
                    style={{
                      background:
                        'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.65), var(--gold2) 45%, #0b0a09 135%)',
                    }}
                  >
                    <PlayerAvatarImg src={lookupFallback.avatarUrl} name={lookupFallback.name} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm truncate">{lookupFallback.name}</div>
                    <div className="text-xs text-[var(--muted)] truncate">
                      {lookupFallback.username ? `@${lookupFallback.username}` : 'Registered Hunter'}
                      {lookupFallback.level != null ? ` · Lv ${lookupFallback.level}` : ''}
                    </div>
                  </div>
                  <GoldIcon name="chev" className="w-4 h-4 text-[var(--gold-ink)] shrink-0" />
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {loading && rows.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] animate-pulse" />
          ))}
        </div>
      ) : boardError && rows.length === 0 ? (
        <div className="py-10 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
          <p className="text-sm font-semibold text-[var(--ink)]">{boardError}</p>
          <button
            type="button"
            onClick={() => setRetryNonce((n) => n + 1)}
            className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="py-12 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
          No leaderboard entries available for this board right now.
        </p>
      ) : (
        <>
          {/* Compact Top 1, 2, 3 Spotlight Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {topThree.map((entry, idx) => {
              const rank = entry.position || idx + 1;
              const ringColor = rank === 1 ? '#DDAE3C' : rank === 2 ? '#8A93A3' : '#B86A35';
              const clickable = !entry.uid.startsWith('row_');
              const roleInput = {
                role: entry.role,
                isMod: entry.isMod,
                isStaff: entry.isStaff,
                isAdmin: entry.isAdmin,
                isTopTen: rank <= 10,
                premiumActive: Boolean(entry.premium),
                level: entry.level,
                handle: entry.handle,
                name: entry.name,
              };
              const access = resolvePlayerAccessTier(roleInput);
              const cosmetics = getEffectivePlayerCosmetics(
                entry.uid,
                Boolean(entry.premium),
                playerStyles,
                access.isOwner
              );
              const roleTag =
                access.isOwner || access.isMod || access.isPremium
                  ? resolvePlayerRoleBadge(roleInput)
                  : rank <= 10
                    ? getGoldTagById('veteran') ?? null
                    : null;
              return (
                <button
                  key={`${activeBoard}_${entry.uid}_${idx}`}
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && onOpenPlayer(entry.uid)}
                  className="rounded-2xl bg-[var(--card)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] px-4 py-3.5 flex items-center gap-3.5 text-left cursor-pointer transition-colors"
                  style={{
                    background:
                      rank === 1
                        ? 'radial-gradient(circle at 0% 50%, rgba(221, 174, 60, 0.16), var(--card) 75%)'
                        : undefined,
                  }}
                >
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center font-extrabold text-[11px] text-[#17110A] shrink-0 tabular-nums"
                    style={{
                      background:
                        rank === 1
                          ? 'linear-gradient(180deg, #F7DE86, #B3821C)'
                          : rank === 2
                            ? 'linear-gradient(180deg, #F4F6FA, #8A93A3)'
                            : 'linear-gradient(180deg, #F0B27A, #9A5520)',
                    }}
                  >
                    {rank}
                  </span>

                  <span
                    className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center font-extrabold text-sm text-[#0b0a09] shrink-0"
                    style={{
                      background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.65), ${entry.accent} 45%, #0b0a09 135%)`,
                      border: `2px solid ${ringColor}`,
                    }}
                  >
                    <PlayerAvatarImg src={entry.avatarUrl} name={entry.name} />
                  </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                        <span className="block font-bold text-sm truncate max-w-full">
                          <StyledPlayerName
                            name={entry.name}
                            styleId={cosmetics?.nameStyleId}
                            enabled={Boolean(cosmetics)}
                            compact
                          />
                        </span>
                        {roleTag && (
                          <span className="shrink-0">
                            <GoldTagChip tag={roleTag} size="sm" />
                          </span>
                        )}
                      </span>
                      <span className="block text-xs text-[var(--muted)] truncate">
                        Lv {entry.level}
                        {entry.rankTitle ? ` · ${entry.rankTitle}` : ''}
                      </span>
                    </span>

                    <span className="text-right shrink-0 tabular-nums">
                      <span className="block font-extrabold text-sm text-[var(--gold-ink)]">
                        {entry.score.toLocaleString('en-US')}
                      </span>
                      <span className="block text-[11px] text-[var(--muted)]">
                        {currentBoardMeta.unit}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Remaining Ranked Rows */}
            <div className="space-y-2">
              {remainingRows.map((u, idx) => {
                const rank = u.position || idx + 4;
                const pct = Math.max(8, Math.round((u.score / Math.max(1, topScore)) * 100));
                const clickable = !u.uid.startsWith('row_');
                const roleInput = {
                  role: u.role,
                  isMod: u.isMod,
                  isStaff: u.isStaff,
                  isAdmin: u.isAdmin,
                  isTopTen: rank <= 10,
                  premiumActive: Boolean(u.premium),
                  level: u.level,
                  handle: u.handle,
                  name: u.name,
                };
                const access = resolvePlayerAccessTier(roleInput);
                const cosmetics = getEffectivePlayerCosmetics(
                  u.uid,
                  Boolean(u.premium),
                  playerStyles,
                  access.isOwner
                );
                const roleTag =
                  access.isOwner || access.isMod || access.isPremium
                    ? resolvePlayerRoleBadge(roleInput)
                    : rank <= 10
                      ? getGoldTagById('veteran') ?? null
                      : null;
                return (
                  <button
                    key={`${activeBoard}_${u.uid}_${idx}`}
                    type="button"
                    disabled={!clickable}
                    onClick={() => clickable && onOpenPlayer(u.uid)}
                    className="w-full rounded-2xl bg-[var(--card)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] flex items-center gap-2.5 sm:gap-4 py-3 px-3 sm:px-4 text-left cursor-pointer transition-colors"
                  >
                    <span className="w-7 sm:w-8 text-center font-extrabold text-xs sm:text-sm tabular-nums text-[var(--gold-ink)] shrink-0">
                      #{rank}
                    </span>
                    <span
                      className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center font-extrabold text-xs text-[#0b0a09] shrink-0"
                      style={{
                        background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.6), ${u.accent} 45%, #0b0a09 135%)`,
                      }}
                    >
                      <PlayerAvatarImg src={u.avatarUrl} name={u.name} />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                        <span className="block font-bold text-sm truncate max-w-full">
                          <StyledPlayerName
                            name={u.name}
                            styleId={cosmetics?.nameStyleId}
                            enabled={Boolean(cosmetics)}
                            compact
                          />
                        </span>
                        {roleTag && (
                          <span className="shrink-0">
                            <GoldTagChip tag={roleTag} size="sm" />
                          </span>
                        )}
                      </span>
                      <span className="block text-xs text-[var(--muted)] tabular-nums truncate">
                        Lv {u.level}
                        {u.rankTitle ? ` · ${u.rankTitle}` : ''}
                      </span>
                    </span>
                    <span className="w-[88px] sm:w-44 text-right shrink-0">
                      <span className="block font-bold text-xs sm:text-sm tabular-nums text-[var(--gold-ink)]">
                        {u.score.toLocaleString('en-US')}
                      </span>
                      <span className="block h-1.5 rounded-full bg-[var(--surface)] mt-1.5 overflow-hidden">
                        <span
                          className="block h-full rounded-full"
                          style={{ width: `${pct}%`, background: 'var(--gold-grad)' }}
                        />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
        </>
      )}

      {/* Signed-in user standing from server `you` */}
      {state.signedIn && youRow && (() => {
        const myCosmetics = getEffectivePlayerCosmetics(youRow.uid, state.premiumActive, playerStyles);
        return (
          <button
            type="button"
            onClick={() => !youRow.uid.startsWith('row_') && onOpenPlayer(youRow.uid)}
            className="w-full py-3.5 px-4 rounded-2xl bg-[var(--card)] hover:bg-[var(--card-hover)] ring-1 ring-[var(--gold2)]/55 flex items-center justify-between gap-4 text-left cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-3.5 min-w-0">
              <span className="font-extrabold text-base text-[var(--gold-ink)] tabular-nums">
                #{youRow.position}
              </span>
              <span className="min-w-0">
                <span className="block font-bold text-sm sm:text-base truncate">
                  <StyledPlayerName
                    name={`${youRow.name} (You)`}
                    styleId={myCosmetics?.nameStyleId}
                    enabled={Boolean(myCosmetics)}
                    compact
                  />
                </span>
                <span className="block text-xs text-[var(--muted)] tabular-nums">
                  Lv {youRow.level}
                  {youRow.rankTitle ? ` · ${youRow.rankTitle}` : ''}
                </span>
              </span>
            </span>
            <span className="font-extrabold text-base text-[var(--gold-ink)] tabular-nums shrink-0">
              {youRow.score.toLocaleString('en-US')} {currentBoardMeta.unit}
            </span>
          </button>
        );
      })()}
      </FadeUp>
    </div>
  );
}

