import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Flag,
  Loader2,
  Pencil,
  Save,
  X,
} from 'lucide-react';
import { formatUserError } from '../lib/errorMessages';
import { trainChapterModel } from '../services/chapterModelService';
import {
  createContentReport,
  saveSharedChapterQuiz,
  updateAdminFlashcardText,
  updateContentReportStatus,
  updateCourseAiContent,
} from '../services/firestoreService';
import {
  AiContentSectionType,
  AiContentTarget,
  ContentReportReasonCategory,
  Flashcard,
  SharedChapterQuiz,
  StudyCourse,
} from '../types/study';

export const SECTION_TYPE_LABELS: Record<AiContentSectionType, string> = {
  summary_overview: 'Chapter Overview',
  summary_section: 'Summary Section',
  key_concept: 'Key Concept',
  study_objective: 'Mastery Objective',
  active_recall: 'Active Recall Prompt',
  common_pitfall: 'Common Pitfall',
  practice_question: 'Practice Question',
  climb_slide: 'Mastery Climb Topic',
  climb_question: 'Mastery Climb Check',
  flashcard: 'Flashcard',
  quiz_arena_question: 'Quiz Arena Question',
  mountain_question: 'Mountain Climb Question',
};

export const REASON_CATEGORY_OPTIONS: Array<{
  id: ContentReportReasonCategory;
  label: string;
}> = [
  { id: 'incorrect_answer', label: 'Incorrect Answer' },
  { id: 'factual_error', label: 'Factual Error' },
  { id: 'unclear_wording', label: 'Unclear Wording' },
  { id: 'out_of_syllabus', label: 'Out of Syllabus' },
  { id: 'other', label: 'Other' },
];

export const REASON_CATEGORY_LABELS: Record<ContentReportReasonCategory, string> = {
  incorrect_answer: 'Incorrect Answer',
  factual_error: 'Factual Error',
  unclear_wording: 'Unclear Wording',
  out_of_syllabus: 'Out of Syllabus',
  other: 'Other',
};

