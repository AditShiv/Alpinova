import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { animate, motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  CloudRain,
  Coins,
  Cpu,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Flame,
  GraduationCap,
  Lightbulb,
  Loader2,
  Lock,
  Moon,
  Mountain,
  Play,
  Plus,
  RotateCcw,
  Send,
  Share2,
  SkipForward,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Timer,
  Trash2,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  AMBIENCE_LAYER_META,
  AMBIENCE_PRESETS,
  AmbienceLayerKey,
  DEFAULT_AMBIENCE_SETTINGS,
  isMountainAmbienceEnabled,
  loadMountainAmbienceSettings,
  MountainAmbienceSettings,
  saveMountainAmbienceSettings,
  setMountainAmbienceEnabled,
  startMountainAmbience,
  stopMountainAmbience,
  updateMountainAmbienceAltitude,
  updateMountainAmbienceTimeOfDay,
} from '../lib/mountainAmbience';
import {
  computeMountainSkyVisuals,
  DAY_NIGHT_CYCLE_SECONDS,
  getNextTimePhaseTarget,
  INITIAL_DAYTIME_PROGRESS,
  MountainSkyVisuals,
  MountainTimePhase,
} from '../lib/mountainSkyCycle';
import {
  CoinRewardBreakdown,
  computeFocusCoinReward,
  CURRENCY_NAME,
  CURRENCY_SHORT,
  HINT_COST_COINS,
  STARTER_TRAIL_COINS,
  useTabFocusTracker,
} from '../lib/focusCoins';
import { formatUserError } from '../lib/errorMessages';
import { useTvMode } from '../lib/tvMode';
import { useUiTheme } from '../lib/uiTheme';
import { TrailCoinIcon, XpGemIcon } from './SoftCurrencyIcons';
import {
  DEFAULT_SFX_SETTINGS,
  isQuizSoundMuted,
  loadQuizSfxSettings,
  MOUNTAIN_CLIMB_SFX_META,
  playCoinSound,
  playCorrectSound,
  playDisasterSound,
  playFlashlightClickSound,
  playFlashlightPowerDownSequence,
  playHintSound,
  playWrongSound,
  previewQuizSfx,
  QuizSfxKey,
  QuizSfxSettings,
  saveQuizSfxSettings,
  setQuizSoundMuted,
} from '../lib/quizAudio';
import {
  getLocalMiniLlmState,
  LocalMiniLlmState,
  subscribeLocalMiniLlmState,
  warmCachedLocalMiniLlm,
} from '../lib/localMiniLlm';
import {
  ensureNeuralModelReady,
  NeuralEngineState,
  subscribeNeuralEngineState,
} from '../lib/localNeuralEmbedder';
import { DayTimeStartCutscene } from './DayTimeStartCutscene';
import { LocalAiModelModal } from './LocalAiModelModal';
import { NightLostCutscene } from './NightLostCutscene';
import { ShareAchievementModal } from './ShareAchievementModal';
import { formatOrdinalAttempt, SummitCutscene } from './SummitCutscene';
import {
  clearCustomChapterQuestions,
  ClimbDisasterEvent,
  ClimbDisasterType,
  generateClimbQuestionHint,
  GeneratedClimbQuestion,
  generateNextClimbQuestionAsync,
  gradeWithChapterModelAsync,
  inferAnswerAndDifficultyWithChapterModelAsync,
  loadCustomChapterQuestions,
  parseUploadedClimbQuestionsAsync,
  pickRandomClimbDisaster,
  refreshAiAnsweredCustomQuestions,
  refreshAiAnsweredCustomQuestionsAsync,
  retrainChapterModel,
  saveCustomChapterQuestions,
  trainChapterModel,
  TrainedChapterModel,
} from '../services/chapterModelService';
import { AiContentTarget, StudyCourse, UserProfile } from '../types/study';
import {
  applyDoubleRationsToCoinReward,
  useDoubleRationsStatus,
} from '../lib/studyPerks';
import { useChristmasSeasonActive } from '../lib/christmas2026';
import { useChristmasActiveStudyTimer } from '../lib/useChristmasStudyTimer';

interface MountainClimbQuizProps {
  course: StudyCourse;
  profile?: UserProfile;
  isAdmin?: boolean;
  isChapterCompleted?: boolean;
  canUploadQuestions?: boolean;
  userId?: string;
  defaultPersonName?: string;
  studentBoard?: string;
  studentClass?: string;
  studentCountry?: string;
  studentSchool?: string;
  onOpenAcademicProfile?: () => void;
  onReportAiContent?: (target: AiContentTarget) => void;
  coinsBalance?: number;
  onAdjustCoins?: (delta: number) => Promise<number>;
  onActivateDoubleRations?: () => Promise<void>;
  onRecordActiveStudySeconds?: (deltaSeconds: number) => Promise<void>;
  onSaveQuizScore: (scorePercent: number, coinsDelta?: number) => Promise<number>;
  onExitFullscreen: () => void;
}

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type TargetDifficultyMode = 'mixed' | QuestionDifficulty;

export interface ClimbQuestion {
  uid: string;
  prompt: string;
  expectedAnswer: string;
  explanation: string;
  sourceLabel: string;
  campOrder: number;
  difficulty: QuestionDifficulty;
  keyPoints?: string[];
  acceptedParaphrases?: string[];
  disaster?: ClimbDisasterEvent;
}

interface ClimbHistoryItem {
  stepNumber: number;
  question: GeneratedClimbQuestion;
  userAnswer: string;
  marks: number;
  feedback: string;
  lostMarksReason?: string;
}

type StagePhase =
  | 'MENU'
  | 'PREPARING'
  | 'DAYTIME_INTRO'
  | 'GENERATING_NEXT'
  | 'ZOOMING_IN'
  | 'QUESTION'
  | 'RESULT_PAUSE'
  | 'ZOOMING_OUT'
  | 'CLIMBING'
  | 'SUMMIT'
  | 'NIGHT_BLACKOUT'
  | 'NIGHT_GAME_OVER';

type ClimbGameMode = 'standard' | 'daytime';

function getPreviousQuestionsStorageKey(userId: string, courseId: string): string {
  return `summitpath_prev_climb_qs_${userId || 'local'}_${courseId}`;
}

function loadSavedPreviousQuestions(userId: string, courseId: string): ClimbHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getPreviousQuestionsStorageKey(userId, courseId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ClimbHistoryItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        Boolean(item.question) &&
        typeof item.question.prompt === 'string' &&
        typeof item.question.expectedAnswer === 'string'
    );
  } catch {
    return [];
  }
}

function persistSavedPreviousQuestions(
  userId: string,
  courseId: string,
  items: ClimbHistoryItem[]
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getPreviousQuestionsStorageKey(userId, courseId),
      JSON.stringify(items.slice(0, 60))
    );
  } catch {
    // ignore storage quota errors
  }
}

interface CameraViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TrailPoint {
  x: number;
  y: number;
  facingRight: boolean;
}

const WORLD_W = 1200;
const WORLD_H = 720;
const FULL_VIEWBOX: CameraViewBox = { x: 0, y: 0, w: WORLD_W, h: WORLD_H };
const SUMMIT_ALTITUDE_M = 4800;
const MAX_MARKS_PER_QUESTION = 10;
const MIN_CLIMB_QUESTIONS = 3;
const MAX_CLIMB_QUESTIONS = 20;
const QUESTION_COUNT_PRESETS = [3, 5, 8, 10, 12, 15];
const DAYTIME_CLIMB_SECONDS = 180; // 3 minutes of alpine daylight

// Switchback trail from Base Camp (bottom) up to Summit Peak (top center)
const TRAIL_WAYPOINTS: Array<{ x: number; y: number }> = [
  { x: 295, y: 635 }, // 0.00 - Base Camp
  { x: 825, y: 548 }, // 0.16 - Timberline Switchback
  { x: 350, y: 455 }, // 0.33 - Granite Traverse
  { x: 790, y: 365 }, // 0.50 - Mid-Mountain Saddle
  { x: 425, y: 278 }, // 0.67 - Snowline Shelf
  { x: 710, y: 186 }, // 0.84 - High Glacier Ridge
  { x: 600, y: 102 }, // 1.00 - Summit Peak
];

function getTrailPoint(progress: number): TrailPoint {
  const clamped = Math.max(0, Math.min(1, progress));
  const segCount = TRAIL_WAYPOINTS.length - 1;
  const scaled = clamped * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;

  const p0 = TRAIL_WAYPOINTS[idx];
  const p1 = TRAIL_WAYPOINTS[idx + 1];

  return {
    x: p0.x + (p1.x - p0.x) * localT,
    y: p0.y + (p1.y - p0.y) * localT,
    facingRight: p1.x >= p0.x,
  };
}

function getZoomedInViewBox(cx: number, cy: number): CameraViewBox {
  const w = 440;
  const h = 264;
  // Position climber in the upper ~34% of the viewport so the bottom question panel never obscures them
  const vx = Math.max(0, Math.min(WORLD_W - w, cx - w * 0.5));
  const vy = Math.max(-35, Math.min(WORLD_H - h, cy - h * 0.34));
  return { x: vx, y: vy, w, h };
}

function formatViewBox(vb: CameraViewBox): string {
  return `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`;
}

function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function computeAutoQuestionTimeSeconds(
  q?: ClimbQuestion | null,
  difficultyOverride: TargetDifficultyMode = 'mixed'
): number {
  if (!q) return 35;

  const answerText = (q.expectedAnswer || '').trim();
  const promptText = (q.prompt || '').trim();

  const answerWords = answerText ? answerText.split(/\s+/).filter(Boolean) : [];
  const promptWords = promptText ? promptText.split(/\s+/).filter(Boolean) : [];

  const answerWordCount = answerWords.length;
  const answerCharLen = answerText.length;
  const longTechnicalWords = answerWords.filter((w) => w.replace(/[^a-zA-Z0-9]/g, '').length >= 8).length;
  const hasFormulaOrNumbers = /[0-9=+\-*/^%()]/.test(answerText);

  const effectiveDiff: QuestionDifficulty =
    difficultyOverride === 'mixed' ? q.difficulty : difficultyOverride;

  const readingSec = Math.min(10, Math.ceil(promptWords.length * 0.35));
  const typingAndRecallSec =
    answerWordCount <= 3
      ? 10 + answerWordCount * 2
      : answerWordCount * 1.85 + Math.ceil(answerCharLen / 18);
  const technicalBufferSec =
    longTechnicalWords * 1.4 +
    (hasFormulaOrNumbers ? 5 : 0) +
    (effectiveDiff === 'hard' ? 8 : effectiveDiff === 'medium' ? 4 : 0);

  const totalSec = Math.round(12 + readingSec + typingAndRecallSec + technicalBufferSec);
  return Math.max(20, Math.min(90, totalSec));
}

interface TvMcqChoice {
  label: string;
  submitValue: string;
}

