import React, { useEffect, useState } from 'react';
import { type DiscordInlineNode } from '../../engine/emotes';
import { subscribeMessageReactions, toggleFirestoreReaction, type ChatReactionSummary } from '../../services/chatService';

export function SpoilerSpan({ children }: { children: React.ReactNode }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setRevealed((v) => !v);
      }}
      title={revealed ? 'Hide spoiler' : 'Reveal spoiler'}
      className={`inline px-2 py-[var(--sp-0)] rounded transition-colors cursor-pointer align-baseline ${
        revealed
          ? 'bg-[var(--surface)] text-[var(--ink)]'
          : 'bg-[var(--muted)]/35 text-transparent hover:bg-[var(--muted)]/50 select-none'
      }`}
    >
      <span className={revealed ? '' : 'opacity-0'}>{children}</span>
    </button>
  );
}

export function renderInlineNodes(
  nodes: DiscordInlineNode[],
  jumbo: boolean,
  keyPrefix = 'n'
): React.ReactNode {
  return nodes.map((node, idx) => {
    const k = `${keyPrefix}_${idx}`;
    switch (node.type) {
      case 'emote':
        return (
          <EmoteInlineImage
            key={k}
            url={node.url}
            urlLarge={node.urlLarge}
            name={node.name}
            jumbo={jumbo}
          />
        );
      case 'bold':
        return (
          <strong key={k} className="font-extrabold text-[var(--ink)]">
            {renderInlineNodes(node.children, jumbo, k)}
          </strong>
        );
      case 'italic':
        return (
          <em key={k} className="italic">
            {renderInlineNodes(node.children, jumbo, k)}
          </em>
        );
      case 'bold_italic':
        return (
          <strong key={k} className="font-extrabold italic text-[var(--ink)]">
            {renderInlineNodes(node.children, jumbo, k)}
          </strong>
        );
      case 'underline':
        return (
          <span key={k} className="underline underline-offset-2">
            {renderInlineNodes(node.children, jumbo, k)}
          </span>
        );
      case 'strike':
        return (
          <s key={k} className="line-through text-[var(--muted)]">
            {renderInlineNodes(node.children, jumbo, k)}
          </s>
        );
      case 'spoiler':
        return <SpoilerSpan key={k}>{renderInlineNodes(node.children, jumbo, k)}</SpoilerSpan>;
      case 'code':
        return (
          <code
            key={k}
            className="px-2 py-[var(--sp-0)] rounded bg-[var(--panel2)] border border-[var(--border-soft)] font-mono text-[length:var(--fs-xs)] text-[var(--gold-ink)]"
          >
            {node.value}
          </code>
        );
      case 'mention':
        return (
          <span
            key={k}
            className="px-1 py-[var(--sp-0)] rounded bg-[var(--gold2)]/20 text-[var(--gold-ink)] font-semibold"
          >
            {node.value}
          </span>
        );
      case 'channel':
        return (
          <span
            key={k}
            className="px-1 py-[var(--sp-0)] rounded bg-[var(--gold2)]/15 text-[var(--gold-ink)] font-semibold"
          >
            {node.value}
          </span>
        );
      case 'text':
      default:
        if (/^https?:\/\/[^\s<>]+$/i.test(node.value)) {
          return (
            <a
              key={k}
              href={node.value}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-[var(--gold-ink)] underline underline-offset-2 hover:brightness-110 break-all"
            >
              {node.value}
            </a>
          );
        }
        return <React.Fragment key={k}>{node.value}</React.Fragment>;
    }
  });
}

export const EmoteInlineImage = React.memo(function EmoteInlineImage({
  url,
  urlLarge,
  name,
  jumbo,
}: {
  url: string;
  urlLarge: string;
  name: string;
  jumbo: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url, urlLarge]);

  if (failed) {
    return (
      <span className="inline-block px-2 py-[var(--sp-0)] rounded bg-[var(--surface)] text-[length:var(--fs-2xs)] font-mono text-[var(--muted)] align-middle">
        :{name}:
      </span>
    );
  }

  return (
    <img
      src={jumbo ? urlLarge : url}
      alt={`:${name}:`}
      title={`:${name}:`}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={
        jumbo
          ? 'inline-block w-11 h-11 sm:w-12 sm:h-12 object-contain align-middle mx-0.5 my-0.5 select-none'
          : 'inline-block w-6 h-6 object-contain align-middle mx-0.5 -mt-0.5 select-none'
      }
    />
  );
});

export const MessageReactionBar = React.memo(function MessageReactionBar({
  roomId,
  messageId,
  myFirebaseUid,
}: {
  roomId: string;
  messageId: string;
  myFirebaseUid: string;
}) {
  const [reactions, setReactions] = useState<ChatReactionSummary[]>([]);

  useEffect(() => {
    return subscribeMessageReactions(roomId, messageId, myFirebaseUid, setReactions);
  }, [myFirebaseUid, messageId, roomId]);

  if (reactions.length === 0) return null;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {reactions.map((rx) => (
        <button
          key={rx.emoji}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void toggleFirestoreReaction(roomId, messageId, myFirebaseUid, rx.emoji);
          }}
          className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[length:var(--fs-2xs)] font-bold tabular-nums border cursor-pointer transition-colors ${
            rx.reactedByMe
              ? 'bg-[var(--gold2)]/20 border-[var(--gold2)]/55 text-[var(--gold-ink)]'
              : 'bg-[var(--surface)] border-[var(--border-soft)] text-[var(--ink)] hover:bg-[var(--card-hover)]'
          }`}
        >
          <span>{rx.emoji}</span>
          <span>{rx.count}</span>
        </button>
      ))}
    </div>
  );
});

export function formatReadableCopyText(body: string): string {
  return body.replace(
    /\[\[emote:(?:7tv|ffz|bttv):[a-zA-Z0-9_-]{1,48}:([a-zA-Z0-9_~!.-]{1,40})\]\]/g,
    ':$1:'
  );
}

export const QUICK_REACTION_EMOJIS = ['🔥', '❤️', '😂', '🥺', '👍', '✨'];
