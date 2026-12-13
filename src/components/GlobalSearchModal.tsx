import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SINNOH_POKEDEX_SPECIES,
  type CharacterEntry,
  type GuildSummary,
  type LeaderboardEntry,
  type ShopEntry,
} from '../data/botData';
import { searchBotPlayers, type LookupAccountResult } from '../services/botApi';
import {
  CharacterPortraitImg,
  GoldIcon,
  GuildAvatarImg,
  PlayerAvatarImg,
  PokemonArtwork,
  ShopItemArtwork,
} from './Icons';

interface GlobalSearchModalProps {
  open: boolean;
  botApiUrl: string;
  leaderboard: LeaderboardEntry[];
  guilds: GuildSummary[];
  shopItems: ShopEntry[];
  characters: CharacterEntry[];
  onClose: () => void;
  onOpenPlayer: (uid: string, lookupFallback?: LookupAccountResult | null) => void;
  onOpenGuild: (guildId: string) => void;
  onOpenShopItem: (itemId: string) => void;
  onOpenCharacter: (characterId: string) => void;
  onOpenPokemon: (dexId: number, name: string) => void;
  onOpenChat?: () => void;
  onOpenRanks?: () => void;
}

export function GlobalSearchModal({
  open,
  botApiUrl,
  leaderboard,
  guilds,
  shopItems,
  characters,
  onClose,
  onOpenPlayer,
  onOpenGuild,
  onOpenShopItem,
  onOpenCharacter,
  onOpenPokemon,
  onOpenChat,
  onOpenRanks,
}: GlobalSearchModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [remotePlayers, setRemotePlayers] = useState<LeaderboardEntry[]>([]);
  const [remoteLookup, setRemoteLookup] = useState<LookupAccountResult | null>(null);
  const [searchingPlayers, setSearchingPlayers] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open) {
      if (!dlg.open) dlg.showModal();
      window.setTimeout(() => inputRef.current?.focus(), 20);
    } else if (dlg.open) {
      dlg.close();
      setQuery('');
      setRemotePlayers([]);
      setRemoteLookup(null);
    }
  }, [open]);

  const q = query.trim().toLowerCase();

  const localPlayers = useMemo(() => {
    if (!q) return leaderboard.slice(0, 4);
    return leaderboard
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.handle && p.handle.toLowerCase().includes(q))
      )
      .slice(0, 5);
  }, [leaderboard, q]);

  const mergedPlayers = useMemo(() => {
    const seen = new Set<string>();
    const out: LeaderboardEntry[] = [];
    for (const p of [...localPlayers, ...remotePlayers]) {
      if (!p.uid || p.uid.startsWith('row_') || seen.has(p.uid)) continue;
      seen.add(p.uid);
      out.push(p);
      if (out.length >= 6) break;
    }
    return out;
  }, [localPlayers, remotePlayers]);

  const matchedGuilds = useMemo(() => {
    if (!q) return guilds.slice(0, 3);
    return guilds
      .filter(
        (g) =>
          g.name.toLowerCase().includes(q) ||
          (g.leader?.name && g.leader.name.toLowerCase().includes(q)) ||
          (g.tier?.name && g.tier.name.toLowerCase().includes(q))
      )
      .slice(0, 4);
  }, [guilds, q]);

  const matchedCharacters = useMemo(() => {
    if (!q) return characters.slice(0, 4);
    return characters
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.ability.toLowerCase().includes(q) ||
          c.rarity.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [characters, q]);

  const matchedItems = useMemo(() => {
    if (!q) return shopItems.slice(0, 4);
    return shopItems
      .filter(
        (it) =>
          it.name.toLowerCase().includes(q) ||
          it.type.toLowerCase().includes(q) ||
          it.rarity.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [shopItems, q]);

  const matchedPokemon = useMemo(() => {
    if (!q) return [];
    return SINNOH_POKEDEX_SPECIES.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 4);
  }, [q]);

  const handleLookupRemotePlayer = async () => {
    if (!query.trim()) return;
    try {
      setSearchingPlayers(true);
      setSearchError(null);
      const res = await searchBotPlayers(botApiUrl, query.trim());
      setRemotePlayers(res.matches);
      setRemoteLookup(res.lookupMatch);
    } catch {
      setRemotePlayers([]);
      setRemoteLookup(null);
      setSearchError('Couldn’t search players right now. Check your connection and try again.');
    } finally {
      setSearchingPlayers(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Quick search across realm"
      className="gold-dialog max-w-2xl"
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GoldIcon name="search" className="w-4 h-4 text-[var(--gold1)]" />
            <h2 className="text-base font-extrabold">Quick Realm Search</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick search"
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <GoldIcon name="close" className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleLookupRemotePlayer();
          }}
          className="flex gap-2"
        >
          <label htmlFor="global-realm-search" className="sr-only">
            Search players, guilds, weapons, characters, or Pokemon
          </label>
          <input
            ref={inputRef}
            id="global-realm-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setRemotePlayers([]);
              setRemoteLookup(null);
              setSearchError(null);
            }}
            placeholder="Search hunters, guilds, weapons, characters, Pokemon..."
            className="flex-1 px-4 py-3 rounded-full bg-[var(--panel2)] border border-[var(--border-soft)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
          {query.trim().length >= 2 && (
            <button
              type="submit"
              disabled={searchingPlayers}
              className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              {searchingPlayers ? '...' : 'Find Player'}
            </button>
          )}
        </form>

        {searchError && (
          <p
            role="alert"
            className="text-xs font-semibold text-[#e0713f] bg-[#e0713f]/10 border border-[#e0713f]/30 rounded-xl px-3 py-2"
          >
            {searchError}
          </p>
        )}

        <div className="max-h-[58vh] overflow-y-auto space-y-4 pr-1">
          {!q && (onOpenChat || onOpenRanks) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {onOpenChat && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenChat();
                  }}
                  className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--gold2)]/40 text-left cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-full gold-fill flex items-center justify-center shrink-0">
                      <GoldIcon name="chat" className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold text-[var(--ink)]">Realm Chat &amp; DMs</span>
                      <span className="block text-[length:var(--fs-2xs)] text-[var(--muted)] truncate">Global, Guild &amp; 1-on-1 DMs</span>
                    </span>
                  </span>
                  <span className="text-xs font-bold text-[var(--gold-ink)] shrink-0">→</span>
                </button>
              )}
              {onOpenRanks && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRanks();
                  }}
                  className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-left cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-[var(--panel2)] border border-[var(--border-soft)] text-[var(--gold-ink)] flex items-center justify-center shrink-0">
                      <GoldIcon name="trophy" className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold text-[var(--ink)]">Leaderboard</span>
                      <span className="block text-[length:var(--fs-2xs)] text-[var(--muted)] truncate">Wealth, Level, Fame &amp; PvP</span>
                    </span>
                  </span>
                  <span className="text-xs font-bold text-[var(--gold-ink)] shrink-0">→</span>
                </button>
              )}
            </div>
          )}
          {/* Players */}
          {(mergedPlayers.length > 0 || remoteLookup) && (
            <section className="space-y-2">
              <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--muted)]">
                Hunters
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {mergedPlayers.map((p) => (
                  <button
                    key={p.uid}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPlayer(p.uid);
                    }}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-left cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-full overflow-hidden shrink-0 bg-black/40">
                      <PlayerAvatarImg src={p.avatarUrl} name={p.name} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold truncate">{p.name}</span>
                      <span className="block text-[length:var(--fs-2xs)] text-[var(--muted)] tabular-nums truncate">
                        Lv {p.level} · #{p.position}
                      </span>
                    </span>
                  </button>
                ))}
                {remoteLookup && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPlayer('', remoteLookup);
                    }}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--gold2)]/40 text-left cursor-pointer"
                  >
                    <span className="w-8 h-8 rounded-full overflow-hidden shrink-0 bg-black/40">
                      <PlayerAvatarImg src={remoteLookup.avatarUrl} name={remoteLookup.name} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold truncate">{remoteLookup.name}</span>
                      <span className="block text-[length:var(--fs-2xs)] text-[var(--gold-ink)] truncate">
                        Direct Lookup{remoteLookup.level != null ? ` · Lv ${remoteLookup.level}` : ''}
                      </span>
                    </span>
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Guilds */}
          {matchedGuilds.length > 0 && (
            <section className="space-y-2">
              <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--muted)]">
                Guild Halls
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchedGuilds.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenGuild(g.id);
                    }}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-left cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-full overflow-hidden shrink-0 bg-black/40">
                      <GuildAvatarImg
                        pfpUrl={g.images.pfp}
                        bannerUrl={g.images.banner || g.image}
                        emoji={g.emoji}
                        name={g.name}
                        className="w-full h-full object-cover"
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold truncate">
                        {g.emoji ? `${g.emoji} ` : ''}
                        {g.name}
                      </span>
                      <span className="block text-[length:var(--fs-2xs)] text-[var(--muted)] tabular-nums truncate">
                        Rank #{g.rank} · {g.memberCount} members
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Characters */}
          {matchedCharacters.length > 0 && (
            <section className="space-y-2">
              <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--muted)]">
                Characters
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchedCharacters.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCharacter(c.id);
                    }}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-left cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-xl overflow-hidden shrink-0 bg-black/40">
                      <CharacterPortraitImg src={c.image} alt={c.name} className="w-full h-full" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold truncate">{c.name}</span>
                      <span className="block text-[length:var(--fs-2xs)] text-[var(--muted)] capitalize truncate">
                        {c.rarity} · {c.ability}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Shop Items */}
          {matchedItems.length > 0 && (
            <section className="space-y-2">
              <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--muted)]">
                Armory &amp; Shop
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchedItems.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenShopItem(it.id);
                    }}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-left cursor-pointer transition-colors"
                  >
                    <ShopItemArtwork item={it} bare className="w-8 h-8 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold truncate">{it.name}</span>
                      <span className="block text-[length:var(--fs-2xs)] text-[var(--gold-ink)] tabular-nums truncate">
                        {it.price.toLocaleString('en-US')} {it.currency === 'gems' ? 'Gems' : 'Solars'}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Pokemon */}
          {matchedPokemon.length > 0 && (
            <section className="space-y-2">
              <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--muted)]">
                Sinnoh Pokedex
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchedPokemon.map((pk) => (
                  <button
                    key={pk.dexId}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPokemon(pk.dexId, pk.name);
                    }}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-left cursor-pointer transition-colors"
                  >
                    <PokemonArtwork dexId={pk.dexId} name={pk.name} className="w-8 h-8 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold truncate">{pk.name}</span>
                      <span className="block text-[length:var(--fs-2xs)] text-[var(--muted)] capitalize truncate">
                        #{pk.dexId} · {pk.element} · {pk.role}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {q &&
            mergedPlayers.length === 0 &&
            !remoteLookup &&
            matchedGuilds.length === 0 &&
            matchedCharacters.length === 0 &&
            matchedItems.length === 0 &&
            matchedPokemon.length === 0 && (
              <p className="py-8 text-center text-xs text-[var(--muted)]">
                No instant matches for “{query}”. Tap <strong>Find Player</strong> to query the live Bot Server.
              </p>
            )}
        </div>
      </div>
    </dialog>
  );
}
