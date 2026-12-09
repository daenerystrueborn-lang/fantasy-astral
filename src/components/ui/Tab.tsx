import React from 'react';

export interface TabItem<T extends string = string> {
  id: T;
  label: React.ReactNode;
}

type Variant = 'plain' | 'segmented';
type Tone = 'default' | 'overBanner';

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
  variant = 'plain',
  tone = 'default',
  className = '',
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  /** "segmented" is the pill group used in page headers (gold fill on the active tab). */
  variant?: Variant;
  /** "overBanner" keeps contrast when the tabs sit on top of a profile banner. */
  tone?: Tone;
  className?: string;
}) {
  const segmented = variant === 'segmented';
  const containerClass = segmented
    ? `inline-flex p-[var(--sp-1)] rounded-[var(--r-xl)] gap-[var(--sp-1)] shrink-0 ${
        tone === 'overBanner'
          ? 'bg-black/60 backdrop-blur-md border border-white/12'
          : 'bg-[var(--surface)]/90 backdrop-blur-md border border-[var(--border-soft)]'
      }`
    : 'flex gap-[var(--sp-1)] overflow-x-auto';
  return (
    <div role="tablist" aria-label={label} className={`${containerClass} ${className}`}>
      {items.map((item) => {
        const selected = item.id === value;
        const tabClass = segmented
          ? `px-[var(--sp-4)] py-[var(--sp-2)] rounded-[var(--r-lg)] text-[length:var(--fs-xs)] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              selected
                ? 'gold-fill'
                : tone === 'overBanner'
                  ? 'text-white/80 hover:text-white'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`
          : `px-[var(--sp-3)] py-[var(--sp-2)] rounded-[var(--r-lg)] text-[length:var(--fs-sm)] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              selected ? 'bg-[var(--surface-2)] text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`;
        return (
          <button key={item.id} type="button" role="tab" aria-selected={selected} onClick={() => onChange(item.id)} className={tabClass}>
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
