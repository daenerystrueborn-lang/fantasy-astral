import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  canCustomizeCosmetics,
  resolvePlayerAccessTier,
  sanitizePlayerCosmetics,
  type PlayerAccessTier,
  type PlayerCosmetics,
} from './src/data/goldStylePack.ts';
import {
  buildEmoteUrl,
  formatReplySnippet,
  isAllowedChatImageUrl,
  isValidEmoteId,
  moderateChatText,
  type OnlineEmote,
} from './src/engine/emotes.ts';
import { buildAllowedOrigins, normalizeAllowedOrigin } from './src/engine/apiBase.ts';
import { getInventoryItemKey, type InventoryStack } from './src/engine/gameRules.ts';
import {
  BEARER_COOKIE_NAME,
  buildClearBearerCookie,
  buildPersistentBearerCookie,
  CSRF_HEADER_NAME,
  extractAuthTokenFromPayload,
  extractUpstreamAuthFromRequest,
  hardenUpstreamSetCookie,
  isCookieCsrfRequestAllowed,
  parseCookieHeader,
} from './src/engine/sessionPersistence.ts';
import { buildAssetLinksPayload } from './src/engine/twa.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_BOT_API_URL = 'https://astral-bot-production-afb0.up.railway.app';
const PORT = Number(process.env.PORT || 3000);

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  if (/^(fe80:|fc00:|fd00:|::ffff:)/i.test(host)) {
    return true;
  }
  return false;
}

