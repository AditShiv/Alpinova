import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Cpu,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  Link2,
  Lock,
  Mountain,
  Pencil,
  RefreshCw,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  getAutoStatusBanner,
  getEffectiveBanner,
  useAutoBannerNow,
} from '../lib/cornerBanners';
import { formatTranslatorModelName } from '../lib/chapterLanguage';
import { getFolderRoleMeta } from '../lib/folderRoles';
import { AdminCourseGenerationMeta, StudyCourse, StudyFolder } from '../types/study';
import { CompactCornerBannerTag, DiagonalCornerBanner } from './DiagonalCornerBanner';
import { useDeviceDisplayMode } from '../lib/deviceMode';
import { useUiTheme } from '../lib/uiTheme';
import {
  ChristmasCardOrnaments,
  NewYearCardOrnaments,
} from './ChristmasAtmosphere';
import type { AdminLibraryViewMode } from './WindowsExplorerLibrary';

export interface NormalLibraryViewProps {
  folders: StudyFolder[];
  courses: StudyCourse[];
  isAdmin: boolean;
  adminCourseMetaMap?: Record<string, AdminCourseGenerationMeta>;
  adminViewMode?: AdminLibraryViewMode;
  onChangeAdminViewMode?: (mode: AdminLibraryViewMode) => void;
  selectedCourseId: string | null;
  onSelectCourse: (courseId: string) => void;
  onLaunchClimb: (courseId: string) => void;
  onLaunchQuiz: (courseId: string) => void;
  onLaunchNotes: (courseId: string) => void;
  onLaunchCards: (courseId: string) => void;
  onEditCourse: (course: StudyCourse) => void;
  onDeleteCourse: (courseId: string) => void;
  onCreateFolder: (parentId?: string | null, parentFolderName?: string) => void;
  onEditFolder: (folder: StudyFolder, courseCount: number) => void;
  onDeleteFolder: (folder: {
    key: string;
    folderId?: string;
    subject: string;
    courses: StudyCourse[];
  }) => void;
  onOpenUpload: (prefilledSubject?: string, prefilledFolderId?: string | null) => void;
  onToggleFolderRelease?: (folder: StudyFolder, nextReleased: boolean) => Promise<void>;
  onToggleCourseRelease?: (course: StudyCourse, nextReleased: boolean) => Promise<void>;
  onRequestChapter?: () => void;
  onReloadLibrary?: () => void | Promise<void>;
  isReloadingLibrary?: boolean;
  lastSyncedAt?: number | null;
  christmasActive?: boolean;
  newYearActive?: boolean;
  initialFolderId?: string | null;
  initialLegacyKey?: string | null;
  onFolderChange?: (
    folderId: string | null,
    breadcrumbs: { id: string | null; name: string }[],
    legacyKey?: string | null
  ) => void;
}

interface ClassicFolderCardItem {
  key: string;
  folder?: StudyFolder;
  folderId?: string;
  name: string;
  description: string;
  courses: StudyCourse[];
  subfolders: StudyFolder[];
  totalLessons: number;
  doneLessons: number;
  earnedXp: number;
  order?: number;
}

