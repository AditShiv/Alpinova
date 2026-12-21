export const NEW_YEAR_2027_SUIT_ID = 'new_year_2027_suit' as const;
export const NEW_YEAR_2027_CLAIM_DOC_ID = 'new_year_2027' as const;
export const NEW_YEAR_2027_BASE_COINS = 250;
export const NEW_YEAR_2027_FREEZE_BONUS_COINS = 100;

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
