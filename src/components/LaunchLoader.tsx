import React from 'react';

interface LaunchLoaderProps {
  fadingOut: boolean;
  progress?: number;
  statusLabel?: string;
}

export function LaunchLoader({
  fadingOut,
  progress = 12,
  statusLabel = 'Loading realm…',
}: LaunchLoaderProps) {
  const safeProgress = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Astral Fantasy"
      className={`fixed inset-0 z-[120] bg-[var(--bg)] app-ambient-canvas flex flex-col items-center justify-center px-6 transition-opacity duration-[220ms] ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle engraved golden aura behind the blinking cat */}
      <div
        className="pointer-events-none absolute w-80 h-80 rounded-full"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--gold2) 20%, transparent) 0%, transparent 62%)',
        }}
        aria-hidden="true"
      />

      <div className="relative flex flex-col items-center gap-4 select-none w-full max-w-[240px]">
        {/* Hand-crafted Blinking SVG Cat */}
        <svg
          viewBox="0 0 120 112"
          className="w-24 h-24 cat-float-svg overflow-visible"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="catGoldGrad" x1="20" y1="12" x2="100" y2="104" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--gold1)" />
              <stop offset="55%" stopColor="var(--gold2)" />
              <stop offset="100%" stopColor="var(--gold3)" />
            </linearGradient>
          </defs>

          {/* Left & Right Ears */}
          <path
            d="M27 48 L22 18 C21.5 14.5 25.5 12.5 28.5 14.8 L48 31 Z"
            fill="var(--panel2)"
            stroke="url(#catGoldGrad)"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M93 48 L98 18 C98.5 14.5 94.5 12.5 91.5 14.8 L72 31 Z"
            fill="var(--panel2)"
            stroke="url(#catGoldGrad)"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />

          {/* Inner Ears */}
          <path d="M30 42 L27.5 23.5 L42.5 34 Z" fill="var(--gold2)" fillOpacity="0.28" />
          <path d="M90 42 L92.5 23.5 L77.5 34 Z" fill="var(--gold2)" fillOpacity="0.28" />

          {/* Cat Head */}
          <path
            d="M23 58 C23 37 39 27 60 27 C81 27 97 37 97 58 C97 80 82 94 60 94 C38 94 23 80 23 58 Z"
            fill="var(--panel2)"
            stroke="url(#catGoldGrad)"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />

          {/* Subtle Forehead Crescent Mark */}
          <path
            d="M60 35.5 C57.2 35.5 55 37.8 55 40.6 C55 43.4 57.2 45.6 60 45.6 C58.4 44.6 57.8 42.8 57.8 40.6 C57.8 38.4 58.4 36.6 60 35.5 Z"
            fill="url(#catGoldGrad)"
            opacity="0.85"
          />

          {/* Blinking Eyes Group */}
          <g className="cat-eye-blink" style={{ transformOrigin: '43px 59px' }}>
            <ellipse cx="43" cy="59" rx="5.2" ry="6.2" fill="url(#catGoldGrad)" />
            <ellipse cx="43.8" cy="59" rx="2.1" ry="4.5" fill="var(--panel2)" />
            <circle cx="41.4" cy="56.4" r="1.4" fill="#ffffff" opacity="0.92" />
          </g>

          <g className="cat-eye-blink" style={{ transformOrigin: '77px 59px' }}>
            <ellipse cx="77" cy="59" rx="5.2" ry="6.2" fill="url(#catGoldGrad)" />
            <ellipse cx="76.2" cy="59" rx="2.1" ry="4.5" fill="var(--panel2)" />
            <circle cx="74.6" cy="56.4" r="1.4" fill="#ffffff" opacity="0.92" />
          </g>

          {/* Soft Cheek Blush */}
          <ellipse cx="34" cy="67.5" rx="4.2" ry="2.2" fill="var(--gold2)" opacity="0.22" />
          <ellipse cx="86" cy="67.5" rx="4.2" ry="2.2" fill="var(--gold2)" opacity="0.22" />

          {/* Nose & Cute Cat Mouth */}
          <path d="M57 65.5 L63 65.5 L60 69 Z" fill="url(#catGoldGrad)" />
          <path
            d="M52.5 72 C55 75 58.5 74.2 60 71 C61.5 74.2 65 75 67.5 72"
            stroke="url(#catGoldGrad)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Whiskers */}
          <g stroke="var(--gold2)" strokeOpacity="0.55" strokeWidth="1.8" strokeLinecap="round">
            <path d="M13 58 L26 60" />
            <path d="M12 65 L25 65.5" />
            <path d="M107 58 L94 60" />
            <path d="M108 65 L95 65.5" />
          </g>
        </svg>

        <span className="font-display text-sm font-black tracking-[0.16em] text-[var(--gold-ink)] opacity-95 uppercase">
          Astral Fantasy
        </span>

        {/* Startup preload progress bar */}
        <div className="w-full pt-1 space-y-2">
          <div
            role="progressbar"
            aria-label="Startup loading progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={safeProgress}
            className="w-full h-1.5 rounded-full bg-white/[0.06] border border-[color-mix(in_srgb,var(--gold2)_32%,transparent)] overflow-hidden shadow-[inset_0_1px_2px_rgba(0,0,0,0.8)]"
          >
            <div
              className="h-full rounded-full transition-[width] duration-200 ease-out"
              style={{
                width: `${safeProgress}%`,
                background:
                  'linear-gradient(90deg, var(--gold3), var(--gold2) 55%, var(--gold1))',
                boxShadow:
                  '0 0 12px color-mix(in srgb, var(--gold2) 55%, transparent)',
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[length:var(--fs-2xs)] font-medium text-[var(--muted)] tracking-[0.03em] px-[var(--sp-0)]">
            <span className="truncate">{statusLabel}</span>
            <span className="tabular-nums text-[var(--gold-ink)]/90 font-semibold shrink-0 ml-2">
              {safeProgress}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
