import React, { useEffect, useState } from 'react';
import type { PublicPlayerProfile } from '../data/botData';
import {
  getEffectivePlayerCosmetics,
  isPlayerInTopTen,
  resolvePlayerAccessTier,
  type PlayerCosmetics,
} from '../data/goldStylePack';
import {
  canBlockPlayer,
} from '../engine/gameRules';
import {
  blockPlayerInFirestore,
  lookupChatProfileByAstralUid,
  unblockPlayerInFirestore,
  type BlockedUserEntry,
} from '../services/chatService';
import { fetchBotPublicPlayer, type LookupAccountResult } from '../services/botApi';
import { FadeUp } from './FadeUp';
import { GoldProfileCard } from './GoldElements';
import { CharacterPortraitImg, GoldIcon, PlayerAvatarImg } from './Icons';

interface PlayerProfileViewProps {
  botApiUrl: string;
  playerUid: string | null;
  lookupFallback?: LookupAccountResult | null;
  playerStyles?: Record<string, PlayerCosmetics>;
  myFirebaseUid?: string | null;
  blockedUsers?: BlockedUserEntry[];
  onBack: () => void;
  onOpenCharacter?: (characterId: string) => void;
  onMessagePlayer?: (uid: string, name: string) => void;
  onToast?: (msg: string) => void;
}

const BOARD_LABELS: Record<string, string> = {
  wealth: 'Wealth',
  level: 'Level',
  fame: 'Fame',
  floor: 'Floor',
  wins: 'PvP Wins',
  season: 'Battle Pass',
};

