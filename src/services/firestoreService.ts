import { deleteUser, reauthenticateWithPopup, User } from 'firebase/auth';
import {
  collection,
  deleteDoc as _deleteDoc,
  doc,
  getCountFromServer,
  getDoc as _getDoc,
  getDocFromCache,
  getDocs as _getDocs,
  getDocsFromCache,
  limit,
  onSnapshot as _onSnapshot,
  query,
  runTransaction as _runTransaction,
  serverTimestamp,
  setDoc as _setDoc,
  Timestamp,
  updateDoc as _updateDoc,
  where,
  writeBatch as _writeBatch,
} from 'firebase/firestore';
import { isAdminEmail, isAdminUser } from '../lib/admin';
import { sanitizeAvatarConfig } from '../lib/avatars';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  clearUserSnapshots,
  extractAnyTimestampMs,
  getMaxUpdatedAtMs,
  loadSnapshot,
  normalizeForSnapshot,
  saveSnapshot,
  SNAPSHOT_KEYS,
} from '../lib/localSnapshotStore';
import {
  getFirebaseSubscriptionConfig,
  isFirestoreQuotaMessage,
  recordFirestoreQuotaError,
  trackFirestoreOp,
} from '../lib/quotaTracker';
import {
  BannerColorKey,
  normalizeBannerColor,
  sanitizeBannerText,
} from '../lib/cornerBanners';
import { normalizeFolderRole } from '../lib/folderRoles';
import {
  isQuestionEligibleForScoring,
  QUESTION_COOLDOWN_MS,
} from '../lib/strengthsEngine';
import { STARTER_TRAIL_COINS } from '../lib/focusCoins';
import {
  evaluateLeagueRollover,
  getCurrentLeagueWeekKey,
  getEntryLeagueScore,
  hasJoinedLeagueWeek,
  LeagueRolloverOutcome,
  normalizeLeagueId,
} from '../lib/leagues';
import {
  getOwlCosmeticById,
  MascotCosmeticItem,
  OwlCosmeticId,
  sanitizeEquippedMascotGear,
} from '../lib/mascotCosmetics';
import {
  emitNewYearSuitUnlockedNotification,
  getNewYearSuitQuestProgress,
  isNewYear2027Unlocked,
  isNewYearSeasonActive,
  NEW_YEAR_2027_BASE_COINS,
  NEW_YEAR_2027_CLAIM_DOC_ID,
  NEW_YEAR_2027_FREEZE_BONUS_COINS,
  NEW_YEAR_2027_SUIT_ID,
} from '../lib/newYear2027';
import {
  ChristmasCosmeticId,
  ChristmasShopItem,
  emitChristmasRewardNotifications,
  getChristmasShopItemById,
  getChristmasTaskProgress,
  getNewlyCompletedChristmasRewards,
  isChristmasCosmeticId,
  isChristmasSeasonActive,
} from '../lib/christmas2026';
import { resolveAvatarConfig } from '../lib/avatars';
import {
  AnyUserCosmeticStyle,
  getDefaultStyleForPack,
  getUserCosmeticPackById,
  sanitizeAvatarFrame,
  sanitizeClimberTitle,
  sanitizeNameplateEffect,
  sanitizeVictoryCelebration,
  syncActiveUserCosmeticsFromProfile,
  UserCosmeticPackId,
  UserCosmeticPackItem,
} from '../lib/userCosmetics';
import {
  DOUBLE_RATIONS_DURATION_MS,
  getStudyPerkById,
  isDoubleRationsActive,
  PERK_COMPASS_CLUE_ID,
  PERK_DOUBLE_RATIONS_ID,
  PERK_WEEKEND_AMULET_ID,
  sanitizeCompassClueCount,
  sanitizeDoubleRationsCharges,
  sanitizeWeekendAmuletCount,
  sanitizeWeekendAmuletWeekKey,
  setLocalDoubleRationsUntil,
  StudyPerkCatalogItem,
  StudyPerkId,
} from '../lib/studyPerks';
import { calculateSm2, ReviewRating } from '../lib/sm2';
import {
  checkAndApplyStreakFreeze,
  computeLevel,
  computeUpdatedProgress,
  getLocalDateKey,
  isValidDateKey,
  maxDateKey,
  mergeStreakDaysRespectingReset,
  StreakFreezeResult,
} from '../lib/streak';
import {
  applyPendingOverlayToProfile,
  applyPendingOverlayToProgressMap,
  clearPendingQueue,
  getPendingQueue,
  markQueueItemsFlushed,
  PendingSyncQueue,
  queueCourseProgressUpdate,
  queueCustomQuizPlayPatch,
  queueFlashcardPatch,
  queueProfileUpdate,
} from '../lib/syncQueue';

function estimateDocPayloadBytes(data: unknown): number {
  if (!data || typeof data !== 'object') return 256;
  try {
    // +128 bytes overhead for Firestore document path & metadata
    return JSON.stringify(data).length + 128;
  } catch {
    return 1024;
  }
}

function estimateSnapReadUnits(snap: any): number {
  const isEnterprise = getFirebaseSubscriptionConfig().edition === 'enterprise';
  if (!snap) return 1;
  if (typeof snap.size === 'number') {
    if (snap.size === 0 || !Array.isArray(snap.docs)) return 1;
    if (!isEnterprise) return Math.max(1, snap.size);
    let totalUnits = 0;
    for (const d of snap.docs) {
      const bytes = estimateDocPayloadBytes(typeof d?.data === 'function' ? d.data() : undefined);
      totalUnits += Math.max(1, Math.ceil(bytes / 4096));
    }
    return Math.max(1, totalUnits);
  }
  if (typeof snap.exists === 'function' && !snap.exists()) return 1;
  if (!isEnterprise) return 1;
  const bytes = estimateDocPayloadBytes(typeof snap.data === 'function' ? snap.data() : undefined);
  return Math.max(1, Math.ceil(bytes / 4096));
}

function estimateWriteUnits(payload: unknown): number {
  if (getFirebaseSubscriptionConfig().edition !== 'enterprise') return 1;
  const bytes = estimateDocPayloadBytes(payload);
  return Math.max(1, Math.ceil(bytes / 1024));
}

const getDoc = (async (ref: any) => {
  const snap = await _getDoc(ref);
  const units = estimateSnapReadUnits(snap);
  if (snap?.metadata?.fromCache) {
    trackFirestoreOp('cacheHits', units);
  } else {
    trackFirestoreOp('reads', units);
  }
  return snap;
}) as typeof _getDoc;

const getDocs = (async (q: any) => {
  const snap = await _getDocs(q);
  const units = estimateSnapReadUnits(snap);
  if (snap?.metadata?.fromCache) {
    trackFirestoreOp('cacheHits', units);
  } else {
    trackFirestoreOp('reads', units);
  }
  return snap;
}) as typeof _getDocs;

const setDoc = (async (...args: any[]) => {
  await (_setDoc as any)(...args);
  trackFirestoreOp('writes', estimateWriteUnits(args[1]));
}) as typeof _setDoc;

const updateDoc = (async (...args: any[]) => {
  await (_updateDoc as any)(...args);
  trackFirestoreOp('writes', estimateWriteUnits(args[1]));
}) as typeof _updateDoc;

const deleteDoc = (async (ref: any) => {
  await _deleteDoc(ref);
  trackFirestoreOp('deletes', 1);
}) as typeof _deleteDoc;

const runTransaction = (async (database: any, updateFn: any, options?: any) => {
  const res = await _runTransaction(database, updateFn, options);
  trackFirestoreOp('reads', 1);
  trackFirestoreOp('writes', 1);
  return res;
}) as typeof _runTransaction;

const writeBatch = ((database: any) => {
  const batch = _writeBatch(database);
  let writeUnits = 0;
  let deleteCount = 0;
  const origSet = batch.set.bind(batch);
  const origUpdate = batch.update.bind(batch);
  const origDelete = batch.delete.bind(batch);
  const origCommit = batch.commit.bind(batch);
  batch.set = ((...args: any[]) => {
    writeUnits += estimateWriteUnits(args[1]);
    return origSet(...(args as [any, any]));
  }) as any;
  batch.update = ((...args: any[]) => {
    writeUnits += estimateWriteUnits(args[1]);
    return origUpdate(...(args as [any, any]));
  }) as any;
  batch.delete = ((...args: any[]) => {
    deleteCount += 1;
    return origDelete(...(args as [any]));
  }) as any;
  batch.commit = async () => {
    await origCommit();
    if (writeUnits > 0) trackFirestoreOp('writes', writeUnits);
    if (deleteCount > 0) trackFirestoreOp('deletes', deleteCount);
  };
  return batch;
}) as typeof _writeBatch;

const onSnapshot = ((target: any, arg2: any, arg3?: any, arg4?: any) => {
  const hasOptions = typeof arg2 === 'object' && arg2 !== null && typeof arg3 === 'function';
  const nextCb = hasOptions ? arg3 : arg2;
  const errCb = hasOptions ? arg4 : arg3;
  let hasDeliveredFromServer = false;
  const wrappedNext = (snap: any) => {
    const unitCount = estimateSnapReadUnits(snap);
    if (snap?.metadata?.fromCache) {
      trackFirestoreOp('cacheHits', unitCount);
    } else if (!hasDeliveredFromServer) {
      hasDeliveredFromServer = true;
      trackFirestoreOp('reads', unitCount);
    } else {
      trackFirestoreOp('listenerEvents', unitCount);
    }
    if (typeof nextCb === 'function') {
      nextCb(snap);
    }
  };
  const wrappedErr =
    typeof errCb === 'function'
      ? (err: any) => {
          try {
            errCb(err);
          } catch (e) {
            console.warn('[Firestore listener caught error cleanly]', e);
          }
        }
      : undefined;
  if (hasOptions) {
    return (_onSnapshot as any)(target, arg2, wrappedNext, wrappedErr);
  }
  return (_onSnapshot as any)(target, wrappedNext, wrappedErr);
}) as typeof _onSnapshot;

function isDeviceOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

function isOfflineError(error: unknown): boolean {
  if (!error) return false;
  const code = typeof (error as any)?.code === 'string' ? String((error as any).code).toLowerCase() : '';
  if (code === 'unavailable') return true;
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('offline') ||
    msg.includes('network error') ||
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('unavailable')
  );
}

/**
 * Reads a document snapshot safely whether online or offline.
 * When offline (or when server read fails due to offline connectivity),
 * falls back to Firestore's IndexedDB local cache (`getDocFromCache`).
 */
async function getDocOfflineSafe(ref: any) {
  if (!isDeviceOnline()) {
    try {
      const cached = await getDocFromCache(ref);
      trackFirestoreOp('cacheHits', 1);
      return cached;
    } catch {
      return null;
    }
  }
  try {
    return await getDoc(ref);
  } catch (error) {
    if (isOfflineError(error)) {
      try {
        const cached = await getDocFromCache(ref);
        trackFirestoreOp('cacheHits', 1);
        return cached;
      } catch {
        return null;
      }
    }
    throw error;
  }
}

/**
 * Reads a query snapshot safely whether online or offline.
 * When offline (or when server read fails due to connectivity),
 * falls back to Firestore's IndexedDB local cache (`getDocsFromCache`).
 */
async function getDocsOfflineSafe(q: any) {
  if (!isDeviceOnline()) {
    const cached = await getDocsFromCache(q);
    trackFirestoreOp('cacheHits', Math.max(1, cached.size));
    return cached;
  }
  try {
    return await getDocs(q);
  } catch (error) {
    if (isOfflineError(error)) {
      const cached = await getDocsFromCache(q);
      trackFirestoreOp('cacheHits', Math.max(1, cached.size));
      return cached;
    }
    throw error;
  }
}

/**
 * Awaits a Firestore write without hanging the UI when offline.
 * With `persistentLocalCache`, Firestore persists local writes into IndexedDB
 * synchronously/immediately and syncs them automatically once back online,
 * while the Promise itself only resolves after server acknowledgement.
 */
async function awaitOfflineQueueableWrite(
  writePromise: Promise<void>,
  pathForErrorLog: string
): Promise<void> {
  let settled = false;
  const guarded = writePromise.then(
    () => {
      settled = true;
    },
    (err) => {
      settled = true;
      throw err;
    }
  );

  const waitMs = isDeviceOnline() ? 2500 : 100;

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (!settled) {
        guarded.catch((bgErr) => {
          const msg = bgErr instanceof Error ? bgErr.message : String(bgErr);
          if (isFirestoreQuotaMessage(msg)) {
            recordFirestoreQuotaError(msg);
          }
          console.error(`Background Firestore sync error (${pathForErrorLog}):`, bgErr);
        });
        resolve();
      }
    }, waitMs);

    guarded.then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}
import {
  AccountRole,
  AdminCourseGenerationMeta,
  AiContentSectionType,
  AvatarConfig,
  ChapterRequest,
  ChapterRequestStatus,
  ContentReport,
  ContentReportReasonCategory,
  ContentReportStatus,
  CourseProgress,
  CourseSummary,
  CustomChapterQuiz,
  CustomQuizDifficulty,
  CustomQuizQuestion,
  CustomQuizSource,
  DifficultyLevel,
  Flashcard,
  GamifiedCourse,
  GeneratedFlashcardDraft,
  GeneratedStudyPayload,
  KeyConcept,
  LeaderboardEntry,
  CourseDiagnostic,
  LiveQuizParticipant,
  LiveQuizSession,
  LiveSessionStatus,
  NewYearRewardClaim,
  PracticeQuestion,
  QuestionAnswerEvent,
  SharedChapterQuiz,
  StudyCourse,
  StudyFolder,
  StudyFolderRole,
  StudyGuide,
  SummitAchievement,
  TopicBreakdownStat,
  UserProfile,
} from '../types/study';

export type StoreEventDetail =
  | { type: 'profile'; uid: string; profile: UserProfile }
  | { type: 'progress'; uid: string; courseId: string; progress: CourseProgress }
  | { type: 'flashcard'; uid: string; card: Flashcard }
  | { type: 'customQuizzes'; uid: string; items: CustomChapterQuiz[] }
  | { type: 'sharedQuizzes'; items: SharedChapterQuiz[] }
  | { type: 'summitAchievements'; items: SummitAchievement[] }
  | { type: 'chapterRequests'; uid?: string; items: ChapterRequest[] }
  | { type: 'contentReports'; uid?: string; items: ContentReport[] }
  | { type: 'courseDeleted'; courseId: string }
  | { type: 'folderDeleted'; folderId?: string; folderName: string }
  | { type: 'folderSaved'; folder: StudyFolder }
  | { type: 'courseSaved'; course: StudyCourse };

export const STORE_EVENT_NAME = 'summitpath-store-event';

function emitStoreEvent(detail: StoreEventDetail) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent<StoreEventDetail>(STORE_EVENT_NAME, { detail }));
  } catch {
    // ignore dispatch errors
  }
}

export class RoleMismatchError extends Error {
  existingRole: AccountRole;
  requestedRole: AccountRole;
  constructor(existingRole: AccountRole, requestedRole: AccountRole) {
    const existingLabel = existingRole === 'teacher' ? 'Teacher' : 'Student';
    const requestedLabel = requestedRole === 'teacher' ? 'Teacher' : 'Student';
    super(
      `This Google email is already linked to a ${existingLabel} account and cannot sign in as a ${requestedLabel}.`
    );
    this.name = 'RoleMismatchError';
    this.existingRole = existingRole;
    this.requestedRole = requestedRole;
  }
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function isAdminIdentity(uid?: string | null, email?: string | null): boolean {
  if (isAdminEmail(email)) return true;
  const current = auth.currentUser;
  return Boolean(current && (!uid || current.uid === uid) && isAdminUser(current));
}

function makeFolderIdFromName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return slug ? `folder_${slug}` : makeSafeId('folder');
}

const PROFILE_SNAPSHOT_STORAGE_PREFIX = 'summitpath_profile_snapshot_';

export interface LocalProfileSnapshot {
  totalXp: number;
  level: number;
  coins: number;
  streakDays: number;
  longestStreak: number;
  lastStudyDate?: string;
  studyHistoryDates?: string[];
  lessonsCompletedCount: number;
  cardsReviewedCount: number;
  streakFreezeCount?: number;
  streakFrozenDate?: string;
  unlockedCosmetics?: string[];
  equippedMascotGear?: string[];
  avatarFrame?: string;
  climberTitle?: string;
  nameplateEffect?: string;
  victoryCelebration?: string;
  doubleRationsCharges?: number;
  doubleRationsActivatedAtMs?: number;
  compassClueCount?: number;
  weekendAmuletCount?: number;
  weekendAmuletWeekKey?: string;
  newYear2027Claimed?: boolean;
  christmasCampsCompleted?: string[];
  christmasChaptersCompleted?: string[];
  christmasLearningSeconds?: number;
  newYearCampsCompleted?: string[];
  newYearXpEarned?: number;
  displayName?: string;
  savedAt: number;
}

export function saveProfileSnapshotLocally(uid: string, profile: UserProfile): void {
  if (typeof window === 'undefined' || !uid) return;
  const xp = Math.max(0, Math.round(Number(profile.totalXp) || 0));
  const lessons = Math.max(0, Math.round(Number(profile.lessonsCompletedCount) || 0));
  const cards = Math.max(0, Math.round(Number(profile.cardsReviewedCount) || 0));
  const coins =
    typeof profile.coins === 'number' && Number.isFinite(profile.coins)
      ? Math.max(0, Math.round(profile.coins))
      : STARTER_TRAIL_COINS;

  const hasPerks =
    sanitizeDoubleRationsCharges(profile.doubleRationsCharges) > 0 ||
    sanitizeCompassClueCount(profile.compassClueCount) > 0 ||
    sanitizeWeekendAmuletCount(profile.weekendAmuletCount) > 0 ||
    Boolean(sanitizeWeekendAmuletWeekKey(profile.weekendAmuletWeekKey)) ||
    extractAnyTimestampMs(profile.doubleRationsActivatedAt) > 0;

  const hasChristmasProgress =
    (Array.isArray(profile.christmasCampsCompleted) && profile.christmasCampsCompleted.length > 0) ||
    (Array.isArray(profile.christmasChaptersCompleted) &&
      profile.christmasChaptersCompleted.length > 0) ||
    Math.round(Number(profile.christmasLearningSeconds) || 0) > 0;

  if (
    xp === 0 &&
    lessons === 0 &&
    cards === 0 &&
    !(profile.streakDays > 0) &&
    !isValidDateKey(profile.lastStudyDate) &&
    coins === STARTER_TRAIL_COINS &&
    !profile.newYear2027Claimed &&
    !(profile.unlockedCosmetics && profile.unlockedCosmetics.length > 0) &&
    !(profile.equippedMascotGear && profile.equippedMascotGear.length > 0) &&
    !profile.avatarFrame &&
    !profile.climberTitle &&
    !profile.nameplateEffect &&
    !profile.victoryCelebration &&
    !hasPerks &&
    !hasChristmasProgress
  ) {
    return;
  }

  try {
    const existing = loadProfileSnapshotLocally(uid);
    const mergedXp = existing ? Math.max(existing.totalXp, xp) : xp;
    const mergedLevel = Math.max(
      existing?.level || 1,
      Math.max(1, Math.round(Number(profile.level) || 1)),
      computeLevel(mergedXp)
    );
    const freezeCount =
      typeof profile.streakFreezeCount === 'number' && Number.isFinite(profile.streakFreezeCount)
        ? Math.max(0, Math.min(2, Math.round(profile.streakFreezeCount)))
        : typeof existing?.streakFreezeCount === 'number'
        ? existing.streakFreezeCount
        : 2;
    const mergedCosmetics = Array.from(
      new Set([
        ...(existing?.unlockedCosmetics || []),
        ...(Array.isArray(profile.unlockedCosmetics) ? profile.unlockedCosmetics : []),
      ])
    ).slice(0, 20);
    const hasEquippedInput =
      Array.isArray(profile.equippedMascotGear) || Array.isArray(existing?.equippedMascotGear);
    const sanitizedGear = sanitizeEquippedMascotGear(
      Array.isArray(profile.equippedMascotGear)
        ? profile.equippedMascotGear
        : existing?.equippedMascotGear,
      mergedCosmetics
    );
    const snapAvatarFrame =
      profile.avatarFrame !== undefined
        ? sanitizeAvatarFrame(profile.avatarFrame, mergedCosmetics)
        : existing?.avatarFrame !== undefined
        ? sanitizeAvatarFrame(existing.avatarFrame, mergedCosmetics)
        : undefined;
    const snapClimberTitle =
      profile.climberTitle !== undefined
        ? sanitizeClimberTitle(profile.climberTitle, mergedCosmetics)
        : existing?.climberTitle !== undefined
        ? sanitizeClimberTitle(existing.climberTitle, mergedCosmetics)
        : undefined;
    const snapNameplateEffect =
      profile.nameplateEffect !== undefined
        ? sanitizeNameplateEffect(profile.nameplateEffect, mergedCosmetics)
        : existing?.nameplateEffect !== undefined
        ? sanitizeNameplateEffect(existing.nameplateEffect, mergedCosmetics)
        : undefined;
    const snapVictoryCelebration =
      profile.victoryCelebration !== undefined
        ? sanitizeVictoryCelebration(profile.victoryCelebration, mergedCosmetics)
        : existing?.victoryCelebration !== undefined
        ? sanitizeVictoryCelebration(existing.victoryCelebration, mergedCosmetics)
        : undefined;

    const claimed2027 = Boolean(profile.newYear2027Claimed || existing?.newYear2027Claimed);
    const snapDoubleRations =
      profile.doubleRationsCharges !== undefined
        ? sanitizeDoubleRationsCharges(profile.doubleRationsCharges)
        : existing?.doubleRationsCharges;
    const activatedMs = extractAnyTimestampMs(profile.doubleRationsActivatedAt);
    const snapActivatedMs =
      activatedMs > 0 ? activatedMs : existing?.doubleRationsActivatedAtMs;
    const snapCompassClue =
      profile.compassClueCount !== undefined
        ? sanitizeCompassClueCount(profile.compassClueCount)
        : existing?.compassClueCount;
    const snapWeekendAmulet =
      profile.weekendAmuletCount !== undefined
        ? sanitizeWeekendAmuletCount(profile.weekendAmuletCount)
        : existing?.weekendAmuletCount;
    const snapWeekendKey =
      sanitizeWeekendAmuletWeekKey(profile.weekendAmuletWeekKey) ||
      sanitizeWeekendAmuletWeekKey(existing?.weekendAmuletWeekKey);

    const mergedHistoryDates = Array.from(
      new Set([
        ...(Array.isArray(existing?.studyHistoryDates) ? existing.studyHistoryDates : []),
        ...(Array.isArray(profile.studyHistoryDates) ? profile.studyHistoryDates : []),
      ])
    )
      .filter((d): d is string => isValidDateKey(d))
      .sort()
      .slice(-90);
    const mergedLastStudyDate = maxDateKey(
      profile.lastStudyDate,
      existing?.lastStudyDate,
      ...mergedHistoryDates
    );
    const mergedFrozenDate = maxDateKey(profile.streakFrozenDate, existing?.streakFrozenDate);

    const mergedChristmasCamps = Array.from(
      new Set([
        ...(existing?.christmasCampsCompleted || []),
        ...(Array.isArray(profile.christmasCampsCompleted) ? profile.christmasCampsCompleted : []),
      ])
    )
      .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 160)
      .slice(0, 25);
    const mergedChristmasChapters = Array.from(
      new Set([
        ...(existing?.christmasChaptersCompleted || []),
        ...(Array.isArray(profile.christmasChaptersCompleted)
          ? profile.christmasChaptersCompleted
          : []),
      ])
    )
      .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 120)
      .slice(0, 20);
    const mergedChristmasSeconds = Math.min(
      1000000,
      Math.max(
        0,
        Math.round(Number(existing?.christmasLearningSeconds) || 0),
        Math.round(Number(profile.christmasLearningSeconds) || 0)
      )
    );
    const mergedNewYearCamps = Array.from(
      new Set([
        ...(existing?.newYearCampsCompleted || []),
        ...(Array.isArray(profile.newYearCampsCompleted) ? profile.newYearCampsCompleted : []),
      ])
    )
      .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 160)
      .slice(0, 30);
    const mergedNewYearXp = Math.min(
      1000000,
      Math.max(
        0,
        Math.round(Number(existing?.newYearXpEarned) || 0),
        Math.round(Number(profile.newYearXpEarned) || 0)
      )
    );

    const snapshot: LocalProfileSnapshot = {
      totalXp: mergedXp,
      level: mergedLevel,
      coins:
        coins !== STARTER_TRAIL_COINS || !existing
          ? coins
          : existing.coins,
      streakDays: Math.max(0, Math.round(Number(profile.streakDays) || 0)),
      longestStreak: Math.max(
        existing?.longestStreak || 0,
        Math.round(Number(profile.longestStreak) || 0)
      ),
      ...(mergedLastStudyDate ? { lastStudyDate: mergedLastStudyDate } : {}),
      ...(mergedHistoryDates.length > 0 ? { studyHistoryDates: mergedHistoryDates } : {}),
      lessonsCompletedCount: Math.max(existing?.lessonsCompletedCount || 0, lessons),
      cardsReviewedCount: Math.max(existing?.cardsReviewedCount || 0, cards),
      streakFreezeCount: freezeCount,
      ...(mergedFrozenDate ? { streakFrozenDate: mergedFrozenDate } : {}),
      ...(mergedCosmetics.length > 0 ? { unlockedCosmetics: mergedCosmetics } : {}),
      ...(hasEquippedInput ? { equippedMascotGear: sanitizedGear } : {}),
      ...(snapAvatarFrame !== undefined ? { avatarFrame: snapAvatarFrame } : {}),
      ...(snapClimberTitle !== undefined ? { climberTitle: snapClimberTitle } : {}),
      ...(snapNameplateEffect !== undefined ? { nameplateEffect: snapNameplateEffect } : {}),
      ...(snapVictoryCelebration !== undefined
        ? { victoryCelebration: snapVictoryCelebration }
        : {}),
      ...(snapDoubleRations !== undefined ? { doubleRationsCharges: snapDoubleRations } : {}),
      ...(snapActivatedMs ? { doubleRationsActivatedAtMs: snapActivatedMs } : {}),
      ...(snapCompassClue !== undefined ? { compassClueCount: snapCompassClue } : {}),
      ...(snapWeekendAmulet !== undefined ? { weekendAmuletCount: snapWeekendAmulet } : {}),
      ...(snapWeekendKey ? { weekendAmuletWeekKey: snapWeekendKey } : {}),
      ...(claimed2027 ? { newYear2027Claimed: true } : {}),
      ...(mergedChristmasCamps.length > 0
        ? { christmasCampsCompleted: mergedChristmasCamps }
        : {}),
      ...(mergedChristmasChapters.length > 0
        ? { christmasChaptersCompleted: mergedChristmasChapters }
        : {}),
      ...(mergedChristmasSeconds > 0
        ? { christmasLearningSeconds: mergedChristmasSeconds }
        : {}),
      ...(mergedNewYearCamps.length > 0
        ? { newYearCampsCompleted: mergedNewYearCamps }
        : {}),
      ...(mergedNewYearXp > 0
        ? { newYearXpEarned: mergedNewYearXp }
        : {}),
      displayName: profile.displayName || existing?.displayName,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(
      `${PROFILE_SNAPSHOT_STORAGE_PREFIX}${uid}`,
      JSON.stringify(snapshot)
    );
  } catch {
    // ignore localStorage errors
  }
}

export function loadProfileSnapshotLocally(uid: string): LocalProfileSnapshot | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${PROFILE_SNAPSHOT_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalProfileSnapshot>;
    if (!parsed || typeof parsed !== 'object') return null;
    const totalXp = Math.max(0, Math.round(Number(parsed.totalXp) || 0));
    const cosmetics = Array.isArray(parsed.unlockedCosmetics)
      ? parsed.unlockedCosmetics.filter((x): x is string => typeof x === 'string').slice(0, 20)
      : undefined;
    const equippedGear = Array.isArray(parsed.equippedMascotGear)
      ? sanitizeEquippedMascotGear(parsed.equippedMascotGear, cosmetics)
      : undefined;
    const avatarFrame =
      parsed.avatarFrame !== undefined
        ? sanitizeAvatarFrame(parsed.avatarFrame, cosmetics)
        : undefined;
    const climberTitle =
      parsed.climberTitle !== undefined
        ? sanitizeClimberTitle(parsed.climberTitle, cosmetics)
        : undefined;
    const nameplateEffect =
      parsed.nameplateEffect !== undefined
        ? sanitizeNameplateEffect(parsed.nameplateEffect, cosmetics)
        : undefined;
    const victoryCelebration =
      parsed.victoryCelebration !== undefined
        ? sanitizeVictoryCelebration(parsed.victoryCelebration, cosmetics)
        : undefined;
    const doubleRationsCharges =
      parsed.doubleRationsCharges !== undefined
        ? sanitizeDoubleRationsCharges(parsed.doubleRationsCharges)
        : undefined;
    const doubleRationsActivatedAtMs =
      typeof parsed.doubleRationsActivatedAtMs === 'number' &&
      Number.isFinite(parsed.doubleRationsActivatedAtMs)
        ? Math.max(0, parsed.doubleRationsActivatedAtMs)
        : undefined;
    const compassClueCount =
      parsed.compassClueCount !== undefined
        ? sanitizeCompassClueCount(parsed.compassClueCount)
        : undefined;
    const weekendAmuletCount =
      parsed.weekendAmuletCount !== undefined
        ? sanitizeWeekendAmuletCount(parsed.weekendAmuletCount)
        : undefined;
    const weekendAmuletWeekKey = sanitizeWeekendAmuletWeekKey(parsed.weekendAmuletWeekKey);

    const christmasCampsCompleted = Array.isArray(parsed.christmasCampsCompleted)
      ? parsed.christmasCampsCompleted
          .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 160)
          .slice(0, 25)
      : undefined;
    const christmasChaptersCompleted = Array.isArray(parsed.christmasChaptersCompleted)
      ? parsed.christmasChaptersCompleted
          .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 120)
          .slice(0, 20)
      : undefined;
    const christmasLearningSeconds =
      typeof parsed.christmasLearningSeconds === 'number' &&
      Number.isFinite(parsed.christmasLearningSeconds)
        ? Math.min(1000000, Math.max(0, Math.round(parsed.christmasLearningSeconds)))
        : undefined;
    const newYearCampsCompleted = Array.isArray(parsed.newYearCampsCompleted)
      ? parsed.newYearCampsCompleted
          .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 160)
          .slice(0, 30)
      : undefined;
    const newYearXpEarned =
      typeof parsed.newYearXpEarned === 'number' && Number.isFinite(parsed.newYearXpEarned)
        ? Math.min(1000000, Math.max(0, Math.round(parsed.newYearXpEarned)))
        : undefined;

    return {
      totalXp,
      level: Math.max(1, Math.round(Number(parsed.level) || computeLevel(totalXp))),
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
          ? Math.max(0, Math.round(parsed.coins))
          : STARTER_TRAIL_COINS,
      streakDays: Math.max(0, Math.round(Number(parsed.streakDays) || 0)),
      longestStreak: Math.max(0, Math.round(Number(parsed.longestStreak) || 0)),
      ...(isValidDateKey(parsed.lastStudyDate) ? { lastStudyDate: parsed.lastStudyDate.trim() } : {}),
      ...(Array.isArray(parsed.studyHistoryDates)
        ? {
            studyHistoryDates: parsed.studyHistoryDates
              .filter((d): d is string => isValidDateKey(d))
              .sort()
              .slice(-90),
          }
        : {}),
      lessonsCompletedCount: Math.max(0, Math.round(Number(parsed.lessonsCompletedCount) || 0)),
      cardsReviewedCount: Math.max(0, Math.round(Number(parsed.cardsReviewedCount) || 0)),
      streakFreezeCount:
        typeof parsed.streakFreezeCount === 'number' && Number.isFinite(parsed.streakFreezeCount)
          ? Math.max(0, Math.min(2, Math.round(parsed.streakFreezeCount)))
          : 2,
      streakFrozenDate: isValidDateKey(parsed.streakFrozenDate)
        ? parsed.streakFrozenDate.trim()
        : undefined,
      ...(cosmetics && cosmetics.length > 0 ? { unlockedCosmetics: cosmetics } : {}),
      ...(equippedGear ? { equippedMascotGear: equippedGear } : {}),
      ...(avatarFrame !== undefined ? { avatarFrame } : {}),
      ...(climberTitle !== undefined ? { climberTitle } : {}),
      ...(nameplateEffect !== undefined ? { nameplateEffect } : {}),
      ...(victoryCelebration !== undefined ? { victoryCelebration } : {}),
      ...(doubleRationsCharges !== undefined ? { doubleRationsCharges } : {}),
      ...(doubleRationsActivatedAtMs ? { doubleRationsActivatedAtMs } : {}),
      ...(compassClueCount !== undefined ? { compassClueCount } : {}),
      ...(weekendAmuletCount !== undefined ? { weekendAmuletCount } : {}),
      ...(weekendAmuletWeekKey ? { weekendAmuletWeekKey } : {}),
      ...(parsed.newYear2027Claimed ? { newYear2027Claimed: true } : {}),
      ...(christmasCampsCompleted && christmasCampsCompleted.length > 0
        ? { christmasCampsCompleted }
        : {}),
      ...(christmasChaptersCompleted && christmasChaptersCompleted.length > 0
        ? { christmasChaptersCompleted }
        : {}),
      ...(christmasLearningSeconds && christmasLearningSeconds > 0
        ? { christmasLearningSeconds }
        : {}),
      ...(newYearCampsCompleted && newYearCampsCompleted.length > 0
        ? { newYearCampsCompleted }
        : {}),
      ...(newYearXpEarned && newYearXpEarned > 0
        ? { newYearXpEarned }
        : {}),
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : undefined,
      savedAt: Number(parsed.savedAt) || 0,
    };
  } catch {
    return null;
  }
}

