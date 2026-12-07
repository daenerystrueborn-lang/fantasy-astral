export type ElementType = 'fire' | 'water' | 'grass' | 'elec';

export interface MonsterEntry {
  id: number;
  dexId: number;
  name: string;
  element: ElementType;
  level: number;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  role: string;
}

export interface CharacterAbility {
  name: string;
  flavor?: string;
}

export interface CharacterEntry {
  id: string;
  name: string;
  emoji?: string;
  rarity: string;
  stars: number;
  tag?: string | null;
  atkType?: 'str' | 'int' | 'agi';
  atk?: number;
  def?: number;
  agi?: number;
  ability: string;
  abilityFlavor: string;
  description: string;
  image: string;
  seasonId?: string | null;
  characterTier?: string | null;
  exclusive?: boolean;
  claimed?: boolean;
  claimedBy?: string | null;
  claimedByYou?: boolean;
  locked?: boolean;
  frozen?: boolean;
  unreleased?: boolean;
  spinOnly?: boolean;
  owned?: boolean;
  equipped?: boolean;
  spinCurrency?: 'gems' | 'solars';
  spinCost?: number;
  spinsLeft?: number;
  maxSpins?: number;
  canSpin?: boolean;
}

export interface SeasonTierItem {
  tier: number;
  reached: boolean;
  claimed: boolean;
  freeLabel: string;
  premiumLabel: string;
  freeImage?: string;
  premiumImage?: string;
}

export interface SeasonEntry {
  id: string;
  number: number;
  name: string;
  tag: string;
  description: string;
  durationDays: number;
  tierCount: number;
  currencyLabel: string;
  remainingMs?: number;
  arcs: string[];
  tiers: SeasonTierItem[];
  playerTier?: number;
  playerPoints?: number;
  playerPassXp?: number;
  progressPercent?: number;
}

export interface LeagueMaster {
  stage: number;
  kind: 'gym' | 'elite4' | 'champion';
  name: string;
  title: string;
  specialty: string;
  level: number;
  leadDexId: number;
  teamNames: string[];
  rewardSolars: number;
  rewardGems: number;
  intro: string;
  defeat: string;
}

export type GearSlot = 'weapon' | 'armor' | 'relic' | 'helmet' | 'chest' | 'legs' | 'boots' | 'accessory';

export interface ShopEntry {
  id: string;
  name: string;
  shelfKey: string;
  shelfLabel: string;
  groupLabel?: string;
  type: string;
  slot?: string | null;
  currency: 'gems' | 'solars';
  price: number;
  sellPrice?: number | null;
  levelReq: number;
  rarity: string;
  desc: string;
  effectSummary?: string | null;
  image?: string;
  statBonuses?: Record<string, number> | null;
  damage?: number | null;
  colors: [string, string];
}

export interface PremiumPlan {
  id: string;
  label: string;
  priceNaira: number;
  durationDays: number;
  perDayNaira?: number;
  popular?: boolean;
  perks: string[];
}

export interface GemPackage {
  id: string;
  gems: number;
  priceNaira: number;
  perGemNaira?: number;
}

export interface HunterRank {
  min: number;
  max: number;
  title: string;
  epithet: string;
}

export interface LeaderboardEntry {
  uid: string;
  position: number;
  name: string;
  handle?: string;
  title?: string;
  level: number;
  score: number;
  display: string;
  rankTitle?: string;
  premium?: boolean;
  role?: string;
  isMod?: boolean;
  isStaff?: boolean;
  isAdmin?: boolean;
  accent: string;
  avatarUrl?: string | null;
}

export interface CharacterWielder {
  uid: string;
  name: string;
  level: number;
  avatarUrl?: string | null;
}

export interface CharacterDetailInfo {
  wielderCount: number;
  wielders: CharacterWielder[];
}

export interface PublicPlayerProfile {
  uid: string;
  name: string;
  handle?: string;
  title?: string;
  bio?: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  level: number;
  classId?: string;
  raceId?: string;
  rankTitle?: string;
  rankEpithet?: string;
  xpIntoLevel: number;
  xpForLevel: number;
  xpMaxed?: boolean;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  stats: {
    str: number;
    agi: number;
    int: number;
    def: number;
    lck: number;
  };
  wins: number;
  losses: number;
  fame: number;
  fameDisplay?: string;
  fameTitle?: string;
  deepestFloor: number;
  conquered: number;
  premiumActive: boolean;
  role?: string;
  isMod?: boolean;
  isStaff?: boolean;
  isAdmin?: boolean;
  guildId?: string | null;
  badges?: Array<{ id: string; name: string; emoji?: string; image?: string }>;
  isSelf?: boolean;
  registeredAt?: string;
  equippedCharacter?: {
    id: string;
    name: string;
    rarity?: string;
    ability?: string;
    image?: string;
  } | null;
  rankings?: Record<string, { position: number; of: number }>;
}

