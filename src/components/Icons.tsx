import React from 'react';
import type { ElementType, MonsterEntry, ShopEntry } from '../data/botData';

const PATHS: Record<string, string> = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  ball: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0zM3 12h5.5M15.5 12H21M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  castle: 'M4 21V5h3v3h2V5h2v3h2V5h3v16zM10 21v-4a2 2 0 0 1 4 0v4',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0',
  sliders: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6',
  star: 'M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 2.8 1.1-6.1L3.2 9.4l6.1-.8z',
  coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  flame: 'M12 22c4 0 7-3 7-7 0-5-4-6-4-11-4 2-5 5-5 7-2-1-2-3-2-3-2 2-3 4-3 7 0 4 3 7 7 7z',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  leaf: 'M5 19C5 10 10 5 20 4c0 10-5 15-14 15zM5 19l8-8',
  gem: 'M6 4h12l4 6-10 11L2 10zM2 10h20M9 4l-2 6 5 11 5-11-2-6',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  swords: 'M4 4l9 9M4 4h4M4 4v4M20 4l-9 9M20 4h-4M20 4v4M9 15l-3 3M15 15l3 3M5 19l2-2M19 19l-2-2',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4',
  sparkle: 'M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z',
  plus: 'M12 5v14M5 12h14',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
  bell: 'M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21a2 2 0 0 0 4 0',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
  moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z',
  diamond: 'M12 2l8 10-8 10L4 12z',
  heart: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z',
  flower: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 9c-2-1-2-5 0-6 2 1 2 5 0 6zM12 15c-2 1-2 5 0 6 2-1 2-5 0-6zM9 12c-1-2-5-2-6 0 1 2 5 2 6 0zM15 12c1 2 5 2 6 0-1-2-5-2-6 0z',
  hammer: 'M13 5l6 6-2 2-6-6zM12 8l-8 8 4 4 8-8',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  chev: 'M9 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  cart: 'M3 4h3l2 11h10l2-8H7M9 20h.01M17 20h.01',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  send: 'M3 11l18-8-8 18-2-8z',
  close: 'M6 6l12 12M18 6L6 18',
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
  image: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM3 16l5-5 4 4 3-3 6 5M8.5 9.5a1 1 0 1 0 0 .01',
  flask: 'M9 3h6M10 3v5l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3',
  wrench: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.7-3.7a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.7 3.7z',
  back: 'M15 18l-6-6 6-6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.2-4.2',
};

const FILLED = new Set(['star', 'bolt', 'sparkle', 'crown', 'send', 'heart', 'moon', 'diamond']);

export type GoldIconName = keyof typeof PATHS;

export function GoldIcon({
  name,
  className = 'w-5 h-5',
}: {
  name: GoldIconName;
  className?: string;
}) {
  const path = PATHS[name] ?? PATHS.sparkle;
  return (
    <svg
      viewBox="0 0 24 24"
      fill={FILLED.has(String(name)) ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d={path} />
    </svg>
  );
}

export function AstralBrandMark({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <img
      src="/assets/aistudio/half-sun-painted_3c7aa53a.png"
      alt="Astral Fantasy logo"
      decoding="async"
      className={`${className} shrink-0 select-none object-contain`}
    />
  );
}

export function CelestialCardArt({ variant = 0 }: { variant?: number }) {
  const uid = `ca_${variant}`;
  const star = 'M0-7L1.8-1.8 7 0 1.8 1.8 0 7-1.8 1.8-7 0-1.8-1.8z';
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none opacity-35 sm:opacity-85"
      viewBox="0 0 340 200"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
      style={{
        WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.12) 52%, #000 80%)',
        maskImage: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.12) 52%, #000 80%)',
      }}
    >
      <defs>
        <radialGradient id={uid} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="var(--gold1)" />
          <stop offset="0.5" stopColor="var(--gold2)" />
          <stop offset="1" stopColor="var(--gold3)" />
        </radialGradient>
        <radialGradient id={`h_${uid}`}>
          <stop offset="0" stopColor="var(--gold1)" stopOpacity="0.32" />
          <stop offset="1" stopColor="var(--gold1)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="272" cy="96" r="115" fill={`url(#h_${uid})`} />
      <g transform="translate(210 38) scale(0.75)" fill="var(--gold1)">
        <path d={star} />
      </g>
      <g transform="translate(202 152) scale(0.55)" fill="var(--gold1)">
        <path d={star} />
      </g>
      <polyline
        points="168,148 214,116 254,132 296,86"
        fill="none"
        stroke="var(--gold1)"
        strokeOpacity="0.24"
      />
      <ellipse
        cx="272"
        cy="98"
        rx="78"
        ry="18"
        transform="rotate(-18 272 98)"
        fill="none"
        stroke="var(--gold1)"
        strokeOpacity="0.48"
        strokeWidth="2.5"
      />
      <circle cx="272" cy="98" r="38" fill={`url(#${uid})`} />
    </svg>
  );
}

