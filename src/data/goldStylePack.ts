export type ProfileThemeId = 'gold' | 'crimson' | 'rose' | 'emerald' | 'ocean' | 'violet' | 'amber' | 'sepia';

export type ContainerShapeId =
  | 'default'
  | 'cap'
  | 'chamfer'
  | 'ticket'
  | 'arch'
  | 'bubble'
  | 'folder'
  | 'squircle'
  | 'hex'
  | 'circle'
  | 'accent'
  | 'frame'
  | 'ribbon';

export type AvatarDecoId = 'flower' | 'sparkle' | 'crown' | 'moon' | 'gem' | 'heart';

export type GoldTagKind =
  | 'gold'
  | 'white'
  | 'deep'
  | 'role'
  | 'outline'
  | 'glow'
  | 'grad'
  | 'lvl'
  | 'pixel'
  | 'script'
  | 'stripe';

export interface NameStyleDef {
  id: string;
  label: string;
  sampleName: string;
  fontFamily: string;
  glowColor: string;
  color?: string;
  gradient?: string;
  textShadow?: string;
  letterSpacing?: string;
  stroke?: string;
  scale?: number;
  tagPreview?: string;
  statusPreview?: string;
}

export interface ProfileThemeDef {
  id: ProfileThemeId;
  label: string;
  accent: string;
  bannerFrom: string;
  bannerTo: string;
  bg: string;
}

export interface ContainerShapeDef {
  id: ContainerShapeId;
  label: string;
  description: string;
  profileBoxClass: string;
  previewClass: string;
  supportsProfileBox: boolean;
}

export interface GoldTagDef {
  id: string;
  kind: GoldTagKind;
  label: string;
  category: 'rank' | 'special' | 'level';
  color?: string;
  colorB?: string;
  icon?: 'star' | 'crown' | 'gem' | 'hammer' | 'shield' | 'sparkle' | 'flower' | 'diamond' | 'target' | 'moon' | 'bolt' | 'heart' | 'music' | 'coin';
  levelNum?: string;
}

export interface PlayerCosmetics {
  nameStyleId: string;
  profileThemeId: ProfileThemeId;
  containerShapeId: ContainerShapeId;
  tagIds: string[];
  avatarDeco: AvatarDecoId;
  statusBubble: string;
  updatedAt?: number;
}

export const DEFAULT_PLAYER_COSMETICS: PlayerCosmetics = {
  nameStyleId: 'gold_foil',
  profileThemeId: 'gold',
  containerShapeId: 'default',
  tagIds: ['vip', 'supreme'],
  avatarDeco: 'sparkle',
  statusBubble: '',
};

const FONTS = {
  arc: "'Archivo', 'Plus Jakarta Sans', sans-serif",
  pir: "'Pirata One', serif",
  orb: "'Orbitron', sans-serif",
  bun: "'Bungee', sans-serif",
  cre: "'Creepster', cursive",
  unf: "'UnifrakturCook', serif",
  pix: "'Press Start 2P', monospace",
  dan: "'Dancing Script', cursive",
  spe: "'Special Elite', monospace",
} as const;

