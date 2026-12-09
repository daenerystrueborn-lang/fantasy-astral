import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_GAME_SETTINGS,
  COLOURBLIND_CLASS,
  parseGameSettings,
  serializeGameSettings,
  type GameSettings,
  type MenuSection,
} from '../../engine/pokemon/menu';
import {
  addPlaytime,
  createNewSave,
  DEFAULT_SAVE_SUMMARY,
  parseSaveSummary,
  serializeSaveSummary,
  withProgress,
  type PokeSaveSummary,
} from '../../engine/pokemon/save';
import { GoldIcon } from '../Icons';
import { TitleScreen } from './TitleScreen';
import { GameMenu } from './GameMenu';
import { GameOptions } from './GameOptions';

const SAVE_KEY = 'astral_pokemon_save_v1';
const SETTINGS_KEY = 'astral_pokemon_settings_v1';

type ShellStage = 'title' | 'game';

interface PokemonGameShellProps {
  /** Trainer name from the player profile, used as the New Game default. */
  trainerName: string;
  level: number;
  dexCaught: number;
  dexSeen: number;
  /** Navigate the host app to a real screen, then leave the shell. */
  onOpenTab: (tab: 'pokemon' | 'profile' | 'chat' | 'guilds' | 'ranks' | 'shop') => void;
  onExit: () => void;
  onToast?: (msg: string) => void;
  autosaveSignal?: number;
}

function readSave(): PokeSaveSummary | null {
  try {
    return parseSaveSummary(localStorage.getItem(SAVE_KEY));
  } catch {
    return null;
  }
}

function readSettings(): GameSettings {
  try {
    return parseGameSettings(localStorage.getItem(SETTINGS_KEY));
  } catch {
    return { ...DEFAULT_GAME_SETTINGS };
  }
}

