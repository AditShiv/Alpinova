import { useEffect, useState } from 'react';
import type { UserProfile } from '../types/study';
import { getIstDateParts } from './newYear2027';
import { checkAndApplyStreakFreeze, getEffectiveLastStudyDate } from './streak';

/**
 * Recurring annual Christmas season window:
 * Active every December 20 (00:00) through December 26 (23:59:59),
 * turning off automatically every December 27 (00:00).
 */
export const CHRISTMAS_SEASON_START_MONTH = 12;
export const CHRISTMAS_SEASON_START_DAY = 20;
export const CHRISTMAS_SEASON_END_DAY_EXCLUSIVE = 27;

/**
 * Legacy export: epoch ms for Dec 27 00:00:00 of the current/next cycle (IST UTC+05:30).
 */
export const CHRISTMAS_PROMO_END_IST_MS = Date.UTC(new Date().getUTCFullYear(), 11, 26, 18, 30, 0, 0);

/**
 * Christmas Limited-Time Avatar Suits & Accessories
 */
export const CHRISTMAS_AVATAR_OUTFIT_IDS = [
  'santa_claus_suit',
  'reindeer_knit_suit',
] as const;

export const CHRISTMAS_AVATAR_HAT_IDS = [
  'santa_hat',
  'reindeer_antlers',
  'elf_hat',
] as const;

/**
 * Christmas Limited-Time Ollie Owl Suits & Accessories
 */
export const CHRISTMAS_OWL_GEAR_IDS = [
  'owl_santa_suit',
  'owl_reindeer_antlers',
  'owl_elf_coat',
] as const;

export type ChristmasAvatarOutfitId = (typeof CHRISTMAS_AVATAR_OUTFIT_IDS)[number];
export type ChristmasAvatarHatId = (typeof CHRISTMAS_AVATAR_HAT_IDS)[number];
export type ChristmasOwlGearId = (typeof CHRISTMAS_OWL_GEAR_IDS)[number];
export type ChristmasCosmeticId =
  | ChristmasAvatarOutfitId
  | ChristmasAvatarHatId
  | ChristmasOwlGearId;

export type ChristmasTaskType = 'streak' | 'camps' | 'minutes' | 'chapters';

export interface ChristmasShopItem {
  id: ChristmasCosmeticId;
  target: 'avatar_outfit' | 'avatar_hat' | 'owl';
  title: string;
  shortTitle: string;
  categoryLabel: string;
  taskType: ChristmasTaskType;
  taskTarget: number;
  taskTitle: string;
  taskDescription: string;
  description: string;
  badgeText: string;
  accentColor: string;
}

