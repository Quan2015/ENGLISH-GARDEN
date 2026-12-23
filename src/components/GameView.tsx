import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Backpack,
  CloudRain,
  Coins,
  Compass,
  Gift,
  Heart,
  Map as MapIcon,
  MessageSquare,
  Moon,
  ScrollText,
  Settings,
  Sun,
  Swords,
  Trophy,
  Utensils,
  Volume2,
  Wind,
  Zap,
} from 'lucide-react';
import { CROPS, ITEMS, QUEST_DEFS, SERVERS, xpForNextLevel } from '../data/items';
import {
  EXPLORATION_ZONES,
  NPCS,
  SHIPPING_BIN,
  WATER_WELL,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  generateWorldResources,
  generateWorldTrees,
} from '../data/worldData';
import { renderGameWorld, renderMinimap } from '../game/canvasRenderer';
import {
  findNearestInteractable,
  findNearestNpc,
  findNearestResourceNode,
  findNearestTree,
  findTargetGardenPlot,
  isInsidePrivateGarden,
  isNearWater,
  moveWithCollision,
} from '../game/worldPhysics';
import { audioEngine, speakEnglishWord } from '../services/audio';
import {
  acceptDuelInvite,
  claimCoinDonation,
  declineOrCancelDuelInvite,
  DuelInviteRecord,
  persistPlayerSave,
  removePlayerPresence,
  RemotePresenceEntry,
  subscribeIncomingDuelInvites,
  subscribeOutgoingDuelInvite,
  subscribePendingDonations,
  subscribeServerPresence,
  syncLeaderboardEntry,
  upsertPlayerPresence,
} from '../services/firebase';
import {
  CropId,
  Direction,
  DuelOpponentState,
  FloatingText,
  HouseTopicId,
  InventorySlot,
  NpcDef,
  Particle,
  PlayerAnimState,
  PlayerSaveState,
  RemotePlayer,
  ShopId,
  VocabBanner,
  WeatherType,
  WorldResourceNode,
  WorldTree,
} from '../types/game';
import {
  ActionQuizQuestion,
  generateExpandGardenQuiz,
  generateHarvestQuiz,
} from '../data/quizGenerator';
import { ActionQuizModal } from './ActionQuizModal';
import { EnglishLearningModal } from './EnglishLearningModal';
import { HouseUpgradeModal } from './HouseUpgradeModal';
import { InventoryModal } from './InventoryModal';
import { LeaderboardModal } from './LeaderboardModal';
import { NpcChatModal } from './NpcChatModal';
import { PlayerProfileModal } from './PlayerProfileModal';
import { QuestModal } from './QuestModal';
import { SettingsModal } from './SettingsModal';
import { ShopModal } from './ShopModal';
import { DuelWsEvent, TranslationDuelModal } from './TranslationDuelModal';
import { WorldMapModal } from './WorldMapModal';

interface GameViewProps {
  initialSave: PlayerSaveState;
  onSwitchServer: () => void;
  onLogout: () => void;
}

type ActiveModal =
  | { type: 'none' }
  | { type: 'inventory' }
  | { type: 'quests' }
  | { type: 'map' }
  | { type: 'leaderboard' }
  | { type: 'duel'; initialRoom?: { roomId: string; isHost: boolean; opponent: DuelOpponentState } }
  | { type: 'player_profile'; player: RemotePlayer }
  | { type: 'settings' }
  | { type: 'house_upgrade' }
  | { type: 'shop'; shopId: ShopId | 'shipping_bin' }
  | { type: 'english'; topicId: HouseTopicId | null }
  | { type: 'npc'; npc: NpcDef }
  | {
      type: 'harvest_quiz';
      plotId: string;
      cropId: CropId;
      energyCost: number;
      hasScythe: boolean;
      question: ActionQuizQuestion;
    }
  | {
      type: 'expand_quiz';
      targetTier: number;
      quizFee: number;
      buyCoinCost: number;
      woodCost: number;
      question: ActionQuizQuestion;
    };

