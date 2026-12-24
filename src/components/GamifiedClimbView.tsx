import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  Coins,
  Compass,
  Flag,
  Flame,
  Heart,
  Lock,
  Mountain,
  Pencil,
  PhoneCall,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Square,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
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
  setQuizSoundMuted,
} from '../lib/quizAudio';
import {
  applyDoubleRationsToCoinReward,
  pickCompassClueEliminationIndex,
  sanitizeCompassClueCount,
  useDoubleRationsStatus,
} from '../lib/studyPerks';
import {
  getSpeechState,
  playOllieSpeech,
  SpeechState,
  stopOllieSpeech,
  subscribeSpeechState,
} from '../lib/tts';
import { AiContentTarget, GamifiedLesson, MascotMood, StudyCourse, UserProfile } from '../types/study';
import { shuffleMcqList } from '../lib/quizShuffle';
import { useUiTheme } from '../lib/uiTheme';
import { useChristmasSeasonActive } from '../lib/christmas2026';
import { useChristmasActiveStudyTimer } from '../lib/useChristmasStudyTimer';
import { MascotOllie } from './MascotOllie';
import { hasReachedChapterSummit, OllieCallModal } from './OllieCallModal';
import { ShareAchievementModal } from './ShareAchievementModal';
import { TrailCoinIcon, XpGemIcon } from './SoftCurrencyIcons';
import { StreakFlameIcon } from './StreakFlameIcon';
import { SummitCutscene } from './SummitCutscene';

interface GamifiedClimbViewProps {
  course: StudyCourse;
  profile?: UserProfile;
  isAdmin?: boolean;
  onEditAiContent?: (target: AiContentTarget) => void;
  onReportAiContent?: (target: AiContentTarget) => void;
  onActivateDoubleRations?: () => Promise<void>;
  onConsumeCompassClue?: () => Promise<void>;
  onRecordActiveStudySeconds?: (deltaSeconds: number) => Promise<void>;
  onRecordActiveCampSeconds?: (deltaSeconds: number) => Promise<void>;
  userId?: string;
  defaultPersonName?: string;
  onCompleteLesson: (
    lessonId: string,
    xpReward: number,
    coinsDelta?: number
  ) => Promise<{ xpAwarded: number; isFirstCompletion: boolean }>;
  onSwitchToNotes: () => void;
  onOpenCallOllie?: (course: StudyCourse) => void;
}

const CLIMB_BANNER_IMG = '/src/assets/images/course_climb_backdrop_1795509106407.jpg';

// Horizontal winding offset pattern for bottom-to-up mountain trail
function getHorizontalOffsetClass(indexFromBottom: number): string {
  const pattern = ['translate-x-0', '-translate-x-10 sm:-translate-x-16', 'translate-x-0', 'translate-x-10 sm:translate-x-16'];
  return pattern[indexFromBottom % pattern.length];
}

