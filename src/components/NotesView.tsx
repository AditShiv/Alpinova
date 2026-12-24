import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Circle,
  Coins,
  Compass,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Flag,
  HelpCircle,
  Lightbulb,
  Loader2,
  Pencil,
  PhoneCall,
  RotateCcw,
  Search,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { formatUserError } from '../lib/errorMessages';
import { exportChapterNotesPdf } from '../lib/notesPdfExport';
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
import { formatThinkingLevelLabel, formatTranslatorModelName } from '../lib/chapterLanguage';
import { AdminCourseGenerationMeta, AiContentTarget, StudyCourse, UserProfile } from '../types/study';
import { shuffleMcqList } from '../lib/quizShuffle';
import { useUiTheme } from '../lib/uiTheme';
import { hasReachedChapterSummit, OllieCallModal } from './OllieCallModal';
import { TrailCoinIcon } from './SoftCurrencyIcons';

interface NotesViewProps {
  course: StudyCourse;
  profile?: UserProfile;
  isAdmin?: boolean;
  generationMeta?: AdminCourseGenerationMeta | null;
  onEditAiContent?: (target: AiContentTarget) => void;
  onReportAiContent?: (target: AiContentTarget) => void;
  onActivateDoubleRations?: () => Promise<void>;
  onConsumeCompassClue?: () => Promise<void>;
  onSaveQuizScore: (
    scorePercent: number,
    coinsDelta?: number,
    answerEvents?: Array<{ questionKey: string; topic: string; isCorrect: boolean }>
  ) => Promise<number>;
  onSwitchToClimb: () => void;
  onSwitchToFlashcards: () => void;
  onOpenCallOllie?: (course: StudyCourse) => void;
}

type NotesSectionTab =
  | 'summary'
  | 'concepts'
  | 'study-guide'
  | 'practice-quiz';

