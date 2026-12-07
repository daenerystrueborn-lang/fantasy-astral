import React, { useEffect, useState } from 'react';
import type { GemPackage, PremiumPlan } from '../data/botData';
import { PROFILE_THEMES, type ProfileThemeId } from '../data/goldStylePack';
import type { PlayerState } from '../engine/gameRules';
import { FadeUp } from './FadeUp';
import { StyledPlayerName } from './GoldElements';
import { GoldIcon } from './Icons';

interface PremiumViewProps {
  state: PlayerState;
  plans: PremiumPlan[];
  gemPackages: GemPackage[];
  onBack: () => void;
  onOpenLogin: () => void;
  onOpenStyleStudio: () => void;
  onPreviewThemeChange?: (theme: ProfileThemeId | null) => void;
  onToast: (msg: string) => void;
}

const PLAN_DESCRIPTIONS: Record<string, string> = {
  weekly: 'Fast 7-day coverage with full Gold Style access and 2x daily Solar stipends.',
  monthly: 'Best value monthly pass. Supercharged XP, Auto-Revive, and Style Studio access.',
  yearly: 'Full-year Astral Sovereign tier with the lowest daily rate and continuous coverage.',
};

const PLAN_HIGHLIGHTS: Record<string, Array<{ icon: 'coin' | 'bolt' | 'sparkle' | 'crown'; b: string; text: string }>> = {
  weekly: [
    { icon: 'coin', b: '2x Solars', text: 'daily stipend boost' },
    { icon: 'sparkle', b: '30 Styles', text: '+ 12 container shapes' },
  ],
  monthly: [
    { icon: 'bolt', b: '+25% XP', text: 'Season Pass & Fame boost' },
    { icon: 'sparkle', b: 'Gold Studio', text: 'full profile & tag customization' },
  ],
  yearly: [
    { icon: 'crown', b: '365 Days', text: 'uninterrupted Sovereign status' },
    { icon: 'sparkle', b: 'Priority', text: 'all Gold UI themes & shapes' },
  ],
};

