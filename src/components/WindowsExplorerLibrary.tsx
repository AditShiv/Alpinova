import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
  Eye,
  Folder,
  FolderOpen,
  FolderPlus,
  FileText,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  LayoutGrid,
  List,
  Grid3X3,
  GripVertical,
  Trash2,
  Pencil,
  Search,
  UploadCloud,
  Plus,
  Mountain,
  BookOpen,
  Layers,
  Award,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Inbox,
  CornerDownRight,
  Clock,
  CheckCircle2,
  SlidersHorizontal,
  RefreshCw,
  Link2,
  Check,
  Lock,
  Cpu,
} from 'lucide-react';
import { formatTranslatorModelName } from '../lib/chapterLanguage';
import { getFolderRoleMeta } from '../lib/folderRoles';
import { AdminCourseGenerationMeta, StudyCourse, StudyFolder, DifficultyLevel } from '../types/study';
import { isDescendantFolder } from '../services/firestoreService';
import { DiagonalCornerBanner, CompactCornerBannerTag } from './DiagonalCornerBanner';
import {
  getAutoStatusBanner,
  getEffectiveBanner,
  useAutoBannerNow,
} from '../lib/cornerBanners';
import { formatUserError } from '../lib/errorMessages';
import {
  ChristmasCardOrnaments,
  NewYearCardOrnaments,
} from './ChristmasAtmosphere';

export type AdminLibraryViewMode = 'explorer' | 'normal';

export interface WindowsExplorerLibraryProps {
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
  onDeleteFolder: (folder: StudyFolder, coursesInside: StudyCourse[]) => void;
  onOpenUpload: (prefilledSubject?: string, prefilledFolderId?: string | null) => void;
  onOpenRequests?: () => void;
  onRequestChapter?: () => void;
  pendingRequestsCount?: number;
  onMoveCourseToFolder: (
    courseId: string,
    targetFolderId: string | null,
    targetFolderName: string,
    newOrder?: number
  ) => Promise<void>;
  onMoveOrNestFolder: (
    folderId: string,
    newParentId: string | null,
    newOrder?: number
  ) => Promise<void>;
  onReorderFolders: (items: { id: string; order: number; parentId?: string | null }[]) => Promise<void>;
  onReorderCourses: (items: { id: string; order: number; folderId?: string | null }[]) => Promise<void>;
  onToggleFolderRelease?: (folder: StudyFolder, nextReleased: boolean) => Promise<void>;
  onToggleCourseRelease?: (course: StudyCourse, nextReleased: boolean) => Promise<void>;
  onReloadLibrary?: () => void | Promise<void>;
  isReloadingLibrary?: boolean;
  lastSyncedAt?: number | null;
  christmasActive?: boolean;
  newYearActive?: boolean;
  initialFolderId?: string | null;
  onFolderChange?: (folderId: string | null, breadcrumbs: { id: string | null; name: string }[]) => void;
}

type ExplorerViewMode = 'grid' | 'compact' | 'list';

interface DragPayload {
  type: 'course' | 'folder';
  id: string;
  name: string;
  originFolderId?: string | null;
  originParentId?: string | null;
}

