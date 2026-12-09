import { type CharacterEntry, type GuildActiveJob, type GuildBoardData, type GuildBoardSlip, type GuildSummary } from '../data/botData';
import { cleanServerText, resolveItemArtUrl, safeNumber, sanitizePlayerSettings, type InventoryStack, type PlayerState, type QuestProgressItem } from '../engine/gameRules';

export function mapCharacterRecord(raw: Record<string, any>, apiBase: string): CharacterEntry {
  const abilityObj = raw.ability && typeof raw.ability === 'object' ? raw.ability : null;
  const abilityName = cleanServerText(
    abilityObj?.name ?? (typeof raw.ability === 'string' ? raw.ability : ''),
    'Unique Trait'
  );
  const abilityFlavor = cleanServerText(abilityObj?.flavor ?? raw.abilityFlavor, '');
  const rarity = cleanServerText(raw.rarity, 'kindled').toLowerCase();
  const claimed = Boolean(raw.claimed || raw.claimedBy);
  const locked = Boolean(raw.locked ?? raw.frozen);
  const unreleased = Boolean(raw.unreleased);
  const owned = Boolean(raw.owned);
  const spinsLeft = raw.spinsLeft != null ? safeNumber(raw.spinsLeft, 0) : undefined;
  return {
    id: String(raw.id ?? ''),
    name: cleanServerText(raw.name, 'Character'),
    emoji: typeof raw.emoji === 'string' ? raw.emoji : undefined,
    rarity,
    stars: safeNumber(raw.stars, 3),
    tag: typeof raw.tag === 'string' ? raw.tag : null,
    atkType: raw.atkType === 'int' || raw.atkType === 'agi' ? raw.atkType : 'str',
    atk: raw.statBonuses?.atk != null ? safeNumber(raw.statBonuses.atk, 0) : undefined,
    def: raw.statBonuses?.def != null ? safeNumber(raw.statBonuses.def, 0) : undefined,
    agi: raw.statBonuses?.agi != null ? safeNumber(raw.statBonuses.agi, 0) : undefined,
    ability: abilityName,
    abilityFlavor,
    description: cleanServerText(raw.description, ''),
    image: resolveItemArtUrl(raw.image ?? raw.spinImage ?? raw.infoImage, apiBase),
    seasonId: typeof raw.seasonId === 'string' ? raw.seasonId : null,
    characterTier: typeof raw.characterTier === 'string' ? raw.characterTier : null,
    exclusive: Boolean(raw.exclusive),
    spinOnly: Boolean(raw.spinOnly),
    claimed,
    claimedBy: typeof raw.claimedBy === 'string' ? raw.claimedBy : null,
    claimedByYou: Boolean(raw.claimedByYou),
    locked,
    frozen: Boolean(raw.frozen),
    unreleased,
    owned,
    equipped: Boolean(raw.equipped),
    spinCurrency: raw.currency === 'solars' ? 'solars' : 'gems',
    spinCost:
      raw.cost != null
        ? safeNumber(raw.cost, 0)
        : raw.mondPrice != null
          ? safeNumber(raw.mondPrice, 0)
          : undefined,
    spinsLeft,
    maxSpins: raw.maxSpins != null ? safeNumber(raw.maxSpins, 0) : undefined,
    canSpin:
      Boolean(raw.canSpin) &&
      !claimed &&
      !locked &&
      !unreleased &&
      !owned &&
      (spinsLeft == null || spinsLeft > 0),
  };
}

