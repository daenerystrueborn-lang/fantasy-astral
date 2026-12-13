/**
 * Story mode model — the Sinnoh journey.
 *
 * Defines the overworld nodes (towns, routes, gyms, the League), the dialogue
 * that plays at each one, the foes you face and the rewards you earn, plus
 * the small persistent progress record saved between sessions. The engine is
 * pure so the map UI, the dialogue scenes and the battles all read from the
 * same source of truth — and so it can be tested without a browser.
 */

import { createBattleMon, type BattleMon, type MoveData } from './battleMath';
import type { PokeType } from './types';

/* ─────────────────────────── story data ─────────────────────────── */

export type StoryRole =
  | 'narrator'
  | 'professor'
  | 'rival'
  | 'player'
  | 'grunt'
  | 'leader'
  | 'champion';

export interface StoryLine {
  speaker: string;
  role: StoryRole;
  text: string;
}

export interface StoryMoveDef {
  id: string;
  name: string;
  type: PokeType;
  category: 'physical' | 'special' | 'status';
  power: number;
  accuracy?: number;
  pp?: number;
  animation?: MoveData['animation'];
  status?: MoveData['status'];
  statusChance?: number;
  boosts?: MoveData['boosts'];
  selfBoost?: boolean;
  priority?: number;
}

export interface StoryFoeDef {
  dexId: number;
  name: string;
  level: number;
  types: PokeType[];
  /** Base stats used to roll the battle stats. */
  base: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  moves: StoryMoveDef[];
}

export interface StoryNode {
  id: string;
  chapter: number;
  title: string;
  subtitle: string;
  kind: 'story' | 'battle';
  /** Position on the overworld map, in percent. */
  x: number;
  y: number;
  icon: 'town' | 'route' | 'rival' | 'gym' | 'league';
  lines: StoryLine[];
  foe?: StoryFoeDef;
  badge?: { id: string; name: string; color: string };
  reward?: { text: string; gift?: { dexId: number; name: string; types: PokeType[] } };
}

export interface StoryStarter {
  dexId: number;
  name: string;
  types: PokeType[];
  base: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  moves: StoryMoveDef[];
}

export const STORY_STARTERS: StoryStarter[] = [
  {
    dexId: 387,
    name: 'Turtwig',
    types: ['grass'],
    base: { hp: 55, atk: 68, def: 64, spa: 45, spd: 55, spe: 31 },
    moves: [
      { id: 'tackle', name: 'Tackle', type: 'normal', category: 'physical', power: 40, animation: 'punch' },
      { id: 'absorb', name: 'Absorb', type: 'grass', category: 'special', power: 20, animation: 'beam' },
      { id: 'withdraw', name: 'Withdraw', type: 'water', category: 'status', power: 0, boosts: { def: 1 }, animation: 'wave' },
      { id: 'razor-leaf', name: 'Razor Leaf', type: 'grass', category: 'physical', power: 55, animation: 'slash' },
    ],
  },
  {
    dexId: 390,
    name: 'Chimchar',
    types: ['fire'],
    base: { hp: 44, atk: 58, def: 44, spa: 58, spd: 44, spe: 66 },
    moves: [
      { id: 'scratch', name: 'Scratch', type: 'normal', category: 'physical', power: 40, animation: 'slash' },
      { id: 'ember', name: 'Ember', type: 'fire', category: 'special', power: 40, status: 'burn', statusChance: 10, animation: 'burst' },
      { id: 'leer', name: 'Leer', type: 'normal', category: 'status', power: 0, boosts: { def: -1 }, animation: 'dance' },
      { id: 'flame-wheel', name: 'Flame Wheel', type: 'fire', category: 'physical', power: 60, animation: 'burst' },
    ],
  },
  {
    dexId: 393,
    name: 'Piplup',
    types: ['water'],
    base: { hp: 53, atk: 51, def: 53, spa: 61, spd: 56, spe: 40 },
    moves: [
      { id: 'pound', name: 'Pound', type: 'normal', category: 'physical', power: 40, animation: 'punch' },
      { id: 'bubble', name: 'Bubble', type: 'water', category: 'special', power: 40, animation: 'wave' },
      { id: 'growl', name: 'Growl', type: 'normal', category: 'status', power: 0, boosts: { atk: -1 }, animation: 'dance' },
      { id: 'peck', name: 'Peck', type: 'flying', category: 'physical', power: 35, animation: 'slash' },
    ],
  },
];

