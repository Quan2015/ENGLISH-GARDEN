import React, { useMemo, useState } from 'react';
import { HOUSE_TOPICS, LEVEL_BANDS, VOCAB_LIBRARY } from '../data/englishData';
import { EnglishLevelBand, HouseTopicId, VocabWord } from '../types/game';
import { BookOpen, CheckCircle2, Headphones, HelpCircle, Sparkles, Volume2, X } from 'lucide-react';
import { speakEnglishWord } from '../services/audio';

interface EnglishLearningModalProps {
  initialTopic?: HouseTopicId | null;
  learnedWords: string[];
  showVietnamese: boolean;
  onWordMastered: (wordId: string, coinsReward: number, xpReward: number) => void;
  onTalkTopicNpc?: (npcId: string) => void;
  onClose: () => void;
}

type QuizMode = 'multiple_choice' | 'fill_blank' | 'visual_match' | 'listen_choose' | 'sentence_order';

export const EnglishLearningModal: React.FC<EnglishLearningModalProps> = ({
  initialTopic,
  learnedWords,
  showVietnamese,
  onWordMastered,
  onTalkTopicNpc,
  onClose,
}) => {
  const [selectedTopic, setSelectedTopic] = useState<HouseTopicId | 'all'>(initialTopic || 'all');
  const [selectedLevel, setSelectedLevel] = useState<EnglishLevelBand | 'all'>('all');
  const [tab, setTab] = useState<'study' | 'quiz'>('study');

  // Quiz state
  const [quizMode, setQuizMode] = useState<QuizMode>('multiple_choice');
  const [quizIdx, setQuizIdx] = useState(0);
  const [fillInput, setFillInput] = useState('');
  const [pickedWords, setPickedWords] = useState<string[]>([]);
  const [quizFeedback, setQuizFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const activeTopicMeta = selectedTopic === 'all' ? null : HOUSE_TOPICS.find((t) => t.id === selectedTopic) || null;

  const filteredWords = useMemo(() => {
    return VOCAB_LIBRARY.filter((w) => {
      if (selectedTopic !== 'all' && w.topic !== selectedTopic) return false;
      if (selectedLevel !== 'all' && w.level !== selectedLevel) return false;
      return true;
    });
  }, [selectedTopic, selectedLevel]);

  const quizPool = filteredWords.length >= 4 ? filteredWords : VOCAB_LIBRARY;
  const currentQuizWord: VocabWord = quizPool[quizIdx % quizPool.length];

  const choiceOptions = useMemo(() => {
    const others = VOCAB_LIBRARY.filter((w) => w.id !== currentQuizWord.id)
      .sort((a, b) => a.word.localeCompare(b.word))
      .slice(0, 3);
    const list = [currentQuizWord, ...others];
    // Deterministic shuffle based on quizIdx
    return list.sort((a, b) => ((a.id.charCodeAt(2) + quizIdx) % 7) - ((b.id.charCodeAt(2) + quizIdx) % 7));
  }, [currentQuizWord, quizIdx]);

  const scrambledSentence = useMemo(() => {
    return [...currentQuizWord.sentenceParts].sort(
      (a, b) => ((a.charCodeAt(0) * 3 + quizIdx) % 11) - ((b.charCodeAt(0) * 3 + quizIdx) % 11)
    );
  }, [currentQuizWord, quizIdx]);

  const nextQuestion = () => {
    setQuizIdx((prev) => prev + 1);
    setFillInput('');
    setPickedWords([]);
    setQuizFeedback(null);
  };

  const handleCorrect = (word: VocabWord) => {
    setQuizFeedback({
      ok: true,
      msg: `Correct! "${word.word}" (${word.ipa}) = ${word.vietnamese}. +15 Coins, +20 XP!`,
    });
    onWordMastered(word.id, 15, 20);
  };

  const handleWrong = (hint: string) => {
    setQuizFeedback({ ok: false, msg: hint });
  };

  const maskedExample = currentQuizWord.example.replace(
    new RegExp(currentQuizWord.word, 'i'),
    '_____'
  );

  return (
    <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#132219] border border-emerald-800/70 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-900/60 gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-white truncate">
              {activeTopicMeta ? `${activeTopicMeta.icon} ${activeTopicMeta.title}` : '📚 English Learning Studio'}
            </h2>
            <p className="text-xs text-stone-400">
              {activeTopicMeta
                ? `${activeTopicMeta.description} ${showVietnamese ? `(${activeTopicMeta.titleVi})` : ''}`
                : `Mastered ${learnedWords.length} / ${VOCAB_LIBRARY.length} words across 10 themed houses`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {activeTopicMeta && onTalkTopicNpc && (
              <button
                type="button"
                onClick={() => onTalkTopicNpc(activeTopicMeta.npcId)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white whitespace-nowrap"
              >
                Practice with House Tutor (AI)
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close English learning"
              className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mode & Filter Bar */}
        <div className="px-6 py-3 border-b border-emerald-900/50 bg-[#0f1c14] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('study')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                tab === 'study' ? 'bg-emerald-600 text-white' : 'bg-[#15261c] text-stone-300 hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Vocabulary Cards</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('quiz');
                setQuizFeedback(null);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                tab === 'quiz' ? 'bg-amber-600 text-white' : 'bg-[#15261c] text-stone-300 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>5-Mode Quiz Arena</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedTopic}
              onChange={(e) => setSelectedTopic(e.target.value as HouseTopicId | 'all')}
              className="px-2.5 py-1.5 rounded-lg bg-[#14251b] border border-emerald-800/70 text-xs text-white focus:outline-none"
            >
              <option value="all">All 10 House Topics</option>
              {HOUSE_TOPICS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.icon} {t.title}
                </option>
              ))}
            </select>

            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value as EnglishLevelBand | 'all')}
              className="px-2.5 py-1.5 rounded-lg bg-[#14251b] border border-emerald-800/70 text-xs text-white focus:outline-none"
            >
              <option value="all">All Levels</option>
              {LEVEL_BANDS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {tab === 'study' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredWords.map((w) => {
                const learned = learnedWords.includes(w.id);
                return (
                  <div
                    key={w.id}
                    className={`p-4 rounded-xl border transition-colors ${
                      learned ? 'bg-emerald-950/35 border-emerald-600/60' : 'bg-[#0e1b13] border-emerald-900/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="text-3xl">{w.emoji}</span>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold text-base text-white">{w.word}</h3>
                            <span className="text-xs text-stone-400">· {w.level}</span>
                          </div>
                          <p className="text-xs font-mono-num text-emerald-300">{w.ipa}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => speakEnglishWord(`${w.word}. ${w.example}`)}
                          title="Listen to word & example"
                          className="p-2 rounded-lg bg-[#182c20] text-emerald-300 hover:text-white"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            speakEnglishWord(w.word);
                            if (!learned) onWordMastered(w.id, 10, 15);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                            learned
                              ? 'bg-emerald-800/50 text-emerald-200'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{learned ? 'Learned' : 'Learn (+15 XP)'}</span>
                        </button>
                      </div>
                    </div>

                    {showVietnamese && (
                      <p className="mt-2 text-xs font-medium text-amber-300">Nghĩa: {w.vietnamese}</p>
                    )}

                    <p className="mt-2 text-xs text-stone-200 italic">“{w.example}”</p>
                    {showVietnamese && <p className="mt-1 text-[11px] text-stone-400">{w.exampleVi}</p>}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="max-w-2xl mx-auto space-y-5">
              {/* 5 Quiz Mode Selector */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['multiple_choice', '1. Choose Answer'],
                    ['fill_blank', '2. Fill Blank'],
                    ['visual_match', '3. Match Picture'],
                    ['listen_choose', '4. Listen & Pick'],
                    ['sentence_order', '5. Arrange Sentence'],
                  ] as [QuizMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setQuizMode(mode);
                      setQuizFeedback(null);
                      setFillInput('');
                      setPickedWords([]);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      quizMode === mode
                        ? 'bg-amber-600 text-white'
                        : 'bg-[#0d1912] border border-emerald-900/60 text-stone-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Quiz Card */}
              <div className="p-6 rounded-2xl bg-[#0e1b13] border border-emerald-800/70 space-y-4">
                <div className="flex items-center justify-between text-xs text-stone-400">
                  <span>
                    Topic: <strong className="text-emerald-300 capitalize">{currentQuizWord.topic}</strong> · Level:{' '}
                    {currentQuizWord.level}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakEnglishWord(currentQuizWord.word)}
                    className="flex items-center gap-1 text-emerald-300 hover:text-white"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Hear Word</span>
                  </button>
                </div>

                {quizMode === 'multiple_choice' && (
                  <>
                    <div className="text-center py-2">
                      <span className="text-4xl block mb-2">{currentQuizWord.emoji}</span>
                      <h3 className="text-lg font-bold text-white">
                        What is the meaning of <span className="text-amber-300">“{currentQuizWord.word}”</span>?
                      </h3>
                      <p className="text-xs font-mono-num text-emerald-300 mt-1">{currentQuizWord.ipa}</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {choiceOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            opt.id === currentQuizWord.id
                              ? handleCorrect(currentQuizWord)
                              : handleWrong(`Not quite! "${opt.word}" means ${opt.vietnamese}. Try again!`)
                          }
                          className="p-3.5 rounded-xl bg-[#15281c] hover:bg-[#1c3525] border border-emerald-800/60 text-sm text-white font-medium text-left"
                        >
                          {opt.vietnamese}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {quizMode === 'fill_blank' && (
                  <>
                    <div className="space-y-2">
                      <p className="text-xs text-stone-400 flex items-center gap-1.5">
                        <HelpCircle className="w-3.5 h-3.5 text-amber-300" />
                        <span>Type the missing English word ({currentQuizWord.vietnamese}):</span>
                      </p>
                      <p className="text-base text-white font-medium bg-[#13241a] p-4 rounded-xl border border-emerald-900/60">
                        {maskedExample}
                      </p>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (fillInput.trim().toLowerCase() === currentQuizWord.word.toLowerCase()) {
                          handleCorrect(currentQuizWord);
                        } else {
                          handleWrong(`Hint: Starts with "${currentQuizWord.word.slice(0, 2)}..." (${currentQuizWord.ipa})`);
                        }
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={fillInput}
                        onChange={(e) => setFillInput(e.target.value)}
                        placeholder="Type the English word..."
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#09120c] border border-emerald-800/70 text-sm text-white focus:outline-none focus:border-emerald-400"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                      >
                        Check
                      </button>
                    </form>
                  </>
                )}

                {quizMode === 'visual_match' && (
                  <>
                    <div className="text-center py-2">
                      <span className="text-6xl block mb-2">{currentQuizWord.emoji}</span>
                      <h3 className="text-base font-semibold text-white">Match the picture to the correct English word</h3>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {choiceOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            opt.id === currentQuizWord.id
                              ? handleCorrect(currentQuizWord)
                              : handleWrong(`That's ${opt.emoji} (${opt.word}). Look closely at the picture!`)
                          }
                          className="p-3.5 rounded-xl bg-[#15281c] hover:bg-[#1c3525] border border-emerald-800/60 text-sm font-semibold text-white"
                        >
                          {opt.word} <span className="block text-[11px] font-mono-num text-emerald-300">{opt.ipa}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {quizMode === 'listen_choose' && (
                  <>
                    <div className="text-center py-3 space-y-3">
                      <p className="text-sm text-stone-300">Click Listen, then choose the word you heard:</p>
                      <button
                        type="button"
                        onClick={() => speakEnglishWord(currentQuizWord.word)}
                        className="mx-auto px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold flex items-center gap-2"
                      >
                        <Headphones className="w-4 h-4" />
                        <span>Play Audio</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {choiceOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            opt.id === currentQuizWord.id
                              ? handleCorrect(currentQuizWord)
                              : handleWrong(`Not "${opt.word}". Click Play Audio again to listen carefully!`)
                          }
                          className="p-3.5 rounded-xl bg-[#15281c] hover:bg-[#1c3525] border border-emerald-800/60 text-sm font-semibold text-white"
                        >
                          {opt.emoji} {opt.word}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {quizMode === 'sentence_order' && (
                  <>
                    <div>
                      <p className="text-xs text-stone-400 mb-1">Arrange the words into a natural English sentence:</p>
                      {showVietnamese && <p className="text-xs text-amber-300 mb-2">Gợi ý: {currentQuizWord.exampleVi}</p>}
                      <div className="min-h-[48px] p-3 rounded-xl bg-[#09120c] border border-emerald-800/70 flex flex-wrap gap-2">
                        {pickedWords.length === 0 ? (
                          <span className="text-xs text-stone-500">Click words below in order...</span>
                        ) : (
                          pickedWords.map((pw, i) => (
                            <button
                              key={`${pw}_${i}`}
                              type="button"
                              onClick={() => setPickedWords((prev) => prev.filter((_, idx) => idx !== i))}
                              className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-xs font-medium"
                            >
                              {pw}
                            </button>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {scrambledSentence.map((token, idx) => (
                        <button
                          key={`${token}_${idx}`}
                          type="button"
                          onClick={() => setPickedWords((prev) => [...prev, token])}
                          className="px-3 py-1.5 rounded-lg bg-[#172c1f] hover:bg-[#203b2a] border border-emerald-700/60 text-xs font-medium text-white"
                        >
                          {token}
                        </button>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPickedWords([])}
                        className="px-3 py-2 rounded-xl bg-[#16271d] text-xs text-stone-300"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const joined = pickedWords.join(' ').trim();
                          const target = currentQuizWord.sentenceParts.join(' ').trim();
                          if (joined === target) {
                            handleCorrect(currentQuizWord);
                          } else {
                            handleWrong(`Expected order: "${target}"`);
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                      >
                        Verify Sentence
                      </button>
                    </div>
                  </>
                )}

                {quizFeedback && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                      quizFeedback.ok
                        ? 'bg-emerald-950/80 border-emerald-500/70 text-emerald-200'
                        : 'bg-amber-950/70 border-amber-600/70 text-amber-200'
                    }`}
                  >
                    <span>{quizFeedback.msg}</span>
                    <button
                      type="button"
                      onClick={nextQuestion}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold whitespace-nowrap shrink-0"
                    >
                      Next Question →
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
