import { UserProfile } from '../types/study';
import { getCurrentLeagueWeekKey, normalizeLeagueId } from './leagues';
import {
  getWeekendSaturdayKey,
  sanitizeWeekendAmuletCount,
  sanitizeWeekendAmuletWeekKey,
} from './studyPerks';

export function isValidDateKey(dateKey: unknown): dateKey is string {
  return typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey.trim());
}

export function maxDateKey(...keys: Array<string | undefined | null>): string {
  let latest = '';
  for (const raw of keys) {
    if (!isValidDateKey(raw)) continue;
    const trimmed = raw.trim();
    if (!latest || trimmed > latest) {
      latest = trimmed;
    }
  }
  return latest;
}

export function getEffectiveLastStudyDate(
  profile: Pick<UserProfile, 'lastStudyDate' | 'studyHistoryDates' | 'streakFrozenDate' | 'streakDays'>
): string {
  const history = Array.isArray(profile.studyHistoryDates) ? profile.studyHistoryDates : [];
  const freezeCandidate =
    (profile.streakDays || 0) > 0 && isValidDateKey(profile.streakFrozenDate)
      ? profile.streakFrozenDate
      : '';
  return maxDateKey(profile.lastStudyDate, freezeCandidate, ...history);
}

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getYesterdayKey(date = new Date()): string {
  const prev = new Date(date);
  prev.setDate(prev.getDate() - 1);
  return getLocalDateKey(prev);
}

export function parseDateKeyToDate(dateKey: string): Date | null {
  if (!isValidDateKey(dateKey)) return null;
  const parts = dateKey.trim().split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
}

export function calculateDayDifference(fromDateKey: string, toDateKey: string): number {
  if (!isValidDateKey(fromDateKey) || !isValidDateKey(toDateKey)) return 0;
  const [fy, fm, fd] = fromDateKey.trim().split('-').map(Number);
  const [ty, tm, td] = toDateKey.trim().split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86400000);
}

export interface StreakFreezeResult {
  updatedProfile: UserProfile;
  freezesConsumed: number;
  amuletsConsumed: number;
  weekendProtectedDays: number;
  missedDays: number;
  preserved: boolean;
}

function evaluateMissedDayShielding(
  lastStudyDate: string,
  missedDays: number,
  currentFreezes: number,
  currentAmulets: number,
  currentWeekendWeekKey?: string
): {
  canPreserve: boolean;
  freezesConsumed: number;
  amuletsConsumed: number;
  weekendProtectedDays: number;
  nextFreezes: number;
  nextAmulets: number;
  nextWeekendWeekKey?: string;
} {
  const startDate = parseDateKeyToDate(lastStudyDate);
  if (!startDate || missedDays <= 0) {
    return {
      canPreserve: true,
      freezesConsumed: 0,
      amuletsConsumed: 0,
      weekendProtectedDays: 0,
      nextFreezes: currentFreezes,
      nextAmulets: currentAmulets,
      nextWeekendWeekKey: currentWeekendWeekKey,
    };
  }

  let simulatedAmulets = currentAmulets;
  let activeWeekendKey = currentWeekendWeekKey;
  let amuletsConsumed = 0;
  let weekendProtectedDays = 0;
  let unshieldedDays = 0;

  // Walk each missed day from (lastStudyDate + 1) to yesterday
  const cappedMissed = Math.min(missedDays, 365);
  for (let offset = 1; offset <= cappedMissed; offset++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + offset);
    const dayKey = getLocalDateKey(d);
    const satKey = getWeekendSaturdayKey(dayKey);

    if (satKey) {
      if (activeWeekendKey === satKey) {
        weekendProtectedDays += 1;
      } else if (simulatedAmulets > 0) {
        simulatedAmulets -= 1;
        activeWeekendKey = satKey;
        amuletsConsumed += 1;
        weekendProtectedDays += 1;
      } else {
        unshieldedDays += 1;
      }
    } else {
      unshieldedDays += 1;
    }
  }

  if (missedDays > cappedMissed) {
    unshieldedDays += missedDays - cappedMissed;
  }

  if (currentFreezes >= unshieldedDays) {
    return {
      canPreserve: true,
      freezesConsumed: unshieldedDays,
      amuletsConsumed,
      weekendProtectedDays,
      nextFreezes: Math.max(0, currentFreezes - unshieldedDays),
      nextAmulets: simulatedAmulets,
      nextWeekendWeekKey: activeWeekendKey,
    };
  }

  // Gap exceeds all available shields: reset streak without wasting freezes or Weekend Amulets
  return {
    canPreserve: false,
    freezesConsumed: 0,
    amuletsConsumed: 0,
    weekendProtectedDays: 0,
    nextFreezes: currentFreezes,
    nextAmulets: currentAmulets,
    nextWeekendWeekKey: currentWeekendWeekKey,
  };
}

