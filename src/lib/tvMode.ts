import { useEffect, useState } from 'react';

const STORAGE_KEY = 'summitpath_tv_mode_enabled';
const EVENT_NAME = 'summitpath-tv-mode-change';

function applyTvModeDocumentAttribute(enabled: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.tvMode = enabled ? 'true' : 'false';
  document.documentElement.classList.toggle('tv-mode-active', enabled);
}

/**
 * Returns whether TV & Remote Navigation Mode is currently enabled on this device.
 */
export function getStoredTvMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Saves TV Mode preference locally on this device and updates document attributes.
 */
export function setStoredTvMode(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'true' : 'false');
    applyTvModeDocumentAttribute(enabled);
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { enabled } }));
  } catch {
    applyTvModeDocumentAttribute(enabled);
  }
}

export function subscribeTvMode(callback: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<{ enabled: boolean }>;
    if (typeof custom.detail?.enabled === 'boolean') {
      applyTvModeDocumentAttribute(custom.detail.enabled);
      callback(custom.detail.enabled);
    }
  };
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}

/**
 * React hook returning whether TV Mode is active on this device.
 */
export function useTvMode(): boolean {
  const [tvMode, setTvMode] = useState<boolean>(() => {
    const initial = getStoredTvMode();
    applyTvModeDocumentAttribute(initial);
    return initial;
  });

  useEffect(() => {
    applyTvModeDocumentAttribute(tvMode);
    return subscribeTvMode(setTvMode);
  }, [tvMode]);

  return tvMode;
}
