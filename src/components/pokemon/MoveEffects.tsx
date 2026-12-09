import React from 'react';
import { POKE_TYPE_META } from '../../engine/pokemon/types';
import type { MoveData } from '../../engine/pokemon/battleMath';

/**
 * Visual treatment per move animation tag. Each maps to a different CSS effect
 * so a Fire move reads differently from a Water or Electric one at a glance,
 * which was the whole point of the expressive-animation requirement.
 */
export type EffectKind =
  | 'burst'
  | 'slash'
  | 'projectile'
  | 'beam'
  | 'wave'
  | 'spark'
  | 'rock'
  | 'shadow'
  | 'aura'
  | 'dance';

export function effectKindForMove(move: MoveData | undefined): EffectKind {
  if (!move) return 'burst';
  if (move.animation) {
    switch (move.animation) {
      case 'slash':
      case 'bite':
        return 'slash';
      case 'beam':
        return 'beam';
      case 'wave':
        return 'wave';
      case 'spark':
        return 'spark';
      case 'rock':
        return 'rock';
      case 'shadow':
        return 'shadow';
      case 'aura':
        return 'aura';
      case 'dance':
        return 'dance';
      case 'punch':
      case 'burst':
        return 'burst';
      case 'wind':
        return 'wave';
      default:
        return 'burst';
    }
  }
  // Infer from the type when the server gave us no animation hint.
  switch (move.type) {
    case 'electric':
      return 'spark';
    case 'water':
    case 'ice':
    case 'flying':
      return 'wave';
    case 'fire':
    case 'dragon':
      return 'beam';
    case 'rock':
    case 'ground':
    case 'steel':
      return 'rock';
    case 'ghost':
    case 'dark':
      return 'shadow';
    case 'psychic':
    case 'fairy':
      return 'aura';
    case 'grass':
    case 'bug':
      return 'slash';
    default:
      return move.category === 'status' ? 'dance' : 'burst';
  }
}

