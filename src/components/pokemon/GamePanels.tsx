/**
 * In-game menu panels: Story Journal (progress recap), Pokémon Boxes
 * (journey party + caught storage) and Extras (credits + mystery gift status).
 * Each is a full-screen overlay matching the game menu's chrome.
 */
import React from 'react';
import { GoldIcon, PokemonArtwork, type GoldIconName } from '../Icons';
import {
  STORY_NODES,
  STORY_STORAGE_KEY,
  buildStoryParty,
  defaultStoryProgress,
  nextNode,
  parseStoryProgress,
} from '../../engine/pokemon/story';

/** A caught Pokémon synced into the player's account inventory. */
export interface CaughtMon {
  dexId: number;
  name: string;
  qty: number;
}

function loadProgress() {
  try {
    return parseStoryProgress(localStorage.getItem(STORY_STORAGE_KEY)) ?? defaultStoryProgress();
  } catch {
    return defaultStoryProgress();
  }
}

function PanelShell({
  title,
  subtitle,
  icon,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  icon: GoldIconName;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-label={title}
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md px-4 py-6"
    >
      <div className="w-full max-w-lg max-h-full overflow-y-auto rounded-2xl border border-[color-mix(in_srgb,var(--gold2)_36%,transparent)] bg-[var(--panel)] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 rounded-xl bg-[var(--surface)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--gold-ink)] shrink-0">
              <GoldIcon name={icon} className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[var(--ink)] truncate">{title}</h2>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)] truncate">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="w-8 h-8 rounded-full bg-[var(--surface)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--ink)] hover:bg-[var(--card-hover)] cursor-pointer shrink-0"
          >
            <GoldIcon name="close" className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ── Story Journal ─────────────────────────────────────────────────── */

export function StoryJournalPanel({ onClose }: { onClose: () => void }) {
  const progress = loadProgress();
  const cleared = STORY_NODES.filter((n) => progress.completed.includes(n.id));
  const active = nextNode(progress);
  const party = progress.starterChosen ? buildStoryParty(progress) : [];
  const earnedBadges = STORY_NODES.filter(
    (n) => n.badge && progress.badges.includes(n.badge.id)
  );
  const pct = Math.round((cleared.length / STORY_NODES.length) * 100);

  return (
    <PanelShell title="Story Journal" subtitle="Sinnoh journey log" icon="book" onClose={onClose}>
      {cleared.length === 0 && !progress.starterChosen ? (
        <p className="text-xs text-[var(--muted)] leading-relaxed">
          No journey started yet. Open <span className="font-bold text-[var(--ink)]">Story</span> from
          the menu (or the map) to begin — you&rsquo;ll pick a starter and set out from Twinleaf Town.
        </p>
      ) : (
        <>
          {/* Progress */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
              <span>Chapters cleared</span>
              <span className="tabular-nums text-[var(--gold-ink)]">
                {cleared.length}/{STORY_NODES.length} · {pct}%
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden bg-[var(--surface)] border border-[var(--border-soft)]">
              <div
                className="h-full transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  background: 'linear-gradient(90deg, var(--gold1), var(--gold2))',
                }}
              />
            </div>
          </div>

          {/* Next goal */}
          <div className="rounded-xl border border-[var(--gold2)]/40 bg-[var(--gold2)]/10 p-3 space-y-0.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--gold-ink)]">
              {active ? 'Next up' : 'Journey complete'}
            </p>
            <p className="text-sm font-extrabold text-[var(--ink)]">
              {active ? `${active.title} — ${active.subtitle}` : 'You are the Champion of Sinnoh!'}
            </p>
          </div>

          {/* Badges */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
              Badges ({progress.badges.length}/4)
            </p>
            <div className="flex gap-2">
              {earnedBadges.length === 0 ? (
                <span className="text-xs text-[var(--muted)]">
                  Beat the gyms to earn your first badge.
                </span>
              ) : (
                earnedBadges.map((n) => (
                  <span
                    key={n.badge!.id}
                    title={n.badge!.name}
                    className="w-6 h-6 rounded-md rotate-45 border-2 border-black/50"
                    style={{ background: n.badge!.color, boxShadow: `0 0 10px ${n.badge!.color}77` }}
                  />
                ))
              )}
            </div>
          </div>

          {/* Cleared chapters */}
          {cleared.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Cleared
              </p>
              <ul className="space-y-1">
                {cleared.map((n) => (
                  <li key={n.id} className="flex items-center gap-2 text-xs text-[var(--ink)]">
                    <GoldIcon name="check" className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="font-bold">{n.title}</span>
                    <span className="text-[var(--muted)] truncate">— {n.subtitle}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Party */}
          {party.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Travelling party
              </p>
              <div className="flex flex-wrap gap-2">
                {party.map((m) => (
                  <span
                    key={m.uid}
                    className="flex items-center gap-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] px-2 py-1"
                  >
                    <PokemonArtwork dexId={m.dexId} name={m.name} className="w-6 h-6" />
                    <span className="text-[11px] font-bold text-[var(--ink)]">{m.name}</span>
                    <span className="text-[10px] font-bold text-[var(--muted)] tabular-nums">
                      Lv{m.level}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </PanelShell>
  );
}

/* ── Boxes (PC storage) ────────────────────────────────────────────── */

export function BoxesPanel({
  caughtMons,
  onClose,
}: {
  caughtMons: CaughtMon[];
  onClose: () => void;
}) {
  const progress = loadProgress();
  const party = progress.starterChosen ? buildStoryParty(progress) : [];
  const storageCount = caughtMons.reduce((sum, m) => sum + m.qty, 0);

  return (
    <PanelShell
      title="Pokémon Storage"
      subtitle={`Party ${party.length} · Box ${storageCount}`}
      icon="pc"
      onClose={onClose}
    >
      {/* Box 1 — journey party */}
      <div className="space-y-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
          Box 1 — Journey Party
        </p>
        {party.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">
            No party yet — start the story to choose your first partner.
          </p>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {party.map((m) => (
              <div
                key={m.uid}
                className="rounded-xl bg-[var(--surface)] border border-[var(--border-soft)] p-2 flex flex-col items-center text-center"
              >
                <PokemonArtwork dexId={m.dexId} name={m.name} className="w-12 h-12" />
                <span className="text-[11px] font-bold text-[var(--ink)] truncate max-w-full mt-1">
                  {m.name}
                </span>
                <span className="text-[10px] font-bold text-[var(--muted)] tabular-nums">
                  Lv{m.level}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Box 2 — caught storage */}
      <div className="space-y-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
          Box 2 — Caught Storage ({storageCount})
        </p>
        {caughtMons.length === 0 ? (
          <p className="text-xs text-[var(--muted)] leading-relaxed">
            This box is empty. Caught Pokémon sync to your account — sign in and win battles (or
            advances through the story) to fill it.
          </p>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {caughtMons.map((m) => (
              <div
                key={m.dexId}
                className="rounded-xl bg-[var(--surface)] border border-[var(--border-soft)] p-2 flex flex-col items-center text-center"
              >
                <PokemonArtwork dexId={m.dexId} name={m.name} className="w-12 h-12" />
                <span className="text-[11px] font-bold text-[var(--ink)] truncate max-w-full mt-1">
                  {m.name}
                </span>
                <span className="text-[10px] font-bold text-[var(--muted)] tabular-nums">
                  #{m.dexId}
                  {m.qty > 1 ? ` · ×${m.qty}` : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </PanelShell>
  );
}

/* ── Extras (title screen) ─────────────────────────────────────────── */

export function ExtrasPanel({ onClose }: { onClose: () => void }) {
  return (
    <PanelShell title="Extras" subtitle="Gifts, credits & more" icon="star" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface)] p-3 space-y-1">
          <p className="font-extrabold text-[var(--ink)] flex items-center gap-2">
            <GoldIcon name="sparkle" className="w-4 h-4 text-[var(--gold-ink)]" />
            Mystery Gift
          </p>
          <p className="text-[var(--muted)] leading-relaxed">
            No active gifts right now — gifts arrive during live events and are delivered straight to
            your account when a code is shared.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface)] p-3 space-y-1">
          <p className="font-extrabold text-[var(--ink)] flex items-center gap-2">
            <GoldIcon name="flask" className="w-4 h-4 text-[var(--gold-ink)]" />
            Credits
          </p>
          <ul className="text-[var(--muted)] leading-relaxed space-y-0.5">
            <li>Astral Fantasy — game engine, story & battle systems.</li>
            <li>Pokémon artwork & species data via PokeAPI.</li>
            <li>Pokémon and Pokémon character names are trademarks of Nintendo.</li>
          </ul>
        </div>

        <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--surface)] p-3 space-y-1">
          <p className="font-extrabold text-[var(--ink)] flex items-center gap-2">
            <GoldIcon name="globe" className="w-4 h-4 text-[var(--gold-ink)]" />
            More coming
          </p>
          <p className="text-[var(--muted)] leading-relaxed">
            Link trade, HOME transfer and news will land here in a future update.
          </p>
        </div>
      </div>
    </PanelShell>
  );
}
