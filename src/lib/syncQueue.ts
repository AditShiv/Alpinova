/**
 * Real-Time Local Write Queue & Immediate Sync
 *
 * Mutations are applied optimistically in memory + IndexedDB + localStorage for instant UI
 * and flushed immediately to Firestore in real time (while still queuing cleanly offline
 * to retry automatically on reconnect, app pause/close, or manual library reload).
 */

import {
  AccountRole,
  AvatarConfig,
  CourseProgress,
  CustomChapterQuiz,
  Flashcard,
  LeagueId,
  UserProfile,
} from '../types/study';
import { STARTER_TRAIL_COINS } from './focusCoins';
import { getCurrentLeagueWeekKey, hasJoinedLeagueWeek, normalizeLeagueId } from './leagues';
import { sanitizeEquippedMascotGear } from './mascotCosmetics';
import {
  sanitizeAvatarFrame,
  sanitizeClimberTitle,
  sanitizeNameplateEffect,
  sanitizeVictoryCelebration,
} from './userCosmetics';
import {
  sanitizeCompassClueCount,
  sanitizeDoubleRationsCharges,
  sanitizeWeekendAmuletCount,
  sanitizeWeekendAmuletWeekKey,
} from './studyPerks';
import { computeLevel, maxDateKey, mergeStreakDaysRespectingReset } from './streak';

import firebaseConfig from '../../firebase-applet-config.json';

export const SYNC_BATCH_INTERVAL_MS = 4000; // Coalesce rapid taps while flushing immediately on hide/close/online