const REGRESSOR_BACKDROP_SLIDES: ReadonlyArray<{ src: string; pos: string }> = [
  { src: '/assets/aistudio/_____on_Twitter_67e83173.jpeg', pos: 'object-[50%_26%]' },
  { src: '/assets/aistudio/1077415910894143311_aa7a9504.jpeg', pos: 'object-[50%_20%]' },
  { src: '/assets/aistudio/976014550472585124_e00877e2.jpeg', pos: 'object-[50%_22%]' },
  { src: '/assets/aistudio/698902435960109261_77c4bc00.jpeg', pos: 'object-[50%_28%]' },
  { src: '/assets/aistudio/1055742337632270405_098b26ac.jpeg', pos: 'object-[50%_20%]' },
];

export function RegressorBackdropSlider({
  align = 'right',
}: {
  align?: 'right' | 'center';
}) {
  const [activeIdx, setActiveIdx] = React.useState(0);

  React.useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      (document.documentElement.classList.contains('rm') ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % REGRESSOR_BACKDROP_SLIDES.length);
    }, 4800);
    return () => window.clearInterval(timer);
  }, []);

  const maskGradient =
    align === 'right'
      ? 'radial-gradient(ellipse 95% 100% at 66% 40%, rgba(0,0,0,1) 34%, rgba(0,0,0,0.72) 70%, transparent 100%)'
      : 'radial-gradient(ellipse 98% 95% at 62% 38%, rgba(0,0,0,1) 32%, rgba(0,0,0,0.72) 70%, transparent 99%)';

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden select-none"
      aria-hidden="true"
    >
      <div
        className="absolute inset-0"
        style={{
          WebkitMaskImage: maskGradient,
          maskImage: maskGradient,
        }}
      >
        {REGRESSOR_BACKDROP_SLIDES.map((slide, idx) => {
          const isActive = idx === activeIdx;
          return (
            <img
              key={slide.src}
              src={slide.src}
              alt=""
              loading="eager"
              decoding="async"
              className={`absolute inset-0 w-full h-full object-cover ${slide.pos} brightness-[0.94] sm:brightness-[0.98] contrast-[1.06] saturate-[0.96] transition-opacity duration-1000 ease-in-out ${
                isActive ? 'opacity-90 sm:opacity-95' : 'opacity-0'
              }`}
            />
          );
        })}
      </div>

      {/* Subtle atmospheric text legibility scrim + bottom fade into page canvas */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(10, 9, 8, 0.72) 0%, rgba(10, 9, 8, 0.36) 36%, rgba(10, 9, 8, 0.06) 68%, rgba(10, 9, 8, 0.28) 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(10, 9, 8, 0.24) 0%, transparent 24%, rgba(10, 9, 8, 0.22) 64%, var(--bg) 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 75% at 74% 32%, color-mix(in srgb, var(--gold2) 18%, transparent), transparent 72%)',
        }}
      />
    </div>
  );
}

