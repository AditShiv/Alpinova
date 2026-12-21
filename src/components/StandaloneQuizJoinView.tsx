import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Flame,
  KeyRound,
  Loader2,
  LogIn,
  Play,
  Presentation,
  Radio,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  Users,
} from 'lucide-react';
import { AppLogo } from './AppLogo';
import { APP_LOGO_SRC } from '../lib/brand';
import { useChristmasSeasonActive } from '../lib/christmas2026';
import { useChristmasActiveStudyTimer } from '../lib/useChristmasStudyTimer';
import { formatUserError } from '../lib/errorMessages';
import { signInWithGoogle } from '../lib/firebase';
import {
  CoinRewardBreakdown,
  computeFocusCoinReward,
  CURRENCY_SHORT,
  useTabFocusTracker,
} from '../lib/focusCoins';
import {
  isQuizSoundMuted,
  playCoinSound,
  playCorrectSound,
  playWrongSound,
} from '../lib/quizAudio';
import {
  joinLiveQuizSession,
  leaveLiveQuizSession,
  submitLiveQuizAnswer,
  subscribeLiveQuizSession,
  subscribeLiveSessionParticipants,
} from '../services/firestoreService';
import {
  LiveQuizParticipant,
  LiveQuizSession,
  UserProfile,
} from '../types/study';

interface StandaloneQuizJoinViewProps {
  authUser: User | null;
  profile: UserProfile | null;
  onNavigateHome: () => void;
  onRecordActiveStudySeconds?: (deltaSeconds: number) => Promise<void>;
  onSaveQuizScore?: (scorePercent: number, coinsDelta?: number) => Promise<number>;
  initialCode?: string;
}

const OPTION_SHAPES = ['▲', '◆', '●', '■'] as const;
const OPTION_COLORS = [
  'bg-sky-600/20 border-sky-500/50 hover:bg-sky-500/30 hover:border-sky-400 text-sky-100',
  'bg-amber-500/20 border-amber-500/50 hover:bg-amber-500/30 hover:border-amber-400 text-amber-100',
  'bg-emerald-600/20 border-emerald-500/50 hover:bg-emerald-500/30 hover:border-emerald-400 text-emerald-100',
  'bg-violet-600/20 border-violet-500/50 hover:bg-violet-500/30 hover:border-violet-400 text-violet-100',
] as const;

