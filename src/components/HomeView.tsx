import React from 'react';
import {
  SINNOH_POKEDEX_SPECIES,
  type CharacterEntry,
  type GuildSummary,
  type LeaderboardEntry,
  type PremiumPlan,
  type SeasonEntry,
  type ShopEntry,
} from '../data/botData';
import {
  getEffectivePlayerCosmetics,
  getGoldTagById,
  resolvePlayerAccessTier,
  resolvePlayerRoleBadge,
  type PlayerCosmetics,
} from '../data/goldStylePack';
import {
  formatSeasonTagline,
  formatTimeRemaining,
  type PlayerState,
  type QuestProgressItem,
} from '../engine/gameRules';
import { FadeUp } from './FadeUp';
import { GoldTagChip, StyledPlayerName } from './GoldElements';
import {
  CharacterPortraitImg,
  GoldIcon,
  GoldSwirlCrest,
  GuildAvatarImg,
  GuildBannerImg,
  PlayerAvatarImg,
  PokemonArtwork,
  RegressorBackdropSlider,
  ShopHeroBackdrop,
  ShopItemArtwork,
} from './Icons';

interface HomeViewProps {
  state: PlayerState;
  season?: SeasonEntry;
  seasonRoster: CharacterEntry[];
  shopItems: ShopEntry[];
  guilds: GuildSummary[];
  leaderboard: LeaderboardEntry[];
  premiumPlans: PremiumPlan[];
  quests: QuestProgressItem[];
  claimingQuestIds?: Set<string>;
  playerStyles?: Record<string, PlayerCosmetics>;
  onClaimQuest: (questId: string) => void;
  onNavigate: (tab: 'home' | 'shop' | 'season' | 'guilds' | 'pokemon' | 'profile' | 'ranks' | 'premium' | 'chat') => void;
  onOpenPlayer: (uid: string) => void;
  onOpenPremium: () => void;
  onOpenLogin: () => void;
}

