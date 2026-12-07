export type EmoteProvider = '7tv' | 'ffz' | 'bttv';

export interface OnlineEmote {
  id: string;
  provider: EmoteProvider;
  name: string;
  animated: boolean;
  url: string;
  urlLarge: string;
}

export type MessageSegment =
  | {
      type: 'text';
      value: string;
    }
  | {
      type: 'mention';
      value: string;
    }
  | {
      type: 'emote';
      provider: EmoteProvider;
      id: string;
      name: string;
      url: string;
      urlLarge: string;
    };

const EMOTE_TOKEN_REGEX =
  /\[\[emote:(7tv|ffz|bttv):([a-zA-Z0-9_-]{1,48}):([a-zA-Z0-9_~!.-]{1,40})\]\]/g;
const MENTION_REGEX = /(@[a-zA-Z0-9_.-]{2,32})/g;

export function isValidEmoteId(provider: EmoteProvider, id: string): boolean {
  if (!id) return false;
  if (provider === 'ffz') {
    return /^[0-9]{1,12}$/.test(id);
  }
  return /^[a-zA-Z0-9_-]{4,48}$/.test(id);
}

export function buildEmoteUrl(
  provider: EmoteProvider,
  id: string,
  size: '1x' | '2x' | '3x' = '2x'
): string | null {
  if (!isValidEmoteId(provider, id)) return null;
  if (provider === '7tv') {
    return `https://cdn.7tv.app/emote/${id}/${size}.webp`;
  }
  if (provider === 'bttv') {
    return `https://cdn.betterttv.net/emote/${id}/${size}`;
  }
  if (provider === 'ffz') {
    const ffzScale = size === '3x' ? '4' : size === '2x' ? '2' : '1';
    return `https://cdn.frankerfacez.com/emote/${id}/${ffzScale}`;
  }
  return null;
}

export function sanitizeEmoteName(name: string): string {
  const cleaned = String(name || 'emote')
    .trim()
    .replace(/[^a-zA-Z0-9_~!.-]/g, '_');
  return (cleaned || 'emote').slice(0, 40);
}

export function formatEmoteToken(emote: Pick<OnlineEmote, 'provider' | 'id' | 'name'>): string {
  if (!isValidEmoteId(emote.provider, emote.id)) {
    return `:${sanitizeEmoteName(emote.name)}:`;
  }
  return `[[emote:${emote.provider}:${emote.id}:${sanitizeEmoteName(emote.name)}]]`;
}

function splitMentions(text: string): MessageSegment[] {
  if (!text) return [];
  const out: MessageSegment[] = [];
  let lastIdx = 0;
  MENTION_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MENTION_REGEX.exec(text)) !== null) {
    if (match.index > lastIdx) {
      out.push({ type: 'text', value: text.slice(lastIdx, match.index) });
    }
    out.push({ type: 'mention', value: match[1] });
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < text.length) {
    out.push({ type: 'text', value: text.slice(lastIdx) });
  }
  return out;
}

export function parseMessageSegments(body: string): MessageSegment[] {
  if (!body) return [];
  const out: MessageSegment[] = [];
  let lastIdx = 0;
  EMOTE_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = EMOTE_TOKEN_REGEX.exec(body)) !== null) {
    if (match.index > lastIdx) {
      out.push(...splitMentions(body.slice(lastIdx, match.index)));
    }
    const provider = match[1] as EmoteProvider;
    const id = match[2];
    const name = match[3];
    const url = buildEmoteUrl(provider, id, '2x');
    const urlLarge = buildEmoteUrl(provider, id, '3x');
    if (url && urlLarge) {
      out.push({
        type: 'emote',
        provider,
        id,
        name,
        url,
        urlLarge,
      });
    } else {
      out.push({ type: 'text', value: `:${name}:` });
    }
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < body.length) {
    out.push(...splitMentions(body.slice(lastIdx)));
  }
  return out;
}

export function isJumboEmoteOnly(segments: MessageSegment[]): boolean {
  let emoteCount = 0;
  for (const seg of segments) {
    if (seg.type === 'emote') {
      emoteCount += 1;
    } else if (seg.type === 'mention') {
      return false;
    } else if (seg.value.trim().length > 0) {
      return false;
    }
  }
  return emoteCount >= 1 && emoteCount <= 5;
}

