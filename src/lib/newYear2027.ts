import { useEffect, useState } from 'react';

export const NEW_YEAR_2027_SUIT_ID = 'new_year_2027_suit' as const;
export const NEW_YEAR_2027_CLAIM_DOC_ID = 'new_year_2027' as const;
export const NEW_YEAR_2027_BASE_COINS = 250;
export const NEW_YEAR_2027_FREEZE_BONUS_COINS = 100;

/**
 * Recurring annual New Year decorations & loading screen window:
 * Activates immediately after Christmas ends on December 27 (00:00)
 * and remains active through January 9 (23:59:59), turning off January 10 (00:00).
 */
export const NEW_YEAR_DECORATIONS_START_MONTH = 12; // December (1-based)
export const NEW_YEAR_DECORATIONS_START_DAY = 27;

/**
 * Recurring annual New Year Suit Quest window:
 * Only the 2027 New Year Suit quest activates on January 1 (00:00) through January 9 (23:59:59),
 * turning off automatically every January 10 (00:00).
 */
export const NEW_YEAR_SEASON_MONTH = 1; // January (1-based)
export const NEW_YEAR_SEASON_START_DAY = 1;
export const NEW_YEAR_SEASON_END_DAY_EXCLUSIVE = 10;

/**
 * New Year Suit Quest requirements (counted fresh after the update during Jan 1–9):
 * Complete 20 Camps AND earn 1,000 XP. No coins required.
 */
export const NEW_YEAR_SUIT_CAMP_TARGET = 20;
export const NEW_YEAR_SUIT_XP_TARGET = 1000;

export interface IstDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/**
 * Returns wall-clock date/time parts in Asia/Kolkata (IST, UTC+05:30).
 */
export function getIstDateParts(now: Date = new Date()): IstDateParts {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(now);
    const read = (type: Intl.DateTimeFormatPartTypes, fallback: number) => {
      const found = parts.find((p) => p.type === type)?.value;
      const parsed = found ? Number(found) : NaN;
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    const rawHour = read('hour', 0);
    return {
      year: read('year', now.getUTCFullYear()),
      month: read('month', now.getUTCMonth() + 1),
      day: read('day', now.getUTCDate()),
      hour: rawHour === 24 ? 0 : rawHour,
      minute: read('minute', 0),
      second: read('second', 0),
    };
  } catch {
    // Fallback offset math for UTC+05:30 if Intl timeZone is unavailable
    const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
    const istDate = new Date(istMs);
    return {
      year: istDate.getUTCFullYear(),
      month: istDate.getUTCMonth() + 1,
      day: istDate.getUTCDate(),
      hour: istDate.getUTCHours(),
      minute: istDate.getUTCMinutes(),
      second: istDate.getUTCSeconds(),
    };
  }
}

/**
 * Exact epoch ms for 00:00:00 on January 1, 2027 in IST (Asia/Kolkata, UTC+05:30).
 * 2027-01-01T00:00:00+05:30 == 2026-12-31T18:30:00Z.
 */
export const IST_NEW_YEAR_2027_MS = Date.UTC(2026, 11, 31, 18, 30, 0, 0);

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

