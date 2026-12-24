import { resolveCourseAcademicContext } from './folderRoles';
import {
  CourseDiagnostic,
  Flashcard,
  QuestionAnswerEvent,
  StudyCourse,
  StudyFolder,
  TopicBreakdownStat,
} from '../types/study';

export type StrengthTier = 'strong' | 'practice' | 'weak' | 'untested';

export interface ChapterStrengthItem {
  course: StudyCourse;
  subject: string;
  className?: string;
  board?: string;
  academicYear?: string;
  masteryScore: number | null; // 0..100 or null when untested
  tier: StrengthTier;
  quizAccuracyPercent: number | null;
  bestQuizPercent: number;
  diagnosticBestPercent: number | null;
  diagnosticAttempts: number;
  totalAttempts: number;
  totalQuestionsAnswered: number;
  totalQuestionsCorrect: number;
  lessonsCompleted: number;
  lessonsTotal: number;
  flashcardsReviewed: number;
  flashcardsMastered: number;
  flashcardsTotal: number;
  availableQuestionCount: number;
  weakTopics: string[];
  topicBreakdown: Array<{
    topic: string;
    correct: number;
    total: number;
    accuracy: number;
    tier: StrengthTier;
  }>;
  lastAttemptAtMs: number;
  evidenceSummary: string;
}

export interface SubjectStrengthSummary {
  subjectKey: string;
  subjectName: string;
  masteryScore: number | null;
  tier: StrengthTier;
  chapters: ChapterStrengthItem[];
  testedChaptersCount: number;
  strongChaptersCount: number;
  practiceChaptersCount: number;
  weakChaptersCount: number;
  untestedChaptersCount: number;
  totalQuestionsAnswered: number;
  totalQuestionsCorrect: number;
  lessonsCompleted: number;
  lessonsTotal: number;
  availableQuestionCount: number;
  weakTopics: string[];
  lastAttemptAtMs: number;
}

export interface GradeMatchResult {
  matchedCourses: StudyCourse[];
  allCoursesCount: number;
  hasGradeSet: boolean;
  gradeLabel: string;
  boardLabel: string;
  hasTaggedGradeFolders: boolean;
  usedFallbackAllCourses: boolean;
  matchedByBoard: boolean;
}

export interface DiagnosticQuestionItem {
  id: string;
  questionKey: string;
  courseId: string;
  courseTitle: string;
  subject: string;
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  sourceLabel: 'Practice Quiz' | 'Climb Quiz';
}

export interface DiagnosticQuizResultEntry {
  courseId: string;
  courseTitle: string;
  subject: string;
  correctCount: number;
  totalQuestions: number;
  scorePercent: number;
  topicStats: TopicBreakdownStat[];
  weakTopics: string[];
  answerEvents: QuestionAnswerEvent[];
}