export const CHRISTMAS_SHOP_CATALOG: readonly ChristmasShopItem[] = [
  {
    id: 'santa_claus_suit',
    target: 'avatar_outfit',
    title: 'Santa Explorer Suit',
    shortTitle: 'Santa Explorer Suit',
    categoryLabel: 'Avatar Suit · Limited Task',
    taskType: 'streak',
    taskTarget: 3,
    taskTitle: '3-Day Study Streak',
    taskDescription:
      'Have an active 3-day continuous streak (if your streak dropped to 0, rebuild it again).',
    description:
      'Velvet crimson Santa coat with fluffy snow-white trim, brass buckle belt, and holly lapel pin for your scholar avatar.',
    badgeText: 'Until Dec 27',
    accentColor: '#DC2626',
  },
  {
    id: 'reindeer_knit_suit',
    target: 'avatar_outfit',
    title: 'Festive Reindeer Suit',
    shortTitle: 'Festive Reindeer Suit',
    categoryLabel: 'Avatar Suit · Limited Task',
    taskType: 'streak',
    taskTarget: 5,
    taskTitle: '5-Day Study Streak',
    taskDescription:
      'Have an active 5-day continuous streak (if your streak dropped to 0, rebuild it again).',
    description:
      'Cozy emerald Nordic holiday knit suit with golden snowflake trim and crimson festive scarf.',
    badgeText: 'Until Dec 27',
    accentColor: '#059669',
  },
  {
    id: 'santa_hat',
    target: 'avatar_hat',
    title: 'Santa Hat',
    shortTitle: 'Santa Hat',
    categoryLabel: 'Avatar Accessory · Limited Task',
    taskType: 'camps',
    taskTarget: 6,
    taskTitle: 'Complete 6 Camps',
    taskDescription: 'Complete at least 6 Climb Camps starting from this holiday update.',
    description:
      'Plush crimson Santa cap with snowy trim and pom-pom for your scholar profile & leaderboard avatar.',
    badgeText: 'Until Dec 27',
    accentColor: '#E11D48',
  },
  {
    id: 'reindeer_antlers',
    target: 'avatar_hat',
    title: 'Festive Antlers Headband',
    shortTitle: 'Festive Antlers',
    categoryLabel: 'Avatar Accessory · Limited Task',
    taskType: 'minutes',
    taskTarget: 90,
    taskTitle: '90 Min Active Study',
    taskDescription:
      'Spend at least 90 active minutes studying in Camps, Flashcards, Quizzes, or Mountain Climb (AFK idle time excluded).',
    description:
      'Warm woodland reindeer antlers adorned with holly leaves and crimson berries for your avatar.',
    badgeText: 'Until Dec 27',
    accentColor: '#B45309',
  },
  {
    id: 'elf_hat',
    target: 'avatar_hat',
    title: 'Alpine Elf Bell Cap',
    shortTitle: 'Alpine Elf Bell Cap',
    categoryLabel: 'Avatar Accessory · Limited Task',
    taskType: 'camps',
    taskTarget: 10,
    taskTitle: 'Complete 10 Camps',
    taskDescription: 'Complete at least 10 Climb Camps starting from this holiday update.',
    description:
      'Cheerful evergreen and crimson Alpine elf cap tipped with a gleaming golden jingle bell.',
    badgeText: 'Until Dec 27',
    accentColor: '#047857',
  },
  {
    id: 'owl_santa_suit',
    target: 'owl',
    title: 'Santa Owl Suit & Hat',
    shortTitle: 'Santa Owl Suit & Hat',
    categoryLabel: 'Ollie Outfit · Limited Task',
    taskType: 'chapters',
    taskTarget: 3,
    taskTitle: 'Complete 3 Chapters',
    taskDescription: 'Complete at least 3 Chapters starting from this holiday update.',
    description:
      'Dresses Ollie across your workspace in a plush crimson Santa coat, golden belt, and matching Santa hat.',
    badgeText: 'Until Dec 27',
    accentColor: '#DC2626',
  },
  {
    id: 'owl_reindeer_antlers',
    target: 'owl',
    title: 'Festive Antlers Headband (Ollie)',
    shortTitle: 'Ollie Antlers',
    categoryLabel: 'Ollie Accessory · Limited Task',
    taskType: 'minutes',
    taskTarget: 150,
    taskTitle: '150 Min Active Study',
    taskDescription:
      'Spend at least 150 active minutes studying in Camps, Flashcards, Quizzes, or Mountain Climb (AFK idle time excluded).',
    description:
      'Gives Ollie a festive antlers headband with golden jingle bells and a cozy red-and-evergreen holiday wrap.',
    badgeText: 'Until Dec 27',
    accentColor: '#D97706',
  },
  {
    id: 'owl_elf_coat',
    target: 'owl',
    title: 'Snowy Elf Tunic & Bell Hat',
    shortTitle: 'Snowy Elf Tunic & Bell Hat',
    categoryLabel: 'Ollie Outfit · Limited Task',
    taskType: 'chapters',
    taskTarget: 6,
    taskTitle: 'Complete 6 Chapters',
    taskDescription: 'Complete at least 6 Chapters starting from this holiday update.',
    description:
      'North Pole workshop evergreen elf tunic with candy-cane trim and pointed bell hat for Ollie.',
    badgeText: 'Until Dec 27',
    accentColor: '#059669',
  },
];

export const CHRISTMAS_SHOP_MAP: Record<ChristmasCosmeticId, ChristmasShopItem> =
  CHRISTMAS_SHOP_CATALOG.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<ChristmasCosmeticId, ChristmasShopItem>
  );

export function isChristmasCosmeticId(id: string): id is ChristmasCosmeticId {
  return Object.prototype.hasOwnProperty.call(CHRISTMAS_SHOP_MAP, id);
}

export function getChristmasShopItemById(id: string): ChristmasShopItem | null {
  return isChristmasCosmeticId(id) ? CHRISTMAS_SHOP_MAP[id] : null;
}

export interface ChristmasTaskProgress {
  current: number;
  target: number;
  unit: string;
  pct: number;
  completed: boolean;
}

