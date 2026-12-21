import { useEffect, useRef } from 'react';

export const SHOP_MUSIC_SRC = '/assets/aistudio/december_window_display_e289b2fe.mp3';

const BASE_VOLUME = 0.1; // 10% volume across the Shop
const CHRISTMAS_OFFERS_VOLUME = 0.2; // 20% volume near Christmas offers
const FADE_IN_TAB_MS = 900;
const FADE_OUT_TAB_MS = 900;
const FADE_OUT_BACKGROUND_MS = 650;
const PROXIMITY_FADE_MS = 600;

interface ShopAmbientMusicProps {
  /** True when the Shop soundtrack should actively play (visible, unmuted, and active window/tab). */
  shouldPlay: boolean;
  /** True when the user is scrolled near or viewing the Christmas offers section. */
  nearChristmasOffers: boolean;
  /** True when fading out because the user switched browser tabs, minimized, or left the app. */
  isBackgrounded?: boolean;
}

/**
 * Looping background soundtrack for the Shop tab.
 * Plays at 10% volume normally and smoothly swells to 20% when near the Christmas offers section.
 * Uses wall-clock interval timers so fades also complete reliably when the tab or app is backgrounded.
 */
export function ShopAmbientMusic({
  shouldPlay,
  nearChristmasOffers,
  isBackgrounded = false,
}: ShopAmbientMusicProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const unmountedRef = useRef<boolean>(false);
  const shouldPlayRef = useRef<boolean>(shouldPlay);
  const nearChristmasRef = useRef<boolean>(nearChristmasOffers);
  const isBackgroundedRef = useRef<boolean>(isBackgrounded);
  const gestureCleanupRef = useRef<(() => void) | null>(null);

  shouldPlayRef.current = shouldPlay;
  nearChristmasRef.current = nearChristmasOffers;
  isBackgroundedRef.current = isBackgrounded;

  const getTargetVolume = () => (nearChristmasRef.current ? CHRISTMAS_OFFERS_VOLUME : BASE_VOLUME);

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
    const targetVol = getTargetVolume();

    if (!audio.paused) {
      fadeTo(audio, targetVol, fadeInMs);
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
            fadeTo(audio, getTargetVolume(), fadeInMs);
          })
          .catch(() => {
            if (unmountedRef.current || !shouldPlayRef.current) return;
            attachGestureListeners(audio);
          });
      } else {
        cleanupGestureListeners();
        fadeTo(audio, targetVol, fadeInMs);
      }
    } catch {
      if (shouldPlayRef.current && !unmountedRef.current) {
        attachGestureListeners(audio);
      }
    }
  };

  // Preload Shop music once on mount so entering the Shop tab starts immediately
  useEffect(() => {
    unmountedRef.current = false;

    const audio = new Audio(SHOP_MUSIC_SRC);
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

  // Fade in / fade out when entering/leaving Shop, muting in Settings, or switching browser tabs/apps
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || unmountedRef.current) return;

    if (shouldPlay) {
      startPlayback(audio, FADE_IN_TAB_MS);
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

  // Smoothly modulate volume between 10% and 20% when scrolling near or past Christmas offers
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || unmountedRef.current || !shouldPlay || audio.paused) return;
    fadeTo(audio, nearChristmasOffers ? CHRISTMAS_OFFERS_VOLUME : BASE_VOLUME, PROXIMITY_FADE_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearChristmasOffers]);

  return null;
}