/** The rival always picks the type that beats yours. */
export function rivalStarterFor(playerStarterName: string): StoryStarter {
  if (playerStarterName === 'Turtwig') return STORY_STARTERS[2]; // Piplup
  if (playerStarterName === 'Chimchar') return STORY_STARTERS[0]; // Turtwig
  return STORY_STARTERS[1]; // Chimchar beats Piplup
}

const WILD_STARLY: StoryFoeDef = {
  dexId: 396,
  name: 'Starly',
  level: 4,
  types: ['normal', 'flying'],
  base: { hp: 40, atk: 55, def: 30, spa: 30, spd: 30, spe: 75 },
  moves: [
    { id: 'tackle', name: 'Tackle', type: 'normal', category: 'physical', power: 40, animation: 'punch' },
    { id: 'growl', name: 'Growl', type: 'normal', category: 'status', power: 0, boosts: { atk: -1 }, animation: 'dance' },
  ],
};

const GRUNT_GLAIMEOW: StoryFoeDef = {
  dexId: 431,
  name: 'Glameow',
  level: 9,
  types: ['normal'],
  base: { hp: 49, atk: 55, def: 42, spa: 42, spd: 38, spe: 85 },
  moves: [
    { id: 'scratch', name: 'Scratch', type: 'normal', category: 'physical', power: 40, animation: 'slash' },
    { id: 'faint-cry', name: 'Faint Cry', type: 'normal', category: 'status', power: 0, boosts: { spa: -1 }, animation: 'dance' },
    { id: 'bite', name: 'Bite', type: 'dark', category: 'physical', power: 60, animation: 'bite' },
  ],
};

const HIKER_GEODUDE: StoryFoeDef = {
  dexId: 74,
  name: 'Geodude',
  level: 11,
  types: ['rock', 'ground'],
  base: { hp: 40, atk: 80, def: 100, spa: 30, spd: 30, spe: 20 },
  moves: [
    { id: 'rock-throw', name: 'Rock Throw', type: 'rock', category: 'physical', power: 50, animation: 'rock' },
    { id: 'tackle', name: 'Tackle', type: 'normal', category: 'physical', power: 40, animation: 'punch' },
    { id: 'defense-curl', name: 'Defense Curl', type: 'normal', category: 'status', power: 0, boosts: { def: 1 }, animation: 'dance' },
  ],
};

const ROARK_CRANIDOS: StoryFoeDef = {
  dexId: 408,
  name: 'Cranidos',
  level: 13,
  types: ['rock'],
  base: { hp: 67, atk: 125, def: 40, spa: 30, spd: 30, spe: 58 },
  moves: [
    { id: 'headbutt', name: 'Headbutt', type: 'normal', category: 'physical', power: 70, animation: 'punch' },
    { id: 'rock-throw', name: 'Rock Throw', type: 'rock', category: 'physical', power: 50, animation: 'rock' },
    { id: 'leer', name: 'Leer', type: 'normal', category: 'status', power: 0, boosts: { def: -1 }, animation: 'dance' },
  ],
};