export const GameView: React.FC<GameViewProps> = ({ initialSave, onSwitchServer, onLogout }) => {
  const [save, setSave] = useState<PlayerSaveState>(initialSave);
  const saveRef = useRef<PlayerSaveState>(initialSave);
  saveRef.current = save;

  const [modal, setModal] = useState<ActiveModal>({ type: 'none' });
  const modalRef = useRef<ActiveModal>(modal);
  modalRef.current = modal;

  const [vocabBanner, setVocabBanner] = useState<VocabBanner | null>(null);
  const [muted, setMuted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sleepFade, setSleepFade] = useState<string | null>(null);
  const sleepFadeRef = useRef<string | null>(null);
  sleepFadeRef.current = sleepFade;
  const sleepTimerRef = useRef<number | null>(null);
  const [faintedSecondsLeft, setFaintedSecondsLeft] = useState<number>(0);
  const [publicChatInput, setPublicChatInput] = useState('');
  const [showPublicChatBar, setShowPublicChatBar] = useState(false);
  const [incomingInvites, setIncomingInvites] = useState<DuelInviteRecord[]>([]);
  const [pendingInvite, setPendingInvite] = useState<{ inviteId: string; targetName: string } | null>(null);
  const [donationToast, setDonationToast] = useState<{ text: string; note?: string } | null>(null);
  const [respondingInviteId, setRespondingInviteId] = useState<string | null>(null);
  const claimingDonationsRef = useRef<Set<string>>(new Set());

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const joyVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);

  const playerDirRef = useRef<Direction>('down');
  const playerAnimRef = useRef<PlayerAnimState>('idle');
  const animTimerRef = useRef<number>(0);
  const treesRef = useRef<WorldTree[]>(generateWorldTrees());
  const resourcesRef = useRef<WorldResourceNode[]>(generateWorldResources());
  const particlesRef = useRef<Particle[]>([]);
  const floatingTextsRef = useRef<FloatingText[]>([]);
  const remotePlayersRef = useRef<RemotePlayer[]>([]);
  const [remotePlayersState, setRemotePlayersState] = useState<RemotePlayer[]>([]);
  const wsRemoteMapRef = useRef<Map<string, RemotePlayer>>(new Map());
  const fsRemoteMapRef = useRef<Map<string, RemotePresenceEntry>>(new Map());
  const wsLastMoveAtRef = useRef<Map<string, number>>(new Map());
  const lastFsChatAtRef = useRef<Map<string, number>>(new Map());
  const remoteRenderPosRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const localChatRef = useRef<{ text: string; chatAt: number }>({ text: '', chatAt: 0 });
  const lastPresenceSentRef = useRef<{ x: number; y: number; inGarden: boolean; at: number; level: number }>({
    x: -999,
    y: -999,
    inGarden: true,
    at: 0,
    level: 0,
  });
  const chatBubblesRef = useRef<Record<string, { text: string; expiresAt: number }>>({});
  const wsRef = useRef<WebSocket | null>(null);
  const duelListenersRef = useRef<Set<(msg: DuelWsEvent) => void>>(new Set());
  const dirtySaveRef = useRef<boolean>(false);
  const floatingIdRef = useRef<number>(1);

  const rebuildMergedRemotePlayers = useCallback((forceReactSync = false) => {
    const now = Date.now();
    const merged = new Map<string, RemotePlayer>();
    const prevByUid = new Map<string, RemotePlayer>();
    for (const p of remotePlayersRef.current) {
      prevByUid.set(p.uid, p);
    }

    // Add Firestore cross-instance presence peers
    for (const [uid, fp] of fsRemoteMapRef.current.entries()) {
      if (uid === saveRef.current.uid) continue;
      merged.set(uid, {
        uid: fp.uid,
        displayName: fp.displayName,
        characterId: fp.characterId,
        level: fp.level,
        serverId: fp.serverId,
        x: fp.x,
        y: fp.y,
        dir: fp.dir,
        anim: fp.anim,
        inPrivateGarden: fp.inPrivateGarden,
      });
    }

    // Overlay fresher WebSocket peers (10Hz crisp movement when on same server instance)
    for (const [uid, wp] of wsRemoteMapRef.current.entries()) {
      if (uid === saveRef.current.uid) continue;
      const lastWsAt = wsLastMoveAtRef.current.get(uid) || 0;
      const fsPeer = fsRemoteMapRef.current.get(uid);
      if (!fsPeer || now - lastWsAt < 3500) {
        merged.set(uid, wp);
      }
    }

    const nextList = Array.from(merged.values());
    const prevList = remotePlayersRef.current;
    const structureChanged =
      forceReactSync ||
      nextList.length !== prevList.length ||
      nextList.some((p) => {
        const old = prevByUid.get(p.uid);
        return !old || old.inPrivateGarden !== p.inPrivateGarden || old.displayName !== p.displayName || old.level !== p.level;
      });

    remotePlayersRef.current = nextList;
    if (structureChanged) {
      setRemotePlayersState(nextList);
    }
  }, []);

  const pushFirestorePresence = useCallback((force = false) => {
    const s = saveRef.current;
    const now = Date.now();
    const inGarden = isInsidePrivateGarden(s.playerX, s.playerY);
    const prev = lastPresenceSentRef.current;
    const movedDist = Math.hypot(s.playerX - prev.x, s.playerY - prev.y);
    const zoneChanged = inGarden !== prev.inGarden;
    const levelChanged = s.level !== prev.level;
    const staleHeartbeat = now - prev.at >= 30_000;
    const throttlePassed = now - prev.at >= 2500;

    if (!force && !zoneChanged && !levelChanged && !staleHeartbeat && !(movedDist >= 40 && throttlePassed)) {
      return;
    }

    lastPresenceSentRef.current = { x: s.playerX, y: s.playerY, inGarden, at: now, level: s.level };
    upsertPlayerPresence({
      uid: s.uid,
      serverId: s.serverId,
      displayName: s.displayName,
      characterId: s.characterId,
      level: s.level,
      x: s.playerX,
      y: s.playerY,
      dir: playerDirRef.current,
      anim: playerAnimRef.current,
      inPrivateGarden: inGarden,
      chatText: localChatRef.current.text,
      chatAt: localChatRef.current.chatAt,
    }).catch(() => {});
  }, []);

  const sendWsMessage = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const subscribeDuelEvent = useCallback((handler: (msg: DuelWsEvent) => void) => {
    duelListenersRef.current.add(handler);
    return () => {
      duelListenersRef.current.delete(handler);
    };
  }, []);

  const showVocabTip = useCallback((word: string, ipa: string, vietnamese: string, context: string) => {
    setVocabBanner({ id: `${Date.now()}`, word, ipa, vietnamese, context });
  }, []);

  const addFloatingText = useCallback((x: number, y: number, text: string, color = '#fef08a') => {
    floatingTextsRef.current.push({
      id: floatingIdRef.current++,
      x,
      y: y - 24,
      text,
      color,
      life: 1.4,
    });
  }, []);

  const spawnParticles = useCallback((x: number, y: number, color: string, count = 8) => {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 65;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        color,
        size: 2.5 + Math.random() * 2.5,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
      });
    }
  }, []);

  const flushCloudSave = useCallback(async (overrideSave?: PlayerSaveState) => {
    const target = overrideSave || saveRef.current;
    setSaving(true);
    try {
      await persistPlayerSave(target, false);
      dirtySaveRef.current = false;
    } catch (err) {
      console.error('Auto-save failed:', err);
    } finally {
      setSaving(false);
    }
  }, []);

  const grantXpAndQuests = useCallback(
    (
      updater: (prev: PlayerSaveState) => PlayerSaveState,
      questEvent?: { type: 'plant' | 'harvest' | 'chop' | 'learn_words' | 'talk_npc' | 'visit_house' | 'water'; key?: string; amount?: number }
    ) => {
      setSave((prev) => {
        let next = updater(prev);

        // Apply quest increment
        if (questEvent) {
          const amt = questEvent.amount ?? 1;
          next = {
            ...next,
            quests: QUEST_DEFS.map((qd) => {
              const existing = next.quests.find((q) => q.questId === qd.id) || {
                questId: qd.id,
                progress: 0,
                completed: false,
                claimed: false,
              };
              if (existing.completed) return existing;
              if (qd.targetType !== questEvent.type) return existing;
              if (qd.targetKey && qd.targetKey !== questEvent.key) return existing;
              const updatedProg = Math.min(qd.targetCount, existing.progress + amt);
              return {
                ...existing,
                progress: updatedProg,
                completed: updatedProg >= qd.targetCount,
              };
            }),
          };
        }

        // Level up loop
        let lvl = next.level;
        let xp = next.xp;
        let maxEnergy = next.maxEnergy;
        let energy = next.energy;
        let leveledUp = false;
        while (xp >= xpForNextLevel(lvl)) {
          xp -= xpForNextLevel(lvl);
          lvl += 1;
          maxEnergy += 10;
          energy = maxEnergy;
          leveledUp = true;
        }
        if (leveledUp) {
          audioEngine.playLevelUp();
          addFloatingText(next.playerX, next.playerY - 18, `LEVEL UP! Lv.${lvl}`, '#4ade80');
        }
        dirtySaveRef.current = true;
        return { ...next, level: lvl, xp, maxEnergy, energy };
      });
    },
    [addFloatingText]
  );

  const addItemToInventory = (inv: InventorySlot[], itemId: string, qty: number): InventorySlot[] => {
    const next = inv.map((s) => ({ ...s }));
    const existing = next.find((s) => s.itemId === itemId);
    if (existing) {
      existing.quantity += qty;
      return next;
    }
    if (next.length >= 24) return next;
    next.push({ itemId, quantity: qty });
    return next;
  };

  const removeItemFromInventory = (inv: InventorySlot[], itemId: string, qty: number): InventorySlot[] => {
    return inv
      .map((s) => (s.itemId === itemId ? { ...s, quantity: s.quantity - qty } : s))
      .filter((s) => s.quantity > 0);
  };

  // Connect WebSocket Multiplayer Presence (fast 10Hz layer when on same instance)
  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    let closed = false;

    const connect = () => {
      if (closed) return;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        const s = saveRef.current;
        ws.send(
          JSON.stringify({
            type: 'join',
            uid: s.uid,
            displayName: s.displayName,
            characterId: s.characterId,
            level: s.level,
            serverId: s.serverId,
            x: s.playerX,
            y: s.playerY,
          })
        );
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'players:sync' && Array.isArray(msg.players)) {
            const now = Date.now();
            const nextMap = new Map<string, RemotePlayer>();
            for (const p of msg.players as RemotePlayer[]) {
              if (p.uid !== saveRef.current.uid) {
                nextMap.set(p.uid, p);
                wsLastMoveAtRef.current.set(p.uid, now);
              }
            }
            wsRemoteMapRef.current = nextMap;
            rebuildMergedRemotePlayers(true);
          } else if (msg.type === 'player:joined' && msg.player) {
            if (msg.player.uid !== saveRef.current.uid) {
              wsRemoteMapRef.current.set(msg.player.uid, msg.player);
              wsLastMoveAtRef.current.set(msg.player.uid, Date.now());
              rebuildMergedRemotePlayers(true);
            }
          } else if (msg.type === 'player:moved' && msg.player) {
            if (msg.player.uid !== saveRef.current.uid) {
              wsRemoteMapRef.current.set(msg.player.uid, msg.player);
              wsLastMoveAtRef.current.set(msg.player.uid, Date.now());
              rebuildMergedRemotePlayers(false);
            }
          } else if (msg.type === 'player:left' && msg.uid) {
            wsRemoteMapRef.current.delete(msg.uid);
            wsLastMoveAtRef.current.delete(msg.uid);
            rebuildMergedRemotePlayers(true);
          } else if (msg.type === 'chat:public' && msg.uid && msg.text) {
            chatBubblesRef.current[msg.uid === saveRef.current.uid ? '__local__' : msg.uid] = {
              text: msg.text,
              expiresAt: Date.now() + 5000,
            };
          } else if (typeof msg.type === 'string' && msg.type.startsWith('duel:')) {
            for (const listener of duelListenersRef.current) {
              listener(msg as DuelWsEvent);
            }
          }
        } catch {
          // Ignore invalid socket frame
        }
      };

      ws.onclose = () => {
        if (!closed) {
          setTimeout(connect, 3000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      wsRef.current?.close();
    };
  }, [rebuildMergedRemotePlayers]);

  // Firestore Cross-Instance Presence Sync (guarantees friends on same server see each other even across Cloud Run instances / dev & shared links)
  useEffect(() => {
    const serverId = saveRef.current.serverId;
    const selfUid = saveRef.current.uid;
    pushFirestorePresence(true);

    const unsubPresence = subscribeServerPresence(serverId, selfUid, (entries) => {
      const nextFs = new Map<string, RemotePresenceEntry>();
      const now = Date.now();
      for (const entry of entries) {
        nextFs.set(entry.uid, entry);
        // Surface cross-instance public chat bubble if newly sent within the last 8s
        if (entry.chatText && entry.chatAt > 0 && now - entry.chatAt < 8000) {
          const prevChatAt = lastFsChatAtRef.current.get(entry.uid) || 0;
          if (entry.chatAt > prevChatAt) {
            lastFsChatAtRef.current.set(entry.uid, entry.chatAt);
            chatBubblesRef.current[entry.uid] = {
              text: entry.chatText,
              expiresAt: now + 5000,
            };
          }
        }
      }
      fsRemoteMapRef.current = nextFs;
      rebuildMergedRemotePlayers(false);
    });

    const fsTimer = window.setInterval(() => {
      pushFirestorePresence(false);
    }, 2500);

    const handlePageHide = () => {
      removePlayerPresence(serverId, selfUid);
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.clearInterval(fsTimer);
      unsubPresence();
      removePlayerPresence(serverId, selfUid);
    };
  }, [pushFirestorePresence, rebuildMergedRemotePlayers]);

  // Listen for incoming 1v1 Duel Invites
  useEffect(() => {
    const serverId = saveRef.current.serverId;
    const selfUid = saveRef.current.uid;
    return subscribeIncomingDuelInvites(serverId, selfUid, (invites) => {
      setIncomingInvites(invites);
    });
  }, []);

  // Listen for response to an outgoing 1v1 Duel Invite
  useEffect(() => {
    if (!pendingInvite) return;
    const serverId = saveRef.current.serverId;
    return subscribeOutgoingDuelInvite(serverId, pendingInvite.inviteId, (inv) => {
      if (!inv) return;
      if (inv.status === 'accepted' && inv.roomId) {
        setPendingInvite(null);
        setModal({
          type: 'duel',
          initialRoom: {
            roomId: inv.roomId,
            isHost: true,
            opponent: {
              uid: inv.toProfile.uid,
              displayName: inv.toProfile.displayName,
              characterId: inv.toProfile.characterId,
              level: inv.toProfile.level,
              score: 0,
              round: 0,
              finished: false,
            },
          },
        });
      } else if (inv.status === 'declined' || inv.status === 'cancelled') {
        if (inv.status === 'declined') {
          addFloatingText(
            saveRef.current.playerX,
            saveRef.current.playerY,
            `${pendingInvite.targetName} declined the duel.`,
            '#fca5a5'
          );
        }
        setPendingInvite(null);
      }
    });
  }, [addFloatingText, pendingInvite]);

  // Listen for & atomically claim pending Coin Donations sent to this player
  useEffect(() => {
    const serverId = saveRef.current.serverId;
    const selfUid = saveRef.current.uid;
    return subscribePendingDonations(serverId, selfUid, async (donations) => {
      for (const don of donations) {
        if (claimingDonationsRef.current.has(don.donationId)) continue;
        claimingDonationsRef.current.add(don.donationId);
        const claimedAmount = await claimCoinDonation(serverId, don.donationId);
        if (claimedAmount > 0) {
          audioEngine.playCoin();
          setSave((prev) => {
            const next = { ...prev, coins: prev.coins + claimedAmount };
            dirtySaveRef.current = true;
            flushCloudSave(next);
            syncLeaderboardEntry(next).catch(() => {});
            return next;
          });
          addFloatingText(
            saveRef.current.playerX,
            saveRef.current.playerY - 12,
            `+${claimedAmount} coins from ${don.fromName}!`,
            '#fde047'
          );
          setDonationToast({
            text: `${don.fromName} sent you ${claimedAmount} coins!`,
            note: don.message || undefined,
          });
          window.setTimeout(() => setDonationToast(null), 5500);
        }
      }
    });
  }, [addFloatingText, flushCloudSave]);

  // Broadcast player movement over WebSocket at ~10Hz when moving
  useEffect(() => {
    const interval = window.setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const s = saveRef.current;
      ws.send(
        JSON.stringify({
          type: 'move',
          x: Math.round(s.playerX),
          y: Math.round(s.playerY),
          dir: playerDirRef.current,
          anim: playerAnimRef.current,
          level: s.level,
        })
      );
    }, 110);
    return () => window.clearInterval(interval);
  }, []);

  // Periodic Cloud Save every 12 seconds if dirty
  useEffect(() => {
    const saveInterval = window.setInterval(() => {
      if (dirtySaveRef.current) {
        flushCloudSave();
      }
    }, 12000);
    return () => window.clearInterval(saveInterval);
  }, [flushCloudSave]);

  // Sync player Coins & Vocabulary count to Server Leaderboard on load and every 1 minute (60s)
  useEffect(() => {
    syncLeaderboardEntry(saveRef.current).catch(() => {});
    const lbInterval = window.setInterval(() => {
      syncLeaderboardEntry(saveRef.current).catch(() => {});
    }, 60_000);
    return () => window.clearInterval(lbInterval);
  }, []);

  // Ambient Nature Audio Loop
  useEffect(() => {
    audioEngine.startAmbience(
      () => saveRef.current.timeOfDay >= 1170 || saveRef.current.timeOfDay < 340,
      () => isNearWater(saveRef.current.playerX, saveRef.current.playerY)
    );
    return () => audioEngine.stopAmbience();
  }, []);

  // Handle Eat Food [F]
  const handleEatFood = useCallback(
    (specificItemId?: string) => {
      if (sleepFadeRef.current) return;
      const s = saveRef.current;
      const equipped = s.inventory[s.equippedSlot];
      let targetItemId = specificItemId;

      if (!targetItemId && equipped && ITEMS[equipped.itemId]?.restoreEnergy) {
        targetItemId = equipped.itemId;
      }
      if (!targetItemId) {
        const firstFood = s.inventory.find((slot) => ITEMS[slot.itemId]?.restoreEnergy);
        targetItemId = firstFood?.itemId;
      }
      if (!targetItemId) {
        addFloatingText(s.playerX, s.playerY, 'No food in bag!', '#fca5a5');
        return;
      }
      const def = ITEMS[targetItemId];
      if (!def) return;

      audioEngine.playEat();
      playerAnimRef.current = 'eat';
      animTimerRef.current = 0.45;
      addFloatingText(s.playerX, s.playerY, `+${def.restoreEnergy || 0}⚡ +${def.restoreHunger || 0}🍎`, '#86efac');
      showVocabTip(def.name, def.ipa, def.vietnamese, 'Eating Food');

      setSave((prev) => {
        dirtySaveRef.current = true;
        return {
          ...prev,
          energy: Math.min(prev.maxEnergy, prev.energy + (def.restoreEnergy || 0)),
          hunger: Math.min(100, prev.hunger + (def.restoreHunger || 0)),
          health: Math.min(100, prev.health + (def.restoreHealth || 0)),
          inventory: removeItemFromInventory(prev.inventory, def.id, 1),
        };
      });
    },
    [addFloatingText, showVocabTip]
  );

  // Handle Sleep & Day Transition (allowed only during evening/night: 6:00 PM - 6:00 AM)
  const handleSleep = useCallback(() => {
    if (sleepFadeRef.current) return;
    const current = saveRef.current;
    const canSleepNow = current.timeOfDay >= 1080 || current.timeOfDay < 360;
    if (!canSleepNow) {
      addFloatingText(
        current.playerX,
        current.playerY,
        current.showVietnamese ? 'Chỉ có thể ngủ từ 6:00 PM!' : 'Can only sleep after 6:00 PM!',
        '#fde68a'
      );
      return;
    }

    const msg = current.showVietnamese
      ? `Chúc ngủ ngon... Đang sang Ngày ${current.day + 1}`
      : `Sweet Dreams... Advancing to Day ${current.day + 1}`;

    // Freeze all movement & inputs immediately while sleeping
    keysRef.current.clear();
    joyOriginRef.current = null;
    joyVecRef.current = { x: 0, y: 0 };
    animTimerRef.current = 0;
    playerAnimRef.current = 'sleep';
    sleepFadeRef.current = msg;

    audioEngine.playSleep();
    setModal({ type: 'none' });
    setSleepFade(msg);

    const nextWeatherRoll = Math.random();
    const nextWeather: WeatherType = nextWeatherRoll < 0.55 ? 'sunny' : nextWeatherRoll < 0.82 ? 'breezy' : 'rainy';

    setSave((prev) => {
      const updatedPlots = prev.gardenPlots.map((p) => {
        if (!p.cropId) return { ...p, watered: nextWeather === 'rainy' };
        const crop = CROPS[p.cropId];
        const boostedSeconds = p.watered ? p.growthSeconds + crop.growSeconds * 0.55 : p.growthSeconds + 6;
        const pct = Math.min(1, boostedSeconds / crop.growSeconds);
        const stage: 1 | 2 | 3 | 4 = pct >= 1 ? 4 : pct >= 0.65 ? 3 : pct >= 0.25 ? 2 : 1;
        return {
          ...p,
          growthSeconds: boostedSeconds,
          stage,
          watered: nextWeather === 'rainy',
        };
      });

      const nextState: PlayerSaveState = {
        ...prev,
        day: prev.day + 1,
        timeOfDay: 390, // 06:30 AM
        daysWithoutSleep: 0,
        weather: nextWeather,
        energy: prev.maxEnergy,
        hunger: Math.max(15, prev.hunger - 18),
        health: Math.min(100, prev.health + 20),
        playerX: 795,
        playerY: 1650,
        gardenPlots: updatedPlots,
      };
      flushCloudSave(nextState);
      return nextState;
    });

    if (sleepTimerRef.current !== null) {
      window.clearTimeout(sleepTimerRef.current);
    }
    sleepTimerRef.current = window.setTimeout(() => {
      sleepTimerRef.current = null;
      sleepFadeRef.current = null;
      setSleepFade(null);
      keysRef.current.clear();
      joyOriginRef.current = null;
      joyVecRef.current = { x: 0, y: 0 };
      playerAnimRef.current = 'idle';
    }, 1900);
  }, [addFloatingText, flushCloudSave]);

  useEffect(() => {
    return () => {
      if (sleepTimerRef.current !== null) {
        window.clearTimeout(sleepTimerRef.current);
      }
    };
  }, []);

  // Execute ripe crop harvest after passing the English quiz gate
  const completeHarvest = useCallback(
    (plotId: string, energyCost: number, hasScythe: boolean) => {
      const s = saveRef.current;
      const plot = s.gardenPlots.find((p) => p.id === plotId);
      if (!plot || !plot.cropId || plot.stage !== 4) return;
      const crop = CROPS[plot.cropId];
      if (!crop) return;

      const bonusYield = hasScythe ? 1 : 0;
      const totalYield = crop.harvestYield + bonusYield;
      const xpGain = crop.xpReward + (hasScythe ? 8 : 0) + 15; // +15 bonus XP for passing harvest quiz

      audioEngine.playHarvest();
      playerAnimRef.current = 'harvest';
      animTimerRef.current = 0.35;
      spawnParticles(plot.x + 34, plot.y + 34, crop.color, 12);
      addFloatingText(plot.x + 34, plot.y, `+${totalYield} ${crop.name} (+${xpGain} XP)`, '#86efac');
      showVocabTip(crop.name, crop.ipa, crop.vietnamese, 'Harvesting');

      grantXpAndQuests(
        (prev) => ({
          ...prev,
          energy: Math.max(0, prev.energy - energyCost),
          xp: prev.xp + xpGain,
          inventory: addItemToInventory(prev.inventory, crop.cropItemId, totalYield),
          gardenPlots: prev.gardenPlots.map((p) =>
            p.id === plot.id
              ? { ...p, cropId: null, growthSeconds: 0, waterReceived: 0, stage: 0, fertilized: false }
              : p
          ),
        }),
        { type: 'harvest', key: crop.id, amount: totalYield }
      );
    },
    [addFloatingText, grantXpAndQuests, showVocabTip, spawnParticles]
  );

  // Handle Space / Tool Use / Gardening / Chopping
  const handleUseToolOrAction = useCallback(() => {
    if (faintedSecondsLeft > 0 || sleepFadeRef.current || modalRef.current.type !== 'none') return;
    audioEngine.unlock();

    const s = saveRef.current;
    const equipped = s.inventory[s.equippedSlot];
    const itemDef = equipped ? ITEMS[equipped.itemId] : null;

    // 1. Check Garden Plot near player
    const plot = findTargetGardenPlot(s.playerX, s.playerY, s.gardenPlots);
    if (plot) {
      if (!plot.unlocked) {
        addFloatingText(plot.x + 34, plot.y, 'Locked! Expand at Farmhouse', '#fca5a5');
        return;
      }

      // Gate ripe crop harvest behind 1 mixed English question
      if (plot.cropId && plot.stage === 4) {
        const energyCost = itemDef?.toolKind === 'scythe' ? 2 : 3;
        if (s.energy < energyCost) {
          addFloatingText(s.playerX, s.playerY, 'Low Energy! Eat Food [F]', '#fca5a5');
          return;
        }
        setModal({
          type: 'harvest_quiz',
          plotId: plot.id,
          cropId: plot.cropId,
          energyCost,
          hasScythe: itemDef?.toolKind === 'scythe',
          question: generateHarvestQuiz(plot.cropId),
        });
        return;
      }

      // Hoe Soil
      if (itemDef?.toolKind === 'hoe') {
        if (plot.tilled) {
          addFloatingText(plot.x + 34, plot.y, 'Already tilled!', '#fde68a');
          return;
        }
        const cost = itemDef.energyCost || 3;
        if (s.energy < cost) {
          addFloatingText(s.playerX, s.playerY, 'Low Energy!', '#fca5a5');
          return;
        }
        audioEngine.playHoe();
        playerAnimRef.current = 'hoe';
        animTimerRef.current = 0.3;
        spawnParticles(plot.x + 34, plot.y + 34, '#78350f', 7);
        grantXpAndQuests((prev) => ({
          ...prev,
          energy: Math.max(0, prev.energy - cost),
          xp: prev.xp + 6,
          gardenPlots: prev.gardenPlots.map((p) => (p.id === plot.id ? { ...p, tilled: true } : p)),
        }));
        return;
      }

      // Plant Seed
      if (itemDef?.category === 'seed' && itemDef.cropId) {
        if (!plot.tilled) {
          addFloatingText(plot.x + 34, plot.y, 'Hoe soil first!', '#fca5a5');
          return;
        }
        if (plot.cropId) {
          addFloatingText(plot.x + 34, plot.y, 'Already planted!', '#fde68a');
          return;
        }
        const crop = CROPS[itemDef.cropId];
        audioEngine.playPlant();
        playerAnimRef.current = 'plant';
        animTimerRef.current = 0.3;
        spawnParticles(plot.x + 34, plot.y + 34, '#4ade80', 6);
        addFloatingText(plot.x + 34, plot.y, `Planted ${crop.name}`, '#bbf7d0');
        showVocabTip(crop.name, crop.ipa, crop.vietnamese, crop.exampleSentence);

        grantXpAndQuests(
          (prev) => ({
            ...prev,
            xp: prev.xp + 8,
            inventory: removeItemFromInventory(prev.inventory, itemDef.id, 1),
            gardenPlots: prev.gardenPlots.map((p) =>
              p.id === plot.id ? { ...p, cropId: crop.id, growthSeconds: 0, stage: 1 } : p
            ),
          }),
          { type: 'plant', key: crop.id, amount: 1 }
        );
        return;
      }

      // Water Plot
      if (itemDef?.toolKind === 'watering_can') {
        if (s.wateringCanWater <= 0) {
          addFloatingText(s.playerX, s.playerY, 'Can empty! Refill at Water Well [E]', '#7dd3fc');
          return;
        }
        const cost = itemDef.energyCost || 2;
        if (s.energy < cost) {
          addFloatingText(s.playerX, s.playerY, 'Low Energy!', '#fca5a5');
          return;
        }
        audioEngine.playWater();
        playerAnimRef.current = 'water';
        animTimerRef.current = 0.32;
        spawnParticles(plot.x + 34, plot.y + 34, '#38bdf8', 10);
        showVocabTip('Water', '/ˈwɔː.tər/', 'Nước · Tưới cây', 'Watering Garden');

        grantXpAndQuests(
          (prev) => ({
            ...prev,
            energy: Math.max(0, prev.energy - cost),
            wateringCanWater: Math.max(0, prev.wateringCanWater - 5),
            xp: prev.xp + 5,
            gardenPlots: prev.gardenPlots.map((p) => (p.id === plot.id ? { ...p, watered: true } : p)),
          }),
          { type: 'water', amount: 1 }
        );
        return;
      }

      // Fertilizer
      if (itemDef?.id === 'item_fertilizer') {
        if (!plot.tilled || plot.fertilized) return;
        audioEngine.playPlant();
        spawnParticles(plot.x + 34, plot.y + 34, '#facc15', 10);
        grantXpAndQuests((prev) => ({
          ...prev,
          xp: prev.xp + 10,
          inventory: removeItemFromInventory(prev.inventory, 'item_fertilizer', 1),
          gardenPlots: prev.gardenPlots.map((p) => (p.id === plot.id ? { ...p, fertilized: true } : p)),
        }));
        return;
      }
    }

    // 2. Check Nearby Tree for Chopping
    const tree = findNearestTree(s.playerX, s.playerY, treesRef.current);
    if (tree) {
      if (itemDef?.toolKind !== 'axe') {
        addFloatingText(tree.x, tree.y - 30, 'Equip Axe to chop!', '#fde68a');
        return;
      }
      const cost = itemDef.energyCost || 5;
      if (s.energy < cost) {
        addFloatingText(s.playerX, s.playerY, 'Low Energy! Eat Food [F]', '#fca5a5');
        return;
      }
      const dmg = itemDef.power || 20;
      tree.hp = Math.max(0, tree.hp - dmg);
      tree.shakeTimer = 0.28;

      audioEngine.playChop();
      playerAnimRef.current = 'chop';
      animTimerRef.current = 0.28;
      spawnParticles(tree.x, tree.y - 16, '#86efac', 9);
      showVocabTip('Tree', '/triː/', 'Cây · Wood (Gỗ)', 'Chopping Timber');

      if (tree.hp <= 0) {
        tree.regrowTimer = 85;
        const woodGain = tree.kind === 'pine' ? 4 : 3;
        const branchGain = 2;
        const fruitItem =
          tree.kind === 'apple'
            ? 'crop_apple'
            : tree.kind === 'orange'
              ? 'crop_orange'
              : tree.kind === 'banana'
                ? 'crop_banana'
                : null;

        addFloatingText(tree.x, tree.y - 25, `+${woodGain} Wood, +${branchGain} Branch`, '#fde047');

        grantXpAndQuests(
          (prev) => {
            let inv = addItemToInventory(prev.inventory, 'res_wood', woodGain);
            inv = addItemToInventory(inv, 'res_branch', branchGain);
            if (fruitItem) inv = addItemToInventory(inv, fruitItem, 1);
            return {
              ...prev,
              energy: Math.max(0, prev.energy - cost),
              xp: prev.xp + 28,
              inventory: inv,
            };
          },
          { type: 'chop', amount: 1 }
        );
      } else {
        setSave((prev) => ({ ...prev, energy: Math.max(0, prev.energy - cost) }));
      }
      return;
    }

    // 3. Check Nearby Stone / Branch Resource Node
    const resNode = findNearestResourceNode(s.playerX, s.playerY, resourcesRef.current);
    if (resNode) {
      if (resNode.kind === 'stone' && itemDef?.toolKind !== 'shovel' && itemDef?.toolKind !== 'axe') {
        addFloatingText(resNode.x, resNode.y - 18, 'Equip Shovel or Axe!', '#fde68a');
        return;
      }
      const cost = 3;
      if (s.energy < cost) {
        addFloatingText(s.playerX, s.playerY, 'Low Energy!', '#fca5a5');
        return;
      }
      audioEngine.playChop();
      playerAnimRef.current = 'hoe';
      animTimerRef.current = 0.25;
      resNode.hp -= 25;
      spawnParticles(resNode.x, resNode.y, resNode.kind === 'stone' ? '#94a3b8' : '#78350f', 7);

      if (resNode.hp <= 0) {
        resNode.regrowTimer = 50;
        const itemId = resNode.kind === 'stone' ? 'res_stone' : 'res_branch';
        const qty = resNode.kind === 'stone' ? 2 : 2;
        addFloatingText(resNode.x, resNode.y - 16, `+${qty} ${resNode.kind === 'stone' ? 'Stone' : 'Branch'}`, '#e2e8f0');
        grantXpAndQuests((prev) => ({
          ...prev,
          energy: Math.max(0, prev.energy - cost),
          xp: prev.xp + 12,
          inventory: addItemToInventory(prev.inventory, itemId, qty),
        }));
      }
      return;
    }

    // 4. Water Well refill fallback if pressing Space near Well
    if (Math.hypot(s.playerX - WATER_WELL.x, s.playerY - WATER_WELL.y) < 88) {
      audioEngine.playWater();
      setSave((prev) => ({ ...prev, wateringCanWater: 100 }));
      addFloatingText(WATER_WELL.x, WATER_WELL.y - 30, 'Watering Can Refilled!', '#7dd3fc');
    }
  }, [addFloatingText, faintedSecondsLeft, grantXpAndQuests, showVocabTip, spawnParticles]);

  // Handle E Interact
  const handleInteract = useCallback(() => {
    if (faintedSecondsLeft > 0 || sleepFadeRef.current || modalRef.current.type !== 'none') return;
    audioEngine.unlock();
    const s = saveRef.current;
    const target = findNearestInteractable(s.playerX, s.playerY);
    if (!target) {
      handleUseToolOrAction();
      return;
    }

    if (target.kind === 'well') {
      audioEngine.playWater();
      setSave((prev) => ({ ...prev, wateringCanWater: 100 }));
      addFloatingText(WATER_WELL.x, WATER_WELL.y - 30, 'Refilled Water (100%)', '#7dd3fc');
      return;
    }

    if (target.kind === 'shipping_bin') {
      setModal({ type: 'shop', shopId: 'shipping_bin' });
      return;
    }

    if (target.kind === 'npc') {
      setModal({ type: 'npc', npc: target.npc });
      grantXpAndQuests((prev) => prev, { type: 'talk_npc', key: target.npc.id, amount: 1 });
      return;
    }

    if (target.kind === 'building') {
      const b = target.building;
      if (b.kind === 'player_house') {
        setModal({ type: 'house_upgrade' });
      } else if (b.kind === 'shop' && b.shopId) {
        setModal({ type: 'shop', shopId: b.shopId });
      } else if (b.kind === 'english_house' && b.topicId) {
        showVocabTip(b.name, b.subtitle || 'English House', b.nameVi, 'Entered Themed House');
        setModal({ type: 'english', topicId: b.topicId });
        grantXpAndQuests((prev) => prev, { type: 'visit_house', key: b.id, amount: 1 });
      } else if (b.kind === 'landmark') {
        addFloatingText(b.doorX, b.doorY - 30, `Discovered ${b.name}! +25 XP`, '#fde047');
        grantXpAndQuests((prev) => ({
          ...prev,
          xp: prev.xp + (prev.discoveredAreas.includes(b.id) ? 0 : 25),
          discoveredAreas: prev.discoveredAreas.includes(b.id) ? prev.discoveredAreas : [...prev.discoveredAreas, b.id],
        }));
      }
    }
  }, [addFloatingText, faintedSecondsLeft, grantXpAndQuests, handleUseToolOrAction, showVocabTip]);

  // Keyboard Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = e.key.toLowerCase();
      if (sleepFadeRef.current) {
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
          e.preventDefault();
        }
        return;
      }

      keysRef.current.add(key);

      if (e.key === 'Escape') {
        setModal({ type: 'none' });
        setShowPublicChatBar(false);
        return;
      }

      if (modalRef.current.type !== 'none') return;

      if (key === ' ') {
        e.preventDefault();
        handleUseToolOrAction();
      } else if (key === 'e') {
        e.preventDefault();
        handleInteract();
      } else if (key === 'i') {
        setModal({ type: 'inventory' });
      } else if (key === 'm') {
        setModal({ type: 'map' });
      } else if (key === 'q') {
        setModal({ type: 'quests' });
      } else if (key === 'l') {
        setModal({ type: 'english', topicId: null });
      } else if (key === 'f') {
        handleEatFood();
      } else if (key === 't') {
        const npc = findNearestNpc(saveRef.current.playerX, saveRef.current.playerY);
        if (npc) {
          setModal({ type: 'npc', npc });
          grantXpAndQuests((prev) => prev, { type: 'talk_npc', key: npc.id, amount: 1 });
        } else {
          addFloatingText(saveRef.current.playerX, saveRef.current.playerY, 'Walk closer to an NPC!', '#fde68a');
        }
      } else if (/^[1-8]$/.test(key)) {
        const slotIdx = Number(key) - 1;
        setSave((prev) => ({ ...prev, equippedSlot: slotIdx }));
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    const onBlur = () => {
      keysRef.current.clear();
      joyOriginRef.current = null;
      joyVecRef.current = { x: 0, y: 0 };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [addFloatingText, grantXpAndQuests, handleEatFood, handleInteract, handleUseToolOrAction]);

  // Insomnia Fainting 30s Countdown Timer
  useEffect(() => {
    if (faintedSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setFaintedSecondsLeft((sec) => {
        if (sec <= 1) {
          // Revive safely with 0 daysWithoutSleep so player cannot faint immediately again!
          setSave((prev) => ({
            ...prev,
            energy: Math.round(prev.maxEnergy * 0.45),
            hunger: Math.max(25, prev.hunger),
            health: Math.max(45, prev.health),
            daysWithoutSleep: 0,
            playerX: 795,
            playerY: 1650,
          }));
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [faintedSecondsLeft]);

  // 1-Second Simulation Tick (Day/Night, Crop Growth, Hunger, Tree Regrow)
  useEffect(() => {
    const tick = window.setInterval(() => {
      if (faintedSecondsLeft > 0 || sleepFadeRef.current) return;

      // Update tree & resource regrow timers
      for (const t of treesRef.current) {
        if (t.regrowTimer > 0) {
          t.regrowTimer = Math.max(0, t.regrowTimer - 1);
          if (t.regrowTimer === 0) t.hp = t.maxHp;
        }
      }
      for (const r of resourcesRef.current) {
        if (r.regrowTimer > 0) {
          r.regrowTimer = Math.max(0, r.regrowTimer - 1);
          if (r.regrowTimer === 0) r.hp = r.maxHp;
        }
      }

      setSave((prev) => {
        let nextTime = prev.timeOfDay + 5; // 5 game-minutes per real second (24h = ~4.8m)
        let nextDay = prev.day;
        let nextDaysNoSleep = prev.daysWithoutSleep;
        let nextWeather = prev.weather;

        if (nextTime >= 1440) {
          nextTime -= 1440;
          nextDay += 1;
          nextDaysNoSleep += 1;
          const r = Math.random();
          nextWeather = r < 0.55 ? 'sunny' : r < 0.82 ? 'breezy' : 'rainy';
        }

        // Check Insomnia fainting (2 consecutive days without sleep)
        if (nextDaysNoSleep >= 2) {
          setFaintedSecondsLeft(30);
          return {
            ...prev,
            day: nextDay,
            timeOfDay: nextTime,
            daysWithoutSleep: 0,
            coins: Math.max(0, prev.coins - 15),
            energy: 0,
          };
        }

        // Hunger & Energy regeneration
        const nextHunger = Math.max(0, prev.hunger - 0.14);
        const energyRegen = nextHunger < 20 ? 0.18 : 0.7;
        const nextEnergy =
          playerAnimRef.current === 'idle' ? Math.min(prev.maxEnergy, prev.energy + energyRegen) : prev.energy;
        const nextHealth = nextHunger <= 5 ? Math.max(5, prev.health - 0.25) : prev.health;

        // Crop real-time growth
        const nextPlots = prev.gardenPlots.map((p) => {
          const isWatered = p.watered || nextWeather === 'rainy';
          if (!p.cropId) return isWatered && !p.watered ? { ...p, watered: true } : p;
          if (p.stage >= 4) return p;
          const crop = CROPS[p.cropId];
          const speedMult = (isWatered ? 1 : 0.15) * (p.fertilized ? 2 : 1);
          const nextGrowth = p.growthSeconds + speedMult;
          const ratio = Math.min(1, nextGrowth / crop.growSeconds);
          const nextStage: 1 | 2 | 3 | 4 = ratio >= 1 ? 4 : ratio >= 0.65 ? 3 : ratio >= 0.25 ? 2 : 1;
          return {
            ...p,
            watered: isWatered,
            growthSeconds: nextGrowth,
            stage: nextStage,
          };
        });

        // Zone Discovery XP check
        let nextDiscovered = prev.discoveredAreas;
        let bonusXp = 0;
        for (const z of EXPLORATION_ZONES) {
          if (!nextDiscovered.includes(z.id) && Math.hypot(prev.playerX - z.x, prev.playerY - z.y) < z.radius) {
            nextDiscovered = [...nextDiscovered, z.id];
            bonusXp += 25;
            addFloatingText(prev.playerX, prev.playerY - 22, `Explored ${z.name}! +25 XP`, '#fde047');
          }
        }

        return {
          ...prev,
          day: nextDay,
          timeOfDay: nextTime,
          daysWithoutSleep: nextDaysNoSleep,
          weather: nextWeather,
          hunger: nextHunger,
          energy: nextEnergy,
          health: nextHealth,
          gardenPlots: nextPlots,
          discoveredAreas: nextDiscovered,
          xp: prev.xp + bonusXp,
        };
      });
    }, 1000);

    return () => window.clearInterval(tick);
  }, [addFloatingText, faintedSecondsLeft]);

  // 60FPS Game Loop (Movement + Canvas Render + Minimap Render)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const canvas = canvasRef.current;
      if (canvas) {
        if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
          canvas.width = canvas.clientWidth;
          canvas.height = canvas.clientHeight;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const s = saveRef.current;
          let mx = joyVecRef.current.x;
          let my = joyVecRef.current.y;

          if (modalRef.current.type === 'none' && faintedSecondsLeft === 0 && !sleepFadeRef.current) {
            const keys = keysRef.current;
            if (keys.has('w') || keys.has('arrowup')) my -= 1;
            if (keys.has('s') || keys.has('arrowdown')) my += 1;
            if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
            if (keys.has('d') || keys.has('arrowright')) mx += 1;
          } else {
            mx = 0;
            my = 0;
          }

          if (animTimerRef.current > 0) {
            animTimerRef.current = Math.max(0, animTimerRef.current - dt);
            if (animTimerRef.current === 0) playerAnimRef.current = 'idle';
          }

          for (const t of treesRef.current) {
            if (t.shakeTimer > 0) t.shakeTimer = Math.max(0, t.shakeTimer - dt);
          }

          // Update Particles & Floating Text
          particlesRef.current = particlesRef.current
            .map((p) => ({
              ...p,
              x: p.x + p.vx * dt,
              y: p.y + p.vy * dt,
              life: p.life - dt,
            }))
            .filter((p) => p.life > 0);

          floatingTextsRef.current = floatingTextsRef.current
            .map((ft) => ({ ...ft, y: ft.y - 26 * dt, life: ft.life - dt }))
            .filter((ft) => ft.life > 0);

          const mag = Math.hypot(mx, my);
          if (mag > 0.05) {
            const nx = mx / Math.max(1, mag);
            const ny = my / Math.max(1, mag);
            const sprinting = keysRef.current.has('shift') && s.energy > 4;
            const speed = sprinting ? 305 : 195;

            if (Math.abs(nx) > Math.abs(ny)) {
              playerDirRef.current = nx < 0 ? 'left' : 'right';
            } else {
              playerDirRef.current = ny < 0 ? 'up' : 'down';
            }

            if (animTimerRef.current <= 0) {
              playerAnimRef.current = sprinting ? 'run' : 'walk';
            }

            const moved = moveWithCollision(
              s.playerX,
              s.playerY,
              nx * speed * dt,
              ny * speed * dt,
              treesRef.current,
              resourcesRef.current
            );

            if (moved.x !== s.playerX || moved.y !== s.playerY) {
              dirtySaveRef.current = true;
              setSave((prev) => ({
                ...prev,
                playerX: moved.x,
                playerY: moved.y,
                energy: sprinting ? Math.max(0, prev.energy - 3.5 * dt) : prev.energy,
              }));
            }
          } else if (animTimerRef.current <= 0) {
            playerAnimRef.current = sleepFadeRef.current ? 'sleep' : faintedSecondsLeft > 0 ? 'fainted' : 'idle';
          }

          const targetPlot = findTargetGardenPlot(s.playerX, s.playerY, s.gardenPlots);
          const nearbyTarget = findNearestInteractable(s.playerX, s.playerY);

          const lerpFactor = Math.min(1, dt * 10);
          const smoothRemotes = remotePlayersRef.current.map((rp) => {
            const cur = remoteRenderPosRef.current.get(rp.uid);
            if (!cur || Math.hypot(rp.x - cur.x, rp.y - cur.y) > 400) {
              remoteRenderPosRef.current.set(rp.uid, { x: rp.x, y: rp.y });
              return rp;
            }
            const nx = cur.x + (rp.x - cur.x) * lerpFactor;
            const ny = cur.y + (rp.y - cur.y) * lerpFactor;
            cur.x = nx;
            cur.y = ny;
            return { ...rp, x: nx, y: ny };
          });

          renderGameWorld(ctx, canvas.width, canvas.height, {
            playerX: s.playerX,
            playerY: s.playerY,
            playerDir: playerDirRef.current,
            playerAnim: playerAnimRef.current,
            animTimer: animTimerRef.current,
            displayName: s.displayName,
            characterId: s.characterId,
            level: s.level,
            timeOfDay: s.timeOfDay,
            weather: s.weather,
            gardenPlots: s.gardenPlots,
            targetPlotId: targetPlot?.id || null,
            trees: treesRef.current,
            resources: resourcesRef.current,
            remotePlayers: smoothRemotes,
            particles: particlesRef.current,
            floatingTexts: floatingTextsRef.current,
            nearbyTarget,
            frameTime: ts / 1000,
            chatBubbles: chatBubblesRef.current,
          });
        }
      }

      const mm = minimapRef.current;
      if (mm) {
        const mctx = mm.getContext('2d');
        if (mctx) {
          renderMinimap(mctx, mm.width, mm.height, saveRef.current.playerX, saveRef.current.playerY, remotePlayersRef.current);
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [faintedSecondsLeft]);

  // Shop Buy / Sell Handlers
  const handleBuyItem = (itemId: string, qty: number) => {
    const def = ITEMS[itemId];
    if (!def) return;
    const totalCost = def.buyPrice * qty;
    if (save.coins < totalCost || save.level < def.unlockLevel) return;

    audioEngine.playCoin();
    showVocabTip(def.name, def.ipa, def.vietnamese, `Bought ${qty}× ${def.name}`);
    setSave((prev) => {
      const next: PlayerSaveState = {
        ...prev,
        coins: prev.coins - totalCost,
        wateringCanLevel: itemId === 'tool_can_2' ? 2 : prev.wateringCanLevel,
        inventory: addItemToInventory(prev.inventory, itemId, qty),
      };
      flushCloudSave(next);
      return next;
    });
  };

  const handleSellItem = (itemId: string, qty: number) => {
    const def = ITEMS[itemId];
    if (!def) return;
    const earn = def.sellPrice * qty;
    audioEngine.playCoin();
    showVocabTip(def.name, def.ipa, def.vietnamese, `Sold for +${earn} Coins`);
    setSave((prev) => {
      const next: PlayerSaveState = {
        ...prev,
        coins: prev.coins + earn,
        inventory: removeItemFromInventory(prev.inventory, itemId, qty),
      };
      flushCloudSave(next);
      return next;
    });
  };

  const handleClaimQuest = (questId: string) => {
    const qd = QUEST_DEFS.find((q) => q.id === questId);
    if (!qd) return;
    audioEngine.playLevelUp();
    grantXpAndQuests((prev) => {
      let inv = prev.inventory;
      if (qd.rewardItemId) inv = addItemToInventory(inv, qd.rewardItemId, qd.rewardItemQty || 1);
      const next: PlayerSaveState = {
        ...prev,
        coins: prev.coins + qd.rewardCoins,
        xp: prev.xp + qd.rewardXp,
        inventory: inv,
        quests: prev.quests.map((q) => (q.questId === questId ? { ...q, claimed: true } : q)),
      };
      flushCloudSave(next);
      return next;
    });
  };

  const handleExpandGarden = () => {
    const s = saveRef.current;
    const tier = s.gardenTier;
    const quizFee = tier * 30;
    const buyCoinCost = tier * 90;
    const woodCost = tier * 6;
    const woodQty = s.inventory.find((slot) => slot.itemId === 'res_wood')?.quantity || 0;
    if (tier >= 4 || s.coins < quizFee + buyCoinCost || woodQty < woodCost) {
      addFloatingText(
        s.playerX,
        s.playerY,
        s.showVietnamese ? 'Không đủ xu hoặc gỗ!' : 'Not enough coins or wood!',
        '#fca5a5'
      );
      return;
    }

    audioEngine.playCoin();
    setSave((prev) => {
      const next: PlayerSaveState = {
        ...prev,
        coins: Math.max(0, prev.coins - quizFee),
      };
      dirtySaveRef.current = true;
      flushCloudSave(next);
      return next;
    });
    addFloatingText(
      s.playerX,
      s.playerY,
      s.showVietnamese ? `-${quizFee} xu (phí thi mở rộng)` : `-${quizFee}c (expansion quiz fee)`,
      '#fde68a'
    );
    setModal({
      type: 'expand_quiz',
      targetTier: tier + 1,
      quizFee,
      buyCoinCost,
      woodCost,
      question: generateExpandGardenQuiz(tier + 1),
    });
  };

  const completeExpandGarden = useCallback(
    (targetTier: number, buyCoinCost: number, woodCost: number) => {
      const unlockedCount = targetTier === 2 ? 20 : targetTier === 3 ? 28 : 36;
      let expanded = false;
      setSave((prev) => {
        const woodQty = prev.inventory.find((slot) => slot.itemId === 'res_wood')?.quantity || 0;
        if (prev.gardenTier >= targetTier || prev.coins < buyCoinCost || woodQty < woodCost) {
          return prev;
        }
        expanded = true;
        const next: PlayerSaveState = {
          ...prev,
          coins: prev.coins - buyCoinCost,
          gardenTier: targetTier,
          inventory: removeItemFromInventory(prev.inventory, 'res_wood', woodCost),
          gardenPlots: prev.gardenPlots.map((p, idx) => (idx < unlockedCount ? { ...p, unlocked: true } : p)),
        };
        dirtySaveRef.current = true;
        flushCloudSave(next);
        syncLeaderboardEntry(next).catch(() => {});
        return next;
      });

      if (expanded) {
        audioEngine.playLevelUp();
        const s = saveRef.current;
        addFloatingText(
          s.playerX,
          s.playerY,
          s.showVietnamese ? `Đã mở rộng vườn Tầng ${targetTier}! (+8 ô)` : `Garden Expanded to Tier ${targetTier}! (+8 plots)`,
          '#86efac'
        );
      }
    },
    [addFloatingText, flushCloudSave]
  );

  const handleUpgradeHouse = () => {
    const lvl = save.houseUpgrades;
    const coinCost = (lvl + 1) * 160;
    const woodCost = (lvl + 1) * 10;
    const stoneCost = (lvl + 1) * 6;
    const woodQty = save.inventory.find((s) => s.itemId === 'res_wood')?.quantity || 0;
    const stoneQty = save.inventory.find((s) => s.itemId === 'res_stone')?.quantity || 0;
    if (lvl >= 3 || save.coins < coinCost || woodQty < woodCost || stoneQty < stoneCost) return;

    audioEngine.playLevelUp();
    setSave((prev) => {
      let inv = removeItemFromInventory(prev.inventory, 'res_wood', woodCost);
      inv = removeItemFromInventory(inv, 'res_stone', stoneCost);
      const next: PlayerSaveState = {
        ...prev,
        coins: prev.coins - coinCost,
        houseUpgrades: lvl + 1,
        maxEnergy: prev.maxEnergy + 25,
        energy: prev.maxEnergy + 25,
        inventory: inv,
      };
      flushCloudSave(next);
      return next;
    });
  };

  const sendPublicChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = publicChatInput.trim();
    if (!text) return;
    const now = Date.now();
    chatBubblesRef.current['__local__'] = { text, expiresAt: now + 5000 };
    localChatRef.current = { text, chatAt: now };
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat', text }));
    }
    pushFirestorePresence(true);
    setPublicChatInput('');
    setShowPublicChatBar(false);
  };

  const formatGameTime = (minutes: number) => {
    const h24 = Math.floor(minutes / 60) % 24;
    const m = Math.floor(minutes % 60);
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  };

  const xpNeeded = xpForNextLevel(save.level);
  const xpPct = Math.min(100, Math.round((save.xp / xpNeeded) * 100));
  const energyPct = Math.min(100, Math.round((save.energy / save.maxEnergy) * 100));
  const hungerPct = Math.min(100, Math.round(save.hunger));
  const healthPct = Math.min(100, Math.round(save.health));
  const isNight = save.timeOfDay >= 1170 || save.timeOfDay < 340;
  const serverName = SERVERS.find((s) => s.id === save.serverId)?.name || save.serverId;
  const equippedItem = save.inventory[save.equippedSlot] ? ITEMS[save.inventory[save.equippedSlot].itemId] : null;
  const nearbyNow = findNearestInteractable(save.playerX, save.playerY);
  const completedClaimableQuests = save.quests.filter((q) => q.completed && !q.claimed).length;

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas && modalRef.current.type === 'none' && !sleepFadeRef.current) {
      const rect = canvas.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;
      const s = saveRef.current;
      const camX = Math.max(0, Math.min(WORLD_WIDTH - canvas.width, s.playerX - canvas.width / 2));
      const camY = Math.max(0, Math.min(WORLD_HEIGHT - canvas.height, s.playerY - canvas.height / 2));
      const worldX = clickX + camX;
      const worldY = clickY + camY;

      let clickedPlayer: RemotePlayer | null = null;
      let bestDist = 46;
      for (const rp of remotePlayersRef.current) {
        if (rp.inPrivateGarden) continue;
        const pos = remoteRenderPosRef.current.get(rp.uid) || { x: rp.x, y: rp.y };
        const d = Math.hypot(worldX - pos.x, worldY - (pos.y - 12));
        if (d < bestDist) {
          bestDist = d;
          clickedPlayer = rp;
        }
      }
      if (clickedPlayer) {
        setModal({ type: 'player_profile', player: clickedPlayer });
        return;
      }
    }
    handleUseToolOrAction();
  };

  const handleAcceptInvite = async (invite: DuelInviteRecord) => {
    setRespondingInviteId(invite.inviteId);
    try {
      const roomId = await acceptDuelInvite(invite);
      setIncomingInvites((prev) => prev.filter((i) => i.inviteId !== invite.inviteId));
      setModal({
        type: 'duel',
        initialRoom: {
          roomId,
          isHost: false,
          opponent: {
            uid: invite.fromProfile.uid,
            displayName: invite.fromProfile.displayName,
            characterId: invite.fromProfile.characterId,
            level: invite.fromProfile.level,
            score: 0,
            round: 0,
            finished: false,
          },
        },
      });
    } catch (err) {
      console.error('Accept invite error:', err);
    } finally {
      setRespondingInviteId(null);
    }
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0c1610]">
      {/* Main 2D Game Canvas */}
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        className="w-full h-full block cursor-crosshair pixelated"
      />

      {/* Incoming Duel Invite Notification */}
      {incomingInvites.length > 0 && modal.type !== 'duel' && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-md bg-[#162235]/95 backdrop-blur-md border border-indigo-400/70 rounded-2xl p-3.5 shadow-2xl flex items-center justify-between gap-3 pointer-events-auto">
          <div className="flex items-center gap-2.5 min-w-0">
            <Swords className="w-5 h-5 text-indigo-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">
                {incomingInvites[0].fromProfile.displayName} {save.showVietnamese ? 'thách đấu 1v1!' : 'challenged you!'}
              </p>
              <p className="text-[11px] text-indigo-200 truncate">{incomingInvites[0].topic}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={respondingInviteId === incomingInvites[0].inviteId}
              onClick={() => handleAcceptInvite(incomingInvites[0])}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
            >
              {save.showVietnamese ? 'Nhận' : 'Accept'}
            </button>
            <button
              type="button"
              onClick={() => {
                const inv = incomingInvites[0];
                setIncomingInvites((prev) => prev.filter((i) => i.inviteId !== inv.inviteId));
                declineOrCancelDuelInvite(save.serverId, inv.inviteId, 'declined');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-stone-200 text-xs"
            >
              {save.showVietnamese ? 'Từ chối' : 'Decline'}
            </button>
          </div>
        </div>
      )}

      {/* Outgoing Duel Invite Waiting Pill */}
      {pendingInvite && modal.type !== 'duel' && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 bg-[#132219]/95 border border-indigo-400/60 rounded-xl px-4 py-2 shadow-xl flex items-center gap-3 text-xs pointer-events-auto">
          <Swords className="w-4 h-4 text-indigo-300 animate-pulse" />
          <span className="text-stone-200">
            {save.showVietnamese
              ? `Đang chờ ${pendingInvite.targetName} chấp nhận...`
              : `Waiting for ${pendingInvite.targetName}...`}
          </span>
          <button
            type="button"
            onClick={() => {
              declineOrCancelDuelInvite(save.serverId, pendingInvite.inviteId, 'cancelled');
              setPendingInvite(null);
            }}
            className="text-rose-300 hover:text-rose-200 font-semibold underline"
          >
            {save.showVietnamese ? 'Hủy' : 'Cancel'}
          </button>
        </div>
      )}

      {/* Received Coin Donation Toast */}
      {donationToast && (
        <div className="absolute top-36 left-1/2 -translate-x-1/2 z-30 bg-amber-950/95 border border-amber-400/80 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-3 text-xs pointer-events-none">
          <Gift className="w-5 h-5 text-amber-300 shrink-0" />
          <div>
            <p className="font-bold text-amber-200">{donationToast.text}</p>
            {donationToast.note && <p className="text-stone-200 italic">"{donationToast.note}"</p>}
          </div>
        </div>
      )}

      {/* TOP-LEFT HUD: Avatar, Level, XP, Energy, Hunger, Health */}
      <div className="absolute top-3 left-3 z-20 bg-[#122219]/90 backdrop-blur-md border border-emerald-800/60 rounded-2xl p-3 shadow-xl w-[260px] sm:w-[290px] pointer-events-auto">
        <div className="flex items-center gap-3 mb-2.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-700/40 border border-emerald-400/50 flex items-center justify-center font-display font-bold text-lg text-amber-200 shrink-0">
            {save.displayName.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-white truncate">{save.displayName}</span>
              <span className="text-xs font-mono-num font-bold text-amber-300 shrink-0">Lv.{save.level}</span>
            </div>
            <div className="mt-1 w-full h-1.5 rounded-full bg-[#09120c] overflow-hidden">
              <div className="h-full bg-amber-400 transition-all" style={{ width: `${xpPct}%` }} />
            </div>
            <p className="text-[10px] font-mono-num text-stone-400 mt-0.5">
              XP {save.xp}/{xpNeeded} · {isInsidePrivateGarden(save.playerX, save.playerY) ? 'Private Garden' : 'Public World'}
            </p>
          </div>
        </div>

        <div className="space-y-1.5 text-[11px] font-mono-num">
          {/* Energy */}
          <div className="flex items-center gap-2">
            <Zap className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
            <div className="flex-1 h-2 rounded-full bg-[#09120c] overflow-hidden">
              <div className="h-full bg-yellow-400 transition-all" style={{ width: `${energyPct}%` }} />
            </div>
            <span className="w-12 text-right text-stone-200">{Math.round(save.energy)}/{save.maxEnergy}</span>
          </div>
          {/* Hunger */}
          <div className="flex items-center gap-2">
            <Utensils className="w-3.5 h-3.5 text-orange-400 shrink-0" />
            <div className="flex-1 h-2 rounded-full bg-[#09120c] overflow-hidden">
              <div className="h-full bg-orange-400 transition-all" style={{ width: `${hungerPct}%` }} />
            </div>
            <span className="w-12 text-right text-stone-200">{Math.round(save.hunger)}%</span>
          </div>
          {/* Health */}
          <div className="flex items-center gap-2">
            <Heart className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <div className="flex-1 h-2 rounded-full bg-[#09120c] overflow-hidden">
              <div className="h-full bg-rose-500 transition-all" style={{ width: `${healthPct}%` }} />
            </div>
            <span className="w-12 text-right text-stone-200">{Math.round(save.health)}%</span>
          </div>
        </div>
      </div>

      {/* TOP-RIGHT HUD: Coins, Time, Weather, Minimap */}
      <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2 pointer-events-auto">
        <div className="bg-[#122219]/90 backdrop-blur-md border border-emerald-800/60 rounded-2xl px-3.5 py-2.5 shadow-xl flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 font-mono-num font-bold text-amber-300">
            <Coins className="w-4 h-4" />
            <span>{save.coins}</span>
          </div>
          <div className="flex items-center gap-1.5 text-stone-200 font-mono-num">
            {isNight ? <Moon className="w-3.5 h-3.5 text-indigo-300" /> : <Sun className="w-3.5 h-3.5 text-amber-300" />}
            <span>Day {save.day} · {formatGameTime(save.timeOfDay)}</span>
          </div>
          <div className="hidden sm:flex items-center gap-1 text-sky-200 capitalize">
            {save.weather === 'rainy' ? (
              <CloudRain className="w-3.5 h-3.5 text-sky-400" />
            ) : save.weather === 'breezy' ? (
              <Wind className="w-3.5 h-3.5 text-teal-300" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span>{save.weather}</span>
          </div>
        </div>

        {/* Minimap */}
        <button
          type="button"
          onClick={() => setModal({ type: 'map' })}
          title="Open Full World Map [M]"
          className="hidden sm:block bg-[#122219]/90 border border-emerald-800/70 rounded-xl p-1.5 shadow-xl hover:border-emerald-400 transition-colors"
        >
          <canvas ref={minimapRef} width={168} height={128} className="rounded-sm block pixelated" />
          <div className="mt-1 flex items-center justify-between px-1 text-[10px] text-stone-300">
            <span className="truncate max-w-[95px]">{serverName}</span>
            <span className="font-mono-num text-emerald-300">{remotePlayersState.length + 1} online</span>
          </div>
        </button>
      </div>

      {/* Contextual English Learning Vocabulary Banner */}
      {vocabBanner && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 hidden md:flex items-center gap-3 bg-[#122219]/95 border border-emerald-600/70 rounded-xl px-4 py-2 shadow-xl">
          <button
            type="button"
            onClick={() => speakEnglishWord(vocabBanner.word)}
            className="p-1.5 rounded-lg bg-emerald-700/60 text-emerald-200 hover:text-white"
            title="Pronounce"
          >
            <Volume2 className="w-4 h-4" />
          </button>
          <div className="text-xs">
            <span className="font-bold text-white">{vocabBanner.word}</span>{' '}
            <span className="font-mono-num text-emerald-300">{vocabBanner.ipa}</span>
            {save.showVietnamese && <span className="text-amber-300"> · {vocabBanner.vietnamese}</span>}
            <p className="text-[11px] text-stone-300">{vocabBanner.context}</p>
          </div>
        </div>
      )}

      {/* Nearby Contextual Prompt */}
      {nearbyNow && modal.type === 'none' && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
          <button
            type="button"
            onClick={handleInteract}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xl border border-emerald-400/60 flex items-center gap-2"
          >
            <span>
              {nearbyNow.kind === 'building'
                ? `[E] Enter ${nearbyNow.building.name}`
                : nearbyNow.kind === 'npc'
                  ? `[T] Talk to ${nearbyNow.npc.name} (AI)`
                  : nearbyNow.kind === 'well'
                    ? '[E] Refill Watering Can'
                    : '[E] Open Sell Crate'}
            </span>
          </button>
        </div>
      )}

      {/* Public Chat Input Bar */}
      {showPublicChatBar && (
        <form
          onSubmit={sendPublicChat}
          className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 flex gap-2 bg-[#122219]/95 border border-emerald-700/70 rounded-xl p-2 shadow-2xl w-[320px] sm:w-[400px]"
        >
          <input
            type="text"
            autoFocus
            value={publicChatInput}
            onChange={(e) => setPublicChatInput(e.target.value)}
            maxLength={100}
            placeholder={`Say hello on ${serverName}...`}
            className="flex-1 px-3 py-1.5 rounded-lg bg-[#09120c] border border-emerald-800/60 text-xs text-white focus:outline-none"
          />
          <button type="submit" className="px-3 py-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white">
            Send
          </button>
        </form>
      )}

      {/* Mobile Touch Virtual Joystick & Action Buttons */}
      <div className="md:hidden absolute bottom-24 left-4 z-20">
        <div
          onTouchStart={(e) => {
            const touch = e.touches[0];
            joyOriginRef.current = { x: touch.clientX, y: touch.clientY };
          }}
          onTouchMove={(e) => {
            if (!joyOriginRef.current) return;
            const touch = e.touches[0];
            const dx = touch.clientX - joyOriginRef.current.x;
            const dy = touch.clientY - joyOriginRef.current.y;
            const dist = Math.hypot(dx, dy);
            const clamp = Math.min(36, dist);
            const ang = Math.atan2(dy, dx);
            joyVecRef.current = dist > 5 ? { x: (Math.cos(ang) * clamp) / 36, y: (Math.sin(ang) * clamp) / 36 } : { x: 0, y: 0 };
          }}
          onTouchEnd={() => {
            joyOriginRef.current = null;
            joyVecRef.current = { x: 0, y: 0 };
          }}
          className="w-24 h-24 rounded-full bg-[#122219]/75 border-2 border-emerald-700/60 flex items-center justify-center touch-none"
        >
          <span className="text-[11px] font-semibold text-emerald-200/80">MOVE</span>
        </div>
      </div>

      <div className="md:hidden absolute bottom-24 right-4 z-20 flex flex-col gap-2">
        <button
          type="button"
          onClick={handleUseToolOrAction}
          className="px-4 py-3 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold shadow-lg"
        >
          USE
        </button>
        <button
          type="button"
          onClick={handleInteract}
          className="px-4 py-3 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-lg"
        >
          ACT
        </button>
      </div>

      {/* BOTTOM HUD BAR: Quick Hotbar (1-8) + Action Menus */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 max-w-[96vw] overflow-x-auto bg-[#122219]/92 backdrop-blur-md border border-emerald-800/70 rounded-2xl p-2 shadow-2xl">
        {/* 8 Quick Hotbar Slots */}
        <div className="flex items-center gap-1.5">
          {Array.from({ length: 8 }).map((_, idx) => {
            const slot = save.inventory[idx];
            const def = slot ? ITEMS[slot.itemId] : null;
            const active = save.equippedSlot === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSave((prev) => ({ ...prev, equippedSlot: idx }))}
                title={def ? `${def.name} (${def.vietnamese})` : `Slot ${idx + 1}`}
                className={`relative w-11 h-11 rounded-xl border flex flex-col items-center justify-center shrink-0 transition-all ${
                  active
                    ? 'bg-emerald-800/70 border-amber-400 scale-105'
                    : 'bg-[#0b150f] border-emerald-900/70 hover:border-emerald-600'
                }`}
              >
                <span className="absolute top-0.5 left-1 text-[9px] font-mono-num text-stone-400">{idx + 1}</span>
                {def && <span className="text-lg leading-none">{def.icon}</span>}
                {slot && slot.quantity > 1 && (
                  <span className="absolute bottom-0.5 right-1 text-[10px] font-mono-num font-bold text-amber-300">
                    {slot.quantity}
                  </span>
                )}
                {def?.toolKind === 'watering_can' && (
                  <span className="absolute bottom-0.5 left-1 right-1 h-1 bg-slate-800 rounded-full overflow-hidden">
                    <span className="block h-full bg-sky-400" style={{ width: `${save.wateringCanWater}%` }} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="h-8 w-px bg-emerald-800/60 mx-1 shrink-0" />

        {/* Equipped label */}
        {equippedItem && (
          <div className="hidden lg:block px-2 min-w-[110px] max-w-[150px]">
            <p className="text-xs font-semibold text-white truncate">{equippedItem.name}</p>
            <p className="text-[10px] text-emerald-300 truncate">
              {save.showVietnamese ? equippedItem.vietnamese : equippedItem.ipa}
            </p>
          </div>
        )}

        {/* Menu Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setModal({ type: 'inventory' })}
            title="Inventory [I]"
            className="px-3 py-2.5 rounded-xl bg-[#0d1912] hover:bg-[#193022] border border-emerald-800/60 text-xs font-medium text-stone-200 flex items-center gap-1.5"
          >
            <Backpack className="w-4 h-4 text-amber-300" />
            <span className="hidden sm:inline">Bag</span>
          </button>

          <button
            type="button"
            onClick={() => setModal({ type: 'quests' })}
            title="Quests [Q]"
            className="relative px-3 py-2.5 rounded-xl bg-[#0d1912] hover:bg-[#193022] border border-emerald-800/60 text-xs font-medium text-stone-200 flex items-center gap-1.5"
          >
            <ScrollText className="w-4 h-4 text-emerald-300" />
            <span className="hidden sm:inline">Quests</span>
            {completedClaimableQuests > 0 && (
              <span className="text-[10px] font-bold text-amber-300">({completedClaimableQuests})</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setModal({ type: 'english', topicId: null })}
            title="English Learning Hub [L]"
            className="px-3 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <BookOpen className="w-4 h-4" />
            <span className="hidden sm:inline">English</span>
          </button>

          <button
            type="button"
            onClick={() => setModal({ type: 'duel' })}
            title="Translation Duel Arena (AI)"
            className="px-3 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-600 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Swords className="w-4 h-4 text-amber-200" />
            <span className="hidden sm:inline">Duel</span>
          </button>

          <button
            type="button"
            onClick={() => setModal({ type: 'leaderboard' })}
            title="Server Leaderboard (Updates every 1m)"
            className="px-3 py-2.5 rounded-xl bg-[#0d1912] hover:bg-[#193022] border border-amber-600/50 text-xs font-medium text-amber-200 flex items-center gap-1.5"
          >
            <Trophy className="w-4 h-4 text-amber-300" />
            <span className="hidden sm:inline">Rank</span>
          </button>

          <button
            type="button"
            onClick={() => setModal({ type: 'map' })}
            title="World Map [M]"
            className="px-3 py-2.5 rounded-xl bg-[#0d1912] hover:bg-[#193022] border border-emerald-800/60 text-xs font-medium text-stone-200 flex items-center gap-1.5"
          >
            <MapIcon className="w-4 h-4 text-sky-300" />
            <span className="hidden sm:inline">Map</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPublicChatBar((v) => !v)}
            title="Public Server Chat"
            className="px-3 py-2.5 rounded-xl bg-[#0d1912] hover:bg-[#193022] border border-emerald-800/60 text-xs font-medium text-stone-200 flex items-center gap-1.5"
          >
            <MessageSquare className="w-4 h-4 text-pink-300" />
          </button>

          <button
            type="button"
            onClick={() => setModal({ type: 'settings' })}
            title="Settings"
            className="px-3 py-2.5 rounded-xl bg-[#0d1912] hover:bg-[#193022] border border-emerald-800/60 text-xs font-medium text-stone-200 flex items-center gap-1.5"
          >
            <Settings className="w-4 h-4 text-stone-300" />
          </button>
        </div>
      </div>

      {/* Insomnia Fainting Overlay (30 seconds) */}
      {faintedSecondsLeft > 0 && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
          <Compass className="w-12 h-12 text-rose-400 mb-3" />
          <h2 className="font-display text-3xl font-bold text-white">You fainted!</h2>
          <p className="text-sm text-stone-300 mt-2 max-w-md">
            You stayed awake for 2 consecutive days without sleeping in your Farmhouse. Resting in the village clinic...
          </p>
          <p className="mt-5 text-2xl font-mono-num font-bold text-amber-300">
            Recovering in {faintedSecondsLeft}s
          </p>
          <p className="mt-2 text-xs text-stone-400">Small medical fee: -15 Coins</p>
        </div>
      )}

      {/* Night-to-Morning Sleep Transition */}
      {sleepFade && (
        <div className="fixed inset-0 z-50 bg-[#050814]/95 flex flex-col items-center justify-center p-6 text-center">
          <Moon className="w-12 h-12 text-indigo-300 mb-3 animate-pulse" />
          <h2 className="font-display text-2xl font-bold text-white">{sleepFade}</h2>
          <p className="text-xs text-indigo-200 mt-2">Energy restored to 100% · Crops grew overnight</p>
        </div>
      )}

      {/* Active Modals */}
      {modal.type === 'inventory' && (
        <InventoryModal
          inventory={save.inventory}
          equippedSlot={save.equippedSlot}
          showVietnamese={save.showVietnamese}
          onSelectSlot={(idx) => setSave((prev) => ({ ...prev, equippedSlot: idx }))}
          onEatItem={(id) => handleEatFood(id)}
          onSort={() =>
            setSave((prev) => ({
              ...prev,
              inventory: [...prev.inventory].sort((a, b) => a.itemId.localeCompare(b.itemId)),
            }))
          }
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'shop' && (
        <ShopModal
          shopId={modal.shopId}
          coins={save.coins}
          playerLevel={save.level}
          inventory={save.inventory}
          showVietnamese={save.showVietnamese}
          onBuy={handleBuyItem}
          onSell={handleSellItem}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'house_upgrade' && (
        <HouseUpgradeModal
          day={save.day}
          timeOfDay={save.timeOfDay}
          coins={save.coins}
          gardenTier={save.gardenTier}
          houseUpgrades={save.houseUpgrades}
          inventory={save.inventory}
          showVietnamese={save.showVietnamese}
          onSleep={handleSleep}
          onExpandGarden={handleExpandGarden}
          onUpgradeHouse={handleUpgradeHouse}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'harvest_quiz' && (
        <ActionQuizModal
          key={modal.question.id}
          title={
            save.showVietnamese
              ? `Thu hoạch ${CROPS[modal.cropId].name} · ${CROPS[modal.cropId].vietnamese}`
              : `Harvest ${CROPS[modal.cropId].name}`
          }
          subtitle={
            save.showVietnamese
              ? 'Trả lời đúng 1 câu hỏi (Trắc nghiệm / Tự luận) để thu hoạch (+15 XP)'
              : 'Answer 1 mixed question to harvest this crop (+15 bonus XP)'
          }
          question={modal.question}
          showVietnamese={save.showVietnamese}
          onSuccess={() => {
            completeHarvest(modal.plotId, modal.energyCost, modal.hasScythe);
            setModal({ type: 'none' });
          }}
          onRetryNew={() =>
            setModal({
              ...modal,
              question: generateHarvestQuiz(modal.cropId),
            })
          }
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'expand_quiz' && (
        <ActionQuizModal
          key={modal.question.id}
          title={
            save.showVietnamese
              ? `Thi mở rộng vườn · Tầng ${modal.targetTier}/4`
              : `Garden Expansion Quiz · Tier ${modal.targetTier}/4`
          }
          subtitle={
            save.showVietnamese
              ? 'Câu hỏi Trắc nghiệm / Tự luận lẫn lộn để mở khóa +8 ô đất'
              : 'Mixed Multiple Choice / Open-Ended quiz to unlock +8 plots'
          }
          feeNote={
            save.showVietnamese
              ? `Đã thu ${modal.quizFee} xu phí câu hỏi. Trả lời đúng sẽ trừ thêm ${modal.buyCoinCost} xu & ${modal.woodCost} gỗ để mua đất.`
              : `Paid ${modal.quizFee}c quiz fee. Answering right charges ${modal.buyCoinCost}c & ${modal.woodCost} Wood to buy +8 plots.`
          }
          retryLabel={
            save.showVietnamese
              ? `Trả ${modal.quizFee} xu · Câu khác`
              : `Pay ${modal.quizFee}c · New Quiz`
          }
          question={modal.question}
          showVietnamese={save.showVietnamese}
          onSuccess={() => {
            const s = saveRef.current;
            const woodQty = s.inventory.find((slot) => slot.itemId === 'res_wood')?.quantity || 0;
            if (s.coins < modal.buyCoinCost || woodQty < modal.woodCost) {
              addFloatingText(
                s.playerX,
                s.playerY,
                s.showVietnamese ? 'Không đủ xu/gỗ để hoàn tất mua đất!' : 'Not enough coins/wood to buy expansion!',
                '#fca5a5'
              );
              setModal({ type: 'none' });
              return;
            }
            completeExpandGarden(modal.targetTier, modal.buyCoinCost, modal.woodCost);
            setModal({ type: 'none' });
          }}
          onRetryNew={() => {
            const s = saveRef.current;
            const woodQty = s.inventory.find((slot) => slot.itemId === 'res_wood')?.quantity || 0;
            if (s.coins < modal.quizFee + modal.buyCoinCost || woodQty < modal.woodCost) {
              addFloatingText(
                s.playerX,
                s.playerY,
                s.showVietnamese
                  ? `Cần đủ ${modal.quizFee + modal.buyCoinCost} xu & ${modal.woodCost} gỗ để thi lại và mua đất!`
                  : `Need ${modal.quizFee + modal.buyCoinCost}c & ${modal.woodCost} Wood to retry and buy!`,
                '#fca5a5'
              );
              setModal({ type: 'none' });
              return;
            }
            audioEngine.playCoin();
            setSave((prev) => {
              const next: PlayerSaveState = {
                ...prev,
                coins: Math.max(0, prev.coins - modal.quizFee),
              };
              dirtySaveRef.current = true;
              flushCloudSave(next);
              return next;
            });
            setModal({
              ...modal,
              question: generateExpandGardenQuiz(modal.targetTier),
            });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'quests' && (
        <QuestModal
          quests={save.quests}
          playerLevel={save.level}
          showVietnamese={save.showVietnamese}
          onClaim={handleClaimQuest}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'map' && (
        <WorldMapModal
          playerX={save.playerX}
          playerY={save.playerY}
          remotePlayers={remotePlayersState}
          discoveredAreas={save.discoveredAreas}
          onSelectPlayer={(player) => setModal({ type: 'player_profile', player })}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'english' && (
        <EnglishLearningModal
          initialTopic={modal.topicId}
          learnedWords={save.learnedWords}
          showVietnamese={save.showVietnamese}
          onWordMastered={(wordId, coinsReward, xpReward) => {
            grantXpAndQuests(
              (prev) => {
                const isNew = !prev.learnedWords.includes(wordId);
                return {
                  ...prev,
                  coins: prev.coins + coinsReward,
                  xp: prev.xp + xpReward,
                  learnedWords: isNew ? [...prev.learnedWords, wordId] : prev.learnedWords,
                };
              },
              { type: 'learn_words', amount: 1 }
            );
          }}
          onTalkTopicNpc={(npcId) => {
            const found = NPCS.find((n) => n.id === npcId);
            if (found) setModal({ type: 'npc', npc: found });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'npc' && (
        <NpcChatModal
          npc={modal.npc}
          playerLevel={save.level}
          showVietnamese={save.showVietnamese}
          onRewardPractice={(xp, coins) => {
            grantXpAndQuests((prev) => ({
              ...prev,
              xp: prev.xp + xp,
              coins: prev.coins + coins,
            }));
          }}
          onOpenTopicHouse={
            modal.npc.topicId ? () => setModal({ type: 'english', topicId: modal.npc.topicId! }) : undefined
          }
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'leaderboard' && (
        <LeaderboardModal
          serverId={save.serverId}
          currentUid={save.uid}
          currentSave={save}
          showVietnamese={save.showVietnamese}
          onOpenDuel={() => setModal({ type: 'duel' })}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'duel' && (
        <TranslationDuelModal
          currentSave={save}
          onlineCount={remotePlayersState.length + 1}
          initialRoom={modal.initialRoom ?? null}
          sendWsMessage={sendWsMessage}
          subscribeDuelEvent={subscribeDuelEvent}
          onDuelComplete={(duelPointsEarned, coinsEarned, xpEarned) => {
            audioEngine.playCoin();
            grantXpAndQuests((prev) => ({
              ...prev,
              coins: prev.coins + coinsEarned,
              xp: prev.xp + xpEarned,
            }));
            window.setTimeout(() => {
              flushCloudSave(saveRef.current);
              syncLeaderboardEntry(saveRef.current, duelPointsEarned).catch(() => {});
            }, 80);
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'player_profile' && (
        <PlayerProfileModal
          target={modal.player}
          currentSave={save}
          onChallengeSent={(inviteId, targetName) => {
            setPendingInvite({ inviteId, targetName });
            addFloatingText(
              save.playerX,
              save.playerY,
              save.showVietnamese ? `Đã gửi thách đấu tới ${targetName}!` : `Duel invite sent to ${targetName}!`,
              '#a5b4fc'
            );
          }}
          onDonateSuccess={(amount, targetName) => {
            audioEngine.playCoin();
            setSave((prev) => {
              const next = { ...prev, coins: Math.max(0, prev.coins - amount) };
              dirtySaveRef.current = true;
              flushCloudSave(next);
              syncLeaderboardEntry(next).catch(() => {});
              return next;
            });
            addFloatingText(
              save.playerX,
              save.playerY,
              save.showVietnamese ? `Đã tặng ${amount} xu cho ${targetName}!` : `Donated ${amount} coins to ${targetName}!`,
              '#fde047'
            );
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'settings' && (
        <SettingsModal
          serverId={save.serverId}
          showVietnamese={save.showVietnamese}
          muted={muted}
          saving={saving}
          onToggleVietnamese={() =>
            setSave((prev) => {
              const next = { ...prev, showVietnamese: !prev.showVietnamese };
              flushCloudSave(next);
              return next;
            })
          }
          onToggleMute={() => {
            const nextMuted = !muted;
            setMuted(nextMuted);
            audioEngine.setMuted(nextMuted);
          }}
          onManualSave={() => flushCloudSave()}
          onSwitchServer={() => {
            flushCloudSave();
            onSwitchServer();
          }}
          onLogout={() => {
            flushCloudSave();
            onLogout();
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}
    </div>
  );
};
