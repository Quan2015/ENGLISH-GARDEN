import React from 'react';
import { ITEMS, QUEST_DEFS } from '../data/items';
import { QuestProgress } from '../types/game';
import { CheckCircle2, Gift, X } from 'lucide-react';

interface QuestModalProps {
  quests: QuestProgress[];
  playerLevel: number;
  showVietnamese: boolean;
  onClaim: (questId: string) => void;
  onClose: () => void;
}

export const QuestModal: React.FC<QuestModalProps> = ({
  quests,
  playerLevel,
  showVietnamese,
  onClaim,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#132219] border border-emerald-800/70 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-900/60">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Village Quests {showVietnamese ? '· Nhiệm vụ' : ''}
            </h2>
            <p className="text-xs text-stone-400">Complete daily gardening & English goals to earn Coins, XP, and Seeds.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quests"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-3">
          {QUEST_DEFS.filter((qd) => playerLevel >= qd.unlockLevel).map((qd) => {
            const qp = quests.find((q) => q.questId === qd.id) || {
              questId: qd.id,
              progress: 0,
              completed: false,
              claimed: false,
            };
            const pct = Math.min(100, Math.round((qp.progress / qd.targetCount) * 100));
            const bonusItem = qd.rewardItemId ? ITEMS[qd.rewardItemId] : null;

            return (
              <div
                key={qd.id}
                className={`p-4 rounded-xl border ${
                  qp.claimed
                    ? 'bg-[#0b150f] border-emerald-950 opacity-65'
                    : qp.completed
                      ? 'bg-emerald-950/50 border-emerald-500/70'
                      : 'bg-[#0e1b13] border-emerald-800/60'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-sm text-white">{qd.title}</h3>
                      <span className="text-[11px] text-emerald-300">
                        · {qd.category === 'daily' ? 'Daily' : 'Milestone'}
                      </span>
                    </div>
                    {showVietnamese && <p className="text-xs text-amber-300 mt-0.5">{qd.titleVi}</p>}
                    <p className="text-xs text-stone-300 mt-1">{qd.description}</p>
                    {showVietnamese && <p className="text-[11px] text-stone-400">{qd.descriptionVi}</p>}
                  </div>

                  {qp.claimed ? (
                    <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                      Claimed
                    </span>
                  ) : qp.completed ? (
                    <button
                      type="button"
                      onClick={() => onClaim(qd.id)}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shrink-0"
                    >
                      <Gift className="w-3.5 h-3.5" />
                      <span>Claim</span>
                    </button>
                  ) : (
                    <span className="text-xs font-mono-num text-stone-300 shrink-0">
                      {qp.progress}/{qd.targetCount}
                    </span>
                  )}
                </div>

                <div className="mt-3 w-full h-2 rounded-full bg-[#08100b] overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="mt-2.5 flex items-center gap-3 text-[11px] text-stone-300 tabular-nums">
                  <span>Reward: +{qd.rewardCoins} Coins</span>
                  <span>· +{qd.rewardXp} XP</span>
                  {bonusItem && (
                    <span>
                      · +{qd.rewardItemQty || 1} {bonusItem.icon} {bonusItem.name}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
