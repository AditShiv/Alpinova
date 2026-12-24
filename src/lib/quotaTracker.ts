import firebaseConfig from '../../firebase-applet-config.json';

export type FirebasePlanTier = 'spark' | 'blaze';
export type FirestoreEdition = 'enterprise' | 'standard';

export interface FirebaseSubscriptionConfig {
  planTier: FirebasePlanTier;
  edition: FirestoreEdition;
  blazeMonthlyBudgetUsd: number;
}

export interface FirestoreEditionProfile {
  id: FirestoreEdition;
  label: string;
  readCapPerDay: number;
  writeCapPerDay: number;
  deleteCapPerDay: number | null; // null on Enterprise because deletes share writeCapPerDay
  realtimeUpdatesPerDay: number | null;
  eventUnitsPerDay: number | null;
  storageGib: number;
  egressGibPerMonth: number;
  billingUnitNote: string;
  readOveragePer100kUsd: number | null;
  writeOveragePer100kUsd: number | null;
  deleteOveragePer100kUsd: number | null;
}

export const FIRESTORE_FREE_TIER_CAPS = {
  readUnitsPerDay: 50000,
  writeUnitsPerDay: 40000,
  realtimeUpdatesPerDay: 50000,
} as const;

export const FIRESTORE_EDITION_PROFILES: Record<FirestoreEdition, FirestoreEditionProfile> = {
  enterprise: {
    id: 'enterprise',
    label: 'Enterprise Edition',
    readCapPerDay: 50000,
    writeCapPerDay: 40000,
    deleteCapPerDay: null,
    realtimeUpdatesPerDay: 50000,
    eventUnitsPerDay: 10000,
    storageGib: 1,
    egressGibPerMonth: 10,
    billingUnitNote: '4 KiB read/realtime units · 1 KiB write units (deletes share write units)',
    readOveragePer100kUsd: null,
    writeOveragePer100kUsd: null,
    deleteOveragePer100kUsd: null,
  },
  standard: {
    id: 'standard',
    label: 'Standard Edition',
    readCapPerDay: 50000,
    writeCapPerDay: 20000,
    deleteCapPerDay: 20000,
    realtimeUpdatesPerDay: null,
    eventUnitsPerDay: null,
    storageGib: 1,
    egressGibPerMonth: 10,
    billingUnitNote: 'Per document read, write & delete (est. us-central1 Blaze overage rates)',
    readOveragePer100kUsd: 0.06,
    writeOveragePer100kUsd: 0.18,
    deleteOveragePer100kUsd: 0.02,
  },
};

export interface FirebaseQuotaSnapshot {
  pacificDate: string;
  reads: number;
  writes: number;
  deletes: number;
  listenerEvents: number;
  cacheHits: number;
  quotaErrorsToday: number;
  lastQuotaError: string | null;
  lastQuotaErrorAt: number | null;
  lastActivityAt: number | null;
}

const SAFE_QUOTA_PROJECT_ID = String(firebaseConfig.projectId || 'default').replace(
  /[^a-zA-Z0-9_-]/g,
  '_'
);
const STORAGE_KEY = `summitpath_firebase_quota_${SAFE_QUOTA_PROJECT_ID}_v2`;
const SUBSCRIPTION_STORAGE_KEY = `alpinova_firebase_plan_${SAFE_QUOTA_PROJECT_ID}_v2`;

const DEFAULT_SUBSCRIPTION: FirebaseSubscriptionConfig = {
  planTier: 'spark',
  edition: 'standard',
  blazeMonthlyBudgetUsd: 10,
};

export function getPacificDateKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** Returns remaining milliseconds until the next midnight Pacific Time (PT). */
export function getMsUntilPacificMidnight(): number {
  try {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = fmt.formatToParts(now);
    const getNum = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    const h = getNum('hour') % 24;
    const m = getNum('minute');
    const s = getNum('second');
    const elapsedSec = h * 3600 + m * 60 + s;
    const remainingSec = Math.max(0, 86400 - elapsedSec);
    return remainingSec * 1000;
  } catch {
    return 0;
  }
}

function createEmptySnapshot(pacificDate = getPacificDateKey()): FirebaseQuotaSnapshot {
  return {
    pacificDate,
    reads: 0,
    writes: 0,
    deletes: 0,
    listenerEvents: 0,
    cacheHits: 0,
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
      cacheHits: Number(parsed.cacheHits) || 0,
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

function loadSubscriptionConfig(): FirebaseSubscriptionConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_SUBSCRIPTION };
  }
  try {
    const raw = window.localStorage.getItem(SUBSCRIPTION_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SUBSCRIPTION };
    const parsed = JSON.parse(raw) as Partial<FirebaseSubscriptionConfig>;
    const planTier: FirebasePlanTier = parsed.planTier === 'blaze' ? 'blaze' : 'spark';
    const edition: FirestoreEdition = parsed.edition === 'enterprise' ? 'enterprise' : 'standard';
    const budget = Number(parsed.blazeMonthlyBudgetUsd);
    return {
      planTier,
      edition,
      blazeMonthlyBudgetUsd: Number.isFinite(budget) && budget >= 0 && budget <= 10000 ? budget : 10,
    };
  } catch {
    return { ...DEFAULT_SUBSCRIPTION };
  }
}

