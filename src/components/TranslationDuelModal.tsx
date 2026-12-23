import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Loader2,
  Send,
  Sparkles,
  Swords,
  Users,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { speakEnglishWord } from '../services/audio';
import {
  abandonDuelRoom,
  createDuelRoom,
  DuelPlayerProfile,
  joinDuelQueue,
  leaveDuelQueue,
  publishDuelQuestions,
  subscribeDuelQueue,
  subscribeDuelRoom,
  subscribeMyActiveDuelRooms,
  updateDuelPlayerState,
} from '../services/firebase';
import { DuelDirection, DuelOpponentState, DuelQuestion, PlayerSaveState } from '../types/game';

export type DuelWsEvent =
  | { type: 'duel:queued'; serverId: string }
  | { type: 'duel:matched'; roomId: string; isHost: boolean; direction: DuelDirection; opponent: DuelOpponentState }
  | { type: 'duel:questions'; roomId: string; questions: DuelQuestion[] }
  | { type: 'duel:opponent_progress'; roomId: string; uid: string; score: number; round: number; finished: boolean }
  | { type: 'duel:opponent_left'; roomId: string };

interface InitialDuelRoom {
  roomId: string;
  isHost: boolean;
  opponent: DuelOpponentState;
}

interface TranslationDuelModalProps {
  currentSave: PlayerSaveState;
  onlineCount: number;
  initialRoom?: InitialDuelRoom | null;
  sendWsMessage?: (payload: Record<string, unknown>) => void;
  subscribeDuelEvent?: (handler: (msg: DuelWsEvent) => void) => () => void;
  onDuelComplete: (duelPointsEarned: number, coinsEarned: number, xpEarned: number) => void;
  onClose: () => void;
}

interface RoundReview {
  question: DuelQuestion;
  userAnswer: string;
  score: number;
  isCorrect: boolean;
  feedback: string;
  idealTranslation: string;
}

const TOPICS = [
  'Gardening, Crops & Nature',
  'Village Shops & Food',
  'Daily Conversation & Family',
  'Weather, Seasons & Travel',
  'School, Jobs & Hobbies',
];

const DUEL_DURATION_SEC = 75;

