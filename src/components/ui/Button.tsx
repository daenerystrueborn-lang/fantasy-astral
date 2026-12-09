import React from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-[var(--gold2)] text-[var(--gold-text)] hover:brightness-110',
  secondary: 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--border-soft)] hover:bg-[var(--card-hover)]',
  ghost: 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)]',
  danger: 'bg-[var(--bad)]/15 text-[var(--bad)] border border-[var(--bad)]/40 hover:bg-[var(--bad)]/25',
};
const SIZES: Record<Size, string> = {
  sm: 'px-[var(--sp-3)] py-[var(--sp-1)] text-[length:var(--fs-xs)]',
  md: 'px-[var(--sp-4)] py-[var(--sp-2)] text-[length:var(--fs-sm)]',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading = false, disabled, className = '', children, type = 'button', ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-[var(--sp-2)] rounded-[var(--r-xl)] font-semibold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
});
