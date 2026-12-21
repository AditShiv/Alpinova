import { useEffect, useRef, useState } from 'react';
import { useChristmasSeasonActive } from './christmas2026';

export interface UseChristmasActiveStudyTimerOptions {
  /** Whether the user is currently in an active learning screen/phase. */
  isStudying: boolean;
  /** Latest known total seconds already saved on profile (used to detect 90m / 150m milestone crossings). */
  knownProfileSeconds?: number;
  /** Async callback that persists the accumulated delta seconds to Firestore/local store. */
  onFlushSeconds?: (deltaSeconds: number) => Promise<void> | void;
  /** Keeps timer active even without pointer/key input (e.g., TTS narration or AI grading animation). */
  keepActiveWhileBusy?: boolean;
  /** Idle cutoff in ms before pausing for AFK (default 45,000 ms). */
  idleTimeoutMs?: number;
  /** Flush cadence in seconds (default 60s). */
  flushIntervalSec?: number;
}

export interface UseChristmasActiveStudyTimerResult {
  /** Active study seconds accumulated during the current session/mount. */
  sessionActiveSeconds: number;
  /** True when the timer is paused due to AFK / hidden tab. */
  isAfkPaused: boolean;
  /** Formats sessionActiveSeconds as MM:SS for subtle optional UI display. */
  formattedSessionTime: string;
}

const DEFAULT_IDLE_TIMEOUT_MS = 45_000;
const DEFAULT_FLUSH_INTERVAL_SEC = 60;
const MILESTONE_90_MIN_SEC = 90 * 60; // 5400s
const MILESTONE_150_MIN_SEC = 150 * 60; // 9000s

/**
 * Shared AFK-protected study timer for Christmas Limited-Time Learning Quests
 * (Camps, Flashcards, Quizzes, and Mountain Climb).
 * Pauses automatically when the tab is hidden or no user interaction occurs for 45 seconds.
 */
export function useChristmasActiveStudyTimer({
  isStudying,
  knownProfileSeconds = 0,
  onFlushSeconds,
  keepActiveWhileBusy = false,
  idleTimeoutMs = DEFAULT_IDLE_TIMEOUT_MS,
  flushIntervalSec = DEFAULT_FLUSH_INTERVAL_SEC,
}: UseChristmasActiveStudyTimerOptions): UseChristmasActiveStudyTimerResult {
  const christmasSeasonActive = useChristmasSeasonActive();
  const [sessionActiveSeconds, setSessionActiveSeconds] = useState(0);
  const [isAfkPaused, setIsAfkPaused] = useState(false);

  const lastInteractionAtMsRef = useRef<number>(Date.now());
  const pendingActiveSecRef = useRef<number>(0);
  const onFlushSecondsRef = useRef(onFlushSeconds);
  const busyRef = useRef<boolean>(keepActiveWhileBusy);
  const knownProfileSecondsRef = useRef<number>(
    Math.max(0, Math.round(Number(knownProfileSeconds) || 0))
  );

  useEffect(() => {
    onFlushSecondsRef.current = onFlushSeconds;
  }, [onFlushSeconds]);

  useEffect(() => {
    knownProfileSecondsRef.current = Math.max(
      0,
      Math.round(Number(knownProfileSeconds) || 0)
    );
  }, [knownProfileSeconds]);

  useEffect(() => {
    busyRef.current = keepActiveWhileBusy;
    if (keepActiveWhileBusy) {
      lastInteractionAtMsRef.current = Date.now();
    }
  }, [keepActiveWhileBusy]);

  function flushPendingSeconds() {
    const delta = Math.max(0, Math.round(pendingActiveSecRef.current));
    if (delta <= 0) return;
    pendingActiveSecRef.current = 0;
    const handler = onFlushSecondsRef.current;
    if (handler) {
      void Promise.resolve(handler(delta)).catch(() => {});
    }
  }

  useEffect(() => {
    const active = christmasSeasonActive && isStudying && Boolean(onFlushSecondsRef.current);

    if (!active) {
      flushPendingSeconds();
      setIsAfkPaused(false);
      setSessionActiveSeconds(0);
      return;
    }

    lastInteractionAtMsRef.current = Date.now();

    const markActive = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      lastInteractionAtMsRef.current = Date.now();
      setIsAfkPaused(false);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        lastInteractionAtMsRef.current = Date.now();
        setIsAfkPaused(false);
      } else {
        setIsAfkPaused(true);
        flushPendingSeconds();
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'wheel',
      'scroll',
    ];
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibility);

    const tickTimer = window.setInterval(() => {
      const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
      const idleMs = Date.now() - lastInteractionAtMsRef.current;
      const activelyStudying = visible && (idleMs <= idleTimeoutMs || busyRef.current);

      setIsAfkPaused((prev) => (prev === !activelyStudying ? prev : !activelyStudying));
      if (!activelyStudying) return;

      const prevTotal = knownProfileSecondsRef.current + pendingActiveSecRef.current;
      pendingActiveSecRef.current += 1;
      const nextTotal = prevTotal + 1;
      setSessionActiveSeconds((s) => s + 1);

      const crossedMilestone =
        (prevTotal < MILESTONE_90_MIN_SEC && nextTotal >= MILESTONE_90_MIN_SEC) ||
        (prevTotal < MILESTONE_150_MIN_SEC && nextTotal >= MILESTONE_150_MIN_SEC);

      if (pendingActiveSecRef.current >= flushIntervalSec || crossedMilestone) {
        flushPendingSeconds();
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(tickTimer);
      flushPendingSeconds();
    };
  }, [christmasSeasonActive, isStudying, idleTimeoutMs, flushIntervalSec, Boolean(onFlushSeconds)]);

  const mins = Math.floor(sessionActiveSeconds / 60);
  const secs = sessionActiveSeconds % 60;
  const formattedSessionTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return {
    sessionActiveSeconds,
    isAfkPaused,
    formattedSessionTime,
  };
}
