import React from 'react';

export function Card({
  interactive = false,
  className = '',
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={`atsu-hairline rounded-[var(--r-xl)] border border-[var(--border-soft)] bg-[var(--card)] p-[var(--sp-4)] ${
        interactive ? 'hover:bg-[var(--card-hover)] cursor-pointer transition-colors' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
