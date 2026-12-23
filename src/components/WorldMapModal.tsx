import React from 'react';
import { BRIDGES, BUILDINGS, GARDEN_BOUNDS, ROADS, WATER_BODIES, WORLD_HEIGHT, WORLD_WIDTH } from '../data/worldData';
import { RemotePlayer } from '../types/game';
import { Compass, X } from 'lucide-react';

interface WorldMapModalProps {
  playerX: number;
  playerY: number;
  remotePlayers: RemotePlayer[];
  discoveredAreas: string[];
  onSelectPlayer?: (player: RemotePlayer) => void;
  onClose: () => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  playerX,
  playerY,
  remotePlayers,
  discoveredAreas,
  onSelectPlayer,
  onClose,
}) => {
  const toPctX = (x: number) => `${(x / WORLD_WIDTH) * 100}%`;
  const toPctY = (y: number) => `${(y / WORLD_HEIGHT) * 100}%`;

  return (
    <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#132219] border border-emerald-800/70 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-900/60">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">World Map (5200 × 4000)</h2>
              <p className="text-xs text-stone-400 tabular-nums">
                Position: ({Math.round(playerX)}, {Math.round(playerY)}) · Areas Discovered: {discoveredAreas.length}/7
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close world map"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div
            className="relative w-full aspect-[13/10] rounded-sm overflow-hidden bg-[#3a733b] border-2 border-emerald-700/90 shadow-inner pixelated"
            style={{
              backgroundImage:
                'linear-gradient(45deg, rgba(255,255,255,0.035) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.035) 75%), linear-gradient(45deg, rgba(255,255,255,0.035) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.035) 75%)',
              backgroundSize: '24px 24px',
              backgroundPosition: '0 0, 12px 12px',
            }}
          >
            {/* Roads */}
            {ROADS.map((r, i) => (
              <div
                key={i}
                className="absolute bg-[#c2b280] border border-[#8c7a4d]"
                style={{
                  left: toPctX(r.x),
                  top: toPctY(r.y),
                  width: toPctX(r.w),
                  height: toPctY(r.h),
                }}
              />
            ))}

            {/* Water */}
            {WATER_BODIES.map((w, i) => (
              <div
                key={i}
                className="absolute bg-sky-500 border-2 border-sky-800"
                style={{
                  left: toPctX(w.x),
                  top: toPctY(w.y),
                  width: toPctX(w.w),
                  height: toPctY(w.h),
                }}
              />
            ))}

            {/* Bridges */}
            {BRIDGES.map((br, i) => (
              <div
                key={i}
                className="absolute bg-amber-800 border-2 border-amber-950"
                style={{
                  left: toPctX(br.x),
                  top: toPctY(br.y),
                  width: toPctX(br.w),
                  height: toPctY(br.h),
                }}
              />
            ))}

            {/* Garden Bounds */}
            <div
              className="absolute border-2 border-dashed border-amber-300 bg-amber-300/15"
              style={{
                left: toPctX(GARDEN_BOUNDS.x),
                top: toPctY(GARDEN_BOUNDS.y),
                width: toPctX(GARDEN_BOUNDS.w),
                height: toPctY(GARDEN_BOUNDS.h),
              }}
            />

            {/* Buildings */}
            {BUILDINGS.map((b) => (
              <div
                key={b.id}
                title={b.name}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                style={{ left: toPctX(b.x + b.w / 2), top: toPctY(b.y + b.h / 2) }}
              >
                <span
                  className="w-3.5 h-3.5 border-2 border-[#1b1410]"
                  style={{
                    backgroundColor:
                      b.kind === 'player_house'
                        ? '#f59e0b'
                        : b.kind === 'shop'
                          ? '#10b981'
                          : b.kind === 'english_house'
                            ? '#ec4899'
                            : '#94a3b8',
                  }}
                />
                <span className="mt-0.5 px-1 bg-black/85 border border-stone-700 text-[9px] font-mono-num text-white whitespace-nowrap">
                  {b.name.replace('House of ', '')}
                </span>
              </div>
            ))}

            {/* Remote Players (clickable to view profile / duel / donate) */}
            {remotePlayers.map((rp) => (
              <button
                key={rp.uid}
                type="button"
                onClick={() => onSelectPlayer?.(rp)}
                title={rp.inPrivateGarden ? `${rp.displayName} (in Private Garden) — Click to view` : `${rp.displayName} — Click to view`}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-[5] hover:scale-110 transition-transform cursor-pointer"
                style={{ left: toPctX(rp.x), top: toPctY(rp.y) }}
              >
                <span
                  className={`w-3.5 h-3.5 border-2 border-slate-950 ${
                    rp.inPrivateGarden ? 'bg-violet-400' : 'bg-sky-300'
                  }`}
                />
                <span className="mt-0.5 px-1 bg-black/85 border border-sky-700 text-[9px] font-mono-num text-sky-200 whitespace-nowrap">
                  {rp.displayName}
                  {rp.inPrivateGarden ? ' (Garden)' : ''}
                </span>
              </button>
            ))}

            {/* Local Player */}
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10"
              style={{ left: toPctX(playerX), top: toPctY(playerY) }}
            >
              <span className="w-4 h-4 bg-white border-2 border-red-500" />
              <span className="mt-0.5 px-1.5 py-0.5 bg-red-600 border border-red-950 text-[9px] font-mono-num font-bold text-white whitespace-nowrap">
                YOU
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-stone-300">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 bg-white border-2 border-red-500 inline-block" /> Your Position
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 bg-amber-500 border border-black inline-block" /> Your Farmhouse & Garden
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 bg-emerald-500 border border-black inline-block" /> 4 Village Shops
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 bg-pink-500 border border-black inline-block" /> 10 English Houses
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 bg-sky-300 border border-slate-900 inline-block" /> Online (Public Areas)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 bg-violet-400 border border-slate-900 inline-block" /> Online (Private Garden)
            </span>
          </div>

          {remotePlayers.length > 0 && (
            <div className="pt-2 border-t border-emerald-900/60">
              <p className="text-xs font-semibold text-emerald-300 mb-2">
                Online Players on this Server ({remotePlayers.length + 1}) — click a player to view profile, challenge, or donate coins
              </p>
              <div className="flex flex-wrap gap-2">
                {remotePlayers.map((rp) => (
                  <button
                    key={rp.uid}
                    type="button"
                    onClick={() => onSelectPlayer?.(rp)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0d1912] hover:bg-emerald-900/50 border border-emerald-800/60 hover:border-emerald-400 text-xs text-stone-200 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${rp.inPrivateGarden ? 'bg-violet-400' : 'bg-sky-300'}`}
                    />
                    <span className="font-medium">{rp.displayName}</span>
                    <span className="text-stone-400">Lv.{rp.level}</span>
                    <span className="text-[10px] text-stone-400">
                      · {rp.inPrivateGarden ? 'Private Garden' : 'Public World'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