export function checkAndApplyStreakFreeze(
  profile: UserProfile,
  todayKey = getLocalDateKey()
): StreakFreezeResult {
  const currentFreezes =
    typeof profile.streakFreezeCount === 'number' && Number.isFinite(profile.streakFreezeCount)
      ? Math.max(0, Math.min(2, Math.round(profile.streakFreezeCount)))
      : 2;
  const currentAmulets = sanitizeWeekendAmuletCount(profile.weekendAmuletCount);
  const currentWeekendWeekKey = sanitizeWeekendAmuletWeekKey(profile.weekendAmuletWeekKey);
  const streakDays = profile.streakDays || 0;
  const effectiveLastDate = getEffectiveLastStudyDate(profile);

  if (streakDays <= 0 || !effectiveLastDate) {
    return {
      updatedProfile: {
        ...profile,
        streakFreezeCount: currentFreezes,
        ...(effectiveLastDate && effectiveLastDate !== profile.lastStudyDate
          ? { lastStudyDate: effectiveLastDate }
          : {}),
      },
      freezesConsumed: 0,
      amuletsConsumed: 0,
      weekendProtectedDays: 0,
      missedDays: 0,
      preserved: true,
    };
  }

  const diffDays = calculateDayDifference(effectiveLastDate, todayKey);
  // diffDays <= 1 means studied (or shielded) today (0) or yesterday (1): today (until 23:59:59) has not ended yet
  if (diffDays <= 1) {
    return {
      updatedProfile: {
        ...profile,
        streakFreezeCount: currentFreezes,
        ...(effectiveLastDate !== profile.lastStudyDate
          ? { lastStudyDate: effectiveLastDate }
          : {}),
      },
      freezesConsumed: 0,
      amuletsConsumed: 0,
      weekendProtectedDays: 0,
      missedDays: 0,
      preserved: true,
    };
  }

  // Only reached at/after 00:00 once at least 1 full calendar day passed with no study activity
  const missedDays = diffDays - 1;
  const evalRes = evaluateMissedDayShielding(
    effectiveLastDate,
    missedDays,
    currentFreezes,
    currentAmulets,
    currentWeekendWeekKey
  );

  if (evalRes.canPreserve && (evalRes.freezesConsumed > 0 || evalRes.weekendProtectedDays > 0)) {
    const yesterday = getYesterdayKey(parseDateKeyToDate(todayKey) ?? new Date());
    return {
      updatedProfile: {
        ...profile,
        streakFreezeCount: evalRes.nextFreezes,
        streakFrozenDate: yesterday,
        lastStudyDate: yesterday,
        weekendAmuletCount: evalRes.nextAmulets,
        ...(evalRes.nextWeekendWeekKey ? { weekendAmuletWeekKey: evalRes.nextWeekendWeekKey } : {}),
      },
      freezesConsumed: evalRes.freezesConsumed,
      amuletsConsumed: evalRes.amuletsConsumed,
      weekendProtectedDays: evalRes.weekendProtectedDays,
      missedDays,
      preserved: true,
    };
  } else {
    return {
      updatedProfile: {
        ...profile,
        streakFreezeCount: evalRes.nextFreezes,
        streakDays: 0,
      },
      freezesConsumed: 0,
      amuletsConsumed: 0,
      weekendProtectedDays: 0,
      missedDays,
      preserved: false,
    };
  }
}

export function computeLevel(totalXp: number): number {
  return Math.max(1, Math.floor(totalXp / 250) + 1);
}

export function computeXpForNextLevel(level: number): { currentFloor: number; nextTarget: number } {
  const currentFloor = (level - 1) * 250;
  const nextTarget = level * 250;
  return { currentFloor, nextTarget };
}

export function computeUpdatedProgress(
  profile: UserProfile,
  xpDelta: number,
  lessonsDelta = 0,
  cardsDelta = 0
): Pick<
  UserProfile,
  | 'totalXp'
  | 'level'
  | 'streakDays'
  | 'longestStreak'
  | 'lastStudyDate'
  | 'dailyXp'
  | 'studyHistoryDates'
  | 'lessonsCompletedCount'
  | 'cardsReviewedCount'
  | 'streakFreezeCount'
  | 'streakFrozenDate'
  | 'weekendAmuletCount'
  | 'weekendAmuletWeekKey'
  | 'leagueId'
  | 'leagueWeekKey'
  | 'leagueXp'
