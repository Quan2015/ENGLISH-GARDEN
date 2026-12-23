import React from 'react';
import { SERVERS } from '../data/items';
import { ServerId } from '../types/game';
import { Cloud, Globe, Languages, LogOut, Volume2, VolumeX, X } from 'lucide-react';

interface SettingsModalProps {
  serverId: ServerId;
  showVietnamese: boolean;
  muted: boolean;
  saving: boolean;
  onToggleVietnamese: () => void;
  onToggleMute: () => void;
  onManualSave: () => void;
  onSwitchServer: () => void;
  onLogout: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  serverId,
  showVietnamese,
  muted,
  saving,
  onToggleVietnamese,
  onToggleMute,
  onManualSave,
  onSwitchServer,
  onLogout,
  onClose,
}) => {
  const srvName = SERVERS.find((s) => s.id === serverId)?.name || serverId;

  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#132219] border border-emerald-800/70 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-900/60">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Game Settings</h2>
            <p className="text-xs text-stone-400">Server: {srvName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#0e1b13] border border-emerald-800/60">
            <div className="flex items-center gap-3">
              <Languages className="w-5 h-5 text-emerald-300" />
              <div>
                <p className="text-sm font-semibold text-white">Vietnamese Subtitles</p>
                <p className="text-xs text-stone-400">Show Vietnamese meanings beside English UI & lessons</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleVietnamese}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                showVietnamese ? 'bg-emerald-600 text-white' : 'bg-[#1a2e22] text-stone-300'
              }`}
            >
              {showVietnamese ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#0e1b13] border border-emerald-800/60">
            <div className="flex items-center gap-3">
              {muted ? <VolumeX className="w-5 h-5 text-stone-400" /> : <Volume2 className="w-5 h-5 text-emerald-300" />}
              <div>
                <p className="text-sm font-semibold text-white">Nature & Tool Sound FX</p>
                <p className="text-xs text-stone-400">Birdsong, water murmur, chopping & harvest sounds</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                !muted ? 'bg-emerald-600 text-white' : 'bg-[#1a2e22] text-stone-300'
              }`}
            >
              {!muted ? 'ON' : 'MUTED'}
            </button>
          </div>

          <div className="p-4 rounded-xl bg-[#0e1b13] border border-emerald-900/60 text-xs text-stone-300 space-y-1.5">
            <p className="font-semibold text-white mb-1">Keyboard Controls</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <span>W / A / S / D: Move</span>
              <span>Shift: Sprint</span>
              <span>Space: Use Tool / Harvest</span>
              <span>E: Enter House / Shop / Well</span>
              <span>T: Talk to NPC (AI)</span>
              <span>F: Eat Food</span>
              <span>I: Inventory</span>
              <span>M: World Map</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onManualSave}
              className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Cloud className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Cloud'}</span>
            </button>
            <button
              type="button"
              onClick={onSwitchServer}
              className="py-2.5 px-3 rounded-xl bg-[#192f22] hover:bg-[#22402e] text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Globe className="w-4 h-4" />
              <span>Change Server</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="py-2.5 px-3 rounded-xl bg-red-950/70 hover:bg-red-900/80 border border-red-800/60 text-red-200 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