export const GamifiedClimbView: React.FC<GamifiedClimbViewProps> = ({
  course,
  profile,
  isAdmin = false,
  onEditAiContent,
  onReportAiContent,
  onActivateDoubleRations,
  onConsumeCompassClue,
  onRecordActiveStudySeconds,
  onRecordActiveCampSeconds,
  userId = '',
  defaultPersonName = 'Climber',
  onCompleteLesson,
  onSwitchToNotes,
  onOpenCallOllie,
}) => {
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const christmasSeasonActive = useChristmasSeasonActive();
  const [bannerImgError, setBannerImgError] = useState(false);
  const [activeLesson, setActiveLesson] = useState<GamifiedLesson | null>(null);
  const [callModalOpen, setCallModalOpen] = useState(false);
  const activeNodeRef = useRef<HTMLDivElement>(null);

  // Lesson Player State
  const [phase, setPhase] = useState<'slides' | 'quiz' | 'complete' | 'failed'>('slides');
  const [slideIdx, setSlideIdx] = useState(0);
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [checkedAnswer, setCheckedAnswer] = useState(false);
  const [wrongAttemptIndices, setWrongAttemptIndices] = useState<number[]>([]);
  const [lastAttemptWrong, setLastAttemptWrong] = useState(false);
  const [quizSoundMuted, setQuizSoundMutedState] = useState(() => isQuizSoundMuted());
  const [hearts, setHearts] = useState(3);
  const [combo, setCombo] = useState(0);
  const [correctTotal, setCorrectTotal] = useState(0);
  const [ollieMood, setOllieMood] = useState<MascotMood>('idle');
  const [ollieMessage, setOllieMessage] = useState(
    course.gamifiedCourse.mascotIntro ||
      'Start at Base Camp below and climb upward one lesson at a time!'
  );
  const [savingResult, setSavingResult] = useState(false);
  const [awardedXp, setAwardedXp] = useState<number | null>(null);
  const [speechState, setSpeechState] = useState<SpeechState>(() => getSpeechState());
  const [showSummitCutscene, setShowSummitCutscene] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [bossTries, setBossTries] = useState(1);
  const [coinBreakdown, setCoinBreakdown] = useState<CoinRewardBreakdown | null>(null);
  const [compassEliminatedIndices, setCompassEliminatedIndices] = useState<number[]>([]);
  const [compassUsedInQuiz, setCompassUsedInQuiz] = useState(false);
  const [compassBusy, setCompassBusy] = useState(false);
  const [doubleRationsBusy, setDoubleRationsBusy] = useState(false);
  const lessonFocusTracker = useTabFocusTracker();
  const doubleRations = useDoubleRationsStatus(profile);
  const compassClueCount = sanitizeCompassClueCount(profile?.compassClueCount);

  const {
    isAfkPaused: isCampAfkPaused,
    formattedSessionTime: formattedCampStudyTime,
  } = useChristmasActiveStudyTimer({
    isStudying: activeLesson !== null && (phase === 'slides' || phase === 'quiz'),
    knownProfileSeconds: profile?.christmasLearningSeconds,
    onFlushSeconds: onRecordActiveStudySeconds || onRecordActiveCampSeconds,
    keepActiveWhileBusy: speechState.status === 'speaking',
  });

  useEffect(() => {
    return subscribeSpeechState(setSpeechState);
  }, []);

  useEffect(() => {
    const handleSfxChange = (e: Event) => {
      const custom = e as CustomEvent<{ muted: boolean }>;
      if (custom.detail !== undefined) {
        setQuizSoundMutedState(custom.detail.muted);
      }
    };
    window.addEventListener('summitpath-quiz-sfx-change', handleSfxChange);
    return () => window.removeEventListener('summitpath-quiz-sfx-change', handleSfxChange);
  }, []);

  const lessonsAscending = useMemo(() => {
    return [...(course.gamifiedCourse.lessons || [])].sort((a, b) => a.order - b.order);
  }, [course.gamifiedCourse.lessons]);

  // Reverse for visual rendering: TOP = Final Summit Boss, BOTTOM = Lesson 1 Base Camp
  const lessonsTopToBottom = useMemo(() => {
    return [...lessonsAscending].reverse();
  }, [lessonsAscending]);

  const completedSet = useMemo(
    () => new Set(course.completedLessonIds || []),
    [course.completedLessonIds]
  );

  // Highest unlocked index in lessonsAscending (0 = Base Camp is always unlocked)
  const firstIncompleteIndex = useMemo(() => {
    const idx = lessonsAscending.findIndex((l) => !completedSet.has(l.id));
    return idx === -1 ? lessonsAscending.length - 1 : idx;
  }, [lessonsAscending, completedSet]);

  const masteryPercent =
    lessonsAscending.length > 0
      ? Math.round((completedSet.size / lessonsAscending.length) * 100)
      : 0;

  const callOllieUnlocked = useMemo(
    () => hasReachedChapterSummit(course),
    [course]
  );

  useEffect(() => {
    setOllieMessage(
      completedSet.size === lessonsAscending.length && lessonsAscending.length > 0
        ? 'Incredible climb! You conquered the Chapter Summit. Replay any camp anytime to stay sharp.'
        : course.gamifiedCourse.mascotIntro ||
            'Start at Base Camp below and climb upward toward the Chapter Summit!'
    );
    setOllieMood(completedSet.size === lessonsAscending.length && lessonsAscending.length > 0 ? 'celebrating' : 'idle');
  }, [course.id, completedSet.size, lessonsAscending.length, course.gamifiedCourse.mascotIntro]);

  // Smoothly bring current step into view when entering climb
  useEffect(() => {
    const timer = window.setTimeout(() => {
      activeNodeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [course.id]);

  // Keep open lesson synchronized when admin edits slides or quizzes inline
  useEffect(() => {
    if (!activeLesson) return;
    const freshLesson = (course.gamifiedCourse.lessons || []).find((l) => l.id === activeLesson.id);
    if (!freshLesson) return;
    setActiveLesson((prev) => {
      if (!prev || prev.id !== freshLesson.id) return prev;
      const freshQuizMap = new Map(freshLesson.quizzes.map((q) => [q.id, q]));
      return {
        ...freshLesson,
        quizzes: prev.quizzes.map((q) => {
          const updated = freshQuizMap.get(q.id);
          if (!updated) return q;
          return {
            ...updated,
          };
        }),
      };
    });
  }, [course.gamifiedCourse.lessons]);

  function renderAiActionButton(target: AiContentTarget) {
    if (isAdmin && onEditAiContent) {
      return (
        <button
          type="button"
          onClick={() => onEditAiContent(target)}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors shrink-0 cursor-pointer"
          title={`Edit ${target.itemLabel}`}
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
          className="tv-hide inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-500 hover:text-amber-800 bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-200 rounded-lg transition-colors shrink-0 cursor-pointer"
          title={`Report incorrect content in ${target.itemLabel}`}
          aria-label={`Report incorrect content in ${target.itemLabel}`}
        >
          <Flag className="w-3 h-3" />
          <span>Report</span>
        </button>
      );
    }
    return null;
  }

  function openLesson(lesson: GamifiedLesson) {
    if (lesson.type === 'boss' && typeof window !== 'undefined') {
      const storageKey = `summitpath_boss_tries_${userId || 'local'}_${course.id}`;
      try {
        const prev = parseInt(window.localStorage.getItem(storageKey) || '0', 10) || 0;
        const nextTry = Math.min(999, Math.max(1, prev + 1));
        window.localStorage.setItem(storageKey, String(nextTry));
        setBossTries(nextTry);
      } catch {
        setBossTries(1);
      }
    } else {
      setBossTries(1);
    }

    const jumbledLesson: GamifiedLesson = {
      ...lesson,
      quizzes: shuffleMcqList(lesson.quizzes),
    };
    setActiveLesson(jumbledLesson);
    setPhase(jumbledLesson.explanationSlides.length > 0 ? 'slides' : 'quiz');
    setSlideIdx(0);
    setQuizIdx(0);
    setSelectedOption(null);
    setCheckedAnswer(false);
    setWrongAttemptIndices([]);
    setLastAttemptWrong(false);
    setHearts(5);
    setCombo(0);
    setCorrectTotal(0);
    setAwardedXp(null);
    setCoinBreakdown(null);
    setCompassEliminatedIndices([]);
    setCompassUsedInQuiz(false);
    setShowSummitCutscene(false);
    setShowShareModal(false);
    lessonFocusTracker.startTracking();
    setOllieMood('encouraging');
    setOllieMessage(
      lesson.explanationSlides[0]?.mascotTip ||
        `Welcome to ${lesson.title}! Read the explanation carefully before the quiz climb.`
    );
  }

  function closeLesson() {
    stopOllieSpeech();
    lessonFocusTracker.stopTracking();
    setShowSummitCutscene(false);
    setShowShareModal(false);
    setActiveLesson(null);
    setOllieMood('idle');
  }

  async function finishLesson() {
    if (!activeLesson) return;
    const focusSnap = lessonFocusTracker.getSnapshot();
    lessonFocusTracker.stopTracking();
    const isReplay = completedSet.has(activeLesson.id);
    const baseReward = computeFocusCoinReward({
      activity: 'climb-lesson',
      performanceRatio:
        activeLesson.quizzes.length > 0 ? correctTotal / activeLesson.quizzes.length : 1,
      elapsedSec: focusSnap.elapsedSec,
      stayedOnTab: focusSnap.stayedOnTab,
      itemCount: Math.max(
        1,
        activeLesson.quizzes.length + activeLesson.explanationSlides.length
      ),
      isReplay,
    });
    const reward = applyDoubleRationsToCoinReward(baseReward, doubleRations.isActive);
    setCoinBreakdown(reward);
    if (reward.coinsAwarded > 0) {
      playCoinSound();
    }

    setPhase('complete');
    setOllieMood('celebrating');
    const isPerfectBossSummit =
      activeLesson.type === 'boss' &&
      hearts === 5 &&
      activeLesson.quizzes.length > 0 &&
      correctTotal >= activeLesson.quizzes.length;
    if (activeLesson.type === 'boss' && typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(`summitpath_boss_tries_${userId || 'local'}_${course.id}`);
      } catch {
        // ignore storage errors
      }
    }
    if (isPerfectBossSummit) {
      setShowSummitCutscene(true);
    }
    setOllieMessage(
      activeLesson.type === 'boss'
        ? 'Summit conquered! You mastered the toughest synthesis challenges in this chapter.'
        : 'Step cleared! Your elevation just climbed higher toward the Chapter Summit.'
    );
    setSavingResult(true);
    try {
      const result = await onCompleteLesson(
        activeLesson.id,
        activeLesson.xpReward,
        reward.coinsAwarded
      );
      setAwardedXp(result.xpAwarded);
    } finally {
      setSavingResult(false);
    }
  }

  function handleCheckQuizAnswer() {
    if (!activeLesson || selectedOption === null || checkedAnswer) return;
    const currentQ = activeLesson.quizzes[quizIdx];
    const isCorrect = selectedOption === currentQ.correctIndex;

    if (isCorrect) {
      playCorrectSound(combo);
      setCheckedAnswer(true);
      setLastAttemptWrong(false);
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setCorrectTotal((c) => c + 1);
      setOllieMood(nextCombo >= 2 ? 'streak' : 'cheering');
      setOllieMessage(currentQ.mascotReactionCorrect);
    } else {
      playWrongSound();
      setLastAttemptWrong(true);
      setWrongAttemptIndices((prev) =>
        prev.includes(selectedOption) ? prev : [...prev, selectedOption]
      );
      setSelectedOption(null);
      setCombo(0);
      const nextHearts = Math.max(0, hearts - 1);
      setHearts(nextHearts);
      setOllieMood('encouraging');
      setOllieMessage(
        currentQ.mascotReactionWrong ||
          'Not quite! Read Ollie’s guidance, select another option, and try again.'
      );
      if (nextHearts === 0) {
        window.setTimeout(() => {
          setPhase('failed');
        }, 1200);
      }
    }
  }

  function handleNextQuizStep() {
    if (!activeLesson) return;
    if (quizIdx + 1 < activeLesson.quizzes.length) {
      setQuizIdx((i) => i + 1);
      setSelectedOption(null);
      setCheckedAnswer(false);
      setWrongAttemptIndices([]);
      setCompassEliminatedIndices([]);
      setLastAttemptWrong(false);
      setOllieMood('thinking');
      setOllieMessage('Take a breath and trace the core principle before choosing.');
    } else {
      finishLesson();
    }
  }

  async function handleActivateDoubleRationsInCamp() {
    if (!onActivateDoubleRations || doubleRationsBusy || doubleRations.charges <= 0) return;
    setDoubleRationsBusy(true);
    try {
      await onActivateDoubleRations();
    } finally {
      setDoubleRationsBusy(false);
    }
  }

  async function handleUseCompassClueInCamp() {
    if (
      !activeLesson ||
      !onConsumeCompassClue ||
      checkedAnswer ||
      compassBusy ||
      compassUsedInQuiz ||
      compassClueCount <= 0
    ) {
      return;
    }
    const currentQ = activeLesson.quizzes[quizIdx];
    if (!currentQ) return;
    const picked = pickCompassClueEliminationIndex(
      currentQ.options.length,
      currentQ.correctIndex,
      [...wrongAttemptIndices, ...compassEliminatedIndices]
    );
    if (picked === null) return;

    setCompassBusy(true);
    try {
      await onConsumeCompassClue();
      setCompassUsedInQuiz(true);
      setCompassEliminatedIndices((prev) => [...prev, picked]);
      if (selectedOption === picked) {
        setSelectedOption(null);
      }
      setOllieMessage('Compass Clue cleared one wrong path! Pick carefully from the remaining options.');
    } finally {
      setCompassBusy(false);
    }
  }

  if (!course.gamifiedCourse.enabled || lessonsAscending.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
        <Mountain className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <h2 className="font-display text-xl font-bold text-slate-900">
          Gamified Climb Not Enabled for This Chapter
        </h2>
        <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
          You opted to generate notes only for this document. Use the Notes &amp; Study Guide or Flashcards tabs to master it, or upload a new PDF with Gamified Course enabled.
        </p>
        <button
          type="button"
          onClick={onSwitchToNotes}
          className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors cursor-pointer"
        >
          Open Study Notes
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Mountain Banner & Progress Header */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="relative h-44 sm:h-52 bg-slate-900 overflow-hidden">
          {!bannerImgError ? (
            <img
              src={CLIMB_BANNER_IMG}
              alt="Terraced mountain learning path climbing upward"
              referrerPolicy="no-referrer"
              onError={() => setBannerImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/40 to-transparent p-6 flex flex-col justify-end">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-emerald-300 mb-1">
                  BOTTOM-TO-TOP MASTERY CLIMB · {course.subject.toUpperCase()}
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  {course.gamifiedCourse.courseTitle}
                </h1>
              </div>
              <div className="text-right text-white">
                <p className="font-mono text-2xl font-bold tabular-nums">{masteryPercent}%</p>
                <p className="text-xs text-slate-200 tabular-nums">
                  {completedSet.size} / {lessonsAscending.length} camps climbed
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white">
          <div className="flex-1 flex items-center gap-4">
            <div className="flex-1">
              <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                  style={{ width: `${masteryPercent}%` }}
                />
              </div>
            </div>
            {callOllieUnlocked ? (
              <button
                type="button"
                onClick={() => {
                  if (onOpenCallOllie) onOpenCallOllie(course);
                  else setCallModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400 hover:from-emerald-300 hover:to-sky-300 rounded-xl shadow-md transition-all cursor-pointer shrink-0"
                title="Talk with Ollie via Gemini Live Voice (Puck Voice) about this chapter"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Call Ollie</span>
              </button>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-500 bg-slate-100 border border-slate-200 rounded-xl shrink-0"
                title="Complete a lesson and reach the Chapter Summit to unlock Call Ollie for this chapter"
              >
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                <span>Summit Unlocks Call Ollie</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600 shrink-0 font-mono tabular-nums">
            <span>Earned: {course.earnedXp || 0} XP</span>
            <span>Direction: Bottom ↑ Summit</span>
          </div>
        </div>
      </div>

      {/* Main Split: Winding Bottom-to-Top Path + Interactive Coach Ollie */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Climbing Trail (Rendered Top = Summit down to Bottom = Base Camp) */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-100">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-700 font-semibold">
              {isNewUi ? (
                <XpGemIcon size={16} className="w-4 h-4 shrink-0" />
              ) : (
                <Trophy className="w-4 h-4" />
              )}
              <span>CHAPTER SUMMIT AT TOP</span>
            </div>
            <span className="text-xs text-slate-500">
              Start at Base Camp below and unlock upward
            </span>
          </div>

          <div className="relative flex flex-col items-center py-4">
            {lessonsTopToBottom.map((lesson, idxTop) => {
              const ascIndex = lessonsAscending.findIndex((l) => l.id === lesson.id);
              const isCompleted = completedSet.has(lesson.id);
              const isCurrent = !isCompleted && ascIndex === firstIncompleteIndex;
              const isUnlocked = isCompleted || ascIndex <= firstIncompleteIndex;
              const isSummit = ascIndex === lessonsAscending.length - 1;
              const isBaseCamp = ascIndex === 0;
              const offsetClass = getHorizontalOffsetClass(ascIndex);

              return (
                <React.Fragment key={lesson.id}>
                  <div
                    ref={isCurrent ? activeNodeRef : undefined}
                    className={`w-full max-w-md transition-transform ${offsetClass}`}
                  >
                    <button
                      type="button"
                      disabled={!isUnlocked}
                      data-tv-autofocus={isCurrent && !activeLesson ? 'true' : undefined}
                      onClick={() => openLesson(lesson)}
                      className={`w-full text-left p-4 sm:p-5 rounded-2xl border transition-all flex items-center justify-between gap-4 ${
                        isCompleted
                          ? 'border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 cursor-pointer'
                          : isCurrent
                          ? 'border-sky-500 bg-sky-50/70 ring-4 ring-sky-100 hover:bg-sky-50 cursor-pointer'
                          : isUnlocked
                          ? 'border-slate-200 bg-white hover:bg-slate-50 cursor-pointer'
                          : 'border-slate-200 bg-slate-50/70 opacity-70 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div
                          className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 font-mono text-sm font-bold ${
                            isCompleted
                              ? 'bg-emerald-600 text-white'
                              : isCurrent
                              ? 'bg-sky-600 text-white'
                              : isSummit
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : 'bg-slate-200 text-slate-500'
                          }`}
                        >
                          {isCompleted ? (
                            <CheckCircle2 className="w-6 h-6" />
                          ) : !isUnlocked ? (
                            <Lock className="w-5 h-5" />
                          ) : isSummit ? (
                            isNewUi ? (
                              <XpGemIcon size={24} className="w-6 h-6 shrink-0" />
                            ) : (
                              <Trophy className="w-6 h-6" />
                            )
                          ) : (
                            <Play className="w-5 h-5" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono mb-0.5">
                            <span
                              className={
                                isCompleted
                                  ? 'text-emerald-700 font-semibold'
                                  : isCurrent
                                  ? 'text-sky-700 font-semibold'
                                  : isSummit
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-slate-500'
                              }
                            >
                              {lesson.elevationLabel}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-500">
                              {isCompleted
                                ? 'Completed'
                                : isCurrent
                                ? 'Current Step'
                                : isUnlocked
                                ? 'Unlocked'
                                : 'Locked'}
                            </span>
                          </div>
                          <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                            {lesson.title}
                          </h3>
                          <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">
                            {lesson.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                          +{lesson.xpReward} XP
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                          {lesson.explanationSlides.length} topics · {lesson.quizzes.length} quizzes
                        </p>
                      </div>
                    </button>

                    {isBaseCamp && (
                      <p className="text-center text-xs font-mono font-semibold text-emerald-700 mt-3">
                        ▲ START HERE · BASE CAMP
                      </p>
                    )}
                  </div>

                  {/* Upward Trail Connector between nodes */}
                  {idxTop < lessonsTopToBottom.length - 1 && (
                    <div className="my-2 flex flex-col items-center">
                      <div
                        className={`w-0.5 h-4 ${
                          isUnlocked ? 'bg-emerald-400' : 'bg-slate-200'
                        }`}
                      />
                      <ArrowUp
                        className={`w-4 h-4 -my-1 ${
                          isUnlocked ? 'text-emerald-600' : 'text-slate-300'
                        }`}
                      />
                      <div
                        className={`w-0.5 h-4 ${
                          isUnlocked ? 'bg-emerald-400' : 'bg-slate-200'
                        }`}
                      />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Right Sticky Coach & Chapter Stats */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
          <MascotOllie
            mood={ollieMood}
            message={ollieMessage}
            suppressAutoSpeak={Boolean(activeLesson)}
            courseTitle={course.title}
            courseContext={`${course.summary.overview}\n\nKey Concepts:\n${course.keyConcepts
              .map((k) => `${k.title}: ${k.explanation}`)
              .join('\n')}`}
          />

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900">
              How the Ascent Works
            </h3>
            <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="font-mono font-semibold text-emerald-700">01.</span>
                <span>Begin at Base Camp at the bottom of the trail and read the concise explanation slides.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono font-semibold text-emerald-700">02.</span>
                <span>Pass the lesson quiz with at least 1 heart remaining to earn full XP and unlock the camp above.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono font-semibold text-emerald-700">03.</span>
                <span>Conquer the Chapter Summit Boss at the top to certify mastery of the full PDF.</span>
              </li>
            </ul>
          </div>
        </aside>
      </div>

      {/* Full-Screen Interactive Lesson & Quiz Player */}
      <AnimatePresence>
        {activeLesson && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={activeLesson.title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden"
          >
            {/* Full-Screen Player Top Bar */}
            <div className="bg-white border-b border-slate-200 shrink-0">
              <div className="tv-full-stage max-w-4xl mx-auto px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-mono text-emerald-700 font-semibold">
                    {activeLesson.elevationLabel}
                  </p>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate">
                    {activeLesson.title}
                  </h2>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {christmasSeasonActive && (phase === 'slides' || phase === 'quiz') && (
                    <span
                      className={`tv-hide hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border tabular-nums ${
                        isCampAfkPaused
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                      title="Active study timer counts toward Festive Antlers Holiday Quests (Camps, Flashcards, Quizzes & Mountain Climb — pauses automatically when idle or AFK)"
                    >
                      <Timer className="w-3 h-3 shrink-0" />
                      <span>
                        {isCampAfkPaused ? 'Paused (AFK)' : formattedCampStudyTime}
                      </span>
                    </span>
                  )}
                  {(phase === 'slides' || phase === 'quiz') && (
                    <span
                      className={`tv-hide hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                        lessonFocusTracker.stayedOnTab
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>
                        {lessonFocusTracker.stayedOnTab ? 'Focus Active' : 'Tab Switched'}
                      </span>
                    </span>
                  )}
                  {phase === 'quiz' && (
                    <div className="flex items-center gap-1.5" aria-label={`${hearts} hearts remaining`}>
                      {[1, 2, 3, 4, 5].map((h) => (
                        <Heart
                          key={h}
                          className={`w-4 h-4 ${
                            h <= hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    data-tv-back="true"
                    onClick={closeLesson}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                    aria-label="Exit lesson"
                  >
                    <X className="w-4 h-4" />
                    <span className="hidden sm:inline text-xs font-semibold">Exit</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Full-Screen Player Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8">
              <div className="tv-full-stage max-w-4xl mx-auto w-full bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 shadow-xs space-y-6">
                <MascotOllie
                  compact
                  mood={ollieMood}
                  message={ollieMessage}
                  courseTitle={course.title}
                  courseContext={[
                    course.summary.overview,
                    ...(course.keyConcepts || [])
                      .slice(0, 8)
                      .map((k) => `${k.title}: ${k.explanation}`),
                  ]
                    .filter(Boolean)
                    .join('\n')}
                />

                {phase === 'slides' && activeLesson.explanationSlides[slideIdx] && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400">
                      <span>
                        TOPIC {slideIdx + 1} OF {activeLesson.explanationSlides.length}
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <BookOpen className="w-3.5 h-3.5" />
                        {activeLesson.quizzes.length} Quiz Questions After Topics
                      </span>
                    </div>

                    {/* Topic Stepper Bar */}
                    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${activeLesson.explanationSlides.length}, minmax(0, 1fr))` }}>
                      {activeLesson.explanationSlides.map((s, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setSlideIdx(idx);
                            setOllieMood('idle');
                            setOllieMessage(s.mascotTip || '');
                          }}
                          title={s.heading}
                          className={`h-2 rounded-full transition-colors cursor-pointer ${
                            idx === slideIdx
                              ? 'bg-emerald-600'
                              : idx < slideIdx
                              ? 'bg-emerald-300'
                              : 'bg-slate-200 hover:bg-slate-300'
                          }`}
                        />
                      ))}
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <h3 className="font-display text-xl tv-climb-heading font-bold text-slate-900">
                          {activeLesson.explanationSlides[slideIdx].heading}
                        </h3>
                        <div className="flex items-center gap-2 shrink-0">
                          {renderAiActionButton({
                            courseId: course.id,
                            courseTitle: course.title,
                            subject: course.subject,
                            sectionType: 'climb_slide',
                            lessonId: activeLesson.id,
                            itemIndex: slideIdx,
                            itemLabel: `${activeLesson.title} · Topic ${slideIdx + 1}`,
                            contentSnapshot: `${activeLesson.explanationSlides[slideIdx].heading}\n${activeLesson.explanationSlides[slideIdx].body}\nTakeaway: ${activeLesson.explanationSlides[slideIdx].keyTakeaway}`.slice(0, 1400),
                          })}
                          {(() => {
                            const slideTag = `slide_${activeLesson.id}_${slideIdx}`;
                            const isReadingSlide =
                              speechState.activeTag === slideTag && speechState.status !== 'idle';
                            const currentSlide = activeLesson.explanationSlides[slideIdx];
                            const slideSpeech = `${currentSlide.heading}. ${currentSlide.body}. Key takeaway: ${currentSlide.keyTakeaway}`;
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isReadingSlide) {
                                    stopOllieSpeech();
                                  } else {
                                    void playOllieSpeech({
                                      text: slideSpeech,
                                      mood: 'idle',
                                      tag: slideTag,
                                    });
                                  }
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  isReadingSlide
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {isReadingSlide ? (
                                  <Square className="w-3 h-3 fill-current" />
                                ) : (
                                  <Volume2 className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {speechState.activeTag === slideTag && speechState.status === 'loading'
                                    ? 'Preparing Voice...'
                                    : isReadingSlide
                                    ? 'Stop Reading'
                                    : 'Read Topic Aloud'}
                                </span>
                              </button>
                            );
                          })()}
                        </div>
                      </div>
                      {speechState.activeTag === `slide_${activeLesson.id}_${slideIdx}` &&
                        (speechState.notice || speechState.error) && (
                          <p
                            className={`text-xs ${
                              speechState.error ? 'text-amber-700' : 'text-sky-700'
                            }`}
                          >
                            {speechState.error || speechState.notice}
                          </p>
                        )}
                      <p className="text-[15px] tv-climb-explanation text-slate-700 leading-relaxed whitespace-pre-line">
                        {activeLesson.explanationSlides[slideIdx].body}
                      </p>
                      <div className="pt-4 border-t border-slate-200">
                        <p className="text-xs font-semibold text-emerald-800 mb-1">
                          Key Takeaway
                        </p>
                        <p className="text-sm tv-climb-takeaway font-medium text-slate-900">
                          {activeLesson.explanationSlides[slideIdx].keyTakeaway}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        disabled={slideIdx === 0}
                        onClick={() => {
                          const prev = slideIdx - 1;
                          setSlideIdx(prev);
                          setOllieMessage(activeLesson.explanationSlides[prev]?.mascotTip || '');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        Previous
                      </button>

                      {slideIdx + 1 < activeLesson.explanationSlides.length ? (
                        <button
                          type="button"
                          data-tv-autofocus="true"
                          onClick={() => {
                            const next = slideIdx + 1;
                            setSlideIdx(next);
                            setOllieMood('idle');
                            setOllieMessage(activeLesson.explanationSlides[next]?.mascotTip || '');
                          }}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 cursor-pointer"
                        >
                          Next Slide
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-tv-autofocus="true"
                          onClick={() => {
                            setPhase('quiz');
                            setOllieMood('thinking');
                            setOllieMessage('Time to lock it in! Answer these checks to climb higher.');
                          }}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 cursor-pointer"
                        >
                          Start Quiz Climb ({activeLesson.quizzes.length} Questions)
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {phase === 'quiz' && activeLesson.quizzes[quizIdx] && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between text-xs font-mono text-slate-500">
                      <span>
                        CHECK {quizIdx + 1} OF {activeLesson.quizzes.length}
                      </span>
                      <div className="flex items-center gap-2">
                        {(() => {
                          const currentQuiz = activeLesson.quizzes[quizIdx];
                          const canonicalLesson = (course.gamifiedCourse.lessons || []).find(
                            (l) => l.id === activeLesson.id
                          );
                          const canonicalQ =
                            canonicalLesson?.quizzes.find((q) => q.id === currentQuiz.id) ||
                            currentQuiz;
                          const canonicalQIdx =
                            canonicalLesson?.quizzes.findIndex((q) => q.id === currentQuiz.id) ??
                            quizIdx;
                          return renderAiActionButton({
                            courseId: course.id,
                            courseTitle: course.title,
                            subject: course.subject,
                            sectionType: 'climb_question',
                            lessonId: activeLesson.id,
                            itemId: canonicalQ.id,
                            itemIndex: canonicalQIdx >= 0 ? canonicalQIdx : quizIdx,
                            itemLabel: `${activeLesson.title} · Check ${
                              (canonicalQIdx >= 0 ? canonicalQIdx : quizIdx) + 1
                            }`,
                            contentSnapshot: `${canonicalQ.prompt}\nOptions: ${canonicalQ.options.join(' | ')}\nAnswer: ${canonicalQ.options[canonicalQ.correctIndex] || ''}`.slice(0, 1400),
                          });
                        })()}
                        <button
                          type="button"
                          onClick={() => {
                            const next = !quizSoundMuted;
                            setQuizSoundMutedState(next);
                            setQuizSoundMuted(next);
                          }}
                          title={quizSoundMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          {quizSoundMuted ? (
                            <VolumeX className="w-3.5 h-3.5" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {combo >= 2 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                            {isNewUi ? (
                              <StreakFlameIcon size={15} animated className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Flame className="w-3.5 h-3.5" />
                            )}
                            {combo}x Combo
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-sky-600 transition-all duration-300"
                        style={{
                          width: `${Math.round(((quizIdx + (checkedAnswer ? 1 : 0)) / activeLesson.quizzes.length) * 100)}%`,
                        }}
                      />
                    </div>

                    {(doubleRations.isActive ||
                      doubleRations.charges > 0 ||
                      compassClueCount > 0 ||
                      compassUsedInQuiz) && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {doubleRations.isActive ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                              <Timer className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>2x Coins · {doubleRations.remainingLabel}</span>
                            </span>
                          ) : doubleRations.charges > 0 && onActivateDoubleRations ? (
                            <button
                              type="button"
                              disabled={doubleRationsBusy}
                              onClick={() => void handleActivateDoubleRationsInCamp()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[11px] font-semibold text-amber-900 cursor-pointer disabled:opacity-50"
                            >
                              <Timer className="w-3.5 h-3.5 text-amber-600 shrink-0" />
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
                              checkedAnswer ||
                              compassBusy ||
                              compassUsedInQuiz ||
                              compassClueCount <= 0 ||
                              activeLesson.quizzes[quizIdx].options.length -
                                new Set([...wrongAttemptIndices, ...compassEliminatedIndices]).size <
                                3
                            }
                            onClick={() => void handleUseCompassClueInCamp()}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[11px] font-semibold text-sky-900 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <Compass className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            <span>
                              {compassUsedInQuiz
                                ? 'Compass Used (1/1)'
                                : compassBusy
                                ? 'Applying...'
                                : `Compass Clue (${compassClueCount})`}
                            </span>
                          </button>
                        )}
                      </div>
                    )}

                    <h3 className="font-display text-xl font-bold text-slate-900 leading-snug">
                      {activeLesson.quizzes[quizIdx].prompt}
                    </h3>

                    <div className="space-y-2.5">
                      {activeLesson.quizzes[quizIdx].options.map((opt, optIdx) => {
                        const isSelected = selectedOption === optIdx;
                        const isCorrect = activeLesson.quizzes[quizIdx].correctIndex === optIdx;
                        const isWrongAttempt = wrongAttemptIndices.includes(optIdx);
                        const isCompassEliminated = compassEliminatedIndices.includes(optIdx);

                        let style =
                          'border-slate-200 bg-white text-slate-800 hover:bg-slate-50';
                        if (checkedAnswer) {
                          if (isCorrect) {
                            style =
                              'border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold ring-2 ring-emerald-500/20';
                          } else {
                            style = 'border-slate-200 bg-slate-50 text-slate-400 opacity-60';
                          }
                        } else if (isWrongAttempt) {
                          style =
                            'border-rose-300 bg-rose-50/70 text-rose-800 opacity-75 cursor-not-allowed';
                        } else if (isCompassEliminated) {
                          style =
                            'border-sky-200 bg-sky-50/50 text-slate-400 opacity-70 cursor-not-allowed';
                        } else if (isSelected) {
                          style =
                            'border-sky-600 bg-sky-50 text-sky-950 font-semibold ring-2 ring-sky-500/20';
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            data-tv-autofocus={!checkedAnswer && optIdx === 0 ? 'true' : undefined}
                            disabled={
                              checkedAnswer || isWrongAttempt || isCompassEliminated || hearts <= 0
                            }
                            onClick={() => {
                              setSelectedOption(optIdx);
                              setLastAttemptWrong(false);
                            }}
                            className={`w-full flex items-center justify-between gap-3 p-4 rounded-xl border text-left text-sm transition-all cursor-pointer disabled:cursor-not-allowed ${style}`}
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                                  isWrongAttempt
                                    ? 'bg-rose-100 text-rose-700'
                                    : isCompassEliminated
                                    ? 'bg-sky-100 text-sky-600'
                                    : checkedAnswer && isCorrect
                                    ? 'bg-emerald-200 text-emerald-900'
                                    : isSelected
                                    ? 'bg-sky-200 text-sky-900'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {String.fromCharCode(65 + optIdx)}
                              </span>
                              <span
                                className={
                                  isWrongAttempt
                                    ? 'line-through text-rose-800'
                                    : isCompassEliminated
                                    ? 'line-through text-slate-400'
                                    : ''
                                }
                              >
                                {opt}
                              </span>
                            </div>
                            {checkedAnswer && isCorrect && (
                              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                            )}
                            {isWrongAttempt && (
                              <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                            )}
                            {!isWrongAttempt && isCompassEliminated && (
                              <Compass className="w-4 h-4 text-sky-500 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {lastAttemptWrong && !checkedAnswer && (
                      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold text-amber-950">Incorrect Answer</p>
                          <p className="text-amber-800 mt-0.5">
                            That option is not correct. Re-attempt by selecting another answer above!
                          </p>
                        </div>
                      </div>
                    )}

                    {checkedAnswer && (
                      <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-sm text-slate-700 leading-relaxed">
                        <div className="flex items-center gap-1.5 text-emerald-900 font-semibold mb-1">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Correct! Explanation</span>
                        </div>
                        <p className="text-slate-700 tv-climb-explanation">{activeLesson.quizzes[quizIdx].explanation}</p>
                      </div>
                    )}

                    <div className="flex justify-end pt-2">
                      {!checkedAnswer ? (
                        <button
                          type="button"
                          disabled={
                            selectedOption === null ||
                            wrongAttemptIndices.includes(selectedOption) ||
                            hearts <= 0
                          }
                          onClick={handleCheckQuizAnswer}
                          className="px-6 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:opacity-40 transition-colors cursor-pointer"
                        >
                          {wrongAttemptIndices.length > 0 ? 'Check Re-attempt' : 'Check Answer'}
                        </button>
                      ) : hearts > 0 ? (
                        <button
                          type="button"
                          data-tv-autofocus="true"
                          onClick={handleNextQuizStep}
                          className="inline-flex items-center gap-1.5 px-6 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          {quizIdx + 1 < activeLesson.quizzes.length ? 'Next Question' : 'Complete Camp'}
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                )}

                {phase === 'failed' && (
                  <div className="py-6 text-center space-y-4">
                    <Heart className="w-12 h-12 text-rose-400 mx-auto" />
                    <h3 className="font-display text-2xl font-bold text-slate-900">
                      Out of Hearts on This Attempt
                    </h3>
                    <p className="text-sm text-slate-600 max-w-md mx-auto">
                      Take a quick look back at the explanation slides and climb this camp again—you&apos;ve got this!
                    </p>
                    <div className="flex items-center justify-center gap-3 pt-2">
                      <button
                        type="button"
                        data-tv-autofocus="true"
                        onClick={() => openLesson(activeLesson)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Retry Camp
                      </button>
                    </div>
                  </div>
                )}

                {phase === 'complete' && (
                  <div className="py-6 text-center space-y-4">
                    <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                      <Award className="w-9 h-9" />
                    </div>
                    <h3 className="font-display text-2xl font-bold text-slate-900">
                      {activeLesson.type === 'boss' ? 'Chapter Summit Conquered!' : 'Camp Cleared!'}
                    </h3>
                    <p className="text-sm text-slate-600 max-w-md mx-auto">
                      You scored {correctTotal} of {activeLesson.quizzes.length} checks correctly and gained elevation toward mastering {course.title}.
                    </p>
                    <div className="inline-flex flex-wrap items-center justify-center gap-4 sm:gap-6 px-6 py-3 rounded-xl bg-slate-50 border border-slate-200 font-mono text-sm">
                      <span className="font-bold text-emerald-700">
                        {savingResult ? 'Saving XP...' : `+${awardedXp ?? activeLesson.xpReward} XP`}
                      </span>
                      {coinBreakdown && (
                        <>
                          <span className="text-slate-300">|</span>
                          <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                            {isNewUi ? (
                              <TrailCoinIcon size={16} animated className="w-4 h-4 shrink-0" />
                            ) : (
                              <Coins className="w-4 h-4 text-amber-500" />
                            )}
                            +{coinBreakdown.coinsAwarded} {CURRENCY_SHORT}
                          </span>
                        </>
                      )}
                      <span className="text-slate-300">|</span>
                      <span className="text-slate-700">{hearts} Hearts Left</span>
                    </div>
                    {coinBreakdown && (
                      <p className="text-xs text-amber-800 inline-flex items-center gap-1.5 font-medium">
                        <Award className="w-3.5 h-3.5 text-amber-500" />
                        <span>{coinBreakdown.reasonLabel}</span>
                      </p>
                    )}
                    <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                      {activeLesson.type === 'boss' && userId && (
                        <button
                          type="button"
                          onClick={() => setShowShareModal(true)}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md cursor-pointer"
                        >
                          <Share2 className="w-4 h-4" />
                          <span>Share This Achievement</span>
                        </button>
                      )}
                      {activeLesson.type === 'boss' && hearts === 5 && (
                        <button
                          type="button"
                          onClick={() => setShowSummitCutscene(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-amber-950 bg-amber-300 hover:bg-amber-200 rounded-xl cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>Replay Cutscene</span>
                        </button>
                      )}
                      {activeLesson.type === 'boss' && (
                        <button
                          type="button"
                          onClick={() => {
                            closeLesson();
                            if (onOpenCallOllie) onOpenCallOllie(course);
                            else setCallModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-bold text-slate-950 bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400 hover:from-emerald-300 hover:to-sky-300 rounded-xl shadow-md cursor-pointer"
                        >
                          <PhoneCall className="w-4 h-4" />
                          <span>Call Ollie About This Chapter</span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-tv-autofocus="true"
                        onClick={closeLesson}
                        className="px-6 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 cursor-pointer"
                      >
                        Return to Climb Path
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {activeLesson && (
        <SummitCutscene
          isOpen={showSummitCutscene}
          courseTitle={course.title}
          totalQuestions={activeLesson.quizzes.length}
          earnedMarks={correctTotal}
          maxTotalMarks={activeLesson.quizzes.length}
          subtitle={`You conquered the Chapter Summit boss "${activeLesson.title}" with all 5 hearts intact!`}
          onShareAchievement={
            userId
              ? () => {
                  setShowSummitCutscene(false);
                  setShowShareModal(true);
                }
              : undefined
          }
          onComplete={() => setShowSummitCutscene(false)}
        />
      )}

      {activeLesson && userId && (
        <ShareAchievementModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          uid={userId}
          defaultPersonName={defaultPersonName}
          courseId={course.id}
          defaultTopic={course.title}
          defaultTries={bossTries}
          scorePercent={
            activeLesson.quizzes.length > 0
              ? Math.round((correctTotal / activeLesson.quizzes.length) * 100)
              : 100
          }
          isPerfect={hearts === 5 && correctTotal >= activeLesson.quizzes.length}
        />
      )}

      <OllieCallModal
        isOpen={callModalOpen}
        onClose={() => setCallModalOpen(false)}
        course={course}
      />
    </div>
  );
};