export const NAME_STYLES: NameStyleDef[] = [
  {
    id: 'gold_foil',
    label: 'Gold Foil',
    sampleName: 'Aurelia',
    fontFamily: FONTS.arc,
    glowColor: '#E5B94A',
    gradient: 'linear-gradient(180deg, #F7DE86, #DDAE3C, #B3821C)',
    tagPreview: 'VIP',
    statusPreview: 'In guild hall',
  },
  {
    id: 'royal_blood',
    label: 'Royal Blood',
    sampleName: 'Raj Dogla',
    fontFamily: FONTS.pir,
    glowColor: '#E0242F',
    color: '#E0242F',
    textShadow: '0 0 12px #7a0010',
    scale: 1.12,
    tagPreview: 'GOAT',
    statusPreview: 'Tower climb',
  },
  {
    id: 'frost',
    label: 'Frost',
    sampleName: 'Nashedi',
    fontFamily: FONTS.orb,
    glowColor: '#5BA8FF',
    gradient: 'linear-gradient(180deg, #E3F6FF, #5BA8FF)',
    tagPreview: 'OG',
    statusPreview: 'Online',
  },
  {
    id: 'neon_pink',
    label: 'Neon Pink',
    sampleName: 'JETT',
    fontFamily: FONTS.orb,
    glowColor: '#ff3fb8',
    color: '#ff7ad1',
    textShadow: '0 0 6px #ff3fb8, 0 0 20px #ff1a9c',
  },
  {
    id: 'neon_cyan',
    label: 'Neon Cyan',
    sampleName: 'wolfie',
    fontFamily: FONTS.orb,
    glowColor: '#17d4e8',
    color: '#7ff3ff',
    textShadow: '0 0 6px #17d4e8, 0 0 20px #00a6c0',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    sampleName: 'Sylus',
    fontFamily: FONTS.bun,
    glowColor: '#ff3d81',
    gradient: 'linear-gradient(90deg, #ff9a1f, #ff3d81, #8b3bff)',
  },
  {
    id: 'toxic',
    label: 'Toxic',
    sampleName: 'Vyxara',
    fontFamily: FONTS.cre,
    glowColor: '#a6ff00',
    color: '#a6ff00',
    textShadow: '0 0 10px #4f8f00',
    letterSpacing: '0.08em',
  },
  {
    id: 'gothic',
    label: 'Gothic',
    sampleName: 'Nekomi',
    fontFamily: FONTS.unf,
    glowColor: '#b8b2a4',
    color: '#E8E4DA',
    scale: 1.12,
  },
  {
    id: 'pixel',
    label: 'Pixel',
    sampleName: 'yoshy',
    fontFamily: FONTS.pix,
    glowColor: '#ffd23f',
    color: '#ffd23f',
    textShadow: '2px 2px 0 #b03a00',
    scale: 0.68,
  },
  {
    id: 'script_rose',
    label: 'Script Rose',
    sampleName: 'Moonlit',
    fontFamily: FONTS.dan,
    glowColor: '#ff9ec2',
    color: '#ff9ec2',
    scale: 1.18,
  },
  {
    id: 'typewriter',
    label: 'Typewriter',
    sampleName: 'Dragon Tier',
    fontFamily: FONTS.spe,
    glowColor: '#E8E1CF',
    color: '#E8E1CF',
    letterSpacing: '0.06em',
  },
  {
    id: 'glitch',
    label: 'Glitch',
    sampleName: 'Kira',
    fontFamily: FONTS.orb,
    glowColor: '#05d9e8',
    color: '#ffffff',
    textShadow: '-2px 0 #ff2a6d, 2px 0 #05d9e8',
  },
  {
    id: 'aurora',
    label: 'Aurora',
    sampleName: 'Luna',
    fontFamily: FONTS.bun,
    glowColor: '#00ffa3',
    gradient: 'linear-gradient(90deg, #00ffa3, #00b4ff, #b14aff)',
  },
  {
    id: 'chrome',
    label: 'Chrome',
    sampleName: 'Zephyr',
    fontFamily: FONTS.bun,
    glowColor: '#aab3c2',
    gradient: 'linear-gradient(180deg, #ffffff, #7f858f, #f1f4f8)',
  },
  {
    id: 'ember',
    label: 'Ember',
    sampleName: 'Ignis',
    fontFamily: FONTS.pir,
    glowColor: '#ff8a00',
    gradient: 'linear-gradient(180deg, #fff3a0, #ff8a00, #c1121f)',
    scale: 1.12,
  },
  {
    id: 'void',
    label: 'Void',
    sampleName: 'Umbra',
    fontFamily: FONTS.unf,
    glowColor: '#8a63ff',
    color: '#8a63ff',
    textShadow: '0 0 14px #5b2bd6',
    scale: 1.12,
  },
  {
    id: 'mint',
    label: 'Mint',
    sampleName: 'Fern',
    fontFamily: FONTS.dan,
    glowColor: '#7dffc4',
    color: '#7dffc4',
    scale: 1.18,
  },
  {
    id: 'gold_outline',
    label: 'Gold Outline',
    sampleName: 'Oro',
    fontFamily: FONTS.bun,
    glowColor: '#E5B94A',
    color: 'transparent',
    stroke: '1.5px #E5B94A',
  },
  {
    id: 'white_outline',
    label: 'White Outline',
    sampleName: 'Ghost',
    fontFamily: FONTS.orb,
    glowColor: '#ffffff',
    color: 'transparent',
    stroke: '1px #ffffff',
  },
  {
    id: 'candy',
    label: 'Candy',
    sampleName: 'Mochi',
    fontFamily: FONTS.dan,
    glowColor: '#ff9a9e',
    gradient: 'linear-gradient(90deg, #ff9a9e, #fad0c4, #a1c4fd)',
    scale: 1.18,
  },
  {
    id: 'lava',
    label: 'Lava',
    sampleName: 'Magma',
    fontFamily: FONTS.cre,
    glowColor: '#ff6a00',
    gradient: 'linear-gradient(180deg, #ffe600, #ff6a00, #e00000)',
    letterSpacing: '0.08em',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    sampleName: 'Marin',
    fontFamily: FONTS.arc,
    glowColor: '#0072ff',
    gradient: 'linear-gradient(90deg, #00c6ff, #0072ff)',
  },
  {
    id: 'amethyst',
    label: 'Amethyst',
    sampleName: 'Violet',
    fontFamily: FONTS.pir,
    glowColor: '#9b30ff',
    gradient: 'linear-gradient(180deg, #f0c9ff, #9b30ff)',
    scale: 1.12,
  },
  {
    id: 'matrix',
    label: 'Matrix',
    sampleName: 'N30',
    fontFamily: FONTS.spe,
    glowColor: '#00ff41',
    color: '#00ff41',
    textShadow: '0 0 8px #00b32c',
  },
  {
    id: 'bubblegum',
    label: 'Bubblegum',
    sampleName: 'Pop',
    fontFamily: FONTS.bun,
    glowColor: '#ff8ad8',
    color: '#ff8ad8',
    textShadow: '3px 3px 0 #6a1b9a',
  },
  {
    id: 'blood_drip',
    label: 'Blood Drip',
    sampleName: 'Hexen',
    fontFamily: FONTS.cre,
    glowColor: '#c40000',
    color: '#c40000',
    textShadow: '0 3px 0 #330000',
    letterSpacing: '0.08em',
  },
  {
    id: 'gold_shadow',
    label: 'Gold Shadow',
    sampleName: 'Kingpin',
    fontFamily: FONTS.bun,
    glowColor: '#8b7cf6',
    color: '#ffffff',
    textShadow: '2px 2px 0 #B3821C, 4px 4px 0 #5a3d00',
  },
  {
    id: 'ice_script',
    label: 'Ice Script',
    sampleName: 'Snowfall',
    fontFamily: FONTS.dan,
    glowColor: '#7fd4ff',
    gradient: 'linear-gradient(180deg, #ffffff, #7fd4ff)',
    scale: 1.18,
  },
  {
    id: 'retro_wave',
    label: 'Retro Wave',
    sampleName: 'Synth',
    fontFamily: FONTS.orb,
    glowColor: '#ff00cc',
    gradient: 'linear-gradient(180deg, #ff00cc, #4a4aff)',
  },
  {
    id: 'sakura',
    label: 'Sakura',
    sampleName: 'Haruka',
    fontFamily: FONTS.dan,
    glowColor: '#ff6fa5',
    gradient: 'linear-gradient(90deg, #ffd0e4, #ff6fa5)',
    letterSpacing: '0.05em',
    scale: 1.18,
  },
];