export function ShopHeroBackdrop({ subtle = false }: { subtle?: boolean }) {
  const frameMask =
    'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.34) 14%, rgba(0,0,0,0.92) 38%, rgba(0,0,0,1) 68%, rgba(0,0,0,0.95) 95%, transparent 100%)';

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Right-anchored character slice: excludes baked left typography (x < 56%) */}
      <div
        className="absolute inset-y-0 right-0 w-[285px] sm:w-[420px] lg:w-[520px] overflow-hidden"
        style={{
          WebkitMaskImage: frameMask,
          maskImage: frameMask,
        }}
      >
        <img
          src="/assets/aistudio/WhatsApp_Image_2026-12-01_at_09.10.25_880debab.jpeg"
          alt=""
          loading="eager"
          decoding="async"
          className={`absolute right-0 top-0 h-full w-[225%] max-w-none object-cover object-[100%_14%] contrast-[1.06] ${
            subtle ? 'opacity-65 brightness-[0.88]' : 'opacity-95 brightness-[0.98]'
          }`}
        />
      </div>

      {/* Leftward text legibility dissolve without darkening the right showcase */}
      <div
        className="absolute inset-0"
        style={{
          background: subtle
            ? 'linear-gradient(90deg, var(--bg) 0%, color-mix(in srgb, var(--bg) 88%, transparent) 46%, color-mix(in srgb, var(--bg) 32%, transparent) 78%, color-mix(in srgb, var(--bg) 52%, transparent) 100%)'
            : 'linear-gradient(90deg, var(--bg) 0%, color-mix(in srgb, var(--bg) 86%, transparent) 28%, color-mix(in srgb, var(--bg) 34%, transparent) 52%, transparent 74%, color-mix(in srgb, var(--bg) 18%, transparent) 100%)',
        }}
      />

      {/* Top/Bottom seamless canvas merge into --bg */}
      <div
        className="absolute inset-0"
        style={{
          background: subtle
            ? 'linear-gradient(180deg, var(--bg) 0%, transparent 24%, transparent 74%, var(--bg) 100%)'
            : 'linear-gradient(180deg, rgba(10, 9, 8, 0.14) 0%, transparent 20%, transparent 72%, var(--bg) 100%)',
        }}
      />

      {/* Active profile theme accent halo */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 52% 82% at 84% 38%, color-mix(in srgb, var(--gold2) 18%, transparent), transparent 72%)',
        }}
      />
    </div>
  );
}

export const ELEMENT_META: Record<
  ElementType,
  { label: string; color: string; dark: string; icon: GoldIconName }
> = {
  fire: { label: 'Fire', color: '#FF8A3D', dark: '#B83A12', icon: 'flame' },
  water: { label: 'Water', color: '#4FB3FF', dark: '#1B5FB5', icon: 'drop' },
  grass: { label: 'Grass', color: '#6CCB7A', dark: '#2B7A3E', icon: 'leaf' },
  elec: { label: 'Elec', color: '#FFD84A', dark: '#9A6E00', icon: 'bolt' },
};