export const TranslationDuelModal: React.FC<TranslationDuelModalProps> = ({
  currentSave,
  onlineCount,
  initialRoom = null,
  onDuelComplete,
  onClose,
}) => {
  const [phase, setPhase] = useState<'lobby' | 'queuing' | 'loading' | 'playing' | 'summary'>(
    initialRoom ? 'loading' : 'lobby'
  );
  const [mode, setMode] = useState<'solo' | 'pvp'>(initialRoom ? 'pvp' : 'solo');
  const [direction, setDirection] = useState<DuelDirection>('mixed');
  const [topic, setTopic] = useState<string>(TOPICS[0]);
  const [error, setError] = useState<string | null>(null);

  const [roomId, setRoomId] = useState<string | null>(initialRoom?.roomId ?? null);
  const [isHost, setIsHost] = useState<boolean>(initialRoom?.isHost ?? false);
  const [opponent, setOpponent] = useState<DuelOpponentState | null>(initialRoom?.opponent ?? null);
  const [opponentLeft, setOpponentLeft] = useState(false);
  const [queueWaitCount, setQueueWaitCount] = useState(0);

  const [questions, setQuestions] = useState<DuelQuestion[]>([]);
  const [roundIdx, setRoundIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(DUEL_DURATION_SEC);
  const [answerInput, setAnswerInput] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [judging, setJudging] = useState(false);
  const [lastReview, setLastReview] = useState<RoundReview | null>(null);
  const [reviews, setReviews] = useState<RoundReview[]>([]);
  const [totalScore, setTotalScore] = useState(0);

  const rewardClaimedRef = useRef(false);
  const roomIdRef = useRef<string | null>(null);
  roomIdRef.current = roomId;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const queueStartedAtRef = useRef<number>(0);
  const creatingRoomRef = useRef(false);
  const questionsGeneratedRef = useRef(false);
  const matchStartedRef = useRef(false);

  const selfProfile: DuelPlayerProfile = {
    uid: currentSave.uid,
    displayName: currentSave.displayName,
    characterId: currentSave.characterId,
    level: currentSave.level,
  };
  const selfProfileRef = useRef(selfProfile);
  selfProfileRef.current = selfProfile;

  const generateQuestionsFromGemini = useCallback(
    async (chosenDirection: DuelDirection, chosenTopic: string): Promise<DuelQuestion[]> => {
      const resp = await fetch('/api/duel/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerLevel: currentSave.level,
          direction: chosenDirection,
          topic: chosenTopic,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not generate translation challenge.');
      }
      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error('No translation questions returned by Gemini.');
      }
      return data.questions as DuelQuestion[];
    },
    [currentSave.level]
  );

  const startMatchWithQuestions = useCallback((qs: DuelQuestion[], matchMode: 'solo' | 'pvp') => {
    rewardClaimedRef.current = false;
    setMode(matchMode);
    setQuestions(qs);
    setRoundIdx(0);
    setTimeLeft(DUEL_DURATION_SEC);
    setAnswerInput('');
    setShowHint(false);
    setLastReview(null);
    setReviews([]);
    setTotalScore(0);
    setOpponentLeft(false);
    setPhase('playing');
  }, []);

  // Firestore Cross-Instance Matchmaking Queue Listener
  useEffect(() => {
    if (phase !== 'queuing') return;
    const serverId = currentSave.serverId;
    const selfUid = currentSave.uid;
    const startedAt = queueStartedAtRef.current || Date.now();

    const unsubQueue = subscribeDuelQueue(serverId, selfUid, async (peers) => {
      setQueueWaitCount(peers.length);
      if (peers.length === 0 || creatingRoomRef.current || roomIdRef.current) return;

      const peer = peers[0];
      // Deterministic creator rule avoids duplicate rooms if both click at the exact same moment
      if (selfUid > peer.uid) {
        creatingRoomRef.current = true;
        const newRoomId = `duel_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        try {
          await createDuelRoom(
            serverId,
            newRoomId,
            {
              uid: peer.uid,
              displayName: peer.displayName,
              characterId: peer.characterId,
              level: peer.level,
            },
            selfProfileRef.current,
            peer.direction,
            peer.topic
          );
          await leaveDuelQueue(serverId, selfUid);
          setRoomId(newRoomId);
          setIsHost(false);
          setMode('pvp');
          setOpponent({
            uid: peer.uid,
            displayName: peer.displayName,
            characterId: peer.characterId,
            level: peer.level,
            score: 0,
            round: 0,
            finished: false,
          });
          setPhase('loading');
        } catch (err) {
          creatingRoomRef.current = false;
          setError(err instanceof Error ? err.message : 'Could not create duel room.');
        }
      }
    });

    const unsubRooms = subscribeMyActiveDuelRooms(serverId, selfUid, startedAt, (room) => {
      if (roomIdRef.current) return;
      leaveDuelQueue(serverId, selfUid);
      const amHost = room.hostUid === selfUid;
      const oppProf = amHost ? room.guestProfile : room.hostProfile;
      const oppState = amHost ? room.guestState : room.hostState;
      setRoomId(room.roomId);
      setIsHost(amHost);
      setMode('pvp');
      setOpponent({
        uid: oppProf.uid,
        displayName: oppProf.displayName,
        characterId: oppProf.characterId,
        level: oppProf.level,
        score: oppState.score,
        round: oppState.round,
        finished: oppState.finished,
      });
      setPhase('loading');
    });

    // Keep queue entry fresh every 30s while searching
    const refreshTimer = window.setInterval(() => {
      joinDuelQueue(serverId, selfProfileRef.current, direction, topic).catch(() => {});
    }, 30_000);

    return () => {
      window.clearInterval(refreshTimer);
      unsubQueue();
      unsubRooms();
    };
  }, [currentSave.serverId, currentSave.uid, direction, phase, topic]);

  // Firestore Live Duel Room Listener
  useEffect(() => {
    if (!roomId || mode !== 'pvp') return;
    const serverId = currentSave.serverId;
    const selfUid = currentSave.uid;

    const unsubRoom = subscribeDuelRoom(serverId, roomId, async (room) => {
      if (!room) return;
      const amHost = room.hostUid === selfUid;
      const oppProf = amHost ? room.guestProfile : room.hostProfile;
      const oppState = amHost ? room.guestState : room.hostState;

      setOpponent({
        uid: oppProf.uid,
        displayName: oppProf.displayName,
        characterId: oppProf.characterId,
        level: oppProf.level,
        score: oppState.score,
        round: oppState.round,
        finished: oppState.finished,
      });

      if (room.status === 'abandoned' && phaseRef.current !== 'summary') {
        setOpponentLeft(true);
      }

      if (amHost && room.status === 'matched' && !questionsGeneratedRef.current) {
        questionsGeneratedRef.current = true;
        try {
          const qs = await generateQuestionsFromGemini(room.direction, room.topic);
          await publishDuelQuestions(serverId, room.roomId, qs);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to start PvP duel.');
          abandonDuelRoom(serverId, room.roomId);
          setRoomId(null);
          setOpponent(null);
          setPhase('lobby');
        }
      }

      if (room.status === 'playing' && room.questions.length > 0 && !matchStartedRef.current) {
        matchStartedRef.current = true;
        startMatchWithQuestions(room.questions, 'pvp');
      }
    });

    return () => {
      unsubRoom();
    };
  }, [currentSave.serverId, currentSave.uid, generateQuestionsFromGemini, mode, roomId, startMatchWithQuestions]);

  // Cleanup queue / active room on unmount
  useEffect(() => {
    const serverId = currentSave.serverId;
    const selfUid = currentSave.uid;
    return () => {
      leaveDuelQueue(serverId, selfUid);
      if (roomIdRef.current && modeRef.current === 'pvp' && phaseRef.current !== 'summary') {
        abandonDuelRoom(serverId, roomIdRef.current);
      }
    };
  }, [currentSave.serverId, currentSave.uid]);

  // Countdown Timer (paused while Gemini is grading or showing feedback)
  useEffect(() => {
    if (phase !== 'playing' || judging || lastReview) return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setPhase('summary');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [judging, lastReview, phase]);

  // Trigger final reward save when entering summary
  useEffect(() => {
    if (phase !== 'summary' || rewardClaimedRef.current) return;
    rewardClaimedRef.current = true;

    const correctCount = reviews.filter((r) => r.isCorrect).length;
    const wonPvp = mode === 'pvp' && opponent && totalScore > opponent.score;
    const duelPoints = totalScore + (wonPvp ? 100 : 0);
    const coinsEarned = Math.max(10, Math.round(totalScore / 8) + (wonPvp ? 45 : 0) + correctCount * 5);
    const xpEarned = Math.max(15, Math.round(totalScore / 5) + correctCount * 10 + (wonPvp ? 40 : 0));

    if (mode === 'pvp' && roomId) {
      updateDuelPlayerState(
        currentSave.serverId,
        roomId,
        isHost,
        { score: totalScore, round: reviews.length, finished: true },
        opponent?.finished ? 'finished' : undefined
      ).catch(() => {});
    }

    onDuelComplete(duelPoints, coinsEarned, xpEarned);
  }, [currentSave.serverId, isHost, mode, onDuelComplete, opponent, phase, reviews, roomId, totalScore]);

  const handleStartSolo = async () => {
    setError(null);
    setRoomId(null);
    setOpponent(null);
    matchStartedRef.current = false;
    setPhase('loading');
    try {
      const qs = await generateQuestionsFromGemini(direction, topic);
      startMatchWithQuestions(qs, 'solo');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start duel.');
      setPhase('lobby');
    }
  };

  const handleQueuePvp = async () => {
    setError(null);
    setRoomId(null);
    setOpponent(null);
    setQueueWaitCount(0);
    creatingRoomRef.current = false;
    questionsGeneratedRef.current = false;
    matchStartedRef.current = false;
    queueStartedAtRef.current = Date.now();
    setPhase('queuing');
    try {
      await joinDuelQueue(currentSave.serverId, selfProfileRef.current, direction, topic);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join duel matchmaking.');
      setPhase('lobby');
    }
  };

  const handleCancelQueue = () => {
    leaveDuelQueue(currentSave.serverId, currentSave.uid);
    setPhase('lobby');
  };

  const currentQuestion = questions[roundIdx];

  const handleSubmitTranslation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentQuestion || !answerInput.trim() || judging) return;

    setJudging(true);
    setError(null);
    try {
      const resp = await fetch('/api/duel/judge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: currentQuestion.prompt,
          direction: currentQuestion.direction,
          userAnswer: answerInput.trim(),
          idealAnswer: currentQuestion.idealAnswer,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not grade translation.');
      }

      const rawScore = Number(data.score) || 0;
      const hintPenalty = showHint ? 10 : 0;
      const roundPoints = Math.max(0, rawScore - hintPenalty);
      const nextTotal = totalScore + roundPoints;
      const finishedAll = roundIdx + 1 >= questions.length;

      const review: RoundReview = {
        question: currentQuestion,
        userAnswer: answerInput.trim(),
        score: roundPoints,
        isCorrect: Boolean(data.isCorrect),
        feedback: String(data.feedback || ''),
        idealTranslation: String(data.idealTranslation || currentQuestion.idealAnswer),
      };

      setLastReview(review);
      setReviews((prev) => [...prev, review]);
      setTotalScore(nextTotal);

      if (mode === 'pvp' && roomId) {
        updateDuelPlayerState(
          currentSave.serverId,
          roomId,
          isHost,
          { score: nextTotal, round: roundIdx + 1, finished: finishedAll },
          finishedAll && opponent?.finished ? 'finished' : undefined
        ).catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Grading failed.');
    } finally {
      setJudging(false);
    }
  };

  const handleNextRound = () => {
    setLastReview(null);
    setAnswerInput('');
    setShowHint(false);
    if (roundIdx + 1 >= questions.length) {
      setPhase('summary');
    } else {
      setRoundIdx((r) => r + 1);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#132219] border border-emerald-800/70 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-900/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/50 flex items-center justify-center shrink-0">
              <Swords className="w-5 h-5 text-indigo-300" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Translation Duel Arena {currentSave.showVietnamese ? '· Thi đấu dịch từ' : ''}
              </h2>
              <p className="text-xs text-stone-400">
                AI-powered English ↔ Vietnamese challenges & live grading
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close translation duel"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-emerald-900/40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-700/70 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* LOBBY PHASE */}
          {phase === 'lobby' && (
            <div className="space-y-5">
              {/* Direction */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-emerald-300 mb-2">
                  Translation Direction · Chiều dịch
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'mixed' as DuelDirection, label: 'EN ↔ VI Mixed' },
                    { id: 'en_to_vi' as DuelDirection, label: 'English → Việt' },
                    { id: 'vi_to_en' as DuelDirection, label: 'Việt → English' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDirection(opt.id)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                        direction === opt.id
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-[#0c1610] border-emerald-900/60 text-stone-300 hover:border-emerald-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Topic */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-emerald-300 mb-2">
                  Arena Topic · Chủ đề
                </label>
                <div className="flex flex-wrap gap-2">
                  {TOPICS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTopic(t)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        topic === t
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-[#0c1610] border-emerald-900/60 text-stone-300 hover:border-emerald-700'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mode Cards */}
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleStartSolo}
                  className="p-4 rounded-xl bg-gradient-to-br from-emerald-900/60 to-[#0e1c14] border border-emerald-600/60 hover:border-emerald-400 text-left transition-all group"
                >
                  <div className="flex items-center justify-between mb-2">
                    <Sparkles className="w-5 h-5 text-amber-300" />
                    <span className="text-[11px] font-mono-num text-emerald-300">5 Rounds · {DUEL_DURATION_SEC}s</span>
                  </div>
                  <h3 className="font-display font-bold text-base text-white group-hover:text-emerald-200">
                    Solo Ranked Sprint
                  </h3>
                  <p className="text-xs text-stone-300 mt-1">
                    Race the clock translating 5 fresh AI prompts. Earn Coins, XP, and Duel Leaderboard points.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={handleQueuePvp}
                  className="p-4 rounded-xl bg-gradient-to-br from-indigo-900/50 to-[#0e1622] border border-indigo-500/60 hover:border-indigo-400 text-left transition-all group"
                >
                  <div className="flex items-center justify-between mb-2">
                    <Users className="w-5 h-5 text-indigo-300" />
                    <span className="text-[11px] font-mono-num text-indigo-200">{onlineCount} online on server</span>
                  </div>
                  <h3 className="font-display font-bold text-base text-white group-hover:text-indigo-200">
                    Live 1v1 Server Match
                  </h3>
                  <p className="text-xs text-stone-300 mt-1">
                    Pair up with another player on this server! Both answer the exact same 5 Gemini questions live.
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* QUEUING PHASE */}
          {phase === 'queuing' && (
            <div className="py-10 text-center space-y-4">
              <Loader2 className="w-10 h-10 text-indigo-400 animate-spin mx-auto" />
              <div>
                <h3 className="font-display text-lg font-bold text-white">Searching for a challenger on your server...</h3>
                <p className="text-xs text-stone-400 mt-1">
                  {onlineCount >= 2
                    ? `${onlineCount} online on this server (${queueWaitCount} waiting). Ask your friend to click "Live 1v1 Server Match" too!`
                    : 'Ask a friend on the same server to click "Live 1v1 Server Match".'}
                </p>
              </div>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCancelQueue}
                  className="px-4 py-2 rounded-xl bg-[#0c1610] border border-emerald-800/60 text-xs font-semibold text-stone-200 hover:text-white"
                >
                  Cancel Search
                </button>
                <button
                  type="button"
                  onClick={() => {
                    leaveDuelQueue(currentSave.serverId, currentSave.uid);
                    handleStartSolo();
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                >
                  Play Solo Sprint Instead
                </button>
              </div>
            </div>
          )}

          {/* LOADING PHASE */}
          {phase === 'loading' && (
            <div className="py-12 text-center space-y-3">
              <Loader2 className="w-10 h-10 text-amber-300 animate-spin mx-auto" />
              <p className="font-semibold text-sm text-white">Generating fresh translation challenges with AI...</p>
              {opponent && (
                <p className="text-xs text-indigo-300">Matched vs {opponent.displayName} (Lv.{opponent.level})</p>
              )}
            </div>
          )}

          {/* PLAYING PHASE */}
          {phase === 'playing' && currentQuestion && (
            <div className="space-y-4">
              {/* Top Match Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0c1610] border border-emerald-900/60 rounded-xl p-3">
                <div className="flex items-center gap-3 text-xs font-mono-num">
                  <span className="font-bold text-emerald-300">
                    Round {roundIdx + 1}/{questions.length}
                  </span>
                  <span className="text-amber-300 font-bold">Score: {totalScore}</span>
                </div>

                <div
                  className={`flex items-center gap-1.5 text-xs font-mono-num font-bold ${
                    timeLeft <= 15 ? 'text-rose-400 animate-pulse' : 'text-sky-300'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>{timeLeft}s</span>
                </div>
              </div>

              {/* 1v1 Live Opponent Banner */}
              {mode === 'pvp' && opponent && (
                <div className="flex items-center justify-between bg-indigo-950/50 border border-indigo-700/50 rounded-xl px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-300" />
                    <span className="font-semibold text-white">vs {opponent.displayName}</span>
                    <span className="text-indigo-200 font-mono-num">Lv.{opponent.level}</span>
                  </div>
                  <div className="font-mono-num font-bold text-indigo-200">
                    {opponentLeft
                      ? 'Opponent left match'
                      : `${opponent.score} pts · R${opponent.round}/${questions.length}${opponent.finished ? ' (Done)' : ''}`}
                  </div>
                </div>
              )}

              {/* Prompt Card */}
              <div className="p-5 rounded-2xl bg-[#0b150f] border border-emerald-700/60 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    {currentQuestion.direction === 'en_to_vi'
                      ? 'Translate English → Vietnamese'
                      : 'Translate Vietnamese → English'}
                  </span>
                  <span className="text-[11px] text-stone-400">{currentQuestion.topic}</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                      {currentQuestion.prompt}
                    </p>
                    {currentQuestion.ipa && (
                      <p className="text-xs font-mono-num text-emerald-300 mt-1">{currentQuestion.ipa}</p>
                    )}
                  </div>
                  {currentQuestion.direction === 'en_to_vi' && (
                    <button
                      type="button"
                      onClick={() => speakEnglishWord(currentQuestion.prompt)}
                      className="p-2.5 rounded-xl bg-emerald-800/60 hover:bg-emerald-700 text-emerald-200 shrink-0"
                      title="Listen pronunciation"
                    >
                      <Volume2 className="w-5 h-5" />
                    </button>
                  )}
                </div>

                {currentQuestion.hint && !lastReview && (
                  <div>
                    {showHint ? (
                      <p className="text-xs text-amber-200">Hint: {currentQuestion.hint} (-10 pts penalty)</p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowHint(true)}
                        className="text-xs text-stone-400 hover:text-amber-300 underline"
                      >
                        Show Hint (-10 pts)
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Answer Form or AI Review */}
              {!lastReview ? (
                <form onSubmit={handleSubmitTranslation} className="space-y-3">
                  <input
                    type="text"
                    autoFocus
                    value={answerInput}
                    onChange={(e) => setAnswerInput(e.target.value)}
                    maxLength={220}
                    disabled={judging}
                    placeholder={
                      currentQuestion.direction === 'en_to_vi'
                        ? 'Type Vietnamese translation...'
                        : 'Type English translation...'
                    }
                    className="w-full px-4 py-3 rounded-xl bg-[#09120c] border border-emerald-700/70 text-sm text-white placeholder-stone-500 focus:outline-none focus:border-emerald-400"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={judging || !answerInput.trim()}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2"
                    >
                      {judging ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>AI Judging...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Submit Translation</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <div
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    lastReview.isCorrect
                      ? 'bg-emerald-950/60 border-emerald-500/70'
                      : 'bg-rose-950/50 border-rose-600/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {lastReview.isCorrect ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      ) : (
                        <XCircle className="w-5 h-5 text-rose-400" />
                      )}
                      <span className="font-bold text-sm text-white">
                        {lastReview.isCorrect ? 'Great Translation!' : 'Keep Practicing!'}
                      </span>
                    </div>
                    <span className="font-mono-num font-bold text-sm text-amber-300">+{lastReview.score} pts</span>
                  </div>

                  <p className="text-xs text-stone-200">{lastReview.feedback}</p>
                  <div className="flex items-center justify-between gap-2 bg-[#09120c]/70 rounded-lg px-3 py-2 text-xs">
                    <div>
                      <span className="text-stone-400">Suggested: </span>
                      <span className="text-emerald-300 font-semibold">{lastReview.idealTranslation}</span>
                    </div>
                    {lastReview.question.direction === 'vi_to_en' && (
                      <button
                        type="button"
                        onClick={() => speakEnglishWord(lastReview.idealTranslation)}
                        className="p-1 rounded bg-emerald-800/60 text-emerald-200 hover:text-white"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={handleNextRound}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                    >
                      {roundIdx + 1 >= questions.length ? 'View Final Results' : 'Next Challenge →'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SUMMARY PHASE */}
          {phase === 'summary' && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-900/50 to-[#0d1912] border border-emerald-600/60 text-center space-y-2">
                <Award className="w-10 h-10 text-amber-300 mx-auto" />
                <h3 className="font-display text-2xl font-bold text-white">
                  {mode === 'pvp' && opponent
                    ? totalScore > opponent.score
                      ? 'Victory in 1v1 Duel!'
                      : totalScore === opponent.score
                        ? 'Tie Match!'
                        : 'Duel Complete!'
                    : 'Translation Sprint Complete!'}
                </h3>
                <p className="text-lg font-mono-num font-bold text-amber-300">{totalScore} Total Duel Points</p>
                {mode === 'pvp' && opponent && (
                  <p className="text-xs text-indigo-200 font-mono-num">
                    You ({totalScore} pts) vs {opponent.displayName} ({opponent.score} pts)
                  </p>
                )}
                <p className="text-xs text-emerald-300">
                  Rewards added to your character & synced to the Server Leaderboard!
                </p>
              </div>

              {/* Round Review */}
              <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                {reviews.map((rev, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[#0c1610] border border-emerald-900/60 text-xs flex items-start justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-semibold text-white truncate">{rev.question.prompt}</p>
                      <p className="text-stone-400 truncate">Your answer: {rev.userAnswer}</p>
                      <p className="text-emerald-300 truncate">Ideal: {rev.idealTranslation}</p>
                    </div>
                    <span className="font-mono-num font-bold text-amber-300 shrink-0">+{rev.score}</span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    leaveDuelQueue(currentSave.serverId, currentSave.uid);
                    if (roomId && mode === 'pvp' && !opponent?.finished) {
                      abandonDuelRoom(currentSave.serverId, roomId);
                    }
                    setRoomId(null);
                    setOpponent(null);
                    matchStartedRef.current = false;
                    questionsGeneratedRef.current = false;
                    creatingRoomRef.current = false;
                    setPhase('lobby');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  Play Again
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-[#0c1610] border border-emerald-800/60 text-stone-200 hover:text-white text-xs font-semibold"
                >
                  Back to Garden
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
