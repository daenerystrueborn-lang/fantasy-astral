import React, { useEffect, useState } from 'react';
import {
  AVATAR_DECOS,
  CONTAINER_SHAPES,
  DEFAULT_PLAYER_COSMETICS,
  GOLD_TAGS,
  NAME_STYLES,
  PROFILE_THEMES,
  canCustomizeCosmetics,
  canUseGoldTag,
  getContainerShapeById,
  getDefaultTagsForAccess,
  resolveInitialTagsForDraft,
  resolvePlayerAccessTier,
  resolvePlayerRoleBadge,
  type AvatarDecoId,
  type ContainerShapeId,
  type PlayerCosmetics,
  type ProfileThemeId,
} from '../data/goldStylePack';
import type { PlayerState } from '../engine/gameRules';
import { GoldProfileCard, GoldTagChip, StyledPlayerName } from './GoldElements';
import { GoldIcon, type GoldIconName } from './Icons';

interface StyleStudioProps {
  state: PlayerState;
  rankings?: Record<string, { position: number; of: number }>;
  isTopTen?: boolean;
  savedCosmetics?: PlayerCosmetics | null;
  onSaveCosmetics: (next: PlayerCosmetics) => Promise<void>;
  onResetCosmetics: () => Promise<void>;
  onPreviewThemeChange?: (theme: ProfileThemeId | null) => void;
  onOpenPremium: () => void;
  onOpenLogin?: () => void;
  onToast: (msg: string) => void;
}

const DECO_ICON_MAP: Record<AvatarDecoId, GoldIconName> = {
  sparkle: 'sparkle',
  flower: 'flower',
  crown: 'crown',
  moon: 'moon',
  gem: 'gem',
  heart: 'heart',
};

