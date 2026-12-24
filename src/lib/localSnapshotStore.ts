/**
 * IndexedDB Snapshot Store
 * Primary local source of truth for study catalog, folders, flashcards, progress,
 * quizzes, leaderboard, and profile data so the app renders instantly with zero
 * redundant Firestore reads.
 */

import firebaseConfig from '../../firebase-applet-config.json';

const SAFE_PROJECT_ID = String(firebaseConfig.projectId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
const DB_NAME = `summitpath_snapshots_${SAFE_PROJECT_ID}_v1`;
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';

export interface SnapshotEnvelope<T> {
  data: T;
  syncedAtMs: number;
  maxUpdatedAtMs: number;
}

const memoryFallback = new Map<string, SnapshotEnvelope<unknown>>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openSnapshotDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(db);
    };

    const timer = window.setTimeout(() => {
      dbPromise = null;
      finish(null);
    }, 2000);

    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        if (settled) {
          try {
            db.close();
          } catch {}
          return;
        }
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          try {
            db.close();
          } catch {}
          dbPromise = null;
        };
        finish(db);
      };
      req.onerror = () => {
        dbPromise = null;
        finish(null);
      };
      req.onblocked = () => {
        dbPromise = null;
        finish(null);
      };
    } catch {
      dbPromise = null;
      finish(null);
    }
  });
  return dbPromise;
}

/**
 * Converts Firestore Timestamp instances inside any object tree into plain
 * `{ seconds, nanoseconds }` objects so IndexedDB structured cloning succeeds
 * cleanly and `extractTimestampMillis` / `extractTimestampMs` continue to work.
 */
export function normalizeForSnapshot<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;

  if (value instanceof Date) {
    return {
      seconds: Math.floor(value.getTime() / 1000),
      nanoseconds: (value.getTime() % 1000) * 1_000_000,
    } as unknown as T;
  }

  const maybeTs = value as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
  if (typeof maybeTs.toMillis === 'function') {
    try {
      const ms = maybeTs.toMillis();
      return {
        seconds: Math.floor(ms / 1000),
        nanoseconds: Math.max(0, Math.round((ms % 1000) * 1_000_000)),
      } as unknown as T;
    } catch {
      return value;
    }
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeForSnapshot(item)) as unknown as T;
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined && typeof v !== 'function') {
      out[k] = normalizeForSnapshot(v);
    }
  }
  return out as T;
}

export async function loadSnapshot<T>(key: string): Promise<SnapshotEnvelope<T> | null> {
  const mem = memoryFallback.get(key) as SnapshotEnvelope<T> | undefined;
  const db = await openSnapshotDb();
  if (!db) {
    return mem || null;
  }

  return new Promise<SnapshotEnvelope<T> | null>((resolve) => {
    let settled = false;
    const finish = (val: SnapshotEnvelope<T> | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(mem || null), 1500);

    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const res = req.result as SnapshotEnvelope<T> | undefined;
        if (res && res.data !== undefined) {
          memoryFallback.set(key, res as SnapshotEnvelope<unknown>);
          finish(res);
        } else {
          finish(mem || null);
        }
      };
      req.onerror = () => finish(mem || null);
      tx.onabort = () => finish(mem || null);
    } catch {
      finish(mem || null);
    }
  });
}

export async function saveSnapshot<T>(
  key: string,
  data: T,
  maxUpdatedAtMs = 0,
  syncedAtMs = Date.now()
): Promise<void> {
  const normalized = normalizeForSnapshot(data);
  const envelope: SnapshotEnvelope<T> = {
    data: normalized,
    syncedAtMs,
    maxUpdatedAtMs,
  };
  memoryFallback.set(key, envelope as SnapshotEnvelope<unknown>);

  const db = await openSnapshotDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, 2000);

    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(envelope, key);
      req.onsuccess = finish;
      req.onerror = finish;
      tx.onabort = finish;
    } catch {
      finish();
    }
  });
}

export async function deleteSnapshot(key: string): Promise<void> {
  memoryFallback.delete(key);
  const db = await openSnapshotDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearUserSnapshots(uid: string): Promise<void> {
  const keys = [
    SNAPSHOT_KEYS.userProfile(uid),
    SNAPSHOT_KEYS.userProgress(uid),
    SNAPSHOT_KEYS.userFlashcards(uid),
    SNAPSHOT_KEYS.userCustomQuizzes(uid),
    SNAPSHOT_KEYS.userRequests(uid),
    SNAPSHOT_KEYS.userContentReports(uid),
    SNAPSHOT_KEYS.userDiagnostics(uid),
  ];
  await Promise.all(keys.map((k) => deleteSnapshot(k)));
}

export const SNAPSHOT_KEYS = {
  sharedFolders: 'shared_folders_v1',
  sharedCourses: 'shared_courses_v1',
  adminSharedFolders: 'admin_shared_folders_v1',
  adminSharedCourses: 'admin_shared_courses_v1',
  sharedQuizzes: 'shared_quizzes_v1',
  leaderboard: 'leaderboard_v1',
  summitAchievements: 'summit_achievements_v1',
  adminRequests: 'admin_chapter_requests_v1',
  adminContentReports: 'admin_content_reports_v1',
  adminCourseMeta: 'admin_course_meta_v1',
  userProfile: (uid: string) => `user_${uid}_profile_v1`,
  userProgress: (uid: string) => `user_${uid}_progress_v1`,
  userFlashcards: (uid: string) => `user_${uid}_flashcards_v1`,
  userCustomQuizzes: (uid: string) => `user_${uid}_custom_quizzes_v1`,
  userRequests: (uid: string) => `user_${uid}_requests_v1`,
  userContentReports: (uid: string) => `user_${uid}_content_reports_v1`,
  userDiagnostics: (uid: string) => `user_${uid}_diagnostics_v1`,
} as const;

export function getMaxUpdatedAtMs(items: Array<{ updatedAt?: unknown; createdAt?: unknown }>): number {
  let maxMs = 0;
  for (const item of items) {
    const u = extractAnyTimestampMs(item?.updatedAt) || extractAnyTimestampMs(item?.createdAt);
    if (u > maxMs) maxMs = u;
  }
  return maxMs;
}

export function extractAnyTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val instanceof Date) return Number.isFinite(val.getTime()) ? val.getTime() : 0;
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.toMillis === 'function') {
      try {
        const ms = (obj.toMillis as () => number)();
        return Number.isFinite(ms) ? ms : 0;
      } catch {
        return 0;
      }
    }
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
    if (typeof obj._seconds === 'number') return obj._seconds * 1000;
  }
  return 0;
}

export function mergeDeltaDocsById<T extends { id: string }>(
  existing: T[],
  deltas: T[]
): T[] {
  if (deltas.length === 0) return existing;
  const map = new Map<string, T>();
  for (const item of existing) {
    if (item?.id) map.set(item.id, item);
  }
  for (const d of deltas) {
    if (d?.id) map.set(d.id, normalizeForSnapshot(d));
  }
  return Array.from(map.values());
}