export function mapPlayerToPatch(p: Record<string, any>, apiBase: string): Partial<PlayerState> {
  const wallet = p.wallet && typeof p.wallet === 'object' ? p.wallet : {};
  const xpProgress = p.xpProgress && typeof p.xpProgress === 'object' ? p.xpProgress : {};
  const fameObj = p.fame && typeof p.fame === 'object' ? p.fame : null;
  const record = p.record && typeof p.record === 'object' ? p.record : {};
  const statsObj = p.stats && typeof p.stats === 'object' ? p.stats : {};
  const staminaObj = p.stamina && typeof p.stamina === 'object' ? p.stamina : {};

  const invRaw: Array<Record<string, any>> = Array.isArray(p.inventory) ? p.inventory : [];
  const inventory: InventoryStack[] = invRaw
    .filter((item): item is Record<string, any> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id ?? item.itemId ?? ''),
      instanceId: item.instanceId ? String(item.instanceId) : item.id ? String(item.id) : undefined,
      name: cleanServerText(item.name, String(item.id ?? 'Item')),
      type: cleanServerText(item.type, 'item').toLowerCase(),
      slot: typeof item.slot === 'string' ? item.slot : null,
      rarity: cleanServerText(item.rarity, 'common').toLowerCase(),
      qty: Math.max(1, safeNumber(item.qty ?? item.quantity, 1)),
      sellPrice:
        item.sellPrice != null
          ? safeNumber(item.sellPrice, 0)
          : item.salePrice != null
            ? safeNumber(item.salePrice, 0)
            : null,
      description: cleanServerText(item.description ?? item.desc, ''),
      image: resolveItemArtUrl(item.image ?? item.icon, apiBase),
      statBonuses: item.statBonuses && typeof item.statBonuses === 'object' ? item.statBonuses : null,
    }));

  const equippedGear: Record<string, InventoryStack | null> = {};
  if (p.equipment && typeof p.equipment === 'object') {
    const rawSlots = p.equipment.slots && typeof p.equipment.slots === 'object' ? p.equipment.slots : p.equipment;
    for (const [slotKey, val] of Object.entries(rawSlots)) {
      if (val && typeof val === 'object') {
        const it = val as Record<string, any>;
        equippedGear[slotKey] = {
          id: String(it.id ?? ''),
          instanceId: it.instanceId ? String(it.instanceId) : undefined,
          name: cleanServerText(it.name, slotKey),
          type: cleanServerText(it.type, 'gear').toLowerCase(),
          slot: slotKey,
          rarity: cleanServerText(it.rarity, 'common').toLowerCase(),
          qty: 1,
          image: resolveItemArtUrl(it.image ?? it.icon, apiBase),
          statBonuses: it.statBonuses && typeof it.statBonuses === 'object' ? it.statBonuses : null,
        };
      } else {
        equippedGear[slotKey] = null;
      }
    }
  }

  return {
    signedIn: true,
    needsRegistration: false,
    uid: typeof p.uid === 'string' ? p.uid : undefined,
    level: Math.max(1, safeNumber(p.level, 1)),
    solars: safeNumber(wallet.solars ?? p.solars, 0),
    gems: safeNumber(wallet.gems ?? p.gems, 0),
    vault: safeNumber(wallet.vault ?? p.vault, 0),
    xp: safeNumber(p.xp ?? xpProgress.intoLevel, 0),
    xpIntoLevel: safeNumber(xpProgress.intoLevel, 0),
    xpForLevel: Math.max(1, safeNumber(xpProgress.forLevel, 100)),
    xpToNext: safeNumber(xpProgress.xpToNext, 0),
    hp: safeNumber(p.hp, 100),
    maxHp: Math.max(1, safeNumber(p.maxHp, 100)),
    mp: safeNumber(p.mp, 0),
    maxMp: Math.max(1, safeNumber(p.maxMp, 100)),
    stamina: safeNumber(staminaObj.current ?? p.stamina, 0),
    maxStamina: Math.max(1, safeNumber(staminaObj.max, 100)),
    fame: safeNumber(fameObj ? fameObj.value : p.fame, 0),
    fameTitle: fameObj?.tier?.title ? cleanServerText(fameObj.tier.title) : undefined,
    wins: safeNumber(record.wins ?? p.wins, 0),
    losses: safeNumber(record.losses ?? p.losses, 0),
    premiumActive: Boolean(p.premium?.active ?? p.premium),
    title: typeof p.title === 'string' && p.title.trim() ? cleanServerText(p.title) : undefined,
    role: typeof p.role === 'string' ? cleanServerText(p.role) : undefined,
    isMod: Boolean(p.isMod ?? p.mod),
    isStaff: Boolean(p.isStaff ?? p.staff),
    isAdmin: Boolean(p.isAdmin ?? p.admin ?? p.isOwner ?? p.owner ?? p.founder),
    guildId: typeof p.guildId === 'string' ? p.guildId : null,
    rankTitle: p.rank?.title ? cleanServerText(p.rank.title) : undefined,
    stats: {
      str: safeNumber(statsObj.str, 0),
      agi: safeNumber(statsObj.agi, 0),
      int: safeNumber(statsObj.int, 0),
      def: safeNumber(statsObj.def, 0),
      lck: safeNumber(statsObj.lck, 0),
    },
    inventory,
    equippedGear,
    seasonXp: safeNumber(p.season?.passXp ?? p.seasonXp, 0),
    seasonPoints: safeNumber(p.seasonPoints ?? p.season?.points, 0),
    ownedCharacters: Array.isArray(p.ownedCharacters)
      ? p.ownedCharacters.map((c: any) => (typeof c === 'string' ? c : String(c?.id ?? ''))).filter(Boolean)
      : [],
    equippedCharacter:
      typeof p.equippedCharacter === 'string'
        ? p.equippedCharacter
        : p.equippedCharacter?.id
          ? String(p.equippedCharacter.id)
          : null,
    pfpUrl: (() => {
      const rawAvatar =
        p.avatarUrl ?? p.pfpUrl ?? p.pfp ?? p.avatar ?? p.selectedPfp ?? p.profile?.avatarUrl;
      return typeof rawAvatar === 'string' && rawAvatar.trim()
        ? resolveItemArtUrl(rawAvatar, apiBase)
        : null;
    })(),
    bannerUrl: (() => {
      const rawBanner =
        p.bannerUrl ?? p.banner ?? p.selectedBanner ?? p.profile?.bannerUrl;
      return typeof rawBanner === 'string' && rawBanner.trim()
        ? resolveItemArtUrl(rawBanner, apiBase)
        : null;
    })(),
    settings: sanitizePlayerSettings({
      name: cleanServerText(p.name, 'Adventurer'),
      handle: cleanServerText(p.username ?? p.handle, ''),
      bio: cleanServerText(p.bio, ''),
      sfx: true,
      volume: 70,
      displayTheme: 'dark',
      reduceMotion: false,
      botApiUrl: apiBase,
    }),
  };
}

