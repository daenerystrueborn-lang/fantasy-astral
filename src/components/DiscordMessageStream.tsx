import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { isSeen } from '../engine/presence';
import { computeWindow, CHAT_WINDOW_SIZE, CHAT_WINDOW_STEP, findUnreadAnchorId, readLastRead, writeLastRead } from '../engine/chatWindow';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  getEffectivePlayerCosmetics,
  getGoldTagById,
  type PlayerCosmetics,
} from '../data/goldStylePack';
import {
  filterChatMessages,
  formatDiscordCompactTime,
  formatDiscordDayDivider,
  formatDiscordHeaderTime,
  isJumboEmoteOnly,
  isSameCalendarDay,
  parseDiscordMarkdown,
  parseMessageSegments,
  shouldGroupChatMessages,
  type DiscordInlineNode,
} from '../engine/emotes';
import { canBlockPlayer, type ChatVisualStyle } from '../engine/gameRules';
import {
  subscribeMessageReactions,
  toggleFirestoreReaction,
  type ChatReactionSummary,
} from '../services/chatService';
import { GoldTagChip, StyledPlayerName } from './GoldElements';
import { GoldIcon, PlayerAvatarImg } from './Icons';
import { renderInlineNodes, MessageReactionBar, formatReadableCopyText, QUICK_REACTION_EMOJIS } from './chat/messageParts';

export interface DiscordStreamMessage {
  id: string;
  senderKey: string;
  senderFirebaseUid?: string;
  astralUid?: string;
  senderName: string;
  senderAvatar?: string;
  body: string;
  replyToId?: string;
  replyToSender?: string;
  replyToSnippet?: string;
  imageUrl?: string;
  moderationFlag?: 'clean' | 'sensitive';
  createdAtMs: number;
  canDelete: boolean;
  /** Set only on locally queued messages that Firestore has not confirmed yet. */
  status?: 'sending' | 'failed';
}

export interface DmRecipientSummary {
  uid?: string;
  name: string;
  avatarUrl?: string | null;
  subtitle?: string | null;
  styleId?: string | null;
  cosmeticsEnabled?: boolean;
}

interface DiscordMessageStreamProps {
  channelTitle: string;
  channelPrefix: '#' | '@';
  channelDescription: string;
  channelCrestUrl?: string | null;
  dmMode?: boolean;
  dmRecipient?: DmRecipientSummary | null;
  roomId?: string;
  myFirebaseUid?: string | null;
  myAstralUid?: string | null;
  messages: DiscordStreamMessage[];
  loading: boolean;
  error: string | null;
  statusNote?: string | null;
  emptyPrompt: string;
  searchQuery?: string;
  onClearSearch?: () => void;
  quickStarters?: string[];
  onQuickStarter?: (text: string) => void;
  playerStyles: Record<string, PlayerCosmetics>;
  currentPlayerName?: string;
  chatStyle?: ChatVisualStyle;
  enableMarkdown?: boolean;
  largeEmotes?: boolean;
  showChatImages?: boolean;
  blurChatImages?: boolean;
  blockedSenderKeys?: Set<string>;
  onOpenPlayer?: (uid: string) => void;
  onReplyMessage?: (msg: DiscordStreamMessage) => void;
  onReplyMention: (senderName: string) => void;
  onBlockSender?: (msg: DiscordStreamMessage) => void;
  onReportMessage?: (msg: DiscordStreamMessage) => void;
  onDeleteMessage?: (id: string) => void;
  onRetry?: () => void;
  peerTyping?: boolean;
  /** Peer's last read time; shows "Seen" under my newest message in DMs. */
  peerReadAtMs?: number | null;
  onRetryMessage?: (id: string) => void;
  onDiscardMessage?: (id: string) => void;
  endRef: React.RefObject<HTMLDivElement | null>;
}