function getNewYearCalendarDateParts(now: Date = new Date()): {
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

function getBoundaryEpochMs(
  year: number,
  month1Based: number,
  day: number,
  isUtcFallback: boolean
): number {
  if (isUtcFallback) {
    // Midnight IST (UTC+05:30)
    return Date.UTC(year, month1Based - 1, day, 0, 0, 0, 0) - 5.5 * 60 * 60 * 1000;
  }
  return new Date(year, month1Based - 1, day, 0, 0, 0, 0).getTime();
}

/**
 * Returns the unlock epoch timestamp in the user's local timezone (Jan 1, 2027 00:00:00 local time),
 * or Jan 1, 2027 00:00:00 IST if the browser reports a generic UTC/GMT environment.
 */
export function getLocalOrIstNewYear2027TargetMs(): number {
  const tz = getResolvedTimeZone();
  if (isUtcTimeZone(tz)) {
    return IST_NEW_YEAR_2027_MS;
  }
  return new Date(2027, 0, 1, 0, 0, 0, 0).getTime();
}

/**
 * Checks whether 00:00 1st January 2027 has arrived using the user's local device clock
 * or IST (Asia/Kolkata), never using a blind UTC midnight gate.
 */
export function isNewYear2027Unlocked(now: Date = new Date()): boolean {
  const tz = getResolvedTimeZone();
  const ist = getIstDateParts(now);

  // If browser runs in UTC/GMT default (e.g. headless browsers), check IST explicitly
  if (isUtcTimeZone(tz)) {
    return ist.year >= 2027;
  }

  // Otherwise check local calendar midnight (Jan 1, 2027 00:00:00 local time)
  const localMidnightMs = new Date(2027, 0, 1, 0, 0, 0, 0).getTime();
  return now.getTime() >= localMidnightMs || ist.year >= 2027;
}

/**
 * Returns true while the recurring annual New Year update (bunting, falling confetti ribbons,
 * and the 20 Camps + 1,000 XP New Year Suit Quest in the Shop) is active:
 * every January 1 (00:00) through January 9 (23:59:59).
 * Automatically hides every January 10 (00:00) without deleting any earned suit or data,
 * and returns automatically the following January 1.
 */
export function isNewYearSeasonActive(now: Date = new Date()): boolean {
  const { month, day } = getNewYearCalendarDateParts(now);
  return (
    month === NEW_YEAR_SEASON_MONTH &&
    day >= NEW_YEAR_SEASON_START_DAY &&
    day < NEW_YEAR_SEASON_END_DAY_EXCLUSIVE
  );
}

/**
 * Returns epoch ms of the next New Year season boundary (Jan 10 00:00 while active,
 * or next Jan 1 00:00 while inactive).
 */
export function getNextNewYearBoundaryMs(now: Date = new Date()): number {
  const { year, month, day, isUtcFallback } = getNewYearCalendarDateParts(now);
  if (
    month === NEW_YEAR_SEASON_MONTH &&
    day >= NEW_YEAR_SEASON_START_DAY &&
    day < NEW_YEAR_SEASON_END_DAY_EXCLUSIVE
  ) {
    return getBoundaryEpochMs(
      year,
      NEW_YEAR_SEASON_MONTH,
      NEW_YEAR_SEASON_END_DAY_EXCLUSIVE,
      isUtcFallback
    );
  }
  const nextYear =
    month === NEW_YEAR_SEASON_MONTH && day >= NEW_YEAR_SEASON_END_DAY_EXCLUSIVE
      ? year + 1
      : year + 1;
  return getBoundaryEpochMs(nextYear, NEW_YEAR_SEASON_MONTH, NEW_YEAR_SEASON_START_DAY, isUtcFallback);
}

export interface NewYearSeasonCountdown {
  active: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
}

export function getNewYearSeasonCountdown(now: Date = new Date()): NewYearSeasonCountdown {
  if (!isNewYearSeasonActive(now)) {
    return {
      active: false,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formatted: 'Ended',
    };
  }
  const endMs = getNextNewYearBoundaryMs(now);
  const diffMs = endMs - now.getTime();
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
 * Reactive hook returning whether the recurring New Year update (Jan 1–9) is currently active.
 * Automatically activates every Jan 1 and hides every Jan 10 without deleting any data or code.
 */
export function useNewYearSeasonActive(): boolean {
  const [active, setActive] = useState<boolean>(() => isNewYearSeasonActive());

  useEffect(() => {
    let boundaryTimer: number | null = null;

    const scheduleExactBoundary = () => {
      if (boundaryTimer !== null) {
        window.clearTimeout(boundaryTimer);
        boundaryTimer = null;
      }
      const remainingMs = getNextNewYearBoundaryMs() - Date.now();
      if (remainingMs > 0 && remainingMs < 2_000_000_000) {
        boundaryTimer = window.setTimeout(() => {
          setActive(isNewYearSeasonActive());
          scheduleExactBoundary();
        }, remainingMs + 50);
      }
    };

    const sync = () => {
      const next = isNewYearSeasonActive();
      setActive((prev) => (prev === next ? prev : next));
      scheduleExactBoundary();
    };

    sync();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        sync();
      }
    };

    const pollTimer = window.setInterval(sync, 15_000);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      if (boundaryTimer !== null) window.clearTimeout(boundaryTimer);
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, []);

  return active;
}

/**
 * Returns true while the recurring annual New Year decorations & loading screen
 * are active: immediately after Christmas ends on December 27 (00:00) through
 * January 9 (23:59:59), turning off automatically every January 10 (00:00).
 * Note: The New Year Suit quest itself only opens on January 1 (see isNewYearSeasonActive).
 */
export function isNewYearDecorationsActive(now: Date = new Date()): boolean {
  const { month, day } = getNewYearCalendarDateParts(now);
  return (
    (month === NEW_YEAR_DECORATIONS_START_MONTH && day >= NEW_YEAR_DECORATIONS_START_DAY) ||
    (month === NEW_YEAR_SEASON_MONTH && day < NEW_YEAR_SEASON_END_DAY_EXCLUSIVE)
  );
}

/**
 * Returns epoch ms of the next New Year decorations boundary:
 * - While active Dec 27–31: Jan 10 (00:00) of next year
 * - While active Jan 1–9: Jan 10 (00:00) of current year
 * - While inactive Jan 10–Dec 26: Dec 27 (00:00) of current year
 */
export function getNextNewYearDecorationsBoundaryMs(now: Date = new Date()): number {
  const { year, month, day, isUtcFallback } = getNewYearCalendarDateParts(now);
  if (month === NEW_YEAR_DECORATIONS_START_MONTH && day >= NEW_YEAR_DECORATIONS_START_DAY) {
    return getBoundaryEpochMs(
      year + 1,
      NEW_YEAR_SEASON_MONTH,
      NEW_YEAR_SEASON_END_DAY_EXCLUSIVE,
      isUtcFallback
    );
  }
  if (month === NEW_YEAR_SEASON_MONTH && day < NEW_YEAR_SEASON_END_DAY_EXCLUSIVE) {
    return getBoundaryEpochMs(
      year,
      NEW_YEAR_SEASON_MONTH,
      NEW_YEAR_SEASON_END_DAY_EXCLUSIVE,
      isUtcFallback
    );
  }
  return getBoundaryEpochMs(
    year,
    NEW_YEAR_DECORATIONS_START_MONTH,
    NEW_YEAR_DECORATIONS_START_DAY,
    isUtcFallback
  );
}

/**
 * Reactive hook returning whether New Year decorations and loading artwork are active
 * (Dec 27 00:00 through Jan 9 23:59:59, turning off every Jan 10 00:00).
 */
export function useNewYearDecorationsActive(): boolean {
  const [active, setActive] = useState<boolean>(() => isNewYearDecorationsActive());

  useEffect(() => {
    let boundaryTimer: number | null = null;

    const scheduleExactBoundary = () => {
      if (boundaryTimer !== null) {
        window.clearTimeout(boundaryTimer);
        boundaryTimer = null;
      }
      const remainingMs = getNextNewYearDecorationsBoundaryMs() - Date.now();
      if (remainingMs > 0 && remainingMs < 2_000_000_000) {
        boundaryTimer = window.setTimeout(() => {
          setActive(isNewYearDecorationsActive());
          scheduleExactBoundary();
        }, remainingMs + 50);
      }
    };

    const sync = () => {
      const next = isNewYearDecorationsActive();
      setActive((prev) => (prev === next ? prev : next));
      scheduleExactBoundary();
    };

    sync();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        sync();
      }
    };

    const pollTimer = window.setInterval(sync, 15_000);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      if (boundaryTimer !== null) window.clearTimeout(boundaryTimer);
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, []);

  return active;
}