const MAYLENE_LUCARIO: StoryFoeDef = {
  dexId: 448,
  name: 'Lucario',
  level: 16,
  types: ['fighting', 'steel'],
  base: { hp: 70, atk: 110, def: 70, spa: 115, spd: 70, spe: 90 },
  moves: [
    { id: 'force-palm', name: 'Force Palm', type: 'fighting', category: 'physical', power: 60, status: 'paralysis', statusChance: 10, animation: 'punch' },
    { id: 'metal-claw', name: 'Metal Claw', type: 'steel', category: 'physical', power: 50, animation: 'slash' },
    { id: 'quick-attack', name: 'Quick Attack', type: 'normal', category: 'physical', power: 40, priority: 1, animation: 'punch' },
  ],
};

const WAKE_FLOATZEL: StoryFoeDef = {
  dexId: 457,
  name: 'Floatzel',
  level: 19,
  types: ['water'],
  base: { hp: 85, atk: 105, def: 55, spa: 85, spd: 50, spe: 115 },
  moves: [
    { id: 'aquajet', name: 'Aqua Jet', type: 'water', category: 'physical', power: 40, priority: 1, animation: 'wave' },
    { id: 'bite', name: 'Bite', type: 'dark', category: 'physical', power: 60, animation: 'bite' },
    { id: 'water-pulse', name: 'Water Pulse', type: 'water', category: 'special', power: 60, animation: 'wave' },
  ],
};

const CHAMPION_GARCHOMP: StoryFoeDef = {
  dexId: 445,
  name: 'Garchomp',
  level: 24,
  types: ['dragon', 'ground'],
  base: { hp: 108, atk: 130, def: 95, spa: 80, spd: 85, spe: 102 },
  moves: [
    { id: 'dragon-claw', name: 'Dragon Claw', type: 'dragon', category: 'physical', power: 80, animation: 'slash' },
    { id: 'earthquake', name: 'Earthquake', type: 'ground', category: 'physical', power: 100, animation: 'rock' },
    { id: 'slash', name: 'Slash', type: 'normal', category: 'physical', power: 70, animation: 'slash' },
    { id: 'swords-dance', name: 'Swords Dance', type: 'normal', category: 'status', power: 0, boosts: { atk: 2 }, selfBoost: true, animation: 'dance' },
  ],
};

