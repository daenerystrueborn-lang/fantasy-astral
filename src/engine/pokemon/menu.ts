/**
 * Game-shell menu model.
 *
 * Defines the hub entries, the settings surface (text speed, battle animations,
 * volume, colourblind mode, text size) and the shared control map so the title
 * screen and the in-game menu behave identically: A confirms, B goes back,
 * X opens the menu, shoulders switch tabs.
 */

import type { GoldIconName } from '../../components/Icons';

export type MenuSectionId =
  | 'story'
  | 'pokedex'
  | 'party'
  | 'bag'
  | 'trainer'
  | 'map'
  | 'boxes'
  | 'save'
  | 'options'
  | 'online'
  | 'journal';

export interface MenuSection {
  id: MenuSectionId;
  label: string;
  /** Short blurb shown under the label when the row is highlighted. */
  hint: string;
  /** GoldIcon name used for the row glyph. */
  /** GoldIcon name used for the row glyph. */
  icon: GoldIconName;
  /** Keyboard shortcut, matching the consoles' muscle memory. */
  shortcut?: string;
  /** Where the row takes you when the app has a screen for it. */
  tab?: 'pokemon' | 'profile' | 'chat' | 'guilds' | 'ranks' | 'shop';
}

export const MENU_SECTIONS: MenuSection[] = [
  {
    id: 'story',
    label: 'Story',
    hint: 'The Sinnoh journey: rivals, gym badges and the League.',
    icon: 'swords',
    shortcut: 'Y',
  },
  {
    id: 'pokedex',
    label: 'Pokédex',
    hint: 'Seen and caught, with filters and habitat info.',
    icon: 'target',
    shortcut: 'D',
    tab: 'pokemon',
  },
  {
    id: 'party',
    label: 'Pokémon',
    hint: 'Your team: HP, level, status, moves and items.',
    icon: 'user',
    shortcut: 'P',
    tab: 'pokemon',
  },
  {
    id: 'bag',
    label: 'Bag',
    hint: 'Items, medicine, Poké Balls, TMs, berries, key items.',
    icon: 'bag',
    shortcut: 'B',
    tab: 'shop',
  },
  {
    id: 'trainer',
    label: 'Trainer Card',
    hint: 'Name, ID, badges, playtime and customisation.',
    icon: 'crown',
    shortcut: 'T',
    tab: 'profile',
  },
  {
    id: 'map',
    label: 'Map',
    hint: 'The Sinnoh overworld — towns, routes and gym badges.',
    icon: 'map',
    shortcut: 'M',
  },
  {
    id: 'boxes',
    label: 'Boxes',
    hint: 'PC storage: your journey party and caught Pokémon.',
    icon: 'pc',
    shortcut: 'X',
  },
  {
    id: 'save',
    label: 'Save',
    hint: 'Quick-save with confirmation. Autosave is on.',
    icon: 'save',
    shortcut: 'S',
  },
  {
    id: 'options',
    label: 'Options',
    hint: 'Text speed, animations, volume, accessibility.',
    icon: 'sliders',
    shortcut: 'O',
  },
  {
    id: 'online',
    label: 'Online',
    hint: 'Link trade, battles, ranked play and friends.',
    icon: 'chat',
    shortcut: 'L',
    tab: 'ranks',
  },
  {
    id: 'journal',
    label: 'Journal',
    hint: 'Story goals, cleared chapters and badges earned.',
    icon: 'book',
    shortcut: 'J',
  },
];

export function menuSectionById(id: MenuSectionId): MenuSection | undefined {
  return MENU_SECTIONS.find((s) => s.id === id);
}

/* ─────────────────────────── settings ─────────────────────────── */

export type TextSpeed = 'slow' | 'normal' | 'fast' | 'instant';
export type TextSize = 'sm' | 'md' | 'lg';
export type ColourblindMode = 'off' | 'protanopia' | 'deuteranopia' | 'tritanopia';