export interface ChristmasProgressProfileLike {
  streakDays?: number;
  lastStudyDate?: string;
  studyHistoryDates?: string[];
  streakFrozenDate?: string;
  streakFreezeCount?: number;
  weekendAmuletCount?: number;
  weekendAmuletWeekKey?: string;
  christmasCampsCompleted?: string[];
  christmasChaptersCompleted?: string[];
  christmasLearningSeconds?: number;
  unlockedCosmetics?: string[];
}

export function getChristmasLearningMinutes(profile?: ChristmasProgressProfileLike | null): number {
  const secs = Math.max(0, Math.floor(Number(profile?.christmasLearningSeconds) || 0));
  return Math.floor(secs / 60);
}

/**
 * Returns the user's currently ACTIVE streak days for Christmas Quests.
 * If their streak dropped to 0 or expired without Streak Freezes / Weekend Amulets,
 * returns 0 (past inactive streaks do NOT count; they must rebuild it).
 */
export function getActiveChristmasStreakDays(
  profile?: ChristmasProgressProfileLike | null
): number {
  if (!profile) return 0;
  const rawStreak = Math.max(0, Math.round(Number(profile.streakDays) || 0));
  if (rawStreak <= 0) return 0;

  const effectiveLastDate = getEffectiveLastStudyDate({
    lastStudyDate: profile.lastStudyDate || '',
    studyHistoryDates: profile.studyHistoryDates || [],
    streakFrozenDate: profile.streakFrozenDate,
    streakDays: rawStreak,
  });

  if (!effectiveLastDate) {
    return 0;
  }

  const freezeCheck = checkAndApplyStreakFreeze({
    ...profile,
    streakDays: rawStreak,
    lastStudyDate: profile.lastStudyDate || '',
    studyHistoryDates: profile.studyHistoryDates || [],
  } as UserProfile);

  if (!freezeCheck.preserved) {
    return 0;
  }
  return Math.max(0, Math.round(Number(freezeCheck.updatedProfile.streakDays) || 0));
}

export function getChristmasTaskProgress(
  item: ChristmasShopItem,
  profile?: ChristmasProgressProfileLike | null
): ChristmasTaskProgress {
  let current = 0;
  let unit = '';
  switch (item.taskType) {
    case 'streak':
      current = getActiveChristmasStreakDays(profile);
      unit = 'days';
      break;
    case 'camps':
      current = Array.isArray(profile?.christmasCampsCompleted)
        ? profile.christmasCampsCompleted.length
        : 0;
      unit = 'camps';
      break;
    case 'chapters':
      current = Array.isArray(profile?.christmasChaptersCompleted)
        ? profile.christmasChaptersCompleted.length
        : 0;
      unit = 'chapters';
      break;
    case 'minutes':
      current = getChristmasLearningMinutes(profile);
      unit = 'min';
      break;
  }

  const target = Math.max(1, item.taskTarget);
  const clamped = Math.min(target, current);
  const pct = Math.min(100, Math.round((clamped / target) * 100));
  return {
    current,
    target,
    unit,
    pct,
    completed: current >= target,
  };
}

export function getNewlyCompletedChristmasRewards(
  profile?: ChristmasProgressProfileLike | null
): ChristmasShopItem[] {
  if (!profile) return [];
  const unlocked = new Set(Array.isArray(profile.unlockedCosmetics) ? profile.unlockedCosmetics : []);
  return CHRISTMAS_SHOP_CATALOG.filter(
    (item) => !unlocked.has(item.id) && getChristmasTaskProgress(item, profile).completed
  );
}

export const CHRISTMAS_REWARD_EVENT_NAME = 'alpinova-christmas-reward-unlocked';

export function emitChristmasRewardNotifications(items: ChristmasShopItem[]): void {
  if (typeof window === 'undefined' || !items || items.length === 0) return;
  if (!isChristmasSeasonActive()) return;
  try {
    window.dispatchEvent(
      new CustomEvent<{ items: ChristmasShopItem[] }>(CHRISTMAS_REWARD_EVENT_NAME, {
        detail: { items },
      })
    );
  } catch {
    // ignore dispatch errors
  }
}

export function subscribeChristmasRewardNotifications(
  handler: (items: ChristmasShopItem[]) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<{ items?: ChristmasShopItem[] }>;
    const items = Array.isArray(custom.detail?.items) ? custom.detail.items : [];
    if (items.length > 0 && isChristmasSeasonActive()) {
      handler(items);
    }
  };
  window.addEventListener(CHRISTMAS_REWARD_EVENT_NAME, listener);
  return () => window.removeEventListener(CHRISTMAS_REWARD_EVENT_NAME, listener);
}

