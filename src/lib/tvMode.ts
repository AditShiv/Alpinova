import { useEffect, useState } from 'react';

const STORAGE_KEY = 'summitpath_tv_mode_enabled';
const EVENT_NAME = 'summitpath-tv-mode-change';

export type TvTextScale = 'compact' | 'normal' | 'large' | 'xlarge';

const TV_TEXT_SCALE_STORAGE_KEY = 'summitpath_tv_text_scale';
const TV_TEXT_SCALE_EVENT_NAME = 'summitpath-tv-text-scale-change';
const DEFAULT_TV_TEXT_SCALE: TvTextScale = 'large';

export const TV_TEXT_SCALE_OPTIONS: ReadonlyArray<{
  value: TvTextScale;
  label: string;
  description: string;
}> = [
  { value: 'compact', label: 'Compact', description: 'Tighter spacing for closer displays' },
  { value: 'normal', label: 'Normal', description: 'Balanced standard TV sizing' },
  { value: 'large', label: 'Large', description: 'Comfortable default for couch viewing' },
  { value: 'xlarge', label: 'Extra Large', description: 'Biggest text for far viewing distance' },
];

function isValidTvTextScale(raw: string | null): raw is TvTextScale {
  return raw === 'compact' || raw === 'normal' || raw === 'large' || raw === 'xlarge';
}

function applyTvTextScaleAttribute(scale: TvTextScale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.tvTextScale = scale;
}

function applyTvModeDocumentAttribute(enabled: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.tvMode = enabled ? 'true' : 'false';
  document.documentElement.classList.toggle('tv-mode-active', enabled);
  if (enabled) {
    applyTvTextScaleAttribute(getStoredTvTextScale());
  } else {
    delete document.documentElement.dataset.tvTextScale;
  }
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
 * Returns the saved TV-only text size preference.
 */
export function getStoredTvTextScale(): TvTextScale {
  if (typeof window === 'undefined') return DEFAULT_TV_TEXT_SCALE;
  try {
    const raw = window.localStorage.getItem(TV_TEXT_SCALE_STORAGE_KEY);
    return isValidTvTextScale(raw) ? raw : DEFAULT_TV_TEXT_SCALE;
  } catch {
    return DEFAULT_TV_TEXT_SCALE;
  }
}

/**
 * Saves the TV-only text size preference locally and updates the document attribute when TV mode is active.
 */
export function setStoredTvTextScale(scale: TvTextScale): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TV_TEXT_SCALE_STORAGE_KEY, scale);
  } catch {
    // ignore storage quota errors
  }
  if (getStoredTvMode()) {
    applyTvTextScaleAttribute(scale);
  }
  window.dispatchEvent(new CustomEvent(TV_TEXT_SCALE_EVENT_NAME, { detail: { scale } }));
}

export function subscribeTvTextScale(callback: (scale: TvTextScale) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<{ scale?: TvTextScale }>;
    if (custom.detail?.scale && isValidTvTextScale(custom.detail.scale)) {
      if (getStoredTvMode()) {
        applyTvTextScaleAttribute(custom.detail.scale);
      }
      callback(custom.detail.scale);
    }
  };
  window.addEventListener(TV_TEXT_SCALE_EVENT_NAME, handler);
  return () => window.removeEventListener(TV_TEXT_SCALE_EVENT_NAME, handler);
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

/**
 * React hook returning the TV-only text size preference.
 */
export function useTvTextScale(): TvTextScale {
  const [scale, setScale] = useState<TvTextScale>(() => {
    const initial = getStoredTvTextScale();
    if (getStoredTvMode()) {
      applyTvTextScaleAttribute(initial);
    }
    return initial;
  });

  useEffect(() => {
    if (getStoredTvMode()) {
      applyTvTextScaleAttribute(scale);
    }
    return subscribeTvTextScale(setScale);
  }, [scale]);

  return scale;
}
