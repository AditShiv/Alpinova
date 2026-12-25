import type { BannerColorKey } from '../lib/cornerBanners';

export type DifficultyLevel = 'Introductory' | 'Intermediate' | 'Advanced';
export type StudyGoal = 'Exam Prep' | 'Deep Mastery' | 'Quick Review';
export type MasteryLevel = 'new' | 'learning' | 'review' | 'mastered';
export type MascotMood = 'idle' | 'cheering' | 'thinking' | 'celebrating' | 'encouraging' | 'streak';

export interface SectionSummary {
  heading: string;
  summary: string;
  takeaway: string;
}

export interface CourseSummary {
  overview: string;
  sectionSummaries: SectionSummary[];
}

export interface KeyConcept {
  id: string;
  title: string;
  explanation: string;
  intuition: string;
  example: string;
  formulaOrRule: string;
  rubricPoints?: string[];
}

export interface ActiveRecallPrompt {
  question: string;
  modelAnswer: string;
}

export interface CommonPitfall {
  misconception: string;
  correction: string;
}

export interface GradingRubricItem {
  topic: string;
  requiredPoints: string[];
  acceptedParaphrases: string[];
  missingHint?: string;
}

export interface StudyGuide {
  objectives: string[];
  activeRecallPrompts: ActiveRecallPrompt[];
  commonPitfalls: CommonPitfall[];
  gradingRubrics?: GradingRubricItem[];
}

export interface PracticeQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  keyPoints?: string[];
  acceptedParaphrases?: string[];
}

export interface LessonSlide {
  heading: string;
  body: string;
  keyTakeaway: string;
  mascotTip: string;
}

export interface LessonQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  mascotReactionCorrect: string;
  mascotReactionWrong: string;
  keyPoints?: string[];
  acceptedParaphrases?: string[];
}

export interface GamifiedLesson {
  id: string;
  order: number;
  elevationLabel: string;
  title: string;
  subtitle: string;
  xpReward: number;
  type: 'concept' | 'practice' | 'boss';
  explanationSlides: LessonSlide[];
  quizzes: LessonQuizQuestion[];
}

export interface GamifiedCourse {
  enabled: boolean;
  courseTitle: string;
  mascotIntro: string;
  lessons: GamifiedLesson[];
}

export type StudyFolderRole = 'general' | 'subject' | 'class' | 'academic_year' | 'board';