export const STRONG_THRESHOLD = 75;
export const PRACTICE_THRESHOLD = 45;
/** Silent rolling 7-day window before a previously answered question counts again. */
export const QUESTION_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export function computeQuestionKey(prompt: string, fallbackId = ''): string {
  const norm = normalizeLabel(prompt) || normalizeLabel(fallbackId) || 'q';
  let hash = 0x811c9dc5;
  for (let i = 0; i < norm.length; i += 1) {
    hash ^= norm.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `q_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function isQuestionEligibleForScoring(
  questionKey: string,
  seenTimestamps?: Record<string, number>,
  nowMs = Date.now()
): boolean {
  if (!questionKey) return false;
  const lastMs = seenTimestamps?.[questionKey];
  if (typeof lastMs !== 'number' || !Number.isFinite(lastMs) || lastMs <= 0) {
    return true;
  }
  return nowMs - lastMs >= QUESTION_COOLDOWN_MS;
}

export function classifyStrengthTier(score: number | null): StrengthTier {
  if (score === null || !Number.isFinite(score)) return 'untested';
  if (score >= STRONG_THRESHOLD) return 'strong';
  if (score >= PRACTICE_THRESHOLD) return 'practice';
  return 'weak';
}

export function getStrengthTierLabel(tier: StrengthTier): string {
  switch (tier) {
    case 'strong':
      return 'Strong';
    case 'practice':
      return 'Needs Practice';
    case 'weak':
      return 'Weak';
    default:
      return 'Not Tested';
  }
}

export function getStrengthTierStyles(tier: StrengthTier): {
  text: string;
  bar: string;
  surface: string;
  border: string;
} {
  switch (tier) {
    case 'strong':
      return {
        text: 'text-emerald-700',
        bar: 'bg-emerald-600',
        surface: 'bg-emerald-50/70',
        border: 'border-emerald-200',
      };
    case 'practice':
      return {
        text: 'text-amber-800',
        bar: 'bg-amber-500',
        surface: 'bg-amber-50/70',
        border: 'border-amber-200',
      };
    case 'weak':
      return {
        text: 'text-rose-700',
        bar: 'bg-rose-600',
        surface: 'bg-rose-50/70',
        border: 'border-rose-200',
      };
    default:
      return {
        text: 'text-slate-600',
        bar: 'bg-slate-300',
        surface: 'bg-slate-50',
        border: 'border-slate-200',
      };
  }
}

function normalizeLabel(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[–—-]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ROMAN_GRADES: Record<string, number> = {
  i: 1,
  ii: 2,
  iii: 3,
  iv: 4,
  v: 5,
  vi: 6,
  vii: 7,
  viii: 8,
  ix: 9,
  x: 10,
  xi: 11,
  xii: 12,
};

function extractGradeNumbers(raw: string): number[] {
  const norm = normalizeLabel(raw);
  if (!norm) return [];

  // Handle explicit numeric range e.g. "grade 6 8" or "class 6 to 8"
  const rangeMatch = norm.match(/\b(\d{1,2})\s*(?:to)?\s*(\d{1,2})\b/);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (a >= 1 && b <= 12 && a < b && b - a <= 5) {
      const nums: number[] = [];
      for (let i = a; i <= b; i += 1) nums.push(i);
      return nums;
    }
  }

  // Handle single numeric grade e.g. "class 10", "10th", "grade 12", "std 9"
  const digitMatches = norm.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/g);
  if (digitMatches && digitMatches.length > 0) {
    const parsed = digitMatches
      .map((token) => Number(token.replace(/[^0-9]/g, '')))
      .filter((n) => n >= 1 && n <= 12);
    if (parsed.length > 0) return Array.from(new Set(parsed));
  }

  // Handle Roman numerals preceded by class/grade/std
  const romanMatch = norm.match(/\b(?:class|grade|std|standard)\s+(xii|xi|ix|x|viii|vii|vi|iv|v|iii|ii|i)\b/);
  if (romanMatch && ROMAN_GRADES[romanMatch[1]]) {
    return [ROMAN_GRADES[romanMatch[1]]];
  }

  return [];
}

export function doesGradeMatch(studentClass: string, folderClass: string): boolean {
  const sNorm = normalizeLabel(studentClass);
  const fNorm = normalizeLabel(folderClass);
  if (!sNorm || !fNorm) return false;
  if (sNorm === fNorm) return true;
  if (sNorm.includes(fNorm) || fNorm.includes(sNorm)) return true;

  const sNums = extractGradeNumbers(sNorm);
  const fNums = extractGradeNumbers(fNorm);
  if (sNums.length > 0 && fNums.length > 0) {
    return sNums.some((n) => fNums.includes(n));
  }

  const sCollege = sNorm.includes('college') || sNorm.includes('degree') || sNorm.includes('ug');
  const fCollege = fNorm.includes('college') || fNorm.includes('degree') || fNorm.includes('ug');
  return sCollege && fCollege;
}

export function doesBoardMatch(studentBoard: string, folderBoard: string): boolean {
  const sNorm = normalizeLabel(studentBoard);
  const fNorm = normalizeLabel(folderBoard);
  if (!sNorm || !fNorm) return false;
  if (sNorm === fNorm) return true;
  if (sNorm.includes(fNorm) || fNorm.includes(sNorm)) return true;
  const keyTokens = ['cbse', 'icse', 'isc', 'igcse', 'cambridge', 'ib', 'ncert', 'ap', 'state'];
  for (const token of keyTokens) {
    if (sNorm.includes(token) && fNorm.includes(token)) return true;
  }
  return false;
}

/**
 * Resolves which courses belong to the student's selected grade (and optionally board)
 * using the admin-assigned folder roles (`class`, `board`, `subject`, `academic_year`).
 */
export function resolveCoursesForStudentGrade(
  courses: StudyCourse[],
  folders: StudyFolder[],
  studentClass?: string,
  studentBoard?: string,
  includeAllFallback = false
): GradeMatchResult {
  const gradeLabel = (studentClass || '').trim();
  const boardLabel = (studentBoard || '').trim();
  const hasGradeSet = gradeLabel.length > 0;

  const contexts = courses.map((course) => ({
    course,
    ctx: resolveCourseAcademicContext(course, folders),
  }));

  const hasTaggedGradeFolders =
    folders.some((f) => f.folderRole === 'class') ||
    contexts.some((item) => Boolean(item.ctx.className));

  if (!hasGradeSet) {
    return {
      matchedCourses: courses,
      allCoursesCount: courses.length,
      hasGradeSet: false,
      gradeLabel: '',
      boardLabel,
      hasTaggedGradeFolders,
      usedFallbackAllCourses: true,
      matchedByBoard: false,
    };
  }

  const classMatches = contexts.filter(
    (item) => item.ctx.className && doesGradeMatch(gradeLabel, item.ctx.className)
  );

  if (classMatches.length === 0) {
    return {
      matchedCourses: includeAllFallback ? courses : [],
      allCoursesCount: courses.length,
      hasGradeSet: true,
      gradeLabel,
      boardLabel,
      hasTaggedGradeFolders,
      usedFallbackAllCourses: includeAllFallback,
      matchedByBoard: false,
    };
  }

  if (boardLabel) {
    const boardMatches = classMatches.filter(
      (item) => item.ctx.board && doesBoardMatch(boardLabel, item.ctx.board)
    );
    if (boardMatches.length > 0) {
      return {
        matchedCourses: boardMatches.map((item) => item.course),
        allCoursesCount: courses.length,
        hasGradeSet: true,
        gradeLabel,
        boardLabel,
        hasTaggedGradeFolders: true,
        usedFallbackAllCourses: false,
        matchedByBoard: true,
      };
    }
  }

  return {
    matchedCourses: classMatches.map((item) => item.course),
    allCoursesCount: courses.length,
    hasGradeSet: true,
    gradeLabel,
    boardLabel,
    hasTaggedGradeFolders: true,
    usedFallbackAllCourses: false,
    matchedByBoard: false,
  };
}

export function extractCourseQuestionPool(
  course: StudyCourse,
  subject: string
): DiagnosticQuestionItem[] {
  const pool: DiagnosticQuestionItem[] = [];
  const seenPrompts = new Set<string>();

  const pushUnique = (item: DiagnosticQuestionItem) => {
    const key = normalizeLabel(item.prompt);
    if (!key || seenPrompts.has(key)) return;
    if (!Array.isArray(item.options) || item.options.length < 2) return;
    if (item.correctIndex < 0 || item.correctIndex >= item.options.length) return;
    seenPrompts.add(key);
    pool.push(item);
  };

  for (let i = 0; i < (course.practiceQuiz || []).length; i += 1) {
    const q = course.practiceQuiz[i];
    if (!q || !q.question) continue;
    pushUnique({
      id: `${course.id}__pq_${q.id || i}`,
      questionKey: computeQuestionKey(q.question, `${course.id}_pq_${q.id || i}`),
      courseId: course.id,
      courseTitle: course.title,
      subject,
      topic: inferTopicLabelForQuestion(course, q.question, course.title),
      prompt: q.question,
      options: q.options.slice(0, 4),
      correctIndex: q.correctIndex,
      explanation: q.explanation || 'Review the chapter notes for a full explanation.',
      difficulty: q.difficulty || 'medium',
      sourceLabel: 'Practice Quiz',
    });
  }

  for (const lesson of course.gamifiedCourse?.lessons || []) {
    const lessonTopic = (lesson.title || course.title).trim().slice(0, 80);
    for (let j = 0; j < (lesson.quizzes || []).length; j += 1) {
      const q = lesson.quizzes[j];
      if (!q || !q.prompt) continue;
      pushUnique({
        id: `${course.id}__cl_${lesson.id}_${q.id || j}`,
        questionKey: computeQuestionKey(q.prompt, `${course.id}_cl_${lesson.id}_${q.id || j}`),
        courseId: course.id,
        courseTitle: course.title,
        subject,
        topic: lessonTopic,
        prompt: q.prompt,
        options: q.options.slice(0, 4),
        correctIndex: q.correctIndex,
        explanation: q.explanation || 'Review this climb camp to reinforce the concept.',
        difficulty: lesson.type === 'boss' ? 'hard' : lesson.type === 'practice' ? 'medium' : 'easy',
        sourceLabel: 'Climb Quiz',
      });
    }
  }

  return pool;
}

export function inferTopicLabelForQuestion(
  course: StudyCourse,
  questionText: string,
  fallback: string
): string {
  const qNorm = normalizeLabel(questionText);
  let bestTopic = '';
  let bestScore = 0;

  for (const concept of course.keyConcepts || []) {
    const title = (concept.title || '').trim();
    if (!title) continue;
    const words = normalizeLabel(title)
      .split(' ')
      .filter((w) => w.length >= 4);
    if (words.length === 0) continue;
    let score = 0;
    for (const w of words) {
      if (qNorm.includes(w)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestTopic = title;
    }
  }

  return (bestTopic || fallback).slice(0, 80);
}

/**
 * Computes per-chapter and per-subject strengths, needs-practice, and weak areas
 * by combining real quiz attempts, best practice quiz scores, climb lesson completion,
 * and SM-2 flashcard mastery.
 */
export function computeStrengthsReport(
  courses: StudyCourse[],
  folders: StudyFolder[],
  flashcards: Flashcard[],
  diagnosticsMap: Record<string, CourseDiagnostic>
): {
  subjects: SubjectStrengthSummary[];
  chapters: ChapterStrengthItem[];
  strongestSubject: SubjectStrengthSummary | null;
  weakestSubject: SubjectStrengthSummary | null;
  counts: {
    strongSubjects: number;
    practiceSubjects: number;
    weakSubjects: number;
    untestedSubjects: number;
    strongChapters: number;
    practiceChapters: number;
    weakChapters: number;
    untestedChapters: number;
  };
} {
  const cardsByCourse = new Map<string, Flashcard[]>();
  for (const card of flashcards) {
    if (!card?.courseId) continue;
    const list = cardsByCourse.get(card.courseId) || [];
    list.push(card);
    cardsByCourse.set(card.courseId, list);
  }

  const chapterItems: ChapterStrengthItem[] = courses.map((course) => {
    const ctx = resolveCourseAcademicContext(course, folders);
    const subject = (ctx.subject || course.subject || 'General').trim();
    const diag = diagnosticsMap[course.id];
    const courseCards = cardsByCourse.get(course.id) || [];

    const lessonsTotal = course.gamifiedCourse?.lessons?.length || 0;
    const lessonsCompleted = Math.min(
      lessonsTotal || course.completedLessonIds?.length || 0,
      course.completedLessonIds?.length || 0
    );

    const flashcardsTotal = courseCards.length;
    const reviewedCards = courseCards.filter((c) => (c.repetitions || 0) > 0 || (c.lastReviewedAt || 0) > 0);
    const masteredCards = courseCards.filter((c) => c.masteryLevel === 'mastered');
    const flashcardScore =
      reviewedCards.length > 0
        ? Math.round(
            reviewedCards.reduce((sum, c) => {
              if (c.masteryLevel === 'mastered') return sum + 100;
              if (c.masteryLevel === 'review') return sum + 75;
              if (c.masteryLevel === 'learning') return sum + 42;
              return sum + 15;
            }, 0) / reviewedCards.length
          )
        : null;

    const bestQuizPercent = Math.max(0, Math.min(100, Math.round(course.practiceQuizBestScore || 0)));
    const totalAttempts = diag?.attempts || 0;
    const totalQuestionsAnswered = diag?.totalQuestions || 0;
    const totalQuestionsCorrect = diag?.correctCount || 0;
    const quizAccuracyPercent =
      totalQuestionsAnswered > 0
        ? Math.round((totalQuestionsCorrect / totalQuestionsAnswered) * 100)
        : null;
    const diagnosticBestPercent =
      diag && diag.diagnosticAttempts > 0 ? Math.round(diag.diagnosticBestPercent) : null;

    // Mastery strictly reflects valid unknown-question quiz answers and first-try quiz scores.
    // Camp completion %, flashcards, and multi-try best quiz scores are intentionally excluded.
    let masteryScore: number | null = null;
    if (quizAccuracyPercent !== null) {
      masteryScore = Math.max(0, Math.min(100, quizAccuracyPercent));
    } else if (
      typeof diag?.firstQuizScorePercent === 'number' &&
      Number.isFinite(diag.firstQuizScorePercent)
    ) {
      masteryScore = Math.max(0, Math.min(100, Math.round(diag.firstQuizScorePercent)));
    }

    const tier = classifyStrengthTier(masteryScore);

    const topicBreakdown = (diag?.topicStats || [])
      .filter((t) => t && t.topic && t.total > 0)
      .map((t) => {
        const accuracy = Math.round((t.correct / t.total) * 100);
        return {
          topic: t.topic,
          correct: t.correct,
          total: t.total,
          accuracy,
          tier: classifyStrengthTier(accuracy),
        };
      })
      .sort((a, b) => a.accuracy - b.accuracy);

    const weakTopics = Array.from(
      new Set([
        ...(diag?.weakTopics || []),
        ...topicBreakdown.filter((t) => t.tier === 'weak').map((t) => t.topic),
      ])
    ).slice(0, 6);

    const questionPool = extractCourseQuestionPool(course, subject);

    const parts: string[] = [];
    if (totalQuestionsAnswered > 0) {
      parts.push(`${totalQuestionsCorrect}/${totalQuestionsAnswered} quiz answers`);
    } else if (typeof diag?.firstQuizScorePercent === 'number') {
      parts.push(`First-try quiz ${Math.round(diag.firstQuizScorePercent)}%`);
    }
    const evidenceSummary =
      parts.length > 0 ? parts.join(' · ') : `${questionPool.length} check-up questions ready`;

    return {
      course,
      subject,
      className: ctx.className,
      board: ctx.board,
      academicYear: ctx.academicYear,
      masteryScore,
      tier,
      quizAccuracyPercent,
      bestQuizPercent,
      diagnosticBestPercent,
      diagnosticAttempts: diag?.diagnosticAttempts || 0,
      totalAttempts,
      totalQuestionsAnswered,
      totalQuestionsCorrect,
      lessonsCompleted,
      lessonsTotal,
      flashcardsReviewed: reviewedCards.length,
      flashcardsMastered: masteredCards.length,
      flashcardsTotal,
      availableQuestionCount: questionPool.length,
      weakTopics,
      topicBreakdown,
      lastAttemptAtMs: diag?.lastAttemptAtMs || 0,
      evidenceSummary,
    };
  });

  // Group into subjects
  const subjectGroups = new Map<string, { name: string; items: ChapterStrengthItem[] }>();
  for (const item of chapterItems) {
    const key = normalizeLabel(item.subject) || 'general';
    const existing = subjectGroups.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      subjectGroups.set(key, { name: item.subject, items: [item] });
    }
  }

  const subjects: SubjectStrengthSummary[] = Array.from(subjectGroups.entries()).map(
    ([subjectKey, group]) => {
      const sortedChapters = [...group.items].sort((a, b) => {
        if (a.masteryScore === null && b.masteryScore === null) {
          return a.course.title.localeCompare(b.course.title);
        }
        if (a.masteryScore === null) return 1;
        if (b.masteryScore === null) return -1;
        return a.masteryScore - b.masteryScore;
      });

      const tested = sortedChapters.filter((c) => c.masteryScore !== null);
      let masteryScore: number | null = null;
      if (tested.length > 0) {
        // Weight slightly by questions answered so a 10-question diagnostic outweighs a 1-camp peek
        let totalWeight = 0;
        let weightedSum = 0;
        for (const c of tested) {
          const w = Math.max(1, Math.min(4, 1 + c.totalQuestionsAnswered * 0.25));
          weightedSum += (c.masteryScore || 0) * w;
          totalWeight += w;
        }
        masteryScore = Math.round(weightedSum / totalWeight);
      }

      const tier = classifyStrengthTier(masteryScore);
      const weakTopics = Array.from(
        new Set(sortedChapters.flatMap((c) => c.weakTopics))
      ).slice(0, 6);

      return {
        subjectKey,
        subjectName: group.name,
        masteryScore,
        tier,
        chapters: sortedChapters,
        testedChaptersCount: tested.length,
        strongChaptersCount: sortedChapters.filter((c) => c.tier === 'strong').length,
        practiceChaptersCount: sortedChapters.filter((c) => c.tier === 'practice').length,
        weakChaptersCount: sortedChapters.filter((c) => c.tier === 'weak').length,
        untestedChaptersCount: sortedChapters.filter((c) => c.tier === 'untested').length,
        totalQuestionsAnswered: sortedChapters.reduce((s, c) => s + c.totalQuestionsAnswered, 0),
        totalQuestionsCorrect: sortedChapters.reduce((s, c) => s + c.totalQuestionsCorrect, 0),
        lessonsCompleted: sortedChapters.reduce((s, c) => s + c.lessonsCompleted, 0),
        lessonsTotal: sortedChapters.reduce((s, c) => s + c.lessonsTotal, 0),
        availableQuestionCount: sortedChapters.reduce((s, c) => s + c.availableQuestionCount, 0),
        weakTopics,
        lastAttemptAtMs: Math.max(0, ...sortedChapters.map((c) => c.lastAttemptAtMs)),
      };
    }
  );

  // Sort tested subjects highest first, then untested alphabetically
  subjects.sort((a, b) => {
    if (a.masteryScore === null && b.masteryScore === null) {
      return a.subjectName.localeCompare(b.subjectName);
    }
    if (a.masteryScore === null) return 1;
    if (b.masteryScore === null) return -1;
    return b.masteryScore - a.masteryScore;
  });

  const testedSubjects = subjects.filter((s) => s.masteryScore !== null);
  const strongestSubject = testedSubjects.length > 0 ? testedSubjects[0] : null;
  const weakestSubject =
    testedSubjects.length > 1
      ? testedSubjects[testedSubjects.length - 1]
      : testedSubjects.length === 1 && testedSubjects[0].tier === 'weak'
      ? testedSubjects[0]
      : null;

  return {
    subjects,
    chapters: chapterItems,
    strongestSubject,
    weakestSubject,
    counts: {
      strongSubjects: subjects.filter((s) => s.tier === 'strong').length,
      practiceSubjects: subjects.filter((s) => s.tier === 'practice').length,
      weakSubjects: subjects.filter((s) => s.tier === 'weak').length,
      untestedSubjects: subjects.filter((s) => s.tier === 'untested').length,
      strongChapters: chapterItems.filter((c) => c.tier === 'strong').length,
      practiceChapters: chapterItems.filter((c) => c.tier === 'practice').length,
      weakChapters: chapterItems.filter((c) => c.tier === 'weak').length,
      untestedChapters: chapterItems.filter((c) => c.tier === 'untested').length,
    },
  };
}

function shuffleArray<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Builds a balanced diagnostic quiz for:
 * - 'grade': samples across all subjects in the student's grade
 * - 'subject': samples across chapters inside one subject
 * - 'weak_spots': targets Weak & Needs Practice chapters first
 * - 'chapter': focuses on a single chapter
 */
export function getTopThreeSummary(subjects: SubjectStrengthSummary[]): {
  strongest: SubjectStrengthSummary | null;
  needsPractice: SubjectStrengthSummary | null;
  weakest: SubjectStrengthSummary | null;
} {
  const tested = subjects.filter((s) => s.masteryScore !== null);
  const strongest =
    tested.find((s) => s.tier === 'strong') || (tested.length > 0 ? tested[0] : null);
  const needsPractice =
    tested.find((s) => s.tier === 'practice' && s.subjectKey !== strongest?.subjectKey) || null;
  const weakestCandidates = [...tested].reverse().filter(
    (s) =>
      s.subjectKey !== strongest?.subjectKey &&
      s.subjectKey !== needsPractice?.subjectKey
  );
  const weakest =
    weakestCandidates.find((s) => s.tier === 'weak') ||
    (weakestCandidates.length > 0 ? weakestCandidates[0] : null);
  return { strongest, needsPractice, weakest };
}

export function buildDiagnosticQuiz(
  mode: 'grade' | 'subject' | 'weak_spots' | 'chapter',
  reportSubjects: SubjectStrengthSummary[],
  options?: {
    subjectKey?: string;
    courseId?: string;
    maxQuestions?: number;
    diagnosticsMap?: Record<string, CourseDiagnostic>;
  }
): { title: string; subtitle: string; questions: DiagnosticQuestionItem[] } {
  const maxQ = options?.maxQuestions || (mode === 'grade' ? 12 : mode === 'chapter' ? 6 : 8);
  let targetChapters: ChapterStrengthItem[] = [];
  let title = 'Full Grade Check-Up Quiz';
  let subtitle = 'Mixed questions across your grade subjects to pinpoint strengths and gaps.';

  if (mode === 'subject' && options?.subjectKey) {
    const subj = reportSubjects.find((s) => s.subjectKey === options.subjectKey);
    if (subj) {
      targetChapters = subj.chapters;
      title = `${subj.subjectName} Diagnostic Quiz`;
      subtitle = `Check which chapters in ${subj.subjectName} are strong, need practice, or need extra focus.`;
    }
  } else if (mode === 'chapter' && options?.courseId) {
    for (const s of reportSubjects) {
      const ch = s.chapters.find((c) => c.course.id === options.courseId);
      if (ch) {
        targetChapters = [ch];
        title = `Quick Check: ${ch.course.title}`;
        subtitle = `${ch.subject} · Short diagnostic to update your mastery status.`;
        break;
      }
    }
  } else if (mode === 'weak_spots') {
    const allChapters = reportSubjects.flatMap((s) => s.chapters);
    const prioritized = allChapters.filter((c) => c.tier === 'weak' || c.tier === 'practice');
    targetChapters =
      prioritized.length > 0
        ? prioritized
        : allChapters.filter((c) => c.tier === 'untested');
    if (targetChapters.length === 0) targetChapters = allChapters;
    title = 'Weak Spots Booster Quiz';
    subtitle = 'Focused practice drawn from chapters that need the most attention.';
  } else {
    // Round-robin across subjects prioritizing untested & weak chapters
    targetChapters = reportSubjects.flatMap((s) => s.chapters);
  }

  // Group pools by chapter, prioritizing untested -> weak -> practice -> strong
  const tierPriority: Record<StrengthTier, number> = {
    weak: 0,
    untested: 1,
    practice: 2,
    strong: 3,
  };

  const nowMs = Date.now();
  const poolsByChapter = targetChapters
    .map((ch) => {
      const seen = options?.diagnosticsMap?.[ch.course.id]?.seenQuestionTimestamps;
      const rawPool = shuffleArray(extractCourseQuestionPool(ch.course, ch.subject));
      // Silently prefer unknown / eligible questions first so check-ups measure real mastery
      const fresh = rawPool.filter((q) => isQuestionEligibleForScoring(q.questionKey, seen, nowMs));
      const older = rawPool.filter((q) => !isQuestionEligibleForScoring(q.questionKey, seen, nowMs));
      return {
        chapter: ch,
        questions: [...fresh, ...older],
      };
    })
    .filter((entry) => entry.questions.length > 0)
    .sort((a, b) => {
      const pDiff = tierPriority[a.chapter.tier] - tierPriority[b.chapter.tier];
      if (pDiff !== 0) return pDiff;
      return a.chapter.lastAttemptAtMs - b.chapter.lastAttemptAtMs;
    });

  if (poolsByChapter.length === 0) {
    return { title, subtitle, questions: [] };
  }

  // Round-robin selection so every subject/chapter gets fair coverage
  const selected: DiagnosticQuestionItem[] = [];
  const cursors = poolsByChapter.map(() => 0);

  if (mode === 'grade') {
    // Round-robin across subjects first
    const bySubj = new Map<string, typeof poolsByChapter>();
    for (const p of poolsByChapter) {
      const k = normalizeLabel(p.chapter.subject) || 'general';
      const arr = bySubj.get(k) || [];
      arr.push(p);
      bySubj.set(k, arr);
    }
    const subjLists = Array.from(bySubj.values());
    const subjItemCursors = subjLists.map(() => 0);
    const subjPoolIdx = subjLists.map(() => 0);

    let safety = 0;
    while (selected.length < maxQ && safety < 200) {
      safety += 1;
      let pickedAny = false;
      for (let sIdx = 0; sIdx < subjLists.length && selected.length < maxQ; sIdx += 1) {
        const list = subjLists[sIdx];
        for (let attempt = 0; attempt < list.length; attempt += 1) {
          const poolPos = (subjPoolIdx[sIdx] + attempt) % list.length;
          const qIdx = subjItemCursors[sIdx];
          // find next unused question in this pool
          const q = list[poolPos].questions.find(
            (cand) => !selected.some((sel) => sel.id === cand.id)
          );
          if (q) {
            selected.push(q);
            subjPoolIdx[sIdx] = (poolPos + 1) % list.length;
            subjItemCursors[sIdx] = qIdx + 1;
            pickedAny = true;
            break;
          }
        }
      }
      if (!pickedAny) break;
    }
  } else {
    let madeProgress = true;
    while (selected.length < maxQ && madeProgress) {
      madeProgress = false;
      for (let i = 0; i < poolsByChapter.length && selected.length < maxQ; i += 1) {
        const pool = poolsByChapter[i].questions;
        const c = cursors[i];
        if (c < pool.length) {
          selected.push(pool[c]);
          cursors[i] = c + 1;
          madeProgress = true;
        }
      }
    }
  }

  return { title, subtitle, questions: selected };
}

export function summarizeDiagnosticResults(
  questions: DiagnosticQuestionItem[],
  answers: Record<string, number>
): DiagnosticQuizResultEntry[] {
  const byCourse = new Map<
    string,
    {
      courseId: string;
      courseTitle: string;
      subject: string;
      correct: number;
      total: number;
      topics: Map<string, { correct: number; total: number }>;
      answerEvents: QuestionAnswerEvent[];
    }
  >();

  for (const q of questions) {
    const selectedIdx = answers[q.id];
    if (selectedIdx === undefined) continue;
    const isCorrect = selectedIdx === q.correctIndex;
    let bucket = byCourse.get(q.courseId);
    if (!bucket) {
      bucket = {
        courseId: q.courseId,
        courseTitle: q.courseTitle,
        subject: q.subject,
        correct: 0,
        total: 0,
        topics: new Map(),
        answerEvents: [],
      };
      byCourse.set(q.courseId, bucket);
    }
    bucket.total += 1;
    if (isCorrect) bucket.correct += 1;

    const topicName = (q.topic || q.courseTitle).trim().slice(0, 80);
    const tStat = bucket.topics.get(topicName) || { correct: 0, total: 0 };
    tStat.total += 1;
    if (isCorrect) tStat.correct += 1;
    bucket.topics.set(topicName, tStat);

    bucket.answerEvents.push({
      questionKey: q.questionKey || computeQuestionKey(q.prompt, q.id),
      topic: topicName,
      isCorrect,
    });
  }

  return Array.from(byCourse.values()).map((b) => {
    const topicStats: TopicBreakdownStat[] = Array.from(b.topics.entries())
      .map(([topic, stat]) => ({ topic, correct: stat.correct, total: stat.total }))
      .slice(0, 20);
    const weakTopics = topicStats
      .filter((t) => t.total > 0 && (t.correct / t.total) * 100 < PRACTICE_THRESHOLD)
      .map((t) => t.topic)
      .slice(0, 12);
    return {
      courseId: b.courseId,
      courseTitle: b.courseTitle,
      subject: b.subject,
      correctCount: b.correct,
      totalQuestions: b.total,
      scorePercent: b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0,
      topicStats,
      weakTopics,
      answerEvents: b.answerEvents,
    };
  });
}
