import { useCallback, useEffect, useRef, useState } from 'react';

export const CURRENCY_NAME = 'Trail Coins';
export const CURRENCY_SHORT = 'Trail Coins';
export const STARTER_TRAIL_COINS = 20;
export const HINT_COST_COINS = 25;

export type CoinActivityType =
  | 'mountain-question'
  | 'mountain-summit'
  | 'practice-quiz'
  | 'climb-lesson'
  | 'flashcard';

export interface FocusTrackerSnapshot {
  elapsedSec: number;
  tabSwitchCount: number;
  stayedOnTab: boolean;
}

export interface CoinRewardBreakdown {
  coinsAwarded: number;
  baseCoins: number;
  focusBonus: number;
  humanisticPaceBonus: number;
  stayedOnTab: boolean;
  inHumanisticTime: boolean;
  elapsedSec: number;
  reasonLabel: string;
}

export interface ComputeFocusCoinParams {
  activity: CoinActivityType;
  elapsedSec: number;
  stayedOnTab: boolean;
  performanceRatio?: number;
  marks?: number;
  itemCount?: number;
  isHardOrDisaster?: boolean;
  isReplay?: boolean;
}

export function computeFocusCoinReward(params: ComputeFocusCoinParams): CoinRewardBreakdown {
  const elapsedSec = Math.max(0, Number(params.elapsedSec) || 0);
  const stayedOnTab = Boolean(params.stayedOnTab);
  const perf = Math.max(0, Math.min(1, params.performanceRatio ?? 1));
  const itemCount = Math.max(1, Math.round(params.itemCount ?? 1));

  let minHumanSec = 3;
  let maxHumanSec = 60;
  let baseRaw = 0;
  let focusRaw = 0;
  let paceRaw = 0;

  switch (params.activity) {
    case 'mountain-question': {
      const marks = Math.max(0, Math.min(10, Math.round(params.marks ?? 0)));
      minHumanSec = 4;
      maxHumanSec = 95;
      if (marks < 6) {
        return {
          coinsAwarded: 0,
          baseCoins: 0,
          focusBonus: 0,
          humanisticPaceBonus: 0,
          stayedOnTab,
          inHumanisticTime: false,
          elapsedSec: Math.round(elapsedSec),
          reasonLabel: 'Score 6+/10 marks to earn Trail Coins.',
        };
      }
      baseRaw = (marks >= 9 ? 2 : 1) + (params.isHardOrDisaster ? 1 : 0);
      focusRaw = 1;
      paceRaw = 1;
      break;
    }

    case 'mountain-summit': {
      minHumanSec = itemCount * 4;
      maxHumanSec = itemCount * 95;
      if (perf < 0.4) {
        return {
          coinsAwarded: 0,
          baseCoins: 0,
          focusBonus: 0,
          humanisticPaceBonus: 0,
          stayedOnTab,
          inHumanisticTime: false,
          elapsedSec: Math.round(elapsedSec),
          reasonLabel: 'Reach at least 40% marks for expedition Trail Coins.',
        };
      }
      baseRaw = params.isReplay
        ? 1
        : Math.max(1, Math.min(6, Math.round(itemCount * 0.5 * perf)));
      focusRaw = params.isReplay ? 1 : 2;
      paceRaw = params.isReplay ? 0 : 2;
      break;
    }

    case 'practice-quiz': {
      minHumanSec = Math.max(4, itemCount * 4);
      maxHumanSec = Math.max(60, itemCount * 65);
      if (perf <= 0) {
        return {
          coinsAwarded: 0,
          baseCoins: 0,
          focusBonus: 0,
          humanisticPaceBonus: 0,
          stayedOnTab,
          inHumanisticTime: false,
          elapsedSec: Math.round(elapsedSec),
          reasonLabel: 'Solve questions correctly to earn Trail Coins.',
        };
      }
      baseRaw = params.isReplay
        ? 1
        : Math.max(1, Math.min(5, Math.round(itemCount * 0.4 * perf)));
      focusRaw = params.isReplay ? 1 : 2;
      paceRaw = params.isReplay ? 0 : 1;
      break;
    }

    case 'climb-lesson': {
      minHumanSec = Math.max(6, itemCount * 4);
      maxHumanSec = Math.max(90, itemCount * 60);
      baseRaw = params.isReplay ? 1 : 2;
      focusRaw = params.isReplay ? 0 : 1;
      paceRaw = params.isReplay ? 0 : 1;
      break;
    }

    case 'flashcard': {
      minHumanSec = 2.5;
      maxHumanSec = 45;
      if (perf < 0.6) {
        return {
          coinsAwarded: 0,
          baseCoins: 0,
          focusBonus: 0,
          humanisticPaceBonus: 0,
          stayedOnTab,
          inHumanisticTime: false,
          elapsedSec: Math.round(elapsedSec),
          reasonLabel: 'Recall the card (Hard, Good, or Easy) to earn Trail Coins.',
        };
      }
      baseRaw = 1;
      focusRaw = 0;
      paceRaw = perf >= 0.8 ? 1 : 0;
      break;
    }
  }

  const inHumanisticTime = elapsedSec >= minHumanSec && elapsedSec <= maxHumanSec;
  const baseCoins = stayedOnTab
    ? baseRaw
    : params.activity === 'flashcard'
    ? 0
    : Math.max(1, Math.floor(baseRaw * 0.5));
  const focusBonus = stayedOnTab ? focusRaw : 0;
  const humanisticPaceBonus = 0; // Temporarily disabled per user request
  const coinsAwarded = Math.max(0, baseCoins + focusBonus + humanisticPaceBonus);

  let reasonLabel: string;
  if (!stayedOnTab) {
    reasonLabel = 'Tab switch detected — stay on this tab for full Trail Coins.';
  } else {
    reasonLabel = 'Stayed on tab successfully!';
  }

  return {
    coinsAwarded,
    baseCoins,
    focusBonus,
    humanisticPaceBonus,
    stayedOnTab,
    inHumanisticTime,
    elapsedSec: Math.round(elapsedSec),
    reasonLabel,
  };
}