> {
  const today = getLocalDateKey();
  const yesterday = getYesterdayKey();
  const currentWeek = getCurrentLeagueWeekKey();
  const hasStudyAction = xpDelta > 0 || lessonsDelta > 0 || cardsDelta > 0;

  const totalXp = Math.max(0, profile.totalXp + xpDelta);
  const level = computeLevel(totalXp);

  let streakDays = profile.streakDays || 0;
  let streakFreezeCount =
    typeof profile.streakFreezeCount === 'number' && Number.isFinite(profile.streakFreezeCount)
      ? Math.max(0, Math.min(2, Math.round(profile.streakFreezeCount)))
      : 2;
  let streakFrozenDate = profile.streakFrozenDate;
  let weekendAmuletCount = sanitizeWeekendAmuletCount(profile.weekendAmuletCount);
  let weekendAmuletWeekKey = sanitizeWeekendAmuletWeekKey(profile.weekendAmuletWeekKey);

  const effectiveLastDate = getEffectiveLastStudyDate(profile);

  if (effectiveLastDate === today || (effectiveLastDate && calculateDayDifference(effectiveLastDate, today) <= 0)) {
    streakDays = hasStudyAction ? Math.max(1, streakDays) : streakDays;
  } else if (effectiveLastDate === yesterday) {
    streakDays = hasStudyAction ? streakDays + 1 : streakDays;
  } else {
    const diff = effectiveLastDate ? calculateDayDifference(effectiveLastDate, today) : 999;
    const missedDays = diff > 1 ? diff - 1 : 0;
    if (missedDays > 0 && streakDays > 0 && effectiveLastDate) {
      const evalRes = evaluateMissedDayShielding(
        effectiveLastDate,
        missedDays,
        streakFreezeCount,
        weekendAmuletCount,
        weekendAmuletWeekKey
      );
      if (evalRes.canPreserve) {
        streakFreezeCount = evalRes.nextFreezes;
        weekendAmuletCount = evalRes.nextAmulets;
        weekendAmuletWeekKey = evalRes.nextWeekendWeekKey;
        streakFrozenDate = yesterday;
        streakDays = hasStudyAction ? streakDays + 1 : streakDays;
      } else {
        streakFreezeCount = evalRes.nextFreezes;
        streakDays = hasStudyAction ? 1 : 0;
      }
    } else {
      streakDays = hasStudyAction ? 1 : 0;
    }
  }

  const longestStreak = Math.max(profile.longestStreak || 0, streakDays);
  const dailyXp = profile.lastStudyDate === today ? (profile.dailyXp || 0) + xpDelta : xpDelta;

  const historySet = new Set(profile.studyHistoryDates || []);
  if (hasStudyAction) {
    historySet.add(today);
  }
  const studyHistoryDates = Array.from(historySet).sort().slice(-90);

  const leagueId = normalizeLeagueId(profile.leagueId);
  const nextLeagueXp =
    profile.leagueWeekKey === currentWeek
      ? Math.max(0, (profile.leagueXp ?? 0) + xpDelta)
      : Math.max(0, xpDelta);

  return {
    totalXp,
    level,
    streakDays,
    longestStreak,
    lastStudyDate: hasStudyAction ? today : effectiveLastDate || today,
    dailyXp,
    studyHistoryDates,
    lessonsCompletedCount: (profile.lessonsCompletedCount || 0) + lessonsDelta,
    cardsReviewedCount: (profile.cardsReviewedCount || 0) + cardsDelta,
    streakFreezeCount,
    streakFrozenDate,
    weekendAmuletCount,
    ...(weekendAmuletWeekKey ? { weekendAmuletWeekKey } : {}),
    leagueId,
    leagueWeekKey: currentWeek,
    leagueXp: nextLeagueXp,
  };
}

export function mergeStreakDaysRespectingReset(
  base: Partial<UserProfile> | null | undefined,
  incoming: Partial<UserProfile> | null | undefined
): number {
  const baseStreak = Math.max(0, Math.round(Number(base?.streakDays) || 0));
  const incomingStreak = Math.max(0, Math.round(Number(incoming?.streakDays) || 0));
  const baseDate = base
    ? getEffectiveLastStudyDate({
        lastStudyDate: base.lastStudyDate || '',
        studyHistoryDates: base.studyHistoryDates || [],
        streakFrozenDate: base.streakFrozenDate,
        streakDays: baseStreak,
      })
    : '';
  const incomingDate = incoming
    ? getEffectiveLastStudyDate({
        lastStudyDate: incoming.lastStudyDate || '',
        studyHistoryDates: incoming.studyHistoryDates || [],
        streakFrozenDate: incoming.streakFrozenDate,
        streakDays: incomingStreak,
      })
    : '';

  if (incomingDate && (!baseDate || incomingDate > baseDate)) {
    return incomingStreak;
  }
  if (baseDate && (!incomingDate || baseDate > incomingDate)) {
    return baseStreak;
  }

  const candidateMax = Math.max(baseStreak, incomingStreak);
  if (candidateMax <= 0) return 0;

  if (baseDate || incomingDate) {
    const check = checkAndApplyStreakFreeze({
      ...(base || {}),
      ...(incoming || {}),
      streakDays: candidateMax,
      lastStudyDate: incomingDate || baseDate,
    } as UserProfile);
    if (!check.preserved) {
      return 0;
    }
  }
  return candidateMax;
}

export function getLastNDaysCalendar(n = 14, historyDates: string[] = []): { dateKey: string; label: string; active: boolean }[] {
  const activeSet = new Set(historyDates);
  const days: { dateKey: string; label: string; active: boolean }[] = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateKey = getLocalDateKey(d);
    const label = d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);
    days.push({
      dateKey,
      label,
      active: activeSet.has(dateKey),
    });
  }
  return days;
}
