import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  GuildBoardData,
  GuildDetail,
  GuildShopData,
  GuildShopItem,
  GuildSummary,
  MyGuildResponse,
} from '../data/botData';
import type { PlayerCosmetics } from '../data/goldStylePack';
import type { PlayerState } from '../engine/gameRules';
import {
  createGuildBoardPost,
  deleteGuildBoardPost,
  fetchBotGuildBoard,
  fetchBotGuildDetail,
  fetchBotGuilds,
  fetchBotGuildShop,
  fetchBotMyGuild,
  fetchGuildBoardPosts,
  type GuildBoardPost,
} from '../services/botApi';
import { FadeUp } from './FadeUp';
import { GuildChatPanel } from './GuildChatPanel';
import {
  GoldIcon,
  GuildAvatarImg,
  GuildBannerImg,
  PlayerAvatarImg,
  ShopItemArtwork,
} from './Icons';

interface GuildsViewProps {
  state: PlayerState;
  initialGuilds: GuildSummary[];
  initialGuildId?: string | null;
  initialGuildTab?: 'members' | 'board' | 'shop' | 'chat' | null;
  playerStyles?: Record<string, PlayerCosmetics>;
  onSelectGuildChange?: (guildId: string | null, tab?: 'members' | 'board' | 'shop' | 'chat') => void;
  onSelectGuildTabChange?: (tab: 'members' | 'board' | 'shop' | 'chat') => void;
  onRequireLogin: () => void;
  onOpenPlayer?: (uid: string) => void;
  onToast?: (msg: string) => void;
  onBack: () => void;
}

type GuildMainMode = 'all' | 'mine';
type GuildDetailTab = 'members' | 'board' | 'shop' | 'chat';

function formatStatEntries(bonuses: Record<string, number> | null | undefined): [string, number][] {
  if (!bonuses) return [];
  return Object.entries(bonuses).filter(([, val]) => Number(val) !== 0);
}

function GuildCard({
  guild,
  onSelect,
}: {
  guild: GuildSummary;
  onSelect: (guildId: string) => void;
}) {
  const bannerFallback = guild.images.banner || guild.image;

  return (
    <button
      type="button"
      onClick={() => onSelect(guild.id)}
      className="group text-left rounded-3xl overflow-hidden bg-[var(--card)] border border-[var(--border-soft)] hover:border-[var(--gold2)]/50 transition-all hover:-translate-y-0.5 cursor-pointer flex flex-col"
    >
      {/* Square cover artwork */}
      <div className="relative aspect-square w-full overflow-hidden bg-[#0a0908]">
        <GuildBannerImg
          src={guild.image}
          fallbackSrc={guild.images.banner}
          alt={guild.name}
          emoji={guild.emoji}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(10, 9, 8, 0.55) 0%, transparent 38%, rgba(10, 9, 8, 0.92) 100%)',
          }}
        />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="px-2.5 py-1 rounded-full bg-black/75 text-[var(--gold-ink)] text-[11px] font-extrabold tabular-nums border border-white/10">
            Rank #{guild.rank}
          </span>
          {guild.tier?.name && (
            <span className="text-[11px] font-bold text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
              {guild.tier.name}
            </span>
          )}
        </div>

        <div className="absolute bottom-3 left-3 right-3 flex items-end gap-3">
          <span
            className="w-11 h-11 rounded-full p-[1.5px] shrink-0"
            style={{ background: 'var(--gold-grad)' }}
          >
            <span className="w-full h-full rounded-full overflow-hidden bg-[#0e0d0b] text-[var(--gold-ink)] flex items-center justify-center">
              <GuildAvatarImg
                pfpUrl={guild.images.pfp}
                bannerUrl={bannerFallback}
                emoji={guild.emoji}
                name={guild.name}
                className="w-full h-full rounded-full object-cover"
              />
            </span>
          </span>

          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-extrabold text-white truncate drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              {guild.emoji ? `${guild.emoji} ` : ''}
              {guild.name}
            </h2>
            <div className="text-[11px] text-white/80 truncate tabular-nums">
              {guild.leader?.name ? `Leader: ${guild.leader.name}` : 'Guild Hall'}
            </div>
          </div>
        </div>
      </div>

      {/* Guild Stats */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="rounded-2xl bg-[var(--surface)] py-2 px-1.5">
            <div className="text-[10px] font-semibold text-[var(--muted)]">Power</div>
            <div className="text-xs sm:text-sm font-extrabold text-[var(--gold-ink)] mt-0.5 truncate">
              {guild.power.toLocaleString('en-US')}
            </div>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] py-2 px-1.5">
            <div className="text-[10px] font-semibold text-[var(--muted)]">Members</div>
            <div className="text-xs sm:text-sm font-extrabold mt-0.5">{guild.memberCount}</div>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] py-2 px-1.5">
            <div className="text-[10px] font-semibold text-[var(--muted)]">Treasury</div>
            <div className="text-xs sm:text-sm font-extrabold mt-0.5 truncate">
              {guild.treasury >= 1_000_000
                ? `${(guild.treasury / 1_000_000).toFixed(1)}M`
                : guild.treasury.toLocaleString('en-US')}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-[var(--border-soft)] tabular-nums">
          <span className="text-[var(--muted)] truncate">
            {guild.nextTier
              ? `${guild.nextTier.toGo.toLocaleString('en-US')} to ${guild.nextTier.name}`
              : 'Max Tier Reached'}
          </span>
          <span className="font-bold text-[var(--gold-ink)] shrink-0">View Hall →</span>
        </div>
      </div>
    </button>
  );
}