function resolveUpstreamBase(candidate: unknown): string {
  if (typeof candidate !== 'string' || !candidate.trim()) {
    return DEFAULT_BOT_API_URL;
  }
  try {
    const parsed = new URL(candidate.trim());
    if (parsed.protocol !== 'https:' || isPrivateOrLocalHostname(parsed.hostname)) {
      return DEFAULT_BOT_API_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_BOT_API_URL;
  }
}

function applyUpstreamAuthHeaders(req: Request, target: Record<string, string>): void {
  const { authorization, cookie } = extractUpstreamAuthFromRequest(
    typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined,
    typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined
  );
  if (authorization) target.Authorization = authorization;
  if (cookie) target.Cookie = cookie;
}

function requestHasBearerCookie(req: Request): boolean {
  if (typeof req.headers.cookie !== 'string' || !req.headers.cookie) return false;
  const parsed = parseCookieHeader(req.headers.cookie);
  return Boolean(parsed[BEARER_COOKIE_NAME]);
}

async function handleBotProxy(req: Request, res: Response) {
  const subPath = req.path.replace(/^\/bot-proxy/, '');
  let decodedSubPath = '';
  try {
    decodedSubPath = decodeURIComponent(subPath);
  } catch {
    res.status(400).json({ ok: false, error: 'Invalid proxy path encoding.' });
    return;
  }
  if (
    !subPath ||
    subPath.includes('..') ||
    subPath.includes('\\') ||
    decodedSubPath.includes('..') ||
    decodedSubPath.includes('\\') ||
    decodedSubPath.includes('\0') ||
    !/^\/(api|assets|uploads)(\/|$)/.test(subPath)
  ) {
    res.status(400).json({ ok: false, error: 'Invalid proxy path.' });
    return;
  }

  const queryBotBase = typeof req.query.botBase === 'string' ? req.query.botBase : undefined;
  const headerBotBase = typeof req.headers['x-bot-api-base'] === 'string' ? req.headers['x-bot-api-base'] : undefined;
  const upstreamBase = resolveUpstreamBase(headerBotBase ?? queryBotBase);

  const forwardParams = new URLSearchParams();
  for (const [key, val] of Object.entries(req.query)) {
    if (key === 'botBase') continue;
    if (Array.isArray(val)) {
      for (const item of val) forwardParams.append(key, String(item));
    } else if (val !== undefined) {
      forwardParams.set(key, String(val));
    }
  }
  const qs = forwardParams.toString();
  const targetUrl = `${upstreamBase}${subPath}${qs ? `?${qs}` : ''}`;

  const forwardHeaders: Record<string, string> = {};
  if (typeof req.headers.accept === 'string') {
    forwardHeaders.Accept = req.headers.accept;
  }
  if (typeof req.headers['content-type'] === 'string') {
    forwardHeaders['Content-Type'] = req.headers['content-type'];
  }
  applyUpstreamAuthHeaders(req, forwardHeaders);
  if (typeof req.headers['idempotency-key'] === 'string') {
    forwardHeaders['Idempotency-Key'] = req.headers['idempotency-key'];
  }

  const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
  const rawBody =
    hasBody && Buffer.isBuffer(req.body) && req.body.length > 0 ? new Uint8Array(req.body) : undefined;

  const isGuildImageGet =
    ['GET', 'HEAD'].includes(req.method.toUpperCase()) &&
    /^\/api\/guilds\/[^/]+\/image(\/|$)/.test(subPath);

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: rawBody,
      redirect: isGuildImageGet ? 'manual' : 'follow',
      signal: AbortSignal.timeout(15_000),
    });

    if (
      isGuildImageGet &&
      upstreamRes.status >= 300 &&
      upstreamRes.status < 400
    ) {
      const rawLoc = upstreamRes.headers.get('location');
      if (rawLoc) {
        try {
          const resolvedLoc = new URL(rawLoc, upstreamBase);
          const locHost = resolvedLoc.hostname.toLowerCase();
          if (
            resolvedLoc.protocol === 'https:' &&
            !isPrivateOrLocalHostname(locHost) &&
            locHost !== 'animeastral.qzz.io' &&
            locHost !== 'play.astral.qzz.io'
          ) {
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.redirect(upstreamRes.status, resolvedLoc.toString());
            return;
          }
        } catch {
          // ignore malformed redirect and fall through to standard handling
        }
      }
    }

    const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const rawSetCookies =
      typeof upstreamRes.headers.getSetCookie === 'function'
        ? upstreamRes.headers.getSetCookie()
        : [];
    const outCookies = rawSetCookies
      .map((c) => hardenUpstreamSetCookie(c, isSecure))
      .filter(Boolean);

    const contentType = upstreamRes.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    const cacheControl = upstreamRes.headers.get('cache-control');
    if (cacheControl) {
      res.setHeader('Cache-Control', cacheControl);
    } else if ((/^\/(assets|uploads)\//.test(subPath) || isGuildImageGet) && upstreamRes.ok) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }

    const buf = Buffer.from(await upstreamRes.arrayBuffer());
    const upperMethod = req.method.toUpperCase();
    const isJson = Boolean(contentType && contentType.toLowerCase().includes('application/json'));
    const hadBearerCookie = requestHasBearerCookie(req);

    if (upperMethod === 'POST' && subPath === '/api/auth/logout') {
      outCookies.push(buildClearBearerCookie(isSecure));
    } else if (
      upperMethod === 'POST' &&
      (subPath === '/api/auth/verify-otp' || subPath === '/api/auth/register') &&
      upstreamRes.ok &&
      isJson &&
      buf.length > 0
    ) {
      try {
        const parsed = JSON.parse(buf.toString('utf8')) as unknown;
        const issuedToken = extractAuthTokenFromPayload(parsed);
        if (issuedToken) {
          outCookies.push(buildPersistentBearerCookie(issuedToken, isSecure));
        }
      } catch {
        // leave response body untouched if not valid JSON
      }
    } else if (
      upperMethod === 'GET' &&
      subPath === '/api/auth/session' &&
      upstreamRes.ok &&
      isJson &&
      hadBearerCookie &&
      buf.length > 0
    ) {
      try {
        const parsed = JSON.parse(buf.toString('utf8')) as { signedIn?: unknown };
        if (parsed?.signedIn === false) {
          outCookies.push(buildClearBearerCookie(isSecure));
        }
      } catch {
        // ignore parse failure
      }
    } else if (upstreamRes.status === 401 && hadBearerCookie) {
      outCookies.push(buildClearBearerCookie(isSecure));
    }

    if (outCookies.length > 0) {
      res.setHeader('Set-Cookie', outCookies);
    }

    if (
      upstreamRes.ok &&
      buf.length === 0 &&
      (/^\/(assets|uploads)\//.test(subPath) || isGuildImageGet)
    ) {
      res.status(404).end();
      return;
    }
    res.status(upstreamRes.status).send(buf);
  } catch (err) {
    if (req.method.toUpperCase() === 'POST' && subPath === '/api/auth/logout') {
      const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
      res.setHeader('Set-Cookie', buildClearBearerCookie(isSecure));
    }
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    res.status(isTimeout ? 504 : 502).json({
      ok: false,
      error: isTimeout ? 'The Bot Server took too long to respond.' : 'Unable to reach the Bot Server.',
    });
  }
}

import { DatabaseSync } from 'node:sqlite';

const LEGACY_STYLES_FILE = path.resolve(__dirname, '.data', 'player-styles.json');
const STYLES_DB_PATH = process.env.STYLES_DB_PATH
  ? path.resolve(process.env.STYLES_DB_PATH)
  : path.resolve(__dirname, '.data', 'player-styles.sqlite');

let stylesDb: DatabaseSync | null = null;
let cachedStylesMap: Record<string, PlayerCosmetics> | null = null;

function getStylesDb(): DatabaseSync {
  if (stylesDb) return stylesDb;
  const dir = path.dirname(STYLES_DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(STYLES_DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS player_styles (
      uid TEXT PRIMARY KEY,
      style_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS guild_chat_messages (
      id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      sender_uid TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_avatar TEXT,
      body TEXT NOT NULL,
      reply_to_id TEXT,
      reply_to_sender TEXT,
      reply_to_snippet TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_guild_chat_lookup
      ON guild_chat_messages (guild_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS guild_board_posts (
      id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      author_uid TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_avatar TEXT,
      title TEXT NOT NULL,
      caption TEXT NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_guild_board_lookup
      ON guild_board_posts (guild_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS adventure_chest_items (
      uid TEXT NOT NULL,
      item_key TEXT NOT NULL,
      item_json TEXT NOT NULL,
      qty INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (uid, item_key)
    );
    CREATE TABLE IF NOT EXISTS chat_uploaded_images (
      id TEXT PRIMARY KEY,
      uploader_uid TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      data_blob BLOB NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chat_directory (
      astral_uid TEXT PRIMARY KEY,
      firebase_uid TEXT NOT NULL,
      display_name TEXT NOT NULL,
      avatar_url TEXT,
      allow_private_dms INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL
    );
  `);
  for (const colDef of [
    'ALTER TABLE guild_chat_messages ADD COLUMN reply_to_id TEXT',
    'ALTER TABLE guild_chat_messages ADD COLUMN reply_to_sender TEXT',
    'ALTER TABLE guild_chat_messages ADD COLUMN reply_to_snippet TEXT',
  ]) {
    try {
      db.exec(colDef);
    } catch {
      // column already exists
    }
  }

  // One-time migration from legacy JSON file if present
  if (fs.existsSync(LEGACY_STYLES_FILE)) {
    try {
      const raw = fs.readFileSync(LEGACY_STYLES_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, Partial<PlayerCosmetics>>;
      if (parsed && typeof parsed === 'object') {
        const stmt = db.prepare(
          'INSERT OR IGNORE INTO player_styles (uid, style_json, updated_at) VALUES (?, ?, ?)'
        );
        for (const [uid, style] of Object.entries(parsed)) {
          if (uid && /^[a-zA-Z0-9_-]{2,64}$/.test(uid)) {
            const clean = sanitizePlayerCosmetics(style);
            stmt.run(uid, JSON.stringify(clean), clean.updatedAt ?? Date.now());
          }
        }
      }
    } catch {
      // ignore malformed legacy JSON
    }
  }

  stylesDb = db;
  return db;
}

function readStoredPlayerStyles(): Record<string, PlayerCosmetics> {
  if (cachedStylesMap) {
    return { ...cachedStylesMap };
  }
  try {
    const db = getStylesDb();
    const rows = db.prepare('SELECT uid, style_json, updated_at FROM player_styles').all() as Array<{
      uid: string;
      style_json: string;
      updated_at: number;
    }>;
    const out: Record<string, PlayerCosmetics> = {};
    for (const row of rows) {
      if (row.uid && /^[a-zA-Z0-9_-]{2,64}$/.test(row.uid)) {
        try {
          const parsed = JSON.parse(row.style_json) as Partial<PlayerCosmetics>;
          out[row.uid] = sanitizePlayerCosmetics({ ...parsed, updatedAt: row.updated_at });
        } catch {
          // skip corrupted row
        }
      }
    }
    cachedStylesMap = out;
    return { ...out };
  } catch {
    return {};
  }
}

function upsertStoredPlayerStyle(uid: string, style: PlayerCosmetics): void {
  const db = getStylesDb();
  const ts = style.updatedAt ?? Date.now();
  const clean = { ...sanitizePlayerCosmetics(style), updatedAt: ts };
  db.prepare(
    'INSERT INTO player_styles (uid, style_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(uid) DO UPDATE SET style_json = excluded.style_json, updated_at = excluded.updated_at'
  ).run(uid, JSON.stringify(clean), ts);
  cachedStylesMap = { ...(cachedStylesMap ?? readStoredPlayerStyles()), [uid]: clean };
}

function deleteStoredPlayerStyle(uid: string): void {
  const db = getStylesDb();
  db.prepare('DELETE FROM player_styles WHERE uid = ?').run(uid);
  const current = { ...(cachedStylesMap ?? readStoredPlayerStyles()) };
  delete current[uid];
  cachedStylesMap = current;
}

async function trySyncStyleWithUpstream(
  req: Request,
  method: 'GET' | 'PUT' | 'DELETE',
  pathSuffix: string,
  body?: unknown
): Promise<Record<string, PlayerCosmetics> | null> {
  const headerBotBase = typeof req.headers['x-bot-api-base'] === 'string' ? req.headers['x-bot-api-base'] : undefined;
  const upstreamBase = resolveUpstreamBase(headerBotBase);
  const headers: Record<string, string> = { Accept: 'application/json' };
  applyUpstreamAuthHeaders(req, headers);
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    const upstreamRes = await fetch(`${upstreamBase}${pathSuffix}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(3_500),
    });
    if (!upstreamRes.ok) return null;
    if (method === 'GET') {
      const data = (await upstreamRes.json()) as { styles?: Record<string, Partial<PlayerCosmetics>> };
      if (data?.styles && typeof data.styles === 'object') {
        const synced: Record<string, PlayerCosmetics> = {};
        for (const [uid, style] of Object.entries(data.styles)) {
          if (uid && /^[a-zA-Z0-9_-]{2,64}$/.test(uid)) {
            synced[uid] = sanitizePlayerCosmetics(style);
            upsertStoredPlayerStyle(uid, synced[uid]);
          }
        }
        return synced;
      }
    }
    return {};
  } catch {
    return null;
  }
}

const guildChatCooldowns = new Map<string, number>();

interface GuildChatMessageRecord {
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

function readGuildChatMessages(guildId: string, afterTs = 0, limit = 80): GuildChatMessageRecord[] {
  const db = getStylesDb();
  const safeLimit = Math.min(120, Math.max(1, limit));
  const rows =
    afterTs > 0
      ? (db
          .prepare(
            'SELECT id, guild_id, sender_uid, sender_name, sender_avatar, body, reply_to_id, reply_to_sender, reply_to_snippet, created_at FROM guild_chat_messages WHERE guild_id = ? AND created_at > ? ORDER BY created_at ASC LIMIT ?'
          )
          .all(guildId, afterTs, safeLimit) as Array<{
          id: string;
          guild_id: string;
          sender_uid: string;
          sender_name: string;
          sender_avatar: string | null;
          body: string;
          reply_to_id: string | null;
          reply_to_sender: string | null;
          reply_to_snippet: string | null;
          created_at: number;
        }>)
      : (db
          .prepare(
            'SELECT id, guild_id, sender_uid, sender_name, sender_avatar, body, reply_to_id, reply_to_sender, reply_to_snippet, created_at FROM guild_chat_messages WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?'
          )
          .all(guildId, safeLimit)
          .reverse() as Array<{
          id: string;
          guild_id: string;
          sender_uid: string;
          sender_name: string;
          sender_avatar: string | null;
          body: string;
          reply_to_id: string | null;
          reply_to_sender: string | null;
          reply_to_snippet: string | null;
          created_at: number;
        }>);

  return rows.map((r) => ({
    id: r.id,
    guildId: r.guild_id,
    senderUid: r.sender_uid,
    senderName: r.sender_name,
    senderAvatar: r.sender_avatar || undefined,
    body: r.body,
    replyToId: r.reply_to_id || undefined,
    replyToSender: r.reply_to_sender || undefined,
    replyToSnippet: r.reply_to_snippet || undefined,
    createdAt: r.created_at,
  }));
}

function insertGuildChatMessage(msg: GuildChatMessageRecord): void {
  const db = getStylesDb();
  db.prepare(
    'INSERT INTO guild_chat_messages (id, guild_id, sender_uid, sender_name, sender_avatar, body, reply_to_id, reply_to_sender, reply_to_snippet, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    msg.id,
    msg.guildId,
    msg.senderUid,
    msg.senderName,
    msg.senderAvatar ?? null,
    msg.body,
    msg.replyToId ?? null,
    msg.replyToSender ?? null,
    msg.replyToSnippet ?? null,
    msg.createdAt
  );
}

interface GuildBoardPostRecord {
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

function readGuildBoardPosts(guildId: string, limit = 30): GuildBoardPostRecord[] {
  const db = getStylesDb();
  const rows = db
    .prepare(
      'SELECT id, guild_id, author_uid, author_name, author_avatar, title, caption, category, image_url, created_at FROM guild_board_posts WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?'
    )
    .all(guildId, limit) as Array<{
    id: string;
    guild_id: string;
    author_uid: string;
    author_name: string;
    author_avatar: string | null;
    title: string;
    caption: string;
    category: string;
    image_url: string | null;
    created_at: number;
  }>;
  return rows.map((r) => ({
    id: r.id,
    guildId: r.guild_id,
    authorUid: r.author_uid,
    authorName: r.author_name,
    authorAvatar: r.author_avatar || undefined,
    title: r.title,
    caption: r.caption,
    category: r.category === 'raid' || r.category === 'event' ? r.category : 'announcement',
    imageUrl: r.image_url || undefined,
    createdAt: r.created_at,
  }));
}

function saveUploadedChatImage(uploaderUid: string, rawDataUrl: string): string {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i.exec(
    rawDataUrl.trim()
  );
  if (!match) {
    throw new Error('Only PNG, JPEG, WEBP, or GIF images are supported.');
  }
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const buf = Buffer.from(match[2], 'base64');
  if (!buf.length || buf.length > 2_600_000) {
    throw new Error('Image must be smaller than 2.5 MB.');
  }
  const id = `img_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const db = getStylesDb();
  db.prepare(
    'INSERT INTO chat_uploaded_images (id, uploader_uid, mime_type, data_blob, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, uploaderUid, mimeType, buf, Date.now());
  return `/api/chat-images/${id}`;
}

function readAdventureChestItems(uid: string): InventoryStack[] {
  const db = getStylesDb();
  const rows = db
    .prepare('SELECT item_json, qty FROM adventure_chest_items WHERE uid = ? AND qty > 0 ORDER BY updated_at DESC')
    .all(uid) as Array<{ item_json: string; qty: number }>;
  const out: InventoryStack[] = [];
  for (const r of rows) {
    try {
      const parsed = JSON.parse(r.item_json) as InventoryStack;
      out.push({ ...parsed, qty: Math.max(1, Math.floor(r.qty)) });
    } catch {
      // skip malformed item
    }
  }
  return out;
}

async function isGuildLeaderFor(req: Request, guildId: string, uid: string): Promise<boolean> {
  const headerBotBase = typeof req.headers['x-bot-api-base'] === 'string' ? req.headers['x-bot-api-base'] : undefined;
  const upstreamBase = resolveUpstreamBase(headerBotBase);
  const headers: Record<string, string> = { Accept: 'application/json' };
  applyUpstreamAuthHeaders(req, headers);
  try {
    const res = await fetch(`${upstreamBase}/api/guilds/${encodeURIComponent(guildId)}`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as {
      guild?: { leader?: { id?: string; uid?: string } | null; leaderId?: string; leaderUid?: string };
    };
    const g = data?.guild;
    const leaderId = g?.leader?.uid || g?.leader?.id || g?.leaderUid || g?.leaderId || '';
    return Boolean(leaderId && leaderId === uid);
  } catch {
    return false;
  }
}

async function verifyUpstreamPremiumPlayer(req: Request): Promise<{
  uid: string;
  name: string;
  avatarUrl?: string;
  guildId?: string;
  botInventory?: InventoryStack[];
  access: PlayerAccessTier;
} | null> {
  const headerBotBase = typeof req.headers['x-bot-api-base'] === 'string' ? req.headers['x-bot-api-base'] : undefined;
  const upstreamBase = resolveUpstreamBase(headerBotBase);
  const headers: Record<string, string> = { Accept: 'application/json' };
  applyUpstreamAuthHeaders(req, headers);
  if (!headers.Authorization && !headers.Cookie) {
    return null;
  }
  try {
    const upstreamRes = await fetch(`${upstreamBase}/api/me`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    if (!upstreamRes.ok) return null;
    const data = (await upstreamRes.json()) as {
      ok?: boolean;
      rankings?: Record<string, { position?: number }>;
      player?: {
        uid?: string;
        name?: string;
        username?: string;
        avatarUrl?: string;
        pfpUrl?: string;
        guild?: { id?: string } | null;
        guildId?: string;
        role?: string;
        isMod?: boolean;
        mod?: boolean;
        isStaff?: boolean;
        staff?: boolean;
        isAdmin?: boolean;
        admin?: boolean;
        isOwner?: boolean;
        owner?: boolean;
        founder?: boolean;
        badges?: Array<{ id?: string; name?: string }>;
        premium?: { active?: boolean } | boolean;
        inventory?: Array<{
          id?: string;
          instanceId?: string;
          name?: string;
          type?: string;
          slot?: string | null;
          rarity?: string;
          qty?: number;
          quantity?: number;
          sellPrice?: number | null;
          description?: string;
          desc?: string;
          image?: string;
          statBonuses?: Record<string, number> | null;
        }>;
      };
    };
    const p = data?.player;
    const uid = typeof p?.uid === 'string' ? p.uid.trim() : '';
    if (!uid || !/^[a-zA-Z0-9_-]{2,64}$/.test(uid)) return null;
    const rawPrem = p?.premium;
    const premiumActive = Boolean(
      typeof rawPrem === 'object' && rawPrem !== null ? rawPrem.active : rawPrem
    );
    const access = resolvePlayerAccessTier({
      role: typeof p?.role === 'string' ? p.role : undefined,
      isMod: Boolean(p?.isMod ?? p?.mod),
      isStaff: Boolean(p?.isStaff ?? p?.staff),
      isAdmin: Boolean(p?.isAdmin ?? p?.admin ?? p?.isOwner ?? p?.owner ?? p?.founder),
      premiumActive,
      handle: typeof p?.username === 'string' ? p.username : undefined,
      name: typeof p?.name === 'string' ? p.name : undefined,
      rankings: data?.rankings,
      badges: p?.badges,
    });
    const displayName =
      (typeof p?.name === 'string' && p.name.trim()) ||
      (typeof p?.username === 'string' && p.username.trim()) ||
      uid;
    const rawGuildId =
      (typeof p?.guild?.id === 'string' && p.guild.id.trim()) ||
      (typeof p?.guildId === 'string' && p.guildId.trim()) ||
      undefined;
    const avatarUrl =
      (typeof p?.avatarUrl === 'string' && p.avatarUrl.trim()) ||
      (typeof p?.pfpUrl === 'string' && p.pfpUrl.trim()) ||
      undefined;
    const botInventory: InventoryStack[] = Array.isArray(p?.inventory)
      ? p.inventory
          .map((item) => ({
            id: String(item.id || item.name || '').trim(),
            instanceId: item.instanceId ? String(item.instanceId) : undefined,
            name: String(item.name || item.id || 'Item').trim(),
            type: String(item.type || 'item'),
            slot: item.slot ?? null,
            rarity: String(item.rarity || 'common'),
            qty: Math.max(0, Math.floor(Number(item.qty ?? item.quantity ?? 1))),
            sellPrice: item.sellPrice ?? null,
            description: item.description ?? item.desc,
            image: item.image,
            statBonuses: item.statBonuses ?? null,
          }))
          .filter((i) => i.id && i.qty > 0)
      : [];
    return { uid, name: displayName.slice(0, 64), avatarUrl, guildId: rawGuildId, botInventory, access };
  } catch {
    return null;
  }
}

async function startServer() {
  getStylesDb();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const allowedOrigins = buildAllowedOrigins({
    appUrl: process.env.APP_URL,
    extraOriginsRaw: process.env.ALLOWED_ORIGINS,
  });
  app.use((req, res, next) => {
    const rawOrigin = String(req.headers.origin ?? '').trim();
    const normalizedOrigin = normalizeAllowedOrigin(rawOrigin);
    if (normalizedOrigin && rawOrigin === normalizedOrigin && allowedOrigins.has(normalizedOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Headers',
        `Content-Type, Authorization, Idempotency-Key, X-Bot-Api-Base, X-Firebase-Uid, ${CSRF_HEADER_NAME}`
      );
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Max-Age', '600');
        res.status(204).end();
        return;
      }
    }
    if (
      (req.path.startsWith('/api/') || req.path.startsWith('/bot-proxy')) &&
      !isCookieCsrfRequestAllowed({
        method: req.method,
        origin: rawOrigin || null,
        host: typeof req.headers.host === 'string' ? req.headers.host : null,
        forwardedHost:
          typeof req.headers['x-forwarded-host'] === 'string'
            ? req.headers['x-forwarded-host']
            : null,
        requestedWith:
          typeof req.headers['x-requested-with'] === 'string'
            ? req.headers['x-requested-with']
            : null,
        hasExplicitAuthorization:
          typeof req.headers.authorization === 'string' && req.headers.authorization.trim().length > 0,
        hasCookieHeader: typeof req.headers.cookie === 'string' && req.headers.cookie.trim().length > 0,
        allowedOrigins,
      })
    ) {
      res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
      return;
    }
    next();
  });

  // Lightweight liveness endpoint for uptime monitors (GET and HEAD).
  app.get('/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, uptime: Math.round(process.uptime()) });
  });

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(
      buildAssetLinksPayload({
        packageName: process.env.TWA_PACKAGE_NAME,
        fingerprintsRaw: process.env.TWA_SHA256_FINGERPRINTS,
      })
    );
  });

  app.get('/api/player-styles', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=20');
    res.json({ ok: true, styles: readStoredPlayerStyles() });
  });

  app.get('/api/player-styles/:uid', (req, res) => {
    const uid = String(req.params.uid ?? '').trim();
    if (!uid || !/^[a-zA-Z0-9_-]{2,64}$/.test(uid)) {
      res.status(400).json({ ok: false, error: 'Invalid player id.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=20');
    const map = readStoredPlayerStyles();
    res.json({ ok: true, uid, style: map[uid] ?? null });
  });

  app.put('/api/player-styles/me', express.json({ limit: '16kb' }), async (req, res) => {
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in with your Astral account to save styles.' });
      return;
    }
    if (!canCustomizeCosmetics(verified.access.isPremium, verified.access.isOwner)) {
      res.status(403).json({
        ok: false,
        error: 'An active Premium membership is required to customize profile styles.',
      });
      return;
    }
    const cleanStyle: PlayerCosmetics = {
      ...sanitizePlayerCosmetics(req.body as Partial<PlayerCosmetics>, verified.access),
      updatedAt: Date.now(),
    };
    upsertStoredPlayerStyle(verified.uid, cleanStyle);
    void trySyncStyleWithUpstream(req, 'PUT', '/api/me/style', cleanStyle);
    res.json({ ok: true, uid: verified.uid, style: cleanStyle });
  });

  app.delete('/api/player-styles/me', async (req, res) => {
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in required.' });
      return;
    }
    if (!canCustomizeCosmetics(verified.access.isPremium, verified.access.isOwner)) {
      res.status(403).json({
        ok: false,
        error: 'An active Premium membership is required to modify profile styles.',
      });
      return;
    }
    deleteStoredPlayerStyle(verified.uid);
    void trySyncStyleWithUpstream(req, 'DELETE', '/api/me/style');
    res.json({ ok: true, uid: verified.uid });
  });

  app.put('/api/chat-directory/me', express.json({ limit: '8kb' }), async (req, res) => {
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in with your Astral account to link chat.' });
      return;
    }
    const firebaseUid = String(req.body?.firebaseUid ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(firebaseUid)) {
      res.status(400).json({ ok: false, error: 'Invalid Firebase chat UID.' });
      return;
    }
    const rawName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const displayName = (rawName || verified.name || 'Astral Hunter').slice(0, 64);
    const rawAvatar = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl.trim() : '';
    const avatarUrl =
      rawAvatar && !rawAvatar.startsWith('data:') && rawAvatar.length <= 512 && /^(https?:\/\/|\/(?!\/))/.test(rawAvatar)
        ? rawAvatar
        : verified.avatarUrl ?? null;
    const allowPrivateDms = req.body?.allowPrivateDms === false ? 0 : 1;
    const now = Date.now();
    const db = getStylesDb();
    db.prepare(
      `INSERT INTO chat_directory (astral_uid, firebase_uid, display_name, avatar_url, allow_private_dms, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(astral_uid) DO UPDATE SET
         firebase_uid = excluded.firebase_uid,
         display_name = excluded.display_name,
         avatar_url = excluded.avatar_url,
         allow_private_dms = excluded.allow_private_dms,
         updated_at = excluded.updated_at`
    ).run(verified.uid, firebaseUid, displayName, avatarUrl, allowPrivateDms, now);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      entry: {
        astralUid: verified.uid,
        firebaseUid,
        displayName,
        avatarUrl,
        allowPrivateDms: allowPrivateDms === 1,
        updatedAt: now,
      },
    });
  });

  app.get('/api/chat-directory/:astralUid', (req, res) => {
    const astralUid = String(req.params.astralUid ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(astralUid)) {
      res.status(400).json({ ok: false, error: 'Invalid player id.' });
      return;
    }
    const db = getStylesDb();
    const row = db
      .prepare(
        `SELECT astral_uid, firebase_uid, display_name, avatar_url, allow_private_dms, updated_at
         FROM chat_directory WHERE astral_uid = ?`
      )
      .get(astralUid) as
      | {
          astral_uid: string;
          firebase_uid: string;
          display_name: string;
          avatar_url: string | null;
          allow_private_dms: number;
          updated_at: number;
        }
      | undefined;
    res.setHeader('Cache-Control', 'no-store');
    if (!row) {
      res.json({ ok: true, entry: null });
      return;
    }
    res.json({
      ok: true,
      entry: {
        astralUid: row.astral_uid,
        firebaseUid: row.firebase_uid,
        displayName: row.display_name,
        avatarUrl: row.avatar_url ?? undefined,
        allowPrivateDms: row.allow_private_dms !== 0,
        updatedAt: Number(row.updated_at) || 0,
      },
    });
  });

  app.get('/api/guild-chat/:guildId', async (req, res) => {
    const guildId = String(req.params.guildId ?? '').trim();
    if (!guildId || !/^[a-zA-Z0-9_-]{1,64}$/.test(guildId)) {
      res.status(400).json({ ok: false, error: 'Invalid guild id.' });
      return;
    }
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in with your Astral account to read guild chat.' });
      return;
    }
    if (verified.guildId !== guildId) {
      res.status(403).json({ ok: false, error: 'Only members of this guild can view its guild chat.' });
      return;
    }
    const rawAfterTs = Number(req.query.after ?? 0);
    const afterTs = Number.isFinite(rawAfterTs) ? Math.max(0, Math.floor(rawAfterTs)) : 0;
    const messages = readGuildChatMessages(guildId, afterTs, 80);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, guildId, messages });
  });

  app.post('/api/guild-chat/:guildId', express.json({ limit: '16kb' }), async (req, res) => {
    const guildId = String(req.params.guildId ?? '').trim();
    if (!guildId || !/^[a-zA-Z0-9_-]{1,64}$/.test(guildId)) {
      res.status(400).json({ ok: false, error: 'Invalid guild id.' });
      return;
    }
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in required.' });
      return;
    }
    if (verified.guildId !== guildId) {
      res.status(403).json({ ok: false, error: 'Only members of this guild can send messages here.' });
      return;
    }
    const now = Date.now();
    const prevAt = guildChatCooldowns.get(verified.uid) ?? 0;
    if (now - prevAt < 900) {
      res.status(429).json({ ok: false, error: 'Sending too fast — wait a moment.' });
      return;
    }
    const rawBody = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!rawBody || rawBody.length > 500) {
      res.status(400).json({ ok: false, error: 'Message must be between 1 and 500 characters.' });
      return;
    }
    const moderated = moderateChatText(rawBody, 'standard');
    if (!moderated.allowed) {
      res.status(400).json({ ok: false, error: moderated.blockedReason || 'Message blocked by moderation.' });
      return;
    }
    if (guildChatCooldowns.size > 500) {
      for (const [k, ts] of guildChatCooldowns.entries()) {
        if (now - ts > 60_000) guildChatCooldowns.delete(k);
      }
    }
    guildChatCooldowns.set(verified.uid, now);
    const replyToId =
      typeof req.body?.replyToId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.replyToId)
        ? req.body.replyToId
        : undefined;
    const replyToSender =
      typeof req.body?.replyToSender === 'string' ? req.body.replyToSender.trim().slice(0, 64) : undefined;
    const replyToSnippet =
      typeof req.body?.replyToSnippet === 'string'
        ? formatReplySnippet(req.body.replyToSnippet, 120)
        : undefined;

    const msg: GuildChatMessageRecord = {
      id: `gmsg_${now}_${Math.random().toString(36).slice(2, 8)}`,
      guildId,
      senderUid: verified.uid,
      senderName: verified.name,
      senderAvatar: verified.avatarUrl,
      body: moderated.cleaned,
      replyToId,
      replyToSender,
      replyToSnippet,
      createdAt: now,
    };
    insertGuildChatMessage(msg);
    res.status(201).json({ ok: true, message: msg });
  });

  app.delete('/api/guild-chat/:guildId/:messageId', async (req, res) => {
    const guildId = String(req.params.guildId ?? '').trim();
    const messageId = String(req.params.messageId ?? '').trim();
    if (
      !guildId ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(guildId) ||
      !messageId ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(messageId)
    ) {
      res.status(400).json({ ok: false, error: 'Invalid chat message id.' });
      return;
    }
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in required.' });
      return;
    }
    const db = getStylesDb();
    const row = db
      .prepare('SELECT sender_uid FROM guild_chat_messages WHERE id = ? AND guild_id = ?')
      .get(messageId, guildId) as { sender_uid: string } | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Message not found.' });
      return;
    }
    const canDelete =
      row.sender_uid === verified.uid ||
      verified.access.isMod ||
      verified.access.isOwner;
    if (!canDelete) {
      res.status(403).json({ ok: false, error: 'You cannot delete this message.' });
      return;
    }
    db.prepare('DELETE FROM guild_chat_messages WHERE id = ? AND guild_id = ?').run(messageId, guildId);
    res.json({ ok: true });
  });

  // Guild Leader Noticeboard Posts (image + caption + announcement category)
  app.get('/api/guild-board/:guildId', (req, res) => {
    const guildId = String(req.params.guildId ?? '').trim();
    if (!guildId || !/^[a-zA-Z0-9_-]{1,64}$/.test(guildId)) {
      res.status(400).json({ ok: false, error: 'Invalid guild id.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, guildId, posts: readGuildBoardPosts(guildId, 30) });
  });

  app.post('/api/guild-board/:guildId', express.json({ limit: '4mb' }), async (req, res) => {
    const guildId = String(req.params.guildId ?? '').trim();
    if (!guildId || !/^[a-zA-Z0-9_-]{1,64}$/.test(guildId)) {
      res.status(400).json({ ok: false, error: 'Invalid guild id.' });
      return;
    }
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in with your Astral account to post notices.' });
      return;
    }
    const leaderOk = verified.guildId === guildId && (await isGuildLeaderFor(req, guildId, verified.uid));
    if (!leaderOk) {
      res.status(403).json({ ok: false, error: 'Only the Guild Leader can post notices on this board.' });
      return;
    }
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const rawCaption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';
    if (!rawTitle || rawTitle.length > 100) {
      res.status(400).json({ ok: false, error: 'Notice title must be 1–100 characters.' });
      return;
    }
    if (!rawCaption || rawCaption.length > 800) {
      res.status(400).json({ ok: false, error: 'Notice caption must be 1–800 characters.' });
      return;
    }
    const titleMod = moderateChatText(rawTitle, 'standard');
    const captionMod = moderateChatText(rawCaption, 'standard');
    if (!titleMod.allowed || !captionMod.allowed) {
      res.status(400).json({ ok: false, error: 'Notice blocked by content moderation.' });
      return;
    }
    const category: GuildBoardPostRecord['category'] =
      req.body?.category === 'raid' || req.body?.category === 'event' ? req.body.category : 'announcement';

    let finalImageUrl: string | undefined;
    const rawImageData = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';
    const rawImageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    if (rawImageData) {
      try {
        finalImageUrl = saveUploadedChatImage(verified.uid, rawImageData);
      } catch (err) {
        res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Invalid image upload.' });
        return;
      }
    } else if (rawImageUrl) {
      if (!isAllowedChatImageUrl(rawImageUrl)) {
        res.status(400).json({ ok: false, error: 'Notice image must be a valid HTTPS image URL.' });
        return;
      }
      finalImageUrl = rawImageUrl;
    }

    const post: GuildBoardPostRecord = {
      id: `gb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      guildId,
      authorUid: verified.uid,
      authorName: verified.name,
      authorAvatar: verified.avatarUrl,
      title: titleMod.cleaned,
      caption: captionMod.cleaned,
      category,
      imageUrl: finalImageUrl,
      createdAt: Date.now(),
    };
    const db = getStylesDb();
    db.prepare(
      'INSERT INTO guild_board_posts (id, guild_id, author_uid, author_name, author_avatar, title, caption, category, image_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      post.id,
      post.guildId,
      post.authorUid,
      post.authorName,
      post.authorAvatar ?? null,
      post.title,
      post.caption,
      post.category,
      post.imageUrl ?? null,
      post.createdAt
    );
    res.status(201).json({ ok: true, post });
  });

  app.delete('/api/guild-board/:guildId/:postId', async (req, res) => {
    const guildId = String(req.params.guildId ?? '').trim();
    const postId = String(req.params.postId ?? '').trim();
    if (!guildId || !/^[a-zA-Z0-9_-]{1,64}$/.test(guildId) || !postId || !/^[a-zA-Z0-9_-]{1,128}$/.test(postId)) {
      res.status(400).json({ ok: false, error: 'Invalid post reference.' });
      return;
    }
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in required.' });
      return;
    }
    const db = getStylesDb();
    const row = db
      .prepare('SELECT author_uid FROM guild_board_posts WHERE id = ? AND guild_id = ?')
      .get(postId, guildId) as { author_uid: string } | undefined;
    if (!row) {
      res.status(404).json({ ok: false, error: 'Notice not found.' });
      return;
    }
    const leaderOk = verified.guildId === guildId && (await isGuildLeaderFor(req, guildId, verified.uid));
    if (row.author_uid !== verified.uid && !leaderOk && !verified.access.isOwner) {
      res.status(403).json({ ok: false, error: 'Only the guild leader can remove notices.' });
      return;
    }
    db.prepare('DELETE FROM guild_board_posts WHERE id = ? AND guild_id = ?').run(postId, guildId);
    res.json({ ok: true });
  });

  // Adventure Box Chest <-> Inventory Persistence
  app.get('/api/adventure-box', async (req, res) => {
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in required.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, chest: readAdventureChestItems(verified.uid) });
  });

  app.post('/api/adventure-box/transfer', express.json({ limit: '64kb' }), async (req, res) => {
    const verified = await verifyUpstreamPremiumPlayer(req);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Sign in required.' });
      return;
    }
    const direction = req.body?.direction === 'to_bag' ? 'to_bag' : req.body?.direction === 'to_chest' ? 'to_chest' : null;
    const rawItem = req.body?.item as InventoryStack | undefined;
    const requestedQty = Math.max(1, Math.min(999, Math.floor(Number(req.body?.qty ?? 1) || 1)));
    if (!direction || !rawItem?.id || !rawItem?.name) {
      res.status(400).json({ ok: false, error: 'Invalid Adventure Box transfer payload.' });
      return;
    }

    const cleanItem: InventoryStack = {
      id: String(rawItem.id).trim().slice(0, 128),
      instanceId: rawItem.instanceId ? String(rawItem.instanceId).trim().slice(0, 128) : undefined,
      name: String(rawItem.name).trim().slice(0, 100),
      type: String(rawItem.type || 'item').slice(0, 40),
      slot: rawItem.slot ?? null,
      rarity: String(rawItem.rarity || 'common').slice(0, 32),
      qty: requestedQty,
      sellPrice: typeof rawItem.sellPrice === 'number' ? rawItem.sellPrice : null,
      description: typeof rawItem.description === 'string' ? rawItem.description.slice(0, 300) : undefined,
      image: typeof rawItem.image === 'string' && rawItem.image.length <= 512 ? rawItem.image : undefined,
      statBonuses: rawItem.statBonuses ?? null,
    };
    const key = getInventoryItemKey(cleanItem);
    const db = getStylesDb();
    const existingRow = db
      .prepare('SELECT qty FROM adventure_chest_items WHERE uid = ? AND item_key = ?')
      .get(verified.uid, key) as { qty: number } | undefined;
    const currentChestQty = existingRow?.qty ?? 0;

    if (direction === 'to_chest') {
      const botItem = (verified.botInventory ?? []).find((s) => getInventoryItemKey(s) === key);
      const availableInBag = Math.max(0, (botItem?.qty ?? 0) - currentChestQty);
      if (availableInBag <= 0) {
        res.status(400).json({ ok: false, error: 'Item is not available in your bag.' });
        return;
      }
      const moveQty = Math.min(requestedQty, availableInBag);
      const nextQty = currentChestQty + moveQty;
      db.prepare(
        'INSERT INTO adventure_chest_items (uid, item_key, item_json, qty, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(uid, item_key) DO UPDATE SET item_json = excluded.item_json, qty = excluded.qty, updated_at = excluded.updated_at'
      ).run(verified.uid, key, JSON.stringify({ ...(botItem ?? cleanItem), qty: nextQty }), nextQty, Date.now());
      res.json({ ok: true, movedQty: moveQty, chest: readAdventureChestItems(verified.uid) });
      return;
    }

    if (currentChestQty <= 0) {
      res.status(400).json({ ok: false, error: 'Item is not in your Adventure Chest.' });
      return;
    }
    const moveQty = Math.min(requestedQty, currentChestQty);
    const nextQty = currentChestQty - moveQty;
    if (nextQty <= 0) {
      db.prepare('DELETE FROM adventure_chest_items WHERE uid = ? AND item_key = ?').run(verified.uid, key);
    } else {
      db.prepare('UPDATE adventure_chest_items SET qty = ?, updated_at = ? WHERE uid = ? AND item_key = ?').run(
        nextQty,
        Date.now(),
        verified.uid,
        key
      );
    }
    res.json({ ok: true, movedQty: moveQty, chest: readAdventureChestItems(verified.uid) });
  });

  // Global Chat & Guild Noticeboard Image Uploads
  app.post('/api/chat-images', express.json({ limit: '4mb' }), async (req, res) => {
    const verified = await verifyUpstreamPremiumPlayer(req);
    const fbUid =
      typeof req.headers['x-firebase-uid'] === 'string' && /^[a-zA-Z0-9_-]{8,128}$/.test(req.headers['x-firebase-uid'])
        ? req.headers['x-firebase-uid']
        : '';
    const uploaderUid = verified?.uid || fbUid;
    if (!uploaderUid) {
      res.status(401).json({ ok: false, error: 'Sign in required to upload chat images.' });
      return;
    }
    const rawDataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    if (!rawDataUrl) {
      res.status(400).json({ ok: false, error: 'Missing image data.' });
      return;
    }
    try {
      const imageUrl = saveUploadedChatImage(uploaderUid, rawDataUrl);
      res.status(201).json({ ok: true, imageUrl });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Unable to upload image.' });
    }
  });

  app.get('/api/chat-images/:id', (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!id || !/^[a-zA-Z0-9_-]{6,64}$/.test(id)) {
      res.status(400).send('Invalid image id.');
      return;
    }
    const db = getStylesDb();
    const row = db
      .prepare('SELECT mime_type, data_blob FROM chat_uploaded_images WHERE id = ?')
      .get(id) as { mime_type: string; data_blob: Uint8Array } | undefined;
    if (!row) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Content-Type', row.mime_type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(Buffer.from(row.data_blob));
  });

  // Live online emote search proxy (7TV + FrankerFaceZ + BetterTTV Global) with TTL cache
  const EMOTE_CACHE = new Map<string, { expiresAt: number; emotes: OnlineEmote[] }>();
  let bttvGlobalCache: { expiresAt: number; emotes: OnlineEmote[] } | null = null;

  async function fetchSevenTvEmotes(q: string): Promise<OnlineEmote[]> {
    try {
      const gqlRes = await fetch('https://api.7tv.app/v3/gql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query:
            'query SearchEmotes($q: String!, $limit: Int) { emotes(query: $q, limit: $limit, sort: { value: "popularity", order: DESCENDING }) { items { id name animated } } }',
          variables: { q, limit: 36 },
        }),
        signal: AbortSignal.timeout(4_500),
      });
      if (!gqlRes.ok) return [];
      const payload = (await gqlRes.json()) as {
        data?: { emotes?: { items?: Array<{ id?: string; name?: string; animated?: boolean }> } };
      };
      const items = payload?.data?.emotes?.items ?? [];
      const out: OnlineEmote[] = [];
      for (const item of items) {
        const id = typeof item.id === 'string' ? item.id.trim() : '';
        const name = typeof item.name === 'string' ? item.name.trim() : '';
        if (!id || !name || !isValidEmoteId('7tv', id)) continue;
        const url = buildEmoteUrl('7tv', id, '2x');
        const urlLarge = buildEmoteUrl('7tv', id, '3x');
        if (!url || !urlLarge) continue;
        out.push({
          id,
          provider: '7tv',
          name: name.slice(0, 40),
          animated: Boolean(item.animated),
          url,
          urlLarge,
        });
      }
      return out;
    } catch {
      return [];
    }
  }

  async function fetchFfzEmotes(q: string): Promise<OnlineEmote[]> {
    try {
      const qs = new URLSearchParams({
        sort: 'count-desc',
        per_page: '24',
      });
      if (q) qs.set('q', q);
      const ffzRes = await fetch(`https://api.frankerfacez.com/v1/emotes?${qs.toString()}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4_500),
      });
      if (!ffzRes.ok) return [];
      const payload = (await ffzRes.json()) as {
        emoticons?: Array<{ id?: number | string; name?: string; animated?: boolean }>;
      };
      const items = payload?.emoticons ?? [];
      const out: OnlineEmote[] = [];
      for (const item of items) {
        const id = item.id != null ? String(item.id).trim() : '';
        const name = typeof item.name === 'string' ? item.name.trim() : '';
        if (!id || !name || !isValidEmoteId('ffz', id)) continue;
        const url = buildEmoteUrl('ffz', id, '2x');
        const urlLarge = buildEmoteUrl('ffz', id, '3x');
        if (!url || !urlLarge) continue;
        out.push({
          id,
          provider: 'ffz',
          name: name.slice(0, 40),
          animated: Boolean(item.animated),
          url,
          urlLarge,
        });
      }
      return out;
    } catch {
      return [];
    }
  }

  async function fetchBttvGlobalEmotes(q: string): Promise<OnlineEmote[]> {
    try {
      const now = Date.now();
      let list: OnlineEmote[];
      if (bttvGlobalCache && bttvGlobalCache.expiresAt > now) {
        list = bttvGlobalCache.emotes;
      } else {
        const res = await fetch('https://api.betterttv.net/3/cached/emotes/global', {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(4_000),
        });
        if (!res.ok) return [];
        const items = (await res.json()) as Array<{
          id?: string;
          code?: string;
          animated?: boolean;
        }>;
        list = [];
        for (const item of Array.isArray(items) ? items : []) {
          const id = typeof item.id === 'string' ? item.id.trim() : '';
          const name = typeof item.code === 'string' ? item.code.trim() : '';
          if (!id || !name || !isValidEmoteId('bttv', id)) continue;
          const url = buildEmoteUrl('bttv', id, '2x');
          const urlLarge = buildEmoteUrl('bttv', id, '3x');
          if (!url || !urlLarge) continue;
          list.push({
            id,
            provider: 'bttv',
            name: name.slice(0, 40),
            animated: Boolean(item.animated),
            url,
            urlLarge,
          });
        }
        bttvGlobalCache = { expiresAt: now + 15 * 60 * 1000, emotes: list };
      }
      if (!q) return list.slice(0, 18);
      const needle = q.toLowerCase();
      return list.filter((e) => e.name.toLowerCase().includes(needle)).slice(0, 12);
    } catch {
      return [];
    }
  }

  app.get('/api/emotes', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const q = rawQ.replace(/[^a-zA-Z0-9_ :-]/g, '').slice(0, 48);
    const cacheKey = q.toLowerCase();
    const now = Date.now();
    const hit = EMOTE_CACHE.get(cacheKey);
    if (hit && hit.expiresAt > now) {
      res.setHeader('Cache-Control', 'public, max-age=180');
      res.json({ ok: true, query: q, emotes: hit.emotes });
      return;
    }

    const [sevenTv, ffz, bttvGlobal] = await Promise.all([
      fetchSevenTvEmotes(q),
      fetchFfzEmotes(q),
      fetchBttvGlobalEmotes(q),
    ]);

    // Interleave 7TV, FFZ, and BTTV cleanly & deduplicate by lowercase name + provider
    const merged: OnlineEmote[] = [];
    const seenKeys = new Set<string>();
    const maxLen = Math.max(sevenTv.length, ffz.length, bttvGlobal.length);
    for (let i = 0; i < maxLen && merged.length < 48; i++) {
      for (const bucket of [sevenTv, ffz, bttvGlobal]) {
        const item = bucket[i];
        if (!item) continue;
        const key = `${item.provider}:${item.id}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        merged.push(item);
        if (merged.length >= 48) break;
      }
    }

    if (merged.length > 0) {
      if (EMOTE_CACHE.size > 120) {
        const firstKey = EMOTE_CACHE.keys().next().value;
        if (firstKey !== undefined) EMOTE_CACHE.delete(firstKey);
      }
      EMOTE_CACHE.set(cacheKey, { expiresAt: now + 5 * 60 * 1000, emotes: merged });
    }

    res.setHeader('Cache-Control', 'public, max-age=120');
    res.json({ ok: true, query: q, emotes: merged });
  });

  app.use(
    '/bot-proxy',
    express.raw({ type: '*/*', limit: '8mb' }),
    (req, res) => {
      void handleBotProxy(req, res);
    }
  );

  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'Not found.' });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr =
      process.env.DISABLE_HMR === 'true' ||
      !process.stdout.isTTY ||
      Boolean(process.env.APP_URL);
    const vite = await createViteServer({
      plugins: disableHmr
        ? [
            {
              name: 'ai-studio-disable-hmr-ws',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return code.replace(
                    /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                    'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
                  );
                }
                return null;
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        ws: disableHmr ? false : { server: httpServer },
        hmr: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/bot-proxy')) {
        res.status(404).json({ ok: false, error: 'Not found.' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App build not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Astral Fantasy server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