export function extractEmoteTokensFromDraft(draft: string): Array<{
  token: string;
  name: string;
  url: string;
}> {
  const found: Array<{ token: string; name: string; url: string }> = [];
  const seen = new Set<string>();
  EMOTE_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = EMOTE_TOKEN_REGEX.exec(draft)) !== null) {
    const token = match[0];
    if (seen.has(token)) continue;
    const url = buildEmoteUrl(match[1] as EmoteProvider, match[2], '2x');
    if (url) {
      seen.add(token);
      found.push({ token, name: match[3], url });
    }
  }
  return found;
}

export function isSameCalendarDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function shouldGroupChatMessages(
  prev: { senderKey: string; createdAtMs: number } | null | undefined,
  next: { senderKey: string; createdAtMs: number }
): boolean {
  if (!prev) return false;
  if (!prev.senderKey || prev.senderKey !== next.senderKey) return false;
  if (!isSameCalendarDay(prev.createdAtMs, next.createdAtMs)) return false;
  const delta = next.createdAtMs - prev.createdAtMs;
  return delta >= 0 && delta < 5 * 60 * 1000;
}

export function formatDiscordCompactTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '';
  }
}

export function formatDiscordDayDivider(ts: number, nowMs = Date.now()): string {
  try {
    if (isSameCalendarDay(ts, nowMs)) return 'Today';
    const yesterday = nowMs - 24 * 60 * 60 * 1000;
    if (isSameCalendarDay(ts, yesterday)) return 'Yesterday';
    return new Date(ts).toLocaleDateString([], {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function formatDiscordHeaderTime(ts: number, nowMs = Date.now()): string {
  const time = formatDiscordCompactTime(ts);
  try {
    if (isSameCalendarDay(ts, nowMs)) return `Today at ${time}`;
    const yesterday = nowMs - 24 * 60 * 60 * 1000;
    if (isSameCalendarDay(ts, yesterday)) return `Yesterday at ${time}`;
    const datePart = new Date(ts).toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    return `${datePart} ${time}`;
  } catch {
    return time;
  }
}

export type ModerationLevel = 'strict' | 'standard' | 'off';

export type DiscordInlineNode =
  | { type: 'text'; value: string }
  | { type: 'bold'; children: DiscordInlineNode[] }
  | { type: 'italic'; children: DiscordInlineNode[] }
  | { type: 'bold_italic'; children: DiscordInlineNode[] }
  | { type: 'underline'; children: DiscordInlineNode[] }
  | { type: 'strike'; children: DiscordInlineNode[] }
  | { type: 'spoiler'; children: DiscordInlineNode[] }
  | { type: 'code'; value: string }
  | { type: 'mention'; value: string }
  | { type: 'channel'; value: string }
  | {
      type: 'emote';
      provider: EmoteProvider;
      id: string;
      name: string;
      url: string;
      urlLarge: string;
    };

export type DiscordBlockNode =
  | { type: 'codeblock'; lang: string; value: string }
  | { type: 'quote'; children: DiscordInlineNode[] }
  | { type: 'paragraph'; children: DiscordInlineNode[] };

function parseInlineBaseTokens(text: string): DiscordInlineNode[] {
  if (!text) return [];
  const out: DiscordInlineNode[] = [];
  const baseRegex =
    /(\[\[emote:(7tv|ffz|bttv):([a-zA-Z0-9_-]{1,48}):([a-zA-Z0-9_~!.-]{1,40})\]\])|(https?:\/\/[^\s<>]+)|(@[a-zA-Z0-9_.-]{2,32})|(#[a-zA-Z0-9_-]{2,32})/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = baseRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      out.push({ type: 'text', value: text.slice(lastIdx, match.index) });
    }
    if (match[1]) {
      const provider = match[2] as EmoteProvider;
      const id = match[3];
      const name = match[4];
      const url = buildEmoteUrl(provider, id, '2x');
      const urlLarge = buildEmoteUrl(provider, id, '3x');
      if (url && urlLarge) {
        out.push({ type: 'emote', provider, id, name, url, urlLarge });
      } else {
        out.push({ type: 'text', value: `:${name}:` });
      }
    } else if (match[5]) {
      // Preserve URLs verbatim so underscores/asterisks inside URLs aren't stylized
      out.push({ type: 'text', value: match[5] });
    } else if (match[6]) {
      out.push({ type: 'mention', value: match[6] });
    } else if (match[7]) {
      out.push({ type: 'channel', value: match[7] });
    }
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < text.length) {
    out.push({ type: 'text', value: text.slice(lastIdx) });
  }
  return out;
}

const INLINE_FORMAT_REGEX =
  /(`[^`\n]+`)|(\|\|.+?\|\|)|(\*\*\*[^*\n]+?\*\*\*)|(\*\*[^*\n]+?\*\*)|(~~[^~\n]+?~~)|(__[^_\n]+?__)|(\*[^*\s][^*\n]*?\*)|((?<![a-zA-Z0-9_])_[^_\s][^_\n]*?_(?![a-zA-Z0-9_]))/g;

function parseDiscordInlineFormatting(text: string, depth = 0): DiscordInlineNode[] {
  if (!text) return [];
  if (depth > 3) return parseInlineBaseTokens(text);

  const out: DiscordInlineNode[] = [];
  // Keep URLs & emote tokens atomic before styling
  const atomicRegex =
    /(\[\[emote:(?:7tv|ffz|bttv):[a-zA-Z0-9_-]{1,48}:[a-zA-Z0-9_~!.-]{1,40}\]\])|(https?:\/\/[^\s<>]+)/g;
  let lastAtomic = 0;
  let atomicMatch: RegExpExecArray | null;

  const processNonAtomic = (chunk: string) => {
    if (!chunk) return;
    let lastIdx = 0;
    const fmt = new RegExp(INLINE_FORMAT_REGEX.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = fmt.exec(chunk)) !== null) {
      if (m.index > lastIdx) {
        out.push(...parseInlineBaseTokens(chunk.slice(lastIdx, m.index)));
      }
      const token = m[0];
      if (m[1]) {
        out.push({ type: 'code', value: token.slice(1, -1) });
      } else if (m[2]) {
        out.push({ type: 'spoiler', children: parseDiscordInlineFormatting(token.slice(2, -2), depth + 1) });
      } else if (m[3]) {
        out.push({ type: 'bold_italic', children: parseDiscordInlineFormatting(token.slice(3, -3), depth + 1) });
      } else if (m[4]) {
        out.push({ type: 'bold', children: parseDiscordInlineFormatting(token.slice(2, -2), depth + 1) });
      } else if (m[5]) {
        out.push({ type: 'strike', children: parseDiscordInlineFormatting(token.slice(2, -2), depth + 1) });
      } else if (m[6]) {
        out.push({ type: 'underline', children: parseDiscordInlineFormatting(token.slice(2, -2), depth + 1) });
      } else if (m[7]) {
        out.push({ type: 'italic', children: parseDiscordInlineFormatting(token.slice(1, -1), depth + 1) });
      } else if (m[8]) {
        out.push({ type: 'underline', children: parseDiscordInlineFormatting(token.slice(1, -1), depth + 1) });
      }
      lastIdx = m.index + token.length;
    }
    if (lastIdx < chunk.length) {
      out.push(...parseInlineBaseTokens(chunk.slice(lastIdx)));
    }
  };

  while ((atomicMatch = atomicRegex.exec(text)) !== null) {
    if (atomicMatch.index > lastAtomic) {
      processNonAtomic(text.slice(lastAtomic, atomicMatch.index));
    }
    out.push(...parseInlineBaseTokens(atomicMatch[0]));
    lastAtomic = atomicMatch.index + atomicMatch[0].length;
  }
  if (lastAtomic < text.length) {
    processNonAtomic(text.slice(lastAtomic));
  }
  return out;
}

export function parseDiscordMarkdown(body: string, enableMarkdown = true): DiscordBlockNode[] {
  if (!body) return [];
  if (!enableMarkdown) {
    return body.split('\n').map((line) => ({
      type: 'paragraph',
      children: parseInlineBaseTokens(line),
    }));
  }

  const blocks: DiscordBlockNode[] = [];
  const codeBlockRegex = /```([a-zA-Z0-9_-]{0,16})\n?([\s\S]*?)```/g;
  let lastIdx = 0;
  let cbMatch: RegExpExecArray | null;

  const pushTextLines = (segment: string) => {
    const lines = segment.split('\n');
    for (const rawLine of lines) {
      if (rawLine.startsWith('> ')) {
        blocks.push({
          type: 'quote',
          children: parseDiscordInlineFormatting(rawLine.slice(2)),
        });
      } else {
        blocks.push({
          type: 'paragraph',
          children: parseDiscordInlineFormatting(rawLine),
        });
      }
    }
  };

  while ((cbMatch = codeBlockRegex.exec(body)) !== null) {
    if (cbMatch.index > lastIdx) {
      const before = body.slice(lastIdx, cbMatch.index).replace(/\n$/, '');
      if (before) pushTextLines(before);
    }
    blocks.push({
      type: 'codeblock',
      lang: (cbMatch[1] || '').trim(),
      value: cbMatch[2].replace(/^\n+|\n+$/g, ''),
    });
    lastIdx = cbMatch.index + cbMatch[0].length;
  }

  if (lastIdx < body.length) {
    const rest = body.slice(lastIdx).replace(/^\n/, '');
    if (rest) pushTextLines(rest);
  }

  return blocks;
}

export function formatReplySnippet(body: string, maxLen = 84): string {
  const flat = String(body || '')
    .replace(EMOTE_TOKEN_REGEX, (_, _p, _id, name) => `:${name}:`)
    .replace(/\s+/g, ' ')
    .trim();
  if (!flat) return '[media attachment]';
  if (flat.length <= maxLen) return flat;
  return `${flat.slice(0, Math.max(12, maxLen - 3)).trimEnd()}...`;
}

export function isAllowedChatImageUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (/^\/api\/chat-images\/[a-zA-Z0-9_-]{6,64}$/.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const SEVERE_BLOCK_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'phishing-link', regex: /discord-?(?:nitro|gift|app\.co)|steamcommunity\.ru|grabify\.link|iplogger\.org/i },
  { label: 'xss-uri', regex: /(?:javascript|vbscript):|data:text\/html/i },
  { label: 'severe-slur', regex: /\b(?:nigg(?:er|a)s?|faggot(?:s)?|kike(?:s)?|chink(?:s)?|trann(?:y|ies))\b/i },
];

const PROFANITY_LIST = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dickhead',
  'motherfucker',
  'cunt',
  'slut',
  'whore',
];

export interface ModerationResult {
  allowed: boolean;
  cleaned: string;
  flagged: boolean;
  flaggedTerms: string[];
  blockedReason?: string;
}

export function moderateChatText(
  rawText: string,
  level: ModerationLevel = 'standard'
): ModerationResult {
  const text = String(rawText || '').trim();
  for (const rule of SEVERE_BLOCK_PATTERNS) {
    if (rule.regex.test(text)) {
      return {
        allowed: false,
        cleaned: text,
        flagged: true,
        flaggedTerms: [rule.label],
        blockedReason:
          rule.label === 'phishing-link' || rule.label === 'xss-uri'
            ? 'Message blocked: unsafe or phishing link detected.'
            : 'Message blocked by Astral moderation: abusive language is not permitted.',
      };
    }
  }

  const flaggedTerms: string[] = [];
  let cleaned = text;
  for (const word of PROFANITY_LIST) {
    const re = new RegExp(`\\b${word}(?:s|ed|ing|er)?\\b`, 'gi');
    if (re.test(cleaned)) {
      flaggedTerms.push(word);
      if (level !== 'off') {
        cleaned = cleaned.replace(re, (matched) => `${matched[0]}${'*'.repeat(Math.max(2, matched.length - 1))}`);
      }
    }
  }

  if (level === 'strict' && flaggedTerms.length >= 2) {
    return {
      allowed: false,
      cleaned,
      flagged: true,
      flaggedTerms,
      blockedReason: 'Message held by strict chat moderation.',
    };
  }

  return {
    allowed: true,
    cleaned,
    flagged: flaggedTerms.length > 0,
    flaggedTerms,
  };
}

export function filterChatMessages<T extends { senderName: string; body: string }>(
  messages: readonly T[],
  rawQuery: string
): T[] {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return [...messages];
  return messages.filter(
    (msg) =>
      msg.senderName.toLowerCase().includes(q) ||
      formatReplySnippet(msg.body, 500).toLowerCase().includes(q)
  );
}