export function MonsterArt({
  monster,
  className = 'w-24 h-24',
}: {
  monster: MonsterEntry;
  className?: string;
}) {
  const c = ELEMENT_META[monster.element];
  const gradId = `mon_${monster.dexId}_${monster.element}`;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor={c.color} />
          <stop offset="1" stopColor={c.dark} />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="60" rx="31" ry="28" fill={`url(#${gradId})`} />
      <ellipse cx="50" cy="68" rx="18" ry="13" fill="#fff" opacity="0.22" />
      <circle cx="40" cy="54" r="5" fill="#17110A" />
      <circle cx="60" cy="54" r="5" fill="#17110A" />
      <circle cx="41.5" cy="52.5" r="1.6" fill="#fff" />
      <circle cx="61.5" cy="52.5" r="1.6" fill="#fff" />
      <path d="M44 66q6 5 12 0" fill="none" stroke="#17110A" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function PokemonArtwork({
  dexId,
  name,
  monster,
  className = 'w-24 h-24',
  eager = false,
}: {
  dexId?: number;
  name?: string;
  monster?: MonsterEntry;
  className?: string;
  eager?: boolean;
}) {
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const resolvedDex = dexId ?? monster?.dexId ?? 25;
  const resolvedName = name ?? monster?.name ?? `Pokemon #${resolvedDex}`;
  const src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${resolvedDex}.png`;

  React.useLayoutEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    setLoaded(Boolean(el && el.complete && el.naturalWidth > 0));
  }, [resolvedDex]);

  if (failed && monster) {
    return <MonsterArt monster={monster} className={className} />;
  }

  return (
    <img
      ref={imgRef}
      src={src}
      alt={resolvedName}
      referrerPolicy="no-referrer"
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onLoad={(e) => {
        if (e.currentTarget.naturalWidth > 0) setLoaded(true);
        else setFailed(true);
      }}
      onError={() => setFailed(true)}
      className={`object-contain select-none transition-opacity duration-200 ${
        loaded ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    />
  );
}

export function GoldSwirlCrest({
  variant = 'gold',
  className = '',
}: {
  variant?: 'gold' | 'violet' | 'ember' | 'silver';
  className?: string;
}) {
  const uid = React.useId().replace(/:/g, '');
  const strokeA =
    variant === 'violet'
      ? '#B084FF'
      : variant === 'ember'
        ? '#FF8A3D'
        : variant === 'silver'
          ? '#E5E8F0'
          : 'var(--gold1)';
  const strokeB =
    variant === 'violet'
      ? '#5B2BD6'
      : variant === 'ember'
        ? '#C1121F'
        : variant === 'silver'
          ? '#6F6A5F'
          : 'var(--gold3)';

  return (
    <svg
      className={`pointer-events-none select-none ${className}`}
      viewBox="0 0 360 240"
      fill="none"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`gsw_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={strokeA} />
          <stop offset="1" stopColor={strokeB} stopOpacity="0.08" />
        </linearGradient>
      </defs>
      <path
        d="M170-20C275 38 115 95 220 155S295 225 260 275"
        stroke={`url(#gsw_${uid})`}
        strokeWidth="30"
        opacity="0.34"
      />
      <path
        d="M235-25C335 30 190 95 295 155"
        stroke={`url(#gsw_${uid})`}
        strokeWidth="16"
        opacity="0.24"
      />
      <path
        d="M95 18l88 82-88 82"
        stroke={`url(#gsw_${uid})`}
        strokeWidth="18"
        opacity="0.14"
      />
      <g fill={strokeA} opacity="0.65">
        <circle cx="52" cy="42" r="1.8" />
        <circle cx="122" cy="24" r="1.2" fill="#fff" />
        <circle cx="192" cy="64" r="1.5" />
        <circle cx="288" cy="186" r="1.8" />
        <path d="M168 32l2.4 6.6 6.6 2.4-6.6 2.4-2.4 6.6-2.4-6.6-6.6-2.4 6.6-2.4z" />
        <path d="M78 164l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z" opacity="0.7" />
      </g>
    </svg>
  );
}

function getTypeFallbackIcon(typeOrShelf: string): GoldIconName {
  const k = typeOrShelf.toLowerCase();
  if (k.includes('weapon')) return 'swords';
  if (k.includes('armor') || k.includes('shield')) return 'shield';
  if (k.includes('potion') || k.includes('consumable')) return 'flask';
  if (k.includes('tool')) return 'wrench';
  if (k.includes('relic')) return 'gem';
  return 'sparkle';
}

export function ShopItemArtwork({
  item,
  className = 'w-16 h-16',
  bare = false,
  eager = false,
}: {
  item: Pick<ShopEntry, 'id' | 'name' | 'type' | 'image' | 'colors'> & { shelfKey?: string };
  className?: string;
  bare?: boolean;
  eager?: boolean;
}) {
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const icon = getTypeFallbackIcon(item.type || item.shelfKey || '');

  React.useLayoutEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [item.image]);

  const showFallbackIcon = !item.image || failed || !loaded;

  if (bare) {
    return (
      <span className={`relative flex items-center justify-center shrink-0 select-none overflow-hidden rounded-full ${className}`}>
        <span
          className="absolute inset-0 rounded-full pointer-events-none blur-md opacity-60"
          style={{
            background: `radial-gradient(circle, ${item.colors[0]}80 0%, transparent 70%)`,
          }}
        />
        {showFallbackIcon && (
          <GoldIcon name={icon} className="relative w-1/2 h-1/2 text-[var(--gold1)] opacity-80" />
        )}
        {item.image && !failed && (
          <img
            ref={imgRef}
            src={item.image}
            alt={item.name}
            referrerPolicy="no-referrer"
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            onLoad={(e) => {
              if (e.currentTarget.naturalWidth > 0) setLoaded(true);
              else setFailed(true);
            }}
            onError={() => setFailed(true)}
            style={{
              WebkitMaskImage:
                'radial-gradient(circle at 50% 48%, #000 44%, rgba(0,0,0,0.68) 64%, transparent 88%)',
              maskImage:
                'radial-gradient(circle at 50% 48%, #000 44%, rgba(0,0,0,0.68) 64%, transparent 88%)',
            }}
            className={`relative w-full h-full object-contain scale-[1.14] drop-shadow-[0_10px_22px_rgba(0,0,0,0.85)] transition-opacity duration-200 ${
              loaded ? 'opacity-100' : 'opacity-0 absolute inset-0'
            }`}
          />
        )}
      </span>
    );
  }

  return (
    <span
      className={`relative rounded-2xl flex items-center justify-center border border-white/10 text-[var(--gold1)] overflow-hidden shrink-0 ${className}`}
      style={{
        background: `radial-gradient(circle at 35% 25%, ${item.colors[0]}55, ${item.colors[1]}ee 88%)`,
      }}
    >
      {showFallbackIcon && <GoldIcon name={icon} className="w-1/2 h-1/2 opacity-75" />}
      {!showFallbackIcon && !loaded && (
        <span
          className="absolute inset-2 rounded-xl animate-pulse opacity-35"
          style={{ background: `radial-gradient(circle, ${item.colors[0]}88, transparent 75%)` }}
        />
      )}
      {item.image && !failed && (
        <img
          ref={imgRef}
          src={item.image}
          alt={item.name}
          referrerPolicy="no-referrer"
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth > 0) setLoaded(true);
            else setFailed(true);
          }}
          onError={() => setFailed(true)}
          className={`w-full h-full object-contain p-1.5 transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0 absolute inset-0'
          }`}
        />
      )}
    </span>
  );
}

