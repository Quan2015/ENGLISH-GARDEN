import React from 'react';
import { ITEMS } from '../data/items';
import { InventorySlot } from '../types/game';
import { ArrowUpDown, Volume2, X } from 'lucide-react';
import { speakEnglishWord } from '../services/audio';

interface InventoryModalProps {
  inventory: InventorySlot[];
  equippedSlot: number;
  showVietnamese: boolean;
  onSelectSlot: (idx: number) => void;
  onEatItem: (itemId: string) => void;
  onSort: () => void;
  onClose: () => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  inventory,
  equippedSlot,
  showVietnamese,
  onSelectSlot,
  onEatItem,
  onSort,
  onClose,
}) => {
  const selectedSlot = inventory[equippedSlot];
  const selectedDef = selectedSlot ? ITEMS[selectedSlot.itemId] : null;

  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#132219] border border-emerald-800/70 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-900/60">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Backpack Inventory</h2>
            <p className="text-xs text-stone-400 tabular-nums">
              {inventory.length} / 24 slots used · {showVietnamese ? 'Túi đồ cá nhân' : 'Tools, Seeds & Harvest'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSort}
              className="px-3 py-1.5 rounded-lg bg-[#0d1812] border border-emerald-800/60 text-xs font-medium text-emerald-200 hover:text-white flex items-center gap-1.5"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>Sort</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inventory"
              className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* 24-Slot Grid */}
          <div className="md:col-span-7 grid grid-cols-4 sm:grid-cols-6 gap-2.5">
            {Array.from({ length: 24 }).map((_, idx) => {
              const slot = inventory[idx];
              const def = slot ? ITEMS[slot.itemId] : null;
              const isSelected = idx === equippedSlot;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectSlot(idx)}
                  className={`relative aspect-square rounded-xl border flex flex-col items-center justify-center transition-all ${
                    isSelected
                      ? 'bg-emerald-800/50 border-amber-400 ring-1 ring-amber-400/50'
                      : slot
                        ? 'bg-[#0d1912] border-emerald-800/60 hover:border-emerald-500'
                        : 'bg-[#0a130e] border-emerald-950/80 opacity-60'
                  }`}
                >
                  {def && (
                    <>
                      <span className="text-2xl leading-none">{def.icon}</span>
                      <span className="mt-1 text-[10px] text-stone-300 truncate max-w-[90%] px-1">{def.name}</span>
                      {slot.quantity > 1 && (
                        <span className="absolute top-1 right-1.5 text-[10px] font-mono-num font-bold text-amber-300">
                          {slot.quantity}
                        </span>
                      )}
                      {idx < 8 && (
                        <span className="absolute top-1 left-1.5 text-[9px] font-mono-num text-stone-500">
                          {idx + 1}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>

          {/* Item Inspector */}
          <div className="md:col-span-5 bg-[#0d1912] border border-emerald-900/60 rounded-xl p-4 flex flex-col justify-between">
            {selectedDef && selectedSlot ? (
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{selectedDef.icon}</span>
                    <div>
                      <h3 className="font-semibold text-base text-white">{selectedDef.name}</h3>
                      <p className="text-xs font-mono-num text-emerald-300">{selectedDef.ipa}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakEnglishWord(selectedDef.name)}
                    title="Pronounce English word"
                    className="p-2 rounded-lg bg-emerald-900/50 text-emerald-300 hover:text-white"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {showVietnamese && (
                  <p className="mt-2 text-xs text-amber-200 font-medium">Nghĩa: {selectedDef.vietnamese}</p>
                )}

                <p className="mt-3 text-xs text-stone-300 leading-relaxed">{selectedDef.description}</p>
                {showVietnamese && (
                  <p className="mt-1 text-xs text-stone-400 leading-relaxed">{selectedDef.descriptionVi}</p>
                )}

                <div className="mt-4 pt-3 border-t border-emerald-900/50 text-xs text-stone-300 space-y-1 tabular-nums">
                  <div className="flex justify-between">
                    <span>Category</span>
                    <span className="capitalize text-white">{selectedDef.category}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Quantity</span>
                    <span className="text-white">{selectedSlot.quantity}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Sell Value</span>
                    <span className="text-amber-300">{selectedDef.sellPrice} Coins</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-stone-500">
                Select any item in your backpack to inspect its English name, IPA, and stats.
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2">
              {selectedDef && (selectedDef.restoreEnergy || selectedDef.restoreHunger) && (
                <button
                  type="button"
                  onClick={() => onEatItem(selectedDef.id)}
                  className="w-full py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                >
                  Eat {selectedDef.name} [F]
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 px-4 rounded-xl bg-[#16271d] hover:bg-[#1c3225] text-stone-200 text-xs font-medium"
              >
                Equip & Resume
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