export const PROFILE_THEMES: ProfileThemeDef[] = [
  { id: 'gold', label: 'Atsu Violet', accent: '#8B7CF6', bannerFrom: '#1b1730', bannerTo: '#000000', bg: '#000000' },
  { id: 'crimson', label: 'Crimson', accent: '#ef3349', bannerFrom: '#8c0f22', bannerTo: '#140608', bg: '#140608' },
  { id: 'rose', label: 'Rose', accent: '#ff6fa5', bannerFrom: '#a32456', bannerTo: '#1c0d14', bg: '#1c0d14' },
  { id: 'emerald', label: 'Emerald', accent: '#27d98a', bannerFrom: '#0d7548', bannerTo: '#06130e', bg: '#06130e' },
  { id: 'ocean', label: 'Ocean', accent: '#5bb6d2', bannerFrom: '#0f6a8a', bannerTo: '#0a1620', bg: '#0a1620' },
  { id: 'violet', label: 'Violet', accent: '#b084ff', bannerFrom: '#5b2bd6', bannerTo: '#120d1f', bg: '#120d1f' },
  { id: 'amber', label: 'Ember', accent: '#ff8a2a', bannerFrom: '#9a3e08', bannerTo: '#140a04', bg: '#140a04' },
  { id: 'sepia', label: 'Sepia', accent: '#e8d2b8', bannerFrom: '#8a7060', bannerTo: '#2e2420', bg: '#3a2f2a' },
];