let cachedSnapshot: FirebaseQuotaSnapshot = loadSnapshot();
let cachedSubscription: FirebaseSubscriptionConfig = loadSubscriptionConfig();
const listeners = new Set<(snap: FirebaseQuotaSnapshot) => void>();
const subscriptionListeners = new Set<(cfg: FirebaseSubscriptionConfig) => void>();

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

export function getFirebaseSubscriptionConfig(): FirebaseSubscriptionConfig {
  return { ...cachedSubscription };
}

export function setFirebaseSubscriptionConfig(
  partial: Partial<FirebaseSubscriptionConfig>
): FirebaseSubscriptionConfig {
  const next: FirebaseSubscriptionConfig = {
    planTier: partial.planTier === 'blaze' ? 'blaze' : partial.planTier === 'spark' ? 'spark' : cachedSubscription.planTier,
    edition: partial.edition === 'standard' ? 'standard' : partial.edition === 'enterprise' ? 'enterprise' : cachedSubscription.edition,
    blazeMonthlyBudgetUsd:
      typeof partial.blazeMonthlyBudgetUsd === 'number' && Number.isFinite(partial.blazeMonthlyBudgetUsd)
        ? Math.max(0, Math.min(10000, Math.round(partial.blazeMonthlyBudgetUsd * 100) / 100))
        : cachedSubscription.blazeMonthlyBudgetUsd,
  };
  cachedSubscription = next;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(SUBSCRIPTION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  const copy = { ...next };
  subscriptionListeners.forEach((cb) => {
    try {
      cb(copy);
    } catch {
      // Ignore subscriber errors
    }
  });
  return copy;
}

export function subscribeFirebaseSubscriptionConfig(
  cb: (cfg: FirebaseSubscriptionConfig) => void
): () => void {
  subscriptionListeners.add(cb);
  cb({ ...cachedSubscription });
  return () => {
    subscriptionListeners.delete(cb);
  };
}

const PENDING_REPORT_KEY = `alpinova_firebase_quota_pending_${SAFE_QUOTA_PROJECT_ID}_v2`;
const DEVICE_ID_KEY = 'alpinova_device_telemetry_id_v1';

interface PendingUsageDelta {
  reads: number;
  writes: number;
  deletes: number;
  listenerEvents: number;
  cacheHits: number;
  quotaErrorsToday: number;
  lastQuotaError: string | null;
}

function emptyPendingDelta(): PendingUsageDelta {
  return {
    reads: 0,
    writes: 0,
    deletes: 0,
    listenerEvents: 0,
    cacheHits: 0,
    quotaErrorsToday: 0,
    lastQuotaError: null,
  };
}

function loadPendingDelta(): PendingUsageDelta {
  if (typeof window === 'undefined' || !window.localStorage) return emptyPendingDelta();
  try {
    const raw = window.localStorage.getItem(PENDING_REPORT_KEY);
    if (!raw) return emptyPendingDelta();
    const parsed = JSON.parse(raw) as Partial<PendingUsageDelta>;
    return {
      reads: Math.max(0, Math.round(Number(parsed.reads) || 0)),
      writes: Math.max(0, Math.round(Number(parsed.writes) || 0)),
      deletes: Math.max(0, Math.round(Number(parsed.deletes) || 0)),
      listenerEvents: Math.max(0, Math.round(Number(parsed.listenerEvents) || 0)),
      cacheHits: Math.max(0, Math.round(Number(parsed.cacheHits) || 0)),
      quotaErrorsToday: Math.max(0, Math.round(Number(parsed.quotaErrorsToday) || 0)),
      lastQuotaError: typeof parsed.lastQuotaError === 'string' ? parsed.lastQuotaError.slice(0, 240) : null,
    };
  } catch {
    return emptyPendingDelta();
  }
}

function savePendingDelta(delta: PendingUsageDelta): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const total =
      delta.reads +
      delta.writes +
      delta.deletes +
      delta.listenerEvents +
      delta.cacheHits +
      delta.quotaErrorsToday;
    if (total === 0) {
      window.localStorage.removeItem(PENDING_REPORT_KEY);
    } else {
      window.localStorage.setItem(PENDING_REPORT_KEY, JSON.stringify(delta));
    }
  } catch {
    // ignore storage errors
  }
}

function getOrCreateDeviceTelemetryId(): string {
  if (typeof window === 'undefined' || !window.localStorage) return 'server-unknown';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `dev_${Math.random().toString(36).slice(2, 14)}`;
  }
}

let pendingDelta: PendingUsageDelta = loadPendingDelta();
let activeTokenGetter: (() => Promise<string | null>) | null = null;
let reportTimerId: number | null = null;
let inFlightReport: Promise<boolean> | null = null;

function hasPendingDelta(d: PendingUsageDelta): boolean {
  return (
    d.reads +
      d.writes +
      d.deletes +
      d.listenerEvents +
      d.cacheHits +
      d.quotaErrorsToday >
    0
  );
}

