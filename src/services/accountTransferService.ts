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
import { loadSnapshot, SNAPSHOT_KEYS } from '../lib/localSnapshotStore';
import {
  CourseDiagnostic,
  CourseProgress,
  CustomChapterQuiz,
  DifficultyLevel,
  Flashcard,
  MasteryLevel,
  SharedChapterQuiz,
  StudyCourse,
  StudyFolder,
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
    coins?: number;
    streakFreezeCount?: number;
    studentClass?: string;
    studentBoard?: string;
    studentCountry?: string;
    studentSchool?: string;
  };
  folders?: StudyFolder[];
  courses: StudyCourse[];
  sharedQuizzes?: SharedChapterQuiz[];
  customQuizzes?: CustomChapterQuiz[];
  courseDiagnostics?: CourseDiagnostic[];
  courseProgress?: CourseProgress[];
  flashcards: Flashcard[];
  favoriteSongs: FavoriteTrack[];
  breakReward?: BreakRewardState;
}

export interface ImportSummary {
  foldersImported: number;
  coursesImported: number;
  coursesSkipped: number;
  sharedQuizzesImported: number;
  customQuizzesImported: number;
  diagnosticsImported: number;
  progressImported: number;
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

  let folders: StudyFolder[] = [];
  let courses: StudyCourse[] = [];
  let sharedQuizzes: SharedChapterQuiz[] = [];
  let customQuizzes: CustomChapterQuiz[] = [];
  let courseDiagnostics: CourseDiagnostic[] = [];
  let courseProgress: CourseProgress[] = [];
  let flashcards: Flashcard[] = [];
  let cloudSongs: FavoriteTrack[] = [];

  if (admin) {
    const cachedFolders = await loadSnapshot<StudyFolder[]>(SNAPSHOT_KEYS.adminSharedFolders);
    if (cachedFolders?.data && cachedFolders.data.length > 0) {
      folders = cachedFolders.data.map((f) => stripTimestamps(f as unknown as Record<string, unknown>) as unknown as StudyFolder);
    } else {
      try {
        const foldersSnap = await getDocs(collection(db, 'folders'));
        folders = foldersSnap.docs.map((d) => stripTimestamps(d.data()) as unknown as StudyFolder);
      } catch (err) {
        console.warn('Could not read folders during export:', err);
      }
    }

    const cachedCourses = await loadSnapshot<StudyCourse[]>(SNAPSHOT_KEYS.adminSharedCourses);
    if (cachedCourses?.data && cachedCourses.data.length > 0) {
      courses = cachedCourses.data.map((c) => stripTimestamps(c as unknown as Record<string, unknown>) as unknown as StudyCourse);
    } else {
      try {
        const coursesSnap = await getDocs(collection(db, 'courses'));
        courses = coursesSnap.docs.map((d) => stripTimestamps(d.data()) as unknown as StudyCourse);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'courses');
      }
    }

