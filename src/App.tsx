import React, { Component, ErrorInfo, ReactNode, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { AuthLobby } from './components/AuthLobby';
import { GameView } from './components/GameView';
import { QUEST_DEFS } from './data/items';
import { createInitialGardenPlots } from './data/worldData';
import {
  fetchPlayerProfile,
  fetchPlayerSave,
  logoutPlayer,
  persistPlayerSave,
  savePlayerProfile,
  subscribeAuth,
  testFirestoreConnection,
} from './services/firebase';
import { CharacterId, PlayerProfile, PlayerSaveState, ServerId } from './types/game';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('English Garden ErrorBoundary:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0d1912] text-white flex flex-col items-center justify-center p-6 text-center">
          <h1 className="font-display text-2xl font-bold text-amber-300">Something went wrong</h1>
          <p className="mt-2 text-xs text-stone-300 max-w-md break-words">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 px-4 py-2 rounded-xl bg-emerald-600 text-sm font-semibold"
          >
            Reload Game
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function buildStarterSave(
  uid: string,
  serverId: ServerId,
  displayName: string,
  characterId: CharacterId
): PlayerSaveState {
  return {
    uid,
    serverId,
    displayName,
    characterId,
    coins: 120,
    xp: 0,
    level: 1,
    energy: 100,
    maxEnergy: 100,
    hunger: 90,
    health: 100,
    day: 1,
    timeOfDay: 450, // 7:30 AM
    daysWithoutSleep: 0,
    weather: 'sunny',
    playerX: 880,
    playerY: 1680,
    gardenTier: 1,
    houseUpgrades: 0,
    equippedSlot: 0,
    wateringCanLevel: 1,
    wateringCanWater: 100,
    gardenPlots: createInitialGardenPlots(),
    inventory: [
      { itemId: 'tool_hoe_1', quantity: 1 },
      { itemId: 'tool_can_1', quantity: 1 },
      { itemId: 'tool_axe_1', quantity: 1 },
      { itemId: 'seed_carrot', quantity: 5 },
      { itemId: 'seed_tomato', quantity: 3 },
      { itemId: 'food_bread', quantity: 2 },
    ],
    learnedWords: [],
    quests: QUEST_DEFS.map((q) => ({
      questId: q.id,
      progress: 0,
      completed: false,
      claimed: false,
    })),
    discoveredAreas: ['zone_homestead'],
    showVietnamese: true,
  };
}

function MainApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [activeSave, setActiveSave] = useState<PlayerSaveState | null>(null);

  useEffect(() => {
    testFirestoreConnection();
    const unsub = subscribeAuth(async (u) => {
      setUser(u);
      if (u) {
        try {
          const prof = await fetchPlayerProfile(u.uid);
          setProfile(prof);
        } catch {
          setProfile(null);
        }
      } else {
        setProfile(null);
        setActiveSave(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const handleEnterWorld = async (displayName: string, characterId: CharacterId, serverId: ServerId) => {
    if (!user) return;
    const isNewProfile = !profile;
    await savePlayerProfile(user.uid, displayName, characterId, serverId, isNewProfile);
    setProfile({ uid: user.uid, displayName, characterId, lastServerId: serverId });

    const existingSave = await fetchPlayerSave(user.uid, serverId);
    if (existingSave) {
      const mergedSave: PlayerSaveState = {
        ...existingSave,
        displayName,
        characterId,
      };
      setActiveSave(mergedSave);
    } else {
      const starter = buildStarterSave(user.uid, serverId, displayName, characterId);
      await persistPlayerSave(starter, true);
      setActiveSave(starter);
    }
  };

  if (!activeSave) {
    return (
      <AuthLobby
        user={user}
        profile={profile}
        loadingAuth={!authReady}
        onEnterWorld={handleEnterWorld}
      />
    );
  }

  return (
    <GameView
      initialSave={activeSave}
      onSwitchServer={() => setActiveSave(null)}
      onLogout={async () => {
        setActiveSave(null);
        await logoutPlayer();
      }}
    />
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <MainApp />
    </AppErrorBoundary>
  );
}
