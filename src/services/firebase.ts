import { initializeApp } from 'firebase/app';
import {
  Auth,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  initializeAuth,
  setPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  CharacterId,
  Direction,
  DuelDirection,
  DuelQuestion,
  LeaderboardEntry,
  PlayerProfile,
  PlayerSaveState,
  RemotePlayer,
  ServerId,
} from '../types/game';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: browserSessionPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  authInstance = getAuth(app);
  setPersistence(authInstance, browserSessionPersistence).catch(() => {});
}
export const auth = authInstance;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export async function loginWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function registerWithEmail(email: string, password: string, displayName: string): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName.trim()) {
    await updateProfile(result.user, { displayName: displayName.trim().slice(0, 32) });
  }
  return result.user;
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

export async function logoutPlayer(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void) {
  return onAuthStateChanged(auth, cb);
}

export async function fetchPlayerProfile(uid: string): Promise<PlayerProfile | null> {
  const path = `players/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'players', uid));
    if (!snap.exists()) return null;
    return snap.data() as PlayerProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePlayerProfile(
  uid: string,
  displayName: string,
  characterId: CharacterId,
  lastServerId: ServerId,
  isNew: boolean
): Promise<void> {
  const path = `players/${uid}`;
  const trimmed = displayName.trim().slice(0, 32);
  const cleanName = trimmed.length >= 2 ? trimmed : 'Gardener';
  try {
    if (isNew) {
      await setDoc(doc(db, 'players', uid), {
        uid,
        displayName: cleanName,
        characterId,
        lastServerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'players', uid), {
        displayName: cleanName,
        characterId,
        lastServerId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchPlayerSave(uid: string, serverId: ServerId): Promise<PlayerSaveState | null> {
  const path = `players/${uid}/saves/${serverId}`;
  try {
    const snap = await getDoc(doc(db, 'players', uid, 'saves', serverId));
    if (!snap.exists()) return null;
    return snap.data() as PlayerSaveState;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function persistPlayerSave(save: PlayerSaveState, isNew: boolean): Promise<void> {
  const path = `players/${save.uid}/saves/${save.serverId}`;
  const trimmedName = save.displayName.trim().slice(0, 32);
  const cleanPayload: PlayerSaveState = {
    uid: save.uid,
    serverId: save.serverId,
    displayName: trimmedName.length >= 2 ? trimmedName : 'Gardener',
    characterId: save.characterId,
    coins: Math.max(0, Math.min(100000000, Math.round(save.coins))),
    xp: Math.max(0, Math.min(100000000, Math.round(save.xp))),
    level: Math.max(1, Math.min(200, Math.round(save.level))),
    energy: Math.max(0, Math.min(500, Math.round(save.energy))),
    maxEnergy: Math.max(50, Math.min(500, Math.round(save.maxEnergy))),
    hunger: Math.max(0, Math.min(100, Math.round(save.hunger))),
    health: Math.max(0, Math.min(100, Math.round(save.health))),
    day: Math.max(1, Math.min(100000, Math.round(save.day))),
    timeOfDay: Math.max(0, Math.min(1440, Math.round(save.timeOfDay))),
    daysWithoutSleep: Math.max(0, Math.min(10, Math.round(save.daysWithoutSleep))),
    weather: save.weather,
    playerX: Math.max(0, Math.min(5200, Math.round(save.playerX))),
    playerY: Math.max(0, Math.min(4000, Math.round(save.playerY))),
    gardenTier: Math.max(1, Math.min(4, Math.round(save.gardenTier))),
    houseUpgrades: Math.max(0, Math.min(5, Math.round(save.houseUpgrades))),
    equippedSlot: Math.max(0, Math.min(27, Math.round(save.equippedSlot))),
    wateringCanLevel: Math.max(1, Math.min(4, Math.round(save.wateringCanLevel))),
    wateringCanWater: Math.max(0, Math.min(100, Math.round(save.wateringCanWater))),
    gardenPlots: save.gardenPlots.slice(0, 48),
    inventory: save.inventory.slice(0, 28),
    learnedWords: save.learnedWords.slice(0, 200),
    quests: save.quests.slice(0, 24),
    discoveredAreas: save.discoveredAreas.slice(0, 24),
    showVietnamese: Boolean(save.showVietnamese),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'players', save.uid, 'saves', save.serverId), cleanPayload);
    } else {
      const { uid: _u, serverId: _s, ...updateFields } = cleanPayload;
      await updateDoc(doc(db, 'players', save.uid, 'saves', save.serverId), updateFields);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function syncLeaderboardEntry(
  save: PlayerSaveState,
  duelPointsDelta = 0
): Promise<void> {
  const path = `leaderboards/${save.serverId}/entries/${save.uid}`;
  const ref = doc(db, 'leaderboards', save.serverId, 'entries', save.uid);
  const trimmedName = save.displayName.trim().slice(0, 32);
  const displayName = trimmedName.length >= 2 ? trimmedName : 'Gardener';
  const coins = Math.max(0, Math.min(100000000, Math.round(save.coins)));
  const wordsCount = Math.max(0, Math.min(200, save.learnedWords.length));
  const level = Math.max(1, Math.min(200, Math.round(save.level)));
  const safeDelta = Math.max(0, Math.min(100000, Math.round(duelPointsDelta)));

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: save.uid,
        serverId: save.serverId,
        displayName,
        characterId: save.characterId,
        level,
        coins,
        wordsCount,
        duelScore: safeDelta,
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data() as LeaderboardEntry;
      await updateDoc(ref, {
        displayName,
        characterId: save.characterId,
        level,
        coins,
        wordsCount,
        duelScore: safeDelta > 0 ? increment(safeDelta) : Math.max(0, Math.round(existingData.duelScore || 0)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchServerLeaderboards(serverId: ServerId): Promise<{
  topCoins: LeaderboardEntry[];
  topWords: LeaderboardEntry[];
  topDuel: LeaderboardEntry[];
}> {
  const path = `leaderboards/${serverId}/entries`;
  try {
    const colRef = collection(db, 'leaderboards', serverId, 'entries');
    const [coinsSnap, wordsSnap, duelSnap] = await Promise.all([
      getDocs(query(colRef, orderBy('coins', 'desc'), limit(15))),
      getDocs(query(colRef, orderBy('wordsCount', 'desc'), limit(15))),
      getDocs(query(colRef, orderBy('duelScore', 'desc'), limit(15))),
    ]);

    return {
      topCoins: coinsSnap.docs.map((d) => d.data() as LeaderboardEntry),
      topWords: wordsSnap.docs.map((d) => d.data() as LeaderboardEntry),
      topDuel: duelSnap.docs.map((d) => d.data() as LeaderboardEntry),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface PresencePayload {
  uid: string;
  serverId: ServerId;
  displayName: string;
  characterId: CharacterId;
  level: number;
  x: number;
  y: number;
  dir: Direction;
  anim: string;
  inPrivateGarden: boolean;
  chatText?: string;
  chatAt?: number;
}

export interface RemotePresenceEntry extends RemotePlayer {
  chatText: string;
  chatAt: number;
  updatedAtMs: number;
}

export async function upsertPlayerPresence(payload: PresencePayload): Promise<void> {
  const path = `servers/${payload.serverId}/presence/${payload.uid}`;
  const trimmedName = payload.displayName.trim().slice(0, 32);
  const displayName = trimmedName.length >= 2 ? trimmedName : 'Gardener';
  const cleanAnim = payload.anim.trim().slice(0, 24) || 'idle';
  const cleanChat = (payload.chatText || '').slice(0, 140);
  const cleanChatAt = Math.max(0, Math.min(9999999999999, Math.round(payload.chatAt || 0)));

  try {
    await setDoc(doc(db, 'servers', payload.serverId, 'presence', payload.uid), {
      uid: payload.uid,
      serverId: payload.serverId,
      displayName,
      characterId: payload.characterId,
      level: Math.max(1, Math.min(200, Math.round(payload.level))),
      x: Math.max(0, Math.min(5200, Math.round(payload.x))),
      y: Math.max(0, Math.min(4000, Math.round(payload.y))),
      dir: ['up', 'down', 'left', 'right'].includes(payload.dir) ? payload.dir : 'down',
      anim: cleanAnim,
      inPrivateGarden: Boolean(payload.inPrivateGarden),
      chatText: cleanChat,
      chatAt: cleanChatAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removePlayerPresence(serverId: ServerId, uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'servers', serverId, 'presence', uid));
  } catch {
    // Best-effort cleanup on exit
  }
}

export function subscribeServerPresence(
  serverId: ServerId,
  selfUid: string,
  onUpdate: (entries: RemotePresenceEntry[]) => void
): () => void {
  const path = `servers/${serverId}/presence`;
  const q = query(
    collection(db, 'servers', serverId, 'presence'),
    orderBy('updatedAt', 'desc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const active: RemotePresenceEntry[] = [];
      for (const docSnap of snap.docs) {
        const d = docSnap.data();
        if (!d || typeof d.uid !== 'string' || d.uid === selfUid) continue;
        const ts = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : now;
        if (now - ts > 120_000) continue; // Ignore stale offline sessions (> 2 min)
        active.push({
          uid: d.uid,
          serverId: d.serverId as ServerId,
          displayName: String(d.displayName || 'Gardener'),
          characterId: d.characterId as CharacterId,
          level: Number(d.level) || 1,
          x: Number(d.x) || 880,
          y: Number(d.y) || 1680,
          dir: (['up', 'down', 'left', 'right'].includes(d.dir) ? d.dir : 'down') as Direction,
          anim: String(d.anim || 'idle'),
          inPrivateGarden: Boolean(d.inPrivateGarden),
          chatText: typeof d.chatText === 'string' ? d.chatText : '',
          chatAt: Number(d.chatAt) || 0,
          updatedAtMs: ts,
        });
      }
      onUpdate(active);
    },
    (error) => {
      console.error('Presence sync error:', path, error);
    }
  );
}

export interface DuelPlayerProfile {
  uid: string;
  displayName: string;
  characterId: CharacterId;
  level: number;
}

export interface DuelPlayerState {
  score: number;
  round: number;
  finished: boolean;
}

export interface DuelQueueRecord extends DuelPlayerProfile {
  serverId: ServerId;
  direction: DuelDirection;
  topic: string;
  createdAtMs: number;
}

export interface DuelRoomRecord {
  roomId: string;
  serverId: ServerId;
  hostUid: string;
  guestUid: string;
  playerUids: [string, string];
  direction: DuelDirection;
  topic: string;
  status: 'matched' | 'playing' | 'finished' | 'abandoned';
  hostProfile: DuelPlayerProfile;
  guestProfile: DuelPlayerProfile;
  questions: DuelQuestion[];
  hostState: DuelPlayerState;
  guestState: DuelPlayerState;
  updatedAtMs: number;
}

function cleanDisplayName(name: string): string {
  const trimmed = name.trim().slice(0, 32);
  return trimmed.length >= 2 ? trimmed : 'Gardener';
}

export async function joinDuelQueue(
  serverId: ServerId,
  profile: DuelPlayerProfile,
  direction: DuelDirection,
  topic: string
): Promise<void> {
  const path = `servers/${serverId}/duelQueue/${profile.uid}`;
  try {
    await setDoc(doc(db, 'servers', serverId, 'duelQueue', profile.uid), {
      uid: profile.uid,
      serverId,
      displayName: cleanDisplayName(profile.displayName),
      characterId: profile.characterId,
      level: Math.max(1, Math.min(200, Math.round(profile.level))),
      direction,
      topic: topic.trim().slice(0, 80) || 'Gardening, Crops & Nature',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function leaveDuelQueue(serverId: ServerId, uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'servers', serverId, 'duelQueue', uid));
  } catch {
    // Best-effort cleanup
  }
}

export function subscribeDuelQueue(
  serverId: ServerId,
  selfUid: string,
  onUpdate: (peers: DuelQueueRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'servers', serverId, 'duelQueue'),
    orderBy('createdAt', 'asc'),
    limit(15)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const peers: DuelQueueRecord[] = [];
      for (const docSnap of snap.docs) {
        const d = docSnap.data();
        if (!d || typeof d.uid !== 'string' || d.uid === selfUid) continue;
        const ts = d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : now;
        if (now - ts > 90_000) continue; // Ignore stale queue entries > 90s
        peers.push({
          uid: d.uid,
          serverId: d.serverId as ServerId,
          displayName: String(d.displayName || 'Gardener'),
          characterId: d.characterId as CharacterId,
          level: Number(d.level) || 1,
          direction: (['mixed', 'en_to_vi', 'vi_to_en'].includes(d.direction) ? d.direction : 'mixed') as DuelDirection,
          topic: String(d.topic || 'Gardening, Crops & Nature'),
          createdAtMs: ts,
        });
      }
      onUpdate(peers);
    },
    (err) => {
      console.error('Duel queue sync error:', err);
    }
  );
}

export async function createDuelRoom(
  serverId: ServerId,
  roomId: string,
  hostProfile: DuelPlayerProfile,
  guestProfile: DuelPlayerProfile,
  direction: DuelDirection,
  topic: string
): Promise<void> {
  const path = `servers/${serverId}/duelRooms/${roomId}`;
  try {
    await setDoc(doc(db, 'servers', serverId, 'duelRooms', roomId), {
      roomId,
      serverId,
      hostUid: hostProfile.uid,
      guestUid: guestProfile.uid,
      playerUids: [hostProfile.uid, guestProfile.uid],
      direction,
      topic: topic.trim().slice(0, 80) || 'Gardening, Crops & Nature',
      status: 'matched',
      hostProfile: {
        uid: hostProfile.uid,
        displayName: cleanDisplayName(hostProfile.displayName),
        characterId: hostProfile.characterId,
        level: Math.max(1, Math.min(200, Math.round(hostProfile.level))),
      },
      guestProfile: {
        uid: guestProfile.uid,
        displayName: cleanDisplayName(guestProfile.displayName),
        characterId: guestProfile.characterId,
        level: Math.max(1, Math.min(200, Math.round(guestProfile.level))),
      },
      questions: [],
      hostState: { score: 0, round: 0, finished: false },
      guestState: { score: 0, round: 0, finished: false },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function parseDuelRoomDoc(d: Record<string, unknown>): DuelRoomRecord | null {
  if (!d || typeof d.roomId !== 'string' || typeof d.hostUid !== 'string' || typeof d.guestUid !== 'string') {
    return null;
  }
  const updatedAtMs = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : Date.now();
  const hostP = (d.hostProfile || {}) as DuelPlayerProfile;
  const guestP = (d.guestProfile || {}) as DuelPlayerProfile;
  const hostS = (d.hostState || { score: 0, round: 0, finished: false }) as DuelPlayerState;
  const guestS = (d.guestState || { score: 0, round: 0, finished: false }) as DuelPlayerState;
  return {
    roomId: d.roomId,
    serverId: d.serverId as ServerId,
    hostUid: d.hostUid,
    guestUid: d.guestUid,
    playerUids: [d.hostUid, d.guestUid],
    direction: (['mixed', 'en_to_vi', 'vi_to_en'].includes(String(d.direction)) ? d.direction : 'mixed') as DuelDirection,
    topic: String(d.topic || 'Gardening, Crops & Nature'),
    status: (['matched', 'playing', 'finished', 'abandoned'].includes(String(d.status))
      ? d.status
      : 'matched') as DuelRoomRecord['status'],
    hostProfile: {
      uid: String(hostP.uid || d.hostUid),
      displayName: String(hostP.displayName || 'Gardener'),
      characterId: (hostP.characterId || 'gardener_green') as CharacterId,
      level: Number(hostP.level) || 1,
    },
    guestProfile: {
      uid: String(guestP.uid || d.guestUid),
      displayName: String(guestP.displayName || 'Gardener'),
      characterId: (guestP.characterId || 'gardener_green') as CharacterId,
      level: Number(guestP.level) || 1,
    },
    questions: Array.isArray(d.questions) ? (d.questions as DuelQuestion[]) : [],
    hostState: {
      score: Number(hostS.score) || 0,
      round: Number(hostS.round) || 0,
      finished: Boolean(hostS.finished),
    },
    guestState: {
      score: Number(guestS.score) || 0,
      round: Number(guestS.round) || 0,
      finished: Boolean(guestS.finished),
    },
    updatedAtMs,
  };
}

export function subscribeMyActiveDuelRooms(
  serverId: ServerId,
  selfUid: string,
  _sinceMs: number,
  onMatch: (room: DuelRoomRecord) => void
): () => void {
  const q = query(
    collection(db, 'servers', serverId, 'duelRooms'),
    where('playerUids', 'array-contains', selfUid),
    limit(10)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const candidates: DuelRoomRecord[] = [];
      for (const docSnap of snap.docs) {
        const parsed = parseDuelRoomDoc(docSnap.data() as Record<string, unknown>);
        if (!parsed) continue;
        if (parsed.status !== 'matched' && parsed.status !== 'playing') continue;
        if (now - parsed.updatedAtMs > 180_000) continue;
        candidates.push(parsed);
      }
      if (candidates.length > 0) {
        candidates.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        onMatch(candidates[0]);
      }
    },
    (err) => {
      console.error('Duel room matchmaking listener error:', err);
    }
  );
}

export function subscribeDuelRoom(
  serverId: ServerId,
  roomId: string,
  onUpdate: (room: DuelRoomRecord | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'servers', serverId, 'duelRooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(parseDuelRoomDoc(snap.data() as Record<string, unknown>));
    },
    (err) => {
      console.error('Duel room sync error:', err);
    }
  );
}

export async function publishDuelQuestions(
  serverId: ServerId,
  roomId: string,
  questions: DuelQuestion[]
): Promise<void> {
  const path = `servers/${serverId}/duelRooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'servers', serverId, 'duelRooms', roomId), {
      questions: questions.slice(0, 5),
      status: 'playing',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDuelPlayerState(
  serverId: ServerId,
  roomId: string,
  isHost: boolean,
  state: DuelPlayerState,
  status?: DuelRoomRecord['status']
): Promise<void> {
  const path = `servers/${serverId}/duelRooms/${roomId}`;
  const cleanState: DuelPlayerState = {
    score: Math.max(0, Math.min(10000, Math.round(state.score))),
    round: Math.max(0, Math.min(10, Math.round(state.round))),
    finished: Boolean(state.finished),
  };
  const payload: Record<string, unknown> = {
    [isHost ? 'hostState' : 'guestState']: cleanState,
    updatedAt: serverTimestamp(),
  };
  if (status) payload.status = status;
  try {
    await updateDoc(doc(db, 'servers', serverId, 'duelRooms', roomId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function abandonDuelRoom(serverId: ServerId, roomId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'servers', serverId, 'duelRooms', roomId), {
      status: 'abandoned',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Best-effort cleanup
  }
}

export async function fetchPublicLeaderboardEntry(
  serverId: ServerId,
  uid: string
): Promise<LeaderboardEntry | null> {
  try {
    const snap = await getDoc(doc(db, 'leaderboards', serverId, 'entries', uid));
    if (!snap.exists()) return null;
    return snap.data() as LeaderboardEntry;
  } catch {
    return null;
  }
}

export interface DuelInviteRecord {
  inviteId: string;
  serverId: ServerId;
  fromUid: string;
  toUid: string;
  fromProfile: DuelPlayerProfile;
  toProfile: DuelPlayerProfile;
  direction: DuelDirection;
  topic: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  roomId: string;
  createdAtMs: number;
}

function parseDuelInviteDoc(d: Record<string, unknown>): DuelInviteRecord | null {
  if (!d || typeof d.inviteId !== 'string' || typeof d.fromUid !== 'string' || typeof d.toUid !== 'string') {
    return null;
  }
  const createdAtMs = d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
  const fp = (d.fromProfile || {}) as DuelPlayerProfile;
  const tp = (d.toProfile || {}) as DuelPlayerProfile;
  return {
    inviteId: d.inviteId,
    serverId: d.serverId as ServerId,
    fromUid: d.fromUid,
    toUid: d.toUid,
    fromProfile: {
      uid: String(fp.uid || d.fromUid),
      displayName: String(fp.displayName || 'Gardener'),
      characterId: (fp.characterId || 'gardener_green') as CharacterId,
      level: Number(fp.level) || 1,
    },
    toProfile: {
      uid: String(tp.uid || d.toUid),
      displayName: String(tp.displayName || 'Gardener'),
      characterId: (tp.characterId || 'gardener_green') as CharacterId,
      level: Number(tp.level) || 1,
    },
    direction: (['mixed', 'en_to_vi', 'vi_to_en'].includes(String(d.direction)) ? d.direction : 'mixed') as DuelDirection,
    topic: String(d.topic || 'Gardening, Crops & Nature'),
    status: (['pending', 'accepted', 'declined', 'cancelled'].includes(String(d.status))
      ? d.status
      : 'pending') as DuelInviteRecord['status'],
    roomId: typeof d.roomId === 'string' ? d.roomId : '',
    createdAtMs,
  };
}

export async function sendDuelInvite(
  serverId: ServerId,
  fromProfile: DuelPlayerProfile,
  toProfile: DuelPlayerProfile,
  direction: DuelDirection,
  topic: string
): Promise<string> {
  const inviteId = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `servers/${serverId}/duelInvites/${inviteId}`;
  try {
    await setDoc(doc(db, 'servers', serverId, 'duelInvites', inviteId), {
      inviteId,
      serverId,
      fromUid: fromProfile.uid,
      toUid: toProfile.uid,
      fromProfile: {
        uid: fromProfile.uid,
        displayName: cleanDisplayName(fromProfile.displayName),
        characterId: fromProfile.characterId,
        level: Math.max(1, Math.min(200, Math.round(fromProfile.level))),
      },
      toProfile: {
        uid: toProfile.uid,
        displayName: cleanDisplayName(toProfile.displayName),
        characterId: toProfile.characterId,
        level: Math.max(1, Math.min(200, Math.round(toProfile.level))),
      },
      direction,
      topic: topic.trim().slice(0, 80) || 'Gardening, Crops & Nature',
      status: 'pending',
      roomId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptDuelInvite(
  invite: DuelInviteRecord
): Promise<string> {
  const roomId = `duel_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await createDuelRoom(
    invite.serverId,
    roomId,
    invite.fromProfile,
    invite.toProfile,
    invite.direction,
    invite.topic
  );
  const path = `servers/${invite.serverId}/duelInvites/${invite.inviteId}`;
  try {
    await updateDoc(doc(db, 'servers', invite.serverId, 'duelInvites', invite.inviteId), {
      status: 'accepted',
      roomId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return roomId;
}

export async function declineOrCancelDuelInvite(
  serverId: ServerId,
  inviteId: string,
  status: 'declined' | 'cancelled'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'servers', serverId, 'duelInvites', inviteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore if already responded/cancelled
  }
}

export function subscribeIncomingDuelInvites(
  serverId: ServerId,
  selfUid: string,
  onUpdate: (invites: DuelInviteRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'servers', serverId, 'duelInvites'),
    where('toUid', '==', selfUid),
    limit(10)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const pending: DuelInviteRecord[] = [];
      for (const docSnap of snap.docs) {
        const parsed = parseDuelInviteDoc(docSnap.data() as Record<string, unknown>);
        if (!parsed || parsed.status !== 'pending') continue;
        if (now - parsed.createdAtMs > 180_000) continue; // Ignore expired invites (> 3 min)
        pending.push(parsed);
      }
      pending.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(pending);
    },
    (err) => console.error('Incoming duel invite listener error:', err)
  );
}

export function subscribeOutgoingDuelInvite(
  serverId: ServerId,
  inviteId: string,
  onUpdate: (invite: DuelInviteRecord | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'servers', serverId, 'duelInvites', inviteId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(parseDuelInviteDoc(snap.data() as Record<string, unknown>));
    },
    (err) => console.error('Outgoing duel invite listener error:', err)
  );
}

export interface CoinDonationRecord {
  donationId: string;
  serverId: ServerId;
  fromUid: string;
  toUid: string;
  fromName: string;
  toName: string;
  amount: number;
  message: string;
  status: 'pending' | 'claimed';
  createdAtMs: number;
}

export async function sendCoinDonation(
  serverId: ServerId,
  fromUid: string,
  toUid: string,
  fromName: string,
  toName: string,
  amount: number,
  message: string
): Promise<string> {
  const safeAmount = Math.max(1, Math.min(10000, Math.round(amount)));
  const donationId = `don_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `servers/${serverId}/coinDonations/${donationId}`;
  try {
    await setDoc(doc(db, 'servers', serverId, 'coinDonations', donationId), {
      donationId,
      serverId,
      fromUid,
      toUid,
      fromName: cleanDisplayName(fromName),
      toName: cleanDisplayName(toName),
      amount: safeAmount,
      message: message.trim().slice(0, 80),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return donationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribePendingDonations(
  serverId: ServerId,
  selfUid: string,
  onUpdate: (donations: CoinDonationRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'servers', serverId, 'coinDonations'),
    where('toUid', '==', selfUid),
    limit(15)
  );
  return onSnapshot(
    q,
    (snap) => {
      const pending: CoinDonationRecord[] = [];
      for (const docSnap of snap.docs) {
        const d = docSnap.data();
        if (!d || d.status !== 'pending' || typeof d.donationId !== 'string') continue;
        pending.push({
          donationId: d.donationId,
          serverId: d.serverId as ServerId,
          fromUid: String(d.fromUid || ''),
          toUid: String(d.toUid || ''),
          fromName: String(d.fromName || 'Friend'),
          toName: String(d.toName || 'Gardener'),
          amount: Math.max(0, Math.round(Number(d.amount) || 0)),
          message: String(d.message || ''),
          status: 'pending',
          createdAtMs: d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now(),
        });
      }
      onUpdate(pending);
    },
    (err) => console.error('Coin donations listener error:', err)
  );
}

export async function claimCoinDonation(serverId: ServerId, donationId: string): Promise<number> {
  const ref = doc(db, 'servers', serverId, 'coinDonations', donationId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return 0;
      const d = snap.data();
      if (d.status !== 'pending') return 0;
      const amount = Math.max(0, Math.min(10000, Math.round(Number(d.amount) || 0)));
      tx.update(ref, {
        status: 'claimed',
        updatedAt: serverTimestamp(),
      });
      return amount;
    });
  } catch {
    return 0;
  }
}