export const CONTAINER_SHAPES: ContainerShapeDef[] = [
  { id: 'default', label: 'Gold Panel', description: 'Balanced dark card with soft theme border.', profileBoxClass: '', previewClass: '', supportsProfileBox: true },
  { id: 'chamfer', label: 'Cut Corners', description: 'Sharp, game-style panel with a gold edge.', profileBoxClass: 'box-chamfer', previewClass: 'sh-chamfer', supportsProfileBox: true },
  { id: 'arch', label: 'Arch', description: 'Rounded top for profiles and featured items.', profileBoxClass: 'box-arch', previewClass: 'sh-arch', supportsProfileBox: true },
  { id: 'squircle', label: 'Soft Squircle', description: 'Extra round corners for friendly app screens.', profileBoxClass: 'box-squircle', previewClass: 'sh-squircle', supportsProfileBox: true },
  { id: 'frame', label: 'Framed', description: 'Double border for rewards and special offers.', profileBoxClass: 'box-frame', previewClass: 'sh-frame', supportsProfileBox: true },
  { id: 'accent', label: 'Heads Up', description: 'Clean left accent bar for callouts.', profileBoxClass: 'box-accent', previewClass: 'sh-accent', supportsProfileBox: true },
  { id: 'ticket', label: 'Event Ticket', description: 'Dashed pass card with ticket notches.', profileBoxClass: 'box-ticket', previewClass: 'sh-ticket', supportsProfileBox: true },
  { id: 'cap', label: 'Capsule Bar', description: 'Pill capsule container for status bars.', profileBoxClass: 'box-squircle', previewClass: 'sh-cap', supportsProfileBox: false },
  { id: 'bubble', label: 'Chat Bubble', description: 'Crisp white speech container with tail.', profileBoxClass: '', previewClass: 'sh-bubble', supportsProfileBox: false },
  { id: 'folder', label: 'Folder Tab', description: 'Tabbed container for notes and rosters.', profileBoxClass: '', previewClass: 'sh-folder', supportsProfileBox: false },
  { id: 'hex', label: 'Hex', description: 'Faceted gold badge crest.', profileBoxClass: '', previewClass: 'sh-hex', supportsProfileBox: false },
  { id: 'circle', label: 'Circle', description: 'Circular gold-ring stat crest.', profileBoxClass: '', previewClass: 'sh-circle', supportsProfileBox: false },
  { id: 'ribbon', label: 'Ribbon', description: 'Crimson herald banner strip.', profileBoxClass: '', previewClass: 'sh-ribbon', supportsProfileBox: false },
];