export const DiscordMessageStream = React.memo(function DiscordMessageStream({
  channelTitle,
  channelPrefix,
  channelDescription,
  channelCrestUrl,
  dmMode = false,
  dmRecipient = null,
  roomId,
  myFirebaseUid,
  myAstralUid,
  messages,
  loading,
  error,
  statusNote,
  emptyPrompt,
  searchQuery = '',
  onClearSearch,
  quickStarters,
  onQuickStarter,
  playerStyles,
  currentPlayerName,
  chatStyle = 'glass',
  enableMarkdown = true,
  largeEmotes = true,
  showChatImages = true,
  blurChatImages = false,
  blockedSenderKeys,
  onOpenPlayer,
  onReplyMessage,
  onReplyMention,
  onBlockSender,
  onReportMessage,
  onDeleteMessage,
  onRetry,
  onRetryMessage,
  onDiscardMessage,
  peerTyping = false,
  peerReadAtMs = null,
  endRef,
}: DiscordMessageStreamProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [reactPickerMsgId, setReactPickerMsgId] = useState<string | null>(null);
  const [activeMobileActionsId, setActiveMobileActionsId] = useState<string | null>(null);
  const [revealedImages, setRevealedImages] = useState<Set<string>>(() => new Set());
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const [windowSize, setWindowSize] = useState(CHAT_WINDOW_SIZE);
  const pendingScrollRestoreRef = useRef<number | null>(null);
  const [unreadAnchorId, setUnreadAnchorId] = useState<string | null>(null);
  const unreadResolvedForRoomRef = useRef<string | null>(null);

  const filteredMessages = useMemo(() => {
    const unblocked =
      !blockedSenderKeys || blockedSenderKeys.size === 0
        ? messages
        : messages.filter(
            (m) =>
              !blockedSenderKeys.has(m.senderKey) &&
              !(m.senderFirebaseUid && blockedSenderKeys.has(m.senderFirebaseUid)) &&
              !(m.astralUid && blockedSenderKeys.has(m.astralUid))
          );
    return filterChatMessages(unblocked, searchQuery);
  }, [blockedSenderKeys, messages, searchQuery]);

  // Render only the newest slice; older history loads on demand so long chats stay fast.
  const { visible: visibleMessages, hiddenCount } = useMemo(
    () => (searchQuery.trim() ? { visible: filteredMessages, hiddenCount: 0 } : computeWindow(filteredMessages, windowSize)),
    [filteredMessages, searchQuery, windowSize]
  );

  useEffect(() => {
    setWindowSize(CHAT_WINDOW_SIZE);
    setUnreadAnchorId(null);
    unreadResolvedForRoomRef.current = null;
  }, [roomId]);

  // Work out the "new messages" divider once per room, from the previously stored read marker.
  useEffect(() => {
    if (!roomId || messages.length === 0 || unreadResolvedForRoomRef.current === roomId) return;
    unreadResolvedForRoomRef.current = roomId;
    const anchor = findUnreadAnchorId(
      messages,
      readLastRead(roomId),
      (m) =>
        Boolean(
          (myFirebaseUid && m.senderFirebaseUid === myFirebaseUid) ||
            (myAstralUid && (m.astralUid === myAstralUid || m.senderKey === myAstralUid))
        )
    );
    setUnreadAnchorId(anchor);
  }, [messages, roomId, myFirebaseUid, myAstralUid]);

  // Advance the read marker while the person is looking at the newest messages.
  useEffect(() => {
    if (!roomId || messages.length === 0) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    if (!isNearBottomRef.current) return;
    writeLastRead(roomId, messages[messages.length - 1].createdAtMs);
  }, [messages, roomId]);

  const lastOwnMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (
        (myFirebaseUid && m.senderFirebaseUid === myFirebaseUid) ||
        (myAstralUid && (m.astralUid === myAstralUid || m.senderKey === myAstralUid))
      ) {
        return m;
      }
    }
    return null;
  }, [messages, myFirebaseUid, myAstralUid]);

  const loadEarlier = () => {
    const el = scrollContainerRef.current;
    pendingScrollRestoreRef.current = el ? el.scrollHeight - el.scrollTop : null;
    setWindowSize((n) => n + CHAT_WINDOW_STEP);
  };

  // Keep the reading position steady when older messages are prepended.
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (el && pendingScrollRestoreRef.current !== null) {
      el.scrollTop = el.scrollHeight - pendingScrollRestoreRef.current;
      pendingScrollRestoreRef.current = null;
    }
  }, [visibleMessages]);

  const handleCopy = (msg: DiscordStreamMessage) => {
    const clean = formatReadableCopyText(msg.body);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(clean).catch(() => {});
      setCopiedId(msg.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === msg.id ? null : prev));
      }, 1500);
    }
  };

  const myMentionNeedle = useMemo(() => {
    const n = (currentPlayerName || '').trim().replace(/\s+/g, '');
    return n ? `@${n.toLowerCase()}` : '';
  }, [currentPlayerName]);

  const glassMode = chatStyle === 'glass';

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom <= 140;
    setShowJumpToBottom(distanceFromBottom > 160);
    if (el.scrollTop < 80 && hiddenCount > 0 && pendingScrollRestoreRef.current === null) {
      loadEarlier();
    }
  };

  // Pin latest message directly above the composer as the soft keyboard resizes the pane
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastHeight = el.clientHeight;
    const ro = new ResizeObserver(() => {
      const nextHeight = el.clientHeight;
      if (nextHeight !== lastHeight) {
        const shrank = nextHeight < lastHeight;
        lastHeight = nextHeight;
        if (shrank && isNearBottomRef.current) {
          el.scrollTop = el.scrollHeight;
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const jumpToLatest = () => {
    isNearBottomRef.current = true;
    const reduceMotion =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    endRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'end' });
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-transparent flex flex-col justify-between"
      >
        <div className="flex-1 flex flex-col justify-end py-3">
          {statusNote ? (
            <div className="my-auto py-12 px-6 text-center max-w-md mx-auto space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--gold-ink)]">
                <GoldIcon name="chat" className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-[var(--ink)]">{channelTitle}</p>
              <p className="text-xs text-[var(--muted)] leading-relaxed">{statusNote}</p>
            </div>
          ) : loading && visibleMessages.length === 0 ? (
            <div className="px-4 sm:px-6 space-y-5 my-auto">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-start gap-4 animate-pulse">
                  <div className="w-10 h-10 rounded-full bg-[var(--surface)] shrink-0" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-3 w-28 rounded bg-[var(--surface)]" />
                    <div className="h-4 w-3/4 rounded bg-[var(--surface)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="my-auto py-12 px-6 text-center space-y-3">
              <p className="text-xs font-semibold text-[var(--bad)]">{error}</p>
              {onRetry && (
                <Button onClick={onRetry}>Try again</Button>
              )}
            </div>
          ) : (
            <>
              {/* Channel Intro Welcome Block / Real 1-on-1 DM Profile Card */}
              {!searchQuery.trim() ? (
                dmMode && dmRecipient ? (
                  <div className="px-5 pt-7 pb-5 text-center flex flex-col items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (dmRecipient.uid && onOpenPlayer) {
                          onOpenPlayer(dmRecipient.uid);
                        }
                      }}
                      disabled={!dmRecipient.uid || !onOpenPlayer}
                      aria-label={`View ${dmRecipient.name}'s profile`}
                      className="w-20 h-20 rounded-full overflow-hidden bg-[var(--surface)] ring-2 ring-[var(--gold2)]/40 shadow-[0_10px_28px_rgba(0,0,0,0.45)] cursor-pointer hover:brightness-110 transition-all disabled:cursor-default"
                    >
                      <PlayerAvatarImg
                        src={dmRecipient.avatarUrl}
                        name={dmRecipient.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="space-y-[var(--sp-0)] max-w-xs">
                      <h2 className="text-lg font-extrabold text-[var(--ink)] tracking-tight leading-snug">
                        <StyledPlayerName
                          name={dmRecipient.name}
                          styleId={dmRecipient.styleId ?? undefined}
                          enabled={Boolean(dmRecipient.cosmeticsEnabled)}
                          compact
                        />
                      </h2>
                      {dmRecipient.subtitle && (
                        <p className="text-xs text-[var(--muted)] tabular-nums">
                          {dmRecipient.subtitle}
                        </p>
                      )}
                    </div>
                    {dmRecipient.uid && onOpenPlayer && (
                      <button
                        type="button"
                        onClick={() => onOpenPlayer(dmRecipient.uid!)}
                        className="px-4 py-2 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] hover:border-[var(--gold2)]/45 text-xs font-bold text-[var(--ink)] cursor-pointer transition-colors"
                      >
                        View Profile
                      </button>
                    )}
                    <p className="text-[length:var(--fs-2xs)] text-[var(--muted)]/85 max-w-xs leading-relaxed pt-1">
                      Private messages stay on this device unless linked to Google in Settings.
                    </p>
                  </div>
                ) : (
                  <div className="px-4 sm:px-6 pt-3 pb-4 border-b border-[var(--border-soft)] mb-2">
                    <div className="flex items-center gap-4">
                      {channelCrestUrl ? (
                        <img
                          src={channelCrestUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-2xl object-cover border border-[var(--gold2)]/35 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-2xl bg-[var(--gold2)]/15 border border-[var(--gold2)]/35 flex items-center justify-center text-xl font-extrabold text-[var(--gold-ink)] shrink-0">
                          {channelPrefix}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h2 className="text-base sm:text-lg font-extrabold text-[var(--ink)] tracking-tight">
                          {channelPrefix === '#'
                            ? `Welcome to #${channelTitle}`
                            : `Direct conversation with ${channelTitle}`}
                        </h2>
                        <p className="text-xs text-[var(--muted)] mt-0.5 leading-relaxed">
                          {channelDescription}
                        </p>
                      </div>
                    </div>
                  </div>
                )
              ) : (
                <div className="mx-3 sm:mx-5 mb-2 px-4 py-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--muted)] truncate">
                    Showing{' '}
                    <strong className="text-[var(--ink)] tabular-nums">
                      {filteredMessages.length}
                    </strong>{' '}
                    match{filteredMessages.length === 1 ? '' : 'es'} for &ldquo;{searchQuery.trim()}&rdquo;
                  </span>
                  {onClearSearch && (
                    <button
                      type="button"
                      onClick={onClearSearch}
                      className="text-[var(--gold-ink)] font-semibold hover:underline cursor-pointer shrink-0"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              {visibleMessages.length === 0 ? (
                <div className="py-10 px-6 text-center space-y-4">
                  <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
                    {searchQuery.trim()
                      ? `No messages found matching "${searchQuery.trim()}".`
                      : emptyPrompt}
                  </p>
                  {!searchQuery.trim() && quickStarters && quickStarters.length > 0 && onQuickStarter && (
                    <div className="flex flex-wrap items-center justify-center gap-2 max-w-lg mx-auto">
                      {quickStarters.map((prompt) => (
                        <Chip key={prompt} onClick={() => onQuickStarter(prompt)}>
                          {prompt}
                        </Chip>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="pb-2" role="log" aria-live="polite" aria-relevant="additions" aria-label={`Messages in ${channelTitle}`}>
                  {hiddenCount > 0 && (
                    <div className="flex justify-center py-2">
                      <Button size="sm" onClick={loadEarlier}>
                        Load earlier messages ({hiddenCount})
                      </Button>
                    </div>
                  )}
                  {visibleMessages.map((msg, idx) => {
                    const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                    const showDayDivider =
                      !prev || !isSameCalendarDay(prev.createdAtMs, msg.createdAtMs);
                    const grouped =
                      !showDayDivider && !msg.replyToSender && shouldGroupChatMessages(prev, msg);

                    const astralKey = msg.astralUid || '';
                    const style = astralKey ? playerStyles[astralKey] : undefined;
                    const cosmetics = style
                      ? getEffectivePlayerCosmetics(astralKey, true, playerStyles)
                      : null;
                    const customTag = cosmetics?.tagIds?.[0]
                      ? getGoldTagById(cosmetics.tagIds[0])
                      : undefined;

                    const segments = parseMessageSegments(msg.body);
                    const jumbo = Boolean(largeEmotes && !msg.imageUrl && isJumboEmoteOnly(segments));
                    const blocks = parseDiscordMarkdown(msg.body, enableMarkdown);

                    const isOwnMessage = Boolean(
                      (myFirebaseUid && msg.senderFirebaseUid === myFirebaseUid) ||
                        (myAstralUid && (msg.astralUid === myAstralUid || msg.senderKey === myAstralUid))
                    );

                    const mentionsMe = Boolean(
                      myMentionNeedle &&
                        msg.body.toLowerCase().includes(myMentionNeedle)
                    );
                    const isReactionLive = Boolean(
                      roomId && myFirebaseUid && idx >= Math.max(0, visibleMessages.length - 15)
                    );
                    const canBlockThisSender = Boolean(
                      onBlockSender &&
                        msg.senderFirebaseUid &&
                        msg.senderFirebaseUid !== myFirebaseUid &&
                        canBlockPlayer({
                          uid: msg.senderFirebaseUid,
                          selfUid: myFirebaseUid,
                          name: msg.senderName,
                        }).allowed
                    );

                    const shouldBlurImg = Boolean(
                      (blurChatImages || msg.moderationFlag === 'sensitive') &&
                        !revealedImages.has(msg.id)
                    );

                    const mobileExpanded = activeMobileActionsId === msg.id;

                    const renderBodyContent = () => (
                      <>
                        {msg.body && (
                          <div className="text-[length:var(--fs-md)] leading-[1.5] text-[var(--ink)] break-words space-y-1">
                            {blocks.map((blk, bIdx) => {
                              if (blk.type === 'codeblock') {
                                return (
                                  <pre
                                    key={bIdx}
                                    className="my-1.5 p-3 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] font-mono text-[length:var(--fs-xs)] text-[var(--ink)] overflow-x-auto"
                                  >
                                    {blk.lang && (
                                      <div className="text-[length:var(--fs-2xs)] uppercase tracking-wider text-[var(--muted)] mb-1">
                                        {blk.lang}
                                      </div>
                                    )}
                                    <code>{blk.value}</code>
                                  </pre>
                                );
                              }
                              if (blk.type === 'quote') {
                                return (
                                  <div
                                    key={bIdx}
                                    className="my-1 px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] text-[var(--muted)] italic whitespace-pre-wrap"
                                  >
                                    {renderInlineNodes(blk.children, jumbo, `q${bIdx}`)}
                                  </div>
                                );
                              }
                              return (
                                <div key={bIdx} className="whitespace-pre-wrap">
                                  {renderInlineNodes(blk.children, jumbo, `p${bIdx}`)}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {msg.imageUrl && showChatImages && (
                          <div className="mt-2 relative inline-block max-w-xs sm:max-w-sm rounded-2xl overflow-hidden border border-[var(--border-soft)] bg-[var(--panel2)]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (shouldBlurImg) {
                                  setRevealedImages((prevSet) => new Set(prevSet).add(msg.id));
                                } else {
                                  setLightboxImage(msg.imageUrl!);
                                }
                              }}
                              aria-label={shouldBlurImg ? 'Reveal chat image' : 'Open attached image'}
                              className="block cursor-pointer text-left"
                            >
                              <img
                                src={msg.imageUrl}
                                alt="Shared chat media"
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                className={`max-h-72 w-auto object-cover transition-all ${
                                  shouldBlurImg ? 'blur-lg scale-105 opacity-70' : 'hover:brightness-105'
                                }`}
                              />
                              {shouldBlurImg && (
                                <span className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white px-4 text-center">
                                  <span className="px-3 py-1 rounded-full bg-black/75 border border-white/15 text-[length:var(--fs-2xs)] font-bold">
                                    Tap to Reveal Media
                                  </span>
                                </span>
                              )}
                            </button>
                          </div>
                        )}

                        {msg.status === 'sending' && (
                          <p className="mt-1 text-[length:var(--fs-2xs)] text-[var(--muted)]" role="status">Sending…</p>
                        )}
                        {msg.status === 'failed' && (
                          <p className="mt-1 text-[length:var(--fs-2xs)] text-[var(--bad)]" role="alert">
                            Couldn’t send.{' '}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRetryMessage?.(msg.id);
                              }}
                              className="font-bold underline cursor-pointer"
                            >
                              Tap to retry
                            </button>
                            {' · '}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDiscardMessage?.(msg.id);
                              }}
                              className="font-semibold underline cursor-pointer"
                            >
                              Discard
                            </button>
                          </p>
                        )}
                        {isReactionLive && roomId && myFirebaseUid && !msg.status && (
                          <MessageReactionBar
                            roomId={roomId}
                            messageId={msg.id}
                            myFirebaseUid={myFirebaseUid}
                          />
                        )}
                      </>
                    );

                    const nextMsg = idx < visibleMessages.length - 1 ? visibleMessages[idx + 1] : null;
                    const isLastInDmGroup =
                      !nextMsg ||
                      !isSameCalendarDay(msg.createdAtMs, nextMsg.createdAtMs) ||
                      Boolean(nextMsg.replyToSender) ||
                      !shouldGroupChatMessages(msg, nextMsg);

                    if (dmMode) {
                      return (
                        <React.Fragment key={msg.id}>
                          {unreadAnchorId === msg.id && (
                            <div role="separator" aria-label="New messages" className="flex items-center gap-3 px-4 my-3 select-none">
                              <span className="h-px flex-1 bg-[var(--bad)]/60" />
                              <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--bad)]">New messages</span>
                              <span className="h-px flex-1 bg-[var(--bad)]/60" />
                            </div>
                          )}
                          {showDayDivider && (
                            <div className="flex items-center justify-center px-4 my-4 select-none">
                              <span className="px-3 py-1 rounded-full bg-[var(--panel2)]/90 border border-[var(--border-soft)] text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] tabular-nums">
                                {formatDiscordDayDivider(msg.createdAtMs)}
                              </span>
                            </div>
                          )}

                          <div
                            onClick={() =>
                              setActiveMobileActionsId((prevId) => (prevId === msg.id ? null : msg.id))
                            }
                            className={`group relative px-3 sm:px-5 flex flex-col ${
                              isOwnMessage ? 'items-end' : 'items-start'
                            } ${grouped ? 'mt-1' : 'mt-2.5'}`}
                          >
                            <div
                              className={`relative flex items-end gap-2 max-w-[84%] sm:max-w-[72%] ${
                                isOwnMessage ? 'flex-row-reverse' : 'flex-row'
                              }`}
                            >
                              {!isOwnMessage && (
                                <div className="w-7 h-7 shrink-0">
                                  {isLastInDmGroup ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const targetUid = msg.astralUid || dmRecipient?.uid;
                                        if (targetUid && onOpenPlayer) {
                                          onOpenPlayer(targetUid);
                                        }
                                      }}
                                      aria-label={`View ${msg.senderName}'s profile`}
                                      className="w-7 h-7 rounded-full overflow-hidden bg-[var(--surface)] cursor-pointer hover:brightness-110"
                                    >
                                      <PlayerAvatarImg
                                        src={msg.senderAvatar || dmRecipient?.avatarUrl}
                                        name={msg.senderName}
                                        className="w-full h-full object-cover"
                                      />
                                    </button>
                                  ) : null}
                                </div>
                              )}

                              <div
                                className={`relative min-w-0 px-4 py-2 border transition-colors ${
                                  isOwnMessage
                                    ? `bg-[color-mix(in_srgb,var(--gold2)_16%,var(--panel2))] border-[var(--gold2)]/35 ${
                                        grouped ? 'rounded-2xl rounded-tr-md' : 'rounded-2xl'
                                      } ${isLastInDmGroup ? 'rounded-br-sm' : 'rounded-br-md'}`
                                    : `bg-[var(--card)] border-[var(--border-soft)] ${
                                        grouped ? 'rounded-2xl rounded-tl-md' : 'rounded-2xl'
                                      } ${isLastInDmGroup ? 'rounded-bl-sm' : 'rounded-bl-md'}`
                                }`}
                              >
                                {/* Desktop Hover Action Toolbar */}
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className={`hidden lg:flex opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute -top-8 z-10 items-center rounded-xl bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--border-soft)] shadow-xl overflow-visible ${
                                    isOwnMessage ? 'right-0' : 'left-0'
                                  }`}
                                >
                                  {roomId && myFirebaseUid && (
                                    <div className="relative">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReactPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                                        }
                                        title="Add reaction"
                                        aria-label="Add reaction"
                                        className="px-2 py-1 text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                                      >
                                        ☺
                                      </button>
                                      {reactPickerMsgId === msg.id && (
                                        <div
                                          className={`absolute bottom-full mb-1.5 flex items-center gap-1 px-2 py-1 rounded-xl bg-[var(--panel)] border border-[var(--border-soft)] shadow-2xl z-20 ${
                                            isOwnMessage ? 'right-0' : 'left-0'
                                          }`}
                                        >
                                          {QUICK_REACTION_EMOJIS.map((em) => (
                                            <button
                                              key={em}
                                              type="button"
                                              onClick={() => {
                                                setReactPickerMsgId(null);
                                                void toggleFirestoreReaction(
                                                  roomId,
                                                  msg.id,
                                                  myFirebaseUid,
                                                  em
                                                );
                                              }}
                                              className="w-7 h-7 rounded-lg hover:bg-[var(--surface)] flex items-center justify-center text-sm cursor-pointer"
                                            >
                                              {em}
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (onReplyMessage) onReplyMessage(msg);
                                      else onReplyMention(msg.senderName);
                                    }}
                                    className="px-2 py-1 text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                                  >
                                    Reply
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(msg)}
                                    className="px-2 py-1 text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                                  >
                                    {copiedId === msg.id ? 'Copied' : 'Copy'}
                                  </button>
                                  {msg.canDelete && onDeleteMessage && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteMessage(msg.id)}
                                      title="Delete message"
                                      aria-label="Delete message"
                                      className="px-2 py-1 text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--bad)] hover:bg-[var(--surface)] cursor-pointer"
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>

                                {msg.replyToSender && (
                                  <div className="mb-1.5 pl-2 border-l-2 border-[var(--gold2)]/65 text-[length:var(--fs-2xs)] text-[var(--muted)] min-w-0">
                                    <div className="font-bold text-[var(--gold-ink)] truncate">
                                      {msg.replyToSender}
                                    </div>
                                    <div className="truncate opacity-85">
                                      {msg.replyToSnippet || 'Original message'}
                                    </div>
                                  </div>
                                )}

                                {renderBodyContent()}

                                <div
                                  className={`mt-1 text-[length:var(--fs-2xs)] tabular-nums select-none ${
                                    isOwnMessage
                                      ? 'text-right text-[var(--ink)]/55'
                                      : 'text-left text-[var(--muted)]/80'
                                  }`}
                                >
                                  {formatDiscordCompactTime(msg.createdAtMs)}
                                </div>
                              </div>
                            </div>

                            {mobileExpanded && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`lg:hidden mt-1.5 px-3 py-2 rounded-2xl bg-[var(--panel)] border border-[var(--border-soft)] shadow-xl flex flex-wrap items-center gap-2 max-w-[92%] ${
                                  isOwnMessage ? 'justify-end' : 'ml-9 justify-start'
                                }`}
                              >
                                {roomId && myFirebaseUid && (
                                  <div className="flex items-center gap-[var(--sp-0)]">
                                    {QUICK_REACTION_EMOJIS.map((em) => (
                                      <button
                                        key={em}
                                        type="button"
                                        onClick={() => {
                                          setActiveMobileActionsId(null);
                                          void toggleFirestoreReaction(
                                            roomId,
                                            msg.id,
                                            myFirebaseUid,
                                            em
                                          );
                                        }}
                                        className="w-7 h-7 rounded-lg hover:bg-[var(--surface)] flex items-center justify-center text-sm cursor-pointer"
                                      >
                                        {em}
                                      </button>
                                    ))}
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveMobileActionsId(null);
                                    if (onReplyMessage) onReplyMessage(msg);
                                    else onReplyMention(msg.senderName);
                                  }}
                                  className="px-3 py-1 rounded-lg bg-[var(--surface)] text-[length:var(--fs-2xs)] font-bold text-[var(--ink)] cursor-pointer"
                                >
                                  Reply
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(msg)}
                                  className="px-3 py-1 rounded-lg bg-[var(--surface)] text-[length:var(--fs-2xs)] font-bold text-[var(--ink)] cursor-pointer"
                                >
                                  {copiedId === msg.id ? 'Copied' : 'Copy'}
                                </button>
                                {msg.canDelete && onDeleteMessage && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveMobileActionsId(null);
                                      onDeleteMessage(msg.id);
                                    }}
                                    className="px-3 py-1 rounded-lg bg-[var(--surface)] text-[length:var(--fs-2xs)] font-bold text-[var(--bad)] cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </React.Fragment>
                      );
                    }

                    return (
                      <React.Fragment key={msg.id}>
                        {unreadAnchorId === msg.id && (
                            <div role="separator" aria-label="New messages" className="flex items-center gap-3 px-4 my-3 select-none">
                              <span className="h-px flex-1 bg-[var(--bad)]/60" />
                              <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[var(--bad)]">New messages</span>
                              <span className="h-px flex-1 bg-[var(--bad)]/60" />
                            </div>
                          )}
                          {showDayDivider && (
                          <div className="flex items-center gap-3 px-4 sm:px-6 my-4 select-none">
                            <div className="flex-1 h-px bg-[var(--border-soft)]" />
                            <span className="text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] tabular-nums">
                              {formatDiscordDayDivider(msg.createdAtMs)}
                            </span>
                            <div className="flex-1 h-px bg-[var(--border-soft)]" />
                          </div>
                        )}

                        <div
                          onClick={() =>
                            setActiveMobileActionsId((prevId) => (prevId === msg.id ? null : msg.id))
                          }
                          className={`group relative transition-colors ${
                            glassMode
                              ? grouped
                                ? 'mx-2 sm:mx-4 px-3 sm:px-4 py-1 rounded-xl'
                                : 'mx-2 sm:mx-4 mt-2 px-3 sm:px-4 py-3 rounded-2xl border'
                              : grouped
                                ? 'px-4 sm:px-6 py-[3px]'
                                : 'px-4 sm:px-6 pt-3 pb-[3px] mt-1.5'
                          } ${
                            mentionsMe
                              ? 'ring-1 ring-[var(--gold2)]/45 bg-[var(--gold2)]/[0.10] border-[var(--gold2)]/30 hover:bg-[var(--gold2)]/[0.14]'
                              : isOwnMessage && glassMode
                                ? 'bg-[color-mix(in_srgb,var(--gold2)_7%,var(--card))] border-[var(--gold2)]/22 hover:bg-[color-mix(in_srgb,var(--gold2)_11%,var(--card))]'
                                : glassMode && !grouped
                                  ? 'bg-[var(--card)]/75 border-[var(--border-soft)] hover:bg-[var(--card-hover)]/75'
                                  : 'hover:bg-[var(--surface)]/70'
                          }`}
                        >
                          {/* Desktop Hover Action Toolbar */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="hidden lg:flex opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute -top-3 right-4 z-10 items-center rounded-xl bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--border-soft)] shadow-xl overflow-visible"
                          >
                            {roomId && myFirebaseUid && (
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReactPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                                  }
                                  title="Add reaction"
                                  aria-label="Add reaction"
                                  className="px-3 py-1 text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                                >
                                  ☺
                                </button>
                                {reactPickerMsgId === msg.id && (
                                  <div className="absolute right-0 bottom-full mb-1.5 flex items-center gap-1 px-2 py-1 rounded-xl bg-[var(--panel)] border border-[var(--border-soft)] shadow-2xl z-20">
                                    {QUICK_REACTION_EMOJIS.map((em) => (
                                      <button
                                        key={em}
                                        type="button"
                                        onClick={() => {
                                          setReactPickerMsgId(null);
                                          void toggleFirestoreReaction(
                                            roomId,
                                            msg.id,
                                            myFirebaseUid,
                                            em
                                          );
                                        }}
                                        className="w-7 h-7 rounded-lg hover:bg-[var(--surface)] flex items-center justify-center text-sm cursor-pointer"
                                      >
                                        {em}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                if (onReplyMessage) onReplyMessage(msg);
                                else onReplyMention(msg.senderName);
                              }}
                              title={`Reply to ${msg.senderName}`}
                              aria-label={`Reply to ${msg.senderName}`}
                              className="px-3 py-1 text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                            >
                              Reply
                            </button>

                            <button
                              type="button"
                              onClick={() => handleCopy(msg)}
                              title="Copy message"
                              aria-label="Copy message"
                              className="px-3 py-1 text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                            >
                              {copiedId === msg.id ? 'Copied' : 'Copy'}
                            </button>

                            {canBlockThisSender && onBlockSender && (
                              <button
                                type="button"
                                onClick={() => onBlockSender(msg)}
                                title={`Block ${msg.senderName}`}
                                aria-label={`Block ${msg.senderName}`}
                                className="px-3 py-1 text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--bad)] hover:bg-[var(--surface)] cursor-pointer"
                              >
                                Block
                              </button>
                            )}

                            {onReportMessage && msg.senderFirebaseUid !== myFirebaseUid && (
                              <button
                                type="button"
                                onClick={() => onReportMessage(msg)}
                                title="Report message"
                                aria-label="Report message"
                                className="px-3 py-1 text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--gold-ink)] hover:bg-[var(--surface)] cursor-pointer"
                              >
                                Report
                              </button>
                            )}

                            {msg.canDelete && onDeleteMessage && (
                              <button
                                type="button"
                                onClick={() => onDeleteMessage(msg.id)}
                                title="Delete message"
                                aria-label="Delete message"
                                className="px-3 py-1 text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--bad)] hover:bg-[var(--surface)] cursor-pointer"
                              >
                                ×
                              </button>
                            )}
                          </div>

                          {/* Reply Reference Preview */}
                          {msg.replyToSender && (
                            <div className="flex items-center gap-2 mb-1.5 pl-2 text-[length:var(--fs-2xs)] text-[var(--muted)] min-w-0">
                              <svg
                                viewBox="0 0 16 16"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={1.7}
                                className="w-3.5 h-3.5 text-[var(--gold-ink)] shrink-0"
                                aria-hidden="true"
                              >
                                <path d="M5 10V6a2 2 0 0 1 2-2h6" strokeLinecap="round" />
                                <path d="M10.5 2L13 4.5 10.5 7" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                              <span className="font-bold text-[var(--gold-ink)] shrink-0">
                                @{msg.replyToSender}
                              </span>
                              <span className="truncate opacity-80">
                                {msg.replyToSnippet || 'Original message'}
                              </span>
                            </div>
                          )}

                          {grouped ? (
                            <div className="flex items-start gap-3 sm:gap-4">
                              <span className="w-9 sm:w-10 shrink-0 text-right pr-[var(--sp-0)] pt-[var(--sp-0)] text-[length:var(--fs-2xs)] text-[var(--muted)] tabular-nums opacity-0 group-hover:opacity-100 select-none">
                                {formatDiscordCompactTime(msg.createdAtMs)}
                              </span>
                              <div className="min-w-0 flex-1">{renderBodyContent()}</div>
                            </div>
                          ) : (
                            <div className="flex items-start gap-3 sm:gap-4">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (msg.astralUid && onOpenPlayer) {
                                    onOpenPlayer(msg.astralUid);
                                  }
                                }}
                                aria-label={`View ${msg.senderName}`}
                                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden bg-[var(--surface)] shrink-0 mt-0.5 cursor-pointer flex items-center justify-center text-xs font-extrabold text-[var(--ink)] hover:brightness-110"
                              >
                                <PlayerAvatarImg
                                  src={msg.senderAvatar}
                                  name={msg.senderName}
                                  className="w-full h-full object-cover"
                                />
                              </button>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-baseline gap-2 leading-tight">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (msg.astralUid && onOpenPlayer) {
                                        onOpenPlayer(msg.astralUid);
                                      }
                                    }}
                                    className="text-[length:var(--fs-md)] font-bold hover:underline cursor-pointer"
                                  >
                                    <StyledPlayerName
                                      name={msg.senderName}
                                      styleId={cosmetics?.nameStyleId}
                                      enabled={Boolean(cosmetics)}
                                      compact
                                    />
                                  </button>
                                  {customTag && <GoldTagChip tag={customTag} size="sm" />}
                                  <span className="text-[length:var(--fs-2xs)] text-[var(--muted)] tabular-nums font-medium">
                                    {formatDiscordHeaderTime(msg.createdAtMs)}
                                  </span>
                                </div>

                                <div className="mt-0.5">{renderBodyContent()}</div>
                              </div>
                            </div>
                          )}

                          {/* Touch / Mobile Tap Quick Action Strip */}
                          {mobileExpanded && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="lg:hidden mt-2.5 pt-2 border-t border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2"
                            >
                              {roomId && myFirebaseUid && (
                                <div className="flex items-center gap-1">
                                  {QUICK_REACTION_EMOJIS.map((em) => (
                                    <button
                                      key={em}
                                      type="button"
                                      onClick={() => {
                                        setActiveMobileActionsId(null);
                                        void toggleFirestoreReaction(
                                          roomId,
                                          msg.id,
                                          myFirebaseUid,
                                          em
                                        );
                                      }}
                                      className="w-8 h-8 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] flex items-center justify-center text-sm cursor-pointer"
                                    >
                                      {em}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-2 ml-auto">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveMobileActionsId(null);
                                    if (onReplyMessage) onReplyMessage(msg);
                                    else onReplyMention(msg.senderName);
                                  }}
                                  className="px-3 py-2 rounded-lg bg-[var(--surface)] text-xs font-bold text-[var(--ink)] cursor-pointer"
                                >
                                  Reply
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(msg)}
                                  className="px-3 py-2 rounded-lg bg-[var(--surface)] text-xs font-bold text-[var(--ink)] cursor-pointer"
                                >
                                  {copiedId === msg.id ? 'Copied' : 'Copy'}
                                </button>
                                {canBlockThisSender && onBlockSender && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveMobileActionsId(null);
                                      onBlockSender(msg);
                                    }}
                                    className="px-3 py-2 rounded-lg bg-[var(--surface)] text-xs font-bold text-[var(--bad)] cursor-pointer"
                                  >
                                    Block
                                  </button>
                                )}
                                {msg.canDelete && onDeleteMessage && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveMobileActionsId(null);
                                      onDeleteMessage(msg.id);
                                    }}
                                    className="px-3 py-2 rounded-lg bg-[var(--surface)] text-xs font-bold text-[var(--bad)] cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
              {dmMode && peerTyping && (
                <p className="px-5 pb-1 text-[length:var(--fs-xs)] text-[var(--muted)] italic" role="status" aria-live="polite">
                  {dmRecipient?.name || 'They'} is typing…
                </p>
              )}
              {dmMode && lastOwnMessage && isSeen(peerReadAtMs, lastOwnMessage.createdAtMs) && !lastOwnMessage.status && (
                <p className="px-5 pb-1 text-right text-[length:var(--fs-2xs)] text-[var(--muted)]">Seen</p>
              )}
              <div ref={endRef} />
            </>
          )}
        </div>
      </div>

      {/* Floating Jump-to-Latest Pill */}
      {showJumpToBottom && (
        <button
          type="button"
          onClick={jumpToLatest}
          aria-label="Jump to latest messages"
          className="absolute bottom-3 right-4 z-20 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--gold2)]/45 text-xs font-bold text-[var(--gold-ink)] shadow-xl hover:bg-[var(--card-hover)] cursor-pointer transition-all"
        >
          <span>Jump to latest</span>
          <span aria-hidden="true">↓</span>
        </button>
      )}

      {/* Lightbox Overlay for Chat Images */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="relative max-w-4xl max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
            <img
              src={lightboxImage}
              alt="Full size chat attachment"
              referrerPolicy="no-referrer"
              className="max-h-[82vh] max-w-full rounded-2xl object-contain border border-white/15"
            />
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Close image preview"
              className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/80 text-white hover:text-[var(--gold1)] flex items-center justify-center cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
