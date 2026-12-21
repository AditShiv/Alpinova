import { useEffect, useState } from 'react';

export interface AmbientMusicPreferences {
  /** Fade out & pause music when switching browser tabs, minimizing, or switching mobile apps. */
  pauseWhenBackgrounded: boolean;
  /** Mute Loading Screen background music. */
  muteLoadingScreen: boolean;
  /** Mute Library looping background music. */
  muteLibrary: boolean;
  /** Mute Shop looping background music. */
  muteShop: boolean;
}

const STORAGE_KEY = 'alpinova_ambient_music_prefs_v1';
const EVENT_NAME = 'alpinova-ambient-music-prefs-changed';

export const DEFAULT_AMBIENT_MUSIC_PREFERENCES: AmbientMusicPreferences = {
  pauseWhenBackgrounded: true,
  muteLoadingScreen: false,
  muteLibrary: false,
  muteShop: false,
};

export function getAmbientMusicPreferences(): AmbientMusicPreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_AMBIENT_MUSIC_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AMBIENT_MUSIC_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<AmbientMusicPreferences>;
    return {
      pauseWhenBackgrounded:
        typeof parsed.pauseWhenBackgrounded === 'boolean'
          ? parsed.pauseWhenBackgrounded
          : DEFAULT_AMBIENT_MUSIC_PREFERENCES.pauseWhenBackgrounded,
      muteLoadingScreen:
        typeof parsed.muteLoadingScreen === 'boolean'
          ? parsed.muteLoadingScreen
          : DEFAULT_AMBIENT_MUSIC_PREFERENCES.muteLoadingScreen,
      muteLibrary:
        typeof parsed.muteLibrary === 'boolean'
          ? parsed.muteLibrary
          : DEFAULT_AMBIENT_MUSIC_PREFERENCES.muteLibrary,
      muteShop:
        typeof parsed.muteShop === 'boolean'
          ? parsed.muteShop
          : DEFAULT_AMBIENT_MUSIC_PREFERENCES.muteShop,
    };
  } catch {
    return { ...DEFAULT_AMBIENT_MUSIC_PREFERENCES };
  }
}

export function setAmbientMusicPreferences(
  patch: Partial<AmbientMusicPreferences>
): AmbientMusicPreferences {
  const next: AmbientMusicPreferences = {
    ...getAmbientMusicPreferences(),
    ...patch,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    try {
      window.dispatchEvent(
        new CustomEvent<AmbientMusicPreferences>(EVENT_NAME, { detail: next })
      );
    } catch {
      // ignore dispatch errors
    }
  }
  return next;
}

export function useAmbientMusicPreferences(): AmbientMusicPreferences {
  const [prefs, setPrefs] = useState<AmbientMusicPreferences>(() =>
    getAmbientMusicPreferences()
  );

  useEffect(() => {
    const handleCustom = (ev: Event) => {
      const custom = ev as CustomEvent<AmbientMusicPreferences>;
      if (custom.detail) {
        setPrefs(custom.detail);
      } else {
        setPrefs(getAmbientMusicPreferences());
      }
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY) {
        setPrefs(getAmbientMusicPreferences());
      }
    };
    window.addEventListener(EVENT_NAME, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return prefs;
}

function readIsPageActive(): boolean {
  if (typeof document === 'undefined') return true;
  if (document.visibilityState !== 'visible') return false;
  // When running standalone (not inside an IDE/preview iframe), also pause when another OS window takes focus
  try {
    if (typeof window !== 'undefined' && window.self === window.top) {
      return document.hasFocus();
    }
  } catch {
    // Cross-origin frame access check throws in restricted sandboxes; rely on visibilityState
  }
  return true;
}

/**
 * Returns true while this app tab/window is actively visible to the user, and false when
 * the user switches tabs, minimizes the window, opens another OS window (standalone), or
 * switches to another mobile app.
 */
export function useIsPageActive(): boolean {
  const [isActive, setIsActive] = useState<boolean>(() => readIsPageActive());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const sync = () => {
      setIsActive(readIsPageActive());
    };

    const handlePageHide = () => {
      setIsActive(false);
    };

    const handlePageShow = () => {
      setIsActive(readIsPageActive());
    };

    let isTopWindow = false;
    try {
      isTopWindow = window.self === window.top;
    } catch {
      isTopWindow = false;
    }

    document.addEventListener('visibilitychange', sync);
    document.addEventListener('freeze', handlePageHide);
    document.addEventListener('resume', handlePageShow);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);

    if (isTopWindow) {
      window.addEventListener('blur', handlePageHide);
      window.addEventListener('focus', sync);
    }

    return () => {
      document.removeEventListener('visibilitychange', sync);
      document.removeEventListener('freeze', handlePageHide);
      document.removeEventListener('resume', handlePageShow);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      if (isTopWindow) {
        window.removeEventListener('blur', handlePageHide);
        window.removeEventListener('focus', sync);
      }
    };
  }, []);

  return isActive;
}
