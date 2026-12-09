import React, { useEffect, useRef, useState } from 'react';
import type { OnlineEmote } from '../engine/emotes';
import {
  EMOTE_SEARCH_TAGS,
  fetchOnlineEmotes,
  QUICK_UNICODE_EMOJIS,
} from '../services/emoteApi';
import { GoldIcon } from './Icons';

interface DiscordEmotePickerProps {
  open: boolean;
  onClose: () => void;
  onSelectEmote: (emote: OnlineEmote, keepOpen?: boolean) => void;
  onSelectUnicode: (emoji: string, keepOpen?: boolean) => void;
}

export function DiscordEmotePicker({
  open,
  onClose,
  onSelectEmote,
  onSelectUnicode,
}: DiscordEmotePickerProps) {
  const [query, setQuery] = useState('');
  const [emotes, setEmotes] = useState<OnlineEmote[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<OnlineEmote | null>(null);
  const [failedIds, setFailedIds] = useState<Set<string>>(() => new Set());
  const [retryTick, setRetryTick] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest('[data-emote-trigger="true"]')) return;
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [onClose, open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const delay = query.trim() ? 220 : 0;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      fetchOnlineEmotes(query, controller.signal)
        .then((list) => {
          setEmotes(list);
          setFailedIds(new Set());
          setHovered(list[0] ?? null);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === 'AbortError') return;
          setError(err instanceof Error ? err.message : 'Couldn’t search emotes. Check your connection and try again.');
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, delay);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, query, retryTick]);

  if (!open) return null;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Online emote picker"
      className="absolute bottom-full right-0 left-0 sm:left-auto sm:w-[400px] mb-2 z-40 rounded-2xl bg-[var(--panel)]/95 backdrop-blur-2xl border border-[var(--border-soft)] shadow-[0_22px_60px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col"
    >
      {/* Search Header */}
      <div className="p-3 border-b border-[var(--border-soft)] bg-[var(--panel2)]/85 space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <GoldIcon
              name="search"
              className="w-3.5 h-3.5 text-[var(--muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search online emotes (cat, anime, gg...)"
              aria-label="Search online emotes"
              className="w-full pl-8 pr-7 py-2 rounded-xl bg-[var(--card)] border border-[var(--border-soft)] focus:border-[var(--gold2)]/60 focus:outline-none text-xs text-[var(--ink)] placeholder:text-[var(--muted)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear emote search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <GoldIcon name="close" className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close emote picker"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer shrink-0"
          >
            <GoldIcon name="close" className="w-4 h-4" />
          </button>
        </div>

        {/* Category Quick Filters */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-[var(--sp-0)]">
          {EMOTE_SEARCH_TAGS.map((tag) => {
            const active = query.trim().toLowerCase() === tag.id;
            return (
              <button
                key={tag.label}
                type="button"
                onClick={() => setQuery(tag.id)}
                className={`px-3 py-1 rounded-lg text-[length:var(--fs-2xs)] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'gold-fill'
                    : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
                }`}
              >
                {tag.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Unicode Row */}
      <div className="px-2 py-2 border-b border-[var(--border-soft)] bg-[var(--panel)] grid grid-cols-12 gap-[var(--sp-0)]">
        {QUICK_UNICODE_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={(e) => onSelectUnicode(emoji, e.shiftKey)}
            aria-label={`Insert ${emoji}`}
            className="h-8 rounded-lg flex items-center justify-center text-base hover:bg-[var(--surface)] cursor-pointer transition-transform active:scale-90"
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Online Emote Grid */}
      <div className="h-[220px] sm:h-[248px] overflow-y-auto p-2 bg-[var(--bg)]/60">
        {loading && emotes.length === 0 ? (
          <div className="grid grid-cols-6 gap-2">
            {Array.from({ length: 18 }).map((_, i) => (
              <div
                key={i}
                className="aspect-square rounded-lg bg-[var(--surface)] animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 gap-2">
            <p className="text-xs text-[var(--bad)]">{error}</p>
            <button
              type="button"
              onClick={() => setRetryTick((t) => t + 1)}
              className="px-3 py-2 rounded-lg bg-[var(--surface)] text-xs text-[var(--ink)] cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : emotes.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[var(--muted)] px-4 text-center">
            No online emotes matched &ldquo;{query}&rdquo;. Try cat, peepo, gg, or anime.
          </div>
        ) : (
          <div className="grid grid-cols-6 sm:grid-cols-7 gap-1">
            {emotes.map((emote) => {
              const key = `${emote.provider}:${emote.id}`;
              const broken = failedIds.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  title={`:${emote.name}: (${emote.provider.toUpperCase()})`}
                  aria-label={`Insert emote ${emote.name}`}
                  onMouseEnter={() => setHovered(emote)}
                  onFocus={() => setHovered(emote)}
                  onClick={(e) => onSelectEmote(emote, e.shiftKey)}
                  className="aspect-square rounded-lg flex items-center justify-center p-2 hover:bg-[var(--surface)] focus:bg-[var(--surface)] cursor-pointer transition-colors"
                >
                  {broken ? (
                    <span className="text-[length:var(--fs-2xs)] font-mono text-[var(--muted)] truncate">
                      :{emote.name}:
                    </span>
                  ) : (
                    <img
                      src={emote.url}
                      alt={emote.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      onError={() =>
                        setFailedIds((prev) => new Set(prev).add(key))
                      }
                      className="w-8 h-8 object-contain select-none"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Inspector Footer */}
      <div className="px-3 py-2 border-t border-[var(--border-soft)] bg-[var(--panel2)]/85 flex items-center justify-between gap-2 min-h-[38px]">
        {hovered ? (
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={hovered.url}
              alt=""
              referrerPolicy="no-referrer"
              className="w-5 h-5 object-contain shrink-0"
            />
            <span className="text-xs font-semibold text-[var(--ink)] truncate font-mono">
              :{hovered.name}:
            </span>
            <span className="text-[length:var(--fs-2xs)] uppercase tracking-wider text-[var(--muted)] shrink-0">
              {hovered.provider}
            </span>
          </div>
        ) : (
          <span className="text-[length:var(--fs-2xs)] text-[var(--muted)]">
            Pick an emote or Shift+click for multiple
          </span>
        )}
        <span className="text-[length:var(--fs-2xs)] text-[var(--muted)] shrink-0 hidden sm:inline">
          Shift+click stays open
        </span>
      </div>
    </div>
  );
}
