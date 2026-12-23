import React, { useState } from 'react';
import { NpcDef } from '../types/game';
import { Send, Sparkles, Volume2, X } from 'lucide-react';
import { speakEnglishWord } from '../services/audio';

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  grammarCorrection?: string;
  vietnameseHint?: string;
  followUpQuestion?: string;
  bonusWord?: { word: string; ipa: string; vietnamese: string } | null;
}

interface NpcChatModalProps {
  npc: NpcDef;
  playerLevel: number;
  showVietnamese: boolean;
  onRewardPractice: (xp: number, coins: number) => void;
  onOpenTopicHouse?: () => void;
  onClose: () => void;
}

export const NpcChatModal: React.FC<NpcChatModalProps> = ({
  npc,
  playerLevel,
  showVietnamese,
  onRewardPractice,
  onOpenTopicHouse,
  onClose,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'model',
      text: npc.greeting,
      vietnameseHint: showVietnamese ? npc.greetingVi : undefined,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;

    setError(null);
    const nextHistory = [...messages, { role: 'user' as const, text: clean }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/npc/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          npcName: npc.name,
          npcRole: npc.role,
          topic: npc.topic,
          personality: npc.personality,
          playerLevel,
          playerMessage: clean,
          showVietnamese,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not reach the NPC tutor.');
      }

      const modelMsg: ChatMessage = {
        role: 'model',
        text: data.reply,
        grammarCorrection: data.grammarCorrection || undefined,
        vietnameseHint: data.vietnameseHint || undefined,
        followUpQuestion: data.followUpQuestion || undefined,
        bonusWord: data.bonusWord || null,
      };
      setMessages((prev) => [...prev, modelMsg]);
      speakEnglishWord(data.reply);
      onRewardPractice(18, 8);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to connect to NPC AI.');
    } finally {
      setLoading(false);
    }
  };

  const quickStarters = [
    'I am growing carrots today.',
    'Can you teach me a new word?',
    'Explain that in Vietnamese please.',
  ];

  return (
    <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#132219] border border-emerald-800/70 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-emerald-900/60 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/src/assets/images/npc_mentor_avatar_pixel_1797649050063.jpg"
              alt={npc.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-md object-cover border-2 border-emerald-500/80 shrink-0 pixelated"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-white truncate">{npc.name}</h2>
                <span className="text-xs text-emerald-300">· {npc.role}</span>
              </div>
              <p className="text-xs text-stone-400 truncate">
                Topic: {npc.topic} · Level {playerLevel} Tutor (+18 XP per reply)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {npc.topicId && onOpenTopicHouse && (
              <button
                type="button"
                onClick={onOpenTopicHouse}
                className="px-3 py-1.5 rounded-lg bg-[#1a3123] border border-emerald-700/60 text-xs font-medium text-emerald-200 hover:text-white"
              >
                Open Lessons
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close NPC chat"
              className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="p-5 overflow-y-auto flex-1 space-y-3.5 bg-[#0d1912]">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl p-3.5 text-sm space-y-2 ${
                  m.role === 'user'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#15281d] border border-emerald-800/60 text-stone-100'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="leading-relaxed">{m.text}</p>
                  {m.role === 'model' && (
                    <button
                      type="button"
                      onClick={() => speakEnglishWord(m.text)}
                      title="Hear pronunciation"
                      className="text-emerald-300 hover:text-white shrink-0 mt-0.5"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {m.grammarCorrection && (
                  <div className="p-2.5 rounded-xl bg-amber-950/60 border border-amber-700/50 text-xs text-amber-200">
                    <strong>Grammar Tip:</strong> {m.grammarCorrection}
                  </div>
                )}

                {m.vietnameseHint && (
                  <p className="text-xs text-emerald-200/85 border-t border-emerald-800/50 pt-1.5">
                    🇻🇳 {m.vietnameseHint}
                  </p>
                )}

                {m.followUpQuestion && (
                  <p className="text-xs font-medium text-sky-200">💬 {m.followUpQuestion}</p>
                )}

                {m.bonusWord && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-emerald-800/50 text-xs">
                    <span>
                      <Sparkles className="w-3 h-3 inline text-amber-300 mr-1" />
                      <strong>{m.bonusWord.word}</strong>{' '}
                      <span className="font-mono-num text-emerald-300">{m.bonusWord.ipa}</span> ·{' '}
                      {m.bonusWord.vietnamese}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakEnglishWord(m.bonusWord!.word)}
                      className="text-emerald-300 hover:text-white"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="px-4 py-2.5 rounded-2xl bg-[#15281d] border border-emerald-800/60 text-xs text-emerald-300">
                {npc.name} is thinking in English...
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-950/70 border border-red-700/60 text-xs text-red-200">{error}</div>
          )}
        </div>

        {/* Quick prompts + Input */}
        <div className="p-4 border-t border-emerald-900/60 bg-[#132219] space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {quickStarters.map((qs) => (
              <button
                key={qs}
                type="button"
                disabled={loading}
                onClick={() => sendMessage(qs)}
                className="px-2.5 py-1 rounded-lg bg-[#0d1912] border border-emerald-800/60 text-[11px] text-stone-300 hover:text-white"
              >
                “{qs}”
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={240}
              placeholder="Reply in English (e.g. I am growing tomatoes)..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#0b150f] border border-emerald-800/70 text-sm text-white focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center gap-1.5 disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