export function HomeView({
  state,
  season,
  seasonRoster,
  shopItems,
  guilds,
  leaderboard,
  premiumPlans,
  quests,
  claimingQuestIds,
  playerStyles,
  onClaimQuest,
  onNavigate,
  onOpenPlayer,
  onOpenPremium,
  onOpenLogin,
}: HomeViewProps) {
  const featuredCast = seasonRoster.slice(0, 3);
  const spotlightShop = shopItems.slice(0, 3);
  const spotlightGuilds = guilds.slice(0, 3);
  const leadGuild = spotlightGuilds[0];
  const topThree = leaderboard.slice(0, 3);

  return (
    <div className="overflow-x-clip">
      {/* 1. Season Spotlight Hero — Anchored cleanly below structural app bar */}
      <section
        aria-label="Active season spotlight"
        className="w-full pt-16 sm:pt-20 pb-8 sm:pb-12 min-h-[370px] sm:min-h-[440px] flex items-end relative overflow-hidden border-b border-white/[0.07]"
      >
        <RegressorBackdropSlider align="right" />

        <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6">
          <FadeUp immediate index={0} className="w-full max-w-2xl space-y-3.5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold tracking-[0.16em] uppercase text-[var(--gold1)]">
              <GoldIcon name="sparkle" className="w-3.5 h-3.5" />
              <span>{season ? `Season ${season.number} · ${season.tag}` : 'Active Season'}</span>
              {season?.remainingMs ? (
                <span className="text-white/75 font-semibold tracking-normal normal-case tabular-nums">
                  · {formatTimeRemaining(season.remainingMs)}
                </span>
              ) : null}
            </div>

            <div>
              <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-balance leading-[1.05] text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)]">
                {season?.name ?? 'Astral Fantasy'}
              </h1>
              <p className="text-sm sm:text-base text-white/85 mt-2 max-w-lg leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                {formatSeasonTagline(season?.description)}
              </p>
            </div>

            {state.signedIn && season && (
              <div className="space-y-2 max-w-md pt-1">
                <div className="flex items-center justify-between text-xs text-[var(--gold1)] font-semibold tabular-nums">
                  <span>
                    Astral Pass Tier {season.playerTier ?? 0} / {season.tierCount}
                  </span>
                  <span>
                    {(season.playerPoints ?? 0).toLocaleString('en-US')} {season.currencyLabel}
                  </span>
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

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('season')}
                className="btn-gold px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <GoldIcon name="sparkle" className="w-4 h-4" />
                Explore Season
              </button>
              <button
                type="button"
                onClick={() => onNavigate('shop')}
                className="btn-outline-gold px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap bg-black/35 backdrop-blur-sm"
              >
                Visit Armory
              </button>
            </div>
          </FadeUp>
        </div>
      </section>

      {/* 2. Season Cast Spotlight */}
      {featuredCast.length > 0 && (
        <FadeUp
          as="section"
          immediate
          index={1}
          aria-label="Featured season portraits"
          className="max-w-6xl mx-auto px-4 sm:px-6 py-7 sm:py-9 relative z-10"
        >
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--gold-ink)]">
                Featured Vanguard
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold mt-0.5">Season Cast &amp; Banners</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('season')}
              className="text-xs font-bold text-[var(--gold-ink)] hover:underline cursor-pointer whitespace-nowrap"
            >
              View Full Roster →
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-5 max-w-2xl">
            {featuredCast.map((char, idx) => (
              <button
                key={char.id}
                type="button"
                onClick={() => onNavigate('season')}
                className="group relative aspect-[9/14] text-left cursor-pointer transition-transform duration-300 hover:-translate-y-1.5 overflow-hidden rounded-t-2xl"
              >
                <div
                  className="absolute -inset-2 pointer-events-none opacity-60 group-hover:opacity-90 transition-opacity"
                  style={{
                    background:
                      idx === 0
                        ? 'radial-gradient(circle at 50% 35%, color-mix(in srgb, var(--gold1) 24%, transparent), transparent 68%)'
                        : idx === 1
                          ? 'radial-gradient(circle at 50% 35%, rgba(176, 132, 255, 0.22), transparent 68%)'
                          : 'radial-gradient(circle at 50% 35%, rgba(255, 111, 165, 0.20), transparent 68%)',
                  }}
                />
                <div
                  className="w-full h-full overflow-hidden"
                  style={{
                    WebkitMaskImage:
                      'linear-gradient(180deg, transparent 0%, rgba(0,0,0,1) 12%, rgba(0,0,0,1) 58%, rgba(0,0,0,0.45) 84%, transparent 100%)',
                    maskImage:
                      'linear-gradient(180deg, transparent 0%, rgba(0,0,0,1) 12%, rgba(0,0,0,1) 58%, rgba(0,0,0,0.45) 84%, transparent 100%)',
                  }}
                >
                  <CharacterPortraitImg
                    src={char.image}
                    alt={char.name}
                    eager
                    className="w-full h-full transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="absolute inset-x-0 bottom-0 p-2 sm:p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--gold1)]">
                    {'★'.repeat(Math.min(5, char.stars))}
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-white truncate drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                    {char.name}
                  </div>
                  <div className="text-[10px] font-semibold capitalize text-white/70 truncate">
                    {char.rarity}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </FadeUp>
      )}

      {/* 3. Realms — Structured Horizontal Architectural Bands */}
      <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
        {/* Realm I: Guilds & Halls — Masked Live Guild Banner Panorama */}
        <FadeUp
          as="section"
          index={1}
          aria-label="Guilds and Halls"
          className="relative overflow-hidden py-8 sm:py-10"
        >
          {/* Edge-masked live guild artwork melting into --bg */}
          {leadGuild && (
            <div
              className="absolute inset-0 pointer-events-none select-none opacity-45 sm:opacity-55"
              style={{
                WebkitMaskImage:
                  'radial-gradient(ellipse 82% 95% at 72% 50%, #000 12%, rgba(0,0,0,0.45) 54%, transparent 88%)',
                maskImage:
                  'radial-gradient(ellipse 82% 95% at 72% 50%, #000 12%, rgba(0,0,0,0.45) 54%, transparent 88%)',
              }}
              aria-hidden="true"
            >
              <GuildBannerImg
                src={leadGuild.images.banner || leadGuild.image}
                fallbackSrc={leadGuild.image}
                alt=""
                className="w-full h-full object-cover brightness-[0.68] saturate-[1.08]"
              />
            </div>
          )}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, var(--bg) 0%, rgba(5, 5, 7, 0.86) 36%, rgba(5, 5, 7, 0.28) 72%, rgba(5, 5, 7, 0.72) 100%)',
            }}
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, var(--bg) 0%, transparent 24%, transparent 76%, var(--bg) 100%)',
            }}
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 55% 80% at 22% 50%, rgba(155, 107, 255, 0.14), transparent 72%)',
            }}
            aria-hidden="true"
          />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-7">
            <div className="max-w-lg space-y-2.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D7B8FF] inline-flex items-center gap-1.5">
                <GoldIcon name="castle" className="w-3.5 h-3.5" />
                Halls, Perks &amp; Noticeboard
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                Guilds &amp; Halls
              </h2>
              <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                {leadGuild
                  ? `${guilds.length} active guild halls in Astral Town · Led by ${leadGuild.name} (${leadGuild.power.toLocaleString('en-US')} Power)`
                  : 'Inspect active guild halls, noticeboard jobs, treasuries, and exclusive armories.'}
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('guilds')}
                  className="btn-gold px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  Enter Guild Halls
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('chat')}
                  className="btn-outline-gold px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap bg-black/35 backdrop-blur-sm"
                >
                  <GoldIcon name="chat" className="w-4 h-4" />
                  Open Realm Chat
                </button>
              </div>
            </div>

            {/* Gold-ringed Guild Medallions */}
            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
              {spotlightGuilds.map((g, i) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onNavigate('guilds')}
                  className="group flex flex-col items-center text-center gap-2 cursor-pointer"
                >
                  <span
                    className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full p-[2px] transition-transform duration-300 group-hover:scale-105 shadow-[0_12px_28px_rgba(0,0,0,0.75)]"
                    style={{
                      background:
                        i === 0
                          ? 'var(--gold-grad)'
                          : 'linear-gradient(180deg, rgba(215,184,255,0.75), rgba(91,43,214,0.45))',
                    }}
                  >
                    <span className="w-full h-full rounded-full overflow-hidden bg-[var(--panel)] text-[var(--gold1)] flex items-center justify-center">
                      <GuildAvatarImg
                        pfpUrl={g.images.pfp}
                        bannerUrl={g.images.banner || g.image}
                        emoji={g.emoji}
                        name={g.name}
                        className="w-full h-full rounded-full object-cover"
                      />
                    </span>
                    <span className="absolute -bottom-1.5 px-2 py-0.5 rounded-full bg-[var(--panel)] border border-[var(--gold2)]/60 text-[10px] font-extrabold text-[var(--gold-ink)] tabular-nums">
                      #{g.rank}
                    </span>
                  </span>
                  <span className="text-xs font-bold text-white/95 group-hover:text-[var(--gold-ink)] max-w-[104px] truncate transition-colors">
                    {g.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </FadeUp>

        {/* Realm II: Game Shop & Armory — Engraved Shop Artwork & Floating Weapons */}
        <FadeUp
          as="section"
          index={1}
          aria-label="Game Shop and Armory"
          className="relative overflow-hidden py-8 sm:py-10"
        >
          <ShopHeroBackdrop subtle />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-lg space-y-2.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--gold-ink)] inline-flex items-center gap-1.5">
                <GoldIcon name="swords" className="w-3.5 h-3.5" />
                Armory, Potions &amp; Relics
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                Game Shop &amp; Armory
              </h2>
              <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed tabular-nums">
                {shopItems.length > 0
                  ? `${shopItems.length} live weapons, armor sets, relics & tools ready to equip into your 6-slot loadout.`
                  : 'Loading live Astral Bot weapons, armor sets, potions, and relics.'}
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('shop')}
                  className="btn-outline-gold px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  Browse Full Catalog
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>

            {/* Live Floating Weapon Showcase — Zero Fallback Swords */}
            <div className="grid grid-cols-3 gap-3 sm:gap-6 flex-1 max-w-xl">
              {spotlightShop.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate('shop')}
                  className="group flex flex-col items-center text-center gap-2 cursor-pointer py-2 transition-transform duration-300 hover:-translate-y-1.5"
                >
                  <ShopItemArtwork
                    item={item}
                    bare
                    eager
                    className="w-20 h-20 sm:w-24 sm:h-24 transition-transform duration-300 group-hover:scale-110"
                  />
                  <div className="min-w-0 w-full">
                    <div className="text-xs sm:text-sm font-extrabold text-[var(--ink)] group-hover:text-[var(--gold-ink)] truncate transition-colors">
                      {item.name}
                    </div>
                    <div className="text-[11px] font-bold text-[var(--gold-ink)] tabular-nums mt-0.5">
                      {item.price.toLocaleString('en-US')}{' '}
                      {item.currency === 'gems' ? 'Gems' : 'Solars'}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </FadeUp>

        {/* Realm III: Pokemon & Sinnoh League — Elemental Cosmic Arena */}
        <FadeUp
          as="section"
          index={1}
          aria-label="Pokemon and Sinnoh League"
          className="relative overflow-hidden py-8 sm:py-10"
        >
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 68% 85% at 74% 50%, rgba(255, 138, 61, 0.14), rgba(79, 179, 255, 0.08) 46%, transparent 74%)',
            }}
            aria-hidden="true"
          />
          <GoldSwirlCrest
            variant="ember"
            className="absolute right-0 top-1/2 -translate-y-1/2 w-[360px] sm:w-[480px] h-auto opacity-65"
          />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-lg space-y-2.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFAA6D] inline-flex items-center gap-1.5">
                <GoldIcon name="ball" className="w-3.5 h-3.5" />
                PokeAPI &amp; Sinnoh League
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                Pokemon &amp; Sinnoh League
              </h2>
              <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                Challenge Sinnoh Gym Leaders &amp; the Elite Four, inspect base stats, and search every species live from PokeAPI.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('pokemon')}
                  className="btn-outline-gold px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  Open Sinnoh Dex
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-6 flex-1 max-w-xl">
              {SINNOH_POKEDEX_SPECIES.slice(0, 3).map((mon) => (
                <button
                  key={mon.dexId}
                  type="button"
                  onClick={() => onNavigate('pokemon')}
                  className="group flex flex-col items-center text-center gap-1.5 cursor-pointer py-1 transition-transform duration-300 hover:-translate-y-1.5"
                >
                  <div className="relative w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center">
                    <div
                      className="absolute inset-2 rounded-full blur-md opacity-45"
                      style={{
                        background:
                          mon.element === 'fire'
                            ? 'rgba(255, 138, 61, 0.55)'
                            : mon.element === 'water'
                              ? 'rgba(79, 179, 255, 0.55)'
                              : 'rgba(108, 203, 122, 0.55)',
                      }}
                    />
                    <PokemonArtwork
                      monster={mon}
                      className="relative w-full h-full drop-shadow-[0_12px_20px_rgba(0,0,0,0.8)] transition-transform duration-300 group-hover:scale-110"
                    />
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-[var(--ink)] group-hover:text-[var(--gold-ink)] truncate transition-colors">
                    {mon.name}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </FadeUp>
      </div>

      {/* 4. Global Standings — Open-Canvas Champions Podium */}
      <FadeUp
        as="section"
        index={1}
        aria-label="Global standings"
        className="relative overflow-hidden py-8 sm:py-10 border-t border-white/[0.06]"
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 68% 72% at 50% 42%, color-mix(in srgb, var(--gold1) 11%, transparent), transparent 70%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--gold-ink)] inline-flex items-center gap-1.5">
                <GoldIcon name="trophy" className="w-3.5 h-3.5" />
                Global Standings
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">
                Champions Podium
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('ranks')}
                aria-label="Search players"
                className="w-10 h-10 rounded-full border border-white/12 hover:border-[var(--gold2)]/65 text-[var(--gold-ink)] flex items-center justify-center cursor-pointer transition-colors"
              >
                <GoldIcon name="search" className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ranks')}
                className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
              >
                Full Leaderboard
              </button>
            </div>
          </div>

          {topThree.length === 0 ? (
            <p className="text-xs text-[var(--muted)] py-6 text-center">
              Loading live standings...
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-6 items-end pt-1">
              {topThree.map((entry, idx) => {
                const clickable = !entry.uid.startsWith('row_');
                const roleInput = {
                  role: entry.role,
                  isMod: entry.isMod,
                  isStaff: entry.isStaff,
                  isAdmin: entry.isAdmin,
                  isTopTen: entry.position <= 10,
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
                    : entry.position <= 10
                      ? getGoldTagById('veteran') ?? null
                      : null;

                const isFirst = idx === 0;
                const isSecond = idx === 1;
                const orderCls = isFirst
                  ? 'col-span-2 sm:col-span-1 sm:order-2'
                  : isSecond
                    ? 'sm:order-1'
                    : 'sm:order-3';

                const rimColor = isFirst
                  ? 'var(--gold-grad)'
                  : isSecond
                    ? 'linear-gradient(180deg, #F4F6FA, #7A8394)'
                    : 'linear-gradient(180deg, #F0B27A, #8C4A19)';

                const pedestalBg = isFirst
                  ? 'linear-gradient(180deg, color-mix(in srgb, var(--gold2) 18%, transparent) 0%, color-mix(in srgb, var(--gold2) 4%, transparent) 55%, transparent 100%)'
                  : isSecond
                    ? 'linear-gradient(180deg, rgba(210, 220, 236, 0.11) 0%, rgba(210, 220, 236, 0.02) 55%, transparent 100%)'
                    : 'linear-gradient(180deg, rgba(240, 178, 122, 0.11) 0%, rgba(240, 178, 122, 0.02) 55%, transparent 100%)';

                return (
                  <button
                    key={entry.uid}
                    type="button"
                    disabled={!clickable}
                    onClick={() => clickable && onOpenPlayer(entry.uid)}
                    style={{ background: pedestalBg }}
                    className={`group relative rounded-t-3xl px-4 text-center flex flex-col items-center cursor-pointer transition-transform duration-300 hover:-translate-y-1 ${
                      isFirst ? 'pt-6 pb-5 sm:pt-8 sm:pb-7' : 'pt-4 pb-4 sm:pt-5 sm:pb-5'
                    } ${orderCls}`}
                  >
                    {/* Subtle glowing top rim line */}
                    <span
                      className="absolute inset-x-8 top-0 h-[1.5px] opacity-75 pointer-events-none"
                      style={{ background: rimColor }}
                      aria-hidden="true"
                    />

                    {/* Rank Crest */}
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold text-[var(--gold-text)] tabular-nums mb-2.5 shadow-md"
                      style={{ background: rimColor }}
                    >
                      <GoldIcon name={isFirst ? 'crown' : 'star'} className="w-3 h-3" />
                      #{entry.position}
                    </span>

                    {/* Avatar */}
                    <span
                      className={`rounded-full p-[2px] mb-2.5 transition-transform duration-300 group-hover:scale-105 ${
                        isFirst ? 'w-16 h-16 sm:w-20 sm:h-20' : 'w-13 h-13 sm:w-16 sm:h-16'
                      }`}
                      style={{ background: rimColor }}
                    >
                      <span
                        className="w-full h-full rounded-full overflow-hidden flex items-center justify-center font-extrabold text-base text-[#0b0a09]"
                        style={{
                          background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.65), ${entry.accent} 45%, #0b0a09 135%)`,
                        }}
                      >
                        <PlayerAvatarImg src={entry.avatarUrl} name={entry.name} />
                      </span>
                    </span>

                    {/* Name & Role */}
                    <div className="w-full min-w-0 space-y-1">
                      <div className="font-extrabold text-sm sm:text-base truncate max-w-full">
                        <StyledPlayerName
                          name={entry.name}
                          styleId={cosmetics?.nameStyleId}
                          enabled={Boolean(cosmetics)}
                          compact
                        />
                      </div>
                      {roleTag && (
                        <div className="flex justify-center">
                          <GoldTagChip tag={roleTag} size="sm" />
                        </div>
                      )}
                      <div className="text-[11px] text-[var(--muted)] tabular-nums truncate">
                        Lv {entry.level}
                        {entry.rankTitle ? ` · ${entry.rankTitle}` : ''}
                      </div>
                    </div>

                    {/* Score */}
                    <div className="mt-2.5 tabular-nums">
                      <div className={`font-extrabold gold-text ${isFirst ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'}`}>
                        {entry.score.toLocaleString('en-US')}
                      </div>
                      <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
                        Solars
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </FadeUp>

      {/* 5. Astral Sovereign Pass — Swirling Showcase */}
      <FadeUp
        as="section"
        index={1}
        aria-label="Astral Sovereign Pass"
        className="relative overflow-hidden py-8 sm:py-10"
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 68% 68% at 50% 50%, color-mix(in srgb, var(--gold1) 12%, transparent), transparent 72%)',
          }}
          aria-hidden="true"
        />
        <GoldSwirlCrest
          variant="gold"
          className="absolute right-0 top-0 w-[400px] sm:w-[540px] h-auto opacity-75"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-xl">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--gold-ink)] inline-flex items-center gap-1.5">
                <GoldIcon name="crown" className="w-3.5 h-3.5" />
                Astral Sovereign Pass · +25% XP
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                Premium Membership
              </h2>
              <p className="text-xs sm:text-sm text-[var(--muted)]">
                Unlock 2× Solar Stipend, Daily Auto-Revive, 30 Name Styles, 8 Profile Themes &amp; 13 Container Shapes visible across the realm.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPremium}
              className="btn-gold px-5 py-2.5 text-xs sm:text-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              View Sovereign Plans
            </button>
          </div>

          {premiumPlans.length === 0 ? (
            <p className="text-xs text-[var(--muted)] py-5">Loading live plans...</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 tabular-nums">
              {premiumPlans.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={onOpenPremium}
                  style={{
                    background: plan.popular
                      ? 'linear-gradient(180deg, color-mix(in srgb, var(--gold2) 17%, transparent) 0%, color-mix(in srgb, var(--gold2) 4%, transparent) 75%, transparent 100%)'
                      : 'linear-gradient(180deg, rgba(255, 255, 255, 0.04) 0%, transparent 90%)',
                  }}
                  className="group relative rounded-t-2xl p-5 text-left cursor-pointer transition-transform duration-200 hover:-translate-y-1"
                >
                  {plan.popular && (
                    <span
                      className="absolute inset-x-4 top-0 h-[2px]"
                      style={{ background: 'var(--gold-grad)' }}
                      aria-hidden="true"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                      {plan.label}
                    </span>
                    {plan.popular && (
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--gold-ink)]">
                        Most Popular
                      </span>
                    )}
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold gold-text mt-2">
                    ₦{plan.priceNaira.toLocaleString('en-US')}
                  </div>
                  <div className="text-xs text-[var(--muted)] mt-1">
                    {plan.durationDays} days coverage ·{' '}
                    <span className="text-[var(--ink)]/80 font-semibold">
                      ₦{Math.round(plan.priceNaira / Math.max(1, plan.durationDays))}/day
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </FadeUp>

      {/* 6. Active Quests OR Full-Bleed WhatsApp Hunter Sync */}
      {state.signedIn ? (
        <div className="pt-8 pb-24 md:pb-10">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <FadeUp as="section" index={1} aria-labelledby="quests-heading" className="space-y-4">
            <div className="flex items-baseline justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--gold-ink)]">
                  Hunter Objectives
                </span>
                <h2 id="quests-heading" className="text-xl sm:text-2xl font-extrabold mt-0.5">
                  Active Quests
                </h2>
              </div>
              <span className="text-xs font-semibold text-[var(--muted)] tabular-nums">
                {quests.filter((q) => q.claimed).length} / {quests.length} claimed
              </span>
            </div>

            {quests.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-6 text-center">
                No active quests returned for this cycle.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {quests.map((q) => {
                  const pct = Math.min(100, Math.round((q.current / Math.max(1, q.goal)) * 100));
                  const isClaiming = Boolean(claimingQuestIds?.has(q.id));
                  return (
                    <div
                      key={q.id}
                      style={{
                        background:
                          'linear-gradient(135deg, color-mix(in srgb, var(--gold2) 9%, transparent) 0%, rgba(255, 255, 255, 0.02) 70%, transparent 100%)',
                      }}
                      className="rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="capitalize font-bold text-[var(--gold-ink)]">
                              {q.track}
                            </span>
                            {q.rewardLabel && (
                              <>
                                <span className="text-[var(--muted)]" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-[var(--muted)] tabular-nums">
                                  {q.rewardLabel}
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="font-bold text-sm sm:text-base">{q.name}</h3>
                          {q.desc && <p className="text-xs text-[var(--muted)]">{q.desc}</p>}
                        </div>

                        <button
                          type="button"
                          onClick={() => onClaimQuest(q.id)}
                          disabled={!q.ready || q.claimed || isClaiming}
                          className={`px-4 py-2 text-xs font-bold rounded-full cursor-pointer whitespace-nowrap shrink-0 ${
                            q.claimed
                              ? 'text-[var(--muted)] bg-white/[0.06]'
                              : q.ready
                                ? 'btn-gold'
                                : 'text-[var(--muted)] bg-white/[0.06] opacity-55 cursor-not-allowed'
                          }`}
                        >
                          {q.claimed ? 'Claimed' : isClaiming ? '...' : q.ready ? 'Claim' : 'Active'}
                        </button>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] tabular-nums text-[var(--muted)]">
                          <span>
                            {Math.min(q.current, q.goal)} / {q.goal}
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-2 theme-progress-track">
                          <div
                            className="theme-progress-fill"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </FadeUp>
          </div>
        </div>
      ) : (
        <FadeUp
          as="section"
          index={1}
          aria-label="WhatsApp account sync"
          className="relative w-full overflow-hidden pt-8 pb-24 md:py-10"
        >
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 68% 66% at 24% 42%, color-mix(in srgb, var(--gold2) 12%, transparent), transparent 72%)',
            }}
            aria-hidden="true"
          />
          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-xl">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--gold-ink)]">
                Hunter Sync
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold">
                Sync your WhatsApp hunter account
              </h2>
              <p className="text-xs sm:text-sm text-[var(--muted)]">
                Sign in with your Astral username or phone OTP to equip your 6-slot Armor Set, track live Quests, and claim Spin rewards.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenLogin}
              className="btn-gold px-6 py-3 text-sm cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Sign in
            </button>
          </div>
        </FadeUp>
      )}
    </div>
  );
}
