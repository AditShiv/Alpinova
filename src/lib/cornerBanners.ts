import { useEffect, useState } from 'react';

export type BannerColorKey = 'rose' | 'amber' | 'emerald' | 'sky' | 'indigo' | 'slate';

export interface CornerBannerPreset {
  id: string;
  text: string;
  color: BannerColorKey;
}

export const BANNER_COLOR_STYLES: Record<
  BannerColorKey,
  {
    label: string;
    ribbonBg: string;
    ribbonText: string;
    ribbonBorder: string;
    badgeBg: string;
    badgeText: string;
    swatch: string;
  }
> = {
  rose: {
    label: 'Sale Red',
    ribbonBg: 'bg-rose-600',
    ribbonText: 'text-white',
    ribbonBorder: 'border-rose-400/50',
    badgeBg: 'bg-rose-600',
    badgeText: 'text-white',
    swatch: 'bg-rose-600',
  },
  amber: {
    label: 'Gold Amber',
    ribbonBg: 'bg-amber-500',
    ribbonText: 'text-slate-950',
    ribbonBorder: 'border-amber-300/60',
    badgeBg: 'bg-amber-500',
    badgeText: 'text-slate-950',
    swatch: 'bg-amber-500',
  },
  emerald: {
    label: 'Emerald',
    ribbonBg: 'bg-emerald-600',
    ribbonText: 'text-white',
    ribbonBorder: 'border-emerald-400/50',
    badgeBg: 'bg-emerald-600',
    badgeText: 'text-white',
    swatch: 'bg-emerald-600',
  },
  sky: {
    label: 'Sky Blue',
    ribbonBg: 'bg-sky-600',
    ribbonText: 'text-white',
    ribbonBorder: 'border-sky-400/50',
    badgeBg: 'bg-sky-600',
    badgeText: 'text-white',
    swatch: 'bg-sky-600',
  },
  indigo: {
    label: 'Indigo',
    ribbonBg: 'bg-indigo-600',
    ribbonText: 'text-white',
    ribbonBorder: 'border-indigo-400/50',
    badgeBg: 'bg-indigo-600',
    badgeText: 'text-white',
    swatch: 'bg-indigo-600',
  },
  slate: {
    label: 'Dark Slate',
    ribbonBg: 'bg-slate-900',
    ribbonText: 'text-white',
    ribbonBorder: 'border-slate-600/60',
    badgeBg: 'bg-slate-900',
    badgeText: 'text-white',
    swatch: 'bg-slate-900',
  },
};

export const BANNER_COLOR_KEYS: BannerColorKey[] = [
  'rose',
  'amber',
  'emerald',
  'sky',
  'indigo',
  'slate',
];

export const DEFAULT_CORNER_BANNER_PRESETS: CornerBannerPreset[] = [
  { id: 'preset_new', text: 'NEW', color: 'rose' },
  { id: 'preset_important', text: 'IMPORTANT', color: 'amber' },
  { id: 'preset_exam_focus', text: 'EXAM FOCUS', color: 'indigo' },
  { id: 'preset_updated', text: 'UPDATED', color: 'emerald' },
  { id: 'preset_board_pick', text: 'BOARD PICK', color: 'sky' },
];

const STORAGE_KEY = 'summitpath_corner_banner_presets_v1';
const CHANGE_EVENT = 'summitpath-corner-banners-change';

export function normalizeBannerColor(color?: string): BannerColorKey {
  if (color && BANNER_COLOR_KEYS.includes(color as BannerColorKey)) {
    return color as BannerColorKey;
  }
  return 'rose';
}

export function sanitizeBannerText(text?: string): string {
  return (text || '').trim().slice(0, 24);
}

export function getCustomBannerPresets(): CornerBannerPreset[] {
  if (typeof window === 'undefined') return DEFAULT_CORNER_BANNER_PRESETS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CORNER_BANNER_PRESETS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_CORNER_BANNER_PRESETS;
    const cleaned = parsed
      .filter(
        (item): item is CornerBannerPreset =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0
      )
      .map((item) => ({
        id: item.id,
        text: sanitizeBannerText(item.text),
        color: normalizeBannerColor(item.color),
      }));
    return cleaned.length > 0 ? cleaned : DEFAULT_CORNER_BANNER_PRESETS;
  } catch {
    return DEFAULT_CORNER_BANNER_PRESETS;
  }
}

