import React from 'react';

export function Chip({
  active = false,
  className = '',
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`inline-flex items-center gap-[var(--sp-1)] px-[var(--sp-3)] py-[var(--sp-1)] rounded-full border text-[length:var(--fs-xs)] font-semibold cursor-pointer transition-colors ${
        active
          ? 'bg-[var(--accent-soft)] border-[var(--gold2)] text-[var(--ink)]'
          : 'bg-[var(--surface)] border-[var(--border-soft)] text-[var(--muted)] hover:text-[var(--ink)]'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
