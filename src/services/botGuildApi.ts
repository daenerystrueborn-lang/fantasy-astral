import { buildClientCsrfHeaders } from '../engine/sessionPersistence';
import { DEFAULT_BOT_API_URL, RARITY_COLORS, type GuildBoardData, type GuildDetail, type GuildMember, type GuildShopData, type GuildSummary, type MyGuildMemberInfo, type MyGuildResponse } from '../data/botData';
import { resolveAppApiUrl } from '../engine/apiBase';
import { ensureNativeSessionRestored, getAuthToken } from './botSession';
import { cleanServerText, resolveItemArtUrl, safeNumber } from '../engine/gameRules';
import { mapGuildSummary, mapGuildBoardData } from './botMappers';
import { cleanBaseUrl, handleDirectUnauthorized, apiRequest } from './botHttp';

export async function fetchBotGuilds(baseUrl: string): Promise<GuildSummary[]> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<{ guilds?: Array<Record<string, any>> }>(base, '/guilds', {
    auth: false,
  });
  return Array.isArray(res.guilds)
    ? res.guilds.map((g, idx) => mapGuildSummary(g, base, idx))
    : [];
}

export async function fetchBotGuildDetail(baseUrl: string, guildId: string): Promise<GuildDetail> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<Record<string, any>>(
    base,
    `/guilds/${encodeURIComponent(guildId)}`,
    { auth: false }
  );
  const summary = mapGuildSummary(res, base, -1);
  const members: GuildMember[] = Array.isArray(res.members)
    ? res.members.map((m: Record<string, any>) => ({
        id: String(m.id ?? ''),
        name: cleanServerText(m.name, 'Hunter'),
        level: Math.max(1, safeNumber(m.level, 1)),
        tag: typeof m.tag === 'string' ? cleanServerText(m.tag) : undefined,
        role: {
          id: String(m.role?.id ?? 'recruit'),
          name: cleanServerText(m.role?.name, 'Recruit'),
          emoji: typeof m.role?.emoji === 'string' ? m.role.emoji : undefined,
          min: m.role?.min != null ? safeNumber(m.role.min, 0) : undefined,
        },
        score: safeNumber(m.score, 0),
        floors: safeNumber(m.floors, 0),
        donated: safeNumber(m.donated, 0),
        avatarUrl:
          typeof m.avatarUrl === 'string' && m.avatarUrl.trim()
            ? resolveItemArtUrl(m.avatarUrl, base)
            : null,
        bannerUrl:
          typeof m.bannerUrl === 'string' && m.bannerUrl.trim()
            ? resolveItemArtUrl(m.bannerUrl, base)
            : null,
        joinedAt: m.joinedAt != null ? safeNumber(m.joinedAt, 0) : undefined,
      }))
    : [];

  return {
    ...summary,
    members,
    board: mapGuildBoardData(res.board),
  };
}

export async function fetchBotGuildBoard(baseUrl: string, guildId: string): Promise<GuildBoardData> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<Record<string, any>>(
    base,
    `/guilds/${encodeURIComponent(guildId)}/board`,
    { auth: false }
  );
  return (
    mapGuildBoardData(res) ?? {
      postedCount: 0,
      turninCap: 3,
      slips: [],
    }
  );
}

