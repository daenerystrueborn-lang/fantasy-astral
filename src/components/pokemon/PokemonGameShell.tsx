import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_GAME_SETTINGS,
  COLOURBLIND_CLASS,
  MENU_SECTIONS,
  parseGameSettings,
  serializeGameSettings,
  type GameSettings,
  type MenuSection,
} from '../../engine/pokemon/menu';
import {
  addPlaytime,
  createNewSave,
  DEFAULT_SAVE_SUMMARY,
  formatPlaytime,
  parseSaveSummary,
  serializeSaveSummary,
  withProgress,
  type PokeSaveSummary,
} from '../../engine/pokemon/save';
import { GoldIcon } from '../Icons';
import { TitleScreen } from './TitleScreen';
import { GameMenu } from './GameMenu';
import { GameOptions } from './GameOptions';
import { StoryMode } from './StoryMode';
import { BoxesPanel, ExtrasPanel, StoryJournalPanel, type CaughtMon } from './GamePanels';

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
  /** Mount straight into story mode (the "Story Mode" button on the dex page). */
  startInStory?: boolean;
  /** Caught Pokémon (from the account inventory) shown in the Boxes panel. */
  caughtMons?: CaughtMon[];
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
  startInStory = false,
  caughtMons = [],
}: PokemonGameShellProps) {
  const [save, setSave] = useState<PokeSaveSummary | null>(() => readSave());
  const [settings, setSettings] = useState<GameSettings>(() => readSettings());
  // Default to the title screen — but a direct "Story Mode" launch jumps
  // straight into the journey.
  const [stage, setStage] = useState<ShellStage>(startInStory ? 'game' : 'title');
  const [storyOpen, setStoryOpen] = useState(startInStory);
  const [menuOpen, setMenuOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [gamePanel, setGamePanel] = useState<'journal' | 'boxes' | 'extras' | null>(null);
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
        lastLocation: base.lastLocation,
      });
      // Keep the writing state visible for a beat so the UI acknowledges it.
      window.setTimeout(() => {
        persistSave(next);
        setSavedAtMs(next.updatedAtMs);
        setSaving(false);
        if (!silent) onToast?.('Progress saved.');
      }, 220);
    },
    [trainerName, level, dexCaught, dexSeen, persistSave, onToast]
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
    setMenuOpen(false);
    if (section.id === 'story' || section.id === 'map') {
      // The story overworld IS the region map — towns, routes and gym pins.
      setStoryOpen(true);
      return;
    }
    if (section.id === 'journal') {
      setGamePanel('journal');
      return;
    }
    if (section.id === 'boxes') {
      setGamePanel('boxes');
      return;
    }
    if (section.id === 'options') {
      setOptionsOpen(true);
      return;
    }
    if (section.id === 'online') {
      onOpenTab('ranks');
      return;
    }
    if (section.id === 'save') {
      writeSave(false);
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
      if (optionsOpen || storyOpen || gamePanel) return;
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
  }, [stage, menuOpen, optionsOpen, storyOpen, gamePanel]);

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
          onExtras={() => setGamePanel('extras')}
        />

        {optionsOpen && (
          <GameOptions
            settings={settings}
            onChange={updateSettings}
            onClose={() => setOptionsOpen(false)}
            returnLabel="title"
          />
        )}

        {gamePanel === 'extras' && <ExtrasPanel onClose={() => setGamePanel(null)} />}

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
      {/* In-game pause menu: trainer card on the left, section list on the right */}
      <div className="relative flex-1 min-h-0 overflow-y-auto">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
          <div className="absolute inset-0 bg-[radial-gradient(70%_50%_at_50%_8%,rgba(201,162,77,0.16),transparent_72%)]" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-4xl px-4 py-5 sm:py-8">
          <header className="flex items-center justify-between gap-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">
              Astral Pokémon
              <span className="ml-2 text-[var(--gold-ink)]">
                {save?.lastLocation ?? 'Astral Town'}
              </span>
            </p>
            <button
              type="button"
              onClick={onExit}
              className="px-3 py-1.5 rounded-full bg-[var(--panel)]/80 backdrop-blur border border-[var(--border-soft)] text-[10px] font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              Leave
            </button>
          </header>

          <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,290px)_minmax(0,1fr)] sm:items-start">
            {/* Trainer card */}
            <aside className="pk-plate p-3.5">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full gold-fill flex items-center justify-center shrink-0">
                  <GoldIcon name="crown" className="w-5 h-5 text-[var(--gold-text)]" />
                </span>
                <div className="min-w-0">
                  <div className="pk-plate-name text-base font-black truncate">
                    {save?.trainerName || trainerName || 'Trainer'}
                  </div>
                  <div className="pk-plate-lv text-[11px] font-bold tabular-nums">
                    Level {save?.level ?? level} · {formatPlaytime(save?.playtimeSeconds ?? 0)}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-1" aria-label={`${save?.badges ?? 0} badges earned`}>
                {Array.from({ length: 8 }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-3 h-3 rounded-[3px] rotate-45 border ${
                      i < (save?.badges ?? 0)
                        ? 'gold-fill border-[var(--gold1)]'
                        : 'bg-[var(--surface)] border-[var(--border-soft)]'
                    }`}
                  />
                ))}
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-2 text-[10px]">
                <div className="rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] px-2 py-1.5">
                  <dt className="font-bold uppercase tracking-wider text-[#7a7a7a]">Pokédex</dt>
                  <dd className="text-sm font-black text-[#282828] tabular-nums">
                    {save?.dexCaught ?? 0}
                    <span className="font-bold text-[#7a7a7a]"> caught</span>
                  </dd>
                </div>
                <div className="rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] px-2 py-1.5">
                  <dt className="font-bold uppercase tracking-wider text-[#7a7a7a]">Badges</dt>
                  <dd className="text-sm font-black text-[#282828] tabular-nums">
                    {save?.badges ?? 0}/8
                  </dd>
                </div>
              </dl>

              <p className="mt-2.5 text-[10px] font-bold text-[#7a7a7a]">
                Last seen at <span className="text-[#282828]">{save?.lastLocation ?? 'Astral Town'}</span>
              </p>
            </aside>

            {/* Section menu */}
            <nav className="grid gap-1.5 content-start" role="menu" aria-label="Game menu">
              {MENU_SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectSection(section)}
                  className="game-menu-row w-full text-left rounded-xl px-3 py-2.5 flex items-center gap-2.5 border border-[var(--border-soft)] bg-[var(--panel)]/85 hover:bg-[var(--panel2)] hover:border-[var(--gold2)]/50 transition-all cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-[var(--surface)] border border-[var(--border-soft)] text-[var(--gold-ink)]">
                    <GoldIcon name={section.icon} className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-[var(--ink)] truncate">
                        {section.label}
                      </span>
                    </span>
                    <span className="block text-[10px] text-[var(--muted)] truncate leading-tight">
                      {section.hint}
                    </span>
                  </span>
                  {section.shortcut && (
                    <kbd className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded bg-black/50 border border-[var(--border-soft)] text-[9px] font-bold text-[var(--muted)] shrink-0">
                      {section.shortcut}
                    </kbd>
                  )}
                </button>
              ))}
            </nav>
          </div>

          <p className="mt-4 text-[10px] text-[var(--muted)] leading-relaxed">
            Press{' '}
            <kbd className="px-1 py-0.5 rounded bg-black/60 border border-[var(--border-soft)]">
              X
            </kbd>{' '}
            at any time to reopen the quick menu.
          </p>
        </div>
      </div>

      {storyOpen && (
        <StoryMode
          playerName={save?.trainerName || trainerName || 'Trainer'}
          onExit={() => setStoryOpen(false)}
          onToast={onToast}
        />
      )}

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

      {gamePanel === 'journal' && <StoryJournalPanel onClose={() => setGamePanel(null)} />}
      {gamePanel === 'boxes' && (
        <BoxesPanel caughtMons={caughtMons} onClose={() => setGamePanel(null)} />
      )}
    </div>
  );
}