/* ────────────────────────────── AUTH FLOW ───────────────────────────────── */

export function mapQuestsPayload(raw: Record<string, any> | null | undefined): QuestProgressItem[] {
  if (!raw) return [];
  const rawList = Array.isArray(raw.quests)
    ? raw.quests
    : Array.isArray(raw.daily)
      ? [...raw.daily, ...(raw.weekly ?? [])]
      : [];
  return rawList.map((q: Record<string, any>) => ({
    id: String(q.id ?? ''),
    name: cleanServerText(q.name ?? q.title, 'Quest'),
    desc: cleanServerText(q.description ?? q.desc, ''),
    track: cleanServerText(q.track ?? q.period, 'daily'),
    current: Number(q.progress ?? q.current ?? 0),
    goal: Number(q.goal ?? q.target ?? 1),
    claimed: Boolean(q.claimed),
    ready: Boolean(q.ready ?? (!q.claimed && Number(q.progress ?? 0) >= Number(q.goal ?? 1))),
    rewardLabel: cleanServerText(q.rewardLabel, ''),
  }));
}

export function mapGuildSummary(raw: Record<string, any>, apiBase: string, idx = 0): GuildSummary {
  const id = String(raw.id ?? '');
  const rawImage =
    typeof raw.image === 'string' && raw.image.trim()
      ? raw.image
      : `/api/guilds/${encodeURIComponent(id)}/image`;
  const rawBanner =
    typeof raw.images?.banner === 'string' && raw.images.banner.trim()
      ? raw.images.banner
      : null;
  const rawPfp =
    typeof raw.images?.pfp === 'string' && raw.images.pfp.trim()
      ? raw.images.pfp
      : null;

  return {
    id,
    name: cleanServerText(raw.name, id || 'Guild'),
    emoji: typeof raw.emoji === 'string' ? raw.emoji : undefined,
    image: resolveItemArtUrl(rawImage, apiBase),
    images: {
      banner: rawBanner ? resolveItemArtUrl(rawBanner, apiBase) : null,
      pfp: rawPfp ? resolveItemArtUrl(rawPfp, apiBase) : null,
      updatedAt: raw.images?.updatedAt != null ? Number(raw.images.updatedAt) : undefined,
    },
    rank: raw.rank != null ? safeNumber(raw.rank, 0) : idx >= 0 ? idx + 1 : 0,
    power: safeNumber(raw.power, 0),
    memberCount: safeNumber(raw.memberCount, Array.isArray(raw.members) ? raw.members.length : 0),
    leader:
      raw.leader && typeof raw.leader === 'object'
        ? {
            id: String(raw.leader.id ?? ''),
            name: cleanServerText(raw.leader.name, 'Guild Leader'),
            level: Math.max(1, safeNumber(raw.leader.level, 1)),
          }
        : null,
    tier:
      raw.tier && typeof raw.tier === 'object'
        ? {
            id: String(raw.tier.id ?? ''),
            name: cleanServerText(raw.tier.name, 'Outpost'),
            rank: safeNumber(raw.tier.rank, 0),
            emoji: typeof raw.tier.emoji === 'string' ? raw.tier.emoji : null,
            blurb: typeof raw.tier.blurb === 'string' ? cleanServerText(raw.tier.blurb) : undefined,
          }
        : null,
    treasury: safeNumber(raw.treasury, 0),
    donations: raw.donations != null ? safeNumber(raw.donations, 0) : undefined,
    nextTier:
      raw.nextTier && typeof raw.nextTier === 'object'
        ? {
            id: String(raw.nextTier.id ?? ''),
            name: cleanServerText(raw.nextTier.name, 'Next Tier'),
            rank: safeNumber(raw.nextTier.rank, 0),
            treasury: safeNumber(raw.nextTier.treasury, 0),
            toGo: safeNumber(raw.nextTier.toGo, 0),
          }
        : null,
    perks:
      raw.perks && typeof raw.perks === 'object'
        ? {
            spoilsPct: safeNumber(raw.perks.spoilsPct, 0),
            duelSlots: safeNumber(raw.perks.duelSlots, 0),
            restPct: safeNumber(raw.perks.restPct, 0),
          }
        : null,
    description: typeof raw.description === 'string' ? cleanServerText(raw.description) : undefined,
    oath: typeof raw.oath === 'string' ? cleanServerText(raw.oath) : undefined,
    tag: typeof raw.tag === 'string' ? cleanServerText(raw.tag) : undefined,
    motd:
      raw.motd && typeof raw.motd === 'object' && typeof raw.motd.text === 'string'
        ? {
            text: cleanServerText(raw.motd.text),
            by: typeof raw.motd.by === 'string' ? raw.motd.by : undefined,
            at: raw.motd.at != null ? safeNumber(raw.motd.at, 0) : undefined,
          }
        : null,
  };
}

