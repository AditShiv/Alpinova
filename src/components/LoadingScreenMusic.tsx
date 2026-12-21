import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { isChristmasSeasonActive } from '../lib/christmas2026';

export const CHRISTMAS_LOADING_MUSIC_SRC =
  '/assets/aistudio/december_s_triumphant_dawn_f4db2000.mp3';

const TARGET_VOLUME = 0.6;
const FADE_IN_DURATION_MS = 550;
const FADE_OUT_LOADING_DONE_MS = 2200;
const FADE_OUT_BACKGROUND_MS = 650;

export interface LoadingScreenMusicHandle {
  /** Attempts playback synchronously inside a user gesture handler (e.g., sound toggle click). */
  playFromUserGesture: () => void;
  /** Immediately mutes or unmutes without breaking an active fade-out. */
  setMuted: (muted: boolean) => void;
}

interface LoadingScreenMusicProps {
  /** True while the loading screen is active; flips to false when the home screen is revealed. */
  isLoading: boolean;
  /** True if the user muted loading music (in Settings or via the loading screen button). */
  muted: boolean;
  /** True when the browser tab/window/mobile app is hidden and background pause is enabled. */
  pausedForBackground?: boolean;
  /** Notifies parent whether audio is actively playing or blocked waiting for a gesture. */
  onPlaybackStateChange?: (state: { playing: boolean; needsGesture: boolean }) => void;
}

/**
 * Persistent audio controller mounted outside the loading screen's AnimatePresence wrapper
 * so the slow fade-out continues smoothly after the home screen appears and the splash unmounts.
 * Uses wall-clock interval timers so fades also complete reliably when the tab or app is backgrounded.
 */
export const LoadingScreenMusic = React.forwardRef<
  LoadingScreenMusicHandle,
  LoadingScreenMusicProps
