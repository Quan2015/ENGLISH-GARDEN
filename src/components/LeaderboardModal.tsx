import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Coins, Crown, RefreshCw, Swords, Trophy, X } from 'lucide-react';
import { CHARACTERS, SERVERS } from '../data/items';
import { fetchServerLeaderboards, syncLeaderboardEntry } from '../services/firebase';
import { LeaderboardEntry, PlayerSaveState, ServerId } from '../types/game';

interface LeaderboardModalProps {
  serverId: ServerId;
  currentUid: string;
  currentSave: PlayerSaveState;
  showVietnamese: boolean;
  onOpenDuel: () => void;
  onClose: () => void;
}

type BoardTab = 'coins' | 'words' | 'duel';

const REFRESH_SECONDS = 60;

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  serverId,
  currentUid,
  currentSave,
  showVietnamese,
  onOpenDuel,
  onClose,
}) => {
  const [tab, setTab] = useState<BoardTab>('coins');
  const [topCoins, setTopCoins] = useState<LeaderboardEntry[]>([]);
  const [topWords, setTopWords] = useState<LeaderboardEntry[]>([]);
  const [topDuel, setTopDuel] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [secondsUntilRefresh, setSecondsUntilRefresh] = useState(REFRESH_SECONDS);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('');

  const serverName = SERVERS.find((s) => s.id === serverId)?.name || serverId;

  const refreshBoards = useCallback(
    async (pushSelf = true) => {
      setLoading(true);
      setError(null);
      try {
        if (pushSelf) {
          await syncLeaderboardEntry(currentSave);
        }
        const data = await fetchServerLeaderboards(serverId);
        setTopCoins(data.topCoins);
        setTopWords(data.topWords);
        setTopDuel(data.topDuel);
        setSecondsUntilRefresh(REFRESH_SECONDS);
        setLastUpdatedLabel(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load leaderboard';
        setError(msg.includes('permission') ? 'Leaderboard permissions are still updating. Try refreshing in a moment.' : msg);
      } finally {
        setLoading(false);
      }
    },
    [currentSave, serverId]
  );

  // Initial fetch on open
  useEffect(() => {
    refreshBoards(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverId]);

  // 1-minute (60s) countdown & auto-refresh loop
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsUntilRefresh((prev) => {
        if (prev <= 1) {
          refreshBoards(true);
          return REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [refreshBoards]);

  const activeRows = tab === 'coins' ? topCoins : tab === 'words' ? topWords : topDuel;

  const getRankBadge = (rank: number) => {
    if (rank === 1) return <span className="w-7 h-7 rounded-lg bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center shrink-0">#1</span>;
    if (rank === 2) return <span className="w-7 h-7 rounded-lg bg-stone-300 text-slate-900 font-bold text-xs flex items-center justify-center shrink-0">#2</span>;
    if (rank === 3) return <span className="w-7 h-7 rounded-lg bg-amber-700 text-amber-100 font-bold text-xs flex items-center justify-center shrink-0">#3</span>;
    return <span className="w-7 h-7 rounded-lg bg-[#0a130e] text-stone-400 font-mono-num font-semibold text-xs flex items-center justify-center shrink-0">#{rank}</span>;
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#132219] border border-emerald-800/70 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-900/60 gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                {serverName} Leaderboard {showVietnamese ? '· Bảng xếp hạng' : ''}
              </h2>
              <p className="text-xs text-stone-400">
                Updates every 1 min · Next sync in{' '}
                <span className="font-mono-num text-emerald-300 font-semibold">{secondsUntilRefresh}s</span>
                {lastUpdatedLabel ? ` (Last: ${lastUpdatedLabel})` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => refreshBoards(true)}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-[#0d1912] hover:bg-[#193022] border border-emerald-800/60 text-xs font-medium text-emerald-200 flex items-center gap-1.5 disabled:opacity-50"
              title="Refresh Leaderboard"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close leaderboard"
              className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-emerald-900/50 flex flex-wrap items-center justify-between gap-2 bg-[#0f1c14]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('coins')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                tab === 'coins'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#132219] text-stone-300 hover:text-white border border-emerald-900/60'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              <span>{showVietnamese ? 'Xu nhiều nhất' : 'Most Coins'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('words')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                tab === 'words'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#132219] text-stone-300 hover:text-white border border-emerald-900/60'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{showVietnamese ? 'Từ vựng nhiều nhất' : 'Most Vocabulary'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('duel')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                tab === 'duel'
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-[#132219] text-stone-300 hover:text-white border border-emerald-900/60'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>{showVietnamese ? 'Điểm dịch thuật' : 'Translation Duel'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenDuel}
            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>{showVietnamese ? 'Thi đấu dịch từ' : 'Play Duel'}</span>
          </button>
        </div>

        {/* Rankings List */}
        <div className="p-6 overflow-y-auto space-y-2.5 flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700/60 text-xs text-rose-200">
              {error}
            </div>
          )}

          {loading && activeRows.length === 0 ? (
            <div className="py-12 text-center text-sm text-stone-400">Loading server rankings...</div>
          ) : activeRows.length === 0 ? (
            <div className="py-12 text-center text-sm text-stone-400">
              No ranked players recorded on {serverName} yet. Play or duel to claim #1!
            </div>
          ) : (
            activeRows.map((entry, idx) => {
              const rank = idx + 1;
              const isSelf = entry.uid === currentUid;
              const charDef = CHARACTERS.find((c) => c.id === entry.characterId);
              const primaryMetric =
                tab === 'coins'
                  ? `${entry.coins.toLocaleString()} Coins`
                  : tab === 'words'
                    ? `${entry.wordsCount} Words`
                    : `${entry.duelScore.toLocaleString()} Pts`;

              return (
                <div
                  key={entry.uid}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                    isSelf
                      ? 'bg-emerald-950/60 border-emerald-400/70'
                      : 'bg-[#0e1b13] border-emerald-900/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {getRankBadge(rank)}
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                      style={{ backgroundColor: charDef?.shirt || '#34d399' }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-white truncate">{entry.displayName}</span>
                        {rank === 1 && <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                        {isSelf && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-400 font-mono-num">
                        Lv.{entry.level} · {entry.wordsCount} words · {entry.coins.toLocaleString()} coins
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm font-mono-num font-bold ${
                        tab === 'coins'
                          ? 'text-amber-300'
                          : tab === 'words'
                            ? 'text-emerald-300'
                            : 'text-sky-300'
                      }`}
                    >
                      {primaryMetric}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