let globalClockOffsetMs = 0;
let globalClockSynced = false;
let globalClockSyncPromise: Promise<void> | null = null;
const clockSyncListeners = new Set<() => void>();

/**
 * Returns the best-known global UTC epoch milliseconds, adjusted by the server HTTP Date
 * header offset when available so global visibility flips at the exact real-world IST cutoff
 * even if a device's local clock has slight drift.
 */
export function getGlobalSyncedNowMs(): number {
  return Date.now() + globalClockOffsetMs;
}

/**
 * Passively calibrates clock offset from same-origin server HTTP Date header without
 * deleting or mutating any Christmas data.
 */
export async function syncGlobalSeasonalClock(): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  if (globalClockSynced) return;
  if (globalClockSyncPromise) return globalClockSyncPromise;

  globalClockSyncPromise = (async () => {
    try {
      const t0 = Date.now();
      const res = await fetch(window.location.origin + '/', {
        method: 'HEAD',
        cache: 'no-store',
      });
      const t1 = Date.now();
      const serverDateHeader = res.headers.get('date');
      if (serverDateHeader) {
        const parsedServerMs = Date.parse(serverDateHeader);
        if (Number.isFinite(parsedServerMs)) {
          const clientMidMs = Math.round((t0 + t1) / 2);
          const candidateOffset = parsedServerMs - clientMidMs;
          // Apply offset whenever server and device differ by > 5 seconds
          if (Math.abs(candidateOffset) > 5_000) {
            globalClockOffsetMs = candidateOffset;
            clockSyncListeners.forEach((cb) => {
              try {
                cb();
              } catch {
                // ignore listener error
              }
            });
          }
          globalClockSynced = true;
        }
      }
    } catch {
      // Offline or HEAD blocked: fall back seamlessly to UTC epoch check via Date.now()
    } finally {
      globalClockSyncPromise = null;
    }
  })();

  return globalClockSyncPromise;
}

/**
 * Returns local calendar { year, month (1-12), day (1-31) }, falling back to IST if running
 * inside a UTC/GMT headless sandbox so cutoff matches the user's region consistently.
 */
function getChristmasCalendarDateParts(now: Date = new Date(getGlobalSyncedNowMs())): {
  year: number;
  month: number;
  day: number;
  isUtcFallback: boolean;
} {
  const tz = getResolvedTimeZone();
  if (isUtcTimeZone(tz)) {
    const ist = getIstDateParts(now);
    return { year: ist.year, month: ist.month, day: ist.day, isUtcFallback: true };
  }
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
    isUtcFallback: false,
  };
}

function getBoundaryEpochMs(year: number, month1Based: number, day: number, isUtcFallback: boolean): number {
  if (isUtcFallback) {
    // Midnight IST (UTC+05:30)
    return Date.UTC(year, month1Based - 1, day, 0, 0, 0, 0) - 5.5 * 60 * 60 * 1000;
  }
  return new Date(year, month1Based - 1, day, 0, 0, 0, 0).getTime();
}

/**
 * Returns true while the recurring annual Christmas update & limited-time Shop collection
 * are active: every December 20 (00:00) through December 26 (23:59:59).
 * Automatically hides on every December 27 (00:00) without deleting any data or code,
 * and returns automatically the following December 20.
 */
export function isChristmasSeasonActive(now?: Date): boolean {
  const refDate = now ?? new Date(getGlobalSyncedNowMs());
  const { month, day } = getChristmasCalendarDateParts(refDate);
  return (
    month === CHRISTMAS_SEASON_START_MONTH &&
    day >= CHRISTMAS_SEASON_START_DAY &&
    day < CHRISTMAS_SEASON_END_DAY_EXCLUSIVE
  );
}

/**
 * Returns the epoch ms of the next Christmas season boundary (Dec 27 00:00 while active,
 * or next Dec 20 00:00 while inactive).
 */
