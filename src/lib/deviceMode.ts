import { useEffect, useState } from 'react';
import { getStoredTvMode, setStoredTvMode, subscribeTvMode } from './tvMode';

export type DeviceDisplayPreference = 'auto' | 'pc' | 'mobile' | 'tv';
export type ResolvedDeviceUi = 'pc' | 'mobile' | 'tv';

const STORAGE_KEY = 'summitpath_device_ui_mode';
const EVENT_NAME = 'summitpath-device-ui-change';
const MOBILE_BREAKPOINT_PX = 768;

function detectDefaultUiFromViewport(): 'pc' | 'mobile' {
  if (typeof window === 'undefined') return 'pc';
  return window.innerWidth < MOBILE_BREAKPOINT_PX ? 'mobile' : 'pc';
}

export function resolveDeviceUi(pref: DeviceDisplayPreference): ResolvedDeviceUi {
  if (pref === 'tv' || pref === 'pc' || pref === 'mobile') {
    return pref;
  }
  return detectDefaultUiFromViewport();
}

function applyDocumentDeviceAttributes(resolved: ResolvedDeviceUi, pref: DeviceDisplayPreference): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.deviceUi = resolved;
  document.documentElement.dataset.devicePreference = pref;
}

export function getStoredDevicePreference(): DeviceDisplayPreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'auto' || raw === 'pc' || raw === 'mobile' || raw === 'tv') {
      return raw;
    }
    // Preserve any existing TV Mode toggle state if user enabled it before deviceMode existed
    if (getStoredTvMode()) {
      return 'tv';
    }
    return 'auto';
  } catch {
    return getStoredTvMode() ? 'tv' : 'auto';
  }
}

export function setStoredDevicePreference(pref: DeviceDisplayPreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    // ignore storage quota failures
  }

  const resolved = resolveDeviceUi(pref);
  applyDocumentDeviceAttributes(resolved, pref);

  // Keep TV Mode / remote navigation state strictly aligned with the 'tv' display mode
  const shouldEnableTv = pref === 'tv';
  if (getStoredTvMode() !== shouldEnableTv) {
    setStoredTvMode(shouldEnableTv);
  }

  window.dispatchEvent(
    new CustomEvent<{ preference: DeviceDisplayPreference; resolved: ResolvedDeviceUi }>(EVENT_NAME, {
      detail: { preference: pref, resolved },
    })
  );
}

/**
 * React hook returning both the user's stored display preference ('auto' | 'pc' | 'mobile' | 'tv')
 * and the active resolved layout ('pc' | 'mobile' | 'tv').
 */
export function useDeviceDisplayMode(): {
  preference: DeviceDisplayPreference;
  resolvedUi: ResolvedDeviceUi;
} {
  const [preference, setPreference] = useState<DeviceDisplayPreference>(() => {
    const initialPref = getStoredDevicePreference();
    const initialResolved = resolveDeviceUi(initialPref);
    applyDocumentDeviceAttributes(initialResolved, initialPref);
    return initialPref;
  });

  const [viewportIsMobile, setViewportIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < MOBILE_BREAKPOINT_PX;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleResize = () => {
      const nextMobile = window.innerWidth < MOBILE_BREAKPOINT_PX;
      setViewportIsMobile(nextMobile);
      const currentPref = getStoredDevicePreference();
      const nextResolved = currentPref === 'auto' ? (nextMobile ? 'mobile' : 'pc') : currentPref;
      applyDocumentDeviceAttributes(nextResolved, currentPref);
    };

    const handleDeviceEvent = (e: Event) => {
      const custom = e as CustomEvent<{ preference?: DeviceDisplayPreference }>;
      if (custom.detail?.preference) {
        setPreference(custom.detail.preference);
        applyDocumentDeviceAttributes(
          resolveDeviceUi(custom.detail.preference),
          custom.detail.preference
        );
      }
    };

    const unsubTv = subscribeTvMode((tvEnabled) => {
      const curr = getStoredDevicePreference();
      if (tvEnabled && curr !== 'tv') {
        setStoredDevicePreference('tv');
      } else if (!tvEnabled && curr === 'tv') {
        setStoredDevicePreference('auto');
      }
    });

    window.addEventListener('resize', handleResize);
    window.addEventListener(EVENT_NAME, handleDeviceEvent);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener(EVENT_NAME, handleDeviceEvent);
      unsubTv();
    };
  }, []);

  const resolvedUi: ResolvedDeviceUi =
    preference === 'auto' ? (viewportIsMobile ? 'mobile' : 'pc') : preference;

  useEffect(() => {
    applyDocumentDeviceAttributes(resolvedUi, preference);
  }, [resolvedUi, preference]);

  return { preference, resolvedUi };
}
