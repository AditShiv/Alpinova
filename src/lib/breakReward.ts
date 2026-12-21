export interface BreakRewardState {
  lastMilestoneClaimedXp: number;
  hasPendingBreakPopup: boolean;
  hasUnredeemedBreak: boolean;
  totalBreaksUnlocked: number;
  totalBreaksTaken: number;
}

const STORAGE_PREFIX = 'summitpath_break_reward_';

function getStorageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid || 'anonymous'}`;
}

export function getBreakRewardState(uid: string): BreakRewardState {
  if (typeof window === 'undefined') {
    return {
      lastMilestoneClaimedXp: 0,
      hasPendingBreakPopup: false,
      hasUnredeemedBreak: false,
      totalBreaksUnlocked: 0,
      totalBreaksTaken: 0,
    };
  }

  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        lastMilestoneClaimedXp: Number(parsed.lastMilestoneClaimedXp) || 0,
        hasPendingBreakPopup: Boolean(parsed.hasPendingBreakPopup),
        hasUnredeemedBreak: Boolean(parsed.hasUnredeemedBreak),
        totalBreaksUnlocked: Number(parsed.totalBreaksUnlocked) || 0,
        totalBreaksTaken: Number(parsed.totalBreaksTaken) || 0,
      };
    }
  } catch {
    // ignore parse errors
  }

  return {
    lastMilestoneClaimedXp: 0,
    hasPendingBreakPopup: false,
    hasUnredeemedBreak: false,
    totalBreaksUnlocked: 0,
    totalBreaksTaken: 0,
  };
}

function saveBreakRewardState(uid: string, state: BreakRewardState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(state));
    window.dispatchEvent(
      new CustomEvent('summitpath-break-reward-change', {
        detail: { uid, state },
      })
    );
  } catch {
    // ignore storage quota issues
  }
}

/**
 * Checks if a user's XP progression has earned a new +500 XP break milestone.
 * Triggers every time totalXp crosses a 500 XP boundary (500, 1000, 1500, etc.)
 * or has gained 500 XP since the last milestone.
 */
export function checkXpForBreakReward(uid: string, currentTotalXp: number): boolean {
  if (!uid || currentTotalXp < 500) return false;

  const state = getBreakRewardState(uid);
  const milestoneUnit = 500;
  const currentMilestoneTier = Math.floor(currentTotalXp / milestoneUnit);
  const lastMilestoneTier = Math.floor(state.lastMilestoneClaimedXp / milestoneUnit);

  if (currentMilestoneTier > lastMilestoneTier || (currentTotalXp - state.lastMilestoneClaimedXp) >= milestoneUnit) {
    const nextState: BreakRewardState = {
      ...state,
      hasPendingBreakPopup: true,
      hasUnredeemedBreak: true,
      totalBreaksUnlocked: state.totalBreaksUnlocked + 1,
    };
    saveBreakRewardState(uid, nextState);
    return true;
  }

  return false;
}

/**
 * Manually trigger a +500 XP Break Reward for testing & demo purposes
 */
export function triggerSimulatedBreakReward(uid: string): void {
  const state = getBreakRewardState(uid);
  const nextState: BreakRewardState = {
    ...state,
    hasPendingBreakPopup: true,
    hasUnredeemedBreak: true,
    totalBreaksUnlocked: state.totalBreaksUnlocked + 1,
  };
  saveBreakRewardState(uid, nextState);
}

/**
 * Called when the user clicks "Not Now" on the popup.
 * Hides the modal popup, but keeps hasUnredeemedBreak: true so it can be redeemed later on Home.
 */
export function dismissBreakPopup(uid: string): void {
  const state = getBreakRewardState(uid);
  const nextState: BreakRewardState = {
    ...state,
    hasPendingBreakPopup: false,
    hasUnredeemedBreak: true,
  };
  saveBreakRewardState(uid, nextState);
}

/**
 * Called when the user clicks "OK" on the popup or "Redeem" on Home.
 * Opens Lyra Realtime and marks the break reward as redeemed.
 */
export function redeemBreakReward(uid: string, currentTotalXp = 0): void {
  const state = getBreakRewardState(uid);
  const nextState: BreakRewardState = {
    ...state,
    hasPendingBreakPopup: false,
    hasUnredeemedBreak: false,
    lastMilestoneClaimedXp: Math.max(state.lastMilestoneClaimedXp, currentTotalXp),
    totalBreaksTaken: state.totalBreaksTaken + 1,
  };
  saveBreakRewardState(uid, nextState);
}

/**
 * Subscribes React components to changes in the break reward state
 */
export function subscribeBreakReward(
  uid: string,
  callback: (state: BreakRewardState) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  callback(getBreakRewardState(uid));

  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ uid: string; state: BreakRewardState }>;
    if (!custom.detail || custom.detail.uid === uid) {
      callback(getBreakRewardState(uid));
    }
  };

  window.addEventListener('summitpath-break-reward-change', handler);
  return () => {
    window.removeEventListener('summitpath-break-reward-change', handler);
  };
}
