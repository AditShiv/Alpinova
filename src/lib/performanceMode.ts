import { useEffect, useState } from 'react';

export type PerformancePreference = 'auto' | 'lite' | 'full';
export type ResolvedPerformanceMode = 'lite' | 'full';

const STORAGE_KEY = 'alpinova_perf_mode_v1';
const CHANGE_EVENT = 'alpinova-perf-mode-change';

let cachedHardwareLowPerf: boolean | null = null;

/**
 * Lightweight one-time heuristic to detect low-RAM, low-CPU, slow-network,
 * reduced-motion, or low-GPU/software-rendered devices without wasting memory.
 */
export function detectLowPerfDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  // Dynamic preference check (user OS reduced motion setting)
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
  } catch {
    // ignore
  }

  if (cachedHardwareLowPerf !== null) {
    return cachedHardwareLowPerf;
  }

  let low = false;

  try {
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean; effectiveType?: string };
    };

    // Low RAM (<= 4 GB reported by Chromium/Android WebView)
    if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) {
      low = true;
    }

    // Low CPU core count (<= 4 logical threads typical on budget phones & smart TVs)
    if (!low && typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) {
      low = true;
    }

    // Data saver or slow mobile connection
    if (!low && nav.connection) {
      if (nav.connection.saveData === true) {
        low = true;
      } else if (
        typeof nav.connection.effectiveType === 'string' &&
        ['slow-2g', '2g', '3g'].includes(nav.connection.effectiveType)
      ) {
        low = true;
      }
    }

    // Lightweight GPU renderer check (catches software rendering & very old mobile/TV GPUs)
    if (!low && typeof document !== 'undefined') {
      const ua = (navigator.userAgent || '').toLowerCase();
      if (
        ua.includes('smart-tv') ||
        ua.includes('smarttv') ||
        ua.includes('android tv') ||
        ua.includes('googletv') ||
        ua.includes('bravia') ||
        ua.includes('aftb') ||
        ua.includes('aftt') ||
        ua.includes('aftm')
      ) {
        low = true;
      } else {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const gl =
          canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
          canvas.getContext('experimental-webgl');
        if (!gl) {
          low = true;
        } else {
          const webgl = gl as WebGLRenderingContext;
          const dbg = webgl.getExtension('WEBGL_debug_renderer_info');
          if (dbg) {
            const renderer = String(
              webgl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || ''
            ).toLowerCase();
            if (
              renderer.includes('swiftshader') ||
              renderer.includes('llvmpipe') ||
              renderer.includes('software') ||
              renderer.includes('mali-4') ||
              renderer.includes('mali-t') ||
              renderer.includes('adreno (tm) 3') ||
              renderer.includes('adreno 3') ||
              renderer.includes('powervr') ||
              renderer.includes('videocore') ||
              renderer.includes('sgx')
            ) {
              low = true;
            }
          }
          // Explicitly release the temporary WebGL context immediately to free GPU memory
          try {
            webgl.getExtension('WEBGL_lose_context')?.loseContext();
          } catch {
            // ignore
          }
        }
      }
    }
  } catch {
    // ignore detection errors
  }

  cachedHardwareLowPerf = low;
  return low;
}

export function getStoredPerformancePreference(): PerformancePreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'lite' || raw === 'full' || raw === 'auto') {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'auto';
}

export function resolvePerformanceMode(pref?: PerformancePreference): ResolvedPerformanceMode {
  const effectivePref = pref ?? getStoredPerformancePreference();
  if (effectivePref === 'lite') return 'lite';
  if (effectivePref === 'full') return 'full';
  return detectLowPerfDevice() ? 'lite' : 'full';
}

export function isLowPerfModeActive(): boolean {
  return resolvePerformanceMode() === 'lite';
}

export function applyPerformanceModeClass(pref?: PerformancePreference): ResolvedPerformanceMode {
  const resolved = resolvePerformanceMode(pref);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.classList.toggle('alpinova-low-perf', resolved === 'lite');
    root.setAttribute('data-perf-mode', resolved);
  }
  return resolved;
}

export function setStoredPerformancePreference(pref: PerformancePreference): ResolvedPerformanceMode {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // ignore
    }
  }
  const resolved = applyPerformanceModeClass(pref);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(CHANGE_EVENT, { detail: { preference: pref, resolved } })
    );
  }
  return resolved;
}

export function initPerformanceMode(): ResolvedPerformanceMode {
  return applyPerformanceModeClass(getStoredPerformancePreference());
}

export function usePerformanceMode(): {
  preference: PerformancePreference;
  resolvedMode: ResolvedPerformanceMode;
  isLowPerf: boolean;
  detectedLowHardware: boolean;
  setPreference: (pref: PerformancePreference) => void;
} {
  const [preference, setPreferenceState] = useState<PerformancePreference>(() =>
    getStoredPerformancePreference()
  );
  const [resolvedMode, setResolvedMode] = useState<ResolvedPerformanceMode>(() =>
    applyPerformanceModeClass(getStoredPerformancePreference())
  );

  useEffect(() => {
    const onCustomChange = (e: Event) => {
      const detail = (e as CustomEvent<{
        preference: PerformancePreference;
        resolved: ResolvedPerformanceMode;
      }>).detail;
      if (detail) {
        setPreferenceState(detail.preference);
        setResolvedMode(detail.resolved);
      } else {
        const pref = getStoredPerformancePreference();
        setPreferenceState(pref);
        setResolvedMode(applyPerformanceModeClass(pref));
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const pref = getStoredPerformancePreference();
        setPreferenceState(pref);
        setResolvedMode(applyPerformanceModeClass(pref));
      }
    };

    window.addEventListener(CHANGE_EVENT, onCustomChange);
    window.addEventListener('storage', onStorage);

    let mq: MediaQueryList | null = null;
    const onMotionChange = () => {
      if (getStoredPerformancePreference() === 'auto') {
        setResolvedMode(applyPerformanceModeClass('auto'));
      }
    };
    try {
      mq = window.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
      mq?.addEventListener?.('change', onMotionChange);
    } catch {
      // ignore
    }

    return () => {
      window.removeEventListener(CHANGE_EVENT, onCustomChange);
      window.removeEventListener('storage', onStorage);
      mq?.removeEventListener?.('change', onMotionChange);
    };
  }, []);

  const setPreference = (pref: PerformancePreference) => {
    const nextResolved = setStoredPerformancePreference(pref);
    setPreferenceState(pref);
    setResolvedMode(nextResolved);
  };

  return {
    preference,
    resolvedMode,
    isLowPerf: resolvedMode === 'lite',
    detectedLowHardware: detectLowPerfDevice(),
    setPreference,
  };
}