/** The journey, in order. The map draws its path through these nodes. */
export const STORY_NODES: StoryNode[] = [
  {
    id: 'twinleaf',
    chapter: 1,
    title: 'Twinleaf Town',
    subtitle: 'Where every journey begins',
    kind: 'story',
    x: 8,
    y: 78,
    icon: 'town',
    lines: [
      { speaker: 'Prof. Lavender', role: 'professor', text: 'Ah, {player}! Perfect timing. The world is full of Pokémon — and your own journey is about to begin.' },
      { speaker: 'Prof. Lavender', role: 'professor', text: 'I have three partners waiting for you. Choose well — this Pokémon will travel at your side through every battle ahead.' },
      { speaker: 'Prof. Lavender', role: 'professor', text: 'Route 201 lies north of town. Go on — take {starter} and show me what you can do!' },
    ],
  },
  {
    id: 'route201',
    chapter: 1,
    title: 'Route 201',
    subtitle: 'Tall grass and first steps',
    kind: 'battle',
    x: 17,
    y: 62,
    icon: 'route',
    lines: [
      { speaker: 'Narrator', role: 'narrator', text: 'The grass rustles… a wild Starly swoops down to block your path!' },
      { speaker: 'Player', role: 'player', text: 'This is it — our first battle. Let\'s go, {starter}!' },
    ],
    foe: WILD_STARLY,
    reward: { text: 'A successful first battle!' },
  },
  {
    id: 'sandgem',
    chapter: 2,
    title: 'Sandgem Town',
    subtitle: 'An old friend waits',
    kind: 'story',
    x: 28,
    y: 71,
    icon: 'town',
    lines: [
      { speaker: 'Barry', role: 'rival', text: '{player}! There you are! I was looking everywhere for you.' },
      { speaker: 'Barry', role: 'rival', text: 'Prof. Lavender said you picked a partner already? Heh — I picked mine ages ago.' },
      { speaker: 'Barry', role: 'rival', text: 'Enough talk. Route 21 — right now! Let\'s see whose Pokémon is stronger!' },
    ],
  },
  {
    id: 'rival1',
    chapter: 2,
    title: 'Route 21',
    subtitle: 'Rival battle — Barry',
    kind: 'battle',
    x: 31,
    y: 49,
    icon: 'rival',
    lines: [
      { speaker: 'Barry', role: 'rival', text: 'My {rivalStarter} and I never lose! Right, {rivalStarter}?' },
      { speaker: 'Barry', role: 'rival', text: 'Here we come — don\'t hold back, {player}!' },
    ],
    foe: {
      dexId: 0, // resolved at battle time from the player's starter
      name: 'Rival Starter',
      level: 7,
      types: ['normal'],
      base: { hp: 50, atk: 60, def: 50, spa: 60, spd: 50, spe: 60 },
      moves: [
        { id: 'tackle', name: 'Tackle', type: 'normal', category: 'physical', power: 40, animation: 'punch' },
        { id: 'type-move', name: 'Type Move', type: 'normal', category: 'special', power: 55, animation: 'burst' },
      ],
    },
    reward: { text: 'Barry: "Wh-what?! I gotta train more…"' },
  },
  {
    id: 'jubilife',
    chapter: 3,
    title: 'Jubilife City',
    subtitle: 'Trouble on the streets',
    kind: 'battle',
    x: 43,
    y: 57,
    icon: 'town',
    lines: [
      { speaker: 'Team Astral Grunt', role: 'grunt', text: 'Heh heh… hand over your Pokémon, kid. The boss wants them all.' },
      { speaker: 'Player', role: 'player', text: 'Not a chance. {starter}, stop this crook!' },
    ],
    foe: GRUNT_GLAIMEOW,
    reward: { text: 'The grunt flees: "The boss will hear about this…"' },
  },
  {
    id: 'oreburgh',
    chapter: 3,
    title: 'Oreburgh Mine',
    subtitle: 'Deep in the tunnels',
    kind: 'battle',
    x: 53,
    y: 41,
    icon: 'route',
    lines: [
      { speaker: 'Hiker', role: 'leader', text: 'These tunnels are no place for children. My Geodude will show you why!' },
    ],
    foe: HIKER_GEODUDE,
    reward: { text: 'The hiker tips his hat: "Strong kid. The gym leader\'ll want to meet you."' },
  },
  {
    id: 'gym1',
    chapter: 4,
    title: 'Oreburgh Gym',
    subtitle: 'Leader Roark — the Coal Badge',
    kind: 'battle',
    x: 59,
    y: 60,
    icon: 'gym',
    lines: [
      { speaker: 'Leader Roark', role: 'leader', text: 'Welcome to my gym, challenger. I work in the mines — my Pokémon hit like falling rock.' },
      { speaker: 'Leader Roark', role: 'leader', text: 'Show me your fire, {player}! This is the Coal Badge test!' },
    ],
    foe: ROARK_CRANIDOS,
    badge: { id: 'coal', name: 'Coal Badge', color: '#c96f3b' },
    reward: { text: 'You obtained the Coal Badge!' },
  },
  {
    id: 'floaroma',
    chapter: 5,
    title: 'Floaroma Town',
    subtitle: 'A gift among the flowers',
    kind: 'story',
    x: 67,
    y: 37,
    icon: 'town',
    lines: [
      { speaker: 'Prof. Lavender', role: 'professor', text: '{player}! I heard about your Badge. Excellent work — the League takes notice of trainers like you.' },
      { speaker: 'Prof. Lavender', role: 'professor', text: 'I brought you a new friend to widen your team: say hello to Buizel!' },
      { speaker: 'Barry', role: 'rival', text: 'A second Pokémon? Now you\'re really serious. Next gym is past the forest — don\'t keep me waiting!' },
    ],
    reward: { text: 'Buizel joined your team!', gift: { dexId: 418, name: 'Buizel', types: ['water'] } },
  },
  {
    id: 'gym2',
    chapter: 5,
    title: 'Veilstone Gym',
    subtitle: 'Leader Maylene — the Cobble Badge',
    kind: 'battle',
    x: 75,
    y: 55,
    icon: 'gym',
    lines: [
      { speaker: 'Leader Maylene', role: 'leader', text: 'My gym teaches one lesson: fighting spirit overcomes anything.' },
      { speaker: 'Leader Maylene', role: 'leader', text: 'Lucario, focus! Show {player} what training looks like!' },
    ],
    foe: MAYLENE_LUCARIO,
    badge: { id: 'cobble', name: 'Cobble Badge', color: '#7f8fa6' },
    reward: { text: 'You obtained the Cobble Badge!' },
  },
  {
    id: 'gym3',
    chapter: 6,
    title: 'Pastoria Gym',
    subtitle: 'Leader Wake — the Fen Badge',
    kind: 'battle',
    x: 83,
    y: 33,
    icon: 'gym',
    lines: [
      { speaker: 'Leader Wake', role: 'leader', text: 'Hah! You made it this far? Then you already know — water always finds a way.' },
      { speaker: 'Leader Wake', role: 'leader', text: 'Floatzel, show {player} the power of the current!' },
    ],
    foe: WAKE_FLOATZEL,
    badge: { id: 'fen', name: 'Fen Badge', color: '#4a90d9' },
    reward: { text: 'You obtained the Fen Badge!' },
  },
  {
    id: 'league',
    chapter: 7,
    title: 'Pokémon League',
    subtitle: 'Champion Serena awaits',
    kind: 'battle',
    x: 92,
    y: 47,
    icon: 'league',
    lines: [
      { speaker: 'Champion Serena', role: 'champion', text: 'So you are the challenger who swept the gyms. I am Serena, the League Champion.' },
      { speaker: 'Champion Serena', role: 'champion', text: 'My Garchomp has never lost on this floor. Prove your bond with {starter} — give me everything!' },
      { speaker: 'Player', role: 'player', text: 'All the way from Twinleaf Town… let\'s finish this, {starter}!' },
    ],
    foe: CHAMPION_GARCHOMP,
    badge: { id: 'champion', name: 'Champion Ribbon', color: '#d8b465' },
    reward: { text: 'You became the Champion of the Sinnoh League!' },
  },
];

