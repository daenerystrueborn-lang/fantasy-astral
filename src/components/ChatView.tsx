import { isPeerTyping, shouldSendTyping } from '../engine/presence';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronRight, MoreVertical, Search, ShieldBan, ShieldCheck, User as UserIcon } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { GuildSummary, LeaderboardEntry } from '../data/botData';
import { getEffectivePlayerCosmetics, type PlayerCosmetics } from '../data/goldStylePack';
import { formatDiscordCompactTime, formatReplySnippet } from '../engine/emotes';
import {
  canBlockPlayer,
  formatFriendlyFirestoreError,
  type PlayerState,
} from '../engine/gameRules';
import { searchBotPlayers, uploadChatImageDataUrl } from '../services/botApi';
import {
  blockPlayerInFirestore,
  deleteFirestoreChatMessage,
  ensureGlobalChatRoom,
  openOrCreateDmRoom,
  sendFirestoreChatMessage,
  subscribePeerPresence,
  writeDmPresence,
  type PeerPresence,
  subscribeMyDmRooms,
  subscribeRoomMessages,
  unblockPlayerInFirestore,
  type BlockedUserEntry,
  type FirestoreChatMessage,
  type FirestoreChatRoom,
} from '../services/chatService';
import {
  signInAnonymouslyForFirebase,
  signInWithGoogleForFirebase,
  signOutFirebase,
} from '../services/firebaseClient';
import { DiscordComposer, type ComposerReplyTarget } from './DiscordComposer';
import {
  DiscordMessageStream,
  type DiscordStreamMessage,
} from './DiscordMessageStream';
import { GuildChatPanel } from './GuildChatPanel';
import { StyledPlayerName } from './GoldElements';
import { GoldIcon, PlayerAvatarImg } from './Icons';
import { GLOBAL_STARTERS, DM_STARTERS, isTransportFailure } from './chat/chatHelpers';
import { useChatConnectionState } from '../hooks/useChatConnectionState';
import { useChatSearchRosterState } from '../hooks/useChatSearchRosterState';
import { useChatComposerState } from '../hooks/useChatComposerState';

export type ChatChannelTab = 'global' | 'guild' | 'dm';

/** The conversation currently rendered in the chat viewport. */
export interface ActiveChatThread {
  channel: ChatChannelTab;
  /** DM room id; undefined for global/guild. */
  roomId?: string;
  /** Stable unread key: 'global', 'guild', or the DM room id. */
  threadKey: string;
}

interface ChatViewProps {
  state: PlayerState;
  firebaseUser: User | null;
  autoConnectingCloud?: boolean;
  cloudConnectError?: string | null;
  blockedUsers?: BlockedUserEntry[];
  guilds: GuildSummary[];
  leaderboard: LeaderboardEntry[];
  playerStyles: Record<string, PlayerCosmetics>;
  initialChannel?: ChatChannelTab;
  initialDmTargetUid?: string | null;
  initialDmTargetName?: string | null;
  floatingNavBar?: boolean;
  hideBottomNav?: boolean;
  /** Per-conversation unread counts keyed by 'global' | 'guild' | DM room id. */
  unreadByThread?: Record<string, number>;
  /** Called after you send in a DM so your own message never alerts you back. */
  onDmActivity?: (roomId: string) => void;
  onActiveDmChange?: (active: boolean) => void;
  /**
   * Reports which conversation is actually on screen so App can suppress
   * notifications for the thread being read and badge every other one.
   * `null` means no conversation is open (DM directory, guild chat locked...).
   */
  onActiveThreadChange?: (thread: ActiveChatThread | null) => void;
  onChannelUrlChange?: (channel: ChatChannelTab, targetUid?: string | null) => void;
  onRequireLogin: () => void;
  onOpenPlayer: (uid: string) => void;
  onOpenGuilds: () => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}


