import { useEffect, useRef } from 'react';

export const LIBRARY_MUSIC_SRC = '/assets/aistudio/snowfall_on_the_page_121105a3.mp3';

const TARGET_VOLUME = 0.05; // 5% volume
const FADE_IN_FROM_LOADING_MS = 1400;
const FADE_IN_TAB_MS = 900;
const FADE_OUT_TAB_MS = 900;
const FADE_OUT_BACKGROUND_MS = 650;

interface LibraryAmbientMusicProps {
  /** True when the Library screen should actively play (visible, unmuted, and active window/tab). */
  shouldPlay: boolean;
  /** True when transitioning straight from the loading screen into the Library. */
  fromLoading?: boolean;
  /** True when fading out because the user switched browser tabs, minimized, or left the app. */
  isBackgrounded?: boolean;
}

/**
 * Looping background soundtrack for the Library tab (5% max volume).
 * Preloaded on mount so it starts immediately when the loading screen closes,
 * fading in/out smoothly on tab transitions and when switching browser tabs or mobile apps.
 */
export function LibraryAmbientMusic({
  shouldPlay,
  fromLoading = false,
  isBackgrounded = false,
}: LibraryAmbientMusicProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const unmountedRef = useRef<boolean>(false);
  const shouldPlayRef = useRef<boolean>(shouldPlay);
  const fromLoadingRef = useRef<boolean>(fromLoading);
  const isBackgroundedRef = useRef<boolean>(isBackgrounded);
  const gestureCleanupRef = useRef<(() => void) | null>(null);
  const hasPlayedOnceRef = useRef<boolean>(false);

  shouldPlayRef.current = shouldPlay;
  fromLoadingRef.current = fromLoading;
  isBackgroundedRef.current = isBackgrounded;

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

    const step = () => {
      if (unmountedRef.current) {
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

    fadeTimerRef.current = window.setInterval(step, 25);
  };

  const attachGestureListeners = (audio: HTMLAudioElement) => {
    if (gestureCleanupRef.current || !shouldPlayRef.current || unmountedRef.current) return;

    const handleGesture = () => {
      cleanupGestureListeners();
      if (!shouldPlayRef.current || unmountedRef.current) return;
      startPlayback(audio, FADE_IN_TAB_MS);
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

  const startPlayback = (audio: HTMLAudioElement, fadeInMs: number) => {
    if (!shouldPlayRef.current || unmountedRef.current) return;

    if (!audio.paused) {
      fadeTo(audio, TARGET_VOLUME, fadeInMs);
      return;
    }

    audio.volume = 0;
    try {
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            if (unmountedRef.current) return;
            if (!shouldPlayRef.current) {
              audio.pause();
              audio.volume = 0;
              return;
            }
            cleanupGestureListeners();
            hasPlayedOnceRef.current = true;
            fadeTo(audio, TARGET_VOLUME, fadeInMs);
          })
          .catch(() => {
            if (unmountedRef.current || !shouldPlayRef.current) return;
            attachGestureListeners(audio);
          });
      } else {
        cleanupGestureListeners();
        hasPlayedOnceRef.current = true;
        fadeTo(audio, TARGET_VOLUME, fadeInMs);
      }
    } catch {
      if (shouldPlayRef.current && !unmountedRef.current) {
        attachGestureListeners(audio);
      }
    }
  };

  // Preload audio element once on mount so entering Library has zero buffering delay
  useEffect(() => {
    unmountedRef.current = false;

    const audio = new Audio(LIBRARY_MUSIC_SRC);
    audio.preload = 'auto';
    audio.loop = true;
    audio.volume = 0;
    audioRef.current = audio;

    return () => {
      unmountedRef.current = true;
      cancelFade();
      cleanupGestureListeners();
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    };
  }, []);

  // React to Library visibility, mute setting, or background visibility transitions with smooth fades
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || unmountedRef.current) return;

    if (shouldPlay) {
      const fadeInMs =
        !hasPlayedOnceRef.current && fromLoadingRef.current
          ? FADE_IN_FROM_LOADING_MS
          : FADE_IN_TAB_MS;
      startPlayback(audio, fadeInMs);
    } else {
      cleanupGestureListeners();
      if (audio.paused) {
        cancelFade();
        audio.volume = 0;
        return;
      }
      const fadeOutMs = isBackgroundedRef.current ? FADE_OUT_BACKGROUND_MS : FADE_OUT_TAB_MS;
      fadeTo(audio, 0, fadeOutMs, () => {
        if (!shouldPlayRef.current && audioRef.current === audio) {
          audio.pause();
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldPlay]);

  return null;
}