/* ─────────────────────────── progress ─────────────────────────── */

export interface StoryPartyMember {
  dexId: number;
  name: string;
  level: number;
  types: PokeType[];
}

export interface StoryProgress {
  version: number;
  starterChosen: boolean;
  starter: StoryPartyMember | null;
  /** Completed node ids, in completion order. */
  completed: string[];
  badges: string[];
  updatedAtMs: number;
}

export const STORY_STORAGE_KEY = 'astral_pokemon_story_v1';
export const STORY_VERSION = 1;
/** Level cap so the party stays competitive without trivialising the League. */
export const STORY_LEVEL_CAP = 30;
/** Levels gained by every party member after each battle victory. */
export const STORY_WIN_LEVELS = 2;

export function defaultStoryProgress(): StoryProgress {
  return {
    version: STORY_VERSION,
    starterChosen: false,
    starter: null,
    completed: [],
    badges: [],
    updatedAtMs: 0,
  };
}

export function parseStoryProgress(raw: string | null): StoryProgress | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const o = parsed as Record<string, unknown>;
  const starterRaw = o.starter;
  const starter: StoryPartyMember | null =
    starterRaw && typeof starterRaw === 'object' && !Array.isArray(starterRaw)
      ? {
          dexId: Number((starterRaw as Record<string, unknown>).dexId) || 0,
          name: String((starterRaw as Record<string, unknown>).name ?? ''),
          level: Math.max(1, Number((starterRaw as Record<string, unknown>).level) || 1),
          types: Array.isArray((starterRaw as Record<string, unknown>).types)
            ? ((starterRaw as Record<string, unknown>).types as PokeType[])
            : [],
        }
      : null;
  return {
    version: STORY_VERSION,
    starterChosen: Boolean(o.starterChosen) && Boolean(starter),
    starter,
    completed: Array.isArray(o.completed)
      ? o.completed.filter((id): id is string => typeof id === 'string' && STORY_NODES.some((n) => n.id === id))
      : [],
    badges: Array.isArray(o.badges) ? o.badges.filter((b): b is string => typeof b === 'string') : [],
    updatedAtMs: Number(o.updatedAtMs) || 0,
  };
}

