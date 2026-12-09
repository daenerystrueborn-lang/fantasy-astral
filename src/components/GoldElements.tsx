import React, { useEffect, useState } from 'react';
import {
  getContainerShapeById,
  getNameStyleById,
  getProfileThemeById,
  resolveDisplayedProfileTags,
  resolveLevelTag,
  resolvePlayerAccessTier,
  type GoldTagDef,
  type NameStyleDef,
  type PlayerCosmetics,
} from '../data/goldStylePack';
import { GoldIcon, PlayerAvatarImg } from './Icons';

export function StyledPlayerName({
  name,
  styleId,
  enabled = true,
  className = '',
  glint = true,
  compact = false,
}: {
  name: string;
  styleId?: string | null;
  enabled?: boolean;
  className?: string;
  glint?: boolean;
  compact?: boolean;
}) {
  const def: NameStyleDef | undefined = enabled ? getNameStyleById(styleId) : undefined;
  if (!def) {
    return <span className={className}>{name}</span>;
  }

  const inlineStyle: React.CSSProperties & { '--g'?: string } = {
    fontFamily: def.fontFamily,
    fontWeight: 700,
    letterSpacing: def.letterSpacing,
    textShadow: def.textShadow,
    WebkitTextStroke: def.stroke,
    '--g': def.glowColor,
    fontSize: compact
      ? def.scale && def.scale < 0.85
        ? '0.78em'
        : undefined
      : def.scale
        ? `${def.scale}em`
        : undefined,
  };

  if (def.gradient) {
    inlineStyle.backgroundImage = def.gradient;
    inlineStyle.WebkitBackgroundClip = 'text';
    inlineStyle.backgroundClip = 'text';
    inlineStyle.color = 'transparent';
  } else if (def.color) {
    inlineStyle.color = def.color;
  }

  return (
    <span
      data-text={name}
      style={inlineStyle}
      className={`gold-nt ${compact ? 'gold-nt-compact' : ''} ${glint && !def.stroke ? 'gold-nt-glint' : ''} ${className}`}
    >
      {name}
    </span>
  );
}

export function GoldTagChip({
  tag,
  size = 'md',
}: {
  tag: GoldTagDef;
  size?: 'sm' | 'md';
}) {
  const styleVars: React.CSSProperties & { '--c'?: string; '--a'?: string; '--b'?: string } = {
    '--c': tag.color ?? 'var(--gold2)',
    '--a': tag.color ?? '#00c6ff',
    '--b': tag.colorB ?? '#0072ff',
  };

  const smClass = size === 'sm' ? 'sm' : '';
  const iconCls = size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5';

  if (tag.kind === 'role') {
    return (
      <span className={`gold-tc ${smClass}`} style={styleVars}>
        <i className="tc-dot" aria-hidden="true" />
        {tag.icon && (
          <span style={{ color: tag.colorB ?? tag.color }} className="inline-flex">
            <GoldIcon name={tag.icon} className={iconCls} />
          </span>
        )}
        <span>{tag.label}</span>
      </span>
    );
  }

  if (tag.kind === 'lvl') {
    return (
      <span className={`gold-tc lvl ${smClass}`} style={styleVars}>
        <b className="tc-num">{tag.levelNum ?? '1'}</b>
        <span>{tag.label}</span>
      </span>
    );
  }

  if (tag.kind === 'grad') {
    return (
      <span className={`gold-tc grad ${smClass}`} style={styleVars}>
        {tag.icon && (
          <span className="tc-ic inline-flex">
            <GoldIcon name={tag.icon} className={iconCls} />
          </span>
        )}
        <span className="tc-tx">{tag.label}</span>
      </span>
    );
  }

  return (
    <span className={`gold-tc ${tag.kind} ${smClass}`} style={styleVars}>
      {tag.icon && (
        <span className="tc-ic inline-flex">
          <GoldIcon name={tag.icon} className={iconCls} />
        </span>
      )}
      <span>{tag.label}</span>
    </span>
  );
}

export interface GoldProfileCardStat {
  label: string;
  value: string;
}

export interface GoldProfileCardProps {
  name: string;
  handle?: string | null;
  level: number;
  subtitle?: string;
  bio?: string | null;
  title?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  premiumActive: boolean;
  role?: string | null;
  isMod?: boolean;
  isStaff?: boolean;
  isAdmin?: boolean;
  isTopTen?: boolean;
  rankings?: Record<string, { position?: number } | undefined> | null;
  cosmetics?: PlayerCosmetics | null;
  hasSavedCosmetics?: boolean;
  stats: [GoldProfileCardStat, GoldProfileCardStat, GoldProfileCardStat];
  badges?: Array<{ id: string; name: string; emoji?: string }>;
  headerSlot?: React.ReactNode;
  topLeftSlot?: React.ReactNode;
  topRightSlot?: React.ReactNode;
  actions?: React.ReactNode;
  engraved?: boolean;
}