export function GuildsView({
  state,
  initialGuilds,
  initialGuildId = null,
  initialGuildTab = null,
  playerStyles,
  onSelectGuildChange,
  onSelectGuildTabChange,
  onRequireLogin,
  onOpenPlayer,
  onToast,
  onBack,
}: GuildsViewProps) {
  const apiBase = state.settings.botApiUrl;
  const [mode, setMode] = useState<GuildMainMode>('all');
  const [guilds, setGuilds] = useState<GuildSummary[]>(initialGuilds);
  const [loadingList, setLoadingList] = useState(initialGuilds.length === 0);
  const [listError, setListError] = useState<string | null>(null);

  const [myGuildData, setMyGuildData] = useState<MyGuildResponse | null>(null);
  const [loadingMyGuild, setLoadingMyGuild] = useState(false);
  const [myGuildError, setMyGuildError] = useState<string | null>(null);
  const [myGuildNeedsAuth, setMyGuildNeedsAuth] = useState(false);

  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<GuildDetailTab>(initialGuildTab ?? 'members');
  const [guildDetail, setGuildDetail] = useState<GuildDetail | null>(null);
  const [guildBoard, setGuildBoard] = useState<GuildBoardData | null>(null);
  const [guildShop, setGuildShop] = useState<GuildShopData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [loadingShop, setLoadingShop] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [shopError, setShopError] = useState<string | null>(null);
  const [boardRetryTick, setBoardRetryTick] = useState(0);
  const [shopRetryTick, setShopRetryTick] = useState(0);
  const [selectedShopItem, setSelectedShopItem] = useState<GuildShopItem | null>(null);

  const [leaderPosts, setLeaderPosts] = useState<GuildBoardPost[]>([]);
  const [loadingLeaderPosts, setLoadingLeaderPosts] = useState(false);
  const [postFormOpen, setPostFormOpen] = useState(false);
  const [postCategory, setPostCategory] = useState<'announcement' | 'raid' | 'event'>('announcement');
  const [postTitle, setPostTitle] = useState('');
  const [postCaption, setPostCaption] = useState('');
  const [postImageUrl, setPostImageUrl] = useState('');
  const [postImageDataUrl, setPostImageDataUrl] = useState('');
  const [postingNotice, setPostingNotice] = useState(false);
  const [deletingPostIds, setDeletingPostIds] = useState<Set<string>>(() => new Set());

  const shopDialogRef = useRef<HTMLDialogElement>(null);
  const detailSeqRef = useRef(0);
  const boardFetchKeyRef = useRef('');
  const shopFetchKeyRef = useRef('');

  useEffect(() => {
    if (initialGuilds.length > 0 && guilds.length === 0) {
      setGuilds(initialGuilds);
      setLoadingList(false);
    }
  }, [initialGuilds, guilds.length]);

  const loadGuilds = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const list = await fetchBotGuilds(apiBase);
      setGuilds(list);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Unable to load guilds.');
    } finally {
      setLoadingList(false);
    }
  }, [apiBase]);

  useEffect(() => {
    void loadGuilds();
  }, [loadGuilds]);

  const loadMyGuild = useCallback(async () => {
    if (!state.signedIn) {
      setMyGuildData(null);
      setMyGuildNeedsAuth(true);
      setMyGuildError(null);
      return;
    }
    setLoadingMyGuild(true);
    setMyGuildError(null);
    setMyGuildNeedsAuth(false);
    try {
      const res = await fetchBotMyGuild(apiBase);
      setMyGuildData(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load your guild.';
      if (/sign in|auth|unauthorized|401/i.test(msg)) {
        setMyGuildNeedsAuth(true);
      } else {
        setMyGuildError(msg);
      }
    } finally {
      setLoadingMyGuild(false);
    }
  }, [apiBase, state.signedIn]);

  useEffect(() => {
    if (state.signedIn) {
      void loadMyGuild();
    } else {
      setMyGuildData(null);
      setMyGuildNeedsAuth(true);
    }
  }, [state.signedIn, loadMyGuild]);

  const openGuildDetail = useCallback(
    async (guildId: string, initialTab: GuildDetailTab = 'members') => {
      const seq = ++detailSeqRef.current;
      boardFetchKeyRef.current = '';
      shopFetchKeyRef.current = '';
      setSelectedGuildId(guildId);
      setDetailTab(initialTab);
      onSelectGuildChange?.(guildId, initialTab);
      setGuildDetail(null);
      setGuildBoard(null);
      setGuildShop(null);
      setDetailError(null);
      setBoardError(null);
      setShopError(null);
      setLoadingBoard(false);
      setLoadingShop(false);
      setLoadingDetail(true);
      window.scrollTo({ top: 0, behavior: 'auto' });

      try {
        const detail = await fetchBotGuildDetail(apiBase, guildId);
        if (seq !== detailSeqRef.current) return;
        setGuildDetail(detail);
        if (detail.board) {
          setGuildBoard(detail.board);
        }
      } catch (err) {
        if (seq !== detailSeqRef.current) return;
        setDetailError(err instanceof Error ? err.message : 'Unable to load guild details.');
      } finally {
        if (seq === detailSeqRef.current) {
          setLoadingDetail(false);
        }
      }
    },
    [apiBase, onSelectGuildChange]
  );

  useEffect(() => {
    if (initialGuildId && initialGuildId !== selectedGuildId) {
      void openGuildDetail(initialGuildId, initialGuildTab ?? 'members');
    } else if (initialGuildId && initialGuildId === selectedGuildId && initialGuildTab && initialGuildTab !== detailTab) {
      setDetailTab(initialGuildTab);
    } else if (!initialGuildId && selectedGuildId) {
      setSelectedGuildId(null);
      setSelectedShopItem(null);
    }
  }, [initialGuildId, initialGuildTab, openGuildDetail, selectedGuildId, detailTab]);

  useEffect(() => {
    if (!selectedGuildId) return;
    if (detailTab === 'board') {
      const fetchKey = `${selectedGuildId}:${boardRetryTick}`;
      if (boardFetchKeyRef.current === fetchKey) return;
      boardFetchKeyRef.current = fetchKey;
      let active = true;
      setLoadingBoard(true);
      setLoadingLeaderPosts(true);
      setBoardError(null);
      fetchBotGuildBoard(apiBase, selectedGuildId)
        .then((board) => {
          if (active) setGuildBoard(board);
        })
        .catch((err) => {
          if (active) {
            setBoardError(err instanceof Error ? err.message : 'Unable to load noticeboard.');
          }
        })
        .finally(() => {
          if (active) setLoadingBoard(false);
        });
      fetchGuildBoardPosts(selectedGuildId)
        .then((posts) => {
          if (active) setLeaderPosts(posts);
        })
        .finally(() => {
          if (active) setLoadingLeaderPosts(false);
        });
      return () => {
        active = false;
      };
    }
    if (detailTab === 'shop') {
      const fetchKey = `${selectedGuildId}:${shopRetryTick}`;
      if (shopFetchKeyRef.current === fetchKey) return;
      shopFetchKeyRef.current = fetchKey;
      let active = true;
      setLoadingShop(true);
      setShopError(null);
      fetchBotGuildShop(apiBase, selectedGuildId)
        .then((shop) => {
          if (active) setGuildShop(shop);
        })
        .catch((err) => {
          if (active) {
            setShopError(err instanceof Error ? err.message : 'Unable to load guild shop.');
          }
        })
        .finally(() => {
          if (active) setLoadingShop(false);
        });
      return () => {
        active = false;
      };
    }
  }, [selectedGuildId, detailTab, apiBase, boardRetryTick, shopRetryTick]);

  useEffect(() => {
    const dlg = shopDialogRef.current;
    if (!dlg) return;
    if (selectedShopItem) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [selectedShopItem]);

  const availableGuildsForJoin = useMemo(() => {
    if (myGuildData?.guilds && myGuildData.guilds.length > 0) {
      return myGuildData.guilds;
    }
    return guilds;
  }, [myGuildData, guilds]);

  /* ─────────────────────────── DETAIL VIEW ──────────────────────────────── */
  if (selectedGuildId) {
    const fallbackSummary =
      guilds.find((g) => g.id === selectedGuildId) ??
      (myGuildData?.guild?.id === selectedGuildId ? myGuildData.guild : null);
    const activeGuild = guildDetail ?? fallbackSummary;
    const displayRank =
      guildDetail && guildDetail.rank > 0
        ? guildDetail.rank
        : (fallbackSummary?.rank ?? 0);
    const isMyGuild = Boolean(
      state.signedIn &&
        ((state.guildId && state.guildId === selectedGuildId) ||
          (myGuildData?.guild && myGuildData.guild.id === selectedGuildId))
    );
    const isGuildLeader = Boolean(
      state.signedIn &&
        state.uid &&
        activeGuild &&
        (activeGuild.leader?.id === state.uid ||
          (myGuildData?.guild?.id === activeGuild.id && myGuildData.me?.isLeader))
    );
    const bannerSrc = activeGuild?.images.banner || activeGuild?.image || null;
    const pfpSrc = activeGuild?.images.pfp || null;

    const handleLeaderFilePick = (input: HTMLInputElement) => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
        onToast?.('Choose a PNG, JPG, WEBP, or GIF image.');
        return;
      }
      if (file.size > 6_000_000) {
        onToast?.('Image must be smaller than 6 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const raw = typeof reader.result === 'string' ? reader.result : '';
        if (!raw) return;
        if (file.type === 'image/gif' || raw.length <= 450_000) {
          setPostImageDataUrl(raw);
          setPostImageUrl('');
          return;
        }
        const img = new Image();
        img.onload = () => {
          const maxDim = 1280;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            setPostImageDataUrl(raw);
            setPostImageUrl('');
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setPostImageDataUrl(canvas.toDataURL('image/jpeg', 0.84));
          setPostImageUrl('');
        };
        img.onerror = () => {
          setPostImageDataUrl(raw);
          setPostImageUrl('');
        };
        img.src = raw;
      };
      reader.readAsDataURL(file);
    };

    const handlePublishLeaderNotice = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!activeGuild || postingNotice) return;
      const cleanTitle = postTitle.trim();
      const cleanCaption = postCaption.trim();
      if (!cleanTitle && !cleanCaption && !postImageDataUrl && !postImageUrl.trim()) {
        onToast?.('Add a notice headline, caption, or image attachment.');
        return;
      }
      setPostingNotice(true);
      try {
        const created = await createGuildBoardPost(apiBase, activeGuild.id, {
          title: cleanTitle || 'Guild Announcement',
          caption: cleanCaption,
          category: postCategory,
          ...(postImageDataUrl ? { imageDataUrl: postImageDataUrl } : {}),
          ...(postImageUrl.trim() ? { imageUrl: postImageUrl.trim() } : {}),
        });
        setLeaderPosts((prev) => [created, ...prev]);
        setPostTitle('');
        setPostCaption('');
        setPostImageDataUrl('');
        setPostImageUrl('');
        setPostFormOpen(false);
        onToast?.('Posted announcement to Guild Noticeboard.');
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : 'Unable to post guild notice.');
      } finally {
        setPostingNotice(false);
      }
    };

    const handleDeleteLeaderNotice = async (postId: string) => {
      if (!activeGuild || deletingPostIds.has(postId)) return;
      setDeletingPostIds((prev) => new Set(prev).add(postId));
      try {
        await deleteGuildBoardPost(apiBase, activeGuild.id, postId);
        setLeaderPosts((prev) => prev.filter((p) => p.id !== postId));
        onToast?.('Notice removed.');
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : 'Unable to remove notice.');
      } finally {
        setDeletingPostIds((prev) => {
          const next = new Set(prev);
          next.delete(postId);
          return next;
        });
      }
    };

    return (
      <div className="space-y-6 pb-8">
        {loadingDetail && !activeGuild ? (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedGuildId(null);
                  setSelectedShopItem(null);
                  onSelectGuildChange?.(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-bold text-[var(--ink)] cursor-pointer transition-colors"
              >
                <GoldIcon name="back" className="w-4 h-4 text-[var(--gold-ink)]" />
                All Guilds
              </button>
            </div>
            <div className="h-56 sm:h-64 rounded-3xl bg-[var(--card)] animate-pulse" />
            <div className="h-40 rounded-3xl bg-[var(--card)] animate-pulse" />
          </div>
        ) : detailError && !activeGuild ? (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-4">
            <button
              type="button"
              onClick={() => {
                setSelectedGuildId(null);
                setSelectedShopItem(null);
                onSelectGuildChange?.(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-bold text-[var(--ink)] cursor-pointer transition-colors"
            >
              <GoldIcon name="back" className="w-4 h-4 text-[var(--gold-ink)]" />
              All Guilds
            </button>
            <div className="py-12 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
              <p className="text-sm font-semibold text-[var(--bad)]">{detailError}</p>
              <button
                type="button"
                onClick={() => void openGuildDetail(selectedGuildId, detailTab)}
                className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        ) : activeGuild ? (
          <>
            {/* Full-Bleed Structured Guild Banner Header */}
            <section className="relative w-full overflow-hidden border-b border-white/[0.07]">
              <div className="relative h-52 sm:h-64 w-full overflow-hidden">
                <GuildBannerImg
                  src={bannerSrc}
                  fallbackSrc={activeGuild.image}
                  alt={`${activeGuild.name} banner`}
                  emoji={activeGuild.emoji}
                  className="w-full h-full object-cover"
                />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(10, 9, 8, 0.36) 0%, rgba(10, 9, 8, 0.16) 40%, var(--bg) 100%)',
                  }}
                />
                <div className="absolute top-3.5 sm:top-4 inset-x-0 z-10 max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGuildId(null);
                      setSelectedShopItem(null);
                      onSelectGuildChange?.(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/12 text-xs font-semibold text-white cursor-pointer transition-colors"
                  >
                    <GoldIcon name="back" className="w-3.5 h-3.5 text-[var(--gold1)]" />
                    All Guilds
                  </button>
                  <span className="text-[11px] font-semibold text-white/75 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
                    Guild Hall · Read-Only
                  </span>
                </div>
              </div>

              <div className="relative max-w-6xl mx-auto -mt-14 sm:-mt-16 px-4 sm:px-6 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="flex items-end gap-4 min-w-0">
                  <div
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-full p-[2px] shrink-0 shadow-[0_10px_26px_rgba(0,0,0,0.65)]"
                    style={{ background: 'var(--gold-grad)' }}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden bg-[#0e0d0b] text-[var(--gold1)] flex items-center justify-center">
                      <GuildAvatarImg
                        pfpUrl={pfpSrc}
                        bannerUrl={bannerSrc}
                        emoji={activeGuild.emoji}
                        name={activeGuild.name}
                        className="w-full h-full rounded-full object-cover"
                      />
                    </div>
                  </div>

                  <div className="min-w-0 space-y-1 pb-0.5">
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold1)] tabular-nums">
                      {displayRank > 0 ? `Rank #${displayRank}` : 'Guild Hall'}
                      {activeGuild.tier?.name ? ` · ${activeGuild.tier.name}` : ''}
                      {isMyGuild ? ' · Your Guild' : ''}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white truncate">
                      {activeGuild.emoji ? `${activeGuild.emoji} ` : ''}
                      {activeGuild.name}
                    </h1>
                    {activeGuild.leader?.name && (
                      <p className="text-xs text-white/80 truncate">
                        Led by {activeGuild.leader.name} (Lv {activeGuild.leader.level})
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 text-xs sm:text-sm text-white/90 tabular-nums">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-white/60">Power</div>
                    <div className="font-extrabold text-[var(--gold1)]">
                      {activeGuild.power.toLocaleString('en-US')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-white/60">Members</div>
                    <div className="font-extrabold">{activeGuild.memberCount}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-white/60">Treasury</div>
                    <div className="font-extrabold text-[var(--gold1)]">
                      {activeGuild.treasury.toLocaleString('en-US')}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
            {/* Lore, Oath, Perks & MOTD */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 sm:p-6 space-y-4">
                {activeGuild.description && (
                  <p className="text-sm text-[var(--ink)] leading-relaxed">
                    {activeGuild.description}
                  </p>
                )}

                {activeGuild.oath && (
                  <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                      Guild Oath
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--muted)] mt-1 italic">
                      “{activeGuild.oath}”
                    </p>
                  </div>
                )}

                {activeGuild.motd?.text && (
                  <div className="rounded-2xl bg-[var(--surface)] border border-[var(--gold2)]/30 px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                      Message of the Day
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--ink)] mt-1">
                      {activeGuild.motd.text}
                    </p>
                  </div>
                )}
              </div>

              <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 sm:p-6 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                      {activeGuild.tier?.name ?? 'Guild Hall'} Perks
                    </div>
                    {activeGuild.tier?.blurb && (
                      <p className="text-xs text-[var(--muted)] mt-1">{activeGuild.tier.blurb}</p>
                    )}
                  </div>

                  {activeGuild.perks && (
                    <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                      <div className="rounded-2xl bg-[var(--surface)] py-2.5 px-2">
                        <div className="text-[10px] text-[var(--muted)]">Spoils</div>
                        <div className="text-sm font-extrabold text-[var(--gold-ink)]">
                          +{activeGuild.perks.spoilsPct}%
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[var(--surface)] py-2.5 px-2">
                        <div className="text-[10px] text-[var(--muted)]">Duel Slots</div>
                        <div className="text-sm font-extrabold">{activeGuild.perks.duelSlots}</div>
                      </div>
                      <div className="rounded-2xl bg-[var(--surface)] py-2.5 px-2">
                        <div className="text-[10px] text-[var(--muted)]">Rest Bonus</div>
                        <div className="text-sm font-extrabold text-[var(--ok)]">
                          +{activeGuild.perks.restPct}%
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="text-xs text-[var(--muted)] pt-3 border-t border-[var(--border-soft)] tabular-nums">
                  {activeGuild.nextTier
                    ? `${activeGuild.nextTier.toGo.toLocaleString('en-US')} Solars to reach ${activeGuild.nextTier.name}`
                    : 'Highest hall tier unlocked.'}
                </div>
              </div>
            </section>

            {/* Detail Navigation Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Guild hall sections">
                {(
                  [
                    { id: 'members', label: `Members (${guildDetail?.members.length ?? activeGuild.memberCount})` },
                    { id: 'board', label: 'Noticeboard' },
                    { id: 'shop', label: 'Shop Preview' },
                    { id: 'chat', label: 'Guild Chat' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={detailTab === t.id}
                    onClick={() => {
                      setDetailTab(t.id);
                      onSelectGuildTabChange?.(t.id);
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      detailTab === t.id
                        ? 'gold-fill'
                        : 'bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)] border border-[var(--border-soft)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <span className="text-[11px] text-[var(--muted)]">
                Join, donate, buy gear, or turn in jobs via the WhatsApp bot.
              </span>
            </div>

            {/* Tab 1: Members */}
            {detailTab === 'members' && (
              <section aria-label="Guild members" className="space-y-3">
                {loadingDetail && !guildDetail ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="h-20 rounded-2xl bg-[var(--card)] animate-pulse" />
                    ))}
                  </div>
                ) : !guildDetail || guildDetail.members.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
                    No members listed for this guild.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {guildDetail.members.map((member, idx) => (
                      <div
                        key={member.id || `${member.name}_${idx}`}
                        className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] px-4 py-3.5 flex items-center gap-3.5"
                      >
                        <div
                          className="w-11 h-11 rounded-full overflow-hidden flex items-center justify-center font-extrabold text-sm text-[#0b0a09] shrink-0 border border-[var(--gold2)]/40"
                          style={{
                            background:
                              'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.65), var(--gold2) 55%, #17110A 140%)',
                          }}
                        >
                          <PlayerAvatarImg
                            src={member.avatarUrl}
                            name={member.name}
                            className="w-full h-full rounded-full object-cover"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold text-sm truncate">{member.name}</span>
                            <span className="text-[11px] text-[var(--gold-ink)] font-semibold shrink-0 tabular-nums">
                              Lv {member.level}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--muted)] truncate">
                            {member.role.emoji ? `${member.role.emoji} ` : ''}
                            {member.role.name}
                          </div>
                        </div>

                        <div className="text-right tabular-nums shrink-0 space-y-0.5">
                          <div className="text-xs sm:text-sm font-extrabold text-[var(--gold-ink)]">
                            {member.score.toLocaleString('en-US')} pts
                          </div>
                          <div className="text-[11px] text-[var(--muted)]">
                            {member.floors.toLocaleString('en-US')} fl · {member.donated.toLocaleString('en-US')} donated
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Tab 2: Noticeboard */}
            {detailTab === 'board' && (
              <section aria-label="Guild noticeboard" className="space-y-6">
                {/* Guild Leader Announcements & Media Attachments */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                        Leader Dispatches
                      </div>
                      <h3 className="text-base sm:text-lg font-extrabold text-white">
                        Guild Announcements &amp; Briefings
                      </h3>
                    </div>

                    {isGuildLeader && (
                      <button
                        type="button"
                        onClick={() => setPostFormOpen((v) => !v)}
                        className="btn-gold px-4 py-2 text-xs cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <GoldIcon name="sparkle" className="w-3.5 h-3.5" />
                        {postFormOpen ? 'Cancel' : 'Post Leader Notice'}
                      </button>
                    )}
                  </div>

                  {isGuildLeader && postFormOpen && (
                    <form
                      onSubmit={(e) => void handlePublishLeaderNotice(e)}
                      className="rounded-3xl bg-[#09090d]/90 backdrop-blur-md border border-[var(--gold2)]/35 p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {(['announcement', 'raid', 'event'] as const).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setPostCategory(cat)}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize cursor-pointer transition-colors ${
                              postCategory === cat
                                ? 'gold-fill'
                                : 'bg-white/[0.05] text-white/65 hover:text-white'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-3">
                        <input
                          type="text"
                          maxLength={90}
                          value={postTitle}
                          onChange={(e) => setPostTitle(e.target.value)}
                          placeholder="Announcement title (e.g. Gate Floor 80 Raid Tonight)"
                          aria-label="Notice title"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-black/70 border border-white/[0.1] focus:border-[var(--gold1)]/60 focus:outline-none text-sm text-white placeholder:text-white/35"
                        />
                        <textarea
                          rows={3}
                          maxLength={600}
                          value={postCaption}
                          onChange={(e) => setPostCaption(e.target.value)}
                          placeholder="Write briefing details, raid roles, schedule, or rules..."
                          aria-label="Notice caption"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-black/70 border border-white/[0.1] focus:border-[var(--gold1)]/60 focus:outline-none text-sm text-white placeholder:text-white/35 resize-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <label className="btn-outline-gold px-3.5 py-2 text-xs cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5">
                          <GoldIcon name="shield" className="w-3.5 h-3.5" />
                          Attach Image
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="sr-only"
                            onChange={(e) => handleLeaderFilePick(e.currentTarget)}
                          />
                        </label>
                        <input
                          type="url"
                          value={postImageUrl}
                          onChange={(e) => {
                            setPostImageUrl(e.target.value);
                            if (e.target.value.trim()) setPostImageDataUrl('');
                          }}
                          placeholder="Or paste https:// image URL..."
                          aria-label="Image URL attachment"
                          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-black/70 border border-white/[0.1] text-xs text-white placeholder:text-white/35 focus:outline-none"
                        />
                      </div>

                      {(postImageDataUrl || postImageUrl.trim()) && (
                        <div className="relative w-full max-w-sm rounded-2xl overflow-hidden border border-white/[0.12] bg-black">
                          <img
                            src={postImageDataUrl || postImageUrl.trim()}
                            alt="Notice preview"
                            referrerPolicy="no-referrer"
                            className="w-full max-h-56 object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setPostImageDataUrl('');
                              setPostImageUrl('');
                            }}
                            aria-label="Remove attached image"
                            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/80 text-white hover:text-[var(--bad)] flex items-center justify-center cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={postingNotice}
                          className="btn-gold px-5 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          {postingNotice ? 'Publishing...' : 'Publish to Noticeboard'}
                        </button>
                      </div>
                    </form>
                  )}

                  {loadingLeaderPosts && leaderPosts.length === 0 ? (
                    <div className="h-28 rounded-3xl bg-[var(--card)] animate-pulse" />
                  ) : leaderPosts.length === 0 ? (
                    <div className="rounded-3xl bg-[#09090d]/70 border border-white/[0.07] px-5 py-6 text-xs text-[var(--muted)]">
                      {isGuildLeader
                        ? 'No leader dispatches posted yet. Tap "Post Leader Notice" above to share announcements or raid artwork.'
                        : 'No leader announcements have been pinned to this guild board yet.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {leaderPosts.map((post) => (
                        <article
                          key={post.id}
                          className="rounded-3xl bg-[#09090d]/85 backdrop-blur-md border border-white/[0.09] overflow-hidden flex flex-col justify-between"
                        >
                          {post.imageUrl && (
                            <div className="w-full max-h-64 overflow-hidden bg-black border-b border-white/[0.07]">
                              <img
                                src={post.imageUrl}
                                alt={post.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                          <div className="p-5 space-y-2.5 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[var(--gold1)]">
                                {post.category} · {new Date(post.createdAt).toLocaleDateString()}
                              </span>
                              {(isGuildLeader || (state.signedIn && state.uid === post.authorUid)) && (
                                <button
                                  type="button"
                                  disabled={deletingPostIds.has(post.id)}
                                  onClick={() => void handleDeleteLeaderNotice(post.id)}
                                  className="text-[11px] font-semibold text-white/45 hover:text-[var(--bad)] cursor-pointer disabled:opacity-40"
                                >
                                  {deletingPostIds.has(post.id) ? 'Removing...' : 'Delete'}
                                </button>
                              )}
                            </div>
                            <h4 className="text-base sm:text-lg font-extrabold text-white leading-snug">
                              {post.title}
                            </h4>
                            {post.caption && (
                              <p className="text-xs sm:text-sm text-white/75 leading-relaxed whitespace-pre-wrap">
                                {post.caption}
                              </p>
                            )}
                          </div>
                          <div className="px-5 py-3 border-t border-white/[0.06] flex items-center gap-2 text-xs text-white/60">
                            <span className="w-5 h-5 rounded-full overflow-hidden bg-white/[0.08] shrink-0">
                              <PlayerAvatarImg
                                src={post.authorAvatar}
                                name={post.authorName}
                                className="w-full h-full object-cover"
                              />
                            </span>
                            <span className="truncate font-semibold text-white/80">
                              {post.authorName}
                            </span>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>

                {isMyGuild && myGuildData?.board?.activeJob && (
                  <div className="rounded-3xl bg-[var(--card)] border border-[var(--gold2)]/50 p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                          Your Active Guild Job
                        </div>
                        <h3 className="text-lg font-extrabold mt-0.5">
                          {myGuildData.board.activeJob.name}
                        </h3>
                      </div>
                      {myGuildData.board.activeJob.rewardLabel && (
                        <span className="text-xs font-bold text-[var(--gold-ink)] tabular-nums">
                          {myGuildData.board.activeJob.rewardLabel}
                        </span>
                      )}
                    </div>
                    {myGuildData.board.activeJob.summary && (
                      <p className="text-xs text-[var(--muted)]">
                        {myGuildData.board.activeJob.summary}
                      </p>
                    )}
                    {(myGuildData.board.activeJob.progressLabel ||
                      myGuildData.board.activeJob.goal != null) && (
                      <div className="space-y-1.5 tabular-nums">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[var(--muted)]">
                            {myGuildData.board.activeJob.progressLabel || 'Progress'}
                          </span>
                          {myGuildData.board.activeJob.goal != null && (
                            <span className="font-bold text-[var(--gold-ink)]">
                              {myGuildData.board.activeJob.progress ?? 0} /{' '}
                              {myGuildData.board.activeJob.goal}
                            </span>
                          )}
                        </div>
                        {myGuildData.board.activeJob.goal != null && (
                          <div className="h-2.5 theme-progress-track">
                            <div
                              className="theme-progress-fill"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    ((myGuildData.board.activeJob.progress ?? 0) /
                                      Math.max(1, myGuildData.board.activeJob.goal)) *
                                      100
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {loadingBoard && !guildBoard ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div key={idx} className="h-52 rounded-3xl bg-[var(--card)] animate-pulse" />
                    ))}
                  </div>
                ) : boardError && !guildBoard ? (
                  <div className="py-10 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
                    <p className="text-sm font-semibold text-[var(--bad)]">{boardError}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setBoardError(null);
                        setBoardRetryTick((t) => t + 1);
                      }}
                      className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : !guildBoard || guildBoard.slips.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
                    No jobs posted on this noticeboard right now.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)] tabular-nums">
                      <span>{guildBoard.slips.length} posted jobs today</span>
                      <span>Daily turn-in cap: {guildBoard.turninCap}</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {guildBoard.slips.map((slip) => (
                        <article
                          key={slip.id}
                          className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-3">
                            <div>
                              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)] tabular-nums">
                                {slip.rankLabel}
                                {slip.minLevel > 1 ? ` · Lv ${slip.minLevel}+` : ''}
                              </div>
                              <h3 className="text-lg font-extrabold mt-0.5">{slip.name}</h3>
                              {slip.summary && (
                                <p className="text-xs text-[var(--muted)] mt-1 leading-relaxed">
                                  {slip.summary}
                                </p>
                              )}
                            </div>

                            {slip.steps.length > 0 && (
                              <ol className="space-y-1.5 text-xs text-[var(--ink)]/90">
                                {slip.steps.map((step, sIdx) => (
                                  <li
                                    key={`${slip.id}_${step.index}_${sIdx}`}
                                    className="flex items-start gap-2 rounded-xl bg-[var(--surface)] px-3 py-2"
                                  >
                                    <span className="font-extrabold text-[var(--gold-ink)] tabular-nums shrink-0">
                                      {sIdx + 1}.
                                    </span>
                                    <span>{step.label}</span>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </div>

                          <div className="pt-3 border-t border-[var(--border-soft)] text-xs font-bold text-[var(--gold-ink)] tabular-nums">
                            {slip.rewardLabel}
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </section>
            )}

            {/* Tab 3: Shop Preview */}
            {detailTab === 'shop' && (
              <section aria-label="Guild shop preview" className="space-y-5">
                {loadingShop && !guildShop ? (
                  <div className="space-y-4">
                    <div className="h-44 rounded-3xl bg-[var(--card)] animate-pulse" />
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                      {Array.from({ length: 4 }).map((_, idx) => (
                        <div key={idx} className="h-60 rounded-3xl bg-[var(--card)] animate-pulse" />
                      ))}
                    </div>
                  </div>
                ) : shopError || !guildShop ? (
                  <div className="py-10 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
                    <p className="text-sm font-semibold text-[var(--bad)]">
                      {shopError || 'Unable to load this guild shop right now.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setShopError(null);
                        setShopRetryTick((t) => t + 1);
                      }}
                      className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Shop Header Banner */}
                    <div className="relative h-40 sm:h-52 rounded-3xl overflow-hidden bg-[#0a0908] border border-[var(--border-soft)]">
                      <GuildBannerImg
                        src={guildShop.shopBanner}
                        fallbackSrc={activeGuild.image}
                        alt={`${guildShop.guildName} shop banner`}
                        emoji={activeGuild.emoji}
                        className="w-full h-full object-cover"
                      />
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(10, 9, 8, 0.25) 0%, rgba(10, 9, 8, 0.9) 100%)',
                        }}
                      />
                      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                            Guild Armory Preview · {guildShop.items.length} items
                          </div>
                          <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5">
                            {guildShop.guildName} Quarters
                          </h2>
                        </div>
                        <span className="text-xs text-white/80">
                          Purchase via WhatsApp bot
                        </span>
                      </div>
                    </div>

                    {guildShop.items.length === 0 ? (
                      <p className="py-10 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
                        No guild-exclusive items available in this shop.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {guildShop.items.map((item) => {
                          const bonuses = formatStatEntries(item.statBonuses);
                          const levelMissing = state.signedIn && state.level < item.levelReq;
                          const solarsShort =
                            state.signedIn && item.buyPrice != null && state.solars < item.buyPrice
                              ? item.buyPrice - state.solars
                              : 0;
                          const eligibilityNote = levelMissing
                            ? `Requires Lv ${item.levelReq}`
                            : solarsShort > 0
                              ? `Need ${solarsShort.toLocaleString('en-US')} more Solars`
                              : null;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSelectedShopItem(item)}
                              className="text-left rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4 border border-[var(--border-soft)] hover:border-[var(--gold2)]/50 transition-all hover:-translate-y-0.5 cursor-pointer"
                              style={{
                                background: `radial-gradient(circle at 50% 0%, ${item.colors[0]}26 0%, var(--card) 68%)`,
                              }}
                            >
                              <div className="space-y-3 w-full">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-semibold capitalize text-[var(--muted)]">
                                    {item.rarity}
                                    {item.slot ? ` · ${item.slot}` : ''}
                                  </span>
                                  <span
                                    className={`font-bold tabular-nums ${
                                      levelMissing ? 'text-[var(--bad)]' : 'text-[var(--muted)]'
                                    }`}
                                  >
                                    Lv {item.levelReq}+
                                  </span>
                                </div>

                                <div className="py-1 flex items-center justify-center">
                                  <ShopItemArtwork item={item} className="w-24 h-24" />
                                </div>

                                <div>
                                  <h3 className="font-bold text-base leading-snug">{item.name}</h3>
                                  {item.description && (
                                    <p className="text-xs text-[var(--muted)] mt-1 line-clamp-2">
                                      {item.description}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="w-full space-y-2.5 pt-2 border-t border-[var(--border-soft)]">
                                {bonuses.length > 0 && (
                                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] tabular-nums">
                                    {bonuses.slice(0, 4).map(([statKey, val]) => (
                                      <span key={statKey} className="text-[var(--ink)]/85">
                                        <span className="uppercase text-[var(--muted)]">
                                          {statKey}{' '}
                                        </span>
                                        <strong className="text-[var(--gold-ink)]">
                                          {val > 0 ? `+${val}` : val}
                                        </strong>
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                                  <div className="min-w-0">
                                    <div className="font-extrabold text-[var(--gold-ink)] truncate">
                                      {item.priceLabel}
                                    </div>
                                    {eligibilityNote && (
                                      <div className="text-[10px] font-semibold text-[var(--bad)] truncate">
                                        {eligibilityNote}
                                      </div>
                                    )}
                                  </div>
                                  <span className="font-semibold text-[var(--muted)] shrink-0">
                                    Inspect →
                                  </span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            {/* Tab 4: Live Guild Hall Chat */}
            {detailTab === 'chat' && (
              <section aria-label="Guild hall chat">
                <GuildChatPanel
                  state={state}
                  guildId={activeGuild.id}
                  guildName={activeGuild.name}
                  playerStyles={playerStyles}
                  onRequireLogin={onRequireLogin}
                  onOpenPlayer={onOpenPlayer}
                  onToast={onToast}
                />
              </section>
            )}
            </div>
          </>
        ) : null}

        {/* Shop Item Preview Modal (Read-only) */}
        <dialog
          ref={shopDialogRef}
          className="gold-dialog"
          onClick={(e) => {
            if (e.target === shopDialogRef.current) setSelectedShopItem(null);
          }}
          onCancel={(e) => {
            e.preventDefault();
            setSelectedShopItem(null);
          }}
        >
          {selectedShopItem && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--gold-ink)] tabular-nums">
                    {selectedShopItem.rarity} · {selectedShopItem.type}
                    {selectedShopItem.slot ? ` · ${selectedShopItem.slot}` : ''} · Lv{' '}
                    {selectedShopItem.levelReq}+
                  </div>
                  <h3 className="text-xl font-extrabold mt-0.5">{selectedShopItem.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedShopItem(null)}
                  aria-label="Close item preview"
                  className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <GoldIcon name="close" className="w-4 h-4" />
                </button>
              </div>

              <div className="flex justify-center py-2">
                <ShopItemArtwork item={selectedShopItem} className="w-28 h-28" />
              </div>

              {selectedShopItem.description && (
                <p className="text-sm text-[#D6CEC0] leading-relaxed">
                  {selectedShopItem.description}
                </p>
              )}

              {formatStatEntries(selectedShopItem.statBonuses).length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 tabular-nums">
                  {formatStatEntries(selectedShopItem.statBonuses).map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-white/[0.04] py-2 px-2.5 text-center">
                      <div className="text-[10px] uppercase text-[var(--muted)]">{k}</div>
                      <div className="text-sm font-extrabold text-[var(--gold-ink)]">
                        {v > 0 ? `+${v}` : v}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-3 border-t border-white/[0.08] tabular-nums">
                <span>
                  Price:{' '}
                  <strong className="text-[var(--gold-ink)]">
                    {selectedShopItem.priceLabel}
                  </strong>
                </span>
                <span>Buy via WhatsApp bot</span>
              </div>
            </div>
          )}
        </dialog>
      </div>
    );
  }

  /* ─────────────────────── MAIN GUILDS HUB VIEW ─────────────────────────── */
  return (
    <div className="space-y-6 pb-8">
      {/* Structured Full-Bleed Guilds Hero */}
      <section
        aria-label="Guilds and Halls"
        className="relative w-full overflow-hidden min-h-[260px] sm:min-h-[325px] flex items-end pt-14 sm:pt-16 pb-7 sm:pb-9 border-b border-[var(--border-soft)]"
      >
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden select-none"
          aria-hidden="true"
        >
          <div
            className="absolute inset-y-0 right-0 w-[88%] sm:w-[58%] lg:w-[54%] overflow-hidden"
            style={{
              WebkitMaskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.42) 18%, rgba(0,0,0,0.95) 45%, #000 84%, transparent 100%)',
              maskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.42) 18%, rgba(0,0,0,0.95) 45%, #000 84%, transparent 100%)',
            }}
          >
            <img
              src="/assets/aistudio/902197737833372962_e00163a6.jpeg"
              alt=""
              loading="eager"
              decoding="async"
              className="w-full h-full object-cover object-[50%_38%] brightness-[0.94] contrast-[1.06]"
            />
          </div>
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, var(--bg) 0%, color-mix(in srgb, var(--bg) 90%, transparent) 32%, color-mix(in srgb, var(--bg) 38%, transparent) 58%, transparent 82%)',
            }}
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[var(--bg)] via-[var(--bg)]/60 sm:via-[var(--bg)]/20 to-black/45"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 56% 78% at 78% 42%, color-mix(in srgb, var(--gold2) 15%, transparent), transparent 72%)',
            }}
          />
        </div>

        <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <FadeUp immediate index={0} className="max-w-lg">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--gold1)] drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
              Halls, Perks &amp; Noticeboard
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.92)]">
              Guilds &amp; Halls
            </h1>
            <p className="text-xs sm:text-sm text-white/85 mt-1 tabular-nums drop-shadow-[0_1px_10px_rgba(0,0,0,0.85)]">
              {guilds.length > 0
                ? `${guilds.length} active guild halls in Astral Town`
                : 'Read-only guild standings, rosters, noticeboards, and armories'}
            </p>
          </FadeUp>

          {/* All Guilds / My Guild segmented switcher */}
          <FadeUp immediate index={1}>
            <div
              className="inline-flex p-1 rounded-xl bg-black/65 backdrop-blur-md border border-white/12 gap-1 shrink-0"
              role="tablist"
              aria-label="Guild views"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'all'}
                onClick={() => setMode('all')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'all'
                    ? 'gold-fill'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                All Guilds
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'mine'}
                onClick={() => {
                  setMode('mine');
                  if (state.signedIn) void loadMyGuild();
                }}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'mine'
                    ? 'gold-fill'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                My Guild
              </button>
            </div>
          </FadeUp>
        </div>
      </section>

      <FadeUp index={1} className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
      {/* Mode 1: All Guilds */}
      {mode === 'all' && (
        <>
          {loadingList && guilds.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="h-96 rounded-3xl bg-[var(--card)] animate-pulse" />
              ))}
            </div>
          ) : listError && guilds.length === 0 ? (
            <div className="py-12 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
              <p className="text-sm font-semibold text-[var(--bad)]">{listError}</p>
              <button
                type="button"
                onClick={() => void loadGuilds()}
                className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : guilds.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
              No guilds are currently listed.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {guilds.map((guild) => (
                <GuildCard key={guild.id} guild={guild} onSelect={openGuildDetail} />
              ))}
            </div>
          )}
        </>
      )}

      {/* Mode 2: My Guild */}
      {mode === 'mine' && (
        <div className="space-y-6">
          {!state.signedIn || myGuildNeedsAuth ? (
            <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-6 sm:p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--surface)] text-[var(--gold-ink)] flex items-center justify-center">
                <GoldIcon name="castle" className="w-7 h-7" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="text-xl font-extrabold">Sign in to view your guild</h2>
                <p className="text-xs sm:text-sm text-[var(--muted)]">
                  Link your hunter session to inspect your guild role, leadership status, active job progress, and noticeboard. Public guild browsing does not require login.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="btn-gold px-5 py-2.5 text-xs cursor-pointer"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => setMode('all')}
                  className="btn-outline-gold px-5 py-2.5 text-xs cursor-pointer"
                >
                  Browse All Guilds
                </button>
              </div>
            </div>
          ) : loadingMyGuild && !myGuildData ? (
            <div className="h-64 rounded-3xl bg-[var(--card)] animate-pulse" />
          ) : myGuildError && !myGuildData ? (
            <div className="py-12 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
              <p className="text-sm font-semibold text-[var(--bad)]">{myGuildError}</p>
              <button
                type="button"
                onClick={() => void loadMyGuild()}
                className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : myGuildData && myGuildData.guild === null ? (
            <div className="space-y-6">
              <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-xl font-extrabold">You haven’t joined a guild</h2>
                  <p className="text-xs sm:text-sm text-[var(--muted)]">
                    Explore any guild hall below to inspect its roster, perks, noticeboard, and armory. Joining a guild happens through the WhatsApp bot.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {availableGuildsForJoin.map((guild) => (
                  <GuildCard key={guild.id} guild={guild} onSelect={openGuildDetail} />
                ))}
              </div>
            </div>
          ) : myGuildData?.guild ? (
            (() => {
              const g = myGuildData.guild;
              const me = myGuildData.me;
              const board = myGuildData.board;
              const bannerSrc = g.images.banner || g.image;

              return (
                <div className="space-y-6">
                  {/* My Guild Engraved Hero */}
                  <div className="relative overflow-hidden border-b border-[var(--border-soft)]">
                    <div className="relative h-44 sm:h-56 w-full overflow-hidden">
                      <GuildBannerImg
                        src={bannerSrc}
                        fallbackSrc={g.image}
                        alt={g.name}
                        emoji={g.emoji}
                        className="w-full h-full object-cover"
                      />
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(10, 9, 8, 0.25) 0%, var(--bg) 100%)',
                        }}
                      />
                    </div>

                    <div className="relative -mt-12 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                      <div className="flex items-end gap-4 min-w-0">
                        <div
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-full p-[2px] shrink-0"
                          style={{ background: 'var(--gold-grad)' }}
                        >
                          <div className="w-full h-full rounded-full overflow-hidden bg-[#0e0d0b] text-[var(--gold1)] flex items-center justify-center">
                            <GuildAvatarImg
                              pfpUrl={g.images.pfp}
                              bannerUrl={bannerSrc}
                              emoji={g.emoji}
                              name={g.name}
                              className="w-full h-full rounded-full object-cover"
                            />
                          </div>
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold1)] tabular-nums">
                            Rank #{g.rank}
                            {g.tier?.name ? ` · ${g.tier.name}` : ''}
                            {me?.isLeader ? ' · Guild Leader' : ''}
                          </div>
                          <h2 className="text-2xl font-extrabold text-white truncate">
                            {g.emoji ? `${g.emoji} ` : ''}
                            {g.name}
                          </h2>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void openGuildDetail(g.id, 'members')}
                          className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                        >
                          Open Guild Hall
                        </button>
                        <button
                          type="button"
                          onClick={() => void openGuildDetail(g.id, 'shop')}
                          className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                        >
                          Guild Shop
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Player Guild Standing + Active Job */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 sm:p-6 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                            Your Standing
                          </div>
                          <h3 className="text-lg font-extrabold mt-0.5">
                            {me?.role?.emoji ? `${me.role.emoji} ` : ''}
                            {me?.role?.name ?? 'Member'}
                            {me?.isLeader ? ' (Leader)' : ''}
                          </h3>
                        </div>
                        {me?.toNextRole && (
                          <span className="text-xs text-[var(--muted)] tabular-nums text-right">
                            {me.toNextRole.label
                              ? me.toNextRole.label
                              : me.toNextRole.toGo != null && me.toNextRole.name
                                ? `${me.toNextRole.toGo.toLocaleString('en-US')} to ${me.toNextRole.name}`
                                : me.toNextRole.name || ''}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
                        <div className="rounded-2xl bg-[var(--surface)] py-3 px-2">
                          <div className="text-[10px] text-[var(--muted)]">Merit Score</div>
                          <div className="text-sm font-extrabold text-[var(--gold-ink)] mt-0.5">
                            {(me?.score ?? 0).toLocaleString('en-US')}
                          </div>
                        </div>
                        <div className="rounded-2xl bg-[var(--surface)] py-3 px-2">
                          <div className="text-[10px] text-[var(--muted)]">Floors</div>
                          <div className="text-sm font-extrabold mt-0.5">
                            {(me?.floors ?? 0).toLocaleString('en-US')}
                          </div>
                        </div>
                        <div className="rounded-2xl bg-[var(--surface)] py-3 px-2">
                          <div className="text-[10px] text-[var(--muted)]">Donated</div>
                          <div className="text-sm font-extrabold mt-0.5">
                            {(me?.donated ?? 0).toLocaleString('en-US')}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 sm:p-6 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                            Noticeboard Progress
                          </div>
                          <h3 className="text-lg font-extrabold mt-0.5">
                            {board?.activeJob ? board.activeJob.name : 'No active guild job'}
                          </h3>
                        </div>
                        {board && (
                          <span className="text-xs text-[var(--muted)] tabular-nums">
                            {board.turninsToday != null
                              ? `${board.turninsToday} / ${board.turninCap} turn-ins`
                              : `${board.turninCap} daily cap`}
                          </span>
                        )}
                      </div>

                      {board?.activeJob ? (
                        <div className="space-y-3">
                          {board.activeJob.summary && (
                            <p className="text-xs text-[var(--muted)]">{board.activeJob.summary}</p>
                          )}
                          {(board.activeJob.progressLabel || board.activeJob.goal != null) && (
                            <div className="space-y-1.5 tabular-nums">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-[var(--muted)]">
                                  {board.activeJob.progressLabel || 'Current Progress'}
                                </span>
                                {board.activeJob.goal != null && (
                                  <span className="font-bold text-[var(--gold-ink)]">
                                    {board.activeJob.progress ?? 0} / {board.activeJob.goal}
                                  </span>
                                )}
                              </div>
                              {board.activeJob.goal != null && (
                                <div className="h-2.5 theme-progress-track">
                                  <div
                                    className="theme-progress-fill"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.round(
                                          ((board.activeJob.progress ?? 0) /
                                            Math.max(1, board.activeJob.goal)) *
                                            100
                                        )
                                      )}%`,
                                    }}
                                  />
                                </div>
                              )}
                            </div>
                          )}
                          {board.activeJob.rewardLabel && (
                            <div className="text-xs font-bold text-[var(--gold-ink)] tabular-nums">
                              Reward: {board.activeJob.rewardLabel}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-xs text-[var(--muted)]">
                            Accept or turn in guild noticeboard jobs in the WhatsApp bot.
                          </p>
                          <button
                            type="button"
                            onClick={() => void openGuildDetail(g.id, 'board')}
                            className="btn-outline-gold px-4 py-2 text-xs cursor-pointer"
                          >
                            View Guild Noticeboard
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()
          ) : null}
        </div>
      )}
      </FadeUp>
    </div>
  );
}
