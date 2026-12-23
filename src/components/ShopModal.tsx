import React, { useState } from 'react';
import { ITEMS, SHOP_CATALOGS } from '../data/items';
import { InventorySlot, ShopId } from '../types/game';
import { Coins, Volume2, X } from 'lucide-react';
import { speakEnglishWord } from '../services/audio';

interface ShopModalProps {
  shopId: ShopId | 'shipping_bin';
  coins: number;
  playerLevel: number;
  inventory: InventorySlot[];
  showVietnamese: boolean;
  onBuy: (itemId: string, qty: number) => void;
  onSell: (itemId: string, qty: number) => void;
  onClose: () => void;
}

const SHOP_TITLES: Record<ShopId | 'shipping_bin', { title: string; titleVi: string; desc: string }> = {
  seed_shop: {
    title: 'Seed Shop',
    titleVi: 'Cửa hàng Hạt giống',
    desc: 'Buy fresh crop seeds to plant in your private garden.',
  },
  tool_shop: {
    title: 'Tool Shop',
    titleVi: 'Cửa hàng Công cụ',
    desc: 'Upgrade your Axe, Hoe, Watering Can, Shovel, and Scythe.',
  },
  food_shop: {
    title: 'Food Shop',
    titleVi: 'Cửa hàng Thức ăn',
    desc: 'Keep Energy and Hunger high with bakery meals and drinks.',
  },
  general_store: {
    title: 'General Store',
    titleVi: 'Cửa hàng Tạp hóa',
    desc: 'Buy Organic Fertilizer, Wood, Stone, or sell your harvest.',
  },
  shipping_bin: {
    title: 'Garden Sell Crate',
    titleVi: 'Thùng bán Nông sản',
    desc: 'Sell harvested crops and gathered resources right from your garden!',
  },
};

export const ShopModal: React.FC<ShopModalProps> = ({
  shopId,
  coins,
  playerLevel,
  inventory,
  showVietnamese,
  onBuy,
  onSell,
  onClose,
}) => {
  const [tab, setTab] = useState<'buy' | 'sell'>(shopId === 'shipping_bin' ? 'sell' : 'buy');
  const meta = SHOP_TITLES[shopId];
  const buyCatalog = shopId === 'shipping_bin' ? [] : SHOP_CATALOGS[shopId];
  const sellableItems = inventory.filter((s) => {
    const def = ITEMS[s.itemId];
    return def && def.category !== 'tool' && def.sellPrice > 0;
  });

  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[#132219] border border-emerald-800/70 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-900/60">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              {meta.title} {showVietnamese ? `· ${meta.titleVi}` : ''}
            </h2>
            <p className="text-xs text-stone-400">{meta.desc}</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-amber-300 tabular-nums">
              <Coins className="w-4 h-4" />
              <span>{coins} Coins</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shop"
              className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {shopId !== 'shipping_bin' && (
          <div className="px-6 pt-3 flex items-center gap-2 border-b border-emerald-900/40 pb-3">
            <button
              type="button"
              onClick={() => setTab('buy')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'buy' ? 'bg-emerald-600 text-white' : 'bg-[#0d1912] text-stone-300 hover:text-white'
              }`}
            >
              Buy Items
            </button>
            <button
              type="button"
              onClick={() => setTab('sell')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'sell' ? 'bg-amber-600 text-white' : 'bg-[#0d1912] text-stone-300 hover:text-white'
              }`}
            >
              Sell Crops & Goods ({sellableItems.length})
            </button>
          </div>
        )}

        <div className="p-6 overflow-y-auto space-y-3">
          {tab === 'buy' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {buyCatalog.map((itemId) => {
                const def = ITEMS[itemId];
                if (!def) return null;
                const locked = playerLevel < def.unlockLevel;
                const affordable = coins >= def.buyPrice;
                return (
                  <div
                    key={itemId}
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                      locked
                        ? 'bg-[#0b150f] border-emerald-950 opacity-60'
                        : 'bg-[#0e1b13] border-emerald-800/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="text-2xl">{def.icon}</span>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-semibold text-sm text-white">{def.name}</h3>
                              <button
                                type="button"
                                onClick={() => speakEnglishWord(def.name)}
                                className="text-emerald-400 hover:text-emerald-200"
                                title="Pronounce"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-[11px] font-mono-num text-emerald-300">
                              {def.ipa} {showVietnamese ? `· ${def.vietnamese}` : ''}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-mono-num font-bold text-amber-300">{def.buyPrice}c</span>
                      </div>
                      <p className="mt-2 text-xs text-stone-300">{def.description}</p>
                      {showVietnamese && <p className="mt-1 text-[11px] text-stone-400">{def.descriptionVi}</p>}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-emerald-900/40">
                      <span className="text-[11px] text-stone-400">
                        {locked ? `Unlocks at Lv.${def.unlockLevel}` : `Lv.${def.unlockLevel}+`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {def.category !== 'tool' && !locked && (
                          <button
                            type="button"
                            disabled={coins < def.buyPrice * 5}
                            onClick={() => onBuy(def.id, 5)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#182d20] hover:bg-[#223e2c] text-xs font-medium text-emerald-200 disabled:opacity-40"
                          >
                            Buy ×5
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={locked || !affordable}
                          onClick={() => onBuy(def.id, 1)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white disabled:opacity-40"
                        >
                          {locked ? 'Locked' : 'Buy 1'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : sellableItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-stone-400">
              You have no harvested crops or resources to sell yet. Grow crops in your garden or chop wood in the forest!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {sellableItems.map((slot) => {
                const def = ITEMS[slot.itemId];
                if (!def) return null;
                return (
                  <div
                    key={slot.itemId}
                    className="p-4 rounded-xl border bg-[#0e1b13] border-emerald-800/60 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-2xl">{def.icon}</span>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-white truncate">
                          {def.name} ×{slot.quantity}
                        </h3>
                        <p className="text-xs text-amber-300 tabular-nums">
                          {def.sellPrice} Coins each {showVietnamese ? `· ${def.vietnamese}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSell(slot.itemId, 1)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white"
                      >
                        Sell 1
                      </button>
                      {slot.quantity > 1 && (
                        <button
                          type="button"
                          onClick={() => onSell(slot.itemId, slot.quantity)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-800 hover:bg-amber-700 text-xs font-semibold text-white"
                        >
                          All
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
