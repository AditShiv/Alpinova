import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { resolveApiUrl } from './lib/apiBase';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Cloud,
  Coins,
  Compass,
  FileText,
  Flame,
  FolderOpen,
  FolderPlus,
  GraduationCap,
  Inbox,
  Layers,
  Loader2,
  LogOut,
  Mountain,
  Pencil,
  Plus,
  Presentation,
  Send,
  Settings,
  ShoppingBag,
  Snowflake,
  Target,
  Trash2,
  Trophy,
  UploadCloud,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AcademicProfileModal } from './components/AcademicProfileModal';
import { AccountTransferModal } from './components/AccountTransferModal';
import { AppLoadingScreen } from './components/AppLoadingScreen';
import { AppLogo } from './components/AppLogo';
import { LibraryAmbientMusic } from './components/LibraryAmbientMusic';
import {
  LoadingScreenMusic,
  type LoadingScreenMusicHandle,
} from './components/LoadingScreenMusic';
import { ShopAmbientMusic } from './components/ShopAmbientMusic';
import {
  EditCourseModal,
  FolderEditModal,
  FolderModalState,
} from './components/AdminLibraryModals';
import { AdminQuotaModal } from './components/AdminQuotaModal';
import { AdminRequestsModal } from './components/AdminRequestsModal';
import { EditAiContentModal, ReportAiContentModal } from './components/AiContentModals';
import { ChapterQuizArenaView } from './components/ChapterQuizArenaView';
import {
  ChristmasCardOrnaments,
  ChristmasMarginLightsFrame,
  ChristmasSnowOverlay,
  NewYearCardOrnaments,
  NewYearConfettiOverlay,
  NewYearMarginBuntingFrame,
} from './components/ChristmasAtmosphere';
import {
  ChristmasRewardNotificationHost,
  NewYearRewardNotificationHost,
} from './components/ChristmasRewardToast';
import { CustomScrollbar } from './components/CustomScrollbar';
import { DeviceLoginAltView } from './components/DeviceLoginAltView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FlashcardsSpacedView } from './components/FlashcardsSpacedView';
import { GamifiedClimbView } from './components/GamifiedClimbView';
import { LandingPage } from './components/LandingPage';
import { LeaderboardStreakView } from './components/LeaderboardStreakView';
import { LoginPage, DeviceLoginMode } from './components/LoginPage';
import { MascotOllie } from './components/MascotOllie';
import { MerryChristmasModal } from './components/MerryChristmasModal';
import { MobileDownloadButton } from './components/MobileDownloadButton';
import { MobileWorkspaceShell } from './components/MobileWorkspaceShell';
import { MountainClimbQuiz } from './components/MountainClimbQuiz';
import { TvLibraryHeroBanner, TvWorkspaceShell } from './components/TvWorkspaceShell';
import { TvSelectPickerOverlay } from './components/TvSelectPickerOverlay';
import { NewYear2027CelebrationModal } from './components/NewYear2027CelebrationModal';
import { NormalLibraryView } from './components/NormalLibraryView';
import { NotesView } from './components/NotesView';
import { OllieCallScreen } from './components/OllieCallModal';
import { PdfUploadModal } from './components/PdfUploadModal';
import { RequestChapterModal } from './components/RequestChapterModal';
import { SettingsView } from './components/SettingsView';
import { ShopView } from './components/ShopView';
import {
  FlashcardDeckIcon,
  TrailCoinIcon,
} from './components/SoftCurrencyIcons';
import {
  SoftClimbIcon,
  SoftLibraryIcon,
  SoftMountainIcon,
  SoftNotesIcon,
  SoftQuizIcon,
  SoftRanksIcon,
  SoftSettingsIcon,
  SoftShopIcon,
} from './components/SoftNavIcons';
import { StreakFlameIcon } from './components/StreakFlameIcon';
import { SummitAnnouncementPopup } from './components/SummitAnnouncementPopup';
import { TeacherHostView } from './components/TeacherHostView';
import { StandaloneQuizJoinView } from './components/StandaloneQuizJoinView';
import { StrengthsWeaknessesView } from './components/StrengthsWeaknessesView';
import { VictoryCelebrationOverlay } from './components/VictoryCelebrationOverlay';
import {
  AdminLibraryViewMode,
  WindowsExplorerLibrary,
} from './components/WindowsExplorerLibrary';
import { YearOverview2026Modal } from './components/YearOverview2026Modal';
import { isAdminUser } from './lib/admin';
import {
  ChapterLanguage,
  ChapterRegenerateModel,
  ChapterRegenerateProgress,
  ChapterRegenerateSourceMode,
  ChapterRegenerateThinkingLevel,
  ChapterTranslateProgress,
} from './lib/chapterLanguage';
import { BannerColorKey } from './lib/cornerBanners';
import { formatUserError, isFirestoreAssertionError } from './lib/errorMessages';
import { auth, markFirestoreMemoryFallbackNeeded, recoverCorruptedFirestoreCache, signOutUser } from './lib/firebase';
import { CURRENCY_NAME, CURRENCY_SHORT, STARTER_TRAIL_COINS } from './lib/focusCoins';
import {
  getActiveChristmasStreakDays,
  getChristmasCalendarYear,
  hasSeenMerryChristmasGreeting,
  isChristmasDay25Dec,
  isChristmasSeasonActive,
  markMerryChristmasGreetingSeen,
  useChristmasSeasonActive,
} from './lib/christmas2026';
import {
  useAmbientMusicPreferences,
  useIsPageActive,
} from './lib/ambientMusicPrefs';
import {
  isNewYear2027Unlocked,
  useNewYearDecorationsActive,
  useNewYearSeasonActive,
} from './lib/newYear2027';
import { APP_VERSION_LABEL } from './lib/version';
import {
  deleteSnapshot,
  extractAnyTimestampMs,
  getMaxUpdatedAtMs,
  loadSnapshot,
  mergeDeltaDocsById,
  saveSnapshot,
  SNAPSHOT_KEYS,
} from './lib/localSnapshotStore';
import {
  getCurrentLeagueWeekKey,
  getLeagueById,
  hasJoinedLeagueWeek,
  LeagueRolloverOutcome,
} from './lib/leagues';
import {
  buildLibraryPath,
  isLibraryRoute,
  LIBRARY_REDIRECT_STORAGE_KEY,
  parseLibrarySegments,
  resolveLibraryDeepLink,
} from './lib/libraryLinks';
import {
  clearActiveMascotGear,
  syncActiveMascotGearFromProfile,
} from './lib/mascotCosmetics';
import { isCardDue, ReviewRating } from './lib/sm2';
import { getLocalDateKey, maxDateKey } from './lib/streak';
import {
  applyPendingOverlayToCustomQuizzes,
  applyPendingOverlayToFlashcards,
  applyPendingOverlayToProfile,
  applyPendingOverlayToProgressMap,
  registerSyncLifecycleFlush,
} from './lib/syncQueue';
import { initFirebaseUsageReporter } from './lib/quotaTracker';
import { resolveCourseAcademicContext } from './lib/folderRoles';
import {
  computeStrengthsReport,
  DiagnosticQuizResultEntry,
  getTopThreeSummary,
  resolveCoursesForStudentGrade,
} from './lib/strengthsEngine';
import { stopOllieSpeech } from './lib/tts';
import { useDeviceDisplayMode } from './lib/deviceMode';
import { isLowPerfModeActive } from './lib/performanceMode';
import { useTvMode } from './lib/tvMode';
import { useTvRemoteController } from './lib/tvRemoteNavigation';
import { useUiTheme } from './lib/uiTheme';
import {
  clearActiveUserCosmetics,
  syncActiveUserCosmeticsFromProfile,
  triggerVictoryCelebration,
} from './lib/userCosmetics';
import {
  clearWidgetStatsPreferences,
  syncMainStatsToWidgetPreferences,
} from './lib/widgetStatsSync';
import { useDoubleRationsStatus } from './lib/studyPerks';
import {
  deleteChapterModel,
  trainChapterModel,
} from './services/chapterModelService';
import {
  AcademicProfileUpdate,
  activateDoubleRations,
  adjustUserCoins,
  applyStreakFreezeIfMissed,
  backfillReleaseStatusForAdmin,
  completeGamifiedLesson,
  consumeCompassClue,
  createSharedFolder,
  deleteCourseAndFlashcards,
  deleteSharedFolder,
  deleteSummitAchievement,
  ensureAdminHiddenFromLeaderboard,
  ensureUserFlashcardsForCourses,
  ensureUserProfile,
  evaluateAndUnlockChristmasQuests,
  fetchAdminCourseMetaOnce,
  fetchChapterRequestsOnce,
  fetchContentReportsOnce,
  fetchLeaderboardOnce,
  fetchSharedCoursesOnce,
  fetchSharedFoldersOnce,
  fetchSharedQuizzesOnce,
  fetchSummitAchievementsOnce,
  fetchUserCourseProgressOnce,
  fetchUserCustomQuizzesOnce,
  fetchUserFlashcardsOnce,
  fetchUserProfileOnce,
  flushPendingSyncToFirestore,
  getSummitAchievementById,
  loadAdminCourseMetaSnapshot,
  loadCourseDiagnosticsSnapshot,
  loadProfileSnapshotLocally,
  migrateAdminLegacyCourses,
  moveCourseToFolder,
  moveOrNestFolder,
  recordChristmasActiveLearningSeconds,
  recordCourseQuizDiagnostic,
  recordDiagnosticQuizBatch,
  recordPracticeQuizScore,
  renameOrEditSharedFolder,
  reorderCourses,
  reorderFolders,
  reviewFlashcardSm2,
  RoleMismatchError,
  saveGeneratedCourse,
  saveProfileSnapshotLocally,
  saveRegeneratedSharedCourseContent,
  saveTranslatedSharedCourseContent,
  setCourseReleasedStatus,
  setFolderReleasedStatus,
  STORE_EVENT_NAME,
  StoreEventDetail,
  subscribeAdminContentReportsDelta,
  subscribeAdminRequestsDelta,
  subscribeReleasedCourses,
  subscribeReleasedCoursesDelta,
  subscribeReleasedFolders,
  subscribeReleasedFoldersDelta,
  subscribeSharedCoursesDelta,
  subscribeSharedFoldersDelta,
  syncCourseDiagnostics,
  syncUserFlashcardsWithCourseDrafts,
  syncUserLeagueProgression,
  updateAcademicProfile,
  updateChapterRequestStatus,
  updateDailyGoalXp,
  updateSharedCourseMetadata,
  upsertAdminCourseMeta,
} from './services/firestoreService';
import {
  AccountRole,
  AdminCourseGenerationMeta,
  AiContentTarget,
  ChapterRequest,
  ContentReport,
  CourseDiagnostic,
  CourseProgress,
  CustomChapterQuiz,
  DifficultyLevel,
  Flashcard,
  GeneratedStudyPayload,
  LeaderboardEntry,
  QuestionAnswerEvent,
  SharedChapterQuiz,
  StudyCourse,
  StudyFolder,
  StudyFolderRole,
  SummitAchievement,
  UserProfile,
} from './types/study';

type WorkspaceTab =
  | 'library'
  | 'notes'
  | 'quiz'
  | 'climb'
  | 'flashcards'
  | 'mountain-climb'
  | 'leaderboard'
  | 'shop'
  | 'settings'
  | 'strengths';

function isDeviceLoginAltPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '') === '/device-login-alt';
}

export function isQuizJoinPath(pathname: string, hash = ''): boolean {
  const p = (pathname || '').trim().toLowerCase().replace(/\/+$/, '');
  const h = (hash || '').trim().toLowerCase();
  return (
    p === '/quiz/join' ||
    p.startsWith('/quiz/join/') ||
    p === '/@/quiz/join' ||
    p.startsWith('/@/quiz/join/') ||
    p === '@/quiz/join' ||
    p.startsWith('@/quiz/join/') ||
    h === '#/quiz/join' ||
    h.startsWith('#/quiz/join/') ||
    h === '#quiz/join' ||
    h.startsWith('#quiz/join/')
  );
}

/**
 * Defers offline chapter-model indexing off the startup critical path.
 * Skips background training entirely in Lite Performance (low-RAM/low-GPU) mode
 * so devices render chapters immediately with minimal memory footprint.
 */
function scheduleDeferredChapterTraining(courses: StudyCourse[]): void {
  if (!courses || courses.length === 0) return;
  if (isLowPerfModeActive()) return;
  let index = 0;
  const runNext = () => {
    if (index >= courses.length || isLowPerfModeActive()) return;
    const course = courses[index++];
    try {
      trainChapterModel(course);
    } catch {
      // Non-fatal; offline model trains on demand if needed
    }
    if (index < courses.length) {
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
      if (typeof ric === 'function') {
        ric(runNext, { timeout: 1500 });
      } else {
        window.setTimeout(runNext, 250);
      }
    }
  };
  window.setTimeout(runNext, 1200);
}