export interface StudyFolder {
  id: string;
  uid: string;
  name: string;
  description: string;
  folderRole?: StudyFolderRole;
  parentId?: string | null;
  order?: number;
  bannerText?: string;
  bannerColor?: BannerColorKey;
  isReleased?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CourseProgress {
  courseId: string;
  uid: string;
  completedLessonIds: string[];
  practiceQuizBestScore: number;
  earnedXp: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudyCourse {
  id: string;
  uid: string;
  title: string;
  subject: string;
  folderId?: string | null;
  order?: number;
  bannerText?: string;
  bannerColor?: BannerColorKey;
  isReleased?: boolean;
  difficulty: DifficultyLevel;
  estimatedMinutes: number;
  sourceFileName: string;
  summary: CourseSummary;
  keyConcepts: KeyConcept[];
  studyGuide: StudyGuide;
  practiceQuiz: PracticeQuestion[];
  gamifiedCourse: GamifiedCourse;
  flashcardDrafts?: GeneratedFlashcardDraft[];
  completedLessonIds: string[];
  practiceQuizBestScore: number;
  earnedXp: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminCourseGenerationMeta {
  courseId: string;
  generatedByModel?: string;
  generatedThinkingLevel?: string;
  generatedAtMs?: number;
  lastRegeneratedByModel?: string;
  lastRegeneratedThinkingLevel?: string;
  lastRegeneratedAtMs?: number;
  lastRegeneratedLanguage?: string;
  lastRegeneratedFallbackFrom?: string;
  updatedAt?: unknown;
}

export interface Flashcard {
  id: string;
  uid: string;
  courseId: string;
  courseTitle: string;
  front: string;
  back: string;
  hint: string;
  conceptTag: string;
  easeFactor: number;
  interval: number;
  repetitions: number;
  nextReviewAt: number;
  lastReviewedAt: number;
  masteryLevel: MasteryLevel;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AccountRole = 'student' | 'teacher' | 'admin';

export interface AvatarConfig {
  bg: string;
  skin: string;
  hair: string;
  hairColor: string;
  eyes: string;
  glasses: string;
  hat: string;
  outfit: string;
  outfitColor: string;
}

export type LeagueId =
  | 'dunesea'
  | 'archgate'
  | 'bonewhite'
  | 'frosthorn'
  | 'coilhorn'
  | 'shatterpeak'
  | 'thornspire'
  | 'tuskrows'
  | 'rimefire'
  | 'everest'
  | 'k2'
  | 'k2_semifinals'
  | 'k2_finals';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  avatar?: AvatarConfig;
  email?: string;
  role?: AccountRole;
  studentClass?: string;
  studentCountry?: string;
  studentSchool?: string;
  studentBoard?: string;
  totalXp: number;
  level: number;
  streakDays: number;
  longestStreak: number;
  lastStudyDate: string;
  dailyXp: number;
  dailyGoalXp: number;
  studyHistoryDates: string[];
  lessonsCompletedCount: number;
  cardsReviewedCount: number;
  coins?: number;
  streakFreezeCount?: number;
  streakFrozenDate?: string;
  leagueId?: LeagueId;
  leagueWeekKey?: string;
  leagueXp?: number;
  finalsWins?: number;
  unlockedCosmetics?: string[];
  equippedMascotGear?: string[];
  avatarFrame?: string;
  climberTitle?: string;
  nameplateEffect?: string;
  victoryCelebration?: string;
  doubleRationsCharges?: number;
  doubleRationsActivatedAt?: unknown;
  compassClueCount?: number;
  weekendAmuletCount?: number;
  weekendAmuletWeekKey?: string;
  christmasCampsCompleted?: string[];
  christmasChaptersCompleted?: string[];
  christmasLearningSeconds?: number;
  newYearCampsCompleted?: string[];
  newYearXpEarned?: number;
  newYear2027Claimed?: boolean;
  newYear2027ClaimedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NewYearRewardClaim {
  id: string;
  uid: string;
  suitId: string;
  baseCoinsAwarded: number;
  freezeBonusCoinsAwarded: number;
  freezesBefore: number;
  freezesAfter: number;
  claimedAt?: unknown;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  photoURL?: string;
  avatar?: AvatarConfig;
  avatarFrame?: string;
  climberTitle?: string;
  nameplateEffect?: string;
  totalXp: number;
  level: number;
  streakDays: number;
  lessonsCompletedCount: number;
  leagueId?: LeagueId;
  leagueWeekKey?: string;
  leagueXp?: number;
  finalsWins?: number;
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface SummitAchievement {
  id: string;
  uid: string;
  personName: string;
  className: string;
  schoolName?: string;
  tries: number;
  topic: string;
  courseId: string;
  scorePercent: number;
  isPerfect: boolean;
  isPublic: boolean;
  createdAt?: unknown;
  createdAtMs?: number;
}

export type ChapterRequestStatus = 'pending' | 'fulfilled' | 'dismissed';

export interface ChapterRequest {
  id: string;
  uid: string;
  requesterName: string;
  chapterTitle: string;
  subject: string;
  notes: string;
  hasPdfAttachment: boolean;
  pdfFileName?: string;
  pdfSizeBytes?: number;
  pdfBase64?: string;
  status: ChapterRequestStatus;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtMs?: number;
}

export type AiContentSectionType =
  | 'summary_overview'
  | 'summary_section'
  | 'key_concept'
  | 'study_objective'
  | 'active_recall'
  | 'common_pitfall'
  | 'practice_question'
  | 'climb_slide'
  | 'climb_question'
  | 'flashcard'
  | 'quiz_arena_question'
  | 'mountain_question';

export type ContentReportReasonCategory =
  | 'incorrect_answer'
  | 'factual_error'
  | 'unclear_wording'
  | 'out_of_syllabus'
  | 'other';

export type ContentReportStatus = 'pending' | 'resolved' | 'dismissed';

export interface AiContentTarget {
  courseId: string;
  courseTitle: string;
  subject: string;
  sectionType: AiContentSectionType;
  itemLabel: string;
  contentSnapshot: string;
  lessonId?: string;
  itemId?: string;
  itemIndex?: number;
}

export interface ContentReport extends AiContentTarget {
  id: string;
  uid: string;
  reporterName: string;
  reasonCategory: ContentReportReasonCategory;
  details: string;
  status: ContentReportStatus;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtMs?: number;
}

export interface GeneratedFlashcardDraft {
  id: string;
  front: string;
  back: string;
  hint: string;
  conceptTag: string;
}

export interface GeneratedStudyPayload {
  title: string;
  subject: string;
  difficulty: DifficultyLevel;
  estimatedMinutes: number;
  summary: CourseSummary;
  keyConcepts: KeyConcept[];
  studyGuide: StudyGuide;
  practiceQuiz: PracticeQuestion[];
  flashcards: GeneratedFlashcardDraft[];
  gamifiedCourse: GamifiedCourse;
}

export type CustomQuizDifficulty = 'mixed' | 'easy' | 'medium' | 'hard';
export type CustomQuizSource = 'manual' | 'ai' | 'hybrid';

export interface CustomQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  timeLimitSec: number;
}

export interface CustomChapterQuiz {
  id: string;
  uid: string;
  courseId: string;
  courseTitle: string;
  title: string;
  description: string;
  source: CustomQuizSource;
  difficulty: CustomQuizDifficulty;
  questions: CustomQuizQuestion[];
  bestScorePercent: number;
  timesPlayed: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedChapterQuiz {
  id: string;
  uid: string;
  courseId: string;
  courseTitle: string;
  title: string;
  description: string;
  source: CustomQuizSource;
  difficulty: CustomQuizDifficulty;
  questions: CustomQuizQuestion[];
  isPublished: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LiveSessionStatus = 'lobby' | 'question' | 'reveal' | 'finished';

export interface LiveQuizSession {
  id: string;
  joinCode: string;
  hostUid: string;
  hostName: string;
  courseId: string;
  courseTitle: string;
  quizId: string;
  quizTitle: string;
  status: LiveSessionStatus;
  currentQuestionIndex: number;
  questionStartedAt?: unknown;
  questionStartedAtMs?: number;
  questions: CustomQuizQuestion[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveQuizParticipant {
  uid: string;
  sessionId: string;
  displayName: string;
  score: number;
  streak: number;
  correctCount: number;
  answeredCount: number;
  lastAnsweredQuestionIndex: number;
  lastSelectedOption: number;
  lastAnswerCorrect: boolean;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface TopicBreakdownStat {
  topic: string;
  correct: number;
  total: number;
}

export interface QuestionAnswerEvent {
  questionKey: string;
  topic: string;
  isCorrect: boolean;
}

export interface CourseDiagnostic {
  courseId: string;
  uid: string;
  subject: string;
  attempts: number;
  correctCount: number;
  totalQuestions: number;
  lastScorePercent: number;
  diagnosticBestPercent: number;
  diagnosticAttempts: number;
  weakTopics: string[];
  topicStats: TopicBreakdownStat[];
  lastAttemptAtMs: number;
  firstQuizScorePercent?: number;
  firstQuizAtMs?: number;
  seenQuestionTimestamps?: Record<string, number>;
  createdAt?: unknown;
  updatedAt?: unknown;
}


