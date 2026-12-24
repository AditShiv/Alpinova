import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  FileText,
  GraduationCap,
  HelpCircle,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Target,
} from 'lucide-react';
import {
  buildDiagnosticQuiz,
  ChapterStrengthItem,
  classifyStrengthTier,
  computeStrengthsReport,
  DiagnosticQuestionItem,
  DiagnosticQuizResultEntry,
  getStrengthTierLabel,
  getStrengthTierStyles,
  resolveCoursesForStudentGrade,
  StrengthTier,
  summarizeDiagnosticResults,
} from '../lib/strengthsEngine';
import {
  CourseDiagnostic,
  Flashcard,
  StudyCourse,
  StudyFolder,
  UserProfile,
} from '../types/study';

export interface StrengthsWeaknessesViewProps {
  profile: UserProfile;
  courses: StudyCourse[];
  folders: StudyFolder[];
  flashcards: Flashcard[];
  diagnosticsMap: Record<string, CourseDiagnostic>;
  isAdmin: boolean;
  isNewUi: boolean;
  isSyncingDiagnostics: boolean;
  onRefreshDiagnostics: () => Promise<void>;
  onSaveDiagnosticResults: (entries: DiagnosticQuizResultEntry[]) => Promise<void>;
  onBackToLibrary: () => void;
  onOpenAcademicModal: () => void;
  onOpenCourseNotes: (courseId: string) => void;
  onOpenCourseClimb: (courseId: string) => void;
}

type ActiveQuizState = {
  title: string;
  subtitle: string;
  questions: DiagnosticQuestionItem[];
  currentIndex: number;
  answers: Record<string, number>;
  phase: 'playing' | 'summary';
  saving: boolean;
  saveError: string | null;
  summaryEntries: DiagnosticQuizResultEntry[];
};

const TierIcon: React.FC<{ tier: StrengthTier; className?: string }> = ({
  tier,
  className = 'w-4 h-4 shrink-0',
}) => {
  switch (tier) {
    case 'strong':
      return <CheckCircle2 className={`${className} text-emerald-600`} />;
    case 'practice':
      return <Target className={`${className} text-amber-600`} />;
    case 'weak':
      return <AlertTriangle className={`${className} text-rose-600`} />;
    default:
      return <HelpCircle className={`${className} text-slate-400`} />;
  }
};