export function extractQuizJoinCodeFromUrl(
  pathname: string,
  search: string,
  hash: string
): string {
  try {
    const searchParams = new URLSearchParams(search);
    const codeParam =
      searchParams.get('code') || searchParams.get('id') || searchParams.get('room');
    if (codeParam) return codeParam.trim().toUpperCase();

    const pathClean = pathname.replace(/^\/@\//, '/').replace(/^@\//, '/');
    const pathSegments = pathClean.split('/').filter(Boolean);
    const joinIdx = pathSegments.findIndex((s) => s.toLowerCase() === 'join');
    if (joinIdx >= 0 && pathSegments[joinIdx + 1]) {
      return pathSegments[joinIdx + 1].trim().toUpperCase();
    }

    if (hash) {
      const hashClean = hash.replace(/^#\/?/, '');
      const [hPath, hQuery] = hashClean.split('?');
      if (hQuery) {
        const hParams = new URLSearchParams(hQuery);
        const hCode = hParams.get('code') || hParams.get('id') || hParams.get('room');
        if (hCode) return hCode.trim().toUpperCase();
      }
      const hSegments = hPath.split('/').filter(Boolean);
      const hJoinIdx = hSegments.findIndex((s) => s.toLowerCase() === 'join');
      if (hJoinIdx >= 0 && hSegments[hJoinIdx + 1]) {
        return hSegments[hJoinIdx + 1].trim().toUpperCase();
      }
    }
  } catch {}
  return '';
}

function isCourseCompletedForDayTime(course: StudyCourse): boolean {
  const lessons = course.gamifiedCourse?.lessons || [];
  if (course.gamifiedCourse?.enabled && lessons.length > 0) {
    return lessons.every((l) => course.completedLessonIds?.includes(l.id));
  }
  return (course.practiceQuizBestScore || 0) >= 100;
}

interface WorkspaceAppProps {
  onBootStateChange?: (state: { ready: boolean; statusText: string }) => void;
  onLibraryVisibilityChange?: (visible: boolean) => void;
  onShopVisibilityChange?: (visible: boolean) => void;
  onShopChristmasProximityChange?: (isNear: boolean) => void;
}

function WorkspaceApp({
  onBootStateChange,
  onLibraryVisibilityChange,
  onShopVisibilityChange,
  onShopChristmasProximityChange,
}: WorkspaceAppProps) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [roleVerified, setRoleVerified] = useState(false);
  const [authRoleError, setAuthRoleError] = useState<string | null>(null);

  useEffect(() => {
    if (!onBootStateChange) return;
    if (!authReady) {
      onBootStateChange({
        ready: false,
        statusText: 'Connecting to your study account...',
      });
    } else if (authUser && !roleVerified) {
      onBootStateChange({
        ready: true,
        statusText: 'Loading your profile & library...',
      });
    } else {
      onBootStateChange({
        ready: true,
        statusText: 'Ready to climb!',
      });
    }
  }, [authReady, authUser, roleVerified, onBootStateChange]);
  const [pendingDeepLinkPath, setPendingDeepLinkPath] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    if (parseLibrarySegments(window.location.pathname)) {
      const fullPath = `${window.location.pathname}${window.location.search}`;
      try {
        window.sessionStorage.setItem(LIBRARY_REDIRECT_STORAGE_KEY, fullPath);
      } catch {}
      return fullPath;
    }
    try {
      const stored = window.sessionStorage.getItem(LIBRARY_REDIRECT_STORAGE_KEY);
      if (stored && parseLibrarySegments(stored.split('?')[0])) {
        return stored;
      }
    } catch {}
    return null;
  });

  const [isDeviceLoginAltRoute, setIsDeviceLoginAltRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isDeviceLoginAltPath(window.location.pathname);
  });
  const [loginLaunchMode, setLoginLaunchMode] = useState<DeviceLoginMode>('none');

  const [isQuizJoinRoute, setIsQuizJoinRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isQuizJoinPath(window.location.pathname, window.location.hash);
  });
  const [initialQuizJoinCode, setInitialQuizJoinCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return extractQuizJoinCodeFromUrl(
      window.location.pathname,
      window.location.search,
      window.location.hash
    );
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      setIsDeviceLoginAltRoute(isDeviceLoginAltPath(window.location.pathname));
      const joinRoute = isQuizJoinPath(window.location.pathname, window.location.hash);
      setIsQuizJoinRoute(joinRoute);
      if (joinRoute) {
        setInitialQuizJoinCode(
          extractQuizJoinCodeFromUrl(
            window.location.pathname,
            window.location.search,
            window.location.hash
          )
        );
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [publicView, setPublicView] = useState<'landing' | 'login'>(() => {
    if (typeof window === 'undefined') return 'landing';
    if (isLibraryRoute(window.location.pathname)) {
      return 'login';
    }
    try {
      const stored = window.sessionStorage.getItem(LIBRARY_REDIRECT_STORAGE_KEY);
      if (stored && isLibraryRoute(stored.split('?')[0])) {
        return 'login';
      }
    } catch {}
    return 'landing';
  });

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeCallCourse, setActiveCallCourse] = useState<StudyCourse | null>(null);
  const [sharedCourses, setSharedCourses] = useState<StudyCourse[]>([]);
  const [coursesLoading, setCoursesLoading] = useState<boolean>(false);
  const [coursesLoadError, setCoursesLoadError] = useState<string | null>(null);
  const [sharedFolders, setSharedFolders] = useState<StudyFolder[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, CourseProgress>>({});
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [flashcardsLoaded, setFlashcardsLoaded] = useState(false);
  const [customQuizzes, setCustomQuizzes] = useState<CustomChapterQuiz[]>([]);
  const [sharedQuizzes, setSharedQuizzes] = useState<SharedChapterQuiz[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [summitAchievements, setSummitAchievements] = useState<SummitAchievement[]>([]);
  const [seenAchievementIds, setSeenAchievementIds] = useState<string[]>([]);
  const [showManualSummitPopup, setShowManualSummitPopup] = useState(false);
  const [sharedSummitId, setSharedSummitId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('summit');
    return raw && /^[a-zA-Z0-9_\-]+$/.test(raw.trim()) ? raw.trim() : null;
  });
  const [linkedSummitAchievement, setLinkedSummitAchievement] =
    useState<SummitAchievement | null>(null);

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('library');
  const [libraryViewMode, setLibraryViewMode] = useState<'folders' | 'all'>('folders');
  const [openedSubjectKey, setOpenedSubjectKey] = useState<string | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadMinimized, setUploadMinimized] = useState(false);
  const [uploadPrefilledSubject, setUploadPrefilledSubject] = useState<string>('');
  const [uploadPrefilledFolderId, setUploadPrefilledFolderId] = useState<string | null>(null);
  const [uploadPrefilledFile, setUploadPrefilledFile] = useState<File | null>(null);
  const [fulfillingRequestId, setFulfillingRequestId] = useState<string | null>(null);
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [adminRequestsModalOpen, setAdminRequestsModalOpen] = useState(false);
  const [adminQuotaModalOpen, setAdminQuotaModalOpen] = useState(false);
  const [chapterRequests, setChapterRequests] = useState<ChapterRequest[]>([]);
  const [contentReports, setContentReports] = useState<ContentReport[]>([]);
  const [adminCourseMetaMap, setAdminCourseMetaMap] = useState<Record<string, AdminCourseGenerationMeta>>({});
  const [courseDiagnostics, setCourseDiagnostics] = useState<Record<string, CourseDiagnostic>>({});
  const [isSyncingDiagnostics, setIsSyncingDiagnostics] = useState(false);
  const [reportAiTarget, setReportAiTarget] = useState<AiContentTarget | null>(null);
  const [editAiTargetState, setEditAiTargetState] = useState<{
    target: AiContentTarget;
    reportId?: string;
  } | null>(null);
  const [editingCourse, setEditingCourse] = useState<StudyCourse | null>(null);
  const [folderModalState, setFolderModalState] = useState<FolderModalState | null>(null);
  const [confirmDeleteFolderKey, setConfirmDeleteFolderKey] = useState<string | null>(null);
  const [deletingFolderKey, setDeletingFolderKey] = useState<string | null>(null);

  const [resolvedLibraryFolderId, setResolvedLibraryFolderId] = useState<string | null>(null);
  const [resolvedLegacyFolderKey, setResolvedLegacyFolderKey] = useState<string | null>(null);
  const deepLinkRefreshedRef = useRef<string | null>(null);

  const [streakFrozenNotice, setStreakFrozenNotice] = useState<{
    freezesConsumed: number;
    amuletsConsumed: number;
    weekendProtectedDays: number;
    streakDays: number;
  } | null>(null);
  const streakFreezeCheckedRef = useRef<string | null>(null);
  const [profileServerReadyUid, setProfileServerReadyUid] = useState<string | null>(null);
  const [localDateKey, setLocalDateKey] = useState<string>(() => getLocalDateKey());
  const doubleRationsStatus = useDoubleRationsStatus(profile);

  const isAdmin = useMemo(() => isAdminUser(authUser), [authUser]);

  // Report whether the Library / Shop views are actively shown (used for looping tab ambient music)
  const isWorkspaceScreenActive =
    Boolean(authUser) &&
    roleVerified &&
    !isDeviceLoginAltRoute &&
    !isQuizJoinRoute &&
    !(profile?.role === 'teacher' && !isAdmin) &&
    !activeCallCourse;

  const isLibraryViewActive = isWorkspaceScreenActive && activeTab === 'library';
  const isShopViewActive = isWorkspaceScreenActive && activeTab === 'shop';

  useEffect(() => {
    onLibraryVisibilityChange?.(isLibraryViewActive);
  }, [isLibraryViewActive, onLibraryVisibilityChange]);

  useEffect(() => {
    onShopVisibilityChange?.(isShopViewActive);
  }, [isShopViewActive, onShopVisibilityChange]);

  // Re-evaluate daily date key right at local 00:00 midnight (and on tab focus/wake)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timerId: number | undefined;

    const syncDate = () => {
      const current = getLocalDateKey();
      setLocalDateKey((prev) => (prev === current ? prev : current));
    };

    const scheduleNextMidnight = () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        0,
        150
      );
      const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());
      const delayMs = Math.min(msUntilMidnight, 6 * 60 * 60 * 1000);
      timerId = window.setTimeout(() => {
        syncDate();
        scheduleNextMidnight();
      }, delayMs);
    };

    const handleWakeCheck = () => {
      if (document.visibilityState === 'visible') {
        syncDate();
        scheduleNextMidnight();
      }
    };

    syncDate();
    scheduleNextMidnight();
    window.addEventListener('focus', handleWakeCheck);
    document.addEventListener('visibilitychange', handleWakeCheck);
    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      window.removeEventListener('focus', handleWakeCheck);
      document.removeEventListener('visibilitychange', handleWakeCheck);
    };
  }, []);

  useEffect(() => {
    if (!authUser?.uid || !profile || profile.role === 'teacher') return;
    if (profileServerReadyUid !== authUser.uid) return;
    const sessionKey = `${authUser.uid}_${localDateKey}_${profile.lastStudyDate}_${profile.streakDays}_${profile.streakFreezeCount ?? 2}`;
    if (streakFreezeCheckedRef.current === sessionKey) return;
    streakFreezeCheckedRef.current = sessionKey;

    void applyStreakFreezeIfMissed(authUser.uid, profile, localDateKey)
      .then((res) => {
        if (!res) return;
        setProfile(res.updatedProfile);
        if (res.preserved && (res.freezesConsumed > 0 || res.weekendProtectedDays > 0)) {
          setStreakFrozenNotice({
            freezesConsumed: res.freezesConsumed,
            amuletsConsumed: res.amuletsConsumed,
            weekendProtectedDays: res.weekendProtectedDays,
            streakDays: res.updatedProfile.streakDays,
          });
        }
      })
      .catch(() => {});
  }, [authUser?.uid, profile, profileServerReadyUid, localDateKey]);

  useEffect(() => {
    if (!authUser) {
      clearActiveMascotGear();
      clearActiveUserCosmetics();
      return;
    }
    if (profile) {
      syncActiveMascotGearFromProfile(profile);
      syncActiveUserCosmeticsFromProfile(profile);
      void syncMainStatsToWidgetPreferences(profile, localDateKey);
    }
  }, [authUser, profile, localDateKey]);

  const visibleFolders = useMemo<StudyFolder[]>(() => {
    if (isAdmin) return sharedFolders;
    const byId = new Map<string, StudyFolder>();
    for (const f of sharedFolders) {
      if (f.id && f.isReleased === true) {
        byId.set(f.id, f);
      }
    }
    const releasedIds = new Set<string>();
    let changed = true;
    while (changed) {
      changed = false;
      for (const [id, f] of byId) {
        if (releasedIds.has(id)) continue;
        if (!f.parentId || releasedIds.has(f.parentId)) {
          releasedIds.add(id);
          changed = true;
        }
      }
    }
    return sharedFolders.filter((f) => f.id && releasedIds.has(f.id));
  }, [isAdmin, sharedFolders]);

  const visibleFolderIds = useMemo(
    () => new Set(visibleFolders.map((f) => f.id).filter(Boolean)),
    [visibleFolders]
  );

  const blockedSubjectNamesForNonAdmin = useMemo(() => {
    if (isAdmin) return new Set<string>();
    const blocked = new Set<string>();
    for (const f of sharedFolders) {
      if (!visibleFolderIds.has(f.id)) {
        const normalized = (f.name || '').trim().toLowerCase();
        if (normalized) blocked.add(normalized);
      }
    }
    return blocked;
  }, [isAdmin, sharedFolders, visibleFolderIds]);

  const visibleSharedCourses = useMemo<StudyCourse[]>(() => {
    if (isAdmin) return sharedCourses;
    const isTeacherRole = profile?.role === 'teacher';
    return sharedCourses.filter((course) => {
      if (course.isReleased !== true) return false;
      if (isTeacherRole && sharedFolders.length === 0) {
        return true;
      }
      if (course.folderId) {
        return visibleFolderIds.has(course.folderId);
      }
      const subjKey = (course.subject || 'General Studies').trim().toLowerCase();
      if (blockedSubjectNamesForNonAdmin.has(subjKey)) {
        return false;
      }
      return true;
    });
  }, [
    isAdmin,
    sharedCourses,
    profile?.role,
    sharedFolders.length,
    visibleFolderIds,
    blockedSubjectNamesForNonAdmin,
  ]);

  const clearPendingDeepLink = useCallback(() => {
    setPendingDeepLinkPath(null);
    try {
      window.sessionStorage.removeItem(LIBRARY_REDIRECT_STORAGE_KEY);
    } catch {}
  }, []);

  useEffect(() => {
    if (!authUser || !roleVerified || !pendingDeepLinkPath || typeof window === 'undefined') {
      return;
    }
    if (profile?.role === 'teacher') {
      clearPendingDeepLink();
      return;
    }

    const cleanPath = pendingDeepLinkPath.split('?')[0];
    const segments = parseLibrarySegments(cleanPath);
    if (!segments) {
      clearPendingDeepLink();
      return;
    }

    if (visibleFolders.length > 0 || visibleSharedCourses.length > 0) {
      const resolved = resolveLibraryDeepLink(segments, visibleFolders, visibleSharedCourses);
      if (resolved.folderId || resolved.legacyKey || resolved.courseId) {
        setResolvedLibraryFolderId(resolved.folderId);
        setResolvedLegacyFolderKey(resolved.legacyKey);
        if (resolved.courseId) {
          setSelectedCourseId(resolved.courseId);
        }
        setActiveTab('library');

        let targetUrl = pendingDeepLinkPath;
        if (resolved.folderId && !resolved.courseId) {
          const crumbs: { id: string | null; name: string }[] = [];
          const seen = new Set<string>();
          let curr = visibleFolders.find((f) => f.id === resolved.folderId) || null;
          while (curr && curr.id && !seen.has(curr.id)) {
            seen.add(curr.id);
            crumbs.unshift({ id: curr.id, name: curr.name });
            curr = curr.parentId
              ? visibleFolders.find((f) => f.id === curr!.parentId) || null
              : null;
          }
          if (crumbs.length > 0) {
            targetUrl = buildLibraryPath(crumbs, null);
          }
        } else if (resolved.legacyKey && !resolved.courseId) {
          const targetSubj = resolved.legacyKey.replace(/^legacy:/, '');
          const sample = visibleSharedCourses.find(
            (c) => (c.subject || 'General Studies').trim().toLowerCase() === targetSubj
          );
          targetUrl = buildLibraryPath(
            [{ id: null, name: sample?.subject || targetSubj }],
            resolved.legacyKey
          );
        }

        try {
          window.history.replaceState({}, '', targetUrl);
        } catch {}
        clearPendingDeepLink();
        return;
      }
    }

    if (
      !coursesLoading &&
      deepLinkRefreshedRef.current !== pendingDeepLinkPath &&
      navigator.onLine !== false
    ) {
      deepLinkRefreshedRef.current = pendingDeepLinkPath;
      const adminAcct = isAdminUser(authUserRef.current);
      void Promise.all([
        fetchSharedFoldersOnce(adminAcct),
        fetchSharedCoursesOnce(adminAcct),
      ])
        .then(([foldersRes, coursesRes]) => {
          if (!authUserRef.current) return;
          const nextFolders = foldersRes?.items || [];
          const nextCourses = coursesRes?.items || [];
          if (foldersRes?.items) {
            setSharedFolders(foldersRes.items);
          }
          if (coursesRes?.items) {
            setSharedCourses(coursesRes.items);
          }
          const filteredFolders = adminAcct
            ? nextFolders
            : nextFolders.filter((f) => f.isReleased === true);
          const filteredCourses = adminAcct
            ? nextCourses
            : nextCourses.filter((c) => c.isReleased === true);
          const retry = resolveLibraryDeepLink(segments, filteredFolders, filteredCourses);
          if (!retry.folderId && !retry.legacyKey && !retry.courseId) {
            clearPendingDeepLink();
          }
        })
        .catch(() => {
          clearPendingDeepLink();
        });
    }
  }, [
    authUser,
    roleVerified,
    coursesLoading,
    profile?.role,
    pendingDeepLinkPath,
    visibleFolders,
    visibleSharedCourses,
    clearPendingDeepLink,
  ]);

  const handleLibraryFolderChange = useCallback(
    (
      folderId: string | null,
      crumbs: { id: string | null; name: string }[],
      legacyKey?: string | null
    ) => {
      clearPendingDeepLink();
      setResolvedLibraryFolderId(folderId);
      setResolvedLegacyFolderKey(legacyKey ?? null);
      if (typeof window === 'undefined') return;
      try {
        window.history.replaceState({}, '', buildLibraryPath(crumbs, legacyKey));
      } catch {}
    },
    [clearPendingDeepLink]
  );

  const [generatedNotice, setGeneratedNotice] = useState<{
    courseId: string;
    title: string;
    hasClimb: boolean;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingCourseId, setDeletingCourseId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [academicModalOpen, setAcademicModalOpen] = useState(false);
  const [isMandatoryAcademicPrompt, setIsMandatoryAcademicPrompt] = useState(false);
  const [yearOverviewOpen, setYearOverviewOpen] = useState(false);
  const [newYearModalOpen, setNewYearModalOpen] = useState(false);
  const [merryChristmasOpen, setMerryChristmasOpen] = useState(false);
  const [adminExplorerMode, setAdminExplorerMode] = useState<AdminLibraryViewMode>(() => {
    try {
      return window.localStorage.getItem('summitpath_admin_lib_mode') === 'normal'
        ? 'normal'
        : 'explorer';
    } catch {
      return 'explorer';
    }
  });

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [fromCache, setFromCache] = useState(false);
  const [isReloadingLibrary, setIsReloadingLibrary] = useState(false);
  const [lastLibrarySyncAt, setLastLibrarySyncAt] = useState<number | null>(null);
  const [leaderboardHydrated, setLeaderboardHydrated] = useState(false);
  const [leagueRolloverNotice, setLeagueRolloverNotice] = useState<LeagueRolloverOutcome | null>(null);

  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const { resolvedUi } = useDeviceDisplayMode();
  const isChristmasActive = useChristmasSeasonActive();
  const isNewYearActive = useNewYearDecorationsActive();
  const isNewYearQuestActive = useNewYearSeasonActive();
  const isSeasonalPageActive =
    (isChristmasActive || isNewYearActive) && (activeTab === 'library' || activeTab === 'shop');

  const headerInnerRef = useRef<HTMLDivElement | null>(null);
  const [headerWidth, setHeaderWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.min(window.innerWidth, 1280) : 1280
  );

  const authUserRef = useRef<User | null>(null);
  authUserRef.current = authUser;
  const roleRef = useRef<AccountRole>('student');
  const provisionedCourseIdsRef = useRef<Set<string>>(new Set());
  const syncedFlashcardsSignatureRef = useRef<Map<string, string>>(new Map());
  const requestedLoginRoleRef = useRef<AccountRole | null>(null);
  const academicPromptCheckedRef = useRef(false);
  const newYearAutoPromptedForUidRef = useRef<string | null>(null);
  const christmasGreetingCheckedRef = useRef<string | null>(null);
  const leagueSyncedKeyRef = useRef<string | null>(null);
  const folderDeltaUnsubRef = useRef<(() => void) | null>(null);
  const courseDeltaUnsubRef = useRef<(() => void) | null>(null);
  const adminReqDeltaUnsubRef = useRef<(() => void) | null>(null);
  const adminReportsDeltaUnsubRef = useRef<(() => void) | null>(null);
  const foldersCursorMsRef = useRef<number>(0);
  const coursesCursorMsRef = useRef<number>(0);
  const adminReqCursorMsRef = useRef<number>(0);
  const adminReportsCursorMsRef = useRef<number>(0);

  useEffect(() => {
    const el = headerInnerRef.current;
    const measure = () => {
      const next = el ? el.clientWidth : Math.min(window.innerWidth, 1280);
      if (next > 0) setHeaderWidth(next);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined' && el) {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [authUser, isAdmin]);

  const handleChangeAdminExplorerMode = useCallback((mode: AdminLibraryViewMode) => {
    setAdminExplorerMode(mode);
    try {
      window.localStorage.setItem('summitpath_admin_lib_mode', mode);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const triggerFirestoreRecovery = (reason: unknown, preventDefaultFn?: () => void) => {
      if (!isFirestoreAssertionError(reason)) return;
      preventDefaultFn?.();
      try {
        if (!window.sessionStorage.getItem('summitpath_idb_recovered')) {
          window.sessionStorage.setItem('summitpath_idb_recovered', '1');
          void recoverCorruptedFirestoreCache().then(() => {
            window.location.reload();
          });
        }
      } catch {
        // ignore recovery storage errors
      }
    };
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      triggerFirestoreRecovery(event.reason, () => event.preventDefault());
    };
    const handleWindowError = (event: ErrorEvent) => {
      triggerFirestoreRecovery(event.error || event.message, () => event.preventDefault());
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    window.addEventListener('error', handleWindowError);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
      window.removeEventListener('error', handleWindowError);
    };
  }, []);

  useEffect(() => {
    if (!generatedNotice) return;
    const timer = window.setTimeout(() => {
      setGeneratedNotice(null);
    }, 15000);
    return () => window.clearTimeout(timer);
  }, [generatedNotice]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      const prevUid = authUserRef.current?.uid;
      const nextUid = user?.uid;

      // Only unverify role when signing in under a different account or logging out;
      // never drop verified status on background OAuth token refreshes for the same user!
      if (prevUid !== nextUid) {
        setRoleVerified(false);
      }
      setAuthUser(user);
      setAuthReady(true);
      academicPromptCheckedRef.current = false;
      if (!user) {
        setProfile(null);
        provisionedCourseIdsRef.current.clear();
        syncedFlashcardsSignatureRef.current.clear();
        setUploadModalOpen(false);
        setEditingCourse(null);
        setFolderModalState(null);
        setAcademicModalOpen(false);
        setIsMandatoryAcademicPrompt(false);
        setNewYearModalOpen(false);
        setMerryChristmasOpen(false);
        newYearAutoPromptedForUidRef.current = null;
        christmasGreetingCheckedRef.current = null;
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authUser || !roleVerified || !profile) return;
    if (isAdminUser(authUser) || profile.role !== 'student') return;
    if (academicPromptCheckedRef.current) return;
    academicPromptCheckedRef.current = true;
    if (!profile.studentBoard?.trim() || !profile.studentClass?.trim()) {
      setIsMandatoryAcademicPrompt(true);
      setAcademicModalOpen(true);
    }
  }, [authUser, roleVerified, profile]);

  useEffect(() => {
    if (!authUser || !roleVerified || !profile) return;
    if (profile.role !== 'student') return;
    if (isMandatoryAcademicPrompt || academicModalOpen) return;
    if (profile.newYear2027Claimed) return;

    const tryAutoLaunchCelebration = () => {
      if (newYearAutoPromptedForUidRef.current === authUser.uid) return;
      if (isNewYear2027Unlocked()) {
        newYearAutoPromptedForUidRef.current = authUser.uid;
        setNewYearModalOpen(true);
      }
    };

    tryAutoLaunchCelebration();
    const timerId = window.setInterval(tryAutoLaunchCelebration, 15_000);
    return () => window.clearInterval(timerId);
  }, [authUser, roleVerified, profile, isMandatoryAcademicPrompt, academicModalOpen]);

  // Show one-time Merry Christmas greeting with tree when opening app on Dec 25 (expires with seasonal update)
  useEffect(() => {
    if (!authUser || !roleVerified || !profile) return;
    if (profile.role === 'teacher') return;
    if (isMandatoryAcademicPrompt || academicModalOpen) return;

    const tryLaunchChristmasGreeting = () => {
      if (christmasGreetingCheckedRef.current === authUser.uid) return;
      if (!isChristmasSeasonActive() || !isChristmasDay25Dec()) return;
      const year = getChristmasCalendarYear();
      christmasGreetingCheckedRef.current = authUser.uid;
      if (!hasSeenMerryChristmasGreeting(year, authUser.uid)) {
        markMerryChristmasGreetingSeen(year, authUser.uid);
        setMerryChristmasOpen(true);
      }
    };

    tryLaunchChristmasGreeting();
    const timerId = window.setInterval(tryLaunchChristmasGreeting, 30_000);
    return () => window.clearInterval(timerId);
  }, [authUser, roleVerified, profile, isMandatoryAcademicPrompt, academicModalOpen]);

  const christmasQuestEvalKeyRef = useRef<string>('');
  useEffect(() => {
    if (!authUser || !roleVerified || !profile) return;
    if (profileServerReadyUid !== authUser.uid) return;
    if (profile.role === 'teacher') return;
    if (!isChristmasActive) {
      christmasQuestEvalKeyRef.current = '';
      return;
    }
    const activeStreak = getActiveChristmasStreakDays(profile);
    const evalKey = [
      authUser.uid,
      activeStreak,
      Array.isArray(profile.christmasCampsCompleted) ? profile.christmasCampsCompleted.length : 0,
      Array.isArray(profile.christmasChaptersCompleted)
        ? profile.christmasChaptersCompleted.length
        : 0,
      Math.floor((Number(profile.christmasLearningSeconds) || 0) / 60),
      Array.isArray(profile.unlockedCosmetics) ? profile.unlockedCosmetics.length : 0,
    ].join(':');
    if (christmasQuestEvalKeyRef.current === evalKey) return;
    christmasQuestEvalKeyRef.current = evalKey;
    void evaluateAndUnlockChristmasQuests(authUser.uid, profile).catch(() => {});
  }, [
    authUser,
    roleVerified,
    profile,
    profileServerReadyUid,
    isChristmasActive,
  ]);

  const attachDeltaListeners = useCallback(
    (
      userObj: User,
      role: AccountRole,
      cursors: { foldersMs: number; coursesMs: number; adminReqMs: number; adminReportsMs?: number },
      isActive: () => boolean
    ) => {
      const adminUser = isAdminUser(userObj);

      courseDeltaUnsubRef.current?.();
      if (adminUser) {
        const courseSince = cursors.coursesMs > 0 ? cursors.coursesMs : Date.now() - 120_000;
        coursesCursorMsRef.current = courseSince;
        courseDeltaUnsubRef.current = subscribeSharedCoursesDelta(courseSince, (deltas, cached) => {
          if (!isActive() || deltas.length === 0) return;
          setFromCache(cached);
          if (role !== 'teacher') {
            scheduleDeferredChapterTraining(deltas);
          }
          setSharedCourses((prev) => {
            const merged = mergeDeltaDocsById(prev, deltas).sort(
              (a, b) => extractAnyTimestampMs(b.createdAt) - extractAnyTimestampMs(a.createdAt)
            );
            const nextMax = Math.max(coursesCursorMsRef.current, getMaxUpdatedAtMs(merged));
            coursesCursorMsRef.current = nextMax;
            void saveSnapshot(SNAPSHOT_KEYS.adminSharedCourses, merged, nextMax);
            setSelectedCourseId((curr) =>
              curr && merged.some((c) => c.id === curr) ? curr : merged[0]?.id || null
            );
            return merged;
          });
          setCoursesLoadError(null);
          setLastLibrarySyncAt(Date.now());
        });
      } else if (cursors.coursesMs > 0) {
        const courseSince = cursors.coursesMs;
        coursesCursorMsRef.current = courseSince;
        courseDeltaUnsubRef.current = subscribeReleasedCoursesDelta(
          courseSince,
          (deltas, cached) => {
            if (!isActive() || deltas.length === 0) return;
            setFromCache(cached);
            if (role !== 'teacher') {
              scheduleDeferredChapterTraining(deltas);
            }
            setSharedCourses((prev) => {
              const merged = mergeDeltaDocsById(prev, deltas).sort(
                (a, b) => extractAnyTimestampMs(b.createdAt) - extractAnyTimestampMs(a.createdAt)
              );
              const nextMax = Math.max(coursesCursorMsRef.current, getMaxUpdatedAtMs(merged));
              coursesCursorMsRef.current = nextMax;
              void saveSnapshot(SNAPSHOT_KEYS.sharedCourses, merged, nextMax);
              setSelectedCourseId((curr) =>
                curr && merged.some((c) => c.id === curr) ? curr : merged[0]?.id || null
              );
              return merged;
            });
            setCoursesLoading(false);
            setCoursesLoadError(null);
            setLastLibrarySyncAt(Date.now());
          },
          () => {
            courseDeltaUnsubRef.current?.();
            courseDeltaUnsubRef.current = null;
          }
        );
      } else {
        courseDeltaUnsubRef.current = subscribeReleasedCourses((items, cached) => {
          if (!isActive()) return;
          setFromCache(cached);
          if (cached && items.length === 0) return;
          if (role !== 'teacher') {
            scheduleDeferredChapterTraining(items);
          }
          const nextMax = getMaxUpdatedAtMs(items);
          coursesCursorMsRef.current = nextMax;
          void saveSnapshot(SNAPSHOT_KEYS.sharedCourses, items, nextMax);
          setSharedCourses(items);
          setCoursesLoading(false);
          setCoursesLoadError(null);
          setSelectedCourseId((curr) =>
            curr && items.some((c) => c.id === curr) ? curr : items[0]?.id || null
          );
          setLastLibrarySyncAt(Date.now());
        });
      }

      if (role === 'teacher') {
        return;
      }

      folderDeltaUnsubRef.current?.();
      if (adminUser) {
        const folderSince = cursors.foldersMs > 0 ? cursors.foldersMs : Date.now() - 120_000;
        foldersCursorMsRef.current = folderSince;
        folderDeltaUnsubRef.current = subscribeSharedFoldersDelta(folderSince, (deltas, cached) => {
          if (!isActive() || deltas.length === 0) return;
          setFromCache(cached);
          setSharedFolders((prev) => {
            const merged = mergeDeltaDocsById(prev, deltas).sort((a, b) =>
              a.name.localeCompare(b.name)
            );
            const nextMax = Math.max(foldersCursorMsRef.current, getMaxUpdatedAtMs(merged));
            foldersCursorMsRef.current = nextMax;
            void saveSnapshot(SNAPSHOT_KEYS.adminSharedFolders, merged, nextMax);
            return merged;
          });
          setLastLibrarySyncAt(Date.now());
        });
      } else if (cursors.foldersMs > 0) {
        const folderSince = cursors.foldersMs;
        foldersCursorMsRef.current = folderSince;
        folderDeltaUnsubRef.current = subscribeReleasedFoldersDelta(
          folderSince,
          (deltas, cached) => {
            if (!isActive() || deltas.length === 0) return;
            setFromCache(cached);
            setSharedFolders((prev) => {
              const merged = mergeDeltaDocsById(prev, deltas).sort((a, b) =>
                a.name.localeCompare(b.name)
              );
              const nextMax = Math.max(foldersCursorMsRef.current, getMaxUpdatedAtMs(merged));
              foldersCursorMsRef.current = nextMax;
              void saveSnapshot(SNAPSHOT_KEYS.sharedFolders, merged, nextMax);
              return merged;
            });
            setLastLibrarySyncAt(Date.now());
          },
          () => {
            folderDeltaUnsubRef.current?.();
            folderDeltaUnsubRef.current = null;
          }
        );
      } else {
        folderDeltaUnsubRef.current = subscribeReleasedFolders((items, cached) => {
          if (!isActive()) return;
          setFromCache(cached);
          if (cached && items.length === 0) return;
          const nextMax = getMaxUpdatedAtMs(items);
          foldersCursorMsRef.current = nextMax;
          void saveSnapshot(SNAPSHOT_KEYS.sharedFolders, items, nextMax);
          setSharedFolders(items);
          setLastLibrarySyncAt(Date.now());
        });
      }

      if (adminUser) {
        adminReqDeltaUnsubRef.current?.();
        const reqSince = cursors.adminReqMs > 0 ? cursors.adminReqMs : Date.now() - 120_000;
        adminReqCursorMsRef.current = reqSince;
        adminReqDeltaUnsubRef.current = subscribeAdminRequestsDelta(reqSince, (deltas) => {
          if (!isActive() || deltas.length === 0) return;
          setChapterRequests((prev) => {
            const merged = mergeDeltaDocsById(prev, deltas).sort(
              (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
            );
            const nextMax = Math.max(adminReqCursorMsRef.current, getMaxUpdatedAtMs(merged));
            adminReqCursorMsRef.current = nextMax;
            void saveSnapshot(SNAPSHOT_KEYS.adminRequests, merged, nextMax);
            return merged;
          });
        });

        adminReportsDeltaUnsubRef.current?.();
        const repSince =
          cursors.adminReportsMs && cursors.adminReportsMs > 0
            ? cursors.adminReportsMs
            : Date.now() - 120_000;
        adminReportsCursorMsRef.current = repSince;
        adminReportsDeltaUnsubRef.current = subscribeAdminContentReportsDelta(repSince, (deltas) => {
          if (!isActive() || deltas.length === 0) return;
          setContentReports((prev) => {
            const merged = mergeDeltaDocsById(prev, deltas).sort(
              (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
            );
            const nextMax = Math.max(adminReportsCursorMsRef.current, getMaxUpdatedAtMs(merged));
            adminReportsCursorMsRef.current = nextMax;
            void saveSnapshot(SNAPSHOT_KEYS.adminContentReports, merged, nextMax);
            return merged;
          });
        });
      }
    },
    []
  );

  const handleRetryLoadChapters = useCallback(async () => {
    const currentAuthUser = authUserRef.current;
    if (!currentAuthUser) return;
    const adminAccount = isAdminUser(currentAuthUser);
    setCoursesLoading(true);
    setCoursesLoadError(null);
    try {
      const [coursesRes, foldersRes] = await Promise.all([
        fetchSharedCoursesOnce(adminAccount),
        fetchSharedFoldersOnce(adminAccount).catch(() => null),
      ]);
      setSharedCourses(coursesRes.items);
      coursesCursorMsRef.current = coursesRes.maxUpdatedAtMs || Date.now() - 120_000;
      setSelectedCourseId((curr) =>
        curr && coursesRes.items.some((c) => c.id === curr) ? curr : coursesRes.items[0]?.id || null
      );
      if (roleRef.current !== 'teacher') {
        scheduleDeferredChapterTraining(coursesRes.items);
      }
      if (foldersRes) {
        setSharedFolders(foldersRes.items);
        foldersCursorMsRef.current = foldersRes.maxUpdatedAtMs || Date.now() - 120_000;
      }
      setLastLibrarySyncAt(Date.now());
      attachDeltaListeners(
        currentAuthUser,
        roleRef.current,
        {
          foldersMs: foldersCursorMsRef.current,
          coursesMs: coursesCursorMsRef.current,
          adminReqMs: adminReqCursorMsRef.current,
          adminReportsMs: adminReportsCursorMsRef.current,
        },
        () => Boolean(authUserRef.current?.uid === currentAuthUser.uid)
      );
    } catch (err) {
      setCoursesLoadError(
        formatUserError(
          err,
          'Could not load study chapters on this device right now. Check your connection and try again.'
        )
      );
    } finally {
      setCoursesLoading(false);
    }
  }, [attachDeltaListeners]);

  useEffect(() => {
    const uid = authUser?.uid;
    const currentAuthUser = authUserRef.current;

    if (!uid || !currentAuthUser) {
      folderDeltaUnsubRef.current?.();
      folderDeltaUnsubRef.current = null;
      courseDeltaUnsubRef.current?.();
      courseDeltaUnsubRef.current = null;
      adminReqDeltaUnsubRef.current?.();
      adminReqDeltaUnsubRef.current = null;
      adminReportsDeltaUnsubRef.current?.();
      adminReportsDeltaUnsubRef.current = null;
      setRoleVerified(false);
      setProfileServerReadyUid(null);
      setProfile(null);
      setSharedCourses([]);
      setCoursesLoading(false);
      setCoursesLoadError(null);
      setSharedFolders([]);
      setProgressMap({});
      setFlashcards([]);
      setFlashcardsLoaded(false);
      setCustomQuizzes([]);
      setSharedQuizzes([]);
      setLeaderboard([]);
      setSummitAchievements([]);
      setChapterRequests([]);
      setContentReports([]);
      setAdminCourseMetaMap({});
      setReportAiTarget(null);
      setEditAiTargetState(null);
      setSeenAchievementIds([]);
      setShowManualSummitPopup(false);
      setSelectedCourseId(null);
      setLastLibrarySyncAt(null);
      setLeaderboardHydrated(false);
      setLeagueRolloverNotice(null);
      setResolvedLibraryFolderId(null);
      setResolvedLegacyFolderKey(null);
      deepLinkRefreshedRef.current = null;
      leagueSyncedKeyRef.current = null;
      return;
    }

    setProfileServerReadyUid(null);
    setCoursesLoading(true);
    setCoursesLoadError(null);

    try {
      const rawSeen = window.localStorage.getItem(`summitpath_seen_summits_${uid}`);
      if (rawSeen) {
        const parsed = JSON.parse(rawSeen);
        if (Array.isArray(parsed)) {
          setSeenAchievementIds(parsed.filter((x): x is string => typeof x === 'string'));
        }
      }
    } catch {
      // ignore storage errors
    }

    let active = true;
    const isAdminAccount = isAdminUser(currentAuthUser);

    // Register 4-second debounced flush + pause/close/online flush
    const unsubLifecycleFlush = registerSyncLifecycleFlush(uid, () =>
      flushPendingSyncToFirestore(uid)
    );
    const unsubQuotaReporter = initFirebaseUsageReporter(() =>
      currentAuthUser.getIdToken().catch(() => null)
    );

    // Subscribe to optimistic local store updates (instant UI without Firestore listeners)
    const handleStoreEvent = (e: Event) => {
      if (!active) return;
      const detail = (e as CustomEvent<StoreEventDetail>).detail;
      if (!detail) return;

      switch (detail.type) {
        case 'profile':
          if (detail.uid === uid) {
            setProfile((prev) => {
              if (!prev || prev.uid !== detail.profile.uid) return detail.profile;
              const mergedHistory = Array.from(
                new Set([
                  ...(Array.isArray(prev.studyHistoryDates) ? prev.studyHistoryDates : []),
                  ...(Array.isArray(detail.profile.studyHistoryDates)
                    ? detail.profile.studyHistoryDates
                    : []),
                ])
              )
                .sort()
                .slice(-90);
              const resolvedLastStudyDate = maxDateKey(
                prev.lastStudyDate,
                detail.profile.lastStudyDate,
                ...mergedHistory
              );
              const resolvedFrozenDate =
                maxDateKey(prev.streakFrozenDate, detail.profile.streakFrozenDate) || undefined;
              return {
                ...detail.profile,
                lastStudyDate: resolvedLastStudyDate || detail.profile.lastStudyDate,
                ...(resolvedFrozenDate ? { streakFrozenDate: resolvedFrozenDate } : {}),
                studyHistoryDates: mergedHistory,
                totalXp: Math.max(detail.profile.totalXp || 0, prev.totalXp || 0),
                level: Math.max(detail.profile.level || 1, prev.level || 1),
                longestStreak: Math.max(
                  detail.profile.longestStreak || 0,
                  prev.longestStreak || 0
                ),
                lessonsCompletedCount: Math.max(
                  detail.profile.lessonsCompletedCount || 0,
                  prev.lessonsCompletedCount || 0
                ),
                cardsReviewedCount: Math.max(
                  detail.profile.cardsReviewedCount || 0,
                  prev.cardsReviewedCount || 0
                ),
              };
            });
            if (!isAdminAccount && detail.profile.role !== 'teacher') {
              const currentWeek = getCurrentLeagueWeekKey();
              const joinedCurrentWeek = hasJoinedLeagueWeek(detail.profile, currentWeek);
              setLeaderboard((prev) => {
                if (!joinedCurrentWeek) {
                  return prev.some((entry) => entry.uid === uid)
                    ? prev.filter((entry) => entry.uid !== uid)
                    : prev;
                }
                const idx = prev.findIndex((entry) => entry.uid === uid);
                if (idx >= 0) {
                  return prev.map((entry) =>
                    entry.uid === uid
                      ? {
                          ...entry,
                          displayName: detail.profile.displayName || entry.displayName,
                          avatar: detail.profile.avatar ?? entry.avatar,
                          avatarFrame:
                            detail.profile.avatarFrame !== undefined
                              ? detail.profile.avatarFrame
                              : entry.avatarFrame,
                          climberTitle:
                            detail.profile.climberTitle !== undefined
                              ? detail.profile.climberTitle
                              : entry.climberTitle,
                          nameplateEffect:
                            detail.profile.nameplateEffect !== undefined
                              ? detail.profile.nameplateEffect
                              : entry.nameplateEffect,
                          totalXp: Math.max(detail.profile.totalXp || 0, entry.totalXp || 0),
                          level: Math.max(detail.profile.level || 1, entry.level || 1),
                          streakDays: detail.profile.streakDays ?? entry.streakDays,
                          lessonsCompletedCount: Math.max(
                            detail.profile.lessonsCompletedCount || 0,
                            entry.lessonsCompletedCount || 0
                          ),
                          leagueId: detail.profile.leagueId ?? entry.leagueId,
                          leagueWeekKey: detail.profile.leagueWeekKey ?? entry.leagueWeekKey,
                          leagueXp: detail.profile.leagueXp ?? entry.leagueXp,
                          finalsWins: detail.profile.finalsWins ?? entry.finalsWins,
                          isPublic: true,
                        }
                      : entry
                  );
                }
                return [
                  ...prev,
                  {
                    uid,
                    displayName: detail.profile.displayName || 'Student',
                    avatar: detail.profile.avatar,
                    avatarFrame: detail.profile.avatarFrame,
                    climberTitle: detail.profile.climberTitle,
                    nameplateEffect: detail.profile.nameplateEffect,
                    totalXp: detail.profile.totalXp || 0,
                    level: detail.profile.level || 1,
                    streakDays: detail.profile.streakDays || 0,
                    lessonsCompletedCount: detail.profile.lessonsCompletedCount || 0,
                    leagueId: detail.profile.leagueId,
                    leagueWeekKey: detail.profile.leagueWeekKey,
                    leagueXp: detail.profile.leagueXp,
                    finalsWins: detail.profile.finalsWins,
                    isPublic: true,
                  },
                ];
              });
            }
          }
          break;
        case 'progress':
          if (detail.uid === uid) {
            setProgressMap((prev) => ({
              ...prev,
              [detail.courseId]: detail.progress,
            }));
          }
          break;
        case 'flashcard':
          if (detail.uid === uid) {
            setFlashcards((prev) =>
              prev
                .map((c) => (c.id === detail.card.id ? detail.card : c))
                .sort((a, b) => a.nextReviewAt - b.nextReviewAt)
            );
          }
          break;
        case 'customQuizzes':
          if (detail.uid === uid) {
            setCustomQuizzes(detail.items);
          }
          break;
        case 'sharedQuizzes':
          setSharedQuizzes(detail.items);
          break;
        case 'summitAchievements':
          setSummitAchievements(detail.items);
          break;
        case 'chapterRequests':
          if (!detail.uid || detail.uid === uid) {
            setChapterRequests(detail.items);
          }
          break;
        case 'contentReports':
          if (!detail.uid || detail.uid === uid || isAdminAccount) {
            setContentReports(detail.items);
          }
          break;
        case 'courseDeleted':
          setSharedCourses((prev) => prev.filter((c) => c.id !== detail.courseId));
          setFlashcards((prev) => prev.filter((f) => f.courseId !== detail.courseId));
          setProgressMap((prev) => {
            if (!prev[detail.courseId]) return prev;
            const next = { ...prev };
            delete next[detail.courseId];
            return next;
          });
          setAdminCourseMetaMap((prev) => {
            if (!prev[detail.courseId]) return prev;
            const next = { ...prev };
            delete next[detail.courseId];
            return next;
          });
          break;
        case 'folderDeleted':
          if (detail.folderId) {
            setSharedFolders((prev) => prev.filter((f) => f.id !== detail.folderId));
          }
          break;
        case 'folderSaved':
          setSharedFolders((prev) =>
            mergeDeltaDocsById(prev, [detail.folder]).sort((a, b) =>
              a.name.localeCompare(b.name)
            )
          );
          setLastLibrarySyncAt(Date.now());
          break;
        case 'courseSaved':
          setSharedCourses((prev) =>
            mergeDeltaDocsById(prev, [detail.course]).sort(
              (a, b) => extractAnyTimestampMs(b.createdAt) - extractAnyTimestampMs(a.createdAt)
            )
          );
          setLastLibrarySyncAt(Date.now());
          break;
      }
    };
    window.addEventListener(STORE_EVENT_NAME, handleStoreEvent);

    const requestedRole = requestedLoginRoleRef.current;
    requestedLoginRoleRef.current = null;

    const hydrateAndSyncWorkspace = async () => {
      // 1. Primary source of truth: Hydrate immediately from IndexedDB snapshots + pending writes
      const [
        profileSnap,
        coursesSnap,
        foldersSnap,
        progressSnap,
        cardsSnap,
        customQuizzesSnap,
        sharedQuizzesSnap,
        leaderSnap,
        summitSnap,
        requestsSnap,
        reportsSnap,
      ] = await Promise.all([
        loadSnapshot<UserProfile>(SNAPSHOT_KEYS.userProfile(uid)),
        loadSnapshot<StudyCourse[]>(
          isAdminAccount ? SNAPSHOT_KEYS.adminSharedCourses : SNAPSHOT_KEYS.sharedCourses
        ),
        loadSnapshot<StudyFolder[]>(
          isAdminAccount ? SNAPSHOT_KEYS.adminSharedFolders : SNAPSHOT_KEYS.sharedFolders
        ),
        loadSnapshot<Record<string, CourseProgress>>(SNAPSHOT_KEYS.userProgress(uid)),
        loadSnapshot<Flashcard[]>(SNAPSHOT_KEYS.userFlashcards(uid)),
        loadSnapshot<CustomChapterQuiz[]>(SNAPSHOT_KEYS.userCustomQuizzes(uid)),
        loadSnapshot<SharedChapterQuiz[]>(SNAPSHOT_KEYS.sharedQuizzes),
        loadSnapshot<LeaderboardEntry[]>(SNAPSHOT_KEYS.leaderboard),
        loadSnapshot<SummitAchievement[]>(SNAPSHOT_KEYS.summitAchievements),
        loadSnapshot<ChapterRequest[]>(
          isAdminAccount ? SNAPSHOT_KEYS.adminRequests : SNAPSHOT_KEYS.userRequests(uid)
        ),
        loadSnapshot<ContentReport[]>(
          isAdminAccount
            ? SNAPSHOT_KEYS.adminContentReports
            : SNAPSHOT_KEYS.userContentReports(uid)
        ),
      ]);

      if (!active) return;

      const hydratedProfile = applyPendingOverlayToProfile(uid, profileSnap?.data || null);
      if (hydratedProfile && !requestedRole) {
        roleRef.current = hydratedProfile.role === 'teacher' ? 'teacher' : 'student';
        setAuthRoleError(null);
        setProfile(hydratedProfile);
        setRoleVerified(true);
      }

      const initialHydratedCourses = coursesSnap?.data
        ? isAdminAccount
          ? coursesSnap.data
          : coursesSnap.data.filter((c) => c.isReleased === true)
        : [];
      const initialHydratedFolders = foldersSnap?.data
        ? isAdminAccount
          ? foldersSnap.data
          : foldersSnap.data.filter((f) => f.isReleased === true)
        : [];

      if (initialHydratedCourses.length > 0) {
        setSharedCourses(initialHydratedCourses);
        setCoursesLoading(false);
        setCoursesLoadError(null);
        setSelectedCourseId((curr) =>
          curr && initialHydratedCourses.some((c) => c.id === curr)
            ? curr
            : initialHydratedCourses[0]?.id || null
        );
        if (hydratedProfile?.role !== 'teacher') {
          scheduleDeferredChapterTraining(initialHydratedCourses);
        }
        setLastLibrarySyncAt(coursesSnap?.syncedAtMs || null);
      }
      if (foldersSnap?.data) {
        setSharedFolders(initialHydratedFolders);
      }
      if (progressSnap?.data) {
        setProgressMap(applyPendingOverlayToProgressMap(uid, progressSnap.data));
      }
      if (cardsSnap?.data) {
        setFlashcards(applyPendingOverlayToFlashcards(uid, cardsSnap.data));
        setFlashcardsLoaded(true);
      }
      if (customQuizzesSnap?.data) {
        setCustomQuizzes(applyPendingOverlayToCustomQuizzes(uid, customQuizzesSnap.data));
      }
      if (sharedQuizzesSnap?.data) {
        setSharedQuizzes(sharedQuizzesSnap.data);
      }
      if (leaderSnap?.data) {
        const currentWeek = getCurrentLeagueWeekKey();
        setLeaderboard(
          leaderSnap.data.filter(
            (entry) =>
              (!isAdminAccount || entry.uid !== uid) &&
              hasJoinedLeagueWeek(entry, currentWeek)
          )
        );
      }
      if (summitSnap?.data) {
        setSummitAchievements(summitSnap.data);
      }
      if (requestsSnap?.data) {
        setChapterRequests(requestsSnap.data);
      }
      if (reportsSnap?.data) {
        setContentReports(reportsSnap.data);
      }

      let verifiedRole: AccountRole = hydratedProfile?.role === 'teacher' ? 'teacher' : 'student';
      const now = Date.now();

      if (requestedRole || !profileSnap?.data) {
        try {
          const initialProfile = await ensureUserProfile(currentAuthUser, requestedRole);
          if (!active) return;
          const overlaid = applyPendingOverlayToProfile(uid, initialProfile) || initialProfile;
          await saveSnapshot(SNAPSHOT_KEYS.userProfile(uid), overlaid);
          saveProfileSnapshotLocally(uid, overlaid);
          verifiedRole = overlaid.role === 'teacher' ? 'teacher' : 'student';
          roleRef.current = verifiedRole;
          setAuthRoleError(null);
          setProfile(overlaid);
          setRoleVerified(true);
          setProfileServerReadyUid(uid);
        } catch (err: any) {
          if (!active) return;
          if (err instanceof RoleMismatchError || err?.name === 'RoleMismatchError') {
            setAuthRoleError(err.message);
            console.warn('Role mismatch handled gracefully:', err.message);
          }
          if (isFirestoreAssertionError(err)) {
            markFirestoreMemoryFallbackNeeded();
          }
          const fallbackRole: AccountRole = requestedRole === 'teacher' ? 'teacher' : 'student';
          const localBackup = loadProfileSnapshotLocally(uid);
          const fallbackProfile = applyPendingOverlayToProfile(uid, {
            uid,
            role: fallbackRole,
            displayName:
              localBackup?.displayName ||
              currentAuthUser.displayName ||
              (fallbackRole === 'teacher' ? 'Teacher' : 'Student'),
            email: currentAuthUser.email || undefined,
            photoURL: currentAuthUser.photoURL || undefined,
            totalXp: localBackup?.totalXp || 0,
            level: localBackup?.level || 1,
            streakDays: localBackup?.streakDays || 0,
            longestStreak: localBackup?.longestStreak || 0,
            lastStudyDate: localBackup?.lastStudyDate || '',
            dailyXp: 0,
            dailyGoalXp: 100,
            studyHistoryDates: localBackup?.studyHistoryDates || [],
            lessonsCompletedCount: localBackup?.lessonsCompletedCount || 0,
            cardsReviewedCount: localBackup?.cardsReviewedCount || 0,
            coins: localBackup ? localBackup.coins : STARTER_TRAIL_COINS,
            streakFreezeCount: localBackup?.streakFreezeCount ?? 2,
            streakFrozenDate: localBackup?.streakFrozenDate,
          })!;
          verifiedRole = fallbackRole;
          roleRef.current = fallbackRole;
          setAuthRoleError(null);
          setProfile(fallbackProfile);
          setRoleVerified(true);
          setProfileServerReadyUid(uid);
          setFromCache(true);
          setActionError(
            formatUserError(err, 'Some error occurred while syncing your account. Please try again.')
          );
        }
      } else {
        if (navigator.onLine !== false) {
          void flushPendingSyncToFirestore(uid)
            .catch(() => {})
            .then(() => fetchUserProfileOnce(uid))
            .then((fresh) => {
              if (!active || !fresh) return;
              const overlaid = applyPendingOverlayToProfile(uid, fresh) || fresh;
              setProfile(overlaid);
            })
            .catch(() => {})
            .finally(() => {
              if (active) setProfileServerReadyUid(uid);
            });
        } else {
          setProfileServerReadyUid(uid);
        }
      }

      if (!active) return;

      // 3. Initial fetch ONLY when IndexedDB snapshot is missing or past TTL; otherwise delta listeners only!
      const PROGRESS_TTL_MS = 12 * 60 * 60 * 1000;
      const SHARED_QUIZZES_TTL_MS = 60 * 60 * 1000;
      const SOCIAL_TTL_MS = 45 * 60 * 1000;

      let coursesCursorMs = coursesSnap?.maxUpdatedAtMs || coursesSnap?.syncedAtMs || 0;
      let foldersCursorMs = foldersSnap?.maxUpdatedAtMs || foldersSnap?.syncedAtMs || 0;
      let adminReqCursorMs = requestsSnap?.maxUpdatedAtMs || requestsSnap?.syncedAtMs || 0;
      let adminReportsCursorMs = reportsSnap?.maxUpdatedAtMs || reportsSnap?.syncedAtMs || 0;

      const backgroundTasks: Promise<unknown>[] = [];
      let latestAdminFolders: StudyFolder[] = initialHydratedFolders;
      let latestAdminCourses: StudyCourse[] = initialHydratedCourses;

      // Always re-fetch if we ended up with zero hydrated chapters so an old empty snapshot can never strand a device.
      const needsInitialCoursesFetch =
        !coursesSnap ||
        coursesSnap.syncedAtMs === 0 ||
        initialHydratedCourses.length === 0;

      if (needsInitialCoursesFetch) {
        if (initialHydratedCourses.length === 0) {
          setCoursesLoading(true);
        }
        let fetchedCoursesOk = false;
        let lastCoursesErr: unknown = null;
        const retryDelaysMs = navigator.onLine === false ? [0] : [0, 900, 2200];

        // Prioritize chapters before secondary background fetches on slow/low-RAM devices.
        for (let attempt = 0; attempt < retryDelaysMs.length && active; attempt += 1) {
          if (retryDelaysMs[attempt] > 0) {
            await new Promise((resolve) => window.setTimeout(resolve, retryDelaysMs[attempt]));
            if (!active) return;
          }
          try {
            const res = await fetchSharedCoursesOnce(isAdminAccount);
            if (!active) return;
            latestAdminCourses = res.items;
            coursesCursorMs = res.maxUpdatedAtMs || Date.now() - 120_000;
            setSharedCourses(res.items);
            setCoursesLoadError(null);
            if (verifiedRole !== 'teacher') {
              scheduleDeferredChapterTraining(res.items);
            }
            setSelectedCourseId((curr) =>
              curr && res.items.some((c) => c.id === curr) ? curr : res.items[0]?.id || null
            );
            setLastLibrarySyncAt(Date.now());
            fetchedCoursesOk = true;
            break;
          } catch (err) {
            lastCoursesErr = err;
          }
        }

        if (!active) return;
        setCoursesLoading(false);
        if (!fetchedCoursesOk && initialHydratedCourses.length === 0) {
          setCoursesLoadError(
            formatUserError(
              lastCoursesErr,
              'Could not load study chapters on this device right now. Check your connection and tap Retry.'
            )
          );
        }
      } else {
        setCoursesLoading(false);
      }

      if (!sharedQuizzesSnap || now - sharedQuizzesSnap.syncedAtMs > SHARED_QUIZZES_TTL_MS) {
        backgroundTasks.push(
          fetchSharedQuizzesOnce()
            .then((items) => {
              if (active) setSharedQuizzes(items);
            })
            .catch(() => {})
        );
      }

      if (verifiedRole !== 'teacher') {
        if (isAdminAccount) {
          backgroundTasks.push(migrateAdminLegacyCourses(currentAuthUser).catch(() => {}));
          backgroundTasks.push(
            ensureAdminHiddenFromLeaderboard(currentAuthUser)
              .then(() => {
                if (active) {
                  setLeaderboard((prev) => prev.filter((entry) => entry.uid !== uid));
                }
              })
              .catch(() => {})
          );
        }

        const needsInitialFoldersFetch =
          !foldersSnap || foldersSnap.syncedAtMs === 0;

        if (needsInitialFoldersFetch) {
          backgroundTasks.push(
            fetchSharedFoldersOnce(isAdminAccount)
              .then((res) => {
                if (!active) return;
                latestAdminFolders = res.items;
                foldersCursorMs = res.maxUpdatedAtMs || Date.now() - 120_000;
                setSharedFolders(res.items);
                setLastLibrarySyncAt(Date.now());
              })
              .catch(() => {})
          );
        }

        if (!progressSnap || now - progressSnap.syncedAtMs > PROGRESS_TTL_MS) {
          backgroundTasks.push(
            fetchUserCourseProgressOnce(uid)
              .then((map) => {
                if (active) setProgressMap(applyPendingOverlayToProgressMap(uid, map));
              })
              .catch(() => {})
          );
        }

        if (!cardsSnap || now - cardsSnap.syncedAtMs > PROGRESS_TTL_MS) {
          backgroundTasks.push(
            fetchUserFlashcardsOnce(uid)
              .then((cards) => {
                if (!active) return;
                setFlashcards(applyPendingOverlayToFlashcards(uid, cards));
                setFlashcardsLoaded(true);
              })
              .catch(() => {
                if (active) setFlashcardsLoaded(true);
              })
          );
        }

        if (!customQuizzesSnap || now - customQuizzesSnap.syncedAtMs > PROGRESS_TTL_MS) {
          backgroundTasks.push(
            fetchUserCustomQuizzesOnce(uid)
              .then((quizzes) => {
                if (active) setCustomQuizzes(applyPendingOverlayToCustomQuizzes(uid, quizzes));
              })
              .catch(() => {})
          );
        }

        const currentWeekForLb = getCurrentLeagueWeekKey();
        const leaderHasStaleWeek = Boolean(
          leaderSnap?.data?.some((entry) => !hasJoinedLeagueWeek(entry, currentWeekForLb))
        );
        if (!leaderSnap || leaderHasStaleWeek || now - leaderSnap.syncedAtMs > SOCIAL_TTL_MS) {
          backgroundTasks.push(
            fetchLeaderboardOnce()
              .then((entries) => {
                if (active) setLeaderboard(entries);
              })
              .catch(() => {})
          );
        }

        if (!summitSnap || now - summitSnap.syncedAtMs > SOCIAL_TTL_MS) {
          backgroundTasks.push(
            fetchSummitAchievementsOnce()
              .then((items) => {
                if (active) setSummitAchievements(items);
              })
              .catch(() => {})
          );
        }

        if (isAdminAccount) {
          if (!requestsSnap || requestsSnap.syncedAtMs === 0) {
            backgroundTasks.push(
              fetchChapterRequestsOnce(uid, true)
                .then((res) => {
                  if (!active) return;
                  adminReqCursorMs = res.maxUpdatedAtMs || Date.now() - 120_000;
                  setChapterRequests(res.items);
                })
                .catch(() => {})
            );
          }
        } else if (!requestsSnap || now - requestsSnap.syncedAtMs > SOCIAL_TTL_MS) {
          backgroundTasks.push(
            fetchChapterRequestsOnce(uid, false)
              .then((res) => {
                if (active) setChapterRequests(res.items);
              })
              .catch(() => {})
          );
        }

        if (isAdminAccount) {
          backgroundTasks.push(
            loadAdminCourseMetaSnapshot()
              .then((cachedMeta) => {
                if (active && Object.keys(cachedMeta).length > 0) {
                  setAdminCourseMetaMap(cachedMeta);
                }
                return fetchAdminCourseMetaOnce(false);
              })
              .then((freshMeta) => {
                if (active) setAdminCourseMetaMap(freshMeta);
              })
              .catch(() => {})
          );
          if (!reportsSnap || reportsSnap.syncedAtMs === 0) {
            backgroundTasks.push(
              fetchContentReportsOnce(uid, true)
                .then((res) => {
                  if (!active) return;
                  adminReportsCursorMs = res.maxUpdatedAtMs || Date.now() - 120_000;
                  setContentReports(res.items);
                })
                .catch(() => {})
            );
          }
        } else if (!reportsSnap || now - reportsSnap.syncedAtMs > SOCIAL_TTL_MS) {
          backgroundTasks.push(
            fetchContentReportsOnce(uid, false)
              .then((res) => {
                if (active) setContentReports(res.items);
              })
              .catch(() => {})
          );
        }

        if (sharedSummitId) {
          backgroundTasks.push(
            getSummitAchievementById(sharedSummitId)
              .then((found) => {
                if (active && found) {
                  setLinkedSummitAchievement(found);
                  setActiveTab('library');
                }
              })
              .catch(() => {})
          );
        }
      }

      await Promise.all(backgroundTasks);
      if (!active) return;
      setLeaderboardHydrated(true);

      if (
        isAdminAccount &&
        (latestAdminFolders.some((f) => typeof f.isReleased !== 'boolean') ||
          latestAdminCourses.some((c) => typeof c.isReleased !== 'boolean'))
      ) {
        void backfillReleaseStatusForAdmin(latestAdminFolders, latestAdminCourses).catch(
          () => {}
        );
      }

      // 4. Attach lightweight delta-only listeners (`updatedAt > cursorMs`)
      attachDeltaListeners(
        currentAuthUser,
        verifiedRole,
        {
          foldersMs: foldersCursorMs,
          coursesMs: coursesCursorMs,
          adminReqMs: adminReqCursorMs,
          adminReportsMs: adminReportsCursorMs,
        },
        () => active
      );
    };

    void hydrateAndSyncWorkspace();

    return () => {
      active = false;
      unsubLifecycleFlush();
      unsubQuotaReporter();
      window.removeEventListener(STORE_EVENT_NAME, handleStoreEvent);
      folderDeltaUnsubRef.current?.();
      folderDeltaUnsubRef.current = null;
      courseDeltaUnsubRef.current?.();
      courseDeltaUnsubRef.current = null;
      adminReqDeltaUnsubRef.current?.();
      adminReqDeltaUnsubRef.current = null;
      adminReportsDeltaUnsubRef.current?.();
      adminReportsDeltaUnsubRef.current = null;
    };
  }, [authUser?.uid, attachDeltaListeners, sharedSummitId]);

  // Keep Trail Coins, XP, streak, and cosmetics synced across devices when returning to the app
  useEffect(() => {
    const uid = authUser?.uid;
    if (!uid) return;
    let active = true;
    let lastSyncAt = Date.now();
    const MIN_REFRESH_INTERVAL_MS = 10 * 60 * 1000;

    const refreshProfileAcrossDevices = (force = false) => {
      if (!active || typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const now = Date.now();
      if (!force && now - lastSyncAt < MIN_REFRESH_INTERVAL_MS) return;
      lastSyncAt = now;
      void flushPendingSyncToFirestore(uid)
        .catch(() => {})
        .then(() => fetchUserProfileOnce(uid))
        .then((fresh) => {
          if (!active || !fresh) return;
          const overlaid = applyPendingOverlayToProfile(uid, fresh) || fresh;
          setProfile(overlaid);
        })
        .catch(() => {});
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshProfileAcrossDevices(false);
      }
    };
    const onFocus = () => refreshProfileAcrossDevices(false);
    const onOnline = () => refreshProfileAcrossDevices(true);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
    };
  }, [authUser?.uid]);

  // Lazily refresh leaderboard when opening the Leaderboard tab only if stale (> 5 min)
  useEffect(() => {
    if (activeTab !== 'leaderboard' || !authUser?.uid || roleRef.current === 'teacher') return;
    let active = true;
    loadSnapshot<LeaderboardEntry[]>(SNAPSHOT_KEYS.leaderboard).then((snap) => {
      if (!active) return;
      const currentWeek = getCurrentLeagueWeekKey();
      const hasStaleWeek = Boolean(
        snap?.data?.some((entry) => !hasJoinedLeagueWeek(entry, currentWeek))
      );
      if (!snap || hasStaleWeek || Date.now() - snap.syncedAtMs > 5 * 60 * 1000) {
        void fetchLeaderboardOnce()
          .then((entries) => {
            if (active) setLeaderboard(entries);
          })
          .catch(() => {});
      }
    });
    return () => {
      active = false;
    };
  }, [activeTab, authUser?.uid]);

  // Hydrate Strengths & Weaknesses diagnostics from IndexedDB immediately on sign-in
  useEffect(() => {
    if (!authUser?.uid) {
      setCourseDiagnostics({});
      return;
    }
    let active = true;
    void loadCourseDiagnosticsSnapshot(authUser.uid)
      .then((map) => {
        if (active) setCourseDiagnostics(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authUser?.uid]);

  // Lazily sync diagnostics from Firestore only when opening the Strengths & Weaknesses page
  useEffect(() => {
    if (activeTab !== 'strengths' || !authUser?.uid) return;
    let active = true;
    setIsSyncingDiagnostics(true);
    void syncCourseDiagnostics(authUser.uid, false)
      .then((map) => {
        if (active) setCourseDiagnostics(map);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsSyncingDiagnostics(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, authUser?.uid]);

  // Initialize missing league placement or settle weekly promotion/demotion once leaderboard data is ready
  useEffect(() => {
    if (!authUser || !roleVerified || !profile || profile.role === 'teacher' || !leaderboardHydrated) {
      return;
    }
    const currentWeek = getCurrentLeagueWeekKey();
    const syncToken = `${authUser.uid}_${currentWeek}`;
    if (profile.leagueWeekKey === currentWeek && profile.leagueId) {
      leagueSyncedKeyRef.current = syncToken;
      return;
    }
    if (leagueSyncedKeyRef.current === syncToken) return;
    leagueSyncedKeyRef.current = syncToken;

    let active = true;
    void syncUserLeagueProgression(authUser.uid, profile, leaderboard)
      .then(({ updatedProfile, outcome }) => {
        if (!active) return;
        setProfile(updatedProfile);
        if (outcome) {
          setLeagueRolloverNotice(outcome);
          if (outcome.outcome === 'finals_winner') {
            triggerVictoryCelebration({
              reason: 'finals_winner',
              headline: 'K2 Finals Champion!',
              subtitle: 'Crowned #1 in K2 Tournament Finals!',
            });
          } else if (outcome.outcome === 'promoted') {
            triggerVictoryCelebration({
              reason: 'league_promoted',
              headline: 'League Promoted!',
              subtitle: `Ascended to ${getLeagueById(outcome.nextLeagueId).name}!`,
            });
          }
        }
      })
      .catch(() => {
        if (active) {
          leagueSyncedKeyRef.current = null;
        }
      });

    return () => {
      active = false;
    };
  }, [authUser, roleVerified, profile, leaderboard, leaderboardHydrated]);

  // Merge shared course catalog with the signed-in user's personal progress
  const courses = useMemo<StudyCourse[]>(() => {
    return visibleSharedCourses.map((course) => {
      const prog = progressMap[course.id];
      return {
        ...course,
        completedLessonIds: prog?.completedLessonIds || [],
        practiceQuizBestScore: prog?.practiceQuizBestScore || 0,
        earnedXp: prog?.earnedXp || 0,
      };
    });
  }, [visibleSharedCourses, progressMap]);

  // Auto-provision personal SM-2 flashcards for any accessible shared course not yet in user's deck
  useEffect(() => {
    if (!authUser || !roleVerified || profile?.role === 'teacher' || !flashcardsLoaded || visibleSharedCourses.length === 0) return;

    const existingCourseIds = new Set(flashcards.map((c) => c.courseId));
    const missingCourses = visibleSharedCourses.filter(
      (c) => !existingCourseIds.has(c.id) && !provisionedCourseIdsRef.current.has(c.id)
    );
    if (missingCourses.length === 0) return;

    missingCourses.forEach((c) => provisionedCourseIdsRef.current.add(c.id));
    void ensureUserFlashcardsForCourses(authUser.uid, missingCourses, flashcards).then(
      (createdCards) => {
        if (createdCards && createdCards.length > 0) {
          setFlashcards((prev) => {
            const byId = new Map<string, Flashcard>();
            prev.forEach((c) => byId.set(c.id, c));
            createdCards.forEach((c) => byId.set(c.id, c));
            return Array.from(byId.values()).sort((a, b) => a.nextReviewAt - b.nextReviewAt);
          });
        }
      }
    );
  }, [authUser, roleVerified, profile?.role, flashcardsLoaded, visibleSharedCourses, flashcards]);

  // Sync user's existing personal flashcards whenever a shared chapter's flashcards or title are translated/updated
  useEffect(() => {
    if (
      !authUser ||
      !roleVerified ||
      profile?.role === 'teacher' ||
      !flashcardsLoaded ||
      visibleSharedCourses.length === 0 ||
      flashcards.length === 0
    ) {
      return;
    }

    const existingCourseIds = new Set(flashcards.map((c) => c.courseId));
    const candidates: StudyCourse[] = [];
    for (const course of visibleSharedCourses) {
      if (!existingCourseIds.has(course.id)) continue;
      const sig =
        `${course.title || ''}|` +
        (course.flashcardDrafts || [])
          .map((d) => `${d.front || ''}::${d.back || ''}::${d.hint || ''}::${d.conceptTag || ''}`)
          .join('|');
      if (syncedFlashcardsSignatureRef.current.get(course.id) === sig) continue;
      syncedFlashcardsSignatureRef.current.set(course.id, sig);
      candidates.push(course);
    }

    if (candidates.length === 0) return;

    void syncUserFlashcardsWithCourseDrafts(authUser.uid, candidates, flashcards).then(
      (updatedCards) => {
        if (updatedCards && updatedCards.length > 0) {
          setFlashcards((prev) => {
            const byId = new Map<string, Flashcard>();
            prev.forEach((c) => byId.set(c.id, c));
            updatedCards.forEach((c) => byId.set(c.id, c));
            return Array.from(byId.values()).sort((a, b) => a.nextReviewAt - b.nextReviewAt);
          });
        }
      }
    );
  }, [authUser, roleVerified, profile?.role, flashcardsLoaded, visibleSharedCourses, flashcards]);

  const activeFlashcards = useMemo(() => {
    const validIds = new Set(courses.map((c) => c.id));
    return flashcards.filter((f) => validIds.has(f.courseId));
  }, [flashcards, courses]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || courses[0] || null,
    [courses, selectedCourseId]
  );

  const dueCount = useMemo(() => {
    const now = Date.now();
    return activeFlashcards.filter((c) => isCardDue(c, now)).length;
  }, [activeFlashcards]);

  const unseenSummitAchievements = useMemo(() => {
    const seen = new Set(seenAchievementIds);
    return summitAchievements.filter((a) => !seen.has(a.id));
  }, [summitAchievements, seenAchievementIds]);

  function handleDismissSummitAnnouncements(ids: string[]) {
    if (ids.length > 0 && authUser) {
      setSeenAchievementIds((prev) => {
        const merged = Array.from(new Set([...ids, ...prev])).slice(0, 120);
        try {
          window.localStorage.setItem(
            `summitpath_seen_summits_${authUser.uid}`,
            JSON.stringify(merged)
          );
        } catch {
          // ignore storage errors
        }
        return merged;
      });
    }
    if (linkedSummitAchievement || sharedSummitId) {
      setLinkedSummitAchievement(null);
      setSharedSummitId(null);
      if (typeof window !== 'undefined') {
        try {
          const url = new URL(window.location.href);
          if (url.searchParams.has('summit')) {
            url.searchParams.delete('summit');
            window.history.replaceState({}, '', url.toString());
          }
        } catch {
          // ignore history errors
        }
      }
    }
    setShowManualSummitPopup(false);
  }

  const subjectFolders = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        folderId?: string;
        subject: string;
        description: string;
        courses: StudyCourse[];
        totalLessons: number;
        doneLessons: number;
        earnedXp: number;
      }
    >();

    for (const f of visibleFolders) {
      const displayName = (f.name || 'General Studies').trim() || 'General Studies';
      const key = displayName.toLowerCase();
      map.set(key, {
        key,
        folderId: f.id,
        subject: displayName,
        description: f.description || '',
        courses: [],
        totalLessons: 0,
        doneLessons: 0,
        earnedXp: 0,
      });
    }

    for (const course of courses) {
      const displaySubject = (course.subject || 'General Studies').trim() || 'General Studies';
      const key = displaySubject.toLowerCase();
      let folder = map.get(key);
      if (!folder) {
        folder = {
          key,
          subject: displaySubject,
          description: '',
          courses: [],
          totalLessons: 0,
          doneLessons: 0,
          earnedXp: 0,
        };
        map.set(key, folder);
      }
      folder.courses.push(course);
      folder.totalLessons += course.gamifiedCourse?.lessons?.length || 0;
      folder.doneLessons += course.completedLessonIds?.length || 0;
      folder.earnedXp += course.earnedXp || 0;
    }

    return Array.from(map.values()).sort((a, b) => a.subject.localeCompare(b.subject));
  }, [courses, visibleFolders]);

  const availableFolderNames = useMemo(
    () => subjectFolders.map((f) => f.subject),
    [subjectFolders]
  );

  const activeFolder = useMemo(
    () => subjectFolders.find((f) => f.key === openedSubjectKey) || null,
    [subjectFolders, openedSubjectKey]
  );

  const handleSignOut = useCallback(async () => {
    const uid = authUserRef.current?.uid;
    if (uid) {
      await flushPendingSyncToFirestore(uid).catch(() => {});
    }
    void deleteSnapshot(SNAPSHOT_KEYS.adminSharedFolders).catch(() => {});
    void deleteSnapshot(SNAPSHOT_KEYS.adminSharedCourses).catch(() => {});
    clearPendingDeepLink();
    setResolvedLibraryFolderId(null);
    setResolvedLegacyFolderKey(null);
    deepLinkRefreshedRef.current = null;
    if (typeof window !== 'undefined' && isLibraryRoute(window.location.pathname)) {
      try {
        window.history.replaceState({}, '', '/');
      } catch {}
    }
    setPublicView('landing');
    setLoginLaunchMode('none');
    await clearWidgetStatsPreferences();
    await signOutUser();
  }, [clearPendingDeepLink]);

  const handleReloadLibrary = useCallback(async () => {
    const currentUser = authUserRef.current;
    if (!currentUser || isReloadingLibrary) return;
    const uid = currentUser.uid;
    const currentRole = roleRef.current;
    const isAdminAccount = isAdminUser(currentUser);

    setIsReloadingLibrary(true);
    setActionError(null);
    try {
      await flushPendingSyncToFirestore(uid).catch(() => {});

      const [
        foldersRes,
        coursesRes,
        freshProfile,
        freshProgress,
        freshCards,
        freshSharedQuizzes,
        freshLeader,
        freshSummits,
        freshCustomQuizzes,
        freshRequests,
        freshReports,
        freshAdminCourseMeta,
      ] = await Promise.all([
        currentRole === 'teacher' ? Promise.resolve(null) : fetchSharedFoldersOnce(isAdminAccount),
        fetchSharedCoursesOnce(isAdminAccount),
        fetchUserProfileOnce(uid),
        currentRole === 'teacher' ? Promise.resolve(null) : fetchUserCourseProgressOnce(uid),
        currentRole === 'teacher' ? Promise.resolve(null) : fetchUserFlashcardsOnce(uid),
        fetchSharedQuizzesOnce(),
        currentRole === 'teacher' ? Promise.resolve(null) : fetchLeaderboardOnce(),
        currentRole === 'teacher' ? Promise.resolve(null) : fetchSummitAchievementsOnce(),
        currentRole === 'teacher' ? Promise.resolve(null) : fetchUserCustomQuizzesOnce(uid),
        currentRole === 'teacher'
          ? Promise.resolve(null)
          : fetchChapterRequestsOnce(uid, isAdminAccount),
        currentRole === 'teacher'
          ? Promise.resolve(null)
          : fetchContentReportsOnce(uid, isAdminAccount),
        isAdminAccount ? fetchAdminCourseMetaOnce(true) : Promise.resolve(null),
      ]);

      if (freshProfile) {
        setProfile(applyPendingOverlayToProfile(uid, freshProfile) || freshProfile);
      }
      if (coursesRes) {
        setSharedCourses(coursesRes.items);
        if (currentRole !== 'teacher') {
          coursesRes.items.forEach((c) => trainChapterModel(c));
        }
        setSelectedCourseId((curr) =>
          curr && coursesRes.items.some((c) => c.id === curr)
            ? curr
            : coursesRes.items[0]?.id || null
        );
      }
      if (foldersRes) {
        setSharedFolders(foldersRes.items);
      }
      if (freshProgress) {
        setProgressMap(applyPendingOverlayToProgressMap(uid, freshProgress));
      }
      if (freshCards) {
        setFlashcards(applyPendingOverlayToFlashcards(uid, freshCards));
        setFlashcardsLoaded(true);
      }
      if (freshSharedQuizzes) {
        setSharedQuizzes(freshSharedQuizzes);
      }
      if (freshLeader) {
        setLeaderboard(freshLeader);
      }
      if (freshSummits) {
        setSummitAchievements(freshSummits);
      }
      if (freshCustomQuizzes) {
        setCustomQuizzes(applyPendingOverlayToCustomQuizzes(uid, freshCustomQuizzes));
      }
      if (freshRequests) {
        setChapterRequests(freshRequests.items);
      }
      if (freshReports) {
        setContentReports(freshReports.items);
      }
      if (freshAdminCourseMeta) {
        setAdminCourseMetaMap(freshAdminCourseMeta);
      }

      attachDeltaListeners(
        currentUser,
        currentRole,
        {
          foldersMs: foldersRes?.maxUpdatedAtMs || 0,
          coursesMs: coursesRes?.maxUpdatedAtMs || 0,
          adminReqMs: freshRequests?.maxUpdatedAtMs || 0,
          adminReportsMs: freshReports?.maxUpdatedAtMs || 0,
        },
        () => authUserRef.current?.uid === uid
      );

      setFromCache(false);
      setLastLibrarySyncAt(Date.now());
    } catch (err: any) {
      setActionError(
        formatUserError(err, 'Could not reload the library right now. Showing cached data.')
      );
    } finally {
      setIsReloadingLibrary(false);
    }
  }, [isReloadingLibrary, attachDeltaListeners]);

  if (!authReady) {
    return null;
  }

  if (isDeviceLoginAltRoute) {
    return (
      <DeviceLoginAltView
        authUser={authUser}
        onNavigateHome={() => {
          if (typeof window !== 'undefined') {
            try {
              window.history.replaceState({}, '', '/');
            } catch {}
          }
          setIsDeviceLoginAltRoute(false);
          if (!authUser) {
            setLoginLaunchMode('none');
            setPublicView('landing');
          }
        }}
        onSelectLoginRole={(role) => {
          requestedLoginRoleRef.current = role;
        }}
      />
    );
  }

  if (isQuizJoinRoute) {
    return (
      <StandaloneQuizJoinView
        authUser={authUser}
        profile={profile}
        initialCode={initialQuizJoinCode}
        onRecordActiveStudySeconds={handleRecordActiveStudySeconds}
        onSaveQuizScore={handleSaveQuizScore}
        onNavigateHome={() => {
          if (typeof window !== 'undefined') {
            try {
              window.history.replaceState({}, '', '/');
            } catch {}
          }
          setIsQuizJoinRoute(false);
          setInitialQuizJoinCode('');
          if (!authUser) {
            setLoginLaunchMode('none');
            setPublicView('landing');
          }
        }}
      />
    );
  }

  if (!authUser) {
    if (publicView === 'login') {
      return (
        <LoginPage
          onBack={() => {
            setAuthRoleError(null);
            setLoginLaunchMode('none');
            setPublicView('landing');
          }}
          initialDeviceLoginMode={loginLaunchMode}
          hasSharedSummitLink={Boolean(sharedSummitId)}
          hasSharedLibraryLink={Boolean(pendingDeepLinkPath)}
          externalError={authRoleError}
          onClearExternalError={() => setAuthRoleError(null)}
          onSelectLoginRole={(role) => {
            requestedLoginRoleRef.current = role;
          }}
        />
      );
    }
    return (
      <LandingPage
        onGetStarted={() => {
          setLoginLaunchMode('none');
          setPublicView('login');
        }}
        onDeviceLogin={() => {
          setLoginLaunchMode('qr');
          setPublicView('login');
        }}
        hasSharedSummitLink={Boolean(sharedSummitId)}
      />
    );
  }

  if (!roleVerified) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-2">
          <p className="font-display text-xl font-bold text-slate-900">Alpinova™</p>
          <p className="text-xs text-slate-500">Verifying your workspace...</p>
        </div>
      </div>
    );
  }

  const effectiveProfile: UserProfile = profile || {
    uid: authUser.uid,
    role: 'student',
    displayName: authUser.displayName || 'Student',
    photoURL: authUser.photoURL || undefined,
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
  };

  if (effectiveProfile.role === 'teacher' && !isAdmin) {
    return (
      <div className={`min-h-screen flex flex-col transition-colors duration-200 ${isNewUi ? 'bg-[#FAF9F5] text-slate-800' : 'bg-slate-50 text-slate-900'}`}>
        <header className={`sticky top-0 z-30 backdrop-blur border-b transition-colors ${
          isNewUi ? 'bg-[#FAF9F5]/90 border-stone-200/80 shadow-xs' : 'bg-white/95 border-slate-200'
        }`}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
                Alpinova™
              </span>
              <span className="hidden sm:inline-flex items-center text-[10px] font-mono font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                Powered by Qustrium™
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
                <Presentation className="w-3.5 h-3.5" />
                Teacher Quiz Host
              </span>
            </div>

            <div className="flex items-center gap-3 sm:gap-4 shrink-0">
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-600">
                {isOnline && !fromCache ? (
                  <>
                    <Cloud className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Cloud Synced</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Offline Local Cache</span>
                  </>
                )}
              </div>
              <span className="hidden md:inline text-xs font-semibold text-slate-700 truncate max-w-[180px]">
                {effectiveProfile.displayName}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
          <TeacherHostView
            hostUid={authUser.uid}
            hostName={effectiveProfile.displayName}
            courses={courses}
            sharedQuizzes={sharedQuizzes}
          />
        </main>
      </div>
    );
  }

  async function handleCourseReady(
    payload: GeneratedStudyPayload,
    sourceFileName: string,
    preferredSubject?: string,
    isReleased = true,
    generationMeta?: {
      modelUsed?: string;
      thinkingLevel?: string;
    }
  ) {
    if (!authUser || !isAdmin) {
      throw new Error('Curator permission is required to publish new chapters.');
    }
    const newId = await saveGeneratedCourse(
      authUser.uid,
      payload,
      sourceFileName,
      preferredSubject,
      uploadPrefilledFolderId,
      isReleased
    );
    if (generationMeta?.modelUsed) {
      const savedMeta = await upsertAdminCourseMeta(newId, {
        generatedByModel: generationMeta.modelUsed,
        generatedThinkingLevel: generationMeta.thinkingLevel,
        generatedAtMs: Date.now(),
      });
      if (savedMeta) {
        setAdminCourseMetaMap((prev) => ({
          ...prev,
          [newId]: savedMeta,
        }));
      }
    }
    if (fulfillingRequestId) {
      try {
        await updateChapterRequestStatus(
          fulfillingRequestId,
          'fulfilled',
          `Published as "${payload.title}"`
        );
      } catch {
        // ignore secondary request status update errors
      }
      setFulfillingRequestId(null);
    }
    setUploadPrefilledFile(null);
    setUploadPrefilledSubject('');
    setUploadPrefilledFolderId(null);
    setGeneratedNotice({
      courseId: newId,
      title: payload.title,
      hasClimb: Boolean(payload.gamifiedCourse?.enabled),
    });
  }

  async function handleSaveCourseEdits(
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
      isReleased: boolean;
    }
  ) {
    if (!authUser || !isAdmin) {
      throw new Error('Curator permission is required to edit chapters.');
    }
    await updateSharedCourseMetadata(authUser.uid, course, updates);
  }

  async function handleSaveCourseGenerationMeta(
    course: StudyCourse,
    meta: {
      generatedByModel: string;
      generatedThinkingLevel?: string;
    }
  ) {
    if (!authUser || !isAdmin) {
      throw new Error('Curator permission is required to set chapter AI model metadata.');
    }
    const existing = adminCourseMetaMap[course.id];
    const savedMeta = await upsertAdminCourseMeta(course.id, {
      generatedByModel: meta.generatedByModel,
      ...(meta.generatedThinkingLevel
        ? { generatedThinkingLevel: meta.generatedThinkingLevel }
        : {}),
      generatedAtMs: existing?.generatedAtMs || Date.now(),
    });
    if (savedMeta) {
      setAdminCourseMetaMap((prev) => ({
        ...prev,
        [course.id]: savedMeta,
      }));
    }
  }

  async function handleTranslateCourse(
    course: StudyCourse,
    targetLanguage: ChapterLanguage,
    onProgress?: (progress: ChapterTranslateProgress) => void
  ): Promise<{ course: StudyCourse; modelUsed?: string; modelsUsed?: string[] }> {
    if (!authUser || !isAdmin) {
      throw new Error('Curator permission is required to translate chapters.');
    }
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) {
      throw new Error('Authentication session expired. Please sign in again.');
    }

    const res = await fetch(resolveApiUrl('/api/translate-chapter?stream=1'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ course, targetLanguage }),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      throw new Error(errBody?.error || `Translation failed (HTTP ${res.status}).`);
    }

    const contentType = res.headers.get('content-type') || '';
    let translatedPayload: any = null;
    let modelUsed: string | undefined;
    let modelsUsed: string[] | undefined;

    if (contentType.includes('ndjson') && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          let evt: any;
          try {
            evt = JSON.parse(line);
          } catch {
            continue;
          }
          if (evt.type === 'progress') {
            if (typeof evt.model === 'string' && evt.model) modelUsed = evt.model;
            if (Array.isArray(evt.modelsUsed)) modelsUsed = evt.modelsUsed.map(String);
            onProgress?.({
              percent: Number(evt.percent) || 0,
              stage: String(evt.stage || 'Translating...'),
              model: typeof evt.model === 'string' ? evt.model : undefined,
              modelsUsed: Array.isArray(evt.modelsUsed) ? evt.modelsUsed.map(String) : undefined,
              chunkIndex: typeof evt.chunkIndex === 'number' ? evt.chunkIndex : undefined,
              totalChunks: typeof evt.totalChunks === 'number' ? evt.totalChunks : undefined,
              fallbackFrom: typeof evt.fallbackFrom === 'string' ? evt.fallbackFrom : undefined,
            });
          } else if (evt.type === 'error') {
            throw new Error(evt.error || 'Chapter translation failed.');
          } else if (evt.type === 'complete') {
            translatedPayload = evt.data;
            if (typeof evt.modelUsed === 'string' && evt.modelUsed) modelUsed = evt.modelUsed;
            if (Array.isArray(evt.modelsUsed)) modelsUsed = evt.modelsUsed.map(String);
          }
        }
      }
      if (buffer.trim()) {
        try {
          const evt = JSON.parse(buffer.trim());
          if (evt.type === 'error') {
            throw new Error(evt.error || 'Chapter translation failed.');
          }
          if (evt.type === 'complete') {
            translatedPayload = evt.data;
            if (typeof evt.modelUsed === 'string' && evt.modelUsed) modelUsed = evt.modelUsed;
            if (Array.isArray(evt.modelsUsed)) modelsUsed = evt.modelsUsed.map(String);
          }
        } catch (err) {
          if (err instanceof Error && err.message && !translatedPayload) {
            throw err;
          }
        }
      }
    } else {
      const jsonBody = await res.json();
      translatedPayload = jsonBody?.data ?? jsonBody;
      if (typeof jsonBody?.modelUsed === 'string' && jsonBody.modelUsed) {
        modelUsed = jsonBody.modelUsed;
      }
      if (Array.isArray(jsonBody?.modelsUsed)) {
        modelsUsed = jsonBody.modelsUsed.map(String);
      }
    }

    if (!translatedPayload) {
      throw new Error('Translation did not return translated chapter content.');
    }

    onProgress?.({
      percent: 96,
      stage: 'Saving translated chapter to Firebase for all users...',
      model: modelUsed,
      modelsUsed,
    });
    const savedCourse = await saveTranslatedSharedCourseContent(course, translatedPayload);

    setSharedCourses((prev) =>
      prev.map((c) => (c.id === savedCourse.id ? savedCourse : c))
    );
    setEditingCourse((prev) => (prev && prev.id === savedCourse.id ? savedCourse : prev));

    return { course: savedCourse, modelUsed, modelsUsed };
  }

  async function handleRegenerateCourse(
    course: StudyCourse,
    options: {
      model: ChapterRegenerateModel;
      thinkingLevel: ChapterRegenerateThinkingLevel;
      language: ChapterLanguage;
      sourceMode: ChapterRegenerateSourceMode;
      pdfFile?: File | null;
      textContent?: string;
    },
    onProgress?: (progress: ChapterRegenerateProgress) => void
  ): Promise<{ course: StudyCourse; modelUsed: string; fallbackActive?: boolean; fallbackFrom?: string }> {
    if (!authUser || !isAdmin) {
      throw new Error('Curator permission is required to regenerate chapters.');
    }
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) {
      throw new Error('Authentication session expired. Please sign in again.');
    }

    let res: Response;
    if (options.sourceMode === 'pdf' && options.pdfFile) {
      const formData = new FormData();
      formData.append('file', options.pdfFile);
      formData.append('model', options.model);
      formData.append('thinkingLevel', options.thinkingLevel);
      formData.append('language', options.language);
      formData.append('sourceMode', 'pdf');
      formData.append('titleHint', course.title || '');
      res = await fetch(resolveApiUrl('/api/regenerate-chapter?stream=1'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
        body: formData,
      });
    } else {
      res = await fetch(resolveApiUrl('/api/regenerate-chapter?stream=1'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          model: options.model,
          thinkingLevel: options.thinkingLevel,
          language: options.language,
          sourceMode: options.sourceMode,
          ...(options.sourceMode === 'text'
            ? { textContent: options.textContent || '' }
            : { course }),
          titleHint: course.title || '',
        }),
      });
    }

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok && !contentType.includes('ndjson')) {
      const errBody = await res.json().catch(() => null);
      throw new Error(
        errBody?.error || 'Please try again later, no models are currently available.'
      );
    }

    let regeneratedPayload: any = null;
    let modelUsed: string = options.model;
    let fallbackActive = false;
    let fallbackFrom: string | undefined;
    let updatedSourceFileName: string | undefined;

    if (contentType.includes('ndjson') && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          let evt: any;
          try {
            evt = JSON.parse(line);
          } catch {
            continue;
          }
          if (evt.type === 'progress') {
            if (typeof evt.model === 'string' && evt.model) modelUsed = evt.model;
            if (typeof evt.fallbackActive === 'boolean') fallbackActive = evt.fallbackActive;
            if (typeof evt.fallbackFrom === 'string') fallbackFrom = evt.fallbackFrom;
            onProgress?.({
              percent: Number(evt.percent) || 0,
              stage: String(evt.stage || 'Regenerating...'),
              etaSeconds: typeof evt.etaSeconds === 'number' ? evt.etaSeconds : undefined,
              model: typeof evt.model === 'string' ? evt.model : undefined,
              fallbackActive: typeof evt.fallbackActive === 'boolean' ? evt.fallbackActive : undefined,
              fallbackFrom: typeof evt.fallbackFrom === 'string' ? evt.fallbackFrom : undefined,
            });
          } else if (evt.type === 'error') {
            throw new Error(
              evt.error || 'Please try again later, no models are currently available.'
            );
          } else if (evt.type === 'complete') {
            regeneratedPayload = evt.data;
            if (typeof evt.modelUsed === 'string' && evt.modelUsed) modelUsed = evt.modelUsed;
            if (typeof evt.fallbackActive === 'boolean') fallbackActive = evt.fallbackActive;
            if (typeof evt.fallbackFrom === 'string') fallbackFrom = evt.fallbackFrom;
            if (typeof evt.sourceFileName === 'string') updatedSourceFileName = evt.sourceFileName;
          }
        }
      }
      if (buffer.trim()) {
        try {
          const evt = JSON.parse(buffer.trim());
          if (evt.type === 'error') {
            throw new Error(
              evt.error || 'Please try again later, no models are currently available.'
            );
          }
          if (evt.type === 'complete') {
            regeneratedPayload = evt.data;
            if (typeof evt.modelUsed === 'string' && evt.modelUsed) modelUsed = evt.modelUsed;
            if (typeof evt.fallbackActive === 'boolean') fallbackActive = evt.fallbackActive;
            if (typeof evt.fallbackFrom === 'string') fallbackFrom = evt.fallbackFrom;
            if (typeof evt.sourceFileName === 'string') updatedSourceFileName = evt.sourceFileName;
          }
        } catch (err) {
          if (err instanceof Error && err.message && !regeneratedPayload) {
            throw err;
          }
        }
      }
    } else {
      const jsonBody = await res.json();
      regeneratedPayload = jsonBody?.data ?? jsonBody;
      if (typeof jsonBody?.modelUsed === 'string' && jsonBody.modelUsed) {
        modelUsed = jsonBody.modelUsed;
      }
      if (typeof jsonBody?.fallbackActive === 'boolean') {
        fallbackActive = jsonBody.fallbackActive;
      }
      if (typeof jsonBody?.sourceFileName === 'string') {
        updatedSourceFileName = jsonBody.sourceFileName;
      }
    }

    if (!regeneratedPayload) {
      throw new Error('Please try again later, no models are currently available.');
    }

    onProgress?.({
      percent: 96,
      stage: 'Saving regenerated chapter to Firebase for all users...',
      model: modelUsed,
      fallbackActive,
      fallbackFrom,
    });

    const savedCourse = await saveRegeneratedSharedCourseContent(course, regeneratedPayload, {
      sourceFileName: updatedSourceFileName,
    });

    const savedMeta = await upsertAdminCourseMeta(course.id, {
      lastRegeneratedByModel: modelUsed,
      lastRegeneratedThinkingLevel: options.thinkingLevel,
      lastRegeneratedAtMs: Date.now(),
      lastRegeneratedLanguage: options.language,
      ...(fallbackActive && fallbackFrom ? { lastRegeneratedFallbackFrom: fallbackFrom } : {}),
    });
    if (savedMeta) {
      setAdminCourseMetaMap((prev) => ({
        ...prev,
        [course.id]: savedMeta,
      }));
    }

    setSharedCourses((prev) =>
      prev.map((c) => (c.id === savedCourse.id ? savedCourse : c))
    );
    setEditingCourse((prev) => (prev && prev.id === savedCourse.id ? savedCourse : prev));

    return { course: savedCourse, modelUsed, fallbackActive, fallbackFrom };
  }

  async function handleSaveFolder(
    state: FolderModalState,
    name: string,
    description: string,
    parentId?: string | null,
    bannerText?: string,
    bannerColor?: BannerColorKey,
    isReleased = true,
    folderRole?: StudyFolderRole
  ) {
    if (!authUser || !isAdmin) {
      throw new Error('Curator permission is required to manage folders.');
    }
    const resolvedParentId = parentId !== undefined ? parentId : (state.parentId ?? null);
    if (state.mode === 'create') {
      await createSharedFolder(
        authUser.uid,
        name,
        description,
        sharedFolders,
        resolvedParentId,
        undefined,
        bannerText,
        bannerColor,
        isReleased,
        folderRole
      );
    } else {
      const coursesInFolder = courses.filter(
        (c) =>
          (c.folderId && c.folderId === state.folderId) ||
          (!c.folderId &&
            (c.subject || 'General Studies').trim().toLowerCase() ===
              state.initialName.trim().toLowerCase())
      );
      await renameOrEditSharedFolder(
        authUser.uid,
        state.initialName,
        name,
        description,
        state.folderId,
        coursesInFolder,
        resolvedParentId,
        bannerText,
        bannerColor,
        isReleased,
        folderRole
      );
      if (openedSubjectKey === state.initialName.trim().toLowerCase()) {
        setOpenedSubjectKey(name.trim().toLowerCase());
      }
    }
  }

  async function handleToggleFolderRelease(folder: StudyFolder, nextReleased: boolean) {
    if (!authUser || !isAdmin) return;
    setActionError(null);
    try {
      await setFolderReleasedStatus(folder, nextReleased);
    } catch (err: any) {
      setActionError(formatUserError(err, 'Could not update folder visibility.'));
    }
  }

  async function handleToggleCourseRelease(course: StudyCourse, nextReleased: boolean) {
    if (!authUser || !isAdmin) return;
    setActionError(null);
    try {
      await setCourseReleasedStatus(course, nextReleased);
    } catch (err: any) {
      setActionError(formatUserError(err, 'Could not update chapter visibility.'));
    }
  }

  async function handleDeleteFolder(folder: {
    key: string;
    folderId?: string;
    subject: string;
    courses: StudyCourse[];
  }) {
    if (!authUser || !isAdmin || deletingFolderKey) return;
    setDeletingFolderKey(folder.key);
    setActionError(null);
    try {
      await deleteSharedFolder(
        authUser.uid,
        folder.folderId,
        folder.subject,
        folder.courses,
        sharedFolders
      );
      setConfirmDeleteFolderKey(null);
      if (openedSubjectKey === folder.key) {
        setOpenedSubjectKey(null);
      }
    } catch (err: any) {
      setActionError(formatUserError(err, 'Could not remove this folder.'));
    } finally {
      setDeletingFolderKey(null);
    }
  }

  async function handleCompleteLesson(lessonId: string, xpReward: number, coinsDelta = 0) {
    if (!authUser || !selectedCourse) {
      return { xpAwarded: 0, isFirstCompletion: false };
    }
    return completeGamifiedLesson(
      authUser.uid,
      effectiveProfile,
      selectedCourse,
      lessonId,
      xpReward,
      coinsDelta
    );
  }

  async function handleSaveQuizScore(
    scorePercent: number,
    coinsDelta = 0,
    answerEvents?: QuestionAnswerEvent[]
  ) {
    if (!authUser || !selectedCourse) return 0;
    if (Math.round(scorePercent) >= 100) {
      triggerVictoryCelebration({
        reason: 'quiz_100',
        headline: 'Flawless 100% Score!',
        subtitle: `${selectedCourse.title} mastered cleanly.`,
      });
    }
    const ctx = resolveCourseAcademicContext(selectedCourse, visibleFolders);
    void recordCourseQuizDiagnostic(
      authUser.uid,
      {
        courseId: selectedCourse.id,
        subject: ctx.subject || selectedCourse.subject || 'General',
        scorePercent,
        answerEvents,
      },
      courseDiagnostics
    )
      .then((nextMap) => setCourseDiagnostics(nextMap))
      .catch(() => {});
    return recordPracticeQuizScore(
      authUser.uid,
      effectiveProfile,
      selectedCourse,
      scorePercent,
      coinsDelta
    );
  }

  async function handleSaveDiagnosticResults(entries: DiagnosticQuizResultEntry[]) {
    if (!authUser || entries.length === 0) return;
    const nextMap = await recordDiagnosticQuizBatch(
      authUser.uid,
      entries,
      courseDiagnostics
    );
    setCourseDiagnostics(nextMap);
  }

  async function handleRefreshDiagnostics() {
    if (!authUser || isSyncingDiagnostics) return;
    setIsSyncingDiagnostics(true);
    try {
      const nextMap = await syncCourseDiagnostics(authUser.uid, true);
      setCourseDiagnostics(nextMap);
    } finally {
      setIsSyncingDiagnostics(false);
    }
  }

  async function handleReviewCard(card: Flashcard, rating: ReviewRating, coinsDelta = 0) {
    if (!authUser) return;
    await reviewFlashcardSm2(authUser.uid, effectiveProfile, card, rating, coinsDelta);
  }

  async function handleAdjustCoins(delta: number): Promise<number> {
    if (!authUser) return effectiveProfile.coins ?? STARTER_TRAIL_COINS;
    return adjustUserCoins(
      authUser.uid,
      delta,
      effectiveProfile.coins ?? STARTER_TRAIL_COINS
    );
  }

  async function handleActivateDoubleRations(): Promise<void> {
    if (!authUser) return;
    const updated = await activateDoubleRations(authUser.uid, effectiveProfile);
    setProfile(updated);
  }

  async function handleConsumeCompassClue(): Promise<void> {
    if (!authUser) return;
    const updated = await consumeCompassClue(authUser.uid, effectiveProfile);
    setProfile(updated);
  }

  async function handleRecordActiveStudySeconds(deltaSeconds: number): Promise<void> {
    if (!authUser || !isChristmasSeasonActive()) return;
    await recordChristmasActiveLearningSeconds(authUser.uid, effectiveProfile, deltaSeconds);
  }

  async function handleUpdateDailyGoal(goalXp: number) {
    if (!authUser) return;
    await updateDailyGoalXp(authUser.uid, goalXp);
  }

  async function handleSaveAcademicProfile(updates: AcademicProfileUpdate) {
    if (!authUser) return;
    await updateAcademicProfile(authUser.uid, updates);
    setIsMandatoryAcademicPrompt(false);
  }

  async function handleDeleteCourse(courseId: string) {
    if (!authUser || !isAdmin || deletingCourseId) return;
    setDeletingCourseId(courseId);
    setActionError(null);
    stopOllieSpeech();
    try {
      const remaining = courses.filter((c) => c.id !== courseId);
      await deleteCourseAndFlashcards(authUser.uid, courseId);
      deleteChapterModel(courseId);
      setConfirmDeleteId(null);
      if (selectedCourseId === courseId || selectedCourse?.id === courseId) {
        setSelectedCourseId(remaining[0]?.id || null);
        if (
          remaining.length === 0 &&
          (activeTab === 'notes' ||
            activeTab === 'quiz' ||
            activeTab === 'climb' ||
            activeTab === 'mountain-climb')
        ) {
          setActiveTab('library');
        }
      }
    } catch (err: any) {
      setActionError(
        formatUserError(err, 'Could not delete this chapter. Please check your connection and try again.')
      );
    } finally {
      setDeletingCourseId(null);
    }
  }

  const pendingRequestsCount = chapterRequests.filter((r) => r.status === 'pending').length;
  const pendingReportsCount = contentReports.filter((r) => r.status === 'pending').length;
  const totalAdminInboxPendingCount = pendingRequestsCount + pendingReportsCount;

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    fullLabel: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'library',
      label: 'Library',
      fullLabel: 'Library',
      icon: isNewUi ? (
        <SoftLibraryIcon size={18} className="w-[18px] h-[18px] shrink-0" />
      ) : (
        <BookOpen className="w-4 h-4 shrink-0" />
      ),
    },
    {
      id: 'notes',
      label: 'Notes',
      fullLabel: 'Notes',
      icon: isNewUi ? (
        <SoftNotesIcon size={18} className="w-[18px] h-[18px] shrink-0" />
      ) : (
        <FileText className="w-4 h-4 shrink-0" />
      ),
    },
    {
      id: 'quiz',
      label: 'Quiz',
      fullLabel: 'Quiz',
      icon: isNewUi ? (
        <SoftQuizIcon size={18} className="w-[18px] h-[18px] shrink-0" />
      ) : (
        <Zap className="w-4 h-4 shrink-0" />
      ),
    },
    {
      id: 'climb',
      label: 'Climb',
      fullLabel: 'Climb',
      icon: isNewUi ? (
        <SoftClimbIcon size={18} className="w-[18px] h-[18px] shrink-0" />
      ) : (
        <Compass className="w-4 h-4 shrink-0" />
      ),
    },
    {
      id: 'flashcards',
      label: `Cards (${dueCount})`,
      fullLabel: `Cards (${dueCount})`,
      icon: isNewUi ? (
        <FlashcardDeckIcon size={18} className="w-[18px] h-[18px] shrink-0" />
      ) : (
        <Layers className="w-4 h-4 shrink-0" />
      ),
      badge: dueCount,
    },
    {
      id: 'mountain-climb',
      label: 'Mountain Climb',
      fullLabel: 'Mountain Climb',
      icon: isNewUi ? (
        <SoftMountainIcon size={18} className="w-[18px] h-[18px] shrink-0" />
      ) : (
        <Mountain className="w-4 h-4 shrink-0" />
      ),
    },
    {
      id: 'leaderboard',
      label: 'Ranks',
      fullLabel: 'Ranks',
      icon: isNewUi ? (
        <SoftRanksIcon size={18} className="w-[18px] h-[18px] shrink-0" />
      ) : (
        <Trophy className="w-4 h-4 shrink-0" />
      ),
    },
    {
      id: 'shop',
      label: 'Shop',
      fullLabel: 'Shop',
      icon: isNewUi ? (
        <SoftShopIcon size={18} className="w-[18px] h-[18px] shrink-0" />
      ) : (
        <ShoppingBag className="w-4 h-4 shrink-0" />
      ),
    },
    {
      id: 'settings',
      label: 'Settings',
      fullLabel: 'Settings',
      icon: isNewUi ? (
        <SoftSettingsIcon size={18} className="w-[18px] h-[18px] shrink-0" />
      ) : (
        <Settings className="w-4 h-4 shrink-0" />
      ),
    },
  ];

  const handleOpenUploadForActiveFolder = () => {
    setUploadPrefilledSubject(activeFolder?.subject || '');
    setUploadPrefilledFolderId(resolvedLibraryFolderId || null);
    setUploadPrefilledFile(null);
    setFulfillingRequestId(null);
    setUploadModalOpen(true);
    setUploadMinimized(false);
  };

  // Fit threshold: PC / wide devices that fit Icon + Text show both at top;
  // narrower devices that cannot fit all 8 Icon + Text items fall back to crisp icon-only buttons.
  const canFitNavText = headerWidth >= (isAdmin ? 1140 : 990);
  const canFitTopNavIcons = headerWidth >= (isAdmin ? 760 : 620);

  const renderWorkspaceStageContent = () => (
    <>
        {actionError && (
          <div className="mb-6 flex items-center justify-between gap-3 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="p-1 text-rose-500 hover:text-rose-800 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {streakFrozenNotice && (
          <div className="mb-6 flex items-center justify-between gap-3 p-4 rounded-xl bg-sky-50 border border-sky-200 text-sm text-sky-900">
            <div className="flex items-center gap-2.5">
              <Snowflake className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                Your <strong>{streakFrozenNotice.streakDays}-day streak</strong> was protected by{' '}
                {streakFrozenNotice.amuletsConsumed > 0 && streakFrozenNotice.freezesConsumed > 0
                  ? `${streakFrozenNotice.amuletsConsumed} Weekend Amulet & ${streakFrozenNotice.freezesConsumed} Streak Freeze`
                  : streakFrozenNotice.amuletsConsumed > 0
                  ? `${streakFrozenNotice.amuletsConsumed} Weekend Amulet (${streakFrozenNotice.weekendProtectedDays} weekend day${streakFrozenNotice.weekendProtectedDays === 1 ? '' : 's'})`
                  : `${streakFrozenNotice.freezesConsumed} Streak Freeze`}
                !
              </span>
            </div>
            <button
              type="button"
              onClick={() => setStreakFrozenNotice(null)}
              className="p-1 text-sky-600 hover:text-sky-900 cursor-pointer"
              aria-label="Dismiss streak notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeTab === 'library' && (
          <div className="space-y-6">
            {resolvedUi === 'tv' ? (
              <TvLibraryHeroBanner
                selectedCourse={selectedCourse}
                coursesCount={courses.length}
                dueCount={dueCount}
                streakDays={effectiveProfile.streakDays || 0}
                isAdmin={isAdmin}
                christmasActive={isChristmasActive}
                newYearActive={isNewYearActive}
                onLaunchTab={(tab) => setActiveTab(tab)}
                onOpenYearOverview={() => setYearOverviewOpen(true)}
              />
            ) : resolvedUi === 'mobile' ? (
              <section
                className={`relative overflow-hidden p-4 shadow-2xs space-y-3 ${
                  isNewYearActive
                    ? isNewUi
                      ? 'bg-gradient-to-br from-[#FFFDF4] via-[#FEF9E7] to-[#EEF4FA] border-2 border-b-4 border-amber-300/90 rounded-3xl'
                      : 'bg-gradient-to-br from-[#FFFDF4] via-[#FEF9E7] to-[#EEF4FA] border border-amber-300 rounded-2xl'
                    : isChristmasActive
                    ? isNewUi
                      ? 'christmas-card-hero border-2 border-b-4 border-emerald-300/90 rounded-3xl'
                      : 'christmas-card-hero border border-emerald-300 rounded-2xl'
                    : isNewUi
                    ? 'bg-white border-2 border-b-4 border-stone-200/90 rounded-3xl'
                    : 'bg-white border border-slate-200 rounded-2xl'
                }`}
              >
                {isNewYearActive ? (
                  <NewYearCardOrnaments variant="hero" />
                ) : isChristmasActive ? (
                  <ChristmasCardOrnaments variant="hero" />
                ) : null}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-mono font-semibold text-emerald-700 uppercase tracking-wide">
                      {isAdmin ? 'Curator Library' : 'Study Library'} · {courses.length} Chapters
                    </p>
                    <h1 className="font-display text-lg font-bold text-slate-900 mt-0.5 leading-snug">
                      {selectedCourse ? selectedCourse.title : 'Pick a chapter below'}
                    </h1>
                  </div>
                  {!isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMandatoryAcademicPrompt(false);
                        setAcademicModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        {effectiveProfile.studentClass || effectiveProfile.studentBoard || 'Board'}
                      </span>
                    </button>
                  )}
                </div>

                {selectedCourse && (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('climb')}
                      className="min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Compass className="w-4 h-4" />
                      <span>Climb</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('notes')}
                      className="min-h-[44px] rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-emerald-700" />
                      <span>Notes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('mountain-climb')}
                      className="min-h-[44px] rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Mountain className="w-4 h-4 text-sky-400" />
                      <span>Summit</span>
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {dueCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('flashcards')}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-bold text-sky-900 bg-sky-50 border border-sky-200 rounded-xl cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-sky-600" />
                      <span>{dueCount} Due Cards</span>
                    </button>
                  )}
                  {summitAchievements.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowManualSummitPopup(true)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl cursor-pointer"
                    >
                      <Trophy className="w-3.5 h-3.5 text-amber-600" />
                      <span>Summits ({summitAchievements.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setYearOverviewOpen(true)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                    <span>2026 Overview</span>
                  </button>
                  {isNewYear2027Unlocked() && !effectiveProfile.newYear2027Claimed && (
                    <button
                      type="button"
                      onClick={() => setNewYearModalOpen(true)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-bold text-slate-950 bg-amber-400 rounded-xl cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-900" />
                      <span>2027 Reward</span>
                    </button>
                  )}
                </div>
              </section>
            ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div
                className={`relative overflow-hidden p-6 sm:p-8 flex flex-col justify-between transition-all ${
                  isNewYearActive
                    ? isNewUi
                      ? 'lg:col-span-7 bg-gradient-to-br from-[#FFFDF4] via-[#FEF9E7] to-[#EEF4FA] border-2 border-b-4 border-amber-300/90 rounded-3xl shadow-sm'
                      : 'lg:col-span-7 bg-gradient-to-br from-[#FFFDF4] via-[#FEF9E7] to-[#EEF4FA] border border-amber-300 rounded-2xl shadow-xs'
                    : isChristmasActive
                    ? isNewUi
                      ? 'lg:col-span-7 christmas-card-hero border-2 border-b-4 border-emerald-300/90 rounded-3xl shadow-sm'
                      : 'lg:col-span-7 christmas-card-hero border border-emerald-300 rounded-2xl shadow-xs'
                    : isNewUi
                    ? 'lg:col-span-7 bg-white/95 border-2 border-b-4 border-stone-200/90 rounded-3xl shadow-sm'
                    : 'lg:col-span-7 bg-white border border-slate-200 rounded-2xl'
                }`}
              >
                {isNewYearActive ? (
                  <NewYearCardOrnaments variant="hero" />
                ) : isChristmasActive ? (
                  <ChristmasCardOrnaments variant="hero" />
                ) : null}
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono text-emerald-700 font-semibold mb-1.5">
                    {isAdmin ? (
                      <>
                        <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                        <span>CURATOR WORKSPACE · {effectiveProfile.displayName.toUpperCase()}</span>
                      </>
                    ) : (
                      <>
                        <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                        <span>STUDENT WORKSPACE · STUDY LIBRARY</span>
                      </>
                    )}
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                    {isAdmin
                      ? 'Manage Chapters, Folders & Mastery Climbs'
                      : 'Explore Chapters, Climbs & Flashcards'}
                  </h1>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-xl">
                    {isAdmin
                      ? 'Upload textbook PDFs, organize subject folders, review student chapter requests, and manage published chapters.'
                      : 'Browse subject folders, review notes, challenge yourself on Mountain Climb, or request a new chapter with an optional PDF.'}
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  {isAdmin ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadPrefilledSubject(activeFolder?.subject || '');
                          setUploadPrefilledFolderId(resolvedLibraryFolderId || null);
                          setUploadPrefilledFile(null);
                          setFulfillingRequestId(null);
                          setUploadModalOpen(true);
                          setUploadMinimized(false);
                        }}
                        className={
                          isNewUi
                            ? 'inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-2xl border-b-4 border-emerald-700 active:translate-y-1 active:border-b-0 transition-all shadow-xs cursor-pointer'
                            : 'inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer'
                        }
                      >
                        <UploadCloud className="w-4 h-4" />
                        Upload Textbook PDF
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFolderModalState({
                            mode: 'create',
                            initialName: '',
                            initialDescription: '',
                            initialFolderRole: 'general',
                            courseCount: 0,
                          })
                        }
                        className={
                          isNewUi
                            ? 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-700 bg-white hover:bg-slate-50 rounded-2xl border-2 border-b-4 border-slate-200 hover:border-slate-300 active:translate-y-1 active:border-b-2 transition-all shadow-xs cursor-pointer'
                            : 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-xl border border-slate-200 transition-colors cursor-pointer'
                        }
                      >
                        <FolderPlus className="w-4 h-4" />
                        New Folder
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminRequestsModalOpen(true)}
                        className={
                          isNewUi
                            ? 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-amber-900 bg-amber-50 hover:bg-amber-100/90 rounded-2xl border-2 border-b-4 border-amber-300 active:translate-y-1 active:border-b-2 transition-all shadow-xs cursor-pointer'
                            : 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-xl border border-amber-200 transition-colors cursor-pointer'
                        }
                      >
                        <Inbox className="w-4 h-4 text-amber-600" />
                        Admin Inbox ({totalAdminInboxPendingCount})
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setRequestModalOpen(true)}
                        className={
                          isNewUi
                            ? 'inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-2xl border-b-4 border-emerald-700 active:translate-y-1 active:border-b-0 transition-all shadow-xs cursor-pointer'
                            : 'inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer'
                        }
                      >
                        <Send className="w-4 h-4" />
                        Request a Chapter
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMandatoryAcademicPrompt(false);
                          setAcademicModalOpen(true);
                        }}
                        className={
                          isNewUi
                            ? 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-700 bg-white hover:bg-slate-50 border-2 border-b-4 border-slate-200 hover:border-slate-300 rounded-2xl active:translate-y-1 active:border-b-2 transition-all shadow-xs cursor-pointer'
                            : 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer'
                        }
                      >
                        <GraduationCap className="w-4 h-4 text-emerald-700" />
                        <span>
                          {effectiveProfile.studentBoard
                            ? `${effectiveProfile.studentBoard}${
                                effectiveProfile.studentClass
                                  ? ` · ${effectiveProfile.studentClass}`
                                  : ''
                              }`
                            : 'Set Board & Class'}
                        </span>
                      </button>
                    </>
                  )}
                  {dueCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('flashcards')}
                      className={
                        isNewUi
                          ? 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-sky-900 bg-sky-50 hover:bg-sky-100/90 border-2 border-b-4 border-sky-300 rounded-2xl active:translate-y-1 active:border-b-2 transition-all shadow-xs cursor-pointer'
                          : 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors cursor-pointer'
                      }
                    >
                      {isNewUi ? (
                        <FlashcardDeckIcon size={18} className="w-[18px] h-[18px] shrink-0" />
                      ) : (
                        <Layers className="w-4 h-4" />
                      )}
                      Review {dueCount} Due Cards
                    </button>
                  )}
                  {summitAchievements.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowManualSummitPopup(true)}
                      className={
                        isNewUi
                          ? 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-amber-900 bg-amber-50 hover:bg-amber-100/90 border-2 border-b-4 border-amber-300 rounded-2xl active:translate-y-1 active:border-b-2 transition-all shadow-xs cursor-pointer'
                          : 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition-colors cursor-pointer'
                      }
                    >
                      <Trophy className="w-4 h-4 text-amber-600" />
                      Recent Summits ({summitAchievements.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setYearOverviewOpen(true)}
                    className={
                      isNewUi
                        ? 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-2xl border-b-4 border-slate-950 active:translate-y-1 active:border-b-0 transition-all shadow-xs whitespace-nowrap shrink-0 cursor-pointer'
                        : 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer'
                    }
                  >
                    <Calendar className="w-4 h-4 text-emerald-400" />
                    <span>2026 Year Overview</span>
                  </button>
                  {isNewYear2027Unlocked() && !effectiveProfile.newYear2027Claimed && (
                    <button
                      type="button"
                      onClick={() => setNewYearModalOpen(true)}
                      className={
                        isNewUi
                          ? 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-2xl border-2 border-b-4 border-amber-600 active:translate-y-1 active:border-b-2 transition-all shadow-xs whitespace-nowrap shrink-0 cursor-pointer'
                          : 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 border border-amber-500 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer'
                      }
                    >
                      <Zap className="w-4 h-4 text-amber-900" />
                      <span>Happy New Year 2027 · Claim Reward</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-center">
                <MascotOllie
                  mood={effectiveProfile.streakDays > 0 ? 'streak' : 'idle'}
                  message={
                    courses.length === 0
                      ? isAdmin
                        ? 'Welcome! Upload your first textbook PDF or create a folder to publish study chapters for learners.'
                        : 'Welcome to Alpinova™! Use Request a Chapter anytime if you want a specific topic added to your library.'
                      : dueCount > 0
                      ? `You have ${dueCount} spaced repetition flashcards ready for review today, plus ${courses.length} chapter${courses.length > 1 ? 's' : ''} in the library!`
                      : 'All flashcards are caught up! Pick a chapter below or try a Mountain Climb expedition.'
                  }
                  courseTitle={selectedCourse?.title}
                  courseContext={selectedCourse?.summary?.overview}
                  christmasActive={isChristmasActive}
                />
              </div>
            </div>
            )}

            {/* Your Strengths and Weaknesses entry section (opens dedicated page hidden from top nav) */}
            {courses.length > 0 && (() => {
              const gradeMatch = resolveCoursesForStudentGrade(
                courses,
                visibleFolders,
                effectiveProfile.studentClass,
                effectiveProfile.studentBoard,
                false
              );
              const previewCourses =
                gradeMatch.matchedCourses.length > 0 ? gradeMatch.matchedCourses : courses;
              const preview = computeStrengthsReport(
                previewCourses,
                visibleFolders,
                activeFlashcards,
                courseDiagnostics
              );
              const { strongest, needsPractice, weakest } = getTopThreeSummary(
                preview.subjects
              );
              const topThree = [
                {
                  label: 'Strongest',
                  item: strongest,
                  icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />,
                  boxClass: 'bg-emerald-50/70 border-emerald-200/80',
                  labelClass: 'text-emerald-700',
                },
                {
                  label: 'Needs Practice',
                  item: needsPractice,
                  icon: <Target className="w-4 h-4 text-amber-600 shrink-0" />,
                  boxClass: 'bg-amber-50/70 border-amber-200/80',
                  labelClass: 'text-amber-700',
                },
                {
                  label: 'Weakest',
                  item: weakest,
                  icon: <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />,
                  boxClass: 'bg-rose-50/70 border-rose-200/80',
                  labelClass: 'text-rose-700',
                },
              ];
              return (
                <section
                  className={
                    isNewUi
                      ? 'bg-white/95 border border-stone-200/90 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4'
                      : 'bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4'
                  }
                >
                  <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                    Your Strengths and Weaknesses
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {topThree.map(({ label, item, icon, boxClass, labelClass }) => (
                      <div
                        key={label}
                        className={`rounded-xl border px-4 py-3 flex items-start gap-2.5 min-w-0 ${boxClass}`}
                      >
                        <div className="mt-0.5">{icon}</div>
                        <div className="min-w-0">
                          <div className={`text-xs font-semibold ${labelClass}`}>
                            {label}
                          </div>
                          <div className="text-sm font-bold text-slate-900 truncate tabular-nums">
                            {item ? `${item.subjectName} (${item.masteryScore}%)` : '—'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab('strengths')}
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Open Strengths &amp; Quizzes</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    {!effectiveProfile.studentClass && !isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMandatoryAcademicPrompt(false);
                          setAcademicModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <GraduationCap className="w-4 h-4 text-emerald-700" />
                        <span>Set Grade</span>
                      </button>
                    )}
                  </div>
                </section>
              );
            })()}

            {courses.length === 0 && subjectFolders.length === 0 ? (
              coursesLoading ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                  <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mx-auto mb-3" />
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Loading study chapters...
                  </h2>
                  <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
                    Fetching the library carefully for your device. This may take a few seconds on slower connections.
                  </p>
                </div>
              ) : coursesLoadError ? (
                <div className="bg-white border border-amber-200 rounded-2xl p-10 text-center">
                  <AlertCircle className="w-9 h-9 text-amber-600 mx-auto mb-3" />
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Couldn&apos;t load chapters yet
                  </h2>
                  <p className="text-sm text-slate-600 mt-1.5 max-w-md mx-auto">
                    {coursesLoadError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRetryLoadChapters()}
                    className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-colors cursor-pointer"
                  >
                    <Loader2 className={`w-4 h-4 ${coursesLoading ? 'animate-spin' : 'hidden'}`} />
                    Retry Loading Chapters
                  </button>
                </div>
              ) : (
                <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
                  <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    {isAdmin ? 'No chapters published yet' : 'No study chapters available yet'}
                  </h2>
                  <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
                    {isAdmin
                      ? 'Upload a PDF textbook chapter or paste study notes to publish the first study package and gamified climb.'
                      : 'Chapters will appear here as soon as they are published. Want a specific chapter? Submit a request with an optional PDF!'}
                  </p>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadPrefilledSubject('');
                        setUploadPrefilledFile(null);
                        setFulfillingRequestId(null);
                        setUploadModalOpen(true);
                        setUploadMinimized(false);
                      }}
                      className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Create First Chapter
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRequestModalOpen(true)}
                      className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-colors cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      Request a Chapter
                    </button>
                  )}
                </div>
              )
            ) : resolvedUi === 'pc' && isAdmin && adminExplorerMode === 'explorer' ? (
              <WindowsExplorerLibrary
                folders={visibleFolders}
                courses={courses}
                isAdmin={isAdmin}
                adminCourseMetaMap={isAdmin ? adminCourseMetaMap : undefined}
                christmasActive={isChristmasActive}
                newYearActive={isNewYearActive}
                adminViewMode={adminExplorerMode}
                onChangeAdminViewMode={handleChangeAdminExplorerMode}
                initialFolderId={resolvedLibraryFolderId}
                onFolderChange={handleLibraryFolderChange}
                selectedCourseId={selectedCourseId}
                onSelectCourse={setSelectedCourseId}
                onLaunchClimb={(courseId) => {
                  setSelectedCourseId(courseId);
                  setActiveTab('climb');
                }}
                onLaunchQuiz={(courseId) => {
                  setSelectedCourseId(courseId);
                  setActiveTab('quiz');
                }}
                onLaunchNotes={(courseId) => {
                  setSelectedCourseId(courseId);
                  setActiveTab('notes');
                }}
                onLaunchCards={(courseId) => {
                  setSelectedCourseId(courseId);
                  setActiveTab('flashcards');
                }}
                onEditCourse={(course) => setEditingCourse(course)}
                onDeleteCourse={(courseId) => handleDeleteCourse(courseId)}
                onCreateFolder={(parentId, parentFolderName) => {
                  const parentFolderObj = parentId
                    ? sharedFolders.find((f) => f.id === parentId)
                    : null;
                  setFolderModalState({
                    mode: 'create',
                    initialName: '',
                    initialDescription: '',
                    initialIsReleased: parentFolderObj?.isReleased !== false,
                    courseCount: 0,
                    parentId: parentId || null,
                    parentFolderName,
                  });
                }}
                onEditFolder={(folder, courseCount) => {
                  setFolderModalState({
                    mode: 'edit',
                    folderId: folder.id,
                    initialName: folder.name,
                    initialDescription: folder.description || '',
                    initialFolderRole: folder.folderRole || 'general',
                    initialBannerText: folder.bannerText || '',
                    initialBannerColor: folder.bannerColor || 'rose',
                    initialIsReleased: folder.isReleased !== false,
                    courseCount,
                    parentId: folder.parentId || null,
                  });
                }}
                onDeleteFolder={(folder, coursesInside) => {
                  handleDeleteFolder({
                    key: folder.name.toLowerCase(),
                    folderId: folder.id,
                    subject: folder.name,
                    courses: coursesInside,
                  });
                }}
                onOpenUpload={(prefilledSubject, prefilledFolderId) => {
                  setUploadPrefilledSubject(prefilledSubject || '');
                  setUploadPrefilledFolderId(prefilledFolderId || null);
                  setUploadPrefilledFile(null);
                  setFulfillingRequestId(null);
                  setUploadModalOpen(true);
                  setUploadMinimized(false);
                }}
                onToggleFolderRelease={handleToggleFolderRelease}
                onToggleCourseRelease={handleToggleCourseRelease}
                onOpenRequests={() => setAdminRequestsModalOpen(true)}
                onRequestChapter={() => setRequestModalOpen(true)}
                pendingRequestsCount={totalAdminInboxPendingCount}
                onReloadLibrary={handleReloadLibrary}
                isReloadingLibrary={isReloadingLibrary}
                lastSyncedAt={lastLibrarySyncAt}
                onMoveCourseToFolder={async (courseId, targetFolderId, targetFolderName, newOrder) => {
                  if (!isAdmin || !authUser) return;
                  await moveCourseToFolder(courseId, targetFolderId, targetFolderName, newOrder);
                }}
                onMoveOrNestFolder={async (folderId, newParentId, newOrder) => {
                  if (!isAdmin || !authUser) return;
                  await moveOrNestFolder(folderId, newParentId, newOrder, sharedFolders);
                }}
                onReorderFolders={async (items) => {
                  if (!isAdmin || !authUser) return;
                  await reorderFolders(items);
                }}
                onReorderCourses={async (items) => {
                  if (!isAdmin || !authUser) return;
                  await reorderCourses(items);
                }}
              />
            ) : (
              <NormalLibraryView
                folders={visibleFolders}
                courses={courses}
                isAdmin={isAdmin}
                adminCourseMetaMap={isAdmin ? adminCourseMetaMap : undefined}
                christmasActive={isChristmasActive}
                newYearActive={isNewYearActive}
                adminViewMode={adminExplorerMode}
                onChangeAdminViewMode={handleChangeAdminExplorerMode}
                initialFolderId={resolvedLibraryFolderId}
                initialLegacyKey={resolvedLegacyFolderKey}
                onFolderChange={handleLibraryFolderChange}
                selectedCourseId={selectedCourseId}
                onSelectCourse={setSelectedCourseId}
                onLaunchClimb={(courseId) => {
                  setSelectedCourseId(courseId);
                  setActiveTab('climb');
                }}
                onLaunchQuiz={(courseId) => {
                  setSelectedCourseId(courseId);
                  setActiveTab('quiz');
                }}
                onLaunchNotes={(courseId) => {
                  setSelectedCourseId(courseId);
                  setActiveTab('notes');
                }}
                onLaunchCards={(courseId) => {
                  setSelectedCourseId(courseId);
                  setActiveTab('flashcards');
                }}
                onEditCourse={(course) => setEditingCourse(course)}
                onDeleteCourse={(courseId) => handleDeleteCourse(courseId)}
                onCreateFolder={(parentId, parentFolderName) => {
                  const parentFolderObj = parentId
                    ? sharedFolders.find((f) => f.id === parentId)
                    : null;
                  setFolderModalState({
                    mode: 'create',
                    initialName: '',
                    initialDescription: '',
                    initialIsReleased: parentFolderObj?.isReleased !== false,
                    courseCount: 0,
                    parentId: parentId || null,
                    parentFolderName,
                  });
                }}
                onEditFolder={(folder, courseCount) => {
                  setFolderModalState({
                    mode: 'edit',
                    folderId: folder.id,
                    initialName: folder.name,
                    initialDescription: folder.description || '',
                    initialFolderRole: folder.folderRole || 'general',
                    initialBannerText: folder.bannerText || '',
                    initialBannerColor: folder.bannerColor || 'rose',
                    initialIsReleased: folder.isReleased !== false,
                    courseCount,
                    parentId: folder.parentId || null,
                  });
                }}
                onDeleteFolder={(folder) => handleDeleteFolder(folder)}
                onOpenUpload={(prefilledSubject, prefilledFolderId) => {
                  setUploadPrefilledSubject(prefilledSubject || '');
                  setUploadPrefilledFolderId(prefilledFolderId || null);
                  setUploadPrefilledFile(null);
                  setFulfillingRequestId(null);
                  setUploadModalOpen(true);
                  setUploadMinimized(false);
                }}
                onToggleFolderRelease={isAdmin ? handleToggleFolderRelease : undefined}
                onToggleCourseRelease={isAdmin ? handleToggleCourseRelease : undefined}
                onRequestChapter={() => setRequestModalOpen(true)}
                onReloadLibrary={handleReloadLibrary}
                isReloadingLibrary={isReloadingLibrary}
                lastSyncedAt={lastLibrarySyncAt}
              />
            )}
          </div>
        )}

        {activeTab === 'notes' &&
          (selectedCourse ? (
            <NotesView
              key={selectedCourse.id}
              course={selectedCourse}
              profile={effectiveProfile}
              isAdmin={isAdmin}
              generationMeta={isAdmin ? adminCourseMetaMap[selectedCourse.id] : undefined}
              onActivateDoubleRations={handleActivateDoubleRations}
              onConsumeCompassClue={handleConsumeCompassClue}
              onSaveQuizScore={handleSaveQuizScore}
              onSwitchToClimb={() => setActiveTab('climb')}
              onSwitchToFlashcards={() => setActiveTab('flashcards')}
              onOpenCallOllie={(c) => {
                setActiveCallCourse(c);
                if (typeof window !== 'undefined') window.scrollTo(0, 0);
              }}
              onEditAiContent={(target) => setEditAiTargetState({ target })}
              onReportAiContent={(target) => setReportAiTarget(target)}
            />
          ) : (
            <EmptyCourseFallback
              isAdmin={isAdmin}
              onUpload={() => {
                setUploadPrefilledSubject('');
                setUploadPrefilledFile(null);
                setFulfillingRequestId(null);
                setUploadModalOpen(true);
                setUploadMinimized(false);
              }}
              onGoToLibrary={() => setActiveTab('library')}
              onRequestChapter={() => setRequestModalOpen(true)}
            />
          ))}

        {activeTab === 'quiz' &&
          (selectedCourse && authUser ? (
            <ChapterQuizArenaView
              key={selectedCourse.id}
              uid={authUser.uid}
              authUser={authUser}
              profile={effectiveProfile}
              isAdmin={isAdmin}
              displayName={effectiveProfile.displayName}
              courses={courses}
              selectedCourse={selectedCourse}
              onSelectCourse={(courseId) => setSelectedCourseId(courseId)}
              customQuizzes={customQuizzes}
              sharedQuizzes={sharedQuizzes}
              coinsBalance={effectiveProfile.coins ?? STARTER_TRAIL_COINS}
              onAdjustCoins={handleAdjustCoins}
              onActivateDoubleRations={handleActivateDoubleRations}
              onConsumeCompassClue={handleConsumeCompassClue}
              onRecordActiveStudySeconds={handleRecordActiveStudySeconds}
              onSaveQuizScore={handleSaveQuizScore}
              onEditAiContent={(target) => setEditAiTargetState({ target })}
              onReportAiContent={(target) => setReportAiTarget(target)}
              onOpenStandaloneJoin={(code) => {
                if (typeof window !== 'undefined') {
                  try {
                    window.history.pushState(
                      {},
                      '',
                      code ? `/quiz/join/${encodeURIComponent(code)}` : '/quiz/join'
                    );
                  } catch {}
                }
                setInitialQuizJoinCode(code || '');
                setIsQuizJoinRoute(true);
              }}
            />
          ) : (
            <EmptyCourseFallback
              isAdmin={isAdmin}
              onUpload={() => {
                setUploadPrefilledSubject('');
                setUploadPrefilledFile(null);
                setFulfillingRequestId(null);
                setUploadModalOpen(true);
                setUploadMinimized(false);
              }}
              onGoToLibrary={() => setActiveTab('library')}
              onRequestChapter={() => setRequestModalOpen(true)}
            />
          ))}

        {activeTab === 'climb' &&
          (selectedCourse ? (
            <GamifiedClimbView
              key={selectedCourse.id}
              course={selectedCourse}
              profile={effectiveProfile}
              isAdmin={isAdmin}
              userId={authUser?.uid}
              defaultPersonName={effectiveProfile.displayName}
              onActivateDoubleRations={handleActivateDoubleRations}
              onConsumeCompassClue={handleConsumeCompassClue}
              onRecordActiveStudySeconds={handleRecordActiveStudySeconds}
              onCompleteLesson={handleCompleteLesson}
              onSwitchToNotes={() => setActiveTab('notes')}
              onOpenCallOllie={(c) => {
                setActiveCallCourse(c);
                if (typeof window !== 'undefined') window.scrollTo(0, 0);
              }}
              onEditAiContent={(target) => setEditAiTargetState({ target })}
              onReportAiContent={(target) => setReportAiTarget(target)}
            />
          ) : (
            <EmptyCourseFallback
              isAdmin={isAdmin}
              onUpload={() => {
                setUploadPrefilledSubject('');
                setUploadPrefilledFile(null);
                setFulfillingRequestId(null);
                setUploadModalOpen(true);
                setUploadMinimized(false);
              }}
              onGoToLibrary={() => setActiveTab('library')}
              onRequestChapter={() => setRequestModalOpen(true)}
            />
          ))}

        {activeTab === 'flashcards' && (
          <FlashcardsSpacedView
            courses={courses}
            selectedCourseId={selectedCourse?.id || null}
            flashcards={activeFlashcards}
            profile={effectiveProfile}
            onRecordActiveStudySeconds={handleRecordActiveStudySeconds}
            onReviewCard={handleReviewCard}
            isAdmin={isAdmin}
            onEditAiContent={(target) => setEditAiTargetState({ target })}
            onReportAiContent={(target) => setReportAiTarget(target)}
          />
        )}

        {activeTab === 'mountain-climb' &&
          (selectedCourse ? (
            <MountainClimbQuiz
              key={selectedCourse.id}
              course={selectedCourse}
              profile={effectiveProfile}
              isAdmin={isAdmin}
              isChapterCompleted={isCourseCompletedForDayTime(selectedCourse)}
              canUploadQuestions={isAdmin}
              userId={authUser?.uid}
              defaultPersonName={effectiveProfile.displayName}
              coinsBalance={effectiveProfile.coins ?? STARTER_TRAIL_COINS}
              studentBoard={effectiveProfile.studentBoard}
              studentClass={effectiveProfile.studentClass}
              studentCountry={effectiveProfile.studentCountry}
              studentSchool={effectiveProfile.studentSchool}
              onOpenAcademicProfile={() => {
                setIsMandatoryAcademicPrompt(false);
                setAcademicModalOpen(true);
              }}
              onReportAiContent={(target) => setReportAiTarget(target)}
              onAdjustCoins={handleAdjustCoins}
              onActivateDoubleRations={handleActivateDoubleRations}
              onRecordActiveStudySeconds={handleRecordActiveStudySeconds}
              onSaveQuizScore={handleSaveQuizScore}
              onExitFullscreen={() => setActiveTab('library')}
            />
          ) : (
            <EmptyCourseFallback
              isAdmin={isAdmin}
              onUpload={() => {
                setUploadPrefilledSubject('');
                setUploadPrefilledFile(null);
                setFulfillingRequestId(null);
                setUploadModalOpen(true);
                setUploadMinimized(false);
              }}
              onGoToLibrary={() => setActiveTab('library')}
              onRequestChapter={() => setRequestModalOpen(true)}
            />
          ))}

        {activeTab === 'leaderboard' && (
          <LeaderboardStreakView
            profile={effectiveProfile}
            leaderboard={leaderboard}
            isAdmin={isAdmin}
            leagueOutcome={leagueRolloverNotice}
            onDismissLeagueOutcome={() => setLeagueRolloverNotice(null)}
            onUpdateDailyGoal={handleUpdateDailyGoal}
            onStartStudying={() => setActiveTab(selectedCourse ? 'climb' : 'library')}
          />
        )}

        {activeTab === 'shop' && authUser && (
          <ShopView
            uid={authUser.uid}
            profile={effectiveProfile}
            onProfileUpdated={(updated) => setProfile(updated)}
            onNavigateTab={(tab) => setActiveTab(tab as WorkspaceTab)}
            onOpenNewYearCelebration={() => setNewYearModalOpen(true)}
            onChristmasOffersProximityChange={onShopChristmasProximityChange}
          />
        )}

        {activeTab === 'settings' && authUser && (
          <SettingsView
            user={authUser}
            profile={effectiveProfile}
            coursesCount={courses.length}
            flashcardsCount={activeFlashcards.length}
            onUpdateDailyGoal={handleUpdateDailyGoal}
            onUpdateAcademicProfile={handleSaveAcademicProfile}
            onOpenTransfer={() => setTransferModalOpen(true)}
            onOpenAdminQuotas={isAdmin ? () => setAdminQuotaModalOpen(true) : undefined}
            onProfileRestored={(restored) => setProfile(restored)}
            onSignOut={handleSignOut}
          />
        )}

        {activeTab === 'strengths' && authUser && (
          <StrengthsWeaknessesView
            profile={effectiveProfile}
            courses={courses}
            folders={visibleFolders}
            flashcards={activeFlashcards}
            diagnosticsMap={courseDiagnostics}
            isAdmin={isAdmin}
            isNewUi={isNewUi}
            isSyncingDiagnostics={isSyncingDiagnostics}
            onRefreshDiagnostics={handleRefreshDiagnostics}
            onSaveDiagnosticResults={handleSaveDiagnosticResults}
            onBackToLibrary={() => setActiveTab('library')}
            onOpenAcademicModal={() => {
              setIsMandatoryAcademicPrompt(false);
              setAcademicModalOpen(true);
            }}
            onOpenCourseNotes={(courseId) => {
              setSelectedCourseId(courseId);
              setActiveTab('notes');
            }}
            onOpenCourseClimb={(courseId) => {
              setSelectedCourseId(courseId);
              setActiveTab('climb');
            }}
          />
        )}
      </>
  );

  const renderPcDesktopShell = () => (
    <div className={`min-h-screen flex flex-col transition-colors duration-200 ${isNewUi ? 'bg-[#FAF9F5] text-slate-800' : 'bg-slate-50 text-slate-900'}`}>
      {/* Top Bar Contract: Zone 1 (Wordmark) — Zone 2 (Navigation links) — Zone 3 (Primary CTA) */}
      <header className={`sticky top-0 z-30 backdrop-blur border-b transition-colors ${
        isNewUi ? 'bg-[#FAF9F5]/90 border-stone-200/80 shadow-xs' : 'bg-white/95 border-slate-200'
      }`}>
        <div
          ref={headerInnerRef}
          className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 sm:gap-6"
        >
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className="whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
            aria-label="Alpinova Home"
          >
            <AppLogo size="sm" showWordmark={true} />
          </button>

          {canFitTopNavIcons && (
            <nav
              aria-label="Primary Navigation"
              className={`flex items-center text-xs xl:text-sm font-medium ${
                isNewUi ? 'gap-1 p-1 bg-stone-200/50 rounded-2xl' : canFitNavText ? 'gap-4' : 'gap-2'
              }`}
            >
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    title={item.fullLabel}
                    aria-label={item.fullLabel}
                    className={`relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      isNewUi
                        ? `${canFitNavText ? 'px-2.5 py-1.5' : 'p-2'} rounded-xl ${
                            isActive
                              ? 'bg-white text-emerald-800 font-semibold shadow-xs'
                              : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100/60'
                          }`
                        : `${canFitNavText ? 'pb-0.5' : 'p-1.5 rounded-lg'} ${
                            isActive
                              ? canFitNavText
                                ? 'text-emerald-700 font-semibold border-b-2 border-emerald-600'
                                : 'bg-emerald-50 text-emerald-700 font-semibold'
                              : canFitNavText
                              ? 'text-slate-600 hover:text-slate-900'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                          }`
                    }`}
                  >
                    {item.icon}
                    {canFitNavText ? (
                      <span>{item.label}</span>
                    ) : (
                      item.id === 'flashcards' &&
                      (item.badge ?? 0) > 0 && (
                        <span className=" -top-1 -right-1 absolute min-w-[16px] h-4 px-1 rounded-full bg-sky-600 text-white text-[10px] font-mono font-bold flex items-center justify-center leading-none">
                          {item.badge}
                        </span>
                      )
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => setAdminQuotaModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Check Firebase and Gemini quotas"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Quotas</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminRequestsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Admin Inbox (Requests & AI Reports)"
                >
                  <Inbox className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Inbox</span>
                  {totalAdminInboxPendingCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold text-white bg-amber-600 rounded-md">
                      {totalAdminInboxPendingCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleOpenUploadForActiveFolder}
                  className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Upload PDF</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setRequestModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Request Chapter</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Top Nav Strip when tablet/narrow PC cannot fit full row */}
        {!canFitTopNavIcons && (
          <nav
            aria-label="Mobile Navigation"
            className="px-3 pb-2.5 grid grid-cols-8 gap-1.5 border-t border-slate-100 pt-2"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  title={item.fullLabel}
                  aria-label={item.fullLabel}
                  className={`relative flex items-center justify-center h-9 rounded-xl transition-colors cursor-pointer ${
                    isNewUi
                      ? isActive
                        ? 'bg-white border-2 border-emerald-500 text-emerald-800 shadow-xs'
                        : 'bg-stone-200/60 border border-transparent text-stone-600 hover:text-stone-900 hover:bg-stone-200'
                      : isActive
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.icon}
                  {item.id === 'flashcards' && (item.badge ?? 0) > 0 && (
                    <span className=" -top-1 right-0.5 absolute min-w-[15px] h-[15px] px-1 rounded-full bg-sky-600 text-white text-[9px] font-mono font-bold flex items-center justify-center leading-none">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* Workspace Toolbar (Account Stats, Sync Status, Active Course Switcher) */}
      <div className="bg-slate-100/70 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {courses.length > 0 &&
              (activeTab === 'notes' ||
                activeTab === 'quiz' ||
                activeTab === 'climb' ||
                activeTab === 'mountain-climb') &&
              selectedCourse && (
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="course-select" className="text-slate-500 font-medium">
                  Chapter:
                </label>
                <select
                  id="course-select"
                  value={selectedCourse.id}
                  onChange={(e) => {
                    setSelectedCourseId(e.target.value);
                    setConfirmDeleteId(null);
                  }}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-900 max-w-[240px] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>

                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditingCourse(selectedCourse)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 border border-slate-200 bg-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      title={`Edit ${selectedCourse.title}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit File</span>
                    </button>

                    {confirmDeleteId === selectedCourse.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingCourseId === selectedCourse.id}
                          onClick={() => handleDeleteCourse(selectedCourse.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                        >
                          {deletingCourseId === selectedCourse.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : null}
                          {deletingCourseId === selectedCourse.id ? 'Deleting...' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          disabled={deletingCourseId === selectedCourse.id}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedCourse.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 bg-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        title={`Delete ${selectedCourse.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Chapter</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 text-slate-600">
              {isOnline && !fromCache ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Cloud Synced</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Offline Local Cache Active</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 tabular-nums">
            <button
              type="button"
              onClick={() => setActiveTab('leaderboard')}
              className={
                isNewUi
                  ? 'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-2xl bg-amber-50 hover:bg-amber-100/90 border-2 border-b-4 border-amber-300 active:translate-y-0.5 active:border-b-2 text-amber-950 font-fredoka text-sm transition-all shadow-2xs cursor-pointer'
                  : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-100/80 hover:bg-amber-100 border border-amber-200 text-amber-800 font-fredoka text-xs hover:underline cursor-pointer'
              }
              title="Daily Streak Momentum"
            >
              {isNewUi ? (
                <StreakFlameIcon size={20} animated className="w-5 h-5 shrink-0" />
              ) : (
                <Flame className="w-3.5 h-3.5" />
              )}
              <span>
                {isNewUi
                  ? effectiveProfile.streakDays || 0
                  : `${effectiveProfile.streakDays || 0}d Streak`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('shop')}
              title={`${CURRENCY_NAME}: Click to open Shop · Earn more by finishing quizzes · Spend on streak freezes`}
              className={
                isNewUi
                  ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-yellow-50 hover:bg-yellow-100/90 border-2 border-b-4 border-yellow-300 active:translate-y-0.5 active:border-b-2 text-yellow-950 font-fredoka text-sm transition-all shadow-2xs cursor-pointer'
                  : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-yellow-100/80 hover:bg-yellow-100 border border-yellow-300 text-yellow-800 font-fredoka text-xs hover:underline cursor-pointer'
              }
            >
              {isNewUi ? (
                <TrailCoinIcon size={18} animated className="w-[18px] h-[18px] shrink-0" />
              ) : (
                <Coins className="w-3.5 h-3.5 text-yellow-500" />
              )}
              <span>
                {(effectiveProfile.coins ?? STARTER_TRAIL_COINS).toLocaleString()}
                {isNewUi ? '' : ` ${CURRENCY_SHORT}`}
              </span>
              {doubleRationsStatus.isActive && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-md bg-amber-400/30 text-amber-950 text-[11px] font-bold">
                  2x · {doubleRationsStatus.remainingLabel}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('flashcards')}
              className={
                isNewUi
                  ? 'hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-sky-50 hover:bg-sky-100/90 border-2 border-b-4 border-sky-300 active:translate-y-0.5 active:border-b-2 text-sky-950 font-fredoka text-sm transition-all shadow-2xs cursor-pointer'
                  : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-sky-100/80 hover:bg-sky-100 border border-sky-200 text-sky-800 font-fredoka text-xs hover:underline cursor-pointer'
              }
              title="Spaced Repetition Flashcards"
            >
              {isNewUi ? (
                <FlashcardDeckIcon size={18} animated className="w-[18px] h-[18px] shrink-0" />
              ) : (
                <Layers className="w-3.5 h-3.5" />
              )}
              <span>{dueCount}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex items-center gap-1 font-sans font-medium cursor-pointer ${
                activeTab === 'settings'
                  ? 'text-emerald-700 font-semibold'
                  : 'text-slate-600 hover:text-emerald-700'
              }`}
              title="Account Settings and Account Deletion"
            >
              {isNewUi ? (
                <SoftSettingsIcon size={16} className="w-4 h-4 shrink-0" />
              ) : (
                <Settings className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Settings</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 font-sans font-medium cursor-pointer"
              title={`Signed in as ${effectiveProfile.displayName}`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
            <div className="tv-hide">
              <MobileDownloadButton variant="toolbar" />
            </div>
          </div>
        </div>
      </div>

      {/* Main Workspace Container */}
      <main
        className={`flex-1 w-full ${
          isSeasonalPageActive ? '' : 'max-w-7xl mx-auto px-4 sm:px-6 py-8'
        }`}
      >
        {isSeasonalPageActive ? (
          isNewYearActive ? (
            <NewYearMarginBuntingFrame className="min-h-full">
              <div className="max-w-7xl w-full mx-auto px-1 sm:px-2 py-3">
                {renderWorkspaceStageContent()}
              </div>
            </NewYearMarginBuntingFrame>
          ) : (
            <ChristmasMarginLightsFrame
              enableButtonSnow={activeTab === 'library'}
              className="min-h-full"
            >
              <div className="max-w-7xl w-full mx-auto px-1 sm:px-2 py-3">
                {renderWorkspaceStageContent()}
              </div>
            </ChristmasMarginLightsFrame>
          )
        ) : (
          renderWorkspaceStageContent()
        )}
      </main>

      <footer className="mt-auto border-t border-slate-200/80 bg-white/70 py-5 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-display font-bold text-slate-800 text-sm">Alpinova™</span>
            <span
              className="font-mono text-[11px] tabular-nums text-slate-500"
              title="Alpinova™ App Version"
            >
              {APP_VERSION_LABEL}
            </span>
            <span className="tv-hide font-mono text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
              Powered by Qustrium™
            </span>
          </div>
          <p className="text-[11px] text-slate-500 text-center sm:text-right max-w-xl leading-relaxed">
            Educational revision companion. NCERT and textbook marks belong to their respective copyright owners; not affiliated with or endorsed by NCERT or CBSE.
          </p>
        </div>
      </footer>
    </div>
  );

  return (
    <>
      {activeCallCourse && (
        <OllieCallScreen
          course={activeCallCourse}
          onClose={() => setActiveCallCourse(null)}
        />
      )}

      <div className={activeCallCourse ? 'hidden' : 'contents'}>
        {resolvedUi === 'tv' ? (
          <TvWorkspaceShell
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            navItems={navItems}
            courses={courses}
            selectedCourse={selectedCourse}
            onSelectCourse={setSelectedCourseId}
            profile={effectiveProfile}
            dueCount={dueCount}
            doubleRationsActive={doubleRationsStatus.isActive}
            doubleRationsRemainingLabel={doubleRationsStatus.remainingLabel}
            isAdmin={isAdmin}
            totalAdminInboxPendingCount={totalAdminInboxPendingCount}
            onOpenUpload={handleOpenUploadForActiveFolder}
            onOpenAdminInbox={() => setAdminRequestsModalOpen(true)}
            onRequestChapter={() => setRequestModalOpen(true)}
            onSignOut={handleSignOut}
            christmasActive={isChristmasActive}
            newYearActive={isNewYearActive}
          >
            {renderWorkspaceStageContent()}
          </TvWorkspaceShell>
        ) : resolvedUi === 'mobile' ? (
          <MobileWorkspaceShell
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            navItems={navItems}
            isNewUi={isNewUi}
            dueCount={dueCount}
            courses={courses}
            selectedCourse={selectedCourse}
            onSelectCourse={setSelectedCourseId}
            profile={effectiveProfile}
            doubleRationsActive={doubleRationsStatus.isActive}
            doubleRationsRemainingLabel={doubleRationsStatus.remainingLabel}
            isAdmin={isAdmin}
            totalAdminInboxPendingCount={totalAdminInboxPendingCount}
            isOnline={isOnline}
            fromCache={fromCache}
            onOpenUpload={handleOpenUploadForActiveFolder}
            onOpenAdminInbox={() => setAdminRequestsModalOpen(true)}
            onOpenAdminQuotas={() => setAdminQuotaModalOpen(true)}
            onRequestChapter={() => setRequestModalOpen(true)}
            onEditCourse={(course) => setEditingCourse(course)}
            onDeleteCourse={handleDeleteCourse}
            confirmDeleteId={confirmDeleteId}
            setConfirmDeleteId={setConfirmDeleteId}
            deletingCourseId={deletingCourseId}
            onSignOut={handleSignOut}
            christmasActive={isChristmasActive}
            newYearActive={isNewYearActive}
          >
            {renderWorkspaceStageContent()}
          </MobileWorkspaceShell>
        ) : (
          renderPcDesktopShell()
        )}
      </div>

      {isSeasonalPageActive && !activeCallCourse && (
        isNewYearActive ? <NewYearConfettiOverlay /> : <ChristmasSnowOverlay />
      )}

      {isChristmasActive && authUser && effectiveProfile.role !== 'teacher' && (
        <ChristmasRewardNotificationHost onOpenShop={() => setActiveTab('shop')} />
      )}

      {isNewYearQuestActive && authUser && effectiveProfile.role !== 'teacher' && (
        <NewYearRewardNotificationHost onOpenShop={() => setActiveTab('shop')} />
      )}

      {isAdmin && (
        <>
          <PdfUploadModal
            isOpen={uploadModalOpen}
            isMinimized={uploadMinimized}
            availableFolders={availableFolderNames}
            defaultSubject={uploadPrefilledSubject || activeFolder?.subject || ''}
            defaultIsReleased={
              sharedFolders.find(
                (f) => f.id === (uploadPrefilledFolderId || resolvedLibraryFolderId)
              )?.isReleased !== false
            }
            prefilledFile={uploadPrefilledFile}
            onMinimize={() => setUploadMinimized(true)}
            onRestore={() => {
              setUploadModalOpen(true);
              setUploadMinimized(false);
            }}
            onClose={() => {
              setUploadModalOpen(false);
              setUploadMinimized(false);
              setUploadPrefilledFile(null);
              setUploadPrefilledSubject('');
              setUploadPrefilledFolderId(null);
              setFulfillingRequestId(null);
            }}
            onCourseReady={handleCourseReady}
          />

          <AdminRequestsModal
            isOpen={adminRequestsModalOpen}
            onClose={() => setAdminRequestsModalOpen(false)}
            requests={chapterRequests}
            reports={contentReports}
            onLoadIntoUploader={(req, file) => {
              setAdminRequestsModalOpen(false);
              setUploadPrefilledSubject(req.subject || '');
              setUploadPrefilledFolderId(null);
              setUploadPrefilledFile(file || null);
              setFulfillingRequestId(req.id);
              setUploadModalOpen(true);
              setUploadMinimized(false);
            }}
            onEditReportContent={(report) => {
              setEditAiTargetState({ target: report, reportId: report.id });
            }}
          />

          <EditAiContentModal
            target={editAiTargetState?.target || null}
            course={
              (editAiTargetState?.target.courseId &&
                sharedCourses.find((c) => c.id === editAiTargetState.target.courseId)) ||
              selectedCourse ||
              null
            }
            linkedReportId={editAiTargetState?.reportId || null}
            sharedQuizzes={sharedQuizzes}
            flashcards={activeFlashcards}
            adminUser={authUser}
            onClose={() => setEditAiTargetState(null)}
            onCourseUpdated={(updated) => {
              setSharedCourses((prev) =>
                prev.map((c) => (c.id === updated.id ? updated : c))
              );
            }}
          />

          {authUser && (
            <AdminQuotaModal
              isOpen={adminQuotaModalOpen}
              user={authUser}
              onClose={() => setAdminQuotaModalOpen(false)}
            />
          )}

          <EditCourseModal
            course={editingCourse}
            generationMeta={editingCourse ? adminCourseMetaMap[editingCourse.id] : undefined}
            availableFolders={availableFolderNames}
            onClose={() => setEditingCourse(null)}
            onSave={handleSaveCourseEdits}
            onTranslate={handleTranslateCourse}
            onRegenerate={handleRegenerateCourse}
            onSaveGenerationMeta={handleSaveCourseGenerationMeta}
          />

          <FolderEditModal
            modalState={folderModalState}
            allFolders={sharedFolders}
            onClose={() => setFolderModalState(null)}
            onSubmit={handleSaveFolder}
          />
        </>
      )}

      {!isAdmin && authUser && (
        <>
          <RequestChapterModal
            isOpen={requestModalOpen}
            onClose={() => setRequestModalOpen(false)}
            uid={authUser.uid}
            requesterName={effectiveProfile.displayName}
            availableFolders={availableFolderNames}
            myRequests={chapterRequests}
          />

          <ReportAiContentModal
            target={reportAiTarget}
            uid={authUser.uid}
            reporterName={effectiveProfile.displayName}
            onClose={() => setReportAiTarget(null)}
          />
        </>
      )}

      <AnimatePresence>
        {generatedNotice && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,28rem)] bg-slate-900 text-white border border-slate-700 rounded-2xl shadow-xl px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">Lesson published</p>
                <p className="text-[11px] text-slate-300 truncate">{generatedNotice.title}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedCourseId(generatedNotice.courseId);
                  setActiveTab(generatedNotice.hasClimb ? 'climb' : 'notes');
                  setGeneratedNotice(null);
                }}
                className="px-2.5 py-1 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer"
              >
                Open
              </button>
              <button
                type="button"
                onClick={() => setGeneratedNotice(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {authUser && (
        <AccountTransferModal
          isOpen={transferModalOpen}
          onClose={() => setTransferModalOpen(false)}
          user={authUser}
          profile={effectiveProfile}
        />
      )}

      {authUser && (
        <AcademicProfileModal
          isOpen={academicModalOpen}
          currentBoard={effectiveProfile.studentBoard}
          currentClass={effectiveProfile.studentClass}
          currentCountry={effectiveProfile.studentCountry}
          currentSchool={effectiveProfile.studentSchool}
          isMandatoryPrompt={isMandatoryAcademicPrompt}
          onClose={() => {
            setAcademicModalOpen(false);
            setIsMandatoryAcademicPrompt(false);
          }}
          onSave={handleSaveAcademicProfile}
        />
      )}

      <YearOverview2026Modal
        isOpen={yearOverviewOpen}
        onClose={() => setYearOverviewOpen(false)}
        onOpenNewYearCelebration={() => setNewYearModalOpen(true)}
        profile={effectiveProfile}
        courses={courses}
        folders={visibleFolders}
        flashcards={activeFlashcards}
        summitAchievements={summitAchievements}
        leaderboard={leaderboard}
      />

      {authUser && (
        <NewYear2027CelebrationModal
          isOpen={newYearModalOpen}
          uid={authUser.uid}
          profile={effectiveProfile}
          onClose={() => setNewYearModalOpen(false)}
          onProfileUpdated={(updated) => setProfile(updated)}
        />
      )}

      <MerryChristmasModal
        isOpen={merryChristmasOpen && isChristmasActive}
        displayName={effectiveProfile.displayName}
        onClose={() => setMerryChristmasOpen(false)}
      />

      <VictoryCelebrationOverlay />

      {authUser &&
        activeTab === 'library' &&
        (linkedSummitAchievement ||
          showManualSummitPopup ||
          unseenSummitAchievements.length > 0) && (
          <SummitAnnouncementPopup
            achievements={
              linkedSummitAchievement
                ? [linkedSummitAchievement]
                : showManualSummitPopup
                ? summitAchievements.slice(0, 15)
                : unseenSummitAchievements.slice(0, 15)
            }
            currentUid={authUser.uid}
            isAdmin={isAdmin}
            onDismiss={handleDismissSummitAnnouncements}
            onDeleteAchievement={deleteSummitAchievement}
          />
        )}
    </>
  );
}

const EmptyCourseFallback: React.FC<{
  isAdmin: boolean;
  onUpload: () => void;
  onGoToLibrary: () => void;
  onRequestChapter: () => void;
}> = ({ isAdmin, onUpload, onGoToLibrary, onRequestChapter }) => (
  <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
    <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
    <h2 className="font-display text-xl font-bold text-slate-900">
      {isAdmin ? 'Select or upload a chapter first' : 'Select a chapter from the Library first'}
    </h2>
    <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
      {isAdmin
        ? 'Upload any textbook PDF to generate structured notes, quizzes, and a bottom-to-top mastery climb.'
        : 'Choose an available chapter in the Library to read notes and start climbing, or submit a request for a new chapter.'}
    </p>
    {isAdmin ? (
      <button
        type="button"
        onClick={onUpload}
        className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-colors cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        Upload Textbook PDF
      </button>
    ) : (
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onGoToLibrary}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <FolderOpen className="w-4 h-4" />
          Go to Library
        </button>
        <button
          type="button"
          onClick={onRequestChapter}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition-colors cursor-pointer"
        >
          <Send className="w-4 h-4" />
          Request Chapter
        </button>
      </div>
    )}
  </div>
);

export default function App() {
  const tvMode = useTvMode();
  useTvRemoteController(tvMode);

  const [bootState, setBootState] = useState<{ ready: boolean; statusText: string }>({
    ready: false,
    statusText: 'Starting Alpinova™...',
  });
  const musicPrefs = useAmbientMusicPreferences();
  const isPageActive = useIsPageActive();

  const [splashDone, setSplashDone] = useState(false);
  const [libraryVisible, setLibraryVisible] = useState(false);
  const [shopVisible, setShopVisible] = useState(false);
  const [nearChristmasOffers, setNearChristmasOffers] = useState(false);
  const [loadingMusicMuted, setLoadingMusicMuted] = useState<boolean>(
    () => musicPrefs.muteLoadingScreen
  );
  const [loadingMusicNeedsGesture, setLoadingMusicNeedsGesture] = useState(false);
  const loadingMusicRef = useRef<LoadingScreenMusicHandle | null>(null);
  const enteredLibraryFromLoadingRef = useRef(false);

  useEffect(() => {
    setLoadingMusicMuted(musicPrefs.muteLoadingScreen);
  }, [musicPrefs.muteLoadingScreen]);

  const handleBootStateChange = useCallback(
    (next: { ready: boolean; statusText: string }) => {
      setBootState((prev) =>
        prev.ready === next.ready && prev.statusText === next.statusText ? prev : next
      );
    },
    []
  );

  const handleLibraryVisibilityChange = useCallback((visible: boolean) => {
    setLibraryVisible(visible);
  }, []);

  const handleShopVisibilityChange = useCallback((visible: boolean) => {
    setShopVisible(visible);
    if (!visible) setNearChristmasOffers(false);
  }, []);

  const handleShopChristmasProximityChange = useCallback((isNear: boolean) => {
    setNearChristmasOffers(isNear);
  }, []);

  const handleSplashComplete = useCallback(() => {
    enteredLibraryFromLoadingRef.current = true;
    setSplashDone(true);
  }, []);

  const handleLoadingMusicState = useCallback(
    (state: { playing: boolean; needsGesture: boolean }) => {
      setLoadingMusicNeedsGesture(state.needsGesture);
    },
    []
  );

  const handleToggleLoadingMusic = useCallback(() => {
    if (loadingMusicMuted || loadingMusicNeedsGesture) {
      setLoadingMusicMuted(false);
      setLoadingMusicNeedsGesture(false);
      loadingMusicRef.current?.playFromUserGesture();
    } else {
      setLoadingMusicMuted(true);
      loadingMusicRef.current?.setMuted(true);
    }
  }, [loadingMusicMuted, loadingMusicNeedsGesture]);

  const isBackgrounded = musicPrefs.pauseWhenBackgrounded && !isPageActive;
  const shouldPlayLibraryMusic =
    splashDone && libraryVisible && !musicPrefs.muteLibrary && !isBackgrounded;
  const shouldPlayShopMusic =
    splashDone && shopVisible && !musicPrefs.muteShop && !isBackgrounded;

  return (
    <ErrorBoundary>
      <WorkspaceApp
        onBootStateChange={handleBootStateChange}
        onLibraryVisibilityChange={handleLibraryVisibilityChange}
        onShopVisibilityChange={handleShopVisibilityChange}
        onShopChristmasProximityChange={handleShopChristmasProximityChange}
      />
      <LoadingScreenMusic
        ref={loadingMusicRef}
        isLoading={!splashDone}
        muted={loadingMusicMuted}
        pausedForBackground={isBackgrounded}
        onPlaybackStateChange={handleLoadingMusicState}
      />
      <LibraryAmbientMusic
        shouldPlay={shouldPlayLibraryMusic}
        fromLoading={enteredLibraryFromLoadingRef.current}
        isBackgrounded={isBackgrounded}
      />
      <ShopAmbientMusic
        shouldPlay={shouldPlayShopMusic}
        nearChristmasOffers={nearChristmasOffers}
        isBackgrounded={isBackgrounded}
      />
      <AnimatePresence>
        {!splashDone && (
          <AppLoadingScreen
            key="alpinova-loading-screen"
            isReady={bootState.ready}
            statusText={bootState.statusText}
            onComplete={handleSplashComplete}
            musicMuted={loadingMusicMuted}
            musicNeedsGesture={loadingMusicNeedsGesture}
            onToggleMusic={handleToggleLoadingMusic}
          />
        )}
      </AnimatePresence>
      <CustomScrollbar />
      <TvSelectPickerOverlay enabled={tvMode} />
    </ErrorBoundary>
  );
}