export interface GameSettings {
  textSpeed: TextSpeed;
  battleAnimations: boolean;
  /** Master volume, 0-100. */
  volume: number;
  soundEffects: boolean;
  music: boolean;
  textSize: TextSize;
  colourblind: ColourblindMode;
  /** Reduce flashing and shaking in battle. */
  reducedEffects: boolean;
  autosave: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  textSpeed: 'normal',
  battleAnimations: true,
  volume: 70,
  soundEffects: true,
  music: true,
  textSize: 'md',
  colourblind: 'off',
  reducedEffects: false,
  autosave: true,
};

/** Milliseconds per character, used by the text typewriter. */
export const TEXT_SPEED_MS: Record<TextSpeed, number> = {
  slow: 60,
  normal: 32,
  fast: 14,
  instant: 0,
};

export const TEXT_SIZE_CLASS: Record<TextSize, string> = {
  sm: 'text-[11px]',
  md: 'text-xs',
  lg: 'text-sm',
};

/** Class applied to the game shell when colourblind support is on. */
export const COLOURBLIND_CLASS: Record<ColourblindMode, string> = {
  off: '',
  protanopia: 'cb-protanopia',
  deuteranopia: 'cb-deuteranopia',
  tritanopia: 'cb-tritanopia',
};

function clampVolume(value: unknown, fallback: number): number {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Parse stored settings, filling anything missing from the defaults. */
export function parseGameSettings(raw: string | null): GameSettings {
  if (!raw) return { ...DEFAULT_GAME_SETTINGS };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_GAME_SETTINGS };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ...DEFAULT_GAME_SETTINGS };
  }
  const o = parsed as Record<string, unknown>;
  return {
    textSpeed: oneOf(o.textSpeed, ['slow', 'normal', 'fast', 'instant'] as const, 'normal'),
    battleAnimations: bool(o.battleAnimations, true),
    volume: clampVolume(o.volume, DEFAULT_GAME_SETTINGS.volume),
    soundEffects: bool(o.soundEffects, true),
    music: bool(o.music, true),
    textSize: oneOf(o.textSize, ['sm', 'md', 'lg'] as const, 'md'),
    colourblind: oneOf(
      o.colourblind,
      ['off', 'protanopia', 'deuteranopia', 'tritanopia'] as const,
      'off'
    ),
    reducedEffects: bool(o.reducedEffects, false),
    autosave: bool(o.autosave, true),
  };
}

export function serializeGameSettings(settings: GameSettings): string {
  return JSON.stringify(settings);
}

/* ─────────────────────────── controls ─────────────────────────── */

/**
 * Logical gamepad/keyboard actions. The same map drives both the title screen
 * and the hub so muscle memory carries over.
 */
export type PadAction = 'confirm' | 'back' | 'menu' | 'next' | 'prev' | 'up' | 'down' | 'left' | 'right';

export const KEY_BINDINGS: Record<string, PadAction> = {
  Enter: 'confirm',
  ' ': 'confirm',
  a: 'confirm',
  A: 'confirm',
  Escape: 'back',
  Backspace: 'back',
  b: 'back',
  B: 'back',
  x: 'menu',
  X: 'menu',
  q: 'prev',
  Q: 'prev',
  e: 'next',
  E: 'next',
  ArrowUp: 'up',
  w: 'up',
  ArrowDown: 'down',
  s: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

/** Map a raw keyboard event key onto a logical action. */
export function resolveKeyAction(key: string): PadAction | null {
  return KEY_BINDINGS[key] ?? null;
}

/**
 * Move a highlight index through a list, wrapping at the ends the way console
 * menus do. Guarded against empty lists.
 */
export function moveSelection(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  if (!Number.isFinite(current) || !Number.isFinite(delta)) return 0;
  const start = Math.max(0, Math.min(length - 1, Math.floor(current)));
  const next = (start + Math.floor(delta)) % length;
  return next < 0 ? next + length : next;
}