function scheduleUsageReport(): void {
  if (typeof window === 'undefined' || !activeTokenGetter || reportTimerId !== null) return;
  reportTimerId = window.setTimeout(() => {
    reportTimerId = null;
    if (activeTokenGetter) {
      void flushFirebaseUsageTelemetry(activeTokenGetter, false);
    }
  }, 20_000);
}

export function trackFirestoreOp(
  kind: 'reads' | 'writes' | 'deletes' | 'listenerEvents' | 'cacheHits',
  count = 1
) {
  if (!Number.isFinite(count) || count <= 0) return;
  const rounded = Math.round(count);
  ensureCurrentDate();
  cachedSnapshot[kind] += rounded;
  cachedSnapshot.lastActivityAt = Date.now();
  persistAndNotify();

  pendingDelta[kind] += rounded;
  savePendingDelta(pendingDelta);
  scheduleUsageReport();
}

export function resetTodayFirebaseQuota() {
  cachedSnapshot = createEmptySnapshot(getPacificDateKey());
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
  const clipped = errorMessage.slice(0, 240);
  cachedSnapshot.quotaErrorsToday += 1;
  cachedSnapshot.lastQuotaError = clipped;
  cachedSnapshot.lastQuotaErrorAt = Date.now();
  cachedSnapshot.lastActivityAt = Date.now();
  persistAndNotify();

  pendingDelta.quotaErrorsToday += 1;
  pendingDelta.lastQuotaError = clipped;
  savePendingDelta(pendingDelta);
  scheduleUsageReport();
}

export async function flushFirebaseUsageTelemetry(
  getToken: () => Promise<string | null>,
  force = false
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (!hasPendingDelta(pendingDelta)) return true;
  if (inFlightReport) return inFlightReport;

  const snapshot: PendingUsageDelta = { ...pendingDelta };
  pendingDelta = emptyPendingDelta();
  savePendingDelta(pendingDelta);

  const run = async (): Promise<boolean> => {
    try {
      const token = await getToken();
      if (!token) {
        // Restore pending counts until authenticated
        pendingDelta = {
          reads: pendingDelta.reads + snapshot.reads,
          writes: pendingDelta.writes + snapshot.writes,
          deletes: pendingDelta.deletes + snapshot.deletes,
          listenerEvents: pendingDelta.listenerEvents + snapshot.listenerEvents,
          cacheHits: pendingDelta.cacheHits + snapshot.cacheHits,
          quotaErrorsToday: pendingDelta.quotaErrorsToday + snapshot.quotaErrorsToday,
          lastQuotaError: pendingDelta.lastQuotaError || snapshot.lastQuotaError,
        };
        savePendingDelta(pendingDelta);
        return false;
      }

      // Dynamic import avoids circular dependency issues
      const { resolveApiUrl } = await import('./apiBase');
      const resp = await fetch(resolveApiUrl('/api/telemetry/firebase-usage'), {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...snapshot,
          projectId: firebaseConfig.projectId || 'default',
          deviceId: getOrCreateDeviceTelemetryId(),
          force,
        }),
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      return true;
    } catch {
      pendingDelta = {
        reads: pendingDelta.reads + snapshot.reads,
        writes: pendingDelta.writes + snapshot.writes,
        deletes: pendingDelta.deletes + snapshot.deletes,
        listenerEvents: pendingDelta.listenerEvents + snapshot.listenerEvents,
        cacheHits: pendingDelta.cacheHits + snapshot.cacheHits,
        quotaErrorsToday: pendingDelta.quotaErrorsToday + snapshot.quotaErrorsToday,
        lastQuotaError: pendingDelta.lastQuotaError || snapshot.lastQuotaError,
      };
      savePendingDelta(pendingDelta);
      return false;
    }
  };

  inFlightReport = run().finally(() => {
    inFlightReport = null;
  });
  return inFlightReport;
}

/**
 * Registers automatic cross-device telemetry reporting on:
 * - Debounced 20s batch after Firestore operations occur
 * - Tab hide / app background (`visibilitychange === 'hidden'`)
 * - Unload / close (`pagehide`, `beforeunload`)
 * - Reconnect (`online`)
 */
export function initFirebaseUsageReporter(
  getToken: () => Promise<string | null>
): () => void {
  activeTokenGetter = getToken;

  if (hasPendingDelta(pendingDelta)) {
    scheduleUsageReport();
  }

  const flushNow = (force = false) => {
    if (!activeTokenGetter || !hasPendingDelta(pendingDelta)) return;
    void flushFirebaseUsageTelemetry(activeTokenGetter, force);
  };

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      flushNow(true);
    }
  };
  const onPageHide = () => flushNow(true);
  const onOnline = () => flushNow(true);

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);
    window.addEventListener('online', onOnline);
  }

  return () => {
    flushNow(true);
    if (reportTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(reportTimerId);
      reportTimerId = null;
    }
    if (activeTokenGetter === getToken) {
      activeTokenGetter = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibility);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
      window.removeEventListener('online', onOnline);
    }
  };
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

