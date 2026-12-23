import React, { useState } from 'react';
import { CheckCircle2, HelpCircle, Loader2, Send, Sprout, Volume2, X, XCircle } from 'lucide-react';
import { ActionQuizQuestion, checkEssayLocally } from '../data/quizGenerator';
import { speakEnglishWord } from '../services/audio';

interface ActionQuizModalProps {
  title: string;
  subtitle: string;
  question: ActionQuizQuestion;
  showVietnamese: boolean;
  feeNote?: string;
  retryLabel?: string;
  onSuccess: () => void;
  onRetryNew?: () => void;
  onClose: () => void;
}

export const ActionQuizModal: React.FC<ActionQuizModalProps> = ({
  title,
  subtitle,
  question,
  showVietnamese,
  feeNote,
  retryLabel,
  onSuccess,
  onRetryNew,
  onClose,
}) => {
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [essayInput, setEssayInput] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ passed: boolean; feedback: string } | null>(null);

  const handleCheckMcq = (option: string) => {
    if (result || checking) return;
    setSelectedOption(option);
    const passed = option === question.correctAnswer;
    setResult({
      passed,
      feedback: passed
        ? showVietnamese
          ? 'Chính xác! Làm tốt lắm!'
          : 'Correct! Great job!'
        : showVietnamese
          ? `Chưa đúng rồi! Đáp án đúng là: ${question.correctAnswer}`
          : `Not quite! Correct answer: ${question.correctAnswer}`,
    });
  };

  const handleSubmitEssay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!essayInput.trim() || result || checking) return;

    // 1. Instant local exact/normalized match (supports missing Vietnamese diacritics too)
    if (checkEssayLocally(essayInput, question)) {
      setResult({
        passed: true,
        feedback: showVietnamese ? 'Chính xác! Rất giỏi!' : 'Correct! Well done!',
      });
      return;
    }

    // 2. For full sentence translations, try smart AI grading via /api/duel/judge
    if (question.id.includes('_sentence')) {
      setChecking(true);
      try {
        const resp = await fetch('/api/duel/judge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: question.prompt.replace(/^Translate this sentence into Vietnamese:\n"?|"?$/g, ''),
            direction: question.direction === 'vi_to_en' ? 'vi_to_en' : 'en_to_vi',
            userAnswer: essayInput.trim(),
            idealAnswer: question.correctAnswer,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          const passed = Boolean(data.isCorrect) || Number(data.score) >= 60;
          setResult({
            passed,
            feedback:
              String(data.feedback || '') ||
              (passed ? 'Great translation!' : `Suggested: ${question.correctAnswer}`),
          });
          setChecking(false);
          return;
        }
      } catch {
        // Fallback below if offline / no API key
      }
      setChecking(false);
    }

    setResult({
      passed: false,
      feedback: showVietnamese
        ? `Chưa đúng rồi! Gợi ý: ${question.correctAnswer}`
        : `Not quite! Answer: ${question.correctAnswer}`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#132219] border border-emerald-700/70 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-emerald-900/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-800/60 text-emerald-300 shrink-0">
              <Sprout className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-white truncate">{title}</h2>
              <p className="text-xs text-stone-400 truncate">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quiz"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {feeNote && (
            <div className="px-3.5 py-2 rounded-xl bg-amber-950/60 border border-amber-500/50 text-xs text-amber-200">
              {feeNote}
            </div>
          )}

          {/* Question Card */}
          <div className="p-4 rounded-xl bg-[#0b150f] border border-emerald-800/60 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                  question.format === 'mcq'
                    ? 'bg-sky-950/70 border-sky-500/50 text-sky-300'
                    : 'bg-amber-950/70 border-amber-500/50 text-amber-300'
                }`}
              >
                {question.badge}
              </span>
              {question.ipa && (
                <button
                  type="button"
                  onClick={() => {
                    if (question.direction === 'vi_to_en') {
                      speakEnglishWord(question.correctAnswer);
                      return;
                    }
                    const quoted = question.prompt.match(/"([^"]+)"/);
                    speakEnglishWord(quoted?.[1] || question.prompt);
                  }}
                  className="p-1.5 rounded-lg bg-emerald-900/60 hover:bg-emerald-800 text-emerald-200"
                  title="Listen pronunciation"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <p className="font-display text-lg font-bold text-white whitespace-pre-line leading-snug">
              {question.prompt}
            </p>
            {question.ipa && <p className="text-xs font-mono-num text-emerald-300">{question.ipa}</p>}

            {question.hint && !result && (
              <div>
                {showHint ? (
                  <p className="text-xs text-amber-200/90 flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{question.hint}</span>
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowHint(true)}
                    className="text-xs text-stone-400 hover:text-amber-300 underline"
                  >
                    {showVietnamese ? 'Xem gợi ý' : 'Show Hint'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Answer Input Area */}
          {question.format === 'mcq' && question.options ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {question.options.map((opt) => {
                const isSelected = selectedOption === opt;
                const isCorrect = opt === question.correctAnswer;
                let cls = 'bg-[#0d1912] border-emerald-900/60 text-stone-200 hover:border-emerald-400';
                if (result) {
                  if (isCorrect) cls = 'bg-emerald-900/70 border-emerald-400 text-white';
                  else if (isSelected && !isCorrect) cls = 'bg-rose-950/70 border-rose-500 text-rose-100';
                  else cls = 'bg-[#0d1912]/50 border-emerald-950 text-stone-500';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={Boolean(result)}
                    onClick={() => handleCheckMcq(opt)}
                    className={`p-3 rounded-xl border text-sm font-semibold text-left transition-colors ${cls}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          ) : (
            <form onSubmit={handleSubmitEssay} className="space-y-3">
              <input
                type="text"
                autoFocus
                disabled={Boolean(result) || checking}
                value={essayInput}
                onChange={(e) => setEssayInput(e.target.value)}
                maxLength={220}
                placeholder={
                  question.direction === 'vi_to_en'
                    ? showVietnamese
                      ? 'Nhập câu trả lời bằng tiếng Anh...'
                      : 'Type your English answer...'
                    : showVietnamese
                      ? 'Nhập câu trả lời bằng tiếng Việt...'
                      : 'Type your Vietnamese answer...'
                }
                className="w-full px-4 py-3 rounded-xl bg-[#09120c] border border-emerald-700/70 text-sm text-white placeholder-stone-500 focus:outline-none focus:border-emerald-400"
              />
              {!result && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={checking || !essayInput.trim()}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2"
                  >
                    {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>{checking ? 'Checking...' : showVietnamese ? 'Kiểm tra đáp án' : 'Submit Answer'}</span>
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Result Footer */}
          {result && (
            <div
              className={`p-4 rounded-xl border space-y-2 ${
                result.passed
                  ? 'bg-emerald-950/70 border-emerald-500/70'
                  : 'bg-rose-950/60 border-rose-600/60'
              }`}
            >
              <div className="flex items-center gap-2">
                {result.passed ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <p className="text-sm font-bold text-white">{result.feedback}</p>
              </div>
              <p className="text-xs text-stone-300">{question.explanation}</p>

              <div className="flex justify-end gap-2 pt-1">
                {result.passed ? (
                  <button
                    type="button"
                    onClick={onSuccess}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                  >
                    {showVietnamese ? 'Hoàn thành & Nhận!' : 'Continue & Claim!'}
                  </button>
                ) : (
                  <>
                    {onRetryNew && (
                      <button
                        type="button"
                        onClick={onRetryNew}
                        className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
                      >
                        {retryLabel || (showVietnamese ? 'Thử câu khác' : 'Try Another Question')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-xl bg-[#0c1610] border border-emerald-800/60 text-stone-200 text-xs font-semibold"
                    >
                      {showVietnamese ? 'Đóng' : 'Close'}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