export function getNextChristmasBoundaryMs(now?: Date): number {
  const refDate = now ?? new Date(getGlobalSyncedNowMs());
  const { year, month, day, isUtcFallback } = getChristmasCalendarDateParts(refDate);
  if (
    month === CHRISTMAS_SEASON_START_MONTH &&
    day >= CHRISTMAS_SEASON_START_DAY &&
    day < CHRISTMAS_SEASON_END_DAY_EXCLUSIVE
  ) {
    return getBoundaryEpochMs(year, CHRISTMAS_SEASON_START_MONTH, CHRISTMAS_SEASON_END_DAY_EXCLUSIVE, isUtcFallback);
  }
  const nextYear =
    month === CHRISTMAS_SEASON_START_MONTH && day >= CHRISTMAS_SEASON_END_DAY_EXCLUSIVE
      ? year + 1
      : year;
  return getBoundaryEpochMs(nextYear, CHRISTMAS_SEASON_START_MONTH, CHRISTMAS_SEASON_START_DAY, isUtcFallback);
}

export interface ChristmasPromoCountdown {
  active: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
}

export function getChristmasPromoCountdown(now?: Date): ChristmasPromoCountdown {
  const refDate = now ?? new Date(getGlobalSyncedNowMs());
  if (!isChristmasSeasonActive(refDate)) {
    return {
      active: false,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formatted: 'Ended',
    };
  }
  const nowMs = refDate.getTime();
  const endMs = getNextChristmasBoundaryMs(refDate);
  const diffMs = endMs - nowMs;
  if (diffMs <= 0) {
    return {
      active: false,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formatted: 'Ended',
    };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  const formatted =
    days > 0
      ? `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
      : `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;

  return {
    active: true,
    days,
    hours,
    minutes,
    seconds,
    formatted,
  };
}

/**
 * Reactive hook returning whether the seasonal Christmas update is currently visible.
 * Automatically activates every Dec 20 and hides every Dec 27 without deleting any data or code.
 */
export function useChristmasSeasonActive(): boolean {
  const [active, setActive] = useState<boolean>(() => isChristmasSeasonActive());

  useEffect(() => {
    let boundaryTimer: number | null = null;

    const scheduleExactBoundary = () => {
      if (boundaryTimer !== null) {
        window.clearTimeout(boundaryTimer);
        boundaryTimer = null;
      }
      const remainingMs = getNextChristmasBoundaryMs() - getGlobalSyncedNowMs();
      if (remainingMs > 0 && remainingMs < 2_000_000_000) {
        boundaryTimer = window.setTimeout(() => {
          setActive(isChristmasSeasonActive());
          scheduleExactBoundary();
        }, remainingMs + 50);
      }
    };

    const sync = () => {
      const next = isChristmasSeasonActive();
      setActive((prev) => (prev === next ? prev : next));
      scheduleExactBoundary();
    };

    sync();
    clockSyncListeners.add(sync);
    void syncGlobalSeasonalClock();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        sync();
      }
    };

    const pollTimer = window.setInterval(sync, 15_000);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clockSyncListeners.delete(sync);
      if (boundaryTimer !== null) window.clearTimeout(boundaryTimer);
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, []);

  return active;
}

function getResolvedTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

function isUtcTimeZone(tz: string): boolean {
  const upper = tz.trim().toUpperCase();
  return upper === 'UTC' || upper === 'ETC/UTC' || upper === 'GMT' || upper === 'ETC/GMT';
}

/**
 * Returns true on December 25th (uses local device calendar date, or IST fallback if UTC sandbox).
 */
export function isChristmasDay25Dec(now: Date = new Date(getGlobalSyncedNowMs())): boolean {
  const { month, day } = getChristmasCalendarDateParts(now);
  return month === 12 && day === 25;
}

export function getChristmasCalendarYear(now: Date = new Date(getGlobalSyncedNowMs())): number {
  return getChristmasCalendarDateParts(now).year;
}

const MERRY_CHRISTMAS_SEEN_PREFIX = 'alpinova_merry_christmas_seen_v1_';

export function hasSeenMerryChristmasGreeting(year: number, uid?: string | null): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const deviceKey = `${MERRY_CHRISTMAS_SEEN_PREFIX}${year}_device`;
    if (window.localStorage.getItem(deviceKey) === '1') return true;
    if (uid) {
      const uidKey = `${MERRY_CHRISTMAS_SEEN_PREFIX}${year}_${uid}`;
      if (window.localStorage.getItem(uidKey) === '1') return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function markMerryChristmasGreetingSeen(year: number, uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${MERRY_CHRISTMAS_SEEN_PREFIX}${year}_device`, '1');
    if (uid) {
      window.localStorage.setItem(`${MERRY_CHRISTMAS_SEEN_PREFIX}${year}_${uid}`, '1');
    }
  } catch {
    // ignore storage quota errors
  }
}