export function PokemonGameShell({
  trainerName,
  level,
  dexCaught,
  dexSeen,
  onOpenTab,
  onExit,
  onToast,
  autosaveSignal = 0,
}: PokemonGameShellProps) {
  const [save, setSave] = useState<PokeSaveSummary | null>(() => readSave());
  const [settings, setSettings] = useState<GameSettings>(() => readSettings());
  // Always land on the title screen: chosen deliberately so the player sees
  // their save card (and the New Game guard) before touching the game.
  const [stage, setStage] = useState<ShellStage>('title');
  const [menuOpen, setMenuOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [previewSection, setPreviewSection] = useState<MenuSection | null>(null);
  const [savedAtMs, setSavedAtMs] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [muted, setMuted] = useState(() => !readSettings().music);

  const saveRef = useRef(save);
  saveRef.current = save;

  /* ── persistence ─────────────────────────────────────────────── */

  const persistSave = useCallback((next: PokeSaveSummary) => {
    setSave(next);
    try {
      localStorage.setItem(SAVE_KEY, serializeSaveSummary(next));
    } catch {
      // Quota or private mode: the in-memory save still works.
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, serializeGameSettings(settings));
    } catch {
      // ignore
    }
    setMuted(!settings.music);
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  /* ── play-time accumulator ──────────────────────────────────── */

  useEffect(() => {
    if (stage !== 'game') return;
    let lastTick = Date.now();
    const tick = () => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;
      if (!saveRef.current) return;
      if (document.hidden) return;
      const next = addPlaytime(saveRef.current, delta);
      if (next.playtimeSeconds !== saveRef.current.playtimeSeconds) {
        saveRef.current = next;
        setSave(next);
      }
    };
    const timer = window.setInterval(tick, 10_000);
    return () => window.clearInterval(timer);
  }, [stage]);

  /* ── autosave ───────────────────────────────────────────────── */

  const writeSave = useCallback(
    (silent = false) => {
      const base = saveRef.current ?? createNewSave(trainerName || 'Trainer');
      setSaving(true);
      const next = withProgress(base, {
        trainerName: base.trainerName || trainerName || 'Trainer',
        level,
        dexCaught,
        dexSeen,
        lastLocation: previewSection?.label
          ? `${previewSection.label} · Astral Town`
          : base.lastLocation,
      });
      // Keep the writing state visible for a beat so the UI acknowledges it.
      window.setTimeout(() => {
        persistSave(next);
        setSavedAtMs(next.updatedAtMs);
        setSaving(false);
        if (!silent) onToast?.('Progress saved.');
      }, 220);
    },
    [trainerName, level, dexCaught, dexSeen, persistSave, onToast, previewSection]
  );

  // Autosave whenever the host signals meaningful progress (battle end, etc).
  const lastSignal = useRef(autosaveSignal);
  useEffect(() => {
    if (autosaveSignal === lastSignal.current) return;
    lastSignal.current = autosaveSignal;
    if (!settings.autosave || stage !== 'game') return;
    writeSave(true);
  }, [autosaveSignal, settings.autosave, stage, writeSave]);

  // Save on hide so closing the tab doesn't lose play time.
  useEffect(() => {
    if (stage !== 'game') return;
    const onHide = () => {
      if (document.hidden && saveRef.current) writeSave(true);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [stage, writeSave]);

  /* ── flows ──────────────────────────────────────────────────── */

  const handleNewGame = (name: string) => {
    const fresh = createNewSave(name);
    persistSave(fresh);
    setSavedAtMs(fresh.updatedAtMs);
    setStage('game');
    setMenuOpen(false);
    onToast?.(`Welcome, ${name}!`);
  };

  const handleContinue = () => {
    if (!saveRef.current) return;
    setStage('game');
  };

  const handleSelectSection = (section: MenuSection) => {
    if (section.preview) {
      setPreviewSection(section);
      return;
    }
    setMenuOpen(false);
    if (section.id === 'options') {
      setOptionsOpen(true);
      return;
    }
    if (section.id === 'online') {
      onOpenTab('ranks');
      return;
    }
    if (section.tab) {
      onOpenTab(section.tab);
    }
  };

  /* ── keyboard: X opens the menu anywhere in-game ────────────── */

  useEffect(() => {
    if (stage !== 'game') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (optionsOpen) return;
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (typing) return;

      if (e.key === 'x' || e.key === 'X' || e.key === 'Escape') {
        if (menuOpen) {
          e.preventDefault();
          setMenuOpen(false);
        } else if (e.key === 'x' || e.key === 'X') {
          e.preventDefault();
          setMenuOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, menuOpen, optionsOpen]);

  /* ── render ─────────────────────────────────────────────────── */

  const shellClass = `relative flex-1 min-h-0 flex flex-col bg-black ${
    COLOURBLIND_CLASS[settings.colourblind]
  } ${settings.reducedEffects ? 'rm' : ''}`;

  if (stage === 'title') {
    return (
      <div className={shellClass}>
        <TitleScreen
          save={save}
          trainerName={trainerName}
          muted={muted}
          onToggleMute={() => updateSettings({ music: muted })}
          onContinue={handleContinue}
          onNewGame={handleNewGame}
          onOnline={() => onOpenTab('ranks')}
          onSettings={() => setOptionsOpen(true)}
          onExtras={() => setPreviewSection({ ...PREVIEW_EXTRAS })}
        />

        {optionsOpen && (
          <GameOptions
            settings={settings}
            onChange={updateSettings}
            onClose={() => setOptionsOpen(false)}
            returnLabel="title"
          />
        )}

        {previewSection && (
          <PreviewPanel section={previewSection} onClose={() => setPreviewSection(null)} />
        )}

        <button
          type="button"
          onClick={onExit}
          className="absolute right-3 top-3 z-20 px-3 py-1.5 rounded-full bg-[var(--panel)]/80 backdrop-blur border border-[var(--border-soft)] text-[10px] font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
        >
          Leave title
        </button>
      </div>
    );
  }

  return (
    <div className={shellClass}>
      {/* In-game hub background */}
      <div className="relative flex-1 min-h-0 overflow-y-auto">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
          <div className="absolute inset-0 bg-[radial-gradient(70%_50%_at_50%_8%,rgba(201,162,77,0.16),transparent_72%)]" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-4xl px-4 py-8 sm:py-14">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">
            Astral Pokémon
          </p>
          <h1 className="mt-1 text-3xl sm:text-5xl font-black text-[var(--ink)] tracking-tight">
            {save?.trainerName || trainerName || 'Trainer'}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {save?.lastLocation ?? 'Astral Town'} · Level {save?.level ?? level}
          </p>

          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="btn-gold px-4 py-3 text-xs font-extrabold cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <GoldIcon name="sliders" className="w-4 h-4" />
              Open Menu
              <kbd className="ml-1 px-1.5 py-0.5 rounded bg-black/25 text-[9px] font-bold">X</kbd>
            </button>
            <button
              type="button"
              onClick={() => onOpenTab('pokemon')}
              className="btn-outline-gold px-4 py-3 text-xs font-extrabold cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <GoldIcon name="target" className="w-4 h-4" />
              Pokédex
            </button>
          </div>

          <p className="mt-6 text-[11px] text-[var(--muted)] leading-relaxed max-w-md">
            The hub is your quick access to everything. Press{' '}
            <kbd className="px-1 py-0.5 rounded bg-black/60 border border-[var(--border-soft)] text-[10px]">
              X
            </kbd>{' '}
            at any time to open it, or pick a section below.
          </p>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {HUB_TILES.map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => {
                  setPreviewSection(null);
                  setMenuOpen(true);
                }}
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--panel)]/85 px-3 py-3 text-left hover:bg-[var(--panel2)] cursor-pointer transition-colors"
              >
                <GoldIcon name={tile.icon} className="w-4 h-4 text-[var(--gold-ink)]" />
                <span className="mt-1.5 block text-[11px] font-extrabold text-[var(--ink)]">
                  {tile.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {menuOpen && (
        <GameMenu
          save={save}
          settings={settings}
          savedAtMs={savedAtMs}
          saving={saving}
          onSelect={handleSelectSection}
          onClose={() => setMenuOpen(false)}
          onQuickSave={() => writeSave(false)}
        />
      )}

      {optionsOpen && (
        <GameOptions
          settings={settings}
          onChange={updateSettings}
          onClose={() => setOptionsOpen(false)}
          returnLabel="menu"
        />
      )}

      {previewSection && (
        <PreviewPanel section={previewSection} onClose={() => setPreviewSection(null)} />
      )}
    </div>
  );
}

/* ─────────────────────────── extras ─────────────────────────── */

const PREVIEW_EXTRAS = {
  id: 'journal' as const,
  label: 'Extras',
  hint: 'Mystery Gift, Pokémon HOME transfer, news and events, credits.',
  icon: 'star' as const,
  preview: true,
};

const HUB_TILES: Array<{ id: string; label: string; icon: Parameters<typeof GoldIcon>[0]['name'] }> = [
  { id: 'pokedex', label: 'Pokédex', icon: 'target' },
  { id: 'party', label: 'Party', icon: 'user' },
  { id: 'bag', label: 'Bag', icon: 'bag' },
  { id: 'boxes', label: 'Boxes', icon: 'pc' },
];

/** Honest placeholder: says what is coming rather than faking a screen. */
function PreviewPanel({ section, onClose }: { section: MenuSection; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md px-4">
      <div className="w-full max-w-sm rounded-2xl border border-[color-mix(in_srgb,var(--gold2)_36%,transparent)] bg-[var(--panel)] p-5 text-center">
        <span className="mx-auto w-11 h-11 rounded-xl bg-[var(--surface)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--gold-ink)]">
          <GoldIcon name={section.icon} className="w-5 h-5" />
        </span>
        <h2 className="mt-3 text-base font-extrabold text-[var(--ink)]">{section.label}</h2>
        <p className="mt-1 text-xs text-[var(--muted)] leading-relaxed">{section.hint}</p>
        <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-[var(--gold-ink)]/80">
          Not built yet
        </p>
        <button
          type="button"
          onClick={onClose}
          className="btn-outline-gold mt-4 px-4 py-2 text-xs font-bold cursor-pointer"
        >
          Back
        </button>
      </div>
    </div>
  );
}