interface ReportAiContentModalProps {
  target: AiContentTarget | null;
  uid: string;
  reporterName: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

export const ReportAiContentModal: React.FC<ReportAiContentModalProps> = ({
  target,
  uid,
  reporterName,
  onClose,
  onSubmitted,
}) => {
  const [reasonCategory, setReasonCategory] =
    useState<ContentReportReasonCategory>('incorrect_answer');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setReasonCategory('incorrect_answer');
      setDetails('');
      setSubmitting(false);
      setSubmitted(false);
      setError(null);
    }
  }, [target]);

  if (!target) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await createContentReport(uid, {
        reporterName,
        courseId: target.courseId,
        courseTitle: target.courseTitle,
        subject: target.subject,
        sectionType: target.sectionType,
        itemLabel: target.itemLabel,
        contentSnapshot: target.contentSnapshot,
        lessonId: target.lessonId,
        itemId: target.itemId,
        itemIndex: target.itemIndex,
        reasonCategory,
        details,
      });
      setSubmitted(true);
      onSubmitted?.();
      window.setTimeout(() => {
        onClose();
      }, 1100);
    } catch (err: any) {
      setError(formatUserError(err, 'Could not submit your report. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
              <Flag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Report Incorrect AI Content
              </h2>
              <p className="text-xs text-slate-500">
                Help keep study notes accurate by flagging mistakes for review.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close report dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="text-emerald-700">{target.subject}</span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-600">{SECTION_TYPE_LABELS[target.sectionType]}</span>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-slate-700">{target.itemLabel}</span>
            </div>
            <p className="text-xs text-slate-600 line-clamp-4 whitespace-pre-line leading-relaxed">
              {target.contentSnapshot}
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              What seems wrong?
            </label>
            <div className="flex flex-wrap gap-2">
              {REASON_CATEGORY_OPTIONS.map((opt) => {
                const active = reasonCategory === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setReasonCategory(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-50 border-amber-400 text-amber-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="report-details-input" className="block text-xs font-semibold text-slate-700">
              What should be corrected? (Optional)
            </label>
            <textarea
              id="report-details-input"
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Explain what is inaccurate or what the correct answer/definition should be..."
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white resize-none"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {submitted && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>Report submitted! An admin will review and fix it soon.</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || submitted}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Flag className="w-3.5 h-3.5" />
              )}
              <span>{submitting ? 'Submitting...' : 'Submit Report'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface EditAiContentModalProps {
  target: AiContentTarget | null;
  course: StudyCourse | null;
  linkedReportId?: string | null;
  sharedQuizzes?: SharedChapterQuiz[];
  flashcards?: Flashcard[];
  adminUser?: User | null;
  onClose: () => void;
  onCourseUpdated?: (updatedCourse: StudyCourse) => void;
  onReportResolved?: () => void;
}

export const EditAiContentModal: React.FC<EditAiContentModalProps> = ({
  target,
  course,
  linkedReportId = null,
  sharedQuizzes = [],
  flashcards = [],
  adminUser = null,
  onClose,
  onCourseUpdated,
  onReportResolved,
}) => {
  const [textA, setTextA] = useState('');
  const [textB, setTextB] = useState('');
  const [textC, setTextC] = useState('');
  const [textD, setTextD] = useState('');
  const [textE, setTextE] = useState('');
  const [options, setOptions] = useState<string[]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const resolvedContext = useMemo(() => {
    if (!target) return null;

    if (target.sectionType === 'quiz_arena_question' && target.lessonId) {
      const sq = sharedQuizzes.find((item) => item.id === target.lessonId);
      if (sq) {
        const qIdx =
          target.itemId
            ? sq.questions.findIndex((q) => q.id === target.itemId)
            : typeof target.itemIndex === 'number'
            ? target.itemIndex
            : -1;
        const foundQ = qIdx >= 0 ? sq.questions[qIdx] : null;
        if (foundQ) {
          return { kind: 'shared_quiz_question' as const, sharedQuiz: sq, index: qIdx, question: foundQ };
        }
      }
      return { kind: 'uneditable_snapshot' as const };
    }

    if (target.sectionType === 'mountain_question') {
      return { kind: 'uneditable_snapshot' as const };
    }

    if (!course) return null;

    switch (target.sectionType) {
      case 'summary_overview':
        return { kind: 'summary_overview' as const };
      case 'summary_section': {
        const idx = target.itemIndex ?? -1;
        const sec = course.summary?.sectionSummaries?.[idx];
        return sec ? { kind: 'summary_section' as const, index: idx, sec } : null;
      }
      case 'key_concept': {
        const idx = target.itemId
          ? course.keyConcepts.findIndex((c) => c.id === target.itemId)
          : target.itemIndex ?? -1;
        const concept = idx >= 0 ? course.keyConcepts[idx] : null;
        return concept ? { kind: 'key_concept' as const, index: idx, concept } : null;
      }
      case 'study_objective': {
        const idx = target.itemIndex ?? -1;
        const obj = course.studyGuide?.objectives?.[idx];
        return typeof obj === 'string' ? { kind: 'study_objective' as const, index: idx, obj } : null;
      }
      case 'active_recall': {
        const idx = target.itemIndex ?? -1;
        const item = course.studyGuide?.activeRecallPrompts?.[idx];
        return item ? { kind: 'active_recall' as const, index: idx, item } : null;
      }
      case 'common_pitfall': {
        const idx = target.itemIndex ?? -1;
        const item = course.studyGuide?.commonPitfalls?.[idx];
        return item ? { kind: 'common_pitfall' as const, index: idx, item } : null;
      }
      case 'practice_question': {
        const idx = target.itemId
          ? course.practiceQuiz.findIndex((q) => q.id === target.itemId)
          : target.itemIndex ?? -1;
        const q = idx >= 0 ? course.practiceQuiz[idx] : null;
        return q ? { kind: 'practice_question' as const, index: idx, q } : null;
      }
      case 'climb_slide': {
        const lessons = course.gamifiedCourse?.lessons || [];
        const lIdx = target.lessonId ? lessons.findIndex((l) => l.id === target.lessonId) : -1;
        const sIdx = target.itemIndex ?? -1;
        const slide = lIdx >= 0 ? lessons[lIdx].explanationSlides?.[sIdx] : null;
        return slide ? { kind: 'climb_slide' as const, lIdx, sIdx, slide } : null;
      }
      case 'climb_question': {
        const lessons = course.gamifiedCourse?.lessons || [];
        const lIdx = target.lessonId ? lessons.findIndex((l) => l.id === target.lessonId) : -1;
        if (lIdx < 0) return null;
        const qs = lessons[lIdx].quizzes || [];
        const qIdx = target.itemId
          ? qs.findIndex((q) => q.id === target.itemId)
          : target.itemIndex ?? -1;
        const q = qIdx >= 0 ? qs[qIdx] : null;
        return q ? { kind: 'climb_question' as const, lIdx, qIdx, q } : null;
      }
      case 'flashcard': {
        const card = target.itemId ? flashcards.find((f) => f.id === target.itemId) || null : null;
        const drafts = course.flashcardDrafts || [];
        let draftIdx = target.itemId
          ? drafts.findIndex(
              (d) => d.id === target.itemId || target.itemId?.endsWith(`_${d.id}`)
            )
          : -1;
        if (draftIdx < 0 && card) {
          draftIdx = drafts.findIndex(
            (d) => d.front.trim().toLowerCase() === card.front.trim().toLowerCase()
          );
        }
        if (draftIdx < 0 && target.contentSnapshot) {
          const frontMatch = target.contentSnapshot.match(/^Front:\s*(.+)$/m)?.[1]?.trim().toLowerCase();
          if (frontMatch) {
            draftIdx = drafts.findIndex((d) => d.front.trim().toLowerCase() === frontMatch);
          }
        }
        if (draftIdx < 0 && typeof target.itemIndex === 'number' && drafts[target.itemIndex]) {
          draftIdx = target.itemIndex;
        }
        const draft = draftIdx >= 0 ? drafts[draftIdx] : null;
        if (!card && !draft) return null;
        return { kind: 'flashcard' as const, card, draftIdx, draft };
      }
      default:
        return null;
    }
  }, [target, course, sharedQuizzes, flashcards]);

  useEffect(() => {
    setError(null);
    setSavedNotice(null);
    if (!resolvedContext) return;

    switch (resolvedContext.kind) {
      case 'summary_overview':
        setTextA(course?.summary.overview || '');
        break;
      case 'summary_section':
        setTextA(resolvedContext.sec.heading);
        setTextB(resolvedContext.sec.summary);
        setTextC(resolvedContext.sec.takeaway);
        break;
      case 'key_concept':
        setTextA(resolvedContext.concept.title);
        setTextB(resolvedContext.concept.explanation);
        setTextC(resolvedContext.concept.formulaOrRule || '');
        setTextD(resolvedContext.concept.intuition || '');
        setTextE(resolvedContext.concept.example || '');
        break;
      case 'study_objective':
        setTextA(resolvedContext.obj);
        break;
      case 'active_recall':
        setTextA(resolvedContext.item.question);
        setTextB(resolvedContext.item.modelAnswer);
        break;
      case 'common_pitfall':
        setTextA(resolvedContext.item.misconception);
        setTextB(resolvedContext.item.correction);
        break;
      case 'practice_question': {
        const q = resolvedContext.q;
        setTextA(q.question);
        const padded = [...q.options.slice(0, 4)];
        while (padded.length < 4) padded.push('');
        setOptions(padded);
        setCorrectIndex(Math.max(0, Math.min(3, q.correctIndex)));
        setTextB(q.explanation || '');
        setDifficulty(q.difficulty || 'medium');
        break;
      }
      case 'climb_slide':
        setTextA(resolvedContext.slide.heading);
        setTextB(resolvedContext.slide.body);
        setTextC(resolvedContext.slide.keyTakeaway);
        setTextD(resolvedContext.slide.mascotTip || '');
        break;
      case 'climb_question': {
        const q = resolvedContext.q;
        setTextA(q.prompt);
        const padded = [...q.options.slice(0, 4)];
        while (padded.length < 4) padded.push('');
        setOptions(padded);
        setCorrectIndex(Math.max(0, Math.min(3, q.correctIndex)));
        setTextB(q.explanation || '');
        setTextC(q.mascotReactionCorrect || '');
        setTextD(q.mascotReactionWrong || '');
        break;
      }
      case 'flashcard': {
        const src = resolvedContext.card || resolvedContext.draft!;
        setTextA(src.front);
        setTextB(src.back);
        setTextC(src.hint || '');
        setTextD(src.conceptTag || '');
        break;
      }
      case 'shared_quiz_question': {
        const q = resolvedContext.question;
        setTextA(q.prompt);
        const padded = [...q.options.slice(0, 4)];
        while (padded.length < 4) padded.push('');
        setOptions(padded);
        setCorrectIndex(Math.max(0, Math.min(3, q.correctIndex)));
        setTextB(q.explanation || '');
        setDifficulty(q.difficulty || 'medium');
        break;
      }
      default:
        break;
    }
  }, [resolvedContext, course]);

  if (!target) return null;

  async function handleSave(resolveLinkedReport: boolean) {
    if (!target || saving) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);

    try {
      let updatedCourse: StudyCourse | null = null;

      if (resolvedContext?.kind === 'shared_quiz_question') {
        if (!adminUser) {
          throw new Error('Admin session required to update published quizzes.');
        }
        const cleanedOpts = options.map((o) => o.trim()).filter(Boolean).slice(0, 4);
        if (cleanedOpts.length < 2) {
          throw new Error('Provide at least 2 answer options.');
        }
        const safeCorrect = Math.max(0, Math.min(cleanedOpts.length - 1, correctIndex));
        const nextQuestions = resolvedContext.sharedQuiz.questions.map((item, idx) =>
          idx === resolvedContext.index
            ? {
                ...item,
                prompt: textA.trim() || item.prompt,
                options: cleanedOpts,
                correctIndex: safeCorrect,
                explanation: textB.trim(),
                difficulty,
              }
            : item
        );
        await saveSharedChapterQuiz(adminUser, {
          id: resolvedContext.sharedQuiz.id,
          courseId: resolvedContext.sharedQuiz.courseId,
          courseTitle: resolvedContext.sharedQuiz.courseTitle,
          title: resolvedContext.sharedQuiz.title,
          description: resolvedContext.sharedQuiz.description,
          source: resolvedContext.sharedQuiz.source,
          difficulty: resolvedContext.sharedQuiz.difficulty,
          questions: nextQuestions,
        });
      } else if (resolvedContext?.kind === 'summary_overview' && course) {
        if (!textA.trim()) throw new Error('Overview cannot be empty.');
        updatedCourse = await updateCourseAiContent(course, {
          summary: { ...course.summary, overview: textA.trim() },
        });
      } else if (resolvedContext?.kind === 'summary_section' && course) {
        if (!textA.trim() || !textB.trim()) throw new Error('Heading and summary are required.');
        const nextSections = course.summary.sectionSummaries.map((sec, idx) =>
          idx === resolvedContext.index
            ? { heading: textA.trim(), summary: textB.trim(), takeaway: textC.trim() }
            : sec
        );
        updatedCourse = await updateCourseAiContent(course, {
          summary: { ...course.summary, sectionSummaries: nextSections },
        });
      } else if (resolvedContext?.kind === 'key_concept' && course) {
        if (!textA.trim() || !textB.trim()) throw new Error('Title and explanation are required.');
        const nextConcepts = course.keyConcepts.map((c, idx) =>
          idx === resolvedContext.index
            ? {
                ...c,
                title: textA.trim(),
                explanation: textB.trim(),
                formulaOrRule: textC.trim(),
                intuition: textD.trim(),
                example: textE.trim(),
              }
            : c
        );
        updatedCourse = await updateCourseAiContent(course, { keyConcepts: nextConcepts });
      } else if (resolvedContext?.kind === 'study_objective' && course) {
        if (!textA.trim()) throw new Error('Objective text cannot be empty.');
        const nextObjectives = course.studyGuide.objectives.map((obj, idx) =>
          idx === resolvedContext.index ? textA.trim() : obj
        );
        updatedCourse = await updateCourseAiContent(course, {
          studyGuide: { ...course.studyGuide, objectives: nextObjectives },
        });
      } else if (resolvedContext?.kind === 'active_recall' && course) {
        if (!textA.trim() || !textB.trim()) throw new Error('Question and answer are required.');
        const nextPrompts = course.studyGuide.activeRecallPrompts.map((p, idx) =>
          idx === resolvedContext.index ? { question: textA.trim(), modelAnswer: textB.trim() } : p
        );
        updatedCourse = await updateCourseAiContent(course, {
          studyGuide: { ...course.studyGuide, activeRecallPrompts: nextPrompts },
        });
      } else if (resolvedContext?.kind === 'common_pitfall' && course) {
        if (!textA.trim() || !textB.trim()) throw new Error('Pitfall and correction are required.');
        const nextPitfalls = course.studyGuide.commonPitfalls.map((p, idx) =>
          idx === resolvedContext.index ? { misconception: textA.trim(), correction: textB.trim() } : p
        );
        updatedCourse = await updateCourseAiContent(course, {
          studyGuide: { ...course.studyGuide, commonPitfalls: nextPitfalls },
        });
      } else if (resolvedContext?.kind === 'practice_question' && course) {
        if (!textA.trim()) throw new Error('Question prompt cannot be empty.');
        const cleanedOpts = options.map((o) => o.trim()).filter(Boolean).slice(0, 4);
        if (cleanedOpts.length < 2) throw new Error('Provide at least 2 answer options.');
        const safeCorrect = Math.max(0, Math.min(cleanedOpts.length - 1, correctIndex));
        const nextPractice = course.practiceQuiz.map((q, idx) =>
          idx === resolvedContext.index
            ? {
                ...q,
                question: textA.trim(),
                options: cleanedOpts,
                correctIndex: safeCorrect,
                explanation: textB.trim(),
                difficulty,
              }
            : q
        );
        updatedCourse = await updateCourseAiContent(course, { practiceQuiz: nextPractice });
      } else if (resolvedContext?.kind === 'climb_slide' && course) {
        if (!textA.trim() || !textB.trim()) throw new Error('Slide heading and body are required.');
        const nextLessons = course.gamifiedCourse.lessons.map((lesson, lIdx) =>
          lIdx === resolvedContext.lIdx
            ? {
                ...lesson,
                explanationSlides: lesson.explanationSlides.map((slide, sIdx) =>
                  sIdx === resolvedContext.sIdx
                    ? {
                        ...slide,
                        heading: textA.trim(),
                        body: textB.trim(),
                        keyTakeaway: textC.trim(),
                        mascotTip: textD.trim(),
                      }
                    : slide
                ),
              }
            : lesson
        );
        updatedCourse = await updateCourseAiContent(course, {
          gamifiedCourse: { ...course.gamifiedCourse, lessons: nextLessons },
        });
      } else if (resolvedContext?.kind === 'climb_question' && course) {
        if (!textA.trim()) throw new Error('Question prompt cannot be empty.');
        const cleanedOpts = options.map((o) => o.trim()).filter(Boolean).slice(0, 4);
        if (cleanedOpts.length < 2) throw new Error('Provide at least 2 answer options.');
        const safeCorrect = Math.max(0, Math.min(cleanedOpts.length - 1, correctIndex));
        const nextLessons = course.gamifiedCourse.lessons.map((lesson, lIdx) =>
          lIdx === resolvedContext.lIdx
            ? {
                ...lesson,
                quizzes: lesson.quizzes.map((q, qIdx) =>
                  qIdx === resolvedContext.qIdx
                    ? {
                        ...q,
                        prompt: textA.trim(),
                        options: cleanedOpts,
                        correctIndex: safeCorrect,
                        explanation: textB.trim(),
                        mascotReactionCorrect: textC.trim() || q.mascotReactionCorrect,
                        mascotReactionWrong: textD.trim() || q.mascotReactionWrong,
                      }
                    : q
                ),
              }
            : lesson
        );
        updatedCourse = await updateCourseAiContent(course, {
          gamifiedCourse: { ...course.gamifiedCourse, lessons: nextLessons },
        });
      } else if (resolvedContext?.kind === 'flashcard' && course) {
        if (!textA.trim() || !textB.trim()) throw new Error('Front and Back text are required.');
        const existingDrafts = [...(course.flashcardDrafts || [])];
        if (resolvedContext.draftIdx >= 0) {
          existingDrafts[resolvedContext.draftIdx] = {
            ...existingDrafts[resolvedContext.draftIdx],
            front: textA.trim().slice(0, 600),
            back: textB.trim().slice(0, 1200),
            hint: textC.trim().slice(0, 400),
            conceptTag: textD.trim().slice(0, 80),
          };
          updatedCourse = await updateCourseAiContent(course, { flashcardDrafts: existingDrafts });
        }
        if (resolvedContext.card && adminUser?.uid) {
          await updateAdminFlashcardText(adminUser.uid, resolvedContext.card, {
            front: textA,
            back: textB,
            hint: textC,
            conceptTag: textD,
          });
        }
      }

      if (updatedCourse) {
        trainChapterModel(updatedCourse);
        onCourseUpdated?.(updatedCourse);
      }

      if (resolveLinkedReport && linkedReportId) {
        await updateContentReportStatus(
          linkedReportId,
          'resolved',
          'Edited and corrected by admin.'
        );
        onReportResolved?.();
      }

      setSavedNotice('Changes saved!');
      window.setTimeout(() => {
        onClose();
      }, 650);
    } catch (err: any) {
      setError(formatUserError(err, 'Could not save edits. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <Pencil className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                Edit AI Content · {SECTION_TYPE_LABELS[target.sectionType]}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {target.courseTitle} · {target.itemLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close editor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {!resolvedContext || resolvedContext.kind === 'uneditable_snapshot' ? (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                This reported item was dynamically generated during a session and is not stored as a static field in the chapter document. Review the snapshot below and update the chapter notes/concepts or mark this report resolved/dismissed in the inbox.
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-line">
                {target.contentSnapshot}
              </div>
            </div>
          ) : (
            <>
              {resolvedContext.kind === 'summary_overview' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Chapter Overview</label>
                  <textarea
                    rows={8}
                    value={textA}
                    onChange={(e) => setTextA(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                  />
                </div>
              )}

              {resolvedContext.kind === 'summary_section' && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Section Heading</label>
                    <input
                      type="text"
                      value={textA}
                      onChange={(e) => setTextA(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Summary</label>
                    <textarea
                      rows={5}
                      value={textB}
                      onChange={(e) => setTextB(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Core Takeaway</label>
                    <textarea
                      rows={2}
                      value={textC}
                      onChange={(e) => setTextC(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                </div>
              )}

              {resolvedContext.kind === 'key_concept' && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Concept Title</label>
                    <input
                      type="text"
                      value={textA}
                      onChange={(e) => setTextA(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Explanation</label>
                    <textarea
                      rows={4}
                      value={textB}
                      onChange={(e) => setTextB(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Rule / Formula</label>
                    <input
                      type="text"
                      value={textC}
                      onChange={(e) => setTextC(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Intuition</label>
                    <textarea
                      rows={2}
                      value={textD}
                      onChange={(e) => setTextD(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Example</label>
                    <textarea
                      rows={2}
                      value={textE}
                      onChange={(e) => setTextE(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                </div>
              )}

              {resolvedContext.kind === 'study_objective' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Mastery Objective</label>
                  <textarea
                    rows={4}
                    value={textA}
                    onChange={(e) => setTextA(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                  />
                </div>
              )}

              {(resolvedContext.kind === 'active_recall' || resolvedContext.kind === 'common_pitfall') && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      {resolvedContext.kind === 'active_recall' ? 'Prompt Question' : 'Pitfall / Misconception'}
                    </label>
                    <textarea
                      rows={3}
                      value={textA}
                      onChange={(e) => setTextA(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      {resolvedContext.kind === 'active_recall' ? 'Model Answer' : 'Correction'}
                    </label>
                    <textarea
                      rows={4}
                      value={textB}
                      onChange={(e) => setTextB(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                </div>
              )}

              {(resolvedContext.kind === 'practice_question' ||
                resolvedContext.kind === 'climb_question' ||
                resolvedContext.kind === 'shared_quiz_question') && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Question Prompt</label>
                    <textarea
                      rows={3}
                      value={textA}
                      onChange={(e) => setTextA(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Answer Options (Select the correct option)
                    </label>
                    <div className="space-y-2">
                      {options.map((opt, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCorrectIndex(idx)}
                            className={`w-8 h-8 rounded-lg font-mono text-xs font-bold shrink-0 border transition-colors cursor-pointer ${
                              correctIndex === idx
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                            }`}
                            title="Mark as correct option"
                          >
                            {String.fromCharCode(65 + idx)}
                          </button>
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const next = [...options];
                              next[idx] = e.target.value;
                              setOptions(next);
                            }}
                            placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                            className="flex-1 px-3 py-1.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Explanation</label>
                    <textarea
                      rows={3}
                      value={textB}
                      onChange={(e) => setTextB(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>

                  {(resolvedContext.kind === 'practice_question' ||
                    resolvedContext.kind === 'shared_quiz_question') && (
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">Difficulty</label>
                      <select
                        value={difficulty}
                        onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>
                  )}

                  {resolvedContext.kind === 'climb_question' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          Ollie Reaction (Correct)
                        </label>
                        <input
                          type="text"
                          value={textC}
                          onChange={(e) => setTextC(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          Ollie Reaction (Wrong)
                        </label>
                        <input
                          type="text"
                          value={textD}
                          onChange={(e) => setTextD(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {resolvedContext.kind === 'climb_slide' && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Topic Heading</label>
                    <input
                      type="text"
                      value={textA}
                      onChange={(e) => setTextA(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Explanation Body</label>
                    <textarea
                      rows={5}
                      value={textB}
                      onChange={(e) => setTextB(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Key Takeaway</label>
                    <textarea
                      rows={2}
                      value={textC}
                      onChange={(e) => setTextC(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Ollie Tip</label>
                    <input
                      type="text"
                      value={textD}
                      onChange={(e) => setTextD(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                </div>
              )}

              {resolvedContext.kind === 'flashcard' && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Front (Prompt)</label>
                    <textarea
                      rows={3}
                      value={textA}
                      onChange={(e) => setTextA(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Back (Answer)</label>
                    <textarea
                      rows={4}
                      value={textB}
                      onChange={(e) => setTextB(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">Hint</label>
                      <input
                        type="text"
                        value={textC}
                        onChange={(e) => setTextC(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">Concept Tag</label>
                      <input
                        type="text"
                        value={textD}
                        onChange={(e) => setTextD(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{savedNotice}</span>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>
          {resolvedContext && resolvedContext.kind !== 'uneditable_snapshot' && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Changes</span>
              </button>
              {linkedReportId && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save &amp; Resolve Report</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
