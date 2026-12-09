import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createBattleMon,
  hpPercent,
  type BattleMon,
  type MoveData,
} from '../../engine/pokemon/battleMath';
import {
  resolveTurn,
  type BattleEvent,
} from '../../engine/pokemon/turn';
import {
  POKE_TYPE_META,
  effectivenessAgainst,
  weaknessesOf,
  type PokeType,
} from '../../engine/pokemon/types';
import {
  attemptCatch,
  fetchBattleState,
  forfeitBattle,
  startHunt,
  submitBattleAction,
  type BattleSnapshot,
} from '../../services/pokemonBattleApi';
import { GoldIcon } from '../Icons';
import { BattleSprite, type SpriteReaction } from './BattleSprite';
import { BattlePlate, PartyOrbs, TypeChip } from './BattleHud';
import { DamageFloat, MoveEffect, effectKindForMove } from './MoveEffects';

type Phase = 'loading' | 'intro' | 'choosing' | 'resolving' | 'won' | 'lost' | 'caught' | 'error';

interface Props {
  baseUrl: string;
  /** Local party used when the server has no live battle (demo / hunt start). */
  fallbackParty?: BattleMon[];
  onExit: () => void;
  onToast?: (msg: string) => void;
  onNotify?: (title: string, body: string) => void;
}

interface EffectInstance {
  key: number;
  kind: ReturnType<typeof effectKindForMove>;
  /** The side the move lands ON: the defender. */
  targetSide: 'player' | 'foe';
  move?: MoveData;
}

interface FloatInstance {
  key: number;
  text: string;
  tone: 'damage' | 'super' | 'weak' | 'heal' | 'immune';
  side: 'player' | 'foe';
}

const EVENT_DELAY_MS = 620;