export interface NewYearQuestProfileLike {
  newYearCampsCompleted?: string[];
  newYearXpEarned?: number;
  unlockedCosmetics?: string[];
}

export interface NewYearSuitQuestProgress {
  campsCurrent: number;
  campsTarget: number;
  campsPct: number;
  campsDone: boolean;
  xpCurrent: number;
  xpTarget: number;
  xpPct: number;
  xpDone: boolean;
  completed: boolean;
  overallPct: number;
}

export function getNewYearSuitQuestProgress(
  profile?: NewYearQuestProfileLike | null
): NewYearSuitQuestProgress {
  const campsCurrent = Array.isArray(profile?.newYearCampsCompleted)
    ? profile.newYearCampsCompleted.length
    : 0;
  const xpCurrent = Math.max(0, Math.round(Number(profile?.newYearXpEarned) || 0));

  const campsPct = Math.min(100, Math.round((Math.min(NEW_YEAR_SUIT_CAMP_TARGET, campsCurrent) / NEW_YEAR_SUIT_CAMP_TARGET) * 100));
  const xpPct = Math.min(100, Math.round((Math.min(NEW_YEAR_SUIT_XP_TARGET, xpCurrent) / NEW_YEAR_SUIT_XP_TARGET) * 100));
  const campsDone = campsCurrent >= NEW_YEAR_SUIT_CAMP_TARGET;
  const xpDone = xpCurrent >= NEW_YEAR_SUIT_XP_TARGET;
  const completed = campsDone && xpDone;
  const overallPct = Math.round((campsPct + xpPct) / 2);

  return {
    campsCurrent,
    campsTarget: NEW_YEAR_SUIT_CAMP_TARGET,
    campsPct,
    campsDone,
    xpCurrent,
    xpTarget: NEW_YEAR_SUIT_XP_TARGET,
    xpPct,
    xpDone,
    completed,
    overallPct,
  };
}

