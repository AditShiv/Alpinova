import { StudyCourse, StudyFolder, StudyFolderRole } from '../types/study';

export interface FolderRoleOption {
  id: StudyFolderRole;
  label: string;
  shortLabel: string;
  description: string;
  placeholder: string;
  badgeClassName: string;
}

export const STUDY_FOLDER_ROLES: FolderRoleOption[] = [
  {
    id: 'general',
    label: 'General Folder',
    shortLabel: 'Folder',
    description: 'Regular topic or organizational folder',
    placeholder: 'e.g. Revision Notes',
    badgeClassName: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  {
    id: 'subject',
    label: 'Subject',
    shortLabel: 'Subject',
    description: 'Represents a study subject',
    placeholder: 'e.g. Physics, Mathematics',
    badgeClassName: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  {
    id: 'class',
    label: 'Class / Grade',
    shortLabel: 'Class',
    description: 'Represents a grade or class level',
    placeholder: 'e.g. Class 10, Grade 12',
    badgeClassName: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  {
    id: 'academic_year',
    label: 'Academic Year',
    shortLabel: 'Year',
    description: 'Represents a school year or session',
    placeholder: 'e.g. 2026–27',
    badgeClassName: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  {
    id: 'board',
    label: 'Examination Board',
    shortLabel: 'Board',
    description: 'Represents a curriculum or exam board',
    placeholder: 'e.g. CBSE, ICSE, IB, Cambridge',
    badgeClassName: 'bg-amber-50 text-amber-900 border-amber-200',
  },
];

const VALID_FOLDER_ROLES = new Set<StudyFolderRole>([
  'general',
  'subject',
  'class',
  'academic_year',
  'board',
]);

export function normalizeFolderRole(value: unknown): StudyFolderRole {
  if (typeof value === 'string' && VALID_FOLDER_ROLES.has(value as StudyFolderRole)) {
    return value as StudyFolderRole;
  }
  return 'general';
}

export function getFolderRoleMeta(role?: StudyFolderRole): FolderRoleOption {
  const normalized = normalizeFolderRole(role);
  return STUDY_FOLDER_ROLES.find((item) => item.id === normalized) || STUDY_FOLDER_ROLES[0];
}

export interface FolderAcademicContext {
  subject?: string;
  className?: string;
  academicYear?: string;
  board?: string;
}

/**
 * Walks up the folder hierarchy from a given folderId and collects the nearest
 * tagged Subject, Class / Grade, Academic Year, and Examination Board names.
 */
export function resolveFolderAcademicContext(
  folderId: string | null | undefined,
  folders: StudyFolder[]
): FolderAcademicContext {
  if (!folderId || folders.length === 0) return {};
  const byId = new Map<string, StudyFolder>();
  for (const f of folders) {
    byId.set(f.id, f);
  }

  const context: FolderAcademicContext = {};
  const visited = new Set<string>();
  let curr = byId.get(folderId);

  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    const role = normalizeFolderRole(curr.folderRole);
    const name = curr.name.trim();
    if (name) {
      if (role === 'subject' && !context.subject) context.subject = name;
      else if (role === 'class' && !context.className) context.className = name;
      else if (role === 'academic_year' && !context.academicYear) context.academicYear = name;
      else if (role === 'board' && !context.board) context.board = name;
    }
    if (!curr.parentId) break;
    curr = byId.get(curr.parentId);
  }

  return context;
}

/**
 * Resolves the academic context (subject, class, academic year, board) for a chapter
 * by walking up its containing folder chain.
 */
export function resolveCourseAcademicContext(
  course: Pick<StudyCourse, 'folderId' | 'subject'>,
  folders: StudyFolder[]
): FolderAcademicContext {
  const ctx = resolveFolderAcademicContext(course.folderId, folders);
  if (!ctx.subject && course.subject && course.subject.trim()) {
    ctx.subject = course.subject.trim();
  }
  return ctx;
}
