import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmoteUrl,
  extractEmoteTokensFromDraft,
  formatEmoteToken,
  isJumboEmoteOnly,
  isSameCalendarDay,
  parseMessageSegments,
  shouldGroupChatMessages,
} from './emotes';

test('buildEmoteUrl validates providers and IDs strictly', () => {
  assert.equal(
    buildEmoteUrl('7tv', '01M87EVPA2SJCFHVBZPEKM70TP', '2x'),
    'https://cdn.7tv.app/emote/01M87EVPA2SJCFHVBZPEKM70TP/2x.webp'
  );
  assert.equal(
    buildEmoteUrl('ffz', '398047', '3x'),
    'https://cdn.frankerfacez.com/emote/398047/4'
  );
  assert.equal(
    buildEmoteUrl('bttv', '54fa8f1401e468494b85b537', '2x'),
    'https://cdn.betterttv.net/emote/54fa8f1401e468494b85b537/2x'
  );
  assert.equal(buildEmoteUrl('ffz', 'not-numeric', '2x'), null);
  assert.equal(buildEmoteUrl('7tv', '../etc/passwd', '2x'), null);
});

test('formatEmoteToken and parseMessageSegments roundtrip cleanly', () => {
  const token = formatEmoteToken({
    provider: '7tv',
    id: '01M87EVPA2SJCFHVBZPEKM70TP',
    name: 'catJAM!',
  });
  assert.equal(token, '[[emote:7tv:01M87EVPA2SJCFHVBZPEKM70TP:catJAM!]]');

  const parsed = parseMessageSegments(`GG @SungJinWoo ${token} let's raid!`);
  assert.equal(parsed.length, 5);
  assert.deepEqual(parsed[0], { type: 'text', value: 'GG ' });
  assert.deepEqual(parsed[1], { type: 'mention', value: '@SungJinWoo' });
  assert.deepEqual(parsed[2], { type: 'text', value: ' ' });
  assert.equal(parsed[3]?.type, 'emote');
  if (parsed[3]?.type === 'emote') {
    assert.equal(parsed[3].name, 'catJAM!');
    assert.equal(parsed[3].url, 'https://cdn.7tv.app/emote/01M87EVPA2SJCFHVBZPEKM70TP/2x.webp');
  }
  assert.deepEqual(parsed[4], { type: 'text', value: " let's raid!" });
});

test('isJumboEmoteOnly detects 1-5 emote-only messages', () => {
  const single = parseMessageSegments('[[emote:7tv:01M87EVPA2SJCFHVBZPEKM70TP:cat]]');
  assert.equal(isJumboEmoteOnly(single), true);

  const mixed = parseMessageSegments('nice [[emote:7tv:01M87EVPA2SJCFHVBZPEKM70TP:cat]]');
  assert.equal(isJumboEmoteOnly(mixed), false);

  const mentionAndEmote = parseMessageSegments('@Gojo [[emote:7tv:01M87EVPA2SJCFHVBZPEKM70TP:cat]]');
  assert.equal(isJumboEmoteOnly(mentionAndEmote), false);

  const sixEmotes = parseMessageSegments(
    Array.from({ length: 6 }, () => '[[emote:7tv:01M87EVPA2SJCFHVBZPEKM70TP:cat]]').join(' ')
  );
  assert.equal(isJumboEmoteOnly(sixEmotes), false);
});

test('extractEmoteTokensFromDraft deduplicates draft emote previews', () => {
  const draft =
    '[[emote:ffz:398047:CatWhat]] hello [[emote:ffz:398047:CatWhat]] [[emote:bttv:54fa8f1401e468494b85b537:tf]]';
  const tokens = extractEmoteTokensFromDraft(draft);
  assert.equal(tokens.length, 2);
  assert.equal(tokens[0]?.name, 'CatWhat');
  assert.equal(tokens[1]?.name, 'tf');
});

test('shouldGroupChatMessages groups same sender within 5 min on same calendar day', () => {
  const t1 = new Date(2026, 11, 1, 14, 10, 0).getTime();
  const t2 = new Date(2026, 11, 1, 14, 14, 30).getTime();
  const t3 = new Date(2026, 11, 1, 14, 16, 0).getTime();
  const nextDay = new Date(2026, 11, 2, 0, 1, 0).getTime();

  assert.equal(isSameCalendarDay(t1, t2), true);
  assert.equal(isSameCalendarDay(t1, nextDay), false);

  assert.equal(
    shouldGroupChatMessages({ senderKey: 'u1', createdAtMs: t1 }, { senderKey: 'u1', createdAtMs: t2 }),
    true
  );
  assert.equal(
    shouldGroupChatMessages({ senderKey: 'u1', createdAtMs: t1 }, { senderKey: 'u1', createdAtMs: t3 }),
    false
  );
  assert.equal(
    shouldGroupChatMessages({ senderKey: 'u1', createdAtMs: t1 }, { senderKey: 'u2', createdAtMs: t2 }),
    false
  );
});

