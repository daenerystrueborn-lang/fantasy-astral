import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createBattleMon,
  hpPercent,
  STRUGGLE_MOVE,
  type BattleMon,
  type MoveData,
} from '../../engine/pokemon/battleMath';
import {
  attemptEscape,
  chooseFoeMove,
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
import { markDexSeen } from '../../engine/pokemon/dexSeen';
import { BattleSprite, type SpriteReaction } from './BattleSprite';
import { BattlePlate, PartyOrbs, TypeChip } from './BattleHud';
import { DamageFloat, MoveEffect, effectKindForMove } from './MoveEffects';

type Phase = 'loading' | 'intro' | 'choosing' | 'resolving' | 'won' | 'lost' | 'caught' | 'error';
/** Which page of the bottom console is showing. */
type PanelMode = 'main' | 'moves' | 'bag' | 'party';

interface Props {
  baseUrl: string;
  /** Local party used when the server has no live battle (demo / hunt start). */
  fallbackParty?: BattleMon[];
  /**
   * Fixed offline duel (story mode): a preset party versus a preset foe with
   * no server sync, no catching and no hunting. The outcome is reported back
   * through `onDuelEnd`.
   */
  duel?: {
    party: BattleMon[];
    foe: BattleMon;
    heading?: string;
    canCatch?: boolean;
  };
  onDuelEnd?: (outcome: 'won' | 'lost') => void;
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

export function PokemonBattleScreen({
  baseUrl,
  fallbackParty,
  duel,
  onDuelEnd,
  onExit,
  onToast,
  onNotify,
}: Props) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [player, setPlayer] = useState<BattleMon | null>(null);
  const [foe, setFoe] = useState<BattleMon | null>(null);
  const [bench, setBench] = useState<BattleSnapshot['bench']>([]);
  const [message, setMessage] = useState('');
  const [panel, setPanel] = useState<PanelMode>('main');
  const [focusIdx, setFocusIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [playerReaction, setPlayerReaction] = useState<SpriteReaction>('enter');
  const [foeReaction, setFoeReaction] = useState<SpriteReaction>('enter');
  const [effects, setEffects] = useState<EffectInstance[]>([]);
  const [floats, setFloats] = useState<FloatInstance[]>([]);
  const [shake, setShake] = useState(false);
  const [flash, setFlash] = useState(false);
  const [turn, setTurn] = useState(1);
  const [escapeAttempts, setEscapeAttempts] = useState(0);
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

  const playerName = player?.nickname || player?.name || '';

  /**
   * Classic opening sequence: "A wild X appeared!" → "Go, Y!" → the command
   * menu unlocks. Resets every battle-scoped piece of state on the way.
   */
  const beginBattle = useCallback(
    (p: BattleMon, f: BattleMon, b: BattleSnapshot['bench'] = [], heading?: string) => {
      clearTimers();
      setPlayer(p);
      setFoe(f);
      // Meeting a species in battle counts it as seen in the dex.
      markDexSeen(p.dexId);
      markDexSeen(f.dexId);
      setBench(b);
      setEffects([]);
      setFloats([]);
      setPlayerReaction('enter');
      setFoeReaction('enter');
      setTurn(1);
      setEscapeAttempts(0);
      setPanel('main');
      setFocusIdx(0);
      setPhase('intro');
      setMessage(heading ?? `A wild ${f.name} appeared!`);
      later(() => setMessage(`Go, ${p.nickname || p.name}!`), 1100);
      later(() => {
        setMessage(`What will ${p.nickname || p.name} do?`);
        setPhase('choosing');
      }, 2200);
    },
    [clearTimers, later]
  );

  /** Seed the field from a story duel, the server, or a local party offline. */
  useEffect(() => {
    let active = true;
    const localParty = () =>
      fallbackParty && fallbackParty.length > 0 ? fallbackParty : makeLocalParty();

    // Story duels are fully offline: fixed party, fixed foe, no hunting.
    if (duel) {
      beginBattle(duel.party[0], duel.foe, benchOf(duel.party), duel.heading);
      return;
    }

    const load = async () => {
      setPhase('loading');
      setMessage('');
      try {
        const snapshot = await fetchBattleState(baseUrl);
        if (!active) return;
        if (snapshot) {
          beginBattle(snapshot.player, snapshot.foe, snapshot.bench ?? []);
          return;
        }
        // No live battle: start a hunt for a wild encounter.
        const hunted = await startHunt(baseUrl);
        if (!active) return;
        if (hunted) {
          beginBattle(hunted.player, hunted.foe, hunted.bench ?? []);
          return;
        }
        // Offline / API unavailable: spar against a local opponent.
        const party = localParty();
        beginBattle(party[0], makeSparringFoe(party[0].level), benchOf(party));
        setMessage('The bot server is unreachable — sparring locally.');
      } catch (err) {
        if (!active) return;
        const party = localParty();
        if (party.length > 0) {
          beginBattle(party[0], makeSparringFoe(party[0].level), benchOf(party));
          setMessage('Could not reach the bot server — sparring locally.');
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
  }, [baseUrl, fallbackParty, beginBattle, duel]);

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

        // The attack line and follow-ups stream into the dialogue box; raw
        // damage numbers float over the sprites instead, as in the games.
        if (event.kind !== 'turn-start' && event.kind !== 'damage') {
          setMessage(event.message);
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

  /** Return to the idle command prompt after a resolved exchange. */
  const backToPrompt = useCallback(() => {
    setPhase('choosing');
    setPanel('main');
    setFocusIdx(0);
    if (player) setMessage(`What will ${player.nickname || player.name} do?`);
  }, [player]);

  /** The foe gets a free swing after a failed catch or escape attempt. */
  const foeFreeTurn = useCallback(
    (p: BattleMon, f: BattleMon) => {
      const base = p.moves[0];
      const wait: MoveData = base
        ? { ...base, id: 'wait', name: 'Wait', power: 0, category: 'status', pp: 1 }
        : { id: 'wait', name: 'Wait', type: 'normal', category: 'status', power: 0, accuracy: 100, pp: 1 };
      const result = resolveTurn({
        player: p,
        foe: f,
        playerMove: wait,
        foeMove: chooseFoeMove(f, p),
      });
      playEvents(result.events, () => {
        setPlayer(result.player);
        setFoe(result.foe);
        if (result.winner === 'foe') {
          setPhase('lost');
          onNotify?.('Defeated', `${result.player.name} fainted.`);
        } else {
          backToPrompt();
        }
      });
    },
    [playEvents, backToPrompt, onNotify]
  );

  /** Choose a move, resolve the turn locally and mirror it to the server. */
  const chooseMove = async (move: MoveData) => {
    if (!player || !foe || phase !== 'choosing') return;
    if (move.pp <= 0 && move.id !== STRUGGLE_MOVE.id) return;
    setPhase('resolving');
    setPanel('main');
    setTurn((t) => t + 1);

    const foeMove = chooseFoeMove(foe, player);
    const result = resolveTurn({ player, foe, playerMove: move, foeMove });

    // Feed the server so rewards, levels and catches stay in sync. Failures are
    // non-fatal: the local engine already produced a playable turn. Fire and
    // forget so the animation never waits on the network. Story duels never
    // touch the server — they are self-contained.
    if (!duel) {
      void submitBattleAction(baseUrl, { action: 'move', moveId: move.id })
        .then((remote) => {
          if (remote.outcome === 'caught' && remote.caught) {
            onNotify?.('Caught!', `${remote.caught.name} joined your collection.`);
          }
        })
        .catch(() => {
          // Local-only battle (offline sparring).
        });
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
        backToPrompt();
      }
    });
  };

  const throwBall = async () => {
    if (duel || phase !== 'choosing' || !player || !foe) return;
    setPhase('resolving');
    setPanel('main');
    setMessage('You threw a Poké Ball!');

    const result = await attemptCatch(baseUrl);
    const lines = result.log.filter((l) => l.trim().length > 0);

    if (result.offline) {
      // No server to trust: resolve the catch locally against the foe's HP.
      const chance = localCatchChance(foe);
      if (Math.random() < chance) {
        setMessage(`Gotcha! ${foe.name} was caught!`);
        setPhase('caught');
        onNotify?.('Gotcha!', `${foe.name} was caught.`);
        return;
      }
      setMessage(`Oh no! ${foe.name} broke free!`);
      later(() => foeFreeTurn(player, foe), 900);
      return;
    }

    if (result.outcome === 'caught') {
      const last = lines[lines.length - 1];
      setMessage(last ?? `Gotcha! ${result.caught?.name ?? foe.name} was caught!`);
      setPhase('caught');
      onNotify?.('Gotcha!', `${result.caught?.name ?? foe.name} was caught.`);
      return;
    }

    // Server says it broke free (or gave no verdict): it costs you a turn.
    setMessage(lines[lines.length - 1] ?? `Oh no! ${foe.name} broke free!`);
    later(() => foeFreeTurn(player, foe), 900);
  };

  const runAway = async () => {
    if (phase !== 'choosing' || !player || !foe) return;
    setPhase('resolving');
    setPanel('main');

    // Story duels cannot be fled — giving up counts as a loss.
    if (duel) {
      setMessage('You gave up the battle…');
      later(() => onDuelEnd?.('lost'), 900);
      return;
    }

    const escaped = attemptEscape(player, foe, escapeAttempts);
    if (escaped) {
      setMessage('Got away safely!');
      try {
        await forfeitBattle(baseUrl);
      } catch {
        // Leaving anyway is fine.
      }
      later(() => onExit(), 900);
      return;
    }

    setEscapeAttempts((n) => n + 1);
    setMessage("Can't escape!");
    later(() => foeFreeTurn(player, foe), 900);
  };

  const huntAgain = async () => {
    setPhase('resolving');
    setPanel('main');
    setMessage('Searching the tall grass…');
    try {
      const snapshot = await startHunt(baseUrl);
      if (snapshot) {
        beginBattle(snapshot.player, snapshot.foe, snapshot.bench ?? []);
        return;
      }
    } catch {
      // fall through to a local opponent
    }
    if (player) {
      const healed: BattleMon = {
        ...player,
        hp: player.maxHp,
        status: 'none',
        fainted: false,
        stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
        sleepTurns: 0,
        toxicCounter: 0,
        moves: player.moves.map((m) => ({ ...m, pp: m.maxPp ?? m.pp })),
      };
      beginBattle(healed, makeSparringFoe(healed.level), []);
    } else {
      onExit();
    }
  };

  /* ── sub-panel navigation (B / Escape steps back) ─────────────────── */
  useEffect(() => {
    if (phase !== 'choosing' || panel === 'main') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        setPanel('main');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, panel]);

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
  const showCommands = battleOver || phase === 'choosing';
  const focusMove = player.moves[Math.min(focusIdx, Math.max(0, player.moves.length - 1))];
  const allDry = player.moves.length === 0 || player.moves.every((m) => m.pp <= 0);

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

        {/* Battle platforms under each sprite */}
        <span className="pk-platform pk-platform-foe" aria-hidden="true" />
        <span className="pk-platform pk-platform-player" aria-hidden="true" />

        {/* Plates: foe top-left, player bottom-right — as in the games */}
        <div className="absolute top-3 left-3 z-30">
          <BattlePlate
            mon={foe}
            side="foe"
            trailing={
              phase === 'choosing' ? (
                <div className="mt-1 flex items-center gap-1">
                  <span className="text-[8px] font-bold uppercase tracking-wider text-[#7a7a7a]">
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
      </div>

      {/* ── Console: dialogue box + command menu ─────────────────────── */}
      <div className="shrink-0 pk-console">
        <div className={`pk-console-grid ${showCommands ? '' : 'pk-console-grid-solo'}`}>
          {/* Dialogue / info box */}
          <div className="pk-dialog" aria-live="polite">
            {panel === 'moves' && focusMove ? (
              <MoveInfo
                move={focusMove}
                foe={foe}
                onBack={() => setPanel('main')}
              />
            ) : panel === 'party' ? (
              <PartyView members={benchOrSelf(bench, player)} />
            ) : panel === 'bag' ? (
              <p>Poké Ball — throws it at the wild Pokémon to try and catch it.</p>
            ) : (
              <p>{message}</p>
            )}
            {phase === 'choosing' && panel === 'main' && (
              <span className="pk-caret" aria-hidden="true">
                ▼
              </span>
            )}
          </div>

          {/* Command area */}
          {showCommands && (
            <div className="pk-commands">
              {battleOver ? (
                duel ? (
                  <button
                    type="button"
                    onClick={() => onDuelEnd?.(phase === 'won' ? 'won' : 'lost')}
                    className="pk-cmd pk-cmd-fight pk-cmd-wide"
                  >
                    Continue
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void huntAgain()}
                      className="pk-cmd pk-cmd-fight"
                    >
                      {phase === 'lost' ? 'Retry' : 'Battle again'}
                    </button>
                    <button type="button" onClick={onExit} className="pk-cmd pk-cmd-run">
                      Leave
                    </button>
                  </>
                )
              ) : panel === 'main' ? (
                duel ? (
                  <>
                    <button
                      type="button"
                      className="pk-cmd pk-cmd-fight"
                      disabled={phase !== 'choosing'}
                      onClick={() => setPanel('moves')}
                    >
                      Fight
                    </button>
                    <button
                      type="button"
                      className="pk-cmd pk-cmd-pkmn"
                      disabled={phase !== 'choosing'}
                      onClick={() => setPanel('party')}
                    >
                      Pokémon
                    </button>
                    <button
                      type="button"
                      className="pk-cmd pk-cmd-run pk-cmd-wide"
                      disabled={phase !== 'choosing'}
                      onClick={() => void runAway()}
                    >
                      Give up
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="pk-cmd pk-cmd-fight"
                      disabled={phase !== 'choosing'}
                      onClick={() => setPanel('moves')}
                    >
                      Fight
                    </button>
                    <button
                      type="button"
                      className="pk-cmd pk-cmd-bag"
                      disabled={phase !== 'choosing'}
                      onClick={() => setPanel('bag')}
                    >
                      Bag
                    </button>
                    <button
                      type="button"
                      className="pk-cmd pk-cmd-pkmn"
                      disabled={phase !== 'choosing'}
                      onClick={() => setPanel('party')}
                    >
                      Pokémon
                    </button>
                    <button
                      type="button"
                      className="pk-cmd pk-cmd-run"
                      disabled={phase !== 'choosing'}
                      onClick={() => void runAway()}
                    >
                      Run
                    </button>
                  </>
                )
              ) : panel === 'moves' ? (
                allDry ? (
                  <button
                    type="button"
                    className="pk-move pk-move-wide"
                    style={typeGradient('normal')}
                    disabled={phase !== 'choosing'}
                    onClick={() => void chooseMove(STRUGGLE_MOVE)}
                  >
                    <span className="pk-move-name">Struggle</span>
                    <span className="pk-move-pp">—</span>
                  </button>
                ) : (
                  player.moves.map((move, i) => {
                    const dry = move.pp <= 0;
                    const meta = POKE_TYPE_META[move.type];
                    return (
                      <button
                        key={move.id}
                        type="button"
                        className="pk-move"
                        style={typeGradient(move.type)}
                        disabled={phase !== 'choosing' || dry}
                        onMouseEnter={() => setFocusIdx(i)}
                        onFocus={() => setFocusIdx(i)}
                        onClick={() => void chooseMove(move)}
                        aria-label={`${move.name}, ${move.pp} PP, ${meta.label} type`}
                      >
                        <span className="pk-move-name">{move.name}</span>
                        <span className="pk-move-pp">
                          {move.pp}/{move.maxPp ?? move.pp}
                        </span>
                      </button>
                    );
                  })
                )
              ) : panel === 'bag' ? (
                <>
                  <button
                    type="button"
                    className="pk-cmd pk-cmd-bag"
                    disabled={phase !== 'choosing'}
                    onClick={() => void throwBall()}
                  >
                    Poké Ball
                  </button>
                  <button
                    type="button"
                    className="pk-cmd pk-cmd-back"
                    onClick={() => setPanel('main')}
                  >
                    Back
                  </button>
                </>
              ) : (
                /* party */
                <button
                  type="button"
                  className="pk-cmd pk-cmd-back pk-cmd-wide"
                  onClick={() => setPanel('main')}
                >
                  Back
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ────────────────────────────── panels ────────────────────────────── */

/** Move data strip shown in the dialogue box while picking an attack. */
function MoveInfo({ move, foe, onBack }: { move: MoveData; foe: BattleMon; onBack: () => void }) {
  const effectiveness =
    move.category === 'status' ? 1 : effectivenessAgainst(move.type, foe.types);
  const verdict =
    effectiveness === 0
      ? "It won't affect the foe…"
      : effectiveness > 1
        ? "It's super effective!"
        : effectiveness < 1
          ? "It's not very effective…"
          : '';
  const verdictTone =
    effectiveness === 0 ? '#8a8a8a' : effectiveness > 1 ? '#c77700' : '#6a6a6a';

  return (
    <div className="pk-moveinfo">
      <div className="pk-moveinfo-row">
        <button type="button" className="pk-back-chip" onClick={onBack} aria-label="Back to main menu">
          ◀
        </button>
        <TypeChip type={move.type} />
        <span>
          PP <b>{move.pp}</b>/{move.maxPp ?? move.pp}
        </span>
        {move.category !== 'status' ? (
          <span>
            Pow <b>{move.power}</b>
          </span>
        ) : (
          <span>Status</span>
        )}
        {move.accuracy < 100 && (
          <span>
            Acc <b>{move.accuracy}</b>
          </span>
        )}
      </div>
      <div className="pk-moveinfo-verdict" style={{ color: verdictTone }}>
        {verdict}
      </div>
    </div>
  );
}

/** Party roster in the dialogue box — who is still standing. */
function PartyView({
  members,
}: {
  members: Array<{ uid: string; name: string; hpPercent: number; active?: boolean }>;
}) {
  return (
    <div className="pk-party-view">
      {members.map((m) => (
        <div key={m.uid} className="pk-party-view-row">
          <span className={`pk-party-view-name ${m.active ? 'pk-party-view-active' : ''}`}>
            {m.name}
            {m.active ? ' ●' : ''}
          </span>
          <span className="pk-party-view-bar">
            <span
              className="pk-party-view-fill"
              style={{
                width: `${Math.max(0, Math.min(100, m.hpPercent))}%`,
                background:
                  m.hpPercent <= 20 ? '#e03028' : m.hpPercent <= 50 ? '#f0b429' : '#40c860',
              }}
            />
          </span>
          <span className="pk-party-view-hp tabular-nums">{Math.round(m.hpPercent)}%</span>
        </div>
      ))}
      <span className="pk-party-view-note">Your team — switch is not available mid-battle.</span>
    </div>
  );
}

/* ────────────────────────────── helpers ────────────────────────────── */

function typeGradient(type: PokeType): React.CSSProperties {
  const meta = POKE_TYPE_META[type];
  return { background: `linear-gradient(180deg, ${meta.color}, ${meta.dark})` };
}

function TypeChips({ forTypes }: { forTypes: PokeType[] }) {
  if (forTypes.length === 0) return <span className="text-[8px] text-[#7a7a7a]">—</span>;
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

function benchOrSelf(
  bench: BattleSnapshot['bench'],
  player: BattleMon
): Array<{ uid: string; name: string; hpPercent: number; active?: boolean }> {
  return [
    { uid: player.uid, name: player.name, hpPercent: hpPercent(player), active: true },
    ...(bench ?? []).map((b) => ({ uid: b.uid, name: b.name, hpPercent: b.hpPercent })),
  ];
}

/** Bench entries for a fully local party. */
function benchOf(party: BattleMon[]): BattleSnapshot['bench'] {
  return party.slice(1).map((m) => ({
    uid: m.uid,
    name: m.name,
    dexId: m.dexId,
    hpPercent: hpPercent(m),
  }));
}

/**
 * Offline catch odds: the weaker and lower-levelled the wild Pokémon, the
 * better your chances — roughly a coin flip at half HP.
 */
function localCatchChance(foe: BattleMon): number {
  const hpFactor = 1 - hpPercent(foe) / 100;
  const levelFactor = Math.max(0, 1 - (foe.level - 5) / 60);
  return Math.min(0.92, Math.max(0.08, 0.2 + 0.5 * hpFactor + 0.25 * levelFactor));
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
      maxPp: 35,
      animation: 'burst',
    },
    {
      id: 'spar-type',
      name:
        pick.types[0] === 'water'
          ? 'Water Pulse'
          : pick.types[0] === 'electric'
            ? 'Thunderbolt'
            : pick.types[0] === 'fighting'
              ? 'Aura Sphere'
              : 'Energy Ball',
      type: pick.types[0],
      category: 'special',
      power: 80,
      accuracy: 100,
      pp: 15,
      maxPp: 15,
      animation:
        pick.types[0] === 'electric' ? 'spark' : pick.types[0] === 'water' ? 'wave' : 'beam',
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

/** A ready-to-go local party so the battle screen always works offline. */
function makeLocalParty(): BattleMon[] {
  const lvl = 16;
  const stat = (base: number) => Math.floor(((2 * base + 31) * lvl) / 100) + 5;
  const hp = (base: number) => Math.floor(((2 * base + 31) * lvl) / 100) + lvl + 10;
  const move = (
    id: string,
    name: string,
    type: PokeType,
    category: MoveData['category'],
    power: number,
    pp: number,
    extra: Partial<MoveData> = {}
  ): MoveData => ({ id, name, type, category, power, accuracy: 100, pp, maxPp: pp, ...extra });

  const infernape = createBattleMon({
    uid: 'local-1',
    dexId: 392,
    name: 'Infernape',
    level: lvl,
    types: ['fire', 'fighting'],
    stats: { hp: hp(76), atk: stat(104), def: stat(71), spa: stat(104), spd: stat(71), spe: stat(108) },
    moves: [
      move('mach-punch', 'Mach Punch', 'fighting', 'physical', 40, 30, { priority: 1, animation: 'punch' }),
      move('flamethrower', 'Flamethrower', 'fire', 'special', 90, 15, { status: 'burn', statusChance: 10, animation: 'beam' }),
      move('close-combat', 'Close Combat', 'fighting', 'physical', 120, 5, { animation: 'punch' }),
      move('slash', 'Slash', 'normal', 'physical', 70, 20, { animation: 'slash' }),
    ],
  });

  const luxray = createBattleMon({
    uid: 'local-2',
    dexId: 405,
    name: 'Luxray',
    level: lvl,
    types: ['electric'],
    stats: { hp: hp(80), atk: stat(120), def: stat(79), spa: stat(95), spd: stat(79), spe: stat(70) },
    moves: [
      move('spark', 'Spark', 'electric', 'physical', 65, 20, { status: 'paralysis', statusChance: 30, animation: 'spark' }),
      move('crunch', 'Crunch', 'dark', 'physical', 80, 15, { animation: 'bite' }),
      move('thunderbolt', 'Thunderbolt', 'electric', 'special', 90, 15, { status: 'paralysis', statusChance: 10, animation: 'spark' }),
      move('quick-attack', 'Quick Attack', 'normal', 'physical', 40, 30, { priority: 1, animation: 'punch' }),
    ],
  });

  const garchomp = createBattleMon({
    uid: 'local-3',
    dexId: 445,
    name: 'Garchomp',
    level: lvl,
    types: ['dragon', 'ground'],
    stats: { hp: hp(108), atk: stat(130), def: stat(95), spa: stat(80), spd: stat(85), spe: stat(102) },
    moves: [
      move('dragon-claw', 'Dragon Claw', 'dragon', 'physical', 80, 15, { animation: 'slash' }),
      move('earthquake', 'Earthquake', 'ground', 'physical', 100, 10, { animation: 'rock' }),
      move('slash', 'Slash', 'normal', 'physical', 70, 20, { animation: 'slash' }),
      move('bulldoze', 'Bulldoze', 'ground', 'physical', 60, 20, { boosts: { spe: -1 }, animation: 'rock' }),
    ],
  });

  return [infernape, luxray, garchomp];
}