export async function fetchBotGuildShop(baseUrl: string, guildId: string): Promise<GuildShopData> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<Record<string, any>>(
    base,
    `/guilds/${encodeURIComponent(guildId)}/shop`,
    { auth: false }
  );
  const rawBanner =
    typeof res.shopBanner === 'string' && res.shopBanner.trim()
      ? res.shopBanner
      : typeof res.guild?.shopBanner === 'string' && res.guild.shopBanner.trim()
        ? res.guild.shopBanner
        : typeof res.guild?.image === 'string'
          ? res.guild.image
          : `/api/guilds/${encodeURIComponent(guildId)}/image`;

  const items = Array.isArray(res.items)
    ? res.items.map((item: Record<string, any>) => {
        const rarity = cleanServerText(item.rarity, 'common').toLowerCase();
        const buyPrice = item.buyPrice != null ? safeNumber(item.buyPrice, 0) : undefined;
        return {
          id: String(item.id ?? ''),
          name: cleanServerText(item.name, 'Guild Item'),
          image: resolveItemArtUrl(item.image ?? `/assets/items/${item.id}.png`, base),
          description: cleanServerText(item.description, ''),
          rarity,
          type: cleanServerText(item.type, 'equipment').toLowerCase(),
          slot: typeof item.slot === 'string' ? item.slot : null,
          levelReq: Math.max(1, safeNumber(item.levelReq, 1)),
          priceLabel: cleanServerText(
            item.priceLabel,
            buyPrice != null ? `${buyPrice.toLocaleString('en-US')} Solars` : 'Guild Armory'
          ),
          buyPrice,
          statBonuses:
            item.statBonuses && typeof item.statBonuses === 'object' ? item.statBonuses : null,
          guildBound: Boolean(item.guildBound),
          colors: RARITY_COLORS[rarity] ?? RARITY_COLORS.common,
        };
      })
    : [];

  return {
    guildId: String(res.guild?.id ?? guildId),
    guildName: cleanServerText(res.guild?.name, 'Guild Armory'),
    shopBanner: resolveItemArtUrl(rawBanner, base),
    items,
  };
}

export async function fetchBotMyGuild(baseUrl: string): Promise<MyGuildResponse> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<Record<string, any>>(base, '/guilds/me');

  const guild =
    res.guild && typeof res.guild === 'object'
      ? mapGuildSummary(res.guild, base, 0)
      : null;

  let me: MyGuildMemberInfo | null = null;
  if (res.me && typeof res.me === 'object') {
    const rawNext = res.me.toNextRole;
    let toNextRole: MyGuildMemberInfo['toNextRole'] = null;
    if (rawNext && typeof rawNext === 'object') {
      toNextRole = {
        name: cleanServerText(rawNext.name ?? rawNext.role?.name, ''),
        emoji: typeof (rawNext.emoji ?? rawNext.role?.emoji) === 'string'
          ? String(rawNext.emoji ?? rawNext.role?.emoji)
          : undefined,
        toGo:
          rawNext.toGo != null
            ? safeNumber(rawNext.toGo, 0)
            : rawNext.remaining != null
              ? safeNumber(rawNext.remaining, 0)
              : undefined,
        label: typeof rawNext.label === 'string' ? cleanServerText(rawNext.label) : undefined,
      };
    } else if (typeof rawNext === 'number' || typeof rawNext === 'string') {
      toNextRole = { label: String(rawNext) };
    }

    me = {
      name: res.me.name ? cleanServerText(res.me.name) : undefined,
      level: res.me.level != null ? Math.max(1, safeNumber(res.me.level, 1)) : undefined,
      role:
        res.me.role && typeof res.me.role === 'object'
          ? {
              id: String(res.me.role.id ?? ''),
              name: cleanServerText(res.me.role.name, 'Member'),
              emoji: typeof res.me.role.emoji === 'string' ? res.me.role.emoji : undefined,
              min: res.me.role.min != null ? safeNumber(res.me.role.min, 0) : undefined,
            }
          : null,
      score: res.me.score != null ? safeNumber(res.me.score, 0) : undefined,
      floors: res.me.floors != null ? safeNumber(res.me.floors, 0) : undefined,
      donated: res.me.donated != null ? safeNumber(res.me.donated, 0) : undefined,
      isLeader: Boolean(res.me.isLeader),
      toNextRole,
    };
  }

  return {
    guild,
    me,
    board: mapGuildBoardData(res.board),
    guilds: Array.isArray(res.guilds)
      ? res.guilds.map((g: Record<string, any>, idx: number) => mapGuildSummary(g, base, idx))
      : [],
  };
}

/* ────────────────────── PLAYER COSMETICS (DURABLE + CLIENT FALLBACK) ─────── */

export interface GuildChatMessage {
  id: string;
  guildId: string;
  senderUid: string;
  senderName: string;
  senderAvatar?: string;
  body: string;
  replyToId?: string;
  replyToSender?: string;
  replyToSnippet?: string;
  createdAt: number;
}