export function serializeStoryProgress(progress: StoryProgress): string {
  return JSON.stringify({ ...progress, version: STORY_VERSION, updatedAtMs: Date.now() });
}

export function nodeIndex(id: string): number {
  return STORY_NODES.findIndex((n) => n.id === id);
}

/** Linear journey: the first node opens once a starter is chosen; the rest need the previous node cleared. */
export function isNodeUnlocked(node: StoryNode, progress: StoryProgress): boolean {
  if (!progress.starterChosen) return false;
  const idx = nodeIndex(node.id);
  if (idx <= 0) return true;
  const prev = STORY_NODES[idx - 1];
  return progress.completed.includes(prev.id);
}

export function nextNode(progress: StoryProgress): StoryNode | null {
  if (!progress.starterChosen) return STORY_NODES[0] ?? null;
  for (const node of STORY_NODES) {
    if (!progress.completed.includes(node.id)) return node;
  }
  return null;
}

export function isStoryComplete(progress: StoryProgress): boolean {
  return STORY_NODES.every((n) => progress.completed.includes(n.id));
}

export function chooseStarter(starter: StoryStarter, progress: StoryProgress): StoryProgress {
  return {
    ...progress,
    starterChosen: true,
    starter: { dexId: starter.dexId, name: starter.name, level: 7, types: [...starter.types] },
    updatedAtMs: Date.now(),
  };
}

/** The rival's ace mirrors the player's starter choice (type advantage). */
export function rivalFoeFor(node: StoryNode, progress: StoryProgress): StoryFoeDef {
  const rival = rivalStarterFor(progress.starter?.name ?? 'Turtwig');
  const typeMove = rival.moves[1];
  return {
    ...node.foe!,
    dexId: rival.dexId,
    name: rival.name,
    types: [...rival.types],
    base: { ...rival.base },
    moves: [
      { ...node.foe!.moves[0] },
      { ...typeMove, id: `rival-${typeMove.id}`, type: rival.types[0], name: typeMove.name },
      { ...node.foe!.moves[2] },
    ],
  };
}

function toMoveData(def: StoryMoveDef): MoveData {
  return {
    id: def.id,
    name: def.name,
    type: def.type,
    category: def.category,
    power: def.power,
    accuracy: def.accuracy ?? 100,
    pp: def.pp ?? 20,
    maxPp: def.pp ?? 20,
    animation: def.animation,
    status: def.status,
    statusChance: def.statusChance,
    boosts: def.boosts as MoveData['boosts'],
    selfBoost: def.selfBoost,
    priority: def.priority,
  };
}

function statsAt(base: StoryFoeDef['base'], level: number): {
  hp: number; atk: number; def: number; spa: number; spd: number; spe: number;
} {
  const s = (b: number) => Math.floor(((2 * b + 31) * level) / 100) + 5;
  const hp = Math.floor(((2 * base.hp + 31) * level) / 100) + level + 10;
  return { hp, atk: s(base.atk), def: s(base.def), spa: s(base.spa), spd: s(base.spd), spe: s(base.spe) };
}