function UnreadPill({ count, compact = false }: { count: number; compact?: boolean }) {
  if (!count || count <= 0) return null;
  return (
    <span
      aria-label={`${count} unread`}
      className={`rounded-full gold-fill text-[var(--gold-text)] font-extrabold tabular-nums flex items-center justify-center shrink-0 ${
        compact
          ? 'min-w-[16px] h-4 px-1 text-[length:var(--fs-2xs)]'
          : 'min-w-[18px] h-[18px] px-1.5 text-[length:var(--fs-2xs)]'
      }`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}


interface OutboxEntry {
  id: string;
  roomId: string;
  body: string;
  imageUrl?: string;
  replyToId?: string;
  replyToSender?: string;
  replyToSnippet?: string;
  createdAtMs: number;
  status: 'sending' | 'failed';
}


export function ChatView({
  state,
  firebaseUser,
  autoConnectingCloud = false,
  cloudConnectError = null,
  blockedUsers = [],
  guilds,
  leaderboard,
  playerStyles,
  initialChannel = 'global',
  initialDmTargetUid = null,
  initialDmTargetName = null,
  floatingNavBar = true,
  hideBottomNav = false,
  unreadByThread = {},
  onDmActivity,
  onActiveDmChange,
  onActiveThreadChange,
  onChannelUrlChange,
  onRequireLogin,
  onOpenPlayer,
  onOpenGuilds,
  onToast,
}: ChatViewProps) {
  const [channel, setChannel] = useState<ChatChannelTab>(initialChannel);
  const { connectingAnon, setConnectingAnon, connectingGoogle, setConnectingGoogle, anonError, setAnonError, unauthorizedHost, setUnauthorizedHost } = useChatConnectionState();

  const [globalRoom, setGlobalRoom] = useState<FirestoreChatRoom | null>(null);
  const [dmRooms, setDmRooms] = useState<FirestoreChatRoom[]>([]);
  const [activeDmRoom, setActiveDmRoom] = useState<FirestoreChatRoom | null>(null);
  const [dmPendingTarget, setDmPendingTarget] = useState<{
    uid: string;
    name: string;
    avatarUrl?: string | null;
  } | null>(null);
  const [dmStatusNote, setDmStatusNote] = useState<string | null>(null);
  const [dmMenuOpen, setDmMenuOpen] = useState(false);

  const [messages, setMessages] = useState<FirestoreChatMessage[]>([]);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const { draft, setDraft, sending, setSending, replyTarget, setReplyTarget, attachedImageUrl, setAttachedImageUrl, uploadingImage, setUploadingImage } = useChatComposerState();
  const [outbox, setOutbox] = useState<OutboxEntry[]>([]);
  const [peerPresence, setPeerPresence] = useState<PeerPresence>({ typingAtMs: null, readAtMs: null });
  const [presenceNow, setPresenceNow] = useState(() => Date.now());
  const lastTypingSentRef = useRef(0);


  const { dmSearchQuery, setDmSearchQuery, dmSearchResults, setDmSearchResults, searchingPlayers, setSearchingPlayers, messageSearchOpen, setMessageSearchOpen, messageSearchQuery, setMessageSearchQuery, rosterOpenDesktop, setRosterOpenDesktop, rosterOpenMobile, setRosterOpenMobile } = useChatSearchRosterState();


  const messagesEndRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const messageSearchInputRef = useRef<HTMLInputElement>(null);
  const dmMenuRef = useRef<HTMLDivElement>(null);
  const openedDmTargetRef = useRef<string>('');

  useEffect(() => {
    setChannel(initialChannel);
  }, [initialChannel]);

  useEffect(() => {
    if (!firebaseUser) {
      setGlobalRoom(null);
      setActiveDmRoom(null);
      setDmStatusNote(null);
      setRoomError(null);
      setMessages([]);
      setReplyTarget(null);
      setAttachedImageUrl(null);
      openedDmTargetRef.current = '';
    }
  }, [firebaseUser]);

  const myGuild: GuildSummary | null = useMemo(() => {
    if (!state.guildId) return null;
    const found = guilds.find((g) => g.id === state.guildId);
    if (found) return found;
    return {
      id: state.guildId,
      name: state.guildId.replace(/_/g, ' '),
      image: '',
      images: { banner: null, pfp: null },
      rank: 0,
      power: 0,
      memberCount: 1,
      treasury: 0,
      leader: null,
      tier: null,
      nextTier: null,
      perks: null,
    };
  }, [guilds, state.guildId]);

  const myGuildCrest = myGuild?.images?.pfp || myGuild?.image || null;

  const guildSlug = useMemo(
    () =>
      (myGuild?.name || 'guild-hall')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-'),
    [myGuild]
  );

  const featuredHunters = useMemo(
    () => leaderboard.filter((h) => h.uid !== state.uid).slice(0, 12),
    [leaderboard, state.uid]
  );

  const blockedKeysSet = useMemo(() => {
    const s = new Set<string>();
    for (const b of blockedUsers) {
      if (b.uid) s.add(b.uid);
      if (b.astralUid) s.add(b.astralUid);
    }
    return s;
  }, [blockedUsers]);

  const handleConnectAnonymous = async () => {
    setConnectingAnon(true);
    setAnonError(null);
    try {
      await signInAnonymouslyForFirebase();
      onToast('Connected to Cloud Chat!');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to connect to Cloud Chat anonymously.';
      setAnonError(msg);
      onToast(msg);
    } finally {
      setConnectingAnon(false);
    }
  };

  const handleConnectGoogle = async () => {
    setConnectingGoogle(true);
    setUnauthorizedHost(null);
    setAnonError(null);
    try {
      await signInWithGoogleForFirebase();
      onToast('Cloud Chat connected with Google!');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to connect Google Cloud Chat.';
      if (msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setUnauthorizedHost(host);
        onToast(`Domain "${host}" is not authorized in Firebase Auth yet.`);
      } else {
        onToast(
          msg.includes('popup')
            ? 'Please allow popups for this window to connect Google Chat.'
            : msg
        );
      }
    } finally {
      setConnectingGoogle(false);
    }
  };

  useEffect(() => {
    if (!firebaseUser || channel !== 'global') return;
    let active = true;
    setLoadingRoom(true);
    setRoomError(null);
    ensureGlobalChatRoom(firebaseUser.uid)
      .then((room) => {
        if (!active) return;
        setGlobalRoom(room);
      })
      .catch((err) => {
        if (!active) return;
        setRoomError(formatFriendlyFirestoreError(err, 'Unable to open Global Chat.'));
      })
      .finally(() => {
        if (active) setLoadingRoom(false);
      });
    return () => {
      active = false;
    };
  }, [channel, firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) {
      setDmRooms([]);
      return;
    }
    return subscribeMyDmRooms(
      firebaseUser.uid,
      (rooms) => setDmRooms(rooms),
      (err) => setRoomError(formatFriendlyFirestoreError(err, 'Couldn’t load direct messages. Check your connection and try again.'))
    );
  }, [firebaseUser]);

  const openDmWithTarget = useCallback(
    async (targetUid: string, targetName: string) => {
      if (!firebaseUser) return;
      if (targetUid === state.uid) {
        onToast('You cannot direct-message yourself.');
        return;
      }
      const matchedHunter = leaderboard.find((h) => h.uid === targetUid);
      setDmPendingTarget({
        uid: targetUid,
        name: targetName || matchedHunter?.name || targetUid,
        avatarUrl: matchedHunter?.avatarUrl ?? null,
      });
      setDmMenuOpen(false);
      setLoadingRoom(true);
      setDmStatusNote(null);
      setRoomError(null);
      setReplyTarget(null);
      setAttachedImageUrl(null);
      try {
        const res = await openOrCreateDmRoom(firebaseUser.uid, targetUid, targetName);
        if (res.status === 'target_not_connected') {
          setActiveDmRoom(null);
          setMessages([]);
          setDmStatusNote(
            `${res.targetName || targetName} hasn't connected Cloud Chat yet. Once they open Realm Chat & connect, you can message them here.`
          );
        } else if (res.status === 'dms_disabled') {
          setActiveDmRoom(null);
          setMessages([]);
          setDmStatusNote(
            `${res.targetName || targetName} has turned off Private DMs in their Settings.`
          );
        } else if (res.status === 'blocked') {
          setActiveDmRoom(null);
          setMessages([]);
          setDmStatusNote(
            `Direct messaging with ${res.targetName || targetName} is unavailable because one of you has blocked the other.`
          );
        } else if (res.room) {
          setActiveDmRoom(res.room);
          setDmPendingTarget({
            uid: res.room.otherAstralUid || targetUid,
            name: res.room.title || targetName,
            avatarUrl: res.room.otherAvatar ?? matchedHunter?.avatarUrl ?? null,
          });
          onChannelUrlChange?.('dm', res.room.otherAstralUid || targetUid);
        }
      } catch (err) {
        setRoomError(formatFriendlyFirestoreError(err, 'Unable to open DM room.'));
      } finally {
        setLoadingRoom(false);
      }
    },
    [firebaseUser, leaderboard, onChannelUrlChange, onToast, state.uid]
  );

  const selectedDmRoomIdRef = useRef<string>('');
  const handleSelectDmRoom = useCallback(
    (room: FirestoreChatRoom) => {
      selectedDmRoomIdRef.current = room.id;
      setChannel('dm');
      setDmStatusNote(null);
      setRoomError(null);
      setDmMenuOpen(false);
      setReplyTarget(null);
      setActiveDmRoom(room);
      setDmPendingTarget(
        room.otherAstralUid
          ? {
              uid: room.otherAstralUid,
              name: room.title,
              avatarUrl: room.otherAvatar ?? null,
            }
          : null
      );
      onChannelUrlChange?.('dm', room.otherAstralUid ?? null);

      if (!firebaseUser || !room.otherAstralUid) return;
      void openOrCreateDmRoom(firebaseUser.uid, room.otherAstralUid, room.title)
        .then((res) => {
          if (selectedDmRoomIdRef.current !== room.id) return;
          if (res.status === 'ready' && res.room && res.room.id !== room.id) {
            selectedDmRoomIdRef.current = res.room.id;
            setActiveDmRoom(res.room);
            setDmStatusNote(`Connected to ${res.room.title}'s newest session.`);
          }
        })
        .catch(() => {
          // Keep currently opened thread on transient lookup errors
        });
    },
    [firebaseUser, onChannelUrlChange]
  );

  useEffect(() => {
    if (!firebaseUser || channel !== 'dm' || !initialDmTargetUid) {
      if (!initialDmTargetUid || channel !== 'dm') {
        openedDmTargetRef.current = '';
      }
      return;
    }
    const targetKey = `${firebaseUser.uid}:${initialDmTargetUid}`;
    if (openedDmTargetRef.current === targetKey) return;
    openedDmTargetRef.current = targetKey;
    const matchName =
      initialDmTargetName ||
      leaderboard.find((r) => r.uid === initialDmTargetUid)?.name ||
      initialDmTargetUid;
    void openDmWithTarget(initialDmTargetUid, matchName);
  }, [channel, firebaseUser, initialDmTargetName, initialDmTargetUid, leaderboard, openDmWithTarget]);

  const activeFirestoreRoom =
    channel === 'global' ? globalRoom : channel === 'dm' ? activeDmRoom : null;

  // Tell App which conversation is genuinely on screen. This is what lets
  // notifications fire for *other* rooms while the chat tab is open, and what
  // stops a popup from firing for the thread the user is already reading.
  useEffect(() => {
    if (!onActiveThreadChange) return;
    if (!state.signedIn || !firebaseUser) {
      onActiveThreadChange(null);
      return () => onActiveThreadChange(null);
    }
    if (channel === 'dm' && !activeDmRoom) {
      onActiveThreadChange(null);
      return () => onActiveThreadChange(null);
    }
    if (channel === 'guild' && !myGuild) {
      onActiveThreadChange(null);
      return () => onActiveThreadChange(null);
    }
    onActiveThreadChange({
      channel,
      roomId: channel === 'dm' ? activeDmRoom?.id : undefined,
      threadKey:
        channel === 'dm'
          ? activeDmRoom?.id ?? ''
          : channel === 'guild'
            ? 'guild'
            : 'global',
    });
    return () => onActiveThreadChange(null);
  }, [
    channel,
    activeDmRoom,
    myGuild,
    state.signedIn,
    firebaseUser,
    onActiveThreadChange,
  ]);

  useEffect(() => {
    if (!firebaseUser || !activeFirestoreRoom) {
      setMessages([]);
      return;
    }
    setLoadingRoom(true);
    setRoomError(null);
    const unsub = subscribeRoomMessages(
      activeFirestoreRoom,
      firebaseUser.uid,
      (list) => {
        setMessages(list);
        setLoadingRoom(false);
      },
      (err) => {
        setRoomError(formatFriendlyFirestoreError(err, 'Couldn’t load room messages. Check your connection and try again.'));
        setLoadingRoom(false);
      }
    );
    return () => unsub();
  }, [activeFirestoreRoom, firebaseUser]);

  useEffect(() => {
    if (!messageSearchQuery.trim()) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length, messageSearchQuery]);

  useEffect(() => {
    const q = dmSearchQuery.trim();
    if (!q) {
      setDmSearchResults([]);
      setSearchingPlayers(false);
      return;
    }
    const localHits = leaderboard.filter(
      (r) =>
        r.uid !== state.uid &&
        (r.name.toLowerCase().includes(q.toLowerCase()) ||
          r.uid.toLowerCase().includes(q.toLowerCase()) ||
          (r.handle && r.handle.toLowerCase().includes(q.toLowerCase())))
    );
    setDmSearchResults(localHits.slice(0, 6));
    let active = true;
    const t = window.setTimeout(() => {
      setSearchingPlayers(true);
      searchBotPlayers(state.settings.botApiUrl, q)
        .then((res) => {
          if (!active) return;
          const combined = [...res.matches];
          const lm = res.lookupMatch;
          if (
            lm &&
            lm.handle &&
            !combined.some((c) => c.uid === lm.handle || c.handle === lm.handle)
          ) {
            combined.unshift({
              uid: lm.handle,
              position: 0,
              name: lm.name,
              handle: lm.username ?? lm.handle,
              level: lm.level ?? 1,
              score: 0,
              display: '',
              rankTitle: lm.rank?.title,
              accent: '#c9a24d',
              avatarUrl: lm.avatarUrl,
            });
          }
          setDmSearchResults(combined.filter((r) => r.uid !== state.uid).slice(0, 8));
        })
        .catch(() => {})
        .finally(() => {
          if (active) setSearchingPlayers(false);
        });
    }, 260);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [dmSearchQuery, leaderboard, state.settings.botApiUrl, state.uid]);

  const handlePickImageFile = (file: File) => {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      onToast('Choose a PNG, JPG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 6_000_000) {
      onToast('Image must be smaller than 6 MB.');
      return;
    }
    setUploadingImage(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const raw = typeof reader.result === 'string' ? reader.result : '';
        if (!raw) throw new Error('Couldn’t read image. Check your connection and try again.');

        const uploadTarget = await new Promise<string>((resolve) => {
          if (file.type === 'image/gif' || raw.length <= 450_000) {
            resolve(raw);
            return;
          }
          const img = new Image();
          img.onload = () => {
            const maxDim = 1200;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(raw);
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.84));
          };
          img.onerror = () => resolve(raw);
          img.src = raw;
        });

        const uploadedUrl = await uploadChatImageDataUrl(
          state.settings.botApiUrl,
          uploadTarget,
          firebaseUser?.uid
        );
        setAttachedImageUrl(uploadedUrl);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Couldn’t upload image. Check your connection and try again.');
      } finally {
        setUploadingImage(false);
      }
    };
    reader.onerror = () => {
      setUploadingImage(false);
      onToast('Couldn’t read image. Check your connection and try again.');
    };
    reader.readAsDataURL(file);
  };

  // DM presence: who I'm talking to, whether they are typing, and whether they've read my messages.
  const dmPeerUid = useMemo(() => {
    if (channel !== 'dm' || !activeFirestoreRoom || activeFirestoreRoom.type !== 'dm' || !firebaseUser) return null;
    return activeFirestoreRoom.memberAUid === firebaseUser.uid
      ? activeFirestoreRoom.memberBUid ?? null
      : activeFirestoreRoom.memberAUid ?? null;
  }, [activeFirestoreRoom, channel, firebaseUser]);

  useEffect(() => {
    setPeerPresence({ typingAtMs: null, readAtMs: null });
    if (!dmPeerUid || !activeFirestoreRoom) return;
    return subscribePeerPresence(activeFirestoreRoom.id, dmPeerUid, (presence) => {
      setPresenceNow(Date.now());
      setPeerPresence(presence);
    });
  }, [activeFirestoreRoom, dmPeerUid]);

  // Tick so the "typing…" label disappears on its own once the peer stops.
  useEffect(() => {
    if (!peerPresence.typingAtMs) return;
    const t = window.setInterval(() => setPresenceNow(Date.now()), 1500);
    return () => window.clearInterval(t);
  }, [peerPresence.typingAtMs]);

  // Mark the thread read while it is open and visible.
  const newestMessageMs = messages.length ? messages[messages.length - 1].createdAtMs : 0;
  useEffect(() => {
    if (!dmPeerUid || !activeFirestoreRoom || !firebaseUser || !newestMessageMs) return;
    if (document.visibilityState !== 'visible') return;
    void writeDmPresence(activeFirestoreRoom.id, firebaseUser.uid, 'readAt');
  }, [activeFirestoreRoom, dmPeerUid, firebaseUser, newestMessageMs]);

  const handleDraftChange = (next: string) => {
    setDraft(next);
    if (!dmPeerUid || !activeFirestoreRoom || !firebaseUser) return;
    const now = Date.now();
    if (shouldSendTyping(lastTypingSentRef.current, now, next)) {
      lastTypingSentRef.current = now;
      void writeDmPresence(activeFirestoreRoom.id, firebaseUser.uid, 'typingAt');
    }
  };

  const dispatchOutboxEntry = async (entry: OutboxEntry): Promise<void> => {
    if (!firebaseUser || !activeFirestoreRoom || activeFirestoreRoom.id !== entry.roomId) return;
    setOutbox((prev) => prev.map((e) => (e.id === entry.id ? { ...e, status: 'sending' } : e)));
    try {
      if (activeFirestoreRoom.type === 'dm') onDmActivity?.(activeFirestoreRoom.id);
      await sendFirestoreChatMessage(activeFirestoreRoom, firebaseUser, state, entry.body, {
        ...(entry.replyToId
          ? {
              replyToId: entry.replyToId,
              replyToSender: entry.replyToSender,
              replyToSnippet: entry.replyToSnippet,
            }
          : {}),
        ...(entry.imageUrl ? { imageUrl: entry.imageUrl } : {}),
      });
      setOutbox((prev) => prev.filter((e) => e.id !== entry.id));
    } catch (err) {
      if (isTransportFailure(err)) {
        setOutbox((prev) => prev.map((e) => (e.id === entry.id ? { ...e, status: 'failed' } : e)));
        onToast('Message not sent. Check your connection, then tap the message to retry.');
      } else {
        // Rejected before sending (empty, too long, or blocked by chat filters): give the text back.
        setOutbox((prev) => prev.filter((e) => e.id !== entry.id));
        setDraft((current) => (current.trim() ? current : entry.body));
        onToast(formatFriendlyFirestoreError(err, 'Message not sent. Edit it and try again.'));
      }
    }
  };

  const handleSendFirestore = async () => {
    if (!firebaseUser || !activeFirestoreRoom || sending) return;
    if (!draft.trim() && !attachedImageUrl) return;
    // Drives the composer's send-button lockout (was never set before, so the
    // button never showed a sending state).
    setSending(true);
    try {
      await dispatchEntry();
    } finally {
      setSending(false);
    }
  };

  const dispatchEntry = async () => {
    if (!activeFirestoreRoom) return;
    const entry: OutboxEntry = {
      id: `pending_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      roomId: activeFirestoreRoom.id,
      body: draft,
      ...(attachedImageUrl && channel === 'global' ? { imageUrl: attachedImageUrl } : {}),
      ...(replyTarget
        ? {
            replyToId: replyTarget.id,
            replyToSender: replyTarget.senderName,
            replyToSnippet: replyTarget.snippet,
          }
        : {}),
      createdAtMs: Date.now(),
      status: 'sending',
    };
    // Optimistic: clear the composer right away so sending feels instant.
    setOutbox((prev) => [...prev, entry]);
    setDraft('');
    setReplyTarget(null);
    setAttachedImageUrl(null);
    await dispatchOutboxEntry(entry);
  };

  const handleRetryOutbox = (id: string) => {
    const entry = outbox.find((e) => e.id === id);
    if (entry) void dispatchOutboxEntry(entry);
  };

  const handleDiscardOutbox = (id: string) => {
    setOutbox((prev) => prev.filter((e) => e.id !== id));
  };

  const handleDeleteFirestore = useCallback(
    async (msgId: string) => {
      if (!activeFirestoreRoom) return;
      try {
        await deleteFirestoreChatMessage(activeFirestoreRoom.id, msgId);
      } catch (err) {
        onToast(formatFriendlyFirestoreError(err, 'Couldn’t delete message. Check your connection and try again.'));
      }
    },
    [activeFirestoreRoom, onToast]
  );

  const handleBlockFromStream = useCallback(
    async (msg: DiscordStreamMessage) => {
      if (!firebaseUser) return;
      try {
        await blockPlayerInFirestore(firebaseUser.uid, {
          firebaseUid: msg.senderFirebaseUid,
          astralUid: msg.astralUid,
          displayName: msg.senderName,
        });
        onToast(`Blocked ${msg.senderName}.`);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Couldn’t block hunter. Check your connection and try again.');
      }
    },
    [firebaseUser, onToast]
  );

  const handleClearMessageSearch = useCallback(() => {
    setMessageSearchQuery('');
  }, []);

  const handleQuickStarter = useCallback((prompt: string) => {
    setDraft(prompt);
    window.setTimeout(() => composerInputRef.current?.focus(), 10);
  }, []);

  const handleReplyMessageStream = useCallback((m: DiscordStreamMessage) => {
    setReplyTarget({
      id: m.id,
      senderName: m.senderName,
      snippet: formatReplySnippet(m.body, 96),
    });
    window.setTimeout(() => composerInputRef.current?.focus(), 10);
  }, []);

  const handleReplyMentionStream = useCallback((name: string) => {
    const tag = `@${name.trim().replace(/\s+/g, '')} `;
    setDraft((prev) => `${prev ? `${prev.trimEnd()} ` : ''}${tag}`.slice(0, 500));
    window.setTimeout(() => composerInputRef.current?.focus(), 10);
  }, []);

  const handleBlockSenderStream = useCallback(
    (m: DiscordStreamMessage) => {
      void handleBlockFromStream(m);
    },
    [handleBlockFromStream]
  );

  const handleReportMessageStream = useCallback(
    (m: DiscordStreamMessage) => {
      onToast(`Reported message from ${m.senderName} to Astral moderators.`);
    },
    [onToast]
  );

  const handleDeleteMessageStream = useCallback(
    (id: string) => {
      void handleDeleteFirestore(id);
    },
    [handleDeleteFirestore]
  );

  const switchChannel = (next: ChatChannelTab) => {
    setChannel(next);
    setDmStatusNote(null);
    setRoomError(null);
    setReplyTarget(null);
    setAttachedImageUrl(null);
    setMessageSearchOpen(false);
    setMessageSearchQuery('');
    onChannelUrlChange?.(next, next === 'dm' && !activeDmRoom ? initialDmTargetUid : null);
  };

  const needsCloudConnect = Boolean(state.signedIn && !firebaseUser && channel !== 'guild');
  const isBusyConnecting = Boolean(autoConnectingCloud || connectingAnon || connectingGoogle);
  const activeCloudError = anonError || cloudConnectError;
  const isFirebaseModerator = Boolean(
    firebaseUser &&
      !firebaseUser.isAnonymous &&
      firebaseUser.email?.toLowerCase() === 'daenerystrueborn@gmail.com'
  );

  const activeDmOtherUid = useMemo(() => {
    if (!activeDmRoom || !firebaseUser) return undefined;
    return activeDmRoom.memberAUid === firebaseUser.uid
      ? activeDmRoom.memberBUid
      : activeDmRoom.memberAUid;
  }, [activeDmRoom, firebaseUser]);

  const activeDmMatchedBlock = useMemo(() => {
    if (!activeDmOtherUid) return undefined;
    return blockedUsers.find((b) => b.uid === activeDmOtherUid);
  }, [activeDmOtherUid, blockedUsers]);

  const activeDmCanBlock = useMemo(() => {
    if (!activeDmRoom || !activeDmOtherUid || !firebaseUser) return false;
    return canBlockPlayer({
      uid: activeDmOtherUid,
      selfUid: firebaseUser.uid,
      name: activeDmRoom.title,
      isProtectedStaff: activeDmRoom.otherProtectedStaff,
    }).allowed;
  }, [activeDmOtherUid, activeDmRoom, firebaseUser]);

  const streamMessages: DiscordStreamMessage[] = useMemo(
    () =>
      messages.map((m): DiscordStreamMessage => ({
        id: m.id,
        senderKey: m.senderAstralUid || m.senderUid,
        senderFirebaseUid: m.senderUid,
        astralUid: m.senderAstralUid || undefined,
        senderName: m.senderName,
        senderAvatar: m.senderAvatar,
        body: m.body,
        replyToId: m.replyToId,
        replyToSender: m.replyToSender,
        replyToSnippet: m.replyToSnippet,
        imageUrl: m.imageUrl,
        moderationFlag: m.moderationFlag,
        createdAtMs: m.createdAtMs,
        canDelete: m.senderUid === firebaseUser?.uid || isFirebaseModerator,
      }))
        .concat(
          outbox
            .filter((e) => e.roomId === activeFirestoreRoom?.id)
            .map((e): DiscordStreamMessage => ({
              id: e.id,
              senderKey: state.uid || firebaseUser?.uid || 'me',
              senderFirebaseUid: firebaseUser?.uid,
              astralUid: state.uid || undefined,
              senderName: state.settings.name || 'You',
              senderAvatar: state.pfpUrl ?? undefined,
              body: e.body,
              replyToId: e.replyToId,
              replyToSender: e.replyToSender,
              replyToSnippet: e.replyToSnippet,
              imageUrl: e.imageUrl,
              moderationFlag: 'clean' as const,
              createdAtMs: e.createdAtMs,
              canDelete: false,
              status: e.status,
            }))
        ),
    [
      activeFirestoreRoom?.id,
      firebaseUser?.uid,
      isFirebaseModerator,
      messages,
      outbox,
      state.pfpUrl,
      state.settings.name,
      state.uid,
    ]
  );

  const dmRecipientUid = activeDmRoom?.otherAstralUid || dmPendingTarget?.uid || undefined;

  const dmLeaderboardMatch = useMemo(
    () => (dmRecipientUid ? leaderboard.find((h) => h.uid === dmRecipientUid) : undefined),
    [dmRecipientUid, leaderboard]
  );

  const dmRecipientCosmetics = useMemo(() => {
    if (!dmRecipientUid || !playerStyles[dmRecipientUid]) return null;
    return getEffectivePlayerCosmetics(dmRecipientUid, true, playerStyles);
  }, [dmRecipientUid, playerStyles]);

  const dmRecipientName =
    activeDmRoom?.title || dmPendingTarget?.name || dmLeaderboardMatch?.name || 'Direct Messages';

  const dmRecipientAvatar =
    activeDmRoom?.otherAvatar || dmPendingTarget?.avatarUrl || dmLeaderboardMatch?.avatarUrl || null;

  const dmRecipientSubtitle = useMemo(() => {
    if (dmLeaderboardMatch) {
      const rankPart = dmLeaderboardMatch.rankTitle ? ` · ${dmLeaderboardMatch.rankTitle}` : '';
      return `Lv ${dmLeaderboardMatch.level}${rankPart}`;
    }
    if (dmRecipientUid) return 'Tap to view profile';
    return 'Direct message';
  }, [dmLeaderboardMatch, dmRecipientUid]);

  const dmRecipientSummary = useMemo(() => {
    if (channel !== 'dm' || !activeDmRoom) return null;
    return {
      uid: dmRecipientUid,
      name: dmRecipientName,
      avatarUrl: dmRecipientAvatar,
      subtitle: dmLeaderboardMatch
        ? `Rank #${dmLeaderboardMatch.position || '—'} · Lv ${dmLeaderboardMatch.level}${
            dmLeaderboardMatch.rankTitle ? ` · ${dmLeaderboardMatch.rankTitle}` : ''
          }`
        : 'Astral Hunter',
      styleId: dmRecipientCosmetics?.nameStyleId ?? null,
      cosmeticsEnabled: Boolean(dmRecipientCosmetics),
    };
  }, [
    activeDmRoom,
    channel,
    dmLeaderboardMatch,
    dmRecipientAvatar,
    dmRecipientCosmetics,
    dmRecipientName,
    dmRecipientUid,
  ]);

  const composerFloatingAboveNav = Boolean(floatingNavBar && !hideBottomNav);

  const dmUnreadTotal = dmRooms.reduce(
    (sum, room) => sum + (unreadByThread[room.id] ?? 0),
    0
  );

  const [dismissedUnreadTotal, setDismissedUnreadTotal] = useState(0);

  // Threads with unread messages that are NOT the one currently on screen.
  const unreadElsewhereAll = (
    [
      { key: 'global', label: 'Global Realm' },
      { key: 'guild', label: myGuild?.name || 'Guild Chat' },
      ...dmRooms.map((room) => ({ key: room.id, label: room.title })),
    ] as { key: string; label: string }[]
  )
    .filter((entry) => (unreadByThread[entry.key] ?? 0) > 0)
    .filter((entry) => !(channel === 'dm' && activeDmRoom?.id === entry.key))
    .filter(
      (entry) =>
        !(channel !== 'dm' && (channel === 'guild' ? entry.key === 'guild' : entry.key === 'global'))
    );

  // A dismissal only silences the bar until another message lands.
  useEffect(() => {
    if (unreadElsewhereAll.length === 0) setDismissedUnreadTotal(0);
  }, [unreadElsewhereAll.length]);

  const unreadElsewhereNow = unreadElsewhereAll.reduce(
    (sum, entry) => sum + (unreadByThread[entry.key] ?? 0),
    0
  );
  const unreadElsewhere =
    unreadElsewhereNow > dismissedUnreadTotal ? unreadElsewhereAll : [];

  const headerTitle =
    channel === 'global'
      ? 'Global Realm'
      : channel === 'guild'
        ? myGuild?.name || 'Guild Hall'
        : activeDmRoom || dmStatusNote
          ? dmRecipientName
          : 'Direct Messages';

  const headerPrefix = channel === 'dm' ? '@' : '#';

  const headerSubtitle =
    channel === 'global'
      ? leaderboard.length > 0
        ? `${leaderboard.length} ranked hunters · ${guilds.length} guilds`
        : 'Live Astral realm channel'
      : channel === 'guild'
        ? myGuild
          ? `${myGuild.memberCount} members · Rank #${myGuild.rank || '—'}`
          : 'Private squad channel'
        : activeDmRoom
          ? dmRecipientSubtitle
          : `${dmRooms.length} conversation${dmRooms.length === 1 ? '' : 's'}`;

  const inActiveDmThread = Boolean(
    channel === 'dm' &&
      state.signedIn &&
      (activeDmRoom || dmStatusNote || (initialDmTargetUid && loadingRoom))
  );

  const showMobileDmDirectory = Boolean(
    channel === 'dm' && state.signedIn && firebaseUser && !inActiveDmThread
  );

  // Sync active DM thread state up to App so the mobile floating nav bar hides cleanly
  useEffect(() => {
    onActiveDmChange?.(inActiveDmThread);
    return () => {
      onActiveDmChange?.(false);
    };
  }, [inActiveDmThread, onActiveDmChange]);

  // Dismiss DM overflow menu on outside tap or Escape key
  useEffect(() => {
    if (!dmMenuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (dmMenuRef.current && !dmMenuRef.current.contains(e.target as Node)) {
        setDmMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDmMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [dmMenuOpen]);

  const canSearchActiveStream = Boolean(
    state.signedIn &&
      ((channel === 'global' && firebaseUser) ||
        (channel === 'dm' && firebaseUser && activeDmRoom) ||
        (channel === 'guild' && myGuild))
  );

  const handleReturnToDmOverview = () => {
    setActiveDmRoom(null);
    setDmPendingTarget(null);
    setDmStatusNote(null);
    setDmMenuOpen(false);
    setReplyTarget(null);
    setAttachedImageUrl(null);
    setMessageSearchOpen(false);
    setMessageSearchQuery('');
    openedDmTargetRef.current = '';
    onChannelUrlChange?.('dm', null);
  };

  const handleOpenActiveDmProfile = () => {
    if (dmRecipientUid) {
      setDmMenuOpen(false);
      onOpenPlayer(dmRecipientUid);
    } else {
      onToast('Profile link unavailable for this hunter.');
    }
  };

  const handleToggleBlockActiveDm = () => {
    if (!activeDmRoom || !activeDmOtherUid || !firebaseUser) return;
    setDmMenuOpen(false);
    if (activeDmMatchedBlock) {
      void unblockPlayerInFirestore(firebaseUser.uid, activeDmMatchedBlock.uid)
        .then(() => onToast(`Unblocked ${activeDmRoom.title}.`))
        .catch((err) => onToast(err instanceof Error ? err.message : 'Couldn’t unblock. Check your connection and try again.'));
    } else {
      void blockPlayerInFirestore(firebaseUser.uid, {
        firebaseUid: activeDmOtherUid,
        astralUid: activeDmRoom.otherAstralUid,
        displayName: activeDmRoom.title,
        isProtectedStaff: activeDmRoom.otherProtectedStaff,
      })
        .then(() => {
          onToast(`Blocked ${activeDmRoom.title}.`);
          handleReturnToDmOverview();
        })
        .catch((err) => onToast(err instanceof Error ? err.message : 'Couldn’t block. Check your connection and try again.'));
    }
  };

  const handleHunterStripTap = (hunter: LeaderboardEntry) => {
    if (channel === 'dm' && state.signedIn && firebaseUser) {
      void openDmWithTarget(hunter.uid, hunter.name);
      return;
    }
    onOpenPlayer(hunter.uid);
  };

  const stagePaneKey = `${channel}:${
    channel === 'dm' ? activeDmRoom?.id ?? (dmStatusNote ? 'note' : 'directory') : 'stream'
  }`;

  const renderChannelEmblem = () => {
    if (channel === 'dm' && activeDmRoom) {
      return (
        <button
          type="button"
          onClick={() => {
            if (activeDmRoom.otherAstralUid) {
              onOpenPlayer(activeDmRoom.otherAstralUid);
            }
          }}
          aria-label={`Inspect ${activeDmRoom.title}`}
          className="w-8 h-8 rounded-full overflow-hidden shrink-0 cursor-pointer"
        >
          <PlayerAvatarImg
            src={activeDmRoom.otherAvatar}
            name={activeDmRoom.title}
            className="w-full h-full object-cover"
          />
        </button>
      );
    }

    if (channel === 'guild' && myGuildCrest) {
      return (
        <img
          src={myGuildCrest}
          alt=""
          referrerPolicy="no-referrer"
          className="w-8 h-8 rounded-full object-cover shrink-0"
        />
      );
    }

    return (
      <GoldIcon
        name={channel === 'global' ? 'globe' : channel === 'guild' ? 'castle' : 'chat'}
        className="w-5 h-5 text-[var(--gold-ink)] shrink-0"
      />
    );
  };

  const renderRosterContent = (compactMobile = false) => (
    <div className="space-y-5">
      {/* Ranked Realm Hunters */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
            Top Realm Hunters ({featuredHunters.length})
          </span>
        </div>

        {featuredHunters.length === 0 ? (
          <p className="text-xs text-[var(--muted)] leading-relaxed">
            Syncing realm standings...
          </p>
        ) : (
          <div className="space-y-[var(--sp-0)]">
            {featuredHunters.slice(0, compactMobile ? 8 : 10).map((hunter) => (
              <div
                key={hunter.uid}
                className="flex items-center justify-between gap-3 px-2 py-2 rounded-xl hover:bg-[var(--surface)]/45 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    setRosterOpenMobile(false);
                    onOpenPlayer(hunter.uid);
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-full overflow-hidden bg-[var(--panel2)] shrink-0">
                    <PlayerAvatarImg
                      src={hunter.avatarUrl}
                      name={hunter.name}
                      className="w-full h-full object-cover"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold text-[var(--ink)] truncate">
                      {hunter.name}
                    </span>
                    <span className="block text-[length:var(--fs-2xs)] text-[var(--muted)] tabular-nums truncate">
                      #{hunter.position || '—'} · Lv {hunter.level}
                      {hunter.rankTitle ? ` · ${hunter.rankTitle}` : ''}
                    </span>
                  </span>
                </button>

                {state.signedIn && firebaseUser && (
                  <button
                    type="button"
                    onClick={() => {
                      setRosterOpenMobile(false);
                      setChannel('dm');
                      void openDmWithTarget(hunter.uid, hunter.name);
                    }}
                    title={`Message ${hunter.name}`}
                    aria-label={`Message ${hunter.name}`}
                    className="min-w-[34px] h-8 px-3 rounded-lg hover:bg-[var(--gold2)]/18 text-[length:var(--fs-2xs)] font-bold text-[var(--gold-ink)] cursor-pointer shrink-0 transition-colors"
                  >
                    DM
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Guild Highlights */}
      {guilds.length > 0 && (
        <div className="space-y-2 pt-3 border-t border-[var(--border-soft)]/50">
          <div className="flex items-center justify-between">
            <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
              Top Guild Halls
            </span>
            <button
              type="button"
              onClick={() => {
                setRosterOpenMobile(false);
                onOpenGuilds();
              }}
              className="text-[length:var(--fs-2xs)] font-bold text-[var(--gold-ink)] hover:underline cursor-pointer"
            >
              Browse all
            </button>
          </div>
          <div className="space-y-[var(--sp-0)]">
            {guilds.slice(0, 4).map((g) => {
              const crest = g.images?.pfp || g.image;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setRosterOpenMobile(false);
                    onOpenGuilds();
                  }}
                  className="w-full flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-[var(--surface)]/45 text-left cursor-pointer transition-colors"
                >
                  <span className="w-7 h-7 rounded-full overflow-hidden bg-[var(--panel2)] shrink-0 flex items-center justify-center">
                    {crest ? (
                      <img src={crest} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : (
                      <GoldIcon name="castle" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold text-[var(--ink)] truncate">{g.name}</span>
                    <span className="block text-[length:var(--fs-2xs)] text-[var(--muted)] tabular-nums">
                      #{g.rank || '—'} · {g.memberCount} members
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Markdown Tricks Reference */}
      <div className="space-y-2 pt-3 border-t border-[var(--border-soft)]">
        <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
          Formatting Shortcuts
        </div>
        <div className="text-[length:var(--fs-2xs)] text-[var(--muted)] leading-relaxed font-mono space-y-1">
          <div>
            <span className="text-[var(--ink)]">**bold**</span> ·{' '}
            <span className="text-[var(--ink)]">*italic*</span> ·{' '}
            <span className="text-[var(--ink)]">||spoiler||</span>
          </div>
          <div>
            <span className="text-[var(--ink)]">`code`</span> ·{' '}
            <span className="text-[var(--ink)]">&gt; quote</span> ·{' '}
            <span className="text-[var(--gold-ink)]">@hunter</span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`relative flex-1 min-h-0 h-full overflow-hidden flex flex-col lg:flex-row bg-transparent text-[var(--ink)] ${
        hideBottomNav
          ? 'pb-0'
          : floatingNavBar
            ? 'pb-[calc(70px+env(safe-area-inset-bottom,0px))] md:pb-0'
            : 'pb-[calc(64px+env(safe-area-inset-bottom,0px))] md:pb-0'
      }`}
    >
      {/* Subtle engraved top ambient glow bridging app theme into Chats */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'none',
        }}
        aria-hidden="true"
      />

      {/* Desktop Left Sidebar Rail — Engraved onto Canvas */}
      <aside className="relative z-10 hidden lg:flex w-[264px] shrink-0 flex-col border-r border-[var(--border-soft)]/50 bg-transparent">
        <div className="h-14 px-4 border-b border-[var(--border-soft)]/50 flex items-center justify-between gap-2 shrink-0">
          <span className="font-display text-sm font-black tracking-tight text-[var(--gold-ink)] truncate">
            Realm Comms
          </span>
          <span className="text-[length:var(--fs-2xs)] font-medium text-[var(--muted)] truncate">
            {firebaseUser ? 'Synced' : 'Channels'}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-4 space-y-5">
          {/* Primary Channel Switchers */}
          <div className="space-y-1">
            <div className="px-2 pb-1 text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
              Channels
            </div>
            <button
              type="button"
              onClick={() => switchChannel('global')}
              className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-[length:var(--fs-sm)] font-semibold cursor-pointer transition-all ${
                channel === 'global'
                  ? 'bg-[var(--gold2)]/16 border border-[var(--gold2)]/38 text-[var(--ink)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border border-transparent'
              }`}
            >
              <span className="w-7 h-7 rounded-lg bg-[var(--surface)] flex items-center justify-center text-[var(--gold-ink)] shrink-0">
                <GoldIcon name="globe" className="w-3.5 h-3.5" />
              </span>
              <span className="truncate flex-1 text-left">Global Realm</span>
              <UnreadPill count={unreadByThread.global ?? 0} />
            </button>

            <button
              type="button"
              onClick={() => switchChannel('guild')}
              className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-[length:var(--fs-sm)] font-semibold cursor-pointer transition-all ${
                channel === 'guild'
                  ? 'bg-[var(--gold2)]/16 border border-[var(--gold2)]/38 text-[var(--ink)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border border-transparent'
              }`}
            >
              <span className="w-7 h-7 rounded-lg overflow-hidden bg-[var(--surface)] flex items-center justify-center text-[var(--gold-ink)] shrink-0">
                {myGuildCrest ? (
                  <img src={myGuildCrest} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : (
                  <GoldIcon name="castle" className="w-3.5 h-3.5" />
                )}
              </span>
              <span className="truncate flex-1 text-left">
                {myGuild ? myGuild.name : 'Guild Hall'}
              </span>
              <UnreadPill count={unreadByThread.guild ?? 0} />
              {!myGuild && (
                <GoldIcon name="lock" className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() => switchChannel('dm')}
              className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-[length:var(--fs-sm)] font-semibold cursor-pointer transition-all ${
                channel === 'dm'
                  ? 'bg-[var(--gold2)]/16 border border-[var(--gold2)]/38 text-[var(--ink)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border border-transparent'
              }`}
            >
              <span className="w-7 h-7 rounded-lg bg-[var(--surface)] flex items-center justify-center text-[var(--gold-ink)] shrink-0">
                <GoldIcon name="chat" className="w-3.5 h-3.5" />
              </span>
              <span className="truncate flex-1 text-left">Direct Messages</span>
              <UnreadPill count={dmUnreadTotal} />
              {dmRooms.length > 0 && (
                <span className="text-[length:var(--fs-2xs)] font-bold text-[var(--gold-ink)] tabular-nums">
                  {dmRooms.length}
                </span>
              )}
            </button>
          </div>

          {/* Direct Messages Directory List */}
          <div className="space-y-2 border-t border-[var(--border-soft)] pt-4">
            <div className="px-2 flex items-center justify-between">
              <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
                DM Conversations
              </span>
            </div>

            {state.signedIn && firebaseUser && (
              <div className="px-[var(--sp-0)]">
                <div className="relative">
                  <GoldIcon
                    name="search"
                    className="w-3.5 h-3.5 text-[var(--muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={dmSearchQuery}
                    onChange={(e) => {
                      setDmSearchQuery(e.target.value);
                      if (channel !== 'dm') switchChannel('dm');
                    }}
                    placeholder="Find hunter to DM..."
                    aria-label="Search hunter to direct message"
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] focus:border-[var(--gold2)]/55 focus:outline-none text-xs text-[var(--ink)] placeholder:text-[var(--muted)]"
                  />
                </div>

                {dmSearchQuery.trim() && (
                  <div className="mt-1.5 space-y-[var(--sp-0)] max-h-48 overflow-y-auto">
                    {searchingPlayers && dmSearchResults.length === 0 ? (
                      <div className="text-[length:var(--fs-2xs)] text-[var(--muted)] px-2 py-2">Searching...</div>
                    ) : dmSearchResults.length === 0 ? (
                      <div className="text-[length:var(--fs-2xs)] text-[var(--muted)] px-2 py-2">No hunters found.</div>
                    ) : (
                      dmSearchResults.map((hunter) => (
                        <button
                          key={hunter.uid}
                          type="button"
                          onClick={() => {
                            setDmSearchQuery('');
                            if (channel !== 'dm') setChannel('dm');
                            void openDmWithTarget(hunter.uid, hunter.name);
                          }}
                          className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-[var(--surface)] text-left cursor-pointer"
                        >
                          <div className="w-6 h-6 rounded-full overflow-hidden bg-[var(--surface)] shrink-0 flex items-center justify-center text-[length:var(--fs-2xs)] font-bold">
                            <PlayerAvatarImg
                              src={hunter.avatarUrl}
                              name={hunter.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="text-xs font-medium text-[var(--ink)] truncate flex-1">
                            {hunter.name}
                          </span>
                          <span className="text-[length:var(--fs-2xs)] text-[var(--muted)] tabular-nums">
                            Lv {hunter.level}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1">
              {dmRooms.length === 0 ? (
                <div className="px-3 py-2 text-[length:var(--fs-2xs)] text-[var(--muted)] leading-relaxed">
                  No active DM threads yet.
                </div>
              ) : (
                dmRooms.map((room) => {
                  const selected = channel === 'dm' && activeDmRoom?.id === room.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => handleSelectDmRoom(room)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[length:var(--fs-sm)] font-semibold cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[var(--gold2)]/16 border border-[var(--gold2)]/35 text-[var(--ink)]'
                          : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-full overflow-hidden bg-[var(--surface)] shrink-0 flex items-center justify-center text-[length:var(--fs-2xs)]">
                          <PlayerAvatarImg
                            src={room.otherAvatar}
                            name={room.title}
                            className="w-full h-full object-cover"
                          />
                        </span>
                        <span className="truncate">{room.title}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <UnreadPill count={unreadByThread[room.id] ?? 0} compact />
                        <span className="text-[length:var(--fs-2xs)] text-[var(--muted)] tabular-nums">
                          {formatDiscordCompactTime(room.updatedAtMs)}
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Bottom Status Dock */}
        <div className="h-14 px-3 border-t border-[var(--border-soft)]/50 bg-transparent flex items-center justify-between gap-2 shrink-0">
          {state.signedIn ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-8 h-8 rounded-full overflow-hidden bg-[var(--surface)] shrink-0 flex items-center justify-center text-xs font-extrabold">
                  <PlayerAvatarImg
                    src={state.pfpUrl}
                    name={state.settings.name || 'A'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--ink)] truncate">
                    {state.settings.name}
                  </div>
                  <div className="text-[length:var(--fs-2xs)] text-[var(--muted)] truncate">
                    {firebaseUser
                      ? firebaseUser.isAnonymous
                        ? 'Guest Chat · This Device'
                        : 'Cloud Online'
                      : autoConnectingCloud
                        ? 'Connecting...'
                        : 'Signed In'}
                  </div>
                </div>
              </div>
              {firebaseUser && (
                <button
                  type="button"
                  onClick={() => void signOutFirebase()}
                  title="Disconnect Cloud Chat"
                  aria-label="Disconnect Cloud Chat"
                  className="px-3 py-2 rounded-lg text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer shrink-0"
                >
                  Sign out
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={onRequireLogin}
              className="btn-gold w-full py-2 text-xs cursor-pointer"
            >
              Sign in to Astral
            </button>
          )}
        </div>
      </aside>

      {/* Main Chat Column */}
      <div className="relative z-10 flex-1 min-w-0 min-h-0 flex flex-col bg-transparent">
        {/* Mobile Channel Header — Dedicated Real-DM Header when inside a DM thread */}
        <header className="lg:hidden shrink-0 pt-[env(safe-area-inset-top,0px)] bg-[var(--bg)]/92 backdrop-blur-xl z-20">
          {inActiveDmThread ? (
            <div className="min-h-[58px] px-3 py-2 border-b border-[var(--border-soft)]/60 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={handleReturnToDmOverview}
                  aria-label="Back to Direct Messages"
                  className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--ink)] hover:bg-[var(--surface)] active:bg-[var(--surface)] cursor-pointer shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={handleOpenActiveDmProfile}
                  aria-label={`View ${dmRecipientName}'s profile`}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl px-2 py-1 hover:bg-[var(--surface)]/65 active:bg-[var(--surface)] cursor-pointer transition-colors group"
                >
                  <span className="w-10 h-10 rounded-full overflow-hidden bg-[var(--surface)] ring-1 ring-[var(--gold2)]/40 shrink-0">
                    <PlayerAvatarImg
                      src={dmRecipientAvatar}
                      name={dmRecipientName}
                      className="w-full h-full object-cover"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 min-w-0">
                      <span className="text-[length:var(--fs-lg)] font-extrabold text-[var(--ink)] leading-tight truncate">
                        <StyledPlayerName
                          name={dmRecipientName}
                          styleId={dmRecipientCosmetics?.nameStyleId}
                          enabled={Boolean(dmRecipientCosmetics)}
                          compact
                        />
                      </span>
                      {dmRecipientUid && (
                        <ChevronRight
                          className="w-3.5 h-3.5 text-[var(--muted)] group-hover:text-[var(--gold-ink)] shrink-0 transition-colors"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span className="block text-[length:var(--fs-2xs)] text-[var(--muted)] leading-tight truncate mt-0.5 tabular-nums">
                      {dmRecipientSubtitle}
                    </span>
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-[var(--sp-0)] shrink-0" ref={dmMenuRef}>
                {canSearchActiveStream && (
                  <button
                    type="button"
                    onClick={() => {
                      setDmMenuOpen(false);
                      setMessageSearchOpen((prev) => {
                        const next = !prev;
                        if (!next) setMessageSearchQuery('');
                        else window.setTimeout(() => messageSearchInputRef.current?.focus(), 40);
                        return next;
                      });
                    }}
                    aria-label="Search messages in chat"
                    aria-expanded={messageSearchOpen}
                    className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                      messageSearchOpen
                        ? 'text-[var(--gold-ink)] bg-[var(--surface)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
                    }`}
                  >
                    <Search className="w-[18px] h-[18px]" />
                  </button>
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setDmMenuOpen((v) => !v)}
                    aria-label="Conversation options"
                    aria-expanded={dmMenuOpen}
                    aria-haspopup="menu"
                    className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer transition-colors"
                  >
                    <MoreVertical className="w-[18px] h-[18px]" />
                  </button>

                  {dmMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-1.5 w-48 rounded-2xl bg-[var(--panel)] border border-[var(--border-soft)] shadow-2xl p-2 z-50 space-y-[var(--sp-0)]"
                    >
                      {dmRecipientUid && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleOpenActiveDmProfile}
                          className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer text-left"
                        >
                          <UserIcon className="w-4 h-4 text-[var(--gold-ink)] shrink-0" />
                          <span>View Profile</span>
                        </button>
                      )}
                      {canSearchActiveStream && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setDmMenuOpen(false);
                            setMessageSearchOpen(true);
                            window.setTimeout(() => messageSearchInputRef.current?.focus(), 40);
                          }}
                          className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer text-left"
                        >
                          <Search className="w-4 h-4 text-[var(--muted)] shrink-0" />
                          <span>Search in Chat</span>
                        </button>
                      )}
                      {activeDmRoom && activeDmCanBlock && activeDmOtherUid && firebaseUser && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleToggleBlockActiveDm}
                          className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-xs font-semibold hover:bg-[var(--surface)] cursor-pointer text-left ${
                            activeDmMatchedBlock ? 'text-[var(--gold-ink)]' : 'text-[var(--bad)]'
                          }`}
                        >
                          {activeDmMatchedBlock ? (
                            <ShieldCheck className="w-4 h-4 shrink-0" />
                          ) : (
                            <ShieldBan className="w-4 h-4 shrink-0" />
                          )}
                          <span>{activeDmMatchedBlock ? 'Unblock Hunter' : 'Block Hunter'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="min-h-[52px] px-4 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  {renderChannelEmblem()}
                  <div className="min-w-0">
                    <h1 className="text-[length:var(--fs-lg)] font-extrabold text-[var(--ink)] leading-tight truncate">
                      {headerTitle}
                    </h1>
                    <p className="text-[length:var(--fs-2xs)] text-[var(--muted)] leading-tight truncate mt-0.5 tabular-nums">
                      {headerSubtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canSearchActiveStream && (
                    <button
                      type="button"
                      onClick={() => {
                        setMessageSearchOpen((prev) => {
                          const next = !prev;
                          if (!next) setMessageSearchQuery('');
                          else window.setTimeout(() => messageSearchInputRef.current?.focus(), 40);
                          return next;
                        });
                      }}
                      aria-label="Search messages in channel"
                      aria-expanded={messageSearchOpen}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                        messageSearchOpen
                          ? 'text-[var(--gold-ink)]'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <GoldIcon name="search" className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setRosterOpenMobile(true)}
                    aria-label="Open Realm Roster and Guide"
                    className="inline-flex items-center gap-2 px-2 h-10 rounded-xl text-xs font-bold text-[var(--ink)] hover:text-[var(--gold-ink)] cursor-pointer transition-colors"
                  >
                    <GoldIcon name="user" className="w-4 h-4 text-[var(--gold-ink)]" />
                    <span>Roster</span>
                  </button>
                </div>
              </div>

              {/* Mobile 3-Section Engraved Tabs (hidden inside active DMs) */}
              <div
                className="grid grid-cols-3 border-b border-[var(--border-soft)]/50 px-2"
                role="tablist"
                aria-label="Chat sections"
              >
                {(
                  [
                    { id: 'global', label: 'Global', unread: unreadByThread.global ?? 0 },
                    {
                      id: 'dms',
                      tabId: 'dm',
                      label: dmRooms.length > 0 ? `DMs (${dmRooms.length})` : 'DMs',
                      unread: dmUnreadTotal,
                    },
                    { id: 'guild', label: 'Guild Chat', unread: unreadByThread.guild ?? 0 },
                  ].map((item) => {
                    const tabId = ('tabId' in item ? item.tabId : item.id) as ChatChannelTab;
                    const active = channel === tabId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => switchChannel(tabId)}
                        className={`relative min-h-[40px] px-2 text-xs font-bold whitespace-nowrap truncate cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 ${
                          active
                            ? 'text-[var(--gold-ink)]'
                            : 'text-[var(--muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <UnreadPill count={item.unread} compact />
                        {active && (
                          <span
                            className="absolute bottom-0 inset-x-4 h-[2px] rounded-full gold-fill"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </>
          )}
        </header>

        {/* Desktop Channel Top Header */}
        <header className="hidden lg:flex h-14 px-5 border-b border-[var(--border-soft)]/50 bg-[var(--bg)]/85 backdrop-blur-xl items-center justify-between gap-4 shrink-0 z-20">
          {inActiveDmThread ? (
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={handleReturnToDmOverview}
                aria-label="Back to Direct Messages"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer shrink-0 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleOpenActiveDmProfile}
                aria-label={`View ${dmRecipientName}'s profile`}
                className="flex items-center gap-3 min-w-0 px-2 py-1 rounded-xl hover:bg-[var(--surface)]/70 cursor-pointer transition-colors group text-left"
              >
                <span className="w-9 h-9 rounded-full overflow-hidden bg-[var(--surface)] ring-1 ring-[var(--gold2)]/40 shrink-0">
                  <PlayerAvatarImg
                    src={dmRecipientAvatar}
                    name={dmRecipientName}
                    className="w-full h-full object-cover"
                  />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1 min-w-0">
                    <span className="text-sm font-extrabold text-[var(--ink)] truncate">
                      <StyledPlayerName
                        name={dmRecipientName}
                        styleId={dmRecipientCosmetics?.nameStyleId}
                        enabled={Boolean(dmRecipientCosmetics)}
                        compact
                      />
                    </span>
                    {dmRecipientUid && (
                      <ChevronRight
                        className="w-3.5 h-3.5 text-[var(--muted)] group-hover:text-[var(--gold-ink)] shrink-0 transition-colors"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                  <span className="block text-[length:var(--fs-2xs)] text-[var(--muted)] truncate tabular-nums">
                    {dmRecipientSubtitle}
                  </span>
                </span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              {renderChannelEmblem()}
              <div className="min-w-0 flex items-baseline gap-3">
                <h1 className="text-sm font-extrabold text-[var(--ink)] truncate">{headerTitle}</h1>
                <span className="text-[var(--muted)] opacity-40" aria-hidden="true">·</span>
                <span className="text-xs text-[var(--muted)] truncate tabular-nums">{headerSubtitle}</span>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            {canSearchActiveStream && (
              <button
                type="button"
                onClick={() => {
                  setMessageSearchOpen((prev) => {
                    const next = !prev;
                    if (!next) setMessageSearchQuery('');
                    else window.setTimeout(() => messageSearchInputRef.current?.focus(), 40);
                    return next;
                  });
                }}
                aria-label="Search messages in channel"
                aria-expanded={messageSearchOpen}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  messageSearchOpen
                    ? 'text-[var(--gold-ink)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <GoldIcon name="search" className="w-3.5 h-3.5" />
                <span>Search</span>
              </button>
            )}

            {inActiveDmThread && dmRecipientUid && (
              <button
                type="button"
                onClick={handleOpenActiveDmProfile}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-[var(--muted)] hover:text-[var(--gold-ink)] hover:bg-[var(--surface)] cursor-pointer transition-colors whitespace-nowrap"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Profile</span>
              </button>
            )}

            {!inActiveDmThread && (
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined' && window.innerWidth >= 1280) {
                    setRosterOpenDesktop((v) => !v);
                  } else {
                    setRosterOpenMobile((v) => !v);
                  }
                }}
                aria-label="Toggle Realm Roster panel"
                aria-pressed={rosterOpenDesktop || rosterOpenMobile}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  rosterOpenDesktop
                    ? 'text-[var(--gold-ink)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <GoldIcon name="user" className="w-3.5 h-3.5" />
                <span>Roster</span>
              </button>
            )}

            {channel === 'dm' && activeDmRoom && activeDmCanBlock && activeDmOtherUid && firebaseUser && (
              <button
                type="button"
                onClick={handleToggleBlockActiveDm}
                className="px-3 py-2 rounded-xl bg-[var(--surface)] hover:bg-rose-500/15 border border-[var(--border-soft)] hover:border-rose-400/40 text-xs font-semibold text-[var(--muted)] hover:text-[var(--bad)] cursor-pointer shrink-0 transition-colors whitespace-nowrap"
              >
                {activeDmMatchedBlock ? 'Unblock Hunter' : 'Block Hunter'}
              </button>
            )}
          </div>
        </header>

        {/* Expandable In-Channel Message Search Bar */}
        {messageSearchOpen && canSearchActiveStream && (
          <div className="px-3 sm:px-5 py-2 border-b border-[var(--border-soft)] bg-[var(--panel2)]/90 flex items-center gap-2 shrink-0">
            <GoldIcon name="search" className="w-4 h-4 text-[var(--muted)] shrink-0" />
            <input
              ref={messageSearchInputRef}
              type="text"
              value={messageSearchQuery}
              onChange={(e) => setMessageSearchQuery(e.target.value)}
              placeholder={`Search messages in ${headerTitle}...`}
              aria-label="Filter channel messages"
              className="flex-1 min-w-0 bg-transparent border-0 focus:outline-none text-xs sm:text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
            />
            {messageSearchQuery && (
              <button
                type="button"
                onClick={() => setMessageSearchQuery('')}
                className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer px-2 py-1"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMessageSearchOpen(false);
                setMessageSearchQuery('');
              }}
              aria-label="Close message search"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
            >
              <GoldIcon name="close" className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Quick Ranked Hunters Bar — unboxed engraved hunter chips */}
        {featuredHunters.length > 0 && !inActiveDmThread && channel !== 'guild' && (
          <div
            className={`px-4 sm:px-5 py-3 border-b border-[var(--border-soft)]/45 bg-transparent flex items-center gap-4 overflow-x-auto no-scrollbar shrink-0 ${
              rosterOpenDesktop ? 'xl:hidden' : ''
            }`}
          >
            <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.12em] text-[var(--muted)] whitespace-nowrap shrink-0">
              {channel === 'dm' && state.signedIn && firebaseUser ? 'Tap to DM' : 'Hunters'}
            </span>
            <div className="flex items-center gap-4">
              {featuredHunters.map((hunter) => (
                <button
                  key={hunter.uid}
                  type="button"
                  onClick={() => handleHunterStripTap(hunter)}
                  title={`${hunter.name} · Lv ${hunter.level}`}
                  className="inline-flex items-center gap-2 py-[var(--sp-0)] hover:opacity-85 cursor-pointer shrink-0 transition-opacity"
                >
                  <span className="w-6 h-6 rounded-full overflow-hidden bg-[var(--surface)] shrink-0">
                    <PlayerAvatarImg
                      src={hunter.avatarUrl}
                      name={hunter.name}
                      className="w-full h-full object-cover"
                    />
                  </span>
                  <span className="text-xs font-semibold text-[var(--ink)] max-w-[84px] truncate">
                    {hunter.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Stage Content + Optional Right Roster Panel */}
        <div className="flex-1 min-h-0 flex">
          <div
            key={stagePaneKey}
            className="chat-pane-enter relative flex-1 min-w-0 min-h-0 flex flex-col"
          >
            {/* In-chat arrival bar: something landed in a conversation you are not reading */}
            {unreadElsewhere.length > 0 && (
              <div className="absolute top-2 inset-x-0 z-30 flex justify-center px-3 pointer-events-none">
                <div className="pointer-events-auto flex items-center gap-2 pl-2 pr-1 py-1 rounded-full bg-[var(--panel)]/96 backdrop-blur-xl border border-[color-mix(in_srgb,var(--gold2)_45%,transparent)] shadow-[0_14px_38px_rgba(0,0,0,0.7)] max-w-full">
                  <span className="w-6 h-6 rounded-full bg-[var(--panel2)] border border-[var(--border-soft)] flex items-center justify-center text-[var(--gold-ink)] shrink-0">
                    <GoldIcon name="bell" className="w-3 h-3" />
                  </span>
                  <span className="text-[length:var(--fs-2xs)] font-bold text-[var(--ink)] truncate">
                    {unreadElsewhere.length === 1
                      ? `New in ${unreadElsewhere[0].label}`
                      : `${unreadElsewhere.length} conversations have new messages`}
                  </span>
                  {unreadElsewhere.slice(0, 2).map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => {
                        if (entry.key === 'global') switchChannel('global');
                        else if (entry.key === 'guild') switchChannel('guild');
                        else {
                          const room = dmRooms.find((r) => r.id === entry.key);
                          if (room) handleSelectDmRoom(room);
                          else switchChannel('dm');
                        }
                      }}
                      className="px-2 py-1 rounded-full btn-outline-gold text-[length:var(--fs-2xs)] font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Open
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const newest = unreadElsewhere.reduce(
                        (max, entry) => Math.max(max, unreadByThread[entry.key] ?? 0),
                        0
                      );
                      setDismissedUnreadTotal(newest + unreadElsewhere.length);
                    }}
                    aria-label="Dismiss new message banner"
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
                  >
                    <GoldIcon name="close" className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}

            {!state.signedIn ? (
              <>
                <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 py-6 flex flex-col">
                  <div className="max-w-md mx-auto my-auto w-full text-center space-y-4">
                    <div className="inline-flex items-center justify-center text-[var(--gold-ink)]">
                      <GoldIcon
                        name={channel === 'global' ? 'globe' : channel === 'guild' ? 'castle' : 'chat'}
                        className="w-9 h-9 opacity-90"
                      />
                    </div>
                    <div className="space-y-2">
                      <h2 className="font-display text-3xl sm:text-4xl font-black text-[var(--ink)] tracking-tight">
                        {channel === 'global'
                          ? 'Global Realm'
                          : channel === 'guild'
                            ? 'Guild Hall'
                            : 'Direct Messages'}
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                        {channel === 'global'
                          ? 'Sign in with your Astral hunter account to read and send live realm messages.'
                          : channel === 'guild'
                            ? 'Sign in with your Astral hunter account to open your guild’s private channel.'
                            : 'Sign in to start 1-on-1 direct message threads with any connected hunter.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={onRequireLogin}
                        className="btn-gold px-6 py-3 text-xs cursor-pointer"
                      >
                        Sign in to Astral
                      </button>
                      {guilds.length > 0 && channel === 'guild' && (
                        <button
                          type="button"
                          onClick={onOpenGuilds}
                          className="btn-outline-gold px-5 py-3 text-xs cursor-pointer"
                        >
                          Browse Guilds
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            ) : channel === 'guild' ? (
              myGuild ? (
                <GuildChatPanel
                  state={state}
                  guildId={myGuild.id}
                  guildName={myGuild.name}
                  guildCrestUrl={myGuildCrest}
                  playerStyles={playerStyles}
                  searchQuery={messageSearchQuery}
                  onClearSearch={handleClearMessageSearch}
                  embedded
                  floatingAboveNav={composerFloatingAboveNav}
                  onRequireLogin={onRequireLogin}
                  onOpenPlayer={onOpenPlayer}
                  onToast={onToast}
                />
              ) : (
                <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-8 text-center space-y-3">
                  <GoldIcon name="lock" className="w-8 h-8 text-[var(--muted)]" />
                  <h2 className="text-lg font-extrabold text-[var(--ink)]">Guild Chat Locked</h2>
                  <p className="text-xs sm:text-sm text-[var(--muted)] max-w-md">
                    Join a guild in Astral Town to unlock your private squad channel.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenGuilds}
                    className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
                  >
                    Browse Guild Halls
                  </button>
                </div>
              )
            ) : needsCloudConnect ? (
              <>
                <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 py-6 flex flex-col">
                  <div className="max-w-md mx-auto my-auto w-full text-center space-y-4">
                    <div className="inline-flex items-center justify-center text-[var(--gold-ink)]">
                      <GoldIcon name="sparkle" className="w-8 h-8" />
                    </div>
                    <div className="space-y-2">
                      <h2 className="text-xl font-extrabold text-[var(--ink)]">
                        {autoConnectingCloud || connectingAnon
                          ? 'Connecting to Cloud Chat...'
                          : 'Connect Cloud Chat'}
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                        Signed in as <strong className="text-[var(--gold-ink)]">{state.settings.name}</strong>.{' '}
                        {autoConnectingCloud || connectingAnon
                          ? 'Starting an automatic guest session—no Google sign-in required.'
                          : 'Join Global Realm and DMs instantly with an anonymous session (no Google login needed). Private DMs stay on this device only.'}
                      </p>
                      {activeCloudError && (
                        <p className="text-xs text-amber-300 leading-relaxed pt-1">
                          {activeCloudError}
                        </p>
                      )}
                      {unauthorizedHost && (
                        <p className="text-xs text-rose-400 leading-relaxed pt-1">
                          Domain <code className="font-mono text-[var(--ink)]">{unauthorizedHost}</code> needs to be added under Firebase Console → Authentication → Settings → Authorized domains.
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                      <button
                        type="button"
                        disabled={isBusyConnecting}
                        onClick={() => void handleConnectAnonymous()}
                        className="btn-gold px-6 py-3 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {autoConnectingCloud || connectingAnon
                          ? 'Connecting...'
                          : 'Join Chat Instantly'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusyConnecting}
                        onClick={() => void handleConnectGoogle()}
                        className="btn-outline-gold px-5 py-3 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {connectingGoogle ? 'Connecting...' : 'Sign in with Google'}
                      </button>
                      {myGuild && (
                        <button
                          type="button"
                          onClick={() => switchChannel('guild')}
                          className="btn-outline-gold px-5 py-3 text-xs font-bold cursor-pointer"
                        >
                          Open #{guildSlug} Instead
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            ) : showMobileDmDirectory ? (
              /* DM People Directory & Search Stage */
              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4 pb-6">
                <div className="relative">
                  <GoldIcon
                    name="search"
                    className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={dmSearchQuery}
                    onChange={(e) => setDmSearchQuery(e.target.value)}
                    placeholder="Search any hunter name or UID..."
                    aria-label="Search hunter to direct message"
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[var(--panel2)] border border-[var(--border-soft)] focus:border-[var(--gold2)]/60 focus:outline-none text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
                  />
                </div>

                {dmSearchQuery.trim() ? (
                  <div className="space-y-2">
                    <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.14em] text-[var(--muted)] px-1">
                      Search Results
                    </div>
                    {searchingPlayers && dmSearchResults.length === 0 ? (
                      <div className="text-xs text-[var(--muted)] px-2 py-4">Searching hunters...</div>
                    ) : dmSearchResults.length === 0 ? (
                      <div className="text-xs text-[var(--muted)] px-2 py-4">No matching hunters found.</div>
                    ) : (
                      dmSearchResults.map((hunter) => (
                        <button
                          key={hunter.uid}
                          type="button"
                          onClick={() => {
                            setDmSearchQuery('');
                            void openDmWithTarget(hunter.uid, hunter.name);
                          }}
                          className="w-full rounded-2xl bg-[var(--card)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-10 h-10 rounded-full overflow-hidden bg-[var(--surface)] shrink-0">
                              <PlayerAvatarImg
                                src={hunter.avatarUrl}
                                name={hunter.name}
                                className="w-full h-full object-cover"
                              />
                            </span>
                            <div className="min-w-0 text-left">
                              <div className="text-sm font-bold text-[var(--ink)] truncate">{hunter.name}</div>
                              <div className="text-[length:var(--fs-2xs)] text-[var(--muted)] tabular-nums">Lv {hunter.level}</div>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-[var(--gold-ink)] shrink-0">Message →</span>
                        </button>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.14em] text-[var(--muted)] px-1">
                      Direct Messages ({dmRooms.length})
                    </div>
                    {dmRooms.length === 0 ? (
                      <div className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-6 text-center text-xs text-[var(--muted)] leading-relaxed">
                        No direct conversations yet. Tap any hunter above or search by name to start one.
                      </div>
                    ) : (
                      dmRooms.map((room) => (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => handleSelectDmRoom(room)}
                          className="w-full rounded-2xl bg-[var(--card)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-11 h-11 rounded-full overflow-hidden bg-[var(--surface)] ring-1 ring-[var(--border-soft)] shrink-0">
                              <PlayerAvatarImg
                                src={room.otherAvatar}
                                name={room.title}
                                className="w-full h-full object-cover"
                              />
                            </span>
                            <div className="min-w-0 text-left">
                              <div className="text-sm font-bold text-[var(--ink)] truncate">{room.title}</div>
                              <div className="text-[length:var(--fs-2xs)] text-[var(--muted)] truncate">
                                Tap to open conversation
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <UnreadPill count={unreadByThread[room.id] ?? 0} compact />
                            <span className="text-[length:var(--fs-2xs)] text-[var(--muted)] tabular-nums">
                              {formatDiscordCompactTime(room.updatedAtMs)}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-[var(--muted)]/60" aria-hidden="true" />
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <DiscordMessageStream
                  channelTitle={headerTitle}
                  channelPrefix={headerPrefix}
                  channelDescription={
                    channel === 'global'
                      ? 'Real-time global Astral server. Share images, Markdown, replies, reactions, and online emotes.'
                      : activeDmRoom
                        ? `Private real-time thread with ${activeDmRoom.title}.`
                        : 'Pick a conversation from the DM list or search any hunter by name or UID.'
                  }
                  channelCrestUrl={channel === 'dm' && activeDmRoom ? activeDmRoom.otherAvatar : null}
                  dmMode={Boolean(channel === 'dm' && activeDmRoom)}
                  dmRecipient={dmRecipientSummary}
                  roomId={activeFirestoreRoom?.id}
                  myFirebaseUid={firebaseUser?.uid}
                  myAstralUid={state.uid}
                  messages={streamMessages}
                  loading={loadingRoom}
                  error={roomError}
                  statusNote={
                    dmStatusNote ||
                    (channel === 'dm' && !activeDmRoom
                      ? 'Select a conversation on the left or search any hunter to begin.'
                      : null)
                  }
                  emptyPrompt="No messages here yet. Drop an emote or say hello!"
                  searchQuery={messageSearchQuery}
                  onClearSearch={handleClearMessageSearch}
                  quickStarters={
                    activeFirestoreRoom
                      ? channel === 'dm'
                        ? DM_STARTERS
                        : GLOBAL_STARTERS
                      : undefined
                  }
                  onQuickStarter={handleQuickStarter}
                  playerStyles={playerStyles}
                  currentPlayerName={state.settings.name}
                  chatStyle={state.settings.chatStyle}
                  enableMarkdown={state.settings.enableMarkdown}
                  largeEmotes={state.settings.largeEmotes}
                  showChatImages={state.settings.showChatImages}
                  blurChatImages={state.settings.blurChatImages}
                  blockedSenderKeys={blockedKeysSet}
                  onOpenPlayer={onOpenPlayer}
                  onReplyMessage={handleReplyMessageStream}
                  onReplyMention={handleReplyMentionStream}
                  onBlockSender={handleBlockSenderStream}
                  onReportMessage={handleReportMessageStream}
                  onDeleteMessage={handleDeleteMessageStream}
                  peerTyping={isPeerTyping(peerPresence.typingAtMs, presenceNow)}
                  peerReadAtMs={peerPresence.readAtMs}
                  onRetryMessage={handleRetryOutbox}
                  onDiscardMessage={handleDiscardOutbox}
                  endRef={messagesEndRef}
                />

                {(activeFirestoreRoom || channel === 'global') && (
                  <DiscordComposer
                    draft={draft}
                    onChangeDraft={handleDraftChange}
                    onSend={() => void handleSendFirestore()}
                    disabled={!activeFirestoreRoom}
                    sending={sending}
                    enterToSend={state.settings.enterToSend}
                    allowImages={channel === 'global'}
                    attachedImageUrl={attachedImageUrl}
                    uploadingImage={uploadingImage}
                    onPickImageFile={handlePickImageFile}
                    onAttachImageUrl={setAttachedImageUrl}
                    onClearImage={() => setAttachedImageUrl(null)}
                    replyTarget={replyTarget}
                    onClearReply={() => setReplyTarget(null)}
                    placeholder={
                      activeFirestoreRoom
                        ? `Message ${headerTitle}`
                        : 'Connecting to channel...'
                    }
                    ariaLabel={`Message ${headerTitle}`}
                    inputRef={composerInputRef}
                    floatingAboveNav={composerFloatingAboveNav}
                  />
                )}
              </>
            )}
          </div>

          {/* Desktop Right Realm Roster & Guide Panel (xl+, hidden inside active DM threads for focused 1-on-1 chat) */}
          {rosterOpenDesktop && !inActiveDmThread && (
            <aside className="hidden xl:flex w-[268px] shrink-0 flex-col border-l border-[var(--border-soft)]/50 bg-transparent overflow-y-auto p-4">
              {renderRosterContent(false)}
            </aside>
          )}
        </div>
      </div>

      {/* Mobile Roster & Channel Guide Bottom Sheet */}
      {rosterOpenMobile &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Realm Roster and Guide"
            onClick={() => setRosterOpenMobile(false)}
            className="xl:hidden fixed inset-0 z-[80] bg-black/65 backdrop-blur-sm flex items-end justify-center"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[82vh] rounded-t-3xl bg-[var(--panel)] border-t border-[var(--border-soft)] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-4 py-3 border-b border-[var(--border-soft)] flex items-center justify-between">
                <span className="text-sm font-extrabold text-[var(--ink)]">
                  Realm Roster &amp; Guide
                </span>
                <button
                  type="button"
                  onClick={() => setRosterOpenMobile(false)}
                  aria-label="Close realm roster"
                  className="w-9 h-9 rounded-xl bg-[var(--surface)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <GoldIcon name="close" className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-[max(20px,env(safe-area-inset-bottom))]">
                {renderRosterContent(true)}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
