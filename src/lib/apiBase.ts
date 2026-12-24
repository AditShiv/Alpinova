const DEFAULT_HOSTED_ORIGIN = 'https://ais-pre-2wsxy7aappnozdoqo7cxcu-638025522239.asia-east1.run.app';

export function isNativeCapacitor(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (typeof cap?.isNativePlatform === 'function' && cap.isNativePlatform()) {
    return true;
  }
  return window.location.protocol === 'capacitor:';
}

export function isAndroidWebView(): boolean {
  if (typeof window === 'undefined') return false;
  if (isNativeCapacitor()) return true;
  const ua = navigator.userAgent || '';
  return /; wv\)/i.test(ua) || (/Android/i.test(ua) && /Version\/\d/i.test(ua));
}

function getConfiguredOrigin(): string {
  const raw = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return DEFAULT_HOSTED_ORIGIN;
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://${raw}`;
}

/**
 * Origin used for shareable cross-device links (such as QR codes and /device-login-alt).
 * Returns window.location.origin on the web, and the hosted web origin inside the standalone APK.
 */
export function getPublicWebOrigin(): string {
  if (typeof window === 'undefined') return getConfiguredOrigin();
  if (isNativeCapacitor()) {
    return getConfiguredOrigin();
  }
  return window.location.origin;
}

/**
 * Resolves a backend API path. On the web it stays relative (`/api/...`).
 * Inside the standalone Capacitor APK it targets the configured hosted backend origin.
 */
export function resolveApiUrl(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (isNativeCapacitor()) {
    return `${getConfiguredOrigin()}${normalized}`;
  }
  return normalized;
}