export const GOLD_TAGS: GoldTagDef[] = [
  // Ranks & Premium Tiers
  { id: 'supreme', kind: 'gold', label: 'Supreme', category: 'rank', icon: 'crown' },
  { id: 'prime', kind: 'gold', label: 'Prime', category: 'rank', icon: 'gem' },
  { id: 'legendary', kind: 'gold', label: 'Legendary', category: 'rank', icon: 'star' },
  { id: 'staff', kind: 'white', label: 'Staff', category: 'rank', icon: 'hammer' },
  { id: 'support', kind: 'white', label: 'Support', category: 'rank', icon: 'shield' },
  { id: 'mythic', kind: 'deep', label: 'Mythic', category: 'rank', color: '#8E1B2B', icon: 'sparkle' },
  { id: 'warden', kind: 'deep', label: 'Warden', category: 'rank', color: '#14306B', icon: 'shield' },
  { id: 'royal', kind: 'deep', label: 'Royal', category: 'rank', color: '#4B1D8F', icon: 'crown' },
  { id: 'veteran', kind: 'deep', label: 'Veteran', category: 'rank', color: '#9A4A0E', icon: 'star' },
  { id: 'updates', kind: 'deep', label: 'Updates', category: 'rank', color: '#0F6B45', icon: 'flower' },
  { id: 'associate', kind: 'deep', label: 'Associate', category: 'rank', color: '#0E5A5A', icon: 'diamond' },
  { id: 'trusted', kind: 'role', label: 'Trusted', category: 'rank', color: '#4aa89a', colorB: '#4de0c8', icon: 'sparkle' },
  { id: 'hunter', kind: 'role', label: 'Hunter', category: 'rank', color: '#7cc8ff', colorB: '#a58bff', icon: 'target' },
  { id: 'moderator', kind: 'role', label: 'Moderator', category: 'rank', color: '#ffffff', colorB: '#38e0d0', icon: 'hammer' },
  { id: 'vip', kind: 'role', label: 'VIP', category: 'rank', color: '#b84dff', colorB: '#c27bff', icon: 'crown' },
  { id: 'elite', kind: 'role', label: 'Elite', category: 'rank', color: '#ff4fa0', colorB: '#6a7bff', icon: 'star' },
  { id: 'celestial', kind: 'role', label: 'Celestial', category: 'rank', color: '#12f08a', colorB: '#ffd24a', icon: 'moon' },
  { id: 'active', kind: 'role', label: 'Active', category: 'rank', color: '#2a9db0', colorB: '#ffd24a', icon: 'bolt' },

  // Special Tags
  { id: 'challenger', kind: 'outline', label: 'Challenger', category: 'special', color: '#ff4f6d', icon: 'sparkle' },
  { id: 'master', kind: 'outline', label: 'Master', category: 'special', color: '#ffb3c8', icon: 'sparkle' },
  { id: 'chatter', kind: 'outline', label: 'Chatter', category: 'special', color: '#fff3a0', icon: 'heart' },
  { id: 'dj', kind: 'glow', label: 'DJ', category: 'special', color: '#b084ff', icon: 'music' },
  { id: 'mvp', kind: 'glow', label: 'MVP', category: 'special', color: '#ff7a5c', icon: 'crown' },
  { id: 'gangster', kind: 'glow', label: 'Gangster', category: 'special', color: '#ffa24a', icon: 'sparkle' },
  { id: 'asia', kind: 'grad', label: 'Asia', category: 'special', color: '#00c6ff', colorB: '#0072ff', icon: 'coin' },
  { id: 'loyal', kind: 'grad', label: 'Loyal', category: 'special', color: '#ff4f6d', colorB: '#ffb347', icon: 'heart' },
  { id: 'simp', kind: 'pixel', label: 'Simp in Denial', category: 'special', color: '#ff5c7a' },
  { id: 'lovely', kind: 'script', label: 'Lovely', category: 'special', color: '#ffb7d5', icon: 'flower' },
  { id: 'hazard', kind: 'stripe', label: 'Hazard', category: 'special', color: '#a8730f' },

  // Level Badges
  { id: 'lvl_100', kind: 'lvl', label: 'Level 100', category: 'level', color: '#e0a800', levelNum: '100' },
  { id: 'lvl_50', kind: 'lvl', label: 'Level 50', category: 'level', color: '#e07a00', levelNum: '50' },
  { id: 'lvl_30', kind: 'lvl', label: 'Level 30', category: 'level', color: '#d0104f', levelNum: '30' },
  { id: 'lvl_10', kind: 'lvl', label: 'Level 10', category: 'level', color: '#7a1fa2', levelNum: '10' },
  { id: 'lvl_1', kind: 'lvl', label: 'Level 1', category: 'level', color: '#4b1d8f', levelNum: '1' },
];

export const AVATAR_DECOS: { id: AvatarDecoId; label: string }[] = [
  { id: 'sparkle', label: 'Sparkle' },
  { id: 'flower', label: 'Blossom' },
  { id: 'crown', label: 'Crown' },
  { id: 'moon', label: 'Crescent' },
  { id: 'gem', label: 'Gem' },
  { id: 'heart', label: 'Heart' },
];

const VALID_NAME_IDS = new Set(NAME_STYLES.map((s) => s.id));
const VALID_THEME_IDS = new Set<ProfileThemeId>(PROFILE_THEMES.map((t) => t.id));
const VALID_SHAPE_IDS = new Set<ContainerShapeId>(CONTAINER_SHAPES.map((s) => s.id));
const VALID_TAG_IDS = new Set(GOLD_TAGS.map((t) => t.id));
const VALID_DECOS = new Set<AvatarDecoId>(AVATAR_DECOS.map((d) => d.id));

export function getNameStyleById(id?: string | null): NameStyleDef | undefined {
  if (!id) return undefined;
  return NAME_STYLES.find((s) => s.id === id);
}

export function getProfileThemeById(id?: string | null): ProfileThemeDef {
  return PROFILE_THEMES.find((t) => t.id === id) ?? PROFILE_THEMES[0];
}

export function getContainerShapeById(id?: string | null): ContainerShapeDef {
  return CONTAINER_SHAPES.find((s) => s.id === id) ?? CONTAINER_SHAPES[0];
}

export function getGoldTagById(id?: string | null): GoldTagDef | undefined {
  if (!id) return undefined;
  return GOLD_TAGS.find((t) => t.id === id);
}

export const OWNER_DEFAULT_TAG_IDS = ['celestial', 'active', 'royal', 'support', 'supreme'] as const;
export const MOD_DEFAULT_TAG_IDS = ['moderator', 'staff', 'support', 'updates'] as const;
export const TOP_TEN_TAG_IDS = ['veteran', 'mythic'] as const;
export const FREE_PLAYER_TAG_IDS = ['hunter', 'elite'] as const;

