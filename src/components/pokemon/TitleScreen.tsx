import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BADGE_COUNT,
  formatPlaytime,
  formatSaveAge,
  type PokeSaveSummary,
} from '../../engine/pokemon/save';
import { GYM_BADGES } from '../../engine/pokemon/save';
import { battleSpriteCandidates, officialArtworkUrl } from '../../engine/pokemon/sprites';
import { GoldIcon, AstralBrandMark } from '../Icons';

type TitleAction = 'continue' | 'new' | 'online' | 'settings' | 'extras';

interface TitleScreenProps {
  save: PokeSaveSummary | null;
  trainerName: string;
  onContinue: () => void;
  onNewGame: (name: string) => void;
  onOnline: () => void;
  onSettings: () => void;
  onExtras: () => void;
  /** Settings summary for the footer chips. */
  muted?: boolean;
  onToggleMute?: () => void;
}

const ACTIONS: Array<{
  id: TitleAction;
  label: string;
  hint: string;
  icon: 'ball' | 'plus' | 'globe' | 'sliders' | 'star';
}> = [
  { id: 'continue', label: 'Continue', hint: 'Resume your journey', icon: 'ball' },
  { id: 'new', label: 'New Game', hint: 'Start a fresh save', icon: 'plus' },
  { id: 'online', label: 'Online', hint: 'Trade, battle and ranked play', icon: 'globe' },
  { id: 'settings', label: 'Settings', hint: 'Audio, text and accessibility', icon: 'sliders' },
  { id: 'extras', label: 'Extras', hint: 'Mystery gift, news and credits', icon: 'star' },
];

/** Animated hero sprite, with the same fallback ladder as the battle field. */
function MascotSprite({ name, dexId }: { name: string; dexId: number }) {
  const candidates = useMemo(
    () => battleSpriteCandidates({ name, dexId, side: 'foe' }),
    [name, dexId]
  );
  const [index, setIndex] = useState(0);
  const src = candidates[Math.min(index, candidates.length - 1)];

  return (
    <img
      key={src}
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      onError={() => {
        if (index < candidates.length - 1) setIndex((i) => i + 1);
      }}
      className="title-mascot w-[clamp(200px,34vw,420px)] h-auto drop-shadow-[0_30px_60px_rgba(0,0,0,0.85)] [image-rendering:pixelated]"
    />
  );
}

