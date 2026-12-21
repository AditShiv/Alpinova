import { Preferences } from '@capacitor/preferences';
import { UserProfile } from '../types/study';
import { STARTER_TRAIL_COINS } from './focusCoins';
import { getLocalDateKey, isValidDateKey } from './streak';

/**
 * SharedPreferences keys written via @capacitor/preferences ("CapacitorStorage").
 * Read natively by Android home screen widget (MyWidgetProvider.kt).
 */
export const WIDGET_PREF_KEYS = {
  STREAK_DAYS: 'alpinova_streak_days',
  PRACTICED_TODAY: 'alpinova_practiced_today',
  LAST_PRACTICED_DATE: 'alpinova_last_practiced_date',
  STREAK_HEADLINE: 'alpinova_streak_headline',
  STREAK_PROMPT: 'alpinova_streak_prompt',
  TOTAL_XP: 'alpinova_total_xp',
  LEVEL: 'alpinova_level',
  COINS: 'alpinova_coins',
  DAILY_XP: 'alpinova_daily_xp',
  DAILY_GOAL_XP: 'alpinova_daily_goal_xp',
  DISPLAY_NAME: 'alpinova_display_name',
  UPDATED_AT: 'alpinova_stats_updated_at',
} as const;

export interface WidgetStatsSnapshot {
  streakDays: number;
  practicedToday: boolean;
  lastPracticedDate: string;
  streakHeadline: string;
  streakPrompt: string;
  totalXp: number;
  level: number;
  coins: number;
  dailyXp: number;
  dailyGoalXp: number;
  displayName: string;
}

let lastSyncedSignature: string | null = null;

export function buildWidgetStatsSnapshot(
  profile: UserProfile,
  todayKey = getLocalDateKey()
): WidgetStatsSnapshot {
  const streakDays = Math.max(0, Math.round(Number(profile.streakDays) || 0));
  const totalXp = Math.max(0, Math.round(Number(profile.totalXp) || 0));
  const level = Math.max(1, Math.round(Number(profile.level) || 1));
  const coins = Math.max(0, Math.round(Number(profile.coins ?? STARTER_TRAIL_COINS) || 0));
  const dailyGoalXp = Math.max(10, Math.round(Number(profile.dailyGoalXp) || 100));

  const historyDates = Array.isArray(profile.studyHistoryDates)
    ? profile.studyHistoryDates.filter(isValidDateKey).sort()
    : [];
  const latestHistoryDate = historyDates.length > 0 ? historyDates[historyDates.length - 1] : '';

  const practicedToday =
    historyDates.includes(todayKey) ||
    (profile.lastStudyDate === todayKey &&
      ((Number(profile.dailyXp) || 0) > 0 || streakDays > 0));

  const dailyXp = practicedToday ? Math.max(0, Math.round(Number(profile.dailyXp) || 0)) : 0;

  let lastPracticedDate = '';
  if (practicedToday) {
    lastPracticedDate = todayKey;
  } else if (latestHistoryDate) {
    lastPracticedDate = latestHistoryDate;
  } else if (isValidDateKey(profile.lastStudyDate) && profile.streakFrozenDate !== profile.lastStudyDate) {
    lastPracticedDate = profile.lastStudyDate.trim();
  }

  const streakHeadline =
    streakDays === 1 ? '1 day streak' : `${streakDays} day streak`;

  let streakPrompt: string;
  if (practicedToday) {
    if (streakDays >= 30) {
      streakPrompt = `Unstoppable! ${streakDays} days strong — you did it!`;
    } else if (dailyXp > 0) {
      streakPrompt = `You did it! +${dailyXp} XP locked in today.`;
    } else {
      streakPrompt = 'You did it! Your flame is safe today.';
    }
  } else if (streakDays > 0) {
    streakPrompt = `Ollie misses you! Practice to save your ${streakDays}d streak.`;
  } else {
    streakPrompt = 'Ready to climb? Start a quick lesson today!';
  }

  const displayName = (profile.displayName || 'Climber').trim() || 'Climber';

  return {
    streakDays,
    practicedToday,
    lastPracticedDate,
    streakHeadline,
    streakPrompt,
    totalXp,
    level,
    coins,
    dailyXp,
    dailyGoalXp,
    displayName,
  };
}

export async function syncMainStatsToWidgetPreferences(
  profile: UserProfile,
  todayKey = getLocalDateKey()
): Promise<void> {
  const snapshot = buildWidgetStatsSnapshot(profile, todayKey);
  const signature = JSON.stringify(snapshot);
  if (signature === lastSyncedSignature) {
    return;
  }
  lastSyncedSignature = signature;

  try {
    await Promise.all([
      Preferences.set({ key: WIDGET_PREF_KEYS.STREAK_DAYS, value: String(snapshot.streakDays) }),
      Preferences.set({ key: WIDGET_PREF_KEYS.PRACTICED_TODAY, value: snapshot.practicedToday ? 'true' : 'false' }),
      Preferences.set({ key: WIDGET_PREF_KEYS.LAST_PRACTICED_DATE, value: snapshot.lastPracticedDate }),
      Preferences.set({ key: WIDGET_PREF_KEYS.STREAK_HEADLINE, value: snapshot.streakHeadline }),
      Preferences.set({ key: WIDGET_PREF_KEYS.STREAK_PROMPT, value: snapshot.streakPrompt }),
      Preferences.set({ key: WIDGET_PREF_KEYS.TOTAL_XP, value: String(snapshot.totalXp) }),
      Preferences.set({ key: WIDGET_PREF_KEYS.LEVEL, value: String(snapshot.level) }),
      Preferences.set({ key: WIDGET_PREF_KEYS.COINS, value: String(snapshot.coins) }),
      Preferences.set({ key: WIDGET_PREF_KEYS.DAILY_XP, value: String(snapshot.dailyXp) }),
      Preferences.set({ key: WIDGET_PREF_KEYS.DAILY_GOAL_XP, value: String(snapshot.dailyGoalXp) }),
      Preferences.set({ key: WIDGET_PREF_KEYS.DISPLAY_NAME, value: snapshot.displayName }),
      Preferences.set({ key: WIDGET_PREF_KEYS.UPDATED_AT, value: new Date().toISOString() }),
    ]);
  } catch (err) {
    lastSyncedSignature = null;
    console.warn('[widgetStatsSync] Failed to sync stats to Capacitor Preferences:', err);
  }
}

export async function clearWidgetStatsPreferences(): Promise<void> {
  lastSyncedSignature = null;
  try {
    await Promise.all(
      Object.values(WIDGET_PREF_KEYS).map((key) => Preferences.remove({ key }))
    );
  } catch {
    // Non-fatal on web/offline environments
  }
}