const OWNER_ONLY_TAG_IDS = new Set<string>(['celestial', 'royal']);
const MOD_ONLY_TAG_IDS = new Set<string>(['moderator', 'staff', 'support', 'updates']);
const TOP_TEN_ONLY_TAG_IDS = new Set<string>(['veteran', 'mythic']);
const OWNER_HANDLES = new Set<string>(['nieves', 'nieves1']);

export interface PlayerRoleInput {
  role?: string | null;
  isMod?: boolean;
  isAdmin?: boolean;
  isOwner?: boolean;
  isStaff?: boolean;
  isTopTen?: boolean;
  premiumActive?: boolean;
  level?: number;
  title?: string | null;
  handle?: string | null;
  name?: string | null;
  rankings?: Record<string, { position?: number } | undefined> | null;
  badges?: Array<{ id?: string; name?: string }> | null;
}

export interface PlayerAccessTier {
  isOwner: boolean;
  isMod: boolean;
  isTopTen: boolean;
  isPremium: boolean;
}

export function isPlayerInTopTen(
  rankings?: Record<string, { position?: number } | undefined> | null,
  directPosition?: number | null
): boolean {
  if (typeof directPosition === 'number' && directPosition >= 1 && directPosition <= 10) {
    return true;
  }
  if (!rankings || typeof rankings !== 'object') return false;
  return Object.values(rankings).some(
    (r) => Boolean(r && typeof r.position === 'number' && r.position >= 1 && r.position <= 10)
  );
}

export function resolvePlayerAccessTier(input: PlayerRoleInput): PlayerAccessTier {
  const roleLower = (input.role ?? '').trim().toLowerCase();
  const handleLower = (input.handle ?? '').trim().replace(/^@/, '').toLowerCase();
  const nameLower = (input.name ?? '').trim().toLowerCase();
  const hasOwnerBadge = Array.isArray(input.badges)
    ? input.badges.some((b) => ['owner', 'founder', 'admin'].includes((b?.id ?? b?.name ?? '').toLowerCase()))
    : false;
  const hasModBadge = Array.isArray(input.badges)
    ? input.badges.some((b) => ['mod', 'moderator', 'staff'].includes((b?.id ?? b?.name ?? '').toLowerCase()))
    : false;

  const isOwner = Boolean(
    input.isAdmin ||
      input.isOwner ||
      roleLower === 'owner' ||
      roleLower === 'admin' ||
      roleLower === 'founder' ||
      hasOwnerBadge ||
      OWNER_HANDLES.has(handleLower) ||
      OWNER_HANDLES.has(nameLower)
  );

  const isMod =
    !isOwner &&
    Boolean(
      input.isMod ||
        input.isStaff ||
        roleLower === 'mod' ||
        roleLower === 'moderator' ||
        roleLower === 'staff' ||
        roleLower === 'support' ||
        roleLower === 'helper' ||
        hasModBadge
    );

  const isTopTen = Boolean(input.isTopTen || isPlayerInTopTen(input.rankings));
  const isPremium = Boolean(input.premiumActive);

  return { isOwner, isMod, isTopTen, isPremium };
}

export function canCustomizeCosmetics(premiumActive?: boolean, isOwner?: boolean): boolean {
  return Boolean(premiumActive || isOwner);
}

export function canUseGoldTag(
  tagId: string,
  access: PlayerAccessTier
): { allowed: boolean; lockLabel?: string } {
  if (OWNER_ONLY_TAG_IDS.has(tagId)) {
    return access.isOwner ? { allowed: true } : { allowed: false, lockLabel: 'Owner Only' };
  }
  if (MOD_ONLY_TAG_IDS.has(tagId)) {
    return access.isOwner || access.isMod
      ? { allowed: true }
      : { allowed: false, lockLabel: 'Mods Only' };
  }
  if (TOP_TEN_ONLY_TAG_IDS.has(tagId)) {
    return access.isOwner || access.isTopTen
      ? { allowed: true }
      : { allowed: false, lockLabel: 'Top 10 Only' };
  }
  if (access.isOwner || access.isMod || access.isPremium) {
    return { allowed: true };
  }
  if (tagId === 'hunter' || tagId === 'elite') {
    return { allowed: true };
  }
  return { allowed: false, lockLabel: 'Premium' };
}

