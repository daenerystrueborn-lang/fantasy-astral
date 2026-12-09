import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  resolvePlayerAccessTier,
  sanitizePlayerCosmetics,
  type PlayerCosmetics,
} from '../data/goldStylePack';
import {
  canBlockPlayer,
  type PlayerState,
} from '../engine/gameRules';
import {
  formatReplySnippet,
  isAllowedChatImageUrl,
  moderateChatText,
} from '../engine/emotes';
import {
  resolveFreshestDmCandidate,
  type DmIdentityCandidate,
} from '../engine/bootPreload';
import {
  lookupServerChatDirectory,
  upsertServerChatDirectory,
} from './botApi';
import { db, handleFirestoreError, OperationType } from './firebaseClient';

interface LiveSenderRecord {
  firebaseUid: string;
  displayName?: string;
  avatarUrl?: string;
  seenAtMs: number;
}

const liveAstralToFirebaseUid = new Map<string, LiveSenderRecord>();
let lastGlobalSenderScanMs = 0;

export function recordLiveChatSender(
  astralUid: string | undefined | null,
  firebaseUid: string | undefined | null,
  meta?: { displayName?: string; avatarUrl?: string; seenAtMs?: number }
): void {
  const safeAstral = astralUid ? sanitizeDocId(astralUid, 64) : '';
  const safeFb = firebaseUid ? sanitizeDocId(firebaseUid, 128) : '';
  if (!safeAstral || safeAstral === 'unknown' || !safeFb || safeFb === 'unknown') return;
  const seenAtMs = typeof meta?.seenAtMs === 'number' && Number.isFinite(meta.seenAtMs) ? meta.seenAtMs : Date.now();
  const prev = liveAstralToFirebaseUid.get(safeAstral);
  if (prev && prev.seenAtMs > seenAtMs) return;
  liveAstralToFirebaseUid.set(safeAstral, {
    firebaseUid: safeFb,
    displayName: meta?.displayName || prev?.displayName,
    avatarUrl: meta?.avatarUrl || prev?.avatarUrl,
    seenAtMs,
  });
}

async function refreshGlobalLiveSendersIfNeeded(targetAstralUid: string): Promise<void> {
  const now = Date.now();
  if (liveAstralToFirebaseUid.has(targetAstralUid) && now - lastGlobalSenderScanMs < 45_000) {
    return;
  }
  if (now - lastGlobalSenderScanMs < 10_000) return;
  lastGlobalSenderScanMs = now;
  try {
    const q = query(
      collection(db, 'chatRooms', 'global_realm', 'messages'),
      where('roomType', '==', 'global'),
      orderBy(documentId(), 'asc'),
      limitToLast(80)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (typeof d.senderAstralUid === 'string' && typeof d.senderUid === 'string') {
        recordLiveChatSender(d.senderAstralUid, d.senderUid, {
          displayName: typeof d.senderName === 'string' ? d.senderName : undefined,
          avatarUrl: typeof d.senderAvatar === 'string' ? d.senderAvatar : undefined,
          seenAtMs: toMillis(d.createdAt),
        });
      }
    });
  } catch {
    // ignore if global chat has not been initialized yet
  }
}

export interface FirestoreChatRoom {
  id: string;
  type: 'global' | 'guild' | 'dm';
  title: string;
  createdBy: string;
  guildId?: string;
  memberAUid?: string;
  memberBUid?: string;
  otherAvatar?: string;
  otherAstralUid?: string;
  otherAllowDms?: boolean;
  otherProtectedStaff?: boolean;
  updatedAtMs: number;
}

export interface FirestoreChatMessage {
  id: string;
  roomId: string;
  roomType: 'global' | 'guild' | 'dm';
  senderUid: string;
  senderAstralUid?: string;
  senderName: string;
  senderAvatar?: string;
  memberAUid?: string;
  memberBUid?: string;
  body: string;
  replyToId?: string;
  replyToSender?: string;
  replyToSnippet?: string;
  imageUrl?: string;
  moderationFlag?: 'clean' | 'sensitive';
  createdAtMs: number;
}

export interface ChatReactionSummary {
  emoji: string;
  count: number;
  reactedByMe: boolean;
}

export interface BlockedUserEntry {
  uid: string;
  astralUid?: string;
  displayName: string;
  createdAtMs: number;
}

export interface DmOpenResult {
  status: 'ready' | 'target_not_connected' | 'dms_disabled' | 'blocked';
  room?: FirestoreChatRoom;
  targetName?: string;
}

function sanitizeDocId(raw: string, maxLen = 128): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return cleaned || 'unknown';
}

function sanitizeSafeAvatar(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.length > 512) return undefined;
  return trimmed;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function isPlayerProtectedStaff(player: PlayerState): boolean {
  const tier = resolvePlayerAccessTier({
    role: player.role,
    isMod: player.isMod,
    isStaff: player.isStaff,
    isAdmin: player.isAdmin,
    premiumActive: player.premiumActive,
    handle: player.settings.handle,
    name: player.settings.name,
  });
  return Boolean(tier.isOwner || tier.isMod);
}