export function mapGuildSlip(raw: Record<string, any>): GuildBoardSlip {
  const rewardObj = raw.reward && typeof raw.reward === 'object' ? raw.reward : null;
  const fallbackRewardParts: string[] = [];
  if (rewardObj?.solars) fallbackRewardParts.push(`${safeNumber(rewardObj.solars, 0).toLocaleString('en-US')} Solars`);
  if (rewardObj?.fame) fallbackRewardParts.push(`${safeNumber(rewardObj.fame, 0).toLocaleString('en-US')} Fame`);
  if (rewardObj?.gems) fallbackRewardParts.push(`${safeNumber(rewardObj.gems, 0).toLocaleString('en-US')} Gems`);

  return {
    id: String(raw.id ?? ''),
    name: cleanServerText(raw.name, 'Noticeboard Job'),
    rank: cleanServerText(raw.rank, 'copper').toLowerCase(),
    rankLabel: cleanServerText(raw.rankLabel ?? raw.rank, 'Job'),
    minLevel: Math.max(1, safeNumber(raw.minLevel, 1)),
    summary: cleanServerText(raw.summary ?? raw.description, ''),
    rewardLabel: cleanServerText(raw.rewardLabel, fallbackRewardParts.join(' · ') || 'Guild Reward'),
    sharedElsewhere: Boolean(raw.sharedElsewhere),
    steps: Array.isArray(raw.steps)
      ? raw.steps.map((st: Record<string, any>, idx: number) => ({
          index: safeNumber(st.index, idx),
          kind: cleanServerText(st.kind, 'step'),
          label: cleanServerText(st.label, 'Complete task'),
          done: typeof st.done === 'boolean' ? st.done : undefined,
          progress: st.progress != null ? safeNumber(st.progress, 0) : undefined,
          goal: st.goal != null ? safeNumber(st.goal, 0) : undefined,
        }))
      : [],
  };
}