export function StyleStudio({
  state,
  rankings,
  isTopTen,
  savedCosmetics,
  onSaveCosmetics,
  onResetCosmetics,
  onPreviewThemeChange,
  onOpenPremium,
  onOpenLogin,
  onToast,
}: StyleStudioProps) {
  const roleInput = {
    role: state.role,
    isMod: state.isMod,
    isStaff: state.isStaff,
    isAdmin: state.isAdmin,
    isTopTen,
    premiumActive: state.premiumActive,
    level: state.level,
    title: state.rankTitle,
    handle: state.settings.handle,
    name: state.settings.name,
    rankings,
  };
  const access = resolvePlayerAccessTier(roleInput);
  const canEdit = canCustomizeCosmetics(state.premiumActive, access.isOwner);
  const initialDraft: PlayerCosmetics = savedCosmetics
    ? {
        ...savedCosmetics,
        tagIds: resolveInitialTagsForDraft(access, savedCosmetics.tagIds),
      }
    : {
        ...DEFAULT_PLAYER_COSMETICS,
        tagIds: getDefaultTagsForAccess(access),
      };
  const [draft, setDraft] = useState<PlayerCosmetics>(initialDraft);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(
      savedCosmetics
        ? {
            ...savedCosmetics,
            tagIds: resolveInitialTagsForDraft(access, savedCosmetics.tagIds),
          }
        : {
            ...DEFAULT_PLAYER_COSMETICS,
            tagIds: getDefaultTagsForAccess(access),
          }
    );
  }, [savedCosmetics, access.isOwner, access.isMod, access.isTopTen, access.isPremium]);

  useEffect(() => {
    return () => {
      onPreviewThemeChange?.(null);
    };
  }, [onPreviewThemeChange]);

  const roleBadge = resolvePlayerRoleBadge(roleInput);
  const maxTags = access.isOwner ? 5 : access.isMod ? 4 : 3;
  const displayName = state.settings.name || 'Hunter';

  const handleToggleTag = (tagId: string) => {
    const check = canUseGoldTag(tagId, access);
    if (!check.allowed && check.lockLabel !== 'Premium') {
      if (check.lockLabel === 'Mods Only') {
        onToast('Moderator, Staff, Support & Updates badges are exclusively for Moderators.');
      } else if (check.lockLabel === 'Top 10 Only') {
        onToast('Veteran & Mythic badges unlock for players ranked Top 10 on the leaderboard.');
      } else if (check.lockLabel === 'Owner Only') {
        onToast('Celestial & Royal badges are reserved for the Owner.');
      }
      return;
    }
    setDraft((prev) => {
      const exists = prev.tagIds.includes(tagId);
      if (exists) {
        return { ...prev, tagIds: prev.tagIds.filter((t) => t !== tagId) };
      }
      if (prev.tagIds.length >= maxTags) {
        return { ...prev, tagIds: [...prev.tagIds.slice(1), tagId] };
      }
      return { ...prev, tagIds: [...prev.tagIds, tagId] };
    });
  };

  const handleSelectTheme = (id: ProfileThemeId) => {
    setDraft((prev) => ({ ...prev, profileThemeId: id }));
    onPreviewThemeChange?.(id);
  };

  const handleSelectNameStyle = (id: string) => {
    setDraft((prev) => ({ ...prev, nameStyleId: id }));
  };

  const handleSelectShape = (id: ContainerShapeId) => {
    const def = getContainerShapeById(id);
    if (!def.supportsProfileBox) {
      onToast(`${def.label} badge previewed — pick Gold Panel, Cut Corners, Arch, Soft Squircle, Framed, Heads Up, or Ticket for your profile card.`);
      return;
    }
    setDraft((prev) => ({ ...prev, containerShapeId: id }));
  };

  const handleSave = async () => {
    if (!canEdit) {
      onOpenPremium();
      return;
    }
    try {
      setSaving(true);
      await onSaveCosmetics(draft);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!canEdit) return;
    try {
      setSaving(true);
      await onResetCosmetics();
      setDraft(DEFAULT_PLAYER_COSMETICS);
      onPreviewThemeChange?.(null);
    } finally {
      setSaving(false);
    }
  };

  const rankTags = GOLD_TAGS.filter((t) => t.category === 'rank');
  const specialTags = GOLD_TAGS.filter((t) => t.category === 'special');
  const levelTags = GOLD_TAGS.filter((t) => t.category === 'level');

  return (
    <div className="space-y-8">
      {/* Live Preview Conversion Banner OR Save Bar */}
      {!canEdit ? (
        <div className="gold-sh sh-accent flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--gold-ink)]">
              <GoldIcon name="sparkle" className="w-4 h-4" />
              Try Style Studio · Live Sandbox
            </div>
            <p className="text-xs sm:text-sm text-[var(--ink)]/90 max-w-2xl leading-relaxed">
              Tap any Theme, Name Style, Container Shape, or Avatar Emblem below to transform the live app &amp; preview card.{' '}
              {state.signedIn
                ? 'Activate Sovereign Premium to equip and display your style to everyone.'
                : 'Sign in with Sovereign Premium to save and display your style across the realm.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDraft({
                  ...DEFAULT_PLAYER_COSMETICS,
                  tagIds: getDefaultTagsForAccess(access),
                });
                onPreviewThemeChange?.(null);
              }}
              className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
            >
              Reset Preview
            </button>
            {!state.signedIn && onOpenLogin && (
              <button
                type="button"
                onClick={onOpenLogin}
                className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
              >
                Sign in
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPremium}
              className="btn-gold px-5 py-2 text-xs cursor-pointer whitespace-nowrap"
            >
              Unlock &amp; Save
            </button>
          </div>
        </div>
      ) : (
        <div className="gold-sh flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--gold-ink)]">
              Live App &amp; Profile Cosmetics
            </div>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Picking a Profile Theme transforms buttons, progress bars &amp; accents across the whole app, plus your public Profile &amp; Leaderboard flair.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={handleReset}
              className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              Reset Default
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="btn-gold px-5 py-2 text-xs cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      )}

      {/* Live Preview Card + Theme-Reactive Progress Bar */}
      <section aria-labelledby="style-preview-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="style-preview-heading" className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            Live Profile Preview
          </h2>
          <span className="text-xs text-[var(--gold-ink)] font-semibold">
            {canEdit ? 'Interactive Premium Preview' : 'Interactive Sandbox (Upgrade to Save)'}
          </span>
        </div>

        <GoldProfileCard
          name={displayName}
          handle={state.settings.handle}
          level={state.level}
          subtitle={`Lv ${state.level}${state.rankTitle ? ` · ${state.rankTitle}` : ''}`}
          bio={state.settings.bio}
          title={state.rankTitle}
          avatarUrl={state.pfpUrl}
          bannerUrl={state.bannerUrl}
          premiumActive={true}
          role={state.role}
          isMod={state.isMod}
          isStaff={state.isStaff}
          isAdmin={state.isAdmin}
          isTopTen={access.isTopTen}
          rankings={rankings}
          cosmetics={draft}
          hasSavedCosmetics={true}
          stats={[
            { label: 'Solars', value: state.solars.toLocaleString('en-US') },
            { label: 'Gems', value: state.gems.toLocaleString('en-US') },
            { label: 'PvP Record', value: `${state.wins}W / ${state.losses}L` },
          ]}
        />

        <div className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-4 space-y-2">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="font-bold text-[var(--gold-ink)]">
              Theme-Reactive Progress &amp; Navigation Accent
            </span>
            <span className="text-[var(--muted)]">Active Theme: {draft.profileThemeId}</span>
          </div>
          <div className="h-2.5 theme-progress-track">
            <div className="theme-progress-fill" style={{ width: '74%' }} />
          </div>
        </div>
      </section>

      {/* Profile Theme + Status Bubble & Avatar Emblem */}
      <section aria-labelledby="theme-bubble-heading" className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="gold-sh space-y-4">
          <div>
            <h2 id="theme-bubble-heading" className="text-base font-extrabold text-[var(--ink)]">
              Profile &amp; App Theme
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Changes your engraved profile backdrop, plus all app buttons, highlights, and accent glow.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {PROFILE_THEMES.map((th) => {
              const selected = draft.profileThemeId === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleSelectTheme(th.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold cursor-pointer border transition-colors ${
                    selected
                      ? 'gold-fill border-transparent'
                      : 'bg-[var(--surface)] border-[var(--border-soft)] text-[var(--ink)] hover:border-[var(--gold2)]/60'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border border-black/40"
                    style={{ background: th.accent }}
                    aria-hidden="true"
                  />
                  <span>{th.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="gold-sh space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-[var(--ink)]">
              Status Bubble &amp; Avatar Emblem
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Shown beside your avatar at the top of your Gold Profile Card.
            </p>
          </div>

          <input
            type="text"
            maxLength={60}
            value={draft.statusBubble}
            onChange={(e) => setDraft((prev) => ({ ...prev, statusBubble: e.target.value }))}
            placeholder="Moonlit thoughts, grinding Tower Floor 40..."
            aria-label="Status bubble message"
            className="w-full px-4 py-2 rounded-xl bg-[var(--panel)] border border-[var(--border-soft)] text-xs text-[var(--ink)]"
          />

          <div className="flex flex-wrap gap-2">
            {AVATAR_DECOS.map((d) => {
              const active = draft.avatarDeco === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDraft((prev) => ({ ...prev, avatarDeco: d.id }))}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-full text-xs font-bold cursor-pointer border ${
                    active
                      ? 'gold-fill border-transparent'
                      : 'bg-[var(--surface)] border-[var(--border-soft)] text-[var(--ink)] hover:border-[var(--gold2)]/60'
                  }`}
                >
                  <GoldIcon name={DECO_ICON_MAP[d.id]} className="w-3.5 h-3.5" />
                  <span>{d.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* All 30 Name Styles */}
      <section aria-labelledby="name-styles-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="name-styles-heading" className="text-base font-extrabold">
              Name Styles (30)
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Animated glints, custom typography, and glowing borders visible across Leaderboards and Profiles.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {NAME_STYLES.map((st, idx) => {
            const active = draft.nameStyleId === st.id;
            return (
              <button
                key={st.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectNameStyle(st.id)}
                style={{ '--g': st.glowColor, '--d': `${(idx * 0.12).toFixed(2)}s` } as React.CSSProperties}
                className={`gold-plate text-left cursor-pointer ${
                  active ? 'ring-2 ring-[var(--gold1)]' : ''
                }`}
              >
                <span
                  className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center font-extrabold text-sm text-[#0b0a07] border-2 border-[var(--border-soft)]"
                  style={{
                    background: `${st.glowColor}`,
                  }}
                >
                  {(displayName || st.sampleName).charAt(0).toUpperCase()}
                </span>

                <span className="min-w-0 flex-1 relative z-10">
                  <span className="block truncate text-lg sm:text-xl leading-snug">
                    <StyledPlayerName
                      name={displayName || st.sampleName}
                      styleId={st.id}
                      enabled={true}
                      compact
                    />
                  </span>
                  <span className="block text-[length:var(--fs-2xs)] text-[var(--muted)] truncate mt-0.5">
                    {st.statusPreview || 'Astral Sovereign'}
                  </span>
                </span>

                <span className="relative z-10 shrink-0 px-3 py-1 rounded-full bg-black/55 border border-white/10 text-[length:var(--fs-2xs)] font-bold text-[var(--gold1)]">
                  {active ? 'Equipped' : st.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Container Shapes Showcase & Selector */}
      <section aria-labelledby="container-shapes-heading" className="space-y-3">
        <div>
          <h2 id="container-shapes-heading" className="text-base font-extrabold">
            Container Shapes (12 Gold UI Shapes)
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Select a card shape for your Profile About Me &amp; Stats containers, or preview all 12 Gold UI Pack shapes.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
          {CONTAINER_SHAPES.map((shape) => {
            const selected = draft.containerShapeId === shape.id;
            const isGoldFill = shape.id === 'ticket' || shape.id === 'hex';
            const isLightBubble = shape.id === 'bubble';
            const isRadialCompact = shape.id === 'hex' || shape.id === 'circle';
            const textCls = isGoldFill
              ? 'text-[var(--gold-text)]'
              : isLightBubble
                ? 'text-[#0b0a07]'
                : 'text-[var(--ink)]';

            return (
              <button
                key={shape.id}
                type="button"
                aria-pressed={selected}
                onClick={() => handleSelectShape(shape.id)}
                className={`rounded-2xl bg-[var(--panel)]/85 border p-4 text-left cursor-pointer transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-3 ${
                  selected
                    ? 'border-[var(--gold1)] ring-2 ring-[var(--gold1)]/45'
                    : 'border-[var(--border-soft)] hover:border-[var(--gold2)]/50'
                }`}
              >
                <div className="flex-1 flex items-center justify-center min-h-[116px] pt-2">
                  <div
                    data-folder-label={shape.id === 'folder' ? 'Roster' : undefined}
                    className={`gold-sh ${shape.previewClass} ${
                      isRadialCompact
                        ? 'w-[126px] h-[126px] !p-3 flex flex-col items-center justify-center'
                        : shape.id === 'bubble'
                          ? 'w-full mb-2.5 !py-4'
                          : shape.id === 'folder'
                            ? 'w-full !mt-4 !py-4'
                            : 'w-full !py-4'
                    }`}
                  >
                    <div
                      className={`flex items-center gap-2 ${
                        isRadialCompact ? 'flex-col justify-center text-center' : 'justify-between'
                      }`}
                    >
                      <span className={`font-extrabold text-sm leading-tight ${textCls}`}>
                        {shape.label}
                      </span>
                      <span
                        className={`text-[length:var(--fs-2xs)] font-bold px-2 py-[var(--sp-0)] rounded-full whitespace-nowrap shrink-0 ${
                          selected
                            ? 'gold-fill'
                            : shape.supportsProfileBox
                              ? 'bg-black/45 text-[var(--gold1)]'
                              : 'bg-black/35 text-[var(--muted)]'
                        }`}
                      >
                        {selected ? 'Active' : shape.supportsProfileBox ? 'Profile Box' : 'UI Crest'}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[var(--muted)] px-[var(--sp-0)]">
                  {shape.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Role Badge & Tags */}
      <section aria-labelledby="role-tags-heading" className="gold-sh space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="role-tags-heading" className="text-base font-extrabold text-[var(--ink)]">
              Role &amp; Profile Tags (Pick up to {maxTags})
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Role-gated tags unlock automatically by tier: Mods (Moderator, Staff, Support, Updates) · Top 10 Leaderboard (Veteran, Mythic) · Free Hunters (Hunter, Elite).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--muted)]">Active Role:</span>
            <GoldTagChip tag={roleBadge} size="sm" />
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--gold1)]">Ranks &amp; Role Badges</div>
            <div className="flex flex-wrap gap-2">
              {rankTags.map((tag) => {
                const accessCheck = canUseGoldTag(tag.id, access);
                const active = draft.tagIds.includes(tag.id) && accessCheck.allowed;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleToggleTag(tag.id)}
                    title={accessCheck.lockLabel ? `${tag.label} (${accessCheck.lockLabel})` : tag.label}
                    className={`relative cursor-pointer rounded-xl transition-transform inline-flex items-center gap-2 ${
                      !accessCheck.allowed
                        ? 'opacity-45 grayscale-[30%]'
                        : active
                          ? 'ring-2 ring-[var(--gold1)] ring-offset-2 ring-offset-[var(--bg)] hover:-translate-y-0.5'
                          : 'opacity-85 hover:opacity-100 hover:-translate-y-0.5'
                    }`}
                  >
                    <GoldTagChip tag={tag} />
                    {accessCheck.lockLabel && (
                      <span className="inline-flex items-center gap-1 px-2 py-[var(--sp-0)] rounded-full bg-black/75 border border-white/10 text-[length:var(--fs-2xs)] font-bold text-white/80">
                        <GoldIcon name="lock" className="w-2.5 h-2.5" />
                        {accessCheck.lockLabel}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--gold-ink)]">Special Tags</div>
            <div className="flex flex-wrap gap-2">
              {specialTags.map((tag) => {
                const accessCheck = canUseGoldTag(tag.id, access);
                const active = draft.tagIds.includes(tag.id) && accessCheck.allowed;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleToggleTag(tag.id)}
                    className={`cursor-pointer rounded-xl transition-transform ${
                      !accessCheck.allowed
                        ? 'opacity-45'
                        : active
                          ? 'ring-2 ring-[var(--gold1)] ring-offset-2 ring-offset-[var(--bg)] hover:-translate-y-0.5'
                          : 'opacity-85 hover:opacity-100 hover:-translate-y-0.5'
                    }`}
                  >
                    <GoldTagChip tag={tag} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[#2fe0b0]">Level Badges</div>
            <div className="flex flex-wrap gap-2">
              {levelTags.map((tag) => {
                const accessCheck = canUseGoldTag(tag.id, access);
                const active = draft.tagIds.includes(tag.id) && accessCheck.allowed;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleToggleTag(tag.id)}
                    className={`cursor-pointer rounded-xl transition-transform ${
                      !accessCheck.allowed
                        ? 'opacity-45'
                        : active
                          ? 'ring-2 ring-[var(--gold1)] ring-offset-2 ring-offset-[var(--bg)] hover:-translate-y-0.5'
                          : 'opacity-85 hover:opacity-100 hover:-translate-y-0.5'
                    }`}
                  >
                    <GoldTagChip tag={tag} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
