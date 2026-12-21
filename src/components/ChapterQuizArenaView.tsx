import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Coins,
  Compass,
  Cpu,
  Flag,
  Flame,
  KeyRound,
  Loader2,
  Pencil,
  Play,
  Plus,
  Presentation,
  Radio,
  RotateCcw,
  Shield,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  CoinRewardBreakdown,
  computeFocusCoinReward,
  CURRENCY_SHORT,
  STARTER_TRAIL_COINS,
  useTabFocusTracker,
} from '../lib/focusCoins';
import {
  isQuizSoundMuted,
  playCoinSound,
  playCorrectSound,
  playPowerUpSound,
  playWrongSound,
  setQuizSoundMuted,
} from '../lib/quizAudio';
import {
  applyDoubleRationsToCoinReward,
  pickCompassClueEliminationIndex,
  sanitizeCompassClueCount,
  useDoubleRationsStatus,
} from '../lib/studyPerks';
import { formatUserError } from '../lib/errorMessages';
import { shuffleMcqList } from '../lib/quizShuffle';
import { useChristmasSeasonActive } from '../lib/christmas2026';
import { useChristmasActiveStudyTimer } from '../lib/useChristmasStudyTimer';
import { useUiTheme } from '../lib/uiTheme';
import { TrailCoinIcon } from './SoftCurrencyIcons';
import {
  createLiveQuizSession,
  deleteCustomChapterQuiz,
  deleteSharedChapterQuiz,
  joinLiveQuizSession,
  leaveLiveQuizSession,
  recordCustomQuizPlay,
  submitLiveQuizAnswer,
  subscribeHostLiveSessions,
  subscribeLiveQuizSession,
  subscribeLiveSessionParticipants,
} from '../services/firestoreService';
import {
  AiContentTarget,
  CustomChapterQuiz,
  CustomQuizQuestion,
  LiveQuizParticipant,
  LiveQuizSession,
  SharedChapterQuiz,
  StudyCourse,
  UserProfile,
} from '../types/study';
import { QuizBuilderModal } from './QuizBuilderModal';
import { TeacherHostView } from './TeacherHostView';

interface ChapterQuizArenaViewProps {
  uid: string;
  authUser?: User | null;
  profile?: UserProfile;
  isAdmin?: boolean;
  displayName?: string;
  courses: StudyCourse[];
  selectedCourse: StudyCourse | null;
  onSelectCourse: (courseId: string) => void;
  customQuizzes: CustomChapterQuiz[];
  sharedQuizzes?: SharedChapterQuiz[];
  coinsBalance?: number;
  onAdjustCoins?: (delta: number) => Promise<number>;
  onActivateDoubleRations?: () => Promise<void>;
  onConsumeCompassClue?: () => Promise<void>;
  onRecordActiveStudySeconds?: (deltaSeconds: number) => Promise<void>;
  onSaveQuizScore: (scorePercent: number, coinsDelta?: number) => Promise<number>;
  onEditAiContent?: (target: AiContentTarget) => void;
  onReportAiContent?: (target: AiContentTarget) => void;
  onOpenStandaloneJoin?: (initialCode?: string) => void;
}

type ArenaGameState = 'HUB' | 'PLAYING' | 'ROUND_FEEDBACK' | 'SUMMARY';
type PowerUpKey = 'sonar' | 'freeze' | 'surge' | 'shield';

interface ActiveQuizDeck {
  id: string;
  title: string;
  description: string;
  sourceLabel: string;
  isCustom: boolean;
  customQuizRef?: CustomChapterQuiz;
  questions: CustomQuizQuestion[];
}

interface RoundLogItem {
  question: CustomQuizQuestion;
  selectedIndex: number | null;
  isCorrect: boolean;
  pointsEarned: number;
  responseSec: number;
}

const OPTION_SHAPES = ['▲', '◆', '●', '■'] as const;
const OPTION_COLORS = [
  'bg-sky-600/20 border-sky-500/50 hover:bg-sky-500/30 hover:border-sky-400 text-sky-100',
  'bg-amber-500/20 border-amber-500/50 hover:bg-amber-500/30 hover:border-amber-400 text-amber-100',
  'bg-emerald-600/20 border-emerald-500/50 hover:bg-emerald-500/30 hover:border-emerald-400 text-emerald-100',
  'bg-violet-600/20 border-violet-500/50 hover:bg-violet-500/30 hover:border-violet-400 text-violet-100',
] as const;

function getMultiplierForStreak(streak: number): number {
  if (streak >= 5) return 3.0;
  if (streak >= 4) return 2.5;
  if (streak >= 3) return 2.0;
  if (streak >= 2) return 1.5;
  return 1.0;
}