export interface BotMetaClass {
  id: string;
  name: string;
  description: string;
  primaryStat?: string;
  school?: string;
}

export interface BotMetaRace {
  id: string;
  name: string;
  description: string;
  passive?: string;
}

export interface BotMetaBoard {
  id: string;
  label: string;
  unit: string;
}

export interface BotMetaInfo {
  botName: string;
  prefix: string;
  botNumber: string | null;
  supportGroupLink: string | null;
  classes: BotMetaClass[];
  races: BotMetaRace[];
  ranks: HunterRank[];
  boards: BotMetaBoard[];
}

export interface PokemonRegion {
  key: string;
  from: number;
  to: number;
}

export interface PokemonStarter {
  dexId: number;
  name: string;
  types: string[];
}

export interface CosmeticPreset {
  id: string;
  name: string;
  url: string;
}

export interface GuildTierInfo {
  id: string;
  name: string;
  rank: number;
  emoji?: string | null;
  blurb?: string;
}

export interface GuildNextTierInfo {
  id: string;
  name: string;
  rank: number;
  treasury: number;
  toGo: number;
}

export interface GuildPerks {
  spoilsPct: number;
  duelSlots: number;
  restPct: number;
}

export interface GuildLeaderSummary {
  id: string;
  name: string;
  level: number;
}

export interface GuildImages {
  banner: string | null;
  pfp: string | null;
  updatedAt?: number;
}

export interface GuildSummary {
  id: string;
  name: string;
  emoji?: string;
  image: string;
  images: GuildImages;
  rank: number;
  power: number;
  memberCount: number;
  leader: GuildLeaderSummary | null;
  tier: GuildTierInfo | null;
  treasury: number;
  donations?: number;
  nextTier: GuildNextTierInfo | null;
  perks: GuildPerks | null;
  description?: string;
  oath?: string;
  tag?: string;
  motd?: { text: string; by?: string; at?: number } | null;
}

export interface GuildRoleInfo {
  id: string;
  name: string;
  emoji?: string;
  min?: number;
}

export interface GuildMember {
  id: string;
  name: string;
  level: number;
  tag?: string;
  role: GuildRoleInfo;
  score: number;
  floors: number;
  donated: number;
  avatarUrl: string | null;
  bannerUrl: string | null;
  joinedAt?: number;
}

export interface GuildBoardStep {
  index: number;
  kind: string;
  label: string;
  done?: boolean;
  progress?: number;
  goal?: number;
}

export interface GuildBoardSlip {
  id: string;
  name: string;
  rank: string;
  rankLabel: string;
  minLevel: number;
  summary: string;
  rewardLabel: string;
  sharedElsewhere?: boolean;
  steps: GuildBoardStep[];
}

export interface GuildActiveJob {
  id?: string;
  name: string;
  rankLabel?: string;
  summary?: string;
  rewardLabel?: string;
  stepIndex?: number;
  progress?: number;
  goal?: number;
  progressLabel?: string;
  completed?: boolean;
  steps: GuildBoardStep[];
}

export interface GuildBoardData {
  dayStart?: number;
  postedCount: number;
  turninCap: number;
  gemCap?: number;
  turninsToday?: number;
  slips: GuildBoardSlip[];
  activeJob?: GuildActiveJob | null;
}

export interface GuildShopItem {
  id: string;
  name: string;
  image: string;
  description: string;
  rarity: string;
  type: string;
  slot?: string | null;
  levelReq: number;
  priceLabel: string;
  buyPrice?: number;
  statBonuses: Record<string, number> | null;
  guildBound?: boolean;
  colors: [string, string];
}

export interface GuildShopData {
  guildId: string;
  guildName: string;
  shopBanner: string;
  items: GuildShopItem[];
}

export interface GuildDetail extends GuildSummary {
  members: GuildMember[];
  board: GuildBoardData | null;
}

export interface MyGuildMemberInfo {
  name?: string;
  level?: number;
  role?: GuildRoleInfo | null;
  score?: number;
  floors?: number;
  donated?: number;
  isLeader: boolean;
  toNextRole: {
    name?: string;
    emoji?: string;
    toGo?: number;
    label?: string;
  } | null;
}

export interface MyGuildResponse {
  guild: GuildSummary | null;
  me: MyGuildMemberInfo | null;
  board: GuildBoardData | null;
  guilds: GuildSummary[];
}