export function getDefaultTagsForAccess(access: PlayerAccessTier): string[] {
  if (access.isOwner) {
    return [...OWNER_DEFAULT_TAG_IDS];
  }
  if (access.isMod) {
    return [...MOD_DEFAULT_TAG_IDS];
  }
  if (!access.isPremium) {
    return access.isTopTen
      ? [...FREE_PLAYER_TAG_IDS, ...TOP_TEN_TAG_IDS]
      : [...FREE_PLAYER_TAG_IDS];
  }
  return access.isTopTen ? ['vip', 'veteran', 'mythic'] : ['vip', 'supreme'];
}

export function sanitizePlayerCosmetics(
  raw: Partial<PlayerCosmetics> | null | undefined,
  access?: PlayerAccessTier
): PlayerCosmetics {
  const input = raw && typeof raw === 'object' ? raw : {};
  const nameStyleId =
    typeof input.nameStyleId === 'string' && VALID_NAME_IDS.has(input.nameStyleId)
      ? input.nameStyleId
      : DEFAULT_PLAYER_COSMETICS.nameStyleId;
  const profileThemeId =
    typeof input.profileThemeId === 'string' && VALID_THEME_IDS.has(input.profileThemeId as ProfileThemeId)
      ? (input.profileThemeId as ProfileThemeId)
      : DEFAULT_PLAYER_COSMETICS.profileThemeId;
  const containerShapeId =
    typeof input.containerShapeId === 'string' && VALID_SHAPE_IDS.has(input.containerShapeId as ContainerShapeId)
      ? (input.containerShapeId as ContainerShapeId)
      : DEFAULT_PLAYER_COSMETICS.containerShapeId;
  const avatarDeco =
    typeof input.avatarDeco === 'string' && VALID_DECOS.has(input.avatarDeco as AvatarDecoId)
      ? (input.avatarDeco as AvatarDecoId)
      : DEFAULT_PLAYER_COSMETICS.avatarDeco;
  const rawTags = Array.isArray(input.tagIds)
    ? input.tagIds
    : access
      ? getDefaultTagsForAccess(access)
      : DEFAULT_PLAYER_COSMETICS.tagIds;
  const maxTags = access?.isOwner ? 5 : access?.isMod ? 4 : 3;
  const seenTags = new Set<string>();
  const tagIds: string[] = [];
  for (const t of rawTags) {
    if (
      typeof t === 'string' &&
      VALID_TAG_IDS.has(t) &&
      !seenTags.has(t) &&
      (!access || canUseGoldTag(t, access).allowed)
    ) {
      seenTags.add(t);
      tagIds.push(t);
      if (tagIds.length >= maxTags) break;
    }
  }
  const statusBubble =
    typeof input.statusBubble === 'string'
      ? input.statusBubble.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60)
      : '';

  return {
    nameStyleId,
    profileThemeId,
    containerShapeId,
    tagIds,
    avatarDeco,
    statusBubble,
    updatedAt: typeof input.updatedAt === 'number' ? input.updatedAt : undefined,
  };
}

export function resolvePlayerRoleBadge(input: PlayerRoleInput): GoldTagDef {
  const access = resolvePlayerAccessTier(input);
  if (access.isOwner) {
    return GOLD_TAGS.find((t) => t.id === 'celestial')!;
  }
  if (access.isMod) {
    return GOLD_TAGS.find((t) => t.id === 'moderator')!;
  }
  if (access.isPremium) {
    return GOLD_TAGS.find((t) => t.id === 'vip')!;
  }
  return GOLD_TAGS.find((t) => t.id === 'hunter')!;
}

const isLegacyDefaultTagSet = (tagIds?: string[] | null): boolean =>
  !tagIds ||
  tagIds.length === 0 ||
  (tagIds.length === 2 && tagIds[0] === 'vip' && tagIds[1] === 'supreme');

export function resolveInitialTagsForDraft(
  access: PlayerAccessTier,
  savedTagIds?: string[] | null
): string[] {
  if ((access.isOwner || access.isMod) && isLegacyDefaultTagSet(savedTagIds)) {
    return getDefaultTagsForAccess(access);
  }
  if (Array.isArray(savedTagIds) && savedTagIds.length > 0) {
    const filtered = savedTagIds.filter((id) => VALID_TAG_IDS.has(id) && canUseGoldTag(id, access).allowed);
    if (filtered.length > 0) return filtered;
  }
  return getDefaultTagsForAccess(access);
}

