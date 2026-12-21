export const FIRESTORE_FREE_TIER_CAPS = {
  readUnitsPerDay: 50000,
  writeUnitsPerDay: 40000,
  realtimeUpdatesPerDay: 50000,
} as const;

export interface FirebaseQuotaSnapshot {
  pacificDate: string;
  reads: number;
  writes: number;
  deletes: number;
  listenerEvents: number;
  quotaErrorsToday: number;
  lastQuotaError: string | null;
  lastQuotaErrorAt: number | null;
  lastActivityAt: number | null;
}

const STORAGE_KEY = 'summitpath_firebase_quota_v1';

export function getPacificDateKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function createEmptySnapshot(pacificDate = getPacificDateKey()): FirebaseQuotaSnapshot {
  return {
    pacificDate,
    reads: 0,
    writes: 0,
    deletes: 0,
    listenerEvents: 0,
    quotaErrorsToday: 0,
    lastQuotaError: null,
    lastQuotaErrorAt: null,
    lastActivityAt: null,
  };
}

function loadSnapshot(): FirebaseQuotaSnapshot {
  const today = getPacificDateKey();
  if (typeof window === 'undefined' || !window.localStorage) {
    return createEmptySnapshot(today);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptySnapshot(today);
    const parsed = JSON.parse(raw) as Partial<FirebaseQuotaSnapshot>;
    if (parsed.pacificDate !== today) {
      return createEmptySnapshot(today);
    }
    return {
      pacificDate: today,
      reads: Number(parsed.reads) || 0,
      writes: Number(parsed.writes) || 0,
      deletes: Number(parsed.deletes) || 0,
      listenerEvents: Number(parsed.listenerEvents) || 0,
      quotaErrorsToday: Number(parsed.quotaErrorsToday) || 0,
      lastQuotaError:
        typeof parsed.lastQuotaError === 'string' ? parsed.lastQuotaError : null,
      lastQuotaErrorAt:
        typeof parsed.lastQuotaErrorAt === 'number' ? parsed.lastQuotaErrorAt : null,
      lastActivityAt:
        typeof parsed.lastActivityAt === 'number' ? parsed.lastActivityAt : null,
    };
  } catch {
    return createEmptySnapshot(today);
  }
}

let cachedSnapshot: FirebaseQuotaSnapshot = loadSnapshot();
const listeners = new Set<(snap: FirebaseQuotaSnapshot) => void>();

function ensureCurrentDate() {
  const today = getPacificDateKey();
  if (cachedSnapshot.pacificDate !== today) {
    cachedSnapshot = createEmptySnapshot(today);
  }
}

function persistAndNotify() {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedSnapshot));
    } catch {
      // Ignore storage quota errors
    }
  }
  const copy = { ...cachedSnapshot };
  listeners.forEach((cb) => {
    try {
      cb(copy);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function trackFirestoreOp(
  kind: 'reads' | 'writes' | 'deletes' | 'listenerEvents',
  count = 1
) {
  if (!Number.isFinite(count) || count <= 0) return;
  ensureCurrentDate();
  cachedSnapshot[kind] += Math.round(count);
  cachedSnapshot.lastActivityAt = Date.now();
  persistAndNotify();
}

export function isFirestoreQuotaMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('quota exceeded') ||
    lower.includes('resource-exhausted') ||
    lower.includes('resource_exhausted') ||
    lower.includes('daily limit')
  );
}

export function recordFirestoreQuotaError(errorMessage: string) {
  ensureCurrentDate();
  cachedSnapshot.quotaErrorsToday += 1;
  cachedSnapshot.lastQuotaError = errorMessage.slice(0, 240);
  cachedSnapshot.lastQuotaErrorAt = Date.now();
  cachedSnapshot.lastActivityAt = Date.now();
  persistAndNotify();
}

export function getFirebaseQuotaSnapshot(): FirebaseQuotaSnapshot {
  ensureCurrentDate();
  return { ...cachedSnapshot };
}

export function subscribeFirebaseQuota(
  cb: (snap: FirebaseQuotaSnapshot) => void
): () => void {
  ensureCurrentDate();
  listeners.add(cb);
  cb({ ...cachedSnapshot });
  return () => {
    listeners.delete(cb);
  };
}