export const DEFAULT_BOT_API_URL = 'https://astral-bot-production-afb0.up.railway.app';

export const PFP_PRESETS: CosmeticPreset[] = [
  { id: 'kim_dokja', name: 'Kim Dokja', url: 'https://i.postimg.cc/sXCs8V2j/Kim-Dokja-GFX-2026-11-03-01-25-18-602889.png' },
  { id: 'yoo_joonghyuk', name: 'Yoo Joonghyuk', url: 'https://i.postimg.cc/DZ6HgF44/Yoo-Joonghyuk-2026-11-03-01-13-52-667346.webp' },
  { id: 'han_sooyoung', name: 'Han Sooyoung', url: 'https://i.postimg.cc/R9DB0dCp/Han-Sooyoung-2026-11-03-01-10-01-156110.webp' },
  { id: 'klein_moretti', name: 'Klein Moretti', url: 'https://i.postimg.cc/Yq00QCGV/02-base-form.jpg' },
  { id: 'rimuru', name: 'Rimuru', url: 'https://i.postimg.cc/W1pBdddx/01-base-form.jpg' },
];

export const BANNER_PRESETS: CosmeticPreset[] = [
  { id: 'king_yato', name: 'Solar Crown', url: 'https://i.ibb.co/cc3q6bHP/King.webp' },
  { id: 'queen_esta', name: 'Eternity Moon', url: 'https://i.ibb.co/KzXLJqJ3/Eternity.webp' },
  { id: 'aizen_above', name: 'Sky Throne', url: 'https://i.ibb.co/jvwH2Qfj/Aizen-Sosuke-The-One-Above-All.jpg' },
  { id: 'gogeta_star', name: 'Starlight Crest', url: 'https://i.ibb.co/20J4NGM7/Una-vittoria-stellata.jpg' },
];

export const HUNTER_RANKS: HunterRank[] = [
  { min: 1, max: 10, title: 'E-Rank Hunter', epithet: 'Newbie' },
  { min: 11, max: 20, title: 'D-Rank Hunter', epithet: 'Awakened' },
  { min: 21, max: 30, title: 'C-Rank Hunter', epithet: 'Rising Talent' },
  { min: 31, max: 40, title: 'B-Rank Hunter', epithet: 'Proven Combatant' },
  { min: 41, max: 50, title: 'A-Rank Hunter', epithet: 'Elite Adventurer' },
  { min: 51, max: 60, title: 'S-Rank Hunter', epithet: 'Peak Power' },
  { min: 61, max: 70, title: 'National Level Hunter', epithet: 'Pillar of a Nation' },
  { min: 71, max: 80, title: 'World Hunter', epithet: 'Global Threat-Class' },
  { min: 81, max: 90, title: 'Monarch', epithet: 'Ruler of Shadows' },
  { min: 91, max: 999, title: 'Shadow Sovereign', epithet: 'Beyond Rank' },
];

export const SINNOH_POKEDEX_SPECIES: MonsterEntry[] = [
  { id: 392, dexId: 392, name: 'Infernape', element: 'fire', level: 42, hp: 76, atk: 104, def: 71, spd: 108, role: 'Starter Ace' },
  { id: 130, dexId: 130, name: 'Gyarados', element: 'water', level: 38, hp: 95, atk: 125, def: 79, spd: 81, role: 'Tidal Sweeper' },
  { id: 407, dexId: 407, name: 'Roserade', element: 'grass', level: 35, hp: 60, atk: 125, def: 65, spd: 90, role: 'Thorn Caster' },
  { id: 462, dexId: 462, name: 'Magnezone', element: 'elec', level: 44, hp: 70, atk: 130, def: 115, spd: 60, role: 'Arc Bastion' },
  { id: 467, dexId: 467, name: 'Magmortar', element: 'fire', level: 40, hp: 75, atk: 125, def: 67, spd: 83, role: 'Caldera Cannon' },
  { id: 350, dexId: 350, name: 'Milotic', element: 'water', level: 46, hp: 95, atk: 100, def: 79, spd: 81, role: 'Champion Wall' },
  { id: 389, dexId: 389, name: 'Torterra', element: 'grass', level: 39, hp: 95, atk: 109, def: 105, spd: 56, role: 'Continent Guard' },
  { id: 405, dexId: 405, name: 'Luxray', element: 'elec', level: 37, hp: 80, atk: 120, def: 79, spd: 70, role: 'Storm Stalker' },
  { id: 448, dexId: 448, name: 'Lucario', element: 'elec', level: 48, hp: 70, atk: 115, def: 70, spd: 90, role: 'Aura Striker' },
  { id: 445, dexId: 445, name: 'Garchomp', element: 'fire', level: 54, hp: 108, atk: 130, def: 95, spd: 102, role: 'Champion Ace' },
  { id: 398, dexId: 398, name: 'Staraptor', element: 'fire', level: 41, hp: 85, atk: 120, def: 70, spd: 100, role: 'Sky Vanguard' },
  { id: 468, dexId: 468, name: 'Togekiss', element: 'grass', level: 45, hp: 85, atk: 120, def: 95, spd: 80, role: 'Jubilee Wing' },
];