export async function syncFirebasePlayerBootstrap(
  user: User,
  player: PlayerState
): Promise<void> {
  if (!user?.uid) return;
  const firebaseUid = sanitizeDocId(user.uid);
  const displayName = (
    player.settings.name ||
    user.displayName ||
    'Astral Hunter'
  )
    .trim()
    .slice(0, 64);
  const astralUid = player.signedIn && player.uid ? sanitizeDocId(player.uid, 64) : undefined;
  const photoUrl = sanitizeSafeAvatar(player.pfpUrl || user.photoURL);
  const allowPrivateDms = player.settings.allowPrivateDms !== false;
  const isProtectedStaff =
    isPlayerProtectedStaff(player) ||
    (!user.isAnonymous &&
      user.email?.toLowerCase() === 'daenerystrueborn@gmail.com');

  const userPath = `users/${firebaseUid}`;
  const userRef = doc(db, 'users', firebaseUid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: firebaseUid,
        displayName,
        ...(astralUid ? { astralUid } : {}),
        ...(photoUrl ? { photoUrl } : {}),
        allowPrivateDms,
        isProtectedStaff,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        ...(astralUid ? { astralUid } : {}),
        ...(photoUrl ? { photoUrl } : {}),
        allowPrivateDms,
        isProtectedStaff,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const privPath = `users/${firebaseUid}/private/info`;
  const privRef = doc(db, 'users', firebaseUid, 'private', 'info');
  const email = user.email ? user.email.trim().slice(0, 254) : undefined;
  try {
    const privSnap = await getDoc(privRef);
    if (!privSnap.exists()) {
      await setDoc(privRef, {
        uid: firebaseUid,
        ...(email ? { email } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privRef, {
        ...(email ? { email } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, privPath);
  }

  if (astralUid) {
    recordLiveChatSender(astralUid, firebaseUid, {
      displayName,
      avatarUrl: photoUrl,
      seenAtMs: Date.now(),
    });
    void upsertServerChatDirectory(player.settings.botApiUrl, {
      firebaseUid,
      displayName,
      ...(photoUrl ? { avatarUrl: photoUrl } : {}),
      allowPrivateDms,
    });
    const dirPath = `chatProfiles/${astralUid}`;
    const dirRef = doc(db, 'chatProfiles', astralUid);
    try {
      const dirSnap = await getDoc(dirRef);
      if (!dirSnap.exists()) {
        await setDoc(dirRef, {
          astralUid,
          firebaseUid,
          displayName,
          ...(photoUrl ? { avatarUrl: photoUrl } : {}),
          allowPrivateDms,
          isProtectedStaff,
          updatedAt: serverTimestamp(),
        });
      } else if (dirSnap.data()?.firebaseUid === firebaseUid) {
        await updateDoc(dirRef, {
          displayName,
          ...(photoUrl ? { avatarUrl: photoUrl } : {}),
          allowPrivateDms,
          isProtectedStaff,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, dirPath);
    }
  }
}

export async function updateDmPrivacyInFirestore(
  user: User,
  astralUid: string | undefined,
  allowPrivateDms: boolean
): Promise<void> {
  const firebaseUid = sanitizeDocId(user.uid);
  try {
    await updateDoc(doc(db, 'users', firebaseUid), {
      allowPrivateDms,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUid}`);
  }
  if (astralUid) {
    const safeAstral = sanitizeDocId(astralUid, 64);
    try {
      await updateDoc(doc(db, 'chatProfiles', safeAstral), {
        allowPrivateDms,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore if directory profile not created yet
    }
  }
}

export async function syncStyleToFirestore(
  firebaseUid: string,
  style: PlayerCosmetics
): Promise<void> {
  const uid = sanitizeDocId(firebaseUid);
  const clean = sanitizePlayerCosmetics(style);
  const stylePath = `playerStyles/${uid}`;
  const styleRef = doc(db, 'playerStyles', uid);
  const tagSummary = clean.tagIds.join(',').slice(0, 128);
  try {
    const existing = await getDoc(styleRef);
    const payload = {
      profileThemeId: clean.profileThemeId,
      nameStyleId: sanitizeDocId(clean.nameStyleId, 64),
      containerShapeId: sanitizeDocId(clean.containerShapeId, 64),
      avatarDeco: clean.avatarDeco,
      statusBubble: clean.statusBubble.slice(0, 60),
      tagSummary,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(styleRef, { uid, ...payload });
    } else {
      await updateDoc(styleRef, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, stylePath);
  }
}

export async function deleteStyleFromFirestore(firebaseUid: string): Promise<void> {
  const uid = sanitizeDocId(firebaseUid);
  const stylePath = `playerStyles/${uid}`;
  try {
    const ref = doc(db, 'playerStyles', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, stylePath);
  }
}

export async function loadStyleFromFirestore(
  firebaseUid: string
): Promise<PlayerCosmetics | null> {
  const uid = sanitizeDocId(firebaseUid);
  const stylePath = `playerStyles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'playerStyles', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const tagIds =
      typeof data.tagSummary === 'string' && data.tagSummary.trim()
        ? data.tagSummary.split(',').map((s: string) => s.trim()).filter(Boolean)
        : undefined;
    return sanitizePlayerCosmetics({
      profileThemeId: data.profileThemeId,
      nameStyleId: data.nameStyleId,
      containerShapeId: data.containerShapeId,
      avatarDeco: data.avatarDeco,
      statusBubble: typeof data.statusBubble === 'string' ? data.statusBubble : '',
      tagIds,
      updatedAt: toMillis(data.updatedAt),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, stylePath);
  }
}

export async function ensureGlobalChatRoom(firebaseUid: string): Promise<FirestoreChatRoom> {
  const uid = sanitizeDocId(firebaseUid);
  const roomId = 'global_realm';
  const roomRef = doc(db, 'chatRooms', roomId);
  const memberRef = doc(db, 'chatRooms', roomId, 'members', uid);

  let roomSnap;
  try {
    roomSnap = await getDoc(roomRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `chatRooms/${roomId}`);
  }

  try {
    if (!roomSnap.exists()) {
      const batch = writeBatch(db);
      batch.set(roomRef, {
        id: roomId,
        type: 'global',
        title: 'Astral Realm Global',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(memberRef, {
        uid,
        role: 'owner',
        joinedAt: serverTimestamp(),
      });
      await batch.commit();
      return {
        id: roomId,
        type: 'global',
        title: 'Astral Realm Global',
        createdBy: uid,
        updatedAtMs: Date.now(),
      };
    }

    const memberSnap = await getDoc(memberRef);
    if (!memberSnap.exists()) {
      await setDoc(memberRef, {
        uid,
        role: 'member',
        joinedAt: serverTimestamp(),
      });
    }

    const d = roomSnap.data();
    return {
      id: roomId,
      type: 'global',
      title: String(d.title || 'Astral Realm Global'),
      createdBy: String(d.createdBy || uid),
      updatedAtMs: toMillis(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chatRooms/${roomId}`);
  }
}

export async function lookupChatProfileByAstralUid(
  astralUid: string
): Promise<{
  astralUid: string;
  firebaseUid: string;
  displayName: string;
  avatarUrl?: string;
  allowPrivateDms: boolean;
  isProtectedStaff: boolean;
} | null> {
  const safeAstralUid = sanitizeDocId(astralUid, 64);
  try {
    const dirSnap = await getDoc(doc(db, 'chatProfiles', safeAstralUid));
    if (!dirSnap.exists()) return null;
    const d = dirSnap.data();
    const firebaseUid = sanitizeDocId(String(d.firebaseUid || ''));
    if (!firebaseUid || firebaseUid === 'unknown') return null;
    return {
      astralUid: safeAstralUid,
      firebaseUid,
      displayName: String(d.displayName || safeAstralUid).slice(0, 64),
      avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : undefined,
      allowPrivateDms: d.allowPrivateDms !== false,
      isProtectedStaff: Boolean(d.isProtectedStaff),
    };
  } catch {
    return null;
  }
}

export async function openOrCreateDmRoom(
  myFirebaseUid: string,
  targetAstralUid: string,
  fallbackName: string,
  options?: { preferredFirebaseUid?: string }
): Promise<DmOpenResult> {
  const safeTargetId = sanitizeDocId(targetAstralUid, 128);
  const safeTargetAstralUid = sanitizeDocId(targetAstralUid, 64);
  const dirPath = `chatProfiles/${safeTargetAstralUid}`;
  let resolvedName = fallbackName.trim().slice(0, 64) || safeTargetAstralUid;
  let resolvedAstralUid = safeTargetAstralUid;

  const candidates: DmIdentityCandidate[] = [];
  if (options?.preferredFirebaseUid) {
    const cleanPref = sanitizeDocId(options.preferredFirebaseUid, 128);
    if (cleanPref && cleanPref !== 'unknown') {
      candidates.push({
        source: 'preferred',
        firebaseUid: cleanPref,
        updatedAtMs: Date.now(),
      });
    }
  }

  const [serverEntry, dirSnap] = await Promise.all([
    lookupServerChatDirectory(safeTargetAstralUid).catch(() => null),
    getDoc(doc(db, 'chatProfiles', safeTargetAstralUid)).catch((err) => {
      handleFirestoreError(err, OperationType.GET, dirPath);
    }),
    refreshGlobalLiveSendersIfNeeded(safeTargetAstralUid),
  ]);

  if (serverEntry) {
    candidates.push({
      source: 'server_verified',
      firebaseUid: sanitizeDocId(serverEntry.firebaseUid, 128),
      updatedAtMs: serverEntry.updatedAt,
      displayName: serverEntry.displayName,
      avatarUrl: serverEntry.avatarUrl,
      allowPrivateDms: serverEntry.allowPrivateDms,
    });
  }

  const liveGlobal = liveAstralToFirebaseUid.get(safeTargetAstralUid);
  if (liveGlobal) {
    candidates.push({
      source: 'global_live',
      firebaseUid: liveGlobal.firebaseUid,
      updatedAtMs: liveGlobal.seenAtMs,
      displayName: liveGlobal.displayName,
      avatarUrl: liveGlobal.avatarUrl,
    });
  }

  if (dirSnap && dirSnap.exists()) {
    const dirData = dirSnap.data();
    const fbUid = sanitizeDocId(String(dirData.firebaseUid || ''), 128);
    if (fbUid && fbUid !== 'unknown') {
      candidates.push({
        source: 'firestore_profile',
        firebaseUid: fbUid,
        updatedAtMs: toMillis(dirData.updatedAt),
        displayName: typeof dirData.displayName === 'string' ? dirData.displayName : undefined,
        avatarUrl: typeof dirData.avatarUrl === 'string' ? dirData.avatarUrl : undefined,
        allowPrivateDms: dirData.allowPrivateDms !== false,
        isProtectedStaff: Boolean(dirData.isProtectedStaff),
      });
    }
  }

  // Fallback when targetAstralUid is already a direct Firebase UID (e.g. notification deep link)
  if (candidates.length === 0 && safeTargetId && safeTargetId !== 'unknown') {
    try {
      const directUserSnap = await getDoc(doc(db, 'users', safeTargetId));
      if (directUserSnap.exists()) {
        const ud = directUserSnap.data();
        if (typeof ud.astralUid === 'string' && ud.astralUid.trim()) {
          resolvedAstralUid = sanitizeDocId(ud.astralUid, 64);
        }
        candidates.push({
          source: 'direct_user',
          firebaseUid: safeTargetId,
          updatedAtMs: toMillis(ud.updatedAt),
          displayName: typeof ud.displayName === 'string' ? ud.displayName : undefined,
          avatarUrl: typeof ud.photoUrl === 'string' ? ud.photoUrl : undefined,
          allowPrivateDms: ud.allowPrivateDms !== false,
          isProtectedStaff: Boolean(ud.isProtectedStaff),
        });
      }
    } catch {
      // treat as not connected
    }
  }

  const resolved = resolveFreshestDmCandidate(candidates);
  if (!resolved) {
    return { status: 'target_not_connected', targetName: resolvedName };
  }

  const targetFirebaseUid = resolved.firebaseUid;
  if (resolved.displayName) {
    resolvedName = resolved.displayName.slice(0, 64);
  }
  let targetAvatar = resolved.avatarUrl;
  let targetAllowsDms = resolved.allowPrivateDms;
  let targetProtectedStaff = resolved.isProtectedStaff;

  const cleanMyUid = sanitizeDocId(myFirebaseUid);
  if (cleanMyUid === targetFirebaseUid) {
    return { status: 'target_not_connected', targetName: resolvedName };
  }

  // Check authoritative user doc DM privacy + block pair
  try {
    const targetUserSnap = await getDoc(doc(db, 'users', targetFirebaseUid));
    if (targetUserSnap.exists()) {
      const ud = targetUserSnap.data();
      if (ud.allowPrivateDms === false) targetAllowsDms = false;
      if (ud.isProtectedStaff === true) targetProtectedStaff = true;
    }
    const [iBlockedSnap, theyBlockedSnap] = await Promise.all([
      getDoc(doc(db, 'users', cleanMyUid, 'blocked', targetFirebaseUid)),
      getDoc(doc(db, 'users', targetFirebaseUid, 'blocked', cleanMyUid)),
    ]);
    if (iBlockedSnap.exists() || theyBlockedSnap.exists()) {
      return { status: 'blocked', targetName: resolvedName };
    }
  } catch {
    // Firestore rules will double-check writes
  }

  const [memberAUid, memberBUid] = [cleanMyUid, targetFirebaseUid].sort();
  const roomId = sanitizeDocId(`dm_${memberAUid}_${memberBUid}`, 128);
  const roomRef = doc(db, 'chatRooms', roomId);

  let existingRoom;
  try {
    existingRoom = await getDoc(roomRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `chatRooms/${roomId}`);
  }

  try {
    if (existingRoom.exists()) {
      const myMemberRef = doc(db, 'chatRooms', roomId, 'members', cleanMyUid);
      const myMemberSnap = await getDoc(myMemberRef);
      if (!myMemberSnap.exists()) {
        await setDoc(myMemberRef, {
          uid: cleanMyUid,
          role: 'member',
          joinedAt: serverTimestamp(),
        });
      }
      const d = existingRoom.data();
      return {
        status: 'ready',
        targetName: resolvedName,
        room: {
          id: roomId,
          type: 'dm',
          title: resolvedName,
          createdBy: String(d.createdBy || cleanMyUid),
          memberAUid,
          memberBUid,
          otherAvatar: targetAvatar,
          otherAstralUid: resolvedAstralUid,
          otherAllowDms: targetAllowsDms,
          otherProtectedStaff: targetProtectedStaff,
          updatedAtMs: toMillis(d.updatedAt),
        },
      };
    }

    if (!targetAllowsDms) {
      return { status: 'dms_disabled', targetName: resolvedName };
    }

    const batch = writeBatch(db);
    batch.set(roomRef, {
      id: roomId,
      type: 'dm',
      title: resolvedName,
      createdBy: cleanMyUid,
      memberAUid,
      memberBUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'chatRooms', roomId, 'members', memberAUid), {
      uid: memberAUid,
      role: memberAUid === cleanMyUid ? 'owner' : 'member',
      joinedAt: serverTimestamp(),
    });
    if (memberBUid !== memberAUid) {
      batch.set(doc(db, 'chatRooms', roomId, 'members', memberBUid), {
        uid: memberBUid,
        role: memberBUid === cleanMyUid ? 'owner' : 'member',
        joinedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return {
      status: 'ready',
      targetName: resolvedName,
      room: {
        id: roomId,
        type: 'dm',
        title: resolvedName,
        createdBy: cleanMyUid,
        memberAUid,
        memberBUid,
        otherAvatar: targetAvatar,
        otherAstralUid: resolvedAstralUid,
        otherAllowDms: targetAllowsDms,
        otherProtectedStaff: targetProtectedStaff,
        updatedAtMs: Date.now(),
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('permission') && !targetAllowsDms) {
      return { status: 'dms_disabled', targetName: resolvedName };
    }
    handleFirestoreError(err, OperationType.WRITE, `chatRooms/${roomId}`);
  }
}

interface CachedPartnerMeta {
  name: string;
  avatar?: string;
  astralUid?: string;
  allowPrivateDms?: boolean;
  isProtectedStaff?: boolean;
}

const dmPartnerMetaCache = new Map<string, CachedPartnerMeta>();
const dmPartnerLookupInFlight = new Set<string>();

export function subscribeMyDmRooms(
  firebaseUid: string,
  onUpdate: (rooms: FirestoreChatRoom[]) => void,
  onError: (err: Error) => void
): () => void {
  const uid = sanitizeDocId(firebaseUid);
  const mapA = new Map<string, FirestoreChatRoom>();
  const mapB = new Map<string, FirestoreChatRoom>();
  let active = true;

  const resolvePartnerMeta = (rawRoom: {
    createdBy: string;
    memberAUid: string;
    memberBUid: string;
    rawTitle: string;
  }): CachedPartnerMeta => {
    const otherUid =
      rawRoom.memberAUid === uid ? rawRoom.memberBUid : rawRoom.memberAUid;
    const cached = otherUid ? dmPartnerMetaCache.get(otherUid) : undefined;
    if (cached) return cached;

    if (otherUid && !dmPartnerLookupInFlight.has(otherUid)) {
      dmPartnerLookupInFlight.add(otherUid);
      void getDoc(doc(db, 'users', otherUid))
        .then((userSnap) => {
          if (userSnap.exists()) {
            const d = userSnap.data();
            const dn = typeof d?.displayName === 'string' && d.displayName.trim() ? d.displayName.trim().slice(0, 64) : 'Hunter';
            const astral = typeof d?.astralUid === 'string' ? d.astralUid : undefined;
            const photo = typeof d?.photoUrl === 'string' ? d.photoUrl : undefined;
            dmPartnerMetaCache.set(otherUid, {
              name: dn,
              avatar: photo,
              astralUid: astral,
              allowPrivateDms: d?.allowPrivateDms !== false,
              isProtectedStaff: Boolean(d?.isProtectedStaff),
            });
            if (astral) {
              recordLiveChatSender(astral, otherUid, {
                displayName: dn,
                avatarUrl: photo,
                seenAtMs: toMillis(d?.updatedAt),
              });
            }
            if (active) emit();
          }
        })
        .catch(() => {})
        .finally(() => {
          dmPartnerLookupInFlight.delete(otherUid);
        });
    }

    if (rawRoom.createdBy === uid && rawRoom.rawTitle) {
      return { name: rawRoom.rawTitle };
    }
    return { name: 'Direct Message' };
  };

  const emit = () => {
    if (!active) return;
    const merged = new Map<string, FirestoreChatRoom>([...mapA, ...mapB]);
    const list = Array.from(merged.values())
      .map((r) => {
        const meta = resolvePartnerMeta({
          createdBy: r.createdBy,
          memberAUid: r.memberAUid || '',
          memberBUid: r.memberBUid || '',
          rawTitle: r.title,
        });
        return {
          ...r,
          title: meta.name,
          otherAvatar: meta.avatar,
          otherAstralUid: meta.astralUid,
          otherAllowDms: meta.allowPrivateDms,
          otherProtectedStaff: meta.isProtectedStaff,
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    onUpdate(list);
  };

  const qA = query(collection(db, 'chatRooms'), where('memberAUid', '==', uid));
  const qB = query(collection(db, 'chatRooms'), where('memberBUid', '==', uid));

  const unsubA = onSnapshot(
    qA,
    (snap) => {
      mapA.clear();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.type !== 'dm') return;
        mapA.set(docSnap.id, {
          id: docSnap.id,
          type: 'dm',
          title: String(d.title || ''),
          createdBy: String(d.createdBy || ''),
          memberAUid: String(d.memberAUid || ''),
          memberBUid: String(d.memberBUid || ''),
          updatedAtMs: toMillis(d.updatedAt),
        });
      });
      emit();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'chatRooms');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error('Failed loading DMs'));
      }
    }
  );

  const unsubB = onSnapshot(
    qB,
    (snap) => {
      mapB.clear();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.type !== 'dm') return;
        mapB.set(docSnap.id, {
          id: docSnap.id,
          type: 'dm',
          title: String(d.title || ''),
          createdBy: String(d.createdBy || ''),
          memberAUid: String(d.memberAUid || ''),
          memberBUid: String(d.memberBUid || ''),
          updatedAtMs: toMillis(d.updatedAt),
        });
      });
      emit();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'chatRooms');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error('Failed loading DMs'));
      }
    }
  );

  return () => {
    active = false;
    unsubA();
    unsubB();
  };
}

export function subscribeRoomMessages(
  room: FirestoreChatRoom,
  currentFirebaseUid: string,
  onMessages: (msgs: FirestoreChatMessage[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `chatRooms/${room.id}/messages`;
  const msgCol = collection(db, 'chatRooms', room.id, 'messages');
  const safeMyUid = sanitizeDocId(currentFirebaseUid);
  const q =
    room.type === 'global'
      ? query(msgCol, where('roomType', '==', 'global'), orderBy(documentId(), 'asc'), limitToLast(120))
      : room.type === 'dm'
        ? query(
            msgCol,
            where(
              room.memberAUid === safeMyUid ? 'memberAUid' : 'memberBUid',
              '==',
              safeMyUid
            ),
            orderBy(documentId(), 'asc'),
            limitToLast(120)
          )
        : query(msgCol, where('senderUid', '==', safeMyUid), orderBy(documentId(), 'asc'), limitToLast(120));

  return onSnapshot(
    q,
    (snap) => {
      const list: FirestoreChatMessage[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const senderUid = String(d.senderUid || '');
        const senderAstralUid = typeof d.senderAstralUid === 'string' ? d.senderAstralUid : undefined;
        const senderName = String(d.senderName || 'Hunter');
        const senderAvatar = typeof d.senderAvatar === 'string' ? d.senderAvatar : undefined;
        const createdAtMs = toMillis(d.createdAt);
        if (senderAstralUid && senderUid) {
          recordLiveChatSender(senderAstralUid, senderUid, {
            displayName: senderName,
            avatarUrl: senderAvatar,
            seenAtMs: createdAtMs,
          });
        }
        list.push({
          id: docSnap.id,
          roomId: String(d.roomId || room.id),
          roomType: (d.roomType as FirestoreChatMessage['roomType']) || room.type,
          senderUid,
          senderAstralUid,
          senderName,
          senderAvatar,
          memberAUid: typeof d.memberAUid === 'string' ? d.memberAUid : undefined,
          memberBUid: typeof d.memberBUid === 'string' ? d.memberBUid : undefined,
          body: String(d.body || ''),
          replyToId: typeof d.replyToId === 'string' ? d.replyToId : undefined,
          replyToSender: typeof d.replyToSender === 'string' ? d.replyToSender : undefined,
          replyToSnippet: typeof d.replyToSnippet === 'string' ? d.replyToSnippet : undefined,
          imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : undefined,
          moderationFlag: d.moderationFlag === 'sensitive' ? 'sensitive' : 'clean',
          createdAtMs,
        });
      });
      list.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onMessages(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error('Unable to listen to chat'));
      }
    }
  );
}

export interface SendMessageOptions {
  replyToId?: string;
  replyToSender?: string;
  replyToSnippet?: string;
  imageUrl?: string;
}

export async function sendFirestoreChatMessage(
  room: FirestoreChatRoom,
  firebaseUser: User,
  astralPlayer: PlayerState,
  rawBody: string,
  options?: SendMessageOptions
): Promise<void> {
  const trimmed = rawBody.trim();
  const safeImageUrl = options?.imageUrl && isAllowedChatImageUrl(options.imageUrl)
    ? options.imageUrl.trim().slice(0, 512)
    : undefined;

  if (!trimmed && !safeImageUrl) {
    throw new Error('Write a message or attach an image first.');
  }
  if (trimmed.length > 500) {
    throw new Error('Message must be 500 characters or fewer.');
  }

  const modResult = moderateChatText(
    trimmed,
    astralPlayer.settings.moderationFilter ?? 'standard'
  );
  if (!modResult.allowed) {
    throw new Error(modResult.blockedReason || 'Message blocked by chat moderation.');
  }

  const body = modResult.cleaned;
  const moderationFlag: 'clean' | 'sensitive' = modResult.flagged ? 'sensitive' : 'clean';
  const senderUid = sanitizeDocId(firebaseUser.uid);
  const messageId = sanitizeDocId(
    `msg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    128
  );
  const senderAstralUid = astralPlayer.uid ? sanitizeDocId(astralPlayer.uid, 64) : undefined;
  const senderName = (
    astralPlayer.settings.name ||
    firebaseUser.displayName ||
    'Astral Hunter'
  )
    .trim()
    .slice(0, 64);
  const senderAvatar = sanitizeSafeAvatar(astralPlayer.pfpUrl || firebaseUser.photoURL);
  const msgPath = `chatRooms/${room.id}/messages/${messageId}`;

  const replyToId = options?.replyToId ? sanitizeDocId(options.replyToId, 128) : undefined;
  const replyToSender = options?.replyToSender ? options.replyToSender.trim().slice(0, 64) : undefined;
  const replyToSnippet = options?.replyToSnippet
    ? formatReplySnippet(options.replyToSnippet, 120)
    : undefined;

  try {
    const batch = writeBatch(db);
    const msgRef = doc(db, 'chatRooms', room.id, 'messages', messageId);
    const roomRef = doc(db, 'chatRooms', room.id);
    batch.set(msgRef, {
      id: messageId,
      roomId: room.id,
      roomType: room.type,
      senderUid,
      ...(senderAstralUid ? { senderAstralUid } : {}),
      senderName,
      ...(senderAvatar ? { senderAvatar } : {}),
      ...(room.type === 'dm' && room.memberAUid && room.memberBUid
        ? { memberAUid: room.memberAUid, memberBUid: room.memberBUid }
        : {}),
      body,
      ...(replyToId ? { replyToId } : {}),
      ...(replyToSender ? { replyToSender } : {}),
      ...(replyToSnippet ? { replyToSnippet } : {}),
      ...(safeImageUrl ? { imageUrl: safeImageUrl } : {}),
      moderationFlag,
      createdAt: serverTimestamp(),
    });
    batch.update(roomRef, { updatedAt: serverTimestamp() });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, msgPath);
  }
}

export async function deleteFirestoreChatMessage(
  roomId: string,
  messageId: string
): Promise<void> {
  const msgPath = `chatRooms/${roomId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'chatRooms', roomId, 'messages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, msgPath);
  }
}

function hashReactionKey(emoji: string): string {
  let h = 2166136261;
  for (let i = 0; i < emoji.length; i++) {
    h ^= emoji.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function subscribeMessageReactions(
  roomId: string,
  messageId: string,
  myUid: string,
  onUpdate: (summary: ChatReactionSummary[]) => void
): () => void {
  const safeMyUid = sanitizeDocId(myUid);
  const col = collection(db, 'chatRooms', roomId, 'messages', messageId, 'reactions');
  return onSnapshot(
    col,
    (snap) => {
      const grouped = new Map<string, { count: number; reactedByMe: boolean }>();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const emoji = typeof d.emoji === 'string' ? d.emoji : '';
        if (!emoji) return;
        const curr = grouped.get(emoji) ?? { count: 0, reactedByMe: false };
        curr.count += 1;
        if (d.uid === safeMyUid) curr.reactedByMe = true;
        grouped.set(emoji, curr);
      });
      const list: ChatReactionSummary[] = Array.from(grouped.entries()).map(([emoji, v]) => ({
        emoji,
        count: v.count,
        reactedByMe: v.reactedByMe,
      }));
      onUpdate(list);
    },
    () => {
      // ignore reaction listener permission drops gracefully
    }
  );
}

export async function toggleFirestoreReaction(
  roomId: string,
  messageId: string,
  myFirebaseUid: string,
  emoji: string
): Promise<void> {
  const uid = sanitizeDocId(myFirebaseUid);
  const reactionId = sanitizeDocId(`${uid}_${hashReactionKey(emoji)}`, 160);
  const ref = doc(db, 'chatRooms', roomId, 'messages', messageId, 'reactions', reactionId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        id: reactionId,
        uid,
        emoji: emoji.slice(0, 96),
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chatRooms/${roomId}/messages/${messageId}/reactions/${reactionId}`);
  }
}

export function subscribeBlockedUsers(
  myFirebaseUid: string,
  onUpdate: (blocked: BlockedUserEntry[]) => void
): () => void {
  const uid = sanitizeDocId(myFirebaseUid);
  return onSnapshot(
    collection(db, 'users', uid, 'blocked'),
    (snap) => {
      const list: BlockedUserEntry[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          uid: String(d.uid || docSnap.id),
          astralUid: typeof d.astralUid === 'string' ? d.astralUid : undefined,
          displayName: String(d.displayName || 'Hunter'),
          createdAtMs: toMillis(d.createdAt),
        });
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    () => {
      onUpdate([]);
    }
  );
}

export async function blockPlayerInFirestore(
  myFirebaseUid: string,
  target: {
    firebaseUid?: string;
    astralUid?: string;
    displayName: string;
    role?: string;
    isOwner?: boolean;
    isMod?: boolean;
    isStaff?: boolean;
    isAdmin?: boolean;
    isProtectedStaff?: boolean;
  }
): Promise<void> {
  const myUid = sanitizeDocId(myFirebaseUid);
  let targetFbUid = target.firebaseUid ? sanitizeDocId(target.firebaseUid) : '';
  let isProtected = Boolean(target.isProtectedStaff);

  if (!targetFbUid && target.astralUid) {
    const profile = await lookupChatProfileByAstralUid(target.astralUid);
    if (!profile) {
      throw new Error('This hunter has not enabled Cloud Chat yet.');
    }
    targetFbUid = profile.firebaseUid;
    isProtected = isProtected || profile.isProtectedStaff;
  }

  if (!targetFbUid || targetFbUid === 'unknown') {
    throw new Error('Couldn’t resolve player chat account. Check your connection and try again.');
  }

  // Check authoritative user doc too
  try {
    const userSnap = await getDoc(doc(db, 'users', targetFbUid));
    if (userSnap.exists() && userSnap.data()?.isProtectedStaff === true) {
      isProtected = true;
    }
  } catch {
    // Firestore rules enforce staff immunity below as well
  }

  const check = canBlockPlayer({
    uid: targetFbUid,
    selfUid: myUid,
    name: target.displayName,
    role: target.role,
    isOwner: target.isOwner,
    isMod: target.isMod,
    isStaff: target.isStaff,
    isAdmin: target.isAdmin,
    isProtectedStaff: isProtected,
  });
  if (!check.allowed) {
    throw new Error(check.reason || 'This hunter cannot be blocked.');
  }

  const blockRef = doc(db, 'users', myUid, 'blocked', targetFbUid);
  try {
    await setDoc(blockRef, {
      uid: targetFbUid,
      ...(target.astralUid ? { astralUid: sanitizeDocId(target.astralUid, 64) } : {}),
      displayName: target.displayName.trim().slice(0, 64) || 'Hunter',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('permission')) {
      throw new Error('Owners and Moderators cannot be blocked.');
    }
    handleFirestoreError(err, OperationType.WRITE, `users/${myUid}/blocked/${targetFbUid}`);
  }
}

export async function unblockPlayerInFirestore(
  myFirebaseUid: string,
  targetFirebaseUid: string
): Promise<void> {
  const myUid = sanitizeDocId(myFirebaseUid);
  const blockedUid = sanitizeDocId(targetFirebaseUid);
  try {
    await deleteDoc(doc(db, 'users', myUid, 'blocked', blockedUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${myUid}/blocked/${blockedUid}`);
  }
}


/* ───────────── DM presence: typing indicator + read receipts ───────────── */

export interface PeerPresence {
  typingAtMs: number | null;
  readAtMs: number | null;
}

/** Writes only my own presence doc (rules allow DM participants to touch just their own uid). */
export async function writeDmPresence(
  roomId: string,
  firebaseUid: string,
  field: 'typingAt' | 'readAt'
): Promise<void> {
  const uid = sanitizeDocId(firebaseUid);
  try {
    await setDoc(
      doc(db, 'chatRooms', roomId, 'presence', uid),
      { uid, [field]: serverTimestamp() },
      { merge: true }
    );
  } catch {
    // Presence is best-effort: never surface an error for a typing dot or a "Seen" mark.
  }
}

export function subscribePeerPresence(
  roomId: string,
  peerFirebaseUid: string,
  onPresence: (presence: PeerPresence) => void
): () => void {
  const peer = sanitizeDocId(peerFirebaseUid);
  return onSnapshot(
    doc(db, 'chatRooms', roomId, 'presence', peer),
    (snap) => {
      const d = snap.data();
      onPresence({
        typingAtMs: d?.typingAt ? toMillis(d.typingAt) : null,
        readAtMs: d?.readAt ? toMillis(d.readAt) : null,
      });
    },
    () => onPresence({ typingAtMs: null, readAtMs: null })
  );
}
