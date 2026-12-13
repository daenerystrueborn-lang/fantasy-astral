import React, { useEffect, useRef, useState } from 'react';
import {
  LEAGUE_MASTERS,
  SINNOH_POKEDEX_SPECIES,
  type ElementType,
  type MonsterEntry,
  type PokemonRegion,
  type PokemonStarter,
} from '../data/botData';
import type { PlayerState } from '../engine/gameRules';
import { markDexSeen } from '../engine/pokemon/dexSeen';
import { FadeUp } from './FadeUp';
import { ELEMENT_META, GoldIcon, GoldSwirlCrest, PokemonArtwork } from './Icons';
import { Tabs } from './ui/Tab';

interface PokemonViewProps {
  state: PlayerState;
  regions: PokemonRegion[];
  starters: PokemonStarter[];
  initialDexId?: number | null;
  onSelectDexChange?: (dexId: number | null) => void;
  onRequireLogin: () => void;
  onStartBattle?: () => void;
  onOpenGame?: () => void;
  onOpenStory?: () => void;
  onBack: () => void;
}

interface PokeApiDetail {
  id: number;
  name: string;
  types: string[];
  abilities: string[];
  heightDm: number;
  weightHg: number;
  stats: Array<{ name: string; value: number }>;
}

export function PokemonView({
  state,
  regions,
  starters,
  initialDexId = null,
  onSelectDexChange,
  onRequireLogin,
  onStartBattle,
  onOpenGame,
  onOpenStory,
  onBack,
}: PokemonViewProps) {
  const [subTab, setSubTab] = useState<'dex' | 'league'>('dex');
  const [elementFilter, setElementFilter] = useState<'all' | ElementType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDex, setSelectedDex] = useState<{ dexId: number; name: string; fallbackMon?: MonsterEntry } | null>(
    null
  );
  const [pokeCache, setPokeCache] = useState<Record<number, PokeApiDetail>>({});
  const [pokeFailed, setPokeFailed] = useState<Record<number, boolean>>({});
  const [searchingPoke, setSearchingPoke] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const openPokemonModal = (next: { dexId: number; name: string; fallbackMon?: MonsterEntry } | null) => {
    setSelectedDex(next);
    if (next) markDexSeen(next.dexId);
    onSelectDexChange?.(next?.dexId ?? null);
  };

  useEffect(() => {
    if (!initialDexId) {
      if (selectedDex) setSelectedDex(null);
      return;
    }
    if (selectedDex?.dexId === initialDexId) return;
    const localMon = SINNOH_POKEDEX_SPECIES.find((m) => m.dexId === initialDexId);
    const starterMon = starters.find((s) => s.dexId === initialDexId);
    setSelectedDex({
      dexId: initialDexId,
      name: localMon?.name ?? starterMon?.name ?? `Pokemon #${initialDexId}`,
      fallbackMon: localMon,
    });
    markDexSeen(initialDexId);
  }, [initialDexId, starters]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (selectedDex) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [selectedDex]);

  useEffect(() => {
    if (!selectedDex) return;
    const dex = selectedDex.dexId;
    if (pokeCache[dex] || pokeFailed[dex]) return;

    const controller = new AbortController();
    fetch(`https://pokeapi.co/api/v2/pokemon/${dex}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('not-ok'))))
      .then((data) => {
        const info: PokeApiDetail = {
          id: data.id,
          name: data.name,
          types: (data.types ?? []).map((t: { type: { name: string } }) => t.type.name),
          abilities: (data.abilities ?? []).map((a: { ability: { name: string } }) =>
            a.ability.name.replace(/-/g, ' ')
          ),
          heightDm: data.height ?? 0,
          weightHg: data.weight ?? 0,
          stats: (data.stats ?? []).map((s: { stat: { name: string }; base_stat: number }) => ({
            name: s.stat.name.replace('special-attack', 'sp.atk').replace('special-defense', 'sp.def'),
            value: s.base_stat,
          })),
        };
        setPokeCache((prev) => ({ ...prev, [dex]: info }));
      })
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setPokeFailed((prev) => ({ ...prev, [dex]: true }));
      });

    return () => controller.abort();
  }, [selectedDex, pokeCache, pokeFailed]);

  const handleSearchPokeApi = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim().replace(/^#+/, '').toLowerCase();
    if (!q) return;
    setSearchError(null);
    try {
      setSearchingPoke(true);
      const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(q)}`, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        setSearchError(`No Pokemon found matching "${searchQuery.trim()}".`);
        return;
      }
      const data = await res.json();
      const info: PokeApiDetail = {
        id: data.id,
        name: data.name,
        types: (data.types ?? []).map((t: { type: { name: string } }) => t.type.name),
        abilities: (data.abilities ?? []).map((a: { ability: { name: string } }) =>
          a.ability.name.replace(/-/g, ' ')
        ),
        heightDm: data.height ?? 0,
        weightHg: data.weight ?? 0,
        stats: (data.stats ?? []).map((s: { stat: { name: string }; base_stat: number }) => ({
          name: s.stat.name.replace('special-attack', 'sp.atk').replace('special-defense', 'sp.def'),
          value: s.base_stat,
        })),
      };
      setPokeCache((prev) => ({ ...prev, [info.id]: info }));
      openPokemonModal({
        dexId: info.id,
        name: info.name.charAt(0).toUpperCase() + info.name.slice(1),
      });
    } catch {
      setSearchError('Unable to reach PokeAPI right now.');
    } finally {
      setSearchingPoke(false);
    }
  };

  const filteredSpecies =
    elementFilter === 'all'
      ? SINNOH_POKEDEX_SPECIES
      : SINNOH_POKEDEX_SPECIES.filter((m) => m.element === elementFilter);

  const activeInfo = selectedDex ? pokeCache[selectedDex.dexId] : undefined;

  return (
    <div className="space-y-6 pb-6">
      {/* Structured Full-Bleed Pokemon Hero */}
      <section
        aria-label="Pokemon and Sinnoh League"
        className="relative w-full overflow-hidden pt-14 sm:pt-16 pb-7 sm:pb-9 min-h-[220px] sm:min-h-[260px] flex items-end border-b border-[var(--border-soft)]"
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 68% 95% at 78% 36%, rgba(255, 138, 61, 0.2), rgba(79, 179, 255, 0.1) 44%, transparent 74%), linear-gradient(180deg, rgba(10,9,8,0.16) 0%, transparent 45%, var(--bg) 100%)',
          }}
          aria-hidden="true"
        />
        <GoldSwirlCrest
          variant="ember"
          className="absolute right-0 top-1/2 -translate-y-1/2 w-[360px] sm:w-[460px] h-auto opacity-75"
        />

        <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-end justify-between gap-4">
          <FadeUp immediate index={0}>
            <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.16em] text-[#FFAA6D]">
              Pokédex · Sinnoh League
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight mt-0.5">
              Pokémon
            </h1>
            <p className="text-xs sm:text-sm text-[var(--muted)] mt-1">
              {[
                starters.length > 0 ? `${starters.length} starters` : null,
                regions.length > 0 ? `${regions.length} regions` : null,
                `${SINNOH_POKEDEX_SPECIES.length} Sinnoh highlights`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </FadeUp>

          <FadeUp immediate index={1} className="space-y-2 w-full sm:w-auto">
            <Tabs variant="segmented" label="Pokemon sections" items={[{ id: 'dex', label: 'Pokedex & Starters' }, { id: 'league', label: `Sinnoh League (${LEAGUE_MASTERS.length})` }]} value={subTab} onChange={setSubTab} />
            <div className="flex flex-col sm:flex-row gap-2 w-full">
              {onOpenStory && (
                <button
                  type="button"
                  onClick={onOpenStory}
                  className="btn-gold w-full sm:w-auto px-5 py-2.5 text-xs font-extrabold cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <GoldIcon name="swords" className="w-4 h-4" />
                  Story Mode
                </button>
              )}
              {onStartBattle && (
                <button
                  type="button"
                  onClick={onStartBattle}
                  className="btn-outline-gold w-full sm:w-auto px-5 py-2.5 text-xs font-extrabold cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <GoldIcon name="target" className="w-4 h-4" />
                  Enter Battle
                </button>
              )}
              {onOpenGame && (
                <button
                  type="button"
                  onClick={onOpenGame}
                  className="btn-outline-gold w-full sm:w-auto px-5 py-2.5 text-xs font-extrabold cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <GoldIcon name="ball" className="w-4 h-4" />
                  Title &amp; Menu
                </button>
              )}
            </div>
          </FadeUp>
        </div>
      </section>

      <FadeUp index={1} className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">

      {subTab === 'dex' ? (
        <div className="space-y-6">
          {/* PokeAPI Direct Search */}
          <form onSubmit={handleSearchPokeApi} className="flex flex-col sm:flex-row gap-3">
            <label htmlFor="pokeapi-search" className="sr-only">
              Search any Pokemon by name or Pokedex number
            </label>
            <input
              id="pokeapi-search"
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value.trim()) setSearchError(null);
              }}
              placeholder="Search any Pokemon on PokeAPI (e.g. lucario, garchomp, 448)..."
              className="flex-1 px-4 py-3 rounded-xl bg-[var(--card)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] border border-[var(--border-soft)]"
            />
            <button
              type="submit"
              disabled={searchingPoke}
              className="btn-gold px-5 py-3 text-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              {searchingPoke ? 'Looking up...' : 'Lookup PokeAPI'}
            </button>
          </form>
          {searchError && <p className="text-xs text-[var(--bad)]">{searchError}</p>}

          {/* World regions from /api/pokemon/meta */}
          {regions.length > 0 && (
            <section aria-labelledby="regions-heading" className="space-y-3">
              <h2
                id="regions-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
              >
                Regions ({regions.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {regions.map((r) => (
                  <div
                    key={r.key}
                    className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-3 text-center"
                  >
                    <div className="text-sm font-extrabold text-[var(--ink)] capitalize">
                      {r.key.replace(/[-_]+/g, ' ')}
                    </div>
                    <div className="text-xs text-[var(--muted)] tabular-nums mt-0.5">
                      #{r.from}–{r.to}
                    </div>
                    <div className="text-[10px] font-bold text-[var(--gold-ink)] tabular-nums mt-0.5">
                      {Math.max(0, r.to - r.from + 1)} species
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Bot Starters from /api/pokemon/meta */}
          {starters.length > 0 && (
            <section aria-labelledby="bot-starters-heading" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="bot-starters-heading"
                  className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
                >
                  Astral Bot Starters ({starters.length})
                </h2>
                {!state.signedIn && (
                  <button
                    type="button"
                    onClick={onRequireLogin}
                    className="text-xs font-bold text-[var(--gold-ink)] hover:underline cursor-pointer"
                  >
                    Sign in to sync your caught mons →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                {starters.slice(0, 12).map((s) => (
                  <button
                    key={s.dexId}
                    type="button"
                    onClick={() => openPokemonModal({ dexId: s.dexId, name: s.name })}
                    className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-3 flex flex-col items-center text-center cursor-pointer hover:-translate-y-0.5 transition-transform"
                  >
                    <PokemonArtwork dexId={s.dexId} name={s.name} className="w-16 h-16" />
                    <span className="text-xs font-bold truncate max-w-full mt-1">{s.name}</span>
                    <span className="text-[length:var(--fs-2xs)] text-[var(--muted)] truncate max-w-full">
                      {s.types.join(' / ')}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Element Filters + Sinnoh Showcase */}
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter Sinnoh Pokemon by element">
              {(['all', 'fire', 'water', 'grass', 'elec'] as const).map((el) => {
                const active = elementFilter === el;
                return (
                  <button
                    key={el}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setElementFilter(el)}
                    className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'gold-fill'
                        : 'bg-[var(--card)] border border-[var(--border-soft)] text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {el !== 'all' && <GoldIcon name={ELEMENT_META[el].icon} className="w-3.5 h-3.5" />}
                    <span className="capitalize">
                      {el === 'all' ? 'All Sinnoh Highlights' : ELEMENT_META[el].label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredSpecies.map((mon) => {
                const meta = ELEMENT_META[mon.element];
                return (
                  <button
                    key={mon.dexId}
                    type="button"
                    onClick={() => openPokemonModal({ dexId: mon.dexId, name: mon.name, fallbackMon: mon })}
                    className="rounded-3xl p-4 sm:p-5 text-left relative transition-transform hover:-translate-y-0.5 cursor-pointer flex flex-col items-center overflow-hidden border border-[var(--border-soft)]"
                    style={{
                      background: 'var(--card)',
                    }}
                  >
                    <span className="absolute top-3.5 left-4 text-xs text-[var(--muted)] tabular-nums">
                      #{mon.dexId}
                    </span>
                    <PokemonArtwork monster={mon} className="w-24 h-24 sm:w-28 sm:h-28 my-2 drop-shadow-lg" />
                    <div className="font-bold text-base text-center">{mon.name}</div>
                    <div className="text-xs text-[var(--muted)] mt-1 flex items-center gap-2 tabular-nums">
                      <span>{mon.role}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        style={{
                          ['--el-light' as string]: meta.dark,
                          ['--el-dark' as string]: meta.color,
                        }}
                        className="font-semibold text-[var(--el-light)] dark:text-[var(--el-dark)]"
                      >
                        {meta.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Sinnoh League Reference */
        <div className="space-y-3">
          {LEAGUE_MASTERS.map((m) => (
            <div
              key={m.stage}
              className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4 min-w-0">
                <PokemonArtwork
                  dexId={m.leadDexId}
                  name={m.teamNames[m.teamNames.length - 1] ?? m.name}
                  className="w-16 h-16 sm:w-20 sm:h-20 shrink-0"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="font-bold text-[var(--gold-ink)]">
                      Stage {m.stage} · {m.title}
                    </span>
                    <span className="text-[var(--muted)]">· Lv {m.level}</span>
                  </div>
                  <h2 className="text-lg font-extrabold">{m.name}</h2>
                  <div className="text-xs text-[var(--muted)] truncate">
                    {m.teamNames.join(' · ')}
                  </div>
                </div>
              </div>

              <div className="text-xs font-semibold tabular-nums text-[var(--gold-ink)] shrink-0">
                +{m.rewardSolars.toLocaleString('en-US')} Solars
                {m.rewardGems > 0 ? ` · +${m.rewardGems} Gems` : ''}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PokeAPI Detail Modal */}
      <dialog
        ref={dialogRef}
        className="gold-dialog gold-sheet-dialog"
        onClick={(e) => {
          if (e.target === dialogRef.current) openPokemonModal(null);
        }}
        onCancel={(e) => {
          e.preventDefault();
          openPokemonModal(null);
        }}
      >
        {selectedDex && (
          <div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => openPokemonModal(null)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <GoldIcon name="close" className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-col items-center text-center -mt-2">
              <PokemonArtwork
                dexId={selectedDex.dexId}
                name={selectedDex.name}
                monster={selectedDex.fallbackMon}
                className="w-32 h-32"
              />
              <h3 className="text-2xl font-extrabold mt-1 capitalize">
                {selectedDex.name}{' '}
                <span className="text-sm font-semibold text-[var(--muted)] tabular-nums">
                  #{selectedDex.dexId}
                </span>
              </h3>
              {activeInfo ? (
                <>
                  <p className="text-xs text-[var(--muted)] mt-1 capitalize">
                    {activeInfo.types.join(' / ')} · {(activeInfo.heightDm / 10).toFixed(1)}m ·{' '}
                    {(activeInfo.weightHg / 10).toFixed(1)}kg
                  </p>
                  {activeInfo.abilities.length > 0 && (
                    <p className="text-xs text-[var(--gold-ink)] mt-1 capitalize">
                      Abilities: {activeInfo.abilities.join(', ')}
                    </p>
                  )}
                </>
              ) : pokeFailed[selectedDex.dexId] ? (
                selectedDex.fallbackMon ? (
                  <p className="text-xs text-[var(--muted)] mt-1 capitalize">
                    {selectedDex.fallbackMon.role} · {ELEMENT_META[selectedDex.fallbackMon.element].label} · Lv {selectedDex.fallbackMon.level}
                  </p>
                ) : (
                  <p className="text-xs text-[var(--muted)] mt-1">Live PokeAPI details unavailable right now.</p>
                )
              ) : (
                <p className="text-xs text-[var(--muted)] mt-1">Loading PokeAPI details...</p>
              )}
            </div>

            {activeInfo?.stats?.length ? (
              <div className="mt-5 space-y-3">
                {activeInfo.stats.map((st) => (
                  <div
                    key={st.name}
                    className="grid grid-cols-[64px_1fr_36px] gap-3 items-center text-xs tabular-nums"
                  >
                    <span className="text-[var(--muted)] font-semibold uppercase">{st.name}</span>
                    <div className="h-2.5 theme-progress-track">
                      <div
                        className="theme-progress-fill"
                        style={{
                          width: `${Math.min(100, Math.round((st.value / 160) * 100))}%`,
                        }}
                      />
                    </div>
                    <span className="font-bold text-right">{st.value}</span>
                  </div>
                ))}
              </div>
            ) : pokeFailed[selectedDex.dexId] && selectedDex.fallbackMon ? (
              <div className="mt-5 space-y-3">
                {(
                  [
                    ['hp', selectedDex.fallbackMon.hp],
                    ['atk', selectedDex.fallbackMon.atk],
                    ['def', selectedDex.fallbackMon.def],
                    ['spd', selectedDex.fallbackMon.spd],
                  ] as const
                ).map(([label, val]) => (
                  <div
                    key={label}
                    className="grid grid-cols-[64px_1fr_36px] gap-3 items-center text-xs tabular-nums"
                  >
                    <span className="text-[var(--muted)] font-semibold uppercase">{label}</span>
                    <div className="h-2.5 theme-progress-track">
                      <div
                        className="theme-progress-fill"
                        style={{
                          width: `${Math.min(100, Math.round((val / 160) * 100))}%`,
                        }}
                      />
                    </div>
                    <span className="font-bold text-right">{val}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </dialog>
      </FadeUp>
    </div>
  );
}