export const StandaloneQuizJoinView: React.FC<StandaloneQuizJoinViewProps> = ({
  authUser,
  profile,
  onNavigateHome,
  onRecordActiveStudySeconds,
  onSaveQuizScore,
  initialCode = '',
}) => {
  const christmasSeasonActive = useChristmasSeasonActive();
  const [codeInput, setCodeInput] = useState(() => (initialCode || '').trim().toUpperCase());
  const [guestName, setGuestName] = useState(() => profile?.displayName || authUser?.displayName || '');
  const [isJoining, setIsJoining] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Active Session State once connected
  const [liveSessionId, setLiveSessionId] = useState<string | null>(null);
  const [liveSession, setLiveSession] = useState<LiveQuizSession | null>(null);
  const [participants, setParticipants] = useState<LiveQuizParticipant[]>([]);
  const [liveTimeLeftSec, setLiveTimeLeftSec] = useState<number>(0);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [coinsRewarded, setCoinsRewarded] = useState(false);
  const [coinsInfo, setCoinsInfo] = useState<CoinRewardBreakdown | null>(null);

  const focusTracker = useTabFocusTracker();
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialCode && !liveSessionId) {
      setCodeInput(initialCode.trim().toUpperCase());
    }
  }, [initialCode, liveSessionId]);

  useEffect(() => {
    if (!liveSessionId) {
      inputRef.current?.focus();
    }
  }, [liveSessionId]);

  // Real-time listener for connected room
  useEffect(() => {
    if (!liveSessionId) {
      setLiveSession(null);
      setParticipants([]);
      return;
    }
    const unsubSession = subscribeLiveQuizSession(liveSessionId, (sess) => {
      setLiveSession(sess);
    });
    const unsubParts = subscribeLiveSessionParticipants(liveSessionId, (parts) => {
      setParticipants(parts);
    });
    return () => {
      unsubSession();
      unsubParts();
    };
  }, [liveSessionId]);

  const currentQ =
    liveSession &&
    liveSession.currentQuestionIndex >= 0 &&
    liveSession.currentQuestionIndex < liveSession.questions.length
      ? liveSession.questions[liveSession.currentQuestionIndex]
      : null;

  const isLiveStudying = Boolean(
    authUser?.uid &&
      liveSessionId &&
      liveSession &&
      currentQ &&
      (liveSession.status === 'question' || liveSession.status === 'reveal')
  );
  const {
    isAfkPaused: isLiveAfkPaused,
    formattedSessionTime: formattedLiveStudyTime,
  } = useChristmasActiveStudyTimer({
    isStudying: isLiveStudying,
    knownProfileSeconds: profile?.christmasLearningSeconds,
    onFlushSeconds: onRecordActiveStudySeconds,
  });

  // Countdown clock during QUESTION stage
  useEffect(() => {
    if (!liveSession || liveSession.status !== 'question' || !currentQ) {
      setLiveTimeLeftSec(0);
      return;
    }
    const durationMs = Math.max(10, currentQ.timeLimitSec || 20) * 1000;
    const startMs = liveSession.questionStartedAtMs || Date.now();
    const update = () => {
      const elapsed = Math.max(0, Date.now() - startMs);
      const rem = Math.max(0, durationMs - elapsed);
      setLiveTimeLeftSec(Math.ceil(rem / 1000));
    };
    update();
    const interval = window.setInterval(update, 250);
    return () => window.clearInterval(interval);
  }, [
    liveSession?.id,
    liveSession?.status,
    liveSession?.currentQuestionIndex,
    liveSession?.questionStartedAtMs,
    currentQ,
  ]);

  const currentParticipant = useMemo(
    () => participants.find((p) => p.uid === authUser?.uid) || null,
    [participants, authUser?.uid]
  );

  // Award focus coins on finish
  useEffect(() => {
    if (
      !liveSession ||
      liveSession.status !== 'finished' ||
      !currentParticipant ||
      coinsRewarded
    ) {
      return;
    }
    setCoinsRewarded(true);
    const snap = focusTracker.getSnapshot();
    focusTracker.stopTracking();
    const total = Math.max(1, liveSession.questions.length);
    const accuracy = Math.round((currentParticipant.correctCount / total) * 100);
    const reward = computeFocusCoinReward({
      activity: 'practice-quiz',
      performanceRatio: currentParticipant.correctCount / total,
      elapsedSec: Math.max(15, snap.elapsedSec),
      stayedOnTab: snap.stayedOnTab,
      itemCount: total,
      isReplay: false,
    });
    setCoinsInfo(reward);
    if (reward.coinsAwarded > 0) {
      playCoinSound();
    }
    if (onSaveQuizScore) {
      void onSaveQuizScore(accuracy, reward.coinsAwarded).catch(() => {});
    }
  }, [
    coinsRewarded,
    currentParticipant,
    focusTracker,
    liveSession,
    onSaveQuizScore,
  ]);

  const handleJoin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isJoining) return;
    const cleanCode = codeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4) {
      setErrorMsg('Please enter a valid room code (at least 4 characters).');
      return;
    }

    if (!authUser) {
      setErrorMsg('Sign in with Google to enter and submit answers in live quiz sessions.');
      return;
    }

    setErrorMsg(null);
    setIsJoining(true);
    const displayName =
      (guestName || profile?.displayName || authUser.displayName || 'Student')
        .trim()
        .slice(0, 80) || 'Student';

    try {
      const session = await joinLiveQuizSession(cleanCode, authUser.uid, displayName);
      setLiveSessionId(session.id);
      setCoinsRewarded(false);
      setCoinsInfo(null);
      focusTracker.startTracking(false);
    } catch (err) {
      setErrorMsg(formatUserError(err, 'Unable to join this room. Check the code and try again.'));
    } finally {
      setIsJoining(false);
    }
  };

  const handleGoogleSignInAndJoin = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(formatUserError(err, 'Google Sign-In was cancelled.'));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleOptionClick = async (idx: number) => {
    if (
      !liveSession ||
      liveSession.status !== 'question' ||
      !currentQ ||
      !currentParticipant ||
      submittingAnswer ||
      liveTimeLeftSec <= 0
    ) {
      return;
    }
    if (currentParticipant.lastAnsweredQuestionIndex >= liveSession.currentQuestionIndex) {
      return;
    }

    setSubmittingAnswer(true);
    const isCorrect = idx === currentQ.correctIndex;
    const totalSec = Math.max(10, currentQ.timeLimitSec || 20);
    const speedRatio = Math.max(0, Math.min(1, liveTimeLeftSec / totalSec));
    const nextStreak = isCorrect ? (currentParticipant.streak || 0) + 1 : 0;
    const mult = nextStreak >= 4 ? 2.5 : nextStreak >= 3 ? 2.0 : nextStreak >= 2 ? 1.5 : 1.0;
    const points = isCorrect ? Math.round((120 + speedRatio * 90) * mult) : 0;

    if (isCorrect) {
      playCorrectSound(Math.min(4, nextStreak - 1));
    } else {
      playWrongSound();
    }

    try {
      await submitLiveQuizAnswer({
        sessionId: liveSession.id,
        uid: authUser!.uid,
        questionIndex: liveSession.currentQuestionIndex,
        selectedOption: idx,
        isCorrect,
        pointsEarned: points,
      });
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const handleLeaveRoom = async () => {
    const sid = liveSessionId;
    focusTracker.stopTracking();
    setLiveSessionId(null);
    setLiveSession(null);
    setParticipants([]);
    if (sid && authUser && liveSession?.status !== 'finished') {
      await leaveLiveQuizSession(sid, authUser.uid);
    }
  };

  const handleCopyCode = (code: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code).then(() => {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 2000);
      });
    }
  };

  // =========================================================================
  // VIEW 1: ACTIVE LIVE SESSION GAMEPLAY (Fresh Standalone Screen, No Overlay)
  // =========================================================================
  if (liveSessionId && liveSession) {
    const myRank = participants.findIndex((p) => p.uid === authUser?.uid) + 1;
    const hasAnswered =
      currentParticipant &&
      currentParticipant.lastAnsweredQuestionIndex === liveSession.currentQuestionIndex;
    const totalSec = currentQ ? Math.max(10, currentQ.timeLimitSec || 20) : 20;
    const timerPct = Math.max(0, Math.min(100, Math.round((liveTimeLeftSec / totalSec) * 100)));

    return (
      <div className="min-h-screen w-full relative bg-[#090D16] text-white flex flex-col justify-between overflow-x-hidden select-none">
        {/* Top Header Bar */}
        <header className="px-5 sm:px-8 py-3.5 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => void handleLeaveRoom()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Leave Room</span>
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-bold text-white truncate">
                {liveSession.quizTitle}
              </h1>
              <p className="text-[11px] text-emerald-400 font-mono truncate">
                {liveSession.courseTitle} · Host: {liveSession.hostName} · Code: {liveSession.joinCode}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums">
            <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-emerald-300 font-bold">
              SCORE: {(currentParticipant?.score ?? 0).toLocaleString()}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-amber-300 font-bold">
              <Flame className="w-3.5 h-3.5" />
              <span>{currentParticipant?.streak ?? 0}x</span>
            </span>
            {myRank > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-sky-300 font-bold">
                #{myRank}/{participants.length}
              </span>
            )}
          </div>
        </header>

        {/* Center Arena Stage */}
        <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-8 flex flex-col justify-center">
          {/* LOBBY */}
          {liveSession.status === 'lobby' && (
            <div className="rounded-3xl bg-slate-900/90 border border-slate-800 p-8 sm:p-12 text-center space-y-6 shadow-2xl">
              <div className="w-20 h-20 mx-auto rounded-3xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shadow-inner">
                <Users className="w-10 h-10" />
              </div>
              <div className="space-y-2 max-w-md mx-auto">
                <p className="text-xs font-mono font-bold uppercase tracking-widest text-emerald-400">
                  CONNECTED TO ROOM {liveSession.joinCode}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Waiting for {liveSession.hostName} to start...
                </h2>
                <p className="text-sm text-slate-300">
                  Subject &amp; Questions:{' '}
                  <span className="text-white font-semibold">{liveSession.courseTitle}</span> ({liveSession.quizTitle})
                </p>
                <p className="text-xs text-slate-500 pt-1">
                  {participants.length} climber{participants.length === 1 ? '' : 's'} assembled in the lobby.
                </p>
              </div>

              <div className="pt-2 flex flex-wrap justify-center gap-2 max-w-lg mx-auto">
                {participants.map((p) => (
                  <span
                    key={p.uid}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border ${
                      p.uid === authUser?.uid
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 font-bold'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span>{p.displayName}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* ACTIVE QUESTION OR REVEAL */}
          {(liveSession.status === 'question' || liveSession.status === 'reveal') && currentQ && (
            <div className="rounded-3xl bg-slate-900/95 border border-slate-800 p-5 sm:p-8 space-y-6 shadow-2xl">
              {/* Question progress and timer */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 text-xs font-mono">
                  <span className="text-emerald-400 font-bold tabular-nums">
                    QUESTION {liveSession.currentQuestionIndex + 1} OF {liveSession.questions.length}
                  </span>
                  <div className="flex items-center gap-2.5">
                    {christmasSeasonActive && authUser?.uid && (
                      <span
                        className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-sans font-semibold tabular-nums ${
                          isLiveAfkPaused
                            ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                            : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                        }`}
                        title="Active study timer counts toward Festive Antlers Holiday Quests (pauses automatically when idle or AFK)"
                      >
                        <Timer className="w-3 h-3 shrink-0" />
                        <span>{isLiveAfkPaused ? 'Paused (AFK)' : formattedLiveStudyTime}</span>
                      </span>
                    )}
                    {liveSession.status === 'question' ? (
                      <span
                        className={`inline-flex items-center gap-1 font-bold tabular-nums ${
                          liveTimeLeftSec <= 5 ? 'text-rose-400 animate-pulse' : 'text-slate-200'
                        }`}
                      >
                        <Clock className="w-4 h-4" />
                        <span>{liveTimeLeftSec}s</span>
                      </span>
                    ) : (
                      <span className="text-amber-300 font-bold">ROUND COMPLETE</span>
                    )}
                  </div>
                </div>

                {liveSession.status === 'question' && (
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        timerPct < 25
                          ? 'bg-rose-500'
                          : timerPct < 55
                          ? 'bg-amber-400'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${timerPct}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Prompt Card */}
              <div className="p-6 sm:p-8 rounded-2xl bg-slate-950 border border-slate-800 text-center space-y-2">
                <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold text-white leading-snug">
                  {currentQ.prompt}
                </h2>
                {liveSession.status === 'question' && hasAnswered && (
                  <p className="text-xs font-mono font-bold text-sky-400 pt-1">
                    ✓ ANSWER LOCKED · WAITING FOR TEACHER REVEAL
                  </p>
                )}
                {liveSession.status === 'reveal' && (
                  <p
                    className={`text-xs font-mono font-bold pt-1 ${
                      hasAnswered && currentParticipant?.lastAnswerCorrect
                        ? 'text-emerald-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {hasAnswered && currentParticipant?.lastAnswerCorrect
                      ? '✓ CORRECT! POINTS ADDED'
                      : `CORRECT ANSWER: ${currentQ.options[currentQ.correctIndex]}`}
                  </p>
                )}
              </div>

              {/* 4 Options Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                {currentQ.options.map((opt, idx) => {
                  const isChosen =
                    hasAnswered && currentParticipant?.lastSelectedOption === idx;
                  const isCorrect = idx === currentQ.correctIndex;
                  let tileStyle: string = OPTION_COLORS[idx % OPTION_COLORS.length];

                  if (liveSession.status === 'reveal') {
                    if (isCorrect) {
                      tileStyle =
                        'bg-emerald-600/35 border-emerald-400 text-white ring-2 ring-emerald-400/50';
                    } else if (isChosen) {
                      tileStyle = 'bg-rose-600/35 border-rose-400 text-rose-100';
                    } else {
                      tileStyle = 'bg-slate-950/70 border-slate-800 text-slate-500';
                    }
                  } else if (hasAnswered) {
                    tileStyle = isChosen
                      ? 'bg-sky-600/35 border-sky-400 text-white ring-2 ring-sky-400/50'
                      : 'bg-slate-950/60 border-slate-800 text-slate-500';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={
                        liveSession.status !== 'question' ||
                        Boolean(hasAnswered) ||
                        submittingAnswer ||
                        liveTimeLeftSec <= 0
                      }
                      onClick={() => void handleOptionClick(idx)}
                      className={`min-h-[72px] p-4 sm:p-5 rounded-2xl border-2 flex items-center gap-3.5 text-left transition-all cursor-pointer disabled:cursor-default active:scale-[0.99] ${tileStyle}`}
                    >
                      <span className="w-9 h-9 rounded-xl bg-slate-950/70 border border-white/20 flex items-center justify-center font-mono text-base font-bold shrink-0">
                        {OPTION_SHAPES[idx] || idx + 1}
                      </span>
                      <span className="text-sm sm:text-base font-semibold leading-snug flex-1">
                        {opt}
                      </span>
                    </button>
                  );
                })}
              </div>

              {liveSession.status === 'reveal' && currentQ.explanation && (
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs sm:text-sm text-slate-300 leading-relaxed">
                  <strong className="text-emerald-300">Explanation: </strong>
                  {currentQ.explanation}
                </div>
              )}
            </div>
          )}

          {/* FINISHED SESSION */}
          {liveSession.status === 'finished' && (
            <div className="rounded-3xl bg-slate-900/95 border border-slate-800 p-6 sm:p-10 space-y-6 shadow-2xl">
              <div className="text-center space-y-2">
                <div className="w-16 h-16 mx-auto rounded-3xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shadow-inner">
                  <Trophy className="w-8 h-8" />
                </div>
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
                  LIVE QUIZ FINISHED
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  {myRank > 0 ? `You Placed #${myRank} of ${participants.length}` : 'Quiz Complete'}
                </h2>
                <p className="text-xs text-slate-400">
                  {liveSession.courseTitle} · {liveSession.quizTitle}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono tabular-nums max-w-xl mx-auto">
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-center">
                  <p className="text-[11px] font-sans text-slate-400">Your Score</p>
                  <p className="text-2xl font-bold text-emerald-300">
                    {(currentParticipant?.score ?? 0).toLocaleString()}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-center">
                  <p className="text-[11px] font-sans text-slate-400">Correct Answers</p>
                  <p className="text-2xl font-bold text-sky-300">
                    {currentParticipant?.correctCount ?? 0}/{liveSession.questions.length}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-center col-span-2 sm:col-span-1">
                  <p className="text-[11px] font-sans text-slate-400">Trail Coins Earned</p>
                  <p className="text-xl font-bold text-amber-300 mt-0.5">
                    +{coinsInfo?.coinsAwarded ?? 0} {CURRENCY_SHORT}
                  </p>
                </div>
              </div>

              <div className="max-w-xl mx-auto space-y-2">
                <p className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                  Class Standings
                </p>
                <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                  {participants.map((p, idx) => (
                    <div
                      key={p.uid}
                      className={`px-4 py-2.5 rounded-xl border flex items-center justify-between text-xs ${
                        p.uid === authUser?.uid
                          ? 'bg-emerald-500/20 border-emerald-400/60 text-white font-bold'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono font-bold text-amber-300 w-6">#{idx + 1}</span>
                        <span className="truncate">{p.displayName}</span>
                      </div>
                      <span className="font-mono font-bold text-emerald-300 tabular-nums">
                        {p.score.toLocaleString()} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setLiveSessionId(null);
                    setLiveSession(null);
                    setCodeInput('');
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs sm:text-sm font-bold text-white cursor-pointer transition-colors"
                >
                  Join Another Quiz
                </button>
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-200 cursor-pointer transition-colors"
                >
                  Back to Workspace
                </button>
              </div>
            </div>
          )}
        </main>

        <footer className="py-4 text-center text-xs text-slate-500">
          Alpinova™ Live Quiz Arena · Connected via Room {liveSession.joinCode}
        </footer>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: FRESH STANDALONE JOIN PORTAL (No Overlay, Centered Code Input)
  // =========================================================================
  return (
    <div
      aria-label="Join Live Quiz Portal"
      className="min-h-screen w-full relative bg-[#F8FAFC] bg-gradient-to-br from-[#ECFDF5] via-[#F0F9FF] to-[#FFFBEB] text-slate-900 flex flex-col justify-between overflow-x-hidden select-none"
    >
      {/* Decorative solid ambient glow blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full bg-[#D1FAE5] opacity-60 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 -right-24 w-96 h-96 rounded-full bg-[#E0F2FE] opacity-70 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/3 w-80 h-80 rounded-full bg-[#FEF3C7] opacity-60 blur-3xl"
      />

      {/* Top Bar */}
      <header className="relative z-10 w-full max-w-5xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between gap-4 shrink-0">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 hover:text-slate-900 text-xs font-semibold shadow-2xs transition-colors cursor-pointer shrink-0"
          aria-label="Back to home"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <AppLogo size="sm" showWordmark={true} badge="Live Quiz" />
      </header>

      {/* Main Centered Box */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-6 sm:py-10">
        <div className="w-full max-w-md mx-auto rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-9 space-y-6 text-center">
          {/* Owl Avatar Badge */}
          <div className="relative inline-flex items-center justify-center">
            <div className="w-20 h-20 rounded-full overflow-hidden border-4 border-white shadow-md ring-4 ring-emerald-500/25 bg-emerald-50">
              <img
                src={APP_LOGO_SRC}
                alt="Alpinova"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-700">
              Direct Live Quiz Portal
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Enter Quiz Room Code
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
              No need to choose a subject! The chapter, questions, and timer are already synchronized by the host.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 text-left flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Code Input Form */}
          <form onSubmit={handleJoin} className="space-y-4">
            <div className="space-y-1.5 text-left">
              <label
                htmlFor="quiz-room-code-input"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                Room Code
              </label>
              <div className="relative">
                <input
                  id="quiz-room-code-input"
                  ref={inputRef}
                  type="text"
                  maxLength={12}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck="false"
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(e.target.value.toUpperCase());
                    setErrorMsg(null);
                  }}
                  placeholder="e.g. K7M3P9"
                  className="w-full h-14 sm:h-16 rounded-2xl border-2 border-slate-300 focus:border-emerald-500 bg-slate-50 focus:bg-white px-4 text-center font-mono font-bold text-2xl sm:text-3xl tracking-[0.25em] sm:tracking-[0.35em] text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal placeholder:font-sans placeholder:text-base focus:outline-none transition-all shadow-inner uppercase"
                />
              </div>
            </div>

            {/* User status & Name Field */}
            {authUser ? (
              <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 text-left flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider">
                    Participating As
                  </p>
                  <p className="font-bold text-slate-900 truncate">
                    {profile?.displayName || authUser.displayName || 'Student'}
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-mono text-[10px] font-bold">
                  Verified
                </span>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-left space-y-2 text-xs">
                <div className="flex items-center gap-2 text-amber-900 font-bold">
                  <LogIn className="w-4 h-4 text-amber-700" />
                  <span>Google Account Required</span>
                </div>
                <p className="text-amber-800 text-[11px]">
                  Sign in once to record your live score, streak, and class leaderboard points.
                </p>
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={() => void handleGoogleSignInAndJoin()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-amber-300 text-amber-950 font-bold text-xs shadow-xs cursor-pointer transition-colors"
                >
                  {isSigningIn ? (
                    <Loader2 className="w-4 h-4 animate-spin text-amber-700" />
                  ) : (
                    <img
                      src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
                      alt="Google"
                      className="w-4 h-4"
                    />
                  )}
                  <span>Sign in with Google</span>
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={isJoining || codeInput.trim().length < 4}
              className="w-full h-12 sm:h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition-all cursor-pointer active:scale-[0.99]"
            >
              {isJoining ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Entering Room...</span>
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 text-emerald-200 fill-emerald-200" />
                  <span>Join Live Quiz</span>
                </>
              )}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 flex flex-col gap-1 text-[11px] text-slate-500">
            <p>
              Available direct URL:{' '}
              <span className="font-mono font-semibold text-slate-700">/quiz/join</span>
            </p>
            <p>
              Ask your teacher or quiz host for their 6-character room code.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full max-w-5xl mx-auto px-5 py-4 text-center text-xs text-slate-500 shrink-0">
        Alpinova™ · Live Interactive Quiz Arena
      </footer>
    </div>
  );
};
