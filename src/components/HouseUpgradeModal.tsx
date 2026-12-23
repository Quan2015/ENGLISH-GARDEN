import React from 'react';
import { InventorySlot } from '../types/game';
import { BedDouble, Expand, Home, X } from 'lucide-react';

interface HouseUpgradeModalProps {
  day: number;
  timeOfDay: number;
  coins: number;
  gardenTier: number;
  houseUpgrades: number;
  inventory: InventorySlot[];
  showVietnamese: boolean;
  onSleep: () => void;
  onExpandGarden: () => void;
  onUpgradeHouse: () => void;
  onClose: () => void;
}

export const HouseUpgradeModal: React.FC<HouseUpgradeModalProps> = ({
  day,
  timeOfDay,
  coins,
  gardenTier,
  houseUpgrades,
  inventory,
  showVietnamese,
  onSleep,
  onExpandGarden,
  onUpgradeHouse,
  onClose,
}) => {
  const canSleep = timeOfDay >= 1080 || timeOfDay < 360; // 6:00 PM - 6:00 AM
  const h24 = Math.floor(timeOfDay / 60) % 24;
  const mins = Math.floor(timeOfDay % 60);
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const formattedTime = `${h12}:${String(mins).padStart(2, '0')} ${ampm}`;

  const woodCount = inventory.find((s) => s.itemId === 'res_wood')?.quantity || 0;
  const stoneCount = inventory.find((s) => s.itemId === 'res_stone')?.quantity || 0;

  const quizFee = gardenTier * 30;
  const buyCoinCost = gardenTier * 90;
  const gardenTotalCoinCost = quizFee + buyCoinCost;
  const gardenWoodCost = gardenTier * 6;
  const canExpandGarden = gardenTier < 4 && coins >= gardenTotalCoinCost && woodCount >= gardenWoodCost;

  const houseCoinCost = (houseUpgrades + 1) * 160;
  const houseWoodCost = (houseUpgrades + 1) * 10;
  const houseStoneCost = (houseUpgrades + 1) * 6;
  const canUpgradeHouse =
    houseUpgrades < 3 && coins >= houseCoinCost && woodCount >= houseWoodCost && stoneCount >= houseStoneCost;

  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#132219] border border-emerald-800/70 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-900/60">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Your Farmhouse {showVietnamese ? '· Ngôi nhà của bạn' : ''}
            </h2>
            <p className="text-xs text-stone-400">Day {day} · {formattedTime} · Rest, expand your private garden, or upgrade home</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close farmhouse menu"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Sleep Section */}
          <div className="p-4 rounded-xl bg-[#0e1b13] border border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className={`p-2.5 rounded-xl shrink-0 ${canSleep ? 'bg-indigo-900/50 text-indigo-300' : 'bg-stone-800/80 text-stone-400'}`}>
                <BedDouble className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-sm text-white">
                  Sleep Until Morning {showVietnamese ? '· Ngủ qua ngày mới' : ''}
                </h3>
                {canSleep ? (
                  <p className="text-xs text-stone-300 mt-0.5">
                    Restores 100% Energy, advances to Day {day + 1}, and boosts crop growth overnight.
                  </p>
                ) : (
                  <p className="text-xs text-amber-300 mt-0.5">
                    {showVietnamese
                      ? `Chỉ có thể ngủ vào buổi tối (từ 6:00 PM). Hiện tại là ${formattedTime}.`
                      : `You can only sleep at night (6:00 PM – 6:00 AM). It is currently ${formattedTime}.`}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!canSleep}
              onClick={onSleep}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              {canSleep ? 'Sleep Now' : 'Wait for Night'}
            </button>
          </div>

          {/* Expand Garden */}
          <div className="p-4 rounded-xl bg-[#0e1b13] border border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-900/50 text-emerald-300 shrink-0">
                <Expand className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-sm text-white">
                  Expand Garden Plots (Tier {gardenTier}/4) {showVietnamese ? '· Mở rộng vườn' : ''}
                </h3>
                {gardenTier < 4 ? (
                  <div className="mt-1 space-y-1">
                    <p className="text-xs text-stone-300 tabular-nums">
                      {showVietnamese
                        ? `Mở thêm +8 ô đất · Phí câu hỏi: ${quizFee} xu · Giá mua khi đúng: ${buyCoinCost} xu & ${gardenWoodCost} gỗ (Tổng ${gardenTotalCoinCost} xu, bạn có ${woodCount} gỗ)`
                        : `Unlock +8 plots · Quiz fee: ${quizFee}c · Purchase on pass: ${buyCoinCost}c & ${gardenWoodCost} Wood (Total ${gardenTotalCoinCost}c, you have ${woodCount} Wood)`}
                    </p>
                    <p className="text-[11px] text-amber-300/90">
                      {showVietnamese
                        ? 'Cần trả phí để thi 1 câu hỏi (Trắc nghiệm / Tự luận lẫn lộn). Gỗ và tiền mua đất chỉ trừ khi trả lời đúng.'
                        : 'Pay the fee to take 1 mixed quiz (Multiple Choice / Open-Ended). Wood and buy cost are only charged if you pass.'}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-emerald-300 mt-0.5">All 36 private garden plots are unlocked!</p>
                )}
              </div>
            </div>
            {gardenTier < 4 && (
              <button
                type="button"
                disabled={!canExpandGarden}
                onClick={onExpandGarden}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                {showVietnamese ? `Trả ${quizFee} xu & Thi mở rộng` : `Pay ${quizFee}c & Take Quiz`}
              </button>
            )}
          </div>

          {/* Upgrade Farmhouse */}
          <div className="p-4 rounded-xl bg-[#0e1b13] border border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-900/50 text-amber-300 shrink-0">
                <Home className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-sm text-white">
                  Upgrade Farmhouse (Lv.{houseUpgrades}/3) {showVietnamese ? '· Nâng cấp nhà' : ''}
                </h3>
                {houseUpgrades < 3 ? (
                  <p className="text-xs text-stone-300 mt-0.5 tabular-nums">
                    +25 Max Energy · Cost: {houseCoinCost}c, {houseWoodCost} Wood, {houseStoneCost} Stone (You: {stoneCount} Stone)
                  </p>
                ) : (
                  <p className="text-xs text-amber-300 mt-0.5">Your Farmhouse is at Maximum Grand Tier!</p>
                )}
              </div>
            </div>
            {houseUpgrades < 3 && (
              <button
                type="button"
                disabled={!canUpgradeHouse}
                onClick={onUpgradeHouse}
                className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                Upgrade Home
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