>(function LoadingScreenMusic(
  { isLoading, muted, pausedForBackground = false, onPlaybackStateChange },
  ref
) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const fadeStartedRef = useRef<boolean>(false);
  const finishedRef = useRef<boolean>(false);
  const mutedRef = useRef<boolean>(muted);
  const isLoadingRef = useRef<boolean>(isLoading);
  const pausedForBackgroundRef = useRef<boolean>(pausedForBackground);
  const gestureCleanupRef = useRef<(() => void) | null>(null);
  const onPlaybackStateChangeRef = useRef(onPlaybackStateChange);

  mutedRef.current = muted;
  isLoadingRef.current = isLoading;
  pausedForBackgroundRef.current = pausedForBackground;
  onPlaybackStateChangeRef.current = onPlaybackStateChange;

  const canPlayNow = () =>
    isLoadingRef.current &&
    !fadeStartedRef.current &&
    !finishedRef.current &&
    !mutedRef.current &&
    !pausedForBackgroundRef.current;

  const cancelFade = () => {
    if (fadeTimerRef.current !== null) {
      window.clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  };

  const cleanupGestureListeners = () => {
    if (gestureCleanupRef.current) {
      gestureCleanupRef.current();
      gestureCleanupRef.current = null;
    }
  };

  const fadeTo = (
    audio: HTMLAudioElement,
    targetVol: number,
    durationMs: number,
    onDone?: () => void
  ) => {
    cancelFade();
    const startVol = audio.volume;
    if (Math.abs(targetVol - startVol) < 0.002) {
      audio.volume = Math.max(0, Math.min(1, targetVol));
      onDone?.();
      return;
    }

    const startTime = performance.now();
    const fadingOut = targetVol < startVol;

    const tick = () => {
      if (finishedRef.current) {
        cancelFade();
        return;
      }
      const elapsed = performance.now() - startTime;
      const t = Math.min(1, elapsed / Math.max(120, durationMs));
      const eased = fadingOut
        ? 1 - Math.cos((t * Math.PI) / 2)
        : Math.sin((t * Math.PI) / 2);
      const nextVol = startVol + (targetVol - startVol) * eased;
      audio.volume = Math.max(0, Math.min(1, nextVol));

      if (t >= 1) {
        cancelFade();
        audio.volume = Math.max(0, Math.min(1, targetVol));
        onDone?.();
      }
    };

    fadeTimerRef.current = window.setInterval(tick, 25);
  };

  const attachGestureListeners = (audio: HTMLAudioElement) => {
    if (gestureCleanupRef.current || !canPlayNow()) return;

    const handleGesture = () => {
      cleanupGestureListeners();
      if (!canPlayNow()) return;
      attemptPlay(audio, true);
    };

    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('touchstart', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });

    gestureCleanupRef.current = () => {
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('touchstart', handleGesture);
      window.removeEventListener('keydown', handleGesture);
    };
  };

  const attemptPlay = (audio: HTMLAudioElement, fromGesture = false) => {
    if (fadeStartedRef.current || finishedRef.current || !isLoadingRef.current) return;
    if ((mutedRef.current || pausedForBackgroundRef.current) && !fromGesture) return;

    if (!audio.paused && audio.volume > 0.02) {
      fadeTo(audio, TARGET_VOLUME, FADE_IN_DURATION_MS);
      return;
    }

    try {
      audio.volume = 0;
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            if (fadeStartedRef.current || finishedRef.current) {
              audio.pause();
              audio.currentTime = 0;
              return;
            }
            if (mutedRef.current || pausedForBackgroundRef.current) {
              audio.pause();
              audio.volume = 0;
              return;
            }
            cleanupGestureListeners();
            onPlaybackStateChangeRef.current?.({
              playing: true,
              needsGesture: false,
            });
            fadeTo(audio, TARGET_VOLUME, FADE_IN_DURATION_MS);
          })
          .catch(() => {
            if (!canPlayNow()) return;
            onPlaybackStateChangeRef.current?.({ playing: false, needsGesture: true });
            attachGestureListeners(audio);
          });
      }
    } catch {
      if (canPlayNow()) {
        onPlaybackStateChangeRef.current?.({ playing: false, needsGesture: true });
        attachGestureListeners(audio);
      }
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      playFromUserGesture: () => {
        const audio = audioRef.current;
        if (!audio || fadeStartedRef.current || finishedRef.current || !isLoadingRef.current) {
          return;
        }
        mutedRef.current = false;
        cleanupGestureListeners();
        if (pausedForBackgroundRef.current) return;
        if (audio.paused) {
          attemptPlay(audio, true);
        } else {
          onPlaybackStateChangeRef.current?.({ playing: true, needsGesture: false });
          fadeTo(audio, TARGET_VOLUME, FADE_IN_DURATION_MS);
        }
      },
      setMuted: (nextMuted: boolean) => {
        mutedRef.current = nextMuted;
        const audio = audioRef.current;
        if (!audio || finishedRef.current) return;
        if (nextMuted) {
          cancelFade();
          cleanupGestureListeners();
          audio.volume = 0;
          audio.pause();
          onPlaybackStateChangeRef.current?.({ playing: false, needsGesture: false });
        } else if (canPlayNow()) {
          if (audio.paused) {
            attemptPlay(audio, true);
          } else {
            onPlaybackStateChangeRef.current?.({ playing: true, needsGesture: false });
            fadeTo(audio, TARGET_VOLUME, FADE_IN_DURATION_MS);
          }
        }
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Initialize and start seasonal loading music once on mount while loading screen is visible
  useEffect(() => {
    if (!isLoading || !isChristmasSeasonActive()) {
      return;
    }

    finishedRef.current = false;
    fadeStartedRef.current = false;

    const audio = new Audio(CHRISTMAS_LOADING_MUSIC_SRC);
    audio.preload = 'auto';
    audio.loop = true;
    audio.volume = 0;
    audioRef.current = audio;

    if (!mutedRef.current && !pausedForBackgroundRef.current) {
      attemptPlay(audio, false);
    }

    return () => {
      finishedRef.current = true;
      cancelFade();
      cleanupGestureListeners();
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    };
    // Intentionally mount-only so flipping isLoading to false runs the fade-out effect instead of aborting audio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React to background tab/window switch while still on the loading screen
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || finishedRef.current || fadeStartedRef.current || !isLoading) return;

    if (pausedForBackground || muted) {
      cleanupGestureListeners();
      if (audio.paused) {
        cancelFade();
        audio.volume = 0;
        return;
      }
      fadeTo(audio, 0, FADE_OUT_BACKGROUND_MS, () => {
        if ((pausedForBackgroundRef.current || mutedRef.current) && audioRef.current === audio) {
          audio.pause();
          onPlaybackStateChangeRef.current?.({ playing: false, needsGesture: false });
        }
      });
    } else {
      attemptPlay(audio, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pausedForBackground, muted, isLoading]);

  // Trigger slow fade-out the moment the home screen appears (isLoading -> false)
  useEffect(() => {
    if (isLoading || fadeStartedRef.current) return;

    fadeStartedRef.current = true;
    cleanupGestureListeners();
    cancelFade();

    const audio = audioRef.current;
    if (!audio || audio.paused || audio.volume <= 0.001) {
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
      onPlaybackStateChangeRef.current?.({ playing: false, needsGesture: false });
      return;
    }

    fadeTo(audio, 0, FADE_OUT_LOADING_DONE_MS, () => {
      if (audioRef.current === audio) {
        audio.pause();
        audio.currentTime = 0;
      }
      onPlaybackStateChangeRef.current?.({ playing: false, needsGesture: false });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);

  return null;
});