export async function fetchGuildChatMessages(
  baseUrl: string,
  guildId: string,
  afterTs = 0
): Promise<GuildChatMessage[]> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const qs = afterTs > 0 ? `?after=${encodeURIComponent(String(afterTs))}` : '';
  const res = await fetch(
    resolveAppApiUrl(`/api/guild-chat/${encodeURIComponent(guildId)}${qs}`),
    {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    messages?: GuildChatMessage[];
    error?: string;
  };
  if (res.status === 401) {
    await handleDirectUnauthorized(base);
  }
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || 'Couldn’t load guild chat. Check your connection and try again.');
  }
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function postGuildChatMessage(
  baseUrl: string,
  guildId: string,
  body: string,
  reply?: { replyToId?: string; replyToSender?: string; replyToSnippet?: string }
): Promise<GuildChatMessage> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const targetUrl = resolveAppApiUrl(`/api/guild-chat/${encodeURIComponent(guildId)}`);
  const res = await fetch(targetUrl, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'POST'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
    },
    body: JSON.stringify({
      body,
      ...(reply?.replyToId ? { replyToId: reply.replyToId } : {}),
      ...(reply?.replyToSender ? { replyToSender: reply.replyToSender } : {}),
      ...(reply?.replyToSnippet ? { replyToSnippet: reply.replyToSnippet } : {}),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: GuildChatMessage;
    error?: string;
  };
  if (res.status === 401) {
    await handleDirectUnauthorized(base);
  }
  if (!res.ok || data?.ok === false || !data.message) {
    throw new Error(data?.error || 'Couldn’t send guild message. Check your connection and try again.');
  }
  return data.message;
}

export async function deleteGuildChatMessage(
  baseUrl: string,
  guildId: string,
  messageId: string
): Promise<void> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const targetUrl = resolveAppApiUrl(
    `/api/guild-chat/${encodeURIComponent(guildId)}/${encodeURIComponent(messageId)}`
  );
  const res = await fetch(targetUrl, {
    method: 'DELETE',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'DELETE'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (res.status === 401) {
    await handleDirectUnauthorized(base);
  }
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || 'Couldn’t delete guild message. Check your connection and try again.');
  }
}

export interface GuildBoardPost {
  id: string;
  guildId: string;
  authorUid: string;
  authorName: string;
  authorAvatar?: string;
  title: string;
  caption: string;
  category: 'announcement' | 'raid' | 'event';
  imageUrl?: string;
  createdAt: number;
}

export async function fetchGuildBoardPosts(guildId: string): Promise<GuildBoardPost[]> {
  const res = await fetch(resolveAppApiUrl(`/api/guild-board/${encodeURIComponent(guildId)}`), {
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    posts?: GuildBoardPost[];
  };
  if (!res.ok || data?.ok === false) return [];
  return Array.isArray(data.posts) ? data.posts : [];
}

export async function createGuildBoardPost(
  baseUrl: string,
  guildId: string,
  payload: {
    title: string;
    caption: string;
    category: 'announcement' | 'raid' | 'event';
    imageDataUrl?: string;
    imageUrl?: string;
  }
): Promise<GuildBoardPost> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const targetUrl = resolveAppApiUrl(`/api/guild-board/${encodeURIComponent(guildId)}`);
  const res = await fetch(targetUrl, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'POST'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    post?: GuildBoardPost;
    error?: string;
  };
  if (res.status === 401) {
    await handleDirectUnauthorized(base);
  }
  if (!res.ok || data?.ok === false || !data.post) {
    throw new Error(data?.error || 'Couldn’t post guild notice. Check your connection and try again.');
  }
  return data.post;
}

export async function deleteGuildBoardPost(
  baseUrl: string,
  guildId: string,
  postId: string
): Promise<void> {
  await ensureNativeSessionRestored();
  const base = cleanBaseUrl(baseUrl);
  const targetUrl = resolveAppApiUrl(
    `/api/guild-board/${encodeURIComponent(guildId)}/${encodeURIComponent(postId)}`
  );
  const res = await fetch(targetUrl, {
    method: 'DELETE',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...buildClientCsrfHeaders(targetUrl, 'DELETE'),
      ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
      ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (res.status === 401) {
    await handleDirectUnauthorized(base);
  }
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || 'Couldn’t delete guild notice. Check your connection and try again.');
  }
}