export function CharacterPortraitImg({
  src,
  alt,
  className = 'w-full h-full',
  eager = false,
}: {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  React.useLayoutEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    setLoaded(Boolean(el && el.complete && el.naturalWidth > 0));
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[var(--panel2)] text-[var(--gold-ink)] ${className}`}
      >
        <GoldIcon name="sparkle" className="w-8 h-8 opacity-75" />
        <span className="mt-2 text-xs font-bold tracking-wider uppercase opacity-75 px-3 text-center">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onLoad={(e) => {
        if (e.currentTarget.naturalWidth > 0) setLoaded(true);
        else setFailed(true);
      }}
      onError={() => setFailed(true)}
      className={`object-cover object-top select-none bg-[var(--panel2)] transition-opacity duration-200 ${
        loaded ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    />
  );
}

export function PlayerAvatarImg({
  src,
  name,
  className = 'w-full h-full',
  eager = false,
}: {
  src?: string | null;
  name: string;
  className?: string;
  eager?: boolean;
}) {
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  React.useLayoutEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    setLoaded(Boolean(el && el.complete && el.naturalWidth > 0));
  }, [src]);

  if (!src || failed) {
    return (
      <span className="select-none">{(name || 'A').trim().charAt(0).toUpperCase()}</span>
    );
  }

  return (
    <img
      ref={imgRef}
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onLoad={(e) => {
        if (e.currentTarget.naturalWidth > 0) setLoaded(true);
        else setFailed(true);
      }}
      onError={() => setFailed(true)}
      className={`object-cover select-none bg-[var(--panel2)] transition-opacity duration-150 ${
        loaded ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    />
  );
}

export function GuildBannerImg({
  src,
  fallbackSrc,
  alt,
  emoji,
  className = 'w-full h-full',
  eager = false,
}: {
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
  emoji?: string;
  className?: string;
  eager?: boolean;
}) {
  const candidates = React.useMemo(
    () => [src, fallbackSrc].filter((u): u is string => Boolean(u && u.trim())),
    [src, fallbackSrc]
  );
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const [idx, setIdx] = React.useState(0);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    setIdx(0);
  }, [src, fallbackSrc]);

  const activeSrc = candidates[idx];

  React.useLayoutEffect(() => {
    const el = imgRef.current;
    setLoaded(Boolean(activeSrc && el && el.complete && el.naturalWidth > 0));
  }, [activeSrc]);

  if (!activeSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[var(--panel)] text-[var(--gold1)] select-none ${className}`}
        style={{
          background:
            'radial-gradient(circle at 50% 35%, color-mix(in srgb, var(--gold2) 22%, transparent), var(--panel) 75%)',
        }}
      >
        {emoji ? (
          <span className="text-3xl leading-none">{emoji}</span>
        ) : (
          <GoldIcon name="castle" className="w-9 h-9 opacity-80" />
        )}
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onLoad={(e) => {
        if (e.currentTarget.naturalWidth > 0) setLoaded(true);
        else setIdx((prev) => prev + 1);
      }}
      onError={() => setIdx((prev) => prev + 1)}
      className={`object-cover select-none bg-[var(--panel)] transition-opacity duration-200 ${
        loaded ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    />
  );
}

export function GuildAvatarImg({
  pfpUrl,
  bannerUrl,
  emoji,
  name,
  className = 'w-full h-full',
  eager = false,
}: {
  pfpUrl?: string | null;
  bannerUrl?: string | null;
  emoji?: string;
  name: string;
  className?: string;
  eager?: boolean;
}) {
  const candidates = React.useMemo(
    () => [pfpUrl, bannerUrl].filter((u): u is string => Boolean(u && u.trim())),
    [pfpUrl, bannerUrl]
  );
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const [idx, setIdx] = React.useState(0);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    setIdx(0);
  }, [pfpUrl, bannerUrl]);

  const activeSrc = candidates[idx];

  React.useLayoutEffect(() => {
    const el = imgRef.current;
    setLoaded(Boolean(activeSrc && el && el.complete && el.naturalWidth > 0));
  }, [activeSrc]);

  if (!activeSrc) {
    return (
      <span className="select-none font-extrabold flex items-center justify-center w-full h-full text-sm">
        {emoji || (name || 'G').trim().charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      ref={imgRef}
      src={activeSrc}
      alt={name}
      referrerPolicy="no-referrer"
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onLoad={(e) => {
        if (e.currentTarget.naturalWidth > 0) setLoaded(true);
        else setIdx((prev) => prev + 1);
      }}
      onError={() => setIdx((prev) => prev + 1)}
      className={`object-cover select-none bg-[var(--panel2)] transition-opacity duration-150 ${
        loaded ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    />
  );
}