export const NEW_YEAR_REWARD_EVENT_NAME = 'alpinova-new-year-suit-unlocked';

export function emitNewYearSuitUnlockedNotification(): void {
  if (typeof window === 'undefined' || !isNewYearSeasonActive()) return;
  try {
    window.dispatchEvent(new CustomEvent(NEW_YEAR_REWARD_EVENT_NAME));
  } catch {
    // ignore dispatch errors
  }
}

export function subscribeNewYearSuitUnlockedNotification(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = () => {
    if (isNewYearSeasonActive()) {
      handler();
    }
  };
  window.addEventListener(NEW_YEAR_REWARD_EVENT_NAME, listener);
  return () => window.removeEventListener(NEW_YEAR_REWARD_EVENT_NAME, listener);
}

export interface NewYear2027Countdown {
  unlocked: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  formattedCountdown: string;
  timezoneLabel: string;
}

export function getNewYear2027Countdown(now: Date = new Date()): NewYear2027Countdown {
  const tz = getResolvedTimeZone();
  const usingIstFallback = isUtcTimeZone(tz);
  const unlocked = isNewYear2027Unlocked(now);

  if (unlocked) {
    return {
      unlocked: true,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formattedCountdown: 'Unlocked Now!',
      timezoneLabel: usingIstFallback ? 'IST (Asia/Kolkata)' : tz || 'Local Time',
    };
  }

  const targetMs = getLocalOrIstNewYear2027TargetMs();
  const diffMs = Math.max(0, targetMs - now.getTime());
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  const formattedCountdown =
    days > 0
      ? `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
      : `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;

  return {
    unlocked: false,
    days,
    hours,
    minutes,
    seconds,
    formattedCountdown,
    timezoneLabel: usingIstFallback ? 'IST (Asia/Kolkata)' : tz || 'Local Time',
  };
}
