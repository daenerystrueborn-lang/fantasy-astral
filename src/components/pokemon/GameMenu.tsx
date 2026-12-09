import React, { useEffect, useRef, useState } from 'react';
import {
  MENU_SECTIONS,
  moveSelection,
  resolveKeyAction,
  TEXT_SIZE_CLASS,
  type GameSettings,
  type MenuSection,
  type MenuSectionId,
} from '../../engine/pokemon/menu';
import { formatPlaytime, nextGym, type PokeSaveSummary } from '../../engine/pokemon/save';
import { GoldIcon } from '../Icons';

interface GameMenuProps {
  save: PokeSaveSummary | null;
  settings: GameSettings;
  onSelect: (section: MenuSection) => void;
  onClose: () => void;
  onQuickSave?: () => void;
  /** Autosave state shown in the header. */
  savedAtMs?: number | null;
  saving?: boolean;
}

/**
 * In-game hub. Reached with one press (X / the menu button), designed as a
 * two-column grid of ten icon+label rows with a live detail rail, so common
 * actions are never more than two inputs away.
 */
export function GameMenu({
  save,
  settings,
  onSelect,
  onClose,
  onQuickSave,
  savedAtMs,
  saving = false,
}: GameMenuProps) {
  const [selected, setSelected] = useState(0);
  const [confirmSave, setConfirmSave] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const active = MENU_SECTIONS[selected];
  const nextGymInfo = nextGym(save?.badges ?? 0);

  const activate = (section: MenuSection) => {
    if (section.id === 'save') {
      setConfirmSave(true);
      return;
    }
    onSelect(section);
  };

  // Keyboard + shoulder navigation, matching the title screen controls.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmSave) {
        if (e.key === 'Escape') setConfirmSave(false);
        if (e.key === 'Enter') {
          onQuickSave?.();
          setConfirmSave(false);
        }
        return;
      }
      const action = resolveKeyAction(e.key);
      if (!action) return;

      if (action === 'up' || action === 'down') {
        e.preventDefault();
        setSelected((i) => moveSelection(i, action === 'down' ? 1 : -1, MENU_SECTIONS.length));
      } else if (action === 'next') {
        e.preventDefault();
        setSelected((i) => moveSelection(i, 1, MENU_SECTIONS.length));
      } else if (action === 'prev') {
        e.preventDefault();
        setSelected((i) => moveSelection(i, -1, MENU_SECTIONS.length));
      } else if (action === 'confirm') {
        e.preventDefault();
        activate(MENU_SECTIONS[selected]);
      } else if (action === 'back' || action === 'menu') {
        e.preventDefault();
        onClose();
      } else if (action === 'left' || action === 'right') {
        e.preventDefault();
        setSelected((i) => moveSelection(i, action === 'right' ? 1 : -1, MENU_SECTIONS.length));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Jump straight to a section by its shortcut letter.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmSave) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
      const idx = MENU_SECTIONS.findIndex((s) => s.shortcut === key);
      if (idx >= 0) {
        e.preventDefault();
        setSelected(idx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Keep the highlighted row in view.
  useEffect(() => {
    const node = containerRef.current?.querySelector<HTMLElement>(
      `[data-menu-index="${selected}"]`
    );
    node?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-black/85 backdrop-blur-md">
      <div className="mx-auto flex h-full w-full max-w-5xl flex-col px-3 py-4 sm:px-6">
        {/* Header */}
        <header className="flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">
              Main Menu
            </p>
            <h2 className="text-lg sm:text-2xl font-black text-[var(--ink)] truncate">
              {save?.trainerName || 'Trainer'}
              <span className="ml-2 text-xs font-bold text-[var(--muted)] tabular-nums">
                Lv {save?.level ?? 1} · {formatPlaytime(save?.playtimeSeconds ?? 0)}
              </span>
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--panel2)] border border-[var(--border-soft)] text-[10px] font-bold text-[var(--muted)]">
              <GoldIcon name="check" className="w-3 h-3 text-[var(--gold-ink)]" />
              {settings.autosave ? (savedAtMs ? 'Autosaved' : 'Autosave on') : 'Autosave off'}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="w-8 h-8 rounded-full bg-[var(--panel2)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--ink)] hover:bg-[var(--card-hover)] cursor-pointer"
            >
              <GoldIcon name="close" className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="mt-3 flex-1 min-h-0 grid gap-3 lg:grid-cols-[minmax(0,1fr)_280px]">
          {/* Section grid */}
          <div
            ref={containerRef}
            className="min-h-0 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 content-start pb-2"
            role="menu"
            aria-label="Game menu"
          >
            {MENU_SECTIONS.map((section, i) => {
              const isActive = i === selected;
              return (
                <button
                  key={section.id}
                  data-menu-index={i}
                  type="button"
                  role="menuitem"
                  onMouseEnter={() => setSelected(i)}
                  onFocus={() => setSelected(i)}
                  onClick={() => activate(section)}
                  aria-current={isActive ? 'true' : undefined}
                  className={`game-menu-row w-full text-left rounded-xl px-3 py-2.5 flex items-center gap-2.5 border transition-all cursor-pointer ${
                    isActive
                      ? 'border-[var(--gold1)] bg-[var(--gold2)]/16 translate-x-0.5 shadow-[0_8px_26px_rgba(201,162,77,0.18)]'
                      : 'border-[var(--border-soft)] bg-[var(--panel)]/85 hover:bg-[var(--panel2)]'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                      isActive
                        ? 'gold-fill border-transparent text-[var(--gold-text)]'
                        : 'bg-[var(--surface)] border-[var(--border-soft)] text-[var(--gold-ink)]'
                    }`}
                  >
                    <GoldIcon name={section.icon} className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-[var(--ink)] truncate">
                        {section.label}
                      </span>
                      {section.preview && (
                        <span className="text-[8px] font-black uppercase tracking-wider text-[var(--muted)]/80 px-1 py-[1px] rounded bg-[var(--panel2)] border border-[var(--border-soft)]">
                          Soon
                        </span>
                      )}
                    </span>
                    <span className="block text-[10px] text-[var(--muted)] truncate leading-tight">
                      {section.hint}
                    </span>
                  </span>
                  <kbd className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded bg-black/50 border border-[var(--border-soft)] text-[9px] font-bold text-[var(--muted)] shrink-0">
                    {section.shortcut}
                  </kbd>
                </button>
              );
            })}
          </div>

          {/* Detail rail */}
          <aside className="hidden lg:flex flex-col gap-3 min-h-0">
            <div className="rounded-xl border border-[color-mix(in_srgb,var(--gold2)_30%,transparent)] bg-[var(--panel)]/92 p-3">
              <div className="flex items-center gap-2">
                <GoldIcon name={active.icon} className="w-4 h-4 text-[var(--gold-ink)]" />
                <h3 className="text-xs font-black text-[var(--ink)]">{active.label}</h3>
              </div>
              <p className={`mt-1.5 leading-relaxed text-[var(--muted)] ${TEXT_SIZE_CLASS[settings.textSize]}`}>
                {active.hint}
              </p>
              <div className="mt-2.5 flex items-center gap-1.5 text-[9px] font-bold text-[var(--muted)]">
                <kbd className="px-1.5 py-0.5 rounded bg-black/60 border border-[var(--border-soft)]">
                  Enter
                </kbd>
                open
                <kbd className="px-1.5 py-0.5 rounded bg-black/60 border border-[var(--border-soft)]">
                  Esc
                </kbd>
                back
              </div>
            </div>

            {/* Next milestone */}
            <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--panel)]/85 p-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
                Next milestone
              </p>
              {nextGymInfo ? (
                <>
                  <p className="mt-1 text-xs font-extrabold text-[var(--ink)]">
                    {nextGymInfo.name}
                  </p>
                  <p className="text-[10px] text-[var(--muted)] capitalize">
                    {nextGymInfo.leader} · {nextGymInfo.type}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-xs font-extrabold text-[var(--gold-ink)]">
                  League Champion
                </p>
              )}
            </div>

            {/* Badge strip */}
            <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--panel)]/85 p-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
                Badges {save?.badges ?? 0}/8
              </p>
              <div className="mt-2 flex gap-1">
                {Array.from({ length: 8 }).map((_, i) => (
                  <span
                    key={i}
                    className={`flex-1 h-2 rounded-full ${
                      i < (save?.badges ?? 0)
                        ? 'gold-fill'
                        : 'bg-[var(--surface)] border border-[var(--border-soft)]'
                    }`}
                  />
                ))}
              </div>
            </div>
          </aside>
        </div>

        {/* Footer controls legend */}
        <footer className="shrink-0 pt-2 flex items-center justify-center gap-3 text-[9px] font-bold text-[var(--muted)] flex-wrap">
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-black/60 border border-[var(--border-soft)]">A</kbd>
            select
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-black/60 border border-[var(--border-soft)]">B</kbd>
            back
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-black/60 border border-[var(--border-soft)]">Q/E</kbd>
            shoulders
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-black/60 border border-[var(--border-soft)]">X</kbd>
            menu
          </span>
        </footer>
      </div>

      {/* Quick-save confirmation */}
      {confirmSave && (
        <div
          className="absolute inset-0 z-50 bg-black/75 grid place-items-center px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-save-title"
        >
          <div className="w-full max-w-xs rounded-2xl border border-[color-mix(in_srgb,var(--gold2)_40%,transparent)] bg-[var(--panel)] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
            <h3 id="quick-save-title" className="text-sm font-extrabold text-[var(--ink)]">
              Save your progress?
            </h3>
            <p className="mt-1 text-[11px] text-[var(--muted)] leading-relaxed">
              Writes trainer name, playtime, badges and location.
            </p>
            <div className="mt-3 flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirmSave(false)}
                className="btn-outline-gold px-3 py-1.5 text-[11px] font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  onQuickSave?.();
                  setConfirmSave(false);
                }}
                className="btn-gold px-3 py-1.5 text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export type { MenuSectionId };