export function saveCustomBannerPresets(presets: CornerBannerPreset[]): CornerBannerPreset[] {
  const cleaned = presets
    .map((item, idx) => ({
      id: item.id || `preset_${Date.now()}_${idx}`,
      text: sanitizeBannerText(item.text),
      color: normalizeBannerColor(item.color),
    }))
    .filter((item) => item.text.length > 0)
    .slice(0, 24);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: cleaned }));
    } catch {
      // ignore storage errors
    }
  }
  return cleaned;
}

export function resetCustomBannerPresets(): CornerBannerPreset[] {
  return saveCustomBannerPresets(DEFAULT_CORNER_BANNER_PRESETS);
}

export function useCornerBannerPresets(): CornerBannerPreset[] {
  const [presets, setPresets] = useState<CornerBannerPreset[]>(() => getCustomBannerPresets());

  useEffect(() => {
    const onCustomChange = (e: Event) => {
      const custom = e as CustomEvent<CornerBannerPreset[]>;
      if (Array.isArray(custom.detail)) {
        setPresets(custom.detail);
      } else {
        setPresets(getCustomBannerPresets());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setPresets(getCustomBannerPresets());
      }
    };
    window.addEventListener(CHANGE_EVENT, onCustomChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onCustomChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return presets;
}

export const AUTO_NEW_DURATION_MS = 72 * 60 * 60 * 1000; // 72 hours (3 days)
export const AUTO_UPDATED_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days (1 week)

export function extractTimestampMillis(t: unknown): number {
  if (!t) return 0;
  if (typeof t === 'number') return Number.isFinite(t) ? t : 0;
  if (t instanceof Date) return Number.isFinite(t.getTime()) ? t.getTime() : 0;
  if (typeof t === 'string') {
    const parsed = Date.parse(t);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof t === 'object') {
    const obj = t as Record<string, unknown>;
    if (typeof obj.toMillis === 'function') {
      try {
        const ms = (obj.toMillis as () => number)();
        return Number.isFinite(ms) ? ms : 0;
      } catch {
        return 0;
      }
    }
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
    if (typeof obj._seconds === 'number') return obj._seconds * 1000;
  }
  return 0;
}

/**
 * Computes the automatic time-based tag:
 * - "UPDATED" (emerald) when updated >5s after creation and within the last 7 days.
 * - "NEW" (rose) when created within the last 72 hours (3 days).
 * - Automatically returns null once expired.
 */
export function getAutoStatusBanner(
  item: {
    createdAt?: unknown;
    updatedAt?: unknown;
  },
  nowMs: number = Date.now()
): { text: 'NEW' | 'UPDATED'; color: BannerColorKey; isAuto: true } | null {
  const createdMs = extractTimestampMillis(item.createdAt);
  const updatedMs = extractTimestampMillis(item.updatedAt);

  if (createdMs > 0 && updatedMs > 0 && updatedMs - createdMs > 5000) {
    const sinceUpdate = nowMs - updatedMs;
    if (sinceUpdate >= -60000 && sinceUpdate <= AUTO_UPDATED_DURATION_MS) {
      return { text: 'UPDATED', color: 'emerald', isAuto: true };
    }
    return null;
  }

  if (createdMs > 0) {
    const sinceCreate = nowMs - createdMs;
    if (sinceCreate >= -60000 && sinceCreate <= AUTO_NEW_DURATION_MS) {
      return { text: 'NEW', color: 'rose', isAuto: true };
    }
  }

  return null;
}

/**
 * Returns the effective primary corner banner for a folder or course.
 * Uses explicit custom bannerText if configured; otherwise falls back to automatic
 * NEW (72h) or UPDATED (7 days) tag.
 */
export function getEffectiveBanner(
  item: {
    createdAt?: unknown;
    updatedAt?: unknown;
    bannerText?: string;
    bannerColor?: BannerColorKey;
  },
  nowMs: number = Date.now()
): { text: string; color: BannerColorKey; isAuto: boolean } | null {
  const customText = sanitizeBannerText(item.bannerText);
  if (customText) {
    return {
      text: customText,
      color: normalizeBannerColor(item.bannerColor),
      isAuto: false,
    };
  }
  return getAutoStatusBanner(item, nowMs);
}

/**
 * Keeps UI synchronized as 72-hour NEW / 7-day UPDATED windows expire.
 */
export function useAutoBannerNow(): number {
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}


