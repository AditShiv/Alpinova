import { useEffect, useState } from 'react';
import { UserProfile } from '../types/study';
import { CoinRewardBreakdown } from './focusCoins';
import { extractAnyTimestampMs } from './localSnapshotStore';

export type StudyPerkId =
  | 'perk_double_rations'
  | 'perk_compass_clue'
  | 'perk_weekend_amulet';

export interface StudyPerkCatalogItem {
  id: StudyPerkId;
  title: string;
  shortTitle: string;
  price: number;
  maxHeld: number;
  description: string;
  ruleBadge: string;
}

export const PERK_DOUBLE_RATIONS_ID: StudyPerkId = 'perk_double_rations';
export const PERK_COMPASS_CLUE_ID: StudyPerkId = 'perk_compass_clue';
export const PERK_WEEKEND_AMULET_ID: StudyPerkId = 'perk_weekend_amulet';

export const DOUBLE_RATIONS_PRICE = 150;
export const COMPASS_CLUE_PRICE = 100;
export const WEEKEND_AMULET_PRICE = 250;

export const DOUBLE_RATIONS_DURATION_MS = 20 * 60 * 1000;
export const DOUBLE_RATIONS_MAX_CHARGES = 10;
export const COMPASS_CLUE_MAX_CHARGES = 20;
export const WEEKEND_AMULET_MAX_CHARGES = 5;

const DOUBLE_RATIONS_LOCAL_UNTIL_PREFIX = 'alpinova_double_rations_until_v1_';

export const STUDY_PERK_CATALOG: StudyPerkCatalogItem[] = [
  {
    id: PERK_DOUBLE_RATIONS_ID,
    title: 'Double Rations (2x Coins Boost)',
    shortTitle: 'Double Rations',
    price: DOUBLE_RATIONS_PRICE,
    maxHeld: DOUBLE_RATIONS_MAX_CHARGES,
    description:
      'Doubles Trail Coins earned for 20 minutes of active quiz revision (strictly zero Climb XP or League XP boost).',
    ruleBadge: '20 min · 2x Coins Only',
  },
  {
    id: PERK_COMPASS_CLUE_ID,
    title: 'Compass Clue (Quiz Lifeline)',
    shortTitle: 'Compass Clue',
    price: COMPASS_CLUE_PRICE,
    maxHeld: COMPASS_CLUE_MAX_CHARGES,
    description:
      'Eliminates one wrong option during a tough NCERT practice MCQ (strictly capped at 1 per quiz).',
    ruleBadge: 'Max 1 Per Quiz · 0 XP Boost',
  },
  {
    id: PERK_WEEKEND_AMULET_ID,
    title: 'Weekend Amulet (Streak Saver)',
    shortTitle: 'Weekend Amulet',
    price: WEEKEND_AMULET_PRICE,
    maxHeld: WEEKEND_AMULET_MAX_CHARGES,
    description:
      'Automatically protects your study streak across both Saturday and Sunday during busy school exam weeks.',
    ruleBadge: 'Auto Sat + Sun · 0 XP Boost',
  },
];

export function getStudyPerkById(id: StudyPerkId): StudyPerkCatalogItem | undefined {
  return STUDY_PERK_CATALOG.find((item) => item.id === id);
}

export function sanitizeDoubleRationsCharges(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(DOUBLE_RATIONS_MAX_CHARGES, Math.round(val)));
}

export function sanitizeCompassClueCount(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(COMPASS_CLUE_MAX_CHARGES, Math.round(val)));
}

export function sanitizeWeekendAmuletCount(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(WEEKEND_AMULET_MAX_CHARGES, Math.round(val)));
}

export function sanitizeWeekendAmuletWeekKey(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim().slice(0, 20);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
}