export const StrengthsWeaknessesView: React.FC<StrengthsWeaknessesViewProps> = ({
  profile,
  courses,
  folders,
  flashcards,
  diagnosticsMap,
  isAdmin,
  isNewUi,
  isSyncingDiagnostics,
  onRefreshDiagnostics,
  onSaveDiagnosticResults,
  onBackToLibrary,
  onOpenAcademicModal,
  onOpenCourseNotes,
  onOpenCourseClimb,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<'all' | StrengthTier>('all');
  const [selectedSubjectKey, setSelectedSubjectKey] = useState<string>('all');
  const [includeAllFallback, setIncludeAllFallback] = useState(false);
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuizState | null>(null);
  const [quizEmptyNotice, setQuizEmptyNotice] = useState<string | null>(null);

  const gradeMatch = useMemo(
    () =>
      resolveCoursesForStudentGrade(
        courses,
        folders,
        profile.studentClass,
        profile.studentBoard,
        includeAllFallback
      ),
    [courses, folders, profile.studentClass, profile.studentBoard, includeAllFallback]
  );

  const report = useMemo(
    () =>
      computeStrengthsReport(
        gradeMatch.matchedCourses,
        folders,
        flashcards,
        diagnosticsMap
      ),
    [gradeMatch.matchedCourses, folders, flashcards, diagnosticsMap]
  );

  useEffect(() => {
    if (selectedSubjectKey !== 'all') {
      const stillExists = report.subjects.some((s) => s.subjectKey === selectedSubjectKey);
      if (!stillExists) setSelectedSubjectKey('all');
    }
  }, [report.subjects, selectedSubjectKey]);

  const filteredSubjects = useMemo(() => {
    if (subjectFilter === 'all') return report.subjects;
    return report.subjects.filter((s) => s.tier === subjectFilter);
  }, [report.subjects, subjectFilter]);

  const activeSubjectChapters = useMemo(() => {
    if (selectedSubjectKey === 'all') return report.chapters;
    const found = report.subjects.find((s) => s.subjectKey === selectedSubjectKey);
    return found ? found.chapters : [];
  }, [report.chapters, report.subjects, selectedSubjectKey]);

  const strongChapters = useMemo(
    () => activeSubjectChapters.filter((c) => c.tier === 'strong').sort((a, b) => (b.masteryScore || 0) - (a.masteryScore || 0)),
    [activeSubjectChapters]
  );
  const practiceChapters = useMemo(
    () => activeSubjectChapters.filter((c) => c.tier === 'practice').sort((a, b) => (a.masteryScore || 0) - (b.masteryScore || 0)),
    [activeSubjectChapters]
  );
  const weakChapters = useMemo(
    () => activeSubjectChapters.filter((c) => c.tier === 'weak').sort((a, b) => (a.masteryScore || 0) - (b.masteryScore || 0)),
    [activeSubjectChapters]
  );
  const untestedChapters = useMemo(
    () => activeSubjectChapters.filter((c) => c.tier === 'untested'),
    [activeSubjectChapters]
  );

  const totalAvailableQuestions = useMemo(
    () => report.chapters.reduce((sum, ch) => sum + ch.availableQuestionCount, 0),
    [report.chapters]
  );

  function startDiagnosticQuiz(
    mode: 'grade' | 'subject' | 'weak_spots' | 'chapter',
    options?: { subjectKey?: string; courseId?: string; maxQuestions?: number }
  ) {
    setQuizEmptyNotice(null);
    const built = buildDiagnosticQuiz(mode, report.subjects, {
      ...options,
      diagnosticsMap,
    });
    if (built.questions.length === 0) {
      setQuizEmptyNotice(
        'No quiz questions are available in this selection yet. Try another subject or add more chapters.'
      );
      return;
    }
    setActiveQuiz({
      title: built.title,
      subtitle: built.subtitle,
      questions: built.questions,
      currentIndex: 0,
      answers: {},
      phase: 'playing',
      saving: false,
      saveError: null,
      summaryEntries: [],
    });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleSelectOption(questionId: string, optionIndex: number) {
    setActiveQuiz((prev) => {
      if (!prev || prev.phase !== 'playing') return prev;
      if (prev.answers[questionId] !== undefined) return prev;
      return {
        ...prev,
        answers: {
          ...prev.answers,
          [questionId]: optionIndex,
        },
      };
    });
  }

  async function handleNextQuestion() {
    if (!activeQuiz || activeQuiz.phase !== 'playing') return;
    const isLast = activeQuiz.currentIndex >= activeQuiz.questions.length - 1;
    if (!isLast) {
      setActiveQuiz((prev) =>
        prev ? { ...prev, currentIndex: prev.currentIndex + 1 } : null
      );
      return;
    }

    const entries = summarizeDiagnosticResults(activeQuiz.questions, activeQuiz.answers);
    setActiveQuiz((prev) =>
      prev
        ? {
            ...prev,
            phase: 'summary',
            saving: true,
            saveError: null,
            summaryEntries: entries,
          }
        : null
    );

    try {
      await onSaveDiagnosticResults(entries);
      setActiveQuiz((prev) => (prev ? { ...prev, saving: false } : null));
    } catch {
      setActiveQuiz((prev) =>
        prev
          ? {
              ...prev,
              saving: false,
              saveError: 'Saved on this device; will sync when you are back online.',
            }
          : null
      );
    }
  }

  // Keyboard shortcuts during diagnostic quiz
  useEffect(() => {
    if (!activeQuiz || activeQuiz.phase !== 'playing') return;
    const currentQ = activeQuiz.questions[activeQuiz.currentIndex];
    if (!currentQ) return;
    const hasAnswered = activeQuiz.answers[currentQ.id] !== undefined;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!hasAnswered && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < currentQ.options.length) {
          e.preventDefault();
          handleSelectOption(currentQ.id, idx);
        }
      } else if (hasAnswered && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        void handleNextQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const surfaceClass = isNewUi
    ? 'bg-white/95 border border-stone-200/90 rounded-3xl shadow-xs'
    : 'bg-white border border-slate-200 rounded-2xl';

  const subtleCardClass = isNewUi
    ? 'bg-white border border-stone-200/80 rounded-2xl'
    : 'bg-white border border-slate-200 rounded-xl';

  // ---------------- Focused Diagnostic Quiz Runner ----------------
  if (activeQuiz) {
    if (activeQuiz.phase === 'playing') {
      const currentQ = activeQuiz.questions[activeQuiz.currentIndex];
      const chosenIndex = activeQuiz.answers[currentQ.id];
      const isAnswered = chosenIndex !== undefined;
      const isCorrect = isAnswered && chosenIndex === currentQ.correctIndex;
      const progressPct = Math.round(
        ((activeQuiz.currentIndex + (isAnswered ? 1 : 0)) / activeQuiz.questions.length) * 100
      );

      return (
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setActiveQuiz(null)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Exit Quiz</span>
            </button>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              Question {activeQuiz.currentIndex + 1} of {activeQuiz.questions.length}
            </span>
          </div>

          <div className={`${surfaceClass} p-6 sm:p-8 space-y-6`}>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-emerald-700">{activeQuiz.title}</span>
                <span aria-hidden="true">·</span>
                <span>{currentQ.subject}</span>
                <span aria-hidden="true">·</span>
                <span>{currentQ.sourceLabel}</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-transform duration-300 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.04, progressPct / 100)})` }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-slate-500">
                Topic: {currentQ.topic}
                {currentQ.courseTitle !== currentQ.topic ? ` · ${currentQ.courseTitle}` : ''}
              </p>
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 leading-snug">
                {currentQ.prompt}
              </h2>
            </div>

            <div className="space-y-3">
              {currentQ.options.map((opt, idx) => {
                const isSelected = chosenIndex === idx;
                const isRightOption = idx === currentQ.correctIndex;
                let btnStyle =
                  'bg-slate-50/70 hover:bg-slate-100 border-slate-200 text-slate-800';
                if (isAnswered) {
                  if (isRightOption) {
                    btnStyle = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold';
                  } else if (isSelected && !isRightOption) {
                    btnStyle = 'bg-rose-50 border-rose-400 text-rose-900';
                  } else {
                    btnStyle = 'bg-slate-50/40 border-slate-200 text-slate-500';
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={isAnswered}
                    onClick={() => handleSelectOption(currentQ.id, idx)}
                    className={`w-full min-h-[48px] text-left px-4 py-3 rounded-2xl border transition-colors flex items-start gap-3 ${
                      isAnswered ? 'cursor-default' : 'cursor-pointer'
                    } ${btnStyle}`}
                  >
                    <span className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-xs font-mono font-semibold text-slate-600 flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="text-sm leading-relaxed flex-1">{opt}</span>
                    {isAnswered && isRightOption && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                    )}
                    {isAnswered && isSelected && !isRightOption && (
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-1" />
                    )}
                  </button>
                );
              })}
            </div>

            {isAnswered && (
              <div
                className={`p-4 rounded-2xl border text-sm space-y-1.5 ${
                  isCorrect
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                    : 'bg-amber-50/70 border-amber-200 text-amber-950'
                }`}
              >
                <div className="font-semibold flex items-center gap-2">
                  {isCorrect ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Correct</span>
                    </>
                  ) : (
                    <>
                      <Target className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Good try — review this point</span>
                    </>
                  )}
                </div>
                <p className="text-xs sm:text-sm leading-relaxed opacity-90">
                  {currentQ.explanation}
                </p>
              </div>
            )}

            <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                {isAnswered ? 'Press Enter to continue' : 'Choose an answer (keys 1–4)'}
              </span>
              <button
                type="button"
                disabled={!isAnswered}
                onClick={() => void handleNextQuestion()}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>
                  {activeQuiz.currentIndex >= activeQuiz.questions.length - 1
                    ? 'Finish & See Results'
                    : 'Next Question'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Quiz Summary Screen
    const totalAnswered = activeQuiz.questions.length;
    const totalCorrect = activeQuiz.questions.filter(
      (q) => activeQuiz.answers[q.id] === q.correctIndex
    ).length;
    const overallPct = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
    const overallTier = classifyStrengthTier(overallPct);
    const overallStyle = getStrengthTierStyles(overallTier);

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className={`${surfaceClass} p-6 sm:p-8 space-y-6`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">{activeQuiz.title}</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Check-Up Complete
              </h2>
              <div className="flex items-center gap-2 text-sm text-slate-600 pt-1">
                <TierIcon tier={overallTier} />
                <span className={`font-semibold ${overallStyle.text}`}>
                  {getStrengthTierLabel(overallTier)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {totalCorrect} of {totalAnswered} correct ({overallPct}%)
                </span>
              </div>
            </div>
            {activeQuiz.saving && (
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Updating your report...</span>
              </div>
            )}
          </div>

          {activeQuiz.saveError && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
              {activeQuiz.saveError}
            </p>
          )}

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              How you performed by chapter
            </h3>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
              {activeQuiz.summaryEntries.map((entry) => {
                const t = classifyStrengthTier(entry.scorePercent);
                const st = getStrengthTierStyles(t);
                return (
                  <div
                    key={entry.courseId}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span>{entry.subject}</span>
                        <span aria-hidden="true">·</span>
                        <TierIcon tier={t} className="w-3.5 h-3.5 shrink-0" />
                        <span className={`font-semibold ${st.text}`}>
                          {getStrengthTierLabel(t)}
                        </span>
                      </div>
                      <p className="font-semibold text-sm text-slate-900 truncate">
                        {entry.courseTitle}
                      </p>
                      {entry.weakTopics.length > 0 && (
                        <p className="text-xs text-rose-700">
                          Needs review: {entry.weakTopics.join(', ')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        {entry.scorePercent}%
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveQuiz(null);
                          onOpenCourseNotes(entry.courseId);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Review Notes
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setActiveQuiz(null)}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer"
            >
              <span>See Updated Report</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => startDiagnosticQuiz('weak_spots')}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Practice Weak Spots</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- Main Overview Page ----------------
  const gradeDisplay = gradeMatch.hasGradeSet
    ? `${gradeMatch.gradeLabel}${gradeMatch.boardLabel ? ` · ${gradeMatch.boardLabel}` : ''}`
    : 'Grade not selected yet';

  const renderChapterCard = (item: ChapterStrengthItem) => {
    const styles = getStrengthTierStyles(item.tier);
    return (
      <div
        key={item.course.id}
        className={`${subtleCardClass} p-4 flex flex-col justify-between gap-3`}
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate">{item.subject}</p>
              <h4 className="font-semibold text-sm text-slate-900 leading-snug mt-0.5">
                {item.course.title}
              </h4>
            </div>
            <span className={`text-sm font-bold tabular-nums shrink-0 ${styles.text}`}>
              {item.masteryScore !== null ? `${item.masteryScore}%` : '—'}
            </span>
          </div>

          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full ${styles.bar}`}
              style={{
                width: `${item.masteryScore !== null ? Math.max(4, item.masteryScore) : 0}%`,
              }}
            />
          </div>

          <p className="text-xs text-slate-500">{item.evidenceSummary}</p>

          {item.topicBreakdown.length > 0 && (
            <div className="pt-1 space-y-1">
              {item.topicBreakdown.slice(0, 3).map((t) => {
                const ts = getStrengthTierStyles(t.tier);
                return (
                  <div
                    key={t.topic}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-slate-600 truncate">{t.topic}</span>
                    <span className={`tabular-nums font-medium shrink-0 ${ts.text}`}>
                      {t.accuracy}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={item.availableQuestionCount === 0}
            onClick={() =>
              startDiagnosticQuiz('chapter', { courseId: item.course.id, maxQuestions: 6 })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3 h-3" />
            <span>Quick Quiz</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenCourseNotes(item.course.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3 h-3" />
            <span>Notes</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenCourseClimb(item.course.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-3 h-3" />
            <span>Climb</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Header Section */}
      <section className={`${surfaceClass} p-6 sm:p-8 space-y-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToLibrary}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Library</span>
          </button>

          <button
            type="button"
            disabled={isSyncingDiagnostics}
            onClick={() => void onRefreshDiagnostics()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingDiagnostics ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{gradeDisplay}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {report.subjects.length} {report.subjects.length === 1 ? 'subject' : 'subjects'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {report.chapters.length} {report.chapters.length === 1 ? 'chapter' : 'chapters'}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight [text-wrap:balance]">
              Your Strengths and Weaknesses
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Built from your practice quizzes, Mountain Climb attempts, and diagnostic check-ups below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={totalAvailableQuestions === 0}
              onClick={() => startDiagnosticQuiz('grade', { maxQuestions: 12 })}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4" />
              <span>Start Grade Check-Up Quiz</span>
            </button>
            <button
              type="button"
              onClick={onOpenAcademicModal}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <GraduationCap className="w-4 h-4 text-emerald-700" />
              <span>{gradeMatch.hasGradeSet ? 'Change Grade' : 'Set Grade'}</span>
            </button>
          </div>
        </div>

        {/* 4-column Overview Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5 border-t border-slate-100">
          <div className="space-y-1">
            <p className="text-xs text-slate-500">Most Strong Subject</p>
            <p className="font-display text-lg font-bold text-slate-900 truncate">
              {report.strongestSubject ? report.strongestSubject.subjectName : '—'}
            </p>
            <p className="text-xs text-emerald-700 tabular-nums">
              {report.strongestSubject?.masteryScore !== null && report.strongestSubject
                ? `${report.strongestSubject.masteryScore}% mastery`
                : 'Take a quiz to discover'}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-500">Strong Subjects</p>
            <p className="font-display text-2xl font-bold text-emerald-700 tabular-nums">
              {report.counts.strongSubjects}
            </p>
            <p className="text-xs text-slate-500">75% and above</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-500">Needs Practice</p>
            <p className="font-display text-2xl font-bold text-amber-700 tabular-nums">
              {report.counts.practiceSubjects}
            </p>
            <p className="text-xs text-slate-500">45% – 74% mastery</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-500">Weak Subjects</p>
            <p className="font-display text-2xl font-bold text-rose-700 tabular-nums">
              {report.counts.weakSubjects}
            </p>
            <p className="text-xs text-slate-500">Below 45% mastery</p>
          </div>
        </div>
      </section>

      {/* Grade Matching Notice */}
      {!gradeMatch.hasGradeSet && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-amber-950 leading-relaxed">
            Set your class or grade in account settings so this page focuses strictly on your
            grade&apos;s subjects. Currently showing all available library subjects.
          </p>
          <button
            type="button"
            onClick={onOpenAcademicModal}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-xl cursor-pointer whitespace-nowrap shrink-0"
          >
            <GraduationCap className="w-4 h-4" />
            <span>Set Grade &amp; Board</span>
          </button>
        </div>
      )}

      {gradeMatch.hasGradeSet &&
        gradeMatch.matchedCourses.length === 0 &&
        gradeMatch.allCoursesCount > 0 && (
          <div className={`${surfaceClass} p-6 sm:p-8 text-center space-y-4`}>
            <BookOpen className="w-9 h-9 text-slate-300 mx-auto" />
            <div className="space-y-1 max-w-lg mx-auto">
              <h2 className="font-display text-lg font-bold text-slate-900">
                No folders are tagged for {gradeMatch.gradeLabel} yet
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isAdmin
                  ? `Open the Library and edit a folder to mark what it represents as "Class / Grade" (${gradeMatch.gradeLabel}) and "Subject".`
                  : `Your library folders haven't been tagged for ${gradeMatch.gradeLabel} yet. You can still explore all available subjects and run diagnostic quizzes below.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIncludeAllFallback(true)}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
            >
              <span>Show All Library Subjects ({gradeMatch.allCoursesCount})</span>
            </button>
          </div>
        )}

      {gradeMatch.hasGradeSet && gradeMatch.usedFallbackAllCourses && (
        <div className="p-3.5 px-4 rounded-2xl bg-slate-100/90 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
          <span>
            Showing all library subjects because no folder is tagged as{' '}
            <strong>{gradeMatch.gradeLabel}</strong> yet.
          </span>
          <button
            type="button"
            onClick={() => setIncludeAllFallback(false)}
            className="font-semibold text-emerald-700 hover:underline cursor-pointer whitespace-nowrap"
          >
            Filter by grade only
          </button>
        </div>
      )}

      {quizEmptyNotice && (
        <div className="p-3.5 px-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          {quizEmptyNotice}
        </div>
      )}

      {report.subjects.length > 0 && (
        <>
          {/* Set 1: Subject Overview for Chosen Grade */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Subjects for {gradeMatch.hasGradeSet ? gradeMatch.gradeLabel : 'Your Library'}
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  See which subjects are strongest, which need practice, and which need more focus.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'strong', label: 'Strong' },
                    { id: 'practice', label: 'Practice' },
                    { id: 'weak', label: 'Weak' },
                    { id: 'untested', label: 'Untested' },
                  ] as Array<{ id: 'all' | StrengthTier; label: string }>
                ).map((tab) => {
                  const active = subjectFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSubjectFilter(tab.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredSubjects.length === 0 ? (
              <div className={`${subtleCardClass} p-8 text-center text-sm text-slate-500`}>
                No subjects in this category yet. Take a check-up quiz to update your rankings.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredSubjects.map((subj) => {
                  const styles = getStrengthTierStyles(subj.tier);
                  const isMostStrong =
                    report.strongestSubject?.subjectKey === subj.subjectKey &&
                    subj.masteryScore !== null;
                  return (
                    <div
                      key={subj.subjectKey}
                      className={`${subtleCardClass} p-5 flex flex-col justify-between gap-4`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs">
                              <TierIcon tier={subj.tier} className="w-3.5 h-3.5 shrink-0" />
                              <span className={`font-semibold ${styles.text}`}>
                                {isMostStrong
                                  ? 'Strongest Subject'
                                  : getStrengthTierLabel(subj.tier)}
                              </span>
                            </div>
                            <h3 className="font-display text-lg font-bold text-slate-900 truncate">
                              {subj.subjectName}
                            </h3>
                          </div>
                          <span className={`font-display text-xl font-bold tabular-nums shrink-0 ${styles.text}`}>
                            {subj.masteryScore !== null ? `${subj.masteryScore}%` : '—'}
                          </span>
                        </div>

                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${styles.bar}`}
                            style={{
                              width: `${subj.masteryScore !== null ? Math.max(4, subj.masteryScore) : 0}%`,
                            }}
                          />
                        </div>

                        <div className="text-xs text-slate-500 space-y-1">
                          <p className="tabular-nums">
                            {subj.chapters.length}{' '}
                            {subj.chapters.length === 1 ? 'chapter' : 'chapters'} ·{' '}
                            {subj.strongChaptersCount} strong · {subj.practiceChaptersCount}{' '}
                            practice · {subj.weakChaptersCount} weak
                          </p>
                          <p className="tabular-nums">
                            {subj.totalQuestionsAnswered > 0
                              ? `${subj.totalQuestionsCorrect}/${subj.totalQuestionsAnswered} quiz answers correct`
                              : `${subj.availableQuestionCount} check-up questions ready`}
                          </p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={subj.availableQuestionCount === 0}
                          onClick={() =>
                            startDiagnosticQuiz('subject', {
                              subjectKey: subj.subjectKey,
                              maxQuestions: 8,
                            })
                          }
                          className="inline-flex items-center justify-center gap-1.5 flex-1 min-h-[40px] px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Quiz Subject</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSubjectKey(subj.subjectKey);
                            const el = document.getElementById('subject-topics-breakdown');
                            el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="inline-flex items-center justify-center min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                        >
                          View Topics
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Diagnostic Quiz Launcher Strip */}
          <section className={`${surfaceClass} p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5`}>
            <div className="space-y-1 max-w-xl">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Diagnostic Check-Up Quizzes
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Short quizzes drawn from your library chapters to find your strong, practice, and
                weak areas — works even offline and updates your rankings right away.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={totalAvailableQuestions === 0}
                onClick={() => startDiagnosticQuiz('weak_spots', { maxQuestions: 8 })}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-40 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <Target className="w-4 h-4 text-rose-600" />
                <span>Boost Weak Spots</span>
              </button>
              <button
                type="button"
                disabled={totalAvailableQuestions === 0}
                onClick={() => startDiagnosticQuiz('grade', { maxQuestions: 12 })}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                <span>Mixed Check-Up (12 Qs)</span>
              </button>
            </div>
          </section>

          {/* Set 2: Inside Each Subject (Strong, Needs Practice, Weak) */}
          <section id="subject-topics-breakdown" className="space-y-5 scroll-mt-24">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Inside Each Subject
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Strong, needs practice, and weak chapters and topics grouped by subject.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedSubjectKey('all')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    selectedSubjectKey === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  All Subjects
                </button>
                {report.subjects.map((subj) => (
                  <button
                    key={subj.subjectKey}
                    type="button"
                    onClick={() => setSelectedSubjectKey(subj.subjectKey)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      selectedSubjectKey === subj.subjectKey
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {subj.subjectName}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              {/* Strong Column */}
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-emerald-200">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-sm font-bold text-emerald-900">Strong</h3>
                  </div>
                  <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                    {strongChapters.length}
                  </span>
                </div>
                {strongChapters.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    No chapters marked strong yet. Score 75% or above in quizzes to move topics here.
                  </p>
                ) : (
                  <div className="space-y-3">{strongChapters.map(renderChapterCard)}</div>
                )}
              </div>

              {/* Needs Practice Column */}
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-amber-200">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-amber-600" />
                    <h3 className="text-sm font-bold text-amber-900">Needs Practice</h3>
                  </div>
                  <span className="text-xs font-semibold text-amber-700 tabular-nums">
                    {practiceChapters.length}
                  </span>
                </div>
                {practiceChapters.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    Chapters scoring between 45% and 74% will appear here for steady practice.
                  </p>
                ) : (
                  <div className="space-y-3">{practiceChapters.map(renderChapterCard)}</div>
                )}
              </div>

              {/* Weak Column */}
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-rose-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    <h3 className="text-sm font-bold text-rose-900">Weak</h3>
                  </div>
                  <span className="text-xs font-semibold text-rose-700 tabular-nums">
                    {weakChapters.length}
                  </span>
                </div>
                {weakChapters.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    No weak chapters right now. Keep taking check-up quizzes to verify every topic.
                  </p>
                ) : (
                  <div className="space-y-3">{weakChapters.map(renderChapterCard)}</div>
                )}
              </div>
            </div>

            {untestedChapters.length > 0 && (
              <div className="pt-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-slate-400" />
                    <h3 className="text-sm font-bold text-slate-700">Not Tested Yet</h3>
                  </div>
                  <span className="text-xs font-medium text-slate-500 tabular-nums">
                    {untestedChapters.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {untestedChapters.map(renderChapterCard)}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
