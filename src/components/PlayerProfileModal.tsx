import React, { useEffect, useState } from 'react';
import { BookOpen, Coins, Gift, Loader2, MapPin, Send, Swords, Trophy, X } from 'lucide-react';
import { CHARACTERS } from '../data/items';
import { fetchPublicLeaderboardEntry, sendCoinDonation, sendDuelInvite } from '../services/firebase';
import { DuelDirection, LeaderboardEntry, PlayerSaveState, RemotePlayer } from '../types/game';

interface PlayerProfileModalProps {
  target: RemotePlayer;
  currentSave: PlayerSaveState;
  onChallengeSent: (inviteId: string, targetName: string) => void;
  onDonateSuccess: (amount: number, targetName: string) => void;
  onClose: () => void;
}

const DUEL_TOPICS = [
  'Gardening, Crops & Nature',
  'Village Shops & Food',
  'Daily Conversation & Family',
  'Weather, Seasons & Travel',
  'School, Jobs & Hobbies',
];

const DONATE_PRESETS = [20, 50, 100, 250];

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({
  target,
  currentSave,
  onChallengeSent,
  onDonateSuccess,
  onClose,
}) => {
  const [tab, setTab] = useState<'profile' | 'duel' | 'donate'>('profile');
  const [stats, setStats] = useState<LeaderboardEntry | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  const [direction, setDirection] = useState<DuelDirection>('mixed');
  const [topic, setTopic] = useState(DUEL_TOPICS[0]);

  const [donateAmount, setDonateAmount] = useState('50');
  const [donateMsg, setDonateMsg] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const charMeta = CHARACTERS.find((c) => c.id === target.characterId) || CHARACTERS[0];
  const vi = currentSave.showVietnamese;

  useEffect(() => {
    let active = true;
    setLoadingStats(true);
    fetchPublicLeaderboardEntry(currentSave.serverId, target.uid)
      .then((data) => {
        if (active) setStats(data);
      })
      .finally(() => {
        if (active) setLoadingStats(false);
      });
    return () => {
      active = false;
    };
  }, [currentSave.serverId, target.uid]);

  const handleSendChallenge = async () => {
    setError(null);
    setBusy(true);
    try {
      const inviteId = await sendDuelInvite(
        currentSave.serverId,
        {
          uid: currentSave.uid,
          displayName: currentSave.displayName,
          characterId: currentSave.characterId,
          level: currentSave.level,
        },
        {
          uid: target.uid,
          displayName: target.displayName,
          characterId: target.characterId,
          level: target.level,
        },
        direction,
        topic
      );
      onChallengeSent(inviteId, target.displayName);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send duel invite.');
    } finally {
      setBusy(false);
    }
  };

  const handleDonate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = Math.floor(Number(donateAmount));
    if (!Number.isFinite(parsed) || parsed < 1) {
      setError(vi ? 'Vui lòng nhập số xu hợp lệ (>= 1).' : 'Enter a valid coin amount (>= 1).');
      return;
    }
    if (parsed > currentSave.coins) {
      setError(vi ? 'Bạn không đủ xu!' : 'You do not have enough coins!');
      return;
    }
    if (parsed > 10000) {
      setError(vi ? 'Tối đa 10,000 xu mỗi lần tặng.' : 'Maximum 10,000 coins per gift.');
      return;
    }

    setBusy(true);
    try {
      await sendCoinDonation(
        currentSave.serverId,
        currentSave.uid,
        target.uid,
        currentSave.displayName,
        target.displayName,
        parsed,
        donateMsg
      );
      onDonateSuccess(parsed, target.displayName);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send coins.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#132219] border border-emerald-800/70 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-emerald-900/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-12 h-12 rounded-2xl border-2 border-white/40 flex items-center justify-center font-display font-bold text-xl text-white shrink-0 shadow"
              style={{ backgroundColor: charMeta.shirt }}
            >
              {target.displayName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-white truncate">{target.displayName}</h2>
                <span className="text-xs font-mono-num font-bold text-amber-300 shrink-0">Lv.{target.level}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-stone-300">
                <span>{charMeta.role}</span>
                <span>·</span>
                <span className="flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-emerald-400" />
                  {target.inPrivateGarden ? (vi ? 'Vườn riêng' : 'Private Garden') : vi ? 'Khu công cộng' : 'Public World'}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4 flex gap-2">
          {[
            { id: 'profile' as const, label: vi ? 'Hồ sơ' : 'Profile' },
            { id: 'duel' as const, label: vi ? 'Thách đấu' : 'Challenge' },
            { id: 'donate' as const, label: vi ? 'Tặng xu' : 'Donate' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setError(null);
              }}
              className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                tab === t.id
                  ? 'bg-emerald-600 border-emerald-400 text-white'
                  : 'bg-[#0d1912] border-emerald-900/60 text-stone-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-700/60 text-xs text-rose-200">{error}</div>
          )}

          {tab === 'profile' && (
            <div className="space-y-4">
              {loadingStats ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-stone-300">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                  <span>Loading stats...</span>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="p-3 rounded-xl bg-[#0d1912] border border-emerald-900/60">
                    <Coins className="w-4 h-4 text-amber-300 mx-auto mb-1" />
                    <p className="font-mono-num font-bold text-sm text-white">{stats?.coins ?? '—'}</p>
                    <p className="text-[10px] text-stone-400">Coins</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0d1912] border border-emerald-900/60">
                    <BookOpen className="w-4 h-4 text-emerald-300 mx-auto mb-1" />
                    <p className="font-mono-num font-bold text-sm text-white">{stats?.wordsCount ?? '—'}</p>
                    <p className="text-[10px] text-stone-400">Words</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0d1912] border border-emerald-900/60">
                    <Trophy className="w-4 h-4 text-indigo-300 mx-auto mb-1" />
                    <p className="font-mono-num font-bold text-sm text-white">{stats?.duelScore ?? '—'}</p>
                    <p className="text-[10px] text-stone-400">Duel Pts</p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTab('duel')}
                  className="py-3 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Swords className="w-4 h-4" />
                  <span>{vi ? 'Thách đấu 1v1' : 'Challenge Duel'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('donate')}
                  className="py-3 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Gift className="w-4 h-4" />
                  <span>{vi ? 'Tặng xu' : 'Donate Coins'}</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'duel' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-emerald-300 mb-2">
                  {vi ? 'Chiều dịch' : 'Translation Direction'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'mixed' as DuelDirection, label: 'EN ↔ VI' },
                    { id: 'en_to_vi' as DuelDirection, label: 'EN → VI' },
                    { id: 'vi_to_en' as DuelDirection, label: 'VI → EN' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDirection(opt.id)}
                      className={`py-2 rounded-xl text-xs font-semibold border ${
                        direction === opt.id
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-[#0d1912] border-emerald-900/60 text-stone-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-300 mb-2">
                  {vi ? 'Chủ đề' : 'Topic'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DUEL_TOPICS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTopic(t)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                        topic === t
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-[#0d1912] border-emerald-900/60 text-stone-300'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleSendChallenge}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Swords className="w-4 h-4" />}
                <span>{vi ? `Gửi lời thách đấu tới ${target.displayName}` : `Send Duel Invite to ${target.displayName}`}</span>
              </button>
            </div>
          )}

          {tab === 'donate' && (
            <form onSubmit={handleDonate} className="space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-300">{vi ? 'Số xu bạn hiện có' : 'Your balance'}</span>
                <span className="font-mono-num font-bold text-amber-300">{currentSave.coins} coins</span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {DONATE_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={amt > currentSave.coins}
                    onClick={() => setDonateAmount(String(amt))}
                    className={`py-2 rounded-xl font-mono-num text-xs font-bold border transition-colors disabled:opacity-35 ${
                      Number(donateAmount) === amt
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-[#0d1912] border-emerald-900/60 text-stone-200 hover:border-amber-500/60'
                    }`}
                  >
                    +{amt}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-emerald-200 mb-1">
                  {vi ? 'Số xu muốn tặng' : 'Amount'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.min(10000, currentSave.coins)}
                  value={donateAmount}
                  onChange={(e) => setDonateAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d1912] border border-emerald-800/70 text-sm font-mono-num text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-emerald-200 mb-1">
                  {vi ? 'Lời nhắn (tuỳ chọn)' : 'Short note (optional)'}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={donateMsg}
                  onChange={(e) => setDonateMsg(e.target.value)}
                  placeholder={vi ? 'VD: Chúc bạn trồng cây vui vẻ!' : 'e.g. Happy gardening!'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d1912] border border-emerald-800/70 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <button
                type="submit"
                disabled={busy || currentSave.coins < 1}
                className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>
                  {vi
                    ? `Tặng ${Number(donateAmount) || 0} xu cho ${target.displayName}`
                    : `Donate ${Number(donateAmount) || 0} coins to ${target.displayName}`}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