function truncateTvChoiceText(text: string, maxLen = 140): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 45 ? sliced.slice(0, lastSpace) : sliced).trim()}...`;
}

function normalizeTvChoiceKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 60);
}

function hashSeedString(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildTvMcqChoicesForQuestion(
  question: GeneratedClimbQuestion,
  course: StudyCourse
): TvMcqChoice[] {
  const correctFull = (question.expectedAnswer || question.keyPoints?.[0] || '').trim();
  if (!correctFull) return [];

  const correctNorm = normalizeTvChoiceKey(correctFull);
  const seenNorms = new Set<string>([correctNorm]);
  const pool: string[] = [];

  const tryAddCandidate = (raw?: string) => {
    const clean = (raw || '').replace(/\s+/g, ' ').trim();
    if (clean.length < 4) return;
    const norm = normalizeTvChoiceKey(clean);
    if (!norm || norm.length < 3 || seenNorms.has(norm)) return;
    if (norm.includes(correctNorm.slice(0, 28)) && correctNorm.length >= 16) return;
    if (correctNorm.includes(norm.slice(0, 28)) && norm.length >= 16) return;
    seenNorms.add(norm);
    pool.push(clean);
  };

  for (const pq of course.practiceQuiz || []) {
    if (pq.options && pq.options[pq.correctIndex]) {
      tryAddCandidate(pq.options[pq.correctIndex]);
    }
    for (const opt of pq.options || []) {
      tryAddCandidate(opt);
    }
  }
  for (const fc of course.flashcardDrafts || []) {
    tryAddCandidate(fc.back);
  }
  for (const kc of course.keyConcepts || []) {
    tryAddCandidate(kc.explanation);
  }
  for (const lesson of course.gamifiedCourse?.lessons || []) {
    for (const q of lesson.quizzes || []) {
      if (q.options && q.options[q.correctIndex]) {
        tryAddCandidate(q.options[q.correctIndex]);
      }
    }
    for (const slide of lesson.explanationSlides || []) {
      tryAddCandidate(slide.keyTakeaway);
    }
  }

  const fallbacks = [
    'None of the chapter principles apply in this situation.',
    'The process stops completely without changing energy or state.',
    'It only occurs under opposite conditions with no lasting effect.',
  ];
  for (const fb of fallbacks) {
    if (pool.length >= 6) break;
    tryAddCandidate(fb);
  }

  const seed = hashSeedString(`${question.uid}_${question.prompt}`);
  const pickedDistractors: string[] = [];
  if (pool.length > 0) {
    const offset = seed % pool.length;
    for (let i = 0; i < pool.length && pickedDistractors.length < 3; i++) {
      pickedDistractors.push(pool[(offset + i) % pool.length]);
    }
  }

  const combined: TvMcqChoice[] = [
    {
      label: truncateTvChoiceText(correctFull),
      submitValue: correctFull,
    },
    ...pickedDistractors.map((d) => ({
      label: truncateTvChoiceText(d),
      submitValue: d,
    })),
  ];

  // Deterministic Fisher-Yates shuffle
  let rng = seed || 1337;
  for (let i = combined.length - 1; i > 0; i--) {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    const j = rng % (i + 1);
    const tmp = combined[i];
    combined[i] = combined[j];
    combined[j] = tmp;
  }

  return combined;
}

export const MountainClimbQuiz: React.FC<MountainClimbQuizProps> = ({
  course,
  profile,
  isAdmin = false,
  isChapterCompleted,
  canUploadQuestions = false,
  userId = '',
  defaultPersonName = 'Climber',
  studentBoard = 'CBSE',
  studentClass = 'Class 10',
  studentCountry = 'India',
  studentSchool = '',
  onOpenAcademicProfile,
  onReportAiContent,
  coinsBalance,
  onAdjustCoins,
  onActivateDoubleRations,
  onRecordActiveStudySeconds,
  onSaveQuizScore,
  onExitFullscreen,
}) => {
  const uiTheme = useUiTheme();
  const tvMode = useTvMode();
  const isNewUi = uiTheme === 'new';
  const [tvWrongChoiceIndices, setTvWrongChoiceIndices] = useState<number[]>([]);
  const [tvShowManualInput, setTvShowManualInput] = useState(false);
  const doubleRations = useDoubleRationsStatus(profile);
  const [doubleRationsBusy, setDoubleRationsBusy] = useState(false);
  const lessonsList = course.gamifiedCourse?.lessons || [];
  const totalLessonsCount = lessonsList.length;
  const completedLessonsCount = (course.completedLessonIds || []).filter((id) =>
    lessonsList.some((l) => l.id === id)
  ).length;
  const effectiveChapterCompleted =
    typeof isChapterCompleted === 'boolean'
      ? isChapterCompleted
      : (totalLessonsCount > 0 && completedLessonsCount >= totalLessonsCount) ||
        (course.practiceQuizBestScore ?? 0) >= 100;

  // Dedicated per-chapter local AI model + offline browser neural semantic embedder
  const [chapterModel, setChapterModel] = useState<TrainedChapterModel>(() =>
    trainChapterModel(course)
  );
  const [neuralState, setNeuralState] = useState<NeuralEngineState>({
    status: 'idle',
    progress: 0,
  });
  const [llmState, setLlmState] = useState<LocalMiniLlmState>(() => getLocalMiniLlmState());
  const [showModelModal, setShowModelModal] = useState(false);
  const [isProcessingCustomQs, setIsProcessingCustomQs] = useState(false);

  useEffect(() => {
    setChapterModel(trainChapterModel(course));
  }, [course]);

  useEffect(() => {
    const unsubNeural = subscribeNeuralEngineState(setNeuralState);
    const unsubLlm = subscribeLocalMiniLlmState(setLlmState);
    void ensureNeuralModelReady();
    void warmCachedLocalMiniLlm();
    return () => {
      unsubNeural();
      unsubLlm();
    };
  }, []);

  // Optional Admin Custom Questions Uploader (Student runs pure Sequential In-App AI)
  const [questionSource, setQuestionSource] = useState<'ai-sequential' | 'custom'>('ai-sequential');
  const [customQuestions, setCustomQuestions] = useState<GeneratedClimbQuestion[]>(() =>
    refreshAiAnsweredCustomQuestions(course, chapterModel, loadCustomChapterQuestions(course.id))
      .questions
  );
  const [genNotice, setGenNotice] = useState<string | null>(null);
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [uploadTab, setUploadTab] = useState<'file-or-paste' | 'manual'>('file-or-paste');
  const [pasteText, setPasteText] = useState('');
  const [manualPrompt, setManualPrompt] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Re-evaluate AI-answered custom questions once offline neural model finishes warming up
  useEffect(() => {
    if (neuralState.status !== 'ready') return;
    const savedCustom = loadCustomChapterQuestions(course.id);
    if (savedCustom.length === 0) return;

    let cancelled = false;
    void refreshAiAnsweredCustomQuestionsAsync(course, chapterModel, savedCustom).then(
      ({ questions, updatedCount }) => {
        if (!cancelled && updatedCount > 0) {
          setCustomQuestions(questions);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [neuralState.status, course, chapterModel]);

  // Climb Setup: Question Count, Climb Mode, Difficulty & Timed Options
  const [plannedQuestionCount, setPlannedQuestionCount] = useState<number>(6);
  const [climbMode, setClimbMode] = useState<ClimbGameMode>('standard');
  const [targetDifficulty, setTargetDifficulty] = useState<TargetDifficultyMode>('mixed');
  const [isTimedMode, setIsTimedMode] = useState(false);
  const [currentQuestionDurationSec, setCurrentQuestionDurationSec] = useState<number>(35);
  const [timeLeft, setTimeLeft] = useState<number>(35);
  const [dayTimeRemainingSec, setDayTimeRemainingSec] = useState<number>(DAYTIME_CLIMB_SECONDS);

  // Sequential Climb Progress State
  const [phase, setPhase] = useState<StagePhase>('MENU');
  const [activeQuestion, setActiveQuestion] = useState<GeneratedClimbQuestion | null>(null);
  const [activeDisaster, setActiveDisaster] = useState<ClimbDisasterEvent | null>(null);
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [totalSteps, setTotalSteps] = useState(6);
  const [previousTestQueue, setPreviousTestQueue] = useState<GeneratedClimbQuestion[] | null>(null);
  const [climbHistory, setClimbHistory] = useState<ClimbHistoryItem[]>([]);
  const [savedPreviousQuestions, setSavedPreviousQuestions] = useState<ClimbHistoryItem[]>(() =>
    loadSavedPreviousQuestions(userId, course.id)
  );
  const [attemptNumber, setAttemptNumber] = useState(1);
  const [isPreviousPracticeRun, setIsPreviousPracticeRun] = useState(false);
  const [showPreviousModal, setShowPreviousModal] = useState(false);
  const [revealedAnswerIds, setRevealedAnswerIds] = useState<Record<string, boolean>>({});
  const [animatedProgress, setAnimatedProgress] = useState(0);

  // Refs synced cleanly for async callbacks & 60fps sky + flashlight loop
  const askedPromptsRef = useRef<string[]>([]);
  const hadDisasterRef = useRef<boolean>(false);
  const lastDisasterTypeRef = useRef<ClimbDisasterType | undefined>(undefined);
  const previousTestQueueRef = useRef<GeneratedClimbQuestion[] | null>(null);
  const isPreviousPracticeRunRef = useRef<boolean>(false);
  const climbModeRef = useRef<ClimbGameMode>('standard');
  const phaseRef = useRef<StagePhase>('MENU');
  phaseRef.current = phase;
  const blackoutStartMsRef = useRef<number>(0);
  const flashlightVignetteRef = useRef<HTMLDivElement | null>(null);
  const flashlightCoreRef = useRef<HTMLDivElement | null>(null);
  const nightBlackoutRef = useRef<HTMLDivElement | null>(null);
  const lastFlashlightTickMsRef = useRef<number>(0);
  const wasFlashlightDippedRef = useRef<boolean>(false);
  const dayTimeStateRef = useRef<{
    active: boolean;
    startMs: number;
    pausedAccumMs: number;
    pausedAtMs: number | null;
  }>({
    active: false,
    startMs: 0,
    pausedAccumMs: 0,
    pausedAtMs: null,
  });

  // Subjective Answer & Marks State
  const [answerText, setAnswerText] = useState('');
  const [isGrading, setIsGrading] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [feedbackType, setFeedbackType] = useState<'wrong' | 'correct' | 'partial' | 'error' | null>(null);
  const [lostMarksReason, setLostMarksReason] = useState<string | null>(null);
  const [pendingMarksToClimb, setPendingMarksToClimb] = useState<number | null>(null);
  const [lastMarksScored, setLastMarksScored] = useState<number | null>(null);
  const [bestMarksOnCurrent, setBestMarksOnCurrent] = useState<number>(0);
  const [wrongAttemptsOnCurrent, setWrongAttemptsOnCurrent] = useState(0);
  const [slipActive, setSlipActive] = useState(false);

  // Cumulative Expedition Marks & Streaks (More Marks = More Climb!)
  const [earnedMarks, setEarnedMarks] = useState(0);
  const [firstTryCount, setFirstTryCount] = useState(0);
  const [totalMistakes, setTotalMistakes] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [savingScore, setSavingScore] = useState(false);
  const [awardedXp, setAwardedXp] = useState<number | null>(null);
  const [soundMuted, setSoundMutedState] = useState(() => isQuizSoundMuted());
  const [ambienceEnabled, setAmbienceEnabledState] = useState(() => isMountainAmbienceEnabled());
  const [ambienceSettings, setAmbienceSettings] = useState<MountainAmbienceSettings>(() =>
    loadMountainAmbienceSettings()
  );
  const [sfxSettings, setSfxSettings] = useState<QuizSfxSettings>(() => loadQuizSfxSettings());
  const [showSoundMixer, setShowSoundMixer] = useState(false);
  const [soundMixerTab, setSoundMixerTab] = useState<'ambience' | 'effects'>('ambience');
  const prevLayerVolumesRef = useRef<Partial<Record<AmbienceLayerKey, number>>>({});
  const prevSfxVolumesRef = useRef<Partial<Record<QuizSfxKey, number>>>({});

  // Continuous Day -> Sunset -> Night -> Dawn cycle driven at 60+ FPS via requestAnimationFrame
  const initialSky = useMemo(() => computeMountainSkyVisuals(INITIAL_DAYTIME_PROGRESS), []);
  const skyCycleRef = useRef<number>(INITIAL_DAYTIME_PROGRESS);
  const cycleTweenRef = useRef<{
    from: number;
    delta: number;
    startMs: number;
    durationMs: number;
  } | null>(null);
  const [uiSky, setUiSky] = useState<{
    phase: MountainTimePhase;
    phaseLabel: string;
    isLightMode: boolean;
  }>(() => ({
    phase: initialSky.phase,
    phaseLabel: initialSky.phaseLabel,
    isLightMode: initialSky.isLightMode,
  }));
  const isLight = uiSky.isLightMode;

  // Scenic / Relaxation view (hides all on-screen UI so only the mountain & nature remain)
  const [isScenicMode, setIsScenicMode] = useState(false);
  const [showScenicHint, setShowScenicHint] = useState(false);
  const [showSummitCutscene, setShowSummitCutscene] = useState(false);
  const [isPerfectSummitRun, setIsPerfectSummitRun] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [expeditionTryCount, setExpeditionTryCount] = useState(1);

  // Trail Coins, In-App AI Hint & Focus Tracking
  const [localCoins, setLocalCoins] = useState<number>(coinsBalance ?? STARTER_TRAIL_COINS);
  const [currentHintText, setCurrentHintText] = useState<string | null>(null);
  const [hintError, setHintError] = useState<string | null>(null);
  const [isUnlockingHint, setIsUnlockingHint] = useState(false);
  const [lastStepCoinBreakdown, setLastStepCoinBreakdown] =
    useState<CoinRewardBreakdown | null>(null);
  const [summitCoinBreakdown, setSummitCoinBreakdown] =
    useState<CoinRewardBreakdown | null>(null);
  const [runCoinsEarned, setRunCoinsEarned] = useState(0);

  const questionFocusTracker = useTabFocusTracker();
  const expeditionFocusTracker = useTabFocusTracker();

  const christmasSeasonActive = useChristmasSeasonActive();
  const isClimbStudying =
    !isScenicMode &&
    !showPreviousModal &&
    !showModelModal &&
    !showShareModal &&
    (phase === 'DAYTIME_INTRO' ||
      phase === 'GENERATING_NEXT' ||
      phase === 'ZOOMING_IN' ||
      phase === 'QUESTION' ||
      phase === 'RESULT_PAUSE' ||
      phase === 'ZOOMING_OUT' ||
      phase === 'CLIMBING');
  const {
    isAfkPaused: isClimbAfkPaused,
    formattedSessionTime: formattedClimbStudyTime,
  } = useChristmasActiveStudyTimer({
    isStudying: isClimbStudying,
    knownProfileSeconds: profile?.christmasLearningSeconds,
    onFlushSeconds: onRecordActiveStudySeconds,
    keepActiveWhileBusy:
      isGrading ||
      phase === 'GENERATING_NEXT' ||
      phase === 'ZOOMING_IN' ||
      phase === 'ZOOMING_OUT' ||
      phase === 'CLIMBING',
  });

  useEffect(() => {
    if (typeof coinsBalance === 'number') {
      setLocalCoins(coinsBalance);
    }
  }, [coinsBalance]);

  const applyCoinDelta = useCallback(
    async (delta: number): Promise<number> => {
      if (delta === 0) return localCoins;
      if (onAdjustCoins) {
        const nextBalance = await onAdjustCoins(delta);
        setLocalCoins(nextBalance);
        return nextBalance;
      }
      let nextVal = localCoins;
      setLocalCoins((prev) => {
        nextVal = Math.max(0, Math.min(10000000, prev + delta));
        return nextVal;
      });
      return nextVal;
    },
    [localCoins, onAdjustCoins]
  );

  const svgRef = useRef<SVGSVGElement | null>(null);
  const skyDomRefs = useRef<Record<string, SVGElement | null>>({});
  const bindSkyRef = useCallback(
    (key: string) => (el: SVGElement | null) => {
      skyDomRefs.current[key] = el;
    },
    []
  );

  const applySkyVisualsToSvg = useCallback((s: MountainSkyVisuals) => {
    const svg = svgRef.current;
    const refs = skyDomRefs.current;
    if (svg) {
      svg.style.setProperty('--mc-pine-dark', s.pineDark);
      svg.style.setProperty('--mc-pine-mid', s.pineMid);
      svg.style.setProperty('--mc-pine-light', s.pineLight);
      svg.style.setProperty('--mc-distant-1', s.distantRange1);
      svg.style.setProperty('--mc-distant-2', s.distantRange2);
      svg.style.setProperty('--mc-lit-top', s.mountainLitTop);
      svg.style.setProperty('--mc-lit-bot', s.mountainLitBot);
      svg.style.setProperty('--mc-shade-bot', s.mountainShadeBot);
    }

    const setAttr = (key: string, attr: string, val: string) => {
      const el = refs[key];
      if (el) el.setAttribute(attr, val);
    };

    setAttr('stopSkyTop', 'stop-color', s.skyTop);
    setAttr('stopSkyMid', 'stop-color', s.skyMid);
    setAttr('stopSkyLow', 'stop-color', s.skyLow);
    setAttr('stopSkyHorizon', 'stop-color', s.skyHorizon);

    setAttr('stopLitTop', 'stop-color', s.mountainLitTop);
    setAttr('stopLitMid', 'stop-color', s.mountainLitMid);
    setAttr('stopLitBot', 'stop-color', s.mountainLitBot);

    setAttr('stopShadeTop', 'stop-color', s.mountainShadeTop);
    setAttr('stopShadeBot', 'stop-color', s.mountainShadeBot);

    setAttr('stopSnowTop', 'stop-color', s.snowTop);
    setAttr('stopSnowBot', 'stop-color', s.snowBot);

    setAttr('stopHorizon0', 'stop-color', s.horizonGlowColor);
    setAttr('stopHorizon0', 'stop-opacity', (s.dawnSunsetGlow * 0.65).toFixed(3));
    setAttr('stopHorizon1', 'stop-color', s.horizonGlowColor);
    setAttr('horizonGlowEllipse', 'opacity', s.dawnSunsetGlow > 0.005 ? '1' : '0');

    setAttr('stopSunCorona0', 'stop-color', s.sun.color);
    setAttr('stopSunCorona1', 'stop-color', s.sun.coronaColor);
    setAttr('stopSunCorona2', 'stop-color', s.sun.coronaColor);

    setAttr('stopSummitHalo0', 'stop-opacity', (0.28 + s.nightAmount * 0.25).toFixed(3));
    setAttr('stopCampfire0', 'stop-opacity', (0.55 * s.campfireIntensity).toFixed(3));
    setAttr('stopCampfire1', 'stop-opacity', (0.18 * s.campfireIntensity).toFixed(3));
    setAttr('stopHeadlamp0', 'stop-opacity', (0.44 * s.headlampOpacity).toFixed(3));

    setAttr('stopBrook0', 'stop-color', s.isLightMode ? '#BAE6FD' : '#38BDF8');
    setAttr('stopBrook1', 'stop-color', s.isLightMode ? '#38BDF8' : '#0284C7');

    setAttr('starsGroup', 'opacity', s.starOpacity.toFixed(3));

    setAttr(
      'sunGroup',
      'transform',
      `translate(${s.sun.x.toFixed(2)}, ${s.sun.y.toFixed(2)})`
    );
    setAttr('sunGroup', 'opacity', s.sun.opacity.toFixed(3));
    setAttr('sunHaloMid', 'fill', s.sun.coronaColor);
    setAttr('sunDisc', 'fill', s.sun.color);

    setAttr(
      'moonGroup',
      'transform',
      `translate(${s.moon.x.toFixed(2)}, ${s.moon.y.toFixed(2)})`
    );
    setAttr('moonGroup', 'opacity', s.moon.opacity.toFixed(3));

    setAttr('cloudsGroup', 'fill', s.cloudColor);
    setAttr('cloudsGroup', 'opacity', s.cloudOpacity.toFixed(3));

    setAttr('birdsGroup', 'stroke', s.isLightMode ? '#1E293B' : '#CBD5E1');
    setAttr('birdsGroup', 'opacity', (s.birdOpacity * 0.72).toFixed(3));

    setAttr('cragsGroup', 'stroke', s.isLightMode ? '#E2E8F0' : '#94A3B8');
    setAttr('windGroup', 'stroke', s.isLightMode ? '#FFFFFF' : '#E0F2FE');
    setAttr('snowShadePoly', 'opacity', s.isLightMode ? '0.28' : '0.44');
    setAttr(
      'campfireFlickerGroup',
      'opacity',
      Math.max(0.25, s.campfireIntensity).toFixed(3)
    );
    setAttr('fireflyMotesGroup', 'opacity', (s.fireflyOpacity * 0.92).toFixed(3));
    setAttr('pollenMotesGroup', 'opacity', (s.pollenOpacity * 0.68).toFixed(3));
    setAttr('headlampGroup', 'opacity', s.headlampOpacity.toFixed(3));
    setAttr('summitPole', 'stroke', s.isLightMode ? '#1E293B' : '#F8FAFC');
    setAttr('plannedTrail', 'stroke', s.isLightMode ? '#E2E8F0' : '#CBD5E1');
    setAttr('plannedTrail', 'opacity', s.isLightMode ? '0.65' : '0.38');
    setAttr('waypointLabels', 'fill', s.isLightMode ? '#FFFFFF' : '#E2E8F0');
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastMs = performance.now();
    let lastAudioSyncMs = 0;
    let lastPhase = uiSky.phase;
    let lastLight = uiSky.isLightMode;

    // Paint initial sky synchronously before first frame
    applySkyVisualsToSvg(computeMountainSkyVisuals(skyCycleRef.current));

    const tick = (nowMs: number) => {
      const dtSec = Math.min(0.1, Math.max(0, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      const dayState = dayTimeStateRef.current;
      if (dayState.active) {
        const pausedNow = dayState.pausedAtMs !== null ? nowMs - dayState.pausedAtMs : 0;
        const elapsedSec = Math.max(
          0,
          (nowMs - dayState.startMs - dayState.pausedAccumMs - pausedNow) / 1000
        );
        const ratio = Math.min(1, elapsedSec / DAYTIME_CLIMB_SECONDS);
        // Dawn sunrise glow (0.94) -> Morning (0.05) -> Noon (0.20) -> Sunset (0.44) -> Nightfall (0.53)
        skyCycleRef.current = (0.94 + ratio * 0.59) % 1;
      } else {
        const tween = cycleTweenRef.current;
        if (tween) {
          const rawU = Math.min(1, (nowMs - tween.startMs) / tween.durationMs);
          const eased = rawU < 0.5 ? 4 * rawU * rawU * rawU : 1 - Math.pow(-2 * rawU + 2, 3) / 2;
          skyCycleRef.current = (((tween.from + tween.delta * eased) % 1) + 1) % 1;
          if (rawU >= 1) {
            cycleTweenRef.current = null;
          }
        } else {
          skyCycleRef.current = (skyCycleRef.current + dtSec / DAY_NIGHT_CYCLE_SECONDS) % 1;
        }
      }

      const visuals = computeMountainSkyVisuals(skyCycleRef.current);
      applySkyVisualsToSvg(visuals);

      if (visuals.phase !== lastPhase || visuals.isLightMode !== lastLight) {
        lastPhase = visuals.phase;
        lastLight = visuals.isLightMode;
        setUiSky({
          phase: visuals.phase,
          phaseLabel: visuals.phaseLabel,
          isLightMode: visuals.isLightMode,
        });
      }

      // 60fps Centered Daylight Flashlight Blinking + Dusk Darkness + 0:00 Pitch Blackout
      const vignetteEl = flashlightVignetteRef.current;
      const coreEl = flashlightCoreRef.current;
      const blackoutEl = nightBlackoutRef.current;
      const currPhase = phaseRef.current;

      if (currPhase === 'NIGHT_BLACKOUT') {
        const elapsedBlackoutMs = Math.max(0, nowMs - blackoutStartMsRef.current);
        // 0..1150ms rapid violent sputter blinks, then 1150ms+ beam cuts off completely into 100% pitch black
        let beamOpacity = 0;
        let darkOpacity = 1;
        if (elapsedBlackoutMs < 1150) {
          const s = elapsedBlackoutMs / 1000;
          const gate = Math.sin(s * 34) * Math.sin(s * 57) > -0.1 ? 1 : 0.04;
          const decay = Math.max(0.15, 1 - s * 0.72);
          beamOpacity = gate * decay;
          darkOpacity = gate > 0.5 ? 0.86 : 0.98;
        } else {
          beamOpacity = 0;
          darkOpacity = 1;
        }
        if (vignetteEl) vignetteEl.style.opacity = darkOpacity.toFixed(3);
        if (coreEl) coreEl.style.opacity = beamOpacity.toFixed(3);
        if (blackoutEl) {
          blackoutEl.style.opacity = elapsedBlackoutMs >= 1150 ? '1' : '0';
        }
      } else if (
        dayState.active &&
        climbModeRef.current === 'daytime' &&
        (currPhase === 'GENERATING_NEXT' ||
          currPhase === 'ZOOMING_IN' ||
          currPhase === 'QUESTION' ||
          currPhase === 'RESULT_PAUSE' ||
          currPhase === 'ZOOMING_OUT' ||
          currPhase === 'CLIMBING')
      ) {
        const pausedNow = dayState.pausedAtMs !== null ? nowMs - dayState.pausedAtMs : 0;
        const elapsedSec = Math.max(
          0,
          (nowMs - dayState.startMs - dayState.pausedAccumMs - pausedNow) / 1000
        );
        const progressRatio = Math.min(1, elapsedSec / DAYTIME_CLIMB_SECONDS);
        const remRatio = Math.max(0, 1 - progressRatio);

        // Darkness builds smoothly from light daytime rim -> sunset shadow -> heavy nightfall veil
        const duskStrength = Math.pow(progressRatio, 1.35);
        const baseDarkOpacity = 0.28 + duskStrength * 0.64;

        // Blink cadence accelerates as sun sets: ~2.4s early -> ~1.1s mid-sunset -> ~0.34s final rush
        const blinkFreqHz =
          remRatio > 0.58
            ? 0.42
            : remRatio > 0.25
            ? 0.42 + ((0.58 - remRatio) / 0.33) * 1.15
            : 1.57 + ((0.25 - remRatio) / 0.25) * 1.45;
        const cyclePos = (elapsedSec * blinkFreqHz) % 1;
        const dipWindow = remRatio > 0.55 ? 0.14 : remRatio > 0.25 ? 0.22 : 0.32;
        const inPrimaryDip = cyclePos < dipWindow;
        const inDoubleFlicker = remRatio < 0.42 && cyclePos > 0.44 && cyclePos < 0.53;
        const isDipped = inPrimaryDip || inDoubleFlicker;

        const beamOpacity = isDipped
          ? remRatio < 0.25
            ? 0.08
            : 0.22
          : 0.78 + duskStrength * 0.2;
        const vignetteOpacity = isDipped
          ? Math.min(0.95, baseDarkOpacity + 0.18)
          : baseDarkOpacity;

        if (isDipped && !wasFlashlightDippedRef.current && nowMs - lastFlashlightTickMsRef.current > 460) {
          lastFlashlightTickMsRef.current = nowMs;
          playFlashlightClickSound(remRatio < 0.25);
        }
        wasFlashlightDippedRef.current = isDipped;

        if (vignetteEl) vignetteEl.style.opacity = vignetteOpacity.toFixed(3);
        if (coreEl) coreEl.style.opacity = beamOpacity.toFixed(3);
        if (blackoutEl) blackoutEl.style.opacity = '0';
      } else {
        wasFlashlightDippedRef.current = false;
        if (vignetteEl) vignetteEl.style.opacity = '0';
        if (coreEl) coreEl.style.opacity = '0';
        if (blackoutEl) blackoutEl.style.opacity = '0';
      }

      if (nowMs - lastAudioSyncMs >= 160) {
        lastAudioSyncMs = nowMs;
        updateMountainAmbienceTimeOfDay(skyCycleRef.current);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applySkyVisualsToSvg]);

  // Pause Day Time Climb sky/timer & focus timers smoothly if user toggles Relax View
  useEffect(() => {
    questionFocusTracker.setPaused(isScenicMode);
    expeditionFocusTracker.setPaused(isScenicMode);
    const dayState = dayTimeStateRef.current;
    if (!dayState.active) return;
    if (isScenicMode && dayState.pausedAtMs === null) {
      dayState.pausedAtMs = performance.now();
    } else if (!isScenicMode && dayState.pausedAtMs !== null) {
      dayState.pausedAccumMs += performance.now() - dayState.pausedAtMs;
      dayState.pausedAtMs = null;
    }
  }, [isScenicMode, questionFocusTracker, expeditionFocusTracker]);

  const handleCycleSkyPhase = useCallback(() => {
    const from = skyCycleRef.current;
    const to = getNextTimePhaseTarget(from);
    const delta = (to - from + 1) % 1 || 1;
    cycleTweenRef.current = {
      from,
      delta,
      startMs: performance.now(),
      durationMs: 1650,
    };
  }, []);

  const enterScenicMode = useCallback(() => {
    if (phase !== 'MENU') return;
    setShowSoundMixer(false);
    setIsScenicMode(true);
    setShowScenicHint(true);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'MENU' && isScenicMode) {
      setIsScenicMode(false);
    }
  }, [phase, isScenicMode]);

  useEffect(() => {
    if (!showScenicHint) return;
    const id = window.setTimeout(() => setShowScenicHint(false), 2800);
    return () => window.clearTimeout(id);
  }, [showScenicHint]);

  useEffect(() => {
    if (!isScenicMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsScenicMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isScenicMode]);

  const updateAmbienceConfig = useCallback(
    (nextSettings: MountainAmbienceSettings) => {
      setAmbienceSettings(nextSettings);
      saveMountainAmbienceSettings(nextSettings);
      if (ambienceEnabled && !soundMuted) {
        startMountainAmbience(animatedProgress, skyCycleRef.current);
      }
    },
    [ambienceEnabled, soundMuted, animatedProgress]
  );

  const updateLayerGain = useCallback(
    (key: AmbienceLayerKey, value: number) => {
      if (value > 0.01) {
        prevLayerVolumesRef.current[key] = value;
      }
      const next: MountainAmbienceSettings = {
        ...ambienceSettings,
        layers: {
          ...ambienceSettings.layers,
          [key]: value,
        },
      };
      if (value > 0 && !ambienceEnabled) {
        setAmbienceEnabledState(true);
        setMountainAmbienceEnabled(true);
      }
      if (value > 0 && soundMuted) {
        setSoundMutedState(false);
        setQuizSoundMuted(false);
      }
      setAmbienceSettings(next);
      saveMountainAmbienceSettings(next);
      if ((value > 0 || ambienceEnabled) && !soundMuted) {
        startMountainAmbience(animatedProgress, skyCycleRef.current);
      }
    },
    [ambienceSettings, ambienceEnabled, soundMuted, animatedProgress]
  );

  const toggleAmbienceLayerMute = useCallback(
    (key: AmbienceLayerKey) => {
      const current = ambienceSettings.layers[key] ?? 0;
      if (current > 0.01) {
        prevLayerVolumesRef.current[key] = current;
        updateLayerGain(key, 0);
      } else {
        const restore =
          prevLayerVolumesRef.current[key] ||
          DEFAULT_AMBIENCE_SETTINGS.layers[key] ||
          0.65;
        updateLayerGain(key, restore);
      }
    },
    [ambienceSettings.layers, updateLayerGain]
  );

  const updateSfxConfig = useCallback((nextSettings: QuizSfxSettings) => {
    setSfxSettings(nextSettings);
    saveQuizSfxSettings(nextSettings);
  }, []);

  const updateSfxChannelGain = useCallback(
    (key: QuizSfxKey, value: number) => {
      if (value > 0.01) {
        prevSfxVolumesRef.current[key] = value;
      }
      if (value > 0 && soundMuted) {
        setSoundMutedState(false);
        setQuizSoundMuted(false);
      }
      const next: QuizSfxSettings = {
        ...sfxSettings,
        channels: {
          ...sfxSettings.channels,
          [key]: value,
        },
      };
      setSfxSettings(next);
      saveQuizSfxSettings(next);
    },
    [sfxSettings, soundMuted]
  );

  const toggleSfxChannelMute = useCallback(
    (key: QuizSfxKey) => {
      const current = sfxSettings.channels[key] ?? 0;
      if (current > 0.01) {
        prevSfxVolumesRef.current[key] = current;
        updateSfxChannelGain(key, 0);
      } else {
        const restore =
          prevSfxVolumesRef.current[key] || DEFAULT_SFX_SETTINGS.channels[key] || 0.85;
        updateSfxChannelGain(key, restore);
      }
    },
    [sfxSettings.channels, updateSfxChannelGain]
  );

  // Refs for smooth 60fps SVG camera zoom + clean timer cancellation
  const cameraVbRef = useRef<CameraViewBox>({ ...FULL_VIEWBOX });
  const cameraAnimRef = useRef<{ stop: () => void } | null>(null);
  const climbAnimRef = useRef<{ stop: () => void } | null>(null);
  const timersRef = useRef<number[]>([]);
  const sequenceIdRef = useRef(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const timeoutTriggeredRef = useRef(false);
  const pendingTimeoutSubmitRef = useRef(false);
  const questionEndMsRef = useRef<number>(0);
  const submitCooldownUntilRef = useRef<number>(0);
  const [submitCooldownSec, setSubmitCooldownSec] = useState(0);
  const latestSubmitRef = useRef<(timedOut?: boolean) => void>(() => {});

  const clearScheduledAnimations = useCallback(() => {
    sequenceIdRef.current += 1;
    cameraAnimRef.current?.stop();
    cameraAnimRef.current = null;
    climbAnimRef.current?.stop();
    climbAnimRef.current = null;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const animateCameraTo = useCallback(
    (target: CameraViewBox, durationSec: number, onComplete?: () => void) => {
      cameraAnimRef.current?.stop();
      const start = { ...cameraVbRef.current };
      const activeSeq = sequenceIdRef.current;

      cameraAnimRef.current = animate(0, 1, {
        duration: durationSec,
        ease: [0.22, 1, 0.36, 1],
        onUpdate: (t) => {
          const nextVb: CameraViewBox = {
            x: start.x + (target.x - start.x) * t,
            y: start.y + (target.y - start.y) * t,
            w: start.w + (target.w - start.w) * t,
            h: start.h + (target.h - start.h) * t,
          };
          cameraVbRef.current = nextVb;
          svgRef.current?.setAttribute('viewBox', formatViewBox(nextVb));
        },
        onComplete: () => {
          if (sequenceIdRef.current === activeSeq) {
            onComplete?.();
          }
        },
      });
    },
    []
  );

  // Sync SFX preference across views
  useEffect(() => {
    const handleSfxChange = (e: Event) => {
      const custom = e as CustomEvent<{ muted: boolean }>;
      if (custom.detail !== undefined) {
        setSoundMutedState(custom.detail.muted);
      }
    };
    window.addEventListener('summitpath-quiz-sfx-change', handleSfxChange);
    return () => window.removeEventListener('summitpath-quiz-sfx-change', handleSfxChange);
  }, []);

  // Cleanup animations & mountain audio on unmount
  useEffect(() => {
    return () => {
      clearScheduledAnimations();
      stopMountainAmbience();
    };
  }, [clearScheduledAnimations]);

  // Sync altitude crossfade between night crickets/nature & top-altitude cold wind
  useEffect(() => {
    updateMountainAmbienceAltitude(animatedProgress);
  }, [animatedProgress]);

  useEffect(() => {
    if (soundMuted || !ambienceEnabled) {
      stopMountainAmbience();
    }
  }, [soundMuted, ambienceEnabled]);

  // Reset when course changes
  useEffect(() => {
    clearScheduledAnimations();
    dayTimeStateRef.current.active = false;
    cameraVbRef.current = { ...FULL_VIEWBOX };
    svgRef.current?.setAttribute('viewBox', formatViewBox(FULL_VIEWBOX));
    setPhase('MENU');
    setActiveQuestion(null);
    setActiveDisaster(null);
    setPreviousTestQueue(null);
    previousTestQueueRef.current = null;
    setIsPreviousPracticeRun(false);
    isPreviousPracticeRunRef.current = false;
    setClimbHistory([]);
    setSavedPreviousQuestions(loadSavedPreviousQuestions(userId, course.id));
    setAttemptNumber(1);
    setShowPreviousModal(false);
    setRevealedAnswerIds({});
    setCurrentStepIdx(0);
    setAnimatedProgress(0);
    setAnswerText('');
    setFeedbackMsg(null);
    setFeedbackType(null);
    setLastMarksScored(null);
    setBestMarksOnCurrent(0);
    setWrongAttemptsOnCurrent(0);
    setEarnedMarks(0);
    setFirstTryCount(0);
    setTotalMistakes(0);
    setStreak(0);
    setBestStreak(0);
    setAwardedXp(null);
    setShowSummitCutscene(false);
    setIsPerfectSummitRun(false);
    setCurrentQuestionDurationSec(35);
    setTimeLeft(35);
    setDayTimeRemainingSec(DAYTIME_CLIMB_SECONDS);
    setCurrentHintText(null);
    setHintError(null);
    setIsUnlockingHint(false);
    setLastStepCoinBreakdown(null);
    setSummitCoinBreakdown(null);
    setRunCoinsEarned(0);
    questionFocusTracker.stopTracking();
    expeditionFocusTracker.stopTracking();
    timeoutTriggeredRef.current = false;
    pendingTimeoutSubmitRef.current = false;
    questionEndMsRef.current = 0;
    submitCooldownUntilRef.current = 0;
    setSubmitCooldownSec(0);
    askedPromptsRef.current = [];
    hadDisasterRef.current = false;
    lastDisasterTypeRef.current = undefined;
    setCustomQuestions(
      refreshAiAnsweredCustomQuestions(
        course,
        trainChapterModel(course),
        loadCustomChapterQuestions(course.id)
      ).questions
    );
    setQuestionSource('ai-sequential');
    setGenNotice(null);
    setShowUploadPanel(false);
    setPasteText('');
    setManualPrompt('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course.id, userId, clearScheduledAnimations]);

  // Focus textarea when question appears (skip in TV Mode so remote stays on answer choice buttons)
  useEffect(() => {
    setTvWrongChoiceIndices([]);
    setTvShowManualInput(false);
    if (phase === 'QUESTION' && !tvMode) {
      const id = window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 120);
      return () => window.clearTimeout(id);
    }
  }, [phase, currentStepIdx, activeQuestion?.uid, tvMode]);

  // Countdown timer for Time-wise mode — monotonic deadline prevents rapid-submit resets
  useEffect(() => {
    if (!isTimedMode || phase !== 'QUESTION') return;
    if (questionEndMsRef.current <= 0) {
      questionEndMsRef.current = performance.now() + currentQuestionDurationSec * 1000;
    }

    const tickTimer = () => {
      const remMs = Math.max(0, questionEndMsRef.current - performance.now());
      const remSec = Math.ceil(remMs / 1000);
      setTimeLeft(remSec);
      if (remMs <= 0 && !timeoutTriggeredRef.current) {
        timeoutTriggeredRef.current = true;
        window.setTimeout(() => latestSubmitRef.current(true), 0);
      }
    };

    tickTimer();
    const intervalId = window.setInterval(tickTimer, 200);
    return () => window.clearInterval(intervalId);
  }, [isTimedMode, phase, currentStepIdx, activeQuestion?.uid, currentQuestionDurationSec]);

  // Finalize any queued timeout submission if timer hit 0 during grading
  useEffect(() => {
    if (phase === 'QUESTION' && !isGrading && pendingTimeoutSubmitRef.current) {
      pendingTimeoutSubmitRef.current = false;
      window.setTimeout(() => latestSubmitRef.current(true), 0);
    }
  }, [phase, isGrading]);

  // Live 1s UI ticker for submit button cooldown (5s after question appears, 2s after submit)
  useEffect(() => {
    if (phase !== 'QUESTION' || submitCooldownSec <= 0) return;
    const intervalId = window.setInterval(() => {
      const rem = Math.max(
        0,
        Math.ceil((submitCooldownUntilRef.current - performance.now()) / 1000)
      );
      setSubmitCooldownSec(rem);
      if (rem <= 0) {
        window.clearInterval(intervalId);
      }
    }, 150);
    return () => window.clearInterval(intervalId);
  }, [phase, submitCooldownSec]);

  const recordQuestionToPreviousBank = useCallback(
    (entry: ClimbHistoryItem) => {
      setSavedPreviousQuestions((prev) => {
        const normPrompt = entry.question.prompt.trim().toLowerCase();
        const filtered = prev.filter(
          (item) =>
            item.question.uid !== entry.question.uid &&
            item.question.prompt.trim().toLowerCase() !== normPrompt
        );
        const next = [entry, ...filtered].slice(0, 60);
        persistSavedPreviousQuestions(userId, course.id, next);
        return next;
      });
    },
    [userId, course.id]
  );

  // Day Time Climb daylight countdown timer -> rapid flashlight flicker blackout -> Night Lost Cutscene
  useEffect(() => {
    const isDayActivePhase =
      climbMode === 'daytime' &&
      (phase === 'GENERATING_NEXT' ||
        phase === 'ZOOMING_IN' ||
        phase === 'QUESTION' ||
        phase === 'RESULT_PAUSE' ||
        phase === 'ZOOMING_OUT' ||
        phase === 'CLIMBING');

    if (!isDayActivePhase || isScenicMode) return;

    const intervalId = window.setInterval(() => {
      const ds = dayTimeStateRef.current;
      if (!ds.active) return;
      const elapsedSec = Math.floor(
        (performance.now() - ds.startMs - ds.pausedAccumMs) / 1000
      );
      const nextRem = Math.max(0, DAYTIME_CLIMB_SECONDS - elapsedSec);
      setDayTimeRemainingSec(nextRem);

      if (nextRem <= 0) {
        window.clearInterval(intervalId);
        ds.active = false;
        clearScheduledAnimations();
        skyCycleRef.current = 0.64; // Deep midnight nightfall
        cycleTweenRef.current = null;
        setActiveDisaster(null);
        setIsGrading(false);
        setShowPreviousModal(false);

        if (activeQuestion) {
          const item: ClimbHistoryItem = {
            stepNumber: currentStepIdx + 1,
            question: activeQuestion,
            userAnswer: answerText.trim() || '(Unfinished when night fell)',
            marks: bestMarksOnCurrent,
            feedback: 'Nightfall reached before summit could be completed.',
          };
          setClimbHistory((prev) => {
            if (prev.some((h) => h.stepNumber === currentStepIdx + 1)) return prev;
            return [...prev, item];
          });
          recordQuestionToPreviousBank(item);
        }

        blackoutStartMsRef.current = performance.now();
        playFlashlightPowerDownSequence();
        questionFocusTracker.stopTracking();
        expeditionFocusTracker.stopTracking();
        animateCameraTo(FULL_VIEWBOX, 0.8);
        setPhase('NIGHT_BLACKOUT');
      }
    }, 250);

    return () => window.clearInterval(intervalId);
  }, [
    climbMode,
    phase,
    isScenicMode,
    clearScheduledAnimations,
    animateCameraTo,
    activeQuestion,
    currentStepIdx,
    answerText,
    bestMarksOnCurrent,
    questionFocusTracker,
    expeditionFocusTracker,
    recordQuestionToPreviousBank,
  ]);

  // Transition from 100% pitch-dark screen into Lost in Night Darkness Cutscene
  useEffect(() => {
    if (phase !== 'NIGHT_BLACKOUT') return;
    const id = window.setTimeout(() => {
      setPhase('NIGHT_GAME_OVER');
    }, 2350);
    return () => window.clearTimeout(id);
  }, [phase]);

  const zoomInToProgress = useCallback(
    (progressRatio: number, targetQuestion?: ClimbQuestion | null, onReady?: () => void) => {
      const pt = getTrailPoint(progressRatio);
      const targetVb = getZoomedInViewBox(pt.x, pt.y);
      const autoSec = computeAutoQuestionTimeSeconds(
        targetQuestion,
        climbModeRef.current === 'daytime' ? 'hard' : targetDifficulty
      );
      setIsScenicMode(false);
      setPhase('ZOOMING_IN');
      animateCameraTo(targetVb, 0.82, () => {
        const now = performance.now();
        timeoutTriggeredRef.current = false;
        pendingTimeoutSubmitRef.current = false;
        questionEndMsRef.current = now + autoSec * 1000;
        submitCooldownUntilRef.current = now + 5000;
        setSubmitCooldownSec(5);
        setCurrentQuestionDurationSec(autoSec);
        setTimeLeft(autoSec);
        questionFocusTracker.startTracking(false);
        setPhase('QUESTION');
        onReady?.();
      });
    },
    [animateCameraTo, targetDifficulty, questionFocusTracker]
  );

  const returnToMenu = useCallback(() => {
    clearScheduledAnimations();
    dayTimeStateRef.current.active = false;
    questionFocusTracker.stopTracking();
    expeditionFocusTracker.stopTracking();
    timeoutTriggeredRef.current = false;
    pendingTimeoutSubmitRef.current = false;
    questionEndMsRef.current = 0;
    submitCooldownUntilRef.current = 0;
    setSubmitCooldownSec(0);
    setPhase('MENU');
    setActiveQuestion(null);
    setActiveDisaster(null);
    setPreviousTestQueue(null);
    previousTestQueueRef.current = null;
    setIsPreviousPracticeRun(false);
    isPreviousPracticeRunRef.current = false;
    setAnimatedProgress(0);
    updateMountainAmbienceAltitude(0);
    setAnswerText('');
    setFeedbackMsg(null);
    setFeedbackType(null);
    setLostMarksReason(null);
    setPendingMarksToClimb(null);
    setLastMarksScored(null);
    setBestMarksOnCurrent(0);
    setEarnedMarks(0);
    setCurrentHintText(null);
    setHintError(null);
    setIsUnlockingHint(false);
    setLastStepCoinBreakdown(null);
    setSummitCoinBreakdown(null);
    setRunCoinsEarned(0);
    setShowSummitCutscene(false);
    setIsPerfectSummitRun(false);
    setCurrentQuestionDurationSec(35);
    setTimeLeft(35);
    setDayTimeRemainingSec(DAYTIME_CLIMB_SECONDS);
    animateCameraTo(FULL_VIEWBOX, 0.65);
  }, [clearScheduledAnimations, animateCameraTo, questionFocusTracker, expeditionFocusTracker]);

  const prepareAndZoomStep = useCallback(
    async (
      stepIdx: number,
      progressRatio: number,
      options: {
        isDayTime: boolean;
        totalCount: number;
        seqId: number;
      }
    ) => {
      const queue = previousTestQueueRef.current;
      let nextQ: GeneratedClimbQuestion;
      let disasterForStep: ClimbDisasterEvent | null = null;

      if (queue && queue[stepIdx]) {
        nextQ = queue[stepIdx];
        disasterForStep = nextQ.disaster || null;
        if (disasterForStep) {
          playDisasterSound(disasterForStep.type);
        }
      } else {
        setPhase('GENERATING_NEXT');

        const shouldTriggerDisaster =
          !options.isDayTime &&
          stepIdx >= 1 &&
          (Math.random() < 0.3 ||
            (options.totalCount >= 4 &&
              stepIdx === Math.floor(options.totalCount / 2) &&
              !hadDisasterRef.current));

        if (shouldTriggerDisaster) {
          hadDisasterRef.current = true;
          disasterForStep = pickRandomClimbDisaster(lastDisasterTypeRef.current);
          lastDisasterTypeRef.current = disasterForStep.type;
          setActiveDisaster(disasterForStep);
          playDisasterSound(disasterForStep.type);
        } else {
          setActiveDisaster(null);
        }

        nextQ = await generateNextClimbQuestionAsync(course, chapterModel, {
          targetDifficulty: options.isDayTime ? 'hard' : targetDifficulty,
          excludePrompts: askedPromptsRef.current,
          stepIndex: stepIdx,
          totalSteps: options.totalCount,
          disaster: disasterForStep || undefined,
          dayTimeMode: options.isDayTime,
          studentBoard: studentBoard || 'CBSE',
          studentClass: studentClass || 'Class 10',
          studentCountry: studentCountry || 'India',
          studentSchool: studentSchool || '',
        });
      }

      if (sequenceIdRef.current !== options.seqId) return;

      askedPromptsRef.current = Array.from(new Set([...askedPromptsRef.current, nextQ.prompt]));
      setActiveQuestion(nextQ);
      setActiveDisaster(nextQ.disaster || disasterForStep || null);
      setCurrentStepIdx(stepIdx);
      setAnswerText('');
      setFeedbackMsg(null);
      setFeedbackType(null);
      setLostMarksReason(null);
      setPendingMarksToClimb(null);
      setLastMarksScored(null);
      setBestMarksOnCurrent(0);
      setWrongAttemptsOnCurrent(0);
      setCurrentHintText(null);
      setHintError(null);
      setIsUnlockingHint(false);
      setLastStepCoinBreakdown(null);

      zoomInToProgress(progressRatio, nextQ);
    },
    [course, chapterModel, targetDifficulty, zoomInToProgress]
  );

  const mergeCustomQuestions = useCallback(
    (incoming: GeneratedClimbQuestion[], labelPrefix: string, closePanel: boolean) => {
      const seen = new Set(customQuestions.map((q) => q.prompt.trim().toLowerCase()));
      const fresh: GeneratedClimbQuestion[] = [];
      let duplicates = 0;

      for (const q of incoming) {
        const norm = q.prompt.trim().toLowerCase();
        if (!norm || !q.expectedAnswer.trim()) continue;
        if (seen.has(norm)) {
          duplicates++;
          continue;
        }
        seen.add(norm);
        fresh.push(q);
      }

      if (fresh.length === 0) {
        setGenNotice(
          duplicates > 0
            ? `All ${duplicates} question${duplicates === 1 ? ' is' : 's are'} already in My Loaded Questions.`
            : 'No valid question-and-answer pairs were found.'
        );
        return false;
      }

      const updated = [...customQuestions, ...fresh];
      saveCustomChapterQuestions(course.id, updated);
      setCustomQuestions(updated);
      setQuestionSource('custom');
      if (closePanel) setShowUploadPanel(false);
      setGenNotice(
        `Loaded ${fresh.length} question${fresh.length === 1 ? '' : 's'} ${labelPrefix}.${
          duplicates > 0 ? ` (${duplicates} duplicate${duplicates === 1 ? '' : 's'} skipped)` : ''
        }`
      );
      return true;
    },
    [course.id, customQuestions]
  );

  const handleUploadQuestionsFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || isProcessingCustomQs) return;
      setIsProcessingCustomQs(true);
      try {
        const text = await file.text();
        const { questions, skippedCount } = await parseUploadedClimbQuestionsAsync(
          text,
          course,
          chapterModel,
          file.name
        );
        if (questions.length === 0) {
          setGenNotice(
            `No valid questions were found in "${file.name}". Upload one question per line, numbered list, CSV, or JSON.`
          );
          return;
        }
        const ok = mergeCustomQuestions(
          questions,
          `from "${file.name}" (answers & difficulty set by Chapter AI)`,
          true
        );
        if (ok && skippedCount > 0) {
          setGenNotice((prev) =>
            prev
              ? `${prev} (${skippedCount} blank line${skippedCount === 1 ? '' : 's'} skipped)`
              : null
          );
        }
      } catch {
        setGenNotice(`Failed to read "${file.name}". Please check the file and try again.`);
      } finally {
        setIsProcessingCustomQs(false);
      }
    },
    [course, chapterModel, isProcessingCustomQs, mergeCustomQuestions]
  );

  const handleLoadPastedQuestions = useCallback(async () => {
    if (!pasteText.trim() || isProcessingCustomQs) return;
    setIsProcessingCustomQs(true);
    try {
      const { questions, skippedCount } = await parseUploadedClimbQuestionsAsync(
        pasteText,
        course,
        chapterModel
      );
      if (questions.length === 0) {
        setGenNotice('Enter at least one question to load.');
        return;
      }
      const ok = mergeCustomQuestions(
        questions,
        '(answers & difficulty generated by Chapter AI)',
        true
      );
      if (ok) {
        setPasteText('');
        if (skippedCount > 0) {
          setGenNotice((prev) =>
            prev
              ? `${prev} (${skippedCount} invalid line${skippedCount === 1 ? '' : 's'} skipped)`
              : null
          );
        }
      }
    } finally {
      setIsProcessingCustomQs(false);
    }
  }, [pasteText, course, chapterModel, isProcessingCustomQs, mergeCustomQuestions]);

  const handleAddManualQuestion = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const prompt = manualPrompt.trim();
      if (!prompt || isProcessingCustomQs) return;

      setIsProcessingCustomQs(true);
      try {
        const inferred = await inferAnswerAndDifficultyWithChapterModelAsync(
          course,
          chapterModel,
          prompt
        );
        const entry: GeneratedClimbQuestion = {
          uid: `custom_manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          prompt,
          expectedAnswer: inferred.expectedAnswer,
          explanation: inferred.explanation,
          sourceLabel: inferred.matchedConceptTitle
            ? `My Question · AI Matched: ${inferred.matchedConceptTitle}`
            : 'My Question · Chapter AI Answered',
          campOrder: customQuestions.length + 1,
          difficulty: inferred.difficulty,
          keyPoints: inferred.keyPoints,
          acceptedParaphrases: inferred.acceptedParaphrases,
        };
        const ok = mergeCustomQuestions(
          [entry],
          '(answer & difficulty generated by Chapter AI)',
          false
        );
        if (ok) {
          setManualPrompt('');
        }
      } finally {
        setIsProcessingCustomQs(false);
      }
    },
    [
      manualPrompt,
      course,
      chapterModel,
      customQuestions.length,
      isProcessingCustomQs,
      mergeCustomQuestions,
    ]
  );

  const handleRemoveCustomQuestion = useCallback(
    (uid: string) => {
      const updated = customQuestions.filter((q) => q.uid !== uid);
      saveCustomChapterQuestions(course.id, updated);
      setCustomQuestions(updated);
      if (updated.length === 0 && questionSource === 'custom') {
        setGenNotice('Cleared all loaded custom questions.');
      }
    },
    [course.id, customQuestions, questionSource]
  );

  const handleClearCustomQuestions = useCallback(() => {
    clearCustomChapterQuestions(course.id);
    setCustomQuestions([]);
    setQuestionSource('ai-sequential');
    setGenNotice(null);
  }, [course.id]);

  const bumpChapterTryCounter = useCallback(() => {
    if (typeof window === 'undefined') return;
    const triesKey = `summitpath_climb_tries_${userId || 'local'}_${course.id}`;
    try {
      const prevTries = parseInt(window.localStorage.getItem(triesKey) || '0', 10) || 0;
      const nextTry = Math.min(999, Math.max(1, prevTries + 1));
      window.localStorage.setItem(triesKey, String(nextTry));
      setExpeditionTryCount(nextTry);
    } catch {
      setExpeditionTryCount(1);
    }
  }, [userId, course.id]);

  const resetRunMetrics = useCallback(
    (stepsCount: number, queue: GeneratedClimbQuestion[] | null, nextAttemptNum: number) => {
      setTotalSteps(stepsCount);
      setCurrentStepIdx(0);
      setActiveQuestion(null);
      setActiveDisaster(null);
      setPreviousTestQueue(queue);
      previousTestQueueRef.current = queue;
      askedPromptsRef.current = [];
      hadDisasterRef.current = false;
      lastDisasterTypeRef.current = undefined;
      setClimbHistory([]);
      setAttemptNumber(nextAttemptNum);
      setShowPreviousModal(false);
      setRevealedAnswerIds({});
      setAnimatedProgress(0);
      updateMountainAmbienceAltitude(0);
      setAnswerText('');
      setFeedbackMsg(null);
      setFeedbackType(null);
      setLostMarksReason(null);
      setPendingMarksToClimb(null);
      setLastMarksScored(null);
      setBestMarksOnCurrent(0);
      setWrongAttemptsOnCurrent(0);
      setEarnedMarks(0);
      setFirstTryCount(0);
      setTotalMistakes(0);
      setStreak(0);
      setBestStreak(0);
      setAwardedXp(null);
      setShowSummitCutscene(false);
      setIsPerfectSummitRun(false);
      setShowShareModal(false);
      setCurrentHintText(null);
      setHintError(null);
      setIsUnlockingHint(false);
      setLastStepCoinBreakdown(null);
      setSummitCoinBreakdown(null);
      setRunCoinsEarned(0);
      questionFocusTracker.stopTracking();
      timeoutTriggeredRef.current = false;
      pendingTimeoutSubmitRef.current = false;
      questionEndMsRef.current = 0;
      submitCooldownUntilRef.current = 0;
      setSubmitCooldownSec(0);
    },
    [questionFocusTracker]
  );

  const startStandardExpedition = useCallback(
    (overrideQueue?: GeneratedClimbQuestion[] | null, nextAttempt = 1) => {
      const useQueue =
        overrideQueue && overrideQueue.length > 0
          ? overrideQueue
          : questionSource === 'custom' && customQuestions.length > 0
          ? customQuestions.slice(0, plannedQuestionCount)
          : null;

      const stepsCount = useQueue ? useQueue.length : plannedQuestionCount;
      clearScheduledAnimations();
      setIsScenicMode(false);
      dayTimeStateRef.current.active = false;
      climbModeRef.current = 'standard';
      setClimbMode('standard');
      setDayTimeRemainingSec(DAYTIME_CLIMB_SECONDS);
      setIsPreviousPracticeRun(false);
      isPreviousPracticeRunRef.current = false;

      resetRunMetrics(stepsCount, useQueue, nextAttempt);
      bumpChapterTryCounter();
      expeditionFocusTracker.startTracking(false);

      const activeSeq = sequenceIdRef.current;
      setPhase('PREPARING');
      if (ambienceEnabled && !soundMuted) {
        startMountainAmbience(0, skyCycleRef.current);
      }

      scheduleTimeout(() => {
        if (sequenceIdRef.current !== activeSeq) return;
        void prepareAndZoomStep(0, 0, {
          isDayTime: false,
          totalCount: stepsCount,
          seqId: activeSeq,
        });
      }, 950);
    },
    [
      questionSource,
      customQuestions,
      plannedQuestionCount,
      clearScheduledAnimations,
      resetRunMetrics,
      bumpChapterTryCounter,
      expeditionFocusTracker,
      ambienceEnabled,
      soundMuted,
      scheduleTimeout,
      prepareAndZoomStep,
    ]
  );

  const startDayTimeBriefing = useCallback(
    (nextAttempt = 1) => {
      if (!effectiveChapterCompleted) return;
      clearScheduledAnimations();
      setIsScenicMode(false);
      dayTimeStateRef.current.active = false;
      climbModeRef.current = 'daytime';
      setClimbMode('daytime');
      setDayTimeRemainingSec(DAYTIME_CLIMB_SECONDS);
      setIsPreviousPracticeRun(false);
      isPreviousPracticeRunRef.current = false;
      resetRunMetrics(plannedQuestionCount, null, nextAttempt);

      // Snap mountain sky smoothly to warm dawn sunrise for cutscene
      skyCycleRef.current = 0.91;
      cycleTweenRef.current = null;
      animateCameraTo(FULL_VIEWBOX, 0.75);
      if (ambienceEnabled && !soundMuted) {
        startMountainAmbience(0, 0.91);
      }
      setPhase('DAYTIME_INTRO');
    },
    [
      effectiveChapterCompleted,
      clearScheduledAnimations,
      resetRunMetrics,
      plannedQuestionCount,
      animateCameraTo,
      ambienceEnabled,
      soundMuted,
    ]
  );

  const launchDayTimeAscent = useCallback(() => {
    clearScheduledAnimations();
    setIsScenicMode(false);
    climbModeRef.current = 'daytime';
    setClimbMode('daytime');
    setIsPreviousPracticeRun(false);
    isPreviousPracticeRunRef.current = false;

    const nowMs = performance.now();
    dayTimeStateRef.current = {
      active: true,
      startMs: nowMs,
      pausedAccumMs: 0,
      pausedAtMs: null,
    };
    setDayTimeRemainingSec(DAYTIME_CLIMB_SECONDS);
    bumpChapterTryCounter();
    expeditionFocusTracker.startTracking(false);

    const activeSeq = sequenceIdRef.current;
    void prepareAndZoomStep(0, 0, {
      isDayTime: true,
      totalCount: totalSteps,
      seqId: activeSeq,
    });
  }, [
    clearScheduledAnimations,
    bumpChapterTryCounter,
    expeditionFocusTracker,
    prepareAndZoomStep,
    totalSteps,
  ]);

  const startPreviousQuestionsTest = useCallback(
    (questionsToTest: GeneratedClimbQuestion[]) => {
      if (questionsToTest.length === 0) return;
      clearScheduledAnimations();
      setIsScenicMode(false);
      dayTimeStateRef.current.active = false;
      climbModeRef.current = 'standard';
      setClimbMode('standard');
      setDayTimeRemainingSec(DAYTIME_CLIMB_SECONDS);

      // Previous Questions test runs never award the Summit Reached victory cutscene
      setIsPreviousPracticeRun(true);
      isPreviousPracticeRunRef.current = true;

      const stepsCount = questionsToTest.length;
      resetRunMetrics(stepsCount, questionsToTest, attemptNumber);
      expeditionFocusTracker.startTracking(false);

      const activeSeq = sequenceIdRef.current;
      setPhase('PREPARING');
      if (ambienceEnabled && !soundMuted) {
        startMountainAmbience(0, skyCycleRef.current);
      }

      scheduleTimeout(() => {
        if (sequenceIdRef.current !== activeSeq) return;
        void prepareAndZoomStep(0, 0, {
          isDayTime: false,
          totalCount: stepsCount,
          seqId: activeSeq,
        });
      }, 750);
    },
    [
      attemptNumber,
      clearScheduledAnimations,
      resetRunMetrics,
      expeditionFocusTracker,
      ambienceEnabled,
      soundMuted,
      scheduleTimeout,
      prepareAndZoomStep,
    ]
  );

  const finishExpedition = useCallback(
    async (finalEarnedMarks: number, totalQ: number) => {
      dayTimeStateRef.current.active = false;
      setActiveDisaster(null);
      questionFocusTracker.stopTracking();
      const expSnap = expeditionFocusTracker.getSnapshot();
      expeditionFocusTracker.stopTracking();

      const maxMarks = Math.max(1, totalQ * MAX_MARKS_PER_QUESTION);
      const inPreviousTest = isPreviousPracticeRunRef.current;
      const isPerfect =
        !inPreviousTest && totalQ > 0 && finalEarnedMarks >= maxMarks && totalMistakes === 0;
      const reachedSummitAlt = Math.round((finalEarnedMarks / maxMarks) * SUMMIT_ALTITUDE_M);
      setIsPerfectSummitRun(isPerfect);
      setPhase('SUMMIT');

      if (!inPreviousTest && (isPerfect || reachedSummitAlt >= 4300) && typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(
            `summitpath_climb_tries_${userId || 'local'}_${course.id}`
          );
        } catch {
          // ignore storage errors
        }
      }

      if (isPerfect && !inPreviousTest) {
        setIsScenicMode(false);
        setShowSummitCutscene(true);
      } else {
        playCorrectSound(4);
      }

      const baseSummitReward = computeFocusCoinReward({
        activity: 'mountain-summit',
        performanceRatio: finalEarnedMarks / maxMarks,
        elapsedSec: expSnap.elapsedSec,
        stayedOnTab: expSnap.stayedOnTab,
        itemCount: totalQ,
        isReplay: inPreviousTest || attemptNumber > 1,
      });
      const summitReward = applyDoubleRationsToCoinReward(
        baseSummitReward,
        doubleRations.isActive
      );
      setSummitCoinBreakdown(summitReward);
      if (summitReward.coinsAwarded > 0) {
        setRunCoinsEarned((c) => c + summitReward.coinsAwarded);
        playCoinSound();
        if (!onAdjustCoins) {
          setLocalCoins((prev) => Math.max(0, prev + summitReward.coinsAwarded));
        }
      }

      const accuracyPct = Math.round((finalEarnedMarks / maxMarks) * 100);
      setSavingScore(true);
      try {
        const xp = await onSaveQuizScore(accuracyPct, summitReward.coinsAwarded);
        setAwardedXp(xp);
      } finally {
        setSavingScore(false);
      }
    },
    [
      onSaveQuizScore,
      onAdjustCoins,
      doubleRations.isActive,
      totalMistakes,
      userId,
      course.id,
      questionFocusTracker,
      expeditionFocusTracker,
      attemptNumber,
    ]
  );

  // Marks determine climb distance: More marks = more climb!
  const triggerClimbSequence = useCallback(
    (
      prevEarnedMarks: number,
      marksAdded: number,
      fromIdx: number,
      totalQ: number
    ) => {
      const activeSeq = sequenceIdRef.current;
      const maxTotalMarks = Math.max(1, totalQ * MAX_MARKS_PER_QUESTION);
      const nextEarnedMarks = Math.min(maxTotalMarks, prevEarnedMarks + marksAdded);
      const fromProgress = prevEarnedMarks / maxTotalMarks;
      const toProgress = nextEarnedMarks / maxTotalMarks;
      const nextIdx = fromIdx + 1;

      setEarnedMarks(nextEarnedMarks);

      // 1. Zoom OUT to full panoramic mountain
      setPhase('ZOOMING_OUT');
      animateCameraTo(FULL_VIEWBOX, 0.72, () => {
        if (sequenceIdRef.current !== activeSeq) return;

        // 2. Show the person climbing proportionally to marks earned
        setPhase('CLIMBING');
        climbAnimRef.current?.stop();

        if (marksAdded <= 0) {
          scheduleTimeout(() => {
            if (sequenceIdRef.current !== activeSeq) return;
            if (nextIdx >= totalQ) {
              void finishExpedition(nextEarnedMarks, totalQ);
            } else {
              void prepareAndZoomStep(nextIdx, toProgress, {
                isDayTime: climbModeRef.current === 'daytime',
                totalCount: totalQ,
                seqId: activeSeq,
              });
            }
          }, 520);
          return;
        }

        const climbDuration = Math.max(0.7, Math.min(1.3, 0.6 + (marksAdded / 10) * 0.65));
        climbAnimRef.current = animate(fromProgress, toProgress, {
          duration: climbDuration,
          ease: 'easeInOut',
          onUpdate: (val) => {
            setAnimatedProgress(val);
          },
          onComplete: () => {
            if (sequenceIdRef.current !== activeSeq) return;
            setAnimatedProgress(toProgress);

            if (nextIdx >= totalQ) {
              scheduleTimeout(() => {
                if (sequenceIdRef.current !== activeSeq) return;
                void finishExpedition(nextEarnedMarks, totalQ);
              }, 320);
            } else {
              scheduleTimeout(() => {
                if (sequenceIdRef.current !== activeSeq) return;
                void prepareAndZoomStep(nextIdx, toProgress, {
                  isDayTime: climbModeRef.current === 'daytime',
                  totalCount: totalQ,
                  seqId: activeSeq,
                });
              }, 240);
            }
          },
        });
      });
    },
    [animateCameraTo, finishExpedition, scheduleTimeout, prepareAndZoomStep]
  );

  const handleContinueAfterResult = useCallback(() => {
    if (phase !== 'RESULT_PAUSE' || pendingMarksToClimb === null) return;
    const marksToApply = pendingMarksToClimb;
    setPendingMarksToClimb(null);
    triggerClimbSequence(earnedMarks, marksToApply, currentStepIdx, totalSteps);
  }, [phase, pendingMarksToClimb, triggerClimbSequence, earnedMarks, currentStepIdx, totalSteps]);

  // Allow pressing Enter after a short delay in RESULT_PAUSE to continue to next question
  useEffect(() => {
    if (phase !== 'RESULT_PAUSE' || pendingMarksToClimb === null) return;
    let armed = false;
    const armTimer = window.setTimeout(() => {
      armed = true;
    }, 260);

    const onKeyDown = (e: KeyboardEvent) => {
      if (!armed) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleContinueAfterResult();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(armTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [phase, pendingMarksToClimb, handleContinueAfterResult]);

  const lockMarksAndClimb = useCallback(
    (
      marksAwarded: number,
      bannerText: string,
      type: 'correct' | 'partial' | 'wrong',
      reasonText?: string,
      submittedAnswer?: string
    ) => {
      const isPassing = marksAwarded >= 6;
      const wasFirstTry = wrongAttemptsOnCurrent === 0 && isPassing;
      const qSnap = questionFocusTracker.getSnapshot();
      questionFocusTracker.stopTracking();

      const baseCoinBreakdown = computeFocusCoinReward({
        activity: 'mountain-question',
        marks: marksAwarded,
        elapsedSec: qSnap.elapsedSec,
        stayedOnTab: qSnap.stayedOnTab,
        isHardOrDisaster: Boolean(activeDisaster) || activeQuestion?.difficulty === 'hard',
      });
      const coinBreakdown = applyDoubleRationsToCoinReward(
        baseCoinBreakdown,
        doubleRations.isActive
      );
      setLastStepCoinBreakdown(coinBreakdown);
      if (coinBreakdown.coinsAwarded > 0) {
        setRunCoinsEarned((c) => c + coinBreakdown.coinsAwarded);
        playCoinSound();
        void applyCoinDelta(coinBreakdown.coinsAwarded);
      }

      if (marksAwarded > 0) {
        const nextStreak = isPassing ? streak + 1 : streak;
        const nextBest = Math.max(bestStreak, nextStreak);
        if (isPassing) {
          setStreak(nextStreak);
          setBestStreak(nextBest);
          if (wasFirstTry) setFirstTryCount((c) => c + 1);
        } else {
          setStreak(0);
        }
        if (coinBreakdown.coinsAwarded === 0) {
          playCorrectSound(Math.max(0, nextStreak - 1));
        }
      } else {
        setStreak(0);
        playWrongSound();
      }

      if (activeQuestion) {
        const recordedAnswer = (submittedAnswer ?? answerText).trim() || '(No answer entered)';
        const historyItem: ClimbHistoryItem = {
          stepNumber: currentStepIdx + 1,
          question: activeQuestion,
          userAnswer: recordedAnswer,
          marks: marksAwarded,
          feedback: bannerText,
          lostMarksReason: reasonText,
        };
        setClimbHistory((prev) => [
          ...prev.filter((item) => item.stepNumber !== currentStepIdx + 1),
          historyItem,
        ]);
        recordQuestionToPreviousBank(historyItem);
      }

      setLastMarksScored(marksAwarded);
      setFeedbackType(type);
      setFeedbackMsg(bannerText);
      setLostMarksReason(reasonText || null);
      setPhase('RESULT_PAUSE');

      if (marksAwarded >= MAX_MARKS_PER_QUESTION) {
        setPendingMarksToClimb(null);
        const activeSeq = sequenceIdRef.current;
        const currentEarnedSnapshot = earnedMarks;
        scheduleTimeout(() => {
          if (sequenceIdRef.current !== activeSeq) return;
          triggerClimbSequence(currentEarnedSnapshot, marksAwarded, currentStepIdx, totalSteps);
        }, 760);
      } else {
        setPendingMarksToClimb(marksAwarded);
      }
    },
    [
      wrongAttemptsOnCurrent,
      questionFocusTracker,
      activeDisaster,
      activeQuestion,
      doubleRations.isActive,
      applyCoinDelta,
      streak,
      bestStreak,
      answerText,
      currentStepIdx,
      earnedMarks,
      scheduleTimeout,
      triggerClimbSequence,
      totalSteps,
      recordQuestionToPreviousBank,
    ]
  );

  const handleUseHint = useCallback(async () => {
    if (phase !== 'QUESTION' || !activeQuestion || isGrading || isUnlockingHint) return;
    if (currentHintText) return;
    setHintError(null);

    if (localCoins < HINT_COST_COINS) {
      setHintError(
        `You need ${HINT_COST_COINS} ${CURRENCY_NAME} to unlock a hint (current: ${localCoins}). Answer without switching tabs in steady time to earn more!`
      );
      return;
    }

    setIsUnlockingHint(true);
    try {
      await applyCoinDelta(-HINT_COST_COINS);
      const hint = generateClimbQuestionHint(course, activeQuestion);
      playHintSound();
      setCurrentHintText(hint);
    } catch (err) {
      setHintError(formatUserError(err, 'Could not unlock hint right now.'));
    } finally {
      setIsUnlockingHint(false);
    }
  }, [
    phase,
    activeQuestion,
    isGrading,
    isUnlockingHint,
    currentHintText,
    localCoins,
    applyCoinDelta,
    course,
  ]);

  const handleSkipQuestion = useCallback(() => {
    if (phase !== 'QUESTION' || isGrading || !activeQuestion) return;
    questionFocusTracker.stopTracking();
    timeoutTriggeredRef.current = false;

    const keptMarks = bestMarksOnCurrent;
    setTotalMistakes((m) => m + 1);
    setStreak(0);
    const skippedItem: ClimbHistoryItem = {
      stepNumber: currentStepIdx + 1,
      question: activeQuestion,
      userAnswer: answerText.trim() || '(Skipped)',
      marks: keptMarks,
      feedback:
        keptMarks > 0
          ? `Question skipped (kept best attempt: ${keptMarks}/10 marks).`
          : 'Question skipped (0/10 marks).',
      lostMarksReason:
        keptMarks < MAX_MARKS_PER_QUESTION
          ? 'Skipped step — practice anytime in Previous Questions.'
          : undefined,
    };
    setClimbHistory((prev) => [
      ...prev.filter((item) => item.stepNumber !== currentStepIdx + 1),
      skippedItem,
    ]);
    recordQuestionToPreviousBank(skippedItem);

    setFeedbackMsg(null);
    setFeedbackType(null);
    setLostMarksReason(null);
    setPendingMarksToClimb(null);
    setCurrentHintText(null);
    setHintError(null);
    setLastStepCoinBreakdown(null);
    setLastMarksScored(keptMarks > 0 ? keptMarks : null);

    triggerClimbSequence(earnedMarks, keptMarks, currentStepIdx, totalSteps);
  }, [
    phase,
    isGrading,
    activeQuestion,
    questionFocusTracker,
    bestMarksOnCurrent,
    currentStepIdx,
    answerText,
    triggerClimbSequence,
    earnedMarks,
    totalSteps,
    recordQuestionToPreviousBank,
  ]);

  const handleSubmitSubjective = useCallback(
    async (timedOut = false, overrideAnswerText?: string, chosenTvIdx?: number) => {
      if (phase !== 'QUESTION') return;
      if (isGrading) {
        if (timedOut) {
          pendingTimeoutSubmitRef.current = true;
        }
        return;
      }

      const currentQ = activeQuestion;
      if (!currentQ) return;

      if (!timedOut && performance.now() < submitCooldownUntilRef.current) {
        const rem = Math.max(
          1,
          Math.ceil((submitCooldownUntilRef.current - performance.now()) / 1000)
        );
        setSubmitCooldownSec(rem);
        return;
      }

      const trimmed = (overrideAnswerText !== undefined ? overrideAnswerText : answerText).trim();
      if (overrideAnswerText !== undefined) {
        setAnswerText(trimmed);
      }
      if (!trimmed && !timedOut) {
        setFeedbackType('error');
        setFeedbackMsg('Write your answer above before submitting.');
        setLostMarksReason(null);
        if (!tvMode) {
          textareaRef.current?.focus();
        }
        return;
      }

      if (!trimmed && timedOut) {
        const finalMarks = bestMarksOnCurrent;
        const metersHint =
          finalMarks > 0
            ? `Time's up! Keeping your best attempt: ${finalMarks}/10 marks.`
            : `Time's up! No answer written — 0/10 marks earned.`;
        const reasonText =
          finalMarks > 0
            ? `Lost ${10 - finalMarks} marks because the timer expired before your revised answer was submitted.`
            : 'Lost 10 marks because time expired before an answer was entered.';
        lockMarksAndClimb(
          finalMarks,
          metersHint,
          finalMarks > 0 ? 'partial' : 'wrong',
          reasonText,
          '(Time expired)'
        );
        return;
      }

      setIsGrading(true);
      setFeedbackMsg(null);
      setFeedbackType(null);
      setLostMarksReason(null);

      try {
        const effectiveDifficulty: QuestionDifficulty = currentQ.difficulty;

        const payload = await gradeWithChapterModelAsync(chapterModel, {
          question: currentQ.prompt,
          expectedAnswer: currentQ.expectedAnswer,
          explanation: currentQ.explanation,
          userAnswer: trimmed,
          difficulty: effectiveDifficulty,
          timedOut,
          keyPoints: currentQ.keyPoints,
          acceptedParaphrases: currentQ.acceptedParaphrases,
        });

        const gradedMarks = Math.max(
          0,
          Math.min(MAX_MARKS_PER_QUESTION, Number(payload.marks) || 0)
        );
        const bestForQ = Math.max(bestMarksOnCurrent, gradedMarks);
        setBestMarksOnCurrent(bestForQ);
        setLastMarksScored(gradedMarks);

        if (timedOut) {
          const msg =
            bestForQ > gradedMarks
              ? `Time's up! Keeping your best attempt: ${bestForQ}/10 marks.`
              : `Time's up! ${
                  payload.feedback || `Checked locally: ${bestForQ}/10 marks.`
                }`;
          const timeoutReason =
            bestForQ < MAX_MARKS_PER_QUESTION
              ? payload.lostMarksReason ||
                `Lost ${10 - bestForQ} marks when the timer ended.`
              : undefined;
          lockMarksAndClimb(
            bestForQ,
            msg.trim(),
            bestForQ >= 8 ? 'correct' : bestForQ > 0 ? 'partial' : 'wrong',
            timeoutReason,
            trimmed
          );
          return;
        }

        if (gradedMarks >= 6) {
          lockMarksAndClimb(
            gradedMarks,
            payload.feedback || `${gradedMarks}/10 marks!`,
            gradedMarks >= 8 ? 'correct' : 'partial',
            payload.lostMarksReason,
            trimmed
          );
        } else {
          playWrongSound();
          setWrongAttemptsOnCurrent((w) => w + 1);
          setTotalMistakes((m) => m + 1);
          setStreak(0);
          if (chosenTvIdx !== undefined) {
            setTvWrongChoiceIndices((prev) =>
              prev.includes(chosenTvIdx) ? prev : [...prev, chosenTvIdx]
            );
          }
          setFeedbackType('wrong');
          setFeedbackMsg(
            payload.feedback ||
              `${gradedMarks}/10 marks — refine your answer to earn more marks and climb higher!`
          );
          setLostMarksReason(payload.lostMarksReason || null);
          setSlipActive(true);
          scheduleTimeout(() => setSlipActive(false), 420);
          if (!tvMode && chosenTvIdx === undefined) {
            textareaRef.current?.focus();
          }
        }
      } finally {
        if (!timedOut) {
          const until = performance.now() + 2000;
          submitCooldownUntilRef.current = Math.max(submitCooldownUntilRef.current, until);
          setSubmitCooldownSec(
            Math.max(1, Math.ceil((submitCooldownUntilRef.current - performance.now()) / 1000))
          );
        }
        setIsGrading(false);
      }
    },
    [
      phase,
      isGrading,
      activeQuestion,
      answerText,
      bestMarksOnCurrent,
      chapterModel,
      lockMarksAndClimb,
      scheduleTimeout,
      tvMode,
    ]
  );

  // Keep latest submit callback fresh for countdown timer expiration
  useEffect(() => {
    latestSubmitRef.current = (timedOut?: boolean) => {
      void handleSubmitSubjective(Boolean(timedOut));
    };
  }, [handleSubmitSubjective]);

  const effectiveTotalQuestions = phase === 'MENU' ? plannedQuestionCount : Math.max(1, totalSteps);
  const maxTotalMarks = Math.max(1, effectiveTotalQuestions * MAX_MARKS_PER_QUESTION);
  const climberPos = getTrailPoint(animatedProgress);
  const currentAltitude = Math.round(animatedProgress * SUMMIT_ALTITUDE_M);
  const isClimbingNow = phase === 'CLIMBING';
  const climbStrideBob = isClimbingNow ? Math.abs(Math.sin(animatedProgress * 180)) * -5 : 0;

  const fullTrailPath = useMemo(() => {
    return TRAIL_WAYPOINTS.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  }, []);

  const climbedPath = useMemo(() => {
    if (animatedProgress <= 0) {
      return `M ${TRAIL_WAYPOINTS[0].x} ${TRAIL_WAYPOINTS[0].y}`;
    }
    const segCount = TRAIL_WAYPOINTS.length - 1;
    const scaled = animatedProgress * segCount;
    const wholeSegs = Math.min(segCount - 1, Math.floor(scaled));
    const points: string[] = [`M ${TRAIL_WAYPOINTS[0].x} ${TRAIL_WAYPOINTS[0].y}`];
    for (let i = 1; i <= wholeSegs; i++) {
      points.push(`L ${TRAIL_WAYPOINTS[i].x} ${TRAIL_WAYPOINTS[i].y}`);
    }
    points.push(`L ${climberPos.x.toFixed(1)} ${climberPos.y.toFixed(1)}`);
    return points.join(' ');
  }, [animatedProgress, climberPos]);

  const footholdMarkers = useMemo(() => {
    const count = Math.max(6, Math.min(effectiveTotalQuestions, 28));
    const list: Array<{ x: number; y: number; reached: boolean; index: number }> = [];
    for (let i = 1; i <= count; i++) {
      const ratio = i / count;
      const pt = getTrailPoint(ratio);
      list.push({
        x: pt.x,
        y: pt.y,
        reached: animatedProgress >= ratio - 0.002,
        index: i,
      });
    }
    return list;
  }, [effectiveTotalQuestions, animatedProgress]);

  const currentQ = activeQuestion;
  const tvMcqOptions = useMemo(() => {
    if (!tvMode || !currentQ) return [];
    return buildTvMcqChoicesForQuestion(currentQ, course);
  }, [tvMode, currentQ, course]);
  const showDisasterEffects =
    Boolean(activeDisaster) &&
    (phase === 'GENERATING_NEXT' ||
      phase === 'ZOOMING_IN' ||
      phase === 'QUESTION' ||
      phase === 'RESULT_PAUSE');
  const timerPercent = isTimedMode
    ? Math.max(0, Math.min(100, Math.round((timeLeft / Math.max(1, currentQuestionDurationSec)) * 100)))
    : 100;

  return (
    <div
      onPointerDown={() => {
        if (ambienceEnabled && !soundMuted) {
          startMountainAmbience(animatedProgress, skyCycleRef.current);
        }
      }}
      className={`fixed inset-0 z-50 flex flex-col overflow-hidden select-none mc-theme-fade ${
        isLight ? 'bg-sky-100 text-slate-900' : 'bg-slate-950 text-white'
      }`}
    >
      {/* FULL-SCREEN MOUNTAIN WORLD LAYER */}
      <div
        className={`absolute inset-0 ${
          showDisasterEffects && activeDisaster?.type === 'earthquake' ? 'mc-quake-shake' : ''
        }`}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 1200 720"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
          style={
            {
              '--mc-pine-dark': initialSky.pineDark,
              '--mc-pine-mid': initialSky.pineMid,
              '--mc-pine-light': initialSky.pineLight,
              '--mc-distant-1': initialSky.distantRange1,
              '--mc-distant-2': initialSky.distantRange2,
              '--mc-lit-top': initialSky.mountainLitTop,
              '--mc-lit-bot': initialSky.mountainLitBot,
              '--mc-shade-bot': initialSky.mountainShadeBot,
            } as React.CSSProperties
          }
          role="img"
          aria-label={`Full-screen mountain climb showing climber at ${currentAltitude} meters out of ${SUMMIT_ALTITUDE_M} meters`}
        >
          <defs>
            <linearGradient id="fsAlpineSky" x1="0" y1="0" x2="0" y2="1">
              <stop ref={bindSkyRef('stopSkyTop')} offset="0%" stopColor={initialSky.skyTop} />
              <stop ref={bindSkyRef('stopSkyMid')} offset="38%" stopColor={initialSky.skyMid} />
              <stop ref={bindSkyRef('stopSkyLow')} offset="72%" stopColor={initialSky.skyLow} />
              <stop
                ref={bindSkyRef('stopSkyHorizon')}
                offset="100%"
                stopColor={initialSky.skyHorizon}
              />
            </linearGradient>
            <linearGradient id="fsMountainLit" x1="0" y1="0" x2="0.7" y2="1">
              <stop
                ref={bindSkyRef('stopLitTop')}
                offset="0%"
                stopColor={initialSky.mountainLitTop}
              />
              <stop
                ref={bindSkyRef('stopLitMid')}
                offset="55%"
                stopColor={initialSky.mountainLitMid}
              />
              <stop
                ref={bindSkyRef('stopLitBot')}
                offset="100%"
                stopColor={initialSky.mountainLitBot}
              />
            </linearGradient>
            <linearGradient id="fsMountainShade" x1="0" y1="0" x2="1" y2="1">
              <stop
                ref={bindSkyRef('stopShadeTop')}
                offset="0%"
                stopColor={initialSky.mountainShadeTop}
              />
              <stop
                ref={bindSkyRef('stopShadeBot')}
                offset="100%"
                stopColor={initialSky.mountainShadeBot}
              />
            </linearGradient>
            <linearGradient id="fsSnowCap" x1="0" y1="0" x2="0" y2="1">
              <stop ref={bindSkyRef('stopSnowTop')} offset="0%" stopColor={initialSky.snowTop} />
              <stop ref={bindSkyRef('stopSnowBot')} offset="100%" stopColor={initialSky.snowBot} />
            </linearGradient>
            <radialGradient id="fsHorizonGlow" cx="50%" cy="68%" r="55%">
              <stop
                ref={bindSkyRef('stopHorizon0')}
                offset="0%"
                stopColor={initialSky.horizonGlowColor}
                stopOpacity={initialSky.dawnSunsetGlow * 0.65}
              />
              <stop
                ref={bindSkyRef('stopHorizon1')}
                offset="100%"
                stopColor={initialSky.horizonGlowColor}
                stopOpacity="0"
              />
            </radialGradient>
            <radialGradient id="fsSunCorona" cx="50%" cy="50%" r="50%">
              <stop
                ref={bindSkyRef('stopSunCorona0')}
                offset="0%"
                stopColor={initialSky.sun.color}
                stopOpacity="0.95"
              />
              <stop
                ref={bindSkyRef('stopSunCorona1')}
                offset="35%"
                stopColor={initialSky.sun.coronaColor}
                stopOpacity="0.45"
              />
              <stop
                ref={bindSkyRef('stopSunCorona2')}
                offset="100%"
                stopColor={initialSky.sun.coronaColor}
                stopOpacity="0"
              />
            </radialGradient>
            <radialGradient id="fsMoonHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#E0E7FF" stopOpacity="0.48" />
              <stop offset="50%" stopColor="#A5B4FC" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="fsSummitHalo" cx="50%" cy="50%" r="50%">
              <stop
                ref={bindSkyRef('stopSummitHalo0')}
                offset="0%"
                stopColor="#FBBF24"
                stopOpacity={0.28 + initialSky.nightAmount * 0.25}
              />
              <stop offset="100%" stopColor="#FBBF24" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="fsCampfireGlow" cx="50%" cy="50%" r="50%">
              <stop
                ref={bindSkyRef('stopCampfire0')}
                offset="0%"
                stopColor="#FB923C"
                stopOpacity={0.55 * initialSky.campfireIntensity}
              />
              <stop
                ref={bindSkyRef('stopCampfire1')}
                offset="60%"
                stopColor="#EA580C"
                stopOpacity={0.18 * initialSky.campfireIntensity}
              />
              <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="fsHeadlampBeam" x1="0" y1="0.5" x2="1" y2="0.5">
              <stop
                ref={bindSkyRef('stopHeadlamp0')}
                offset="0%"
                stopColor="#FEF08A"
                stopOpacity={0.44 * initialSky.headlampOpacity}
              />
              <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="fsBrookWater" x1="0" y1="0" x2="0" y2="1">
              <stop
                ref={bindSkyRef('stopBrook0')}
                offset="0%"
                stopColor={initialSky.isLightMode ? '#BAE6FD' : '#38BDF8'}
                stopOpacity="0.74"
              />
              <stop
                ref={bindSkyRef('stopBrook1')}
                offset="100%"
                stopColor={initialSky.isLightMode ? '#38BDF8' : '#0284C7'}
                stopOpacity="0.48"
              />
            </linearGradient>
          </defs>

          {/* Dynamic Day -> Sunset -> Night -> Dawn Sky */}
          <rect x="-120" y="-80" width="1440" height="880" fill="url(#fsAlpineSky)" />

          {/* Warm Dawn / Sunset Horizon Atmospheric Glow */}
          <ellipse
            ref={bindSkyRef('horizonGlowEllipse')}
            cx="600"
            cy="405"
            rx="680"
            ry="220"
            fill="url(#fsHorizonGlow)"
            opacity={initialSky.dawnSunsetGlow > 0.005 ? 1 : 0}
          />

          {/* Crisp Twinkling Alpine Starfield (fades in smoothly during Sunset & Night) */}
          <g ref={bindSkyRef('starsGroup')} fill="#E2E8F0" opacity={initialSky.starOpacity}>
            <circle cx="95" cy="84" r="1.4" className="mc-star" />
            <circle cx="155" cy="148" r="1.1" className="mc-star" style={{ animationDelay: '0.8s' }} />
            <circle cx="245" cy="112" r="1.6" className="mc-star" style={{ animationDelay: '1.6s' }} />
            <circle cx="330" cy="54" r="1.3" className="mc-star" style={{ animationDelay: '0.4s' }} />
            <circle cx="385" cy="138" r="1.8" className="mc-star" style={{ animationDelay: '2.1s' }} />
            <circle cx="485" cy="78" r="1.2" className="mc-star" style={{ animationDelay: '1.1s' }} />
            <circle cx="545" cy="42" r="1.5" fill="#FDE68A" className="mc-star" style={{ animationDelay: '2.5s' }} />
            <circle cx="715" cy="64" r="1.7" fill="#FDE68A" className="mc-star" style={{ animationDelay: '0.6s' }} />
            <circle cx="795" cy="126" r="1.2" className="mc-star" style={{ animationDelay: '1.9s' }} />
            <circle cx="880" cy="88" r="1.5" className="mc-star" style={{ animationDelay: '0.3s' }} />
            <circle cx="965" cy="142" r="1.4" className="mc-star" style={{ animationDelay: '2.4s' }} />
            <circle cx="1035" cy="72" r="1.8" className="mc-star" style={{ animationDelay: '1.3s' }} />
            <circle cx="1115" cy="155" r="1.2" className="mc-star" style={{ animationDelay: '2.9s' }} />
            <circle cx="72" cy="212" r="1.3" className="mc-star" style={{ animationDelay: '1.5s' }} />
            <circle cx="1145" cy="220" r="1.3" className="mc-star" style={{ animationDelay: '0.9s' }} />
          </g>

          {/* Celestial Body 1: Glowing Sun gliding at 60+ FPS & setting behind distant ridge */}
          <g
            ref={bindSkyRef('sunGroup')}
            transform={`translate(${initialSky.sun.x.toFixed(2)}, ${initialSky.sun.y.toFixed(2)})`}
            opacity={initialSky.sun.opacity}
          >
            <g className="mc-celestial-pulse">
              <circle cx="0" cy="0" r="90" fill="url(#fsSunCorona)" />
              <circle
                ref={bindSkyRef('sunHaloMid')}
                cx="0"
                cy="0"
                r="32"
                fill={initialSky.sun.coronaColor}
                opacity="0.42"
              />
              <circle
                ref={bindSkyRef('sunDisc')}
                cx="0"
                cy="0"
                r="24"
                fill={initialSky.sun.color}
              />
              <circle cx="-6" cy="-6" r="8" fill="#FFFFFF" opacity="0.55" />
            </g>
          </g>

          {/* Celestial Body 2: Glowing Moon rising smoothly at 60+ FPS & setting before dawn */}
          <g
            ref={bindSkyRef('moonGroup')}
            transform={`translate(${initialSky.moon.x.toFixed(2)}, ${initialSky.moon.y.toFixed(2)})`}
            opacity={initialSky.moon.opacity}
          >
            <g className="mc-celestial-pulse">
              <circle cx="0" cy="0" r="80" fill="url(#fsMoonHalo)" />
              <circle cx="0" cy="0" r="22" fill="#F1F5F9" />
              <circle cx="-6" cy="-5" r="4.5" fill="#CBD5E1" opacity="0.6" />
              <circle cx="7" cy="4" r="3.2" fill="#CBD5E1" opacity="0.5" />
              <circle cx="-2" cy="8" r="2.2" fill="#94A3B8" opacity="0.45" />
              <circle cx="-6" cy="-6" r="19" fill="#FFFFFF" opacity="0.16" />
            </g>
          </g>

          {/* Soft 60fps Multi-Layer Drifting Clouds */}
          <g
            ref={bindSkyRef('cloudsGroup')}
            fill={initialSky.cloudColor}
            opacity={initialSky.cloudOpacity}
          >
            <g className="mc-cloud-drift-1">
              <ellipse cx="140" cy="142" rx="74" ry="18" />
              <ellipse cx="182" cy="134" rx="52" ry="20" />
              <ellipse cx="105" cy="146" rx="44" ry="14" />
            </g>
            <g className="mc-cloud-drift-2">
              <ellipse cx="160" cy="212" rx="92" ry="20" />
              <ellipse cx="215" cy="202" rx="64" ry="22" />
              <ellipse cx="115" cy="215" rx="54" ry="15" />
            </g>
            <g className="mc-cloud-drift-3">
              <ellipse cx="150" cy="285" rx="82" ry="16" opacity="0.72" />
              <ellipse cx="198" cy="278" rx="55" ry="18" opacity="0.72" />
            </g>
            <g className="mc-cloud-drift-4">
              <ellipse cx="135" cy="96" rx="58" ry="13" opacity="0.62" />
              <ellipse cx="176" cy="91" rx="40" ry="14" opacity="0.62" />
            </g>
          </g>

          {/* Distant Soaring Alpine Birds (Daylight & Dawn) */}
          <g
            ref={bindSkyRef('birdsGroup')}
            stroke={initialSky.isLightMode ? '#1E293B' : '#CBD5E1'}
            strokeWidth="1.7"
            fill="none"
            strokeLinecap="round"
            opacity={initialSky.birdOpacity * 0.72}
          >
            <g className="mc-bird">
              <path d="M 215 178 Q 222 171 229 178 Q 236 171 243 178" />
              <path d="M 255 194 Q 260 189 265 194 Q 270 189 275 194" />
            </g>
            <g className="mc-bird" style={{ animationDelay: '-3.8s' }}>
              <path d="M 910 156 Q 916 150 922 156 Q 928 150 934 156" />
            </g>
          </g>

          {/* Summit Glow Halo */}
          <circle cx="600" cy="96" r="145" fill="url(#fsSummitHalo)" />

          {/* Distant Mountain Range Silhouettes (Sun & Moon set naturally behind these!) */}
          <polygon
            points="-80,720 -80,470 110,330 280,455 465,270 630,425 815,255 1010,430 1280,305 1280,720"
            fill="var(--mc-distant-1)"
            opacity="0.88"
          />
          <polygon
            points="-80,720 40,515 220,395 405,520 600,320 795,485 985,355 1280,490 1280,720"
            fill="var(--mc-distant-2)"
            opacity="0.92"
          />

          {/* MAIN MOUNTAIN MASSIF */}
          <polygon points="40,720 600,82 600,720" fill="url(#fsMountainLit)" />
          <polygon points="600,82 1160,720 600,720" fill="url(#fsMountainShade)" />

          {/* Rock Ridges & Cliff Facets */}
          <polygon points="600,82 470,295 600,365" fill="var(--mc-lit-top)" opacity="0.45" />
          <polygon points="600,365 375,540 600,625" fill="var(--mc-lit-bot)" opacity="0.52" />
          <polygon points="600,82 745,285 600,365" fill="var(--mc-shade-bot)" opacity="0.45" />
          <polygon points="600,365 860,520 600,625" fill="var(--mc-shade-bot)" opacity="0.55" />

          {/* Gentle Alpine Stream cascading near Base Camp left slope */}
          <g>
            <path
              d="M 188 532 Q 165 568 178 606 Q 190 645 162 720 L 184 720 Q 210 645 198 604 Q 186 568 202 532 Z"
              fill="url(#fsBrookWater)"
            />
            <g stroke="#E0F2FE" strokeWidth="1.6" strokeLinecap="round" fill="none">
              <path d="M 188 552 Q 180 564 185 574" className="mc-brook-ripple" />
              <path
                d="M 186 592 Q 193 606 184 618"
                className="mc-brook-ripple"
                style={{ animationDelay: '-0.85s' }}
              />
              <path
                d="M 182 638 Q 174 652 178 666"
                className="mc-brook-ripple"
                style={{ animationDelay: '-1.65s' }}
              />
            </g>
          </g>

          {/* Subtle Crag Lines for Scale When Zoomed In */}
          <g
            ref={bindSkyRef('cragsGroup')}
            stroke={initialSky.isLightMode ? '#E2E8F0' : '#94A3B8'}
            strokeWidth="1.4"
            opacity="0.28"
            fill="none"
          >
            <polyline points="260,590 340,555 410,575" />
            <polyline points="695,450 770,415 845,445" />
            <polyline points="390,340 465,308 530,330" />
            <polyline points="625,220 695,196 755,215" />
          </g>

          {/* Gentle Animated Wind Wisps & Mountain Breeze Ribbons */}
          <g
            ref={bindSkyRef('windGroup')}
            fill="none"
            stroke={initialSky.isLightMode ? '#FFFFFF' : '#E0F2FE'}
            strokeLinecap="round"
            opacity={0.34}
          >
            <g className="mc-wind-wisp">
              <path d="M 320 215 Q 380 202 440 214 T 540 206" strokeWidth="2.2" />
              <path d="M 355 228 Q 410 218 465 227" strokeWidth="1.4" />
            </g>
            <g className="mc-wind-wisp" style={{ animationDelay: '-4.2s' }}>
              <path d="M 540 340 Q 615 326 690 338 T 795 330" strokeWidth="2" />
            </g>
            <g className="mc-wind-wisp" style={{ animationDelay: '-7.1s' }}>
              <path d="M 410 130 Q 470 118 530 128 T 635 122" strokeWidth="2.4" />
            </g>
          </g>

          {/* Snow Cap & Upper Glacier */}
          <polygon
            points="600,82 462,238 518,224 562,254 612,226 672,250 732,232"
            fill="url(#fsSnowCap)"
          />
          <polygon
            ref={bindSkyRef('snowShadePoly')}
            points="600,82 612,226 672,250 732,232"
            fill="#94A3B8"
            opacity={initialSky.isLightMode ? 0.28 : 0.44}
          />

          {/* Foothills Snow Patches */}
          <polygon points="405,365 445,325 480,360 440,375" fill="#F8FAFC" opacity="0.32" />
          <polygon points="735,340 780,305 820,345 770,355" fill="#E2E8F0" opacity="0.25" />

          {/* Lush Foothill Meadow Floor */}
          <path
            d="M -60 720 Q 160 662 390 704 Q 600 688 830 705 Q 1040 662 1260 720 Z"
            fill="var(--mc-pine-dark)"
            opacity="0.9"
          />

          {/* Swaying Multi-Tier Alpine Pine Trees, Shrubs, Grass & Wildflowers */}
          {/* Left Meadow Pine Grove */}
          <g className="mc-sway-soft" style={{ animationDelay: '0s' }}>
            <polygon points="62,705 84,630 106,705" fill="var(--mc-pine-dark)" />
            <polygon points="68,672 84,615 100,672" fill="var(--mc-pine-mid)" />
          </g>
          <g className="mc-sway-soft" style={{ animationDelay: '-1.6s' }}>
            <polygon points="104,708 128,618 152,708" fill="var(--mc-pine-mid)" />
            <polygon points="110,668 128,598 146,668" fill="var(--mc-pine-light)" />
          </g>
          <g className="mc-sway-soft" style={{ animationDelay: '-3.1s' }}>
            <polygon points="146,698 170,624 194,698" fill="var(--mc-pine-dark)" />
            <polygon points="152,664 170,606 188,664" fill="var(--mc-pine-mid)" />
          </g>
          <g className="mc-sway-soft" style={{ animationDelay: '-0.8s' }}>
            <polygon points="184,708 208,632 232,708" fill="var(--mc-pine-mid)" />
            <polygon points="190,674 208,616 226,674" fill="var(--mc-pine-light)" />
          </g>
          <g className="mc-sway-soft" style={{ animationDelay: '-2.2s' }}>
            <polygon points="218,708 238,650 258,708" fill="var(--mc-pine-dark)" />
          </g>

          {/* Timberline Switchback Alpine Pines & Bushes */}
          <g className="mc-sway-soft" style={{ animationDelay: '-1.2s' }}>
            <polygon points="854,568 869,525 884,568" fill="var(--mc-pine-dark)" />
            <polygon points="859,545 869,512 879,545" fill="var(--mc-pine-mid)" />
            <polygon points="882,572 895,536 908,572" fill="var(--mc-pine-mid)" />
          </g>
          <g className="mc-sway-soft" style={{ animationDelay: '-2.8s' }}>
            <polygon points="304,475 316,442 328,475" fill="var(--mc-pine-dark)" />
            <polygon points="325,478 335,450 345,478" fill="var(--mc-pine-mid)" />
          </g>

          {/* Right Meadow Pine Grove */}
          <g className="mc-sway-soft" style={{ animationDelay: '-1.9s' }}>
            <polygon points="948,704 974,622 1000,704" fill="var(--mc-pine-dark)" />
            <polygon points="955,668 974,602 993,668" fill="var(--mc-pine-mid)" />
          </g>
          <g className="mc-sway-soft" style={{ animationDelay: '-0.4s' }}>
            <polygon points="990,708 1016,635 1042,708" fill="var(--mc-pine-mid)" />
            <polygon points="996,674 1016,616 1036,674" fill="var(--mc-pine-light)" />
          </g>
          <g className="mc-sway-soft" style={{ animationDelay: '-3.5s' }}>
            <polygon points="1038,705 1062,616 1086,705" fill="var(--mc-pine-dark)" />
            <polygon points="1044,668 1062,598 1080,668" fill="var(--mc-pine-light)" />
          </g>
          <g className="mc-sway-soft" style={{ animationDelay: '-1.1s' }}>
            <polygon points="1085,708 1110,636 1135,708" fill="var(--mc-pine-mid)" />
          </g>

          {/* Swaying Alpine Grass Blades, Bushes & Wildflowers */}
          <g>
            {[
              { x: 118, y: 702, color: '#FDE047', delay: '0s' },
              { x: 205, y: 704, color: '#F472B6', delay: '-1.1s' },
              { x: 332, y: 696, color: '#FDE047', delay: '-2.3s' },
              { x: 368, y: 702, color: '#A78BFA', delay: '-0.6s' },
              { x: 432, y: 705, color: '#38BDF8', delay: '-1.8s' },
              { x: 760, y: 704, color: '#F472B6', delay: '-2.7s' },
              { x: 822, y: 698, color: '#FDE047', delay: '-0.9s' },
              { x: 912, y: 703, color: '#A78BFA', delay: '-1.5s' },
              { x: 1018, y: 704, color: '#FDE047', delay: '-2.1s' },
            ].map((plant, idx) => (
              <g
                key={idx}
                transform={`translate(${plant.x}, ${plant.y})`}
                className="mc-sway-gentle"
                style={{ animationDelay: plant.delay }}
              >
                <path
                  d="M 0 0 Q -5 -12 -8 -18 M 0 0 Q 1 -14 0 -21 M 0 0 Q 6 -11 9 -17"
                  stroke="var(--mc-pine-light)"
                  strokeWidth="2"
                  fill="none"
                  strokeLinecap="round"
                />
                <circle cx="-8" cy="-18" r="2.6" fill={plant.color} />
                <circle cx="0" cy="-21" r="2.8" fill={plant.color} />
                <circle cx="9" cy="-17" r="2.4" fill={plant.color} />
              </g>
            ))}
          </g>

          {/* Base Camp Orange Tent + Animated Cozy Campfire */}
          <g>
            <polygon points="240,655 268,616 296,655" fill="#F59E0B" />
            <polygon points="268,616 296,655 278,655" fill="#D97706" />
            <polygon points="262,655 268,636 274,655" fill="#78350F" />

            <g transform="translate(314, 654)">
              <circle cx="0" cy="-4" r="32" fill="url(#fsCampfireGlow)" />
              <line x1="-8" y1="2" x2="8" y2="-2" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />
              <line x1="-7" y1="-2" x2="8" y2="2" stroke="#451A03" strokeWidth="3" strokeLinecap="round" />
              <g
                ref={bindSkyRef('campfireFlickerGroup')}
                className="mc-campfire-flicker"
                opacity={Math.max(0.25, initialSky.campfireIntensity)}
              >
                <path d="M -5 0 C -6 -9, -1 -14, 0 -18 C 2 -13, 6 -9, 5 0 Z" fill="#F97316" />
                <path d="M -3 0 C -3 -6, 0 -10, 0 -13 C 1 -9, 3 -6, 3 0 Z" fill="#FDE047" />
              </g>
              <circle cx="-6" cy="3" r="2.2" fill="#64748B" />
              <circle cx="0" cy="4" r="2.4" fill="#475569" />
              <circle cx="6" cy="3" r="2.2" fill="#64748B" />
            </g>
          </g>

          {/* Floating Fireflies (Night/Sunset) */}
          <g ref={bindSkyRef('fireflyMotesGroup')} opacity={initialSky.fireflyOpacity * 0.92}>
            {[
              { x: 138, y: 615, delay: '0s' },
              { x: 222, y: 632, delay: '-1.4s' },
              { x: 304, y: 608, delay: '-2.7s' },
              { x: 382, y: 652, delay: '-0.9s' },
              { x: 878, y: 518, delay: '-2.1s' },
              { x: 966, y: 618, delay: '-3.5s' },
              { x: 1054, y: 634, delay: '-1.8s' },
              { x: 818, y: 658, delay: '-4.2s' },
            ].map((mote, i) => (
              <circle
                key={i}
                cx={mote.x}
                cy={mote.y}
                r={2.5}
                fill="#FDE047"
                className="mc-firefly"
                style={{ animationDelay: mote.delay }}
              />
            ))}
          </g>

          {/* Sunbeam Pollen Motes (Daytime/Dawn) */}
          <g ref={bindSkyRef('pollenMotesGroup')} opacity={initialSky.pollenOpacity * 0.68}>
            {[
              { x: 162, y: 605, delay: '-0.5s' },
              { x: 254, y: 642, delay: '-2.2s' },
              { x: 344, y: 598, delay: '-1.1s' },
              { x: 422, y: 662, delay: '-3.4s' },
              { x: 856, y: 528, delay: '-1.7s' },
              { x: 940, y: 626, delay: '-2.9s' },
              { x: 1030, y: 644, delay: '-0.8s' },
            ].map((mote, i) => (
              <circle
                key={i}
                cx={mote.x}
                cy={mote.y}
                r={2.0}
                fill="#FEF9C3"
                className="mc-firefly"
                style={{ animationDelay: mote.delay }}
              />
            ))}
          </g>

          {/* Summit Flag at Peak */}
          <g transform="translate(600, 82)">
            <line
              ref={bindSkyRef('summitPole')}
              x1="0"
              y1="0"
              x2="0"
              y2="-52"
              stroke={initialSky.isLightMode ? '#1E293B' : '#F8FAFC'}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <motion.polygon
              points="2,-50 42,-39 2,-26"
              fill={phase === 'SUMMIT' && animatedProgress >= 0.85 ? '#10B981' : '#F59E0B'}
              animate={{ skewY: [0, 5, 0, -4, 0] }}
              transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
            />
          </g>

          {/* Planned Trail Route (Dashed Slate) */}
          <path
            ref={bindSkyRef('plannedTrail')}
            d={fullTrailPath}
            fill="none"
            stroke={initialSky.isLightMode ? '#E2E8F0' : '#CBD5E1'}
            strokeWidth="4"
            strokeDasharray="10 10"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={initialSky.isLightMode ? 0.65 : 0.38}
          />

          {/* Climbed Rope Line (Glowing Emerald) */}
          <path
            d={climbedPath}
            fill="none"
            stroke="#10B981"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* World Altitude Waypoint Labels */}
          <g
            ref={bindSkyRef('waypointLabels')}
            fontSize="13"
            fontFamily="monospace"
            fill={initialSky.isLightMode ? '#FFFFFF' : '#E2E8F0'}
            opacity="0.88"
          >
            <text x="155" y="640">BASE CAMP · 0m</text>
            <text x="845" y="553">TIMBERLINE · 800m</text>
            <text x="815" y="369">MID RIDGE · 2,400m</text>
            <text x="735" y="191">SNOWLINE · 4,000m</text>
            <text x="615" y="64" fill="#FDE68A" fontWeight="bold">
              SUMMIT · {SUMMIT_ALTITUDE_M.toLocaleString()}m
            </text>
          </g>

          {/* Foothold Pitons / Checkpoints */}
          {footholdMarkers.map((pt) => (
            <circle
              key={pt.index}
              cx={pt.x}
              cy={pt.y}
              r={pt.reached ? 5.5 : 4}
              fill={pt.reached ? '#34D399' : '#0F172A'}
              stroke={pt.reached ? '#ECFDF5' : '#94A3B8'}
              strokeWidth="2"
            />
          ))}

          {/* MAIN CHARACTER: Detailed Animated Mountaineer (with calm idle breathing & night headlamp) */}
          <g
            transform={`translate(${climberPos.x.toFixed(2)}, ${(
              climberPos.y +
              climbStrideBob +
              (slipActive ? 8 : 0)
            ).toFixed(2)}) rotate(${slipActive ? -8 : 0})`}
          >
            <ellipse cx="0" cy="4" rx="15" ry="4.5" fill="#020617" opacity="0.45" />

            <g className={isClimbingNow ? undefined : 'mc-climber-breathe'}>
              <g transform={`scale(${climberPos.facingRight ? 1.32 : -1.32}, 1.32)`}>
                {/* Headlamp beam gently shines during sunset/night/dawn */}
                <g ref={bindSkyRef('headlampGroup')} opacity={initialSky.headlampOpacity}>
                  <polygon points="7,-37 64,-52 64,-22" fill="url(#fsHeadlampBeam)" />
                </g>

                {/* Fluttering Mountain Scarf */}
                <path
                  d="M -4 -30 Q -12 -28 -16 -25"
                  stroke="#EF4444"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  fill="none"
                  className="mc-sway-gentle"
                />

                {/* Backpack */}
                <rect
                  x="-13"
                  y="-28"
                  width="9"
                  height="15"
                  rx="3"
                  fill="#0EA5E9"
                  stroke="#0369A1"
                  strokeWidth="1"
                />
                <rect x="-12" y="-26" width="7" height="4.5" rx="1" fill="#38BDF8" />
                <ellipse cx="-8.5" cy="-29" rx="4.5" ry="2.2" fill="#F59E0B" />

                {/* Legs & Crampon Boots */}
                <line
                  x1="-2"
                  y1="-12"
                  x2={isClimbingNow ? -7 : -5}
                  y2="-1"
                  stroke="#1E293B"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
                <line
                  x1="3"
                  y1="-12"
                  x2={isClimbingNow ? 8 : 6}
                  y2="-2"
                  stroke="#0F172A"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
                <ellipse cx={isClimbingNow ? -7 : -5} cy="0" rx="3.8" ry="2.2" fill="#78350F" />
                <ellipse cx={isClimbingNow ? 8 : 6} cy="-1" rx="3.8" ry="2.2" fill="#78350F" />

                {/* Insulated Alpine Jacket */}
                <rect
                  x="-6.5"
                  y="-29"
                  width="13"
                  height="18"
                  rx="4"
                  fill="#F97316"
                  stroke="#C2410C"
                  strokeWidth="1"
                />
                <line x1="-6" y1="-15" x2="6" y2="-15" stroke="#FDE047" strokeWidth="1.6" />

                {/* Climbing Arm + Ice Axe */}
                <line
                  x1="4"
                  y1="-24"
                  x2="13"
                  y2={isClimbingNow ? -23 : -18}
                  stroke="#EA580C"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                />
                <line
                  x1="13"
                  y1={isClimbingNow ? -34 : -29}
                  x2="13"
                  y2="-2"
                  stroke="#E2E8F0"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d={isClimbingNow ? 'M 8 -34 L 17 -34 L 21 -30' : 'M 8 -29 L 17 -29 L 21 -25'}
                  fill="none"
                  stroke="#CBD5E1"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                />

                {/* Head & Helmet */}
                <circle cx="0" cy="-35" r="6.2" fill="#FDE68A" />
                <path
                  d="M -7 -36 C -7 -43.5, 7 -43.5, 7 -36 Z"
                  fill="#FACC15"
                  stroke="#CA8A04"
                  strokeWidth="1"
                />
                <rect x="4" y="-39.5" width="4" height="2.8" rx="1" fill="#FEF9C3" />
                <circle cx="3.2" cy="-34.2" r="1.1" fill="#0F172A" />
              </g>
            </g>

            {/* Altitude Tag Above Climber */}
            <g transform="translate(0, -64)">
              <rect
                x="-32"
                y="-13"
                width="64"
                height="19"
                rx="6"
                fill={slipActive ? '#BE123C' : '#065F46'}
                stroke={slipActive ? '#FDA4AF' : '#6EE7B7'}
                strokeWidth="1.2"
              />
              <text
                x="0"
                y="0"
                textAnchor="middle"
                fontSize="10.5"
                fontFamily="monospace"
                fontWeight="bold"
                fill="#FFFFFF"
              >
                {currentAltitude}m
              </text>
            </g>
          </g>

          {/* MOUNTAIN DISASTER HAZARD OVERLAYS */}
          {showDisasterEffects && activeDisaster?.type === 'landslide' && (
            <g opacity="0.92">
              {[
                { x: 470, y: 120, r: 10, delay: '0s' },
                { x: 540, y: 80, r: 14, delay: '-0.45s' },
                { x: 635, y: 135, r: 9, delay: '-0.9s' },
                { x: 705, y: 165, r: 12, delay: '-1.3s' },
                { x: 390, y: 210, r: 11, delay: '-0.7s' },
                { x: 760, y: 255, r: 13, delay: '-1.6s' },
              ].map((rock, idx) => (
                <g key={idx} className="mc-boulder-fall" style={{ animationDelay: rock.delay }}>
                  <polygon
                    points={`${rock.x},${rock.y - rock.r} ${rock.x + rock.r},${rock.y} ${rock.x + rock.r * 0.4},${rock.y + rock.r} ${rock.x - rock.r * 0.8},${rock.y + rock.r * 0.6} ${rock.x - rock.r},${rock.y - rock.r * 0.4}`}
                    fill="#78350F"
                    stroke="#F59E0B"
                    strokeWidth="1.2"
                  />
                </g>
              ))}
            </g>
          )}

          {showDisasterEffects && activeDisaster?.type === 'acid-rain' && (
            <g>
              <rect x="-100" y="-60" width="1400" height="840" fill="#65A30D" opacity="0.14" />
              <g stroke="#BEF264" strokeWidth="2.1" strokeLinecap="round">
                {[110, 210, 320, 440, 560, 680, 800, 920, 1040, 260, 500, 740].map((xPos, idx) => (
                  <line
                    key={idx}
                    x1={xPos}
                    y1={40 + (idx % 3) * 55}
                    x2={xPos - 14}
                    y2={74 + (idx % 3) * 55}
                    className="mc-acid-rain"
                    style={{ animationDelay: `${-(idx * 0.14)}s` }}
                  />
                ))}
              </g>
            </g>
          )}

          {showDisasterEffects && activeDisaster?.type === 'earthquake' && (
            <g stroke="#F59E0B" strokeWidth="2.4" fill="none" opacity="0.65">
              <polyline points="465,305 495,335 480,375 515,415" />
              <polyline points="725,295 695,335 715,380 680,425" />
              <polyline points="565,165 595,215 572,262" />
            </g>
          )}

          {showDisasterEffects && activeDisaster?.type === 'blizzard' && (
            <g>
              <rect x="-100" y="-60" width="1400" height="840" fill="#E0F2FE" opacity="0.16" />
              <g stroke="#F8FAFC" strokeWidth="2.4" strokeLinecap="round">
                {[90, 165, 240, 315, 395, 470, 545, 620].map((yPos, idx) => (
                  <g
                    key={idx}
                    className="mc-blizzard-gust"
                    style={{ animationDelay: `${-(idx * 0.22)}s` }}
                  >
                    <line x1="0" y1={yPos} x2="65" y2={yPos + 14} />
                    <circle cx="88" cy={yPos + 18} r="3" fill="#FFFFFF" stroke="none" />
                  </g>
                ))}
              </g>
            </g>
          )}
        </svg>

        {/* CENTER FLASHLIGHT BEAM & SUNSET-INTENSIFYING DARKNESS OVERLAY (DAY TIME CLIMB) */}
        <div
          ref={flashlightVignetteRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[5]"
          style={{
            opacity: 0,
            background:
              'radial-gradient(circle 220px at 50% 42%, rgba(254,249,195,0.03) 0%, rgba(2,6,23,0.48) 52%, rgba(0,0,0,0.97) 100%)',
          }}
        />
        <div
          ref={flashlightCoreRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[6]"
          style={{
            opacity: 0,
            background:
              'radial-gradient(circle 210px at 50% 42%, rgba(254,249,195,0.38) 0%, rgba(253,224,71,0.14) 48%, rgba(253,224,71,0) 76%)',
          }}
        />
        <div
          ref={nightBlackoutRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[68] bg-black"
          style={{ opacity: 0 }}
        />

        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b mc-theme-fade transition-opacity duration-700 ${
            isScenicMode || phase === 'NIGHT_BLACKOUT' ? 'opacity-0' : 'opacity-100'
          } ${isLight ? 'from-sky-900/20' : 'from-slate-950/80'} to-transparent`}
        />
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t mc-theme-fade transition-opacity duration-700 ${
            isScenicMode || phase === 'NIGHT_BLACKOUT' ? 'opacity-0' : 'opacity-100'
          } ${
            isLight ? 'from-slate-900/25 via-slate-900/10' : 'from-slate-950/85 via-slate-950/35'
          } to-transparent`}
        />
      </div>

      {/* RELAX / SCENIC VIEW FLOATING RESTORE CONTROL (visible quietly when UI is hidden) */}
      {isScenicMode && (
        <>
          <button
            type="button"
            onClick={() => setIsScenicMode(false)}
            title="Show controls & study interface (Esc)"
            className={`fixed top-4 right-4 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold backdrop-blur-md cursor-pointer transition-all duration-500 opacity-30 hover:opacity-100 focus-visible:opacity-100 shadow-sm mc-theme-fade ${
              isLight
                ? 'bg-white/85 border-slate-200/90 text-slate-800'
                : 'bg-slate-900/80 border-white/15 text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Show UI</span>
          </button>

          {showScenicHint && (
            <div
              className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl border text-xs font-medium backdrop-blur-md shadow-lg pointer-events-none mc-theme-fade ${
                isLight
                  ? 'bg-white/88 border-slate-200 text-slate-700'
                  : 'bg-slate-900/85 border-white/15 text-slate-200'
              }`}
            >
              Relax View · Press Esc or hover top-right to bring back controls
            </div>
          )}
        </>
      )}

      {/* TOP FLOATING HUD BAR */}
      <header
        aria-hidden={isScenicMode || phase === 'NIGHT_BLACKOUT'}
        className={`relative z-20 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 transition-all duration-500 ease-out ${
          isScenicMode || phase === 'NIGHT_BLACKOUT'
            ? 'opacity-0 -translate-y-2 pointer-events-none'
            : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            data-tv-back="true"
            onClick={() => {
              clearScheduledAnimations();
              stopMountainAmbience();
              onExitFullscreen();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold backdrop-blur-md mc-theme-fade-fast-hover cursor-pointer whitespace-nowrap shadow-sm ${
              isLight
                ? 'bg-white/88 border-slate-200/90 text-slate-800 hover:brightness-95'
                : 'bg-slate-900/80 border-white/15 text-white hover:brightness-110'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Chapter</span>
          </button>

          <div
            className={`hidden md:flex items-center gap-2 text-xs truncate px-2.5 py-1 rounded-lg border backdrop-blur-md mc-theme-fade ${
              isLight
                ? 'bg-white/75 border-slate-200/80 text-slate-600 shadow-sm'
                : 'bg-slate-900/45 border-white/10 text-slate-300'
            }`}
          >
            <span
              className={`font-semibold truncate max-w-[200px] mc-theme-fade ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              {course.title}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={`capitalize font-medium mc-theme-fade ${
                climbMode === 'daytime'
                  ? isLight
                    ? 'text-amber-700'
                    : 'text-amber-300'
                  : isLight
                  ? 'text-emerald-700'
                  : 'text-emerald-300'
              }`}
            >
              {climbMode === 'daytime'
                ? 'Day Time Climb · HARD'
                : targetDifficulty === 'mixed'
                ? 'Mixed AI Climb'
                : `${targetDifficulty} AI`}
            </span>
            {onOpenAcademicProfile && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenAcademicProfile}
                  title="Curriculum board standard active — click to edit in settings"
                  className={`inline-flex items-center gap-1 font-semibold cursor-pointer underline underline-offset-2 ${
                    isLight ? 'text-emerald-700 hover:text-emerald-800' : 'text-emerald-300 hover:text-emerald-200'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>{studentBoard || 'CBSE'} {studentClass || 'Class 10'}</span>
                </button>
              </>
            )}
            {attemptNumber > 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-semibold tabular-nums mc-theme-fade ${
                    isLight ? 'text-sky-700' : 'text-sky-300'
                  }`}
                >
                  {formatOrdinalAttempt(attemptNumber)} Attempt
                </span>
              </>
            )}
            {isTimedMode && climbMode !== 'daytime' && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-medium tabular-nums mc-theme-fade ${
                    isLight ? 'text-amber-700' : 'text-amber-300'
                  }`}
                >
                  {phase === 'QUESTION'
                    ? `Auto ${currentQuestionDurationSec}s Timer`
                    : 'Auto Timer'}
                </span>
              </>
            )}
          </div>
        </div>

        <div
          className={`flex items-center gap-2 sm:gap-3 text-xs font-mono tabular-nums border backdrop-blur-md rounded-xl px-3.5 py-1.5 mc-theme-fade shadow-sm ${
            isLight
              ? 'bg-white/88 border-slate-200/90 text-slate-800'
              : 'bg-slate-900/75 border-white/15 text-white'
          }`}
        >
          {climbMode === 'daytime' && phase !== 'MENU' && (
            <>
              <div
                className={`inline-flex items-center gap-1.5 font-bold ${
                  dayTimeRemainingSec <= 30
                    ? 'text-rose-500 animate-pulse'
                    : dayTimeRemainingSec <= 60
                    ? isLight
                      ? 'text-amber-700'
                      : 'text-amber-300'
                    : isLight
                    ? 'text-sky-700'
                    : 'text-sky-300'
                }`}
                title="Remaining daylight before nightfall"
              >
                <Timer className="w-3.5 h-3.5" />
                <span>{formatCountdownMMSS(dayTimeRemainingSec)}</span>
              </div>
              <span className={`mc-theme-fade ${isLight ? 'text-slate-300' : 'text-slate-600'}`}>|</span>
            </>
          )}

          <div>
            <span className={`mr-1.5 font-sans mc-theme-fade ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Alt
            </span>
            <span className={`font-bold mc-theme-fade ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
              {currentAltitude.toLocaleString()}m
            </span>
            <span className={`mc-theme-fade ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
              {' '}
              / {SUMMIT_ALTITUDE_M.toLocaleString()}m
            </span>
          </div>

          {phase !== 'MENU' && (
            <>
              <span className={`mc-theme-fade ${isLight ? 'text-slate-300' : 'text-slate-600'}`}>|</span>
              <div>
                <span className={`mr-1.5 font-sans mc-theme-fade ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Marks
                </span>
                <span className={`font-bold mc-theme-fade ${isLight ? 'text-sky-700' : 'text-sky-300'}`}>
                  {earnedMarks}/{maxTotalMarks}
                </span>
              </div>
              <span className={`hidden sm:inline mc-theme-fade ${isLight ? 'text-slate-300' : 'text-slate-600'}`}>
                |
              </span>
              <span
                className={`font-bold hidden sm:inline-flex items-center gap-1 mc-theme-fade ${
                  isLight ? 'text-amber-600' : 'text-amber-300'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                {streak}x
              </span>
              {christmasSeasonActive && (
                <>
                  <span className={`hidden sm:inline mc-theme-fade ${isLight ? 'text-slate-300' : 'text-slate-600'}`}>
                    |
                  </span>
                  <span
                    className={`hidden sm:inline-flex items-center gap-1 font-semibold tabular-nums mc-theme-fade ${
                      isClimbAfkPaused
                        ? isLight
                          ? 'text-amber-700'
                          : 'text-amber-300'
                        : isLight
                        ? 'text-rose-700'
                        : 'text-rose-300'
                    }`}
                    title="Active study timer counts toward Festive Antlers Holiday Quests (pauses automatically when idle or AFK)"
                  >
                    <Timer className="w-3.5 h-3.5 shrink-0" />
                    <span>{isClimbAfkPaused ? 'AFK Paused' : formattedClimbStudyTime}</span>
                  </span>
                </>
              )}
            </>
          )}

          <span className={`mc-theme-fade ${isLight ? 'text-slate-300' : 'text-slate-600'}`}>|</span>
          <div
            title={`${CURRENCY_NAME}: Earn more by staying on this tab in steady time · Hints cost ${HINT_COST_COINS} ${CURRENCY_SHORT}`}
            className={`inline-flex items-center gap-1 font-bold mc-theme-fade ${
              isLight ? 'text-amber-700' : 'text-amber-300'
            }`}
          >
            {isNewUi ? (
              <TrailCoinIcon size={16} className="w-4 h-4 shrink-0" />
            ) : (
              <Coins className="w-3.5 h-3.5 text-amber-500" />
            )}
            <span>{localCoins.toLocaleString()}</span>
            <span className="hidden xl:inline font-sans font-semibold">{CURRENCY_SHORT}</span>
          </div>

          {doubleRations.isActive ? (
            <span
              title="Double Rations active: 2x Trail Coins (0 XP boost)"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-sans text-[11px] font-bold ${
                isLight ? 'bg-amber-500/20 text-amber-900' : 'bg-amber-500/25 text-amber-200'
              }`}
            >
              <Timer className="w-3 h-3 shrink-0" />
              <span>2x · {doubleRations.remainingLabel}</span>
            </span>
          ) : doubleRations.charges > 0 && onActivateDoubleRations ? (
            <button
              type="button"
              disabled={doubleRationsBusy}
              onClick={() => {
                if (doubleRationsBusy) return;
                setDoubleRationsBusy(true);
                void onActivateDoubleRations().finally(() => setDoubleRationsBusy(false));
              }}
              title="Activate Double Rations: 2x Trail Coins for 20 min (0 XP boost)"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-sans text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                isLight
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-900'
                  : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200'
              }`}
            >
              <Timer className="w-3 h-3 shrink-0" />
              <span>{doubleRationsBusy ? '...' : `2x (${doubleRations.charges})`}</span>
            </button>
          ) : null}

          {/* Live Day/Night Cycle Indicator & Phase Stepper */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleCycleSkyPhase();
            }}
            title={`Sky: ${uiSky.phaseLabel} (${isLight ? 'Light Mode' : 'Dark Mode'}) — Click to advance time of day`}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md font-sans text-[11px] font-semibold mc-theme-fade-fast-hover cursor-pointer ${
              uiSky.phase === 'day'
                ? 'bg-amber-500/15 text-amber-800 hover:brightness-95'
                : uiSky.phase === 'sunset'
                ? isLight
                  ? 'bg-orange-500/18 text-orange-800 hover:brightness-95'
                  : 'bg-orange-500/20 text-orange-200 hover:brightness-110'
                : uiSky.phase === 'dawn'
                ? isLight
                  ? 'bg-rose-500/15 text-rose-700 hover:brightness-95'
                  : 'bg-rose-500/20 text-rose-200 hover:brightness-110'
                : 'bg-indigo-500/25 text-indigo-200 hover:brightness-110'
            }`}
          >
            {uiSky.phase === 'day' ? (
              <Sun className="w-3.5 h-3.5 text-amber-500" />
            ) : uiSky.phase === 'sunset' ? (
              <Sunset className="w-3.5 h-3.5 text-orange-400" />
            ) : uiSky.phase === 'dawn' ? (
              <Sunrise className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-indigo-300" />
            )}
            <span className="hidden lg:inline">
              {uiSky.phase === 'day'
                ? 'Light · Day'
                : uiSky.phase === 'night'
                ? 'Dark · Night'
                : uiSky.phaseLabel}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const next = !ambienceEnabled;
              setAmbienceEnabledState(next);
              setMountainAmbienceEnabled(next);
              if (next && !soundMuted) {
                startMountainAmbience(animatedProgress, skyCycleRef.current);
              } else {
                stopMountainAmbience();
              }
            }}
            title={
              ambienceEnabled
                ? 'Day & Night Nature & High-Altitude Wind Ambience: ON'
                : 'Day & Night Nature & High-Altitude Wind Ambience: OFF'
            }
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-sans text-[11px] font-semibold mc-theme-fade-fast-hover cursor-pointer ${
              ambienceEnabled && !soundMuted
                ? isLight
                  ? 'bg-emerald-500/15 text-emerald-800 hover:brightness-95'
                  : 'bg-emerald-500/20 text-emerald-200 hover:brightness-110'
                : isLight
                ? 'bg-slate-100/80 text-slate-600 hover:brightness-95'
                : 'bg-white/5 text-slate-300 hover:brightness-125'
            }`}
          >
            <Wind className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">
              {animatedProgress >= 0.45
                ? 'Alpine Wind'
                : uiSky.phase === 'day'
                ? 'Day Nature'
                : uiSky.phase === 'dawn'
                ? 'Dawn Birds'
                : 'Night Nature'}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowModelModal(true);
            }}
            title="Configure Local AI Models & In-Browser Mini-LLM"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-sans text-[11px] font-semibold mc-theme-fade-fast-hover cursor-pointer ${
              llmState.enabled && (llmState.status === 'ready' || llmState.status === 'loading_cache')
                ? isLight
                  ? 'bg-violet-500/15 text-violet-800 border border-violet-300 hover:brightness-95'
                  : 'bg-violet-500/25 text-violet-200 border border-violet-400/40 hover:brightness-110'
                : isLight
                ? 'bg-slate-100/80 text-slate-700 hover:brightness-95'
                : 'bg-white/5 text-slate-200 hover:brightness-125'
            }`}
          >
            <Cpu className={`w-3.5 h-3.5 mc-theme-fade ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
            <span className="hidden sm:inline">
              {llmState.enabled && (llmState.status === 'ready' || llmState.status === 'loading_cache')
                ? 'Mini-LLM'
                : 'AI Models'}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowSoundMixer((v) => !v);
            }}
            title="Customize Sounds & Mixer"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-sans text-[11px] font-semibold mc-theme-fade-fast-hover cursor-pointer ${
              showSoundMixer
                ? isLight
                  ? 'bg-sky-500/15 text-sky-800 hover:brightness-95'
                  : 'bg-sky-500/25 text-sky-200 hover:brightness-110'
                : isLight
                ? 'bg-slate-100/80 text-slate-700 hover:brightness-95'
                : 'bg-white/5 text-slate-200 hover:brightness-125'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Sounds</span>
          </button>

          {savedPreviousQuestions.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowPreviousModal(true);
              }}
              title="Open Previous Questions to inspect or test anytime (does not trigger summit cutscene)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-sans text-[11px] font-semibold mc-theme-fade-fast-hover cursor-pointer whitespace-nowrap ${
                isLight
                  ? 'bg-sky-50 text-sky-800 hover:brightness-95'
                  : 'bg-sky-500/20 text-sky-200 hover:brightness-110'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                Previous Qs ({savedPreviousQuestions.length})
              </span>
            </button>
          )}

          {phase === 'MENU' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                enterScenicMode();
              }}
              title="Relax View — Hide all on-screen UI to enjoy only the mountain & nature (Esc to return)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-sans text-[11px] font-semibold mc-theme-fade-fast-hover cursor-pointer ${
                isLight
                  ? 'bg-slate-100/80 text-slate-700 hover:brightness-95'
                  : 'bg-white/5 text-slate-200 hover:brightness-125'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Relax</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const next = !soundMuted;
              setSoundMutedState(next);
              setQuizSoundMuted(next);
              if (next) {
                stopMountainAmbience();
              } else if (ambienceEnabled) {
                startMountainAmbience(animatedProgress, skyCycleRef.current);
              }
            }}
            title={soundMuted ? 'Unmute Sound' : 'Mute Sound'}
            className={`p-1 rounded-md mc-theme-fade-fast-hover cursor-pointer ${
              isLight
                ? 'bg-slate-100/80 text-slate-700 hover:brightness-95'
                : 'bg-white/5 text-slate-200 hover:brightness-125'
            }`}
          >
            {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {phase !== 'MENU' && (
            <button
              type="button"
              onClick={returnToMenu}
              title="Restart Mountain Climb"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-sans font-semibold mc-theme-fade-fast-hover cursor-pointer ${
                isLight
                  ? 'bg-slate-100/80 text-slate-700 hover:brightness-95'
                  : 'bg-white/5 text-slate-200 hover:brightness-125'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          )}
        </div>
      </header>

      {/* CUSTOMIZE SOUNDS MIXER POPOVER */}
      {showSoundMixer && !isScenicMode && (
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className={`fixed top-14 right-3 sm:right-6 z-40 w-[370px] sm:w-[405px] max-w-[calc(100vw-1.5rem)] max-h-[calc(100vh-4.75rem)] flex flex-col border backdrop-blur-xl rounded-2xl p-4 shadow-2xl space-y-3 mc-theme-fade ${
            isLight
              ? 'bg-white/95 border-slate-200 text-slate-900'
              : 'bg-slate-950/95 border-white/15 text-white'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <SlidersHorizontal
                className={`w-4 h-4 mc-theme-fade ${isLight ? 'text-emerald-600' : 'text-emerald-300'}`}
              />
              <div>
                <h3 className={`text-sm font-bold leading-tight mc-theme-fade ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Customize Every Sound
                </h3>
                <p className={`text-[10px] mc-theme-fade ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Fine-tune music, nature ambience & climb effects
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSoundMixer(false)}
              title="Close sound mixer"
              className={`p-1 rounded-md mc-theme-fade-fast-hover cursor-pointer ${
                isLight
                  ? 'text-slate-500 hover:brightness-75'
                  : 'text-slate-400 hover:brightness-125'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mixer Category Tabs */}
          <div
            className={`grid grid-cols-2 gap-1 p-1 rounded-xl border shrink-0 mc-theme-fade ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/5 border-white/10'
            }`}
          >
            <button
              type="button"
              onClick={() => setSoundMixerTab('ambience')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                soundMixerTab === 'ambience'
                  ? isLight
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/30'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Music & Nature (11)
            </button>
            <button
              type="button"
              onClick={() => setSoundMixerTab('effects')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                soundMixerTab === 'effects'
                  ? isLight
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'bg-sky-500/25 text-sky-200 border border-sky-400/30'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Game & Climb SFX ({MOUNTAIN_CLIMB_SFX_META.length})
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
            {soundMixerTab === 'ambience' ? (
              <>
                {/* Quick Presets */}
                <div className="space-y-1.5">
                  <p className={`text-[11px] font-semibold mc-theme-fade ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Quick Mix Presets
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {AMBIENCE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          if (!ambienceEnabled) {
                            setAmbienceEnabledState(true);
                            setMountainAmbienceEnabled(true);
                          }
                          if (soundMuted) {
                            setSoundMutedState(false);
                            setQuizSoundMuted(false);
                          }
                          updateAmbienceConfig({
                            ...preset.settings,
                            layers: { ...preset.settings.layers },
                          });
                          startMountainAmbience(animatedProgress, skyCycleRef.current);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium mc-theme-fade-fast-hover cursor-pointer ${
                          preset.id === 'music-only'
                            ? isLight
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold hover:brightness-95'
                              : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200 font-semibold hover:brightness-110'
                            : isLight
                            ? 'bg-slate-100 border-slate-200 text-slate-800 hover:brightness-95'
                            : 'bg-white/5 border-white/10 text-slate-200 hover:brightness-125'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Master Music & Nature Volume + Altitude Auto-Blend */}
                <div
                  className={`p-2.5 rounded-xl border space-y-2.5 mc-theme-fade ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-semibold mc-theme-fade ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                        Master Background Volume
                      </span>
                      <span
                        className={`font-mono text-[11px] tabular-nums mc-theme-fade ${
                          isLight ? 'text-emerald-700' : 'text-emerald-300'
                        }`}
                      >
                        {Math.round(ambienceSettings.masterVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(ambienceSettings.masterVolume * 100)}
                      onChange={(e) =>
                        updateAmbienceConfig({
                          ...ambienceSettings,
                          masterVolume: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full accent-emerald-500 cursor-pointer h-1.5"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div>
                      <p className={`text-xs font-medium mc-theme-fade ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                        Altitude & Sky Auto-Blend
                      </p>
                      <p className={`text-[10px] mc-theme-fade ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {ambienceSettings.altitudeAdaptive
                          ? 'Auto-adjusts mix by time of day & height'
                          : 'Manual mode: exact slider levels stay fixed'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateAmbienceConfig({
                          ...ambienceSettings,
                          altitudeAdaptive: !ambienceSettings.altitudeAdaptive,
                        })
                      }
                      className={`px-2 py-1 rounded-md text-[10px] font-bold mc-theme-fade-fast-hover cursor-pointer shrink-0 ${
                        ambienceSettings.altitudeAdaptive
                          ? 'bg-emerald-600 text-white hover:brightness-110'
                          : isLight
                          ? 'bg-slate-200 text-slate-700 hover:brightness-95'
                          : 'bg-slate-800 text-slate-300 hover:brightness-125'
                      }`}
                    >
                      {ambienceSettings.altitudeAdaptive ? 'AUTO' : 'MANUAL'}
                    </button>
                  </div>
                </div>

                {/* Music Group */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                      Music & Chimes
                    </p>
                  </div>
                  {AMBIENCE_LAYER_META.filter((m) => m.group === 'music').map((meta) => {
                    const pct = Math.round((ambienceSettings.layers[meta.key] ?? 0) * 100);
                    return (
                      <div key={meta.key} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => toggleAmbienceLayerMute(meta.key)}
                              title={pct > 0 ? `Mute ${meta.label}` : `Unmute ${meta.label}`}
                              className={`p-1 rounded-md transition cursor-pointer shrink-0 ${
                                pct > 0
                                  ? isLight
                                    ? 'text-emerald-700 bg-emerald-100 hover:bg-emerald-200'
                                    : 'text-emerald-300 bg-emerald-500/20 hover:bg-emerald-500/30'
                                  : isLight
                                  ? 'text-slate-400 bg-slate-100 hover:bg-slate-200'
                                  : 'text-slate-500 bg-white/5 hover:bg-white/10'
                              }`}
                            >
                              {pct > 0 ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                            </button>
                            <span
                              title={meta.description}
                              className={`font-medium truncate mc-theme-fade ${
                                pct > 0
                                  ? isLight
                                    ? 'text-slate-800'
                                    : 'text-slate-100'
                                  : isLight
                                  ? 'text-slate-400'
                                  : 'text-slate-500'
                              }`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <span
                            className={`font-mono tabular-nums shrink-0 mc-theme-fade ${
                              isLight ? 'text-slate-600' : 'text-slate-300'
                            }`}
                          >
                            {pct}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={pct}
                          onChange={(e) => updateLayerGain(meta.key, Number(e.target.value) / 100)}
                          className="w-full accent-emerald-500 cursor-pointer h-1.5"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Nature & Background Ambience Group */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-sky-700' : 'text-sky-300'}`}>
                      Background Nature & Weather
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const natureKeys = AMBIENCE_LAYER_META.filter((m) => m.group === 'nature').map(
                          (m) => m.key
                        );
                        const anyOn = natureKeys.some((k) => (ambienceSettings.layers[k] ?? 0) > 0.01);
                        const updatedLayers = { ...ambienceSettings.layers };
                        natureKeys.forEach((k) => {
                          if (anyOn) {
                            if ((updatedLayers[k] ?? 0) > 0.01) {
                              prevLayerVolumesRef.current[k] = updatedLayers[k];
                            }
                            updatedLayers[k] = 0;
                          } else {
                            updatedLayers[k] =
                              prevLayerVolumesRef.current[k] ?? DEFAULT_AMBIENCE_SETTINGS.layers[k];
                          }
                        });
                        updateAmbienceConfig({
                          ...ambienceSettings,
                          layers: updatedLayers,
                        });
                      }}
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border cursor-pointer transition ${
                        isLight
                          ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {AMBIENCE_LAYER_META.filter((m) => m.group === 'nature').some(
                        (m) => (ambienceSettings.layers[m.key] ?? 0) > 0.01
                      )
                        ? 'Silence All Nature'
                        : 'Restore Nature'}
                    </button>
                  </div>

                  {AMBIENCE_LAYER_META.filter((m) => m.group === 'nature').map((meta) => {
                    const pct = Math.round((ambienceSettings.layers[meta.key] ?? 0) * 100);
                    return (
                      <div key={meta.key} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => toggleAmbienceLayerMute(meta.key)}
                              title={pct > 0 ? `Mute ${meta.label}` : `Unmute ${meta.label}`}
                              className={`p-1 rounded-md transition cursor-pointer shrink-0 ${
                                pct > 0
                                  ? isLight
                                    ? 'text-sky-700 bg-sky-100 hover:bg-sky-200'
                                    : 'text-sky-300 bg-sky-500/20 hover:bg-sky-500/30'
                                  : isLight
                                  ? 'text-slate-400 bg-slate-100 hover:bg-slate-200'
                                  : 'text-slate-500 bg-white/5 hover:bg-white/10'
                              }`}
                            >
                              {pct > 0 ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                            </button>
                            <span
                              title={meta.description}
                              className={`font-medium truncate mc-theme-fade ${
                                pct > 0
                                  ? isLight
                                    ? 'text-slate-700'
                                    : 'text-slate-200'
                                  : isLight
                                  ? 'text-slate-400'
                                  : 'text-slate-500'
                              }`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <span
                            className={`font-mono tabular-nums shrink-0 mc-theme-fade ${
                              isLight ? 'text-slate-500' : 'text-slate-400'
                            }`}
                          >
                            {pct}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={pct}
                          onChange={(e) => updateLayerGain(meta.key, Number(e.target.value) / 100)}
                          className="w-full accent-sky-500 cursor-pointer h-1.5"
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                {/* Master SFX Volume */}
                <div
                  className={`p-2.5 rounded-xl border space-y-1.5 mc-theme-fade ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-semibold mc-theme-fade ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      Master Game SFX Volume
                    </span>
                    <span
                      className={`font-mono text-[11px] tabular-nums mc-theme-fade ${
                        isLight ? 'text-sky-700' : 'text-sky-300'
                      }`}
                    >
                      {Math.round(sfxSettings.masterVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(sfxSettings.masterVolume * 100)}
                    onChange={(e) =>
                      updateSfxConfig({
                        ...sfxSettings,
                        masterVolume: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full accent-sky-500 cursor-pointer h-1.5"
                  />
                </div>

                {/* Every Individual SFX Slider + Mute + Preview */}
                <div className="space-y-2.5">
                  {MOUNTAIN_CLIMB_SFX_META.map((meta) => {
                    const pct = Math.round((sfxSettings.channels[meta.key] ?? 0) * 100);
                    return (
                      <div key={meta.key} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => toggleSfxChannelMute(meta.key)}
                              title={pct > 0 ? `Mute ${meta.label}` : `Unmute ${meta.label}`}
                              className={`p-1 rounded-md transition cursor-pointer shrink-0 ${
                                pct > 0
                                  ? isLight
                                    ? 'text-sky-700 bg-sky-100 hover:bg-sky-200'
                                    : 'text-sky-300 bg-sky-500/20 hover:bg-sky-500/30'
                                  : isLight
                                  ? 'text-slate-400 bg-slate-100 hover:bg-slate-200'
                                  : 'text-slate-500 bg-white/5 hover:bg-white/10'
                              }`}
                            >
                              {pct > 0 ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                            </button>
                            <div className="min-w-0">
                              <span
                                title={meta.description}
                                className={`font-medium block truncate mc-theme-fade ${
                                  pct > 0
                                    ? isLight
                                      ? 'text-slate-800'
                                      : 'text-slate-100'
                                    : isLight
                                    ? 'text-slate-400'
                                    : 'text-slate-500'
                                }`}
                              >
                                {meta.label}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (soundMuted) {
                                  setSoundMutedState(false);
                                  setQuizSoundMuted(false);
                                }
                                previewQuizSfx(meta.key);
                              }}
                              title={`Preview ${meta.label}`}
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer transition ${
                                isLight
                                  ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
                              }`}
                            >
                              <Play className="w-2.5 h-2.5" />
                              <span>Test</span>
                            </button>
                            <span
                              className={`font-mono tabular-nums w-8 text-right mc-theme-fade ${
                                isLight ? 'text-slate-600' : 'text-slate-300'
                              }`}
                            >
                              {pct}%
                            </span>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={pct}
                          onChange={(e) => updateSfxChannelGain(meta.key, Number(e.target.value) / 100)}
                          className="w-full accent-sky-500 cursor-pointer h-1.5"
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Footer: Reset + Mute All Audio */}
          <div
            className={`flex items-center justify-between pt-2 border-t text-[11px] shrink-0 mc-theme-fade ${
              isLight ? 'border-slate-200' : 'border-white/10'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                updateAmbienceConfig({
                  ...DEFAULT_AMBIENCE_SETTINGS,
                  layers: { ...DEFAULT_AMBIENCE_SETTINGS.layers },
                });
                updateSfxConfig({
                  masterVolume: DEFAULT_SFX_SETTINGS.masterVolume,
                  channels: { ...DEFAULT_SFX_SETTINGS.channels },
                });
              }}
              className={`underline underline-offset-2 mc-theme-fade-fast-hover cursor-pointer ${
                isLight ? 'text-slate-500 hover:brightness-75' : 'text-slate-400 hover:brightness-125'
              }`}
            >
              Reset All Defaults
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !soundMuted;
                setSoundMutedState(next);
                setQuizSoundMuted(next);
                if (next) {
                  stopMountainAmbience();
                } else if (ambienceEnabled) {
                  startMountainAmbience(animatedProgress, skyCycleRef.current);
                }
              }}
              className={`px-2.5 py-1 rounded-md font-semibold mc-theme-fade-fast-hover cursor-pointer hover:brightness-95 ${
                soundMuted
                  ? isLight
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-rose-500/20 text-rose-200'
                  : isLight
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-emerald-500/20 text-emerald-200'
              }`}
            >
              {soundMuted ? 'All Audio Muted' : 'Audio Active'}
            </button>
          </div>
        </div>
      )}

      {/* CENTER / BOTTOM INTERACTIVE OVERLAYS */}
      <main
        aria-hidden={isScenicMode}
        className={`relative z-10 flex-1 flex flex-col justify-end p-4 sm:p-6 pointer-events-none transition-all duration-700 ease-out ${
          isScenicMode ? 'opacity-0 scale-[0.985]' : 'opacity-100 scale-100'
        }`}
      >
        {/* PREPARING / PACKING BAG LOADING SCREEN */}
        {phase === 'PREPARING' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`my-auto max-w-md w-full mx-auto border backdrop-blur-xl rounded-2xl p-7 shadow-2xl ${
              isScenicMode ? 'pointer-events-none' : 'pointer-events-auto'
            } text-center space-y-5 mc-theme-fade ${
              isLight
                ? 'bg-white/94 border-emerald-500/30 text-slate-900'
                : 'bg-slate-950/92 border-emerald-500/30 text-white'
            }`}
          >
            <div
              className={`w-16 h-16 mx-auto rounded-2xl border flex items-center justify-center shadow-lg mc-theme-fade ${
                isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600 shadow-emerald-100'
                  : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300 shadow-emerald-950/50'
              }`}
            >
              <Mountain className="w-8 h-8 animate-pulse" />
            </div>

            <div className="space-y-2">
              <h2
                className={`text-xl font-bold tracking-tight mc-theme-fade ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                Preparing Your Expedition...
              </h2>
              <p className={`text-xs leading-relaxed mc-theme-fade ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                Warming up In-App Chapter AI, strapping on crampons, and anchoring Base Camp rope.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 py-2">
              <Loader2 className={`w-5 h-5 animate-spin mc-theme-fade ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
              <span
                className={`text-xs font-mono font-semibold tracking-wider uppercase mc-theme-fade ${
                  isLight ? 'text-emerald-700' : 'text-emerald-300'
                }`}
              >
                {attemptNumber > 1 ? `Preparing ${formatOrdinalAttempt(attemptNumber)} Attempt...` : 'Ascending to Base Camp...'}
              </span>
            </div>
          </motion.div>
        )}

        {/* SEQUENTIAL IN-APP AI CRAFTING NEXT QUESTION */}
        {phase === 'GENERATING_NEXT' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className={`my-auto max-w-md w-full mx-auto border backdrop-blur-xl rounded-2xl p-6 shadow-2xl ${
              isScenicMode ? 'pointer-events-none' : 'pointer-events-auto'
            } text-center space-y-4 mc-theme-fade ${
              activeDisaster
                ? 'bg-rose-950/92 border-rose-400/50 text-white'
                : isLight
                ? 'bg-white/94 border-sky-300 text-slate-900'
                : 'bg-slate-950/92 border-sky-400/35 text-white'
            }`}
          >
            {activeDisaster ? (
              <>
                <div className="w-12 h-12 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center mx-auto text-rose-300 animate-pulse">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-mono font-bold uppercase tracking-wider text-rose-300">
                    Mountain Disaster · Hard Challenge
                  </p>
                  <h3 className="font-display text-lg font-bold text-white">
                    {activeDisaster.title}
                  </h3>
                  <p className="text-xs text-rose-100/90 leading-relaxed">
                    {activeDisaster.alertText}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div
                  className={`w-12 h-12 rounded-xl border flex items-center justify-center mx-auto mc-theme-fade ${
                    isLight
                      ? 'bg-sky-50 border-sky-200 text-sky-600'
                      : 'bg-sky-500/20 border-sky-400/40 text-sky-300'
                  }`}
                >
                  <Cpu className="w-6 h-6 animate-pulse" />
                </div>
                <div className="space-y-1">
                  <p
                    className={`text-xs font-mono font-semibold uppercase tracking-wider mc-theme-fade ${
                      isLight ? 'text-sky-700' : 'text-sky-300'
                    }`}
                  >
                    In-App Chapter AI · Step {currentStepIdx + 1} of {totalSteps}
                  </p>
                  <h3
                    className={`font-display text-lg font-bold mc-theme-fade ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    Generating Next Question...
                  </h3>
                </div>
              </>
            )}
          </motion.div>
        )}

        {/* MENU OVERLAY */}
        {phase === 'MENU' && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className={`tv-full-stage my-auto max-w-2xl w-full mx-auto border backdrop-blur-md rounded-2xl p-6 sm:p-7 shadow-2xl ${
              isScenicMode ? 'pointer-events-none' : 'pointer-events-auto'
            } space-y-4 max-h-[88vh] overflow-y-auto mc-theme-fade ${
              isLight
                ? 'bg-white/92 border-slate-200/90 text-slate-900'
                : 'bg-slate-950/88 border-white/15 text-white'
            }`}
          >
            <div>
              <p
                className={`text-xs font-mono font-semibold mb-1 tabular-nums mc-theme-fade ${
                  isLight ? 'text-emerald-700' : 'text-emerald-300'
                }`}
              >
                IN-APP AI MOUNTAIN CLIMB · {plannedQuestionCount} SEQUENTIAL STEPS · NO CAMP REPEATS
              </p>
              <h1
                className={`font-display text-2xl sm:text-3xl font-bold tracking-tight mc-theme-fade ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                Climb to the Summit with Live Chapter AI
              </h1>
              <p
                className={`text-sm mt-1.5 leading-relaxed mc-theme-fade ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                Choose how many questions you want to climb. After you finish each step, your in-app Chapter AI generates the next question dynamically—and watch out for sudden mountain disasters that trigger HARD survival challenges.
              </p>
              <div
                className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] mc-theme-fade ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                <span
                  className={`inline-flex items-center gap-1.5 tabular-nums mc-theme-fade ${
                    isLight ? 'text-emerald-800' : 'text-emerald-200/90'
                  }`}
                >
                  <Cpu
                    className={`w-3.5 h-3.5 shrink-0 mc-theme-fade ${
                      isLight ? 'text-emerald-600' : 'text-emerald-400'
                    }`}
                  />
                  <span>
                    {llmState.enabled && llmState.status === 'ready'
                      ? `Chapter AI (${chapterModel.stats.vocabularySize} terms) · Local Mini-LLM Active Offline`
                      : neuralState.status === 'ready'
                      ? `In-App Chapter AI (${chapterModel.stats.vocabularySize} terms · ${chapterModel.stats.conceptCount} concepts) · Ready`
                      : `In-App Chapter AI trained locally on ${chapterModel.stats.vocabularySize} chapter terms · Works offline`}
                  </span>
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowModelModal(true)}
                    className={`font-semibold underline underline-offset-2 cursor-pointer flex items-center gap-1 mc-theme-fade-fast-hover ${
                      isLight
                        ? 'text-violet-700 hover:brightness-90'
                        : 'text-violet-300 hover:brightness-110'
                    }`}
                  >
                    <Sparkles
                      className={`w-3 h-3 mc-theme-fade ${isLight ? 'text-violet-600' : 'text-violet-400'}`}
                    />
                    <span>
                      {llmState.isCachedOffline ? 'Local Mini-LLM Settings' : 'Offline Mini-LLM'}
                    </span>
                  </button>
                  <span className={`mc-theme-fade ${isLight ? 'text-slate-300' : 'text-slate-600'}`}>·</span>
                  <button
                    type="button"
                    onClick={() => {
                      const retrained = retrainChapterModel(course);
                      setChapterModel(retrained);
                      void ensureNeuralModelReady();
                      void refreshAiAnsweredCustomQuestionsAsync(
                        course,
                        retrained,
                        customQuestions
                      ).then(({ questions }) => {
                        setCustomQuestions(questions);
                      });
                    }}
                    className={`underline underline-offset-2 cursor-pointer mc-theme-fade-fast-hover ${
                      isLight
                        ? 'text-slate-600 hover:brightness-75'
                        : 'text-slate-300 hover:brightness-125'
                    }`}
                  >
                    Retrain AI
                  </button>
                </div>
              </div>
            </div>

            {/* Trail Coins & Tab-Focus Economy Summary */}
            <div
              className={`px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs mc-theme-fade ${
                isLight
                  ? 'bg-amber-50/85 border-amber-200 text-amber-950'
                  : 'bg-amber-500/10 border-amber-400/25 text-amber-100'
              }`}
            >
              <div className="flex items-center gap-2">
                {isNewUi ? (
                  <TrailCoinIcon size={16} className="w-4 h-4 shrink-0" />
                ) : (
                  <Coins className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <span>
                  <strong className="font-mono">{localCoins} {CURRENCY_NAME}</strong>
                  <span className="opacity-85">
                    {' '}· Stay on this tab &amp; answer in steady time for bonus {CURRENCY_NAME} · Hints cost {HINT_COST_COINS} {CURRENCY_SHORT} · Skip available anytime
                  </span>
                </span>
              </div>
            </div>

            {/* Question Count Selector + Review Last Run */}
            <div
              className={`p-3.5 rounded-xl border space-y-2.5 mc-theme-fade ${
                isLight ? 'bg-slate-50/90 border-slate-200' : 'bg-white/5 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className={`text-xs font-semibold mc-theme-fade ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    Number of Questions
                  </p>
                  <p className={`text-[11px] mc-theme-fade ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    In-App AI generates one question at a time as you climb
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Decrease question count"
                    disabled={plannedQuestionCount <= MIN_CLIMB_QUESTIONS}
                    onClick={() =>
                      setPlannedQuestionCount((n) => Math.max(MIN_CLIMB_QUESTIONS, n - 1))
                    }
                    className={`w-8 h-8 rounded-lg border font-bold text-sm cursor-pointer disabled:opacity-35 ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                        : 'bg-slate-900 border-white/15 text-white hover:bg-white/10'
                    }`}
                  >
                    -
                  </button>
                  <span
                    className={`w-10 text-center font-mono font-bold text-sm tabular-nums ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {plannedQuestionCount}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase question count"
                    disabled={plannedQuestionCount >= MAX_CLIMB_QUESTIONS}
                    onClick={() =>
                      setPlannedQuestionCount((n) => Math.min(MAX_CLIMB_QUESTIONS, n + 1))
                    }
                    className={`w-8 h-8 rounded-lg border font-bold text-sm cursor-pointer disabled:opacity-35 ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                        : 'bg-slate-900 border-white/15 text-white hover:bg-white/10'
                    }`}
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {QUESTION_COUNT_PRESETS.map((count) => {
                  const active = plannedQuestionCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setPlannedQuestionCount(count)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold cursor-pointer border transition-colors ${
                        active
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : isLight
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-900/80 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {count} Qs
                    </button>
                  );
                })}

                {savedPreviousQuestions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPreviousModal(true)}
                    className={`ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      isLight
                        ? 'bg-sky-50 border-sky-300 text-sky-800 hover:bg-sky-100'
                        : 'bg-sky-500/20 border-sky-400/40 text-sky-200 hover:bg-sky-500/30'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Previous Questions ({savedPreviousQuestions.length})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Difficulty & Time-Wise Controls (Standard Ascent) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Target Difficulty Selector */}
              <div
                className={`p-3.5 rounded-xl border space-y-2 mc-theme-fade ${
                  isLight ? 'bg-slate-50/90 border-slate-200' : 'bg-white/5 border-white/10'
                }`}
              >
                <p className={`text-xs font-semibold mc-theme-fade ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                  Standard Climb Difficulty
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'mixed', label: 'Mixed' },
                      { id: 'easy', label: 'Easy' },
                      { id: 'medium', label: 'Medium' },
                      { id: 'hard', label: 'Hard' },
                    ] as const
                  ).map((d) => {
                    const active = targetDifficulty === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setTargetDifficulty(d.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold mc-theme-fade-fast-hover cursor-pointer text-left ${
                          active
                            ? 'bg-emerald-600 text-white hover:brightness-105'
                            : isLight
                            ? 'bg-white border border-slate-200 text-slate-700 hover:brightness-95'
                            : 'bg-slate-900/80 border border-transparent text-slate-300 hover:brightness-125'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Per-Question Timer Option */}
              <div
                className={`p-3.5 rounded-xl border space-y-2.5 mc-theme-fade ${
                  isLight ? 'bg-slate-50/90 border-slate-200' : 'bg-white/5 border-white/10'
                }`}
              >
                <p
                  className={`text-xs font-semibold inline-flex items-center gap-1.5 mc-theme-fade ${
                    isLight ? 'text-slate-800' : 'text-slate-200'
                  }`}
                >
                  <Clock className={`w-3.5 h-3.5 mc-theme-fade ${isLight ? 'text-amber-600' : 'text-amber-300'}`} />
                  <span>Question Clock</span>
                </p>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsTimedMode(false)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold mc-theme-fade-fast-hover cursor-pointer ${
                      !isTimedMode
                        ? 'bg-emerald-600 text-white hover:brightness-105'
                        : isLight
                        ? 'bg-white border border-slate-200 text-slate-700 hover:brightness-95'
                        : 'bg-slate-900/80 border border-transparent text-slate-300 hover:brightness-125'
                    }`}
                  >
                    Untimed
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsTimedMode(true)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold mc-theme-fade-fast-hover cursor-pointer ${
                      isTimedMode
                        ? 'bg-amber-500 text-slate-950 hover:brightness-105'
                        : isLight
                        ? 'bg-white border border-slate-200 text-slate-700 hover:brightness-95'
                        : 'bg-slate-900/80 border border-transparent text-slate-300 hover:brightness-125'
                    }`}
                  >
                    Timed (Auto)
                  </button>
                </div>

                <p className={`text-[11px] leading-relaxed mc-theme-fade ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  {isTimedMode
                    ? 'Time per question is auto-scaled to answer length and difficulty.'
                    : 'Take your time—mountain disasters still raise stakes with HARD AI prompts.'}
                </p>
              </div>
            </div>

            {/* Optional Custom Questions Uploader (Curator only) */}
            {canUploadQuestions && (
              <div
                className={`p-3 rounded-xl border space-y-2.5 mc-theme-fade ${
                  isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-white/5 border-white/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`font-semibold ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                      Source:
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuestionSource('ai-sequential')}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                        questionSource === 'ai-sequential'
                          ? 'bg-emerald-600 text-white'
                          : isLight
                          ? 'bg-white border border-slate-200 text-slate-600'
                          : 'bg-slate-900 text-slate-300'
                      }`}
                    >
                      Live Sequential AI
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuestionSource('custom')}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                        questionSource === 'custom'
                          ? 'bg-violet-600 text-white'
                          : isLight
                          ? 'bg-white border border-slate-200 text-slate-600'
                          : 'bg-slate-900 text-slate-300'
                      }`}
                    >
                      Custom Bank ({customQuestions.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowUploadPanel((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                      isLight
                        ? 'bg-violet-50 border-violet-300 text-violet-700 hover:brightness-95'
                        : 'bg-violet-500/20 border-violet-400/40 text-violet-200 hover:brightness-110'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{showUploadPanel ? 'Hide Bank Tools' : 'Manage Custom Questions'}</span>
                  </button>
                </div>

                {genNotice && (
                  <p className={`text-[11px] leading-snug ${isLight ? 'text-sky-700' : 'text-sky-200'}`}>
                    {genNotice}
                  </p>
                )}

                {showUploadPanel && (
                  <div
                    className={`mt-2 p-3.5 rounded-xl border space-y-3 ${
                      isLight
                        ? 'bg-white border-violet-200'
                        : 'bg-slate-900/90 border-violet-400/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setUploadTab('file-or-paste')}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                            uploadTab === 'file-or-paste'
                              ? 'bg-violet-600 text-white'
                              : isLight
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-white/5 text-slate-300'
                          }`}
                        >
                          Upload File / Paste
                        </button>
                        <button
                          type="button"
                          onClick={() => setUploadTab('manual')}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                            uploadTab === 'manual'
                              ? 'bg-violet-600 text-white'
                              : isLight
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-white/5 text-slate-300'
                          }`}
                        >
                          Add 1 Question
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowUploadPanel(false)}
                        title="Close"
                        className={`p-1 rounded-md cursor-pointer ${
                          isLight ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {uploadTab === 'file-or-paste' ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept=".txt,.csv,.tsv,.json,.md"
                            onChange={(e) => void handleUploadQuestionsFile(e)}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                              isLight
                                ? 'bg-slate-100 border-slate-200 text-slate-800'
                                : 'bg-white/10 border-white/15 text-white'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5 text-violet-500" />
                            <span>Choose File (.txt, .csv, .json)</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const c1 = course.keyConcepts?.[0]?.title;
                              const c2 = course.keyConcepts?.[1]?.title;
                              setPasteText(
                                c1 && c2
                                  ? `1. What is ${c1} and how does it work?\n2. Why is ${c2} important in this chapter?`
                                  : `1. What is the main mechanism covered in this chapter?\n2. Explain the key relationship or common misconception.`
                              );
                            }}
                            className={`text-[11px] underline underline-offset-2 cursor-pointer ${
                              isLight ? 'text-violet-700' : 'text-violet-300'
                            }`}
                          >
                            Insert Sample Questions
                          </button>
                        </div>

                        <textarea
                          rows={3}
                          value={pasteText}
                          onChange={(e) => setPasteText(e.target.value)}
                          placeholder="Paste questions (one per line or numbered)..."
                          className={`w-full rounded-lg border focus:border-violet-400 focus:outline-none px-3 py-2 text-xs resize-y ${
                            isLight
                              ? 'bg-slate-50 border-slate-300 text-slate-900'
                              : 'bg-slate-950/90 border-slate-700 text-white'
                          }`}
                        />

                        <div className="flex items-center justify-end">
                          <button
                            type="button"
                            disabled={!pasteText.trim() || isProcessingCustomQs}
                            onClick={() => void handleLoadPastedQuestions()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                          >
                            {isProcessingCustomQs ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                            <span>{isProcessingCustomQs ? 'Analyzing...' : 'Load Questions'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={(e) => void handleAddManualQuestion(e)} className="space-y-2.5">
                        <textarea
                          rows={2}
                          value={manualPrompt}
                          onChange={(e) => setManualPrompt(e.target.value)}
                          placeholder="Type your question here..."
                          className={`w-full rounded-lg border focus:border-violet-400 focus:outline-none px-3 py-2 text-xs resize-none ${
                            isLight
                              ? 'bg-slate-50 border-slate-300 text-slate-900'
                              : 'bg-slate-950/90 border-slate-700 text-white'
                          }`}
                        />
                        <div className="flex items-center justify-end">
                          <button
                            type="submit"
                            disabled={!manualPrompt.trim() || isProcessingCustomQs}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                          >
                            {isProcessingCustomQs ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                            <span>{isProcessingCustomQs ? 'Analyzing...' : 'Add Question'}</span>
                          </button>
                        </div>
                      </form>
                    )}

                    {customQuestions.length > 0 && (
                      <div className={`pt-2 border-t space-y-1.5 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
                        <div className="flex items-center justify-between text-[11px]">
                          <span>Loaded ({customQuestions.length})</span>
                          <button
                            type="button"
                            onClick={handleClearCustomQuestions}
                            className="text-rose-500 cursor-pointer"
                          >
                            Remove all
                          </button>
                        </div>
                        <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                          {customQuestions.map((q) => (
                            <div
                              key={q.uid}
                              className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg text-xs ${
                                isLight ? 'bg-slate-100 text-slate-800' : 'bg-white/5 text-slate-200'
                              }`}
                            >
                              <span className="truncate">{q.prompt}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomQuestion(q.uid)}
                                className="p-1 shrink-0 text-slate-400 hover:text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Start Modes: Standard Sequential Climb vs Day Time Climb (Unlocked after chapter completion) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                data-tv-autofocus="true"
                onClick={() => startStandardExpedition(null, 1)}
                className="flex items-center justify-between gap-3 p-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-colors text-left cursor-pointer shadow-sm"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold">Standard Mountain Climb</p>
                  <p className="text-xs text-emerald-100 mt-0.5 leading-snug">
                    {plannedQuestionCount} In-App AI challenges · Random Disasters enabled
                  </p>
                </div>
                <Play className="w-5 h-5 shrink-0" />
              </button>

              {effectiveChapterCompleted ? (
                <button
                  type="button"
                  onClick={() => startDayTimeBriefing(1)}
                  className="flex items-center justify-between gap-3 p-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors text-left cursor-pointer shadow-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Sunrise className="w-4 h-4 shrink-0" />
                      <p className="text-sm font-bold">Day Time Climb</p>
                    </div>
                    <p className="text-xs text-amber-950/85 mt-0.5 leading-snug font-medium">
                      3:00 daylight survival · HARD In-App AI questions before nightfall
                    </p>
                  </div>
                  <Timer className="w-5 h-5 shrink-0" />
                </button>
              ) : (
                <div
                  className={`flex items-center justify-between gap-3 p-4 rounded-xl border text-left opacity-80 ${
                    isLight
                      ? 'bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900/75 border-white/10 text-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Lock className="w-4 h-4 shrink-0 text-amber-500" />
                      <p className="text-sm font-bold">Day Time Climb (Locked)</p>
                    </div>
                    <p className="text-xs mt-0.5 leading-snug opacity-85">
                      {totalLessonsCount > 0
                        ? `Finish all chapter camps (${completedLessonsCount}/${totalLessonsCount}) or score 100% on Practice Quiz to unlock.`
                        : 'Score 100% on the chapter Practice Quiz to unlock.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* CAMERA TRANSITION STATUS INDICATOR */}
        {(phase === 'ZOOMING_IN' || phase === 'ZOOMING_OUT' || phase === 'CLIMBING') && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mx-auto mb-3 px-4 py-2 rounded-xl border backdrop-blur-md text-xs font-mono tracking-wide shadow-lg mc-theme-fade ${
              isLight
                ? 'bg-white/90 border-slate-200 text-emerald-700'
                : 'bg-slate-950/75 border-white/15 text-emerald-300'
            }`}
          >
            {phase === 'ZOOMING_IN' && 'Focusing on climber...'}
            {phase === 'ZOOMING_OUT' && 'Pulling back to full mountain...'}
            {phase === 'CLIMBING' &&
              `Climbing higher · ${currentAltitude.toLocaleString()}m${
                lastMarksScored !== null ? ` (+${lastMarksScored}/10 marks)` : ''
              }`}
          </motion.div>
        )}

        {/* SUBJECTIVE QUESTION CARD */}
        {(phase === 'QUESTION' || phase === 'RESULT_PAUSE') && currentQ && (
          <motion.div
            key={currentQ.uid}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className={`tv-full-stage max-w-2xl w-full mx-auto border backdrop-blur-md rounded-2xl p-5 sm:p-6 shadow-2xl ${
              isScenicMode ? 'pointer-events-none' : 'pointer-events-auto'
            } space-y-3.5 mc-theme-fade ${
              activeDisaster
                ? isLight
                  ? 'bg-white/96 border-rose-400 text-slate-900'
                  : 'bg-slate-950/94 border-rose-400/50 text-white'
                : isLight
                ? 'bg-white/94 border-slate-200/90 text-slate-900'
                : 'bg-slate-950/90 border-white/15 text-white'
            }`}
          >
            {/* Mountain Disaster Hazard Banner */}
            {activeDisaster && (
              <div
                className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
                  isLight
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-rose-500/15 border-rose-400/40 text-rose-100'
                }`}
              >
                <div className="p-1.5 rounded-lg bg-rose-500/20 text-rose-500 shrink-0">
                  {activeDisaster.type === 'acid-rain' ? (
                    <CloudRain className="w-4 h-4" />
                  ) : activeDisaster.type === 'blizzard' ? (
                    <Snowflake className="w-4 h-4" />
                  ) : activeDisaster.type === 'earthquake' ? (
                    <Zap className="w-4 h-4" />
                  ) : (
                    <AlertTriangle className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-bold uppercase tracking-wide text-[11px]">
                    Disaster Strike: {activeDisaster.title} · HARD In-App AI Challenge
                  </p>
                  <p className="mt-0.5 leading-snug opacity-90">
                    {activeDisaster.alertText} {activeDisaster.survivalCue}
                  </p>
                </div>
              </div>
            )}

            {/* Question Metadata + Live Timer */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2 text-xs mc-theme-fade ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono font-semibold tabular-nums mc-theme-fade ${
                    isLight ? 'text-emerald-700' : 'text-emerald-300'
                  }`}
                >
                  STEP {currentStepIdx + 1} OF {totalSteps}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`capitalize font-semibold mc-theme-fade ${
                    currentQ.difficulty === 'hard'
                      ? isLight
                        ? 'text-rose-700'
                        : 'text-rose-300'
                      : isLight
                      ? 'text-slate-700'
                      : 'text-slate-300'
                  }`}
                >
                  {currentQ.difficulty}
                </span>
                {attemptNumber > 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className={isLight ? 'text-sky-700 font-semibold' : 'text-sky-300 font-semibold'}>
                      {formatOrdinalAttempt(attemptNumber)} Attempt
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {phase === 'QUESTION' && (
                  <span
                    title={
                      questionFocusTracker.stayedOnTab
                        ? 'Staying on this tab awards a Focus Bonus in Trail Coins!'
                        : 'Tab switch detected on this question — stay on this tab next time for bonus Trail Coins'
                    }
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold text-[11px] mc-theme-fade ${
                      questionFocusTracker.stayedOnTab
                        ? isLight
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-emerald-500/20 text-emerald-200'
                        : isLight
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>
                      {questionFocusTracker.stayedOnTab ? 'Focus Active' : 'Tab Switched'}
                    </span>
                  </span>
                )}
                <span
                  className={`truncate max-w-[200px] hidden sm:inline mc-theme-fade ${
                    isLight ? 'text-slate-600' : 'text-slate-300'
                  }`}
                >
                  {currentQ.sourceLabel}
                </span>
                {isTimedMode && phase === 'QUESTION' && climbMode !== 'daytime' && (
                  <span
                    title={`Auto-assigned ${currentQuestionDurationSec}s based on answer length`}
                    className={`inline-flex items-center gap-1 font-mono font-bold tabular-nums px-2 py-0.5 rounded-md mc-theme-fade ${
                      timeLeft <= 8
                        ? isLight
                          ? 'bg-rose-100 text-rose-700 animate-pulse'
                          : 'bg-rose-500/25 text-rose-200 animate-pulse'
                        : timeLeft <= 15
                        ? isLight
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-amber-500/20 text-amber-200'
                        : isLight
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-white/10 text-emerald-200'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {timeLeft}s / {currentQuestionDurationSec}s
                    </span>
                  </span>
                )}
              </div>
            </div>

            {/* Timer Countdown Bar (Timed Mode) or Daylight / Ascent Progress Bar */}
            {climbMode === 'daytime' ? (
              <div
                className={`h-1.5 rounded-full overflow-hidden mc-theme-fade ${
                  isLight ? 'bg-slate-200' : 'bg-white/10'
                }`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    dayTimeRemainingSec <= 30
                      ? 'bg-rose-500'
                      : dayTimeRemainingSec <= 60
                      ? 'bg-amber-400'
                      : 'bg-amber-500'
                  }`}
                  style={{
                    width: `${Math.max(0, Math.min(100, (dayTimeRemainingSec / DAYTIME_CLIMB_SECONDS) * 100))}%`,
                  }}
                />
              </div>
            ) : isTimedMode && phase === 'QUESTION' ? (
              <div
                className={`h-1.5 rounded-full overflow-hidden mc-theme-fade ${
                  isLight ? 'bg-slate-200' : 'bg-white/10'
                }`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    timeLeft <= 8
                      ? 'bg-rose-500'
                      : timeLeft <= 15
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${timerPercent}%` }}
                />
              </div>
            ) : (
              <div
                className={`h-1.5 rounded-full overflow-hidden mc-theme-fade ${
                  isLight ? 'bg-slate-200' : 'bg-white/10'
                }`}
              >
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${Math.round((earnedMarks / maxTotalMarks) * 100)}%` }}
                />
              </div>
            )}

            {/* Curriculum Board Badge & Report Action */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md border ${
                    isLight
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                  }`}
                >
                  <GraduationCap className="w-3 h-3 text-emerald-500" />
                  <span>{studentBoard || 'CBSE'} {studentClass || 'Class 10'} Standard</span>
                </span>
                {onOpenAcademicProfile && (
                  <button
                    type="button"
                    onClick={onOpenAcademicProfile}
                    className={`text-[11px] underline underline-offset-2 cursor-pointer ${
                      isLight ? 'text-slate-500 hover:text-slate-800' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Change Board
                  </button>
                )}
              </div>
              {!isAdmin && onReportAiContent && (
                <button
                  type="button"
                  onClick={() =>
                    onReportAiContent({
                      courseId: course.id,
                      courseTitle: course.title,
                      subject: course.subject,
                      sectionType: 'mountain_question',
                      itemId: currentQ.uid,
                      itemIndex: currentStepIdx,
                      itemLabel: `Mountain Climb Step ${currentStepIdx + 1}`,
                      contentSnapshot: `${currentQ.prompt}\nExpected Answer: ${currentQ.expectedAnswer}${
                        currentQ.explanation ? `\nExplanation: ${currentQ.explanation}` : ''
                      }`,
                    })
                  }
                  className={`tv-hide inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                      : 'bg-amber-500/15 border-amber-400/35 text-amber-200 hover:bg-amber-500/25'
                  }`}
                  title="Report incorrect question or answer"
                >
                  <Flag className="w-3 h-3" />
                  <span>Report</span>
                </button>
              )}
            </div>

            {/* Subjective Question Text */}
            <h2
              className={`font-display text-lg sm:text-xl font-bold leading-snug mc-theme-fade ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              {currentQ.prompt}
            </h2>

            {/* Unlocked In-App AI Hint Card */}
            {currentHintText && phase === 'QUESTION' && (
              <div
                className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 mc-theme-fade ${
                  isLight
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-amber-500/15 border-amber-400/40 text-amber-100'
                }`}
              >
                <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <p className="font-bold text-[11px] uppercase tracking-wider text-amber-500">
                    In-App AI Hint Unlocked (-{HINT_COST_COINS} {CURRENCY_SHORT})
                  </p>
                  <p className="leading-relaxed">{currentHintText}</p>
                </div>
              </div>
            )}

            {hintError && phase === 'QUESTION' && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 mc-theme-fade ${
                  isLight
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                }`}
              >
                {isNewUi ? (
                  <TrailCoinIcon size={16} className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <Coins className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                )}
                <span>{hintError}</span>
              </div>
            )}

            {/* Marks & Feedback Banner */}
            {feedbackMsg && (
              <div
                className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 mc-theme-fade ${
                  feedbackType === 'correct'
                    ? isLight
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-100'
                    : feedbackType === 'partial'
                    ? isLight
                      ? 'bg-sky-50 border-sky-300 text-sky-950'
                      : 'bg-sky-500/15 border-sky-400/40 text-sky-100'
                    : feedbackType === 'wrong'
                    ? isLight
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-amber-500/15 border-amber-400/40 text-amber-100'
                    : isLight
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-rose-500/15 border-rose-400/40 text-rose-100'
                }`}
              >
                {feedbackType === 'correct' || feedbackType === 'partial' ? (
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 mc-theme-fade ${
                      feedbackType === 'correct'
                        ? isLight
                          ? 'text-emerald-600'
                          : 'text-emerald-300'
                        : isLight
                        ? 'text-sky-600'
                        : 'text-sky-300'
                    }`}
                  />
                ) : (
                  <AlertCircle
                    className={`w-4 h-4 shrink-0 mt-0.5 mc-theme-fade ${
                      feedbackType === 'wrong'
                        ? isLight
                          ? 'text-amber-600'
                          : 'text-amber-300'
                        : isLight
                        ? 'text-rose-600'
                        : 'text-rose-300'
                    }`}
                  />
                )}
                <div className="space-y-1 flex-1">
                  {feedbackType === 'wrong' && phase === 'QUESTION' && (
                    <p
                      className={`font-semibold mc-theme-fade ${
                        isLight ? 'text-amber-800' : 'text-amber-200'
                      }`}
                    >
                      {isTimedMode || climbMode === 'daytime'
                        ? 'Keep refining before time runs out!'
                        : 'Loose Foothold — Revise & Try Again'}
                    </p>
                  )}
                  <p className="leading-relaxed">{feedbackMsg}</p>
                  {lostMarksReason && (
                    <p
                      className={`text-xs pt-0.5 leading-relaxed mc-theme-fade ${
                        isLight ? 'text-slate-700' : 'text-white/85'
                      }`}
                    >
                      <span className="font-semibold">Why marks were lost: </span>
                      {lostMarksReason}
                    </p>
                  )}
                  {phase === 'RESULT_PAUSE' && lastStepCoinBreakdown && (
                    <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono font-bold ${
                          lastStepCoinBreakdown.coinsAwarded > 0
                            ? isLight
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-amber-500/25 text-amber-200'
                            : isLight
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {isNewUi ? (
                          <TrailCoinIcon size={15} className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Coins className="w-3.5 h-3.5 text-amber-500" />
                        )}
                        +{lastStepCoinBreakdown.coinsAwarded} {CURRENCY_SHORT}
                      </span>
                      <span className="opacity-85">{lastStepCoinBreakdown.reasonLabel}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Expected Answer + Explanation When Paused After Losing Marks */}
            {phase === 'RESULT_PAUSE' && pendingMarksToClimb !== null && (
              <div className="space-y-3">
                <div
                  className={`p-3.5 rounded-xl border text-xs sm:text-sm space-y-1.5 mc-theme-fade ${
                    isLight
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-white/5 border-white/15'
                  }`}
                >
                  <p className={`leading-relaxed tv-climb-takeaway mc-theme-fade ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
                    <span
                      className={`font-semibold mc-theme-fade ${
                        isLight ? 'text-emerald-700' : 'text-emerald-300'
                      }`}
                    >
                      Correct Answer:{' '}
                    </span>
                    {currentQ.expectedAnswer}
                  </p>
                  {currentQ.explanation &&
                    currentQ.explanation.trim().toLowerCase() !==
                      currentQ.expectedAnswer.trim().toLowerCase() && (
                      <p
                        className={`text-xs tv-climb-explanation leading-relaxed mc-theme-fade ${
                          isLight ? 'text-slate-600' : 'text-slate-300'
                        }`}
                      >
                        <span
                          className={`font-semibold mc-theme-fade ${
                            isLight ? 'text-slate-800' : 'text-slate-200'
                          }`}
                        >
                          Why:{' '}
                        </span>
                        {currentQ.explanation}
                      </p>
                    )}
                </div>

                <div className="pt-0.5 flex flex-wrap items-center justify-between gap-3">
                  <span
                    className={`text-xs tabular-nums mc-theme-fade ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {pendingMarksToClimb > 0
                      ? `Ready to climb with ${pendingMarksToClimb}/10 marks · Press Enter or click Next`
                      : '0/10 marks · Press Enter or click Next to move on'}
                  </span>
                  <button
                    type="button"
                    data-tv-autofocus="true"
                    onClick={handleContinueAfterResult}
                    className="ml-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {currentStepIdx + 1 < totalSteps
                        ? pendingMarksToClimb > 0
                          ? `Next Question · Climb (+${pendingMarksToClimb}/10)`
                          : 'Next Question'
                        : 'Finish Climb'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Answer Controls: TV Remote Button Choices + Subjective Text Input Form */}
            {phase === 'QUESTION' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSubmitSubjective(false);
                }}
                className="space-y-3"
              >
                {tvMode && tvMcqOptions.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {tvMcqOptions.map((choice, optIdx) => {
                        const isWrongPick = tvWrongChoiceIndices.includes(optIdx);
                        return (
                          <button
                            key={`${currentQ.uid}_tv_${optIdx}`}
                            type="button"
                            data-tv-autofocus={!isWrongPick && optIdx === 0 ? 'true' : undefined}
                            disabled={isGrading || submitCooldownSec > 0 || isWrongPick}
                            onClick={() =>
                              void handleSubmitSubjective(false, choice.submitValue, optIdx)
                            }
                            className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-left text-xs sm:text-sm transition-colors cursor-pointer disabled:cursor-not-allowed ${
                              isWrongPick
                                ? isLight
                                  ? 'bg-rose-50 border-rose-200 text-rose-700 opacity-60 line-through'
                                  : 'bg-rose-500/15 border-rose-400/30 text-rose-200 opacity-60 line-through'
                                : isLight
                                ? 'bg-slate-50 border-slate-300 text-slate-900 hover:bg-emerald-50 hover:border-emerald-400'
                                : 'bg-slate-900/90 border-white/15 text-white hover:bg-emerald-500/20 hover:border-emerald-400/60'
                            }`}
                          >
                            <span
                              className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono text-xs font-bold shrink-0 mt-0.5 ${
                                isWrongPick
                                  ? 'bg-rose-500/20 text-rose-400'
                                  : isLight
                                  ? 'bg-slate-200 text-slate-800'
                                  : 'bg-white/15 text-emerald-300'
                              }`}
                            >
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <span className="leading-snug flex-1 font-medium">{choice.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>
                        {isGrading
                          ? 'Checking answer...'
                          : submitCooldownSec > 0
                          ? `Wait ${submitCooldownSec}s before next pick`
                          : 'TV Remote: Use Arrows + OK to pick an answer'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTvShowManualInput((prev) => !prev)}
                        className={`underline underline-offset-2 cursor-pointer ${
                          isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {tvShowManualInput ? 'Hide Typing Box' : 'Type Answer Instead'}
                      </button>
                    </div>
                  </div>
                )}

                {(!tvMode || tvShowManualInput || tvMcqOptions.length === 0) && (
                  <textarea
                    ref={textareaRef}
                    rows={2}
                    value={answerText}
                    disabled={isGrading}
                    onChange={(e) => setAnswerText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if (!isGrading && submitCooldownSec <= 0) {
                          void handleSubmitSubjective(false);
                        }
                      }
                    }}
                    placeholder="Type your answer in your own words... (Enter to submit)"
                    className={`w-full rounded-xl border focus:border-emerald-400 focus:outline-none px-4 py-3 text-sm resize-none mc-theme-fade disabled:opacity-60 ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400'
                        : 'bg-slate-900/90 border-slate-700 text-white placeholder:text-slate-400'
                    }`}
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <span
                    className={`text-[11px] tabular-nums mc-theme-fade ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {bestMarksOnCurrent > 0
                      ? `Best so far: ${bestMarksOnCurrent}/10 marks`
                      : 'Scored out of 10 marks · Next question generated live after each step'}
                  </span>

                  <div className="flex flex-wrap items-center gap-2 ml-auto">
                    <button
                      type="button"
                      disabled={isGrading || isUnlockingHint || Boolean(currentHintText)}
                      onClick={() => void handleUseHint()}
                      title={
                        currentHintText
                          ? 'Hint unlocked for this question'
                          : `Unlock a non-spoiling In-App AI hint for ${HINT_COST_COINS} ${CURRENCY_NAME}`
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold mc-theme-fade-fast-hover cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
                        currentHintText
                          ? isLight
                            ? 'bg-amber-50 border-amber-200 text-amber-700'
                            : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                          : isLight
                          ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                          : 'bg-amber-500/20 border-amber-400/40 text-amber-200 hover:bg-amber-500/30'
                      }`}
                    >
                      {isUnlockingHint ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                      )}
                      <span>
                        {currentHintText
                          ? 'Hint Unlocked'
                          : `Hint (${HINT_COST_COINS} ${CURRENCY_SHORT})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isGrading}
                      onClick={handleSkipQuestion}
                      title="Skip this question and advance to the next step (test anytime in Previous Questions)"
                      className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold mc-theme-fade-fast-hover cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                        isLight
                          ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                          : 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/15'
                      }`}
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      <span>Skip</span>
                    </button>

                    {(isTimedMode || climbMode === 'daytime') &&
                      bestMarksOnCurrent > 0 &&
                      lastMarksScored !== null &&
                      lastMarksScored < 6 && (
                        <button
                          type="button"
                          disabled={isGrading}
                          onClick={() =>
                            lockMarksAndClimb(
                              bestMarksOnCurrent,
                              `Locked ${bestMarksOnCurrent}/10 marks!`,
                              'partial',
                              lostMarksReason ||
                                `Lost ${10 - bestMarksOnCurrent} marks on this attempt.`,
                              answerText.trim()
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold mc-theme-fade-fast-hover cursor-pointer whitespace-nowrap ${
                            isLight
                              ? 'bg-slate-100 border-slate-300 text-slate-800 hover:brightness-95'
                              : 'bg-white/10 border-white/15 text-slate-200 hover:brightness-125'
                          }`}
                        >
                          <span>Climb with {bestMarksOnCurrent}/10</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}

                    {(!tvMode || tvShowManualInput || tvMcqOptions.length === 0) && (
                      <button
                        type="submit"
                        disabled={isGrading || !answerText.trim() || submitCooldownSec > 0}
                        title={
                          submitCooldownSec > 0
                            ? `Submit cooldown active (${submitCooldownSec}s remaining)`
                            : 'Submit your answer'
                        }
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        {isGrading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Checking...</span>
                          </>
                        ) : submitCooldownSec > 0 ? (
                          <>
                            <Clock className="w-4 h-4" />
                            <span className="tabular-nums">Wait {submitCooldownSec}s</span>
                          </>
                        ) : (
                          <>
                            <span>Submit Answer</span>
                            <Send className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </form>
            )}
          </motion.div>
        )}

        {/* SUMMIT / EXPEDITION FINISH OVERLAY */}
        {phase === 'SUMMIT' && !showSummitCutscene && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`my-auto max-w-xl w-full mx-auto border backdrop-blur-md rounded-2xl p-6 sm:p-8 text-center shadow-2xl ${
              isScenicMode ? 'pointer-events-none' : 'pointer-events-auto'
            } space-y-6 mc-theme-fade ${
              isLight
                ? 'bg-white/94 border-emerald-300 text-slate-900'
                : 'bg-slate-950/90 border-emerald-400/30 text-white'
            }`}
          >
            <div
              className={`w-16 h-16 rounded-2xl border flex items-center justify-center mx-auto mc-theme-fade ${
                isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                  : 'bg-emerald-500/20 border-emerald-400/30 text-emerald-300'
              }`}
            >
              <Flag className="w-8 h-8" />
            </div>

            <div>
              <p
                className={`text-xs font-mono font-semibold mb-1 tabular-nums mc-theme-fade ${
                  isLight ? 'text-emerald-700' : 'text-emerald-300'
                }`}
              >
                {isPreviousPracticeRun
                  ? `PREVIOUS QUESTIONS PRACTICE · ${currentAltitude.toLocaleString()}M / ${SUMMIT_ALTITUDE_M.toLocaleString()}M`
                  : isPerfectSummitRun
                  ? `PERFECT ASCENT · ${formatOrdinalAttempt(attemptNumber).toUpperCase()} ATTEMPT · ${currentAltitude.toLocaleString()}M`
                  : `${formatOrdinalAttempt(attemptNumber).toUpperCase()} ATTEMPT · ${currentAltitude.toLocaleString()}M / ${SUMMIT_ALTITUDE_M.toLocaleString()}M`}
              </p>
              <h2
                className={`font-display text-2xl sm:text-3xl font-bold mc-theme-fade ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {isPreviousPracticeRun
                  ? 'Previous Questions Practice Complete!'
                  : isPerfectSummitRun
                  ? climbMode === 'daytime'
                    ? 'Daylight Summit Survived!'
                    : 'Perfect Summit Conquered!'
                  : currentAltitude >= 4300
                  ? 'You Conquered the Summit!'
                  : 'Expedition Complete!'}
              </h2>
              <p
                className={`text-sm mt-2 max-w-md mx-auto mc-theme-fade ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                You scored {earnedMarks} out of {maxTotalMarks} total marks across {totalSteps} In-App AI challenges, lifting your climber to {currentAltitude.toLocaleString()}m.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-left">
              <div
                className={`p-3.5 rounded-xl border mc-theme-fade ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10'
                }`}
              >
                <div
                  className={`flex items-center gap-1 text-xs mb-0.5 mc-theme-fade ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Marks</span>
                </div>
                <p
                  className={`font-mono text-lg font-bold tabular-nums mc-theme-fade ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {Math.round((earnedMarks / maxTotalMarks) * 100)}%
                </p>
              </div>
              <div
                className={`p-3.5 rounded-xl border mc-theme-fade ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10'
                }`}
              >
                <div
                  className={`flex items-center gap-1 text-xs mb-0.5 mc-theme-fade ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  <span>Best Streak</span>
                </div>
                <p
                  className={`font-mono text-lg font-bold tabular-nums mc-theme-fade ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {bestStreak}x
                </p>
              </div>
              <div
                className={`p-3.5 rounded-xl border mc-theme-fade ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10'
                }`}
              >
                <div
                  className={`flex items-center gap-1 text-xs mb-0.5 mc-theme-fade ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  <Mountain className="w-3.5 h-3.5 text-sky-500" />
                  <span>First-Try</span>
                </div>
                <p
                  className={`font-mono text-lg font-bold tabular-nums mc-theme-fade ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {firstTryCount}/{totalSteps}
                </p>
              </div>
              <div
                className={`p-3.5 rounded-xl border mc-theme-fade ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10'
                }`}
              >
                <div
                  className={`flex items-center gap-1 text-xs mb-0.5 mc-theme-fade ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {isNewUi ? (
                    <XpGemIcon size={15} className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Trophy className="w-3.5 h-3.5 text-emerald-500" />
                  )}
                  <span>XP Saved</span>
                </div>
                <p
                  className={`font-mono text-lg font-bold tabular-nums mc-theme-fade ${
                    isLight ? 'text-emerald-700' : 'text-emerald-300'
                  }`}
                >
                  {savingScore ? '...' : awardedXp !== null ? `+${awardedXp}` : 'Saved'}
                </p>
              </div>
              <div
                className={`p-3.5 rounded-xl border mc-theme-fade col-span-2 sm:col-span-1 ${
                  isLight ? 'bg-amber-50/75 border-amber-200' : 'bg-amber-500/10 border-amber-400/25'
                }`}
              >
                <div
                  className={`flex items-center gap-1 text-xs mb-0.5 mc-theme-fade ${
                    isLight ? 'text-amber-700' : 'text-amber-200'
                  }`}
                >
                  {isNewUi ? (
                    <TrailCoinIcon size={15} className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Coins className="w-3.5 h-3.5 text-amber-500" />
                  )}
                  <span>{CURRENCY_SHORT}</span>
                </div>
                <p
                  className={`font-mono text-lg font-bold tabular-nums mc-theme-fade ${
                    isLight ? 'text-amber-800' : 'text-amber-300'
                  }`}
                >
                  +{runCoinsEarned}
                </p>
              </div>
            </div>

            {summitCoinBreakdown && (
              <div
                className={`px-3.5 py-2 rounded-xl border text-xs inline-flex flex-wrap items-center justify-center gap-2 ${
                  isLight
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-amber-500/10 border-amber-400/25 text-amber-200'
                }`}
              >
                <Award className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>{summitCoinBreakdown.reasonLabel}</span>
              </div>
            )}

            {totalMistakes > 0 && (
              <p className={`text-xs mc-theme-fade ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {totalMistakes} skipped or slipped foothold{totalMistakes > 1 ? 's' : ''} during the ascent—open Previous Questions anytime to test and practice them!
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {userId && !isPreviousPracticeRun && (isPerfectSummitRun || currentAltitude >= 4300) && (
                <button
                  type="button"
                  onClick={() => setShowShareModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl shadow-md transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share This Achievement</span>
                </button>
              )}
              {isPerfectSummitRun && !isPreviousPracticeRun && (
                <button
                  type="button"
                  onClick={() => setShowSummitCutscene(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-amber-950 bg-amber-200 hover:bg-amber-100 rounded-xl transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Replay Cutscene</span>
                </button>
              )}
              {savedPreviousQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPreviousModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-xl transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Previous Questions ({savedPreviousQuestions.length})</span>
                </button>
              )}
              <button
                type="button"
                data-tv-autofocus="true"
                onClick={() =>
                  climbMode === 'daytime'
                    ? startDayTimeBriefing(attemptNumber + 1)
                    : startStandardExpedition(null, 1)
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{climbMode === 'daytime' ? 'Play Day Time Again' : 'New Fresh Climb'}</span>
              </button>
              <button
                type="button"
                onClick={returnToMenu}
                className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold border rounded-xl mc-theme-fade-fast-hover cursor-pointer ${
                  isLight
                    ? 'text-slate-800 bg-slate-100 border-slate-300 hover:brightness-95'
                    : 'text-white bg-white/10 border-white/15 hover:brightness-125'
                }`}
              >
                <Award className="w-4 h-4" />
                <span>Change Settings</span>
              </button>
            </div>
          </motion.div>
        )}
      </main>

      {/* PREVIOUS QUESTIONS PRACTICE MODAL (ACCESSIBLE ANYTIME, NO SUMMIT CUTSCENE) */}
      {showPreviousModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Previous Questions Practice"
          className="fixed inset-0 z-[75] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            className={`w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-slate-900 border-white/15 text-white'
            }`}
          >
            <div
              className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
                isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-slate-950/60'
              }`}
            >
              <div>
                <h3 className="font-display text-lg font-bold">
                  Previous Questions ({savedPreviousQuestions.length})
                </h3>
                <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Test any saved question anytime—practice runs will not trigger the Summit Cutscene.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreviousModal(false)}
                aria-label="Close Previous Questions"
                className={`p-1.5 rounded-lg cursor-pointer ${
                  isLight ? 'text-slate-500 hover:bg-slate-200' : 'text-slate-400 hover:bg-white/10'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {savedPreviousQuestions.map((item, idx) => {
                const isRevealed = Boolean(revealedAnswerIds[item.question.uid]);
                const perfect = item.marks >= MAX_MARKS_PER_QUESTION;
                return (
                  <div
                    key={`${item.stepNumber}_${item.question.uid}_${idx}`}
                    className={`p-4 rounded-xl border space-y-2 ${
                      isLight
                        ? 'bg-slate-50 border-slate-200'
                        : 'bg-slate-950/60 border-white/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-mono font-semibold">
                        <span className={isLight ? 'text-emerald-700' : 'text-emerald-300'}>
                          #{idx + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="uppercase">{item.question.difficulty}</span>
                        {item.question.disaster && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-500">{item.question.disaster.title}</span>
                          </>
                        )}
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          perfect
                            ? 'text-emerald-500'
                            : item.marks >= 6
                            ? 'text-sky-500'
                            : 'text-rose-500'
                        }`}
                      >
                        {item.marks}/10 marks
                      </span>
                    </div>

                    <p className="text-sm font-semibold leading-snug">{item.question.prompt}</p>

                    <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                      <span className="font-semibold">Last answer: </span>
                      {item.userAnswer}
                    </p>

                    {item.lostMarksReason && (
                      <p className={`text-xs ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                        {item.lostMarksReason}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedAnswerIds((prev) => ({
                            ...prev,
                            [item.question.uid]: !isRevealed,
                          }))
                        }
                        className={`text-xs font-semibold underline underline-offset-2 cursor-pointer ${
                          isLight ? 'text-sky-700' : 'text-sky-300'
                        }`}
                      >
                        {isRevealed ? 'Hide Expected Answer' : 'View Expected Answer'}
                      </button>

                      <button
                        type="button"
                        onClick={() => startPreviousQuestionsTest([item.question])}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer bg-emerald-600 hover:bg-emerald-500 text-white"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Test This Question</span>
                      </button>
                    </div>

                    {isRevealed && (
                      <div
                        className={`mt-2 p-3 rounded-lg text-xs border ${
                          isLight
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                            : 'bg-emerald-500/10 border-emerald-400/30 text-emerald-100'
                        }`}
                      >
                        <p className="font-semibold mb-0.5">Expected Answer:</p>
                        <p className="leading-relaxed">{item.question.expectedAnswer}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div
              className={`px-5 py-4 border-t flex flex-wrap items-center justify-between gap-3 ${
                isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-slate-950/60'
              }`}
            >
              <button
                type="button"
                onClick={() => setShowPreviousModal(false)}
                className={`px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                  isLight
                    ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                Close
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {savedPreviousQuestions.some((h) => h.marks < MAX_MARKS_PER_QUESTION) && (
                  <button
                    type="button"
                    onClick={() =>
                      startPreviousQuestionsTest(
                        savedPreviousQuestions
                          .filter((h) => h.marks < MAX_MARKS_PER_QUESTION)
                          .map((h) => h.question)
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>
                      Test Missed (
                      {savedPreviousQuestions.filter((h) => h.marks < MAX_MARKS_PER_QUESTION).length})
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    startPreviousQuestionsTest(savedPreviousQuestions.map((h) => h.question))
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Test All ({savedPreviousQuestions.length})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DAY TIME CLIMB ANIMATED SUNRISE CUTSCENE BRIEFING (FULL SCREEN) */}
      <DayTimeStartCutscene
        isOpen={phase === 'DAYTIME_INTRO'}
        courseTitle={course.title}
        totalQuestions={totalSteps}
        dayTimeDurationSec={DAYTIME_CLIMB_SECONDS}
        onBeginAscent={launchDayTimeAscent}
        onBackToMenu={returnToMenu}
      />

      {/* ANIMATED NIGHTFALL LOST IN DARKNESS CUTSCENE (FULL SCREEN) */}
      <NightLostCutscene
        isOpen={phase === 'NIGHT_GAME_OVER'}
        courseTitle={course.title}
        altitudeMeters={currentAltitude}
        stepsCleared={climbHistory.length}
        totalSteps={totalSteps}
        earnedMarks={earnedMarks}
        maxTotalMarks={maxTotalMarks}
        hasPreviousQuestions={savedPreviousQuestions.length > 0}
        onOpenPreviousQuestions={() => setShowPreviousModal(true)}
        onRetryDayTime={() => startDayTimeBriefing(attemptNumber + 1)}
        onReturnToMenu={returnToMenu}
      />

      {/* DAY TIME CLIMB ANIMATED SUNRISE CUTSCENE BRIEFING (FULL SCREEN) */}
      <DayTimeStartCutscene
        isOpen={phase === 'DAYTIME_INTRO'}
        courseTitle={course.title}
        totalQuestions={totalSteps}
        dayTimeDurationSec={DAYTIME_CLIMB_SECONDS}
        onBeginAscent={launchDayTimeAscent}
        onBackToMenu={returnToMenu}
      />

      {/* ANIMATED NIGHTFALL LOST IN DARKNESS CUTSCENE (FULL SCREEN) */}
      <NightLostCutscene
        isOpen={phase === 'NIGHT_GAME_OVER'}
        courseTitle={course.title}
        altitudeMeters={currentAltitude}
        stepsCleared={climbHistory.length}
        totalSteps={totalSteps}
        earnedMarks={earnedMarks}
        maxTotalMarks={maxTotalMarks}
        hasPreviousQuestions={savedPreviousQuestions.length > 0}
        onOpenPreviousQuestions={() => setShowPreviousModal(true)}
        onRetryDayTime={() => startDayTimeBriefing(attemptNumber + 1)}
        onReturnToMenu={returnToMenu}
      />

      {/* PERFECT SUMMIT VICTORY CUTSCENE */}
      <SummitCutscene
        isOpen={showSummitCutscene}
        courseTitle={course.title}
        totalQuestions={totalSteps}
        earnedMarks={earnedMarks}
        maxTotalMarks={maxTotalMarks}
        altitudeMeters={currentAltitude}
        attemptNumber={attemptNumber}
        isLight={isLight}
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

      {/* SHARE SUMMIT ACHIEVEMENT MODAL */}
      {userId && (
        <ShareAchievementModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          uid={userId}
          defaultPersonName={defaultPersonName}
          courseId={course.id}
          defaultTopic={course.title}
          defaultTries={Math.max(attemptNumber, expeditionTryCount)}
          scorePercent={
            maxTotalMarks > 0 ? Math.round((earnedMarks / maxTotalMarks) * 100) : 100
          }
          isPerfect={isPerfectSummitRun}
        />
      )}

      {/* OFFLINE AI MODELS & LOCAL MINI-LLM OPT-IN MODAL */}
      <LocalAiModelModal
        isOpen={showModelModal}
        onClose={() => setShowModelModal(false)}
        chapterTitle={course.title}
      />
    </div>
  );
};