export function PokemonBattleScreen({ baseUrl, fallbackParty, onExit, onToast, onNotify }: Props) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [player, setPlayer] = useState<BattleMon | null>(null);
  const [foe, setFoe] = useState<BattleMon | null>(null);
  const [bench, setBench] = useState<BattleSnapshot['bench']>([]);
  const [log, setLog] = useState<string[]>([]);
  const [selectedMove, setSelectedMove] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playerReaction, setPlayerReaction] = useState<SpriteReaction>('enter');
  const [foeReaction, setFoeReaction] = useState<SpriteReaction>('enter');
  const [effects, setEffects] = useState<EffectInstance[]>([]);
  const [floats, setFloats] = useState<FloatInstance[]>([]);
  const [shake, setShake] = useState(false);
  const [flash, setFlash] = useState(false);
  const [turn, setTurn] = useState(1);
  const effectKey = useRef(0);
  const timers = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timers.current.push(id);
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  /** Seed the field from the server, or from a local party when offline. */
  useEffect(() => {
    let active = true;
    const load = async () => {
      setPhase('loading');
      try {
        const snapshot = await fetchBattleState(baseUrl);
        if (!active) return;
        if (snapshot) {
          setPlayer(snapshot.player);
          setFoe(snapshot.foe);
          setBench(snapshot.bench ?? []);
          setPhase('choosing');
          return;
        }
        // No live battle: start a hunt for a wild encounter.
        const hunted = await startHunt(baseUrl);
        if (!active) return;
        if (hunted) {
          setPlayer(hunted.player);
          setFoe(hunted.foe);
          setBench(hunted.bench ?? []);
          setPhase('choosing');
          return;
        }
        // Offline / API unavailable: fall back to a local sparring opponent.
        if (fallbackParty && fallbackParty.length > 0) {
          setPlayer(fallbackParty[0]);
          setFoe(makeSparringFoe(fallbackParty[0].level));
          setBench(
            fallbackParty.slice(1).map((m) => ({
              uid: m.uid,
              name: m.name,
              dexId: m.dexId,
              hpPercent: hpPercent(m),
            }))
          );
          setLog(['The bot server is unreachable — sparring locally.']);
          setPhase('choosing');
          return;
        }
        setError('No battle available and no party to spar with.');
        setPhase('error');
      } catch (err) {
        if (!active) return;
        if (fallbackParty && fallbackParty.length > 0) {
          setPlayer(fallbackParty[0]);
          setFoe(makeSparringFoe(fallbackParty[0].level));
          setLog(['Could not reach the bot server — sparring locally.']);
          setPhase('choosing');
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not start a battle.');
        setPhase('error');
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [baseUrl, fallbackParty]);

  /** Play a resolved turn back to the user one event at a time. */
  const playEvents = useCallback(
    (events: BattleEvent[], after: () => void) => {
      clearTimers();
      let cursor = 0;

      const step = () => {
        if (cursor >= events.length) {
          after();
          return;
        }
        const event = events[cursor];
        cursor += 1;

        if (event.kind !== 'turn-start' && event.kind !== 'battle-end') {
          setLog((prev) => [...prev.slice(-40), event.message]);
        }

        switch (event.kind) {
          case 'move-use': {
            const side = event.side;
            const kind = effectKindForMove(event.move);
            effectKey.current += 1;
            // A move used by one side lands on the other.
            setEffects((prev) => [
              ...prev,
              {
                key: effectKey.current,
                kind,
                targetSide: side === 'player' ? 'foe' : 'player',
                move: event.move,
              },
            ]);
            if (side === 'player') setPlayerReaction('attack');
            else setFoeReaction('attack');
            const id = effectKey.current;
            later(() => setEffects((prev) => prev.filter((e) => e.key !== id)), 720);
            later(() => {
              if (side === 'player') setPlayerReaction('idle');
              else setFoeReaction('idle');
            }, 700);
            break;
          }
          case 'damage': {
            const percent = event.hpPercent ?? 0;
            if (event.side === 'player') {
              setPlayer((prev) => (prev ? { ...prev, hp: Math.round((prev.maxHp * percent) / 100) } : prev));
              setPlayerReaction('hit');
              later(() => setPlayerReaction('idle'), 400);
            } else {
              setFoe((prev) => (prev ? { ...prev, hp: Math.round((prev.maxHp * percent) / 100) } : prev));
              setFoeReaction('hit');
              later(() => setFoeReaction('idle'), 400);
            }
            effectKey.current += 1;
            const tone = (event.effectiveness ?? 1) > 1 ? 'super' : (event.effectiveness ?? 1) < 1 ? 'weak' : 'damage';
            setFloats((prev) => [
              ...prev,
              {
                key: effectKey.current,
                text: `-${event.amount ?? 0}`,
                tone,
                side: event.side,
              },
            ]);
            const id = effectKey.current;
            later(() => setFloats((prev) => prev.filter((f) => f.key !== id)), 1100);
            if ((event.effectiveness ?? 1) > 1 || event.critical) {
              setFlash(true);
              later(() => setFlash(false), 320);
            }
            if ((event.amount ?? 0) > 60) {
              setShake(true);
              later(() => setShake(false), 360);
            }
            break;
          }
          case 'heal':
          case 'drain': {
            const percent = event.hpPercent ?? 0;
            if (event.side === 'player') {
              setPlayer((prev) => (prev ? { ...prev, hp: Math.round((prev.maxHp * percent) / 100) } : prev));
            } else {
              setFoe((prev) => (prev ? { ...prev, hp: Math.round((prev.maxHp * percent) / 100) } : prev));
            }
            effectKey.current += 1;
            setFloats((prev) => [
              ...prev,
              { key: effectKey.current, text: `+${event.amount ?? 0}`, tone: 'heal', side: event.side },
            ]);
            break;
          }
          case 'status-damage':
          case 'recoil': {
            const percent = event.hpPercent ?? 0;
            if (event.side === 'player') {
              setPlayer((prev) => (prev ? { ...prev, hp: Math.round((prev.maxHp * percent) / 100) } : prev));
            } else {
              setFoe((prev) => (prev ? { ...prev, hp: Math.round((prev.maxHp * percent) / 100) } : prev));
            }
            break;
          }
          case 'status-inflict': {
            if (event.side === 'player') {
              setPlayer((prev) => (prev && event.status ? { ...prev, status: event.status } : prev));
            } else {
              setFoe((prev) => (prev && event.status ? { ...prev, status: event.status } : prev));
            }
            break;
          }
          case 'status-cured': {
            if (event.side === 'player') setPlayer((prev) => (prev ? { ...prev, status: 'none' } : prev));
            else setFoe((prev) => (prev ? { ...prev, status: 'none' } : prev));
            break;
          }
          case 'stat-boost':
          case 'stat-drop': {
            const key = event.stat as 'atk' | 'def' | 'spa' | 'spd' | 'spe' | undefined;
            if (key && event.stages) {
              const apply = (m: BattleMon) => ({
                ...m,
                stages: { ...m.stages, [key]: Math.max(-6, Math.min(6, m.stages[key] + event.stages!)) },
              });
              if (event.side === 'player') setPlayer((p) => (p ? apply(p) : p));
              else setFoe((f) => (f ? apply(f) : f));
            }
            break;
          }
          case 'faint': {
            if (event.side === 'player') setPlayerReaction('faint');
            else setFoeReaction('faint');
            break;
          }
          case 'immune': {
            effectKey.current += 1;
            setFloats((prev) => [
              ...prev,
              { key: effectKey.current, text: 'IMMUNE', tone: 'immune', side: event.side },
            ]);
            break;
          }
          default:
            break;
        }

        later(step, EVENT_DELAY_MS);
      };

      step();
    },
    [clearTimers, later]
  );

  /** Choose a move, resolve the turn locally and mirror it to the server. */
  const chooseMove = async (move: MoveData) => {
    if (!player || !foe || phase !== 'choosing') return;
    setSelectedMove(move.id);
    setPhase('resolving');
    setTurn((t) => t + 1);

    const foeMove = pickFoeMove(foe, player);
    const result = resolveTurn({ player, foe, playerMove: move, foeMove });

    // Feed the server so rewards, levels and catches stay in sync. Failures are
    // non-fatal: the local engine already produced a playable turn.
    try {
      const remote = await submitBattleAction(baseUrl, { action: 'move', moveId: move.id });
      if (remote.log.length > 0) {
        setLog((prev) => [...prev, ...remote.log]);
      }
      if (remote.outcome === 'caught' && remote.caught) {
        onNotify?.('Caught!', `${remote.caught.name} joined your collection.`);
      }
    } catch {
      // Local-only battle (offline sparring).
    }

    playEvents(result.events, () => {
      setPlayer(result.player);
      setFoe(result.foe);
      if (result.winner === 'player') {
        setPhase('won');
        onNotify?.('Victory', `${result.foe.name} fainted.`);
      } else if (result.winner === 'foe') {
        setPhase('lost');
        onNotify?.('Defeated', `${result.player.name} fainted.`);
      } else {
        setPhase('choosing');
      }
      setSelectedMove(null);
    });
  };

  const throwBall = async () => {
    if (phase !== 'choosing' || !foe) return;
    setPhase('resolving');
    const result = await attemptCatch(baseUrl);
    setLog((prev) => [...prev, ...(result.log.length > 0 ? result.log : ['You threw a Poké Ball!'])]);
    if (result.outcome === 'caught') {
      setPhase('caught');
      onNotify?.('Gotcha!', `${result.caught?.name ?? foe.name} was caught.`);
      return;
    }
    // Failed catch costs you a turn.
    if (player) {
      const foeMove = pickFoeMove(foe, player);
      later(() => {
        const strike = resolveTurn({
          player,
          foe,
          playerMove: { ...player.moves[0], power: 0, category: 'status', name: 'Wait' },
          foeMove,
        });
        playEvents(strike.events, () => {
          setPlayer(strike.player);
          setFoe(strike.foe);
          setPhase(strike.winner === 'foe' ? 'lost' : 'choosing');
        });
      }, 400);
    }
  };

  const runAway = async () => {
    try {
      await forfeitBattle(baseUrl);
    } catch {
      // Leaving anyway is fine.
    }
    onExit();
  };

  const huntAgain = async () => {
    setPhase('resolving');
    setLog([]);
    try {
      const snapshot = await startHunt(baseUrl);
      if (snapshot) {
        setPlayer(snapshot.player);
        setFoe(snapshot.foe);
        setPlayerReaction('enter');
        setFoeReaction('enter');
        setTurn(1);
        setPhase('choosing');
        return;
      }
    } catch {
      // fall through to a local opponent
    }
    if (player) {
      setPlayer({ ...player, hp: player.maxHp, status: 'none', fainted: false });
      setFoe(makeSparringFoe(player.level));
      setPlayerReaction('enter');
      setFoeReaction('enter');
      setPhase('choosing');
    } else {
      onExit();
    }
  };

  const backdrop = useMemo(() => {
    const types = new Set([...(player?.types ?? []), ...(foe?.types ?? [])]);
    if (types.has('water') || types.has('ice')) return 'water';
    if (types.has('fire') || types.has('ground')) return 'volcano';
    if (types.has('grass') || types.has('bug')) return 'forest';
    if (types.has('ghost') || types.has('dark')) return 'night';
    return 'realm';
  }, [player?.types, foe?.types]);

  if (phase === 'loading') {
    return (
      <div className="flex-1 min-h-0 grid place-items-center bg-black">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-full border-2 border-[var(--gold2)] border-t-transparent animate-spin" />
          <p className="text-xs text-[var(--muted)]">Entering the tall grass…</p>
        </div>
      </div>
    );
  }

  if (phase === 'error' || !player || !foe) {
    return (
      <div className="flex-1 min-h-0 grid place-items-center bg-black px-6">
        <div className="text-center space-y-4 max-w-sm">
          <GoldIcon name="target" className="w-8 h-8 mx-auto text-[var(--gold-ink)]" />
          <p className="text-sm text-[var(--muted)]">{error ?? 'No battle in progress.'}</p>
          <div className="flex gap-2 justify-center">
            <button type="button" onClick={() => void huntAgain()} className="btn-gold px-4 py-2 text-xs cursor-pointer">
              Search again
            </button>
            <button type="button" onClick={onExit} className="btn-outline-gold px-4 py-2 text-xs cursor-pointer">
              Leave
            </button>
          </div>
        </div>
      </div>
    );
  }

  const battleOver = phase === 'won' || phase === 'lost' || phase === 'caught';

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-black overflow-hidden">
      {/* ── Field ─────────────────────────────────────────────────────── */}
      <div
        className={`relative flex-1 min-h-0 overflow-hidden ${shake ? 'pk-screen-shake' : ''} pk-field-${backdrop}`}
      >
        {/* Sky + horizon + ground planes */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0b1220] via-[#101a2b] to-[#060a12]" aria-hidden="true" />
        <div
          className="absolute inset-x-0 bottom-0 h-[62%]"
          style={{
            background:
              backdrop === 'water'
                ? 'linear-gradient(180deg,#12324a,#0a1f30)'
                : backdrop === 'volcano'
                  ? 'linear-gradient(180deg,#3a1408,#180702)'
                  : backdrop === 'forest'
                    ? 'linear-gradient(180deg,#122d18,#08160c)'
                    : backdrop === 'night'
                      ? 'linear-gradient(180deg,#161022,#080512)'
                      : 'linear-gradient(180deg,#1b1a12,#0a0906)',
          }}
          aria-hidden="true"
        />
        <div
          className="absolute inset-x-0 bottom-0 h-[62%] opacity-30"
          style={{
            background:
              'repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 46px)',
            maskImage: 'linear-gradient(180deg, transparent, black 40%)',
          }}
          aria-hidden="true"
        />
        {/* Ambient light */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(60% 40% at 50% 20%, rgba(201,162,77,0.16), transparent 70%)',
          }}
          aria-hidden="true"
        />

        {/* Plates: foe top-left of its side, player bottom-left */}
        <div className="absolute top-3 left-3 z-30">
          <BattlePlate
            mon={foe}
            side="foe"
            trailing={
              phase === 'choosing' ? (
                <div className="mt-1 flex items-center gap-1">
                  <span className="text-[8px] font-bold uppercase tracking-wider text-[var(--muted)]">
                    Weak to
                  </span>
                  <TypeChips forTypes={weakToTypes(foe)} />
                </div>
              ) : undefined
            }
          />
        </div>
        <div className="absolute bottom-3 right-3 z-30">
          <BattlePlate mon={player} side="player" trailing={<PartyOrbs members={benchOrSelf(bench, player)} className="mt-1" />} />
        </div>

        {/* Sprites */}
        <BattleSprite
          name={foe.name}
          dexId={foe.dexId}
          side="foe"
          shiny={foe.shiny}
          reaction={foeReaction}
          hpPercent={hpPercent(foe)}
          fainted={foe.fainted}
        />
        <BattleSprite
          name={player.name}
          dexId={player.dexId}
          side="player"
          shiny={player.shiny}
          reaction={playerReaction}
          hpPercent={hpPercent(player)}
          fainted={player.fainted}
        />

        {/* Effects */}
        {effects.map((fx) => (
          <MoveEffect
            key={fx.key}
            move={fx.move}
            kind={fx.kind}
            side={fx.targetSide}
            instanceKey={fx.key}
          />
        ))}
        {floats.map((f) => (
          <DamageFloat key={f.key} text={f.text} tone={f.tone} side={f.side} instanceKey={f.key} />
        ))}

        {flash && <div className="pk-flash absolute inset-0 bg-white z-40 pointer-events-none" aria-hidden="true" />}

        {/* Battle log ticker */}
        <div className="absolute top-2 right-2 z-30 w-[min(42vw,260px)] max-h-[30%] overflow-hidden rounded-lg bg-black/55 backdrop-blur-sm border border-white/10 px-2 py-1.5">
          {log.slice(-3).map((line, i) => (
            <p
              key={`${line}-${i}`}
              className="pk-log-line text-[10px] leading-snug text-[var(--ink)]/90 truncate"
            >
              {line}
            </p>
          ))}
        </div>
      </div>

      {/* ── Command panel ─────────────────────────────────────────────── */}
      <div className="shrink-0 border-t border-[color-mix(in_srgb,var(--gold2)_28%,transparent)] bg-[var(--panel)]/96 backdrop-blur-xl px-3 py-2.5">
        {battleOver ? (
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-extrabold text-[var(--ink)]">
                {phase === 'won' ? 'Victory!' : phase === 'caught' ? 'Gotcha!' : 'You blacked out…'}
              </p>
              <p className="text-[10px] text-[var(--muted)]">
                {phase === 'won'
                  ? `${foe.name} was defeated in ${turn} turns.`
                  : phase === 'caught'
                    ? 'It was added to your collection.'
                    : 'Your party is exhausted. Heal up and try again.'}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void huntAgain()}
                className="btn-gold px-3 py-2 text-[11px] font-extrabold cursor-pointer"
              >
                {phase === 'lost' ? 'Retry' : 'Battle again'}
              </button>
              <button
                type="button"
                onClick={onExit}
                className="btn-outline-gold px-3 py-2 text-[11px] font-bold cursor-pointer"
              >
                Leave
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
                Turn {turn} · What will {player.nickname || player.name} do?
              </span>
              {phase === 'resolving' && (
                <span className="text-[10px] text-[var(--gold-ink)] font-bold">Resolving…</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {player.moves.map((move) => {
                const disabled = phase !== 'choosing';
                const meta = POKE_TYPE_META[move.type];
                const effectiveness = effectivenessVs(move, foe);
                return (
                  <button
                    key={move.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => void chooseMove(move)}
                    className={`relative text-left rounded-lg px-2.5 py-1.5 border transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
                      selectedMove === move.id
                        ? 'border-[var(--gold1)] bg-[var(--gold2)]/20'
                        : 'border-[var(--border-soft)] bg-[var(--surface)] hover:bg-[var(--card-hover)]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: meta.color }}
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-extrabold text-[var(--ink)] truncate">
                        {move.name}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[9px] text-[var(--muted)]">
                      <span className="uppercase font-bold">{meta.label}</span>
                      {move.category !== 'status' && (
                        <span className="tabular-nums">Pow {move.power}</span>
                      )}
                      {move.category === 'status' && <span>Status</span>}
                      {effectiveness > 1 && (
                        <span className="text-[#FFD84A] font-bold">▲ {effectiveness}×</span>
                      )}
                      {effectiveness < 1 && effectiveness > 0 && (
                        <span className="text-[var(--muted)]">▼ {effectiveness}×</span>
                      )}
                      {effectiveness === 0 && <span className="text-[var(--muted)]">No effect</span>}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={phase !== 'choosing'}
                onClick={() => void throwBall()}
                className="rounded-lg px-2.5 py-1.5 border border-[var(--border-soft)] bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[11px] font-bold text-[var(--ink)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5"
              >
                <GoldIcon name="target" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
                Poké Ball
              </button>
              <button
                type="button"
                onClick={() => void runAway()}
                className="rounded-lg px-2.5 py-1.5 border border-[var(--border-soft)] bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[11px] font-bold text-[var(--muted)] cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <GoldIcon name="close" className="w-3.5 h-3.5" />
                Run
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ────────────────────────────── helpers ────────────────────────────── */

function TypeChips({ forTypes }: { forTypes: PokeType[] }) {
  if (forTypes.length === 0) return <span className="text-[8px] text-[var(--muted)]">—</span>;
  return (
    <span className="flex gap-0.5">
      {forTypes.slice(0, 4).map((t) => (
        <TypeChip key={t} type={t} />
      ))}
    </span>
  );
}

function weakToTypes(mon: BattleMon): PokeType[] {
  return weaknessesOf(mon.types);
}

function effectivenessVs(move: MoveData, target: BattleMon): number {
  if (move.category === 'status') return 1;
  return effectivenessAgainst(move.type, target.types);
}

function benchOrSelf(
  bench: BattleSnapshot['bench'],
  player: BattleMon
): Array<{ uid: string; name: string; hpPercent: number; active?: boolean }> {
  return [
    { uid: player.uid, name: player.name, hpPercent: hpPercent(player), active: true },
    ...(bench ?? []).map((b) => ({ uid: b.uid, name: b.name, hpPercent: b.hpPercent })),
  ];
}

function pickFoeMove(foe: BattleMon, target: BattleMon): MoveData {
  const damaging = foe.moves.filter((m) => m.category !== 'status' && m.power > 0);
  if (damaging.length === 0) {
    return foe.moves[0] ?? {
      id: 'struggle',
      name: 'Struggle',
      type: 'normal',
      category: 'physical',
      power: 50,
      accuracy: 100,
      pp: 1,
    };
  }
  // Prefer the hardest-hitting move, with a little randomness for variety.
  const scored = damaging.map((m) => ({
    move: m,
    score: m.power * effectivenessAgainst(m.type, target.types),
  }));
  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 2);
  return top[Math.floor(Math.random() * top.length)].move;
}

/** A fair local opponent when the bot server is unreachable. */
function makeSparringFoe(level: number): BattleMon {
  const pool = [
    { dexId: 130, name: 'Gyarados', types: ['water', 'flying'] as const },
    { dexId: 462, name: 'Magnezone', types: ['electric', 'steel'] as const },
    { dexId: 407, name: 'Roserade', types: ['grass', 'poison'] as const },
    { dexId: 448, name: 'Lucario', types: ['fighting', 'steel'] as const },
  ];
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const lvl = Math.max(5, level);
  const stats = (base: number) => Math.floor(((2 * base + 31) * lvl) / 100) + 5;

  const moves: MoveData[] = [
    {
      id: 'spar-tackle',
      name: 'Tackle',
      type: 'normal',
      category: 'physical',
      power: 40,
      accuracy: 100,
      pp: 35,
      animation: 'burst',
    },
    {
      id: 'spar-type',
      name: pick.types[0] === 'water' ? 'Water Pulse' : pick.types[0] === 'electric' ? 'Thunderbolt' : pick.types[0] === 'fighting' ? 'Aura Sphere' : 'Energy Ball',
      type: pick.types[0],
      category: 'special',
      power: 80,
      accuracy: 100,
      pp: 15,
      animation: pick.types[0] === 'electric' ? 'spark' : pick.types[0] === 'water' ? 'wave' : 'beam',
    },
  ];

  return createBattleMon({
    uid: `foe-${Date.now()}`,
    dexId: pick.dexId,
    name: pick.name,
    level: lvl,
    types: [...pick.types],
    stats: {
      hp: Math.floor(((2 * 70 + 31) * lvl) / 100) + lvl + 10,
      atk: stats(65),
      def: stats(65),
      spa: stats(65),
      spd: stats(65),
      spe: stats(65),
    },
    moves,
  });
}