const SAFE_SYNC_PROJECT_ID = String(firebaseConfig.projectId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
const PENDING_QUEUE_PREFIX = `summitpath_pending_sync_${SAFE_SYNC_PROJECT_ID}_v2_`;

export interface PendingProfilePatch {
  displayName: string;
  role: AccountRole;
  avatar?: AvatarConfig;
  totalXp: number;
  level: number;
  streakDays: number;
  longestStreak: number;
  lastStudyDate: string;
  dailyXp: number;
  dailyGoalXp?: number;
  studyHistoryDates: string[];
  lessonsCompletedCount: number;
  cardsReviewedCount: number;
  coins: number;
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
  compassClueCount?: number;
  weekendAmuletCount?: number;
  weekendAmuletWeekKey?: string;
  newYear2027Claimed?: boolean;
  christmasCampsCompleted?: string[];
  christmasChaptersCompleted?: string[];
  christmasLearningSeconds?: number;
  newYearCampsCompleted?: string[];
  newYearXpEarned?: number;
}

export interface PendingCourseProgressPatch {
  courseId: string;
  completedLessonIds: string[];
  practiceQuizBestScore: number;
  earnedXp: number;
}

export interface PendingFlashcardPatch {
  cardId: string;
  easeFactor: number;
  interval: number;
  repetitions: number;
  nextReviewAt: number;
  lastReviewedAt: number;
  masteryLevel: Flashcard['masteryLevel'];
}

export interface PendingCustomQuizPlayPatch {
  quizId: string;
  bestScorePercent: number;
  timesPlayed: number;
}

export interface PendingSyncQueue {
  uid: string;
  dirty: boolean;
  profileDirty: boolean;
  leaderboardDirty: boolean;
  profile?: PendingProfilePatch;
  courseProgress: Record<string, PendingCourseProgressPatch>;
  flashcards: Record<string, PendingFlashcardPatch>;
  customQuizzes: Record<string, PendingCustomQuizPlayPatch>;
  firstDirtyAt: number | null;
  updatedAt: number;
}

const memoryQueues = new Map<string, PendingSyncQueue>();
const activeTimers = new Map<string, number>();
const flushCallbacks = new Map<string, () => Promise<unknown>>();
const queueSubscribers = new Set<(uid: string, pendingOps: number) => void>();

function createEmptyQueue(uid: string): PendingSyncQueue {
  return {
    uid,
    dirty: false,
    profileDirty: false,
    leaderboardDirty: false,
    courseProgress: {},
    flashcards: {},
    customQuizzes: {},
    firstDirtyAt: null,
    updatedAt: 0,
  };
}

export function getPendingQueue(uid: string): PendingSyncQueue {
  if (!uid) return createEmptyQueue('');
  const mem = memoryQueues.get(uid);
  if (mem) return mem;

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(`${PENDING_QUEUE_PREFIX}${uid}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PendingSyncQueue>;
        if (parsed && typeof parsed === 'object') {
          const loaded: PendingSyncQueue = {
            uid,
            dirty: Boolean(parsed.dirty),
            profileDirty: Boolean(parsed.profileDirty),
            leaderboardDirty: Boolean(parsed.leaderboardDirty),
            profile: parsed.profile,
            courseProgress: parsed.courseProgress || {},
            flashcards: parsed.flashcards || {},
            customQuizzes: parsed.customQuizzes || {},
            firstDirtyAt: typeof parsed.firstDirtyAt === 'number' ? parsed.firstDirtyAt : null,
            updatedAt: Number(parsed.updatedAt) || 0,
          };
          memoryQueues.set(uid, loaded);
          return loaded;
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  const empty = createEmptyQueue(uid);
  memoryQueues.set(uid, empty);
  return empty;
}

export function countPendingOps(q: PendingSyncQueue): number {
  if (!q.dirty) return 0;
  return (
    (q.profileDirty ? 1 : 0) +
    (q.leaderboardDirty ? 1 : 0) +
    Object.keys(q.courseProgress).length +
    Object.keys(q.flashcards).length +
    Object.keys(q.customQuizzes).length
  );
}

function notifySubscribers(uid: string, q: PendingSyncQueue) {
  const count = countPendingOps(q);
  queueSubscribers.forEach((cb) => {
    try {
      cb(uid, count);
    } catch {
      // ignore listener errors
    }
  });
}

function saveQueue(uid: string, q: PendingSyncQueue) {
  memoryQueues.set(uid, q);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      if (!q.dirty) {
        window.localStorage.removeItem(`${PENDING_QUEUE_PREFIX}${uid}`);
      } else {
        window.localStorage.setItem(`${PENDING_QUEUE_PREFIX}${uid}`, JSON.stringify(q));
      }
    } catch {
      // ignore storage quota errors
    }
  }
  notifySubscribers(uid, q);

  if (q.dirty) {
    scheduleDebouncedFlush(uid);
  }
}

function scheduleDebouncedFlush(uid: string) {
  if (typeof window === 'undefined' || !uid) return;
  // Schedule once per dirty batch
  if (activeTimers.has(uid)) return;

  const timerId = window.setTimeout(() => {
    activeTimers.delete(uid);
    const fn = flushCallbacks.get(uid);
    if (fn) {
      void fn().catch(() => {});
    }
  }, SYNC_BATCH_INTERVAL_MS);

  activeTimers.set(uid, timerId);
}

function clearFlushTimer(uid: string) {
  const timerId = activeTimers.get(uid);
  if (timerId !== undefined && typeof window !== 'undefined') {
    window.clearTimeout(timerId);
    activeTimers.delete(uid);
  }
}

function buildProfilePatch(
  base: UserProfile,
  existingPatch?: PendingProfilePatch
): PendingProfilePatch {
  const totalXp = Math.max(
    0,
    Math.round(Number(base.totalXp) || 0),
    existingPatch?.totalXp || 0
  );
  const level = Math.max(
    1,
    Math.round(Number(base.level) || 1),
    existingPatch?.level || 1,
    computeLevel(totalXp)
  );
  const lessonsCompletedCount = Math.max(
    0,
    Math.round(Number(base.lessonsCompletedCount) || 0),
    existingPatch?.lessonsCompletedCount || 0
  );
  const cardsReviewedCount = Math.max(
    0,
    Math.round(Number(base.cardsReviewedCount) || 0),
    existingPatch?.cardsReviewedCount || 0
  );
  const longestStreak = Math.max(
    0,
    Math.round(Number(base.longestStreak) || 0),
    existingPatch?.longestStreak || 0
  );

  const mergedDates = Array.from(
    new Set([
      ...(Array.isArray(existingPatch?.studyHistoryDates) ? existingPatch.studyHistoryDates : []),
      ...(Array.isArray(base.studyHistoryDates) ? base.studyHistoryDates : []),
    ])
  )
    .filter((d) => typeof d === 'string' && d.length > 0)
    .sort()
    .slice(-90);

  const coinsVal =
    typeof base.coins === 'number' && Number.isFinite(base.coins)
      ? Math.max(0, Math.min(10000000, Math.round(base.coins)))
      : typeof existingPatch?.coins === 'number'
      ? existingPatch.coins
      : STARTER_TRAIL_COINS;

  const dailyGoalVal =
    typeof base.dailyGoalXp === 'number' && Number.isFinite(base.dailyGoalXp)
      ? Math.max(10, Math.min(5000, Math.round(base.dailyGoalXp)))
      : existingPatch?.dailyGoalXp;

  const avatarVal = base.avatar || existingPatch?.avatar;
  const leagueIdVal = normalizeLeagueId(base.leagueId || existingPatch?.leagueId);
  const leagueWeekVal = String(
    base.leagueWeekKey || existingPatch?.leagueWeekKey || getCurrentLeagueWeekKey()
  ).slice(0, 20);
  const sameWeekAsExisting =
    existingPatch?.leagueWeekKey && existingPatch.leagueWeekKey === leagueWeekVal;
  const leagueXpVal = Math.min(
    10000000,
    Math.max(
      0,
      Math.round(Number(base.leagueXp) || 0),
      sameWeekAsExisting ? Math.round(Number(existingPatch?.leagueXp) || 0) : 0
    )
  );
  const finalsWinsVal = Math.min(
    1000,
    Math.max(
      0,
      Math.round(Number(base.finalsWins) || 0),
      Math.round(Number(existingPatch?.finalsWins) || 0)
    )
  );

  const streakFreezeCountVal =
    typeof base.streakFreezeCount === 'number' && Number.isFinite(base.streakFreezeCount)
      ? Math.max(0, Math.min(2, Math.round(base.streakFreezeCount)))
      : typeof existingPatch?.streakFreezeCount === 'number'
      ? existingPatch.streakFreezeCount
      : 2;

  const streakFrozenDateVal = maxDateKey(
    base.streakFrozenDate,
    existingPatch?.streakFrozenDate
  );

  const mergedUnlockedCosmetics = Array.from(
    new Set([
      ...(Array.isArray(existingPatch?.unlockedCosmetics) ? existingPatch.unlockedCosmetics : []),
      ...(Array.isArray(base.unlockedCosmetics) ? base.unlockedCosmetics : []),
    ])
  )
    .filter((x): x is string => typeof x === 'string' && x.length > 0)
    .slice(0, 20);

  const hasExplicitEquipped =
    Array.isArray(base.equippedMascotGear) || Array.isArray(existingPatch?.equippedMascotGear);
  const rawEquipped = Array.isArray(base.equippedMascotGear)
    ? base.equippedMascotGear
    : existingPatch?.equippedMascotGear;
  const cleanEquippedGear = sanitizeEquippedMascotGear(rawEquipped, mergedUnlockedCosmetics);

  const hasAvatarFrame =
    base.avatarFrame !== undefined || existingPatch?.avatarFrame !== undefined;
  const resolvedAvatarFrame = sanitizeAvatarFrame(
    base.avatarFrame !== undefined ? base.avatarFrame : existingPatch?.avatarFrame,
    mergedUnlockedCosmetics
  );
  const hasClimberTitle =
    base.climberTitle !== undefined || existingPatch?.climberTitle !== undefined;
  const resolvedClimberTitle = sanitizeClimberTitle(
    base.climberTitle !== undefined ? base.climberTitle : existingPatch?.climberTitle,
    mergedUnlockedCosmetics
  );
  const hasNameplateEffect =
    base.nameplateEffect !== undefined || existingPatch?.nameplateEffect !== undefined;
  const resolvedNameplateEffect = sanitizeNameplateEffect(
    base.nameplateEffect !== undefined ? base.nameplateEffect : existingPatch?.nameplateEffect,
    mergedUnlockedCosmetics
  );
  const hasVictoryCelebration =
    base.victoryCelebration !== undefined || existingPatch?.victoryCelebration !== undefined;
  const resolvedVictoryCelebration = sanitizeVictoryCelebration(
    base.victoryCelebration !== undefined
      ? base.victoryCelebration
      : existingPatch?.victoryCelebration,
    mergedUnlockedCosmetics
  );

  const newYearClaimedVal =
    Boolean(base.newYear2027Claimed) || Boolean(existingPatch?.newYear2027Claimed);
  const doubleRationsVal =
    base.doubleRationsCharges !== undefined
      ? sanitizeDoubleRationsCharges(base.doubleRationsCharges)
      : existingPatch?.doubleRationsCharges;
  const compassClueVal =
    base.compassClueCount !== undefined
      ? sanitizeCompassClueCount(base.compassClueCount)
      : existingPatch?.compassClueCount;
  const weekendAmuletVal =
    base.weekendAmuletCount !== undefined
      ? sanitizeWeekendAmuletCount(base.weekendAmuletCount)
      : existingPatch?.weekendAmuletCount;
  const weekendWeekKeyVal = sanitizeWeekendAmuletWeekKey(
    base.weekendAmuletWeekKey !== undefined
      ? base.weekendAmuletWeekKey
      : existingPatch?.weekendAmuletWeekKey
  );

  const mergedChristmasCamps = Array.from(
    new Set([
      ...(Array.isArray(existingPatch?.christmasCampsCompleted)
        ? existingPatch.christmasCampsCompleted
        : []),
      ...(Array.isArray(base.christmasCampsCompleted) ? base.christmasCampsCompleted : []),
    ])
  )
    .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 160)
    .slice(0, 25);

  const mergedChristmasChapters = Array.from(
    new Set([
      ...(Array.isArray(existingPatch?.christmasChaptersCompleted)
        ? existingPatch.christmasChaptersCompleted
        : []),
      ...(Array.isArray(base.christmasChaptersCompleted) ? base.christmasChaptersCompleted : []),
    ])
  )
    .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 120)
    .slice(0, 20);

  const christmasLearningSecondsVal = Math.min(
    1000000,
    Math.max(
      0,
      Math.round(Number(base.christmasLearningSeconds) || 0),
      Math.round(Number(existingPatch?.christmasLearningSeconds) || 0)
    )
  );

  const mergedNewYearCamps = Array.from(
    new Set([
      ...(Array.isArray(existingPatch?.newYearCampsCompleted)
        ? existingPatch.newYearCampsCompleted
        : []),
      ...(Array.isArray(base.newYearCampsCompleted) ? base.newYearCampsCompleted : []),
    ])
  )
    .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 160)
    .slice(0, 30);

  const newYearXpEarnedVal = Math.min(
    1000000,
    Math.max(
      0,
      Math.round(Number(base.newYearXpEarned) || 0),
      Math.round(Number(existingPatch?.newYearXpEarned) || 0)
    )
  );

  return {
    displayName: (base.displayName || existingPatch?.displayName || 'Student').slice(0, 80),
    role: base.role === 'teacher' ? 'teacher' : existingPatch?.role || 'student',
    ...(avatarVal ? { avatar: avatarVal } : {}),
    totalXp,
    level,
    streakDays: Math.max(0, Math.min(10000, Math.round(Number(base.streakDays) || 0))),
    longestStreak: Math.min(10000, longestStreak),
    lastStudyDate: maxDateKey(base.lastStudyDate, existingPatch?.lastStudyDate, ...mergedDates).slice(0, 20),
    dailyXp: Math.max(0, Math.min(100000, Math.round(Number(base.dailyXp) || 0))),
    ...(dailyGoalVal !== undefined ? { dailyGoalXp: dailyGoalVal } : {}),
    studyHistoryDates: mergedDates,
    lessonsCompletedCount: Math.min(100000, lessonsCompletedCount),
    cardsReviewedCount: Math.min(1000000, cardsReviewedCount),
    coins: coinsVal,
    streakFreezeCount: streakFreezeCountVal,
    ...(streakFrozenDateVal ? { streakFrozenDate: streakFrozenDateVal } : {}),
    leagueId: leagueIdVal,
    leagueWeekKey: leagueWeekVal,
    leagueXp: leagueXpVal,
    finalsWins: finalsWinsVal,
    ...(mergedUnlockedCosmetics.length > 0 ? { unlockedCosmetics: mergedUnlockedCosmetics } : {}),
    ...(hasExplicitEquipped ? { equippedMascotGear: cleanEquippedGear } : {}),
    ...(hasAvatarFrame ? { avatarFrame: resolvedAvatarFrame } : {}),
    ...(hasClimberTitle ? { climberTitle: resolvedClimberTitle } : {}),
    ...(hasNameplateEffect ? { nameplateEffect: resolvedNameplateEffect } : {}),
    ...(hasVictoryCelebration ? { victoryCelebration: resolvedVictoryCelebration } : {}),
    ...(doubleRationsVal !== undefined ? { doubleRationsCharges: doubleRationsVal } : {}),
    ...(compassClueVal !== undefined ? { compassClueCount: compassClueVal } : {}),
    ...(weekendAmuletVal !== undefined ? { weekendAmuletCount: weekendAmuletVal } : {}),
    ...(weekendWeekKeyVal ? { weekendAmuletWeekKey: weekendWeekKeyVal } : {}),
    ...(newYearClaimedVal ? { newYear2027Claimed: true } : {}),
    ...(mergedChristmasCamps.length > 0 ? { christmasCampsCompleted: mergedChristmasCamps } : {}),
    ...(mergedChristmasChapters.length > 0
      ? { christmasChaptersCompleted: mergedChristmasChapters }
      : {}),
    ...(christmasLearningSecondsVal > 0
      ? { christmasLearningSeconds: christmasLearningSecondsVal }
      : {}),
    ...(mergedNewYearCamps.length > 0 ? { newYearCampsCompleted: mergedNewYearCamps } : {}),
    ...(newYearXpEarnedVal > 0 ? { newYearXpEarned: newYearXpEarnedVal } : {}),
  };
}

export function queueProfileUpdate(
  uid: string,
  updatedProfile: UserProfile,
  options: { leaderboardDirty?: boolean } = {}
): void {
  if (!uid) return;
  const q = getPendingQueue(uid);
  const now = Date.now();
  const next: PendingSyncQueue = {
    ...q,
    dirty: true,
    profileDirty: true,
    leaderboardDirty: q.leaderboardDirty || Boolean(options.leaderboardDirty),
    profile: buildProfilePatch(updatedProfile, q.profile),
    firstDirtyAt: q.firstDirtyAt || now,
    updatedAt: now,
  };
  saveQueue(uid, next);
}

export function queueCourseProgressUpdate(
  uid: string,
  progress: PendingCourseProgressPatch,
  updatedProfile: UserProfile
): void {
  if (!uid || !progress.courseId) return;
  const q = getPendingQueue(uid);
  const prevProg = q.courseProgress[progress.courseId];
  const mergedLessonIds = Array.from(
    new Set([
      ...(prevProg?.completedLessonIds || []),
      ...(progress.completedLessonIds || []),
    ])
  ).slice(0, 50);

  const now = Date.now();
  const next: PendingSyncQueue = {
    ...q,
    dirty: true,
    profileDirty: true,
    leaderboardDirty: true,
    profile: buildProfilePatch(updatedProfile, q.profile),
    courseProgress: {
      ...q.courseProgress,
      [progress.courseId]: {
        courseId: progress.courseId,
        completedLessonIds: mergedLessonIds,
        practiceQuizBestScore: Math.min(
          100,
          Math.max(prevProg?.practiceQuizBestScore || 0, progress.practiceQuizBestScore || 0)
        ),
        earnedXp: Math.min(
          100000,
          Math.max(prevProg?.earnedXp || 0, progress.earnedXp || 0)
        ),
      },
    },
    firstDirtyAt: q.firstDirtyAt || now,
    updatedAt: now,
  };
  saveQueue(uid, next);
}

export function queueFlashcardPatch(
  uid: string,
  patch: PendingFlashcardPatch,
  updatedProfile: UserProfile
): void {
  if (!uid || !patch.cardId) return;
  const q = getPendingQueue(uid);
  const now = Date.now();
  const next: PendingSyncQueue = {
    ...q,
    dirty: true,
    profileDirty: true,
    leaderboardDirty: q.leaderboardDirty || hasJoinedLeagueWeek(updatedProfile),
    profile: buildProfilePatch(updatedProfile, q.profile),
    flashcards: {
      ...q.flashcards,
      [patch.cardId]: {
        cardId: patch.cardId,
        easeFactor: Math.max(1.3, Math.min(5.0, Number(patch.easeFactor) || 2.5)),
        interval: Math.max(0, Math.min(36500, Number(patch.interval) || 0)),
        repetitions: Math.max(0, Math.min(10000, Math.round(Number(patch.repetitions) || 0))),
        nextReviewAt: Math.max(0, Math.round(Number(patch.nextReviewAt) || 0)),
        lastReviewedAt: Math.max(0, Math.round(Number(patch.lastReviewedAt) || 0)),
        masteryLevel: patch.masteryLevel,
      },
    },
    firstDirtyAt: q.firstDirtyAt || now,
    updatedAt: now,
  };
  saveQueue(uid, next);
}

export function queueCustomQuizPlayPatch(
  uid: string,
  quizId: string,
  bestScorePercent: number,
  timesPlayed: number
): void {
  if (!uid || !quizId) return;
  const q = getPendingQueue(uid);
  const prev = q.customQuizzes[quizId];
  const now = Date.now();
  const next: PendingSyncQueue = {
    ...q,
    dirty: true,
    customQuizzes: {
      ...q.customQuizzes,
      [quizId]: {
        quizId,
        bestScorePercent: Math.min(
          100,
          Math.max(prev?.bestScorePercent || 0, Math.round(bestScorePercent))
        ),
        timesPlayed: Math.min(
          100000,
          Math.max(prev?.timesPlayed || 0, Math.round(timesPlayed))
        ),
      },
    },
    firstDirtyAt: q.firstDirtyAt || now,
    updatedAt: now,
  };
  saveQueue(uid, next);
}

/**
 * Removes flushed items cleanly while preserving any newer mutations recorded while
 * the flush network call was in flight.
 */
export function markQueueItemsFlushed(uid: string, flushedSnapshot: PendingSyncQueue): void {
  const current = getPendingQueue(uid);
  if (!current.dirty) return;

  // If no new edits occurred after flushedSnapshot.updatedAt, clear everything
  if (current.updatedAt <= flushedSnapshot.updatedAt) {
    clearFlushTimer(uid);
    saveQueue(uid, createEmptyQueue(uid));
    return;
  }

  // Partial cleanup if edits arrived during flush
  const remainingCourseProgress = { ...current.courseProgress };
  for (const [cid, val] of Object.entries(flushedSnapshot.courseProgress)) {
    const curVal = remainingCourseProgress[cid];
    if (
      curVal &&
      curVal.earnedXp === val.earnedXp &&
      curVal.practiceQuizBestScore === val.practiceQuizBestScore &&
      curVal.completedLessonIds.length === val.completedLessonIds.length
    ) {
      delete remainingCourseProgress[cid];
    }
  }

  const remainingFlashcards = { ...current.flashcards };
  for (const [cardId, val] of Object.entries(flushedSnapshot.flashcards)) {
    const curVal = remainingFlashcards[cardId];
    if (curVal && curVal.lastReviewedAt === val.lastReviewedAt) {
      delete remainingFlashcards[cardId];
    }
  }

  const remainingQuizzes = { ...current.customQuizzes };
  for (const [quizId, val] of Object.entries(flushedSnapshot.customQuizzes)) {
    const curVal = remainingQuizzes[quizId];
    if (curVal && curVal.timesPlayed === val.timesPlayed) {
      delete remainingQuizzes[quizId];
    }
  }

  const profileUnchanged =
    current.profile?.totalXp === flushedSnapshot.profile?.totalXp &&
    current.profile?.streakDays === flushedSnapshot.profile?.streakDays &&
    current.profile?.coins === flushedSnapshot.profile?.coins &&
    current.profile?.streakFreezeCount === flushedSnapshot.profile?.streakFreezeCount &&
    current.profile?.dailyGoalXp === flushedSnapshot.profile?.dailyGoalXp &&
    current.profile?.cardsReviewedCount === flushedSnapshot.profile?.cardsReviewedCount &&
    current.profile?.lessonsCompletedCount === flushedSnapshot.profile?.lessonsCompletedCount &&
    (current.profile?.christmasLearningSeconds || 0) ===
      (flushedSnapshot.profile?.christmasLearningSeconds || 0) &&
    (current.profile?.christmasCampsCompleted?.length || 0) ===
      (flushedSnapshot.profile?.christmasCampsCompleted?.length || 0) &&
    (current.profile?.christmasChaptersCompleted?.length || 0) ===
      (flushedSnapshot.profile?.christmasChaptersCompleted?.length || 0) &&
    (current.profile?.newYearCampsCompleted?.length || 0) ===
      (flushedSnapshot.profile?.newYearCampsCompleted?.length || 0) &&
    (current.profile?.newYearXpEarned || 0) ===
      (flushedSnapshot.profile?.newYearXpEarned || 0) &&
    (current.profile?.unlockedCosmetics?.length || 0) ===
      (flushedSnapshot.profile?.unlockedCosmetics?.length || 0);

  const profileDirty = !profileUnchanged;
  const leaderboardDirty =
    current.leaderboardDirty &&
    !(
      current.profile?.totalXp === flushedSnapshot.profile?.totalXp &&
      current.profile?.lessonsCompletedCount === flushedSnapshot.profile?.lessonsCompletedCount &&
      current.profile?.streakDays === flushedSnapshot.profile?.streakDays
    );

  const stillDirty =
    profileDirty ||
    leaderboardDirty ||
    Object.keys(remainingCourseProgress).length > 0 ||
    Object.keys(remainingFlashcards).length > 0 ||
    Object.keys(remainingQuizzes).length > 0;

  if (!stillDirty) {
    clearFlushTimer(uid);
    saveQueue(uid, createEmptyQueue(uid));
  } else {
    saveQueue(uid, {
      ...current,
      dirty: true,
      profileDirty,
      leaderboardDirty,
      courseProgress: remainingCourseProgress,
      flashcards: remainingFlashcards,
      customQuizzes: remainingQuizzes,
    });
  }
}

export function clearPendingQueue(uid: string): void {
  clearFlushTimer(uid);
  saveQueue(uid, createEmptyQueue(uid));
}

export function applyPendingOverlayToProfile(
  uid: string,
  base: UserProfile | null
): UserProfile | null {
  if (!uid) return base;
  const q = getPendingQueue(uid);
  if (!q.dirty || !q.profile) return base;
  if (!base) {
    return {
      uid,
      displayName: q.profile.displayName,
      role: q.profile.role,
      ...(q.profile.avatar ? { avatar: q.profile.avatar } : {}),
      totalXp: q.profile.totalXp,
      level: q.profile.level,
      streakDays: q.profile.streakDays,
      longestStreak: q.profile.longestStreak,
      lastStudyDate: q.profile.lastStudyDate,
      dailyXp: q.profile.dailyXp,
      dailyGoalXp: q.profile.dailyGoalXp ?? 100,
      studyHistoryDates: q.profile.studyHistoryDates,
      lessonsCompletedCount: q.profile.lessonsCompletedCount,
      cardsReviewedCount: q.profile.cardsReviewedCount,
      coins: q.profile.coins,
      streakFreezeCount: q.profile.streakFreezeCount ?? 2,
      streakFrozenDate: q.profile.streakFrozenDate,
      ...(q.profile.unlockedCosmetics?.length
        ? { unlockedCosmetics: q.profile.unlockedCosmetics }
        : {}),
      ...(Array.isArray(q.profile.equippedMascotGear)
        ? { equippedMascotGear: q.profile.equippedMascotGear }
        : {}),
      ...(q.profile.avatarFrame !== undefined ? { avatarFrame: q.profile.avatarFrame } : {}),
      ...(q.profile.climberTitle !== undefined ? { climberTitle: q.profile.climberTitle } : {}),
      ...(q.profile.nameplateEffect !== undefined
        ? { nameplateEffect: q.profile.nameplateEffect }
        : {}),
      ...(q.profile.victoryCelebration !== undefined
        ? { victoryCelebration: q.profile.victoryCelebration }
        : {}),
      ...(q.profile.doubleRationsCharges !== undefined
        ? { doubleRationsCharges: q.profile.doubleRationsCharges }
        : {}),
      ...(q.profile.compassClueCount !== undefined
        ? { compassClueCount: q.profile.compassClueCount }
        : {}),
      ...(q.profile.weekendAmuletCount !== undefined
        ? { weekendAmuletCount: q.profile.weekendAmuletCount }
        : {}),
      ...(q.profile.weekendAmuletWeekKey
        ? { weekendAmuletWeekKey: q.profile.weekendAmuletWeekKey }
        : {}),
      ...(q.profile.newYear2027Claimed ? { newYear2027Claimed: true } : {}),
      ...(q.profile.christmasCampsCompleted?.length
        ? { christmasCampsCompleted: q.profile.christmasCampsCompleted }
        : {}),
      ...(q.profile.christmasChaptersCompleted?.length
        ? { christmasChaptersCompleted: q.profile.christmasChaptersCompleted }
        : {}),
      ...(q.profile.christmasLearningSeconds
        ? { christmasLearningSeconds: q.profile.christmasLearningSeconds }
        : {}),
      ...(q.profile.newYearCampsCompleted?.length
        ? { newYearCampsCompleted: q.profile.newYearCampsCompleted }
        : {}),
      ...(q.profile.newYearXpEarned
        ? { newYearXpEarned: q.profile.newYearXpEarned }
        : {}),
    };
  }
  const p = q.profile;
  const mergedXp = Math.max(base.totalXp || 0, p.totalXp || 0);
  const mergedLevel = Math.max(base.level || 1, p.level || 1, computeLevel(mergedXp));
  const mergedDates = Array.from(
    new Set([...(base.studyHistoryDates || []), ...(p.studyHistoryDates || [])])
  )
    .sort()
    .slice(-90);
  const mergedWeekKey = p.leagueWeekKey || base.leagueWeekKey;
  const mergedLeagueXp =
    p.leagueWeekKey && base.leagueWeekKey && p.leagueWeekKey !== base.leagueWeekKey
      ? p.leagueXp ?? 0
      : Math.max(base.leagueXp ?? 0, p.leagueXp ?? 0);
  const mergedCosmetics = Array.from(
    new Set([
      ...(Array.isArray(base.unlockedCosmetics) ? base.unlockedCosmetics : []),
      ...(Array.isArray(p.unlockedCosmetics) ? p.unlockedCosmetics : []),
    ])
  ).slice(0, 20);
  const mergedChristmasCamps = Array.from(
    new Set([
      ...(Array.isArray(base.christmasCampsCompleted) ? base.christmasCampsCompleted : []),
      ...(Array.isArray(p.christmasCampsCompleted) ? p.christmasCampsCompleted : []),
    ])
  ).slice(0, 25);
  const mergedChristmasChapters = Array.from(
    new Set([
      ...(Array.isArray(base.christmasChaptersCompleted) ? base.christmasChaptersCompleted : []),
      ...(Array.isArray(p.christmasChaptersCompleted) ? p.christmasChaptersCompleted : []),
    ])
  ).slice(0, 20);
  const mergedChristmasSeconds = Math.max(
    0,
    Math.round(Number(base.christmasLearningSeconds) || 0),
    Math.round(Number(p.christmasLearningSeconds) || 0)
  );
  const mergedNewYearCamps = Array.from(
    new Set([
      ...(Array.isArray(base.newYearCampsCompleted) ? base.newYearCampsCompleted : []),
      ...(Array.isArray(p.newYearCampsCompleted) ? p.newYearCampsCompleted : []),
    ])
  ).slice(0, 30);
  const mergedNewYearXp = Math.max(
    0,
    Math.round(Number(base.newYearXpEarned) || 0),
    Math.round(Number(p.newYearXpEarned) || 0)
  );
  const hasEquippedField =
    (q.profileDirty && Array.isArray(p.equippedMascotGear)) ||
    Array.isArray(base.equippedMascotGear);
  const rawEquippedOverlay =
    q.profileDirty && Array.isArray(p.equippedMascotGear)
      ? p.equippedMascotGear
      : base.equippedMascotGear;
  const resolvedEquippedGear = hasEquippedField
    ? sanitizeEquippedMascotGear(rawEquippedOverlay, mergedCosmetics)
    : undefined;
  const overlayAvatarFrame =
    q.profileDirty && p.avatarFrame !== undefined
      ? sanitizeAvatarFrame(p.avatarFrame, mergedCosmetics)
      : base.avatarFrame;
  const overlayClimberTitle =
    q.profileDirty && p.climberTitle !== undefined
      ? sanitizeClimberTitle(p.climberTitle, mergedCosmetics)
      : base.climberTitle;
  const overlayNameplateEffect =
    q.profileDirty && p.nameplateEffect !== undefined
      ? sanitizeNameplateEffect(p.nameplateEffect, mergedCosmetics)
      : base.nameplateEffect;
  const overlayVictoryCelebration =
    q.profileDirty && p.victoryCelebration !== undefined
      ? sanitizeVictoryCelebration(p.victoryCelebration, mergedCosmetics)
      : base.victoryCelebration;
  return {
    ...base,
    displayName: p.displayName || base.displayName,
    avatar: base.avatar || p.avatar,
    totalXp: mergedXp,
    level: mergedLevel,
    streakDays: mergeStreakDaysRespectingReset(base, p),
    longestStreak: Math.max(base.longestStreak || 0, p.longestStreak || 0),
    lastStudyDate: maxDateKey(base.lastStudyDate, p.lastStudyDate, ...mergedDates),
    dailyXp: (() => {
      const baseDate = base.lastStudyDate || '';
      const patchDate = p.lastStudyDate || '';
      if (patchDate === baseDate) {
        return Math.max(base.dailyXp || 0, p.dailyXp || 0);
      }
      return patchDate > baseDate ? p.dailyXp : base.dailyXp;
    })(),
    dailyGoalXp: p.dailyGoalXp ?? base.dailyGoalXp,
    studyHistoryDates: mergedDates,
    lessonsCompletedCount: Math.max(
      base.lessonsCompletedCount || 0,
      p.lessonsCompletedCount || 0
    ),
    cardsReviewedCount: Math.max(base.cardsReviewedCount || 0, p.cardsReviewedCount || 0),
    coins: q.profileDirty ? p.coins : base.coins,
    streakFreezeCount:
      typeof p.streakFreezeCount === 'number'
        ? p.streakFreezeCount
        : base.streakFreezeCount ?? 2,
    streakFrozenDate: maxDateKey(base.streakFrozenDate, p.streakFrozenDate) || undefined,
    leagueId: p.leagueId || base.leagueId,
    leagueWeekKey: mergedWeekKey,
    leagueXp: mergedLeagueXp,
    finalsWins: Math.max(base.finalsWins || 0, p.finalsWins || 0),
    ...(mergedCosmetics.length > 0 ? { unlockedCosmetics: mergedCosmetics } : {}),
    ...(resolvedEquippedGear !== undefined ? { equippedMascotGear: resolvedEquippedGear } : {}),
    ...(overlayAvatarFrame !== undefined ? { avatarFrame: overlayAvatarFrame } : {}),
    ...(overlayClimberTitle !== undefined ? { climberTitle: overlayClimberTitle } : {}),
    ...(overlayNameplateEffect !== undefined ? { nameplateEffect: overlayNameplateEffect } : {}),
    ...(overlayVictoryCelebration !== undefined
      ? { victoryCelebration: overlayVictoryCelebration }
      : {}),
    ...(base.doubleRationsCharges !== undefined
      ? { doubleRationsCharges: sanitizeDoubleRationsCharges(base.doubleRationsCharges) }
      : p.doubleRationsCharges !== undefined
      ? { doubleRationsCharges: p.doubleRationsCharges }
      : {}),
    ...(base.compassClueCount !== undefined
      ? { compassClueCount: sanitizeCompassClueCount(base.compassClueCount) }
      : p.compassClueCount !== undefined
      ? { compassClueCount: p.compassClueCount }
      : {}),
    ...(p.weekendAmuletCount !== undefined
      ? {
          weekendAmuletCount:
            typeof base.weekendAmuletCount === 'number'
              ? Math.min(
                  sanitizeWeekendAmuletCount(base.weekendAmuletCount),
                  sanitizeWeekendAmuletCount(p.weekendAmuletCount)
                )
              : p.weekendAmuletCount,
        }
      : {}),
    ...(p.weekendAmuletWeekKey || base.weekendAmuletWeekKey
      ? { weekendAmuletWeekKey: p.weekendAmuletWeekKey || base.weekendAmuletWeekKey }
      : {}),
    newYear2027Claimed: Boolean(base.newYear2027Claimed || p.newYear2027Claimed),
    ...(mergedChristmasCamps.length > 0 ? { christmasCampsCompleted: mergedChristmasCamps } : {}),
    ...(mergedChristmasChapters.length > 0
      ? { christmasChaptersCompleted: mergedChristmasChapters }
      : {}),
    ...(mergedChristmasSeconds > 0 ? { christmasLearningSeconds: mergedChristmasSeconds } : {}),
    ...(mergedNewYearCamps.length > 0 ? { newYearCampsCompleted: mergedNewYearCamps } : {}),
    ...(mergedNewYearXp > 0 ? { newYearXpEarned: mergedNewYearXp } : {}),
  };
}

export function applyPendingOverlayToProgressMap(
  uid: string,
  baseMap: Record<string, CourseProgress>
): Record<string, CourseProgress> {
  const q = getPendingQueue(uid);
  const entries = Object.values(q.courseProgress);
  if (!q.dirty || entries.length === 0) return baseMap;

  const next = { ...baseMap };
  for (const patch of entries) {
    const prev = next[patch.courseId];
    const mergedIds = Array.from(
      new Set([...(prev?.completedLessonIds || []), ...patch.completedLessonIds])
    ).slice(0, 50);
    next[patch.courseId] = {
      courseId: patch.courseId,
      uid,
      completedLessonIds: mergedIds,
      practiceQuizBestScore: Math.max(
        prev?.practiceQuizBestScore || 0,
        patch.practiceQuizBestScore
      ),
      earnedXp: Math.max(prev?.earnedXp || 0, patch.earnedXp),
    };
  }
  return next;
}

export function applyPendingOverlayToFlashcards(
  uid: string,
  baseCards: Flashcard[]
): Flashcard[] {
  const q = getPendingQueue(uid);
  if (!q.dirty || Object.keys(q.flashcards).length === 0) return baseCards;

  return baseCards
    .map((card) => {
      const patch = q.flashcards[card.id];
      if (!patch) return card;
      return {
        ...card,
        easeFactor: patch.easeFactor,
        interval: patch.interval,
        repetitions: patch.repetitions,
        nextReviewAt: patch.nextReviewAt,
        lastReviewedAt: patch.lastReviewedAt,
        masteryLevel: patch.masteryLevel,
      };
    })
    .sort((a, b) => a.nextReviewAt - b.nextReviewAt);
}

export function applyPendingOverlayToCustomQuizzes(
  uid: string,
  baseQuizzes: CustomChapterQuiz[]
): CustomChapterQuiz[] {
  const q = getPendingQueue(uid);
  if (!q.dirty || Object.keys(q.customQuizzes).length === 0) return baseQuizzes;

  return baseQuizzes.map((quiz) => {
    const patch = q.customQuizzes[quiz.id];
    if (!patch) return quiz;
    return {
      ...quiz,
      bestScorePercent: Math.max(quiz.bestScorePercent || 0, patch.bestScorePercent),
      timesPlayed: Math.max(quiz.timesPlayed || 0, patch.timesPlayed),
    };
  });
}

export function subscribePendingQueueCount(
  cb: (uid: string, pendingOps: number) => void
): () => void {
  queueSubscribers.add(cb);
  return () => {
    queueSubscribers.delete(cb);
  };
}

/**
 * Registers automatic flush on:
 * - 5-minute periodic timer while dirty
 * - App pause / background (`visibilitychange === 'hidden'`)
 * - Page hide / unload (`pagehide`, `beforeunload`)
 * - Device regaining connectivity (`online`)
 */
export function registerSyncLifecycleFlush(
  uid: string,
  flushFn: () => Promise<unknown>
): () => void {
  flushCallbacks.set(uid, flushFn);

  const initialQ = getPendingQueue(uid);
  if (initialQ.dirty) {
    scheduleDebouncedFlush(uid);
  }

  const triggerFlush = () => {
    const q = getPendingQueue(uid);
    if (!q.dirty) return;
    void flushFn().catch(() => {});
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'hidden') {
      triggerFlush();
    }
  };
  const handlePageHide = () => {
    triggerFlush();
  };
  const handleBeforeUnload = () => {
    triggerFlush();
  };
  const handleOnline = () => {
    triggerFlush();
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('online', handleOnline);
  }

  return () => {
    clearFlushTimer(uid);
    flushCallbacks.delete(uid);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('online', handleOnline);
    }
  };
}