export function resolveDisplayedProfileTags(
  input: PlayerRoleInput,
  savedTagIds?: string[] | null,
  hasSavedCosmetics?: boolean
): GoldTagDef[] {
  const access = resolvePlayerAccessTier(input);
  let targetIds: string[];

  if (access.isOwner) {
    if (hasSavedCosmetics && !isLegacyDefaultTagSet(savedTagIds)) {
      const permitted = (savedTagIds ?? []).filter(
        (id) => VALID_TAG_IDS.has(id) && canUseGoldTag(id, access).allowed
      );
      targetIds = permitted.length > 0 ? permitted.slice(0, 5) : [...OWNER_DEFAULT_TAG_IDS];
    } else {
      targetIds = [...OWNER_DEFAULT_TAG_IDS];
    }
  } else if (access.isMod) {
    if (hasSavedCosmetics && !isLegacyDefaultTagSet(savedTagIds)) {
      const permitted = (savedTagIds ?? []).filter(
        (id) => VALID_TAG_IDS.has(id) && canUseGoldTag(id, access).allowed
      );
      const merged = permitted.includes('moderator') ? permitted : ['moderator', ...permitted];
      targetIds = merged.slice(0, 4);
    } else {
      targetIds = [...MOD_DEFAULT_TAG_IDS];
    }
  } else if (!access.isPremium) {
    targetIds = access.isTopTen
      ? [...FREE_PLAYER_TAG_IDS, ...TOP_TEN_TAG_IDS]
      : [...FREE_PLAYER_TAG_IDS];
  } else {
    const roleTagId = 'vip';
    if (hasSavedCosmetics && Array.isArray(savedTagIds) && savedTagIds.length > 0) {
      const permitted = savedTagIds.filter(
        (id) => id !== roleTagId && VALID_TAG_IDS.has(id) && canUseGoldTag(id, access).allowed
      );
      targetIds = [roleTagId, ...permitted.slice(0, 3)];
    } else {
      targetIds = access.isTopTen ? [roleTagId, ...TOP_TEN_TAG_IDS] : [roleTagId, 'supreme'];
    }
  }

  const out: GoldTagDef[] = [];
  const seen = new Set<string>();
  for (const id of targetIds) {
    if (seen.has(id)) continue;
    const def = getGoldTagById(id);
    if (def) {
      seen.add(id);
      out.push(def);
    }
  }
  return out;
}

export function resolveLevelTag(level: number): GoldTagDef {
  if (level >= 100) return { id: 'dyn_lvl', kind: 'lvl', label: `Level ${level}`, category: 'level', levelNum: String(level) };
  if (level >= 50) return { id: 'dyn_lvl', kind: 'lvl', label: `Level ${level}`, category: 'level', color: '#e07a00', levelNum: String(level) };
  if (level >= 30) return { id: 'dyn_lvl', kind: 'lvl', label: `Level ${level}`, category: 'level', color: '#d0104f', levelNum: String(level) };
  if (level >= 10) return { id: 'dyn_lvl', kind: 'lvl', label: `Level ${level}`, category: 'level', color: '#7a1fa2', levelNum: String(level) };
  return { id: 'dyn_lvl', kind: 'lvl', label: `Level ${Math.max(1, level)}`, category: 'level', color: '#4b1d8f', levelNum: String(Math.max(1, level)) };
}

export function getEffectivePlayerCosmetics(
  uid: string | undefined | null,
  premiumActive: boolean,
  storedMap: Record<string, PlayerCosmetics> | undefined,
  isOwner?: boolean
): PlayerCosmetics | null {
  if (!premiumActive && !isOwner) return null;
  if (uid && storedMap && storedMap[uid]) {
    return sanitizePlayerCosmetics(storedMap[uid]);
  }
  return DEFAULT_PLAYER_COSMETICS;
}

export function resolveActiveAppTheme(
  signedIn: boolean,
  premiumActive: boolean,
  uid: string | undefined | null,
  storedMap: Record<string, PlayerCosmetics> | undefined,
  previewTheme?: ProfileThemeId | null,
  isOwner?: boolean,
  allowGuestPreview = false
): ProfileThemeId {
  if (allowGuestPreview && previewTheme && VALID_THEME_IDS.has(previewTheme)) {
    return previewTheme;
  }
  if (!signedIn || (!premiumActive && !isOwner)) return 'gold';
  if (previewTheme && VALID_THEME_IDS.has(previewTheme)) {
    return previewTheme;
  }
  return getEffectivePlayerCosmetics(uid, premiumActive, storedMap, isOwner)?.profileThemeId ?? 'gold';
}