/** Renders the transient impact effect on the defending side of the field. */
export function MoveEffect({
  move,
  kind,
  side,
  instanceKey,
}: {
  move?: MoveData;
  kind: EffectKind;
  side: 'player' | 'foe';
  instanceKey: number;
}) {
  const type = move?.type ?? 'normal';
  const meta = POKE_TYPE_META[type];
  const align = side === 'player' ? 'left' : 'right';

  const baseStyle: React.CSSProperties = {
    color: meta.color,
    [align]: '18%',
  } as React.CSSProperties;

  const colour = meta.color;
  const glow = `0 0 26px ${colour}, 0 0 60px ${colour}88`;

  switch (kind) {
    case 'slash':
      return (
        <span
          key={instanceKey}
          className="pk-slash absolute bottom-[34%] z-40 pointer-events-none"
          style={baseStyle}
          aria-hidden="true"
        >
          <span
            className="block w-[120px] h-[5px] rounded-full"
            style={{ background: colour, boxShadow: glow, rotate: '-24deg' }}
          />
          <span
            className="block w-[92px] h-[3px] rounded-full mt-2 ml-6 opacity-80"
            style={{ background: '#fff', boxShadow: glow, rotate: '-24deg' }}
          />
        </span>
      );

    case 'projectile':
      return (
        <span
          key={instanceKey}
          className="pk-projectile absolute bottom-[38%] z-40 pointer-events-none"
          style={baseStyle}
          aria-hidden="true"
        >
          <span
            className="block w-8 h-8 rounded-full"
            style={{ background: `radial-gradient(circle, #fff 10%, ${colour} 70%)`, boxShadow: glow }}
          />
        </span>
      );

    case 'beam':
      return (
        <span
          key={instanceKey}
          className="pk-burst absolute bottom-[36%] z-40 pointer-events-none"
          style={baseStyle}
          aria-hidden="true"
        >
          <span
            className="block w-[180px] h-[14px] rounded-full"
            style={{
              background: `linear-gradient(90deg, transparent, ${colour}, #fff)`,
              boxShadow: glow,
            }}
          />
          <span
            className="block w-[150px] h-[6px] rounded-full mt-1 ml-5"
            style={{ background: colour, boxShadow: glow, opacity: 0.85 }}
          />
        </span>
      );

    case 'wave':
      return (
        <span
          key={instanceKey}
          className="pk-burst absolute bottom-[28%] z-40 pointer-events-none"
          style={baseStyle}
          aria-hidden="true"
        >
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="absolute rounded-full border-2"
              style={{
                width: 46 + i * 26,
                height: 46 + i * 26,
                borderColor: colour,
                boxShadow: glow,
                opacity: 0.75 - i * 0.2,
                left: -i * 13,
                bottom: -i * 13,
              }}
            />
          ))}
        </span>
      );

    case 'spark':
      return (
        <span
          key={instanceKey}
          className="pk-burst absolute bottom-[34%] z-40 pointer-events-none"
          style={baseStyle}
          aria-hidden="true"
        >
          {[
            { w: 74, h: 4, r: 18 },
            { w: 58, h: 4, r: -32 },
            { w: 66, h: 4, r: 62 },
            { w: 48, h: 4, r: -8 },
          ].map((bolt, i) => (
            <span
              key={i}
              className="absolute block rounded-full"
              style={{
                width: bolt.w,
                height: bolt.h,
                background: '#fff',
                boxShadow: glow,
                rotate: `${bolt.r}deg`,
                translate: `${i * 8}px ${i * -12}px`,
                opacity: 0.9,
              }}
            />
          ))}
        </span>
      );

    case 'rock':
      return (
        <span
          key={instanceKey}
          className="pk-burst absolute bottom-[30%] z-40 pointer-events-none"
          style={baseStyle}
          aria-hidden="true"
        >
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="absolute block"
              style={{
                width: 18 + i * 10,
                height: 14 + i * 8,
                background: `linear-gradient(160deg, ${colour}, ${POKE_TYPE_META[type].dark})`,
                boxShadow: glow,
                clipPath: 'polygon(20% 0%, 80% 10%, 100% 60%, 60% 100%, 10% 85%)',
                left: i * 22,
                bottom: i * 14,
                rotate: `${i * 24}deg`,
              }}
            />
          ))}
        </span>
      );

    case 'shadow':
      return (
        <span
          key={instanceKey}
          className="pk-burst absolute bottom-[28%] z-40 pointer-events-none"
          style={baseStyle}
          aria-hidden="true"
        >
          <span
            className="block w-24 h-24 rounded-full"
            style={{
              background: `radial-gradient(circle, ${colour} 0%, #000 72%)`,
              boxShadow: `0 0 40px ${colour}aa`,
              filter: 'blur(1px)',
            }}
          />
        </span>
      );

    case 'aura':
      return (
        <span
          key={instanceKey}
          className="pk-burst absolute bottom-[30%] z-40 pointer-events-none"
          style={baseStyle}
          aria-hidden="true"
        >
          <span
            className="block w-28 h-28 rounded-full border-[3px]"
            style={{
              borderColor: colour,
              boxShadow: glow,
              background: `radial-gradient(circle, ${colour}33, transparent 70%)`,
            }}
          />
        </span>
      );

    case 'dance':
      return (
        <span
          key={instanceKey}
          className="pk-burst absolute bottom-[34%] z-40 pointer-events-none"
          style={baseStyle}
          aria-hidden="true"
        >
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="absolute block w-2 h-2 rounded-full"
              style={{
                background: colour,
                boxShadow: glow,
                left: i * 18,
                bottom: i % 2 === 0 ? 0 : 20,
                opacity: 0.85,
              }}
            />
          ))}
        </span>
      );

    case 'burst':
    default:
      return (
        <span
          key={instanceKey}
          className="pk-burst absolute bottom-[32%] z-40 pointer-events-none"
          style={baseStyle}
          aria-hidden="true"
        >
          <span
            className="block w-28 h-28 rounded-full"
            style={{
              background: `radial-gradient(circle, #fff 0%, ${colour} 45%, transparent 72%)`,
              boxShadow: glow,
            }}
          />
        </span>
      );
  }
}

/** Floating damage number / effectiveness hint. */
export function DamageFloat({
  text,
  tone,
  side,
  instanceKey,
}: {
  text: string;
  tone: 'damage' | 'super' | 'weak' | 'heal' | 'immune';
  side: 'player' | 'foe';
  instanceKey: number;
}) {
  const color =
    tone === 'super'
      ? '#FFD84A'
      : tone === 'weak'
        ? '#9aa3ad'
        : tone === 'heal'
          ? '#7ad46f'
          : tone === 'immune'
            ? '#8b93a1'
            : '#fff';

  return (
    <span
      key={instanceKey}
      className="pk-damage-float absolute bottom-[52%] z-50 pointer-events-none font-display font-black tabular-nums drop-shadow-[0_3px_6px_rgba(0,0,0,0.95)]"
      style={{
        color,
        [side === 'player' ? 'left' : 'right']: '22%',
        fontSize: tone === 'super' ? '1.5rem' : '1.25rem',
        textShadow: '0 2px 0 rgba(0,0,0,0.85)',
      }}
      aria-hidden="true"
    >
      {text}
    </span>
  );
}
