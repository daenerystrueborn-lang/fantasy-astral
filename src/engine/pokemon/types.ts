/**
 * Pokémon type chart + damage rules.
 *
 * The effectiveness numbers follow the mainline games (and therefore
 * Pokemon Showdown): 0 = immune, 0.25/0.5 = resisted, 1 = neutral,
 * 2/4 = weak. Only non-1 matchups are stored so the table stays readable.
 */

export type PokeType =
  | 'normal'
  | 'fire'
  | 'water'
  | 'electric'
  | 'grass'
  | 'ice'
  | 'fighting'
  | 'poison'
  | 'ground'
  | 'flying'
  | 'psychic'
  | 'bug'
  | 'rock'
  | 'ghost'
  | 'dragon'
  | 'dark'
  | 'steel'
  | 'fairy';

export const ALL_POKE_TYPES: PokeType[] = [
  'normal',
  'fire',
  'water',
  'electric',
  'grass',
  'ice',
  'fighting',
  'poison',
  'ground',
  'flying',
  'psychic',
  'bug',
  'rock',
  'ghost',
  'dragon',
  'dark',
  'steel',
  'fairy',
];

export const POKE_TYPE_META: Record<
  PokeType,
  { label: string; color: string; dark: string; symbol: string }
> = {
  normal: { label: 'Normal', color: '#A8A77A', dark: '#6D6D4E', symbol: '○' },
  fire: { label: 'Fire', color: '#EE8130', dark: '#9C3F10', symbol: '▲' },
  water: { label: 'Water', color: '#6390F0', dark: '#2A4C93', symbol: '●' },
  electric: { label: 'Electric', color: '#F7D02C', dark: '#946A00', symbol: 'ϟ' },
  grass: { label: 'Grass', color: '#7AC74C', dark: '#3C7A22', symbol: '❦' },
  ice: { label: 'Ice', color: '#96D9D6', dark: '#2E6F6C', symbol: '❄' },
  fighting: { label: 'Fighting', color: '#C22E28', dark: '#7A1612', symbol: '✊' },
  poison: { label: 'Poison', color: '#A33EA1', dark: '#5C1D5B', symbol: '☠' },
  ground: { label: 'Ground', color: '#E2BF65', dark: '#8A6B1E', symbol: '⏚' },
  flying: { label: 'Flying', color: '#A98FF3', dark: '#584A94', symbol: '➤' },
  psychic: { label: 'Psychic', color: '#F95587', dark: '#9C1E45', symbol: '✶' },
  bug: { label: 'Bug', color: '#A6B91A', dark: '#5E6B08', symbol: '✦' },
  rock: { label: 'Rock', color: '#B6A136', dark: '#6B5C12', symbol: '◆' },
  ghost: { label: 'Ghost', color: '#735797', dark: '#3B2A50', symbol: '◐' },
  dragon: { label: 'Dragon', color: '#6F35FC', dark: '#3B1494', symbol: '⛬' },
  dark: { label: 'Dark', color: '#705746', dark: '#3A2A20', symbol: '☾' },
  steel: { label: 'Steel', color: '#B7B7CE', dark: '#5C5C6E', symbol: '⬢' },
  fairy: { label: 'Fairy', color: '#D685AD', dark: '#8B3F63', symbol: '✧' },
};

const CHART: Record<PokeType, Partial<Record<PokeType, number>>> = {
  normal: { rock: 0.5, ghost: 0, steel: 0.5 },
  fire: {
    fire: 0.5,
    water: 0.5,
    grass: 2,
    ice: 2,
    bug: 2,
    rock: 0.5,
    dragon: 0.5,
    steel: 2,
  },
  water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: {
    water: 2,
    electric: 0.5,
    grass: 0.5,
    ground: 0,
    flying: 2,
    dragon: 0.5,
  },
  grass: {
    fire: 0.5,
    water: 2,
    grass: 0.5,
    poison: 0.5,
    ground: 2,
    flying: 0.5,
    bug: 0.5,
    rock: 2,
    dragon: 0.5,
    steel: 0.5,
  },
  ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: {
    normal: 2,
    ice: 2,
    poison: 0.5,
    flying: 0.5,
    psychic: 0.5,
    bug: 0.5,
    rock: 2,
    ghost: 0,
    dark: 2,
    steel: 2,
    fairy: 0.5,
  },
  poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug: {
    fire: 0.5,
    grass: 2,
    fighting: 0.5,
    poison: 0.5,
    flying: 0.5,
    psychic: 2,
    ghost: 0.5,
    dark: 2,
    steel: 0.5,
    fairy: 0.5,
  },
  rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon: { dragon: 2, steel: 0.5, fairy: 0 },
  dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

/** Single-type multiplier of `attack` against one defending type. */
export function typeMultiplier(attack: PokeType, defend: PokeType): number {
  return CHART[attack]?.[defend] ?? 1;
}

/**
 * Combined multiplier against a (possibly dual-typed) defender.
 * Returns a value in {0, 0.25, 0.5, 1, 2, 4}.
 */
export function effectivenessAgainst(attack: PokeType, defenders: PokeType[]): number {
  let mult = 1;
  for (const def of defenders) mult *= typeMultiplier(attack, def);
  return mult;
}

export type EffectivenessLabel = 'immune' | 'resisted' | 'neutral' | 'super';

export function describeEffectiveness(mult: number): EffectivenessLabel {
  if (mult === 0) return 'immune';
  if (mult < 1) return 'resisted';
  if (mult > 1) return 'super';
  return 'neutral';
}

export function effectivenessText(mult: number): string {
  switch (describeEffectiveness(mult)) {
    case 'immune':
      return 'No effect';
    case 'super':
      return mult >= 4 ? 'Super effective ×4' : 'Super effective';
    case 'resisted':
      return mult <= 0.25 ? 'Not very effective ×¼' : 'Not very effective';
    default:
      return 'Neutral';
  }
}

/**
 * Which attacking types hit this (single) type super effectively.
 * Used by the type-advantage hints in the battle UI.
 */
export function weaknessesOf(types: PokeType[]): PokeType[] {
  return ALL_POKE_TYPES.filter((atk) => effectivenessAgainst(atk, types) > 1);
}

export function resistancesOf(types: PokeType[]): PokeType[] {
  return ALL_POKE_TYPES.filter((atk) => {
    const m = effectivenessAgainst(atk, types);
    return m > 0 && m < 1;
  });
}

export function immunitiesOf(types: PokeType[]): PokeType[] {
  return ALL_POKE_TYPES.filter((atk) => effectivenessAgainst(atk, types) === 0);
}
