import type { GuildSummary } from '../../data/botData';
import { GuildAvatarImg, GuildBannerImg } from '../Icons';

export function GuildCard({
  guild,
  onSelect,
}: {
  guild: GuildSummary;
  onSelect: (guildId: string) => void;
}) {
  const bannerFallback = guild.images.banner || guild.image;

  return (
    <button
      type="button"
      onClick={() => onSelect(guild.id)}
      className="group text-left rounded-3xl overflow-hidden bg-[var(--card)] border border-[var(--border-soft)] hover:border-[var(--gold2)]/50 transition-all hover:-translate-y-0.5 cursor-pointer flex flex-col"
    >
      {/* Square cover artwork */}
      <div className="relative aspect-square w-full overflow-hidden bg-[#000000]">
        <GuildBannerImg
          src={guild.image}
          fallbackSrc={guild.images.banner}
          alt={guild.name}
          emoji={guild.emoji}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(0, 0, 0, 0.55) 0%, transparent 38%, rgba(0, 0, 0, 0.92) 100%)',
          }}
        />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="px-3 py-1 rounded-full bg-black/75 text-[var(--gold-ink)] text-[length:var(--fs-2xs)] font-extrabold tabular-nums border border-white/10">
            Rank #{guild.rank}
          </span>
          {guild.tier?.name && (
            <span className="text-[length:var(--fs-2xs)] font-bold text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
              {guild.tier.name}
            </span>
          )}
        </div>

        <div className="absolute bottom-3 left-3 right-3 flex items-end gap-3">
          <span
            className="w-11 h-11 rounded-full p-[1.5px] shrink-0"
            style={{ background: 'var(--gold-grad)' }}
          >
            <span className="w-full h-full rounded-full overflow-hidden bg-[var(--panel2)] text-[var(--gold-ink)] flex items-center justify-center">
              <GuildAvatarImg
                pfpUrl={guild.images.pfp}
                bannerUrl={bannerFallback}
                emoji={guild.emoji}
                name={guild.name}
                className="w-full h-full rounded-full object-cover"
              />
            </span>
          </span>

          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-extrabold text-white truncate drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              {guild.emoji ? `${guild.emoji} ` : ''}
              {guild.name}
            </h2>
            <div className="text-[length:var(--fs-2xs)] text-white/80 truncate tabular-nums">
              {guild.leader?.name ? `Leader: ${guild.leader.name}` : 'Guild Hall'}
            </div>
          </div>
        </div>
      </div>

      {/* Guild Stats */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="rounded-2xl bg-[var(--surface)] py-2 px-2">
            <div className="text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)]">Power</div>
            <div className="text-xs sm:text-sm font-extrabold text-[var(--gold-ink)] mt-0.5 truncate">
              {guild.power.toLocaleString('en-US')}
            </div>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] py-2 px-2">
            <div className="text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)]">Members</div>
            <div className="text-xs sm:text-sm font-extrabold mt-0.5">{guild.memberCount}</div>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] py-2 px-2">
            <div className="text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)]">Treasury</div>
            <div className="text-xs sm:text-sm font-extrabold mt-0.5 truncate">
              {guild.treasury >= 1_000_000
                ? `${(guild.treasury / 1_000_000).toFixed(1)}M`
                : guild.treasury.toLocaleString('en-US')}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-[var(--border-soft)] tabular-nums">
          <span className="text-[var(--muted)] truncate">
            {guild.nextTier
              ? `${guild.nextTier.toGo.toLocaleString('en-US')} to ${guild.nextTier.name}`
              : 'Max Tier Reached'}
          </span>
          <span className="font-bold text-[var(--gold-ink)] shrink-0">View Hall →</span>
        </div>
      </div>
    </button>
  );
}

export function formatStatEntries(bonuses: Record<string, number> | null | undefined): [string, number][] {
  if (!bonuses) return [];
  return Object.entries(bonuses).filter(([, val]) => Number(val) !== 0);
}