    const cachedSharedQuizzes = await loadSnapshot<SharedChapterQuiz[]>(SNAPSHOT_KEYS.sharedQuizzes);
    if (cachedSharedQuizzes?.data && cachedSharedQuizzes.data.length > 0) {
      sharedQuizzes = cachedSharedQuizzes.data.map(
        (q) => stripTimestamps(q as unknown as Record<string, unknown>) as unknown as SharedChapterQuiz
      );
    } else {
      try {
        const sqSnap = await getDocs(
          query(collection(db, 'sharedQuizzes'), where('isPublished', '==', true))
        );
        sharedQuizzes = sqSnap.docs.map(
          (d) => stripTimestamps(d.data()) as unknown as SharedChapterQuiz
        );
      } catch (err) {
        console.warn('Could not read sharedQuizzes during export:', err);
      }
    }
  }

  const cachedProgress = await loadSnapshot<Record<string, CourseProgress>>(
    SNAPSHOT_KEYS.userProgress(uid)
  );
  if (cachedProgress?.data && Object.keys(cachedProgress.data).length > 0) {
    courseProgress = Object.values(cachedProgress.data).map(
      (p) => stripTimestamps(p as unknown as Record<string, unknown>) as unknown as CourseProgress
    );
  } else {
    try {
      const progressSnap = await getDocs(
        query(collection(db, 'users', uid, 'courseProgress'), where('uid', '==', uid))
      );
      courseProgress = progressSnap.docs.map(
        (d) => stripTimestamps(d.data()) as unknown as CourseProgress
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/courseProgress`);
    }
  }

  const cachedCards = await loadSnapshot<Flashcard[]>(SNAPSHOT_KEYS.userFlashcards(uid));
  if (cachedCards?.data && cachedCards.data.length > 0) {
    flashcards = cachedCards.data.map(
      (c) => stripTimestamps(c as unknown as Record<string, unknown>) as unknown as Flashcard
    );
  } else {
    try {
      const cardsSnap = await getDocs(
        query(collection(db, 'users', uid, 'flashcards'), where('uid', '==', uid))
      );
      flashcards = cardsSnap.docs.map((d) => stripTimestamps(d.data()) as unknown as Flashcard);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/flashcards`);
    }
  }

  const cachedCustomQuizzes = await loadSnapshot<CustomChapterQuiz[]>(
    SNAPSHOT_KEYS.userCustomQuizzes(uid)
  );
  if (cachedCustomQuizzes?.data && cachedCustomQuizzes.data.length > 0) {
    customQuizzes = cachedCustomQuizzes.data.map(
      (q) => stripTimestamps(q as unknown as Record<string, unknown>) as unknown as CustomChapterQuiz
    );
  } else {
    try {
      const cqSnap = await getDocs(
        query(collection(db, 'users', uid, 'customQuizzes'), where('uid', '==', uid))
      );
      customQuizzes = cqSnap.docs.map(
        (d) => stripTimestamps(d.data()) as unknown as CustomChapterQuiz
      );
    } catch (err) {
      console.warn('Could not read customQuizzes during export:', err);
    }
  }

  const cachedDiagnostics = await loadSnapshot<Record<string, CourseDiagnostic>>(
    SNAPSHOT_KEYS.userDiagnostics(uid)
  );
  if (cachedDiagnostics?.data && Object.keys(cachedDiagnostics.data).length > 0) {
    courseDiagnostics = Object.values(cachedDiagnostics.data).map(
      (d) => stripTimestamps(d as unknown as Record<string, unknown>) as unknown as CourseDiagnostic
    );
  } else {
    try {
      const diagSnap = await getDocs(
        query(collection(db, 'users', uid, 'courseDiagnostics'), where('uid', '==', uid))
      );
      courseDiagnostics = diagSnap.docs.map(
        (d) => stripTimestamps(d.data()) as unknown as CourseDiagnostic
      );
    } catch (err) {
      console.warn('Could not read courseDiagnostics during export:', err);
    }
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
      ...(typeof profile.coins === 'number' ? { coins: profile.coins } : {}),
      ...(typeof profile.streakFreezeCount === 'number'
        ? { streakFreezeCount: profile.streakFreezeCount }
        : {}),
      ...(profile.studentClass ? { studentClass: profile.studentClass } : {}),
      ...(profile.studentBoard ? { studentBoard: profile.studentBoard } : {}),
      ...(profile.studentCountry ? { studentCountry: profile.studentCountry } : {}),
      ...(profile.studentSchool ? { studentSchool: profile.studentSchool } : {}),
    },
    folders,
    courses,
    sharedQuizzes,
    customQuizzes,
    courseDiagnostics,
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
    folders: Array.isArray(candidate.folders) ? candidate.folders : [],
    courses: candidate.courses,
    sharedQuizzes: Array.isArray(candidate.sharedQuizzes) ? candidate.sharedQuizzes : [],
    customQuizzes: Array.isArray(candidate.customQuizzes) ? candidate.customQuizzes : [],
    courseDiagnostics: Array.isArray(candidate.courseDiagnostics) ? candidate.courseDiagnostics : [],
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

  const foldersToWrite: Array<{ id: string; docData: Record<string, unknown> }> = [];
  const validFolderRoles = new Set(['general', 'subject', 'class', 'academic_year', 'board']);
  const validBannerColors = new Set(['rose', 'amber', 'emerald', 'sky', 'indigo', 'slate']);

  if (admin && Array.isArray(bundle.folders) && bundle.folders.length > 0) {
    let existingFolderIds = new Set<string>();
    try {
      const fSnap = await getDocs(collection(db, 'folders'));
      existingFolderIds = new Set(fSnap.docs.map((d) => d.id));
    } catch {
      existingFolderIds = new Set();
    }
    for (const rawFolder of bundle.folders) {
      const safeFolderId = sanitizeSafeId(rawFolder.id, 'folder');
      if (existingFolderIds.has(safeFolderId)) continue;
      const docData: Record<string, unknown> = {
        id: safeFolderId,
        uid,
        name: String(rawFolder.name || 'Untitled Folder').slice(0, 80) || 'Untitled Folder',
        description: String(rawFolder.description || '').slice(0, 300),
        isReleased: typeof rawFolder.isReleased === 'boolean' ? rawFolder.isReleased : true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (rawFolder.folderRole && validFolderRoles.has(rawFolder.folderRole)) {
        docData.folderRole = rawFolder.folderRole;
      }
      if (typeof rawFolder.parentId === 'string') {
        docData.parentId = rawFolder.parentId ? sanitizeSafeId(rawFolder.parentId, 'folder') : '';
      }
      if (typeof rawFolder.order === 'number' && Number.isFinite(rawFolder.order)) {
        docData.order = rawFolder.order;
      }
      if (typeof rawFolder.bannerText === 'string' && rawFolder.bannerText.trim()) {
        docData.bannerText = rawFolder.bannerText.trim().slice(0, 24);
      }
      if (rawFolder.bannerColor && validBannerColors.has(rawFolder.bannerColor)) {
        docData.bannerColor = rawFolder.bannerColor;
      }
      foldersToWrite.push({ id: safeFolderId, docData });
    }
    if (foldersToWrite.length > 0) {
      onProgress?.(`Importing folders (${foldersToWrite.length})...`);
      for (let i = 0; i < foldersToWrite.length; i += 200) {
        const chunk = foldersToWrite.slice(i, i + 200);
        try {
          const batch = writeBatch(db);
          chunk.forEach(({ id, docData }) => {
            batch.set(doc(db, 'folders', id), docData);
          });
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'folders');
        }
      }
    }
  }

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
        isReleased: typeof rawCourse.isReleased === 'boolean' ? rawCourse.isReleased : true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (typeof rawCourse.folderId === 'string') {
        docData.folderId = rawCourse.folderId ? sanitizeSafeId(rawCourse.folderId, 'folder') : '';
      }
      if (typeof rawCourse.order === 'number' && Number.isFinite(rawCourse.order)) {
        docData.order = rawCourse.order;
      }
      if (typeof rawCourse.bannerText === 'string' && rawCourse.bannerText.trim()) {
        docData.bannerText = rawCourse.bannerText.trim().slice(0, 24);
      }
      if (rawCourse.bannerColor && validBannerColors.has(rawCourse.bannerColor)) {
        docData.bannerColor = rawCourse.bannerColor;
      }

      coursesToWrite.push({ id: safeCourseId, docData });
      validCourseIds.add(safeCourseId);
    }

    if (coursesToWrite.length > 0) {
      const courseBatchSize = 15;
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

  let sharedQuizzesImported = 0;
  if (admin && Array.isArray(bundle.sharedQuizzes) && bundle.sharedQuizzes.length > 0) {
    let existingSharedQuizIds = new Set<string>();
    try {
      const sqSnap = await getDocs(
        query(collection(db, 'sharedQuizzes'), where('isPublished', '==', true))
      );
      existingSharedQuizIds = new Set(sqSnap.docs.map((d) => d.id));
    } catch {
      existingSharedQuizIds = new Set();
    }
    const sqToWrite = bundle.sharedQuizzes
      .filter((q) => {
        const cid = courseIdMap.get(q.courseId) || sanitizeSafeId(q.courseId, 'course');
        const qid = sanitizeSafeId(q.id, 'sq');
        return (
          validCourseIds.has(cid) &&
          !existingSharedQuizIds.has(qid) &&
          Array.isArray(q.questions) &&
          q.questions.length > 0
        );
      })
      .map((q) => {
        const cid = courseIdMap.get(q.courseId) || sanitizeSafeId(q.courseId, 'course');
        const qid = sanitizeSafeId(q.id, 'sq');
        return {
          id: qid,
          docData: {
            id: qid,
            uid,
            courseId: cid,
            courseTitle: String(q.courseTitle || 'Curated Chapter').slice(0, 160),
            title: String(q.title || 'Chapter Quiz').slice(0, 120),
            description: String(q.description || '').slice(0, 300),
            source: q.source === 'manual' || q.source === 'ai' || q.source === 'hybrid' ? q.source : 'ai',
            difficulty:
              q.difficulty === 'easy' ||
              q.difficulty === 'medium' ||
              q.difficulty === 'hard' ||
              q.difficulty === 'mixed'
                ? q.difficulty
                : 'mixed',
            questions: q.questions.slice(0, 25),
            isPublished: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        };
      });
    if (sqToWrite.length > 0) {
      onProgress?.(`Publishing shared quizzes (${sqToWrite.length})...`);
      for (let i = 0; i < sqToWrite.length; i += 100) {
        const chunk = sqToWrite.slice(i, i + 100);
        try {
          const batch = writeBatch(db);
          chunk.forEach(({ id, docData }) => {
            batch.set(doc(db, 'sharedQuizzes', id), docData);
          });
          await batch.commit();
          sharedQuizzesImported += chunk.length;
        } catch (err) {
          console.warn('Could not import some sharedQuizzes:', err);
        }
      }
    }
  }

  let customQuizzesImported = 0;
  if (admin && Array.isArray(bundle.customQuizzes) && bundle.customQuizzes.length > 0) {
    let existingCustomIds = new Set<string>();
    try {
      const cqSnap = await getDocs(
        query(collection(db, 'users', uid, 'customQuizzes'), where('uid', '==', uid))
      );
      existingCustomIds = new Set(cqSnap.docs.map((d) => d.id));
    } catch {
      existingCustomIds = new Set();
    }
    const cqToWrite = bundle.customQuizzes
      .filter((q) => {
        const cid = courseIdMap.get(q.courseId) || sanitizeSafeId(q.courseId, 'course');
        const qid = sanitizeSafeId(q.id, 'cq');
        return (
          validCourseIds.has(cid) &&
          !existingCustomIds.has(qid) &&
          Array.isArray(q.questions) &&
          q.questions.length > 0
        );
      })
      .map((q) => {
        const cid = courseIdMap.get(q.courseId) || sanitizeSafeId(q.courseId, 'course');
        const qid = sanitizeSafeId(q.id, 'cq');
        return {
          id: qid,
          docData: {
            id: qid,
            uid,
            courseId: cid,
            courseTitle: String(q.courseTitle || 'Curated Chapter').slice(0, 160),
            title: String(q.title || 'Custom Quiz').slice(0, 120),
            description: String(q.description || '').slice(0, 300),
            source: q.source === 'manual' || q.source === 'ai' || q.source === 'hybrid' ? q.source : 'ai',
            difficulty:
              q.difficulty === 'easy' ||
              q.difficulty === 'medium' ||
              q.difficulty === 'hard' ||
              q.difficulty === 'mixed'
                ? q.difficulty
                : 'mixed',
            questions: q.questions.slice(0, 25),
            bestScorePercent: Math.round(clamp(q.bestScorePercent, 0, 100, 0)),
            timesPlayed: Math.round(clamp(q.timesPlayed, 0, 100000, 0)),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        };
      });
    if (cqToWrite.length > 0) {
      onProgress?.(`Importing custom quizzes (${cqToWrite.length})...`);
      for (let i = 0; i < cqToWrite.length; i += 100) {
        const chunk = cqToWrite.slice(i, i + 100);
        try {
          const batch = writeBatch(db);
          chunk.forEach(({ id, docData }) => {
            batch.set(doc(db, 'users', uid, 'customQuizzes', id), docData);
          });
          await batch.commit();
          customQuizzesImported += chunk.length;
        } catch (err) {
          console.warn('Could not import some customQuizzes:', err);
        }
      }
    }
  }

  let diagnosticsImported = 0;
  if (Array.isArray(bundle.courseDiagnostics) && bundle.courseDiagnostics.length > 0) {
    const diagToWrite = bundle.courseDiagnostics.filter((d) => {
      const cid = courseIdMap.get(d.courseId) || sanitizeSafeId(d.courseId, 'course');
      return validCourseIds.has(cid);
    });
    if (diagToWrite.length > 0) {
      onProgress?.(`Restoring diagnostics (${diagToWrite.length})...`);
      for (let i = 0; i < diagToWrite.length; i += 150) {
        const chunk = diagToWrite.slice(i, i + 150);
        try {
          const batch = writeBatch(db);
          chunk.forEach((d) => {
            const cid = courseIdMap.get(d.courseId) || sanitizeSafeId(d.courseId, 'course');
            const totalQ = Math.round(clamp(d.totalQuestions, 0, 1000000, 0));
            const correctC = Math.min(totalQ, Math.round(clamp(d.correctCount, 0, 1000000, 0)));
            const payload: Record<string, unknown> = {
              courseId: cid,
              uid,
              subject: String(d.subject || 'General').slice(0, 80) || 'General',
              attempts: Math.round(clamp(d.attempts, 0, 100000, 0)),
              correctCount: correctC,
              totalQuestions: totalQ,
              lastScorePercent: Math.round(clamp(d.lastScorePercent, 0, 100, 0)),
              diagnosticBestPercent: Math.round(clamp(d.diagnosticBestPercent, 0, 100, 0)),
              diagnosticAttempts: Math.round(clamp(d.diagnosticAttempts, 0, 100000, 0)),
              weakTopics: Array.isArray(d.weakTopics)
                ? d.weakTopics.filter((t): t is string => typeof t === 'string').map((t) => t.slice(0, 80)).slice(0, 12)
                : [],
              topicStats: Array.isArray(d.topicStats) ? d.topicStats.slice(0, 20) : [],
              lastAttemptAtMs: Math.max(0, Number(d.lastAttemptAtMs) || 0),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (typeof d.firstQuizScorePercent === 'number' && Number.isFinite(d.firstQuizScorePercent)) {
              payload.firstQuizScorePercent = Math.round(clamp(d.firstQuizScorePercent, 0, 100, 0));
            }
            if (typeof d.firstQuizAtMs === 'number' && Number.isFinite(d.firstQuizAtMs) && d.firstQuizAtMs >= 0) {
              payload.firstQuizAtMs = Math.round(d.firstQuizAtMs);
            }
            if (d.seenQuestionTimestamps && typeof d.seenQuestionTimestamps === 'object') {
              const trimmed: Record<string, number> = {};
              for (const [k, v] of Object.entries(d.seenQuestionTimestamps).slice(0, 100)) {
                if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
                  trimmed[k.slice(0, 48)] = Math.round(v);
                }
              }
              payload.seenQuestionTimestamps = trimmed;
            }
            batch.set(doc(db, 'users', uid, 'courseDiagnostics', cid), payload);
          });
          await batch.commit();
          diagnosticsImported += chunk.length;
        } catch (err) {
          console.warn('Could not import some courseDiagnostics:', err);
        }
      }
    }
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
    const profilePatch: Record<string, unknown> = {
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
    };
    if (typeof bundle.profile.coins === 'number' && Number.isFinite(bundle.profile.coins)) {
      profilePatch.coins = Math.round(clamp(bundle.profile.coins, 0, 10000000, 0));
    }
    if (
      typeof bundle.profile.streakFreezeCount === 'number' &&
      Number.isFinite(bundle.profile.streakFreezeCount)
    ) {
      profilePatch.streakFreezeCount = Math.round(clamp(bundle.profile.streakFreezeCount, 0, 2, 0));
    }
    if (bundle.profile.studentClass) {
      profilePatch.studentClass = String(bundle.profile.studentClass).slice(0, 80);
    }
    if (bundle.profile.studentBoard) {
      profilePatch.studentBoard = String(bundle.profile.studentBoard).slice(0, 80);
    }
    if (bundle.profile.studentCountry) {
      profilePatch.studentCountry = String(bundle.profile.studentCountry).slice(0, 80);
    }
    if (bundle.profile.studentSchool) {
      profilePatch.studentSchool = String(bundle.profile.studentSchool).slice(0, 120);
    }
    batch.update(doc(db, 'users', uid), profilePatch);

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
    foldersImported: foldersToWrite.length,
    coursesImported: coursesToWrite.length,
    coursesSkipped,
    sharedQuizzesImported,
    customQuizzesImported,
    diagnosticsImported,
    progressImported: progressToWrite.length,
    flashcardsImported: cardsToWrite.length,
    flashcardsSkipped,
    songsImported: songsToWrite.length,
    profileUpdated: true,
  };
}
