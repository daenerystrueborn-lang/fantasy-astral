/**
 * Sprite resolution for battle + dex views.
 *
 * Battle sprites come from Pokemon Showdown's public sprite CDN, which serves
 * animated GIFs per species for front and back views. Because the CDN has
 * moved directories between generations, we never assume a single path: every
 * lookup returns an ordered ladder of candidates and the <img> walks it on
 * error. Static PokeAPI artwork is always the final fallback, so a missing
 * animation still renders *something* instead of a broken image.
 */

const SHOWDOWN_CDN = 'https://play.pokemonshowdown.com/sprites';

/**
 * Showdown sprite slugs that cannot be derived mechanically from the display
 * name (gendered forms, punctuation, regional variants...).
 */
const SHOWDOWN_SLUG_OVERRIDES: Record<number, string> = {
  29: 'nidoranf',
  32: 'nidoranm',
  83: 'farfetchd',
  122: 'mrmime',
  250: 'hooh',
  413: 'wormadam',
  439: 'mimejr',
  474: 'porygonz',
  487: 'giratina',
  492: 'shaymin',
  550: 'basculin',
  555: 'darmanitan',
  641: 'tornadus',
  642: 'thundurus',
  645: 'landorus',
  678: 'meowstic',
  681: 'aegislash',
  711: 'gourgeist',
  745: 'lycanroc',
  778: 'mimikyu',
  784: 'kommoo',
  800: 'necrozma',
  875: 'eiscue',
  877: 'morpeko',
  892: 'urshifu',
};

/** Strip everything Showdown drops from a species name. */
export function toShowdownSlug(name: string, dexId?: number): string {
  if (dexId !== undefined && SHOWDOWN_SLUG_OVERRIDES[dexId]) {
    return SHOWDOWN_SLUG_OVERRIDES[dexId];
  }
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export type SpriteView = 'front' | 'back';

/**
 * Directory layouts Showdown has used, newest first. Each entry is a getter so
 * tests can assert the exact ladder without network access.
 */
export const SHOWDOWN_ANIM_DIRS: Record<SpriteView, string[]> = {
  // `ani` = Gen 5 animated GIFs, `gen5anim` = current naming.
  front: [`${SHOWDOWN_CDN}/ani`, `${SHOWDOWN_CDN}/gen5anim`, `${SHOWDOWN_CDN}/pokemon-gen5anim`],
  back: [
    `${SHOWDOWN_CDN}/ani-back`,
    `${SHOWDOWN_CDN}/gen5-back`,
    `${SHOWDOWN_CDN}/pokemon-back-anim`,
  ],
};

export const SHOWDOWN_STATIC_DIRS: Record<SpriteView, string[]> = {
  front: [`${SHOWDOWN_CDN}/pokemon`],
  back: [`${SHOWDOWN_CDN}/pokemon/back`],
};

/** Static official artwork — the crisp fallback and the Pokédex hero image. */
export function officialArtworkUrl(dexId: number, shiny = false): string {
  const id = Math.max(1, Math.floor(dexId));
  const folder = shiny ? 'other/official-artwork/shiny' : 'other/official-artwork';
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${folder}/${id}.png`;
}

/** Small pixel icon used in party lists, boxes and the Pokédex grid. */
export function miniSpriteUrl(dexId: number): string {
  const id = Math.max(1, Math.floor(dexId));
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
}

/**
 * Ordered candidate URLs for a mon's battle sprite. The battle screen walks
 * this list on error so a missing Showdown animation still shows something.
 */
export function battleSpriteCandidates(params: {
  name: string;
  dexId?: number;
  side: 'player' | 'foe';
  shiny?: boolean;
}): string[] {
  const view: SpriteView = params.side === 'player' ? 'back' : 'front';
  const slug = toShowdownSlug(params.name, params.dexId);
  const shinySuffix = params.shiny ? '-shiny' : '';

  const out: string[] = [];
  for (const dir of SHOWDOWN_ANIM_DIRS[view]) {
    out.push(`${dir}/${slug}${shinySuffix}.gif`);
  }
  for (const dir of SHOWDOWN_STATIC_DIRS[view]) {
    out.push(`${dir}/${slug}${shinySuffix}.png`);
  }
  if (params.shiny) {
    // Shiny variants are rarer on the CDN; fall back to the normal colouring.
    for (const dir of SHOWDOWN_ANIM_DIRS[view]) out.push(`${dir}/${slug}.gif`);
    for (const dir of SHOWDOWN_STATIC_DIRS[view]) out.push(`${dir}/${slug}.png`);
  }
  if (params.dexId) out.push(officialArtworkUrl(params.dexId));

  return Array.from(new Set(out));
}

/**
 * Where each sprite sits on the field. Front sprites stand on the far side
 * facing the camera; back sprites belong to the near side, larger and lower.
 */
export function spritePlacement(side: 'player' | 'foe'): {
  anchor: 'left' | 'right';
  /** Vertical offset as a fraction of the field height, for CSS transform. */
  groundOffset: number;
  /** Scale relative to the field: back sprites read larger, as in the games. */
  scale: number;
  zIndex: number;
} {
  return side === 'player'
    ? { anchor: 'left', groundOffset: 0.16, scale: 1.15, zIndex: 20 }
    : { anchor: 'right', groundOffset: 0.46, scale: 0.95, zIndex: 10 };
}