export const NotesView: React.FC<NotesViewProps> = ({
  course,
  profile,
  isAdmin = false,
  generationMeta,
  onEditAiContent,
  onReportAiContent,
  onActivateDoubleRations,
  onConsumeCompassClue,
  onSaveQuizScore,
  onSwitchToClimb,
  onSwitchToFlashcards,
  onOpenCallOllie,
}) => {
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const [activeTab, setActiveTab] = useState<NotesSectionTab>('summary');
  const [conceptQuery, setConceptQuery] = useState('');
  const [checkedObjectives, setCheckedObjectives] = useState<Record<number, boolean>>({});
  const [revealedAnswers, setRevealedAnswers] = useState<Record<number, boolean>>({});
  const [callModalOpen, setCallModalOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  // Practice Quiz State
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [solvedQuestions, setSolvedQuestions] = useState<Record<string, boolean>>({});
  const [wrongAttemptsMap, setWrongAttemptsMap] = useState<Record<string, number[]>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizSoundMuted, setQuizSoundMutedState] = useState(() => isQuizSoundMuted());
  const [awardedXp, setAwardedXp] = useState<number | null>(null);
  const [savingScore, setSavingScore] = useState(false);
  const [coinBreakdown, setCoinBreakdown] = useState<CoinRewardBreakdown | null>(null);
  const [totalSessionCoins, setTotalSessionCoins] = useState(0);
  const [quizAttemptKey, setQuizAttemptKey] = useState(0);
  const [compassEliminatedMap, setCompassEliminatedMap] = useState<Record<string, number[]>>({});
  const [compassUsedInQuiz, setCompassUsedInQuiz] = useState(false);
  const [compassBusy, setCompassBusy] = useState(false);
  const [doubleRationsBusy, setDoubleRationsBusy] = useState(false);
  const [perkError, setPerkError] = useState<string | null>(null);
  const quizFocusTracker = useTabFocusTracker();
  const doubleRations = useDoubleRationsStatus(profile);
  const compassClueCount = sanitizeCompassClueCount(profile?.compassClueCount);

  useEffect(() => {
    setQuizAnswers({});
    setSolvedQuestions({});
    setWrongAttemptsMap({});
    setQuizSubmitted(false);
    setAwardedXp(null);
    setCoinBreakdown(null);
    setTotalSessionCoins(0);
    setCompassEliminatedMap({});
    setCompassUsedInQuiz(false);
    setPerkError(null);
    setQuizAttemptKey((k) => k + 1);
  }, [course.id]);

  const shuffledPracticeQuiz = useMemo(
    () => shuffleMcqList(course.practiceQuiz),
    [course.id, course.practiceQuiz, quizAttemptKey]
  );

  useEffect(() => {
    if (activeTab === 'practice-quiz' && !quizSubmitted) {
      quizFocusTracker.startTracking();
    } else if (activeTab !== 'practice-quiz') {
      quizFocusTracker.stopTracking();
    }
  }, [activeTab, quizSubmitted, quizFocusTracker]);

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

  const filteredConcepts = useMemo(() => {
    const q = conceptQuery.trim().toLowerCase();
    if (!q) return course.keyConcepts;
    return course.keyConcepts.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.explanation.toLowerCase().includes(q) ||
        c.intuition.toLowerCase().includes(q)
    );
  }, [conceptQuery, course.keyConcepts]);

  const answeredCount = Object.keys(quizAnswers).length;
  const totalQuestions = shuffledPracticeQuiz.length;

  const correctCount = useMemo(() => {
    return shuffledPracticeQuiz.reduce((acc, q) => {
      return acc + (solvedQuestions[q.id] ? 1 : 0);
    }, 0);
  }, [shuffledPracticeQuiz, solvedQuestions]);

  const hasPendingReattempts = useMemo(() => {
    if (!quizSubmitted) return false;
    return shuffledPracticeQuiz.some((q) => {
      if (solvedQuestions[q.id]) return false;
      const chosen = quizAnswers[q.id];
      const wrongs = wrongAttemptsMap[q.id] || [];
      return chosen !== undefined && !wrongs.includes(chosen);
    });
  }, [quizSubmitted, shuffledPracticeQuiz, solvedQuestions, quizAnswers, wrongAttemptsMap]);

  async function handleGradeOrReattemptQuiz() {
    if (totalQuestions === 0) return;

    let newlySolved = 0;
    let newlyWrong = 0;
    const nextSolved = { ...solvedQuestions };
    const nextWrongMap = { ...wrongAttemptsMap };

    shuffledPracticeQuiz.forEach((q) => {
      if (nextSolved[q.id]) return; // Already solved
      const chosen = quizAnswers[q.id];
      if (chosen === undefined) return;

      if (chosen === q.correctIndex) {
        nextSolved[q.id] = true;
        newlySolved++;
      } else {
        newlyWrong++;
        const currentWrongs = nextWrongMap[q.id] || [];
        if (!currentWrongs.includes(chosen)) {
          nextWrongMap[q.id] = [...currentWrongs, chosen];
        }
      }
    });

    setSolvedQuestions(nextSolved);
    setWrongAttemptsMap(nextWrongMap);
    setQuizSubmitted(true);

    const updatedCorrectCount = shuffledPracticeQuiz.reduce(
      (acc, q) => acc + (nextSolved[q.id] ? 1 : 0),
      0
    );

    const snap = quizFocusTracker.getSnapshot();
    let coinsAwarded = 0;
    if (newlySolved > 0) {
      const baseReward = computeFocusCoinReward({
        activity: 'practice-quiz',
        performanceRatio: newlySolved / Math.max(1, totalQuestions),
        elapsedSec: snap.elapsedSec,
        stayedOnTab: snap.stayedOnTab,
        itemCount: newlySolved,
        isReplay: quizSubmitted,
      });
      const reward = applyDoubleRationsToCoinReward(baseReward, doubleRations.isActive);
      coinsAwarded = reward.coinsAwarded;
      setCoinBreakdown(reward);
      if (coinsAwarded > 0) {
        setTotalSessionCoins((c) => c + coinsAwarded);
        playCoinSound();
      }
    } else {
      quizFocusTracker.stopTracking();
    }

    if (updatedCorrectCount < totalQuestions) {
      quizFocusTracker.startTracking();
    } else {
      quizFocusTracker.stopTracking();
    }

    if (coinsAwarded === 0) {
      if (updatedCorrectCount === totalQuestions || (newlySolved > 0 && newlyWrong === 0)) {
        playCorrectSound();
      } else {
        playWrongSound();
      }
    }

    const percent = Math.round((updatedCorrectCount / totalQuestions) * 100);
    const answerEvents = shuffledPracticeQuiz
      .filter((q) => quizAnswers[q.id] !== undefined)
      .map((q) => {
        const promptText = q.question || '';
        const norm = promptText
          .toLowerCase()
          .replace(/[–—-]/g, ' ')
          .replace(/[^a-z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim() || q.id;
        let hash = 0x811c9dc5;
        for (let i = 0; i < norm.length; i += 1) {
          hash ^= norm.charCodeAt(i);
          hash = Math.imul(hash, 0x01000193);
        }
        return {
          questionKey: `q_${(hash >>> 0).toString(16).padStart(8, '0')}`,
          topic: course.title.trim().slice(0, 80),
          isCorrect: quizAnswers[q.id] === q.correctIndex,
        };
      });

    setSavingScore(true);
    try {
      const xp = await onSaveQuizScore(percent, coinsAwarded, answerEvents);
      setAwardedXp(xp);
    } finally {
      setSavingScore(false);
    }
  }

  function handleResetQuiz() {
    setQuizAnswers({});
    setSolvedQuestions({});
    setWrongAttemptsMap({});
    setQuizSubmitted(false);
    setAwardedXp(null);
    setCoinBreakdown(null);
    setTotalSessionCoins(0);
    setCompassEliminatedMap({});
    setCompassUsedInQuiz(false);
    setPerkError(null);
    setQuizAttemptKey((k) => k + 1);
    quizFocusTracker.startTracking();
  }

  async function handleActivateDoubleRationsClick() {
    if (!onActivateDoubleRations || doubleRationsBusy || doubleRations.charges <= 0) return;
    setDoubleRationsBusy(true);
    setPerkError(null);
    try {
      await onActivateDoubleRations();
    } catch (err: any) {
      setPerkError(formatUserError(err, 'Could not activate Double Rations right now.'));
    } finally {
      setDoubleRationsBusy(false);
    }
  }

  async function handleUseCompassClue(q: StudyCourse['practiceQuiz'][number]) {
    if (
      !onConsumeCompassClue ||
      compassBusy ||
      compassUsedInQuiz ||
      compassClueCount <= 0 ||
      solvedQuestions[q.id]
    ) {
      return;
    }
    const existingEliminated = [
      ...(wrongAttemptsMap[q.id] || []),
      ...(compassEliminatedMap[q.id] || []),
    ];
    const picked = pickCompassClueEliminationIndex(
      q.options.length,
      q.correctIndex,
      existingEliminated
    );
    if (picked === null) return;

    setCompassBusy(true);
    setPerkError(null);
    try {
      await onConsumeCompassClue();
      setCompassUsedInQuiz(true);
      setCompassEliminatedMap((prev) => ({
        ...prev,
        [q.id]: [...(prev[q.id] || []), picked],
      }));
      setQuizAnswers((prev) => {
        if (prev[q.id] !== picked) return prev;
        const copy = { ...prev };
        delete copy[q.id];
        return copy;
      });
    } catch (err: any) {
      setPerkError(formatUserError(err, 'Could not use Compass Clue right now.'));
    } finally {
      setCompassBusy(false);
    }
  }

  async function handleDownloadPdf() {
    if (exportingPdf) return;
    setExportingPdf(true);
    setPdfNotice(null);
    try {
      await exportChapterNotesPdf(course);
    } catch (err) {
      setPdfNotice(formatUserError(err, 'Could not generate the PDF right now. Please try again.'));
    } finally {
      setExportingPdf(false);
    }
  }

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

  return (
    <div className="space-y-6">
      {/* Chapter Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
              <span className="font-semibold text-emerald-700">{course.subject}</span>
              <span aria-hidden="true">·</span>
              <span>{course.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{course.estimatedMinutes} min study</span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[240px]">{course.sourceFileName}</span>
              {isAdmin &&
                (generationMeta?.lastRegeneratedByModel || generationMeta?.generatedByModel) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono text-[11px] font-semibold"
                      title={
                        generationMeta.lastRegeneratedByModel && generationMeta.generatedByModel
                          ? `Generated by ${formatTranslatorModelName(generationMeta.generatedByModel)} · Last regenerated by ${formatTranslatorModelName(generationMeta.lastRegeneratedByModel)}`
                          : 'Visible to admin only'
                      }
                    >
                      <Cpu className="w-3 h-3 shrink-0" />
                      <span>
                        {generationMeta.lastRegeneratedByModel
                          ? `Regen: ${formatTranslatorModelName(generationMeta.lastRegeneratedByModel)}${
                              generationMeta.lastRegeneratedThinkingLevel
                                ? ` (${formatThinkingLevelLabel(generationMeta.lastRegeneratedThinkingLevel)})`
                                : ''
                            }`
                          : `Gen: ${formatTranslatorModelName(generationMeta.generatedByModel)}${
                              generationMeta.generatedThinkingLevel
                                ? ` (${formatThinkingLevelLabel(generationMeta.generatedThinkingLevel)})`
                                : ''
                            }`}
                      </span>
                    </span>
                  </>
                )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              {course.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {hasReachedChapterSummit(course) && (
              <button
                type="button"
                onClick={() => {
                  if (onOpenCallOllie) onOpenCallOllie(course);
                  else setCallModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400 hover:from-emerald-300 hover:to-sky-300 rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap"
                title="Talk with Ollie via Gemini Live Voice (Puck Voice) about this chapter"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Call Ollie</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
              title="Download Summaries, Key Concepts, Study Guide, and Practice Quiz as a student-friendly PDF"
            >
              {exportingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
              ) : (
                <Download className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span>{exportingPdf ? 'Preparing PDF...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToFlashcards}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              Review Flashcards
            </button>
            {course.gamifiedCourse.enabled && (
              <button
                type="button"
                onClick={onSwitchToClimb}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                Open Mastery Climb
              </button>
            )}
          </div>
        </div>

        {pdfNotice && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
            <span>{pdfNotice}</span>
            <button
              type="button"
              onClick={() => setPdfNotice(null)}
              className="font-semibold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Section Tabs */}
        <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
          {[
            { id: 'summary', label: 'Summaries' },
            { id: 'concepts', label: `Key Concepts (${course.keyConcepts.length})` },
            { id: 'study-guide', label: 'Study Guide' },
            { id: 'practice-quiz', label: `Practice Quiz (${course.practiceQuiz.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as NotesSectionTab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: Summaries */}
      {activeTab === 'summary' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                <BookOpen className="w-4 h-4" />
                <span>Chapter Overview</span>
              </div>
              {renderAiActionButton({
                courseId: course.id,
                courseTitle: course.title,
                subject: course.subject,
                sectionType: 'summary_overview',
                itemLabel: 'Chapter Overview',
                contentSnapshot: course.summary.overview.slice(0, 1400),
              })}
            </div>
            <div className="text-slate-700 leading-relaxed whitespace-pre-line text-[15px] max-w-4xl">
              {course.summary.overview}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-xl font-bold text-slate-900 px-1">
              Section-by-Section Breakdown
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {course.summary.sectionSummaries.map((sec, idx) => (
                <article
                  key={idx}
                  className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <p className="text-xs font-mono text-slate-400">
                        Section {String(idx + 1).padStart(2, '0')}
                      </p>
                      {renderAiActionButton({
                        courseId: course.id,
                        courseTitle: course.title,
                        subject: course.subject,
                        sectionType: 'summary_section',
                        itemLabel: `Section ${idx + 1}: ${sec.heading}`,
                        itemIndex: idx,
                        contentSnapshot: `${sec.heading}\n${sec.summary}\nCore Takeaway: ${sec.takeaway}`.slice(0, 1400),
                      })}
                    </div>
                    <h3 className="font-display text-lg font-semibold text-slate-900 mb-2.5">
                      {sec.heading}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed mb-4">
                      {sec.summary}
                    </p>
                  </div>
                  <div className="pt-3.5 border-t border-slate-100">
                    <p className="text-xs font-semibold text-emerald-800 mb-0.5">Core Takeaway</p>
                    <p className="text-xs text-slate-700 leading-relaxed">{sec.takeaway}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tab 2: Key Concepts */}
      {activeTab === 'concepts' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={conceptQuery}
              onChange={(e) => setConceptQuery(e.target.value)}
              placeholder="Filter key concepts, rules, or examples..."
              className="flex-1 min-w-0 text-sm bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
            />
            {conceptQuery && (
              <button
                type="button"
                onClick={() => setConceptQuery('')}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {filteredConcepts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              No concepts matched &ldquo;{conceptQuery}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {filteredConcepts.map((concept, idx) => {
                const canonicalIdx = course.keyConcepts.findIndex((c) => c.id === concept.id);
                return (
                <article
                  key={concept.id}
                  className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="text-xs font-mono text-slate-400">
                        Concept {String((canonicalIdx >= 0 ? canonicalIdx : idx) + 1).padStart(2, '0')}
                      </p>
                      {renderAiActionButton({
                        courseId: course.id,
                        courseTitle: course.title,
                        subject: course.subject,
                        sectionType: 'key_concept',
                        itemId: concept.id,
                        itemIndex: canonicalIdx >= 0 ? canonicalIdx : idx,
                        itemLabel: `Concept: ${concept.title}`,
                        contentSnapshot: `${concept.title}\n${concept.explanation}${concept.formulaOrRule ? `\nRule: ${concept.formulaOrRule}` : ''}`.slice(0, 1400),
                      })}
                    </div>
                    <h3 className="font-display text-xl font-bold text-slate-900">
                      {concept.title}
                    </h3>
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed">
                    {concept.explanation}
                  </p>

                  {concept.formulaOrRule && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-xs font-semibold text-slate-500 mb-1">
                        Rule / Formula
                      </p>
                      <p className="font-mono text-xs sm:text-sm text-slate-900 break-words">
                        {concept.formulaOrRule}
                      </p>
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-100 space-y-3 text-sm">
                    <div className="flex items-start gap-2.5">
                      <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-slate-900">Intuition: </span>
                        <span className="text-slate-600">{concept.intuition}</span>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <ChevronRight className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-slate-900">Example: </span>
                        <span className="text-slate-600">{concept.example}</span>
                      </div>
                    </div>
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Study Guide (Studies, Learning Objectives, Active Recall, Common Pitfalls) */}
      {activeTab === 'study-guide' && (
        <div className="space-y-6">
          {/* Learning Objectives Checklist */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 mb-1">
              Chapter Mastery Checklist
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Check off each objective as you confirm you can explain it without looking at notes.
            </p>
            <div className="space-y-2.5">
              {course.studyGuide.objectives.map((obj, idx) => {
                const checked = !!checkedObjectives[idx];
                return (
                  <div
                    key={idx}
                    className={`w-full flex items-start justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
                      checked
                        ? 'border-emerald-200 bg-emerald-50/50 text-slate-700'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setCheckedObjectives((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="flex-1 flex items-start gap-3 text-left cursor-pointer"
                    >
                      {checked ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-300 shrink-0 mt-0.5" />
                      )}
                      <span className={`text-sm leading-relaxed ${checked ? 'line-through text-slate-500' : ''}`}>
                        {obj}
                      </span>
                    </button>
                    {renderAiActionButton({
                      courseId: course.id,
                      courseTitle: course.title,
                      subject: course.subject,
                      sectionType: 'study_objective',
                      itemIndex: idx,
                      itemLabel: `Mastery Objective ${idx + 1}`,
                      contentSnapshot: obj.slice(0, 1400),
                    })}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Active Recall Prompts */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-sky-700 mb-1">
              <HelpCircle className="w-4 h-4" />
              <span>Active Recall Self-Tests</span>
            </div>
            <p className="text-xs text-slate-500 mb-5">
              Answer each question aloud or on paper before revealing the model explanation.
            </p>
            <div className="space-y-4">
              {course.studyGuide.activeRecallPrompts.map((item, idx) => {
                const isOpen = !!revealedAnswers[idx];
                return (
                  <div
                    key={idx}
                    className="border border-slate-200 rounded-xl p-4 bg-slate-50/50"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900 leading-relaxed flex-1 min-w-[200px]">
                        {idx + 1}. {item.question}
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        {renderAiActionButton({
                          courseId: course.id,
                          courseTitle: course.title,
                          subject: course.subject,
                          sectionType: 'active_recall',
                          itemIndex: idx,
                          itemLabel: `Active Recall Q${idx + 1}`,
                          contentSnapshot: `Q: ${item.question}\nModel Answer: ${item.modelAnswer}`.slice(0, 1400),
                        })}
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedAnswers((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {isOpen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          {isOpen ? 'Hide Answer' : 'Reveal Answer'}
                        </button>
                      </div>
                    </div>
                    {isOpen && (
                      <div className="mt-3 pt-3 border-t border-slate-200 text-sm text-slate-700 leading-relaxed">
                        {item.modelAnswer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Common Pitfalls */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-700 mb-4">
              <AlertTriangle className="w-4 h-4" />
              <span>Common Pitfalls &amp; Misconceptions</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {course.studyGuide.commonPitfalls.map((pitfall, idx) => (
                <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-rose-700">
                      Pitfall: {pitfall.misconception}
                    </p>
                    {renderAiActionButton({
                      courseId: course.id,
                      courseTitle: course.title,
                      subject: course.subject,
                      sectionType: 'common_pitfall',
                      itemIndex: idx,
                      itemLabel: `Common Pitfall ${idx + 1}`,
                      contentSnapshot: `Pitfall: ${pitfall.misconception}\nCorrection: ${pitfall.correction}`.slice(0, 1400),
                    })}
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    <span className="font-semibold text-emerald-700">Correction: </span>
                    {pitfall.correction}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tab 4: Interactive Practice Quiz */}
      {activeTab === 'practice-quiz' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Chapter Practice Quiz
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    const next = !quizSoundMuted;
                    setQuizSoundMutedState(next);
                    setQuizSoundMuted(next);
                  }}
                  title={quizSoundMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  {quizSoundMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <span
                  title={
                    quizFocusTracker.stayedOnTab
                      ? 'Stay on this tab and answer in steady time for maximum Trail Coins!'
                      : 'Tab switch detected — stay on this tab next time for Focus Bonus Trail Coins'
                  }
                  className={`tv-hide inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                    quizFocusTracker.stayedOnTab
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{quizFocusTracker.stayedOnTab ? 'Focus Bonus Active' : 'Tab Switched'}</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {quizSubmitted
                  ? `${correctCount} of ${totalQuestions} questions solved · Best Score: ${course.practiceQuizBestScore || 0}%`
                  : `${answeredCount} of ${totalQuestions} answered · Best Score: ${course.practiceQuizBestScore || 0}%`}
              </p>
              {coinBreakdown && (
                <p className="text-xs text-amber-800 mt-1 inline-flex items-center gap-1.5 font-medium">
                  {isNewUi ? (
                    <TrailCoinIcon size={16} className="w-4 h-4 shrink-0" />
                  ) : (
                    <Coins className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  )}
                  <span>
                    +{totalSessionCoins} {CURRENCY_SHORT} · {coinBreakdown.reasonLabel}
                  </span>
                </p>
              )}
              {(doubleRations.isActive ||
                doubleRations.charges > 0 ||
                compassClueCount > 0 ||
                compassUsedInQuiz) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {doubleRations.isActive ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                      <Timer className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>2x Coins Active · {doubleRations.remainingLabel} (0 XP boost)</span>
                    </span>
                  ) : doubleRations.charges > 0 && onActivateDoubleRations ? (
                    <button
                      type="button"
                      disabled={doubleRationsBusy}
                      onClick={() => void handleActivateDoubleRationsClick()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[11px] font-semibold text-amber-900 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <Timer className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>
                        {doubleRationsBusy
                          ? 'Activating...'
                          : `Activate 2x Coins (${doubleRations.charges})`}
                      </span>
                    </button>
                  ) : null}

                  {(compassClueCount > 0 || compassUsedInQuiz) && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                        compassUsedInQuiz
                          ? 'bg-slate-50 border-slate-200 text-slate-600'
                          : 'bg-sky-50 border-sky-200 text-sky-900'
                      }`}
                    >
                      <Compass className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>
                        {compassUsedInQuiz
                          ? 'Compass Clue used (1/1 this quiz)'
                          : `Compass Clue: ${compassClueCount} ready (1/quiz)`}
                      </span>
                    </span>
                  )}
                </div>
              )}
              {perkError && (
                <p className="text-xs text-rose-700 mt-1.5 font-medium">{perkError}</p>
              )}
            </div>

            {quizSubmitted ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="text-right">
                  <p className="text-sm font-bold text-emerald-700 tabular-nums">
                    Score: {Math.round((correctCount / Math.max(1, totalQuestions)) * 100)}% ({correctCount}/{totalQuestions})
                  </p>
                  {awardedXp !== null && (
                    <p className="text-xs font-mono text-slate-500">
                      +{awardedXp} XP{totalSessionCoins > 0 ? ` · +${totalSessionCoins} ${CURRENCY_SHORT}` : ''}
                    </p>
                  )}
                </div>

                {correctCount < totalQuestions && (
                  <button
                    type="button"
                    onClick={handleGradeOrReattemptQuiz}
                    disabled={!hasPendingReattempts || savingScore}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {savingScore ? 'Checking...' : 'Check Re-attempts'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleResetQuiz}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retake Quiz
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGradeOrReattemptQuiz}
                disabled={answeredCount < totalQuestions || savingScore}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {savingScore ? 'Grading...' : 'Grade Practice Quiz'}
              </button>
            )}
          </div>

          {quizSubmitted && correctCount < totalQuestions && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-amber-950">
                  {totalQuestions - correctCount} question{totalQuestions - correctCount > 1 ? 's need' : ' needs'} a re-attempt
                </p>
                <p className="text-amber-800">
                  Wrong selections are crossed out in red. Choose a different option for each unsolved question below, then click <strong>Check Re-attempts</strong>!
                </p>
              </div>
            </div>
          )}

          <div className="space-y-4">
            {shuffledPracticeQuiz.map((q, qIdx) => {
              const selected = quizAnswers[q.id];
              const isSolved = !!solvedQuestions[q.id];
              const wrongAttempts = wrongAttemptsMap[q.id] || [];
              const compassEliminated = compassEliminatedMap[q.id] || [];
              const eliminatedUnion = new Set([...wrongAttempts, ...compassEliminated]);
              const uneliminatedCount = q.options.filter((_, i) => !eliminatedUnion.has(i)).length;
              const canUseCompass =
                Boolean(onConsumeCompassClue) &&
                !isSolved &&
                !compassUsedInQuiz &&
                compassClueCount > 0 &&
                uneliminatedCount >= 3;
              const canonicalIdx = course.practiceQuiz.findIndex((pq) => pq.id === q.id);
              const canonicalQ = canonicalIdx >= 0 ? course.practiceQuiz[canonicalIdx] : q;

              return (
                <div key={q.id} className="bg-white border border-slate-200 rounded-2xl p-6">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                    <span className="font-mono">Question {qIdx + 1}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {!isSolved && (canUseCompass || compassEliminated.length > 0) && (
                        <button
                          type="button"
                          disabled={!canUseCompass || compassBusy}
                          onClick={() => void handleUseCompassClue(q)}
                          title="Eliminate one wrong option (1 per quiz)"
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                            compassEliminated.length > 0
                              ? 'bg-sky-50 border-sky-200 text-sky-700 cursor-default'
                              : 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-800 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed'
                          }`}
                        >
                          <Compass className="w-3 h-3 shrink-0" />
                          <span>
                            {compassEliminated.length > 0
                              ? 'Compass Applied'
                              : compassBusy
                              ? 'Applying...'
                              : 'Compass Clue'}
                          </span>
                        </button>
                      )}
                      {isSolved ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full text-xs font-semibold">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Solved
                        </span>
                      ) : quizSubmitted && wrongAttempts.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full text-xs font-medium">
                          <AlertCircle className="w-3 h-3 text-amber-600" /> Needs Re-attempt
                        </span>
                      ) : (
                        <span className="capitalize font-medium">{q.difficulty}</span>
                      )}
                      {renderAiActionButton({
                        courseId: course.id,
                        courseTitle: course.title,
                        subject: course.subject,
                        sectionType: 'practice_question',
                        itemId: canonicalQ.id,
                        itemIndex: canonicalIdx >= 0 ? canonicalIdx : qIdx,
                        itemLabel: `Practice Question ${canonicalIdx >= 0 ? canonicalIdx + 1 : qIdx + 1}`,
                        contentSnapshot: `${canonicalQ.question}\nOptions: ${canonicalQ.options.join(' | ')}\nAnswer: ${canonicalQ.options[canonicalQ.correctIndex] || ''}`.slice(0, 1400),
                      })}
                    </div>
                  </div>
                  <p className="text-base font-semibold text-slate-900 mb-4 leading-snug">
                    {q.question}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => {
                      const isSelected = selected === optIdx;
                      const isCorrect = q.correctIndex === optIdx;
                      const isWrongAttempt = wrongAttempts.includes(optIdx);
                      const isCompassEliminated = compassEliminated.includes(optIdx);

                      let btnStyle =
                        'border-slate-200 bg-white text-slate-800 hover:bg-slate-50';

                      if (isSolved) {
                        if (isCorrect) {
                          btnStyle =
                            'border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold ring-2 ring-emerald-500/20';
                        } else {
                          btnStyle = 'border-slate-200 bg-slate-50/60 text-slate-400 opacity-60';
                        }
                      } else if (isWrongAttempt) {
                        btnStyle =
                          'border-rose-300 bg-rose-50/70 text-rose-800 opacity-75 cursor-not-allowed';
                      } else if (isCompassEliminated) {
                        btnStyle =
                          'border-sky-200 bg-sky-50/50 text-slate-500 opacity-70 cursor-not-allowed';
                      } else if (isSelected) {
                        btnStyle =
                          'border-sky-600 bg-sky-50 text-sky-950 font-semibold ring-2 ring-sky-500/20';
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={isSolved || isWrongAttempt || isCompassEliminated}
                          onClick={() =>
                            setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                          className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left text-sm transition-all cursor-pointer disabled:cursor-not-allowed ${btnStyle}`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                                isWrongAttempt
                                  ? 'bg-rose-100 text-rose-700'
                                  : isCompassEliminated
                                  ? 'bg-sky-100 text-sky-600'
                                  : isSolved && isCorrect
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
                          {isSolved && isCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                          {isWrongAttempt && (
                            <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                          )}
                          {!isWrongAttempt && isCompassEliminated && (
                            <Compass className="w-4 h-4 text-sky-500 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {quizSubmitted && !isSolved && wrongAttempts.length > 0 && (
                    <div className="mt-3.5 p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        Incorrect option eliminated. Choose another answer above to re-attempt!
                      </span>
                    </div>
                  )}

                  {isSolved && (
                    <div className="mt-4 pt-3.5 border-t border-slate-100 text-xs sm:text-sm text-slate-600 leading-relaxed bg-emerald-50/40 -mx-6 -mb-6 p-4 rounded-b-2xl">
                      <span className="font-semibold text-emerald-950">Explanation: </span>
                      {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <OllieCallModal
        isOpen={callModalOpen}
        onClose={() => setCallModalOpen(false)}
        course={course}
      />
    </div>
  );
};
