import React from 'react';
import {
  TEXT_SPEED_MS,
  type ColourblindMode,
  type GameSettings,
  type TextSize,
  type TextSpeed,
} from '../../engine/pokemon/menu';
import { GoldIcon } from '../Icons';

interface GameOptionsProps {
  settings: GameSettings;
  onChange: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
  /** Where the back action returns to, shown in the header. */
  returnLabel?: string;
}

const TEXT_SPEEDS: { id: TextSpeed; label: string }[] = [
  { id: 'slow', label: 'Slow' },
  { id: 'normal', label: 'Normal' },
  { id: 'fast', label: 'Fast' },
  { id: 'instant', label: 'Instant' },
];

const TEXT_SIZES: { id: TextSize; label: string }[] = [
  { id: 'sm', label: 'Small' },
  { id: 'md', label: 'Medium' },
  { id: 'lg', label: 'Large' },
];

const COLOURBLIND_OPTIONS: { id: ColourblindMode; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'protanopia', label: 'Protanopia' },
  { id: 'deuteranopia', label: 'Deuteranopia' },
  { id: 'tritanopia', label: 'Tritanopia' },
];

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 py-2.5 border-b border-[var(--border-soft)]/60 last:border-0">
      <div className="min-w-0 sm:w-44 shrink-0">
        <p className="text-xs font-extrabold text-[var(--ink)]">{label}</p>
        {hint && <p className="text-[10px] text-[var(--muted)] leading-tight mt-0.5">{hint}</p>}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <div
      className="inline-flex flex-wrap gap-1 p-0.5 rounded-lg bg-[var(--surface)] border border-[var(--border-soft)]"
      role="group"
      aria-label={label}
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          aria-pressed={value === opt.id}
          onClick={() => onChange(opt.id)}
          className={`px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
            value === opt.id
              ? 'gold-fill text-[var(--gold-text)]'
              : 'text-[var(--muted)] hover:text-[var(--ink)]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative w-11 h-6 rounded-full border transition-colors cursor-pointer shrink-0 ${
        on
          ? 'bg-[var(--gold2)]/30 border-[var(--gold1)]/60'
          : 'bg-[var(--surface)] border-[var(--border-soft)]'
      }`}
    >
      <span
        className={`absolute top-0.5 w-4 h-4 rounded-full transition-all ${
          on ? 'left-[24px] bg-[var(--gold1)]' : 'left-0.5 bg-[var(--muted)]'
        }`}
      />
    </button>
  );
}

export function GameOptions({ settings, onChange, onClose, returnLabel }: GameOptionsProps) {
  // Preview the chime at the chosen volume so the slider means something.
  const previewVolume = () => {
    if (!settings.soundEffects || settings.volume === 0) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const level = Math.min(0.14, Math.max(0.005, (settings.volume / 100) * 0.09));
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(level, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
      window.setTimeout(() => void ctx.close().catch(() => {}), 400);
    } catch {
      // Audio is best-effort.
    }
  };

  return (
    <div className="absolute inset-0 z-50 flex flex-col bg-black/88 backdrop-blur-md">
      <div className="mx-auto flex h-full w-full max-w-3xl flex-col px-3 py-4 sm:px-6">
        <header className="flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label={returnLabel ? `Back to ${returnLabel}` : 'Back'}
              className="w-8 h-8 rounded-full bg-[var(--panel2)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--ink)] hover:bg-[var(--card-hover)] cursor-pointer shrink-0"
            >
              <GoldIcon name="back" className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">
                Options
              </p>
              <h2 className="text-lg font-black text-[var(--ink)] truncate">
                Game Settings
              </h2>
            </div>
          </div>
          <span className="text-[9px] text-[var(--muted)] font-bold shrink-0">
            Changes save automatically
          </span>
        </header>

        <div className="mt-3 flex-1 min-h-0 overflow-y-auto rounded-xl border border-[var(--border-soft)] bg-[var(--panel)]/92 px-3 py-1">
          <Row label="Text speed" hint="How fast dialogue types out">
            <Segmented
              value={settings.textSpeed}
              options={TEXT_SPEEDS}
              onChange={(textSpeed) => onChange({ textSpeed })}
              label="Text speed"
            />
          </Row>

          <Row label="Text size" hint="Applies across the game shell">
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                value={settings.textSize}
                options={TEXT_SIZES}
                onChange={(textSize) => onChange({ textSize })}
                label="Text size"
              />
              <span
                className={`text-[var(--muted)] ${
                  settings.textSize === 'sm'
                    ? 'text-[11px]'
                    : settings.textSize === 'lg'
                      ? 'text-sm'
                      : 'text-xs'
                }`}
              >
                Preview text
              </span>
            </div>
          </Row>

          <Row label="Battle animations" hint="Move effects, camera cuts and shakes">
            <Toggle
              on={settings.battleAnimations}
              onChange={(battleAnimations) => onChange({ battleAnimations })}
              label="Battle animations"
            />
          </Row>

          <Row label="Reduced effects" hint="Fewer flashes and screen shakes">
            <Toggle
              on={settings.reducedEffects}
              onChange={(reducedEffects) => onChange({ reducedEffects })}
              label="Reduced effects"
            />
          </Row>

          <Row label="Volume" hint={`${settings.volume}%`}>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={settings.volume}
                onChange={(e) => onChange({ volume: Number(e.target.value) })}
                onMouseUp={previewVolume}
                onTouchEnd={previewVolume}
                aria-label="Volume"
                className="flex-1 min-w-0 accent-[var(--gold2)] cursor-pointer"
              />
              <button
                type="button"
                onClick={previewVolume}
                className="px-2 py-1 rounded-md bg-[var(--surface)] border border-[var(--border-soft)] text-[10px] font-bold text-[var(--gold-ink)] cursor-pointer shrink-0"
              >
                Test
              </button>
            </div>
          </Row>

          <Row label="Sound effects" hint="Menu clicks and battle sounds">
            <Toggle
              on={settings.soundEffects}
              onChange={(soundEffects) => onChange({ soundEffects })}
              label="Sound effects"
            />
          </Row>

          <Row label="Music" hint="Title and battle themes">
            <Toggle
              on={settings.music}
              onChange={(music) => onChange({ music })}
              label="Music"
            />
          </Row>

          <Row label="Colourblind mode" hint="Adjusts type colours and HP bars">
            <select
              value={settings.colourblind}
              onChange={(e) => onChange({ colourblind: e.target.value as ColourblindMode })}
              aria-label="Colourblind mode"
              className="w-full max-w-[220px] rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] px-2 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--gold2)] cursor-pointer"
            >
              {COLOURBLIND_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </Row>

          <Row label="Autosave" hint="Writes progress after battles and travel">
            <Toggle
              on={settings.autosave}
              onChange={(autosave) => onChange({ autosave })}
              label="Autosave"
            />
          </Row>
        </div>

        <p className="shrink-0 pt-2 text-center text-[9px] text-[var(--muted)]">
          Text speed: {(TEXT_SPEED_MS[settings.textSpeed] / 1000).toFixed(2)}s per character
        </p>
      </div>
    </div>
  );
}
