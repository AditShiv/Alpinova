import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { isAdminEmail, isAdminUser } from '../lib/admin';
import {
  BreakRewardState,
  getBreakRewardState,
} from '../lib/breakReward';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  FavoriteTrack,
  getLocalFavorites,
  sanitizeSongId,
} from '../lib/playlistStorage';
import {
  CourseProgress,
  DifficultyLevel,
  Flashcard,
  MasteryLevel,
  StudyCourse,
  UserProfile,
} from '../types/study';

export interface AccountBackupBundle {
  version: 1;
  exportedAt: string;
  sourceEmail?: string;
  sourceUid?: string;
  profile: {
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
  };
  courses: StudyCourse[];
  courseProgress?: CourseProgress[];
  flashcards: Flashcard[];
  favoriteSongs: FavoriteTrack[];
  breakReward?: BreakRewardState;
}

export interface ImportSummary {
  coursesImported: number;
  coursesSkipped: number;
  flashcardsImported: number;
  flashcardsSkipped: number;
  songsImported: number;
  profileUpdated: boolean;
}

function sanitizeSafeId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}_${Date.now()}`;
}

function clamp(num: unknown, min: number, max: number, fallback: number): number {
  const n = typeof num === 'number' && Number.isFinite(num) ? num : Number(num);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeDifficulty(val: unknown): DifficultyLevel {
  if (val === 'Introductory' || val === 'Intermediate' || val === 'Advanced') {
    return val;
  }
  return 'Intermediate';
}

function sanitizeMastery(val: unknown): MasteryLevel {
  if (val === 'new' || val === 'learning' || val === 'review' || val === 'mastered') {
    return val;
  }
  return 'new';
}

function stripTimestamps<T extends Record<string, unknown>>(obj: T): Omit<T, 'createdAt' | 'updatedAt'> {
  const copy = { ...obj };
  delete copy.createdAt;
  delete copy.updatedAt;
  return copy;
}

/**
 * Exports Firestore progress + local preferences for the signed-in user.
 * Only the admin exports full shared course definitions; learners export their progress & flashcards.
 */
export async function exportAccountBackup(
  user: User,
  profile: UserProfile
): Promise<AccountBackupBundle> {
  const uid = user.uid;
  const admin = isAdminUser(user);

  let courses: StudyCourse[] = [];
  let courseProgress: CourseProgress[] = [];
  let flashcards: Flashcard[] = [];
  let cloudSongs: FavoriteTrack[] = [];

  if (admin) {
    try {
      const coursesSnap = await getDocs(collection(db, 'courses'));
      courses = coursesSnap.docs.map((d) => stripTimestamps(d.data()) as unknown as StudyCourse);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'courses');
    }
  }

  try {
    const progressSnap = await getDocs(
      query(collection(db, 'users', uid, 'courseProgress'), where('uid', '==', uid))
    );
    courseProgress = progressSnap.docs.map((d) => stripTimestamps(d.data()) as unknown as CourseProgress);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/courseProgress`);
  }

  try {
    const cardsSnap = await getDocs(
      query(collection(db, 'users', uid, 'flashcards'), where('uid', '==', uid))
    );
    flashcards = cardsSnap.docs.map((d) => stripTimestamps(d.data()) as unknown as Flashcard);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/flashcards`);
  }

  try {
    const songsSnap = await getDocs(
      query(collection(db, 'users', uid, 'favoriteSongs'), where('uid', '==', uid))
    );
    cloudSongs = songsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        title: String(data.title || 'Untitled Track'),
        artist: String(data.artist || 'Artist'),
        genre: String(data.genre || 'Music'),
        duration: Number(data.duration) || 0,
        artworkUrl: data.artworkUrl || null,
        streamUrl: String(data.streamUrl || ''),
        source: data.source || 'Audius',
        isFullTrack: data.isFullTrack !== false,
        externalUrl: data.externalUrl,
        addedAt: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now(),
      };
    });
  } catch (err) {
    console.warn('Could not read favoriteSongs during export, falling back to local cache:', err);
  }

  const localSongs = getLocalFavorites(uid);
  const songMap = new Map<string, FavoriteTrack>();
  cloudSongs.forEach((s) => songMap.set(sanitizeSongId(s.id), s));
  localSongs.forEach((s) => {
    const safeId = sanitizeSongId(s.id);
    if (!songMap.has(safeId)) songMap.set(safeId, s);
  });

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    sourceEmail: user.email || profile.email,
    sourceUid: uid,
    profile: {
      totalXp: profile.totalXp || 0,
      level: profile.level || 1,
      streakDays: profile.streakDays || 0,
      longestStreak: profile.longestStreak || 0,
      lastStudyDate: profile.lastStudyDate || '',
      dailyXp: profile.dailyXp || 0,
      dailyGoalXp: profile.dailyGoalXp || 100,
      studyHistoryDates: Array.isArray(profile.studyHistoryDates)
        ? profile.studyHistoryDates.slice(-90)
        : [],
      lessonsCompletedCount: profile.lessonsCompletedCount || 0,
      cardsReviewedCount: profile.cardsReviewedCount || 0,
    },
    courses,
    courseProgress,
    flashcards,
    favoriteSongs: Array.from(songMap.values()),
    breakReward: getBreakRewardState(uid),
  };
}

export function downloadBackupJson(bundle: AccountBackupBundle): void {
  const emailSlug = (bundle.sourceEmail || 'account')
    .split('@')[0]
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 32);
  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `alpinova-backup-${emailSlug}-${datePart}.json`;

  const json = JSON.stringify(bundle, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function parseBackupFile(file: File): Promise<AccountBackupBundle> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON. Please select an Alpinova™ backup (.json) file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file format.');
  }

  const candidate = parsed as Partial<AccountBackupBundle>;
  if (
    candidate.version !== 1 ||
    !candidate.profile ||
    !Array.isArray(candidate.courses) ||
    !Array.isArray(candidate.flashcards)
  ) {
    throw new Error(
      'Unrecognized backup structure. Please export a fresh backup file from your source account.'
    );
  }

  return {
    version: 1,
    exportedAt: String(candidate.exportedAt || new Date().toISOString()),
    sourceEmail: candidate.sourceEmail ? String(candidate.sourceEmail) : undefined,
    sourceUid: candidate.sourceUid ? String(candidate.sourceUid) : undefined,
    profile: candidate.profile,
    courses: candidate.courses,
    courseProgress: Array.isArray(candidate.courseProgress) ? candidate.courseProgress : [],
    flashcards: candidate.flashcards,
    favoriteSongs: Array.isArray(candidate.favoriteSongs) ? candidate.favoriteSongs : [],
    breakReward: candidate.breakReward,
  };
}

/**
 * Imports a backup bundle. Only the admin can import/create shared courses;
 * standard users can only restore their progress, flashcards (for existing catalog courses), playlists, XP, and streaks.
 */
export async function importAccountBackup(
  user: User,
  currentProfile: UserProfile,
  bundle: AccountBackupBundle,
  onProgress?: (status: string) => void
): Promise<ImportSummary> {
  const uid = user.uid;
  const admin = isAdminUser(user);

  onProgress?.('Checking existing library, progress, and flashcards...');
  const [sharedCoursesSnap, existingProgressSnap, existingCardsSnap, existingSongsSnap] =
    await Promise.all([
      getDocs(collection(db, 'courses')),
      getDocs(query(collection(db, 'users', uid, 'courseProgress'), where('uid', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'flashcards'), where('uid', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'favoriteSongs'), where('uid', '==', uid))),
    ]);

  const existingSharedCourseIds = new Set(sharedCoursesSnap.docs.map((d) => d.id));
  const existingProgressIds = new Set(existingProgressSnap.docs.map((d) => d.id));
  const existingCardIds = new Set(existingCardsSnap.docs.map((d) => d.id));
  const existingSongIds = new Set(existingSongsSnap.docs.map((d) => d.id));

  const courseIdMap = new Map<string, string>();
  const validCourseIds = new Set<string>(existingSharedCourseIds);

  const coursesToWrite: Array<{ id: string; docData: Record<string, unknown> }> = [];
  let coursesSkipped = 0;

  if (admin) {
    for (const rawCourse of bundle.courses) {
      const safeCourseId = sanitizeSafeId(rawCourse.id, 'course');
      courseIdMap.set(rawCourse.id, safeCourseId);

      if (existingSharedCourseIds.has(safeCourseId)) {
        coursesSkipped++;
        validCourseIds.add(safeCourseId);
        continue;
      }

      const keyConcepts = Array.isArray(rawCourse.keyConcepts)
        ? rawCourse.keyConcepts.filter((k) => k && typeof k === 'object').slice(0, 30)
        : [];

      const practiceQuiz = Array.isArray(rawCourse.practiceQuiz)
        ? rawCourse.practiceQuiz.filter((q) => q && typeof q === 'object').slice(0, 30)
        : [];

      const docData: Record<string, unknown> = {
        id: safeCourseId,
        uid,
        title: String(rawCourse.title || 'Untitled Chapter').slice(0, 160) || 'Untitled Chapter',
        subject: String(rawCourse.subject || 'General Studies').slice(0, 80) || 'General Studies',
        difficulty: sanitizeDifficulty(rawCourse.difficulty),
        estimatedMinutes: Math.round(clamp(rawCourse.estimatedMinutes, 0, 2000, 15)),
        sourceFileName:
          String(rawCourse.sourceFileName || 'Imported Chapter.pdf').slice(0, 200) ||
          'Imported Chapter.pdf',
        summary:
          rawCourse.summary && typeof rawCourse.summary === 'object'
            ? rawCourse.summary
            : { overview: '', sectionSummaries: [] },
        keyConcepts,
        studyGuide:
          rawCourse.studyGuide && typeof rawCourse.studyGuide === 'object'
            ? rawCourse.studyGuide
            : { objectives: [], activeRecallPrompts: [], commonPitfalls: [] },
        practiceQuiz,
        gamifiedCourse:
          rawCourse.gamifiedCourse && typeof rawCourse.gamifiedCourse === 'object'
            ? rawCourse.gamifiedCourse
            : { enabled: false, courseTitle: '', mascotIntro: '', lessons: [] },
        flashcardDrafts: Array.isArray(rawCourse.flashcardDrafts)
          ? rawCourse.flashcardDrafts.slice(0, 60)
          : [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      coursesToWrite.push({ id: safeCourseId, docData });
      validCourseIds.add(safeCourseId);
    }

    if (coursesToWrite.length > 0) {
      const courseBatchSize = 25;
      for (let i = 0; i < coursesToWrite.length; i += courseBatchSize) {
        const chunk = coursesToWrite.slice(i, i + courseBatchSize);
        onProgress?.(
          `Publishing admin chapters (${Math.min(i + chunk.length, coursesToWrite.length)}/${coursesToWrite.length})...`
        );
        try {
          const batch = writeBatch(db);
          chunk.forEach(({ id, docData }) => {
            batch.set(doc(db, 'courses', id), docData);
          });
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'courses');
        }
      }
    }
  } else {
    coursesSkipped = bundle.courses.length;
  }

  // Restore user courseProgress entries for valid catalog courses
  const progressItems = Array.isArray(bundle.courseProgress) ? bundle.courseProgress : [];
  const progressToWrite = progressItems.filter((p) => {
    const cid = sanitizeSafeId(p.courseId, 'course');
    return validCourseIds.has(cid) && !existingProgressIds.has(cid);
  });
  if (progressToWrite.length > 0) {
    try {
      const batch = writeBatch(db);
      progressToWrite.slice(0, 200).forEach((p) => {
        const cid = sanitizeSafeId(p.courseId, 'course');
        batch.set(doc(db, 'users', uid, 'courseProgress', cid), {
          courseId: cid,
          uid,
          completedLessonIds: Array.isArray(p.completedLessonIds) ? p.completedLessonIds.slice(0, 50) : [],
          practiceQuizBestScore: Math.round(clamp(p.practiceQuizBestScore, 0, 100, 0)),
          earnedXp: Math.round(clamp(p.earnedXp, 0, 100000, 0)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/courseProgress`);
    }
  }

  // Prepare flashcards linked to valid catalog courses
  const cardsToWrite: Array<{ id: string; docData: Record<string, unknown> }> = [];
  let flashcardsSkipped = 0;

  for (const rawCard of bundle.flashcards) {
    const mappedCourseId =
      courseIdMap.get(rawCard.courseId) || sanitizeSafeId(rawCard.courseId, 'course');
    if (!validCourseIds.has(mappedCourseId)) {
      flashcardsSkipped++;
      continue;
    }

    const safeCardId = sanitizeSafeId(rawCard.id, 'fc');
    if (existingCardIds.has(safeCardId)) {
      flashcardsSkipped++;
      continue;
    }

    const docData: Record<string, unknown> = {
      id: safeCardId,
      uid,
      courseId: mappedCourseId,
      courseTitle:
        String(rawCard.courseTitle || 'Curated Chapter').slice(0, 160) || 'Curated Chapter',
      front: String(rawCard.front || 'Prompt').slice(0, 600) || 'Prompt',
      back: String(rawCard.back || 'Answer').slice(0, 1200) || 'Answer',
      hint: String(rawCard.hint || '').slice(0, 400),
      conceptTag: String(rawCard.conceptTag || '').slice(0, 80),
      easeFactor: clamp(rawCard.easeFactor, 1.3, 5.0, 2.5),
      interval: Math.round(clamp(rawCard.interval, 0, 36500, 0)),
      repetitions: Math.round(clamp(rawCard.repetitions, 0, 10000, 0)),
      nextReviewAt: Math.max(0, Number(rawCard.nextReviewAt) || Date.now()),
      lastReviewedAt: Math.max(0, Number(rawCard.lastReviewedAt) || 0),
      masteryLevel: sanitizeMastery(rawCard.masteryLevel),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    cardsToWrite.push({ id: safeCardId, docData });
  }

  if (cardsToWrite.length > 0) {
    const cardBatchSize = 250;
    for (let i = 0; i < cardsToWrite.length; i += cardBatchSize) {
      const chunk = cardsToWrite.slice(i, i + cardBatchSize);
      onProgress?.(
        `Transferring flashcards (${Math.min(i + chunk.length, cardsToWrite.length)}/${cardsToWrite.length})...`
      );
      try {
        const batch = writeBatch(db);
        chunk.forEach(({ id, docData }) => {
          batch.set(doc(db, 'users', uid, 'flashcards', id), docData);
        });
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}/flashcards`);
      }
    }
  }

  // Transfer favorite songs
  const songsToWrite: Array<{ id: string; docData: Record<string, unknown>; track: FavoriteTrack }> =
    [];
  for (const rawSong of bundle.favoriteSongs || []) {
    const streamUrl = String(rawSong.streamUrl || '');
    if (!streamUrl || streamUrl.startsWith('blob:') || streamUrl.length > 2500) {
      continue;
    }

    const safeSongId = sanitizeSongId(rawSong.id);
    if (existingSongIds.has(safeSongId)) {
      continue;
    }

    const docData: Record<string, unknown> = {
      id: safeSongId,
      uid,
      title: String(rawSong.title || 'Untitled Track').slice(0, 160) || 'Untitled Track',
      artist: String(rawSong.artist || 'Artist').slice(0, 100),
      genre: String(rawSong.genre || 'Music').slice(0, 80),
      duration: clamp(rawSong.duration, 0, 86400, 0),
      streamUrl,
      source: String(rawSong.source || 'Audius').slice(0, 50),
      isFullTrack: rawSong.isFullTrack !== false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (rawSong.artworkUrl && String(rawSong.artworkUrl).length <= 1000) {
      docData.artworkUrl = String(rawSong.artworkUrl);
    }
    if (rawSong.externalUrl && String(rawSong.externalUrl).length <= 1000) {
      docData.externalUrl = String(rawSong.externalUrl);
    }

    songsToWrite.push({
      id: safeSongId,
      docData,
      track: {
        ...rawSong,
        id: safeSongId,
        streamUrl,
      },
    });
  }

  if (songsToWrite.length > 0) {
    onProgress?.(`Transferring ${songsToWrite.length} saved playlist tracks...`);
    try {
      const batch = writeBatch(db);
      songsToWrite.slice(0, 200).forEach(({ id, docData }) => {
        batch.set(doc(db, 'users', uid, 'favoriteSongs', id), docData);
      });
      await batch.commit();

      const mergedLocal = [...songsToWrite.map((s) => s.track), ...getLocalFavorites(uid)];
      const dedup = new Map<string, FavoriteTrack>();
      mergedLocal.forEach((t) => dedup.set(t.id, t));
      window.localStorage.setItem(
        `summitpath_favorites_playlist_${uid}`,
        JSON.stringify(Array.from(dedup.values()))
      );
      window.dispatchEvent(
        new CustomEvent('summitpath-favorites-changed', {
          detail: { uid, tracks: Array.from(dedup.values()) },
        })
      );
    } catch (err) {
      console.warn('Could not import some favorite songs:', err);
    }
  }

  onProgress?.('Updating XP, level, and study streaks...');
  const mergedTotalXp = Math.round(
    clamp(Math.max(currentProfile.totalXp || 0, bundle.profile.totalXp || 0), 0, 10000000, 0)
  );
  const mergedLevel = Math.round(
    clamp(Math.max(currentProfile.level || 1, bundle.profile.level || 1), 1, 500, 1)
  );
  const mergedStreak = Math.round(
    clamp(Math.max(currentProfile.streakDays || 0, bundle.profile.streakDays || 0), 0, 10000, 0)
  );
  const mergedLongestStreak = Math.round(
    clamp(
      Math.max(currentProfile.longestStreak || 0, bundle.profile.longestStreak || 0),
      0,
      10000,
      0
    )
  );
  const mergedLessons = Math.round(
    clamp(
      Math.max(
        currentProfile.lessonsCompletedCount || 0,
        bundle.profile.lessonsCompletedCount || 0
      ),
      0,
      100000,
      0
    )
  );
  const mergedCardsReviewed = Math.round(
    clamp(
      Math.max(currentProfile.cardsReviewedCount || 0, bundle.profile.cardsReviewedCount || 0),
      0,
      1000000,
      0
    )
  );
  const mergedDailyXp = Math.round(
    clamp(Math.max(currentProfile.dailyXp || 0, bundle.profile.dailyXp || 0), 0, 100000, 0)
  );
  const mergedDailyGoal = Math.round(
    clamp(bundle.profile.dailyGoalXp || currentProfile.dailyGoalXp || 100, 10, 5000, 100)
  );

  const combinedDates = Array.from(
    new Set([
      ...(Array.isArray(currentProfile.studyHistoryDates) ? currentProfile.studyHistoryDates : []),
      ...(Array.isArray(bundle.profile.studyHistoryDates) ? bundle.profile.studyHistoryDates : []),
    ])
  )
    .filter((d): d is string => typeof d === 'string' && d.length <= 20)
    .sort()
    .slice(-90);

  const lastStudyDate = String(
    bundle.profile.lastStudyDate || currentProfile.lastStudyDate || ''
  ).slice(0, 20);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      totalXp: mergedTotalXp,
      level: mergedLevel,
      streakDays: mergedStreak,
      longestStreak: mergedLongestStreak,
      lastStudyDate,
      dailyXp: mergedDailyXp,
      dailyGoalXp: mergedDailyGoal,
      studyHistoryDates: combinedDates,
      lessonsCompletedCount: mergedLessons,
      cardsReviewedCount: mergedCardsReviewed,
      updatedAt: serverTimestamp(),
    });

    const isAdminAcct =
      isAdminEmail(currentProfile.email) || isAdminUser(auth.currentUser);
    if (!isAdminAcct && currentProfile.role !== 'teacher') {
      const leaderRef = doc(db, 'leaderboard', uid);
      const leaderSnap = await getDoc(leaderRef).catch(() => null);
      if (leaderSnap?.exists()) {
        batch.update(leaderRef, {
          totalXp: mergedTotalXp,
          level: mergedLevel,
          streakDays: mergedStreak,
          lessonsCompletedCount: mergedLessons,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }

  if (bundle.breakReward && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        `summitpath_break_reward_${uid}`,
        JSON.stringify(bundle.breakReward)
      );
      window.dispatchEvent(
        new CustomEvent('summitpath-break-reward-change', {
          detail: { uid, state: bundle.breakReward },
        })
      );
    } catch {
      // ignore storage errors
    }
  }

  return {
    coursesImported: coursesToWrite.length,
    coursesSkipped,
    flashcardsImported: cardsToWrite.length,
    flashcardsSkipped,
    songsImported: songsToWrite.length,
    profileUpdated: true,
  };
}
