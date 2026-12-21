export type AppUiTheme = 'formal' | 'new';

const STORAGE_KEY = 'summitpath_ui_theme_mode';
const EVENT_NAME = 'summitpath-ui-theme-change';

/**
 * Returns current UI theme ('new' by default, or 'formal' if chosen).
 */
export function getStoredUiTheme(): AppUiTheme {
  if (typeof window === 'undefined') return 'new';
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    return val === 'formal' ? 'formal' : 'new';
  } catch {
    return 'new';
  }
}

/**
 * Saves and emits UI theme preference.
 */
export function setStoredUiTheme(theme: AppUiTheme): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { theme } }));
  } catch {
    // ignore storage error
  }
}

/**
 * Subscribes to runtime UI theme switches across components.
 */
export function subscribeUiTheme(callback: (theme: AppUiTheme) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<{ theme: AppUiTheme }>;
    if (custom.detail?.theme) {
      callback(custom.detail.theme);
    }
  };
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}

import { useEffect, useState } from 'react';

/**
 * React hook to listen to current UI theme.
 */
export function useUiTheme(): AppUiTheme {
  const [theme, setTheme] = useState<AppUiTheme>(() => getStoredUiTheme());
  useEffect(() => {
    return subscribeUiTheme(setTheme);
  }, []);
  return theme;
}

