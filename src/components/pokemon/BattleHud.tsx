import React from 'react';
import { hpPercent, type BattleMon } from '../../engine/pokemon/battleMath';
import { POKE_TYPE_META, type PokeType } from '../../engine/pokemon/types';

const STATUS_STYLE: Record<Exclude<BattleMon['status'], 'none'>, { label: string; className: string }> = {
  burn: { label: 'BRN', className: 'bg-[#EE8130] text-[#2a1200]' },
  poison: { label: 'PSN', className: 'bg-[#A33EA1] text-white' },
  toxic: { label: 'TOX', className: 'bg-[#7B2C79] text-white' },
  paralysis: { label: 'PAR', className: 'bg-[#F7D02C] text-[#2b2200]' },
  sleep: { label: 'SLP', className: 'bg-[#6B7A8F] text-white' },
  freeze: { label: 'FRZ', className: 'bg-[#96D9D6] text-[#062b2a]' },
};

export function TypeChip({ type, className = '' }: { type: PokeType; className?: string }) {
  const meta = POKE_TYPE_META[type];
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-[2px] rounded-[4px] text-[9px] font-black uppercase tracking-[0.06em] leading-none ${className}`}
      style={{ background: meta.dark, color: '#fff', boxShadow: `inset 0 0 0 1px ${meta.color}55` }}
    >
      <span aria-hidden="true" style={{ color: meta.color }}>
        {meta.symbol}
      </span>
      {meta.label}
    </span>
  );
}

/** HP bar colour that respects the colourblind overrides from index.css. */
function hpBarColour(percent: number): string {
  if (percent <= 20) return 'var(--cb-hp-bad, #e03028)';
  if (percent <= 50) return 'var(--cb-hp-warn, #f0b429)';
  return 'var(--cb-hp-good, #40c860)';
}

/**
 * The classic battle status plate: a light box with the name, level, status
 * condition and an HP bar — foe plate top-left, your plate bottom-right, just
 * like the handheld games. Your own mon additionally shows exact HP numbers.
 */
export function BattlePlate({
  mon,
  side,
  trailing,
}: {
  mon: BattleMon;
  side: 'player' | 'foe';
  trailing?: React.ReactNode;
}) {
  const percent = hpPercent(mon);

  return (
    <div className="pk-plate w-[min(52vw,252px)] px-2.5 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="pk-plate-name text-[12px] font-black truncate">
            {mon.nickname || mon.name}
          </span>
          {mon.status !== 'none' && (
            <span
              className={`shrink-0 px-1 py-[1px] rounded-[3px] text-[8px] font-black leading-none ${
                STATUS_STYLE[mon.status].className
              }`}
            >
              {STATUS_STYLE[mon.status].label}
            </span>
          )}
        </div>
        <span className="pk-plate-lv text-[10px] font-black tabular-nums shrink-0">
          Lv{mon.level}
        </span>
      </div>

      <div className="mt-1 flex items-center gap-1.5">
        <span className="pk-hp-tag text-[9px] font-black leading-none">HP</span>
        <div className="pk-hp-track relative h-[7px] flex-1 overflow-hidden">
          <div
            className={`pk-hp-fill pk-hp-drain absolute inset-y-0 left-0 ${percent <= 20 ? 'pk-hp-low' : ''}`}
            style={{ width: `${percent}%`, background: hpBarColour(percent) }}
          />
        </div>
        {side === 'player' && (
          <span className="pk-plate-hpnums text-[10px] font-black tabular-nums shrink-0">
            {mon.hp}/{mon.maxHp}
          </span>
        )}
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-1">
        {mon.types.map((t) => (
          <TypeChip key={t} type={t} />
        ))}
      </div>

      {trailing}
    </div>
  );
}

/**
 * Party ball row — one little ball per team member, tinted by remaining HP
 * and greyed out once fainted, matching the games' party indicators.
 */
export function PartyOrbs({
  members,
  className = '',
}: {
  members: Array<{ uid: string; name: string; hpPercent: number; active?: boolean }>;
  className?: string;
}) {
  if (members.length === 0) return null;
  return (
    <div className={`flex items-center gap-1 ${className}`} aria-label="Party">
      {members.map((m) => (
        <span
          key={m.uid}
          title={`${m.name} · ${Math.round(m.hpPercent)}%`}
          className={`pk-party-ball ${m.active ? 'pk-party-ball-active' : ''} ${
            m.hpPercent <= 0 ? 'pk-party-ball-fainted' : ''
          }`}
          style={
            m.hpPercent > 0
              ? ({
                  ['--ball-hp' as string]:
                    m.hpPercent <= 20 ? '#e03028' : m.hpPercent <= 50 ? '#f0b429' : '#40c860',
                } as React.CSSProperties)
              : undefined
          }
        />
      ))}
    </div>
  );
}