export const WindowsExplorerLibrary: React.FC<WindowsExplorerLibraryProps> = ({
  folders,
  courses,
  isAdmin,
  adminCourseMetaMap,
  adminViewMode = 'explorer',
  onChangeAdminViewMode,
  selectedCourseId,
  onSelectCourse,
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
  onOpenRequests,
  onRequestChapter,
  pendingRequestsCount = 0,
  onMoveCourseToFolder,
  onMoveOrNestFolder,
  onReorderFolders,
  onReorderCourses,
  onToggleFolderRelease,
  onToggleCourseRelease,
  onReloadLibrary,
  isReloadingLibrary = false,
  lastSyncedAt,
  christmasActive = false,
  newYearActive = false,
  initialFolderId = null,
  onFolderChange,
}) => {
  const canEdit = isAdmin && adminViewMode === 'explorer';
  const bannerNow = useAutoBannerNow();
  // Navigation State
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(initialFolderId !== undefined ? initialFolderId : null);
  const [history, setHistory] = useState<(string | null)[]>([initialFolderId !== undefined ? initialFolderId : null]);
  const [historyIndex, setHistoryIndex] = useState(0);

  // UI State
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<ExplorerViewMode>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);
  const [isProcessingMove, setIsProcessingMove] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Drag and Drop State
  const [draggedItem, setDraggedItem] = useState<DragPayload | null>(null);
  const [dropTargetFolderId, setDropTargetFolderId] = useState<string | null | 'PARENT_DROP'>(null);
  const [reorderDropTarget, setReorderDropTarget] = useState<{
    type: 'folder' | 'course';
    targetId: string;
    position: 'before' | 'after';
  } | null>(null);

  const notify = useCallback((msg: string) => {
    setNotification(msg);
    setTimeout(() => {
      setNotification((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  // Map folders by ID
  const foldersMap = useMemo(() => {
    const map = new Map<string, StudyFolder>();
    for (const f of folders) {
      if (f.id) map.set(f.id, f);
    }
    return map;
  }, [folders]);

  // Determine which folder a course belongs to
  const getCourseFolderId = useCallback(
    (course: StudyCourse): string | null => {
      if (course.folderId) return course.folderId;
      // Match by subject name to handle legacy courses
      const courseSubject = (course.subject || 'General Studies').trim().toLowerCase();
      const matched = folders.find(
        (f) => (f.name || '').trim().toLowerCase() === courseSubject
      );
      return matched?.id || null;
    },
    [folders]
  );

  // Current folder object
  const currentFolder = useMemo(() => {
    if (!currentFolderId) return null;
    return foldersMap.get(currentFolderId) || null;
  }, [currentFolderId, foldersMap]);

  const computeBreadcrumbsForId = useCallback(
    (folderId: string | null) => {
      const path: { id: string | null; name: string }[] = [{ id: null, name: 'Library' }];
      if (!folderId) return path;
      const visited = new Set<string>();
      let curr: StudyFolder | undefined = foldersMap.get(folderId);
      const chain: { id: string | null; name: string }[] = [];
      while (curr && curr.id && !visited.has(curr.id)) {
        visited.add(curr.id);
        chain.unshift({ id: curr.id, name: curr.name });
        if (!curr.parentId) break;
        curr = foldersMap.get(curr.parentId);
      }
      return [...path, ...chain];
    },
    [foldersMap]
  );

  // Compute breadcrumbs path
  const breadcrumbs = useMemo(
    () => computeBreadcrumbsForId(currentFolderId),
    [currentFolderId, computeBreadcrumbsForId]
  );

  useEffect(() => {
    if (initialFolderId && initialFolderId !== currentFolderId) {
      setCurrentFolderId(initialFolderId);
      setHistory([initialFolderId]);
      setHistoryIndex(0);
      // Expand all ancestors in tree sidebar
      const ancestors: string[] = [];
      const visited = new Set<string>();
      let curr = foldersMap.get(initialFolderId);
      while (curr && curr.id && !visited.has(curr.id)) {
        visited.add(curr.id);
        ancestors.push(curr.id);
        if (!curr.parentId) break;
        curr = foldersMap.get(curr.parentId);
      }
      if (ancestors.length > 0) {
        setExpandedFolderIds((prev) => new Set([...prev, ...ancestors]));
      }
    }
  }, [initialFolderId, foldersMap]);

  // Parent folder of the current folder
  const parentFolder = useMemo(() => {
    if (!currentFolder?.parentId) return null;
    return foldersMap.get(currentFolder.parentId) || null;
  }, [currentFolder, foldersMap]);

  // Child folders in current folder
  const currentSubfolders = useMemo(() => {
    const filtered = folders.filter((f) => {
      if (currentFolderId === null) {
        return !f.parentId;
      }
      return f.parentId === currentFolderId;
    });

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return filtered.filter((f) => f.name.toLowerCase().includes(q));
    }

    // Sort by order if set, else alphabetical
    return [...filtered].sort((a, b) => {
      if (typeof a.order === 'number' && typeof b.order === 'number') {
        return a.order - b.order;
      }
      return a.name.localeCompare(b.name);
    });
  }, [folders, currentFolderId, searchQuery]);

  // Courses directly inside current folder
  const currentCourses = useMemo(() => {
    const filtered = courses.filter((c) => {
      const fId = getCourseFolderId(c);
      return fId === currentFolderId;
    });

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return filtered.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.subject.toLowerCase().includes(q) ||
          (c.sourceFileName && c.sourceFileName.toLowerCase().includes(q))
      );
    }

    // Sort by order if set, else alphabetical title
    return [...filtered].sort((a, b) => {
      if (typeof a.order === 'number' && typeof b.order === 'number') {
        return a.order - b.order;
      }
      return a.title.localeCompare(b.title);
    });
  }, [courses, currentFolderId, getCourseFolderId, searchQuery]);

  // Course counts per folder (including subfolders)
  const folderCounts = useMemo(() => {
    const counts = new Map<string, { directCourses: number; subfoldersCount: number }>();
    for (const f of folders) {
      if (!f.id) continue;
      counts.set(f.id, { directCourses: 0, subfoldersCount: 0 });
    }

    for (const f of folders) {
      if (f.parentId && counts.has(f.parentId)) {
        counts.get(f.parentId)!.subfoldersCount++;
      }
    }

    for (const c of courses) {
      const fId = getCourseFolderId(c);
      if (fId && counts.has(fId)) {
        counts.get(fId)!.directCourses++;
      }
    }

    return counts;
  }, [folders, courses, getCourseFolderId]);

  // Navigation handlers with history
  const navigateToFolder = useCallback(
    (folderId: string | null) => {
      if (folderId === currentFolderId) return;
      const nextHistory = history.slice(0, historyIndex + 1);
      nextHistory.push(folderId);
      setHistory(nextHistory);
      setHistoryIndex(nextHistory.length - 1);
      setCurrentFolderId(folderId);
      setConfirmDeleteFolderId(null);
      setConfirmDeleteCourseId(null);
      setSearchQuery('');

      if (folderId) {
        setExpandedFolderIds((prev) => new Set([...prev, folderId]));
      }
      onFolderChange?.(folderId, computeBreadcrumbsForId(folderId));
    },
    [currentFolderId, history, historyIndex, onFolderChange, computeBreadcrumbsForId]
  );

  const handleGoBack = useCallback(() => {
    if (historyIndex > 0) {
      const newIdx = historyIndex - 1;
      const nextId = history[newIdx];
      setHistoryIndex(newIdx);
      setCurrentFolderId(nextId);
      onFolderChange?.(nextId, computeBreadcrumbsForId(nextId));
    }
  }, [history, historyIndex, onFolderChange, computeBreadcrumbsForId]);

  const handleGoForward = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const newIdx = historyIndex + 1;
      const nextId = history[newIdx];
      setHistoryIndex(newIdx);
      setCurrentFolderId(nextId);
      onFolderChange?.(nextId, computeBreadcrumbsForId(nextId));
    }
  }, [history, historyIndex, onFolderChange, computeBreadcrumbsForId]);

  const handleGoUp = useCallback(() => {
    if (currentFolderId === null) return;
    const targetParentId = currentFolder?.parentId || null;
    navigateToFolder(targetParentId);
  }, [currentFolderId, currentFolder, navigateToFolder]);

  // Toggle tree node expansion
  const toggleExpand = useCallback((folderId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setExpandedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  }, []);

  // DRAG AND DROP HANDLERS (ADMIN EXPLORER EDIT MODE ONLY)
  const handleDragStart = useCallback(
    (e: React.DragEvent, payload: DragPayload) => {
      if (!canEdit) return;
      setDraggedItem(payload);
      e.dataTransfer.setData('application/json', JSON.stringify(payload));
      e.dataTransfer.effectAllowed = 'move';
    },
    [canEdit]
  );

  const handleDragEnd = useCallback(() => {
    setDraggedItem(null);
    setDropTargetFolderId(null);
    setReorderDropTarget(null);
  }, []);

  // Validation: can item be dropped into target folder?
  const canDropIntoFolder = useCallback(
    (targetFolderId: string | null): boolean => {
      if (!canEdit || !draggedItem) return false;
      if (draggedItem.type === 'course') {
        // Can drop course into any folder except its current one
        return draggedItem.originFolderId !== targetFolderId;
      }
      if (draggedItem.type === 'folder') {
        // Cannot drop folder into itself
        if (draggedItem.id === targetFolderId) return false;
        // Cannot drop folder into its current parent (it's already there)
        if (draggedItem.originParentId === targetFolderId) return false;
        // Cannot drop into one of its descendants
        if (targetFolderId && isDescendantFolder(targetFolderId, draggedItem.id, folders)) {
          return false;
        }
        return true;
      }
      return false;
    },
    [canEdit, draggedItem, folders]
  );

  // Drop execution into a target folder or root
  const executeDropIntoFolder = useCallback(
    async (targetFolderId: string | null, targetFolderName: string) => {
      if (!draggedItem || !canEdit || isProcessingMove) return;

      setIsProcessingMove(true);
      try {
        if (draggedItem.type === 'course') {
          await onMoveCourseToFolder(draggedItem.id, targetFolderId, targetFolderName);
          notify(`Moved "${draggedItem.name}" to ${targetFolderName}`);
        } else if (draggedItem.type === 'folder') {
          await onMoveOrNestFolder(draggedItem.id, targetFolderId);
          notify(`Moved folder "${draggedItem.name}" into ${targetFolderName}`);
        }
      } catch (err: any) {
        notify(formatUserError(err, 'Move failed. Please try again.'));
      } finally {
        setIsProcessingMove(false);
        handleDragEnd();
      }
    },
    [draggedItem, canEdit, isProcessingMove, onMoveCourseToFolder, onMoveOrNestFolder, notify, handleDragEnd]
  );

  // Reorder drop execution
  const executeReorder = useCallback(
    async (
      droppedItem: DragPayload,
      targetId: string,
      position: 'before' | 'after',
      itemType: 'folder' | 'course'
    ) => {
      if (!canEdit || isProcessingMove) return;
      if (droppedItem.id === targetId) return;

      setIsProcessingMove(true);
      try {
        if (itemType === 'folder') {
          const list = [...currentSubfolders];
          const fromIndex = list.findIndex((f) => f.id === droppedItem.id);
          const toIndex = list.findIndex((f) => f.id === targetId);

          if (fromIndex !== -1 && toIndex !== -1) {
            const [moved] = list.splice(fromIndex, 1);
            const insertIndex = position === 'before' ? toIndex : toIndex + 1;
            list.splice(insertIndex > fromIndex ? insertIndex - 1 : insertIndex, 0, moved);

            const reordered = list.map((f, idx) => ({
              id: f.id!,
              order: idx + 1,
              parentId: currentFolderId,
            }));
            await onReorderFolders(reordered);
            notify(`Updated folder order`);
          }
        } else {
          const list = [...currentCourses];
          const fromIndex = list.findIndex((c) => c.id === droppedItem.id);
          const toIndex = list.findIndex((c) => c.id === targetId);

          if (fromIndex !== -1 && toIndex !== -1) {
            const [moved] = list.splice(fromIndex, 1);
            const insertIndex = position === 'before' ? toIndex : toIndex + 1;
            list.splice(insertIndex > fromIndex ? insertIndex - 1 : insertIndex, 0, moved);

            const reordered = list.map((c, idx) => ({
              id: c.id,
              order: idx + 1,
              folderId: currentFolderId,
            }));
            await onReorderCourses(reordered);
            notify(`Updated chapter order`);
          }
        }
      } catch (err: any) {
        notify(formatUserError(err, 'Reorder failed. Please try again.'));
      } finally {
        setIsProcessingMove(false);
        handleDragEnd();
      }
    },
    [
      canEdit,
      isProcessingMove,
      currentSubfolders,
      currentCourses,
      currentFolderId,
      onReorderFolders,
      onReorderCourses,
      notify,
      handleDragEnd,
    ]
  );

  // Recursive Tree Node Component
  const TreeNode = ({
    nodeFolder,
    depth = 0,
  }: {
    nodeFolder: StudyFolder;
    depth?: number;
  }) => {
    const isExpanded = expandedFolderIds.has(nodeFolder.id || '');
    const isSelected = currentFolderId === nodeFolder.id;
    const counts = folderCounts.get(nodeFolder.id || '') || {
      directCourses: 0,
      subfoldersCount: 0,
    };

    const childrenFolders = useMemo(() => {
      return folders
        .filter((f) => f.parentId === nodeFolder.id)
        .sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name));
    }, [nodeFolder.id]);

    const hasChildren = childrenFolders.length > 0;
    const canDropHere = canDropIntoFolder(nodeFolder.id || null);
    const isDropOver = dropTargetFolderId === nodeFolder.id;

    return (
      <div className="select-none text-xs">
        <div
          draggable={canEdit}
          onDragStart={(e) => {
            if (!canEdit || !nodeFolder.id) return;
            handleDragStart(e, {
              type: 'folder',
              id: nodeFolder.id,
              name: nodeFolder.name,
              originParentId: nodeFolder.parentId || null,
            });
          }}
          onDragOver={(e) => {
            if (!canEdit || !canDropHere) return;
            e.preventDefault();
            e.stopPropagation();
            setDropTargetFolderId(nodeFolder.id || null);
          }}
          onDragLeave={(e) => {
            e.stopPropagation();
            if (dropTargetFolderId === nodeFolder.id) {
              setDropTargetFolderId(null);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (canEdit && canDropHere && nodeFolder.id) {
              executeDropIntoFolder(nodeFolder.id, nodeFolder.name);
            }
          }}
          onClick={() => navigateToFolder(nodeFolder.id || null)}
          style={{ paddingLeft: `${depth * 12 + 6}px` }}
          className={`group flex items-center justify-between gap-1 py-1.5 pr-2 rounded-lg cursor-pointer transition-colors ${
            isSelected
              ? 'bg-emerald-100 text-emerald-950 font-semibold'
              : isDropOver && canDropHere
              ? 'bg-amber-100 border-2 border-dashed border-amber-500 text-amber-900 font-semibold'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center gap-1 min-w-0 flex-1">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => toggleExpand(nodeFolder.id || '', e)}
                className="p-0.5 rounded-sm hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <span className="w-4" />
            )}

            {isSelected ? (
              <FolderOpen className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <Folder className="w-4 h-4 text-amber-600 shrink-0" />
            )}

            <span className="truncate">{nodeFolder.name}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0 text-[10px] font-mono text-slate-400 group-hover:text-slate-600">
            {isAdmin && nodeFolder.isReleased === false && (
              <Lock className="w-3 h-3 text-amber-600 shrink-0" />
            )}
            {counts.directCourses > 0 && <span>{counts.directCourses}c</span>}
            {counts.subfoldersCount > 0 && <span>{counts.subfoldersCount}f</span>}
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="space-y-0.5 mt-0.5">
            {childrenFolders.map((child) => (
              <TreeNode key={child.id} nodeFolder={child} depth={depth + 1} />
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col bg-slate-50 border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      {/* Toast Notification */}
      {notification && (
        <div className="bg-slate-900 text-white text-xs px-4 py-2 font-medium flex items-center justify-between border-b border-slate-800 animate-in fade-in">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span>{notification}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Explorer Top Toolbar */}
      <div className="bg-white border-b border-slate-200 p-3 sm:p-4 flex flex-col gap-3">
        {/* Navigation & Address Row */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Back / Forward / Up / Tree toggle */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              disabled={historyIndex <= 0}
              onClick={handleGoBack}
              title="Back"
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={historyIndex >= history.length - 1}
              onClick={handleGoForward}
              title="Forward"
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={currentFolderId === null}
              onClick={handleGoUp}
              title="Up one level"
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <div className="h-4 w-px bg-slate-300 mx-0.5" />
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              title={sidebarOpen ? 'Hide Folder Tree' : 'Show Folder Tree'}
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white cursor-pointer transition-colors"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Breadcrumbs Address Bar - Also Droppable! */}
          <div className="flex-1 min-w-[220px] flex items-center bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs overflow-x-auto scrollbar-none">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              const isDropOverThis = dropTargetFolderId === (crumb.id || 'ROOT_BREADCRUMB');
              const canDropCrumb = canDropIntoFolder(crumb.id);

              return (
                <div key={crumb.id || 'root'} className="flex items-center shrink-0">
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 mx-1 shrink-0" />}
                  <button
                    type="button"
                    onClick={() => navigateToFolder(crumb.id)}
                    onDragOver={(e) => {
                      if (!canEdit || !canDropCrumb) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setDropTargetFolderId(crumb.id || 'ROOT_BREADCRUMB');
                    }}
                    onDragLeave={(e) => {
                      e.stopPropagation();
                      if (dropTargetFolderId === (crumb.id || 'ROOT_BREADCRUMB')) {
                        setDropTargetFolderId(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (canEdit && canDropCrumb) {
                        executeDropIntoFolder(crumb.id, crumb.name);
                      }
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                      isLast
                        ? 'font-bold text-slate-900 bg-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                    } ${
                      isDropOverThis && canDropCrumb
                        ? 'bg-amber-100 ring-2 ring-amber-500 font-bold text-amber-900'
                        : ''
                    }`}
                  >
                    {idx === 0 ? (
                      <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Folder className="w-3.5 h-3.5 text-amber-600" />
                    )}
                    <span>{crumb.name}</span>
                  </button>
                </div>
              );
            })}
            {currentFolderId && (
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
                className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors shrink-0 cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3 h-3" />
                    <span>Share</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Search bar in current folder */}
          <div className="relative w-full sm:w-56 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search current folder..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 text-xs cursor-pointer"
              >
                ✕
              </button>
            )}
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-wait"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  isReloadingLibrary ? 'animate-spin text-emerald-600' : 'text-slate-500'
                }`}
              />
              <span>{isReloadingLibrary ? 'Reloading...' : 'Reload'}</span>
            </button>
          )}

          {/* View mode switcher */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Large Icons"
              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                viewMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('compact')}
              title="Compact Grid"
              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                viewMode === 'compact'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="Detailed List"
              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Action Toolbar Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && onChangeAdminViewMode && (
              <div
                className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 mr-1"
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

            {canEdit ? (
              <>
                <button
                  type="button"
                  onClick={() => onCreateFolder(currentFolderId, currentFolder?.name)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {currentFolder ? `New Subfolder in ${currentFolder.name}` : 'New Subject Folder'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenUpload(currentFolder?.name || '', currentFolderId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Upload PDF Here</span>
                </button>
                {onOpenRequests && (
                  <button
                    type="button"
                    onClick={onOpenRequests}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition-colors cursor-pointer"
                  >
                    <Inbox className="w-3.5 h-3.5 text-amber-600" />
                    <span>Requests ({pendingRequestsCount})</span>
                  </button>
                )}
                {currentFolder && (
                  <button
                    type="button"
                    onClick={() =>
                      onEditFolder(
                        currentFolder,
                        folderCounts.get(currentFolder.id!)?.directCourses || 0
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Rename/Move Folder</span>
                  </button>
                )}
              </>
            ) : (
              !isAdmin &&
              onRequestChapter && (
                <button
                  type="button"
                  onClick={onRequestChapter}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Request a Chapter</span>
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-3 text-slate-500 font-mono text-[11px]">
            <span>
              {currentSubfolders.length} {currentSubfolders.length === 1 ? 'folder' : 'folders'}
            </span>
            <span>·</span>
            <span>
              {currentCourses.length} {currentCourses.length === 1 ? 'chapter' : 'chapters'}
            </span>
            {canEdit && (
              <>
                <span>·</span>
                <span className="text-emerald-700 font-sans font-semibold">
                  Drag items to reorder or move between folders
                </span>
              </>
            )}
            {isAdmin && !canEdit && (
              <>
                <span>·</span>
                <span className="text-slate-600 font-sans font-semibold">
                  Viewing as students &amp; learners see it
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Explorer Body: Sidebar Tree + Content Viewport */}
      <div className="flex-1 flex overflow-hidden min-h-[520px]">
        {/* Left Sidebar: Collapsible Hierarchical Folder Tree */}
        {sidebarOpen && (
          <aside
            data-xmas-card={christmasActive ? 'sidebar' : undefined}
            className={`relative w-64 shrink-0 bg-white border-r flex flex-col p-3 overflow-y-auto ${
              christmasActive ? 'christmas-card-sidebar border-amber-200' : 'border-slate-200'
            }`}
          >
            {newYearActive ? (
              <NewYearCardOrnaments variant="sidebar" />
            ) : (
              christmasActive && <ChristmasCardOrnaments variant="sidebar" />
            )}
            <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase tracking-wider px-2 mb-2">
              <span>Folder Directory</span>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => onCreateFolder(null)}
                  title="Create Root Folder"
                  className="p-1 rounded-md hover:bg-slate-100 text-slate-500 hover:text-emerald-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Root Library Node */}
            <div
              onClick={() => navigateToFolder(null)}
              onDragOver={(e) => {
                if (!canEdit || !canDropIntoFolder(null)) return;
                e.preventDefault();
                e.stopPropagation();
                setDropTargetFolderId('ROOT_TREE_NODE');
              }}
              onDragLeave={(e) => {
                e.stopPropagation();
                if (dropTargetFolderId === 'ROOT_TREE_NODE') {
                  setDropTargetFolderId(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (canEdit && canDropIntoFolder(null)) {
                  executeDropIntoFolder(null, 'Library (Root)');
                }
              }}
              className={`flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg text-xs cursor-pointer mb-1 transition-colors ${
                currentFolderId === null
                  ? 'bg-emerald-100 text-emerald-950 font-semibold'
                  : dropTargetFolderId === 'ROOT_TREE_NODE'
                  ? 'bg-amber-100 border-2 border-dashed border-amber-500 text-amber-900 font-semibold'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="truncate">All Library (Root)</span>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {courses.length}
              </span>
            </div>

            {/* Hierarchical Root Folders */}
            <div className="space-y-0.5">
              {folders
                .filter((f) => !f.parentId)
                .sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name))
                .map((rootFolder) => (
                  <TreeNode key={rootFolder.id} nodeFolder={rootFolder} depth={0} />
                ))}
            </div>
          </aside>
        )}

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col p-4 sm:p-6 overflow-y-auto space-y-6 bg-slate-50">
          {/* Drop Zone: Drag outside to parent folder or root */}
          {canEdit && currentFolderId !== null && (
            <div
              onDragOver={(e) => {
                const targetParentId = currentFolder?.parentId || null;
                if (!canDropIntoFolder(targetParentId)) return;
                e.preventDefault();
                setDropTargetFolderId('PARENT_DROP');
              }}
              onDragLeave={() => {
                if (dropTargetFolderId === 'PARENT_DROP') {
                  setDropTargetFolderId(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                const targetParentId = currentFolder?.parentId || null;
                const targetName = parentFolder ? parentFolder.name : 'Library (Root)';
                if (canDropIntoFolder(targetParentId)) {
                  executeDropIntoFolder(targetParentId, targetName);
                }
              }}
              className={`border-2 border-dashed rounded-xl py-2.5 px-4 text-center transition-all ${
                dropTargetFolderId === 'PARENT_DROP'
                  ? 'border-amber-500 bg-amber-50 text-amber-900 font-bold scale-[1.01]'
                  : 'border-slate-300 bg-white/70 text-slate-500 hover:border-slate-400'
              }`}
            >
              <p className="text-xs inline-flex items-center gap-2">
                <ArrowUp className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  Drop here to move item outside to{' '}
                  <strong className="text-slate-800">
                    {parentFolder ? parentFolder.name : 'Root Library'}
                  </strong>
                </span>
              </p>
            </div>
          )}

          {/* Current Folder Info Banner if inside a folder */}
          {currentFolder && (
            <div
              data-xmas-card={christmasActive ? 'subfolder' : undefined}
              className={`relative overflow-hidden bg-white border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 ${
                christmasActive ? 'christmas-card-subfolder border-sky-300' : 'border-slate-200'
              }`}
            >
              {newYearActive ? (
                <NewYearCardOrnaments variant="subfolder" />
              ) : (
                christmasActive && <ChristmasCardOrnaments variant="subfolder" />
              )}
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                  <FolderOpen className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="font-display text-lg font-bold text-slate-900">
                      {currentFolder.name}
                    </h1>
                    {isAdmin && currentFolder.isReleased === false && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-200 rounded-md">
                        <Lock className="w-3 h-3" />
                        <span>Secret</span>
                      </span>
                    )}
                  </div>
                  {currentFolder.description && (
                    <p className="text-xs text-slate-500 max-w-xl">
                      {currentFolder.description}
                    </p>
                  )}
                </div>
              </div>

              {canEdit && (
                <div className="flex items-center gap-2">
                  {onToggleFolderRelease && (
                    <button
                      type="button"
                      onClick={() =>
                        void onToggleFolderRelease(
                          currentFolder,
                          currentFolder.isReleased === false
                        )
                      }
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                        currentFolder.isReleased === false
                          ? 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                          : 'text-amber-900 bg-amber-50 hover:bg-amber-100 border-amber-200'
                      }`}
                    >
                      {currentFolder.isReleased === false ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Release Folder</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Keep Secret</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onEditFolder(
                        currentFolder,
                        folderCounts.get(currentFolder.id!)?.directCourses || 0
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  {confirmDeleteFolderId === currentFolder.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onDeleteFolder(currentFolder, currentCourses)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFolderId(null)}
                        className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteFolderId(currentFolder.id!)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Empty State */}
          {currentSubfolders.length === 0 && currentCourses.length === 0 && (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center space-y-3">
              <FolderOpen className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="font-display text-lg font-bold text-slate-900">
                {currentFolder ? `${currentFolder.name} is empty` : 'No study materials in root'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {canEdit
                  ? 'Drag and drop folders or chapters here, or use the buttons above to create subfolders and upload PDFs.'
                  : 'No materials have been added here yet. Request a chapter to get study modules created!'}
              </p>
              {canEdit && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onCreateFolder(currentFolderId, currentFolder?.name)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                  >
                    <FolderPlus className="w-4 h-4 text-emerald-600" />
                    <span>Create Subfolder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenUpload(currentFolder?.name || '', currentFolderId)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
                  >
                    <UploadCloud className="w-4 h-4" />
                    <span>Upload PDF</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* SUBFOLDERS SECTION */}
          {currentSubfolders.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
                <span className="flex items-center gap-1.5">
                  <Folder className="w-3.5 h-3.5 text-amber-500" />
                  <span>Folders ({currentSubfolders.length})</span>
                </span>
                {canEdit && (
                  <span className="text-[11px] font-normal text-slate-400">
                    Drag on top of a folder to nest inside, or between folders to reorder
                  </span>
                )}
              </div>

              {viewMode === 'grid' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {currentSubfolders.map((folder) => {
                    const counts = folderCounts.get(folder.id!) || {
                      directCourses: 0,
                      subfoldersCount: 0,
                    };
                    const isDropTarget = dropTargetFolderId === folder.id;
                    const canDrop = canDropIntoFolder(folder.id || null);
                    const isReorderTarget =
                      reorderDropTarget?.type === 'folder' &&
                      reorderDropTarget.targetId === folder.id;

                    return (
                      <div
                        key={folder.id}
                        draggable={canEdit}
                        onDragStart={(e) => {
                          if (!canEdit || !folder.id) return;
                          handleDragStart(e, {
                            type: 'folder',
                            id: folder.id,
                            name: folder.name,
                            originParentId: currentFolderId,
                          });
                        }}
                        onDragOver={(e) => {
                          if (!canEdit) return;
                          e.preventDefault();
                          // Determine whether hovering to nest inside or reorder
                          const rect = e.currentTarget.getBoundingClientRect();
                          const relativeY = e.clientY - rect.top;
                          const height = rect.height;

                          if (
                            draggedItem?.type === 'folder' &&
                            draggedItem.id !== folder.id &&
                            (relativeY < height * 0.25 || relativeY > height * 0.75)
                          ) {
                            // Reorder zone
                            setDropTargetFolderId(null);
                            setReorderDropTarget({
                              type: 'folder',
                              targetId: folder.id!,
                              position: relativeY < height * 0.5 ? 'before' : 'after',
                            });
                          } else if (canDrop) {
                            // Nest zone
                            setReorderDropTarget(null);
                            setDropTargetFolderId(folder.id!);
                          }
                        }}
                        onDragLeave={() => {
                          if (dropTargetFolderId === folder.id) setDropTargetFolderId(null);
                          if (reorderDropTarget?.targetId === folder.id)
                            setReorderDropTarget(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (!canEdit) return;
                          if (
                            reorderDropTarget?.type === 'folder' &&
                            draggedItem &&
                            draggedItem.type === 'folder'
                          ) {
                            executeReorder(
                              draggedItem,
                              reorderDropTarget.targetId,
                              reorderDropTarget.position,
                              'folder'
                            );
                          } else if (canDrop && folder.id) {
                            executeDropIntoFolder(folder.id, folder.name);
                          }
                        }}
                        className={`group relative flex flex-col transition-all select-none ${
                          isReorderTarget && reorderDropTarget?.position === 'before'
                            ? 'border-t-4 border-t-emerald-500'
                            : isReorderTarget && reorderDropTarget?.position === 'after'
                            ? 'border-b-4 border-b-emerald-500'
                            : ''
                        }`}
                      >
                        {/* Tactile Folder Tab Lip */}
                        <div
                          className={`ml-3 w-24 h-2.5 rounded-t-lg transition-colors ${
                            isDropTarget && canDrop
                              ? 'bg-amber-300'
                              : christmasActive
                              ? currentFolderId
                                ? 'bg-sky-100 group-hover:bg-sky-200'
                                : 'bg-emerald-100 group-hover:bg-emerald-200'
                              : 'bg-amber-100 group-hover:bg-amber-200'
                          }`}
                        />
                        {(() => {
                          const effectiveBanner = getEffectiveBanner(folder, bannerNow);
                          const autoBanner = getAutoStatusBanner(folder, bannerNow);
                          const showSecondaryAuto =
                            effectiveBanner &&
                            !effectiveBanner.isAuto &&
                            autoBanner &&
                            effectiveBanner.text.toUpperCase() !== autoBanner.text;
                          const isSubfolderTile = Boolean(currentFolderId);
                          return (
                            <div
                              data-xmas-card={
                                christmasActive
                                  ? isSubfolderTile
                                    ? 'subfolder'
                                    : 'folder'
                                  : undefined
                              }
                              onClick={() => navigateToFolder(folder.id || null)}
                              className={`relative overflow-hidden bg-white border rounded-xl rounded-tl-sm p-4 cursor-pointer transition-all flex flex-col justify-between shadow-2xs hover:shadow-md ${
                                christmasActive
                                  ? isSubfolderTile
                                    ? 'christmas-card-subfolder'
                                    : 'christmas-card-folder'
                                  : ''
                              } ${
                                effectiveBanner ? 'pt-8' : ''
                              } ${
                                isDropTarget && canDrop
                                  ? 'border-2 border-dashed border-amber-500 bg-amber-50/60 scale-[1.02]'
                                  : christmasActive
                                  ? isSubfolderTile
                                    ? 'border-sky-300 hover:border-sky-400'
                                    : 'border-emerald-300 hover:border-emerald-400'
                                  : 'border-slate-200 hover:border-emerald-300'
                              }`}
                            >
                              <DiagonalCornerBanner
                                text={effectiveBanner?.text}
                                color={effectiveBanner?.color}
                              />
                              {newYearActive ? (
                                <NewYearCardOrnaments
                                  variant={isSubfolderTile ? 'subfolder' : 'folder'}
                                />
                              ) : (
                                christmasActive && (
                                  <ChristmasCardOrnaments
                                    variant={isSubfolderTile ? 'subfolder' : 'folder'}
                                  />
                                )
                              )}
                              <div>
                                <div className="flex items-start justify-between gap-2 mb-3">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0 group-hover:bg-emerald-50 group-hover:text-emerald-700 transition-colors">
                                      <Folder className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <h3 className="font-display text-sm font-bold text-slate-900 truncate group-hover:text-emerald-700">
                                          {folder.name}
                                        </h3>
                                        {isAdmin && folder.isReleased === false && (
                                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200 rounded-md shrink-0">
                                            <Lock className="w-2.5 h-2.5" />
                                            <span>Secret</span>
                                          </span>
                                        )}
                                        {folder.folderRole && folder.folderRole !== 'general' && (() => {
                                          const roleMeta = getFolderRoleMeta(folder.folderRole);
                                          return (
                                            <span
                                              className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold border rounded-md shrink-0 ${roleMeta.badgeClassName}`}
                                            >
                                              {roleMeta.shortLabel}
                                            </span>
                                          );
                                        })()}
                                        {showSecondaryAuto && (
                                          <CompactCornerBannerTag
                                            text={autoBanner.text}
                                            color={autoBanner.color}
                                          />
                                        )}
                                      </div>
                                      <p className="text-[11px] font-mono text-slate-400">
                                        {counts.directCourses} ch · {counts.subfoldersCount} sub
                                      </p>
                                    </div>
                                  </div>
                              {canEdit && (
                                <GripVertical className="w-4 h-4 text-slate-300 group-hover:text-slate-500 shrink-0 cursor-grab" />
                              )}
                            </div>

                            {folder.description && (
                              <p className="text-xs text-slate-500 line-clamp-2 mb-2">
                                {folder.description}
                              </p>
                            )}
                          </div>

                          {/* Quick Admin Actions */}
                          {canEdit && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-end gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              {onToggleFolderRelease && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onToggleFolderRelease(folder, folder.isReleased === false)
                                  }
                                  title={
                                    folder.isReleased === false
                                      ? 'Release folder to users'
                                      : 'Keep folder secret (admin only)'
                                  }
                                  className={`p-1 rounded-md cursor-pointer ${
                                    folder.isReleased === false
                                      ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                      : 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                  }`}
                                >
                                  {folder.isReleased === false ? (
                                    <Eye className="w-3.5 h-3.5" />
                                  ) : (
                                    <Lock className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onEditFolder(folder, counts.directCourses)}
                                title="Edit folder"
                                className="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteFolder(folder, [])}
                                title="Delete folder"
                                className="p-1 rounded-md text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Compact & List Views for Folders */}
              {(viewMode === 'compact' || viewMode === 'list') && (
                <div
                  className={
                    viewMode === 'compact'
                      ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2'
                      : 'space-y-1'
                  }
                >
                  {currentSubfolders.map((folder) => {
                    const counts = folderCounts.get(folder.id!) || {
                      directCourses: 0,
                      subfoldersCount: 0,
                    };
                    const isDropTarget = dropTargetFolderId === folder.id;
                    const canDrop = canDropIntoFolder(folder.id || null);

                    return (
                      <div
                        key={folder.id}
                        draggable={canEdit}
                        onDragStart={(e) => {
                          if (!canEdit || !folder.id) return;
                          handleDragStart(e, {
                            type: 'folder',
                            id: folder.id,
                            name: folder.name,
                            originParentId: currentFolderId,
                          });
                        }}
                        onDragOver={(e) => {
                          if (!canEdit || !canDrop) return;
                          e.preventDefault();
                          setDropTargetFolderId(folder.id!);
                        }}
                        onDragLeave={() => {
                          if (dropTargetFolderId === folder.id) setDropTargetFolderId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (canEdit && canDrop && folder.id) {
                            executeDropIntoFolder(folder.id, folder.name);
                          }
                        }}
                        onClick={() => navigateToFolder(folder.id || null)}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border cursor-pointer select-none transition-all shadow-2xs hover:shadow-xs ${
                          isDropTarget && canDrop
                            ? 'border-2 border-dashed border-amber-500 bg-amber-50 font-bold'
                            : 'border-slate-200 hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {canEdit && (
                            <GripVertical className="w-3.5 h-3.5 text-slate-300 hover:text-slate-600 shrink-0 cursor-grab" />
                          )}
                          <Folder className="w-4 h-4 text-amber-600 shrink-0" />
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            {folder.name}
                          </span>
                          {isAdmin && folder.isReleased === false && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200 rounded-md shrink-0">
                              <Lock className="w-2.5 h-2.5" />
                              <span>Secret</span>
                            </span>
                          )}
                          {(() => {
                            const effectiveFolder = getEffectiveBanner(folder, bannerNow);
                            const autoFolder = getAutoStatusBanner(folder, bannerNow);
                            return (
                              <>
                                <CompactCornerBannerTag
                                  text={effectiveFolder?.text}
                                  color={effectiveFolder?.color}
                                />
                                {effectiveFolder &&
                                  !effectiveFolder.isAuto &&
                                  autoFolder &&
                                  effectiveFolder.text.toUpperCase() !== autoFolder.text && (
                                    <CompactCornerBannerTag
                                      text={autoFolder.text}
                                      color={autoFolder.color}
                                    />
                                  )}
                              </>
                            );
                          })()}
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {counts.directCourses} ch
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* CHAPTERS / FILES SECTION */}
          {currentCourses.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
                <span className="flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Chapters & Lesson Packs ({currentCourses.length})</span>
                </span>
                {canEdit && (
                  <span className="text-[11px] font-normal text-slate-400">
                    Drag between chapters to reorder, or drag into a folder / breadcrumb to move
                  </span>
                )}
              </div>

              {/* GRID VIEW */}
              {viewMode === 'grid' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {currentCourses.map((course) => {
                    const totalLessons = course.gamifiedCourse?.lessons?.length || 0;
                    const doneLessons = course.completedLessonIds?.length || 0;
                    const pct =
                      totalLessons > 0 ? Math.round((doneLessons / totalLessons) * 100) : 0;
                    const isSelected = selectedCourseId === course.id;
                    const isReorderTarget =
                      reorderDropTarget?.type === 'course' &&
                      reorderDropTarget.targetId === course.id;
                    const effectiveCourseBanner = getEffectiveBanner(course, bannerNow);
                    const autoCourseBanner = getAutoStatusBanner(course, bannerNow);
                    const showSecondaryCourseAuto =
                      effectiveCourseBanner &&
                      !effectiveCourseBanner.isAuto &&
                      autoCourseBanner &&
                      effectiveCourseBanner.text.toUpperCase() !== autoCourseBanner.text;

                    return (
                      <article
                        key={course.id}
                        data-xmas-card={christmasActive ? 'lesson' : undefined}
                        draggable={canEdit}
                        onDragStart={(e) => {
                          if (!canEdit) return;
                          handleDragStart(e, {
                            type: 'course',
                            id: course.id,
                            name: course.title,
                            originFolderId: currentFolderId,
                          });
                        }}
                        onDragOver={(e) => {
                          if (!canEdit) return;
                          if (draggedItem?.type !== 'course') return;
                          e.preventDefault();
                          const rect = e.currentTarget.getBoundingClientRect();
                          const relativeY = e.clientY - rect.top;
                          setReorderDropTarget({
                            type: 'course',
                            targetId: course.id,
                            position: relativeY < rect.height * 0.5 ? 'before' : 'after',
                          });
                        }}
                        onDragLeave={() => {
                          if (reorderDropTarget?.targetId === course.id) {
                            setReorderDropTarget(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (!canEdit) return;
                          if (
                            reorderDropTarget?.type === 'course' &&
                            draggedItem &&
                            draggedItem.type === 'course'
                          ) {
                            executeReorder(
                              draggedItem,
                              reorderDropTarget.targetId,
                              reorderDropTarget.position,
                              'course'
                            );
                          }
                        }}
                        className={`relative overflow-hidden bg-white border rounded-2xl p-5 flex flex-col justify-between transition-all select-none shadow-2xs hover:shadow-md ${
                          christmasActive ? 'christmas-card-lesson' : ''
                        } ${
                          effectiveCourseBanner ? 'pt-8' : ''
                        } ${
                          isSelected ? 'ring-2 ring-emerald-500' : ''
                        } ${
                          isReorderTarget && reorderDropTarget?.position === 'before'
                            ? 'border-t-4 border-t-emerald-500'
                            : isReorderTarget && reorderDropTarget?.position === 'after'
                            ? 'border-b-4 border-b-emerald-500'
                            : christmasActive
                            ? 'border-rose-200 hover:border-emerald-400'
                            : 'border-slate-200'
                        }`}
                      >
                        <DiagonalCornerBanner
                          text={effectiveCourseBanner?.text}
                          color={effectiveCourseBanner?.color}
                        />
                        {newYearActive ? (
                          <NewYearCardOrnaments variant="lesson" />
                        ) : (
                          christmasActive && <ChristmasCardOrnaments variant="lesson" />
                        )}
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-emerald-700 truncate">
                                {course.subject}
                              </span>
                              {showSecondaryCourseAuto && (
                                <CompactCornerBannerTag
                                  text={autoCourseBanner.text}
                                  color={autoCourseBanner.color}
                                />
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isAdmin && course.isReleased === false && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200 rounded-md">
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>Secret</span>
                                </span>
                              )}
                              <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded-md">
                                {course.difficulty}
                              </span>
                              {canEdit && (
                                <GripVertical className="w-4 h-4 text-slate-300 hover:text-slate-600 cursor-grab" />
                              )}
                            </div>
                          </div>

                          <h3 className="font-display text-base font-bold text-slate-900 leading-snug mb-1">
                            {course.title}
                          </h3>
                          <p className="text-xs text-slate-400 truncate mb-2">
                            {course.sourceFileName}
                          </p>
                          {isAdmin &&
                            (() => {
                              const meta = adminCourseMetaMap?.[course.id];
                              const model = meta?.lastRegeneratedByModel || meta?.generatedByModel;
                              if (!model) return null;
                              return (
                                <div className="mb-2.5">
                                  <span
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-md max-w-full truncate"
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

                          {/* Progress */}
                          <div className="space-y-1 mb-4">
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

                        {/* Actions */}
                        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onLaunchNotes(course.id)}
                              className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                            >
                              Notes
                            </button>
                            {course.gamifiedCourse?.enabled && (
                              <button
                                type="button"
                                onClick={() => onLaunchClimb(course.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                              >
                                <Mountain className="w-3 h-3" />
                                Climb
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onLaunchQuiz(course.id)}
                              className="px-2.5 py-1 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg cursor-pointer"
                            >
                              Quiz
                            </button>
                            <button
                              type="button"
                              onClick={() => onLaunchCards(course.id)}
                              className="px-2.5 py-1 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg cursor-pointer"
                            >
                              Cards
                            </button>
                          </div>

                          {canEdit && (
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
                                  className={`p-1 rounded-md cursor-pointer ${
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
                                title="Edit chapter or move"
                                className="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteCourseId === course.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => onDeleteCourse(course.id)}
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
                                  className="p-1 rounded-md text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* COMPACT VIEW */}
              {viewMode === 'compact' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {currentCourses.map((course) => (
                    <div
                      key={course.id}
                      draggable={canEdit}
                      onDragStart={(e) => {
                        if (!canEdit) return;
                        handleDragStart(e, {
                          type: 'course',
                          id: course.id,
                          name: course.title,
                          originFolderId: currentFolderId,
                        });
                      }}
                      className="bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-3 flex items-center justify-between gap-3 shadow-2xs hover:shadow-xs cursor-pointer"
                      onClick={() => onLaunchNotes(course.id)}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {canEdit && (
                          <GripVertical
                            onClick={(e) => e.stopPropagation()}
                            className="w-3.5 h-3.5 text-slate-300 hover:text-slate-600 cursor-grab shrink-0"
                          />
                        )}
                        <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <h4 className="text-xs font-bold text-slate-900 truncate">
                              {course.title}
                            </h4>
                            {isAdmin && course.isReleased === false && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200 rounded-md shrink-0">
                                <Lock className="w-2.5 h-2.5" />
                                <span>Secret</span>
                              </span>
                            )}
                            {(() => {
                              const eff = getEffectiveBanner(course, bannerNow);
                              const auto = getAutoStatusBanner(course, bannerNow);
                              return (
                                <>
                                  <CompactCornerBannerTag text={eff?.text} color={eff?.color} />
                                  {eff &&
                                    !eff.isAuto &&
                                    auto &&
                                    eff.text.toUpperCase() !== auto.text && (
                                      <CompactCornerBannerTag text={auto.text} color={auto.color} />
                                    )}
                                </>
                              );
                            })()}
                          </div>
                          <p className="text-[10px] text-slate-400 truncate">
                            {course.sourceFileName}
                            {isAdmin &&
                              (() => {
                                const meta = adminCourseMetaMap?.[course.id];
                                const model = meta?.lastRegeneratedByModel || meta?.generatedByModel;
                                if (!model) return null;
                                return ` · ${meta?.lastRegeneratedByModel ? 'Regen' : 'Gen'}: ${formatTranslatorModelName(model)}`;
                              })()}
                          </p>
                        </div>
                      </div>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1 shrink-0"
                      >
                        {course.gamifiedCourse?.enabled && (
                          <button
                            type="button"
                            onClick={() => onLaunchClimb(course.id)}
                            className="px-2 py-1 text-[11px] font-semibold text-white bg-emerald-600 rounded-md cursor-pointer"
                          >
                            Climb
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onLaunchQuiz(course.id)}
                          className="px-2 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 rounded-md cursor-pointer"
                        >
                          Quiz
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* LIST / DETAILS VIEW */}
              {viewMode === 'list' && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                          <th className="py-2.5 px-3">Title / Name</th>
                          <th className="py-2.5 px-3">Subject</th>
                          <th className="py-2.5 px-3">Difficulty</th>
                          <th className="py-2.5 px-3">Progress</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {currentCourses.map((course) => {
                          const totalLessons = course.gamifiedCourse?.lessons?.length || 0;
                          const doneLessons = course.completedLessonIds?.length || 0;

                          return (
                            <tr
                              key={course.id}
                              draggable={canEdit}
                              onDragStart={(e) => {
                                if (!canEdit) return;
                                handleDragStart(e, {
                                  type: 'course',
                                  id: course.id,
                                  name: course.title,
                                  originFolderId: currentFolderId,
                                });
                              }}
                              className="hover:bg-slate-50/80 transition-colors"
                            >
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-2">
                                  {canEdit && (
                                    <GripVertical className="w-3.5 h-3.5 text-slate-300 hover:text-slate-600 cursor-grab shrink-0" />
                                  )}
                                  <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                                  <div>
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <p className="font-bold text-slate-900">{course.title}</p>
                                      {isAdmin && course.isReleased === false && (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200 rounded-md">
                                          <Lock className="w-2.5 h-2.5" />
                                          <span>Secret</span>
                                        </span>
                                      )}
                                      {(() => {
                                        const eff = getEffectiveBanner(course, bannerNow);
                                        const auto = getAutoStatusBanner(course, bannerNow);
                                        return (
                                          <>
                                            <CompactCornerBannerTag
                                              text={eff?.text}
                                              color={eff?.color}
                                            />
                                            {eff &&
                                              !eff.isAuto &&
                                              auto &&
                                              eff.text.toUpperCase() !== auto.text && (
                                                <CompactCornerBannerTag
                                                  text={auto.text}
                                                  color={auto.color}
                                                />
                                              )}
                                          </>
                                        );
                                      })()}
                                    </div>
                                    <p className="text-[10px] text-slate-400 font-mono">
                                      {course.sourceFileName}
                                      {isAdmin &&
                                        (() => {
                                          const meta = adminCourseMetaMap?.[course.id];
                                          const model = meta?.lastRegeneratedByModel || meta?.generatedByModel;
                                          if (!model) return null;
                                          return (
                                            <span className="ml-1.5 text-indigo-700 font-semibold">
                                              · {meta?.lastRegeneratedByModel ? 'Regen' : 'Gen'}: {formatTranslatorModelName(model)}
                                            </span>
                                          );
                                        })()}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 font-medium">
                                {course.subject}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="font-mono text-[11px] bg-slate-100 px-2 py-0.5 rounded-md text-slate-700">
                                  {course.difficulty}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                {course.gamifiedCourse?.enabled
                                  ? `${doneLessons}/${totalLessons} camps`
                                  : `Best Quiz ${course.practiceQuizBestScore || 0}%`}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onLaunchNotes(course.id)}
                                    className="px-2 py-1 text-slate-600 hover:bg-slate-200 rounded-md cursor-pointer font-medium"
                                  >
                                    Notes
                                  </button>
                                  {course.gamifiedCourse?.enabled && (
                                    <button
                                      type="button"
                                      onClick={() => onLaunchClimb(course.id)}
                                      className="px-2 py-1 text-white bg-emerald-600 hover:bg-emerald-700 rounded-md cursor-pointer font-semibold"
                                    >
                                      Climb
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onLaunchQuiz(course.id)}
                                    className="px-2 py-1 text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-md cursor-pointer font-semibold"
                                  >
                                    Quiz
                                  </button>
                                  {canEdit && (
                                    <>
                                      {onToggleCourseRelease && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void onToggleCourseRelease(
                                              course,
                                              course.isReleased === false
                                            )
                                          }
                                          className={`p-1 rounded-md cursor-pointer ${
                                            course.isReleased === false
                                              ? 'text-emerald-700 hover:bg-emerald-50'
                                              : 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                                          }`}
                                          title={
                                            course.isReleased === false
                                              ? 'Release chapter to users'
                                              : 'Keep secret (admin only)'
                                          }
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
                                        className="p-1 text-slate-400 hover:text-emerald-700 rounded-md cursor-pointer"
                                        title="Edit"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