/**
 * Tracks browser tab visibility changes (`document.visibilityState === 'hidden'`) and active elapsed time,
 * supporting pause/resume (e.g., during Scenic/Relax breaks) without false iframe blur penalties.
 */
export function useTabFocusTracker() {
  const stateRef = useRef<{
    active: boolean;
    startedAtMs: number;
    tabSwitchCount: number;
    pausedAtMs: number | null;
    pausedAccumMs: number;
  }>({
    active: false,
    startedAtMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    tabSwitchCount: 0,
    pausedAtMs: null,
    pausedAccumMs: 0,
  });

  const [tabSwitchCount, setTabSwitchCount] = useState(0);

  useEffect(() => {
    const onVisibilityChange = () => {
      const s = stateRef.current;
      if (!s.active) return;
      if (document.visibilityState === 'hidden') {
        s.tabSwitchCount += 1;
        setTabSwitchCount(s.tabSwitchCount);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const startTracking = useCallback((pausedInitially = false) => {
    const now = performance.now();
    stateRef.current = {
      active: true,
      startedAtMs: now,
      tabSwitchCount: 0,
      pausedAtMs: pausedInitially ? now : null,
      pausedAccumMs: 0,
    };
    setTabSwitchCount(0);
  }, []);

  const stopTracking = useCallback(() => {
    stateRef.current.active = false;
  }, []);

  const setPaused = useCallback((paused: boolean) => {
    const s = stateRef.current;
    if (!s.active) return;
    if (paused && s.pausedAtMs === null) {
      s.pausedAtMs = performance.now();
    } else if (!paused && s.pausedAtMs !== null) {
      s.pausedAccumMs += Math.max(0, performance.now() - s.pausedAtMs);
      s.pausedAtMs = null;
    }
  }, []);

  const getSnapshot = useCallback((): FocusTrackerSnapshot => {
    const s = stateRef.current;
    const now = performance.now();
    const currentPauseMs = s.pausedAtMs !== null ? Math.max(0, now - s.pausedAtMs) : 0;
    const activeMs = Math.max(0, now - s.startedAtMs - s.pausedAccumMs - currentPauseMs);
    return {
      elapsedSec: activeMs / 1000,
      tabSwitchCount: s.tabSwitchCount,
      stayedOnTab: s.tabSwitchCount === 0,
    };
  }, []);

  return {
    tabSwitchCount,
    stayedOnTab: tabSwitchCount === 0,
    startTracking,
    stopTracking,
    setPaused,
    getSnapshot,
  };
}