export function setLocalDoubleRationsUntil(uid: string, untilMs: number): void {
  if (typeof window === 'undefined' || !window.localStorage || !uid) return;
  try {
    if (untilMs > Date.now()) {
      window.localStorage.setItem(
        `${DOUBLE_RATIONS_LOCAL_UNTIL_PREFIX}${uid}`,
        String(Math.round(untilMs))
      );
    } else {
      window.localStorage.removeItem(`${DOUBLE_RATIONS_LOCAL_UNTIL_PREFIX}${uid}`);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearLocalDoubleRationsUntil(uid?: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (uid) {
      window.localStorage.removeItem(`${DOUBLE_RATIONS_LOCAL_UNTIL_PREFIX}${uid}`);
    }
  } catch {
    // ignore storage errors
  }
}

export function getLocalDoubleRationsUntil(uid?: string): number {
  if (typeof window === 'undefined' || !window.localStorage || !uid) return 0;
  try {
    const raw = window.localStorage.getItem(`${DOUBLE_RATIONS_LOCAL_UNTIL_PREFIX}${uid}`);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > Date.now() ? parsed : 0;
  } catch {
    return 0;
  }
}

export function getDoubleRationsExpiresAtMs(profile?: Partial<UserProfile> | null): number {
  const uid = profile?.uid;
  const activatedMs = extractAnyTimestampMs(profile?.doubleRationsActivatedAt);
  const serverExpires = activatedMs > 0 ? activatedMs + DOUBLE_RATIONS_DURATION_MS : 0;
  const localExpires = getLocalDoubleRationsUntil(uid);
  return Math.max(serverExpires, localExpires);
}

export function isDoubleRationsActive(
  profile?: Partial<UserProfile> | null,
  nowMs = Date.now()
): boolean {
  return getDoubleRationsExpiresAtMs(profile) > nowMs;
}

export function formatRemainingDuration(ms: number): string {
  const clamped = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export interface DoubleRationsStatus {
  isActive: boolean;
  expiresAtMs: number;
  remainingMs: number;
  remainingLabel: string;
  charges: number;
}

export function useDoubleRationsStatus(profile?: Partial<UserProfile> | null): DoubleRationsStatus {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const expiresAtMs = getDoubleRationsExpiresAtMs(profile);
  const activeNow = expiresAtMs > nowMs;

  useEffect(() => {
    setNowMs(Date.now());
    if (!activeNow) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (t >= expiresAtMs) {
        if (profile?.uid) {
          clearLocalDoubleRationsUntil(profile.uid);
        }
        window.clearInterval(id);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeNow, expiresAtMs, profile?.uid]);

  const remainingMs = Math.max(0, expiresAtMs - nowMs);
  return {
    isActive: remainingMs > 0,
    expiresAtMs,
    remainingMs,
    remainingLabel: formatRemainingDuration(remainingMs),
    charges: sanitizeDoubleRationsCharges(profile?.doubleRationsCharges),
  };
}

/**
 * Doubles earned Trail Coins during active quiz revision when Double Rations is active.
 * Strictly never affects XP, Climb XP, or League XP.
 */
export function applyDoubleRationsToCoinReward(
  breakdown: CoinRewardBreakdown,
  doubleRationsActive: boolean
): CoinRewardBreakdown & { doubledByPerks: boolean } {
  if (!doubleRationsActive || breakdown.coinsAwarded <= 0) {
    return {
      ...breakdown,
      doubledByPerks: false,
    };
  }
  return {
    ...breakdown,
    coinsAwarded: breakdown.coinsAwarded * 2,
    reasonLabel: `${breakdown.reasonLabel} · 2x Double Rations active!`,
    doubledByPerks: true,
  };
}

/**
 * Picks one wrong option index deterministically-at-random for Compass Clue,
 * ensuring at least one wrong option remains uneliminated if only 2 options exist?
 * We require at least 2 options remain AFTER elimination, and only pick an index
 * that is NOT `correctIndex` and NOT already eliminated.
 */
export function pickCompassClueEliminationIndex(
  optionsLength: number,
  correctIndex: number,
  alreadyEliminated: number[] = []
): number | null {
  const eliminatedSet = new Set(alreadyEliminated);
  const uneliminatedCount = Array.from({ length: optionsLength }, (_, idx) => idx).filter(
    (idx) => !eliminatedSet.has(idx)
  ).length;
  // Require at least 3 uneliminated options so eliminating 1 still leaves >= 2 choices
  if (uneliminatedCount < 3) return null;

  const wrongCandidates: number[] = [];
  for (let i = 0; i < optionsLength; i++) {
    if (i !== correctIndex && !eliminatedSet.has(i)) {
      wrongCandidates.push(i);
    }
  }
  if (wrongCandidates.length === 0) return null;
  const pick = wrongCandidates[Math.floor(Math.random() * wrongCandidates.length)];
  return pick;
}

/**
 * Returns the paired Saturday YYYY-MM-DD key if `dateKey` is Saturday (6) or Sunday (0),
 * or null on Monday-Friday. Ensures 1 Weekend Amulet covers both Saturday and Sunday.
 */
export function getWeekendSaturdayKey(dateKey: string): string | null {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  const dow = d.getDay();
  if (dow === 6) {
    return dateKey;
  }
  if (dow === 0) {
    const sat = new Date(d);
    sat.setDate(sat.getDate() - 1);
    const y = sat.getFullYear();
    const m = String(sat.getMonth() + 1).padStart(2, '0');
    const day = String(sat.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return null;
}

export function isWeekendCurrentlyProtected(
  profile?: Partial<UserProfile> | null,
  today = new Date()
): boolean {
  const key = sanitizeWeekendAmuletWeekKey(profile?.weekendAmuletWeekKey);
  if (!key) return false;
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  const satKey = getWeekendSaturdayKey(`${y}-${m}-${d}`);
  return Boolean(satKey && satKey === key);
}
