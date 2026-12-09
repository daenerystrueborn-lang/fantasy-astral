import React, { useEffect, useMemo, useState } from 'react';
import { battleSpriteCandidates, spritePlacement } from '../../engine/pokemon/sprites';

export type SpriteReaction = 'idle' | 'attack' | 'hit' | 'faint' | 'enter';

/**
 * One Pokémon on the battle field.
 *
 * Tries the Showdown animated sprite first, then static sprites, then official
 * artwork, so the field is never empty. Animation is driven by props rather
 * than internal timers so the battle screen stays in control of timing.
 */
export function BattleSprite({
  name,
  dexId,
  side,
  shiny,
  reaction,
  hpPercent,
  fainted,
  dimmed,
}: {
  name: string;
  dexId?: number;
  side: 'player' | 'foe';
  shiny?: boolean;
  reaction: SpriteReaction;
  hpPercent: number;
  fainted?: boolean;
  dimmed?: boolean;
}) {
  const candidates = useMemo(
    () => battleSpriteCandidates({ name, dexId, side, shiny }),
    [name, dexId, side, shiny]
  );
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);

  // A new species restarts the fallback ladder.
  useEffect(() => {
    setIndex(0);
    setLoaded(false);
  }, [name, dexId, shiny, side]);

  const src = candidates[Math.min(index, candidates.length - 1)];
  const placement = spritePlacement(side);

  const reactionClass =
    reaction === 'attack'
      ? side === 'player'
        ? 'pk-lunge-up'
        : 'pk-lunge-down'
      : reaction === 'hit'
        ? 'pk-hit'
        : reaction === 'faint'
          ? 'pk-faint'
          : reaction === 'enter'
            ? 'pk-enter'
            : 'pk-idle';

  return (
    <div
      className={`absolute select-none pointer-events-none ${reactionClass} ${
        fainted ? 'opacity-0' : ''
      } ${dimmed ? 'opacity-40' : ''}`}
      style={{
        [placement.anchor]: '4%',
        bottom: `${placement.groundOffset * 100}%`,
        zIndex: placement.zIndex,
        transform: `scale(${placement.scale})`,
        transformOrigin: placement.anchor === 'left' ? 'bottom left' : 'bottom right',
        transition: 'opacity 320ms ease-out',
      }}
      aria-hidden="true"
    >
      <span className="sr-only">{name}</span>
      {!loaded && (
        <span
          className="absolute inset-0 -z-10 rounded-full bg-[var(--gold2)]/10 blur-2xl"
          aria-hidden="true"
        />
      )}
      <img
        key={src}
        src={src}
        alt=""
        draggable={false}
        decoding="async"
        loading="eager"
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (index < candidates.length - 1) {
            setIndex((i) => i + 1);
          } else {
            setLoaded(true);
          }
        }}
        className="block w-[clamp(96px,17vw,168px)] h-auto drop-shadow-[0_16px_24px_rgba(0,0,0,0.7)] [image-rendering:pixelated]"
        style={{ filter: shiny ? 'saturate(1.15) brightness(1.04)' : undefined }}
      />

      {/* Ground shadow scales with remaining HP so a dying mon visually sinks. */}
      <span
        className="absolute left-1/2 -translate-x-1/2 -bottom-2 h-2 rounded-[50%] bg-black/60 blur-[2px]"
        style={{ width: `${Math.max(28, 62 * (hpPercent / 100) + 28)}%` }}
        aria-hidden="true"
      />
    </div>
  );
}
