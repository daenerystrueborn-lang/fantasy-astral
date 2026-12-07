import { resolveAppApiUrl } from '../engine/apiBase';
import type { OnlineEmote } from '../engine/emotes';

export const QUICK_UNICODE_EMOJIS = [
  '🔥',
  '💀',
  '😭',
  '👑',
  '⚔️',
  '✨',
  '😂',
  '👀',
  '❤️',
  '🤝',
  '🎉',
  '⚡',
] as const;

export const EMOTE_SEARCH_TAGS = [
  { id: '', label: 'Trending' },
  { id: 'cat', label: 'Cat' },
  { id: 'peepo', label: 'Peepo' },
  { id: 'anime', label: 'Anime' },
  { id: 'gg', label: 'GG' },
  { id: 'hype', label: 'Hype' },
  { id: 'sadge', label: 'Sadge' },
] as const;

export async function fetchOnlineEmotes(
  query: string,
  signal?: AbortSignal
): Promise<OnlineEmote[]> {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  const res = await fetch(resolveAppApiUrl(`/api/emotes${qs}`), {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw new Error('Could not search online emotes right now.');
  }
  const data = (await res.json()) as { ok?: boolean; emotes?: OnlineEmote[] };
  return Array.isArray(data.emotes) ? data.emotes : [];
}