export function GoldProfileCard({
  name,
  handle,
  level,
  subtitle,
  bio,
  title,
  avatarUrl,
  bannerUrl,
  premiumActive,
  role,
  isMod,
  isStaff,
  isAdmin,
  isTopTen,
  rankings,
  cosmetics,
  hasSavedCosmetics = false,
  stats,
  badges,
  headerSlot,
  topLeftSlot,
  topRightSlot,
  actions,
  engraved = false,
}: GoldProfileCardProps) {
  const [bannerErr, setBannerErr] = useState(false);

  useEffect(() => {
    setBannerErr(false);
  }, [bannerUrl]);

  const roleInput = {
    role,
    isMod,
    isStaff,
    isAdmin,
    isTopTen,
    premiumActive,
    level,
    title,
    handle,
    name,
    rankings,
    badges,
  };
  const access = resolvePlayerAccessTier(roleInput);
  const canCustom = access.isPremium || access.isOwner;
  const activeCosmetics = canCustom ? cosmetics ?? null : null;
  const theme = getProfileThemeById(activeCosmetics?.profileThemeId);
  const shape = getContainerShapeById(activeCosmetics?.containerShapeId);
  const levelTag = resolveLevelTag(level);
  const displayedTags = resolveDisplayedProfileTags(
    roleInput,
    activeCosmetics?.tagIds,
    Boolean(activeCosmetics && hasSavedCosmetics)
  );

  const bubbleText =
    activeCosmetics?.statusBubble ||
    (access.isOwner
      ? 'Owner · Astral Sovereign'
      : access.isMod
        ? 'Astral Moderator'
        : access.isPremium
          ? 'Astral Sovereign'
          : 'Astral Hunter');

  const decoIcon = activeCosmetics?.avatarDeco ?? (access.isOwner || access.isPremium ? 'crown' : 'sparkle');
  const boxModClass = shape.profileBoxClass;
  const bodyWrapCls = engraved ? 'max-w-6xl mx-auto px-4 sm:px-6' : 'px-4 sm:px-5';

  return (
    <div className={`gold-pf w-full ${engraved ? 'gold-pf-engraved' : ''}`} data-th={theme.id}>
      {/* Banner Header — Edge-to-Edge in Engraved Mode */}
      <div className="gold-pf-bn">
        {bannerUrl && !bannerErr && (
          <img
            src={bannerUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBannerErr(true)}
            className={`absolute inset-0 w-full h-full object-cover ${
              engraved ? 'opacity-80' : 'opacity-72'
            } mix-blend-lighten`}
          />
        )}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: engraved
              ? 'linear-gradient(180deg, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.18) 44%, color-mix(in srgb, var(--pf-bg) 82%, transparent) 84%, var(--pf-bg) 100%)'
              : 'linear-gradient(180deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.35) 55%, var(--pf-bg) 100%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'none',
          }}
        />
        {/* Decorative ornaments only on fallback gradient banner so custom banner art stays clear */}
        {(!bannerUrl || bannerErr) && (
          <>
            <span
              className="absolute pointer-events-none opacity-55"
              style={{ top: engraved ? '64px' : '20px', left: '24%', color: 'var(--pf-accent)' }}
            >
              <GoldIcon name="sparkle" className="w-5 h-5" />
            </span>
            <span
              className="absolute pointer-events-none opacity-45"
              style={{ top: engraved ? '82px' : '54px', right: '18%', color: 'var(--pf-accent)' }}
            >
              <GoldIcon name="flower" className="w-6 h-6" />
            </span>
            <span
              className="absolute pointer-events-none opacity-45"
              style={{ top: engraved ? '120px' : '90px', left: '12%', color: 'var(--pf-accent)' }}
            >
              <GoldIcon name="sparkle" className="w-3.5 h-3.5" />
            </span>
          </>
        )}

        {headerSlot && (
          <div className="relative z-20 max-w-6xl mx-auto px-4 sm:px-6 pt-4">
            {headerSlot}
          </div>
        )}

        {(topLeftSlot || topRightSlot) && (
          <div
            className={`relative z-10 flex items-center justify-between gap-2 ${
              engraved ? 'max-w-6xl mx-auto px-4 sm:px-6 pt-3' : 'px-4 pt-4'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">{topLeftSlot}</div>
            <div className="flex items-center gap-2 shrink-0">{topRightSlot}</div>
          </div>
        )}
      </div>

      {/* Avatar + Status Bubble */}
      <div className={engraved ? 'max-w-6xl mx-auto px-4 sm:px-6' : ''}>
        <div className="gold-pf-top">
          <div className="gold-pf-av">
            <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
              <PlayerAvatarImg src={avatarUrl} name={name} />
            </div>
            {(access.isOwner || access.isPremium) && (
              <i className="pf-deco" aria-hidden="true">
                <GoldIcon name={decoIcon} className="w-4 h-4" />
              </i>
            )}
            <i className="pf-stt tabular-nums" title={`Level ${level}`}>
              {level}
            </i>
          </div>

          <div className="gold-pf-bub truncate">
            <span className="inline-flex items-center gap-2 min-w-0">
              <GoldIcon
                name={access.isOwner || access.isPremium ? 'sparkle' : 'moon'}
                className="w-3.5 h-3.5 shrink-0 text-[var(--pf-accent)]"
              />
              <span className="truncate">{bubbleText}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Nameplate, Handle, Role & Custom Tags */}
      <div className={`${bodyWrapCls} pt-4 space-y-3`}>
        <div className="flex items-center gap-2 flex-wrap">
          {(access.isOwner || access.isPremium) && (
            <span className="text-[var(--pf-accent)] inline-flex items-center gap-1 shrink-0" aria-hidden="true">
              <GoldIcon name="moon" className="w-4 h-4" />
              <GoldIcon name="sparkle" className="w-4 h-4" />
            </span>
          )}
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight min-w-0 break-words">
            <StyledPlayerName
              name={name}
              styleId={activeCosmetics?.nameStyleId}
              enabled={Boolean(activeCosmetics)}
            />
          </h1>
          {(access.isOwner || access.isMod) && (
            <span
              className="text-[var(--pf-accent)] inline-flex shrink-0"
              title={access.isOwner ? 'Bot Owner' : 'Verified Staff'}
            >
              <GoldIcon name="shield" className="w-4 h-4" />
            </span>
          )}
        </div>

        <div className="text-xs sm:text-sm text-[var(--pf-muted)] tabular-nums">
          {handle ? `@${handle} · ` : ''}
          {subtitle || `Lv ${level}`}
        </div>

        <div className="flex flex-wrap gap-2 pt-[var(--sp-0)]">
          {displayedTags.map((tag) => (
            <GoldTagChip key={tag.id} tag={tag} size="sm" />
          ))}
          <GoldTagChip tag={levelTag} size="sm" />
          {badges?.slice(0, 2).map((b) => (
            <span key={b.id} className="gold-tc sm">
              {b.emoji && <span>{b.emoji}</span>}
              <span>{b.name}</span>
            </span>
          ))}
        </div>
      </div>

      {/* About Me (Bio) + 3-Column Stats Summary (Engraved & Non-Truncating) */}
      <div className={`${bodyWrapCls} pt-4 ${engraved ? 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch' : 'space-y-3'}`}>
        <div className={`gold-pf-box ${boxModClass} ${engraved ? 'lg:col-span-6 flex flex-col justify-center' : ''}`}>
          <h2 className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--pf-muted)] mb-1">
            About Me
          </h2>
          <p className="text-sm leading-relaxed text-[var(--txt)]">
            {bio && bio.trim() ? bio : 'No bio set yet. Add a hunter bio in Settings.'}
          </p>
        </div>

        <div
          className={`gold-pf-box ${boxModClass} ${engraved ? 'lg:col-span-6' : ''} grid grid-cols-3 text-center gap-2 sm:gap-3 px-3 sm:px-4 items-center tabular-nums`}
        >
          {stats.map((st) => {
            const isLong = st.value.length > 10;
            return (
              <div key={st.label} className="min-w-0 flex flex-col items-center justify-center">
                <b
                  className={`block font-extrabold text-[var(--pf-accent)] whitespace-nowrap leading-tight ${
                    isLong ? 'text-xs sm:text-lg' : 'text-[length:var(--fs-lg)] sm:text-xl'
                  }`}
                >
                  {st.value}
                </b>
                <span className="block text-[length:var(--fs-2xs)] text-[var(--pf-muted)] mt-0.5 truncate max-w-full">
                  {st.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Actions */}
      {actions && (
        <div className={`${bodyWrapCls} pt-4 pb-1 flex flex-wrap gap-3`}>
          {actions}
        </div>
      )}
      {!actions && <div className="h-3" />}
    </div>
  );
}
