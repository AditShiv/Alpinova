/**
 * Alpinova™ semantic version (single source of truth).
 * Format: X.XX.XX (Major . Minor . Patch)
 *
 * Bump rules for every future update:
 * - Major (+1.00.00): Major redesign, architecture overhaul, or platform-wide generation shift.
 * - Minor (+0.01.00): New feature, tab, mode, seasonal event, or integration.
 * - Patch (+0.00.01): Bug fix, volume/UI tuning, copy edit, or reliability improvement.
 */
export const APP_VERSION_MAJOR = 2;
export const APP_VERSION_MINOR = 16;
export const APP_VERSION_PATCH = 2;

const pad2 = (n: number) => String(Math.max(0, Math.floor(n))).padStart(2, '0');

export const APP_VERSION = `${APP_VERSION_MAJOR}.${pad2(APP_VERSION_MINOR)}.${pad2(APP_VERSION_PATCH)}`;
export const APP_VERSION_LABEL = `v${APP_VERSION}`;
export const APP_VERSION_UPDATED_AT = '2026-12-21';
