import { StudyCourse, StudyFolder } from '../types/study';

export const LIBRARY_REDIRECT_STORAGE_KEY = 'alpinova_redirect_path';

export function isLibraryRoute(pathname: string): boolean {
  const parts = pathname.split('/').filter(Boolean);
  return parts.length >= 1 && parts[0].toLowerCase() === 'library';
}

export function parseLibrarySegments(pathname: string): string[] | null {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length < 2 || parts[0].toLowerCase() !== 'library') {
    return null;
  }
  const segments = parts
    .slice(1)
    .map((seg) => {
      try {
        return decodeURIComponent(seg).trim();
      } catch {
        return seg.trim();
      }
    })
    .filter(Boolean);
  return segments.length > 0 ? segments : null;
}

function normalizeLabel(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function slugifyLabel(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function labelsMatch(a: string, b: string): boolean {
  const na = normalizeLabel(a);
  const nb = normalizeLabel(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const sa = slugifyLabel(a);
  const sb = slugifyLabel(b);
  return Boolean(sa && sb && sa === sb);
}

export interface LibraryDeepLinkResolution {
  folderId: string | null;
  legacyKey: string | null;
  courseId: string | null;
}

export function resolveLibraryDeepLink(
  segments: string[],
  folders: StudyFolder[],
  courses: StudyCourse[]
): LibraryDeepLinkResolution {
  let currentParentId: string | null = null;
  let matchedFolderId: string | null = null;
  let matchedLegacyKey: string | null = null;
  let matchedCourseId: string | null = null;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const isLast = i === segments.length - 1;

    // 1. Direct child folder under currentParentId
    const directChild =
      folders.find(
        (f) => (f.parentId || null) === currentParentId && normalizeLabel(f.name || '') === normalizeLabel(seg)
      ) ||
      folders.find(
        (f) => (f.parentId || null) === currentParentId && labelsMatch(f.name || '', seg)
      );

    if (directChild?.id) {
      matchedFolderId = directChild.id;
      currentParentId = directChild.id;
      matchedLegacyKey = null;
      continue;
    }

    // 2. If last segment, check if it matches a chapter inside currentParentId (or matching legacy subject)
    if (isLast) {
      const courseInFolder = courses.find((c) => {
        const matchesParent = currentParentId
          ? c.folderId === currentParentId
          : matchedLegacyKey
          ? `legacy:${(c.subject || 'General Studies').trim().toLowerCase()}` === matchedLegacyKey
          : true;
        return matchesParent && (c.id === seg || labelsMatch(c.title || '', seg));
      });
      if (courseInFolder) {
        matchedCourseId = courseInFolder.id;
        if (!matchedFolderId && courseInFolder.folderId) {
          matchedFolderId = courseInFolder.folderId;
        }
        break;
      }
    }

    // 3. Fallback: match any folder with that name (if not found directly under currentParentId)
    const fallbackFolder =
      folders.find((f) => normalizeLabel(f.name || '') === normalizeLabel(seg)) ||
      folders.find((f) => labelsMatch(f.name || '', seg));

    if (fallbackFolder?.id) {
      matchedFolderId = fallbackFolder.id;
      currentParentId = fallbackFolder.id;
      matchedLegacyKey = null;
      continue;
    }

    // 4. Legacy subject fallback on first segment (for courses without a StudyFolder doc)
    if (i === 0) {
      const subjectCourse = courses.find((c) => labelsMatch(c.subject || '', seg));
      if (subjectCourse) {
        const subj = (subjectCourse.subject || 'General Studies').trim().toLowerCase();
        matchedLegacyKey = `legacy:${subj}`;
      }
    }
  }

  return {
    folderId: matchedFolderId,
    legacyKey: matchedLegacyKey,
    courseId: matchedCourseId,
  };
}

export function buildLibraryPath(
  crumbs: { id: string | null; name: string }[],
  legacyKey?: string | null
): string {
  const folderParts = crumbs
    .filter((c) => Boolean(c.id))
    .map((c) => encodeURIComponent(c.name.trim()))
    .filter(Boolean);

  if (folderParts.length > 0) {
    return `/library/${folderParts.join('/')}`;
  }

  if (legacyKey && crumbs.length > 0) {
    const label = crumbs[crumbs.length - 1]?.name?.trim();
    if (label) {
      return `/library/${encodeURIComponent(label)}`;
    }
  }

  return '/library';
}