export const NormalLibraryView: React.FC<NormalLibraryViewProps> = ({
  folders,
  courses,
  isAdmin,
  adminCourseMetaMap,
  adminViewMode = 'normal',
  onChangeAdminViewMode,
  selectedCourseId,
  onLaunchClimb,
  onLaunchQuiz,
  onLaunchNotes,
  onLaunchCards,
  onEditCourse,
  onDeleteCourse,
  onCreateFolder,
  onEditFolder,
  onDeleteFolder,
  onOpenUpload,
  onToggleFolderRelease,
  onToggleCourseRelease,
  onRequestChapter,
  onReloadLibrary,
  isReloadingLibrary = false,
  lastSyncedAt,
  christmasActive = false,
  newYearActive = false,
  initialFolderId = null,
  initialLegacyKey = null,
  onFolderChange,
}) => {
  const [libraryViewMode, setLibraryViewMode] = useState<'folders' | 'all'>('folders');
  const [openedFolderId, setOpenedFolderId] = useState<string | null>(initialFolderId ?? null);
  const [openedLegacyKey, setOpenedLegacyKey] = useState<string | null>(initialLegacyKey ?? null);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteFolderKey, setConfirmDeleteFolderKey] = useState<string | null>(null);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const bannerNow = useAutoBannerNow();
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const { resolvedUi } = useDeviceDisplayMode();
  const isMobileUi = resolvedUi === 'mobile';
  const isTvUi = resolvedUi === 'tv';

  const foldersMap = useMemo(() => {
    const map = new Map<string, StudyFolder>();
    for (const f of folders) {
      if (f.id) map.set(f.id, f);
    }
    return map;
  }, [folders]);

  useEffect(() => {
    if (initialFolderId) {
      setOpenedLegacyKey(null);
      setOpenedFolderId(initialFolderId);
      setLibraryViewMode('folders');
    } else if (initialLegacyKey) {
      setOpenedFolderId(null);
      setOpenedLegacyKey(initialLegacyKey);
      setLibraryViewMode('folders');
    }
  }, [initialFolderId, initialLegacyKey]);

  const computeCrumbs = (folderId: string | null, legacyKey: string | null) => {
    if (legacyKey) {
      const targetSubject = legacyKey.replace(/^legacy:/, '');
      const sample = courses.find(
        (c) => (c.subject || 'General Studies').trim().toLowerCase() === targetSubject
      );
      return [{ id: null as string | null, name: sample?.subject || targetSubject }];
    }
    if (!folderId) return [];
    const chain: { id: string | null; name: string }[] = [];
    const seen = new Set<string>();
    let curr = foldersMap.get(folderId) || null;
    while (curr && curr.id && !seen.has(curr.id)) {
      seen.add(curr.id);
      chain.unshift({ id: curr.id, name: curr.name });
      curr = curr.parentId ? foldersMap.get(curr.parentId) || null : null;
    }
    return chain;
  };

  const navigateNormalFolder = (nextFolderId: string | null, nextLegacyKey: string | null) => {
    setOpenedFolderId(nextFolderId);
    setOpenedLegacyKey(nextLegacyKey);
    setConfirmDeleteFolderKey(null);
    setSearchQuery('');
    const nextCrumbs = computeCrumbs(nextFolderId, nextLegacyKey);
    onFolderChange?.(nextFolderId, nextCrumbs, nextLegacyKey);
  };

  const getCourseFolderId = (course: StudyCourse): string | null => {
    if (course.folderId && foldersMap.has(course.folderId)) return course.folderId;
    const courseSubject = (course.subject || 'General Studies').trim().toLowerCase();
    const matched = folders.find(
      (f) => (f.name || '').trim().toLowerCase() === courseSubject
    );
    return matched?.id || null;
  };

  const sortCourses = (list: StudyCourse[]) =>
    [...list].sort((a, b) => {
      if (typeof a.order === 'number' && typeof b.order === 'number') {
        return a.order - b.order;
      }
      return a.title.localeCompare(b.title);
    });

  const sortFolders = (list: StudyFolder[]) =>
    [...list].sort((a, b) => {
      if (typeof a.order === 'number' && typeof b.order === 'number') {
        return a.order - b.order;
      }
      return a.name.localeCompare(b.name);
    });

  const buildFolderCardItems = (parentId: string | null): ClassicFolderCardItem[] => {
    const childFolders = sortFolders(
      folders.filter((f) => (parentId ? f.parentId === parentId : !f.parentId))
    );

    const items: ClassicFolderCardItem[] = childFolders.map((f) => {
      const directCourses = sortCourses(
        courses.filter((c) => getCourseFolderId(c) === f.id)
      );
      const subfolders = sortFolders(folders.filter((sub) => sub.parentId === f.id));
      const totalLessons = directCourses.reduce(
        (sum, c) => sum + (c.gamifiedCourse?.lessons?.length || 0),
        0
      );
      const doneLessons = directCourses.reduce(
        (sum, c) => sum + (c.completedLessonIds?.length || 0),
        0
      );
      const earnedXp = directCourses.reduce((sum, c) => sum + (c.earnedXp || 0), 0);

      return {
        key: f.id || f.name.toLowerCase(),
        folder: f,
        folderId: f.id,
        name: f.name,
        description: f.description || '',
        courses: directCourses,
        subfolders,
        totalLessons,
        doneLessons,
        earnedXp,
        order: f.order,
      };
    });

    // Include legacy subject groups only at root if no StudyFolder matches their subject
    if (parentId === null) {
      const legacyMap = new Map<string, ClassicFolderCardItem>();
      for (const course of courses) {
        if (getCourseFolderId(course) !== null) continue;
        const subjectName = (course.subject || 'General Studies').trim() || 'General Studies';
        const key = `legacy:${subjectName.toLowerCase()}`;
        let group = legacyMap.get(key);
        if (!group) {
          group = {
            key,
            name: subjectName,
            description: '',
            courses: [],
            subfolders: [],
            totalLessons: 0,
            doneLessons: 0,
            earnedXp: 0,
          };
          legacyMap.set(key, group);
        }
        group.courses.push(course);
        group.totalLessons += course.gamifiedCourse?.lessons?.length || 0;
        group.doneLessons += course.completedLessonIds?.length || 0;
        group.earnedXp += course.earnedXp || 0;
      }
      for (const g of Array.from(legacyMap.values()).sort((a, b) => a.name.localeCompare(b.name))) {
        g.courses = sortCourses(g.courses);
        items.push(g);
      }
    }

    return items;
  };

  const currentFolderObj = openedFolderId ? foldersMap.get(openedFolderId) || null : null;

  const visibleFolderCards = useMemo(() => {
    const cards = buildFolderCardItems(openedFolderId);
    if (!searchQuery.trim()) return cards;
    const q = searchQuery.toLowerCase();
    return cards.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.courses.some((c) => c.title.toLowerCase().includes(q))
    );
  }, [folders, courses, openedFolderId, searchQuery]);

  const activeFolderCourses = useMemo(() => {
    if (openedFolderId) {
      const list = sortCourses(courses.filter((c) => getCourseFolderId(c) === openedFolderId));
      if (!searchQuery.trim()) return list;
      const q = searchQuery.toLowerCase();
      return list.filter((c) => c.title.toLowerCase().includes(q));
    }
    if (openedLegacyKey) {
      const targetSubject = openedLegacyKey.replace(/^legacy:/, '');
      const list = sortCourses(
        courses.filter(
          (c) =>
            getCourseFolderId(c) === null &&
            ((c.subject || 'General Studies').trim().toLowerCase() === targetSubject)
        )
      );
      if (!searchQuery.trim()) return list;
      const q = searchQuery.toLowerCase();
      return list.filter((c) => c.title.toLowerCase().includes(q));
    }
    return [];
  }, [courses, folders, openedFolderId, openedLegacyKey, searchQuery]);

  const allChaptersSorted = useMemo(() => {
    const sorted = sortCourses(courses);
    if (!searchQuery.trim()) return sorted;
    const q = searchQuery.toLowerCase();
    return sorted.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        (c.sourceFileName || '').toLowerCase().includes(q)
    );
  }, [courses, searchQuery]);

  const breadcrumbs = useMemo(() => {
    if (!openedFolderId && !openedLegacyKey) return [];
    if (openedLegacyKey) {
      const label = activeFolderCourses[0]?.subject || openedLegacyKey.replace(/^legacy:/, '');
      return [{ id: null as string | null, name: label }];
    }
    const chain: { id: string | null; name: string }[] = [];
    const seen = new Set<string>();
    let curr = currentFolderObj;
    while (curr && curr.id && !seen.has(curr.id)) {
      seen.add(curr.id);
      chain.unshift({ id: curr.id, name: curr.name });
      curr = curr.parentId ? foldersMap.get(curr.parentId) || null : null;
    }
    return chain;
  }, [openedFolderId, openedLegacyKey, currentFolderObj, foldersMap, activeFolderCourses]);

  const isInsideFolder = Boolean(openedFolderId || openedLegacyKey);

  function renderChapterCard(course: StudyCourse) {
    const totalLessons = course.gamifiedCourse?.lessons?.length || 0;
    const doneLessons = course.completedLessonIds?.length || 0;
    const pct = totalLessons > 0 ? Math.round((doneLessons / totalLessons) * 100) : 0;
    const isSelected = selectedCourseId === course.id;
    const effectiveBanner = getEffectiveBanner(course, bannerNow);
    const autoBanner = getAutoStatusBanner(course, bannerNow);
    const showSecondaryAutoTag =
      effectiveBanner &&
      !effectiveBanner.isAuto &&
      autoBanner &&
      effectiveBanner.text.toUpperCase() !== autoBanner.text;
    const hasBanner = Boolean(effectiveBanner);

    return (
      <article
        key={course.id}
        data-xmas-card={christmasActive ? 'lesson' : undefined}
        className={`relative overflow-hidden bg-white border p-5 flex flex-col justify-between transition-all shadow-xs hover:shadow-md ${
          christmasActive ? 'christmas-card-lesson' : ''
        } ${
          isNewUi
            ? `rounded-3xl border-2 border-b-4 ${
                christmasActive ? 'border-rose-200/90' : 'border-stone-200/90'
              }`
            : 'rounded-2xl'
        } ${
          hasBanner ? 'pt-8' : ''
        } ${
          isSelected
            ? 'border-emerald-500 border-b-emerald-600 ring-2 ring-emerald-500/20'
            : isNewUi
            ? 'hover:border-emerald-400 hover:border-b-emerald-500'
            : christmasActive
            ? 'border-rose-200 hover:border-emerald-400'
            : 'border-slate-200 hover:border-emerald-300'
        }`}
      >
        <DiagonalCornerBanner text={effectiveBanner?.text} color={effectiveBanner?.color} />
        {newYearActive ? (
          <NewYearCardOrnaments variant="lesson" />
        ) : (
          christmasActive && <ChristmasCardOrnaments variant="lesson" />
        )}
        <div>
          <div className="flex items-center justify-between gap-2 text-xs mb-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-semibold text-emerald-700 truncate">{course.subject}</span>
              {showSecondaryAutoTag && (
                <CompactCornerBannerTag text={autoBanner.text} color={autoBanner.color} />
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {isAdmin && course.isReleased === false && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200 rounded-md">
                  <Lock className="w-2.5 h-2.5" />
                  <span>Secret</span>
                </span>
              )}
              <span className="font-mono text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md shrink-0">
                {course.difficulty}
              </span>
            </div>
          </div>

          <h3 className="font-display text-base font-bold text-slate-900 leading-snug mb-1">
            {course.title}
          </h3>
          <p className="text-xs text-slate-400 truncate mb-2">{course.sourceFileName}</p>
          {isAdmin &&
            (() => {
              const meta = adminCourseMetaMap?.[course.id];
              const model = meta?.lastRegeneratedByModel || meta?.generatedByModel;
              if (!model) return null;
              return (
                <div className="mb-3">
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-md max-w-full truncate"
                    title={
                      meta?.lastRegeneratedByModel && meta?.generatedByModel
                        ? `Generated: ${formatTranslatorModelName(meta.generatedByModel)} · Regenerated: ${formatTranslatorModelName(meta.lastRegeneratedByModel)}`
                        : 'Admin only'
                    }
                  >
                    <Cpu className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">
                      {meta?.lastRegeneratedByModel ? 'Regen' : 'Gen'}: {formatTranslatorModelName(model)}
                    </span>
                  </span>
                </div>
              );
            })()}

          <div className="space-y-1.5 mb-4">
            <div className="flex items-center justify-between text-xs font-mono text-slate-500">
              <span>
                {course.gamifiedCourse?.enabled
                  ? `Climb: ${doneLessons}/${totalLessons} camps`
                  : 'Study Pack'}
              </span>
              <span className="text-emerald-700 font-semibold">
                Best: {course.practiceQuizBestScore || 0}%
              </span>
            </div>
            {course.gamifiedCourse?.enabled && (
              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className={`flex flex-wrap items-center ${isMobileUi ? 'gap-2 w-full sm:w-auto' : isTvUi ? 'gap-2' : 'gap-1.5'}`}>
            <button
              type="button"
              onClick={() => onLaunchNotes(course.id)}
              className={`font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors ${
                isMobileUi ? 'min-h-[44px] px-3.5 text-xs flex-1' : isTvUi ? 'min-h-[46px] px-4 text-sm' : 'px-2.5 py-1.5 text-xs'
              }`}
            >
              Notes
            </button>
            {course.gamifiedCourse?.enabled && (
              <button
                type="button"
                onClick={() => onLaunchClimb(course.id)}
                className={`inline-flex items-center justify-center gap-1 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer transition-colors ${
                  isMobileUi ? 'min-h-[44px] px-3.5 text-xs flex-1' : isTvUi ? 'min-h-[46px] px-4 text-sm' : 'px-2.5 py-1.5 text-xs'
                }`}
              >
                <Mountain className="w-3.5 h-3.5" />
                Climb
              </button>
            )}
            <button
              type="button"
              onClick={() => onLaunchQuiz(course.id)}
              className={`font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg cursor-pointer transition-colors ${
                isMobileUi ? 'min-h-[44px] px-3.5 text-xs flex-1' : isTvUi ? 'min-h-[46px] px-4 text-sm' : 'px-2.5 py-1.5 text-xs'
              }`}
            >
              Quiz
            </button>
            <button
              type="button"
              onClick={() => onLaunchCards(course.id)}
              className={`font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg cursor-pointer transition-colors ${
                isMobileUi ? 'min-h-[44px] px-3.5 text-xs flex-1' : isTvUi ? 'min-h-[46px] px-4 text-sm' : 'px-2.5 py-1.5 text-xs'
              }`}
            >
              Cards
            </button>
          </div>

          {isAdmin && (
            <div className="flex items-center gap-1">
              {onToggleCourseRelease && (
                <button
                  type="button"
                  onClick={() =>
                    void onToggleCourseRelease(course, course.isReleased === false)
                  }
                  title={
                    course.isReleased === false
                      ? 'Release chapter to users'
                      : 'Keep chapter secret (admin only)'
                  }
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    course.isReleased === false
                      ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                      : 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                  }`}
                >
                  {course.isReleased === false ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => onEditCourse(course)}
                title="Edit chapter"
                className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              {confirmDeleteCourseId === course.id ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCourse(course.id);
                      setConfirmDeleteCourseId(null);
                    }}
                    className="px-2 py-0.5 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCourseId(null)}
                    className="px-1 text-[11px] text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteCourseId(course.id)}
                  title="Delete chapter"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Classic Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-sm">
          {isInsideFolder && libraryViewMode === 'folders' ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-tv-back="true"
                onClick={() => {
                  if (currentFolderObj?.parentId) {
                    navigateNormalFolder(currentFolderObj.parentId, null);
                  } else {
                    navigateNormalFolder(null, null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer shadow-2xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{currentFolderObj?.parentId ? 'Up One Folder' : 'All Folders'}</span>
              </button>
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <FolderOpen className="w-4 h-4 text-amber-600" />
                {breadcrumbs.map((b, idx) => (
                  <React.Fragment key={b.id || b.name}>
                    {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                    <button
                      type="button"
                      data-xmas-no-snow="true"
                      onClick={() => {
                        if (b.id) navigateNormalFolder(b.id, null);
                      }}
                      className="hover:text-emerald-700 cursor-pointer"
                    >
                      {b.name}
                    </button>
                  </React.Fragment>
                ))}
              </div>
              {isAdmin && currentFolderObj?.isReleased === false && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-200 rounded-md">
                  <Lock className="w-3 h-3" />
                  <span>Secret</span>
                </span>
              )}
              {isAdmin && currentFolderObj && onToggleFolderRelease && (
                <button
                  type="button"
                  onClick={() =>
                    void onToggleFolderRelease(
                      currentFolderObj,
                      currentFolderObj.isReleased === false
                    )
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer ${
                    currentFolderObj.isReleased === false
                      ? 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                      : 'text-amber-900 bg-amber-50 hover:bg-amber-100 border-amber-200'
                  }`}
                >
                  {currentFolderObj.isReleased === false ? (
                    <>
                      <Eye className="w-3 h-3" />
                      <span>Release Folder</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3 h-3" />
                      <span>Keep Secret</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined' && navigator.clipboard) {
                    void navigator.clipboard.writeText(window.location.href).then(() => {
                      setCopiedLink(true);
                      window.setTimeout(() => setCopiedLink(false), 2000);
                    });
                  }
                }}
                title="Copy shareable link to this folder"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3 h-3" />
                    <span>Share Link</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Folder className="w-4 h-4 text-amber-600" />
              <span className="font-display font-bold text-slate-900 text-base">
                {libraryViewMode === 'folders' ? 'Subject Folders' : 'All Chapters'}
              </span>
              <span className="text-xs font-mono text-slate-500">
                · {folders.length} {folders.length === 1 ? 'folder' : 'folders'} · {courses.length}{' '}
                {courses.length === 1 ? 'chapter' : 'chapters'}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Admin Mode Switcher */}
          {isAdmin && onChangeAdminViewMode && (
            <div
              className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200"
              role="group"
              aria-label="Library view mode"
            >
              <button
                type="button"
                onClick={() => onChangeAdminViewMode('explorer')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  adminViewMode === 'explorer'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Windows Explorer (Edit)</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeAdminViewMode('normal')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  adminViewMode === 'normal'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>Normal Mode</span>
              </button>
            </div>
          )}

          {/* Search input */}
          <div className="relative w-44 sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search library..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {onReloadLibrary && (
            <button
              type="button"
              onClick={() => void onReloadLibrary()}
              disabled={isReloadingLibrary}
              title={
                lastSyncedAt
                  ? `Reload library & sync progress (Last synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                  : 'Reload library & sync progress'
              }
              className={`inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-wait ${
                isMobileUi ? 'min-h-[44px]' : isTvUi ? 'min-h-[44px]' : 'py-1.5'
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  isReloadingLibrary ? 'animate-spin text-emerald-600' : 'text-slate-500'
                }`}
              />
              <span>{isReloadingLibrary ? 'Reloading...' : 'Reload'}</span>
            </button>
          )}

          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={() =>
                  onCreateFolder(
                    openedFolderId,
                    currentFolderObj?.name
                  )
                }
                className={`inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer ${
                  isMobileUi || isTvUi ? 'min-h-[44px]' : 'py-1.5'
                }`}
              >
                <FolderPlus className="w-3.5 h-3.5 text-emerald-600" />
                <span>{isInsideFolder ? 'New Subfolder' : 'New Folder'}</span>
              </button>
              {isInsideFolder && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenUpload(currentFolderObj?.name || '', openedFolderId)
                  }
                  className={`inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer ${
                    isMobileUi || isTvUi ? 'min-h-[44px]' : 'py-1.5'
                  }`}
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Upload PDF</span>
                </button>
              )}
            </>
          ) : (
            onRequestChapter && (
              <button
                type="button"
                onClick={onRequestChapter}
                className={`inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer ${
                  isMobileUi || isTvUi ? 'min-h-[44px]' : 'py-1.5'
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>Request Chapter</span>
              </button>
            )
          )}

          {/* Folders | All Chapters Segmented Toggle */}
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setLibraryViewMode('folders');
                setSearchQuery('');
              }}
              className={`inline-flex items-center gap-1.5 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                isMobileUi || isTvUi ? 'min-h-[38px]' : 'py-1'
              } ${
                libraryViewMode === 'folders'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Folder className="w-3.5 h-3.5" />
              <span>Folders</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLibraryViewMode('all');
                setSearchQuery('');
              }}
              className={`inline-flex items-center gap-1.5 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                isMobileUi || isTvUi ? 'min-h-[38px]' : 'py-1'
              } ${
                libraryViewMode === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>All Chapters</span>
            </button>
          </div>
        </div>
      </div>

      {/* BODY CONTENT */}
      {libraryViewMode === 'all' ? (
        allChaptersSorted.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
            <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="font-display text-lg font-bold text-slate-900">
              No matching chapters found
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Try clearing your search or switching back to Folders view.
            </p>
          </div>
        ) : (
          <div
            className={`grid ${
              isMobileUi
                ? 'grid-cols-1 gap-4'
                : isTvUi
                ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
                : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5'
            }`}
          >
            {allChaptersSorted.map((course) => renderChapterCard(course))}
          </div>
        )
      ) : (
        <div className="space-y-6">
          {/* Subfolders / Subject Folders Grid */}
          {visibleFolderCards.length > 0 && (
            <div
              className={`grid ${
                isMobileUi
                  ? 'grid-cols-1 gap-4'
                  : isTvUi
                  ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
                  : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5'
              }`}
            >
              {visibleFolderCards.map((item) => {
                const pct =
                  item.totalLessons > 0
                    ? Math.round((item.doneLessons / item.totalLessons) * 100)
                    : 0;
                const previewCourses = item.courses.slice(0, 3);
                const extraCoursesCount = Math.max(0, item.courses.length - 3);
                const isConfirmingDelete = confirmDeleteFolderKey === item.key;
                const folderBannerTarget = item.folder || {
                  createdAt: item.courses[0]?.createdAt,
                  updatedAt: item.courses[0]?.updatedAt,
                };
                const effectiveFolderBanner = getEffectiveBanner(folderBannerTarget, bannerNow);
                const autoFolderBanner = getAutoStatusBanner(folderBannerTarget, bannerNow);
                const showSecondaryFolderAuto =
                  effectiveFolderBanner &&
                  !effectiveFolderBanner.isAuto &&
                  autoFolderBanner &&
                  effectiveFolderBanner.text.toUpperCase() !== autoFolderBanner.text;
                const hasFolderBanner = Boolean(effectiveFolderBanner);

                const isSubfolderCard = Boolean(openedFolderId);
                return (
                  <div key={item.key} className="group flex flex-col">
                    {/* Tactile Folder Tab Lip matching classic look (distinct emerald vs icy subfolder theme during Christmas) */}
                    <div
                      className={`ml-4 w-28 h-2.5 rounded-t-lg border-t border-x transition-colors ${
                        christmasActive
                          ? isSubfolderCard
                            ? 'bg-sky-100 border-sky-300 group-hover:bg-sky-200'
                            : 'bg-emerald-100 border-emerald-300 group-hover:bg-emerald-200'
                          : 'bg-amber-100 border-amber-200/80 group-hover:bg-emerald-100 group-hover:border-emerald-300'
                      }`}
                    />

                    <div
                      role="button"
                      tabIndex={0}
                      data-tv-focusable="true"
                      data-xmas-card={
                        christmasActive
                          ? isSubfolderCard
                            ? 'subfolder'
                            : 'folder'
                          : undefined
                      }
                      onClick={() => {
                        if (item.folderId) {
                          navigateNormalFolder(item.folderId, null);
                        } else {
                          navigateNormalFolder(null, item.key);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'NumpadEnter' || e.key === ' ') {
                          e.preventDefault();
                          if (item.folderId) {
                            navigateNormalFolder(item.folderId, null);
                          } else {
                            navigateNormalFolder(null, item.key);
                          }
                        }
                      }}
                      className={`relative overflow-hidden flex-1 bg-white border p-5 shadow-xs group-hover:shadow-md transition-all cursor-pointer flex flex-col justify-between ${
                        christmasActive
                          ? isSubfolderCard
                            ? 'christmas-card-subfolder'
                            : 'christmas-card-folder'
                          : ''
                      } ${
                        isNewUi
                          ? `rounded-3xl rounded-tl-sm border-2 border-b-4 ${
                              christmasActive
                                ? isSubfolderCard
                                  ? 'border-sky-300/90 group-hover:border-sky-400'
                                  : 'border-emerald-300/90 group-hover:border-emerald-500'
                                : 'border-stone-200/90 group-hover:border-emerald-400 group-hover:border-b-emerald-500'
                            }`
                          : `rounded-2xl rounded-tl-sm ${
                              christmasActive
                                ? isSubfolderCard
                                  ? 'border-sky-300 group-hover:border-sky-400'
                                  : 'border-emerald-300 group-hover:border-emerald-500'
                                : 'border-slate-200 group-hover:border-emerald-400'
                            }`
                      } ${
                        hasFolderBanner ? 'pt-8' : ''
                      }`}
                    >
                      <DiagonalCornerBanner
                        text={effectiveFolderBanner?.text}
                        color={effectiveFolderBanner?.color}
                      />
                      {newYearActive ? (
                        <NewYearCardOrnaments
                          variant={isSubfolderCard ? 'subfolder' : 'folder'}
                        />
                      ) : (
                        christmasActive && (
                          <ChristmasCardOrnaments
                            variant={isSubfolderCard ? 'subfolder' : 'folder'}
                          />
                        )
                      )}
                      <div>
                        {/* Card Header */}
                        <div className="flex items-start justify-between gap-3 mb-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-600 group-hover:bg-emerald-50 group-hover:border-emerald-200 group-hover:text-emerald-600 flex items-center justify-center shrink-0 transition-colors">
                              <Folder className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <h3 className="font-display text-base font-bold text-slate-900 group-hover:text-emerald-700 truncate transition-colors">
                                  {item.name}
                                </h3>
                                {isAdmin && item.folder?.isReleased === false && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200 rounded-md shrink-0">
                                    <Lock className="w-2.5 h-2.5" />
                                    <span>Secret</span>
                                  </span>
                                )}
                                {item.folder?.folderRole && item.folder.folderRole !== 'general' && (() => {
                                  const roleMeta = getFolderRoleMeta(item.folder.folderRole);
                                  return (
                                    <span
                                      className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold border rounded-md shrink-0 ${roleMeta.badgeClassName}`}
                                    >
                                      {roleMeta.shortLabel}
                                    </span>
                                  );
                                })()}
                                {showSecondaryFolderAuto && (
                                  <CompactCornerBannerTag
                                    text={autoFolderBanner.text}
                                    color={autoFolderBanner.color}
                                  />
                                )}
                              </div>
                              <p className="text-xs font-mono text-slate-500 mt-0.5">
                                {item.courses.length}{' '}
                                {item.courses.length === 1 ? 'chapter' : 'chapters'} ·{' '}
                                {item.earnedXp} XP
                                {item.subfolders.length > 0
                                  ? ` · ${item.subfolders.length} sub`
                                  : ''}
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0 mt-1 transition-colors" />
                        </div>

                        {/* Preview Chapters List or Empty Placeholder */}
                        <div className="space-y-1.5 min-h-[76px]">
                          {previewCourses.length > 0 ? (
                            <>
                              {previewCourses.map((c) => {
                                const cTotal = c.gamifiedCourse?.lessons?.length || 0;
                                const cDone = c.completedLessonIds?.length || 0;
                                return (
                                  <div
                                    key={c.id}
                                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-700"
                                  >
                                    <span className="truncate font-medium">{c.title}</span>
                                    {c.gamifiedCourse?.enabled && cTotal > 0 && (
                                      <span className="font-mono text-[11px] text-slate-400 shrink-0">
                                        {cDone}/{cTotal}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                              {extraCoursesCount > 0 && (
                                <p className="text-[11px] text-slate-400 font-mono pl-1">
                                  + {extraCoursesCount} more{' '}
                                  {extraCoursesCount === 1 ? 'chapter' : 'chapters'}
                                </p>
                              )}
                            </>
                          ) : item.subfolders.length > 0 ? (
                            <div className="space-y-1.5">
                              {item.subfolders.slice(0, 3).map((sub) => (
                                <div
                                  key={sub.id}
                                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-amber-50/60 border border-amber-100 text-xs text-slate-700"
                                >
                                  <span className="inline-flex items-center gap-1.5 truncate font-medium">
                                    <Folder className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                    <span className="truncate">{sub.name}</span>
                                  </span>
                                  <span className="font-mono text-[10px] text-amber-700 shrink-0">
                                    Folder
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs italic text-slate-400 py-5">
                              No chapters in this folder yet
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Progress Bar / Study Notes Footer */}
                      <div className="mt-4 pt-3">
                        {item.totalLessons > 0 ? (
                          <div>
                            <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                              <span className="text-slate-500">
                                Progress: {item.doneLessons}/{item.totalLessons} camps
                              </span>
                              <span className="font-bold text-emerald-700">{pct}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-600 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                            <span className="font-mono text-slate-500">Study Notes Folder</span>
                            <span className="font-semibold text-emerald-700">Open</span>
                          </div>
                        )}

                        {/* Admin Edit / Delete Row */}
                        {isAdmin && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-end gap-4 text-xs"
                          >
                            {item.folder && onToggleFolderRelease && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onToggleFolderRelease(
                                    item.folder!,
                                    item.folder!.isReleased === false
                                  )
                                }
                                className={`inline-flex items-center gap-1 font-medium cursor-pointer ${
                                  item.folder.isReleased === false
                                    ? 'text-emerald-700 hover:text-emerald-800'
                                    : 'text-slate-500 hover:text-amber-700'
                                }`}
                              >
                                {item.folder.isReleased === false ? (
                                  <>
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Release</span>
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3.5 h-3.5" />
                                    <span>Secret</span>
                                  </>
                                )}
                              </button>
                            )}
                            {item.folder && (
                              <button
                                type="button"
                                onClick={() => onEditFolder(item.folder!, item.courses.length)}
                                className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                            )}
                            {isConfirmingDelete ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteFolder({
                                      key: item.key,
                                      folderId: item.folderId,
                                      subject: item.name,
                                      courses: item.courses,
                                    });
                                    setConfirmDeleteFolderKey(null);
                                  }}
                                  className="px-2 py-0.5 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md cursor-pointer"
                                >
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteFolderKey(null)}
                                  className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteFolderKey(item.key)}
                                className="inline-flex items-center gap-1.5 text-slate-500 hover:text-rose-700 font-medium cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Chapters directly inside the opened folder */}
          {isInsideFolder && (
            <div className="space-y-3">
              {activeFolderCourses.length > 0 ? (
                <>
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
                    <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Chapters in {breadcrumbs[breadcrumbs.length - 1]?.name} ({activeFolderCourses.length})</span>
                  </div>
                  <div
                    className={`grid ${
                      isMobileUi
                        ? 'grid-cols-1 gap-4'
                        : isTvUi
                        ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
                        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5'
                    }`}
                  >
                    {activeFolderCourses.map((course) => renderChapterCard(course))}
                  </div>
                </>
              ) : visibleFolderCards.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center space-y-3">
                  <FolderOpen className="w-10 h-10 text-slate-300 mx-auto" />
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    No chapters in this folder yet
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {isAdmin
                      ? 'Upload a textbook PDF here or drag chapters into this folder from Windows Explorer mode.'
                      : 'No chapters have been added to this folder yet.'}
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onOpenUpload(currentFolderObj?.name || '', openedFolderId)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
                    >
                      <UploadCloud className="w-4 h-4" />
                      <span>Upload PDF Here</span>
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          )}

          {!isInsideFolder && visibleFolderCards.length === 0 && (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
              <Folder className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="font-display text-lg font-bold text-slate-900">
                No matching folders found
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing your search or switching to All Chapters.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
