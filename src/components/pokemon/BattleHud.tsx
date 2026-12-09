import React from 'react';
import { hpPercent, hpTone, type BattleMon } from '../../engine/pokemon/battleMath';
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

/**
 * The classic battle plate: name, level, status, HP bar and (for your own mon)
 * the exact HP numbers. Placed on the side of the field that owns the mon.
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
    <div
      className={`w-[min(46vw,258px)] rounded-xl border border-[color-mix(in_srgb,var(--gold2)_38%,transparent)] bg-[var(--panel)]/92 backdrop-blur-md px-2.5 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.65)] ${
        side === 'player' ? 'rounded-tl-md' : 'rounded-tr-md'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-extrabold text-[var(--ink)] truncate">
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
        <span className="text-[10px] font-bold text-[var(--muted)] tabular-nums shrink-0">
          Lv{mon.level}
        </span>
      </div>

      <div className="mt-1.5 flex items-center gap-1">
        <span className="text-[8px] font-black text-[#F7D02C] leading-none">HP</span>
        <div className="relative h-[6px] flex-1 rounded-full bg-black/70 overflow-hidden ring-1 ring-white/10">
          <div
            className={`pk-hp-drain absolute inset-y-0 left-0 rounded-full ${
              percent <= 20 ? 'pk-hp-low' : ''
            }`}
            style={{
              width: `${percent}%`,
              background:
                hpTone(percent) === 'good'
                  ? 'linear-gradient(90deg,#3fa14a,#7ad46f)'
                  : hpTone(percent) === 'warn'
                    ? 'linear-gradient(90deg,#c9962a,#f4d06a)'
                    : 'linear-gradient(90deg,#a3241f,#ef5a4e)',
            }}
          />
        </div>
      </div>

      {side === 'player' && (
        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {mon.types.map((t) => (
              <TypeChip key={t} type={t} />
            ))}
          </div>
          <span className="text-[10px] font-bold tabular-nums text-[var(--muted)] shrink-0">
            {mon.hp}/{mon.maxHp}
          </span>
        </div>
      )}

      {side === 'foe' && (
        <div className="mt-1 flex flex-wrap gap-1">
          {mon.types.map((t) => (
            <TypeChip key={t} type={t} />
          ))}
        </div>
      )}

      {trailing}
    </div>
  );
}

/** Small orb row showing remaining party members. */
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
          className={`w-2.5 h-2.5 rounded-full ring-1 transition-colors ${
            m.active
              ? 'ring-[var(--gold1)]'
              : m.hpPercent <= 0
                ? 'bg-black/70 ring-white/10'
                : 'ring-white/25'
          }`}
          style={
            m.hpPercent > 0
              ? {
                  background:
                    m.hpPercent <= 20
                      ? '#ef5a4e'
                      : m.hpPercent <= 50
                        ? '#f4d06a'
                        : '#7ad46f',
                }
              : undefined
          }
        />
      ))}
    </div>
  );
}