export async function ensureUserProfile(
  user: User,
  requestedRole?: AccountRole | null
): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const leaderRef = doc(db, 'leaderboard', user.uid);

  try {
    const snap = await getDocOfflineSafe(userRef);
    const defaultLabel = requestedRole === 'teacher' ? 'Teacher' : 'Student';
    const displayName = (user.displayName || user.email?.split('@')[0] || defaultLabel).slice(0, 80);
    const photoURL = user.photoURL ? user.photoURL.slice(0, 500) : undefined;
    const email = user.email ? user.email.slice(0, 150) : undefined;

    if (!snap) {
      throw new Error(
        "You are currently offline and this account hasn't been synced on this browser yet. Connect briefly to finish signing in, then offline progress will work automatically."
      );
    }

    if (!snap.exists()) {
      if (!isDeviceOnline()) {
        throw new Error(
          "You are currently offline and this account hasn't been synced on this browser yet. Connect briefly to finish signing in, then offline progress will work automatically."
        );
      }

      const assignedRole: AccountRole = requestedRole === 'teacher' ? 'teacher' : 'student';
      const isAdminAcct = isAdminUser(user);
      const today = getLocalDateKey();

      // Check leaderboard & local snapshot before creating a fresh profile so existing stats are never lost
      let leaderData: Partial<LeaderboardEntry> | null = null;
      let existingLeaderToDelete = false;
      if (assignedRole === 'student') {
        try {
          const leaderSnap = await getDocOfflineSafe(leaderRef);
          if (leaderSnap?.exists()) {
            leaderData = leaderSnap.data() as LeaderboardEntry;
            if (isAdminAcct) {
              existingLeaderToDelete = true;
            }
          }
        } catch {
          leaderData = null;
        }
      }
      const localBackup = loadProfileSnapshotLocally(user.uid);
      const recoveredXp = Math.max(
        0,
        Math.round(Number(leaderData?.totalXp) || 0),
        localBackup?.totalXp || 0
      );
      const recoveredLevel = Math.max(
        1,
        Math.round(Number(leaderData?.level) || 1),
        localBackup?.level || 1,
        computeLevel(recoveredXp)
      );
      const recoveredLessons = Math.max(
        0,
        Math.round(Number(leaderData?.lessonsCompletedCount) || 0),
        localBackup?.lessonsCompletedCount || 0
      );
      const recoveredStreak = Math.max(
        0,
        Math.round(Number(leaderData?.streakDays) || 0),
        localBackup?.streakDays || 0
      );
      const recoveredLongestStreak = Math.max(
        recoveredStreak,
        localBackup?.longestStreak || 0
      );
      const recoveredCoins = localBackup ? localBackup.coins : STARTER_TRAIL_COINS;
      const recoveredFreezes =
        typeof localBackup?.streakFreezeCount === 'number'
          ? Math.max(0, Math.min(2, Math.round(localBackup.streakFreezeCount)))
          : 2;

      const currentWeek = getCurrentLeagueWeekKey();
      const recoveredWeeklyXp =
        leaderData?.leagueWeekKey === currentWeek &&
        typeof leaderData.leagueXp === 'number' &&
        Number.isFinite(leaderData.leagueXp) &&
        leaderData.leagueXp > 0
          ? Math.round(leaderData.leagueXp)
          : 0;
      const newProfile: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        role: assignedRole,
        totalXp: recoveredXp,
        level: recoveredLevel,
        streakDays: recoveredStreak,
        longestStreak: recoveredLongestStreak,
        lastStudyDate: today,
        dailyXp: 0,
        dailyGoalXp: 100,
        studyHistoryDates: [],
        lessonsCompletedCount: recoveredLessons,
        cardsReviewedCount: localBackup?.cardsReviewedCount || 0,
        coins: recoveredCoins,
        streakFreezeCount: recoveredFreezes,
        leagueId: 'dunesea',
        leagueWeekKey: currentWeek,
        leagueXp: recoveredWeeklyXp,
        finalsWins: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) newProfile.photoURL = photoURL;
      if (email) newProfile.email = email;

      const batch = writeBatch(db);
      batch.set(userRef, newProfile);

      if (assignedRole === 'student' && !leaderData && !isAdminAcct && recoveredWeeklyXp > 0) {
        const leaderEntry: Record<string, unknown> = {
          uid: user.uid,
          displayName,
          totalXp: recoveredXp,
          level: recoveredLevel,
          streakDays: recoveredStreak,
          lessonsCompletedCount: recoveredLessons,
          leagueId: 'dunesea',
          leagueWeekKey: currentWeek,
          leagueXp: recoveredWeeklyXp,
          finalsWins: 0,
          isPublic: true,
          updatedAt: serverTimestamp(),
        };
        if (photoURL) leaderEntry.photoURL = photoURL;
        batch.set(leaderRef, leaderEntry);
      } else if (existingLeaderToDelete) {
        batch.delete(leaderRef);
      }

      await awaitOfflineQueueableWrite(batch.commit(), userPath);

      const createdProfile: UserProfile = {
        uid: user.uid,
        displayName,
        photoURL,
        email,
        role: assignedRole,
        totalXp: recoveredXp,
        level: recoveredLevel,
        streakDays: recoveredStreak,
        longestStreak: recoveredLongestStreak,
        lastStudyDate: today,
        dailyXp: 0,
        dailyGoalXp: 100,
        studyHistoryDates: [],
        lessonsCompletedCount: recoveredLessons,
        cardsReviewedCount: localBackup?.cardsReviewedCount || 0,
        coins: recoveredCoins,
        streakFreezeCount: recoveredFreezes,
        leagueId: 'dunesea',
        leagueWeekKey: currentWeek,
        leagueXp: recoveredWeeklyXp,
        finalsWins: 0,
      };
      saveProfileSnapshotLocally(user.uid, createdProfile);
      return createdProfile;
    }

    const existing = snap.data() as UserProfile;
    const existingRole: AccountRole = existing.role === 'teacher' ? 'teacher' : 'student';
    const isAdminAcct = isAdminUser(user);

    // An account is permanently linked to its established role. Always use the verified role.
    if (requestedRole && existingRole !== requestedRole) {
      console.info(
        `Account already established as ${existingRole}. Continuing with ${existingRole} workspace.`
      );
    }

    const patch: Record<string, unknown> = {};
    if (!existing.role) {
      patch.role = 'student';
      existing.role = 'student';
    }
    if (typeof existing.coins !== 'number' || !Number.isFinite(existing.coins)) {
      patch.coins = STARTER_TRAIL_COINS;
      existing.coins = STARTER_TRAIL_COINS;
    }
    if (typeof existing.streakFreezeCount !== 'number' || !Number.isFinite(existing.streakFreezeCount)) {
      patch.streakFreezeCount = 2;
      existing.streakFreezeCount = 2;
    }

    if (existingRole === 'student') {
      try {
        const leaderSnap = await getDocOfflineSafe(leaderRef);
        if (isAdminAcct) {
          if (leaderSnap?.exists()) {
            const leaderData = leaderSnap.data() as LeaderboardEntry;
            const higherXp = Math.max(existing.totalXp || 0, Number(leaderData.totalXp) || 0);
            const higherLevel = Math.max(
              existing.level || 1,
              Number(leaderData.level) || 1,
              computeLevel(higherXp)
            );
            const higherLessons = Math.max(
              existing.lessonsCompletedCount || 0,
              Number(leaderData.lessonsCompletedCount) || 0
            );
            if (higherXp > (existing.totalXp || 0)) {
              patch.totalXp = higherXp;
              existing.totalXp = higherXp;
            }
            if (higherLevel > (existing.level || 1)) {
              patch.level = higherLevel;
              existing.level = higherLevel;
            }
            if (higherLessons > (existing.lessonsCompletedCount || 0)) {
              patch.lessonsCompletedCount = higherLessons;
              existing.lessonsCompletedCount = higherLessons;
            }
            await awaitOfflineQueueableWrite(deleteDoc(leaderRef), `leaderboard/${user.uid}`);
          }
        } else if (leaderSnap && !leaderSnap.exists()) {
          const currentWeek = getCurrentLeagueWeekKey();
          const hasActiveCurrentWeek = hasJoinedLeagueWeek(existing, currentWeek);
          if (hasActiveCurrentWeek) {
            const leaderEntry: Record<string, unknown> = {
              uid: user.uid,
              displayName: (existing.displayName || displayName).slice(0, 80),
              totalXp: existing.totalXp || 0,
              level: existing.level || 1,
              streakDays: existing.streakDays || 0,
              lessonsCompletedCount: existing.lessonsCompletedCount || 0,
              leagueId: normalizeLeagueId(existing.leagueId),
              leagueWeekKey: currentWeek,
              leagueXp: Math.max(0, Math.round(Number(existing.leagueXp) || 0)),
              finalsWins: Math.max(0, Math.round(Number(existing.finalsWins) || 0)),
              isPublic: true,
              updatedAt: serverTimestamp(),
            };
            if (existing.photoURL || photoURL) {
              leaderEntry.photoURL = (existing.photoURL || photoURL)!.slice(0, 500);
            }
            if (existing.avatar) {
              leaderEntry.avatar = existing.avatar;
            }
            const pubFrame = sanitizeAvatarFrame(existing.avatarFrame, existing.unlockedCosmetics);
            const pubTitle = sanitizeClimberTitle(existing.climberTitle, existing.unlockedCosmetics);
            const pubNameplate = sanitizeNameplateEffect(
              existing.nameplateEffect,
              existing.unlockedCosmetics
            );
            if (pubFrame) leaderEntry.avatarFrame = pubFrame;
            if (pubTitle) leaderEntry.climberTitle = pubTitle;
            if (pubNameplate) leaderEntry.nameplateEffect = pubNameplate;
            await awaitOfflineQueueableWrite(setDoc(leaderRef, leaderEntry), `leaderboard/${user.uid}`);
          }
        } else if (leaderSnap?.exists()) {
          const leaderData = leaderSnap.data() as LeaderboardEntry;
          const currentWeek = getCurrentLeagueWeekKey();
          const hasActiveCurrentWeek = hasJoinedLeagueWeek(existing, currentWeek);
          const higherXp = Math.max(existing.totalXp || 0, Number(leaderData.totalXp) || 0);
          const higherLevel = Math.max(
            existing.level || 1,
            Number(leaderData.level) || 1,
            computeLevel(higherXp)
          );
          const higherLessons = Math.max(
            existing.lessonsCompletedCount || 0,
            Number(leaderData.lessonsCompletedCount) || 0
          );
          if (higherXp > (existing.totalXp || 0)) {
            patch.totalXp = higherXp;
            existing.totalXp = higherXp;
          }
          if (higherLevel > (existing.level || 1)) {
            patch.level = higherLevel;
            existing.level = higherLevel;
          }
          if (higherLessons > (existing.lessonsCompletedCount || 0)) {
            patch.lessonsCompletedCount = higherLessons;
            existing.lessonsCompletedCount = higherLessons;
          }
          // If already in the current week with 0 weekly XP, ensure public visibility is off until 1st XP activity
          if (
            leaderData.isPublic === true &&
            leaderData.leagueWeekKey === currentWeek &&
            (Number(leaderData.leagueXp) || 0) <= 0 &&
            !hasActiveCurrentWeek
          ) {
            await awaitOfflineQueueableWrite(
              updateDoc(leaderRef, {
                isPublic: false,
                updatedAt: serverTimestamp(),
              }),
              `leaderboard/${user.uid}`
            ).catch(() => {});
          }
        }
      } catch {
        // non-critical leaderboard check; do not block sign-in
      }
    }

    if (Object.keys(patch).length > 0) {
      try {
        await awaitOfflineQueueableWrite(
          updateDoc(userRef, {
            ...patch,
            updatedAt: serverTimestamp(),
          }),
          userPath
        );
      } catch {
        // ignore if backfill races with another tab
      }
    }

    const finalProfile: UserProfile = {
      ...existing,
      role: existingRole,
      streakFreezeCount: typeof existing.streakFreezeCount === 'number' ? existing.streakFreezeCount : 2,
    };
    saveProfileSnapshotLocally(user.uid, finalProfile);
    return finalProfile;
  } catch (error) {
    if (error instanceof RoleMismatchError) {
      throw error;
    }
    if (error instanceof Error && error.message.includes("hasn't been synced on this browser yet")) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null, fromCache: boolean) => void
) {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    { includeMetadataChanges: true },
    (snap) => {
      onData(
        snap.exists() ? (snap.data() as UserProfile) : null,
        snap.metadata.fromCache || snap.metadata.hasPendingWrites
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

function getDeletedFolderNames(): Set<string> {
  try {
    const raw = localStorage.getItem('deleted_folder_names');
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.map((n: string) => String(n).trim().toLowerCase()) : []);
  } catch {
    return new Set();
  }
}

function addDeletedFolderName(name: string) {
  try {
    const set = getDeletedFolderNames();
    set.add(name.trim().toLowerCase());
    localStorage.setItem('deleted_folder_names', JSON.stringify(Array.from(set)));
  } catch {}
}

function removeDeletedFolderName(name: string) {
  try {
    const cleaned = name.trim().toLowerCase();
    if (!cleaned) return;
    const set = getDeletedFolderNames();
    if (set.delete(cleaned)) {
      localStorage.setItem('deleted_folder_names', JSON.stringify(Array.from(set)));
    }
  } catch {}
}

function makeLocalTimestampObj(ms = Date.now()): { seconds: number; nanoseconds: number } {
  return {
    seconds: Math.floor(ms / 1000),
    nanoseconds: Math.max(0, Math.round((ms % 1000) * 1_000_000)),
  };
}

async function upsertFolderInLocalSnapshotAndEmit(folder: StudyFolder): Promise<void> {
  const normalized = normalizeForSnapshot(folder);
  const updateKey = async (key: string, includeItem: boolean) => {
    try {
      const snap = await loadSnapshot<StudyFolder[]>(key);
      const prev = Array.isArray(snap?.data) ? snap.data : [];
      const byId = new Map<string, StudyFolder>();
      for (const item of prev) {
        if (item?.id) byId.set(item.id, item);
      }
      if (includeItem) {
        byId.set(normalized.id, normalized);
      } else {
        byId.delete(normalized.id);
      }
      const next = Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
      const maxMs = Math.max(snap?.maxUpdatedAtMs || 0, getMaxUpdatedAtMs(next));
      await saveSnapshot(key, next, maxMs);
    } catch {
      // ignore snapshot write errors
    }
  };
  await Promise.all([
    updateKey(SNAPSHOT_KEYS.adminSharedFolders, true),
    updateKey(SNAPSHOT_KEYS.sharedFolders, normalized.isReleased === true),
  ]);
  emitStoreEvent({ type: 'folderSaved', folder: normalized });
}

async function upsertCourseInLocalSnapshotAndEmit(course: StudyCourse): Promise<void> {
  const normalized = normalizeForSnapshot(course);
  const updateKey = async (key: string, includeItem: boolean) => {
    try {
      const snap = await loadSnapshot<StudyCourse[]>(key);
      const prev = Array.isArray(snap?.data) ? snap.data : [];
      const byId = new Map<string, StudyCourse>();
      for (const item of prev) {
        if (item?.id) byId.set(item.id, item);
      }
      if (includeItem) {
        byId.set(normalized.id, normalized);
      } else {
        byId.delete(normalized.id);
      }
      const next = Array.from(byId.values()).sort(
        (a, b) => extractAnyTimestampMs(b.createdAt) - extractAnyTimestampMs(a.createdAt)
      );
      const maxMs = Math.max(snap?.maxUpdatedAtMs || 0, getMaxUpdatedAtMs(next));
      await saveSnapshot(key, next, maxMs);
    } catch {
      // ignore snapshot write errors
    }
  };
  await Promise.all([
    updateKey(SNAPSHOT_KEYS.adminSharedCourses, true),
    updateKey(SNAPSHOT_KEYS.sharedCourses, normalized.isReleased === true),
  ]);
  emitStoreEvent({ type: 'courseSaved', course: normalized });
}

export function subscribeSharedFoldersDelta(
  sinceMs: number,
  onDeltas: (folders: StudyFolder[], fromCache: boolean) => void
) {
  const path = 'folders';
  const q =
    sinceMs > 0
      ? query(collection(db, 'folders'), where('updatedAt', '>', Timestamp.fromMillis(sinceMs + 1)))
      : collection(db, 'folders');
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const deletedSet = getDeletedFolderNames();
      const items = snap.docs
        .map((d) => d.data({ serverTimestamps: 'estimate' }) as StudyFolder)
        .filter((f) => !deletedSet.has(String(f.name || '').trim().toLowerCase()));
      onDeltas(items, snap.metadata.fromCache);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeReleasedFolders(
  onFolders: (folders: StudyFolder[], fromCache: boolean) => void
) {
  const path = 'folders';
  const q = query(collection(db, 'folders'), where('isReleased', '==', true));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const deletedSet = getDeletedFolderNames();
      const items = snap.docs
        .map((d) => d.data({ serverTimestamps: 'estimate' }) as StudyFolder)
        .filter(
          (f) =>
            f.isReleased === true &&
            !deletedSet.has(String(f.name || '').trim().toLowerCase())
        )
        .sort((a, b) => a.name.localeCompare(b.name));
      onFolders(items, snap.metadata.fromCache);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeReleasedFoldersDelta(
  sinceMs: number,
  onDeltas: (folders: StudyFolder[], fromCache: boolean) => void,
  onFallbackNeeded?: () => void
) {
  const path = 'folders';
  const q = query(
    collection(db, 'folders'),
    where('isReleased', '==', true),
    where('updatedAt', '>', Timestamp.fromMillis(sinceMs + 1))
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const deletedSet = getDeletedFolderNames();
      const items = snap.docs
        .map((d) => d.data({ serverTimestamps: 'estimate' }) as StudyFolder)
        .filter(
          (f) =>
            f.isReleased === true &&
            !deletedSet.has(String(f.name || '').trim().toLowerCase())
        );
      onDeltas(items, snap.metadata.fromCache);
    },
    (error) => {
      const code = String((error as any)?.code || '').toLowerCase();
      if (code === 'failed-precondition' || code === 'invalid-argument') {
        onFallbackNeeded?.();
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchSharedFoldersOnce(isAdmin = false): Promise<{
  items: StudyFolder[];
  maxUpdatedAtMs: number;
}> {
  const path = 'folders';
  try {
    const q = isAdmin
      ? collection(db, 'folders')
      : query(collection(db, 'folders'), where('isReleased', '==', true));
    const snap = await getDocsOfflineSafe(q);
    const deletedSet = getDeletedFolderNames();
    const items = snap.docs
      .map((d) => d.data({ serverTimestamps: 'estimate' }) as StudyFolder)
      .filter(
        (f) =>
          (isAdmin || f.isReleased === true) &&
          !deletedSet.has(String(f.name || '').trim().toLowerCase())
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    const normalized = normalizeForSnapshot(items);
    const maxUpdatedAtMs = getMaxUpdatedAtMs(normalized);
    await saveSnapshot(
      isAdmin ? SNAPSHOT_KEYS.adminSharedFolders : SNAPSHOT_KEYS.sharedFolders,
      normalized,
      maxUpdatedAtMs
    );
    return { items: normalized, maxUpdatedAtMs };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeSharedCourses(
  onData: (courses: StudyCourse[], fromCache: boolean) => void
) {
  const path = 'courses';
  return onSnapshot(
    query(collection(db, 'courses'), where('isReleased', '==', true)),
    { includeMetadataChanges: true },
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' }) as Omit<
          StudyCourse,
          'completedLessonIds' | 'practiceQuizBestScore' | 'earnedXp'
        >;
        return {
          ...data,
          completedLessonIds: [],
          practiceQuizBestScore: 0,
          earnedXp: 0,
        } as StudyCourse;
      });
      items.sort((a: any, b: any) => {
        const ta = extractAnyTimestampMs(a.createdAt);
        const tb = extractAnyTimestampMs(b.createdAt);
        return tb - ta;
      });
      onData(items, snap.metadata.fromCache);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeSharedCoursesDelta(
  sinceMs: number,
  onDeltas: (courses: StudyCourse[], fromCache: boolean) => void
) {
  const path = 'courses';
  const q =
    sinceMs > 0
      ? query(collection(db, 'courses'), where('updatedAt', '>', Timestamp.fromMillis(sinceMs + 1)))
      : collection(db, 'courses');
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' }) as Omit<
          StudyCourse,
          'completedLessonIds' | 'practiceQuizBestScore' | 'earnedXp'
        >;
        return {
          ...data,
          completedLessonIds: [],
          practiceQuizBestScore: 0,
          earnedXp: 0,
        } as StudyCourse;
      });
      onDeltas(items, snap.metadata.fromCache);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeReleasedCourses(
  onCourses: (courses: StudyCourse[], fromCache: boolean) => void
) {
  const path = 'courses';
  const q = query(collection(db, 'courses'), where('isReleased', '==', true));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data({ serverTimestamps: 'estimate' }) as Omit<
            StudyCourse,
            'completedLessonIds' | 'practiceQuizBestScore' | 'earnedXp'
          >;
          return {
            ...data,
            completedLessonIds: [],
            practiceQuizBestScore: 0,
            earnedXp: 0,
          } as StudyCourse;
        })
        .filter((c) => c.isReleased === true)
        .sort((a, b) => extractAnyTimestampMs(b.createdAt) - extractAnyTimestampMs(a.createdAt));
      onCourses(items, snap.metadata.fromCache);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeReleasedCoursesDelta(
  sinceMs: number,
  onDeltas: (courses: StudyCourse[], fromCache: boolean) => void,
  onFallbackNeeded?: () => void
) {
  const path = 'courses';
  const q = query(
    collection(db, 'courses'),
    where('isReleased', '==', true),
    where('updatedAt', '>', Timestamp.fromMillis(sinceMs + 1))
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data({ serverTimestamps: 'estimate' }) as Omit<
            StudyCourse,
            'completedLessonIds' | 'practiceQuizBestScore' | 'earnedXp'
          >;
          return {
            ...data,
            completedLessonIds: [],
            practiceQuizBestScore: 0,
            earnedXp: 0,
          } as StudyCourse;
        })
        .filter((c) => c.isReleased === true);
      onDeltas(items, snap.metadata.fromCache);
    },
    (error) => {
      const code = String((error as any)?.code || '').toLowerCase();
      if (code === 'failed-precondition' || code === 'invalid-argument') {
        onFallbackNeeded?.();
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchSharedCoursesOnce(isAdmin = false): Promise<{
  items: StudyCourse[];
  maxUpdatedAtMs: number;
}> {
  const path = 'courses';
  try {
    const q = isAdmin
      ? collection(db, 'courses')
      : query(collection(db, 'courses'), where('isReleased', '==', true));
    const snap = await getDocsOfflineSafe(q);
    const items = snap.docs
      .map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' }) as Omit<
          StudyCourse,
          'completedLessonIds' | 'practiceQuizBestScore' | 'earnedXp'
        >;
        return {
          ...data,
          completedLessonIds: [],
          practiceQuizBestScore: 0,
          earnedXp: 0,
        } as StudyCourse;
      })
      .filter((c) => isAdmin || c.isReleased === true)
      .sort((a, b) => extractAnyTimestampMs(b.createdAt) - extractAnyTimestampMs(a.createdAt));
    const normalized = normalizeForSnapshot(items);
    const maxUpdatedAtMs = getMaxUpdatedAtMs(normalized);
    await saveSnapshot(
      isAdmin ? SNAPSHOT_KEYS.adminSharedCourses : SNAPSHOT_KEYS.sharedCourses,
      normalized,
      maxUpdatedAtMs
    );
    return { items: normalized, maxUpdatedAtMs };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setFolderReleasedStatus(
  folder: StudyFolder,
  isReleased: boolean
): Promise<void> {
  const folderPath = `folders/${folder.id}`;
  try {
    await updateDoc(doc(db, 'folders', folder.id), {
      isReleased,
      updatedAt: serverTimestamp(),
    });
    await upsertFolderInLocalSnapshotAndEmit({
      ...folder,
      isReleased,
      updatedAt: makeLocalTimestampObj(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, folderPath);
  }
}

export async function setCourseReleasedStatus(
  course: StudyCourse,
  isReleased: boolean
): Promise<void> {
  const coursePath = `courses/${course.id}`;
  try {
    await updateDoc(doc(db, 'courses', course.id), {
      isReleased,
      updatedAt: serverTimestamp(),
    });
    await upsertCourseInLocalSnapshotAndEmit({
      ...course,
      isReleased,
      updatedAt: makeLocalTimestampObj(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, coursePath);
  }
}

export async function backfillReleaseStatusForAdmin(
  folders: StudyFolder[],
  courses: StudyCourse[]
): Promise<{ updatedFolders: number; updatedCourses: number }> {
  const missingFolders = folders.filter((f) => f.id && typeof f.isReleased !== 'boolean');
  const missingCourses = courses.filter((c) => c.id && typeof c.isReleased !== 'boolean');
  if (missingFolders.length === 0 && missingCourses.length === 0) {
    return { updatedFolders: 0, updatedCourses: 0 };
  }

  try {
    const ops: Array<() => void> = [];
    const batchSize = 400;
    const allItems: Array<{ kind: 'folder' | 'course'; id: string }> = [
      ...missingFolders.map((f) => ({ kind: 'folder' as const, id: f.id })),
      ...missingCourses.map((c) => ({ kind: 'course' as const, id: c.id })),
    ];

    for (let i = 0; i < allItems.length; i += batchSize) {
      const slice = allItems.slice(i, i + batchSize);
      const batch = writeBatch(db);
      for (const item of slice) {
        batch.update(
          doc(db, item.kind === 'folder' ? 'folders' : 'courses', item.id),
          {
            isReleased: true,
            updatedAt: serverTimestamp(),
          }
        );
      }
      await batch.commit();
    }
    void ops;

    const nowTs = makeLocalTimestampObj();
    for (const f of missingFolders) {
      await upsertFolderInLocalSnapshotAndEmit({ ...f, isReleased: true, updatedAt: nowTs });
    }
    for (const c of missingCourses) {
      await upsertCourseInLocalSnapshotAndEmit({ ...c, isReleased: true, updatedAt: nowTs });
    }

    return {
      updatedFolders: missingFolders.length,
      updatedCourses: missingCourses.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'folders');
  }
}

export async function fetchUserProfileOnce(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDocOfflineSafe(doc(db, 'users', uid));
    if (!snap || !snap.exists()) {
      const localSnap = await loadSnapshot<UserProfile>(SNAPSHOT_KEYS.userProfile(uid));
      return applyPendingOverlayToProfile(uid, localSnap?.data || null);
    }
    const raw = normalizeForSnapshot(snap.data() as UserProfile);
    const existingSnap = await loadSnapshot<UserProfile>(SNAPSHOT_KEYS.userProfile(uid));
    const base = existingSnap?.data;

    let merged: UserProfile = raw;
    if (base) {
      const mergedXp = Math.max(Number(base.totalXp) || 0, Number(raw.totalXp) || 0);
      const mergedLevel = Math.max(
        Number(base.level) || 1,
        Number(raw.level) || 1,
        computeLevel(mergedXp)
      );
      const mergedDates = Array.from(
        new Set([...(base.studyHistoryDates || []), ...(raw.studyHistoryDates || [])])
      )
        .sort()
        .slice(-90);
      const mergedUnlocked = Array.from(
        new Set([
          ...(Array.isArray(base.unlockedCosmetics) ? base.unlockedCosmetics : []),
          ...(Array.isArray(raw.unlockedCosmetics) ? raw.unlockedCosmetics : []),
        ])
      ).slice(0, 20);
      const hasRawOrBaseEquipped =
        Array.isArray(raw.equippedMascotGear) || Array.isArray(base.equippedMascotGear);
      const syncedGear = hasRawOrBaseEquipped
        ? sanitizeEquippedMascotGear(
            Array.isArray(raw.equippedMascotGear)
              ? raw.equippedMascotGear
              : base.equippedMascotGear,
            mergedUnlocked
          )
        : undefined;
      const mergedLastStudyDate = maxDateKey(base.lastStudyDate, raw.lastStudyDate, ...mergedDates);
      const mergedFrozenDate = maxDateKey(base.streakFrozenDate, raw.streakFrozenDate) || undefined;
      const resolvedFreezes =
        typeof raw.streakFreezeCount === 'number' && Number.isFinite(raw.streakFreezeCount)
          ? raw.streakFreezeCount
          : typeof base.streakFreezeCount === 'number' && Number.isFinite(base.streakFreezeCount)
          ? base.streakFreezeCount
          : undefined;
      const resolvedDailyXp =
        mergedLastStudyDate === base.lastStudyDate && mergedLastStudyDate === raw.lastStudyDate
          ? Math.max(Number(base.dailyXp) || 0, Number(raw.dailyXp) || 0)
          : mergedLastStudyDate === base.lastStudyDate
          ? base.dailyXp
          : raw.dailyXp;
      const mergedChristmasCamps = Array.from(
        new Set([
          ...(Array.isArray(base.christmasCampsCompleted) ? base.christmasCampsCompleted : []),
          ...(Array.isArray(raw.christmasCampsCompleted) ? raw.christmasCampsCompleted : []),
        ])
      ).slice(0, 25);
      const mergedChristmasChapters = Array.from(
        new Set([
          ...(Array.isArray(base.christmasChaptersCompleted)
            ? base.christmasChaptersCompleted
            : []),
          ...(Array.isArray(raw.christmasChaptersCompleted) ? raw.christmasChaptersCompleted : []),
        ])
      ).slice(0, 20);
      const mergedChristmasSeconds = Math.max(
        0,
        Math.round(Number(base.christmasLearningSeconds) || 0),
        Math.round(Number(raw.christmasLearningSeconds) || 0)
      );

      merged = {
        ...raw,
        totalXp: mergedXp,
        level: mergedLevel,
        streakDays: mergeStreakDaysRespectingReset(base, raw),
        longestStreak: Math.max(Number(base.longestStreak) || 0, Number(raw.longestStreak) || 0),
        lastStudyDate: mergedLastStudyDate || raw.lastStudyDate || '',
        dailyXp: resolvedDailyXp,
        ...(mergedFrozenDate ? { streakFrozenDate: mergedFrozenDate } : {}),
        ...(typeof resolvedFreezes === 'number' ? { streakFreezeCount: resolvedFreezes } : {}),
        lessonsCompletedCount: Math.max(
          Number(base.lessonsCompletedCount) || 0,
          Number(raw.lessonsCompletedCount) || 0
        ),
        cardsReviewedCount: Math.max(
          Number(base.cardsReviewedCount) || 0,
          Number(raw.cardsReviewedCount) || 0
        ),
        studyHistoryDates: mergedDates,
        coins:
          typeof raw.coins === 'number' && Number.isFinite(raw.coins)
            ? raw.coins
            : typeof base.coins === 'number' && Number.isFinite(base.coins)
            ? base.coins
            : STARTER_TRAIL_COINS,
        avatar: raw.avatar || base.avatar,
        ...(mergedUnlocked.length > 0 ? { unlockedCosmetics: mergedUnlocked } : {}),
        ...(syncedGear !== undefined ? { equippedMascotGear: syncedGear } : {}),
        ...(mergedChristmasCamps.length > 0
          ? { christmasCampsCompleted: mergedChristmasCamps }
          : {}),
        ...(mergedChristmasChapters.length > 0
          ? { christmasChaptersCompleted: mergedChristmasChapters }
          : {}),
        ...(mergedChristmasSeconds > 0
          ? { christmasLearningSeconds: mergedChristmasSeconds }
          : {}),
      };
    }
    const overlaid = applyPendingOverlayToProfile(uid, merged) || merged;
    await saveSnapshot(
      SNAPSHOT_KEYS.userProfile(uid),
      overlaid,
      extractAnyTimestampMs(raw.updatedAt)
    );
    saveProfileSnapshotLocally(uid, overlaid);
    return overlaid;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeUserCourseProgress(
  uid: string,
  onData: (progressMap: Record<string, CourseProgress>, fromCache: boolean) => void
) {
  const path = `users/${uid}/courseProgress`;
  const q = query(collection(db, 'users', uid, 'courseProgress'), where('uid', '==', uid));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const map: Record<string, CourseProgress> = {};
      snap.docs.forEach((d) => {
        const item = d.data() as CourseProgress;
        map[item.courseId || d.id] = item;
      });
      onData(map, snap.metadata.fromCache || snap.metadata.hasPendingWrites);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchUserCourseProgressOnce(
  uid: string
): Promise<Record<string, CourseProgress>> {
  const path = `users/${uid}/courseProgress`;
  try {
    const [snap, existingSnap] = await Promise.all([
      getDocsOfflineSafe(query(collection(db, 'users', uid, 'courseProgress'), where('uid', '==', uid))),
      loadSnapshot<Record<string, CourseProgress>>(SNAPSHOT_KEYS.userProgress(uid)),
    ]);

    const remoteMap: Record<string, CourseProgress> = {};
    snap.docs.forEach((d) => {
      const item = normalizeForSnapshot(d.data() as CourseProgress);
      remoteMap[item.courseId || d.id] = item;
    });

    const localMap = existingSnap?.data || {};
    const mergedMap: Record<string, CourseProgress> = { ...localMap };

    for (const [courseId, remoteProg] of Object.entries(remoteMap)) {
      const localProg = mergedMap[courseId];
      if (!localProg) {
        mergedMap[courseId] = remoteProg;
      } else {
        const mergedLessons = Array.from(
          new Set([
            ...(localProg.completedLessonIds || []),
            ...(remoteProg.completedLessonIds || []),
          ])
        ).slice(0, 50);
        mergedMap[courseId] = {
          courseId,
          uid,
          completedLessonIds: mergedLessons,
          practiceQuizBestScore: Math.min(
            100,
            Math.max(
              Number(localProg.practiceQuizBestScore) || 0,
              Number(remoteProg.practiceQuizBestScore) || 0
            )
          ),
          earnedXp: Math.min(
            100000,
            Math.max(Number(localProg.earnedXp) || 0, Number(remoteProg.earnedXp) || 0)
          ),
        };
      }
    }

    const overlaid = applyPendingOverlayToProgressMap(uid, mergedMap);
    await saveSnapshot(SNAPSHOT_KEYS.userProgress(uid), overlaid);
    return overlaid;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeUserFlashcards(
  uid: string,
  onData: (cards: Flashcard[]) => void
) {
  const path = `users/${uid}/flashcards`;
  const q = query(collection(db, 'users', uid, 'flashcards'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as Flashcard);
      items.sort((a, b) => a.nextReviewAt - b.nextReviewAt);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchUserFlashcardsOnce(uid: string): Promise<Flashcard[]> {
  const path = `users/${uid}/flashcards`;
  try {
    const snap = await getDocsOfflineSafe(
      query(collection(db, 'users', uid, 'flashcards'), where('uid', '==', uid))
    );
    const items = snap.docs
      .map((d) => normalizeForSnapshot(d.data() as Flashcard))
      .sort((a, b) => a.nextReviewAt - b.nextReviewAt);
    await saveSnapshot(SNAPSHOT_KEYS.userFlashcards(uid), items);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

let cachedRawPublicLeaderboardEntries: LeaderboardEntry[] = [];

export function subscribeLeaderboard(onData: (entries: LeaderboardEntry[]) => void) {
  const path = 'leaderboard';
  const q = query(collection(db, 'leaderboard'), where('isPublic', '==', true), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const hiddenAdminUid = isAdminUser(auth.currentUser) ? auth.currentUser?.uid : null;
      const currentWeek = getCurrentLeagueWeekKey();
      const rawItems = snap.docs
        .map((d) => d.data() as LeaderboardEntry)
        .filter((e) => !hiddenAdminUid || e.uid !== hiddenAdminUid);
      cachedRawPublicLeaderboardEntries = rawItems;
      const items = rawItems
        .filter((e) => hasJoinedLeagueWeek(e, currentWeek))
        .sort(
          (a, b) =>
            getEntryLeagueScore(b) - getEntryLeagueScore(a) || b.totalXp - a.totalXp
        );
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchLeaderboardOnce(): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const snap = await getDocsOfflineSafe(
      query(collection(db, 'leaderboard'), where('isPublic', '==', true), limit(150))
    );
    const hiddenAdminUid = isAdminUser(auth.currentUser) ? auth.currentUser?.uid : null;
    const currentWeek = getCurrentLeagueWeekKey();
    const rawItems = snap.docs
      .map((d) => normalizeForSnapshot(d.data() as LeaderboardEntry))
      .filter((e) => !hiddenAdminUid || e.uid !== hiddenAdminUid);
    cachedRawPublicLeaderboardEntries = rawItems;
    const items = rawItems
      .filter((e) => hasJoinedLeagueWeek(e, currentWeek))
      .sort(
        (a, b) =>
          getEntryLeagueScore(b) - getEntryLeagueScore(a) || b.totalXp - a.totalXp
      );
    await saveSnapshot(SNAPSHOT_KEYS.leaderboard, items);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function ensureAdminHiddenFromLeaderboard(user: User): Promise<void> {
  if (!isAdminUser(user)) return;
  const uid = user.uid;
  const sentinelKey = `summitpath_admin_hidden_lb_${uid}`;
  try {
    const leaderSnap = await loadSnapshot<LeaderboardEntry[]>(SNAPSHOT_KEYS.leaderboard);
    if (leaderSnap?.data && leaderSnap.data.some((e) => e.uid === uid)) {
      const cleaned = leaderSnap.data.filter((e) => e.uid !== uid);
      await saveSnapshot(SNAPSHOT_KEYS.leaderboard, cleaned, leaderSnap.maxUpdatedAtMs);
    }
    if (typeof window !== 'undefined' && window.localStorage.getItem(sentinelKey) === '1') {
      return;
    }
    const ref = doc(db, 'leaderboard', uid);
    const snap = await getDocOfflineSafe(ref).catch(() => null);
    if (snap?.exists()) {
      await deleteDoc(ref);
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(sentinelKey, '1');
    }
  } catch {
    // non-critical cleanup; ignore
  }
}

const inFlightLeagueSyncByUid = new Map<string, Promise<{ updatedProfile: UserProfile; outcome: LeagueRolloverOutcome | null }>>();

/**
 * Ensures the user has a persisted leagueId/leagueWeekKey/leagueXp and automatically
 * settles weekly promotions, stays, demotions, and Finals Winner badges across cycles.
 * Users who did not earn any XP during a week did not join that week's leaderboard and
 * stay unranked/hidden (`isPublic: false`) in the new cycle until they earn XP.
 */
export async function syncUserLeagueProgression(
  uid: string,
  profile: UserProfile,
  leaderboardEntries: LeaderboardEntry[]
): Promise<{ updatedProfile: UserProfile; outcome: LeagueRolloverOutcome | null }> {
  if (!uid || profile.role === 'teacher') {
    return { updatedProfile: profile, outcome: null };
  }
  const currentWeek = getCurrentLeagueWeekKey();
  const hasWeek = Boolean(profile.leagueWeekKey && profile.leagueId);
  if (hasWeek && profile.leagueWeekKey === currentWeek) {
    return { updatedProfile: profile, outcome: null };
  }

  const syncKey = `${uid}_${currentWeek}`;
  const existing = inFlightLeagueSyncByUid.get(syncKey);
  if (existing) return existing;

  const task = (async () => {
    const isAdminAcct = isAdminIdentity(uid, profile.email);
    const currentLeagueId = normalizeLeagueId(profile.leagueId);
    const existingFinalsWins = Math.max(0, Math.round(Number(profile.finalsWins) || 0));

    const prevWeek = profile.leagueWeekKey;
    const prevWeekScore =
      prevWeek &&
      prevWeek !== currentWeek &&
      typeof profile.leagueXp === 'number' &&
      Number.isFinite(profile.leagueXp)
        ? Math.max(0, Math.round(profile.leagueXp))
        : 0;
    const participatedInPrevWeek = Boolean(prevWeek && prevWeek !== currentWeek && prevWeekScore > 0);

    let nextLeagueId = currentLeagueId;
    const nextLeagueXp = 0;
    let nextFinalsWins = existingFinalsWins;
    let outcome: LeagueRolloverOutcome | null = null;

    if (participatedInPrevWeek && prevWeek) {
      let peerPool = cachedRawPublicLeaderboardEntries;
      if (peerPool.length === 0 && isDeviceOnline()) {
        try {
          const snap = await getDocs(
            query(collection(db, 'leaderboard'), where('isPublic', '==', true), limit(150))
          );
          const hiddenAdminUid = isAdminUser(auth.currentUser) ? auth.currentUser?.uid : null;
          peerPool = snap.docs
            .map((d) => normalizeForSnapshot(d.data() as LeaderboardEntry))
            .filter((e) => !hiddenAdminUid || e.uid !== hiddenAdminUid);
          cachedRawPublicLeaderboardEntries = peerPool;
        } catch {
          peerPool = leaderboardEntries;
        }
      }

      const mergedPeersMap = new Map<string, LeaderboardEntry>();
      [...leaderboardEntries, ...peerPool].forEach((entry) => {
        if (entry?.uid) {
          mergedPeersMap.set(entry.uid, entry);
        }
      });

      const cohort = Array.from(mergedPeersMap.values()).filter(
        (e) =>
          normalizeLeagueId(e.leagueId) === currentLeagueId &&
          e.leagueWeekKey === prevWeek &&
          getEntryLeagueScore(e) > 0
      );
      if (!cohort.some((e) => e.uid === uid)) {
        cohort.push({
          uid,
          displayName: profile.displayName || 'Student',
          avatar: profile.avatar,
          totalXp: profile.totalXp || 0,
          level: profile.level || 1,
          streakDays: profile.streakDays || 0,
          lessonsCompletedCount: profile.lessonsCompletedCount || 0,
          leagueId: currentLeagueId,
          leagueWeekKey: prevWeek,
          leagueXp: prevWeekScore,
          finalsWins: existingFinalsWins,
          isPublic: !isAdminAcct,
        });
      }
      outcome = evaluateLeagueRollover(currentLeagueId, cohort, uid, prevWeekScore);
      nextLeagueId = outcome.nextLeagueId;
      if (outcome.earnedFinalsWin) {
        nextFinalsWins = Math.min(1000, existingFinalsWins + 1);
      }
    }

    const updatedProfile: UserProfile = {
      ...profile,
      leagueId: nextLeagueId,
      leagueWeekKey: currentWeek,
      leagueXp: nextLeagueXp,
      finalsWins: nextFinalsWins,
    };

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        leagueId: nextLeagueId,
        leagueWeekKey: currentWeek,
        leagueXp: nextLeagueXp,
        finalsWins: nextFinalsWins,
        updatedAt: serverTimestamp(),
      });

      if (!isAdminAcct) {
        const leaderRef = doc(db, 'leaderboard', uid);
        const leaderSnap = await getDocOfflineSafe(leaderRef).catch(() => null);
        if (leaderSnap?.exists()) {
          batch.update(leaderRef, {
            leagueId: nextLeagueId,
            leagueWeekKey: currentWeek,
            leagueXp: nextLeagueXp,
            finalsWins: nextFinalsWins,
            isPublic: false,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await awaitOfflineQueueableWrite(batch.commit(), `users/${uid}`);
    } catch {
      // Keep optimistic local update even if network is temporarily unavailable
    }

    await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
    saveProfileSnapshotLocally(uid, updatedProfile);
    emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });

    if (!isAdminAcct) {
      const lbSnap = await loadSnapshot<LeaderboardEntry[]>(SNAPSHOT_KEYS.leaderboard);
      if (lbSnap?.data) {
        const nextLb = lbSnap.data.filter(
          (entry) => entry.uid !== uid && hasJoinedLeagueWeek(entry, currentWeek)
        );
        await saveSnapshot(SNAPSHOT_KEYS.leaderboard, nextLb, lbSnap.maxUpdatedAtMs);
      }
    }

    return { updatedProfile, outcome };
  })().finally(() => {
    inFlightLeagueSyncByUid.delete(syncKey);
  });

  inFlightLeagueSyncByUid.set(syncKey, task);
  return task;
}

function extractTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof (val as { seconds?: number }).seconds === 'number') {
    return (val as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export function subscribeSummitAchievements(
  onData: (achievements: SummitAchievement[]) => void
) {
  const path = 'summitAchievements';
  const q = query(
    collection(db, 'summitAchievements'),
    where('isPublic', '==', true),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const fallbackNow = Date.now();
      const items = snap.docs.map((d) => {
        const raw = d.data() as SummitAchievement;
        const ms = extractTimestampMs(raw.createdAt) || fallbackNow;
        return {
          ...raw,
          schoolName: typeof raw.schoolName === 'string' ? raw.schoolName : '',
          createdAtMs: ms,
        };
      });
      items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchSummitAchievementsOnce(): Promise<SummitAchievement[]> {
  const path = 'summitAchievements';
  try {
    const snap = await getDocsOfflineSafe(
      query(collection(db, 'summitAchievements'), where('isPublic', '==', true), limit(40))
    );
    const fallbackNow = Date.now();
    const items = snap.docs
      .map((d) => {
        const raw = normalizeForSnapshot(d.data() as SummitAchievement);
        const ms = extractTimestampMs(raw.createdAt) || fallbackNow;
        return {
          ...raw,
          schoolName: typeof raw.schoolName === 'string' ? raw.schoolName : '',
          createdAtMs: ms,
        };
      })
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    await saveSnapshot(SNAPSHOT_KEYS.summitAchievements, items);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface ShareSummitAchievementInput {
  personName: string;
  className: string;
  schoolName: string;
  tries: number;
  topic: string;
  courseId: string;
  scorePercent: number;
  isPerfect: boolean;
}

export async function shareSummitAchievement(
  uid: string,
  input: ShareSummitAchievementInput
): Promise<SummitAchievement> {
  const cleanPerson = input.personName.trim().slice(0, 60);
  const cleanClass = input.className.trim().slice(0, 40);
  const cleanSchool = input.schoolName.trim().slice(0, 80);
  const cleanTopic = input.topic.trim().slice(0, 120);
  const cleanCourseId = input.courseId.trim().slice(0, 128);
  const safeTries = Math.max(1, Math.min(999, Math.round(Number(input.tries) || 1)));
  const safeScore = Math.max(0, Math.min(100, Math.round(Number(input.scorePercent) || 0)));

  if (!cleanPerson) {
    throw new Error('Please enter your name before sharing.');
  }
  if (!cleanClass) {
    throw new Error('Please enter your class before sharing.');
  }
  if (!cleanSchool) {
    throw new Error('Please enter your school before sharing.');
  }
  if (!cleanTopic) {
    throw new Error('Please enter a topic before sharing.');
  }
  if (!/^[a-zA-Z0-9_\-]+$/.test(cleanCourseId)) {
    throw new Error('Invalid chapter identifier.');
  }

  const id = makeSafeId('ach');
  const path = `summitAchievements/${id}`;
  const docRef = doc(db, 'summitAchievements', id);

  const payload = {
    id,
    uid,
    personName: cleanPerson,
    className: cleanClass,
    schoolName: cleanSchool,
    tries: safeTries,
    topic: cleanTopic,
    courseId: cleanCourseId,
    scorePercent: safeScore,
    isPerfect: Boolean(input.isPerfect),
    isPublic: true,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
    const createdAch: SummitAchievement = {
      ...payload,
      createdAtMs: Date.now(),
    };
    const existingSnap = await loadSnapshot<SummitAchievement[]>(SNAPSHOT_KEYS.summitAchievements);
    const updatedList = [createdAch, ...(existingSnap?.data || [])].slice(0, 40);
    await saveSnapshot(SNAPSHOT_KEYS.summitAchievements, updatedList);
    emitStoreEvent({ type: 'summitAchievements', items: updatedList });
    return createdAch;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSummitAchievement(achievementId: string): Promise<void> {
  const path = `summitAchievements/${achievementId}`;
  try {
    await deleteDoc(doc(db, 'summitAchievements', achievementId));
    const existingSnap = await loadSnapshot<SummitAchievement[]>(SNAPSHOT_KEYS.summitAchievements);
    if (existingSnap?.data) {
      const updatedList = existingSnap.data.filter((a) => a.id !== achievementId);
      await saveSnapshot(SNAPSHOT_KEYS.summitAchievements, updatedList);
      emitStoreEvent({ type: 'summitAchievements', items: updatedList });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getSummitAchievementById(
  achievementId: string
): Promise<SummitAchievement | null> {
  const cleanedId = achievementId.trim().slice(0, 128);
  if (!cleanedId || !/^[a-zA-Z0-9_\-]+$/.test(cleanedId)) {
    return null;
  }
  const path = `summitAchievements/${cleanedId}`;
  try {
    const snap = await getDoc(doc(db, 'summitAchievements', cleanedId));
    if (!snap.exists()) return null;
    const raw = snap.data() as SummitAchievement;
    return {
      ...raw,
      schoolName: typeof raw.schoolName === 'string' ? raw.schoolName : '',
      createdAtMs: extractTimestampMs(raw.createdAt) || Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface CreateChapterRequestInput {
  requesterName: string;
  chapterTitle: string;
  subject: string;
  notes: string;
  pdfFileName?: string;
  pdfSizeBytes?: number;
  pdfBase64?: string;
}

export const MAX_CHAPTER_REQUEST_PDF_BYTES = 450000;

export async function createChapterRequest(
  uid: string,
  input: CreateChapterRequestInput
): Promise<ChapterRequest> {
  const requesterName = input.requesterName.trim().slice(0, 80) || 'Student';
  const chapterTitle = input.chapterTitle.trim().slice(0, 160);
  const subject = (input.subject.trim() || 'General Studies').slice(0, 80);
  const notes = input.notes.trim().slice(0, 1000);

  if (chapterTitle.length < 2) {
    throw new Error('Please enter a chapter title (at least 2 characters).');
  }

  const hasPdfAttachment = Boolean(
    input.pdfFileName && input.pdfBase64 && (input.pdfSizeBytes || 0) > 0
  );

  if (hasPdfAttachment) {
    if ((input.pdfSizeBytes || 0) > MAX_CHAPTER_REQUEST_PDF_BYTES) {
      throw new Error(
        'PDF attachment must be 450 KB or smaller. Please attach a compressed PDF or describe the chapter in Notes.'
      );
    }
    if ((input.pdfBase64?.length || 0) > 640000) {
      throw new Error('Encoded PDF attachment exceeds size limit.');
    }
  }

  const id = makeSafeId('req');
  const path = `chapterRequests/${id}`;
  const docRef = doc(db, 'chapterRequests', id);

  const payload: Record<string, unknown> = {
    id,
    uid,
    requesterName,
    chapterTitle,
    subject,
    notes,
    hasPdfAttachment,
    status: 'pending' as ChapterRequestStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (hasPdfAttachment) {
    payload.pdfFileName = input.pdfFileName!.trim().slice(0, 160) || 'chapter.pdf';
    payload.pdfSizeBytes = Math.round(input.pdfSizeBytes!);
    payload.pdfBase64 = input.pdfBase64!;
  }

  try {
    await setDoc(docRef, payload);
    const createdReq: ChapterRequest = {
      id,
      uid,
      requesterName,
      chapterTitle,
      subject,
      notes,
      hasPdfAttachment,
      ...(hasPdfAttachment
        ? {
            pdfFileName: payload.pdfFileName as string,
            pdfSizeBytes: payload.pdfSizeBytes as number,
            pdfBase64: payload.pdfBase64 as string,
          }
        : {}),
      status: 'pending',
      createdAtMs: Date.now(),
    };
    const existingSnap = await loadSnapshot<ChapterRequest[]>(SNAPSHOT_KEYS.userRequests(uid));
    const updatedList = [createdReq, ...(existingSnap?.data || [])].slice(0, 40);
    await saveSnapshot(SNAPSHOT_KEYS.userRequests(uid), updatedList);
    emitStoreEvent({ type: 'chapterRequests', uid, items: updatedList });
    return createdReq;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserChapterRequests(
  uid: string,
  onData: (requests: ChapterRequest[]) => void
) {
  const path = 'chapterRequests';
  const q = query(collection(db, 'chapterRequests'), where('uid', '==', uid), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const fallbackNow = Date.now();
      const items = snap.docs.map((d) => {
        const raw = d.data() as ChapterRequest;
        return {
          ...raw,
          createdAtMs: extractTimestampMs(raw.createdAt) || fallbackNow,
        };
      });
      items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchChapterRequestsOnce(
  uid: string,
  isAdmin: boolean
): Promise<{ items: ChapterRequest[]; maxUpdatedAtMs: number }> {
  const path = 'chapterRequests';
  try {
    const q = isAdmin
      ? query(collection(db, 'chapterRequests'), limit(80))
      : query(collection(db, 'chapterRequests'), where('uid', '==', uid), limit(40));
    const snap = await getDocsOfflineSafe(q);
    const fallbackNow = Date.now();
    const items = snap.docs
      .map((d) => {
        const raw = normalizeForSnapshot(d.data() as ChapterRequest);
        return {
          ...raw,
          createdAtMs: extractTimestampMs(raw.createdAt) || fallbackNow,
        };
      })
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    const maxUpdatedAtMs = getMaxUpdatedAtMs(items);
    await saveSnapshot(
      isAdmin ? SNAPSHOT_KEYS.adminRequests : SNAPSHOT_KEYS.userRequests(uid),
      items,
      maxUpdatedAtMs
    );
    return { items, maxUpdatedAtMs };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeAdminRequestsDelta(
  sinceMs: number,
  onDeltas: (requests: ChapterRequest[]) => void
) {
  const path = 'chapterRequests';
  const q =
    sinceMs > 0
      ? query(
          collection(db, 'chapterRequests'),
          where('updatedAt', '>', Timestamp.fromMillis(sinceMs + 1)),
          limit(80)
        )
      : query(collection(db, 'chapterRequests'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const fallbackNow = Date.now();
      const items = snap.docs.map((d) => {
        const raw = d.data({ serverTimestamps: 'estimate' }) as ChapterRequest;
        return {
          ...raw,
          createdAtMs: extractTimestampMs(raw.createdAt) || fallbackNow,
        };
      });
      onDeltas(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function updateChapterRequestStatus(
  requestId: string,
  status: ChapterRequestStatus,
  adminNote?: string
): Promise<void> {
  const path = `chapterRequests/${requestId}`;
  try {
    const updatePayload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (typeof adminNote === 'string') {
      updatePayload.adminNote = adminNote.trim().slice(0, 400);
    }
    await updateDoc(doc(db, 'chapterRequests', requestId), updatePayload);
    const adminSnap = await loadSnapshot<ChapterRequest[]>(SNAPSHOT_KEYS.adminRequests);
    if (adminSnap?.data) {
      const updatedList = adminSnap.data.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status,
              ...(typeof adminNote === 'string' ? { adminNote: adminNote.trim().slice(0, 400) } : {}),
            }
          : r
      );
      await saveSnapshot(SNAPSHOT_KEYS.adminRequests, updatedList, adminSnap.maxUpdatedAtMs);
      emitStoreEvent({ type: 'chapterRequests', items: updatedList });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChapterRequest(requestId: string): Promise<void> {
  const path = `chapterRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'chapterRequests', requestId));
    const adminSnap = await loadSnapshot<ChapterRequest[]>(SNAPSHOT_KEYS.adminRequests);
    if (adminSnap?.data) {
      const updatedList = adminSnap.data.filter((r) => r.id !== requestId);
      await saveSnapshot(SNAPSHOT_KEYS.adminRequests, updatedList, adminSnap.maxUpdatedAtMs);
      emitStoreEvent({ type: 'chapterRequests', items: updatedList });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateContentReportInput {
  reporterName: string;
  courseId: string;
  courseTitle: string;
  subject: string;
  sectionType: AiContentSectionType;
  itemLabel: string;
  contentSnapshot: string;
  lessonId?: string;
  itemId?: string;
  itemIndex?: number;
  reasonCategory: ContentReportReasonCategory;
  details: string;
}

export async function createContentReport(
  uid: string,
  input: CreateContentReportInput
): Promise<ContentReport> {
  const reporterName = input.reporterName.trim().slice(0, 80) || 'Student';
  const courseId = input.courseId.trim().slice(0, 128);
  const courseTitle = (input.courseTitle.trim() || 'Study Chapter').slice(0, 160);
  const subject = (input.subject.trim() || 'General Studies').slice(0, 80);
  const itemLabel = (input.itemLabel.trim() || 'AI Content Item').slice(0, 200);
  const contentSnapshot = (input.contentSnapshot.trim() || itemLabel).slice(0, 1500);
  const details = input.details.trim().slice(0, 1000);

  if (!/^[a-zA-Z0-9_\-]+$/.test(courseId)) {
    throw new Error('Invalid chapter reference.');
  }

  const id = makeSafeId('rep');
  const path = `contentReports/${id}`;
  const docRef = doc(db, 'contentReports', id);

  const payload: Record<string, unknown> = {
    id,
    uid,
    reporterName,
    courseId,
    courseTitle,
    subject,
    sectionType: input.sectionType,
    itemLabel,
    contentSnapshot,
    reasonCategory: input.reasonCategory,
    details,
    status: 'pending' as ContentReportStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof input.lessonId === 'string' && input.lessonId.trim()) {
    payload.lessonId = input.lessonId.trim().slice(0, 128);
  }
  if (typeof input.itemId === 'string' && input.itemId.trim()) {
    payload.itemId = input.itemId.trim().slice(0, 128);
  }
  if (
    typeof input.itemIndex === 'number' &&
    Number.isInteger(input.itemIndex) &&
    input.itemIndex >= 0 &&
    input.itemIndex <= 500
  ) {
    payload.itemIndex = input.itemIndex;
  }

  try {
    await setDoc(docRef, payload);
    const createdReport: ContentReport = {
      id,
      uid,
      reporterName,
      courseId,
      courseTitle,
      subject,
      sectionType: input.sectionType,
      itemLabel,
      contentSnapshot,
      ...(payload.lessonId ? { lessonId: payload.lessonId as string } : {}),
      ...(payload.itemId ? { itemId: payload.itemId as string } : {}),
      ...(typeof payload.itemIndex === 'number' ? { itemIndex: payload.itemIndex } : {}),
      reasonCategory: input.reasonCategory,
      details,
      status: 'pending',
      createdAtMs: Date.now(),
    };
    const existingSnap = await loadSnapshot<ContentReport[]>(
      SNAPSHOT_KEYS.userContentReports(uid)
    );
    const updatedList = [createdReport, ...(existingSnap?.data || [])].slice(0, 60);
    await saveSnapshot(SNAPSHOT_KEYS.userContentReports(uid), updatedList);
    emitStoreEvent({ type: 'contentReports', uid, items: updatedList });
    return createdReport;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchContentReportsOnce(
  uid: string,
  isAdmin: boolean
): Promise<{ items: ContentReport[]; maxUpdatedAtMs: number }> {
  const path = 'contentReports';
  try {
    const q = isAdmin
      ? query(collection(db, 'contentReports'), limit(120))
      : query(collection(db, 'contentReports'), where('uid', '==', uid), limit(60));
    const snap = await getDocsOfflineSafe(q);
    const fallbackNow = Date.now();
    const items = snap.docs
      .map((d) => {
        const raw = normalizeForSnapshot(d.data() as ContentReport);
        return {
          ...raw,
          createdAtMs: extractTimestampMs(raw.createdAt) || fallbackNow,
        };
      })
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    const maxUpdatedAtMs = getMaxUpdatedAtMs(items);
    await saveSnapshot(
      isAdmin ? SNAPSHOT_KEYS.adminContentReports : SNAPSHOT_KEYS.userContentReports(uid),
      items,
      maxUpdatedAtMs
    );
    return { items, maxUpdatedAtMs };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeAdminContentReportsDelta(
  sinceMs: number,
  onDeltas: (reports: ContentReport[]) => void
) {
  const path = 'contentReports';
  const q =
    sinceMs > 0
      ? query(
          collection(db, 'contentReports'),
          where('updatedAt', '>', Timestamp.fromMillis(sinceMs + 1)),
          limit(120)
        )
      : query(collection(db, 'contentReports'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const fallbackNow = Date.now();
      const items = snap.docs.map((d) => {
        const raw = d.data({ serverTimestamps: 'estimate' }) as ContentReport;
        return {
          ...raw,
          createdAtMs: extractTimestampMs(raw.createdAt) || fallbackNow,
        };
      });
      onDeltas(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function updateContentReportStatus(
  reportId: string,
  status: ContentReportStatus,
  adminNote?: string
): Promise<void> {
  const path = `contentReports/${reportId}`;
  try {
    const updatePayload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (typeof adminNote === 'string') {
      updatePayload.adminNote = adminNote.trim().slice(0, 400);
    }
    await updateDoc(doc(db, 'contentReports', reportId), updatePayload);
    const adminSnap = await loadSnapshot<ContentReport[]>(SNAPSHOT_KEYS.adminContentReports);
    if (adminSnap?.data) {
      const updatedList = adminSnap.data.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status,
              ...(typeof adminNote === 'string' ? { adminNote: adminNote.trim().slice(0, 400) } : {}),
            }
          : r
      );
      await saveSnapshot(SNAPSHOT_KEYS.adminContentReports, updatedList, adminSnap.maxUpdatedAtMs);
      emitStoreEvent({ type: 'contentReports', items: updatedList });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteContentReport(reportId: string): Promise<void> {
  const path = `contentReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'contentReports', reportId));
    const adminSnap = await loadSnapshot<ContentReport[]>(SNAPSHOT_KEYS.adminContentReports);
    if (adminSnap?.data) {
      const updatedList = adminSnap.data.filter((r) => r.id !== reportId);
      await saveSnapshot(SNAPSHOT_KEYS.adminContentReports, updatedList, adminSnap.maxUpdatedAtMs);
      emitStoreEvent({ type: 'contentReports', items: updatedList });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateCourseAiContent(
  course: StudyCourse,
  patch: {
    summary?: CourseSummary;
    keyConcepts?: KeyConcept[];
    studyGuide?: StudyGuide;
    practiceQuiz?: PracticeQuestion[];
    gamifiedCourse?: GamifiedCourse;
    flashcardDrafts?: GeneratedFlashcardDraft[];
  }
): Promise<StudyCourse> {
  const coursePath = `courses/${course.id}`;
  const updatePayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.summary) updatePayload.summary = patch.summary;
  if (patch.keyConcepts) updatePayload.keyConcepts = patch.keyConcepts.slice(0, 30);
  if (patch.studyGuide) updatePayload.studyGuide = patch.studyGuide;
  if (patch.practiceQuiz) updatePayload.practiceQuiz = patch.practiceQuiz.slice(0, 30);
  if (patch.gamifiedCourse) updatePayload.gamifiedCourse = patch.gamifiedCourse;
  if (patch.flashcardDrafts) updatePayload.flashcardDrafts = patch.flashcardDrafts.slice(0, 60);

  try {
    await updateDoc(doc(db, 'courses', course.id), updatePayload);
    const updatedCourse: StudyCourse = {
      ...course,
      ...(patch.summary ? { summary: patch.summary } : {}),
      ...(patch.keyConcepts ? { keyConcepts: patch.keyConcepts.slice(0, 30) } : {}),
      ...(patch.studyGuide ? { studyGuide: patch.studyGuide } : {}),
      ...(patch.practiceQuiz ? { practiceQuiz: patch.practiceQuiz.slice(0, 30) } : {}),
      ...(patch.gamifiedCourse ? { gamifiedCourse: patch.gamifiedCourse } : {}),
      ...(patch.flashcardDrafts ? { flashcardDrafts: patch.flashcardDrafts.slice(0, 60) } : {}),
      updatedAt: makeLocalTimestampObj(),
    };
    await upsertCourseInLocalSnapshotAndEmit(updatedCourse);
    return updatedCourse;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, coursePath);
  }
}

export async function saveTranslatedSharedCourseContent(
  course: StudyCourse,
  translated: {
    title: string;
    subject: string;
    summary: CourseSummary;
    keyConcepts: KeyConcept[];
    studyGuide: StudyGuide;
    practiceQuiz: PracticeQuestion[];
    gamifiedCourse: GamifiedCourse;
    flashcardDrafts: GeneratedFlashcardDraft[];
  }
): Promise<StudyCourse> {
  const coursePath = `courses/${course.id}`;
  const cleanedTitle = translated.title.trim().slice(0, 160) || course.title;
  const cleanedSubject = (translated.subject.trim() || course.subject || 'General Studies').slice(0, 80);
  const cleanedConcepts = (translated.keyConcepts || []).slice(0, 30);
  const cleanedQuiz = (translated.practiceQuiz || []).slice(0, 30);
  const cleanedDrafts = (translated.flashcardDrafts || []).slice(0, 60).map((d, idx) => ({
    id: String(d.id || `fc_${idx + 1}`).slice(0, 80),
    front: String(d.front || 'Prompt').trim().slice(0, 600) || 'Prompt',
    back: String(d.back || 'Answer').trim().slice(0, 1200) || 'Answer',
    hint: String(d.hint || '').trim().slice(0, 400),
    conceptTag: String(d.conceptTag || '').trim().slice(0, 80),
  }));

  const updatePayload: Record<string, unknown> = {
    title: cleanedTitle,
    subject: cleanedSubject,
    summary: translated.summary,
    keyConcepts: cleanedConcepts,
    studyGuide: translated.studyGuide,
    practiceQuiz: cleanedQuiz,
    gamifiedCourse: translated.gamifiedCourse,
    flashcardDrafts: cleanedDrafts,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'courses', course.id), updatePayload);
    const updatedCourse: StudyCourse = {
      ...course,
      title: cleanedTitle,
      subject: cleanedSubject,
      summary: translated.summary,
      keyConcepts: cleanedConcepts,
      studyGuide: translated.studyGuide,
      practiceQuiz: cleanedQuiz,
      gamifiedCourse: translated.gamifiedCourse,
      flashcardDrafts: cleanedDrafts,
      updatedAt: makeLocalTimestampObj(),
    };
    await upsertCourseInLocalSnapshotAndEmit(updatedCourse);
    return updatedCourse;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, coursePath);
  }
}

export async function saveRegeneratedSharedCourseContent(
  course: StudyCourse,
  regenerated: {
    title?: string;
    subject?: string;
    difficulty?: DifficultyLevel;
    estimatedMinutes?: number;
    summary: CourseSummary;
    keyConcepts: KeyConcept[];
    studyGuide: StudyGuide;
    practiceQuiz: PracticeQuestion[];
    gamifiedCourse: GamifiedCourse;
    flashcards?: GeneratedFlashcardDraft[];
    flashcardDrafts?: GeneratedFlashcardDraft[];
  },
  options?: {
    sourceFileName?: string;
  }
): Promise<StudyCourse> {
  const coursePath = `courses/${course.id}`;
  const cleanedTitle = (regenerated.title || '').trim().slice(0, 160) || course.title;
  const cleanedDifficulty: DifficultyLevel =
    regenerated.difficulty === 'Introductory' ||
    regenerated.difficulty === 'Intermediate' ||
    regenerated.difficulty === 'Advanced'
      ? regenerated.difficulty
      : course.difficulty;
  const cleanedMinutes = Math.max(
    1,
    Math.min(2000, Math.round(Number(regenerated.estimatedMinutes) || course.estimatedMinutes || 20))
  );
  const cleanedSourceFileName = (options?.sourceFileName || '').trim().slice(0, 200) || course.sourceFileName;
  const cleanedConcepts = (regenerated.keyConcepts || []).slice(0, 30);
  const cleanedQuiz = (regenerated.practiceQuiz || []).slice(0, 30);
  const rawDrafts = regenerated.flashcardDrafts || regenerated.flashcards || [];
  const cleanedDrafts = rawDrafts.slice(0, 60).map((d, idx) => ({
    id: String(d.id || `fc_${idx + 1}`).slice(0, 80),
    front: String(d.front || 'Prompt').trim().slice(0, 600) || 'Prompt',
    back: String(d.back || 'Answer').trim().slice(0, 1200) || 'Answer',
    hint: String(d.hint || '').trim().slice(0, 400),
    conceptTag: String(d.conceptTag || '').trim().slice(0, 80),
  }));

  const updatePayload: Record<string, unknown> = {
    title: cleanedTitle,
    difficulty: cleanedDifficulty,
    estimatedMinutes: cleanedMinutes,
    sourceFileName: cleanedSourceFileName,
    summary: regenerated.summary,
    keyConcepts: cleanedConcepts,
    studyGuide: regenerated.studyGuide,
    practiceQuiz: cleanedQuiz,
    gamifiedCourse: regenerated.gamifiedCourse,
    flashcardDrafts: cleanedDrafts,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'courses', course.id), updatePayload);
    const updatedCourse: StudyCourse = {
      ...course,
      title: cleanedTitle,
      difficulty: cleanedDifficulty,
      estimatedMinutes: cleanedMinutes,
      sourceFileName: cleanedSourceFileName,
      summary: regenerated.summary,
      keyConcepts: cleanedConcepts,
      studyGuide: regenerated.studyGuide,
      practiceQuiz: cleanedQuiz,
      gamifiedCourse: regenerated.gamifiedCourse,
      flashcardDrafts: cleanedDrafts,
      updatedAt: makeLocalTimestampObj(),
    };
    await upsertCourseInLocalSnapshotAndEmit(updatedCourse);
    return updatedCourse;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, coursePath);
  }
}

export async function updateAdminFlashcardText(
  uid: string,
  card: Flashcard,
  updates: { front: string; back: string; hint: string; conceptTag: string }
): Promise<Flashcard> {
  const cardPath = `users/${uid}/flashcards/${card.id}`;
  const cleanFront = updates.front.trim().slice(0, 600) || card.front;
  const cleanBack = updates.back.trim().slice(0, 1200) || card.back;
  const cleanHint = updates.hint.trim().slice(0, 400);
  const cleanTag = updates.conceptTag.trim().slice(0, 80);

  try {
    await updateDoc(doc(db, 'users', uid, 'flashcards', card.id), {
      front: cleanFront,
      back: cleanBack,
      hint: cleanHint,
      conceptTag: cleanTag,
      updatedAt: serverTimestamp(),
    });
    const updatedCard: Flashcard = {
      ...card,
      front: cleanFront,
      back: cleanBack,
      hint: cleanHint,
      conceptTag: cleanTag,
      updatedAt: makeLocalTimestampObj(),
    };
    const snap = await loadSnapshot<Flashcard[]>(SNAPSHOT_KEYS.userFlashcards(uid));
    if (snap?.data) {
      const nextCards = snap.data.map((c) => (c.id === card.id ? updatedCard : c));
      await saveSnapshot(SNAPSHOT_KEYS.userFlashcards(uid), nextCards, snap.maxUpdatedAtMs);
    }
    emitStoreEvent({ type: 'flashcard', uid, card: updatedCard });
    return updatedCard;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, cardPath);
  }
}

/**
 * Automatically migrates any legacy courses uploaded by the admin under users/{adminUid}/courses
 * into the shared /courses and /folders collections once per device (guarded by localStorage sentinel).
 */
export async function migrateAdminLegacyCourses(user: User): Promise<void> {
  if (!isAdminUser(user)) return;
  const uid = user.uid;
  const sentinelKey = `summitpath_legacy_migrated_${uid}`;
  try {
    if (typeof window !== 'undefined' && window.localStorage.getItem(sentinelKey) === '1') {
      return;
    }
  } catch {
    // ignore storage errors
  }

  try {
    const legacyCoursesSnap = await getDocs(
      query(collection(db, 'users', uid, 'courses'), where('uid', '==', uid))
    );
    if (legacyCoursesSnap.empty) {
      try {
        window.localStorage.setItem(sentinelKey, '1');
      } catch {
        // ignore
      }
      return;
    }

    const [legacyCardsSnap, sharedCoursesSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'flashcards'), where('uid', '==', uid))),
      getDocs(collection(db, 'courses')),
    ]);

    const existingSharedCourseIds = new Set(sharedCoursesSnap.docs.map((d) => d.id));

    const cardsByCourse = new Map<string, GeneratedFlashcardDraft[]>();
    legacyCardsSnap.docs.forEach((d) => {
      const card = d.data() as Flashcard;
      const list = cardsByCourse.get(card.courseId) || [];
      list.push({
        id: card.id,
        front: card.front,
        back: card.back,
        hint: card.hint || '',
        conceptTag: card.conceptTag || '',
      });
      cardsByCourse.set(card.courseId, list);
    });

    for (const legacyDoc of legacyCoursesSnap.docs) {
      const data = legacyDoc.data() as StudyCourse;
      const courseId = data.id || legacyDoc.id;
      const subjectName = String(data.subject || 'General Studies').trim() || 'General Studies';

      if (!existingSharedCourseIds.has(courseId)) {
        const drafts = (cardsByCourse.get(courseId) || []).slice(0, 60).map((draft, idx) => ({
          id: String(draft.id || `fc_${idx + 1}`).slice(0, 80),
          front: String(draft.front || 'Concept').slice(0, 600),
          back: String(draft.back || 'Answer').slice(0, 1200),
          hint: String(draft.hint || '').slice(0, 400),
          conceptTag: String(draft.conceptTag || '').slice(0, 80),
        }));

        const batch = writeBatch(db);
        batch.set(doc(db, 'courses', courseId), {
          id: courseId,
          uid,
          title: String(data.title || 'Untitled Chapter').slice(0, 160),
          subject: subjectName.slice(0, 80),
          difficulty: data.difficulty || 'Intermediate',
          estimatedMinutes: Number(data.estimatedMinutes) || 15,
          sourceFileName: String(data.sourceFileName || 'Chapter.pdf').slice(0, 200),
          summary: data.summary || { overview: '', sectionSummaries: [] },
          keyConcepts: Array.isArray(data.keyConcepts) ? data.keyConcepts.slice(0, 30) : [],
          studyGuide: data.studyGuide || { objectives: [], activeRecallPrompts: [], commonPitfalls: [] },
          practiceQuiz: Array.isArray(data.practiceQuiz) ? data.practiceQuiz.slice(0, 30) : [],
          gamifiedCourse: data.gamifiedCourse || { enabled: false, courseTitle: '', mascotIntro: '', lessons: [] },
          flashcardDrafts: drafts,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const completedLessonIds = Array.isArray(data.completedLessonIds)
          ? data.completedLessonIds.slice(0, 50)
          : [];
        const practiceQuizBestScore = Number(data.practiceQuizBestScore) || 0;
        const earnedXp = Number(data.earnedXp) || 0;

        if (completedLessonIds.length > 0 || practiceQuizBestScore > 0 || earnedXp > 0) {
          batch.set(doc(db, 'users', uid, 'courseProgress', courseId), {
            courseId,
            uid,
            completedLessonIds,
            practiceQuizBestScore,
            earnedXp,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    }
    try {
      window.localStorage.setItem(sentinelKey, '1');
    } catch {
      // ignore
    }
  } catch (err) {
    console.warn('Admin legacy course migration skipped or partial:', err);
  }
}

/**
 * Ensures the signed-in student has personal SM-2 flashcard copies for every accessible shared course.
 */
export async function ensureUserFlashcardsForCourses(
  uid: string,
  courses: StudyCourse[],
  existingFlashcards: Flashcard[]
): Promise<Flashcard[]> {
  const existingCourseIds = new Set(existingFlashcards.map((c) => c.courseId));
  const cardsToCreate: Array<{ refPath: string; id: string; data: Record<string, unknown>; localCard: Flashcard }> = [];
  const now = Date.now();

  for (const course of courses) {
    if (existingCourseIds.has(course.id)) continue;

    let drafts: GeneratedFlashcardDraft[] = Array.isArray(course.flashcardDrafts)
      ? course.flashcardDrafts
      : [];

    if (drafts.length === 0 && Array.isArray(course.keyConcepts) && course.keyConcepts.length > 0) {
      drafts = course.keyConcepts.slice(0, 12).map((kc, idx) => ({
        id: `auto_${idx + 1}`,
        front: `Explain ${kc.title}`,
        back: kc.explanation || kc.intuition || kc.formulaOrRule || kc.title,
        hint: kc.formulaOrRule || kc.intuition || '',
        conceptTag: kc.title.slice(0, 80),
      }));
    }

    drafts.slice(0, 60).forEach((draft, idx) => {
      const cardId = `${course.id}_fc_${idx + 1}`;
      const baseFields = {
        id: cardId,
        uid,
        courseId: course.id,
        courseTitle: String(course.title || 'Chapter').slice(0, 160),
        front: String(draft.front || 'Prompt').slice(0, 600) || 'Prompt',
        back: String(draft.back || 'Answer').slice(0, 1200) || 'Answer',
        hint: String(draft.hint || '').slice(0, 400),
        conceptTag: String(draft.conceptTag || '').slice(0, 80),
        easeFactor: 2.5,
        interval: 0,
        repetitions: 0,
        nextReviewAt: now,
        lastReviewedAt: 0,
        masteryLevel: 'new' as const,
      };
      cardsToCreate.push({
        refPath: cardId,
        id: cardId,
        data: {
          ...baseFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        localCard: baseFields,
      });
    });
  }

  if (cardsToCreate.length === 0) return [];

  try {
    const chunkSize = 250;
    for (let i = 0; i < cardsToCreate.length; i += chunkSize) {
      const batch = writeBatch(db);
      cardsToCreate.slice(i, i + chunkSize).forEach((item) => {
        batch.set(doc(db, 'users', uid, 'flashcards', item.id), item.data);
      });
      await awaitOfflineQueueableWrite(batch.commit(), `users/${uid}/flashcards`);
    }
    const createdCards = cardsToCreate.map((c) => c.localCard);
    const existingSnap = await loadSnapshot<Flashcard[]>(SNAPSHOT_KEYS.userFlashcards(uid));
    const existingList = existingSnap?.data || existingFlashcards;
    const byId = new Map<string, Flashcard>();
    existingList.forEach((c) => byId.set(c.id, c));
    createdCards.forEach((c) => byId.set(c.id, c));
    const merged = Array.from(byId.values()).sort((a, b) => a.nextReviewAt - b.nextReviewAt);
    await saveSnapshot(SNAPSHOT_KEYS.userFlashcards(uid), merged);
    return createdCards;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/flashcards`);
  }
}

export async function syncUserFlashcardsWithCourseDrafts(
  uid: string,
  courses: StudyCourse[],
  existingFlashcards: Flashcard[]
): Promise<Flashcard[]> {
  if (!uid || courses.length === 0 || existingFlashcards.length === 0) return [];

  const cardById = new Map<string, Flashcard>();
  existingFlashcards.forEach((c) => cardById.set(c.id, c));

  const updates: Array<{ id: string; patch: Record<string, unknown>; updatedCard: Flashcard }> = [];

  for (const course of courses) {
    const drafts = Array.isArray(course.flashcardDrafts) ? course.flashcardDrafts.slice(0, 60) : [];
    if (drafts.length === 0) continue;
    const targetTitle = String(course.title || 'Chapter').trim().slice(0, 160) || 'Chapter';

    drafts.forEach((draft, idx) => {
      const cardId = `${course.id}_fc_${idx + 1}`;
      const existing = cardById.get(cardId);
      if (!existing) return;

      const nextFront = String(draft.front || existing.front || 'Prompt').trim().slice(0, 600) || 'Prompt';
      const nextBack = String(draft.back || existing.back || 'Answer').trim().slice(0, 1200) || 'Answer';
      const nextHint = String(draft.hint || '').trim().slice(0, 400);
      const nextTag = String(draft.conceptTag || '').trim().slice(0, 80);

      if (
        existing.courseTitle === targetTitle &&
        existing.front === nextFront &&
        existing.back === nextBack &&
        (existing.hint || '') === nextHint &&
        (existing.conceptTag || '') === nextTag
      ) {
        return;
      }

      const updatedCard: Flashcard = {
        ...existing,
        courseTitle: targetTitle,
        front: nextFront,
        back: nextBack,
        hint: nextHint,
        conceptTag: nextTag,
        updatedAt: makeLocalTimestampObj(),
      };
      updates.push({
        id: cardId,
        patch: {
          courseTitle: targetTitle,
          front: nextFront,
          back: nextBack,
          hint: nextHint,
          conceptTag: nextTag,
          updatedAt: serverTimestamp(),
        },
        updatedCard,
      });
    });
  }

  if (updates.length === 0) return [];

  try {
    const chunkSize = 250;
    for (let i = 0; i < updates.length; i += chunkSize) {
      const batch = writeBatch(db);
      updates.slice(i, i + chunkSize).forEach((item) => {
        batch.update(doc(db, 'users', uid, 'flashcards', item.id), item.patch);
      });
      await awaitOfflineQueueableWrite(batch.commit(), `users/${uid}/flashcards`);
    }
    const updatedCards = updates.map((u) => u.updatedCard);
    const existingSnap = await loadSnapshot<Flashcard[]>(SNAPSHOT_KEYS.userFlashcards(uid));
    const baseList = existingSnap?.data || existingFlashcards;
    const mergedMap = new Map<string, Flashcard>();
    baseList.forEach((c) => mergedMap.set(c.id, c));
    updatedCards.forEach((c) => mergedMap.set(c.id, c));
    await saveSnapshot(
      SNAPSHOT_KEYS.userFlashcards(uid),
      Array.from(mergedMap.values()).sort((a, b) => a.nextReviewAt - b.nextReviewAt)
    );
    return updatedCards;
  } catch (error) {
    console.warn('Non-blocking flashcard draft translation sync skipped:', error);
    return [];
  }
}

async function getFoldersForLookup(): Promise<StudyFolder[]> {
  const adminSnap = await loadSnapshot<StudyFolder[]>(SNAPSHOT_KEYS.adminSharedFolders);
  if (adminSnap && adminSnap.data.length > 0) {
    return adminSnap.data;
  }
  const idbSnap = await loadSnapshot<StudyFolder[]>(SNAPSHOT_KEYS.sharedFolders);
  if (idbSnap && idbSnap.data.length > 0) {
    return idbSnap.data;
  }
  try {
    const cacheSnap = await getDocsFromCache(collection(db, 'folders'));
    if (!cacheSnap.empty) {
      return cacheSnap.docs.map((d) => d.data() as StudyFolder);
    }
  } catch {
    // ignore cache miss
  }
  const serverSnap = await getDocs(collection(db, 'folders'));
  return serverSnap.docs.map((d) => d.data() as StudyFolder);
}

export async function saveGeneratedCourse(
  uid: string,
  payload: GeneratedStudyPayload,
  sourceFileName: string,
  preferredSubject?: string,
  preferredFolderId?: string | null,
  preferredIsReleased = true
): Promise<string> {
  const courseId = makeSafeId('course');
  const coursePath = `courses/${courseId}`;
  const subjectName = (preferredSubject?.trim() || payload.subject.trim() || 'General Studies').slice(0, 80);

  try {
    const existingFolders = await getFoldersForLookup();
    const matchingFolder = preferredFolderId
      ? existingFolders.find((d) => d.id === preferredFolderId) ||
        existingFolders.find(
          (d) => String(d.name || '').trim().toLowerCase() === subjectName.toLowerCase()
        )
      : existingFolders.find(
          (d) => String(d.name || '').trim().toLowerCase() === subjectName.toLowerCase()
        );

    const assignedFolderId = matchingFolder ? matchingFolder.id : preferredFolderId || null;

    const batch = writeBatch(db);
    const courseRef = doc(db, 'courses', courseId);

    const flashcardDrafts = (payload.flashcards || []).slice(0, 60).map((draft, idx) => ({
      id: String(draft.id || `fc_${idx + 1}`).slice(0, 80),
      front: String(draft.front || 'Prompt').slice(0, 600),
      back: String(draft.back || 'Answer').slice(0, 1200),
      hint: String(draft.hint || '').slice(0, 400),
      conceptTag: String(draft.conceptTag || '').slice(0, 80),
    }));

    const courseDoc: Record<string, any> = {
      id: courseId,
      uid,
      title: payload.title.slice(0, 160),
      subject: subjectName,
      difficulty: payload.difficulty,
      estimatedMinutes: payload.estimatedMinutes,
      sourceFileName: sourceFileName.slice(0, 200),
      summary: payload.summary,
      keyConcepts: payload.keyConcepts.slice(0, 30),
      studyGuide: payload.studyGuide,
      practiceQuiz: payload.practiceQuiz.slice(0, 30),
      gamifiedCourse: payload.gamifiedCourse,
      flashcardDrafts,
      isReleased: preferredIsReleased,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (assignedFolderId) {
      courseDoc.folderId = assignedFolderId;
    }

    batch.set(courseRef, courseDoc);

    let autoCreatedFolder: StudyFolder | null = null;
    if (!matchingFolder && !preferredFolderId) {
      const folderId = makeSafeId('folder');
      removeDeletedFolderName(subjectName);
      batch.set(doc(db, 'folders', folderId), {
        id: folderId,
        uid,
        name: subjectName,
        description: '',
        isReleased: preferredIsReleased,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      courseDoc.folderId = folderId;
      const nowTs = makeLocalTimestampObj();
      autoCreatedFolder = {
        id: folderId,
        uid,
        name: subjectName,
        description: '',
        isReleased: preferredIsReleased,
        createdAt: nowTs,
        updatedAt: nowTs,
      };
    }

    const now = Date.now();
    flashcardDrafts.forEach((draft, idx) => {
      const cardId = `${courseId}_fc_${idx + 1}`;
      const cardRef = doc(db, 'users', uid, 'flashcards', cardId);
      batch.set(cardRef, {
        id: cardId,
        uid,
        courseId,
        courseTitle: payload.title.slice(0, 160),
        front: draft.front,
        back: draft.back,
        hint: draft.hint,
        conceptTag: draft.conceptTag,
        easeFactor: 2.5,
        interval: 0,
        repetitions: 0,
        nextReviewAt: now,
        lastReviewedAt: 0,
        masteryLevel: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    if (autoCreatedFolder) {
      await upsertFolderInLocalSnapshotAndEmit(autoCreatedFolder);
    }
    const localCourseTs = makeLocalTimestampObj();
    await upsertCourseInLocalSnapshotAndEmit({
      id: courseId,
      uid,
      title: payload.title.slice(0, 160),
      subject: subjectName,
      folderId: courseDoc.folderId || null,
      difficulty: payload.difficulty,
      estimatedMinutes: payload.estimatedMinutes,
      sourceFileName: sourceFileName.slice(0, 200),
      summary: payload.summary,
      keyConcepts: payload.keyConcepts.slice(0, 30),
      studyGuide: payload.studyGuide,
      practiceQuiz: payload.practiceQuiz.slice(0, 30),
      gamifiedCourse: payload.gamifiedCourse,
      flashcardDrafts,
      isReleased: preferredIsReleased,
      completedLessonIds: [],
      practiceQuizBestScore: 0,
      earnedXp: 0,
      createdAt: localCourseTs,
      updatedAt: localCourseTs,
    });
    return courseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, coursePath);
  }
}

export async function updateSharedCourseMetadata(
  uid: string,
  course: StudyCourse,
  updates: {
    title: string;
    subject: string;
    difficulty: DifficultyLevel;
    estimatedMinutes: number;
    sourceFileName: string;
    overview: string;
    bannerText?: string;
    bannerColor?: BannerColorKey;
    isReleased?: boolean;
  }
): Promise<void> {
  const coursePath = `courses/${course.id}`;
  const cleanedTitle = updates.title.trim().slice(0, 160);
  const cleanedSubject = (updates.subject.trim() || 'General Studies').slice(0, 80);
  const cleanedFileName = (updates.sourceFileName.trim() || course.sourceFileName).slice(0, 200);
  const cleanedMinutes = Math.min(2000, Math.max(1, Math.round(Number(updates.estimatedMinutes) || 15)));
  const cleanedBannerText = sanitizeBannerText(updates.bannerText);
  const cleanedBannerColor = normalizeBannerColor(updates.bannerColor || course.bannerColor);

  if (!cleanedTitle) {
    throw new Error('Chapter title cannot be empty.');
  }

  try {
    const existingFolders = await getFoldersForLookup();
    const matchingFolder = existingFolders.find(
      (d) => String(d.name || '').trim().toLowerCase() === cleanedSubject.toLowerCase()
    );

    const batch = writeBatch(db);
    const coursePatch: Record<string, any> = {
      title: cleanedTitle,
      subject: cleanedSubject,
      difficulty: updates.difficulty,
      estimatedMinutes: cleanedMinutes,
      sourceFileName: cleanedFileName,
      summary: {
        ...course.summary,
        overview: updates.overview.trim(),
      },
      updatedAt: serverTimestamp(),
    };
    if (updates.bannerText !== undefined) {
      coursePatch.bannerText = cleanedBannerText;
      coursePatch.bannerColor = cleanedBannerColor;
    }
    if (typeof updates.isReleased === 'boolean') {
      coursePatch.isReleased = updates.isReleased;
    }

    batch.update(doc(db, 'courses', course.id), coursePatch);

    let autoCreatedFolder: StudyFolder | null = null;
    if (!matchingFolder) {
      const folderId = makeSafeId('folder');
      removeDeletedFolderName(cleanedSubject);
      batch.set(doc(db, 'folders', folderId), {
        id: folderId,
        uid,
        name: cleanedSubject,
        description: '',
        isReleased: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const nowTs = makeLocalTimestampObj();
      autoCreatedFolder = {
        id: folderId,
        uid,
        name: cleanedSubject,
        description: '',
        isReleased: true,
        createdAt: nowTs,
        updatedAt: nowTs,
      };
    }

    await batch.commit();
    if (autoCreatedFolder) {
      await upsertFolderInLocalSnapshotAndEmit(autoCreatedFolder);
    }
    await upsertCourseInLocalSnapshotAndEmit({
      ...course,
      title: cleanedTitle,
      subject: cleanedSubject,
      difficulty: updates.difficulty,
      estimatedMinutes: cleanedMinutes,
      sourceFileName: cleanedFileName,
      summary: {
        ...course.summary,
        overview: updates.overview.trim(),
      },
      bannerText: updates.bannerText !== undefined ? cleanedBannerText : course.bannerText,
      bannerColor: updates.bannerText !== undefined ? cleanedBannerColor : course.bannerColor,
      isReleased:
        typeof updates.isReleased === 'boolean' ? updates.isReleased : course.isReleased,
      updatedAt: makeLocalTimestampObj(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, coursePath);
  }
}

export function isDescendantFolder(
  candidateDescendantId: string,
  ancestorId: string,
  folders: StudyFolder[]
): boolean {
  if (!candidateDescendantId || !ancestorId) return false;
  if (candidateDescendantId === ancestorId) return true;
  let curr = folders.find((f) => f.id === candidateDescendantId);
  const visited = new Set<string>();
  while (curr && curr.parentId) {
    if (visited.has(curr.id)) break;
    visited.add(curr.id);
    if (curr.parentId === ancestorId) return true;
    curr = folders.find((f) => f.id === curr!.parentId);
  }
  return false;
}

export async function createSharedFolder(
  uid: string,
  name: string,
  description: string,
  existingFolders: StudyFolder[],
  parentId?: string | null,
  order?: number,
  bannerText?: string,
  bannerColor?: BannerColorKey,
  isReleased = true,
  folderRole?: StudyFolderRole
): Promise<string> {
  const cleanedName = name.trim().slice(0, 80);
  const cleanedDesc = description.trim().slice(0, 300);
  if (!cleanedName) {
    throw new Error('Folder name cannot be empty.');
  }
  const cleanRole = normalizeFolderRole(folderRole);
  const rawParentId = parentId && parentId.trim() ? parentId.trim() : null;
  const cleanParentId =
    rawParentId && /^[a-zA-Z0-9_\-]+$/.test(rawParentId) ? rawParentId : null;
  const duplicate = existingFolders.some(
    (f) =>
      (f.parentId || null) === cleanParentId &&
      f.name.trim().toLowerCase() === cleanedName.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`A folder named "${cleanedName}" already exists in this location.`);
  }

  const folderId = makeSafeId('folder');
  const folderPath = `folders/${folderId}`;
  try {
    removeDeletedFolderName(cleanedName);

    const payload: Record<string, unknown> = {
      id: folderId,
      uid,
      name: cleanedName,
      description: cleanedDesc,
      folderRole: cleanRole,
      isReleased,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanParentId) payload.parentId = cleanParentId;
    if (typeof order === 'number' && Number.isFinite(order)) payload.order = order;
    const cleanedBannerText = sanitizeBannerText(bannerText);
    if (cleanedBannerText) {
      payload.bannerText = cleanedBannerText;
      payload.bannerColor = normalizeBannerColor(bannerColor);
    }

    await awaitOfflineQueueableWrite(
      setDoc(doc(db, 'folders', folderId), payload),
      folderPath
    );

    const nowTs = makeLocalTimestampObj();
    const localFolder: StudyFolder = {
      id: folderId,
      uid,
      name: cleanedName,
      description: cleanedDesc,
      folderRole: cleanRole,
      isReleased,
      ...(cleanParentId ? { parentId: cleanParentId } : {}),
      ...(typeof order === 'number' && Number.isFinite(order) ? { order } : {}),
      ...(cleanedBannerText
        ? {
            bannerText: cleanedBannerText,
            bannerColor: normalizeBannerColor(bannerColor),
          }
        : {}),
      createdAt: nowTs,
      updatedAt: nowTs,
    };
    await upsertFolderInLocalSnapshotAndEmit(localFolder);

    return folderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, folderPath);
  }
}

export async function renameOrEditSharedFolder(
  uid: string,
  oldName: string,
  newName: string,
  newDescription: string,
  existingFolderId: string | undefined,
  coursesInFolder: StudyCourse[],
  newParentId?: string | null,
  bannerText?: string,
  bannerColor?: BannerColorKey,
  isReleased?: boolean,
  folderRole?: StudyFolderRole
): Promise<void> {
  const cleanedName = newName.trim().slice(0, 80);
  const cleanedDesc = newDescription.trim().slice(0, 300);
  if (!cleanedName) {
    throw new Error('Folder name cannot be empty.');
  }
  const cleanRole = folderRole !== undefined ? normalizeFolderRole(folderRole) : undefined;

  const rawParentId =
    newParentId && typeof newParentId === 'string' && newParentId.trim()
      ? newParentId.trim()
      : null;
  const cleanNewParentId =
    rawParentId && /^[a-zA-Z0-9_\-]+$/.test(rawParentId) ? rawParentId : null;

  if (existingFolderId && cleanNewParentId === existingFolderId) {
    throw new Error('Cannot move a folder into itself.');
  }

  const cleanedBannerText = sanitizeBannerText(bannerText);
  const cleanedBannerColor = normalizeBannerColor(bannerColor);
  const folderPath = existingFolderId ? `folders/${existingFolderId}` : 'folders';
  try {
    removeDeletedFolderName(cleanedName);

    const batch = writeBatch(db);
    let savedFolderId = existingFolderId;
    let existingFolderObj: StudyFolder | undefined;

    if (existingFolderId) {
      const existingList = await getFoldersForLookup();
      existingFolderObj = existingList.find((f) => f.id === existingFolderId);
      if (cleanNewParentId && isDescendantFolder(cleanNewParentId, existingFolderId, existingList)) {
        throw new Error('Cannot move a folder into one of its own subfolders.');
      }

      const patch: Record<string, unknown> = {
        name: cleanedName,
        description: cleanedDesc,
        updatedAt: serverTimestamp(),
      };
      if (cleanRole !== undefined) {
        patch.folderRole = cleanRole;
      }
      if (newParentId !== undefined) {
        patch.parentId = cleanNewParentId || '';
      }
      if (bannerText !== undefined) {
        patch.bannerText = cleanedBannerText;
        patch.bannerColor = cleanedBannerColor;
      }
      if (typeof isReleased === 'boolean') {
        patch.isReleased = isReleased;
      }
      batch.update(doc(db, 'folders', existingFolderId), patch);
    } else {
      const folderId = makeSafeId('folder');
      savedFolderId = folderId;
      const payload: Record<string, unknown> = {
        id: folderId,
        uid,
        name: cleanedName,
        description: cleanedDesc,
        folderRole: cleanRole ?? 'general',
        isReleased: typeof isReleased === 'boolean' ? isReleased : true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanNewParentId) payload.parentId = cleanNewParentId;
      if (cleanedBannerText) {
        payload.bannerText = cleanedBannerText;
        payload.bannerColor = cleanedBannerColor;
      }
      batch.set(doc(db, 'folders', folderId), payload);
    }

    if (cleanedName !== oldName.trim() || (!existingFolderId && savedFolderId)) {
      coursesInFolder.forEach((course) => {
        const coursePatch: Record<string, unknown> = {
          subject: cleanedName,
          updatedAt: serverTimestamp(),
        };
        if (!existingFolderId && savedFolderId) {
          coursePatch.folderId = savedFolderId;
        }
        batch.update(doc(db, 'courses', course.id), coursePatch);
      });
    }

    await awaitOfflineQueueableWrite(batch.commit(), folderPath);

    const nowTs = makeLocalTimestampObj();
    const localFolder: StudyFolder = {
      ...(existingFolderObj || {}),
      id: savedFolderId!,
      uid: existingFolderObj?.uid || uid,
      name: cleanedName,
      description: cleanedDesc,
      folderRole:
        cleanRole !== undefined ? cleanRole : normalizeFolderRole(existingFolderObj?.folderRole),
      parentId:
        newParentId !== undefined
          ? cleanNewParentId || ''
          : existingFolderObj?.parentId,
      bannerText:
        bannerText !== undefined ? cleanedBannerText : existingFolderObj?.bannerText,
      bannerColor:
        bannerText !== undefined ? cleanedBannerColor : existingFolderObj?.bannerColor,
      isReleased:
        typeof isReleased === 'boolean'
          ? isReleased
          : existingFolderObj?.isReleased ?? true,
      createdAt: existingFolderObj?.createdAt || nowTs,
      updatedAt: nowTs,
    };
    await upsertFolderInLocalSnapshotAndEmit(localFolder);
  } catch (error) {
    if (error instanceof Error && error.message.includes('Cannot move a folder')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, folderPath);
  }
}

export async function moveOrNestFolder(
  folderId: string,
  newParentId: string | null,
  newOrder?: number,
  allFolders: StudyFolder[] = []
): Promise<void> {
  const folderPath = `folders/${folderId}`;
  const cleanParentId = newParentId && newParentId.trim() ? newParentId.trim() : null;
  if (cleanParentId) {
    if (cleanParentId === folderId) {
      throw new Error('Cannot move a folder into itself.');
    }
    if (isDescendantFolder(cleanParentId, folderId, allFolders)) {
      throw new Error('Cannot move a folder into one of its own subfolders.');
    }
  }

  try {
    const patch: Record<string, unknown> = {
      parentId: cleanParentId || '',
      updatedAt: serverTimestamp(),
    };
    if (typeof newOrder === 'number' && Number.isFinite(newOrder)) {
      patch.order = newOrder;
    }
    await updateDoc(doc(db, 'folders', folderId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, folderPath);
  }
}

export async function reorderFolders(
  items: Array<{ id: string; order: number; parentId?: string | null }>
): Promise<void> {
  if (items.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const item of items) {
      const patch: Record<string, unknown> = {
        order: item.order,
        updatedAt: serverTimestamp(),
      };
      if (item.parentId !== undefined) {
        patch.parentId = item.parentId || '';
      }
      batch.update(doc(db, 'folders', item.id), patch);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'folders');
  }
}

export async function moveCourseToFolder(
  courseId: string,
  folderId: string | null,
  folderName: string,
  newOrder?: number
): Promise<void> {
  const coursePath = `courses/${courseId}`;
  try {
    const patch: Record<string, unknown> = {
      folderId: folderId || '',
      subject: (folderName || 'General Studies').slice(0, 80),
      updatedAt: serverTimestamp(),
    };
    if (typeof newOrder === 'number' && Number.isFinite(newOrder)) {
      patch.order = newOrder;
    }
    await updateDoc(doc(db, 'courses', courseId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, coursePath);
  }
}

export async function reorderCourses(
  items: Array<{ id: string; order: number; folderId?: string | null; subject?: string }>
): Promise<void> {
  if (items.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const item of items) {
      const patch: Record<string, unknown> = {
        order: item.order,
        updatedAt: serverTimestamp(),
      };
      if (item.folderId !== undefined) {
        patch.folderId = item.folderId || '';
      }
      if (item.subject) {
        patch.subject = item.subject.slice(0, 80);
      }
      batch.update(doc(db, 'courses', item.id), patch);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'courses');
  }
}

export async function deleteSharedFolder(
  uid: string,
  folderId: string | undefined,
  folderName: string,
  coursesInFolder: StudyCourse[],
  allFolders: StudyFolder[] = [],
  fallbackSubject = 'General Studies'
): Promise<void> {
  const folderPath = folderId ? `folders/${folderId}` : 'folders';
  try {
    const targetSubject =
      folderName.trim().toLowerCase() === fallbackSubject.toLowerCase()
        ? 'Archive'
        : fallbackSubject;

    const batch = writeBatch(db);
    const targetFolder = folderId ? allFolders.find((f) => f.id === folderId) : undefined;
    const parentId = targetFolder?.parentId || null;

    if (folderId) {
      batch.delete(doc(db, 'folders', folderId));
      if (folderName) {
        addDeletedFolderName(folderName);
      }

      // Promote any subfolders to the deleted folder's parent
      const subfolders = allFolders.filter((f) => f.parentId === folderId);
      subfolders.forEach((sub) => {
        batch.update(doc(db, 'folders', sub.id), {
          parentId: parentId || '',
          updatedAt: serverTimestamp(),
        });
      });
    }

    let fallbackFolder: StudyFolder | null = null;
    if (coursesInFolder.length > 0) {
      const existingFolders = await getFoldersForLookup();
      const targetExists = existingFolders.some(
        (d) =>
          d.id !== folderId &&
          String(d.name || '').trim().toLowerCase() === targetSubject.toLowerCase()
      );
      if (!targetExists) {
        const targetFolderId = makeSafeId('folder');
        removeDeletedFolderName(targetSubject);
        batch.set(doc(db, 'folders', targetFolderId), {
          id: targetFolderId,
          uid,
          name: targetSubject,
          description: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const nowTs = makeLocalTimestampObj();
        fallbackFolder = {
          id: targetFolderId,
          uid,
          name: targetSubject,
          description: '',
          createdAt: nowTs,
          updatedAt: nowTs,
        };
      }

      coursesInFolder.forEach((course) => {
        batch.update(doc(db, 'courses', course.id), {
          subject: targetSubject,
          folderId: '',
          updatedAt: serverTimestamp(),
        });
      });
    }

    await batch.commit();

    for (const key of [SNAPSHOT_KEYS.sharedFolders, SNAPSHOT_KEYS.adminSharedFolders]) {
      const foldersSnap = await loadSnapshot<StudyFolder[]>(key);
      if (foldersSnap?.data && folderId) {
        const nextFolders = foldersSnap.data.filter((f) => f.id !== folderId);
        await saveSnapshot(key, nextFolders, foldersSnap.maxUpdatedAtMs);
      }
    }
    emitStoreEvent({ type: 'folderDeleted', folderId, folderName });
    if (fallbackFolder) {
      await upsertFolderInLocalSnapshotAndEmit(fallbackFolder);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, folderPath);
  }
}

const inFlightFlushByUid = new Map<string, Promise<{ flushedCount: number; skippedOffline?: boolean }>>();

function buildEffectiveProfileBaseline(uid: string, fallbackProfile?: UserProfile | null): UserProfile {
  const localSnap = loadProfileSnapshotLocally(uid);
  const base: UserProfile = fallbackProfile
    ? { ...fallbackProfile }
    : {
        uid,
        displayName: localSnap?.displayName || 'Student',
        role: 'student',
        totalXp: localSnap?.totalXp || 0,
        level: localSnap?.level || 1,
        streakDays: localSnap?.streakDays || 0,
        longestStreak: localSnap?.longestStreak || 0,
        lastStudyDate: localSnap?.lastStudyDate || '',
        dailyXp: 0,
        dailyGoalXp: 100,
        studyHistoryDates: localSnap?.studyHistoryDates || [],
        lessonsCompletedCount: localSnap?.lessonsCompletedCount || 0,
        cardsReviewedCount: localSnap?.cardsReviewedCount || 0,
        coins: localSnap ? localSnap.coins : STARTER_TRAIL_COINS,
        streakFreezeCount: localSnap?.streakFreezeCount ?? 2,
        streakFrozenDate: localSnap?.streakFrozenDate,
        ...(localSnap?.doubleRationsCharges !== undefined
          ? { doubleRationsCharges: localSnap.doubleRationsCharges }
          : {}),
        ...(localSnap?.doubleRationsActivatedAtMs
          ? { doubleRationsActivatedAt: localSnap.doubleRationsActivatedAtMs }
          : {}),
        ...(localSnap?.compassClueCount !== undefined
          ? { compassClueCount: localSnap.compassClueCount }
          : {}),
        ...(localSnap?.weekendAmuletCount !== undefined
          ? { weekendAmuletCount: localSnap.weekendAmuletCount }
          : {}),
        ...(localSnap?.weekendAmuletWeekKey
          ? { weekendAmuletWeekKey: localSnap.weekendAmuletWeekKey }
          : {}),
        ...(localSnap?.christmasCampsCompleted?.length
          ? { christmasCampsCompleted: localSnap.christmasCampsCompleted }
          : {}),
        ...(localSnap?.christmasChaptersCompleted?.length
          ? { christmasChaptersCompleted: localSnap.christmasChaptersCompleted }
          : {}),
        ...(localSnap?.christmasLearningSeconds
          ? { christmasLearningSeconds: localSnap.christmasLearningSeconds }
          : {}),
      };
  return applyPendingOverlayToProfile(uid, base) || base;
}

export async function adjustUserCoins(
  uid: string,
  delta: number,
  fallbackCoins?: number,
  currentProfile?: UserProfile
): Promise<number> {
  const cleanDelta = Math.round(Number(delta) || 0);
  const baseProfile = buildEffectiveProfileBaseline(uid, currentProfile);
  const idbSnap = !currentProfile
    ? await loadSnapshot<UserProfile>(SNAPSHOT_KEYS.userProfile(uid))
    : null;
  const mergedBase = applyPendingOverlayToProfile(uid, idbSnap?.data || baseProfile) || baseProfile;

  const fallbackBaseline =
    typeof fallbackCoins === 'number' && Number.isFinite(fallbackCoins)
      ? Math.round(fallbackCoins)
      : STARTER_TRAIL_COINS;

  const current =
    typeof mergedBase.coins === 'number' && Number.isFinite(mergedBase.coins)
      ? Math.round(mergedBase.coins)
      : fallbackBaseline;

  if (cleanDelta < 0 && current < Math.abs(cleanDelta)) {
    throw new Error('Not enough Trail Coins.');
  }

  const nextCoins = Math.max(0, Math.min(10000000, current + cleanDelta));
  if (nextCoins === current && typeof mergedBase.coins === 'number') {
    return nextCoins;
  }

  const updatedProfile: UserProfile = {
    ...mergedBase,
    coins: nextCoins,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  queueProfileUpdate(uid, updatedProfile, { leaderboardDirty: false });
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });
  void flushPendingSyncToFirestore(uid).catch(() => {});
  return nextCoins;
}

export const STREAK_FREEZE_PRICE_1 = 200;
export const STREAK_FREEZE_PRICE_2 = 400;
export const MAX_STREAK_FREEZES = 2;

export async function buyStreakFreeze(
  uid: string,
  countToBuy: 1 | 2,
  currentProfile?: UserProfile
): Promise<{ newCoins: number; newFreezeCount: number; updatedProfile: UserProfile }> {
  if (countToBuy !== 1 && countToBuy !== 2) {
    throw new Error('Invalid purchase quantity. You can purchase 1 or 2 streak freezes.');
  }

  const cost = countToBuy === 1 ? STREAK_FREEZE_PRICE_1 : STREAK_FREEZE_PRICE_2;
  const baseProfile = buildEffectiveProfileBaseline(uid, currentProfile);
  const idbSnap = !currentProfile
    ? await loadSnapshot<UserProfile>(SNAPSHOT_KEYS.userProfile(uid))
    : null;
  const mergedBase = applyPendingOverlayToProfile(uid, idbSnap?.data || baseProfile) || baseProfile;

  const currentCoins =
    typeof mergedBase.coins === 'number' && Number.isFinite(mergedBase.coins)
      ? Math.round(mergedBase.coins)
      : STARTER_TRAIL_COINS;

  const currentFreezes =
    typeof mergedBase.streakFreezeCount === 'number' && Number.isFinite(mergedBase.streakFreezeCount)
      ? Math.max(0, Math.min(MAX_STREAK_FREEZES, Math.round(mergedBase.streakFreezeCount)))
      : 2;

  if (currentFreezes >= MAX_STREAK_FREEZES) {
    throw new Error('Your streak freeze inventory is already full (2/2).');
  }

  if (currentFreezes + countToBuy > MAX_STREAK_FREEZES) {
    throw new Error(
      `You can only hold up to 2 streak freezes. You currently have ${currentFreezes}, so you can only buy 1 more.`
    );
  }

  if (currentCoins < cost) {
    throw new Error(`Not enough Trail Coins. You have ${currentCoins} but need ${cost}.`);
  }

  const nextCoins = currentCoins - cost;
  const nextFreezes = Math.min(MAX_STREAK_FREEZES, currentFreezes + countToBuy);

  const updatedProfile: UserProfile = {
    ...mergedBase,
    coins: nextCoins,
    streakFreezeCount: nextFreezes,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  queueProfileUpdate(uid, updatedProfile, { leaderboardDirty: false });
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });
  void flushPendingSyncToFirestore(uid).catch(() => {});

  return { newCoins: nextCoins, newFreezeCount: nextFreezes, updatedProfile };
}

export async function applyStreakFreezeIfMissed(
  uid: string,
  profile: UserProfile,
  todayKey = getLocalDateKey()
): Promise<StreakFreezeResult | null> {
  if (!uid || !profile) return null;
  const result = checkAndApplyStreakFreeze(profile, todayKey);
  const didShield = result.freezesConsumed > 0 || result.weekendProtectedDays > 0;
  const didStreakReset = !result.preserved && result.updatedProfile.streakDays !== profile.streakDays;
  const didHealDate = result.updatedProfile.lastStudyDate !== profile.lastStudyDate;
  if (!didShield && !didStreakReset && !didHealDate) {
    return null;
  }

  const updatedProfile = result.updatedProfile;
  const isAdminAcct = isAdminIdentity(uid, updatedProfile.email);
  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  queueProfileUpdate(uid, updatedProfile, {
    leaderboardDirty:
      !isAdminAcct &&
      updatedProfile.role !== 'teacher' &&
      hasJoinedLeagueWeek(updatedProfile),
  });
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });
  void flushPendingSyncToFirestore(uid).catch(() => {});

  return result;
}

export interface MascotCosmeticPurchaseResult {
  item: MascotCosmeticItem;
  newCoins: number;
  updatedProfile: UserProfile;
}

/**
 * Safely purchases a Snowy Owl mascot cosmetic inside a Firestore transaction,
 * verifying price, coin balance, and ownership, and auto-equipping the new item.
 */
export async function buyMascotCosmetic(
  uid: string,
  cosmeticId: OwlCosmeticId,
  currentProfile?: UserProfile
): Promise<MascotCosmeticPurchaseResult> {
  const item = getOwlCosmeticById(cosmeticId);
  if (!item) {
    throw new Error('Unknown owl outfit selected.');
  }
  if (!uid) {
    throw new Error('Please sign in to unlock Snowy Owl outfits.');
  }
  if (!isDeviceOnline()) {
    throw new Error(
      'You appear to be offline. Reconnect to the internet to securely unlock owl outfits.'
    );
  }

  // Ensure pending coins/progress reach Firestore before reading balance inside transaction
  await flushPendingSyncToFirestore(uid).catch(() => {});

  const userRef = doc(db, 'users', uid);
  const userPath = `users/${uid}`;

  let txResult: {
    newCoins: number;
    nextUnlocked: string[];
    nextEquipped: OwlCosmeticId[];
    authoritativeUserData: Partial<UserProfile>;
  };

  try {
    txResult = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found. Please reload and try again.');
      }

      const userData = userSnap.data() as Partial<UserProfile>;
      const existingUnlocked = Array.isArray(userData.unlockedCosmetics)
        ? userData.unlockedCosmetics.filter((x): x is string => typeof x === 'string')
        : [];

      if (existingUnlocked.includes(item.id)) {
        throw new Error(`You already own ${item.title}!`);
      }

      const coinsBefore =
        typeof userData.coins === 'number' && Number.isFinite(userData.coins)
          ? Math.max(0, Math.round(userData.coins))
          : STARTER_TRAIL_COINS;

      if (coinsBefore < item.price) {
        throw new Error(
          `Not enough Trail Coins. You have ${coinsBefore} but need ${item.price}.`
        );
      }

      const nextCoins = coinsBefore - item.price;
      const nextUnlocked = Array.from(new Set([...existingUnlocked, item.id])).slice(0, 20);
      const existingEquipped = sanitizeEquippedMascotGear(
        userData.equippedMascotGear,
        nextUnlocked
      );
      const nextEquipped = Array.from(new Set([...existingEquipped, item.id])).slice(
        0,
        10
      ) as OwlCosmeticId[];

      tx.update(userRef, {
        coins: nextCoins,
        unlockedCosmetics: nextUnlocked,
        equippedMascotGear: nextEquipped,
        updatedAt: serverTimestamp(),
      });

      return {
        newCoins: nextCoins,
        nextUnlocked,
        nextEquipped,
        authoritativeUserData: userData,
      };
    });
  } catch (err: any) {
    if (isOfflineError(err)) {
      throw new Error(
        'You appear to be offline. Reconnect to the internet to unlock owl outfits.'
      );
    }
    const msg = err instanceof Error ? err.message : String(err || '');
    if (
      msg.includes('already own') ||
      msg.includes('Not enough Trail Coins') ||
      msg.includes('User profile not found')
    ) {
      throw err;
    }
    const code = typeof err?.code === 'string' ? err.code : '';
    if (code === 'permission-denied' || msg.toLowerCase().includes('permission')) {
      throw new Error(
        'Purchase could not be verified — check your Trail Coin balance and try again.'
      );
    }
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const baseProfile = currentProfile || buildEffectiveProfileBaseline(uid);
  const updatedProfile: UserProfile = {
    ...baseProfile,
    ...txResult.authoritativeUserData,
    uid,
    coins: txResult.newCoins,
    unlockedCosmetics: txResult.nextUnlocked,
    equippedMascotGear: txResult.nextEquipped,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });

  return {
    item,
    newCoins: txResult.newCoins,
    updatedProfile,
  };
}

export interface ChristmasCosmeticClaimResult {
  item: ChristmasShopItem;
  updatedProfile: UserProfile;
}

function applyNewlyCompletedChristmasRewardsToProfile(profile: UserProfile): {
  nextProfile: UserProfile;
  newlyUnlocked: ChristmasShopItem[];
} {
  if (!isChristmasSeasonActive()) {
    return { nextProfile: profile, newlyUnlocked: [] };
  }
  const newlyUnlocked = getNewlyCompletedChristmasRewards(profile);
  if (newlyUnlocked.length === 0) {
    return { nextProfile: profile, newlyUnlocked: [] };
  }
  const existingUnlocked = Array.isArray(profile.unlockedCosmetics)
    ? profile.unlockedCosmetics.filter((x): x is string => typeof x === 'string')
    : [];
  const nextUnlocked = Array.from(
    new Set([...existingUnlocked, ...newlyUnlocked.map((item) => item.id)])
  ).slice(0, 20);
  return {
    nextProfile: {
      ...profile,
      unlockedCosmetics: nextUnlocked,
    },
    newlyUnlocked,
  };
}

function applyNewYearSuitQuestUnlockToProfile(profile: UserProfile): {
  nextProfile: UserProfile;
  unlockedNewYearSuit: boolean;
} {
  if (!isNewYearSeasonActive()) {
    return { nextProfile: profile, unlockedNewYearSuit: false };
  }
  const existingUnlocked = Array.isArray(profile.unlockedCosmetics)
    ? profile.unlockedCosmetics.filter((x): x is string => typeof x === 'string')
    : [];
  if (existingUnlocked.includes(NEW_YEAR_2027_SUIT_ID)) {
    return { nextProfile: profile, unlockedNewYearSuit: false };
  }
  const progress = getNewYearSuitQuestProgress(profile);
  if (!progress.completed) {
    return { nextProfile: profile, unlockedNewYearSuit: false };
  }
  const nextUnlocked = Array.from(
    new Set([...existingUnlocked, NEW_YEAR_2027_SUIT_ID])
  ).slice(0, 20);
  return {
    nextProfile: {
      ...profile,
      unlockedCosmetics: nextUnlocked,
    },
    unlockedNewYearSuit: true,
  };
}

/**
 * Checks whether any pending Christmas Quest rewards have been completed (including existing
 * streak milestones) and automatically unlocks them with a top Christmas notification.
 */
export async function evaluateAndUnlockChristmasQuests(
  uid: string,
  currentProfile?: UserProfile
): Promise<{ updatedProfile: UserProfile; newlyUnlocked: ChristmasShopItem[] }> {
  const baseProfile = buildEffectiveProfileBaseline(uid, currentProfile);
  if (!uid || !isChristmasSeasonActive()) {
    return { updatedProfile: baseProfile, newlyUnlocked: [] };
  }

  const { nextProfile, newlyUnlocked } = applyNewlyCompletedChristmasRewardsToProfile(baseProfile);
  if (newlyUnlocked.length === 0) {
    return { updatedProfile: baseProfile, newlyUnlocked: [] };
  }

  saveProfileSnapshotLocally(uid, nextProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), nextProfile).catch(() => {});
  queueProfileUpdate(uid, nextProfile, { leaderboardDirty: false });
  emitStoreEvent({ type: 'profile', uid, profile: nextProfile });
  emitChristmasRewardNotifications(newlyUnlocked);
  void flushPendingSyncToFirestore(uid).catch(() => {});

  return { updatedProfile: nextProfile, newlyUnlocked };
}

/**
 * Records active, non-AFK study seconds (Camps, Flashcards, Quizzes, and Mountain Climb) for the
 * Christmas Quests, automatically unlocking and announcing any newly reached 90m / 150m rewards.
 */
export async function recordChristmasActiveLearningSeconds(
  uid: string,
  profile: UserProfile,
  deltaSeconds: number
): Promise<{ updatedProfile: UserProfile; newlyUnlocked: ChristmasShopItem[] }> {
  const cleanDelta = Math.max(0, Math.min(3600, Math.round(Number(deltaSeconds) || 0)));
  const baseProfile = buildEffectiveProfileBaseline(uid, profile);
  if (!uid || cleanDelta <= 0 || !isChristmasSeasonActive()) {
    return { updatedProfile: baseProfile, newlyUnlocked: [] };
  }

  const prevSeconds = Math.max(0, Math.round(Number(baseProfile.christmasLearningSeconds) || 0));
  const nextSeconds = Math.min(1000000, prevSeconds + cleanDelta);
  const candidateProfile: UserProfile = {
    ...baseProfile,
    christmasLearningSeconds: nextSeconds,
  };
  const { nextProfile, newlyUnlocked } = applyNewlyCompletedChristmasRewardsToProfile(
    candidateProfile
  );

  saveProfileSnapshotLocally(uid, nextProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), nextProfile).catch(() => {});
  queueProfileUpdate(uid, nextProfile, { leaderboardDirty: false });
  emitStoreEvent({ type: 'profile', uid, profile: nextProfile });
  if (newlyUnlocked.length > 0) {
    emitChristmasRewardNotifications(newlyUnlocked);
  }
  void flushPendingSyncToFirestore(uid).catch(() => {});

  return { updatedProfile: nextProfile, newlyUnlocked };
}

/**
 * Unlocks & auto-equips a completed Limited-Time Christmas Quest cosmetic (strictly 0 Trail Coins;
 * verifies the underlying task requirement inside Firestore rules + transaction).
 */
export async function claimChristmasTaskReward(
  uid: string,
  cosmeticId: ChristmasCosmeticId,
  currentProfile?: UserProfile
): Promise<ChristmasCosmeticClaimResult> {
  const item = getChristmasShopItemById(cosmeticId);
  if (!item) {
    throw new Error('Unknown Christmas reward item selected.');
  }
  if (!isChristmasSeasonActive()) {
    throw new Error('This limited-time Christmas event has ended.');
  }
  if (!uid) {
    throw new Error('Please sign in to claim Christmas rewards.');
  }
  if (!isDeviceOnline()) {
    throw new Error('You appear to be offline. Reconnect to claim your unlocked holiday reward.');
  }

  await flushPendingSyncToFirestore(uid).catch(() => {});

  const userRef = doc(db, 'users', uid);
  const userPath = `users/${uid}`;
  const baseline = buildEffectiveProfileBaseline(uid, currentProfile);

  let txResult: {
    nextUnlocked: string[];
    nextAvatar?: AvatarConfig;
    nextEquipped?: OwlCosmeticId[];
    authoritativeUserData: Partial<UserProfile>;
  };

  try {
    txResult = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found. Please reload and try again.');
      }

      const userData = userSnap.data() as Partial<UserProfile>;
      const existingUnlocked = Array.isArray(userData.unlockedCosmetics)
        ? userData.unlockedCosmetics.filter((x): x is string => typeof x === 'string')
        : [];

      const mergedStreakDays = mergeStreakDaysRespectingReset(userData, baseline);
      const mergedDates = Array.from(
        new Set([
          ...(Array.isArray(userData.studyHistoryDates) ? userData.studyHistoryDates : []),
          ...(Array.isArray(baseline.studyHistoryDates) ? baseline.studyHistoryDates : []),
        ])
      ).slice(-90);
      const mergedLastStudyDate = maxDateKey(
        userData.lastStudyDate,
        baseline.lastStudyDate,
        ...mergedDates
      );
      const mergedFrozenDate = maxDateKey(userData.streakFrozenDate, baseline.streakFrozenDate);

      const mergedForCheck: UserProfile = {
        ...baseline,
        ...userData,
        streakDays: mergedStreakDays,
        lastStudyDate: mergedLastStudyDate || userData.lastStudyDate || '',
        studyHistoryDates: mergedDates,
        ...(mergedFrozenDate ? { streakFrozenDate: mergedFrozenDate } : {}),
        christmasCampsCompleted: Array.from(
          new Set([
            ...(Array.isArray(userData.christmasCampsCompleted)
              ? userData.christmasCampsCompleted
              : []),
            ...(Array.isArray(baseline.christmasCampsCompleted)
              ? baseline.christmasCampsCompleted
              : []),
          ])
        ).slice(0, 25),
        christmasChaptersCompleted: Array.from(
          new Set([
            ...(Array.isArray(userData.christmasChaptersCompleted)
              ? userData.christmasChaptersCompleted
              : []),
            ...(Array.isArray(baseline.christmasChaptersCompleted)
              ? baseline.christmasChaptersCompleted
              : []),
          ])
        ).slice(0, 20),
        christmasLearningSeconds: Math.min(
          1000000,
          Math.max(
            Number(userData.christmasLearningSeconds) || 0,
            Number(baseline.christmasLearningSeconds) || 0
          )
        ),
      };

      const isAdminAcct = isAdminIdentity(uid, userData.email || baseline.email);
      const taskProg = getChristmasTaskProgress(item, mergedForCheck);
      if (!taskProg.completed && !existingUnlocked.includes(item.id) && !isAdminAcct) {
        throw new Error(
          `Complete "${item.taskTitle}" first to earn ${item.title}. Coins cannot be used for Holiday Quest rewards.`
        );
      }

      const nextUnlocked = Array.from(new Set([...existingUnlocked, item.id])).slice(0, 20);
      const progressUpdateFields: Record<string, unknown> = {};
      if (mergedStreakDays !== (Number(userData.streakDays) || 0)) {
        progressUpdateFields.streakDays = mergedStreakDays;
      }
      if (
        (mergedForCheck.christmasCampsCompleted?.length || 0) >
        (Array.isArray(userData.christmasCampsCompleted)
          ? userData.christmasCampsCompleted.length
          : 0)
      ) {
        progressUpdateFields.christmasCampsCompleted = mergedForCheck.christmasCampsCompleted;
      }
      if (
        (mergedForCheck.christmasChaptersCompleted?.length || 0) >
        (Array.isArray(userData.christmasChaptersCompleted)
          ? userData.christmasChaptersCompleted.length
          : 0)
      ) {
        progressUpdateFields.christmasChaptersCompleted = mergedForCheck.christmasChaptersCompleted;
      }
      if (
        (mergedForCheck.christmasLearningSeconds || 0) >
        (Number(userData.christmasLearningSeconds) || 0)
      ) {
        progressUpdateFields.christmasLearningSeconds = mergedForCheck.christmasLearningSeconds;
      }

      if (item.target === 'owl') {
        const existingEquipped = sanitizeEquippedMascotGear(
          userData.equippedMascotGear,
          nextUnlocked
        );
        const nextEquipped = Array.from(
          new Set([...existingEquipped, item.id as OwlCosmeticId])
        ).slice(0, 10) as OwlCosmeticId[];

        tx.update(userRef, {
          ...progressUpdateFields,
          unlockedCosmetics: nextUnlocked,
          equippedMascotGear: nextEquipped,
          updatedAt: serverTimestamp(),
        });

        return {
          nextUnlocked,
          nextEquipped,
          authoritativeUserData: { ...userData, ...progressUpdateFields },
        };
      }

      const baseAv = resolveAvatarConfig(userData.avatar || currentProfile?.avatar, uid);
      const nextAvatar: AvatarConfig =
        item.target === 'avatar_outfit'
          ? { ...baseAv, outfit: item.id }
          : { ...baseAv, hat: item.id };

      tx.update(userRef, {
        ...progressUpdateFields,
        unlockedCosmetics: nextUnlocked,
        avatar: nextAvatar,
        updatedAt: serverTimestamp(),
      });

      return {
        nextUnlocked,
        nextAvatar,
        authoritativeUserData: { ...userData, ...progressUpdateFields },
      };
    });
  } catch (err: any) {
    if (isOfflineError(err)) {
      throw new Error('You appear to be offline. Reconnect to claim your unlocked holiday reward.');
    }
    const msg = err instanceof Error ? err.message : String(err || '');
    if (
      msg.includes('Complete "') ||
      msg.includes('User profile not found') ||
      msg.includes('has ended')
    ) {
      throw err;
    }
    const code = typeof err?.code === 'string' ? err.code : '';
    if (code === 'permission-denied' || msg.toLowerCase().includes('permission')) {
      throw new Error(
        'Could not verify holiday task progress yet — finish the task requirement and try again.'
      );
    }
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const baseProfile = currentProfile || buildEffectiveProfileBaseline(uid);
  const updatedProfile: UserProfile = {
    ...baseProfile,
    ...txResult.authoritativeUserData,
    uid,
    unlockedCosmetics: txResult.nextUnlocked,
    ...(txResult.nextEquipped ? { equippedMascotGear: txResult.nextEquipped } : {}),
    ...(txResult.nextAvatar ? { avatar: txResult.nextAvatar } : {}),
  };

  if (txResult.nextAvatar && !isAdminIdentity(uid, updatedProfile.email)) {
    const leaderSnap = await getDocOfflineSafe(doc(db, 'leaderboard', uid)).catch(() => null);
    if (leaderSnap?.exists()) {
      await updateDoc(doc(db, 'leaderboard', uid), {
        avatar: txResult.nextAvatar,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });

  return {
    item,
    updatedProfile,
  };
}

/**
 * Equips or unequips an owned Snowy Owl outfit/gear item on Ollie and persists to Firestore.
 */
export async function toggleEquipMascotCosmetic(
  uid: string,
  cosmeticId: OwlCosmeticId,
  equip: boolean,
  currentProfile?: UserProfile
): Promise<UserProfile> {
  const item = getOwlCosmeticById(cosmeticId);
  if (!item) {
    throw new Error('Unknown owl outfit selected.');
  }
  if (!uid) {
    throw new Error('Please sign in to customize Ollie.');
  }

  const baseProfile = buildEffectiveProfileBaseline(uid, currentProfile);
  let verifiedUnlocked = Array.isArray(baseProfile.unlockedCosmetics)
    ? baseProfile.unlockedCosmetics.filter((x): x is string => typeof x === 'string')
    : [];

  if (!verifiedUnlocked.includes(cosmeticId)) {
    const liveSnap = await getDocOfflineSafe(doc(db, 'users', uid)).catch(() => null);
    const liveData = liveSnap?.exists() ? (liveSnap.data() as Partial<UserProfile>) : null;
    if (Array.isArray(liveData?.unlockedCosmetics)) {
      verifiedUnlocked = Array.from(
        new Set([
          ...verifiedUnlocked,
          ...liveData.unlockedCosmetics.filter((x): x is string => typeof x === 'string'),
        ])
      ).slice(0, 20);
    }
  }

  if (equip && !verifiedUnlocked.includes(cosmeticId)) {
    throw new Error(`Unlock ${item.title} in the Basecamp Shop before equipping it!`);
  }

  const currentEquipped = sanitizeEquippedMascotGear(
    baseProfile.equippedMascotGear,
    verifiedUnlocked
  );
  const nextEquipped = equip
    ? Array.from(new Set([...currentEquipped, cosmeticId])).slice(0, 10)
    : currentEquipped.filter((id) => id !== cosmeticId);

  const updatedProfile: UserProfile = {
    ...baseProfile,
    unlockedCosmetics: verifiedUnlocked,
    equippedMascotGear: nextEquipped,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });

  const userPath = `users/${uid}`;
  try {
    await awaitOfflineQueueableWrite(
      updateDoc(doc(db, 'users', uid), {
        equippedMascotGear: nextEquipped,
        updatedAt: serverTimestamp(),
      }),
      userPath
    );
  } catch (err) {
    if (isOfflineError(err)) {
      queueProfileUpdate(uid, updatedProfile, { leaderboardDirty: false });
      return updatedProfile;
    }
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }

  return updatedProfile;
}

export interface StudyPerkPurchaseResult {
  perk: StudyPerkCatalogItem;
  newCoins: number;
  newCount: number;
  updatedProfile: UserProfile;
}

/**
 * Atomically purchases a Study & Revision Perk inside a Firestore transaction,
 * verifying Trail Coin balance and inventory cap. Zero League XP advantage.
 */
export async function buyStudyPerk(
  uid: string,
  perkId: StudyPerkId,
  currentProfile?: UserProfile
): Promise<StudyPerkPurchaseResult> {
  const perk = getStudyPerkById(perkId);
  if (!perk) {
    throw new Error('Unknown study perk selected.');
  }
  if (!uid) {
    throw new Error('Please sign in to purchase study perks.');
  }
  if (!isDeviceOnline()) {
    throw new Error(
      'You appear to be offline. Reconnect to the internet to purchase study perks.'
    );
  }

  await flushPendingSyncToFirestore(uid).catch(() => {});

  const userRef = doc(db, 'users', uid);
  const userPath = `users/${uid}`;

  let txResult: {
    newCoins: number;
    newCount: number;
    fieldKey: 'doubleRationsCharges' | 'compassClueCount' | 'weekendAmuletCount';
    authoritativeUserData: Partial<UserProfile>;
  };

  try {
    txResult = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found. Please reload and try again.');
      }

      const userData = userSnap.data() as Partial<UserProfile>;
      const coinsBefore =
        typeof userData.coins === 'number' && Number.isFinite(userData.coins)
          ? Math.max(0, Math.round(userData.coins))
          : STARTER_TRAIL_COINS;

      if (coinsBefore < perk.price) {
        throw new Error(
          `Not enough Trail Coins. You have ${coinsBefore} but need ${perk.price}.`
        );
      }

      let currentHeld = 0;
      let fieldKey: 'doubleRationsCharges' | 'compassClueCount' | 'weekendAmuletCount';
      if (perk.id === PERK_DOUBLE_RATIONS_ID) {
        currentHeld = sanitizeDoubleRationsCharges(userData.doubleRationsCharges);
        fieldKey = 'doubleRationsCharges';
      } else if (perk.id === PERK_COMPASS_CLUE_ID) {
        currentHeld = sanitizeCompassClueCount(userData.compassClueCount);
        fieldKey = 'compassClueCount';
      } else {
        currentHeld = sanitizeWeekendAmuletCount(userData.weekendAmuletCount);
        fieldKey = 'weekendAmuletCount';
      }

      if (currentHeld >= perk.maxHeld) {
        throw new Error(
          `You already hold the maximum ${perk.maxHeld} ${perk.shortTitle} charges!`
        );
      }

      const nextCoins = coinsBefore - perk.price;
      const nextCount = currentHeld + 1;

      tx.update(userRef, {
        coins: nextCoins,
        [fieldKey]: nextCount,
        updatedAt: serverTimestamp(),
      });

      return {
        newCoins: nextCoins,
        newCount: nextCount,
        fieldKey,
        authoritativeUserData: userData,
      };
    });
  } catch (err: any) {
    if (isOfflineError(err)) {
      throw new Error(
        'You appear to be offline. Reconnect to the internet to purchase study perks.'
      );
    }
    const msg = err instanceof Error ? err.message : String(err || '');
    if (
      msg.includes('already hold') ||
      msg.includes('Not enough Trail Coins') ||
      msg.includes('User profile not found')
    ) {
      throw err;
    }
    const code = typeof err?.code === 'string' ? err.code : '';
    if (code === 'permission-denied' || msg.toLowerCase().includes('permission')) {
      throw new Error(
        'Purchase could not be verified — check your Trail Coin balance and try again.'
      );
    }
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const baseProfile = buildEffectiveProfileBaseline(uid, currentProfile);
  const updatedProfile: UserProfile = {
    ...baseProfile,
    ...txResult.authoritativeUserData,
    uid,
    coins: txResult.newCoins,
    [txResult.fieldKey]: txResult.newCount,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });

  return {
    perk,
    newCoins: txResult.newCoins,
    newCount: txResult.newCount,
    updatedProfile,
  };
}

/**
 * Atomically activates 1 Double Rations charge for a 20-minute 2x Trail Coins boost
 * (uses serverTimestamp verified in security rules; never affects League XP).
 */
export async function activateDoubleRations(
  uid: string,
  currentProfile?: UserProfile
): Promise<UserProfile> {
  if (!uid) {
    throw new Error('Please sign in to activate Double Rations.');
  }
  if (!isDeviceOnline()) {
    throw new Error('Reconnect to the internet to activate your Double Rations boost.');
  }

  await flushPendingSyncToFirestore(uid).catch(() => {});

  const userRef = doc(db, 'users', uid);
  const userPath = `users/${uid}`;
  const optimisticNowMs = Date.now();

  let txResult: {
    nextCharges: number;
    authoritativeUserData: Partial<UserProfile>;
  };

  try {
    txResult = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found. Please reload and try again.');
      }

      const userData = userSnap.data() as Partial<UserProfile>;
      if (isDoubleRationsActive({ ...userData, uid })) {
        throw new Error('Double Rations is already active right now!');
      }

      const chargesBefore = sanitizeDoubleRationsCharges(userData.doubleRationsCharges);
      if (chargesBefore <= 0) {
        throw new Error('You have no Double Rations charges left. Grab one in the Shop!');
      }

      const nextCharges = chargesBefore - 1;
      tx.update(userRef, {
        doubleRationsCharges: nextCharges,
        doubleRationsActivatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        nextCharges,
        authoritativeUserData: userData,
      };
    });
  } catch (err: any) {
    if (isOfflineError(err)) {
      throw new Error('Reconnect to the internet to activate Double Rations.');
    }
    const msg = err instanceof Error ? err.message : String(err || '');
    if (
      msg.includes('already active') ||
      msg.includes('no Double Rations') ||
      msg.includes('User profile not found')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  setLocalDoubleRationsUntil(uid, optimisticNowMs + DOUBLE_RATIONS_DURATION_MS);

  const baseProfile = buildEffectiveProfileBaseline(uid, currentProfile);
  const updatedProfile: UserProfile = {
    ...baseProfile,
    ...txResult.authoritativeUserData,
    uid,
    doubleRationsCharges: txResult.nextCharges,
    doubleRationsActivatedAt: optimisticNowMs,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });
  return updatedProfile;
}

/**
 * Atomically consumes 1 Compass Clue lifeline charge inside a Firestore transaction.
 */
export async function consumeCompassClue(
  uid: string,
  currentProfile?: UserProfile
): Promise<UserProfile> {
  if (!uid) {
    throw new Error('Please sign in to use a Compass Clue.');
  }
  if (!isDeviceOnline()) {
    throw new Error('Reconnect to the internet to use your Compass Clue lifeline.');
  }

  await flushPendingSyncToFirestore(uid).catch(() => {});

  const userRef = doc(db, 'users', uid);
  const userPath = `users/${uid}`;

  let txResult: {
    nextCount: number;
    authoritativeUserData: Partial<UserProfile>;
  };

  try {
    txResult = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found.');
      }
      const userData = userSnap.data() as Partial<UserProfile>;
      const before = sanitizeCompassClueCount(userData.compassClueCount);
      if (before <= 0) {
        throw new Error('You have no Compass Clues left. Pick one up in the Shop!');
      }
      const nextCount = before - 1;
      tx.update(userRef, {
        compassClueCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      return {
        nextCount,
        authoritativeUserData: userData,
      };
    });
  } catch (err: any) {
    if (isOfflineError(err)) {
      throw new Error('Reconnect to the internet to use your Compass Clue lifeline.');
    }
    const msg = err instanceof Error ? err.message : String(err || '');
    if (msg.includes('no Compass Clues') || msg.includes('User profile not found')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const baseProfile = buildEffectiveProfileBaseline(uid, currentProfile);
  const updatedProfile: UserProfile = {
    ...baseProfile,
    ...txResult.authoritativeUserData,
    uid,
    compassClueCount: txResult.nextCount,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });
  return updatedProfile;
}

export interface UserCosmeticPurchaseResult {
  pack: UserCosmeticPackItem;
  equippedStyle: AnyUserCosmeticStyle;
  newCoins: number;
  updatedProfile: UserProfile;
}

/**
 * Safely unlocks a User Cosmetics pack inside a Firestore transaction, deducting Trail Coins,
 * auto-equipping its signature style on the student profile, and syncing public leaderboard flexes.
 */
export async function buyUserCosmeticPack(
  uid: string,
  packId: UserCosmeticPackId,
  currentProfile?: UserProfile
): Promise<UserCosmeticPurchaseResult> {
  const pack = getUserCosmeticPackById(packId);
  if (!pack) {
    throw new Error('Unknown user cosmetic pack selected.');
  }
  if (!uid) {
    throw new Error('Please sign in to unlock User Cosmetics.');
  }
  if (!isDeviceOnline()) {
    throw new Error(
      'You appear to be offline. Reconnect to the internet to securely unlock User Cosmetics.'
    );
  }

  await flushPendingSyncToFirestore(uid).catch(() => {});

  const userRef = doc(db, 'users', uid);
  const leaderRef = doc(db, 'leaderboard', uid);
  const userPath = `users/${uid}`;
  const defaultStyle = getDefaultStyleForPack(pack.id);

  let txResult: {
    newCoins: number;
    nextUnlocked: string[];
    authoritativeUserData: Partial<UserProfile>;
    leaderSynced: boolean;
  };

  try {
    txResult = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found. Please reload and try again.');
      }

      const userData = userSnap.data() as Partial<UserProfile>;
      const isAdminAcct = isAdminIdentity(uid, userData.email || currentProfile?.email);
      const shouldSyncLeaderboard =
        pack.isPublicOnLeaderboard && !isAdminAcct && userData.role !== 'teacher';
      const leaderSnap = shouldSyncLeaderboard ? await tx.get(leaderRef) : null;

      const existingUnlocked = Array.isArray(userData.unlockedCosmetics)
        ? userData.unlockedCosmetics.filter((x): x is string => typeof x === 'string')
        : [];

      if (existingUnlocked.includes(pack.id)) {
        throw new Error(`You already own ${pack.title}!`);
      }

      const coinsBefore =
        typeof userData.coins === 'number' && Number.isFinite(userData.coins)
          ? Math.max(0, Math.round(userData.coins))
          : STARTER_TRAIL_COINS;

      if (coinsBefore < pack.price) {
        throw new Error(
          `Not enough Trail Coins. You have ${coinsBefore} but need ${pack.price}.`
        );
      }

      const nextCoins = coinsBefore - pack.price;
      const nextUnlocked = Array.from(new Set([...existingUnlocked, pack.id])).slice(0, 20);

      tx.update(userRef, {
        coins: nextCoins,
        unlockedCosmetics: nextUnlocked,
        [pack.slot]: defaultStyle,
        updatedAt: serverTimestamp(),
      });

      let leaderSynced = false;
      if (shouldSyncLeaderboard && leaderSnap?.exists()) {
        tx.update(leaderRef, {
          [pack.slot]: defaultStyle,
          updatedAt: serverTimestamp(),
        });
        leaderSynced = true;
      }

      return {
        newCoins: nextCoins,
        nextUnlocked,
        authoritativeUserData: userData,
        leaderSynced,
      };
    });
  } catch (err: any) {
    if (isOfflineError(err)) {
      throw new Error(
        'You appear to be offline. Reconnect to the internet to securely unlock User Cosmetics.'
      );
    }
    const msg = err instanceof Error ? err.message : String(err || '');
    if (
      msg.includes('already own') ||
      msg.includes('Not enough Trail Coins') ||
      msg.includes('User profile not found')
    ) {
      throw err;
    }
    const code = typeof err?.code === 'string' ? err.code : '';
    if (code === 'permission-denied' || msg.toLowerCase().includes('permission')) {
      throw new Error(
        'Purchase could not be verified — check your Trail Coin balance and try again.'
      );
    }
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const baseProfile = currentProfile || buildEffectiveProfileBaseline(uid);
  const updatedProfile: UserProfile = {
    ...baseProfile,
    ...txResult.authoritativeUserData,
    uid,
    coins: txResult.newCoins,
    unlockedCosmetics: txResult.nextUnlocked,
    [pack.slot]: defaultStyle,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  syncActiveUserCosmeticsFromProfile(updatedProfile);
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });

  if (pack.isPublicOnLeaderboard && !isAdminIdentity(uid, updatedProfile.email)) {
    const lbSnap = await loadSnapshot<LeaderboardEntry[]>(SNAPSHOT_KEYS.leaderboard);
    if (lbSnap?.data) {
      const nextLb = lbSnap.data.map((entry) =>
        entry.uid === uid ? { ...entry, [pack.slot]: defaultStyle } : entry
      );
      await saveSnapshot(SNAPSHOT_KEYS.leaderboard, nextLb, lbSnap.maxUpdatedAtMs);
    }
  }

  return {
    pack,
    equippedStyle: defaultStyle,
    newCoins: txResult.newCoins,
    updatedProfile,
  };
}

/**
 * Selects or unequips an owned User Cosmetic style (Avatar Frame, Climber Title, Nameplate FX,
 * or Victory Confetti pack) and syncs leaderboard-visible cosmetics automatically.
 */
export async function updateUserCosmeticStyle(
  uid: string,
  packId: UserCosmeticPackId,
  nextStyle: string,
  currentProfile?: UserProfile
): Promise<UserProfile> {
  const pack = getUserCosmeticPackById(packId);
  if (!pack) {
    throw new Error('Unknown user cosmetic pack selected.');
  }
  if (!uid) {
    throw new Error('Please sign in to customize your cosmetics.');
  }

  const trimmed = nextStyle.trim();
  const isValidForPack =
    trimmed === '' || pack.styles.some((option) => option.id === trimmed);
  if (!isValidForPack) {
    throw new Error('Selected cosmetic style is not valid.');
  }

  const baseProfile = buildEffectiveProfileBaseline(uid, currentProfile);
  let verifiedUnlocked = Array.isArray(baseProfile.unlockedCosmetics)
    ? baseProfile.unlockedCosmetics.filter((x): x is string => typeof x === 'string')
    : [];

  if (trimmed && !verifiedUnlocked.includes(pack.id)) {
    const liveSnap = await getDocOfflineSafe(doc(db, 'users', uid)).catch(() => null);
    const liveData = liveSnap?.exists() ? (liveSnap.data() as Partial<UserProfile>) : null;
    if (Array.isArray(liveData?.unlockedCosmetics)) {
      verifiedUnlocked = Array.from(
        new Set([
          ...verifiedUnlocked,
          ...liveData.unlockedCosmetics.filter((x): x is string => typeof x === 'string'),
        ])
      ).slice(0, 20);
    }
  }

  if (trimmed && !verifiedUnlocked.includes(pack.id)) {
    throw new Error(`Unlock ${pack.title} in the Basecamp Shop before equipping it!`);
  }

  const isAdminAcct = isAdminIdentity(uid, baseProfile.email);
  const canAppearOnLeaderboard =
    pack.isPublicOnLeaderboard &&
    !isAdminAcct &&
    baseProfile.role !== 'teacher' &&
    hasJoinedLeagueWeek(baseProfile);

  const updatedProfile: UserProfile = {
    ...baseProfile,
    unlockedCosmetics: verifiedUnlocked,
    [pack.slot]: trimmed,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  syncActiveUserCosmeticsFromProfile(updatedProfile);
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });

  if (canAppearOnLeaderboard) {
    const lbSnap = await loadSnapshot<LeaderboardEntry[]>(SNAPSHOT_KEYS.leaderboard);
    if (lbSnap?.data) {
      const nextLb = lbSnap.data.map((entry) =>
        entry.uid === uid ? { ...entry, [pack.slot]: trimmed } : entry
      );
      await saveSnapshot(SNAPSHOT_KEYS.leaderboard, nextLb, lbSnap.maxUpdatedAtMs);
    }
  }

  const userPath = `users/${uid}`;
  try {
    await awaitOfflineQueueableWrite(
      updateDoc(doc(db, 'users', uid), {
        [pack.slot]: trimmed,
        updatedAt: serverTimestamp(),
      }),
      userPath
    );

    if (pack.isPublicOnLeaderboard && !isAdminAcct && baseProfile.role !== 'teacher') {
      const leaderSnap = await getDocOfflineSafe(doc(db, 'leaderboard', uid)).catch(() => null);
      if (leaderSnap?.exists()) {
        await updateDoc(doc(db, 'leaderboard', uid), {
          [pack.slot]: trimmed,
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Non-blocking leaderboard cosmetic sync failed:', err);
        });
      }
    }
  } catch (err) {
    if (isOfflineError(err)) {
      queueProfileUpdate(uid, updatedProfile, { leaderboardDirty: canAppearOnLeaderboard });
      return updatedProfile;
    }
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }

  return updatedProfile;
}

export interface NewYear2027ClaimResult {
  suitId: typeof NEW_YEAR_2027_SUIT_ID;
  baseCoinsAwarded: number;
  freezeBonusCoinsAwarded: number;
  totalCoinsAwarded: number;
  freezesBefore: number;
  freezesAfter: number;
  freezesAlreadyMaxed: boolean;
  newCoinsBalance: number;
  updatedProfile: UserProfile;
}

export class NewYearRewardAlreadyClaimedError extends Error {
  constructor() {
    super('Your 2027 New Year reward has already been claimed on this account.');
    this.name = 'NewYearRewardAlreadyClaimedError';
  }
}

/**
 * Atomically claims the once-per-account New Year 2027 gift bundle inside a Firestore transaction:
 * 1. Unlocks 'new_year_2027_suit' in User Cosmetics (`unlockedCosmetics`).
 * 2. Adds +250 Trail Coins.
 * 3. Refills Streak Freezes up to 2/2 (or awards +100 bonus Trail Coins if already at 2/2).
 * Guarded server-side by `users/{uid}/rewardClaims/new_year_2027` + immutable ratchet on `users/{uid}`.
 */
export async function claimNewYear2027Reward(
  uid: string,
  currentProfile?: UserProfile
): Promise<NewYear2027ClaimResult> {
  if (!uid) {
    throw new Error('Please sign in to claim your New Year 2027 reward.');
  }

  if (!isNewYear2027Unlocked()) {
    throw new Error(
      'Your New Year 2027 celebration unlocks right after 00:00 on January 1, 2027.'
    );
  }

  if (!isDeviceOnline()) {
    throw new Error(
      'Please reconnect to the internet to securely claim your New Year 2027 reward.'
    );
  }

  // Ensure any queued offline coins/freezes reach Firestore before running the authoritative transaction
  await flushPendingSyncToFirestore(uid).catch(() => {});

  const userRef = doc(db, 'users', uid);
  const claimRef = doc(db, 'users', uid, 'rewardClaims', NEW_YEAR_2027_CLAIM_DOC_ID);
  const rewardPath = `users/${uid}/rewardClaims/${NEW_YEAR_2027_CLAIM_DOC_ID}`;

  let txResult: {
    baseCoinsAwarded: number;
    freezeBonusCoinsAwarded: number;
    freezesBefore: number;
    freezesAfter: number;
    freezesAlreadyMaxed: boolean;
    newCoinsBalance: number;
    nextCosmetics: string[];
    authoritativeUserData: Partial<UserProfile>;
  };

  try {
    txResult = await runTransaction(db, async (tx) => {
      const [userSnap, claimSnap] = await Promise.all([tx.get(userRef), tx.get(claimRef)]);

      if (!userSnap.exists()) {
        throw new Error('User profile not found. Please reload and try again.');
      }

      const userData = userSnap.data() as Partial<UserProfile>;
      if (claimSnap.exists() || userData.newYear2027Claimed === true) {
        throw new NewYearRewardAlreadyClaimedError();
      }

      const coinsBefore =
        typeof userData.coins === 'number' && Number.isFinite(userData.coins)
          ? Math.max(0, Math.round(userData.coins))
          : STARTER_TRAIL_COINS;

      const freezesBefore =
        typeof userData.streakFreezeCount === 'number' && Number.isFinite(userData.streakFreezeCount)
          ? Math.max(0, Math.min(MAX_STREAK_FREEZES, Math.round(userData.streakFreezeCount)))
          : MAX_STREAK_FREEZES;

      const freezesAlreadyMaxed = freezesBefore >= MAX_STREAK_FREEZES;
      const baseCoinsAwarded = NEW_YEAR_2027_BASE_COINS;
      const freezeBonusCoinsAwarded = freezesAlreadyMaxed ? NEW_YEAR_2027_FREEZE_BONUS_COINS : 0;
      const freezesAfter = MAX_STREAK_FREEZES;
      const newCoinsBalance = Math.min(
        10000000,
        coinsBefore + baseCoinsAwarded + freezeBonusCoinsAwarded
      );

      const existingCosmetics = Array.isArray(userData.unlockedCosmetics)
        ? userData.unlockedCosmetics.filter((x): x is string => typeof x === 'string')
        : [];
      const nextCosmetics = existingCosmetics.slice(0, 20);

      const claimDoc: Omit<NewYearRewardClaim, 'claimedAt'> & { claimedAt: unknown } = {
        id: NEW_YEAR_2027_CLAIM_DOC_ID,
        uid,
        suitId: NEW_YEAR_2027_SUIT_ID,
        baseCoinsAwarded,
        freezeBonusCoinsAwarded,
        freezesBefore,
        freezesAfter,
        claimedAt: serverTimestamp(),
      };

      tx.set(claimRef, claimDoc);
      tx.update(userRef, {
        coins: newCoinsBalance,
        streakFreezeCount: freezesAfter,
        newYear2027Claimed: true,
        newYear2027ClaimedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        baseCoinsAwarded,
        freezeBonusCoinsAwarded,
        freezesBefore,
        freezesAfter,
        freezesAlreadyMaxed,
        newCoinsBalance,
        nextCosmetics,
        authoritativeUserData: userData,
      };
    });
  } catch (err: any) {
    if (err instanceof NewYearRewardAlreadyClaimedError) {
      // Sync local cache to claimed state if server already recorded claim
      const baseFallback = currentProfile || buildEffectiveProfileBaseline(uid);
      const syncedClaimedProfile: UserProfile = {
        ...baseFallback,
        newYear2027Claimed: true,
      };
      saveProfileSnapshotLocally(uid, syncedClaimedProfile);
      await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), syncedClaimedProfile).catch(() => {});
      emitStoreEvent({ type: 'profile', uid, profile: syncedClaimedProfile });
      throw err;
    }

    const code = typeof err?.code === 'string' ? err.code : '';
    const msg = err instanceof Error ? err.message : String(err || '');
    if (code === 'permission-denied' || msg.toLowerCase().includes('permission')) {
      throw new Error(
        'Cannot claim yet or already claimed — make sure your device clock has reached 00:00 on January 1, 2027 and try again.'
      );
    }
    if (isOfflineError(err)) {
      throw new Error(
        'You appear to be offline. Reconnect to the internet to claim your New Year 2027 reward.'
      );
    }
    handleFirestoreError(err, OperationType.WRITE, rewardPath);
  }

  const baseProfile = currentProfile || buildEffectiveProfileBaseline(uid);
  const updatedProfile: UserProfile = {
    ...baseProfile,
    ...txResult.authoritativeUserData,
    uid,
    coins: txResult.newCoinsBalance,
    streakFreezeCount: txResult.freezesAfter,
    unlockedCosmetics: txResult.nextCosmetics,
    newYear2027Claimed: true,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });

  return {
    suitId: NEW_YEAR_2027_SUIT_ID,
    baseCoinsAwarded: txResult.baseCoinsAwarded,
    freezeBonusCoinsAwarded: txResult.freezeBonusCoinsAwarded,
    totalCoinsAwarded: txResult.baseCoinsAwarded + txResult.freezeBonusCoinsAwarded,
    freezesBefore: txResult.freezesBefore,
    freezesAfter: txResult.freezesAfter,
    freezesAlreadyMaxed: txResult.freezesAlreadyMaxed,
    newCoinsBalance: txResult.newCoinsBalance,
    updatedProfile,
  };
}

export async function completeGamifiedLesson(
  uid: string,
  profile: UserProfile,
  course: StudyCourse,
  lessonId: string,
  xpReward: number,
  coinsDelta = 0
): Promise<{ xpAwarded: number; isFirstCompletion: boolean }> {
  const progressSnap = await loadSnapshot<Record<string, CourseProgress>>(
    SNAPSHOT_KEYS.userProgress(uid)
  );
  const existingMap = progressSnap?.data || {};
  const existingCourseProg = existingMap[course.id];

  const q = getPendingQueue(uid);
  const pendingProg = q.courseProgress[course.id];

  const knownCompleted = Array.from(
    new Set([
      ...(course.completedLessonIds || []),
      ...(existingCourseProg?.completedLessonIds || []),
      ...(pendingProg?.completedLessonIds || []),
    ])
  );

  const isFirstCompletion = !knownCompleted.includes(lessonId);
  const baseReward = Math.max(5, Math.round(Number(xpReward) || 0));
  const xpAwarded = isFirstCompletion ? baseReward : Math.max(1, Math.round(baseReward * 0.25));

  const updatedCompletedIds = isFirstCompletion
    ? [...knownCompleted, lessonId].slice(0, 50)
    : knownCompleted.slice(0, 50);

  const prevEarnedXp = Math.max(
    course.earnedXp || 0,
    existingCourseProg?.earnedXp || 0,
    pendingProg?.earnedXp || 0
  );
  const nextEarnedXp = Math.min(100000, prevEarnedXp + xpAwarded);
  const bestQuiz = Math.max(
    course.practiceQuizBestScore || 0,
    existingCourseProg?.practiceQuizBestScore || 0,
    pendingProg?.practiceQuizBestScore || 0
  );

  const updatedCourseProgress: CourseProgress = {
    courseId: course.id,
    uid,
    completedLessonIds: updatedCompletedIds,
    practiceQuizBestScore: bestQuiz,
    earnedXp: nextEarnedXp,
  };

  const baseProfile = buildEffectiveProfileBaseline(uid, profile);
  const nextProgress = computeUpdatedProgress(
    baseProfile,
    xpAwarded,
    isFirstCompletion ? 1 : 0,
    0
  );

  const currentCoins =
    typeof baseProfile.coins === 'number' && Number.isFinite(baseProfile.coins)
      ? Math.round(baseProfile.coins)
      : STARTER_TRAIL_COINS;
  const nextCoins = Math.max(0, Math.min(10000000, currentCoins + Math.round(coinsDelta || 0)));

  let christmasProgressPatch: Partial<UserProfile> = {};
  if (isChristmasSeasonActive()) {
    const prevCamps = Array.isArray(baseProfile.christmasCampsCompleted)
      ? baseProfile.christmasCampsCompleted
      : [];
    const campKey = `${course.id}__${lessonId}`.slice(0, 160);
    const nextCamps = Array.from(new Set([...prevCamps, campKey])).slice(0, 25);

    const lessons = Array.isArray(course.gamifiedCourse?.lessons)
      ? course.gamifiedCourse.lessons
      : [];
    const wasChapterCompletedBefore =
      lessons.length > 0 && lessons.every((l) => knownCompleted.includes(l.id));
    const isChapterCompletedNow =
      lessons.length > 0 && lessons.every((l) => updatedCompletedIds.includes(l.id));
    const replayedEntireChapterInUpdate =
      isChapterCompletedNow &&
      lessons.every((l) => nextCamps.includes(`${course.id}__${l.id}`.slice(0, 160)));

    const prevChapters = Array.isArray(baseProfile.christmasChaptersCompleted)
      ? baseProfile.christmasChaptersCompleted
      : [];
    const nextChapters =
      (!wasChapterCompletedBefore && isChapterCompletedNow) || replayedEntireChapterInUpdate
        ? Array.from(new Set([...prevChapters, course.id.slice(0, 120)])).slice(0, 20)
        : prevChapters;

    christmasProgressPatch = {
      ...(nextCamps.length > 0 ? { christmasCampsCompleted: nextCamps } : {}),
      ...(nextChapters.length > 0 ? { christmasChaptersCompleted: nextChapters } : {}),
    };
  }

  let newYearProgressPatch: Partial<UserProfile> = {};
  if (isNewYearSeasonActive()) {
    const prevNyCamps = Array.isArray(baseProfile.newYearCampsCompleted)
      ? baseProfile.newYearCampsCompleted
      : [];
    const campKey = `${course.id}__${lessonId}`.slice(0, 160);
    const nextNyCamps = Array.from(new Set([...prevNyCamps, campKey])).slice(0, 30);
    const prevNyXp = Math.max(0, Math.round(Number(baseProfile.newYearXpEarned) || 0));
    const nextNyXp = Math.min(1000000, prevNyXp + Math.max(0, Math.round(xpAwarded || 0)));
    newYearProgressPatch = {
      ...(nextNyCamps.length > 0 ? { newYearCampsCompleted: nextNyCamps } : {}),
      ...(nextNyXp > 0 ? { newYearXpEarned: nextNyXp } : {}),
    };
  }

  const candidateProfile: UserProfile = {
    ...baseProfile,
    ...nextProgress,
    ...christmasProgressPatch,
    ...newYearProgressPatch,
    coins: nextCoins,
  };
  const { nextProfile: afterChristmasProfile, newlyUnlocked } =
    applyNewlyCompletedChristmasRewardsToProfile(candidateProfile);
  const { nextProfile: updatedProfile, unlockedNewYearSuit } =
    applyNewYearSuitQuestUnlockToProfile(afterChristmasProfile);

  const nextProgressMap: Record<string, CourseProgress> = {
    ...existingMap,
    [course.id]: updatedCourseProgress,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await Promise.all([
    saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile),
    saveSnapshot(SNAPSHOT_KEYS.userProgress(uid), nextProgressMap),
  ]);

  queueCourseProgressUpdate(
    uid,
    {
      courseId: course.id,
      completedLessonIds: updatedCompletedIds,
      practiceQuizBestScore: bestQuiz,
      earnedXp: nextEarnedXp,
    },
    updatedProfile
  );

  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });
  emitStoreEvent({
    type: 'progress',
    uid,
    courseId: course.id,
    progress: updatedCourseProgress,
  });
  if (newlyUnlocked.length > 0) {
    emitChristmasRewardNotifications(newlyUnlocked);
  }
  if (unlockedNewYearSuit) {
    emitNewYearSuitUnlockedNotification();
  }
  void flushPendingSyncToFirestore(uid).catch(() => {});

  return { xpAwarded, isFirstCompletion };
}

export async function recordPracticeQuizScore(
  uid: string,
  profile: UserProfile,
  course: StudyCourse,
  scorePercent: number,
  coinsDelta = 0
): Promise<number> {
  const xpAwarded = scorePercent >= 70 ? 40 : 15;
  const progressSnap = await loadSnapshot<Record<string, CourseProgress>>(
    SNAPSHOT_KEYS.userProgress(uid)
  );
  const existingMap = progressSnap?.data || {};
  const existingCourseProg = existingMap[course.id];

  const q = getPendingQueue(uid);
  const pendingProg = q.courseProgress[course.id];

  const completedLessonIds = Array.from(
    new Set([
      ...(course.completedLessonIds || []),
      ...(existingCourseProg?.completedLessonIds || []),
      ...(pendingProg?.completedLessonIds || []),
    ])
  ).slice(0, 50);

  const bestScore = Math.min(
    100,
    Math.max(
      course.practiceQuizBestScore || 0,
      existingCourseProg?.practiceQuizBestScore || 0,
      pendingProg?.practiceQuizBestScore || 0,
      Math.round(scorePercent)
    )
  );
  const prevEarnedXp = Math.max(
    course.earnedXp || 0,
    existingCourseProg?.earnedXp || 0,
    pendingProg?.earnedXp || 0
  );
  const nextEarnedXp = Math.min(100000, prevEarnedXp + xpAwarded);

  const updatedCourseProgress: CourseProgress = {
    courseId: course.id,
    uid,
    completedLessonIds,
    practiceQuizBestScore: bestScore,
    earnedXp: nextEarnedXp,
  };

  const baseProfile = buildEffectiveProfileBaseline(uid, profile);
  const nextProgress = computeUpdatedProgress(baseProfile, xpAwarded, 0, 0);
  const currentCoins =
    typeof baseProfile.coins === 'number' && Number.isFinite(baseProfile.coins)
      ? Math.round(baseProfile.coins)
      : STARTER_TRAIL_COINS;
  const nextCoins = Math.max(0, Math.min(10000000, currentCoins + Math.round(coinsDelta || 0)));

  const newYearQuizPatch: Partial<UserProfile> =
    isNewYearSeasonActive() && xpAwarded > 0
      ? {
          newYearXpEarned: Math.min(
            1000000,
            Math.max(0, Math.round(Number(baseProfile.newYearXpEarned) || 0)) +
              Math.max(0, Math.round(xpAwarded))
          ),
        }
      : {};

  const candidateProfile: UserProfile = {
    ...baseProfile,
    ...nextProgress,
    ...newYearQuizPatch,
    coins: nextCoins,
  };
  const { nextProfile: afterChristmasProfile, newlyUnlocked } =
    applyNewlyCompletedChristmasRewardsToProfile(candidateProfile);
  const { nextProfile: updatedProfile, unlockedNewYearSuit } =
    applyNewYearSuitQuestUnlockToProfile(afterChristmasProfile);

  const nextProgressMap: Record<string, CourseProgress> = {
    ...existingMap,
    [course.id]: updatedCourseProgress,
  };

  saveProfileSnapshotLocally(uid, updatedProfile);
  await Promise.all([
    saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile),
    saveSnapshot(SNAPSHOT_KEYS.userProgress(uid), nextProgressMap),
  ]);

  queueCourseProgressUpdate(
    uid,
    {
      courseId: course.id,
      completedLessonIds,
      practiceQuizBestScore: bestScore,
      earnedXp: nextEarnedXp,
    },
    updatedProfile
  );

  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });
  emitStoreEvent({
    type: 'progress',
    uid,
    courseId: course.id,
    progress: updatedCourseProgress,
  });
  if (newlyUnlocked.length > 0) {
    emitChristmasRewardNotifications(newlyUnlocked);
  }
  if (unlockedNewYearSuit) {
    emitNewYearSuitUnlockedNotification();
  }
  void flushPendingSyncToFirestore(uid).catch(() => {});

  return xpAwarded;
}

export async function reviewFlashcardSm2(
  uid: string,
  profile: UserProfile,
  card: Flashcard,
  rating: ReviewRating,
  coinsDelta = 0
): Promise<void> {
  const sm2 = calculateSm2(card, rating);
  // Flashcard reviews strengthen memory, daily streak, and Trail Coins without granting XP or leaderboard entry
  const xpAwarded = 0;

  const updatedCard: Flashcard = {
    ...card,
    easeFactor: sm2.easeFactor,
    interval: sm2.interval,
    repetitions: sm2.repetitions,
    nextReviewAt: sm2.nextReviewAt,
    lastReviewedAt: sm2.lastReviewedAt,
    masteryLevel: sm2.masteryLevel,
  };

  const baseProfile = buildEffectiveProfileBaseline(uid, profile);
  const nextProgress = computeUpdatedProgress(baseProfile, xpAwarded, 0, 1);
  const currentCoins =
    typeof baseProfile.coins === 'number' && Number.isFinite(baseProfile.coins)
      ? Math.round(baseProfile.coins)
      : STARTER_TRAIL_COINS;
  const nextCoins = Math.max(0, Math.min(10000000, currentCoins + Math.round(coinsDelta || 0)));

  const candidateProfile: UserProfile = {
    ...baseProfile,
    ...nextProgress,
    coins: nextCoins,
  };
  const { nextProfile: updatedProfile, newlyUnlocked } =
    applyNewlyCompletedChristmasRewardsToProfile(candidateProfile);

  const cardsSnap = await loadSnapshot<Flashcard[]>(SNAPSHOT_KEYS.userFlashcards(uid));
  if (cardsSnap?.data) {
    const nextCards = cardsSnap.data
      .map((c) => (c.id === card.id ? updatedCard : c))
      .sort((a, b) => a.nextReviewAt - b.nextReviewAt);
    await saveSnapshot(SNAPSHOT_KEYS.userFlashcards(uid), nextCards);
  }

  saveProfileSnapshotLocally(uid, updatedProfile);
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);

  queueFlashcardPatch(
    uid,
    {
      cardId: card.id,
      easeFactor: sm2.easeFactor,
      interval: sm2.interval,
      repetitions: sm2.repetitions,
      nextReviewAt: sm2.nextReviewAt,
      lastReviewedAt: sm2.lastReviewedAt,
      masteryLevel: sm2.masteryLevel,
    },
    updatedProfile
  );

  emitStoreEvent({ type: 'flashcard', uid, card: updatedCard });
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });
  if (newlyUnlocked.length > 0) {
    emitChristmasRewardNotifications(newlyUnlocked);
  }
  void flushPendingSyncToFirestore(uid).catch(() => {});
}

export async function updateDailyGoalXp(
  uid: string,
  dailyGoalXp: number,
  profile?: UserProfile
): Promise<void> {
  const clampedGoal = Math.max(10, Math.min(5000, Math.round(Number(dailyGoalXp) || 100)));
  const idbSnap = !profile
    ? await loadSnapshot<UserProfile>(SNAPSHOT_KEYS.userProfile(uid))
    : null;
  const baseProfile = buildEffectiveProfileBaseline(uid, profile || idbSnap?.data);
  const updatedProfile: UserProfile = {
    ...baseProfile,
    dailyGoalXp: clampedGoal,
  };
  await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
  queueProfileUpdate(uid, updatedProfile, { leaderboardDirty: false });
  emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });
  void flushPendingSyncToFirestore(uid).catch(() => {});
}

/**
 * Flushes all coalesced pending progress, XP, coin, flashcard, and custom quiz play
 * updates to Firestore in a minimal chunked batch. Called every 5 minutes when dirty,
 * on app pause/close, on reconnect, and before manual library reload or sign-out.
 */
export async function flushPendingSyncToFirestore(
  uid: string
): Promise<{ flushedCount: number; skippedOffline?: boolean }> {
  if (!uid) return { flushedCount: 0 };

  const existingInFlight = inFlightFlushByUid.get(uid);
  if (existingInFlight) {
    return existingInFlight;
  }

  const runFlush = async (): Promise<{ flushedCount: number; skippedOffline?: boolean }> => {
    const q = getPendingQueue(uid);
    if (!q.dirty) return { flushedCount: 0 };

    if (!isDeviceOnline()) {
      return { flushedCount: 0, skippedOffline: true };
    }

    const flushedSnapshot: PendingSyncQueue = JSON.parse(JSON.stringify(q));
    const userRef = doc(db, 'users', uid);
    const leaderRef = doc(db, 'leaderboard', uid);

    try {
      const [userSnap, leaderSnap] = await Promise.all([
        flushedSnapshot.profileDirty
          ? getDocOfflineSafe(userRef).catch(() => null)
          : Promise.resolve(null),
        flushedSnapshot.leaderboardDirty
          ? getDocOfflineSafe(leaderRef).catch(() => null)
          : Promise.resolve(null),
      ]);

      const userExists = Boolean(userSnap?.exists());
      const userData = userExists ? (userSnap!.data() as Partial<UserProfile>) : {};
      const leaderExists = Boolean(leaderSnap?.exists());
      const leaderData = leaderExists ? (leaderSnap!.data() as Partial<LeaderboardEntry>) : {};

      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      if (flushedSnapshot.profileDirty && flushedSnapshot.profile && userExists) {
        const p = flushedSnapshot.profile;
        const safeXp = Math.min(
          10000000,
          Math.max(
            0,
            Math.round(Number(userData.totalXp) || 0),
            Math.round(Number(leaderData.totalXp) || 0),
            p.totalXp
          )
        );
        const safeLevel = Math.min(
          500,
          Math.max(
            1,
            Math.round(Number(userData.level) || 1),
            Math.round(Number(leaderData.level) || 1),
            p.level,
            computeLevel(safeXp)
          )
        );
        const safeLongestStreak = Math.min(
          10000,
          Math.max(Number(userData.longestStreak) || 0, p.longestStreak)
        );
        const safeLessons = Math.min(
          100000,
          Math.max(
            Number(userData.lessonsCompletedCount) || 0,
            Number(leaderData.lessonsCompletedCount) || 0,
            p.lessonsCompletedCount
          )
        );
        const safeCards = Math.min(
          1000000,
          Math.max(Number(userData.cardsReviewedCount) || 0, p.cardsReviewedCount)
        );
        const mergedDates = Array.from(
          new Set([
            ...(Array.isArray(userData.studyHistoryDates) ? userData.studyHistoryDates : []),
            ...(Array.isArray(p.studyHistoryDates) ? p.studyHistoryDates : []),
          ])
        )
          .filter((d) => typeof d === 'string' && d.length > 0)
          .sort()
          .slice(-90);

        const safeLeagueId = normalizeLeagueId(p.leagueId || userData.leagueId);
        const currentWeek = getCurrentLeagueWeekKey();
        const safeWeekKey = (p.leagueWeekKey || userData.leagueWeekKey || currentWeek).slice(0, 20);
        const sameWeekUser = userData.leagueWeekKey === safeWeekKey;
        const safeLeagueXp = Math.min(
          10000000,
          Math.max(
            0,
            Math.round(Number(p.leagueXp) || 0),
            sameWeekUser ? Math.round(Number(userData.leagueXp) || 0) : 0
          )
        );
        const safeFinalsWins = Math.min(
          1000,
          Math.max(
            0,
            Math.round(Number(userData.finalsWins) || 0),
            Math.round(Number(p.finalsWins) || 0)
          )
        );

        const safeLastStudyDate = maxDateKey(p.lastStudyDate, userData.lastStudyDate, ...mergedDates);
        const safeFrozenDate = maxDateKey(p.streakFrozenDate, userData.streakFrozenDate);
        const userUpdate: Record<string, unknown> = {
          totalXp: safeXp,
          level: safeLevel,
          streakDays: Math.max(0, Math.min(10000, p.streakDays)),
          longestStreak: safeLongestStreak,
          lastStudyDate: safeLastStudyDate.slice(0, 20),
          dailyXp: Math.max(0, Math.min(100000, p.dailyXp)),
          studyHistoryDates: mergedDates,
          lessonsCompletedCount: safeLessons,
          cardsReviewedCount: safeCards,
          coins: Math.max(0, Math.min(10000000, Math.round(p.coins))),
          leagueId: safeLeagueId,
          leagueWeekKey: safeWeekKey,
          leagueXp: safeLeagueXp,
          finalsWins: safeFinalsWins,
          updatedAt: serverTimestamp(),
        };
        if (typeof p.dailyGoalXp === 'number') {
          userUpdate.dailyGoalXp = Math.max(10, Math.min(5000, Math.round(p.dailyGoalXp)));
        }
        if (typeof p.streakFreezeCount === 'number') {
          userUpdate.streakFreezeCount = Math.max(0, Math.min(2, Math.round(p.streakFreezeCount)));
        }
        if (safeFrozenDate) {
          userUpdate.streakFrozenDate = safeFrozenDate.slice(0, 20);
        }
        if (typeof p.weekendAmuletCount === 'number') {
          const serverAmulets = sanitizeWeekendAmuletCount(userData.weekendAmuletCount);
          const nextAmulets = Math.min(serverAmulets, sanitizeWeekendAmuletCount(p.weekendAmuletCount));
          if (nextAmulets < serverAmulets) {
            userUpdate.weekendAmuletCount = nextAmulets;
          }
        }
        const safeWeekendWeekKey = sanitizeWeekendAmuletWeekKey(p.weekendAmuletWeekKey);
        if (safeWeekendWeekKey && safeWeekendWeekKey !== userData.weekendAmuletWeekKey) {
          userUpdate.weekendAmuletWeekKey = safeWeekendWeekKey;
        }
        const serverUnlocked = Array.isArray(userData.unlockedCosmetics)
          ? userData.unlockedCosmetics.filter((x): x is string => typeof x === 'string')
          : [];
        const mergedChristmasCamps = Array.from(
          new Set([
            ...(Array.isArray(userData.christmasCampsCompleted)
              ? userData.christmasCampsCompleted
              : []),
            ...(Array.isArray(p.christmasCampsCompleted) ? p.christmasCampsCompleted : []),
          ])
        )
          .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 160)
          .slice(0, 25);
        const mergedChristmasChapters = Array.from(
          new Set([
            ...(Array.isArray(userData.christmasChaptersCompleted)
              ? userData.christmasChaptersCompleted
              : []),
            ...(Array.isArray(p.christmasChaptersCompleted)
              ? p.christmasChaptersCompleted
              : []),
          ])
        )
          .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 120)
          .slice(0, 20);
        const mergedChristmasSeconds = Math.min(
          1000000,
          Math.max(
            0,
            Math.round(Number(userData.christmasLearningSeconds) || 0),
            Math.round(Number(p.christmasLearningSeconds) || 0)
          )
        );
        if (
          mergedChristmasCamps.length >
          (Array.isArray(userData.christmasCampsCompleted)
            ? userData.christmasCampsCompleted.length
            : 0)
        ) {
          userUpdate.christmasCampsCompleted = mergedChristmasCamps;
        }
        if (
          mergedChristmasChapters.length >
          (Array.isArray(userData.christmasChaptersCompleted)
            ? userData.christmasChaptersCompleted.length
            : 0)
        ) {
          userUpdate.christmasChaptersCompleted = mergedChristmasChapters;
        }
        if (mergedChristmasSeconds > (Number(userData.christmasLearningSeconds) || 0)) {
          userUpdate.christmasLearningSeconds = mergedChristmasSeconds;
        }
        const mergedNewYearCamps = Array.from(
          new Set([
            ...(Array.isArray(userData.newYearCampsCompleted)
              ? userData.newYearCampsCompleted
              : []),
            ...(Array.isArray(p.newYearCampsCompleted) ? p.newYearCampsCompleted : []),
          ])
        )
          .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 160)
          .slice(0, 30);
        const mergedNewYearXp = Math.min(
          1000000,
          Math.max(
            0,
            Math.round(Number(userData.newYearXpEarned) || 0),
            Math.round(Number(p.newYearXpEarned) || 0)
          )
        );
        if (
          mergedNewYearCamps.length >
          (Array.isArray(userData.newYearCampsCompleted)
            ? userData.newYearCampsCompleted.length
            : 0)
        ) {
          userUpdate.newYearCampsCompleted = mergedNewYearCamps;
        }
        if (mergedNewYearXp > (Number(userData.newYearXpEarned) || 0)) {
          userUpdate.newYearXpEarned = mergedNewYearXp;
        }

        const resolvedStreakDays = mergeStreakDaysRespectingReset(userData, p);
        userUpdate.streakDays = Math.max(0, Math.min(10000, resolvedStreakDays));

        const effectiveQuestState = {
          streakDays: resolvedStreakDays,
          lastStudyDate: safeLastStudyDate.slice(0, 20),
          studyHistoryDates: mergedDates,
          ...(safeFrozenDate ? { streakFrozenDate: safeFrozenDate.slice(0, 20) } : {}),
          streakFreezeCount:
            typeof p.streakFreezeCount === 'number'
              ? Math.max(0, Math.min(2, Math.round(p.streakFreezeCount)))
              : typeof userData.streakFreezeCount === 'number'
              ? userData.streakFreezeCount
              : 2,
          weekendAmuletCount:
            typeof userUpdate.weekendAmuletCount === 'number'
              ? (userUpdate.weekendAmuletCount as number)
              : userData.weekendAmuletCount,
          weekendAmuletWeekKey:
            safeWeekendWeekKey || userData.weekendAmuletWeekKey,
          christmasCampsCompleted: mergedChristmasCamps,
          christmasChaptersCompleted: mergedChristmasChapters,
          christmasLearningSeconds: mergedChristmasSeconds,
          newYearCampsCompleted: mergedNewYearCamps,
          newYearXpEarned: mergedNewYearXp,
        };
        const candidateTaskUnlocked = Array.isArray(p.unlockedCosmetics)
          ? p.unlockedCosmetics.filter((id) => {
              if (id === NEW_YEAR_2027_SUIT_ID) {
                return Boolean(
                  isNewYearSeasonActive() &&
                    getNewYearSuitQuestProgress(effectiveQuestState).completed
                );
              }
              const cItem = getChristmasShopItemById(id);
              return Boolean(
                cItem &&
                  isChristmasSeasonActive() &&
                  getChristmasTaskProgress(cItem, effectiveQuestState).completed
              );
            })
          : [];
        const syncedUnlocked = Array.from(
          new Set([...serverUnlocked, ...candidateTaskUnlocked])
        ).slice(0, 20);
        if (syncedUnlocked.length > serverUnlocked.length) {
          userUpdate.unlockedCosmetics = syncedUnlocked;
        }

        if (Array.isArray(p.equippedMascotGear)) {
          userUpdate.equippedMascotGear = sanitizeEquippedMascotGear(
            p.equippedMascotGear,
            syncedUnlocked
          );
        }
        if (p.avatarFrame !== undefined) {
          userUpdate.avatarFrame = sanitizeAvatarFrame(p.avatarFrame, syncedUnlocked);
        }
        if (p.climberTitle !== undefined) {
          userUpdate.climberTitle = sanitizeClimberTitle(p.climberTitle, syncedUnlocked);
        }
        if (p.nameplateEffect !== undefined) {
          userUpdate.nameplateEffect = sanitizeNameplateEffect(p.nameplateEffect, syncedUnlocked);
        }
        if (p.victoryCelebration !== undefined) {
          userUpdate.victoryCelebration = sanitizeVictoryCelebration(
            p.victoryCelebration,
            syncedUnlocked
          );
        }

        ops.push((b) => b.update(userRef, userUpdate));

        const isAdminAcct = isAdminIdentity(uid, userData.email);
        const joinedCurrentWeek = safeWeekKey === currentWeek && safeLeagueXp > 0;
        if (
          flushedSnapshot.leaderboardDirty &&
          !isAdminAcct &&
          p.role !== 'teacher' &&
          userData.role !== 'teacher'
        ) {
          const safeName =
            String(userData.displayName || p.displayName || 'Student')
              .trim()
              .slice(0, 80) || 'Student';
          const safeAvatar = sanitizeAvatarConfig(userData.avatar || p.avatar);
          const pubFrame = sanitizeAvatarFrame(
            p.avatarFrame !== undefined ? p.avatarFrame : userData.avatarFrame,
            serverUnlocked
          );
          const pubTitle = sanitizeClimberTitle(
            p.climberTitle !== undefined ? p.climberTitle : userData.climberTitle,
            serverUnlocked
          );
          const pubNameplate = sanitizeNameplateEffect(
            p.nameplateEffect !== undefined ? p.nameplateEffect : userData.nameplateEffect,
            serverUnlocked
          );
          if (leaderExists) {
            const leaderUpdate: Record<string, unknown> = {
              displayName: safeName,
              totalXp: safeXp,
              level: safeLevel,
              streakDays: Math.max(0, Math.min(10000, p.streakDays)),
              lessonsCompletedCount: safeLessons,
              leagueId: safeLeagueId,
              leagueWeekKey: safeWeekKey,
              leagueXp: safeLeagueXp,
              finalsWins: safeFinalsWins,
              isPublic: joinedCurrentWeek,
              updatedAt: serverTimestamp(),
            };
            if (safeAvatar) {
              leaderUpdate.avatar = safeAvatar;
            }
            if (p.avatarFrame !== undefined || userData.avatarFrame !== undefined) {
              leaderUpdate.avatarFrame = pubFrame;
            }
            if (p.climberTitle !== undefined || userData.climberTitle !== undefined) {
              leaderUpdate.climberTitle = pubTitle;
            }
            if (p.nameplateEffect !== undefined || userData.nameplateEffect !== undefined) {
              leaderUpdate.nameplateEffect = pubNameplate;
            }
            ops.push((b) => b.update(leaderRef, leaderUpdate));
          } else if (joinedCurrentWeek) {
            const leaderCreate: Record<string, unknown> = {
              uid,
              displayName: safeName,
              totalXp: safeXp,
              level: safeLevel,
              streakDays: Math.max(0, Math.min(10000, p.streakDays)),
              lessonsCompletedCount: safeLessons,
              leagueId: safeLeagueId,
              leagueWeekKey: safeWeekKey,
              leagueXp: safeLeagueXp,
              finalsWins: safeFinalsWins,
              isPublic: true,
              updatedAt: serverTimestamp(),
            };
            if (typeof userData.photoURL === 'string' && userData.photoURL) {
              leaderCreate.photoURL = userData.photoURL.slice(0, 500);
            }
            if (safeAvatar) {
              leaderCreate.avatar = safeAvatar;
            }
            if (pubFrame) leaderCreate.avatarFrame = pubFrame;
            if (pubTitle) leaderCreate.climberTitle = pubTitle;
            if (pubNameplate) leaderCreate.nameplateEffect = pubNameplate;
            ops.push((b) => b.set(leaderRef, leaderCreate));
          }

          // Keep local leaderboard snapshot synchronized with weekly participation
          try {
            const lbSnap = await loadSnapshot<LeaderboardEntry[]>(SNAPSHOT_KEYS.leaderboard);
            if (lbSnap?.data) {
              const filtered = lbSnap.data.filter(
                (entry) => entry.uid !== uid && hasJoinedLeagueWeek(entry, currentWeek)
              );
              if (joinedCurrentWeek) {
                filtered.push({
                  uid,
                  displayName: safeName,
                  ...(typeof userData.photoURL === 'string' && userData.photoURL
                    ? { photoURL: userData.photoURL.slice(0, 500) }
                    : {}),
                  ...(safeAvatar ? { avatar: safeAvatar } : {}),
                  ...(pubFrame ? { avatarFrame: pubFrame } : {}),
                  ...(pubTitle ? { climberTitle: pubTitle } : {}),
                  ...(pubNameplate ? { nameplateEffect: pubNameplate } : {}),
                  totalXp: safeXp,
                  level: safeLevel,
                  streakDays: Math.max(0, Math.min(10000, p.streakDays)),
                  lessonsCompletedCount: safeLessons,
                  leagueId: safeLeagueId,
                  leagueWeekKey: safeWeekKey,
                  leagueXp: safeLeagueXp,
                  finalsWins: safeFinalsWins,
                  isPublic: true,
                });
              }
              await saveSnapshot(SNAPSHOT_KEYS.leaderboard, filtered, lbSnap.maxUpdatedAtMs);
            }
          } catch {
            // non-critical snapshot update
          }
        }
      }

      // Course progress docs
      const progressEntries = Object.values(flushedSnapshot.courseProgress);
      if (progressEntries.length > 0 && userExists) {
        const progressChecks = await Promise.all(
          progressEntries.map(async (entry) => {
            const pRef = doc(db, 'users', uid, 'courseProgress', entry.courseId);
            const [pSnap, cSnap] = await Promise.all([
              getDocOfflineSafe(pRef).catch(() => null),
              getDocOfflineSafe(doc(db, 'courses', entry.courseId)).catch(() => null),
            ]);
            return { entry, pRef, pSnap, courseExists: cSnap ? cSnap.exists() : true };
          })
        );

        for (const { entry, pRef, pSnap, courseExists } of progressChecks) {
          if (pSnap?.exists()) {
            const existing = pSnap.data() as Partial<CourseProgress>;
            const mergedLessons = Array.from(
              new Set([
                ...(Array.isArray(existing.completedLessonIds) ? existing.completedLessonIds : []),
                ...entry.completedLessonIds,
              ])
            ).slice(0, 50);
            ops.push((b) =>
              b.update(pRef, {
                completedLessonIds: mergedLessons,
                practiceQuizBestScore: Math.min(
                  100,
                  Math.max(Number(existing.practiceQuizBestScore) || 0, entry.practiceQuizBestScore)
                ),
                earnedXp: Math.min(
                  100000,
                  Math.max(Number(existing.earnedXp) || 0, entry.earnedXp)
                ),
                updatedAt: serverTimestamp(),
              })
            );
          } else if (courseExists) {
            ops.push((b) =>
              b.set(pRef, {
                courseId: entry.courseId,
                uid,
                completedLessonIds: entry.completedLessonIds.slice(0, 50),
                practiceQuizBestScore: Math.min(100, Math.max(0, entry.practiceQuizBestScore)),
                earnedXp: Math.min(100000, Math.max(0, entry.earnedXp)),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }

      // Flashcards SM-2 patches
      for (const patch of Object.values(flushedSnapshot.flashcards)) {
        const cardRef = doc(db, 'users', uid, 'flashcards', patch.cardId);
        ops.push((b) =>
          b.update(cardRef, {
            easeFactor: Math.max(1.3, Math.min(5.0, patch.easeFactor)),
            interval: Math.max(0, Math.min(36500, patch.interval)),
            repetitions: Math.max(0, Math.min(10000, patch.repetitions)),
            nextReviewAt: Math.max(0, patch.nextReviewAt),
            lastReviewedAt: Math.max(0, patch.lastReviewedAt),
            masteryLevel: patch.masteryLevel,
            updatedAt: serverTimestamp(),
          })
        );
      }

      // Custom quiz stats patches
      for (const qPatch of Object.values(flushedSnapshot.customQuizzes)) {
        const qRef = doc(db, 'users', uid, 'customQuizzes', qPatch.quizId);
        ops.push((b) =>
          b.update(qRef, {
            bestScorePercent: Math.min(100, Math.max(0, qPatch.bestScorePercent)),
            timesPlayed: Math.min(100000, Math.max(0, qPatch.timesPlayed)),
            updatedAt: serverTimestamp(),
          })
        );
      }

      if (ops.length === 0) {
        markQueueItemsFlushed(uid, flushedSnapshot);
        return { flushedCount: 0 };
      }

      const chunkSize = 350;
      for (let i = 0; i < ops.length; i += chunkSize) {
        const batch = writeBatch(db);
        ops.slice(i, i + chunkSize).forEach((applyOp) => applyOp(batch));
        await awaitOfflineQueueableWrite(batch.commit(), `users/${uid}/batchSync`);
      }

      markQueueItemsFlushed(uid, flushedSnapshot);
      return { flushedCount: ops.length };
    } catch (err) {
      // If a secondary item (e.g., deleted flashcard/customQuiz) caused batch rejection,
      // persist at least the user's profile & leaderboard safely so XP/coins are never lost.
      if (isOfflineError(err)) {
        return { flushedCount: 0, skippedOffline: true };
      }
      try {
        if (flushedSnapshot.profileDirty && flushedSnapshot.profile) {
          const userSnap = await getDocOfflineSafe(userRef).catch(() => null);
          if (userSnap?.exists()) {
            const p = flushedSnapshot.profile;
            const userData = userSnap.data() as Partial<UserProfile>;
            const safeXp = Math.max(Number(userData.totalXp) || 0, p.totalXp);
            await awaitOfflineQueueableWrite(
              updateDoc(userRef, {
                totalXp: safeXp,
                level: Math.max(Number(userData.level) || 1, p.level, computeLevel(safeXp)),
                streakDays: Math.max(0, p.streakDays),
                longestStreak: Math.max(Number(userData.longestStreak) || 0, p.longestStreak),
                lastStudyDate: maxDateKey(p.lastStudyDate, userData.lastStudyDate).slice(0, 20),
                dailyXp: Math.max(0, p.dailyXp),
                lessonsCompletedCount: Math.max(
                  Number(userData.lessonsCompletedCount) || 0,
                  p.lessonsCompletedCount
                ),
                cardsReviewedCount: Math.max(
                  Number(userData.cardsReviewedCount) || 0,
                  p.cardsReviewedCount
                ),
                coins: Math.max(0, Math.min(10000000, Math.round(p.coins))),
                updatedAt: serverTimestamp(),
              }),
              `users/${uid}`
            );
            markQueueItemsFlushed(uid, flushedSnapshot);
            return { flushedCount: 1 };
          }
        }
      } catch {
        // leave queue intact for retry
      }
      console.warn('Deferred sync flush failed, keeping queue for next retry:', err);
      return { flushedCount: 0 };
    }
  };

  const promise = runFlush().finally(() => {
    inFlightFlushByUid.delete(uid);
  });
  inFlightFlushByUid.set(uid, promise);
  return promise;
}

export async function deleteCourseAndFlashcards(uid: string, courseId: string): Promise<void> {
  const coursePath = `courses/${courseId}`;
  try {
    const [cardsSnap, progressSnap, legacyCourseSnap, customQuizzesSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'flashcards'), where('uid', '==', uid))),
      getDoc(doc(db, 'users', uid, 'courseProgress', courseId)),
      getDoc(doc(db, 'users', uid, 'courses', courseId)),
      getDocs(query(collection(db, 'users', uid, 'customQuizzes'), where('uid', '==', uid))),
    ]);

    const matchingCardRefs = cardsSnap.docs
      .filter((d) => d.data().courseId === courseId)
      .map((d) => d.ref);
    const matchingQuizRefs = customQuizzesSnap.docs
      .filter((d) => d.data().courseId === courseId)
      .map((d) => d.ref);

    const refsToDelete = [...matchingCardRefs, ...matchingQuizRefs, doc(db, 'courses', courseId)];
    if (progressSnap.exists()) {
      refsToDelete.push(progressSnap.ref);
    }
    if (legacyCourseSnap.exists()) {
      refsToDelete.push(legacyCourseSnap.ref);
    }

    const chunkSize = 400;
    for (let i = 0; i < refsToDelete.length; i += chunkSize) {
      const batch = writeBatch(db);
      refsToDelete.slice(i, i + chunkSize).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }

    for (const key of [SNAPSHOT_KEYS.sharedCourses, SNAPSHOT_KEYS.adminSharedCourses]) {
      const coursesSnap = await loadSnapshot<StudyCourse[]>(key);
      if (coursesSnap?.data) {
        const nextCourses = coursesSnap.data.filter((c) => c.id !== courseId);
        await saveSnapshot(key, nextCourses, coursesSnap.maxUpdatedAtMs);
      }
    }
    const cardsSnapshot = await loadSnapshot<Flashcard[]>(SNAPSHOT_KEYS.userFlashcards(uid));
    if (cardsSnapshot?.data) {
      await saveSnapshot(
        SNAPSHOT_KEYS.userFlashcards(uid),
        cardsSnapshot.data.filter((f) => f.courseId !== courseId)
      );
    }
    const progSnapshot = await loadSnapshot<Record<string, CourseProgress>>(SNAPSHOT_KEYS.userProgress(uid));
    if (progSnapshot?.data && progSnapshot.data[courseId]) {
      const nextProg = { ...progSnapshot.data };
      delete nextProg[courseId];
      await saveSnapshot(SNAPSHOT_KEYS.userProgress(uid), nextProg);
    }
    if (isAdminUser(auth.currentUser)) {
      const metaSnapshot = await loadSnapshot<Record<string, AdminCourseGenerationMeta>>(
        SNAPSHOT_KEYS.adminCourseMeta
      );
      if (metaSnapshot?.data && metaSnapshot.data[courseId]) {
        const nextMeta = { ...metaSnapshot.data };
        delete nextMeta[courseId];
        await saveSnapshot(SNAPSHOT_KEYS.adminCourseMeta, nextMeta, metaSnapshot.maxUpdatedAtMs);
      }
      void deleteDoc(doc(db, 'adminCourseMeta', courseId)).catch(() => {
        // Best-effort cleanup; ignore if rules not yet published or doc missing
      });
    }
    emitStoreEvent({ type: 'courseDeleted', courseId });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, coursePath);
  }
}

export async function updateDisplayName(uid: string, displayName: string): Promise<void> {
  const cleaned = displayName.trim().slice(0, 80);
  if (!cleaned) {
    throw new Error('Display name cannot be empty.');
  }
  const userPath = `users/${uid}`;
  try {
    // 1. Update user profile directly
    await awaitOfflineQueueableWrite(
      updateDoc(doc(db, 'users', uid), {
        displayName: cleaned,
        updatedAt: serverTimestamp(),
      }),
      userPath
    );

    // 2. Also keep leaderboard entry in sync if one exists, without blocking the profile update
    try {
      const leaderRef = doc(db, 'leaderboard', uid);
      const leaderSnap = await getDocOfflineSafe(leaderRef).catch(() => null);
      if (leaderSnap?.exists()) {
        await updateDoc(leaderRef, {
          displayName: cleaned,
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('[Leaderboard name sync non-fatal warning]', err);
        });
      }
    } catch {
      // Non-blocking leaderboard sync
    }

    const existingSnap = await loadSnapshot<UserProfile>(SNAPSHOT_KEYS.userProfile(uid));
    const base = existingSnap?.data;
    const updated: UserProfile = {
      ...(base || {
        uid,
        displayName: cleaned,
        role: 'student',
        totalXp: 0,
        level: 1,
        streakDays: 0,
        longestStreak: 0,
        lastStudyDate: '',
        dailyXp: 0,
        dailyGoalXp: 100,
        studyHistoryDates: [],
        lessonsCompletedCount: 0,
        cardsReviewedCount: 0,
        coins: STARTER_TRAIL_COINS,
        streakFreezeCount: 2,
      }),
      displayName: cleaned,
    };
    await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updated);
    saveProfileSnapshotLocally(uid, updated);
    emitStoreEvent({ type: 'profile', uid, profile: updated });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function updateUserAvatar(
  uid: string,
  avatar: AvatarConfig,
  currentProfile?: UserProfile
): Promise<AvatarConfig> {
  const cleanAvatar = sanitizeAvatarConfig(avatar);
  if (!cleanAvatar) {
    throw new Error('Invalid avatar configuration.');
  }
  const userPath = `users/${uid}`;
  try {
    const existingSnap = await loadSnapshot<UserProfile>(SNAPSHOT_KEYS.userProfile(uid));
    const baseProfile = currentProfile || existingSnap?.data;

    const profileEmail = baseProfile?.email || auth.currentUser?.email;
    const isAdminAcct = isAdminIdentity(uid, profileEmail);

    if (!isAdminAcct) {
      const neededSpecialIds: string[] = [];
      if (cleanAvatar.outfit === NEW_YEAR_2027_SUIT_ID) {
        neededSpecialIds.push(NEW_YEAR_2027_SUIT_ID);
      } else if (isChristmasCosmeticId(cleanAvatar.outfit)) {
        neededSpecialIds.push(cleanAvatar.outfit);
      }
      if (isChristmasCosmeticId(cleanAvatar.hat)) {
        neededSpecialIds.push(cleanAvatar.hat);
      }

      if (neededSpecialIds.length > 0) {
        const localUnlocked = new Set(baseProfile?.unlockedCosmetics || []);
        let missing = neededSpecialIds.filter((id) => !localUnlocked.has(id));
        if (missing.length > 0) {
          const liveUserSnap = await getDocOfflineSafe(doc(db, 'users', uid)).catch(() => null);
          const liveData = liveUserSnap?.exists() ? (liveUserSnap.data() as Partial<UserProfile>) : null;
          const liveUnlocked = new Set(liveData?.unlockedCosmetics || []);
          if (liveData?.newYear2027Claimed === true) {
            liveUnlocked.add(NEW_YEAR_2027_SUIT_ID);
          }
          missing = neededSpecialIds.filter((id) => !liveUnlocked.has(id));
        }
        if (missing.length > 0) {
          const missingId = missing[0];
          if (missingId === NEW_YEAR_2027_SUIT_ID) {
            throw new Error(
              'Complete the New Year Quest in the Shop (20 Camps + 1,000 XP during Jan 1–9) to unlock the 2027 New Year Suit!'
            );
          }
          const christmasItem = getChristmasShopItemById(missingId);
          throw new Error(
            `Unlock ${christmasItem?.title || 'this seasonal cosmetic'} via Holiday Quests in the Shop first!`
          );
        }
      }
    }

    // 1. Update or create user profile document directly
    const userRef = doc(db, 'users', uid);
    const liveDoc = await getDocOfflineSafe(userRef).catch(() => null);

    if (!liveDoc?.exists()) {
      const assignedRole = isAdminAcct ? 'admin' : (baseProfile?.role === 'teacher' ? 'teacher' : 'student');
      const displayName = (baseProfile?.displayName || auth.currentUser?.displayName || (isAdminAcct ? 'Admin' : 'Student')).slice(0, 80);
      const email = baseProfile?.email || auth.currentUser?.email || undefined;
      const photoURL = baseProfile?.photoURL || auth.currentUser?.photoURL || undefined;

      const initialDoc: Record<string, unknown> = {
        uid,
        displayName,
        role: assignedRole,
        totalXp: Math.max(0, Math.round(Number(baseProfile?.totalXp) || 0)),
        level: Math.max(1, Math.round(Number(baseProfile?.level) || 1)),
        streakDays: Math.max(0, Math.round(Number(baseProfile?.streakDays) || 0)),
        longestStreak: Math.max(0, Math.round(Number(baseProfile?.longestStreak) || 0)),
        lastStudyDate: getLocalDateKey(),
        dailyXp: 0,
        dailyGoalXp: 100,
        studyHistoryDates: [],
        lessonsCompletedCount: 0,
        cardsReviewedCount: 0,
        coins: 250,
        streakFreezeCount: 2,
        avatar: cleanAvatar,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (email) initialDoc.email = email;
      if (photoURL) initialDoc.photoURL = photoURL;

      await awaitOfflineQueueableWrite(
        setDoc(userRef, initialDoc),
        userPath
      );
    } else {
      await awaitOfflineQueueableWrite(
        updateDoc(userRef, {
          avatar: cleanAvatar,
          updatedAt: serverTimestamp(),
        }),
        userPath
      );
    }

    // 2. Separately update or remove from leaderboard (never block profile avatar if leaderboard fails)
    if (isAdminAcct) {
      await deleteDoc(doc(db, 'leaderboard', uid)).catch(() => {});
    } else {
      const leaderSnap = await getDocOfflineSafe(doc(db, 'leaderboard', uid)).catch(() => null);
      if (leaderSnap?.exists()) {
        await updateDoc(doc(db, 'leaderboard', uid), {
          avatar: cleanAvatar,
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Non-blocking leaderboard avatar sync failed:', err);
        });
      }
    }

    const effectiveProfile: UserProfile = baseProfile
      ? { ...baseProfile, avatar: cleanAvatar }
      : {
          uid,
          displayName: auth.currentUser?.displayName || (isAdminAcct ? 'Admin' : 'Student'),
          role: isAdminAcct ? 'admin' : 'student',
          avatar: cleanAvatar,
          totalXp: 0,
          level: 1,
          streakDays: 0,
          longestStreak: 0,
          lastStudyDate: getLocalDateKey(),
          dailyXp: 0,
          dailyGoalXp: 100,
          studyHistoryDates: [],
          lessonsCompletedCount: 0,
          cardsReviewedCount: 0,
          coins: 250,
          streakFreezeCount: 2,
        };
    await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), effectiveProfile);
    saveProfileSnapshotLocally(uid, effectiveProfile);
    queueProfileUpdate(uid, effectiveProfile, {
      leaderboardDirty:
        !isAdminAcct && effectiveProfile.role !== 'teacher' && hasJoinedLeagueWeek(effectiveProfile),
    });
    emitStoreEvent({ type: 'profile', uid, profile: effectiveProfile });

    if (!isAdminAcct) {
      const lbSnap = await loadSnapshot<LeaderboardEntry[]>(SNAPSHOT_KEYS.leaderboard);
      if (lbSnap?.data) {
        const nextLb = lbSnap.data.map((entry) =>
          entry.uid === uid ? { ...entry, avatar: cleanAvatar } : entry
        );
        await saveSnapshot(SNAPSHOT_KEYS.leaderboard, nextLb, lbSnap.maxUpdatedAtMs);
      }
    }

    void flushPendingSyncToFirestore(uid).catch(() => {});
    return cleanAvatar;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export interface AcademicProfileUpdate {
  studentClass?: string;
  studentCountry?: string;
  studentSchool?: string;
  studentBoard?: string;
}

export interface CloudProgressRecoveryScan {
  userDocExists: boolean;
  currentTotalXp: number;
  currentLevel: number;
  currentCoins: number;
  currentStreakDays: number;
  currentLongestStreak: number;
  leaderboardXp: number;
  leaderboardLevel: number;
  courseProgressXpSum: number;
  courseCompletedLessonsCount: number;
  flashcardReviewsCount: number;
  localBackupXp: number;
  localBackupLevel: number;
  localBackupCoins: number | null;
  suggestedRecoverableXp: number;
  suggestedRecoverableLevel: number;
  suggestedRecoverableCoins: number;
}

export async function scanCloudProgressForRecovery(
  uid: string
): Promise<CloudProgressRecoveryScan> {
  const userPath = `users/${uid}`;
  try {
    const [userSnap, leaderSnap, progressSnap, cardsSnap] = await Promise.all([
      getDocOfflineSafe(doc(db, 'users', uid)),
      getDocOfflineSafe(doc(db, 'leaderboard', uid)),
      getDocs(query(collection(db, 'users', uid, 'courseProgress'), where('uid', '==', uid))).catch(
        () => null
      ),
      getDocs(query(collection(db, 'users', uid, 'flashcards'), where('uid', '==', uid))).catch(
        () => null
      ),
    ]);

    const userData = userSnap?.exists() ? (userSnap.data() as Partial<UserProfile>) : null;
    const leaderData = leaderSnap?.exists() ? (leaderSnap.data() as Partial<LeaderboardEntry>) : null;
    const localBackup = loadProfileSnapshotLocally(uid);

    let courseProgressXpSum = 0;
    let courseCompletedLessonsCount = 0;
    if (progressSnap) {
      progressSnap.docs.forEach((d) => {
        const p = d.data() as Partial<CourseProgress>;
        courseProgressXpSum += Math.max(0, Math.round(Number(p.earnedXp) || 0));
        if (Array.isArray(p.completedLessonIds)) {
          courseCompletedLessonsCount += p.completedLessonIds.length;
        }
      });
    }

    let flashcardReviewsCount = 0;
    if (cardsSnap) {
      cardsSnap.docs.forEach((d) => {
        const c = d.data() as Partial<Flashcard>;
        flashcardReviewsCount += Math.max(0, Math.round(Number(c.repetitions) || 0));
      });
    }

    const currentTotalXp = Math.max(0, Math.round(Number(userData?.totalXp) || 0));
    const currentLevel = Math.max(1, Math.round(Number(userData?.level) || 1));
    const currentCoins =
      typeof userData?.coins === 'number' && Number.isFinite(userData.coins)
        ? Math.max(0, Math.round(userData.coins))
        : STARTER_TRAIL_COINS;
    const currentStreakDays = Math.max(0, Math.round(Number(userData?.streakDays) || 0));
    const currentLongestStreak = Math.max(0, Math.round(Number(userData?.longestStreak) || 0));

    const leaderboardXp = Math.max(0, Math.round(Number(leaderData?.totalXp) || 0));
    const leaderboardLevel = Math.max(1, Math.round(Number(leaderData?.level) || 1));
    const localBackupXp = localBackup?.totalXp || 0;
    const localBackupLevel = localBackup?.level || 1;
    const localBackupCoins = localBackup ? localBackup.coins : null;

    const suggestedRecoverableXp = Math.max(
      currentTotalXp,
      leaderboardXp,
      courseProgressXpSum,
      localBackupXp
    );
    const suggestedRecoverableLevel = Math.max(
      currentLevel,
      leaderboardLevel,
      localBackupLevel,
      computeLevel(suggestedRecoverableXp)
    );
    const suggestedRecoverableCoins = Math.max(
      currentCoins,
      localBackupCoins ?? STARTER_TRAIL_COINS
    );

    return {
      userDocExists: Boolean(userSnap?.exists()),
      currentTotalXp,
      currentLevel,
      currentCoins,
      currentStreakDays,
      currentLongestStreak,
      leaderboardXp,
      leaderboardLevel,
      courseProgressXpSum,
      courseCompletedLessonsCount,
      flashcardReviewsCount,
      localBackupXp,
      localBackupLevel,
      localBackupCoins,
      suggestedRecoverableXp,
      suggestedRecoverableLevel,
      suggestedRecoverableCoins,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export interface RestoreProgressInput {
  totalXp: number;
  coins: number;
  streakDays?: number;
  longestStreak?: number;
  lessonsCompletedCount?: number;
  cardsReviewedCount?: number;
  displayName?: string;
  photoURL?: string;
  email?: string;
}

export async function restoreUserProgressStats(
  uid: string,
  input: RestoreProgressInput
): Promise<UserProfile> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const leaderRef = doc(db, 'leaderboard', uid);

  try {
    const [userSnap, leaderSnap] = await Promise.all([
      getDocOfflineSafe(userRef),
      getDocOfflineSafe(leaderRef).catch(() => null),
    ]);

    const existingUser = userSnap?.exists() ? (userSnap.data() as Partial<UserProfile>) : null;
    const existingLeader = leaderSnap?.exists() ? (leaderSnap.data() as Partial<LeaderboardEntry>) : null;

    const requestedXp = Math.max(0, Math.min(10000000, Math.round(Number(input.totalXp) || 0)));
    const safeXp = Math.max(
      requestedXp,
      Math.round(Number(existingUser?.totalXp) || 0),
      Math.round(Number(existingLeader?.totalXp) || 0)
    );
    const safeLevel = Math.max(
      1,
      Math.min(500, computeLevel(safeXp)),
      Math.round(Number(existingUser?.level) || 1),
      Math.round(Number(existingLeader?.level) || 1)
    );
    const safeCoins = Math.max(0, Math.min(10000000, Math.round(Number(input.coins) || 0)));
    const safeStreak = Math.max(
      0,
      Math.min(10000, Math.round(Number(input.streakDays ?? existingUser?.streakDays ?? 0)))
    );
    const safeLongestStreak = Math.max(
      safeStreak,
      Math.round(Number(input.longestStreak ?? existingUser?.longestStreak ?? 0)),
      Math.round(Number(existingUser?.longestStreak) || 0)
    );
    const safeLessons = Math.max(
      Math.round(Number(input.lessonsCompletedCount ?? existingUser?.lessonsCompletedCount ?? 0)),
      Math.round(Number(existingUser?.lessonsCompletedCount) || 0),
      Math.round(Number(existingLeader?.lessonsCompletedCount) || 0)
    );
    const safeCards = Math.max(
      Math.round(Number(input.cardsReviewedCount ?? existingUser?.cardsReviewedCount ?? 0)),
      Math.round(Number(existingUser?.cardsReviewedCount) || 0)
    );
    const safeName = (
      existingUser?.displayName ||
      input.displayName ||
      'Student'
    ).slice(0, 80);
    const today =
      safeStreak > 0
        ? maxDateKey(existingUser?.lastStudyDate, ...(existingUser?.studyHistoryDates || [])) ||
          getLocalDateKey()
        : existingUser?.lastStudyDate || getLocalDateKey();
    const effectiveRestoreDate =
      safeStreak > 0 && today < getLocalDateKey() ? getLocalDateKey() : today;
    const currentWeek = getCurrentLeagueWeekKey();
    const safeLeagueId = normalizeLeagueId(existingUser?.leagueId);
    const safeLeagueWeekKey = (
      existingUser?.leagueWeekKey || currentWeek
    ).slice(0, 20);
    const safeLeagueXp =
      safeLeagueWeekKey === currentWeek &&
      typeof existingUser?.leagueXp === 'number' &&
      Number.isFinite(existingUser.leagueXp)
        ? Math.max(0, Math.min(10000000, Math.round(existingUser.leagueXp)))
        : 0;
    const joinedCurrentWeek = safeLeagueWeekKey === currentWeek && safeLeagueXp > 0;
    const safeFinalsWins = Math.max(
      0,
      Math.min(1000, Math.round(Number(existingUser?.finalsWins) || 0))
    );

    const batch = writeBatch(db);
    if (existingUser) {
      batch.update(userRef, {
        totalXp: safeXp,
        level: safeLevel,
        coins: safeCoins,
        streakDays: safeStreak,
        longestStreak: safeLongestStreak,
        ...(safeStreak > 0 ? { lastStudyDate: effectiveRestoreDate } : {}),
        lessonsCompletedCount: safeLessons,
        cardsReviewedCount: safeCards,
        leagueId: safeLeagueId,
        leagueWeekKey: safeLeagueWeekKey,
        leagueXp: safeLeagueXp,
        finalsWins: safeFinalsWins,
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload: Record<string, unknown> = {
        uid,
        displayName: safeName,
        role: 'student',
        totalXp: safeXp,
        level: safeLevel,
        streakDays: safeStreak,
        longestStreak: safeLongestStreak,
        lastStudyDate: today,
        dailyXp: 0,
        dailyGoalXp: 100,
        studyHistoryDates: [],
        lessonsCompletedCount: safeLessons,
        cardsReviewedCount: safeCards,
        coins: safeCoins,
        leagueId: safeLeagueId,
        leagueWeekKey: safeLeagueWeekKey,
        leagueXp: safeLeagueXp,
        finalsWins: safeFinalsWins,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (input.photoURL) payload.photoURL = input.photoURL.slice(0, 500);
      if (input.email) payload.email = input.email.slice(0, 150);
      batch.set(userRef, payload);
    }

    const safeAvatarFrame = sanitizeAvatarFrame(
      existingUser?.avatarFrame,
      existingUser?.unlockedCosmetics
    );
    const safeClimberTitle = sanitizeClimberTitle(
      existingUser?.climberTitle,
      existingUser?.unlockedCosmetics
    );
    const safeNameplateEffect = sanitizeNameplateEffect(
      existingUser?.nameplateEffect,
      existingUser?.unlockedCosmetics
    );
    const safeVictoryCelebration = sanitizeVictoryCelebration(
      existingUser?.victoryCelebration,
      existingUser?.unlockedCosmetics
    );

    const isAdminAcct = isAdminIdentity(uid, existingUser?.email || input.email);
    if (isAdminAcct) {
      if (existingLeader) {
        batch.delete(leaderRef);
      }
    } else if (existingUser?.role !== 'teacher') {
      if (existingLeader) {
        const leaderUpdate: Record<string, unknown> = {
          displayName: safeName,
          totalXp: safeXp,
          level: safeLevel,
          streakDays: safeStreak,
          lessonsCompletedCount: safeLessons,
          leagueId: safeLeagueId,
          leagueWeekKey: safeLeagueWeekKey,
          leagueXp: safeLeagueXp,
          finalsWins: safeFinalsWins,
          avatarFrame: safeAvatarFrame,
          climberTitle: safeClimberTitle,
          nameplateEffect: safeNameplateEffect,
          isPublic: joinedCurrentWeek,
          updatedAt: serverTimestamp(),
        };
        if (existingUser?.avatar) {
          leaderUpdate.avatar = existingUser.avatar;
        }
        batch.update(leaderRef, leaderUpdate);
      } else if (joinedCurrentWeek) {
        const leaderPayload: Record<string, unknown> = {
          uid,
          displayName: safeName,
          totalXp: safeXp,
          level: safeLevel,
          streakDays: safeStreak,
          lessonsCompletedCount: safeLessons,
          leagueId: safeLeagueId,
          leagueWeekKey: safeLeagueWeekKey,
          leagueXp: safeLeagueXp,
          finalsWins: safeFinalsWins,
          avatarFrame: safeAvatarFrame,
          climberTitle: safeClimberTitle,
          nameplateEffect: safeNameplateEffect,
          isPublic: true,
          updatedAt: serverTimestamp(),
        };
        if (existingUser?.photoURL || input.photoURL) {
          leaderPayload.photoURL = (existingUser?.photoURL || input.photoURL)!.slice(0, 500);
        }
        if (existingUser?.avatar) {
          leaderPayload.avatar = existingUser.avatar;
        }
        batch.set(leaderRef, leaderPayload);
      }
    }

    await awaitOfflineQueueableWrite(batch.commit(), userPath);

    const updatedProfile: UserProfile = {
      uid,
      displayName: safeName,
      photoURL: existingUser?.photoURL || input.photoURL,
      avatar: existingUser?.avatar,
      email: existingUser?.email || input.email,
      role: existingUser?.role === 'teacher' ? 'teacher' : 'student',
      studentClass: existingUser?.studentClass,
      studentCountry: existingUser?.studentCountry,
      studentSchool: existingUser?.studentSchool,
      studentBoard: existingUser?.studentBoard,
      totalXp: safeXp,
      level: safeLevel,
      streakDays: safeStreak,
      longestStreak: safeLongestStreak,
      lastStudyDate: safeStreak > 0 ? effectiveRestoreDate : today,
      dailyXp: existingUser?.dailyXp || 0,
      dailyGoalXp: existingUser?.dailyGoalXp || 100,
      studyHistoryDates: existingUser?.studyHistoryDates || [],
      lessonsCompletedCount: safeLessons,
      cardsReviewedCount: safeCards,
      coins: safeCoins,
      leagueId: safeLeagueId,
      leagueWeekKey: safeLeagueWeekKey,
      leagueXp: safeLeagueXp,
      finalsWins: safeFinalsWins,
      unlockedCosmetics: existingUser?.unlockedCosmetics,
      equippedMascotGear: existingUser?.equippedMascotGear,
      avatarFrame: safeAvatarFrame,
      climberTitle: safeClimberTitle,
      nameplateEffect: safeNameplateEffect,
      victoryCelebration: safeVictoryCelebration,
    };
    saveProfileSnapshotLocally(uid, updatedProfile);
    await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updatedProfile);
    emitStoreEvent({ type: 'profile', uid, profile: updatedProfile });
    return updatedProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function updateAcademicProfile(
  uid: string,
  updates: AcademicProfileUpdate
): Promise<void> {
  const userPath = `users/${uid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.studentClass !== undefined) {
    payload.studentClass = updates.studentClass.trim().slice(0, 80);
  }
  if (updates.studentCountry !== undefined) {
    payload.studentCountry = updates.studentCountry.trim().slice(0, 80);
  }
  if (updates.studentSchool !== undefined) {
    payload.studentSchool = updates.studentSchool.trim().slice(0, 120);
  }
  if (updates.studentBoard !== undefined) {
    payload.studentBoard = updates.studentBoard.trim().slice(0, 80);
  }

  try {
    await awaitOfflineQueueableWrite(updateDoc(doc(db, 'users', uid), payload), userPath);
    const existingSnap = await loadSnapshot<UserProfile>(SNAPSHOT_KEYS.userProfile(uid));
    if (existingSnap?.data) {
      const updated: UserProfile = {
        ...existingSnap.data,
        ...(updates.studentClass !== undefined
          ? { studentClass: updates.studentClass.trim().slice(0, 80) }
          : {}),
        ...(updates.studentCountry !== undefined
          ? { studentCountry: updates.studentCountry.trim().slice(0, 80) }
          : {}),
        ...(updates.studentSchool !== undefined
          ? { studentSchool: updates.studentSchool.trim().slice(0, 120) }
          : {}),
        ...(updates.studentBoard !== undefined
          ? { studentBoard: updates.studentBoard.trim().slice(0, 80) }
          : {}),
      };
      await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), updated);
      emitStoreEvent({ type: 'profile', uid, profile: updated });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

/**
 * Permanently deletes all user Firestore data (subcollections, leaderboard, user profile),
 * clears user local storage keys, and deletes the Firebase Auth account.
 */
export async function deleteEntireAccount(
  user: User,
  onProgress?: (step: string) => void
): Promise<void> {
  const uid = user.uid;

  const lastSignInMs = user.metadata.lastSignInTime
    ? new Date(user.metadata.lastSignInTime).getTime()
    : 0;
  if (!lastSignInMs || Date.now() - lastSignInMs > 3 * 60 * 1000) {
    onProgress?.('Confirming your Google account session...');
    await reauthenticateWithPopup(user, googleProvider);
  }

  onProgress?.('Deleting flashcards, study progress, and saved items...');
  try {
    const [cardsSnap, progressSnap, coursesSnap, songsSnap, customQuizzesSnap, achSnap, reqSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'flashcards'), where('uid', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'courseProgress'), where('uid', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'courses'), where('uid', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'favoriteSongs'), where('uid', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'customQuizzes'), where('uid', '==', uid))),
      getDocs(
        query(
          collection(db, 'summitAchievements'),
          where('uid', '==', uid),
          where('isPublic', '==', true)
        )
      ),
      getDocs(query(collection(db, 'chapterRequests'), where('uid', '==', uid))),
    ]);

    const subcollectionRefs = [
      ...cardsSnap.docs.map((d) => d.ref),
      ...progressSnap.docs.map((d) => d.ref),
      ...coursesSnap.docs.map((d) => d.ref),
      ...songsSnap.docs.map((d) => d.ref),
      ...customQuizzesSnap.docs.map((d) => d.ref),
      ...achSnap.docs.map((d) => d.ref),
      ...reqSnap.docs.map((d) => d.ref),
    ];

    const chunkSize = 350;
    for (let i = 0; i < subcollectionRefs.length; i += chunkSize) {
      const batch = writeBatch(db);
      subcollectionRefs.slice(i, i + chunkSize).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/subcollections`);
  }

  onProgress?.('Removing profile and leaderboard entry...');
  try {
    const [leaderSnap, rewardClaimsSnap] = await Promise.all([
      getDoc(doc(db, 'leaderboard', uid)),
      getDocs(query(collection(db, 'users', uid, 'rewardClaims'), where('uid', '==', uid))),
    ]);
    const batch = writeBatch(db);
    if (leaderSnap.exists()) {
      batch.delete(leaderSnap.ref);
    }
    rewardClaimsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(`summitpath_break_reward_${uid}`);
      window.localStorage.removeItem(`summitpath_favorites_playlist_${uid}`);
      window.localStorage.removeItem(`summitpath_class_name_${uid}`);
      window.localStorage.removeItem(`summitpath_school_name_${uid}`);
      window.localStorage.removeItem(`summitpath_seen_summits_${uid}`);
      window.localStorage.removeItem(`${PROFILE_SNAPSHOT_STORAGE_PREFIX}${uid}`);
    } catch {
      // ignore storage errors
    }
  }
  clearPendingQueue(uid);
  await clearUserSnapshots(uid);

  onProgress?.('Closing authentication account...');
  try {
    await deleteUser(user);
  } catch (err: any) {
    if (err?.code === 'auth/requires-recent-login') {
      await reauthenticateWithPopup(user, googleProvider);
      await deleteUser(user);
    } else {
      throw err;
    }
  }
}

export function subscribeUserCustomQuizzes(
  uid: string,
  onData: (quizzes: CustomChapterQuiz[]) => void
) {
  const path = `users/${uid}/customQuizzes`;
  const q = query(collection(db, 'users', uid, 'customQuizzes'), where('uid', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as CustomChapterQuiz);
      items.sort((a, b) => extractTimestampMs(b.updatedAt) - extractTimestampMs(a.updatedAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchUserCustomQuizzesOnce(uid: string): Promise<CustomChapterQuiz[]> {
  const path = `users/${uid}/customQuizzes`;
  try {
    const snap = await getDocsOfflineSafe(
      query(collection(db, 'users', uid, 'customQuizzes'), where('uid', '==', uid), limit(100))
    );
    const items = snap.docs
      .map((d) => normalizeForSnapshot(d.data() as CustomChapterQuiz))
      .sort((a, b) => extractTimestampMs(b.updatedAt) - extractTimestampMs(a.updatedAt));
    await saveSnapshot(SNAPSHOT_KEYS.userCustomQuizzes(uid), items);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SaveCustomChapterQuizInput {
  id?: string;
  courseId: string;
  courseTitle: string;
  title: string;
  description: string;
  source: CustomQuizSource;
  difficulty: CustomQuizDifficulty;
  questions: CustomQuizQuestion[];
  bestScorePercent?: number;
  timesPlayed?: number;
}

export type CustomQuizCreatorRole = 'admin' | 'teacher' | 'student';

export async function saveCustomChapterQuiz(
  uid: string,
  input: SaveCustomChapterQuizInput,
  creatorRole: CustomQuizCreatorRole = 'student'
): Promise<CustomChapterQuiz> {
  if (creatorRole === 'student') {
    throw new Error('Creating custom quizzes is not enabled for student accounts.');
  }

  const cleanCourseId = input.courseId.trim().slice(0, 128);
  const cleanCourseTitle = input.courseTitle.trim().slice(0, 160) || 'Chapter Quiz';
  const cleanTitle = input.title.trim().slice(0, 120);
  const cleanDescription = input.description.trim().slice(0, 300);

  if (!/^[a-zA-Z0-9_\-]+$/.test(cleanCourseId)) {
    throw new Error('Invalid chapter ID.');
  }
  if (!cleanTitle) {
    throw new Error('Please enter a quiz title.');
  }
  if (creatorRole === 'teacher' && input.source !== 'manual') {
    throw new Error('Teachers can upload and edit manual quiz questions only.');
  }

  const resolvedSource: CustomQuizSource = creatorRole === 'teacher' ? 'manual' : input.source;

  const sanitizedQuestions: CustomQuizQuestion[] = input.questions
    .slice(0, 25)
    .map((q, idx) => {
      const opts = (Array.isArray(q.options) ? q.options : [])
        .map((o) => String(o || '').trim().slice(0, 220))
        .filter(Boolean)
        .slice(0, 4);
      while (opts.length < 2) {
        opts.push(`Option ${opts.length + 1}`);
      }
      const ci =
        Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < opts.length
          ? q.correctIndex
          : 0;
      const diff =
        q.difficulty === 'easy' || q.difficulty === 'medium' || q.difficulty === 'hard'
          ? q.difficulty
          : 'medium';
      const sec = Math.max(10, Math.min(90, Math.round(Number(q.timeLimitSec) || 20)));
      return {
        id: String(q.id || `q_${Date.now()}_${idx + 1}`).slice(0, 80),
        prompt: String(q.prompt || '').trim().slice(0, 500),
        options: opts,
        correctIndex: ci,
        explanation: String(q.explanation || '').trim().slice(0, 600),
        difficulty: diff,
        timeLimitSec: sec,
      };
    })
    .filter((q) => q.prompt.length > 0);

  if (sanitizedQuestions.length === 0) {
    throw new Error('Add at least 1 valid question before saving the quiz.');
  }

  const isUpdate = Boolean(input.id && /^[a-zA-Z0-9_\-]+$/.test(input.id));
  const quizId = isUpdate ? input.id! : makeSafeId('cquiz');
  const path = `users/${uid}/customQuizzes/${quizId}`;
  const docRef = doc(db, 'users', uid, 'customQuizzes', quizId);

  try {
    if (isUpdate) {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as CustomChapterQuiz;
        const updatePayload = {
          courseTitle: cleanCourseTitle,
          title: cleanTitle,
          description: cleanDescription,
          source: resolvedSource,
          difficulty: input.difficulty,
          questions: sanitizedQuestions,
          bestScorePercent: Math.max(
            0,
            Math.min(100, Math.round(input.bestScorePercent ?? existingData.bestScorePercent ?? 0))
          ),
          timesPlayed: Math.max(
            0,
            Math.min(100000, Math.round(input.timesPlayed ?? existingData.timesPlayed ?? 0))
          ),
          updatedAt: serverTimestamp(),
        };
        await updateDoc(docRef, updatePayload);
        const savedUpdated: CustomChapterQuiz = {
          ...existingData,
          ...updatePayload,
          updatedAt: Date.now(),
        };
        const cqSnap = await loadSnapshot<CustomChapterQuiz[]>(SNAPSHOT_KEYS.userCustomQuizzes(uid));
        const nextCq = [
          savedUpdated,
          ...(cqSnap?.data || []).filter((q) => q.id !== quizId),
        ];
        await saveSnapshot(SNAPSHOT_KEYS.userCustomQuizzes(uid), nextCq);
        emitStoreEvent({ type: 'customQuizzes', uid, items: nextCq });
        return savedUpdated;
      }
    }

    const payload = {
      id: quizId,
      uid,
      courseId: cleanCourseId,
      courseTitle: cleanCourseTitle,
      title: cleanTitle,
      description: cleanDescription,
      source: resolvedSource,
      difficulty: input.difficulty,
      questions: sanitizedQuestions,
      bestScorePercent: Math.max(0, Math.min(100, Math.round(input.bestScorePercent ?? 0))),
      timesPlayed: Math.max(0, Math.min(100000, Math.round(input.timesPlayed ?? 0))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(docRef, payload);
    const localSaved: CustomChapterQuiz = {
      ...payload,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const cqSnap = await loadSnapshot<CustomChapterQuiz[]>(SNAPSHOT_KEYS.userCustomQuizzes(uid));
    const nextCq = [localSaved, ...(cqSnap?.data || []).filter((q) => q.id !== quizId)];
    await saveSnapshot(SNAPSHOT_KEYS.userCustomQuizzes(uid), nextCq);
    emitStoreEvent({ type: 'customQuizzes', uid, items: nextCq });
    return localSaved;
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function recordCustomQuizPlay(
  uid: string,
  quiz: CustomChapterQuiz,
  scorePercent: number
): Promise<void> {
  const clampedScore = Math.max(0, Math.min(100, Math.round(scorePercent)));
  const q = getPendingQueue(uid);
  const prevPending = q.customQuizzes[quiz.id];
  const nextBest = Math.min(
    100,
    Math.max(quiz.bestScorePercent || 0, prevPending?.bestScorePercent || 0, clampedScore)
  );
  const nextPlays = Math.min(
    100000,
    Math.max(quiz.timesPlayed || 0, prevPending?.timesPlayed || 0) + 1
  );

  queueCustomQuizPlayPatch(uid, quiz.id, nextBest, nextPlays);

  const existingSnap = await loadSnapshot<CustomChapterQuiz[]>(SNAPSHOT_KEYS.userCustomQuizzes(uid));
  if (existingSnap?.data) {
    const updatedList = existingSnap.data.map((item) =>
      item.id === quiz.id
        ? { ...item, bestScorePercent: nextBest, timesPlayed: nextPlays }
        : item
    );
    await saveSnapshot(SNAPSHOT_KEYS.userCustomQuizzes(uid), updatedList);
    emitStoreEvent({ type: 'customQuizzes', uid, items: updatedList });
  }
  void flushPendingSyncToFirestore(uid).catch(() => {});
}

export async function deleteCustomChapterQuiz(uid: string, quizId: string): Promise<void> {
  const path = `users/${uid}/customQuizzes/${quizId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customQuizzes', quizId));
    const existingSnap = await loadSnapshot<CustomChapterQuiz[]>(SNAPSHOT_KEYS.userCustomQuizzes(uid));
    if (existingSnap?.data) {
      const updatedList = existingSnap.data.filter((item) => item.id !== quizId);
      await saveSnapshot(SNAPSHOT_KEYS.userCustomQuizzes(uid), updatedList);
      emitStoreEvent({ type: 'customQuizzes', uid, items: updatedList });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Shared Official Chapter Quizzes (Admin-authored, readable by verified students & teachers) ---

export function subscribeSharedQuizzes(onData: (quizzes: SharedChapterQuiz[]) => void) {
  const path = 'sharedQuizzes';
  const q = query(collection(db, 'sharedQuizzes'), where('isPublished', '==', true), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as SharedChapterQuiz);
      items.sort((a, b) => extractTimestampMs(b.updatedAt) - extractTimestampMs(a.updatedAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchSharedQuizzesOnce(): Promise<SharedChapterQuiz[]> {
  const path = 'sharedQuizzes';
  try {
    const snap = await getDocsOfflineSafe(
      query(collection(db, 'sharedQuizzes'), where('isPublished', '==', true), limit(100))
    );
    const items = snap.docs
      .map((d) => normalizeForSnapshot(d.data() as SharedChapterQuiz))
      .sort((a, b) => extractTimestampMs(b.updatedAt) - extractTimestampMs(a.updatedAt));
    await saveSnapshot(SNAPSHOT_KEYS.sharedQuizzes, items);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSharedChapterQuiz(
  user: User,
  input: SaveCustomChapterQuizInput
): Promise<SharedChapterQuiz> {
  if (!isAdminUser(user)) {
    throw new Error('Permission denied.');
  }
  const cleanCourseId = input.courseId.trim().slice(0, 128);
  const cleanCourseTitle = input.courseTitle.trim().slice(0, 160) || 'Chapter Quiz';
  const cleanTitle = input.title.trim().slice(0, 120);
  const cleanDescription = input.description.trim().slice(0, 300);

  if (!/^[a-zA-Z0-9_\-]+$/.test(cleanCourseId)) {
    throw new Error('Invalid chapter ID.');
  }
  if (!cleanTitle) {
    throw new Error('Please enter a quiz title.');
  }

  const sanitizedQuestions: CustomQuizQuestion[] = input.questions
    .slice(0, 25)
    .map((q, idx) => {
      const opts = (Array.isArray(q.options) ? q.options : [])
        .map((o) => String(o || '').trim().slice(0, 220))
        .filter(Boolean)
        .slice(0, 4);
      while (opts.length < 2) {
        opts.push(`Option ${opts.length + 1}`);
      }
      const ci =
        Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < opts.length
          ? q.correctIndex
          : 0;
      const diff =
        q.difficulty === 'easy' || q.difficulty === 'medium' || q.difficulty === 'hard'
          ? q.difficulty
          : 'medium';
      const sec = Math.max(10, Math.min(90, Math.round(Number(q.timeLimitSec) || 20)));
      return {
        id: String(q.id || `sq_${Date.now()}_${idx + 1}`).slice(0, 80),
        prompt: String(q.prompt || '').trim().slice(0, 500),
        options: opts,
        correctIndex: ci,
        explanation: String(q.explanation || '').trim().slice(0, 600),
        difficulty: diff,
        timeLimitSec: sec,
      };
    })
    .filter((q) => q.prompt.length > 0);

  if (sanitizedQuestions.length === 0) {
    throw new Error('Add at least 1 valid question before publishing the quiz.');
  }

  const isUpdate = Boolean(input.id && /^[a-zA-Z0-9_\-]+$/.test(input.id));
  const quizId = isUpdate ? input.id! : makeSafeId('squiz');
  const path = `sharedQuizzes/${quizId}`;
  const docRef = doc(db, 'sharedQuizzes', quizId);

  try {
    if (isUpdate) {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as SharedChapterQuiz;
        const updatePayload = {
          courseTitle: cleanCourseTitle,
          title: cleanTitle,
          description: cleanDescription,
          source: input.source,
          difficulty: input.difficulty,
          questions: sanitizedQuestions,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(docRef, updatePayload);
        const savedUpdated = {
          ...existingData,
          ...updatePayload,
          updatedAt: Date.now(),
        };
        const sqSnap = await loadSnapshot<SharedChapterQuiz[]>(SNAPSHOT_KEYS.sharedQuizzes);
        const nextSq = [savedUpdated, ...(sqSnap?.data || []).filter((q) => q.id !== quizId)];
        await saveSnapshot(SNAPSHOT_KEYS.sharedQuizzes, nextSq);
        emitStoreEvent({ type: 'sharedQuizzes', items: nextSq });
        return savedUpdated;
      }
    }

    const payload: SharedChapterQuiz = {
      id: quizId,
      uid: user.uid,
      courseId: cleanCourseId,
      courseTitle: cleanCourseTitle,
      title: cleanTitle,
      description: cleanDescription,
      source: input.source,
      difficulty: input.difficulty,
      questions: sanitizedQuestions,
      isPublished: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(docRef, payload);
    const localSaved = { ...payload, createdAt: Date.now(), updatedAt: Date.now() };
    const sqSnap = await loadSnapshot<SharedChapterQuiz[]>(SNAPSHOT_KEYS.sharedQuizzes);
    const nextSq = [localSaved, ...(sqSnap?.data || []).filter((q) => q.id !== quizId)];
    await saveSnapshot(SNAPSHOT_KEYS.sharedQuizzes, nextSq);
    emitStoreEvent({ type: 'sharedQuizzes', items: nextSq });
    return localSaved;
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteSharedChapterQuiz(user: User, quizId: string): Promise<void> {
  if (!isAdminUser(user)) {
    throw new Error('Permission denied.');
  }
  const path = `sharedQuizzes/${quizId}`;
  try {
    await deleteDoc(doc(db, 'sharedQuizzes', quizId));
    const sqSnap = await loadSnapshot<SharedChapterQuiz[]>(SNAPSHOT_KEYS.sharedQuizzes);
    if (sqSnap?.data) {
      const nextSq = sqSnap.data.filter((q) => q.id !== quizId);
      await saveSnapshot(SNAPSHOT_KEYS.sharedQuizzes, nextSq);
      emitStoreEvent({ type: 'sharedQuizzes', items: nextSq });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Live Teacher-Hosted Quiz Sessions ---

function generateJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export interface CreateLiveQuizSessionInput {
  hostUid: string;
  hostName: string;
  courseId: string;
  courseTitle: string;
  quizId: string;
  quizTitle: string;
  questions: CustomQuizQuestion[];
  timerOverrideSec?: number | null;
}

export async function createLiveQuizSession(
  input: CreateLiveQuizSessionInput
): Promise<LiveQuizSession> {
  const cleanCourseId = input.courseId.trim().slice(0, 128);
  const cleanHostName = input.hostName.trim().slice(0, 80) || 'Teacher';
  const cleanCourseTitle = input.courseTitle.trim().slice(0, 160) || 'Chapter';
  const cleanQuizTitle = input.quizTitle.trim().slice(0, 120) || 'Live Quiz';
  const cleanQuizId = input.quizId.trim().slice(0, 128) || 'quiz';

  const preparedQuestions: CustomQuizQuestion[] = input.questions.slice(0, 25).map((q, idx) => ({
    id: String(q.id || `lq_${idx + 1}`).slice(0, 80),
    prompt: String(q.prompt || '').trim().slice(0, 500),
    options: q.options.slice(0, 4).map((o) => String(o || '').trim().slice(0, 220)),
    correctIndex: Math.max(0, Math.min(q.options.length - 1, q.correctIndex)),
    explanation: String(q.explanation || '').trim().slice(0, 600),
    difficulty: q.difficulty || 'medium',
    timeLimitSec:
      input.timerOverrideSec && input.timerOverrideSec >= 10
        ? Math.min(90, Math.round(input.timerOverrideSec))
        : Math.max(10, Math.min(90, Math.round(Number(q.timeLimitSec) || 20))),
  }));

  if (preparedQuestions.length === 0) {
    throw new Error('Select a quiz with at least 1 question to host.');
  }

  let joinCode = generateJoinCode();
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidateRef = doc(db, 'liveQuizSessions', joinCode);
    const snap = await getDoc(candidateRef).catch(() => null);
    if (!snap || !snap.exists()) {
      break;
    }
    joinCode = generateJoinCode();
  }

  const path = `liveQuizSessions/${joinCode}`;
  const docRef = doc(db, 'liveQuizSessions', joinCode);
  const payload: LiveQuizSession = {
    id: joinCode,
    joinCode,
    hostUid: input.hostUid,
    hostName: cleanHostName,
    courseId: cleanCourseId,
    courseTitle: cleanCourseTitle,
    quizId: cleanQuizId,
    quizTitle: cleanQuizTitle,
    status: 'lobby',
    currentQuestionIndex: -1,
    questionStartedAt: serverTimestamp(),
    questions: preparedQuestions,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeHostLiveSessions(
  hostUid: string,
  onData: (sessions: LiveQuizSession[]) => void
) {
  const path = 'liveQuizSessions';
  const q = query(
    collection(db, 'liveQuizSessions'),
    where('hostUid', '==', hostUid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const raw = d.data({ serverTimestamps: 'estimate' }) as LiveQuizSession;
        return {
          ...raw,
          questionStartedAtMs: extractTimestampMs(raw.questionStartedAt),
        };
      });
      items.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeLiveQuizSession(
  sessionId: string,
  onData: (session: LiveQuizSession | null) => void
) {
  const path = `liveQuizSessions/${sessionId}`;
  return onSnapshot(
    doc(db, 'liveQuizSessions', sessionId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = snap.data({ serverTimestamps: 'estimate' }) as LiveQuizSession;
      onData({
        ...raw,
        questionStartedAtMs: extractTimestampMs(raw.questionStartedAt),
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeLiveSessionParticipants(
  sessionId: string,
  onData: (participants: LiveQuizParticipant[]) => void
) {
  const path = `liveQuizSessions/${sessionId}/participants`;
  const q = query(
    collection(db, 'liveQuizSessions', sessionId, 'participants'),
    where('sessionId', '==', sessionId),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as LiveQuizParticipant);
      items.sort((a, b) => (b.score || 0) - (a.score || 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function updateLiveQuizSessionState(
  sessionId: string,
  nextStatus: LiveSessionStatus,
  nextQuestionIndex: number,
  resetQuestionClock = false
): Promise<void> {
  const path = `liveQuizSessions/${sessionId}`;
  const docRef = doc(db, 'liveQuizSessions', sessionId);
  const updateData: Record<string, unknown> = {
    status: nextStatus,
    currentQuestionIndex: nextQuestionIndex,
    updatedAt: serverTimestamp(),
  };
  if (resetQuestionClock) {
    updateData.questionStartedAt = serverTimestamp();
  }
  try {
    await updateDoc(docRef, updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLiveQuizSession(sessionId: string): Promise<void> {
  const path = `liveQuizSessions/${sessionId}`;
  try {
    const pSnap = await getDocs(
      query(
        collection(db, 'liveQuizSessions', sessionId, 'participants'),
        where('sessionId', '==', sessionId),
        limit(200)
      )
    ).catch(() => null);
    if (pSnap && !pSnap.empty) {
      const batch = writeBatch(db);
      pSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'liveQuizSessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function joinLiveQuizSession(
  rawCode: string,
  participantUid: string,
  displayName: string
): Promise<LiveQuizSession> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4 || code.length > 16) {
    throw new Error('Enter the valid room code provided by your teacher.');
  }

  const sessionPath = `liveQuizSessions/${code}`;
  const sessionRef = doc(db, 'liveQuizSessions', code);
  let sessionSnap;
  try {
    sessionSnap = await getDoc(sessionRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, sessionPath);
  }

  if (!sessionSnap.exists()) {
    throw new Error('Room not found. Double-check the join code with your teacher.');
  }

  const session = sessionSnap.data() as LiveQuizSession;
  if (session.status === 'finished') {
    throw new Error('This live quiz session has already ended.');
  }

  const partPath = `liveQuizSessions/${code}/participants/${participantUid}`;
  const partRef = doc(db, 'liveQuizSessions', code, 'participants', participantUid);
  try {
    const existingPart = await getDoc(partRef);
    if (!existingPart.exists()) {
      const cleanName = displayName.trim().slice(0, 80) || 'Student';
      await setDoc(partRef, {
        uid: participantUid,
        sessionId: code,
        displayName: cleanName,
        score: 0,
        streak: 0,
        correctCount: 0,
        answeredCount: 0,
        lastAnsweredQuestionIndex: -1,
        lastSelectedOption: -1,
        lastAnswerCorrect: false,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, partPath);
  }

  return session;
}

export async function submitLiveQuizAnswer(params: {
  sessionId: string;
  uid: string;
  questionIndex: number;
  selectedOption: number;
  isCorrect: boolean;
  pointsEarned: number;
}): Promise<LiveQuizParticipant | null> {
  const { sessionId, uid, questionIndex, selectedOption, isCorrect, pointsEarned } = params;
  const partPath = `liveQuizSessions/${sessionId}/participants/${uid}`;
  const partRef = doc(db, 'liveQuizSessions', sessionId, 'participants', uid);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(partRef);
      if (!snap.exists()) return null;
      const curr = snap.data() as LiveQuizParticipant;
      if (curr.lastAnsweredQuestionIndex >= questionIndex) {
        return curr;
      }

      const nextStreak = isCorrect ? Math.min(100, (curr.streak || 0) + 1) : 0;
      const nextScore = Math.min(1000000, Math.max(0, (curr.score || 0) + Math.max(0, pointsEarned)));
      const nextCorrect = Math.min(100, (curr.correctCount || 0) + (isCorrect ? 1 : 0));
      const nextAnswered = Math.min(100, (curr.answeredCount || 0) + 1);

      const updateFields = {
        score: nextScore,
        streak: nextStreak,
        correctCount: nextCorrect,
        answeredCount: nextAnswered,
        lastAnsweredQuestionIndex: questionIndex,
        lastSelectedOption: Math.max(-1, Math.min(3, selectedOption)),
        lastAnswerCorrect: isCorrect,
        updatedAt: serverTimestamp(),
      };
      tx.update(partRef, updateFields);
      return {
        ...curr,
        ...updateFields,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, partPath);
  }
}

export async function leaveLiveQuizSession(sessionId: string, uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'liveQuizSessions', sessionId, 'participants', uid));
  } catch {
    // non-fatal on cleanup
  }
}

export interface FirestoreProbeResult {
  ok: boolean;
  quotaExceeded: boolean;
  latencyMs: number;
  checkedAt: number;
  counts: {
    folders: number;
    courses: number;
    sharedQuizzes: number;
    chapterRequests: number;
    summitAchievements: number;
    leaderboard: number;
  } | null;
  errorMessage: string | null;
}

export async function probeFirestoreQuotaHealth(): Promise<FirestoreProbeResult> {
  const startedAt = Date.now();
  try {
    const [foldersSnap, coursesSnap, quizzesSnap, reqsSnap, summitSnap, leaderSnap] =
      await Promise.all([
        getCountFromServer(collection(db, 'folders')),
        getCountFromServer(collection(db, 'courses')),
        getCountFromServer(
          query(collection(db, 'sharedQuizzes'), where('isPublished', '==', true))
        ),
        getCountFromServer(collection(db, 'chapterRequests')),
        getCountFromServer(
          query(collection(db, 'summitAchievements'), where('isPublic', '==', true))
        ),
        getCountFromServer(
          query(collection(db, 'leaderboard'), where('isPublic', '==', true))
        ),
      ]);

    trackFirestoreOp('reads', 6);

    return {
      ok: true,
      quotaExceeded: false,
      latencyMs: Date.now() - startedAt,
      checkedAt: Date.now(),
      counts: {
        folders: foldersSnap.data().count,
        courses: coursesSnap.data().count,
        sharedQuizzes: quizzesSnap.data().count,
        chapterRequests: reqsSnap.data().count,
        summitAchievements: summitSnap.data().count,
        leaderboard: leaderSnap.data().count,
      },
      errorMessage: null,
    };
  } catch (err: any) {
    const message = String(err?.message || err || 'Firestore probe failed');
    const quotaExceeded = isFirestoreQuotaMessage(message);
    if (quotaExceeded) {
      recordFirestoreQuotaError(message);
    }
    return {
      ok: false,
      quotaExceeded,
      latencyMs: Date.now() - startedAt,
      checkedAt: Date.now(),
      counts: null,
      errorMessage: message.slice(0, 220),
    };
  }
}

const DIAGNOSTICS_SYNC_TTL_MS = 30 * 60 * 1000;

function sanitizeTopicStats(raw: TopicBreakdownStat[]): TopicBreakdownStat[] {
  const map = new Map<string, { correct: number; total: number }>();
  for (const item of raw) {
    const topic = String(item?.topic || '').trim().slice(0, 80);
    if (!topic) continue;
    const total = Math.max(0, Math.min(10000, Math.round(Number(item?.total) || 0)));
    const correct = Math.max(0, Math.min(total, Math.round(Number(item?.correct) || 0)));
    if (total === 0) continue;
    const prev = map.get(topic);
    if (prev) {
      const nextTotal = Math.min(10000, prev.total + total);
      const nextCorrect = Math.min(nextTotal, prev.correct + correct);
      map.set(topic, { correct: nextCorrect, total: nextTotal });
    } else {
      map.set(topic, { correct, total });
    }
  }
  return Array.from(map.entries())
    .slice(0, 20)
    .map(([topic, stat]) => ({ topic, correct: stat.correct, total: stat.total }));
}

function pruneSeenQuestionTimestamps(
  raw: Record<string, number> | undefined,
  nowMs: number
): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const entries: Array<[string, number]> = [];
  for (const [k, v] of Object.entries(raw)) {
    if (!k || k.length > 48) continue;
    const ts = Number(v);
    if (!Number.isFinite(ts) || ts <= 0) continue;
    entries.push([k, Math.round(ts)]);
  }
  // Drop expired entries first when map grows large, then cap strictly at 100
  const filtered =
    entries.length > 80
      ? entries.filter(([, ts]) => nowMs - ts < QUESTION_COOLDOWN_MS)
      : entries;
  filtered.sort((a, b) => b[1] - a[1]);
  const out: Record<string, number> = {};
  for (const [k, ts] of filtered.slice(0, 100)) {
    out[k] = ts;
  }
  return out;
}

function mergeCourseDiagnosticRecord(
  uid: string,
  prev: CourseDiagnostic | undefined,
  update: {
    courseId: string;
    subject: string;
    correctCount?: number;
    totalQuestions?: number;
    scorePercent: number;
    isDiagnostic?: boolean;
    topicStats?: TopicBreakdownStat[];
    weakTopics?: string[];
    answerEvents?: QuestionAnswerEvent[];
  }
): CourseDiagnostic {
  const nowMs = Date.now();
  const safeSubject =
    String(update.subject || prev?.subject || 'General').trim().slice(0, 80) || 'General';
  const scorePct = Math.max(0, Math.min(100, Math.round(Number(update.scorePercent) || 0)));

  const prevSeen = pruneSeenQuestionTimestamps(prev?.seenQuestionTimestamps, nowMs);
  const nextSeen: Record<string, number> = { ...prevSeen };

  let prevTotal = Math.max(0, Math.round(prev?.totalQuestions || 0));
  let prevCorrect = Math.max(0, Math.min(prevTotal, Math.round(prev?.correctCount || 0)));
  let lastScorePercent = Math.max(0, Math.min(100, Math.round(prev?.lastScorePercent || 0)));
  let mergedTopicStats = sanitizeTopicStats(prev?.topicStats || []);
  let firstQuizScorePercent =
    typeof prev?.firstQuizScorePercent === 'number' && Number.isFinite(prev.firstQuizScorePercent)
      ? Math.max(0, Math.min(100, Math.round(prev.firstQuizScorePercent)))
      : undefined;
  let firstQuizAtMs =
    typeof prev?.firstQuizAtMs === 'number' && Number.isFinite(prev.firstQuizAtMs) && prev.firstQuizAtMs > 0
      ? Math.round(prev.firstQuizAtMs)
      : undefined;

  let diagnosticBestPercent = Math.max(
    0,
    Math.min(100, Math.round(prev?.diagnosticBestPercent || 0))
  );

  if (Array.isArray(update.answerEvents) && update.answerEvents.length > 0) {
    const batchHandled = new Set<string>();
    let eligibleTotal = 0;
    let eligibleCorrect = 0;
    const eligibleTopicDeltas: TopicBreakdownStat[] = [];

    for (const ev of update.answerEvents) {
      const qKey = String(ev?.questionKey || '').trim().slice(0, 48);
      if (!qKey) continue;

      const eligible = isQuestionEligibleForScoring(qKey, prevSeen, nowMs);
      if (eligible && !batchHandled.has(qKey)) {
        batchHandled.add(qKey);
        eligibleTotal += 1;
        if (ev.isCorrect) eligibleCorrect += 1;
        const topic = String(ev.topic || '').trim().slice(0, 80);
        if (topic) {
          eligibleTopicDeltas.push({
            topic,
            correct: ev.isCorrect ? 1 : 0,
            total: 1,
          });
        }
      }

      // Silently reset the rolling 7-day cooldown from when this question was last answered
      nextSeen[qKey] = nowMs;
    }

    if (eligibleTotal > 0) {
      const freshPct = Math.round((eligibleCorrect / eligibleTotal) * 100);
      prevTotal = Math.min(1000000, prevTotal + eligibleTotal);
      prevCorrect = Math.min(prevTotal, prevCorrect + eligibleCorrect);
      lastScorePercent = freshPct;
      mergedTopicStats = sanitizeTopicStats([...mergedTopicStats, ...eligibleTopicDeltas]);
      if (firstQuizAtMs === undefined || nowMs - firstQuizAtMs >= QUESTION_COOLDOWN_MS) {
        firstQuizScorePercent = freshPct;
        firstQuizAtMs = nowMs;
      }
      if (update.isDiagnostic) {
        diagnosticBestPercent = Math.max(diagnosticBestPercent, freshPct);
      }
    }
  } else {
    // Coarse quiz callback (no per-question list): only count the first try in the 7-day window
    const coarseEligible =
      firstQuizAtMs === undefined || nowMs - firstQuizAtMs >= QUESTION_COOLDOWN_MS;
    if (coarseEligible) {
      firstQuizScorePercent = scorePct;
      firstQuizAtMs = nowMs;
      if (prevTotal === 0) {
        lastScorePercent = scorePct;
      }
      if (update.isDiagnostic) {
        diagnosticBestPercent = Math.max(diagnosticBestPercent, scorePct);
      }
    }
  }

  const attempts = Math.min(100000, (prev?.attempts || 0) + 1);
  const diagnosticAttempts = Math.min(
    100000,
    (prev?.diagnosticAttempts || 0) + (update.isDiagnostic ? 1 : 0)
  );

  const derivedWeakTopics = mergedTopicStats
    .filter((t) => t.total > 0 && (t.correct / t.total) * 100 < 45)
    .map((t) => t.topic);

  const weakTopics = Array.from(new Set(derivedWeakTopics)).slice(0, 12);

  return {
    courseId: update.courseId,
    uid,
    subject: safeSubject,
    attempts,
    correctCount: prevCorrect,
    totalQuestions: prevTotal,
    lastScorePercent,
    diagnosticBestPercent,
    diagnosticAttempts,
    weakTopics,
    topicStats: mergedTopicStats,
    lastAttemptAtMs: nowMs,
    ...(firstQuizScorePercent !== undefined ? { firstQuizScorePercent } : {}),
    ...(firstQuizAtMs !== undefined ? { firstQuizAtMs } : {}),
    seenQuestionTimestamps: pruneSeenQuestionTimestamps(nextSeen, nowMs),
    createdAt: prev?.createdAt,
    updatedAt: prev?.updatedAt,
  };
}

async function writeSingleCourseDiagnosticToFirestore(
  uid: string,
  record: CourseDiagnostic,
  hasExistingDoc: boolean
): Promise<void> {
  if (!isDeviceOnline()) return;
  const path = `users/${uid}/courseDiagnostics/${record.courseId}`;
  const docRef = doc(db, 'users', uid, 'courseDiagnostics', record.courseId);

  const mutableFields: Record<string, unknown> = {
    subject: record.subject,
    attempts: record.attempts,
    correctCount: record.correctCount,
    totalQuestions: record.totalQuestions,
    lastScorePercent: record.lastScorePercent,
    diagnosticBestPercent: record.diagnosticBestPercent,
    diagnosticAttempts: record.diagnosticAttempts,
    weakTopics: record.weakTopics,
    topicStats: record.topicStats,
    lastAttemptAtMs: record.lastAttemptAtMs,
    ...(record.firstQuizScorePercent !== undefined
      ? { firstQuizScorePercent: record.firstQuizScorePercent }
      : {}),
    ...(record.firstQuizAtMs !== undefined ? { firstQuizAtMs: record.firstQuizAtMs } : {}),
    ...(record.seenQuestionTimestamps !== undefined
      ? { seenQuestionTimestamps: record.seenQuestionTimestamps }
      : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    if (hasExistingDoc) {
      try {
        await updateDoc(docRef, mutableFields);
        return;
      } catch (err: any) {
        if (err?.code !== 'not-found') throw err;
      }
    }
    await setDoc(docRef, {
      courseId: record.courseId,
      uid,
      ...mutableFields,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (!isOfflineError(error)) {
      handleFirestoreError(error, hasExistingDoc ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  }
}

export async function loadCourseDiagnosticsSnapshot(
  uid: string
): Promise<Record<string, CourseDiagnostic>> {
  const snap = await loadSnapshot<Record<string, CourseDiagnostic>>(
    SNAPSHOT_KEYS.userDiagnostics(uid)
  );
  return snap?.data || {};
}

export async function syncCourseDiagnostics(
  uid: string,
  forceServer = false
): Promise<Record<string, CourseDiagnostic>> {
  const cached = await loadSnapshot<Record<string, CourseDiagnostic>>(
    SNAPSHOT_KEYS.userDiagnostics(uid)
  );
  const cachedMap = cached?.data || {};

  if (!isDeviceOnline()) {
    return cachedMap;
  }
  if (!forceServer && cached && Date.now() - cached.syncedAtMs < DIAGNOSTICS_SYNC_TTL_MS) {
    return cachedMap;
  }

  const path = `users/${uid}/courseDiagnostics`;
  try {
    const q = query(
      collection(db, 'users', uid, 'courseDiagnostics'),
      where('uid', '==', uid),
      limit(100)
    );
    const snap = await getDocsOfflineSafe(q);
    const nextMap: Record<string, CourseDiagnostic> = { ...cachedMap };
    snap.forEach((docSnap) => {
      const data = docSnap.data() as CourseDiagnostic;
      if (!data?.courseId) return;
      const localPrev = cachedMap[data.courseId];
      if (localPrev && (localPrev.lastAttemptAtMs || 0) > (data.lastAttemptAtMs || 0)) {
        nextMap[data.courseId] = localPrev;
      } else {
        nextMap[data.courseId] = normalizeForSnapshot(data);
      }
    });
    await saveSnapshot(SNAPSHOT_KEYS.userDiagnostics(uid), nextMap, getMaxUpdatedAtMs(Object.values(nextMap)));
    return nextMap;
  } catch (error) {
    if (!isOfflineError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    return cachedMap;
  }
}

export async function recordCourseQuizDiagnostic(
  uid: string,
  input: {
    courseId: string;
    subject: string;
    scorePercent: number;
    correctCount?: number;
    totalQuestions?: number;
    isDiagnostic?: boolean;
    topicStats?: TopicBreakdownStat[];
    weakTopics?: string[];
    answerEvents?: QuestionAnswerEvent[];
  },
  existingMapOverride?: Record<string, CourseDiagnostic>
): Promise<Record<string, CourseDiagnostic>> {
  const currentMap =
    existingMapOverride || (await loadCourseDiagnosticsSnapshot(uid));
  const prev = currentMap[input.courseId];
  const merged = mergeCourseDiagnosticRecord(uid, prev, input);

  const nextMap: Record<string, CourseDiagnostic> = {
    ...currentMap,
    [input.courseId]: merged,
  };

  await saveSnapshot(
    SNAPSHOT_KEYS.userDiagnostics(uid),
    nextMap,
    Date.now()
  );

  void writeSingleCourseDiagnosticToFirestore(uid, merged, Boolean(prev?.updatedAt || prev?.createdAt)).catch(
    () => {}
  );

  return nextMap;
}

export async function recordDiagnosticQuizBatch(
  uid: string,
  entries: Array<{
    courseId: string;
    subject: string;
    correctCount: number;
    totalQuestions: number;
    scorePercent: number;
    topicStats: TopicBreakdownStat[];
    weakTopics: string[];
    answerEvents: QuestionAnswerEvent[];
  }>,
  existingMapOverride?: Record<string, CourseDiagnostic>
): Promise<Record<string, CourseDiagnostic>> {
  const currentMap =
    existingMapOverride || (await loadCourseDiagnosticsSnapshot(uid));
  const nextMap: Record<string, CourseDiagnostic> = { ...currentMap };
  const writes: Array<{ record: CourseDiagnostic; hasExistingDoc: boolean }> = [];

  for (const entry of entries) {
    if (!entry.courseId || entry.totalQuestions <= 0) continue;
    const prev = nextMap[entry.courseId];
    const merged = mergeCourseDiagnosticRecord(uid, prev, {
      ...entry,
      isDiagnostic: true,
    });
    nextMap[entry.courseId] = merged;
    writes.push({ record: merged, hasExistingDoc: Boolean(prev?.updatedAt || prev?.createdAt) });
  }

  await saveSnapshot(SNAPSHOT_KEYS.userDiagnostics(uid), nextMap, Date.now());

  if (isDeviceOnline()) {
    await Promise.allSettled(
      writes.map((w) => writeSingleCourseDiagnosticToFirestore(uid, w.record, w.hasExistingDoc))
    );
  }

  return nextMap;
}

const ADMIN_COURSE_META_SYNC_TTL_MS = 30 * 60 * 1000;

export async function loadAdminCourseMetaSnapshot(): Promise<Record<string, AdminCourseGenerationMeta>> {
  if (!isAdminUser(auth.currentUser)) return {};
  const snap = await loadSnapshot<Record<string, AdminCourseGenerationMeta>>(
    SNAPSHOT_KEYS.adminCourseMeta
  );
  return snap?.data && typeof snap.data === 'object' ? snap.data : {};
}

export async function fetchAdminCourseMetaOnce(
  forceServer = false
): Promise<Record<string, AdminCourseGenerationMeta>> {
  if (!isAdminUser(auth.currentUser)) return {};
  const snap = await loadSnapshot<Record<string, AdminCourseGenerationMeta>>(
    SNAPSHOT_KEYS.adminCourseMeta
  );
  const cached: Record<string, AdminCourseGenerationMeta> =
    snap?.data && typeof snap.data === 'object' ? snap.data : {};

  if (!isDeviceOnline()) {
    return cached;
  }
  if (!forceServer && snap && snap.syncedAtMs > 0 && Date.now() - snap.syncedAtMs < ADMIN_COURSE_META_SYNC_TTL_MS) {
    return cached;
  }

  try {
    const serverSnap = await getDocs(collection(db, 'adminCourseMeta'));
    const nextMap: Record<string, AdminCourseGenerationMeta> = { ...cached };
    serverSnap.docs.forEach((docSnap) => {
      const data = docSnap.data() as AdminCourseGenerationMeta;
      const cid = String(data?.courseId || docSnap.id || '').trim();
      if (!cid) return;
      nextMap[cid] = {
        ...data,
        courseId: cid,
      };
    });
    await saveSnapshot(SNAPSHOT_KEYS.adminCourseMeta, nextMap, Date.now());
    return nextMap;
  } catch (err: any) {
    const code = String(err?.code || '');
    const msg = String(err?.message || '');
    if (code === 'permission-denied' || msg.toLowerCase().includes('insufficient permissions')) {
      console.warn(
        '[AdminCourseMeta] Permission denied reading adminCourseMeta; using local cache. Publish the updated firestore.rules to sync across devices.'
      );
      return cached;
    }
    console.warn('[AdminCourseMeta] Failed to fetch adminCourseMeta:', err);
    return cached;
  }
}

export async function upsertAdminCourseMeta(
  courseId: string,
  patch: Partial<Omit<AdminCourseGenerationMeta, 'courseId' | 'updatedAt'>>
): Promise<AdminCourseGenerationMeta | null> {
  if (!isAdminUser(auth.currentUser) || !courseId) return null;

  const snap = await loadSnapshot<Record<string, AdminCourseGenerationMeta>>(
    SNAPSHOT_KEYS.adminCourseMeta
  );
  const currentMap: Record<string, AdminCourseGenerationMeta> =
    snap?.data && typeof snap.data === 'object' ? snap.data : {};
  const existing = currentMap[courseId];

  const merged: AdminCourseGenerationMeta = {
    ...(existing || { courseId }),
    courseId,
  };

  if (typeof patch.generatedByModel === 'string' && patch.generatedByModel.trim()) {
    merged.generatedByModel = patch.generatedByModel.trim().slice(0, 100);
  }
  if (typeof patch.generatedThinkingLevel === 'string' && patch.generatedThinkingLevel.trim()) {
    merged.generatedThinkingLevel = patch.generatedThinkingLevel.trim().slice(0, 24);
  }
  if (typeof patch.generatedAtMs === 'number' && Number.isFinite(patch.generatedAtMs) && patch.generatedAtMs >= 0) {
    merged.generatedAtMs = Math.round(patch.generatedAtMs);
  }
  if (typeof patch.lastRegeneratedByModel === 'string' && patch.lastRegeneratedByModel.trim()) {
    merged.lastRegeneratedByModel = patch.lastRegeneratedByModel.trim().slice(0, 100);
  }
  if (typeof patch.lastRegeneratedThinkingLevel === 'string' && patch.lastRegeneratedThinkingLevel.trim()) {
    merged.lastRegeneratedThinkingLevel = patch.lastRegeneratedThinkingLevel.trim().slice(0, 24);
  }
  if (typeof patch.lastRegeneratedAtMs === 'number' && Number.isFinite(patch.lastRegeneratedAtMs) && patch.lastRegeneratedAtMs >= 0) {
    merged.lastRegeneratedAtMs = Math.round(patch.lastRegeneratedAtMs);
  }
  if (typeof patch.lastRegeneratedLanguage === 'string' && patch.lastRegeneratedLanguage.trim()) {
    merged.lastRegeneratedLanguage = patch.lastRegeneratedLanguage.trim().slice(0, 32);
  }
  if (typeof patch.lastRegeneratedFallbackFrom === 'string' && patch.lastRegeneratedFallbackFrom.trim()) {
    merged.lastRegeneratedFallbackFrom = patch.lastRegeneratedFallbackFrom.trim().slice(0, 100);
  }

  const localRecord: AdminCourseGenerationMeta = {
    ...merged,
    updatedAt: makeLocalTimestampObj(),
  };

  const nextMap: Record<string, AdminCourseGenerationMeta> = {
    ...currentMap,
    [courseId]: localRecord,
  };
  await saveSnapshot(SNAPSHOT_KEYS.adminCourseMeta, nextMap, snap?.maxUpdatedAtMs || Date.now());

  if (isDeviceOnline()) {
    const payload: Record<string, unknown> = {
      courseId,
      updatedAt: serverTimestamp(),
    };
    if (merged.generatedByModel) payload.generatedByModel = merged.generatedByModel;
    if (merged.generatedThinkingLevel) payload.generatedThinkingLevel = merged.generatedThinkingLevel;
    if (typeof merged.generatedAtMs === 'number') payload.generatedAtMs = merged.generatedAtMs;
    if (merged.lastRegeneratedByModel) payload.lastRegeneratedByModel = merged.lastRegeneratedByModel;
    if (merged.lastRegeneratedThinkingLevel) payload.lastRegeneratedThinkingLevel = merged.lastRegeneratedThinkingLevel;
    if (typeof merged.lastRegeneratedAtMs === 'number') payload.lastRegeneratedAtMs = merged.lastRegeneratedAtMs;
    if (merged.lastRegeneratedLanguage) payload.lastRegeneratedLanguage = merged.lastRegeneratedLanguage;
    if (merged.lastRegeneratedFallbackFrom) payload.lastRegeneratedFallbackFrom = merged.lastRegeneratedFallbackFrom;

    try {
      await setDoc(doc(db, 'adminCourseMeta', courseId), payload, { merge: true });
    } catch (err: any) {
      const code = String(err?.code || '');
      const msg = String(err?.message || '');
      if (code === 'permission-denied' || msg.toLowerCase().includes('insufficient permissions')) {
        console.warn(
          '[AdminCourseMeta] Saved model info locally only. Publish the updated firestore.rules in Firebase Console to sync across devices.'
        );
      } else {
        console.warn('[AdminCourseMeta] Could not persist adminCourseMeta to Firestore:', err);
      }
    }
  }

  return localRecord;
}



