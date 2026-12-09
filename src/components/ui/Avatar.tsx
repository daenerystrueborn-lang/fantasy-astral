import React, { useState } from 'react';

export function Avatar({
  src,
  name,
  size = 40,
  className = '',
}: {
  src?: string | null;
  name: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const initial = (name.trim()[0] || '?').toUpperCase();
  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden rounded-full bg-[var(--surface-2)] text-[var(--gold-ink)] font-bold shrink-0 ring-1 ring-white/[0.07] ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.4) }}
    >
      {src && !failed ? (
        <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(true)} className="w-full h-full object-cover" />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </span>
  );
}