export function mapGuildActiveJob(raw: Record<string, any> | null | undefined): GuildActiveJob | null {
  if (!raw || typeof raw !== 'object') return null;
  const slip = raw.slip && typeof raw.slip === 'object' ? raw.slip : raw;
  const name = cleanServerText(slip.name ?? raw.name, '');
  if (!name) return null;

  const progress =
    raw.progress != null
      ? safeNumber(raw.progress, 0)
      : raw.current != null
        ? safeNumber(raw.current, 0)
        : undefined;
  const goal =
    raw.goal != null
      ? safeNumber(raw.goal, 0)
      : raw.target != null
        ? safeNumber(raw.target, 0)
        : undefined;

  return {
    id: typeof slip.id === 'string' ? slip.id : typeof raw.id === 'string' ? raw.id : undefined,
    name,
    rankLabel: cleanServerText(slip.rankLabel ?? slip.rank ?? raw.rankLabel, ''),
    summary: cleanServerText(slip.summary ?? raw.summary, ''),
    rewardLabel: cleanServerText(slip.rewardLabel ?? raw.rewardLabel, ''),
    stepIndex: raw.stepIndex != null ? safeNumber(raw.stepIndex, 0) : undefined,
    progress,
    goal,
    progressLabel: cleanServerText(raw.progressLabel ?? raw.statusLabel, ''),
    completed: Boolean(raw.completed ?? raw.done ?? (goal != null && progress != null && progress >= goal)),
    steps: Array.isArray(slip.steps)
      ? slip.steps.map((st: Record<string, any>, idx: number) => ({
          index: safeNumber(st.index, idx),
          kind: cleanServerText(st.kind, 'step'),
          label: cleanServerText(st.label, 'Step'),
          done: typeof st.done === 'boolean' ? st.done : undefined,
          progress: st.progress != null ? safeNumber(st.progress, 0) : undefined,
          goal: st.goal != null ? safeNumber(st.goal, 0) : undefined,
        }))
      : [],
  };
}

export function mapGuildBoardData(raw: Record<string, any> | null | undefined): GuildBoardData | null {
  if (!raw || typeof raw !== 'object') return null;
  const slips = Array.isArray(raw.slips) ? raw.slips.map(mapGuildSlip) : [];
  const activeRaw = raw.activeJob ?? raw.active ?? raw.job ?? raw.current ?? null;
  return {
    dayStart: raw.dayStart != null ? safeNumber(raw.dayStart, 0) : undefined,
    postedCount: safeNumber(raw.postedCount, slips.length),
    turninCap: Math.max(1, safeNumber(raw.turninCap, 3)),
    gemCap: raw.gemCap != null ? safeNumber(raw.gemCap, 0) : undefined,
    turninsToday: raw.turninsToday != null ? safeNumber(raw.turninsToday, 0) : undefined,
    slips,
    activeJob: mapGuildActiveJob(activeRaw),
  };
}