export const ChapterQuizArenaView: React.FC<ChapterQuizArenaViewProps> = ({
  uid,
  authUser = null,
  profile,
  isAdmin = false,
  displayName = 'Student',
  courses,
  selectedCourse,
  onSelectCourse,
  customQuizzes,
  sharedQuizzes = [],
  coinsBalance = STARTER_TRAIL_COINS,
  onAdjustCoins,
  onActivateDoubleRations,
  onConsumeCompassClue,
  onRecordActiveStudySeconds,
  onSaveQuizScore,
  onEditAiContent,
  onReportAiContent,
  onOpenStandaloneJoin,
}) => {
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const christmasSeasonActive = useChristmasSeasonActive();
  const activeCourse = selectedCourse || courses[0] || null;
  const focusTracker = useTabFocusTracker();
  const doubleRations = useDoubleRationsStatus(profile);
  const compassClueCount = sanitizeCompassClueCount(profile?.compassClueCount);
  const [compassUsedInQuiz, setCompassUsedInQuiz] = useState(false);
  const [compassBusy, setCompassBusy] = useState(false);
  const [doubleRationsBusy, setDoubleRationsBusy] = useState(false);

  const [gameState, setGameState] = useState<ArenaGameState>('HUB');
  const [builderState, setBuilderState] = useState<{
    open: boolean;
    tab: 'ai' | 'manual';
    editing: CustomChapterQuiz | null;
    editingShared: SharedChapterQuiz | null;
  }>({ open: false, tab: 'ai', editing: null, editingShared: null });
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [soundMuted, setSoundMutedState] = useState(() => isQuizSoundMuted());

  // Live Teacher-Hosted Room Student State
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joiningRoom, setJoiningRoom] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [liveSessionId, setLiveSessionId] = useState<string | null>(null);
  const [liveSession, setLiveSession] = useState<LiveQuizSession | null>(null);
  const [liveParticipants, setLiveParticipants] = useState<LiveQuizParticipant[]>([]);
  const [liveTimeLeftSec, setLiveTimeLeftSec] = useState(0);
  const [liveSubmitting, setLiveSubmitting] = useState(false);
  const [liveCoinsRewardedForId, setLiveCoinsRewardedForId] = useState<string | null>(null);
  const [liveCoinsInfo, setLiveCoinsInfo] = useState<CoinRewardBreakdown | null>(null);

  // Admin-Only Host vs Join Switcher State
  const [quizTabMode, setQuizTabMode] = useState<'join_play' | 'host'>('join_play');
  const [adminHostSessions, setAdminHostSessions] = useState<LiveQuizSession[]>([]);
  const [launchingHostDeckId, setLaunchingHostDeckId] = useState<string | null>(null);
  const [hostLaunchError, setHostLaunchError] = useState<string | null>(null);
  const [requestedHostSessionId, setRequestedHostSessionId] = useState<string | null>(null);

  // Live Beacon Relay Game State
  const [activeDeck, setActiveDeck] = useState<ActiveQuizDeck | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [beaconNode, setBeaconNode] = useState(0); // Player signal node position
  const [stormNode, setStormNode] = useState(-2); // Pursuing avalanche/storm wave
  const [shieldsLeft, setShieldsLeft] = useState(3);
  const [roundLogs, setRoundLogs] = useState<RoundLogItem[]>([]);

  // Per-question timer & tactile power-up state
  const [timeLeftMs, setTimeLeftMs] = useState(20000);
  const [questionDurationMs, setQuestionDurationMs] = useState(20000);
  const [freezeRemainingMs, setFreezeRemainingMs] = useState(0);
  const [eliminatedIndices, setEliminatedIndices] = useState<number[]>([]);
  const [surgeActive, setSurgeActive] = useState(false);
  const [aegisArmed, setAegisArmed] = useState(false);
  const [powerCharges, setPowerCharges] = useState<Record<PowerUpKey, number>>({
    sonar: 1,
    freeze: 1,
    surge: 1,
    shield: 1,
  });

  // Round feedback state
  const [lastSelectedIdx, setLastSelectedIdx] = useState<number | null>(null);
  const [lastWasCorrect, setLastWasCorrect] = useState(false);
  const [lastPopupText, setLastPopupText] = useState<string | null>(null);
  const [autoNextMs, setAutoNextMs] = useState(0);

  // Summary rewards
  const [summaryCoins, setSummaryCoins] = useState<CoinRewardBreakdown | null>(null);
  const [summaryXp, setSummaryXp] = useState<number | null>(null);
  const [localCoins, setLocalCoins] = useState(coinsBalance);

  useEffect(() => {
    setLocalCoins(coinsBalance);
  }, [coinsBalance]);

  const questionStartMsRef = useRef<number>(0);
  const freezeUntilMsRef = useRef<number>(0);
  const lastTickMsRef = useRef<number>(0);

  // Built-in chapter quiz converted into CustomQuizQuestion[]
  const builtInDeck = useMemo<ActiveQuizDeck | null>(() => {
    if (!activeCourse || !activeCourse.practiceQuiz?.length) return null;
    const qs: CustomQuizQuestion[] = activeCourse.practiceQuiz.map((pq, idx) => ({
      id: pq.id || `builtin_${idx}`,
      prompt: pq.question,
      options: pq.options.slice(0, 4),
      correctIndex: Math.max(0, Math.min(pq.options.length - 1, pq.correctIndex)),
      explanation: pq.explanation || '',
      difficulty: pq.difficulty || 'medium',
      timeLimitSec: pq.difficulty === 'hard' ? 28 : pq.difficulty === 'easy' ? 18 : 22,
    }));
    return {
      id: `builtin_${activeCourse.id}`,
      title: `${activeCourse.title} Core Signal Run`,
      description: `Built-in ${qs.length}-question chapter challenge ready for Beacon Relay.`,
      sourceLabel: 'Chapter Core',
      isCustom: false,
      questions: qs,
    };
  }, [activeCourse]);

  const chapterSharedDecks = useMemo<
    Array<ActiveQuizDeck & { sharedQuizRef: SharedChapterQuiz }>
  >(() => {
    if (!activeCourse) return [];
    return sharedQuizzes
      .filter((sq) => sq.courseId === activeCourse.id)
      .map((sq) => ({
        id: sq.id,
        title: sq.title,
        description: sq.description || `${sq.questions.length}-question chapter challenge`,
        sourceLabel: sq.source === 'ai' ? 'Chapter AI Set' : 'Chapter Challenge',
        isCustom: false,
        sharedQuizRef: sq,
        questions: sq.questions,
      }));
  }, [activeCourse, sharedQuizzes]);

  const chapterCustomDecks = useMemo<ActiveQuizDeck[]>(() => {
    if (!activeCourse) return [];
    return customQuizzes
      .filter((q) => q.courseId === activeCourse.id)
      .map((q) => ({
        id: q.id,
        title: q.title,
        description: q.description || `${q.questions.length}-question custom chapter relay`,
        sourceLabel:
          q.source === 'ai' ? 'AI Crafted' : q.source === 'hybrid' ? 'AI + Edited' : 'Custom Built',
        isCustom: true,
        customQuizRef: q,
        questions: q.questions,
      }));
  }, [activeCourse, customQuizzes]);

  // Admin-only subscription to active hosted sessions
  useEffect(() => {
    if (!isAdmin || !uid) {
      setAdminHostSessions([]);
      return;
    }
    const unsub = subscribeHostLiveSessions(uid, (sessions) => {
      setAdminHostSessions(sessions);
    });
    return () => unsub();
  }, [isAdmin, uid]);

  const activeAdminHostedSessions = useMemo(
    () => adminHostSessions.filter((s) => s.status !== 'finished'),
    [adminHostSessions]
  );

  // Live session subscriptions
  useEffect(() => {
    if (!liveSessionId) {
      setLiveSession(null);
      setLiveParticipants([]);
      return;
    }
    const unsubSess = subscribeLiveQuizSession(liveSessionId, (sess) => {
      setLiveSession(sess);
    });
    const unsubParts = subscribeLiveSessionParticipants(liveSessionId, (parts) => {
      setLiveParticipants(parts);
    });
    return () => {
      unsubSess();
      unsubParts();
    };
  }, [liveSessionId]);

  const liveCurrentQ =
    liveSession &&
    liveSession.currentQuestionIndex >= 0 &&
    liveSession.currentQuestionIndex < liveSession.questions.length
      ? liveSession.questions[liveSession.currentQuestionIndex]
      : null;

  useEffect(() => {
    if (!liveSession || liveSession.status !== 'question' || !liveCurrentQ) {
      setLiveTimeLeftSec(0);
      return;
    }
    const durationMs = Math.max(10, liveCurrentQ.timeLimitSec || 20) * 1000;
    const startMs = liveSession.questionStartedAtMs || Date.now();
    const tick = () => {
      const rem = Math.max(0, durationMs - Math.max(0, Date.now() - startMs));
      setLiveTimeLeftSec(Math.ceil(rem / 1000));
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [
    liveSession?.id,
    liveSession?.status,
    liveSession?.currentQuestionIndex,
    liveSession?.questionStartedAtMs,
    liveCurrentQ,
  ]);

  const myLiveParticipant = useMemo(
    () => liveParticipants.find((p) => p.uid === uid) || null,
    [liveParticipants, uid]
  );

  // Award focus coins once when a live session finishes
  useEffect(() => {
    if (
      !liveSession ||
      liveSession.status !== 'finished' ||
      !myLiveParticipant ||
      liveCoinsRewardedForId === liveSession.id
    ) {
      return;
    }
    setLiveCoinsRewardedForId(liveSession.id);
    const snap = focusTracker.getSnapshot();
    focusTracker.stopTracking();
    const total = Math.max(1, liveSession.questions.length);
    const accuracyPct = Math.round((myLiveParticipant.correctCount / total) * 100);
    const baseReward = computeFocusCoinReward({
      activity: 'practice-quiz',
      performanceRatio: myLiveParticipant.correctCount / total,
      elapsedSec: Math.max(15, snap.elapsedSec),
      stayedOnTab: snap.stayedOnTab,
      itemCount: total,
      isReplay: false,
    });
    const reward = applyDoubleRationsToCoinReward(baseReward, doubleRations.isActive);
    setLiveCoinsInfo(reward);
    if (reward.coinsAwarded > 0) {
      playCoinSound();
    }
    void onSaveQuizScore(accuracyPct, reward.coinsAwarded).catch(() => {});
  }, [
    doubleRations.isActive,
    focusTracker,
    liveCoinsRewardedForId,
    liveSession,
    myLiveParticipant,
    onSaveQuizScore,
  ]);

  const handleJoinLiveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (joiningRoom) return;
    setJoinError(null);
    setJoiningRoom(true);
    try {
      const joined = await joinLiveQuizSession(joinCodeInput, uid, displayName);
      setLiveCoinsInfo(null);
      setLiveCoinsRewardedForId(null);
      focusTracker.startTracking(false);
      setLiveSessionId(joined.id);
      setJoinCodeInput('');
    } catch (err) {
      setJoinError(formatUserError(err, 'Unable to join room.'));
    } finally {
      setJoiningRoom(false);
    }
  };

  const handleAdminHostDeck = async (deck: ActiveQuizDeck) => {
    if (!isAdmin || !activeCourse || launchingHostDeckId || deck.questions.length === 0) return;
    setHostLaunchError(null);
    setLaunchingHostDeckId(deck.id);
    try {
      const created = await createLiveQuizSession({
        hostUid: uid,
        hostName: displayName,
        courseId: activeCourse.id,
        courseTitle: activeCourse.title,
        quizId: deck.id,
        quizTitle: deck.title,
        questions: shuffleMcqList(deck.questions),
      });
      setRequestedHostSessionId(created.id);
      setQuizTabMode('host');
    } catch (err) {
      setHostLaunchError(formatUserError(err, 'Unable to start live quiz session.'));
    } finally {
      setLaunchingHostDeckId(null);
    }
  };

  const handleLiveOptionClick = async (optIdx: number) => {
    if (
      !liveSession ||
      liveSession.status !== 'question' ||
      !liveCurrentQ ||
      !myLiveParticipant ||
      liveSubmitting ||
      liveTimeLeftSec <= 0
    ) {
      return;
    }
    if (myLiveParticipant.lastAnsweredQuestionIndex >= liveSession.currentQuestionIndex) {
      return;
    }
    setLiveSubmitting(true);
    const isCorrect = optIdx === liveCurrentQ.correctIndex;
    const totalSec = Math.max(10, liveCurrentQ.timeLimitSec || 20);
    const speedRatio = Math.max(0, Math.min(1, liveTimeLeftSec / totalSec));
    const nextStreak = isCorrect ? (myLiveParticipant.streak || 0) + 1 : 0;
    const mult = getMultiplierForStreak(nextStreak);
    const pointsEarned = isCorrect ? Math.round((120 + speedRatio * 90) * mult) : 0;

    if (isCorrect) {
      playCorrectSound(Math.min(4, nextStreak - 1));
    } else {
      playWrongSound();
    }

    try {
      await submitLiveQuizAnswer({
        sessionId: liveSession.id,
        uid,
        questionIndex: liveSession.currentQuestionIndex,
        selectedOption: optIdx,
        isCorrect,
        pointsEarned,
      });
    } finally {
      setLiveSubmitting(false);
    }
  };

  const handleLeaveLiveRoom = async () => {
    const sid = liveSessionId;
    focusTracker.stopTracking();
    setLiveSessionId(null);
    setLiveSession(null);
    setLiveParticipants([]);
    if (sid && liveSession?.status !== 'finished') {
      await leaveLiveQuizSession(sid, uid);
    }
  };

  const totalGoalNodes = activeDeck ? activeDeck.questions.length + 2 : 10;
  const currentQ = activeDeck?.questions[qIndex] || null;

  const isLiveQuizStudying = Boolean(
    liveSessionId &&
      liveSession &&
      liveCurrentQ &&
      (liveSession.status === 'question' || liveSession.status === 'reveal')
  );
  const isSoloQuizStudying = Boolean(
    activeDeck &&
      currentQ &&
      (gameState === 'PLAYING' || gameState === 'ROUND_FEEDBACK')
  );
  const {
    isAfkPaused: isQuizAfkPaused,
    formattedSessionTime: formattedQuizStudyTime,
  } = useChristmasActiveStudyTimer({
    isStudying: isLiveQuizStudying || isSoloQuizStudying,
    knownProfileSeconds: profile?.christmasLearningSeconds,
    onFlushSeconds: onRecordActiveStudySeconds,
  });

  // Sync activeDeck questions when admin edits built-in course quiz or shared quiz mid-session
  useEffect(() => {
    setActiveDeck((prev) => {
      if (!prev) return prev;
      if (builtInDeck && prev.id === builtInDeck.id) {
        const byId = new Map(builtInDeck.questions.map((q) => [q.id, q]));
        const refreshed = prev.questions.map((q) => {
          const updated = byId.get(q.id);
          return updated
            ? {
                ...updated,
                options: [...q.options],
                correctIndex: updated.correctIndex < updated.options.length ? (() => {
                  const correctText = updated.options[updated.correctIndex];
                  const matchingIdx = q.options.findIndex((o) => o === correctText);
                  return matchingIdx >= 0 ? matchingIdx : q.correctIndex;
                })() : q.correctIndex,
              }
            : q;
        });
        return { ...prev, questions: refreshed };
      }
      const matchedShared = chapterSharedDecks.find((d) => d.id === prev.id);
      if (matchedShared) {
        const byId = new Map(matchedShared.questions.map((q) => [q.id, q]));
        const refreshed = prev.questions.map((q) => byId.get(q.id) || q);
        return { ...prev, questions: refreshed };
      }
      return prev;
    });
  }, [builtInDeck, chapterSharedDecks]);

  const buildSoloQuestionTarget = useCallback(
    (q: CustomQuizQuestion, displayIdx: number): AiContentTarget | null => {
      if (!activeCourse || !activeDeck) return null;
      if (builtInDeck && activeDeck.id === builtInDeck.id) {
        const canonicalIdx = (activeCourse.practiceQuiz || []).findIndex(
          (pq, idx) => (pq.id || `builtin_${idx}`) === q.id
        );
        const pq = canonicalIdx >= 0 ? activeCourse.practiceQuiz[canonicalIdx] : undefined;
        const opts = pq ? pq.options : q.options;
        const cIdx = pq ? pq.correctIndex : q.correctIndex;
        return {
          courseId: activeCourse.id,
          courseTitle: activeCourse.title,
          subject: activeCourse.subject,
          sectionType: 'practice_question',
          itemId: pq?.id || q.id,
          itemIndex: canonicalIdx >= 0 ? canonicalIdx : displayIdx,
          itemLabel: `${activeDeck.title} · Q${displayIdx + 1}`,
          contentSnapshot: `${pq?.question || q.prompt}\nAnswer: ${opts[cIdx] || ''}`,
        };
      }
      if (!activeDeck.isCustom) {
        const sharedMatch = sharedQuizzes.find((sq) => sq.id === activeDeck.id);
        const canonicalIdx = sharedMatch
          ? sharedMatch.questions.findIndex((sq) => sq.id === q.id)
          : displayIdx;
        const canonicalQ = canonicalIdx >= 0 && sharedMatch ? sharedMatch.questions[canonicalIdx] : q;
        return {
          courseId: activeCourse.id,
          courseTitle: activeCourse.title,
          subject: activeCourse.subject,
          sectionType: 'quiz_arena_question',
          lessonId: activeDeck.id,
          itemId: canonicalQ.id,
          itemIndex: canonicalIdx >= 0 ? canonicalIdx : displayIdx,
          itemLabel: `${activeDeck.title} · Q${displayIdx + 1}`,
          contentSnapshot: `${canonicalQ.prompt}\nAnswer: ${canonicalQ.options[canonicalQ.correctIndex] || ''}`,
        };
      }
      return null;
    },
    [activeCourse, activeDeck, builtInDeck, sharedQuizzes]
  );

  const startDeckGame = useCallback(
    (deck: ActiveQuizDeck) => {
      if (deck.questions.length === 0) return;
      const jumbledDeck: ActiveQuizDeck = {
        ...deck,
        questions: shuffleMcqList(deck.questions),
      };
      const firstQ = jumbledDeck.questions[0];
      const durMs = Math.max(10, firstQ.timeLimitSec || 22) * 1000;
      const now = performance.now();

      setActiveDeck(jumbledDeck);
      setQIndex(0);
      setScore(0);
      setStreak(0);
      setBestStreak(0);
      setBeaconNode(1);
      setStormNode(-1);
      setShieldsLeft(3);
      setRoundLogs([]);
      setEliminatedIndices([]);
      setSurgeActive(false);
      setAegisArmed(false);
      setPowerCharges({ sonar: 1, freeze: 1, surge: 1, shield: 1 });
      setLastSelectedIdx(null);
      setLastWasCorrect(false);
      setLastPopupText(null);
      setAutoNextMs(0);
      setSummaryCoins(null);
      setSummaryXp(null);
      setCompassUsedInQuiz(false);

      setQuestionDurationMs(durMs);
      setTimeLeftMs(durMs);
      setFreezeRemainingMs(0);
      freezeUntilMsRef.current = 0;
      questionStartMsRef.current = now;
      lastTickMsRef.current = now;

      focusTracker.startTracking(false);
      setGameState('PLAYING');
    },
    [focusTracker]
  );

  const finishRelayGame = useCallback(
    async (finalLogs: RoundLogItem[], deck: ActiveQuizDeck) => {
      const snap = focusTracker.getSnapshot();
      focusTracker.stopTracking();

      const total = Math.max(1, deck.questions.length);
      const correctCount = finalLogs.filter((l) => l.isCorrect).length;
      const accuracyPct = Math.round((correctCount / total) * 100);

      const isReplay = Boolean(deck.customQuizRef && deck.customQuizRef.timesPlayed > 0);
      const baseReward = computeFocusCoinReward({
        activity: 'practice-quiz',
        performanceRatio: correctCount / total,
        elapsedSec: snap.elapsedSec,
        stayedOnTab: snap.stayedOnTab,
        itemCount: total,
        isReplay,
      });
      const coinReward = applyDoubleRationsToCoinReward(baseReward, doubleRations.isActive);
      setSummaryCoins(coinReward);

      if (coinReward.coinsAwarded > 0) {
        playCoinSound();
        if (!onAdjustCoins) {
          setLocalCoins((c) => Math.max(0, c + coinReward.coinsAwarded));
        }
      }

      setGameState('SUMMARY');

      try {
        if (deck.customQuizRef) {
          await recordCustomQuizPlay(uid, deck.customQuizRef, accuracyPct);
        }
        const xp = await onSaveQuizScore(accuracyPct, coinReward.coinsAwarded);
        setSummaryXp(xp);
      } catch {
        // score save non-blocking on summary
      }
    },
    [doubleRations.isActive, focusTracker, onAdjustCoins, onSaveQuizScore, uid]
  );

  const advanceToNextQuestion = useCallback(() => {
    if (!activeDeck) return;
    const nextIdx = qIndex + 1;
    if (nextIdx >= activeDeck.questions.length) {
      void finishRelayGame(roundLogs, activeDeck);
      return;
    }

    const nextQ = activeDeck.questions[nextIdx];
    const durMs = Math.max(10, nextQ.timeLimitSec || 22) * 1000;
    const now = performance.now();

    setQIndex(nextIdx);
    setEliminatedIndices([]);
    setSurgeActive(false);
    setAegisArmed(false);
    setLastSelectedIdx(null);
    setLastPopupText(null);
    setQuestionDurationMs(durMs);
    setTimeLeftMs(durMs);
    setFreezeRemainingMs(0);
    freezeUntilMsRef.current = 0;
    questionStartMsRef.current = now;
    lastTickMsRef.current = now;
    setGameState('PLAYING');
  }, [activeDeck, finishRelayGame, qIndex, roundLogs]);

  const submitAnswer = useCallback(
    (selectedIdx: number | null) => {
      if (gameState !== 'PLAYING' || !activeDeck || !currentQ) return;
      if (selectedIdx !== null && eliminatedIndices.includes(selectedIdx)) return;

      const elapsedSec = Math.max(
        0.5,
        Math.round(((performance.now() - questionStartMsRef.current) / 1000) * 10) / 10
      );
      const isCorrect = selectedIdx !== null && selectedIdx === currentQ.correctIndex;
      const speedRatio = Math.max(0, Math.min(1, timeLeftMs / Math.max(1, questionDurationMs)));

      let pointsEarned = 0;
      let nextStreak = streak;
      let popup = '';

      if (isCorrect) {
        nextStreak = streak + 1;
        const mult = getMultiplierForStreak(nextStreak);
        const surgeMult = surgeActive ? 2 : 1;
        const rawPts = Math.round((100 + speedRatio * 80) * mult * surgeMult);
        pointsEarned = rawPts;

        const stepsGained = surgeActive ? 2 : 1;
        setBeaconNode((n) => Math.min(totalGoalNodes, n + stepsGained));
        if (surgeActive) {
          setStormNode((s) => Math.max(-2, s - 1));
        }

        // Recharge a tactical power-up every 3 streak hits!
        if (nextStreak % 3 === 0) {
          const keys: PowerUpKey[] = ['sonar', 'freeze', 'surge', 'shield'];
          const bonusKey = keys[(nextStreak / 3 - 1) % keys.length];
          setPowerCharges((prev) => ({
            ...prev,
            [bonusKey]: Math.min(3, prev[bonusKey] + 1),
          }));
          popup = `+${rawPts} PTS · ${nextStreak}x STREAK · +1 POWER-UP!`;
        } else {
          popup =
            speedRatio >= 0.72
              ? `+${rawPts} PTS · LIGHTNING SPEED!`
              : `+${rawPts} PTS · SIGNAL BOOST!`;
        }

        playCorrectSound(Math.min(4, nextStreak - 1));
      } else if (aegisArmed) {
        // Shield protects streak and blocks avalanche surge!
        popup = 'AEGIS SHIELD ABSORBED MISS! STREAK SAFE';
        playPowerUpSound('shield');
      } else {
        nextStreak = 0;
        setStormNode((s) => Math.min(beaconNode, s + 1));
        setShieldsLeft((h) => Math.max(0, h - 1));
        popup = selectedIdx === null ? 'TIME EXPIRED · STORM SURGES!' : 'SIGNAL MISSED · STORM CLOSING!';
        playWrongSound();
      }

      setScore((s) => s + pointsEarned);
      setStreak(nextStreak);
      setBestStreak((b) => Math.max(b, nextStreak));
      setLastSelectedIdx(selectedIdx);
      setLastWasCorrect(isCorrect);
      setLastPopupText(popup);
      setRoundLogs((prev) => [
        ...prev,
        {
          question: currentQ,
          selectedIndex: selectedIdx,
          isCorrect,
          pointsEarned,
          responseSec: elapsedSec,
        },
      ]);
      setAutoNextMs(2400);
      setGameState('ROUND_FEEDBACK');
    },
    [
      activeDeck,
      aegisArmed,
      beaconNode,
      currentQ,
      eliminatedIndices,
      gameState,
      questionDurationMs,
      streak,
      surgeActive,
      timeLeftMs,
      totalGoalNodes,
    ]
  );

  // Countdown interval during PLAYING
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    lastTickMsRef.current = performance.now();

    const intervalId = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.max(0, now - lastTickMsRef.current);
      lastTickMsRef.current = now;

      if (freezeUntilMsRef.current > now) {
        setFreezeRemainingMs(freezeUntilMsRef.current - now);
        return;
      }
      setFreezeRemainingMs(0);

      setTimeLeftMs((prev) => {
        const next = Math.max(0, prev - dt);
        if (next <= 0) {
          window.clearInterval(intervalId);
          window.setTimeout(() => submitAnswer(null), 0);
        }
        return next;
      });
    }, 80);

    return () => window.clearInterval(intervalId);
  }, [gameState, submitAnswer]);

  // Smooth auto-advance countdown during ROUND_FEEDBACK
  useEffect(() => {
    if (gameState !== 'ROUND_FEEDBACK') return;
    let last = performance.now();
    const intervalId = window.setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      setAutoNextMs((prev) => {
        const next = Math.max(0, prev - dt);
        if (next <= 0) {
          window.clearInterval(intervalId);
          window.setTimeout(() => advanceToNextQuestion(), 0);
        }
        return next;
      });
    }, 80);
    return () => window.clearInterval(intervalId);
  }, [gameState, advanceToNextQuestion]);

  // Keyboard shortcuts (1-4 to pick answer, Enter/Space to advance)
  useEffect(() => {
    if (gameState !== 'PLAYING' && gameState !== 'ROUND_FEEDBACK') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState === 'PLAYING' && currentQ) {
        const idx = ['1', '2', '3', '4'].indexOf(e.key);
        if (idx >= 0 && idx < currentQ.options.length) {
          e.preventDefault();
          submitAnswer(idx);
        }
      } else if (gameState === 'ROUND_FEEDBACK' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        advanceToNextQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, currentQ, submitAnswer, advanceToNextQuestion]);

  const handleActivatePowerUp = (key: PowerUpKey) => {
    if (gameState !== 'PLAYING' || !currentQ || powerCharges[key] <= 0) return;

    if (key === 'sonar') {
      const wrongIndices = currentQ.options
        .map((_, idx) => idx)
        .filter((idx) => idx !== currentQ.correctIndex && !eliminatedIndices.includes(idx));
      if (wrongIndices.length === 0) return;
      const toRemove = wrongIndices.sort(() => Math.random() - 0.5).slice(0, Math.min(2, wrongIndices.length - (wrongIndices.length === 1 ? 0 : 0)));
      if (toRemove.length === 0) return;
      setEliminatedIndices((prev) => Array.from(new Set([...prev, ...toRemove])));
      setPowerCharges((p) => ({ ...p, sonar: p.sonar - 1 }));
      playPowerUpSound('sonar');
    } else if (key === 'freeze') {
      if (freezeUntilMsRef.current > performance.now()) return;
      freezeUntilMsRef.current = performance.now() + 8000;
      setFreezeRemainingMs(8000);
      setPowerCharges((p) => ({ ...p, freeze: p.freeze - 1 }));
      playPowerUpSound('freeze');
    } else if (key === 'surge') {
      if (surgeActive) return;
      setSurgeActive(true);
      setPowerCharges((p) => ({ ...p, surge: p.surge - 1 }));
      playPowerUpSound('surge');
    } else if (key === 'shield') {
      if (aegisArmed) return;
      setAegisArmed(true);
      setPowerCharges((p) => ({ ...p, shield: p.shield - 1 }));
      playPowerUpSound('shield');
    }
  };

  const handleUseInventoryCompassClue = async () => {
    if (
      gameState !== 'PLAYING' ||
      !currentQ ||
      !onConsumeCompassClue ||
      compassBusy ||
      compassUsedInQuiz ||
      compassClueCount <= 0
    ) {
      return;
    }
    const picked = pickCompassClueEliminationIndex(
      currentQ.options.length,
      currentQ.correctIndex,
      eliminatedIndices
    );
    if (picked === null) return;

    setCompassBusy(true);
    try {
      await onConsumeCompassClue();
      setCompassUsedInQuiz(true);
      setEliminatedIndices((prev) => Array.from(new Set([...prev, picked])));
      playPowerUpSound('sonar');
    } finally {
      setCompassBusy(false);
    }
  };

  const handleActivateDoubleRationsSolo = async () => {
    if (!onActivateDoubleRations || doubleRationsBusy || doubleRations.charges <= 0) return;
    setDoubleRationsBusy(true);
    try {
      await onActivateDoubleRations();
    } finally {
      setDoubleRationsBusy(false);
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    if (deletingId) return;
    setDeletingId(quizId);
    try {
      await deleteCustomChapterQuiz(uid, quizId);
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteSharedQuiz = async (quizId: string) => {
    if (!isAdmin || !authUser || deletingId) return;
    setDeletingId(quizId);
    try {
      await deleteSharedChapterQuiz(authUser, quizId);
    } finally {
      setDeletingId(null);
    }
  };

  // === STUDENT LIVE TEACHER-HOSTED QUIZ ARENA ===
  if (liveSessionId) {
    if (!liveSession) {
      return (
        <section className="rounded-2xl bg-slate-950 border border-slate-800 text-white p-8 text-center space-y-4">
          <Loader2 className="w-7 h-7 animate-spin text-emerald-400 mx-auto" />
          <p className="text-sm text-slate-300">Connecting to live quiz room {liveSessionId}...</p>
          <button
            type="button"
            onClick={() => void handleLeaveLiveRoom()}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
          >
            Back to Quiz Arena
          </button>
        </section>
      );
    }

    const myRank = liveParticipants.findIndex((p) => p.uid === uid) + 1;
    const hasAnsweredThisQ =
      myLiveParticipant &&
      myLiveParticipant.lastAnsweredQuestionIndex === liveSession.currentQuestionIndex;
    const totalSec = liveCurrentQ ? Math.max(10, liveCurrentQ.timeLimitSec || 20) : 20;
    const liveTimerPct = Math.max(0, Math.min(100, Math.round((liveTimeLeftSec / totalSec) * 100)));

    return (
      <section className="rounded-2xl bg-slate-950 border border-slate-800 text-white overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => void handleLeaveLiveRoom()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Leave</span>
            </button>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-white truncate">
                {liveSession.quizTitle}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                Room {liveSession.joinCode} · Hosted by {liveSession.hostName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
            <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-emerald-300 font-bold">
              SCORE: {(myLiveParticipant?.score ?? 0).toLocaleString()}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-amber-300 font-bold">
              <Flame className="w-3.5 h-3.5" />
              <span>{myLiveParticipant?.streak ?? 0}x</span>
            </span>
            {myRank > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-sky-300 font-bold">
                #{myRank}/{liveParticipants.length}
              </span>
            )}
          </div>
        </div>

        {liveSession.status === 'lobby' && (
          <div className="p-8 sm:p-12 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
              <Users className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-mono font-bold uppercase tracking-widest text-emerald-400">
                YOU&apos;RE IN ROOM {liveSession.joinCode}
              </p>
              <h2 className="font-display text-2xl font-bold text-white">
                Waiting for {liveSession.hostName} to start...
              </h2>
              <p className="text-xs text-slate-400">
                {liveParticipants.length} student{liveParticipants.length === 1 ? '' : 's'} connected in the lobby.
              </p>
            </div>
          </div>
        )}

        {(liveSession.status === 'question' || liveSession.status === 'reveal') && liveCurrentQ && (
          <div className="p-5 sm:p-7 space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-xs font-mono">
                <span className="text-emerald-400 font-bold tabular-nums">
                  QUESTION {liveSession.currentQuestionIndex + 1} OF {liveSession.questions.length}
                </span>
                <div className="flex items-center gap-2.5">
                  {christmasSeasonActive && (
                    <span
                      className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-sans font-semibold tabular-nums ${
                        isQuizAfkPaused
                          ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                          : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                      }`}
                      title="Active study timer counts toward Festive Antlers Holiday Quests (pauses automatically when idle or AFK)"
                    >
                      <Timer className="w-3 h-3 shrink-0" />
                      <span>{isQuizAfkPaused ? 'Paused (AFK)' : formattedQuizStudyTime}</span>
                    </span>
                  )}
                  {liveSession.status === 'question' ? (
                    <span
                      className={`inline-flex items-center gap-1 font-bold tabular-nums ${
                        liveTimeLeftSec <= 5 ? 'text-rose-400' : 'text-slate-200'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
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
                      liveTimerPct < 25
                        ? 'bg-rose-500'
                        : liveTimerPct < 55
                        ? 'bg-amber-400'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${liveTimerPct}%` }}
                  />
                </div>
              )}
            </div>

            <div className="p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-700 text-center space-y-2 relative">
              {!isAdmin && onReportAiContent && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      onReportAiContent({
                        courseId: liveSession.courseId || activeCourse?.id || '',
                        courseTitle: liveSession.courseTitle || activeCourse?.title || 'Live Quiz',
                        subject: activeCourse?.subject || 'Live Quiz',
                        sectionType: 'quiz_arena_question',
                        lessonId: liveSession.quizId,
                        itemId: liveCurrentQ.id,
                        itemIndex: liveSession.currentQuestionIndex,
                        itemLabel: `${liveSession.quizTitle} · Q${liveSession.currentQuestionIndex + 1}`,
                        contentSnapshot: `${liveCurrentQ.prompt}\nAnswer: ${liveCurrentQ.options[liveCurrentQ.correctIndex] || ''}`,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-amber-300 cursor-pointer transition-colors"
                    title="Report incorrect question or answer"
                  >
                    <Flag className="w-3 h-3" />
                    <span>Report</span>
                  </button>
                </div>
              )}
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                {liveCurrentQ.prompt}
              </h2>
              {liveSession.status === 'question' && hasAnsweredThisQ && (
                <p className="text-xs font-mono font-bold text-sky-300">
                  ANSWER LOCKED · WAITING FOR TEACHER TO REVEAL
                </p>
              )}
              {liveSession.status === 'reveal' && (
                <p
                  className={`text-xs font-mono font-bold ${
                    hasAnsweredThisQ && myLiveParticipant?.lastAnswerCorrect
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                  }`}
                >
                  {hasAnsweredThisQ && myLiveParticipant?.lastAnswerCorrect
                    ? 'CORRECT! POINTS ADDED'
                    : `CORRECT ANSWER: ${liveCurrentQ.options[liveCurrentQ.correctIndex]}`}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {liveCurrentQ.options.map((opt, idx) => {
                const isChosen =
                  hasAnsweredThisQ && myLiveParticipant?.lastSelectedOption === idx;
                const isCorrect = idx === liveCurrentQ.correctIndex;
                let tileStyle: string = OPTION_COLORS[idx % OPTION_COLORS.length];
                if (liveSession.status === 'reveal') {
                  if (isCorrect) {
                    tileStyle =
                      'bg-emerald-600/35 border-emerald-400 text-white ring-2 ring-emerald-400/50';
                  } else if (isChosen) {
                    tileStyle = 'bg-rose-600/35 border-rose-400 text-rose-100';
                  } else {
                    tileStyle = 'bg-slate-900/70 border-slate-800 text-slate-500';
                  }
                } else if (hasAnsweredThisQ) {
                  tileStyle = isChosen
                    ? 'bg-sky-600/35 border-sky-400 text-white ring-2 ring-sky-400/50'
                    : 'bg-slate-900/60 border-slate-800 text-slate-500';
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={
                      liveSession.status !== 'question' ||
                      Boolean(hasAnsweredThisQ) ||
                      liveSubmitting ||
                      liveTimeLeftSec <= 0
                    }
                    onClick={() => void handleLiveOptionClick(idx)}
                    className={`min-h-[68px] p-4 rounded-xl border-2 flex items-center gap-3 text-left transition-all cursor-pointer disabled:cursor-default ${tileStyle}`}
                  >
                    <span className="w-8 h-8 rounded-lg bg-slate-950/60 border border-white/15 flex items-center justify-center font-mono text-sm font-bold shrink-0">
                      {OPTION_SHAPES[idx] || idx + 1}
                    </span>
                    <span className="text-sm sm:text-base font-semibold leading-snug flex-1">
                      {opt}
                    </span>
                  </button>
                );
              })}
            </div>

            {liveSession.status === 'reveal' && liveCurrentQ.explanation && (
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-300 leading-relaxed">
                <strong className="text-emerald-300">Explanation: </strong>
                {liveCurrentQ.explanation}
              </div>
            )}
          </div>
        )}

        {liveSession.status === 'finished' && (
          <div className="p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
                <Trophy className="w-8 h-8" />
              </div>
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
                LIVE QUIZ COMPLETE
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {myRank > 0 ? `You Placed #${myRank} of ${liveParticipants.length}` : 'Session Finished'}
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono tabular-nums max-w-xl mx-auto">
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                <p className="text-[11px] font-sans text-slate-400">Your Score</p>
                <p className="text-xl font-bold text-emerald-300">
                  {(myLiveParticipant?.score ?? 0).toLocaleString()}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                <p className="text-[11px] font-sans text-slate-400">Correct</p>
                <p className="text-xl font-bold text-sky-300">
                  {myLiveParticipant?.correctCount ?? 0}/{liveSession.questions.length}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 col-span-2 sm:col-span-1">
                <p className="text-[11px] font-sans text-slate-400">Trail Coins</p>
                <p className="text-base font-bold text-amber-300 mt-1">
                  +{liveCoinsInfo?.coinsAwarded ?? 0} {CURRENCY_SHORT}
                </p>
              </div>
            </div>

            <div className="max-w-xl mx-auto space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
                Class Standings
              </p>
              {liveParticipants.slice(0, 10).map((p, idx) => (
                <div
                  key={p.uid}
                  className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-xs ${
                    p.uid === uid
                      ? 'bg-emerald-500/15 border-emerald-400/60 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-bold text-amber-300 w-6">#{idx + 1}</span>
                    <span className="font-semibold truncate">{p.displayName}</span>
                  </div>
                  <span className="font-mono font-bold text-emerald-300 tabular-nums">
                    {p.score.toLocaleString()} pts
                  </span>
                </div>
              ))}
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => void handleLeaveLiveRoom()}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-bold text-white cursor-pointer"
              >
                Back to Quiz Arena
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }

  if (!activeCourse) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
        <Radio className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <h2 className="font-display text-xl font-bold text-slate-900">No chapters available yet</h2>
        <p className="text-sm text-slate-500 mt-1">
          Select or request a chapter first to create AI quizzes and play Beacon Relay.
        </p>
      </div>
    );
  }

  // === ACTIVE ARENA & SUMMARY VIEW (60-30-10 Dark Slate Game Surface) ===
  if (gameState !== 'HUB' && activeDeck) {
    const accuracyPct =
      roundLogs.length > 0
        ? Math.round((roundLogs.filter((r) => r.isCorrect).length / activeDeck.questions.length) * 100)
        : 0;
    const multiplier = getMultiplierForStreak(streak);
    const nodePct = Math.min(100, Math.max(4, Math.round((beaconNode / totalGoalNodes) * 100)));
    const stormPct = Math.max(0, Math.min(92, Math.round((Math.max(0, stormNode) / totalGoalNodes) * 100)));
    const timerRatio = Math.max(0, Math.min(1, timeLeftMs / Math.max(1, questionDurationMs)));

    return (
      <section className="rounded-2xl bg-slate-950 border border-slate-800 text-white shadow-2xl overflow-hidden">
        {/* Game Top HUD */}
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              data-tv-back="true"
              onClick={() => {
                focusTracker.stopTracking();
                setGameState('HUB');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quizzes</span>
            </button>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-white truncate">{activeDeck.title}</p>
              <p className="text-[11px] text-slate-400 truncate">
                Beacon Relay · {activeCourse.title}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
            <div className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-emerald-300 font-bold">
              SCORE: {score.toLocaleString()}
            </div>
            <div
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold ${
                streak >= 3
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {streak}x ({multiplier.toFixed(1)}×)
              </span>
            </div>
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-sky-300 font-bold">
              <Shield className="w-3.5 h-3.5" />
              <span>{shieldsLeft}/3</span>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !soundMuted;
                setSoundMutedState(next);
                setQuizSoundMuted(next);
              }}
              title={soundMuted ? 'Unmute game SFX' : 'Mute game SFX'}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              {soundMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
          </div>
        </div>

        {/* Visual Expedition Signal Circuit Track */}
        <div className="px-5 py-4 bg-slate-900/50 border-b border-slate-800/90 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-slate-400 uppercase tracking-wider">
              Signal Circuit · Node {beaconNode}/{totalGoalNodes}
            </span>
            <div className="flex items-center gap-3">
              {freezeRemainingMs > 0 && (
                <span className="inline-flex items-center gap-1 text-cyan-300 font-bold">
                  <Snowflake className="w-3.5 h-3.5" />
                  <span>CRYO FREEZE {(freezeRemainingMs / 1000).toFixed(1)}s</span>
                </span>
              )}
              {surgeActive && (
                <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                  <Zap className="w-3.5 h-3.5" />
                  <span>2X SURGE ARMED</span>
                </span>
              )}
              {aegisArmed && (
                <span className="inline-flex items-center gap-1 text-sky-300 font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>SHIELD ARMED</span>
                </span>
              )}
              <span className="text-emerald-300 font-semibold">
                Lead: +{Math.max(0, beaconNode - stormNode)} nodes
              </span>
            </div>
          </div>

          <div className="relative h-8 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center px-3">
            {/* Node Markers */}
            <div className="relative w-full h-1.5 bg-slate-800 rounded-full">
              {/* Pursuing Avalanche Storm Bar */}
              <motion.div
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-rose-700 to-rose-500/80"
                animate={{ width: `${stormPct}%` }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
              />
              {/* Charged Signal Line */}
              <motion.div
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-500 via-sky-400 to-amber-300"
                animate={{ width: `${nodePct}%` }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                style={{ opacity: 0.92 }}
              />
            </div>

            {/* Avalanche Storm Marker */}
            <motion.div
              animate={{ left: `calc(${stormPct}% - 10px)` }}
              transition={{ duration: 0.35 }}
              className="absolute top-1/2 -translate-y-1/2 w-5 h-5 rounded-md bg-rose-600 border border-rose-300 flex items-center justify-center text-[10px] font-bold shadow"
              title="Pursuing Storm Front"
            >
              ⚡
            </motion.div>

            {/* Player Signal Beacon */}
            <motion.div
              animate={{ left: `calc(${Math.min(96, nodePct)}% - 12px)` }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
              className="absolute top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg bg-emerald-500 border-2 border-white flex items-center justify-center shadow-lg"
              title="Your Signal Beacon"
            >
              <Radio className="w-3.5 h-3.5 text-slate-950" />
            </motion.div>
          </div>
        </div>

        {/* Gameplay Stage */}
        {(gameState === 'PLAYING' || gameState === 'ROUND_FEEDBACK') && currentQ && (
          <div className="p-5 sm:p-7 space-y-5">
            {/* Timer Bar & Question Header */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-xs font-mono">
                <span className="text-emerald-400 font-bold tabular-nums">
                  QUESTION {qIndex + 1} OF {activeDeck.questions.length} · {currentQ.difficulty.toUpperCase()}
                </span>
                <div className="flex items-center gap-2.5">
                  {christmasSeasonActive && (
                    <span
                      className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-sans font-semibold tabular-nums ${
                        isQuizAfkPaused
                          ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                          : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                      }`}
                      title="Active study timer counts toward Festive Antlers Holiday Quests (pauses automatically when idle or AFK)"
                    >
                      <Timer className="w-3 h-3 shrink-0" />
                      <span>{isQuizAfkPaused ? 'Paused (AFK)' : formattedQuizStudyTime}</span>
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 font-bold tabular-nums ${
                      freezeRemainingMs > 0
                        ? 'text-cyan-300'
                        : timeLeftMs <= 5000
                        ? 'text-rose-400'
                        : 'text-slate-200'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {freezeRemainingMs > 0
                        ? 'FROZEN'
                        : `${Math.ceil(timeLeftMs / 1000)}s`}
                    </span>
                  </span>
                </div>
              </div>

              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    freezeRemainingMs > 0
                      ? 'bg-cyan-400'
                      : timerRatio < 0.25
                      ? 'bg-rose-500'
                      : timerRatio < 0.55
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.round(timerRatio * 100)}%` }}
                />
              </div>
            </div>

            {/* Question Prompt */}
            <div className="p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-700/80 text-center space-y-2">
              {(() => {
                const target = buildSoloQuestionTarget(currentQ, qIndex);
                if (!target) return null;
                if (isAdmin && onEditAiContent) {
                  return (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onEditAiContent(target)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
                        title="Edit question"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </div>
                  );
                }
                if (!isAdmin && onReportAiContent) {
                  return (
                    <div className="tv-hide flex justify-end">
                      <button
                        type="button"
                        onClick={() => onReportAiContent(target)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-amber-300 cursor-pointer transition-colors"
                        title="Report incorrect question or answer"
                      >
                        <Flag className="w-3 h-3" />
                        <span>Report</span>
                      </button>
                    </div>
                  );
                }
                return null;
              })()}
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                {currentQ.prompt}
              </h2>
              <AnimatePresence>
                {lastPopupText && gameState === 'ROUND_FEEDBACK' && (
                  <motion.p
                    initial={{ opacity: 0, y: 6, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className={`font-mono text-xs font-bold tracking-wide ${
                      lastWasCorrect
                        ? 'text-emerald-300'
                        : aegisArmed
                        ? 'text-sky-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {lastPopupText}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>

            {/* Power-Up Tactical Deck */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  {
                    key: 'sonar' as const,
                    label: '50/50 Sonar',
                    desc: 'Cut 2 wrong options',
                    icon: Cpu,
                    disabled: gameState !== 'PLAYING' || powerCharges.sonar <= 0 || eliminatedIndices.length > 0,
                  },
                  {
                    key: 'freeze' as const,
                    label: 'Cryo Clock',
                    desc: 'Pause timer 8s',
                    icon: Snowflake,
                    disabled: gameState !== 'PLAYING' || powerCharges.freeze <= 0 || freezeRemainingMs > 0,
                  },
                  {
                    key: 'surge' as const,
                    label: '2x Surge',
                    desc: 'Double pts & +2 nodes',
                    icon: Zap,
                    disabled: gameState !== 'PLAYING' || powerCharges.surge <= 0 || surgeActive,
                  },
                  {
                    key: 'shield' as const,
                    label: 'Aegis Shield',
                    desc: 'Guard streak this Q',
                    icon: ShieldCheck,
                    disabled: gameState !== 'PLAYING' || powerCharges.shield <= 0 || aegisArmed,
                  },
                ]
              ).map((pw) => {
                const Icon = pw.icon;
                const count = powerCharges[pw.key];
                return (
                  <button
                    key={pw.key}
                    type="button"
                    disabled={pw.disabled}
                    onClick={() => handleActivatePowerUp(pw.key)}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-emerald-500/70 disabled:opacity-40 text-left transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 text-amber-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{pw.label}</p>
                        <p className="text-[10px] text-slate-400 truncate">{pw.desc}</p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {(doubleRations.isActive ||
              doubleRations.charges > 0 ||
              compassClueCount > 0 ||
              compassUsedInQuiz) && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {doubleRations.isActive ? (
                    <span className="inline-flex items-center gap-1.5 font-mono text-amber-300 font-semibold">
                      <Timer className="w-3.5 h-3.5 shrink-0" />
                      <span>Double Rations 2x Coins · {doubleRations.remainingLabel} (0 XP)</span>
                    </span>
                  ) : doubleRations.charges > 0 && onActivateDoubleRations ? (
                    <button
                      type="button"
                      disabled={doubleRationsBusy}
                      onClick={() => void handleActivateDoubleRationsSolo()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Timer className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {doubleRationsBusy
                          ? 'Activating...'
                          : `Activate 2x Coins (${doubleRations.charges})`}
                      </span>
                    </button>
                  ) : null}
                </div>

                {onConsumeCompassClue && (compassClueCount > 0 || compassUsedInQuiz) && (
                  <button
                    type="button"
                    disabled={
                      gameState !== 'PLAYING' ||
                      compassUsedInQuiz ||
                      compassClueCount <= 0 ||
                      compassBusy ||
                      currentQ.options.length - eliminatedIndices.length < 3
                    }
                    onClick={() => void handleUseInventoryCompassClue()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Compass className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {compassUsedInQuiz
                        ? 'Compass Clue Used (1/1)'
                        : compassBusy
                        ? 'Applying...'
                        : `Use Compass Clue (${compassClueCount})`}
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* 2x2 Tactile Answer Tiles (Keys 1-4) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentQ.options.map((opt, idx) => {
                const eliminated = eliminatedIndices.includes(idx);
                const isCorrectOpt = idx === currentQ.correctIndex;
                const isChosen = idx === lastSelectedIdx;

                let tileStyle: string = OPTION_COLORS[idx % OPTION_COLORS.length];
                if (eliminated) {
                  tileStyle = 'bg-slate-900/40 border-slate-800 text-slate-600 opacity-30 line-through';
                } else if (gameState === 'ROUND_FEEDBACK') {
                  if (isCorrectOpt) {
                    tileStyle = 'bg-emerald-600/35 border-emerald-400 text-white ring-2 ring-emerald-400/50';
                  } else if (isChosen) {
                    tileStyle = 'bg-rose-600/35 border-rose-400 text-rose-100';
                  } else {
                    tileStyle = 'bg-slate-900/70 border-slate-800 text-slate-500';
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    data-tv-autofocus={gameState === 'PLAYING' && idx === 0 ? 'true' : undefined}
                    disabled={gameState !== 'PLAYING' || eliminated}
                    onClick={() => submitAnswer(idx)}
                    className={`min-h-[68px] p-4 rounded-xl border-2 flex items-center gap-3 text-left transition-all cursor-pointer disabled:cursor-default ${tileStyle}`}
                  >
                    <span className="w-8 h-8 rounded-lg bg-slate-950/60 border border-white/15 flex items-center justify-center font-mono text-sm font-bold shrink-0">
                      {OPTION_SHAPES[idx] || idx + 1}
                    </span>
                    <span className="text-sm sm:text-base font-semibold leading-snug flex-1">
                      {opt}
                    </span>
                    <span className="hidden sm:inline font-mono text-[11px] opacity-60 shrink-0">
                      [{idx + 1}]
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Feedback & Instant Advance Bar */}
            {gameState === 'ROUND_FEEDBACK' && (
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-700 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  {lastWasCorrect ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="text-xs space-y-0.5">
                    <p className="font-bold text-white">
                      {lastWasCorrect
                        ? 'Signal Locked! Beacon Advancing'
                        : `Correct Answer: ${currentQ.options[currentQ.correctIndex]}`}
                    </p>
                    {currentQ.explanation && (
                      <p className="text-slate-300 leading-relaxed">{currentQ.explanation}</p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  data-tv-autofocus="true"
                  onClick={advanceToNextQuestion}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <span>
                    {qIndex + 1 >= activeDeck.questions.length
                      ? 'Finish Relay'
                      : `Next (${Math.max(1, Math.ceil(autoNextMs / 1000))}s)`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* END GAME SUMMARY */}
        {gameState === 'SUMMARY' && (
          <div className="p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                <Trophy className="w-8 h-8" />
              </div>
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
                BEACON RELAY COMPLETE
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {accuracyPct >= 80
                  ? 'Signal Peak Dominated!'
                  : accuracyPct >= 50
                  ? 'Relay Outran the Storm!'
                  : 'Expedition Regrouped!'}
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                <p className="text-[11px] font-sans text-slate-400">Total Score</p>
                <p className="text-xl font-bold text-emerald-300">{score.toLocaleString()}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                <p className="text-[11px] font-sans text-slate-400">Accuracy</p>
                <p className="text-xl font-bold text-sky-300">{accuracyPct}%</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                <p className="text-[11px] font-sans text-slate-400">Best Streak</p>
                <p className="text-xl font-bold text-amber-300">{bestStreak}x</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                <p className="text-[11px] font-sans text-slate-400">Rewards</p>
                <p className="text-sm font-bold text-amber-300 flex items-center gap-1 mt-1">
                  {isNewUi ? (
                    <TrailCoinIcon size={16} className="w-4 h-4 shrink-0" />
                  ) : (
                    <Coins className="w-4 h-4 shrink-0" />
                  )}
                  <span>+{summaryCoins?.coinsAwarded ?? 0} {CURRENCY_SHORT}</span>
                </p>
                {summaryXp !== null && summaryXp > 0 && (
                  <p className="text-[11px] text-emerald-400 mt-0.5">+{summaryXp} XP</p>
                )}
              </div>
            </div>

            {summaryCoins && (
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
                <span>{summaryCoins.reasonLabel}</span>
                <span className="font-mono text-amber-300 font-bold">
                  Balance: {localCoins.toLocaleString()} {CURRENCY_SHORT}
                </span>
              </div>
            )}

            {/* Question Breakdown */}
            <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
              {roundLogs.map((log, i) => (
                <div
                  key={`${log.question.id}_${i}`}
                  className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="font-semibold text-white">
                      Q{i + 1}. {log.question.prompt}
                    </p>
                    <p className={log.isCorrect ? 'text-emerald-400' : 'text-rose-400'}>
                      {log.isCorrect
                        ? `Correct: ${log.question.options[log.question.correctIndex]}`
                        : `Your pick: ${
                            log.selectedIndex !== null
                              ? log.question.options[log.selectedIndex]
                              : 'Timed out'
                          } · Answer: ${log.question.options[log.question.correctIndex]}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(() => {
                      const target = buildSoloQuestionTarget(log.question, i);
                      if (!target) return null;
                      if (isAdmin && onEditAiContent) {
                        return (
                          <button
                            type="button"
                            onClick={() => onEditAiContent(target)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-emerald-300 cursor-pointer"
                            title="Edit question"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        );
                      }
                      if (!isAdmin && onReportAiContent) {
                        return (
                          <button
                            type="button"
                            onClick={() => onReportAiContent(target)}
                            className="tv-hide inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-amber-300 cursor-pointer"
                            title="Report incorrect question or answer"
                          >
                            <Flag className="w-3 h-3" />
                            <span>Report</span>
                          </button>
                        );
                      }
                      return null;
                    })()}
                    <span className="font-mono font-bold text-amber-300 tabular-nums">
                      +{log.pointsEarned}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                data-tv-autofocus="true"
                onClick={() => startDeckGame(activeDeck)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => setGameState('HUB')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                <span>Back to Chapter Quizzes</span>
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }

  // === ADMIN HOST STUDIO MODE (ONLY VISIBLE TO ADMIN) ===
  if (isAdmin && quizTabMode === 'host') {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="inline-flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQuizTabMode('join_play')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-sky-600" />
              <span>Join &amp; Play Quiz</span>
            </button>
            <button
              type="button"
              onClick={() => setQuizTabMode('host')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-slate-900 text-white shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Presentation className="w-4 h-4 text-emerald-400" />
              <span>Host Quiz Session</span>
              {activeAdminHostedSessions.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 font-mono text-[11px] tabular-nums">
                  {activeAdminHostedSessions.length} active
                </span>
              )}
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Admin Mode · Switch anytime between hosting live rooms and joining quizzes
          </p>
        </div>

        <TeacherHostView
          hostUid={uid}
          hostName={displayName}
          courses={courses}
          sharedQuizzes={sharedQuizzes}
          isAdmin={true}
          authUser={authUser}
          initialCourseId={activeCourse.id}
          initialSessionId={requestedHostSessionId}
        />
      </div>
    );
  }

  // === CHAPTER QUIZ HUB ===
  return (
    <div className="space-y-6">
      {/* Admin-Only Dual Mode Switcher: Join vs Host */}
      {isAdmin && (
        <div className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="inline-flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQuizTabMode('join_play')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-slate-900 text-white shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-sky-400" />
              <span>Join &amp; Play Quiz</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRequestedHostSessionId(activeAdminHostedSessions[0]?.id || null);
                setQuizTabMode('host');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Presentation className="w-4 h-4 text-emerald-600" />
              <span>Host Quiz Session</span>
              {activeAdminHostedSessions.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-mono text-[11px] tabular-nums">
                  {activeAdminHostedSessions.length} active
                </span>
              )}
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Admin Exclusive · Host live quiz rooms or join with a room code
          </p>
        </div>
      )}

      {/* Header Banner */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 text-white p-6 sm:p-7 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
              <Radio className="w-4 h-4" />
              <span>Interactive Chapter Quiz · Beacon Relay</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {isAdmin
                ? 'Host, Join, or Play Solo Chapter Quizzes'
                : 'Play Solo Relays or Join a Live Teacher Quiz'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {isAdmin ? (
                <>
                  Play chapter quizzes solo on <span className="text-white font-semibold">{activeCourse.title}</span>, join a live room with a code, host your own live quiz session, or craft custom &amp; AI quiz decks.
                </>
              ) : (
                <>
                  Play chapter quizzes solo on <span className="text-white font-semibold">{activeCourse.title}</span> or enter your teacher&apos;s room code to join a live class quiz.
                </>
              )}
            </p>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setRequestedHostSessionId(activeAdminHostedSessions[0]?.id || null);
                  setQuizTabMode('host');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs sm:text-sm font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Presentation className="w-4 h-4" />
                <span>
                  {activeAdminHostedSessions.length > 0
                    ? `Host Studio (${activeAdminHostedSessions[0].joinCode})`
                    : 'Host Live Session'}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setBuilderState({ open: true, tab: 'ai', editing: null, editingShared: null })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs sm:text-sm font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>Ask AI to Make Quiz</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setBuilderState({
                    open: true,
                    tab: 'manual',
                    editing: null,
                    editingShared: null,
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Make Quiz Manually</span>
              </button>
            </div>
          )}
        </div>

        {/* Join Live Teacher Room Strip + Chapter Switcher */}
        <div className="mt-5 pt-4 border-t border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <form onSubmit={handleJoinLiveRoom} className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-sky-300">Join Live Quiz:</span>
            <input
              type="text"
              maxLength={12}
              value={joinCodeInput}
              onChange={(e) => {
                setJoinCodeInput(e.target.value.toUpperCase());
                setJoinError(null);
              }}
              placeholder="Enter 6-char code"
              aria-label="Teacher live quiz room code"
              className="w-40 rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono font-bold tracking-widest text-white placeholder:text-slate-500 placeholder:tracking-normal focus:outline-none focus:border-sky-500 uppercase"
            />
            <button
              type="submit"
              disabled={joiningRoom || joinCodeInput.trim().length < 4}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              {joiningRoom ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Users className="w-3.5 h-3.5" />
              )}
              <span>Join Room</span>
            </button>
            {onOpenStandaloneJoin && (
              <button
                type="button"
                onClick={() => onOpenStandaloneJoin(joinCodeInput)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-sky-300 border border-slate-700 cursor-pointer whitespace-nowrap transition-colors"
                title="Open standalone fresh page for /quiz/join"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Fullscreen Portal (/quiz/join)</span>
              </button>
            )}
            {joinError && <span className="text-xs text-rose-400 font-medium">{joinError}</span>}
          </form>

          {courses.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-400">Selected Chapter:</span>
              <select
                aria-label="Select chapter for quiz"
                value={activeCourse.id}
                onChange={(e) => onSelectCourse(e.target.value)}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-emerald-500 max-w-xs"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.subject})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {isAdmin && hostLaunchError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          {hostLaunchError}
        </div>
      )}

      {/* Decks Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {builtInDeck && (
          <article className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-sm hover:border-emerald-300 transition-colors">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs font-mono">
                <span className="font-bold text-emerald-700">{builtInDeck.sourceLabel}</span>
                <span className="text-slate-500 tabular-nums">
                  {builtInDeck.questions.length} Qs
                </span>
              </div>
              <h2 className="font-display text-lg font-bold text-slate-900 leading-snug">
                {builtInDeck.title}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">{builtInDeck.description}</p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-tv-autofocus="true"
                onClick={() => startDeckGame(builtInDeck)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                <span>Play Solo Beacon Relay</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  disabled={launchingHostDeckId === builtInDeck.id}
                  onClick={() => void handleAdminHostDeck(builtInDeck)}
                  title="Host live quiz room with this deck"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {launchingHostDeckId === builtInDeck.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Presentation className="w-3.5 h-3.5" />
                  )}
                  <span>Host Live</span>
                </button>
              )}
            </div>
          </article>
        )}

        {chapterSharedDecks.map((deck) => {
          const sq = deck.sharedQuizRef;
          return (
            <article
              key={deck.id}
              className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-sm hover:border-emerald-300 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-mono">
                  <span className="font-bold text-emerald-700">{deck.sourceLabel}</span>
                  <span className="text-slate-500 tabular-nums">
                    {deck.questions.length} Qs · {sq.difficulty.toUpperCase()}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900 leading-snug">
                  {deck.title}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                  {deck.description}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => startDeckGame(deck)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Play Solo</span>
                </button>
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      disabled={launchingHostDeckId === deck.id}
                      onClick={() => void handleAdminHostDeck(deck)}
                      title="Host live quiz room with this deck"
                      className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {launchingHostDeckId === deck.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Presentation className="w-3.5 h-3.5" />
                      )}
                      <span>Host</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBuilderState({
                          open: true,
                          tab: 'manual',
                          editing: null,
                          editingShared: sq,
                        })
                      }
                      title="Edit quiz"
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === sq.id}
                      onClick={() => void handleDeleteSharedQuiz(sq.id)}
                      title="Delete quiz"
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-200 text-slate-600 hover:text-rose-600 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}

        {chapterCustomDecks.map((deck) => {
          const raw = deck.customQuizRef!;
          return (
            <article
              key={deck.id}
              className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-sm hover:border-emerald-300 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-mono">
                  <span className="font-bold text-sky-700">{deck.sourceLabel}</span>
                  <span className="text-slate-500 tabular-nums">
                    {deck.questions.length} Qs · {raw.difficulty.toUpperCase()}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900 leading-snug">
                  {deck.title}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                  {deck.description}
                </p>

                <div className="flex items-center gap-3 pt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                    <Award className="w-3.5 h-3.5" />
                    Best: {raw.bestScorePercent}%
                  </span>
                  <span>Played: {raw.timesPlayed}×</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => startDeckGame(deck)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Play Solo</span>
                </button>
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      disabled={launchingHostDeckId === deck.id}
                      onClick={() => void handleAdminHostDeck(deck)}
                      title="Host live quiz room with this deck"
                      className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {launchingHostDeckId === deck.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Presentation className="w-3.5 h-3.5" />
                      )}
                      <span>Host</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBuilderState({
                          open: true,
                          tab: 'manual',
                          editing: raw,
                          editingShared: null,
                        })
                      }
                      title="Edit quiz"
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={deletingId === raw.id}
                  onClick={() => void handleDeleteQuiz(raw.id)}
                  title="Delete quiz"
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-200 text-slate-600 hover:text-rose-600 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}

        {isAdmin && chapterCustomDecks.length === 0 && chapterSharedDecks.length === 0 && (
          <article className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 flex flex-col items-center justify-center text-center gap-3">
            <Sparkles className="w-7 h-7 text-emerald-600" />
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Create an AI or Manual Quiz for This Chapter
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Generate a fresh question deck from chapter concepts or author manual questions to publish.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setBuilderState({ open: true, tab: 'ai', editing: null, editingShared: null })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate with AI</span>
            </button>
          </article>
        )}
      </div>

      {/* Quiz Maker Modal */}
      <QuizBuilderModal
        isOpen={builderState.open}
        initialTab={builderState.tab}
        uid={uid}
        authUser={authUser}
        isAdmin={isAdmin}
        course={activeCourse}
        editingQuiz={builderState.editing}
        editingSharedQuiz={builderState.editingShared}
        onClose={() => setBuilderState((s) => ({ ...s, open: false }))}
        onSaved={(savedQuiz, playNow, isShared) => {
          setBuilderState({ open: false, tab: 'ai', editing: null, editingShared: null });
          if (playNow) {
            startDeckGame({
              id: savedQuiz.id,
              title: savedQuiz.title,
              description: savedQuiz.description || `${savedQuiz.questions.length}-question relay`,
              sourceLabel: isShared
                ? 'Chapter Challenge'
                : savedQuiz.source === 'ai'
                ? 'AI Crafted'
                : savedQuiz.source === 'hybrid'
                ? 'AI + Edited'
                : 'Custom Built',
              isCustom: !isShared,
              customQuizRef: !isShared ? (savedQuiz as CustomChapterQuiz) : undefined,
              questions: savedQuiz.questions,
            });
          }
        }}
      />
    </div>
  );
};