export const LEAGUE_MASTERS: LeagueMaster[] = [
  {
    stage: 1,
    kind: 'gym',
    name: 'Roark',
    title: 'Oreburgh Gym Leader',
    specialty: 'Rock',
    level: 14,
    leadDexId: 408,
    teamNames: ['Geodude', 'Onix', 'Cranidos'],
    rewardSolars: 500,
    rewardGems: 0,
    intro: 'So you want to test your mettle against stone. Show me what you dig up.',
    defeat: 'Impressive. Your resolve cuts deeper than any pickaxe of mine.',
  },
  {
    stage: 2,
    kind: 'gym',
    name: 'Gardenia',
    title: 'Eterna Gym Leader',
    specialty: 'Grass',
    level: 20,
    leadDexId: 407,
    teamNames: ['Turtwig', 'Cherubi', 'Roserade'],
    rewardSolars: 700,
    rewardGems: 0,
    intro: 'Grass grows over the strongest ruins. Ready to test your roots?',
    defeat: 'You uprooted me completely. Well earned, challenger.',
  },
  {
    stage: 3,
    kind: 'gym',
    name: 'Maylene',
    title: 'Veilstone Gym Leader',
    specialty: 'Fighting',
    level: 26,
    leadDexId: 448,
    teamNames: ['Meditite', 'Machoke', 'Lucario'],
    rewardSolars: 900,
    rewardGems: 0,
    intro: 'Let us bow, and then let us not hold back. I want your very best.',
    defeat: 'That last blow, I felt it in my spirit. Thank you for the fight.',
  },
  {
    stage: 4,
    kind: 'gym',
    name: 'Crasher Wake',
    title: 'Pastoria Gym Leader',
    specialty: 'Water',
    level: 32,
    leadDexId: 130,
    teamNames: ['Gyarados', 'Quagsire', 'Floatzel'],
    rewardSolars: 1100,
    rewardGems: 1,
    intro: 'Here comes the tidal wave! Do you think you can ride it out?',
    defeat: 'The tide turned on me. A magnificent current you have.',
  },
  {
    stage: 8,
    kind: 'gym',
    name: 'Volkner',
    title: 'Sunyshore Gym Leader',
    specialty: 'Electric',
    level: 56,
    leadDexId: 462,
    teamNames: ['Jolteon', 'Luxray', 'Magnezone'],
    rewardSolars: 2200,
    rewardGems: 2,
    intro: 'I was bored of easy wins. Give me a battle worth remembering.',
    defeat: 'There it is. That spark reminded me why I love this.',
  },
  {
    stage: 11,
    kind: 'elite4',
    name: 'Flint',
    title: 'Elite Four',
    specialty: 'Fire',
    level: 70,
    leadDexId: 392,
    teamNames: ['Infernape', 'Magmortar', 'Heatmor', 'Heatran'],
    rewardSolars: 3800,
    rewardGems: 3,
    intro: 'My Pokemon burn with everything I have. Do not get scorched.',
    defeat: 'You put out my flames without flinching. That takes real heat.',
  },
  {
    stage: 13,
    kind: 'champion',
    name: 'Cynthia',
    title: 'Sinnoh Champion',
    specialty: 'Versatile',
    level: 80,
    leadDexId: 445,
    teamNames: ['Spiritomb', 'Roserade', 'Gastrodon', 'Lucario', 'Milotic', 'Garchomp'],
    rewardSolars: 10000,
    rewardGems: 5,
    intro: 'I have waited at the summit for someone like you. Give me everything.',
    defeat: 'You are, without question, a Champion.',
  },
];

export const RARITY_COLORS: Record<string, [string, string]> = {
  mythic: ['#f472b6', '#2e081c'],
  legendary: ['#ddae3c', '#291c04'],
  epic: ['#9b6bff', '#1c0f38'],
  rare: ['#38bdf8', '#092233'],
  uncommon: ['#34d399', '#08291d'],
  common: ['#9a9283', '#161412'],
};