export function PlayerProfileView({
  botApiUrl,
  playerUid,
  lookupFallback,
  playerStyles,
  myFirebaseUid,
  blockedUsers = [],
  onBack,
  onOpenCharacter,
  onMessagePlayer,
  onToast,
}: PlayerProfileViewProps) {
  const [profile, setProfile] = useState<PublicPlayerProfile | null>(null);
  const [loading, setLoading] = useState(Boolean(playerUid));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [chatMeta, setChatMeta] = useState<{
    firebaseUid: string;
    allowPrivateDms: boolean;
    isProtectedStaff: boolean;
  } | null>(null);
  const [blockingBusy, setBlockingBusy] = useState(false);

  useEffect(() => {
    if (!playerUid) {
      setProfile(null);
      setChatMeta(null);
      setLoading(false);
      setErrorMsg(null);
      return;
    }

    let active = true;
    setLoading(true);
    setErrorMsg(null);
    setChatMeta(null);
    fetchBotPublicPlayer(botApiUrl, playerUid)
      .then((res) => {
        if (!active) return;
        setProfile(res);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Couldn’t load player profile. Check your connection and try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    void lookupChatProfileByAstralUid(playerUid).then((meta) => {
      if (!active || !meta) return;
      setChatMeta({
        firebaseUid: meta.firebaseUid,
        allowPrivateDms: meta.allowPrivateDms,
        isProtectedStaff: meta.isProtectedStaff,
      });
    });

    return () => {
      active = false;
    };
  }, [botApiUrl, playerUid]);

  const titleCase = (s?: string) =>
    s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';

  const xpPct = profile
    ? profile.xpMaxed
      ? 100
      : Math.min(100, Math.round((profile.xpIntoLevel / Math.max(1, profile.xpForLevel)) * 100))
    : 0;

  const rankEntries = Object.entries(profile?.rankings ?? {}).filter(
    (entry): entry is [string, { position: number; of: number }] =>
      Boolean(entry[1] && typeof entry[1].position === 'number')
  );

  const profileTopTen = profile ? isPlayerInTopTen(profile.rankings) : false;
  const profileAccess = profile
    ? resolvePlayerAccessTier({
        role: profile.role,
        isMod: profile.isMod,
        isStaff: profile.isStaff,
        isAdmin: profile.isAdmin,
        isTopTen: profileTopTen,
        premiumActive: profile.premiumActive,
        level: profile.level,
        title: profile.title,
        handle: profile.handle,
        name: profile.name,
        rankings: profile.rankings,
        badges: profile.badges,
      })
    : null;
  const cosmetics = profile
    ? getEffectivePlayerCosmetics(
        profile.uid,
        profile.premiumActive,
        playerStyles,
        profileAccess?.isOwner
      )
    : null;

  const backBtn = (overBanner: boolean) => (
    <button
      type="button"
      onClick={onBack}
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition-colors ${
        overBanner
          ? 'bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white'
          : 'bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-[var(--ink)]'
      }`}
    >
      <GoldIcon name="back" className="w-4 h-4 text-[var(--gold-ink)]" />
      Back
    </button>
  );

  return (
    <div className="pb-8">
      {loading ? (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-4">
          <div>{backBtn(false)}</div>
          <div className="h-64 rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-20 rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] animate-pulse" />
            ))}
          </div>
        </div>
      ) : errorMsg ? (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-4">
          <div>{backBtn(false)}</div>
          <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-8 text-center space-y-3">
            <div className="text-base font-extrabold text-[var(--ink)]">Player unavailable</div>
            <p className="text-xs text-[var(--muted)]">{errorMsg}</p>
          </div>
        </div>
      ) : !profile && lookupFallback ? (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-4">
          <div>{backBtn(false)}</div>
          <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] overflow-hidden">
          <div
            className="h-32 sm:h-40"
            style={{
              background:
                'radial-gradient(circle at 80% 25%, rgba(229, 185, 74, 0.24), transparent 58%), linear-gradient(180deg, rgba(74, 53, 16, 0.72) 0%, var(--bg) 100%)',
            }}
          />
          <div className="px-6 pb-6 -mt-12 space-y-4">
            <div className="flex items-end gap-4">
              <div
                className="w-24 h-24 rounded-full p-1 shrink-0"
                style={{ background: 'var(--gold-grad)' }}
              >
                <div
                  className="w-full h-full rounded-full flex items-center justify-center font-extrabold text-2xl text-[#0b0a07] overflow-hidden"
                  style={{
                    background:
                      'var(--gold2)',
                  }}
                >
                  <PlayerAvatarImg src={lookupFallback.avatarUrl} name={lookupFallback.name} />
                </div>
              </div>
              <div className="pb-1 min-w-0">
                <h1 className="text-2xl font-extrabold truncate">{lookupFallback.name}</h1>
                <div className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                  {lookupFallback.username ? `@${lookupFallback.username} · ` : ''}
                  {lookupFallback.level != null ? `Lv ${lookupFallback.level}` : ''}
                  {lookupFallback.rank?.title ? ` · ${lookupFallback.rank.title}` : ''}
                </div>
              </div>
            </div>
            <p className="text-xs text-[var(--muted)]">
              Player found by name lookup. Detailed public stats show once they appear on an active leaderboard.
            </p>
          </div>
          </div>
        </div>
      ) : profile ? (
        <div className="space-y-5">
          <GoldProfileCard
            engraved
            name={profile.name}
            handle={profile.handle}
            level={profile.level}
            subtitle={[
              `Lv ${profile.level}`,
              profile.classId ? titleCase(profile.classId) : '',
              profile.raceId ? titleCase(profile.raceId) : '',
              profile.rankEpithet ?? '',
            ]
              .filter(Boolean)
              .join(' · ')}
            bio={profile.bio}
            title={profile.title}
            avatarUrl={profile.avatarUrl}
            bannerUrl={profile.bannerUrl}
            premiumActive={profile.premiumActive}
            role={profile.role}
            isMod={profile.isMod}
            isStaff={profile.isStaff}
            isAdmin={profile.isAdmin}
            isTopTen={profileTopTen}
            rankings={profile.rankings}
            cosmetics={cosmetics}
            hasSavedCosmetics={Boolean(playerStyles?.[profile.uid])}
            badges={profile.badges}
            topLeftSlot={backBtn(true)}
            topRightSlot={
              profile.isSelf ? (
                <span className="px-3 py-1 rounded-lg bg-black/60 backdrop-blur-sm border border-white/10 text-[length:var(--fs-2xs)] font-bold text-white">
                  You
                </span>
              ) : undefined
            }
            actions={
              !profile.isSelf && (onMessagePlayer || myFirebaseUid) ? (() => {
                const matchedBlock = blockedUsers.find(
                  (b) =>
                    (profile.uid && b.astralUid === profile.uid) ||
                    (chatMeta?.firebaseUid && b.uid === chatMeta.firebaseUid)
                );
                const blockEligibility = canBlockPlayer({
                  uid: chatMeta?.firebaseUid,
                  selfUid: myFirebaseUid,
                  name: profile.name,
                  role: profile.role,
                  isOwner: profileAccess?.isOwner,
                  isMod: profile.isMod || profileAccess?.isMod,
                  isStaff: profile.isStaff,
                  isAdmin: profile.isAdmin,
                  isProtectedStaff: chatMeta?.isProtectedStaff,
                });
                const dmsDisabled = chatMeta && !chatMeta.allowPrivateDms;

                const handleToggleBlock = async () => {
                  if (!myFirebaseUid) {
                    onToast?.('Connect Cloud Chat in Chats first to manage blocked players.');
                    return;
                  }
                  if (blockingBusy) return;
                  setBlockingBusy(true);
                  try {
                    if (matchedBlock) {
                      await unblockPlayerInFirestore(myFirebaseUid, matchedBlock.uid);
                      onToast?.(`Unblocked ${profile.name}.`);
                    } else {
                      await blockPlayerInFirestore(myFirebaseUid, {
                        firebaseUid: chatMeta?.firebaseUid,
                        astralUid: profile.uid,
                        displayName: profile.name,
                        role: profile.role,
                        isOwner: profileAccess?.isOwner,
                        isMod: profile.isMod || profileAccess?.isMod,
                        isStaff: profile.isStaff,
                        isAdmin: profile.isAdmin,
                        isProtectedStaff: chatMeta?.isProtectedStaff,
                      });
                      onToast?.(`Blocked ${profile.name}.`);
                    }
                  } catch (err) {
                    onToast?.(err instanceof Error ? err.message : 'Couldn’t update block status. Check your connection and try again.');
                  } finally {
                    setBlockingBusy(false);
                  }
                };

                return (
                  <div className="w-full rounded-2xl bg-white/[0.04] backdrop-blur-md border border-white/[0.1] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.14em] text-white/60">
                        Hunter Comms
                      </div>
                      <p className="text-xs text-white/75 mt-0.5">
                        {matchedBlock
                          ? 'You have blocked direct messages from this hunter.'
                          : dmsDisabled
                            ? 'This hunter has Private DMs turned off.'
                            : 'Open a direct thread without crowding their banner.'}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                      {onMessagePlayer && profile.uid && (
                        <button
                          type="button"
                          disabled={Boolean(matchedBlock || dmsDisabled)}
                          onClick={() => onMessagePlayer(profile.uid, profile.name)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--panel)]/90 hover:bg-[var(--panel2)] disabled:opacity-45 disabled:cursor-not-allowed backdrop-blur-md border border-[var(--gold2)]/45 hover:border-[var(--gold1)]/70 text-xs font-extrabold text-[var(--gold1)] shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-all cursor-pointer"
                        >
                          <GoldIcon name="chat" className="w-3.5 h-3.5" />
                          {dmsDisabled ? 'DMs Closed' : matchedBlock ? 'Blocked' : 'Direct Message'}
                        </button>
                      )}

                      {myFirebaseUid && blockEligibility.allowed && (chatMeta?.firebaseUid || matchedBlock) && (
                        <button
                          type="button"
                          disabled={blockingBusy}
                          onClick={() => void handleToggleBlock()}
                          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                            matchedBlock
                              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/25'
                              : 'bg-white/[0.04] border-white/15 text-white/75 hover:border-rose-400/45 hover:text-rose-300'
                          }`}
                        >
                          <GoldIcon name="shield" className="w-3.5 h-3.5" />
                          {blockingBusy ? 'Updating...' : matchedBlock ? 'Unblock' : 'Block'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })() : undefined
            }
            stats={[
              { label: profile.fameTitle || 'Fame', value: profile.fameDisplay || profile.fame.toLocaleString('en-US') },
              { label: 'PvP Record', value: `${profile.wins}W / ${profile.losses}L` },
              { label: 'Deepest Floor', value: `Floor ${profile.deepestFloor}` },
            ]}
          />

          <FadeUp index={1} className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
            {/* XP + Base Stats */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[var(--card)]/70 border border-[var(--border-soft)] p-4 space-y-3 tabular-nums">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--gold-ink)]">
                  {profile.xpMaxed ? `Level ${profile.level} (Max)` : `Level ${profile.level} XP`}
                </span>
                {!profile.xpMaxed && (
                  <span className="text-[var(--muted)]">
                    {profile.xpIntoLevel.toLocaleString('en-US')} /{' '}
                    {profile.xpForLevel.toLocaleString('en-US')}
                  </span>
                )}
              </div>
              <div className="h-2 rounded-full bg-[var(--surface)] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${xpPct}%`, background: 'var(--gold-grad)' }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-1">
                <span>
                  HP {profile.hp.toLocaleString('en-US')}/{profile.maxHp.toLocaleString('en-US')}
                </span>
                <span>
                  MP {profile.mp.toLocaleString('en-US')}/{profile.maxMp.toLocaleString('en-US')}
                </span>
                <span>Cleared {profile.conquered}</span>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-4 grid grid-cols-5 gap-2 text-center tabular-nums">
              {(
                [
                  ['STR', profile.stats.str],
                  ['AGI', profile.stats.agi],
                  ['INT', profile.stats.int],
                  ['DEF', profile.stats.def],
                  ['LCK', profile.stats.lck],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="rounded-xl bg-[var(--surface)] py-2">
                  <div className="text-[length:var(--fs-2xs)] font-bold text-[var(--muted)]">{k}</div>
                  <div className="text-base font-extrabold text-[var(--gold-ink)] mt-0.5">{v}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Equipped Character */}
          {profile.equippedCharacter && (
            <section aria-labelledby="public-char-heading" className="space-y-3">
              <h2
                id="public-char-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
              >
                Equipped Character
              </h2>
              <button
                type="button"
                onClick={() => onOpenCharacter?.(profile.equippedCharacter!.id)}
                className="w-full rounded-2xl bg-[var(--card)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] p-4 flex items-center justify-between gap-4 text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-16 h-20 rounded-xl overflow-hidden bg-black shrink-0">
                    <CharacterPortraitImg
                      src={profile.equippedCharacter.image ?? ''}
                      alt={profile.equippedCharacter.name}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-extrabold truncate">
                      {profile.equippedCharacter.name}
                    </div>
                    <div className="text-xs text-[var(--gold-ink)] capitalize mt-0.5">
                      {profile.equippedCharacter.rarity ?? 'Character'}
                    </div>
                    {profile.equippedCharacter.ability && (
                      <div className="text-xs text-[var(--muted)] mt-1 truncate">
                        {profile.equippedCharacter.ability}
                      </div>
                    )}
                  </div>
                </div>
                <GoldIcon name="chev" className="w-4 h-4 text-[var(--muted)] shrink-0" />
              </button>
            </section>
          )}

          {/* Board Rankings */}
          {rankEntries.length > 0 && (
            <section aria-labelledby="public-rankings-heading" className="space-y-3">
              <h2
                id="public-rankings-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
              >
                Board Rankings
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums">
                {rankEntries.map(([board, r]) => (
                  <div key={board} className="rounded-2xl bg-[var(--card)]/70 border border-[var(--border-soft)] p-3 text-center">
                    <div className="text-[length:var(--fs-2xs)] uppercase text-[var(--muted)]">
                      {BOARD_LABELS[board] ?? board}
                    </div>
                    <div className="text-base font-extrabold text-[var(--gold-ink)] mt-0.5">
                      #{r.position}
                    </div>
                    <div className="text-[length:var(--fs-2xs)] text-[var(--muted)]">of {r.of}</div>
                  </div>
                ))}
              </div>
            </section>
          )}
          </FadeUp>
        </div>
      ) : null}
    </div>
  );
}