export function TitleScreen({
  save,
  trainerName,
  onContinue,
  onNewGame,
  onOnline,
  onSettings,
  onExtras,
  muted = false,
  onToggleMute,
}: TitleScreenProps) {
  const hasSave = Boolean(save);
  const [selected, setSelected] = useState<TitleAction>(hasSave ? 'continue' : 'new');
  const [confirmNew, setConfirmNew] = useState(false);
  const [newName, setNewName] = useState('');
  const newNameRef = useRef<HTMLInputElement>(null);

  // Keep the highlight legal when the save appears or disappears.
  useEffect(() => {
    if (!hasSave && selected === 'continue') setSelected('new');
  }, [hasSave, selected]);

  useEffect(() => {
    if (confirmNew) newNameRef.current?.focus();
  }, [confirmNew]);

  const runAction = (action: TitleAction) => {
    switch (action) {
      case 'continue':
        if (hasSave) onContinue();
        break;
      case 'new':
        setConfirmNew(true);
        setNewName(trainerName || '');
        break;
      case 'online':
        onOnline();
        break;
      case 'settings':
        onSettings();
        break;
      case 'extras':
        onExtras();
        break;
    }
  };

  // Arrow keys move the highlight, Enter confirms. Keeps parity with the hub.
  useEffect(() => {
    if (confirmNew) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const idx = ACTIONS.findIndex((a) => a.id === selected);
      if (e.key === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        setSelected(ACTIONS[(idx + 1) % ACTIONS.length].id);
      } else if (e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        setSelected(ACTIONS[(idx - 1 + ACTIONS.length) % ACTIONS.length].id);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        runAction(selected);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const submitNewGame = () => {
    const name = newName.trim().slice(0, 24);
    if (!name) return;
    setConfirmNew(false);
    onNewGame(name);
  };

  return (
    <div className="relative flex-1 min-h-0 overflow-y-auto bg-black">
      {/* Animated backdrop */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <div className="title-aurora absolute inset-0" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_38%,transparent,rgba(0,0,0,0.72)_78%)]" />
        <div className="title-stars absolute inset-0" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-5xl flex-col px-4 py-8 sm:px-6 sm:py-12">
        {/* Logo + mascot */}
        <header className="relative flex flex-col items-center text-center">
          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 -z-10 flex items-center justify-center">
              <MascotSprite name="Garchomp" dexId={445} />
            </div>
            <div className="pt-6 sm:pt-10">
              <AstralBrandMark className="w-14 h-14 sm:w-20 sm:h-20 mx-auto title-logo" />
              <h1 className="mt-3 font-display text-4xl sm:text-6xl font-black tracking-tight text-[var(--ink)] drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)]">
                Astral <span className="text-[var(--gold-ink)]">Pokémon</span>
              </h1>
              <p className="mt-2 text-[10px] sm:text-xs font-bold uppercase tracking-[0.28em] text-[var(--muted)]">
                Sinnoh League · Astral Realm
              </p>
            </div>
          </div>
        </header>

        {/* Buttons */}
        <div className="mt-8 sm:mt-12 grid gap-3 sm:mt-16 sm:grid-cols-[minmax(0,1fr)_300px] sm:items-start">
          <div className="space-y-2 order-2 sm:order-1">
            {ACTIONS.map((action) => {
              const disabled = action.id === 'continue' && !hasSave;
              const active = selected === action.id;
              return (
                <button
                  key={action.id}
                  type="button"
                  disabled={disabled}
                  onMouseEnter={() => !disabled && setSelected(action.id)}
                  onFocus={() => !disabled && setSelected(action.id)}
                  onClick={() => runAction(action.id)}
                  aria-current={active ? 'true' : undefined}
                  className={`title-row group w-full text-left rounded-2xl px-4 py-3 flex items-center gap-3 border transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-35 ${
                    active
                      ? 'border-[var(--gold1)] bg-[var(--gold2)]/16 shadow-[0_10px_34px_rgba(201,162,77,0.22)] translate-x-1'
                      : 'border-[var(--border-soft)] bg-[var(--panel)]/80 hover:bg-[var(--panel2)]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                      active
                        ? 'gold-fill border-transparent text-[var(--gold-text)]'
                        : 'bg-[var(--surface)] border-[var(--border-soft)] text-[var(--gold-ink)]'
                    }`}
                  >
                    <GoldIcon name={action.icon} className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-extrabold text-[var(--ink)]">
                      {action.label}
                      {action.id === 'continue' && !hasSave && (
                        <span className="ml-2 text-[9px] font-bold uppercase tracking-wider text-[var(--muted)]">
                          No save
                        </span>
                      )}
                    </span>
                    <span className="block text-[11px] text-[var(--muted)] truncate">
                      {action.hint}
                    </span>
                  </span>
                  {active && (
                    <GoldIcon name="chev" className="w-4 h-4 text-[var(--gold-ink)] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Save card */}
          <aside className="order-1 sm:order-2 sm:sticky sm:top-4">
            <div className="rounded-2xl border border-[color-mix(in_srgb,var(--gold2)_34%,transparent)] bg-[var(--panel)]/92 backdrop-blur-md p-4 shadow-[0_18px_44px_rgba(0,0,0,0.7)]">
              <div className="flex items-center gap-2 mb-3">
                <GoldIcon name="ball" className="w-4 h-4 text-[var(--gold-ink)]" />
                <h2 className="text-[11px] font-black uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                  Save File
                </h2>
              </div>

              {save ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="w-11 h-11 rounded-full overflow-hidden bg-[var(--surface)] border border-[var(--border-soft)] shrink-0">
                      <img
                        src={officialArtworkUrl(392)}
                        alt=""
                        aria-hidden="true"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[var(--ink)] truncate">
                        {save.trainerName}
                      </div>
                      <div className="text-[10px] text-[var(--muted)] tabular-nums">
                        Lv {save.level} · {formatPlaytime(save.playtimeSeconds)}
                      </div>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 text-[10px]">
                    <div className="rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] px-2 py-1.5">
                      <dt className="text-[var(--muted)] font-bold uppercase tracking-wider">Badges</dt>
                      <dd className="text-sm font-extrabold text-[var(--ink)] tabular-nums">
                        {save.badges}/{BADGE_COUNT}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] px-2 py-1.5">
                      <dt className="text-[var(--muted)] font-bold uppercase tracking-wider">Pokédex</dt>
                      <dd className="text-sm font-extrabold text-[var(--ink)] tabular-nums">
                        {save.dexCaught}
                        <span className="text-[var(--muted)] font-bold"> caught</span>
                        {save.dexSeen > save.dexCaught && (
                          <>
                            <span className="text-[var(--muted)]"> · </span>
                            {save.dexSeen}
                            <span className="text-[var(--muted)] font-bold"> seen</span>
                          </>
                        )}
                      </dd>
                    </div>
                  </dl>

                  {/* Badge pips */}
                  <div className="flex items-center gap-1" aria-label={`${save.badges} badges earned`}>
                    {GYM_BADGES.map((badge, i) => (
                      <span
                        key={badge.id}
                        title={badge.name}
                        className={`w-3.5 h-3.5 rounded-[3px] rotate-45 border ${
                          i < save.badges
                            ? 'gold-fill border-[var(--gold1)]'
                            : 'bg-[var(--surface)] border-[var(--border-soft)]'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="pt-2 border-t border-[var(--border-soft)] text-[10px] space-y-0.5">
                    <p className="text-[var(--muted)]">
                      Last at <span className="text-[var(--ink)] font-bold">{save.lastLocation}</span>
                    </p>
                    <p className="text-[var(--muted)]">
                      Saved {formatSaveAge(save.updatedAtMs)}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 py-3 text-center">
                  <GoldIcon name="ball" className="w-7 h-7 mx-auto text-[var(--muted)]/50" />
                  <p className="text-xs font-bold text-[var(--ink)]">No save yet</p>
                  <p className="text-[10px] text-[var(--muted)] leading-relaxed">
                    Start a New Game to begin your Pokémon journey.
                  </p>
                </div>
              )}
            </div>

            <p className="mt-2 text-center text-[9px] text-[var(--muted)]/80 leading-relaxed">
              ↑↓ to choose · Enter to confirm
            </p>
          </aside>
        </div>

        {/* Footer chips */}
        <footer className="mt-auto pt-8 flex flex-wrap items-center justify-center gap-2">
          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              className="px-3 py-1.5 rounded-full border border-[var(--border-soft)] bg-[var(--panel)]/70 text-[10px] font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer inline-flex items-center gap-1.5"
            >
              <GoldIcon name="music" className="w-3 h-3" />
              {muted ? 'Theme muted' : 'Theme on'}
            </button>
          )}
          <span className="px-3 py-1.5 rounded-full border border-[var(--border-soft)] bg-[var(--panel)]/70 text-[10px] font-bold text-[var(--muted)] inline-flex items-center gap-1.5">
            <GoldIcon name="check" className="w-3 h-3 text-[var(--gold-ink)]" />
            Autosave ready
          </span>
        </footer>
      </div>

      {/* New Game confirmation */}
      {confirmNew && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm grid place-items-center px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-game-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[color-mix(in_srgb,var(--gold2)_40%,transparent)] bg-[var(--panel)] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
            <h2 id="new-game-title" className="text-base font-extrabold text-[var(--ink)]">
              Start a new journey?
            </h2>
            <p className="mt-1 text-xs text-[var(--muted)] leading-relaxed">
              {hasSave
                ? `This overwrites ${save?.trainerName}'s save (${formatPlaytime(
                    save?.playtimeSeconds ?? 0
                  )} played). This cannot be undone.`
                : 'Choose the name you will be known by across the realm.'}
            </p>

            <label htmlFor="trainer-name" className="block mt-4 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
              Trainer name
            </label>
            <input
              id="trainer-name"
              ref={newNameRef}
              value={newName}
              onChange={(e) => setNewName(e.target.value.slice(0, 24))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitNewGame();
                if (e.key === 'Escape') setConfirmNew(false);
              }}
              placeholder="Trainer"
              className="mt-1 w-full rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--gold2)]"
            />

            <div className="mt-4 flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirmNew(false)}
                className="btn-outline-gold px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitNewGame}
                disabled={!newName.trim()}
                className="btn-gold px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {hasSave ? 'Overwrite & start' : 'Start journey'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