export function buildFoe(def: StoryFoeDef, uidPrefix = 'story-foe'): BattleMon {
  return createBattleMon({
    uid: `${uidPrefix}-${def.dexId}-${def.level}`,
    dexId: def.dexId || 0,
    name: def.name,
    level: def.level,
    types: def.types,
    stats: statsAt(def.base, def.level),
    moves: def.moves.map(toMoveData),
  });
}

/** Full party (active member first), built at the progress' current levels. */
export function buildStoryParty(progress: StoryProgress): BattleMon[] {
  const members = progress.starter ? [progress.starter] : [];
  // The Floaroma gift rides along once it has been awarded.
  if (progress.completed.includes('floaroma')) {
    const giftLevel = Math.max(5, (progress.starter?.level ?? 7) - 2);
    members.push({ dexId: 418, name: 'Buizel', level: giftLevel, types: ['water'] });
  }
  const giftStarter: StoryStarter = {
    dexId: 0,
    name: 'Buizel',
    types: ['water'],
    base: { hp: 55, atk: 65, def: 35, spa: 60, spd: 30, spe: 85 },
    moves: [
      { id: 'pound', name: 'Pound', type: 'normal', category: 'physical', power: 40, animation: 'punch' },
      { id: 'water-gun', name: 'Water Gun', type: 'water', category: 'special', power: 40, animation: 'wave' },
      { id: 'quick-attack', name: 'Quick Attack', type: 'normal', category: 'physical', power: 40, priority: 1, animation: 'punch' },
      { id: 'aqua-jet', name: 'Aqua Jet', type: 'water', category: 'physical', power: 40, priority: 1, animation: 'wave' },
    ],
  };
  return members.map((m, i) => {
    const template = i === 0 ? starterTemplate(progress) : giftStarter;
    return createBattleMon({
      uid: `story-party-${i}`,
      dexId: m.dexId,
      name: m.name,
      level: m.level,
      types: m.types.length > 0 ? m.types : template.types,
      stats: statsAt(template.base, m.level),
      moves: template.moves.map(toMoveData),
    });
  });
}

function starterTemplate(progress: StoryProgress): StoryStarter {
  return (
    STORY_STARTERS.find((s) => s.dexId === progress.starter?.dexId) ?? STORY_STARTERS[0]
  );
}

/** The configured foe for a node, with rival nodes resolved against the starter. */
export function foeForNode(node: StoryNode, progress: StoryProgress): BattleMon | null {
  if (!node.foe) return null;
  const def = node.id === 'rival1' ? rivalFoeFor(node, progress) : node.foe;
  return buildFoe(def, `story-${node.id}`);
}

/** Victory: mark the node cleared, grow the team, bank badges and gifts. */
export function applyStoryVictory(node: StoryNode, progress: StoryProgress): StoryProgress {
  if (progress.completed.includes(node.id)) return progress;
  const starter = progress.starter
    ? {
        ...progress.starter,
        level: Math.min(STORY_LEVEL_CAP, progress.starter.level + STORY_WIN_LEVELS),
      }
    : null;
  return {
    ...progress,
    starter,
    completed: [...progress.completed, node.id],
    badges: node.badge && !progress.badges.includes(node.badge.id)
      ? [...progress.badges, node.badge.id]
      : progress.badges,
    updatedAtMs: Date.now(),
  };
}

/** Fill `{tokens}` in a dialogue line with the current journey context. */
export function formatStoryLine(
  text: string,
  progress: StoryProgress,
  playerName: string
): string {
  const starterName = progress.starter?.name ?? 'your Pokémon';
  const rival = rivalStarterFor(progress.starter?.name ?? 'Turtwig');
  return text
    .replaceAll('{player}', playerName || 'Trainer')
    .replaceAll('{starter}', starterName)
    .replaceAll('{rivalStarter}', rival.name);
}