export function PremiumView({
  state,
  plans,
  gemPackages,
  onBack,
  onOpenLogin,
  onOpenStyleStudio,
  onPreviewThemeChange,
  onToast,
}: PremiumViewProps) {
  const [selectedCmd, setSelectedCmd] = useState<string | null>(null);
  const [previewThemeId, setPreviewThemeId] = useState<ProfileThemeId>('crimson');
  const activePreviewTheme =
    PROFILE_THEMES.find((t) => t.id === previewThemeId) ?? PROFILE_THEMES[0];

  useEffect(() => {
    return () => {
      onPreviewThemeChange?.(null);
    };
  }, [onPreviewThemeChange]);

  const handleCopyCommand = async (cmd: string, label: string) => {
    setSelectedCmd(cmd);
    try {
      await navigator.clipboard.writeText(cmd);
      onToast(`Copied "${cmd}" for ${label}. Paste in WhatsApp bot chat.`);
    } catch {
      onToast(`Send "${cmd}" in WhatsApp bot chat to activate ${label}.`);
    }
  };

  return (
    <div className="space-y-8 pb-8">
      {/* Shared SVG gradients matching Gold UI Pack Pricing Cards */}
      <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
        <defs>
          <linearGradient id="astralPcGoldWave" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--gold1)" />
            <stop offset="1" stopColor="var(--gold3)" stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id="astralPcSilverWave" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--ink)" />
            <stop offset="1" stopColor="var(--muted)" stopOpacity="0.12" />
          </linearGradient>
          <linearGradient id="astralPcGoldOrb" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gold1)" />
            <stop offset="0.55" stopColor="var(--gold2)" />
            <stop offset="1" stopColor="var(--gold3)" />
          </linearGradient>
          <linearGradient id="astralPcSilverOrb" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.55" stopColor="#c9c3b4" />
            <stop offset="1" stopColor="#6f6a5f" />
          </linearGradient>
        </defs>
      </svg>

      {/* Structured Full-Bleed Sovereign Hero */}
      <section
        aria-label="Astral Sovereign Pass"
        className="relative w-full overflow-hidden pt-14 sm:pt-16 pb-7 sm:pb-9 min-h-[260px] sm:min-h-[325px] flex items-end border-b border-[var(--border-soft)]"
      >
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden select-none"
          aria-hidden="true"
        >
          <div
            className="absolute inset-y-0 right-0 w-full sm:w-[70%] lg:w-[64%] overflow-hidden"
            style={{
              WebkitMaskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.35) 16%, rgba(0,0,0,0.9) 38%, #000 72%, rgba(0,0,0,0.92) 94%, transparent 100%)',
              maskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.35) 16%, rgba(0,0,0,0.9) 38%, #000 72%, rgba(0,0,0,0.92) 94%, transparent 100%)',
            }}
          >
            <img
              src="/assets/aistudio/__vivian_65b02315.jpeg"
              alt=""
              loading="eager"
              decoding="async"
              className="w-full h-full object-cover object-[50%_34%] contrast-[1.03]"
            />
          </div>
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, var(--bg) 0%, color-mix(in srgb, var(--bg) 68%, transparent) 30%, color-mix(in srgb, var(--bg) 22%, transparent) 54%, transparent 74%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, transparent 64%, color-mix(in srgb, var(--bg) 55%, transparent) 84%, var(--bg) 100%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 52% 82% at 80% 42%, color-mix(in srgb, var(--gold2) 12%, transparent), transparent 72%)',
            }}
          />
        </div>

        <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <FadeUp immediate index={0} className="max-w-lg">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)] inline-flex items-center gap-1.5 dark:drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
              <GoldIcon name="crown" className="w-3.5 h-3.5" />
              Astral Sovereign Pass
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--ink)] mt-0.5 dark:drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
              Premium Plans &amp; Gems
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ink)]/85 mt-1 font-medium dark:drop-shadow-[0_1px_8px_rgba(0,0,0,0.92)]">
              Unlock custom name styles, app themes, shapes &amp; Sovereign multipliers
            </p>
          </FadeUp>

          <FadeUp immediate index={1} className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenStyleStudio}
              className="btn-gold px-4 py-2 text-xs cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <GoldIcon name="sparkle" className="w-3.5 h-3.5" />
              {state.signedIn && state.premiumActive ? 'Open Style Studio' : 'Try Style Studio'}
            </button>
          </FadeUp>
        </div>
      </section>

      <FadeUp index={1} className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
      {/* Gold UI Pack 3-Tier Pricing Cards */}
      <section aria-labelledby="pricing-cards-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="pricing-cards-heading" className="text-lg font-extrabold">
              Membership Coverage
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Unlock custom 30 Name Styles, 8 Profile Themes, 13 Container Shapes, Custom Tags, plus in-game multipliers visible to everyone.
            </p>
          </div>
          {state.premiumActive && (
            <span className="gold-tc gold sm">
              <GoldIcon name="crown" className="w-3.5 h-3.5" />
              <span>Premium Active</span>
            </span>
          )}
        </div>

        {plans.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-96 rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="gold-pc">
            {plans.map((plan, idx) => {
              const isFeatured = Boolean(plan.popular || plan.id === 'monthly');
              const isPlatinum = plan.id === 'yearly' || (!isFeatured && idx === 2);
              const perDay = plan.perDayNaira ?? Math.round(plan.priceNaira / Math.max(1, plan.durationDays));
              const highlights = PLAN_HIGHLIGHTS[plan.id] ?? PLAN_HIGHLIGHTS.weekly;
              const cmd = `.premium buy ${plan.id}`;
              const allPerks = plan.perks.includes('Gold Style Studio (30 Name Styles)')
                ? plan.perks
                : [...plan.perks, 'Gold Style Studio & Public Profile Flair'];

              return (
                <div
                  key={plan.id}
                  className={`gold-pl ${isFeatured ? 'ft' : isPlatinum ? 'pw' : ''}`}
                >
                  {/* Swirling SVG backdrop */}
                  <svg className="pl-bg" viewBox="0 0 260 220" fill="none" strokeLinecap="round" aria-hidden="true">
                    {isFeatured ? (
                      <>
                        <path d="M150-20C240 30 110 85 200 135S265 205 235 260" stroke="url(#astralPcGoldWave)" strokeWidth="34" opacity=".6" />
                        <path d="M205-30C300 20 175 85 270 140" stroke="url(#astralPcGoldWave)" strokeWidth="18" opacity=".45" />
                        <path d="M100 10l86 80-86 80" stroke="url(#astralPcGoldWave)" strokeWidth="24" opacity=".25" />
                        <g fill="var(--gold1)">
                          <circle cx="40" cy="34" r="1.8" />
                          <circle cx="96" cy="22" r="1.2" fill="#fff" />
                          <circle cx="168" cy="60" r="1.4" />
                          <circle cx="222" cy="186" r="1.8" />
                          <path d="M150 28l2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-7-2.5 7-2.5z" />
                        </g>
                      </>
                    ) : isPlatinum ? (
                      <>
                        <path d="M165-10C245 45 125 95 205 145S258 215 238 255" stroke="url(#astralPcSilverWave)" strokeWidth="26" opacity=".3" />
                        <path d="M215-20C290 35 185 95 265 145" stroke="url(#astralPcSilverWave)" strokeWidth="14" opacity=".22" />
                        <path d="M95 25l76 72-76 72" stroke="url(#astralPcSilverWave)" strokeWidth="20" opacity=".14" />
                        <circle cx="64" cy="46" r="1.4" fill="#fff" />
                        <circle cx="130" cy="14" r="1.1" fill="#fff" />
                        <circle cx="210" cy="176" r="1.4" fill="#fff" />
                      </>
                    ) : (
                      <>
                        <path d="M170-10C250 40 130 90 210 140S260 210 240 250" stroke="url(#astralPcGoldWave)" strokeWidth="28" opacity=".5" />
                        <path d="M218-20C292 30 188 90 266 140" stroke="url(#astralPcGoldWave)" strokeWidth="14" opacity=".35" />
                        <path d="M92 30l78 72-78 72" stroke="url(#astralPcGoldWave)" strokeWidth="20" opacity=".18" />
                        <circle cx="58" cy="40" r="1.6" fill="var(--gold1)" />
                        <circle cx="122" cy="16" r="1.1" fill="#fff" />
                        <circle cx="204" cy="172" r="1.6" fill="var(--gold1)" />
                      </>
                    )}
                  </svg>

                  {isFeatured && <span className="pl-pop">Most popular</span>}

                  {/* Embossed Orb Icon */}
                  <div className="pl-ic" aria-hidden="true">
                    <svg viewBox="0 0 48 48" className="w-full h-full block">
                      <circle cx="24" cy="24" r="23" fill={isPlatinum ? 'url(#astralPcSilverOrb)' : 'url(#astralPcGoldOrb)'} />
                      <circle cx="24" cy="24" r="22.5" fill="none" stroke="#fff" strokeOpacity={isPlatinum ? '0.5' : '0.38'} />
                      {isFeatured ? (
                        <>
                          <path d="M13 33c6 2 11-3 11-9s5-11 11-9" fill="none" stroke="#17110A" strokeWidth="4.5" strokeLinecap="round" />
                          <path d="M13 24c4 0 6-2 8-5M27 29c2-3 4-5 8-5" fill="none" stroke="#17110A" strokeWidth="3.5" strokeLinecap="round" opacity=".7" />
                        </>
                      ) : isPlatinum ? (
                        <path d="M14 18c6-4 12-2 14 4s6 8 8 6M12 30c5 3 10 1 12-3" fill="none" stroke="#2a2620" strokeWidth="4.5" strokeLinecap="round" />
                      ) : (
                        <path d="M12 31c7 1 10-4 12-8s6-7 12-5M12 22c5-3 9-1 12 3s7 6 12 4" fill="none" stroke="#17110A" strokeWidth="4.5" strokeLinecap="round" />
                      )}
                      <ellipse cx="24" cy="10" rx="14" ry="6" fill="#fff" opacity=".24" />
                    </svg>
                  </div>

                  <h3 className="text-xl font-bold text-[var(--ink)]">{plan.label}</h3>
                  <p className="text-xs sm:text-sm text-[var(--muted)] mt-1 mb-4 leading-relaxed min-h-[38px]">
                    {PLAN_DESCRIPTIONS[plan.id] ?? `${plan.durationDays} days of Astral Sovereign benefits.`}
                  </p>

                  <div className="pl-pr tabular-nums">
                    <span>₦{plan.priceNaira.toLocaleString('en-US')}</span>{' '}
                    <small>/ {plan.durationDays} days</small>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopyCommand(cmd, plan.label)}
                    className={`w-full py-2.5 px-4 rounded-full text-xs font-extrabold cursor-pointer mb-4 transition-all ${
                      isFeatured
                        ? 'btn-gold'
                        : isPlatinum
                          ? 'btn-outline-gold'
                          : 'bg-[var(--panel2)] hover:bg-[var(--card-hover)] text-[var(--ink)] border border-[var(--line)]'
                    }`}
                  >
                    {selectedCmd === cmd ? `Command Copied (${cmd})` : `Choose ${plan.label}`}
                  </button>

                  <div className="space-y-1">
                    <div className="pl-fr tabular-nums">
                      <GoldIcon name="coin" className="w-4 h-4 text-[var(--gold2)]" />
                      <span>
                        <b>₦{perDay.toLocaleString('en-US')}/day</b> effective rate
                      </span>
                    </div>
                    {highlights.map((h) => (
                      <div key={h.b} className="pl-fr">
                        <GoldIcon name={h.icon} className="w-4 h-4 text-[var(--gold2)]" />
                        <span>
                          <b>{h.b}</b> {h.text}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="pl-dv">
                    {isPlatinum ? 'MONTHLY +' : isFeatured ? 'WEEKLY +' : 'INCLUDED'}
                  </div>

                  <ul className="pl-cl">
                    {allPerks.map((perk) => (
                      <li key={perk}>{perk}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}

        {selectedCmd && (
          <div className="gold-sh sh-accent flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--gold-ink)]">
                WhatsApp Bot Command Ready
              </div>
              <p className="text-xs sm:text-sm text-[var(--ink)] mt-0.5">
                Send <code className="px-2 py-0.5 rounded bg-[var(--panel2)] text-[var(--gold-ink)] font-mono">{selectedCmd}</code> in Astral Bot chat to complete your activation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopyCommand(selectedCmd, 'Selected Plan')}
              className="btn-gold px-4 py-1.5 text-xs cursor-pointer whitespace-nowrap"
            >
              Copy Again
            </button>
          </div>
        )}
      </section>

      {/* Interactive 8-Theme Realm Preview */}
      <section aria-labelledby="theme-preview-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="theme-preview-heading" className="text-lg font-extrabold">
              Try Realm Colorways Live
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Preview how your Premium profile theme recolors cards, nameplates, and controls across Astral Fantasy.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenStyleStudio}
            className="btn-outline-gold px-3.5 py-1.5 text-xs cursor-pointer whitespace-nowrap"
          >
            {state.signedIn && state.premiumActive ? 'Apply in Style Studio →' : 'Try Style Studio →'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
            {PROFILE_THEMES.map((th) => {
              const selected = th.id === activePreviewTheme.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setPreviewThemeId(th.id);
                    onPreviewThemeChange?.(th.id);
                  }}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-2xl border text-left cursor-pointer transition-all ${
                    selected
                      ? 'bg-[var(--card-hover)] border-[var(--gold1)] shadow-sm'
                      : 'bg-[var(--card)] border-[var(--border-soft)] hover:border-[var(--gold2)]/50'
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded-full shrink-0 border border-white/25"
                    style={{
                      background: `linear-gradient(135deg, ${th.accent}, ${th.bannerFrom})`,
                    }}
                  />
                  <span className="text-xs font-bold truncate">{th.label}</span>
                </button>
              );
            })}
          </div>

          <div
            className="lg:col-span-7 gold-pf"
            data-th={activePreviewTheme.id}
          >
            <div
              className="relative h-24 px-5 flex items-center justify-between"
              style={{
                background: `linear-gradient(135deg, ${activePreviewTheme.bannerFrom}, ${activePreviewTheme.bannerTo})`,
              }}
            >
              <span className="px-3 py-1 rounded-full bg-black/50 border border-white/15 text-[11px] font-bold text-white">
                {activePreviewTheme.label} Theme
              </span>
              <span
                className="px-3 py-1 rounded-full text-[11px] font-extrabold text-[#110c05]"
                style={{ background: activePreviewTheme.accent }}
              >
                App-Wide Accent
              </span>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="text-2xl font-extrabold leading-tight">
                    <StyledPlayerName
                      name={state.signedIn ? state.settings.name || 'Hunter' : 'Shadow Monarch'}
                      styleId="gold_foil"
                      enabled
                      glint={false}
                    />
                  </div>
                  <p className="text-xs text-[var(--mut)]">
                    Recolors navigation pills, progress bars, action buttons, and public badges live across the app.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="px-4 py-2 rounded-full text-xs font-extrabold text-[#110c05]"
                    style={{ background: activePreviewTheme.accent }}
                  >
                    Primary Action
                  </span>
                  <span
                    className="px-4 py-2 rounded-full text-xs font-bold border"
                    style={{ borderColor: activePreviewTheme.accent, color: activePreviewTheme.accent }}
                  >
                    Secondary
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--mut)] tabular-nums">
                  <span>Sovereign Pass &amp; XP Bar Preview</span>
                  <span style={{ color: activePreviewTheme.accent }}>78%</span>
                </div>
                <div className="h-2.5 theme-progress-track">
                  <div className="theme-progress-fill" style={{ width: '78%' }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Gem Top-up Packages */}
      {gemPackages.length > 0 && (
        <section aria-labelledby="gem-packages-heading" className="space-y-4">
          <div>
            <h2 id="gem-packages-heading" className="text-lg font-extrabold">
              Gem Top-Up Packs
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Need Astral Gems for seasonal character spins and exclusive relics? Tap any pack to copy its bot command.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 tabular-nums">
            {gemPackages.map((pkg, idx) => {
              const perGem = pkg.perGemNaira ?? Math.round(pkg.priceNaira / Math.max(1, pkg.gems));
              const cmd = `.gems buy ${pkg.id}`;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => handleCopyCommand(cmd, `${pkg.gems} Gems`)}
                  className={`gold-sh text-left cursor-pointer transition-transform hover:-translate-y-0.5 ${
                    idx === gemPackages.length - 1 ? 'sh-frame' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <GoldIcon name="gem" className="w-4 h-4 text-[var(--gold-ink)]" />
                    <span className="text-[10px] font-bold text-[var(--muted)]">₦{perGem}/gem</span>
                  </div>
                  <div className="text-lg font-extrabold text-[var(--gold-ink)]">
                    {pkg.gems.toLocaleString('en-US')} Gems
                  </div>
                  <div className="text-xs font-semibold text-[var(--ink)] mt-0.5">
                    ₦{pkg.priceNaira.toLocaleString('en-US')}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
      </FadeUp>
    </div>
  );
}