import {
  filterChatMessages,
  formatReplySnippet,
  isAllowedChatImageUrl,
  moderateChatText,
  parseDiscordMarkdown,
} from './emotes';

test('parseDiscordMarkdown supports Discord tricks formatting, quotes, code blocks, spoilers, mentions, and channels', () => {
  const rich = parseDiscordMarkdown(
    '> **Leader** says *attack* ***now*** __please__ ~~retreat~~ ||secret loot|| in #guild-hall @Nieves1 `dmg=99`'
  );
  assert.equal(rich.length, 1);
  assert.equal(rich[0]?.type, 'quote');
  if (rich[0]?.type === 'quote') {
    const types = rich[0].children.map((c) => c.type);
    assert.ok(types.includes('bold'));
    assert.ok(types.includes('italic'));
    assert.ok(types.includes('bold_italic'));
    assert.ok(types.includes('underline'));
    assert.ok(types.includes('strike'));
    assert.ok(types.includes('spoiler'));
    assert.ok(types.includes('channel'));
    assert.ok(types.includes('mention'));
    assert.ok(types.includes('code'));
  }

  const singleUnderline = parseDiscordMarkdown('check _this word_ and keep user_name_1 intact');
  assert.equal(singleUnderline[0]?.type, 'paragraph');
  if (singleUnderline[0]?.type === 'paragraph') {
    assert.ok(singleUnderline[0].children.some((c) => c.type === 'underline'));
    assert.ok(singleUnderline[0].children.some((c) => c.type === 'text' && c.value.includes('user_name_1')));
  }

  const codeBlock = parseDiscordMarkdown('hello\n```ts\nconst dmg = 42;\n```\ndone');
  assert.equal(codeBlock[0]?.type, 'paragraph');
  assert.equal(codeBlock[1]?.type, 'codeblock');
  if (codeBlock[1]?.type === 'codeblock') {
    assert.equal(codeBlock[1].lang, 'ts');
    assert.equal(codeBlock[1].value, 'const dmg = 42;');
  }
  assert.equal(codeBlock[2]?.type, 'paragraph');
});

test('moderateChatText blocks phishing/XSS/slurs, masks profanity, and respects moderation levels', () => {
  const phishing = moderateChatText('Free gift at https://discord-nitro.com/claim', 'off');
  assert.equal(phishing.allowed, false);
  assert.match(phishing.blockedReason ?? '', /phishing/i);

  const profanityStd = moderateChatText('what the fuck is happening', 'standard');
  assert.equal(profanityStd.allowed, true);
  assert.equal(profanityStd.flagged, true);
  assert.equal(profanityStd.cleaned.includes('f***'), true);

  const profanityStrict = moderateChatText('fuck this shit', 'strict');
  assert.equal(profanityStrict.allowed, false);

  const clean = moderateChatText('GG everyone at floor 50!', 'strict');
  assert.equal(clean.allowed, true);
  assert.equal(clean.flagged, false);
});

test('formatReplySnippet and isAllowedChatImageUrl validate safely', () => {
  assert.equal(
    formatReplySnippet('Look [[emote:7tv:01M87EVPA2SJCFHVBZPEKM70TP:catJAM]] nice raid'),
    'Look :catJAM: nice raid'
  );
  assert.equal(formatReplySnippet(''), '[media attachment]');

  assert.equal(isAllowedChatImageUrl('/api/chat-images/img_abc123'), true);
  assert.equal(isAllowedChatImageUrl('https://i.ibb.co/example/pic.png'), true);
  assert.equal(isAllowedChatImageUrl('http://insecure.example.com/pic.png'), false);
  assert.equal(isAllowedChatImageUrl('javascript:alert(1)'), false);
});

test('filterChatMessages filters by sender, text, and emote name cleanly', () => {
  const sample = [
    { senderName: 'Aria', body: 'Who wants to run floor 40?' },
    { senderName: 'Kael', body: 'Looking for healer [[emote:7tv:01M87EVPA2SJCFHVBZPEKM70TP:catJAM]]' },
    { senderName: 'Vesper', body: 'GGs on the boss drop!' },
  ];
  assert.equal(filterChatMessages(sample, '').length, 3);
  assert.equal(filterChatMessages(sample, '   ').length, 3);
  assert.deepEqual(
    filterChatMessages(sample, 'kael').map((m) => m.senderName),
    ['Kael']
  );
  assert.deepEqual(
    filterChatMessages(sample, 'catjam').map((m) => m.senderName),
    ['Kael']
  );
  assert.deepEqual(
    filterChatMessages(sample, 'floor 40').map((m) => m.senderName),
    ['Aria']
  );
});
