import { isFirestoreQuotaMessage } from './quotaTracker';

export function isFirestoreIndexedDbError(error: unknown): boolean {
  const raw = extractRawMessage(error).toLowerCase();
  return (
    raw.includes('indexeddbtransactionerror') ||
    raw.includes('internal error opening backing store') ||
    raw.includes('indexeddb.open') ||
    raw.includes('allocate target') ||
    raw.includes('backing store') ||
    (raw.includes('indexeddb') && raw.includes('unavailable'))
  );
}

/**
 * Detects internal Firestore SDK assertion / state corruption errors (such as ID: b815
 * or `e.Ol.get is not a function or its return value is not iterable`) as well as broken IndexedDB backing stores.
 */
export function isFirestoreAssertionError(error: unknown): boolean {
  if (isFirestoreIndexedDbError(error)) {
    return true;
  }
  const raw = extractRawMessage(error).toLowerCase();
  return (
    raw.includes('internal assertion failed') ||
    raw.includes('unexpected state') ||
    raw.includes('b815') ||
    raw.includes('is not a function or its return value is not iterable') ||
    raw.includes('ol.get')
  );
}

function extractRawMessage(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message || '';
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message?: unknown }).message || '');
  }
  return String(error);
}

function unwrapFirestoreErrorJson(raw: string): {
  innerMessage: string;
  wasStructuredJson: boolean;
} {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.error === 'string') {
          return { innerMessage: parsed.error, wasStructuredJson: true };
        }
        if (parsed.error && typeof parsed.error.message === 'string') {
          return { innerMessage: parsed.error.message, wasStructuredJson: true };
        }
        if (typeof parsed.message === 'string') {
          return { innerMessage: parsed.message, wasStructuredJson: true };
        }
      }
    } catch {
      // not valid JSON
    }
  }
  return { innerMessage: raw, wasStructuredJson: false };
}

function looksTechnicalOrInternal(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes('internal assertion failed') ||
    lower.includes('unexpected state') ||
    lower.includes('indexeddb') ||
    lower.includes('backing store') ||
    lower.includes('allocate target') ||
    lower.includes('typeerror:') ||
    lower.includes('referenceerror:') ||
    lower.includes('syntaxerror:') ||
    lower.includes('is not a function') ||
    lower.includes('is not iterable') ||
    (lower.includes('stack') && lower.includes('at ')) ||
    /\n\s*at\s+/.test(msg) ||
    /https?:\/\/[^\s]+\.js:\d+/.test(msg) ||
    (msg.trim().startsWith('{') && msg.includes('"authInfo"')) ||
    lower.includes('operationtype')
  );
}

/**
 * Converts any technical, Firestore JSON, or internal JS exception into a simple,
 * human-readable message suitable for displaying in UI.
 */
export function formatUserError(
  error: unknown,
  fallback = 'Some error occurred. Please try again.'
): string {
  const raw = extractRawMessage(error).trim();
  if (!raw) return fallback;

  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';

  const { innerMessage, wasStructuredJson } = unwrapFirestoreErrorJson(raw);
  const effective = (innerMessage || raw).trim();
  const lower = effective.toLowerCase();

  // Preserve clear intentional messages written by app logic
  if (
    lower.includes('already linked to a') ||
    lower.includes("hasn't been synced on this browser yet") ||
    lower.includes('not enough trail coins') ||
    lower.includes('already exists in this location')
  ) {
    return effective;
  }

  // Auth popup & sign-in codes
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    lower.includes('popup-closed-by-user') ||
    lower.includes('cancelled-popup-request')
  ) {
    return 'Google sign-in was closed before finishing. Please try again.';
  }
  if (code === 'auth/popup-blocked' || lower.includes('popup-blocked')) {
    return 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
  }
  if (code === 'auth/network-request-failed' || lower.includes('network-request-failed')) {
    return 'Could not connect to Google sign-in. Please check your internet and try again.';
  }
  if (code === 'auth/requires-recent-login' || lower.includes('requires-recent-login')) {
    return 'Please sign in again to confirm this action.';
  }

  // Transaction aborted / conflict errors
  if (
    lower.includes('transaction was aborted') ||
    lower.includes('aborted') ||
    code === 'aborted'
  ) {
    return 'Your update was retried due to a concurrent save. Please try your action again.';
  }

  // Quota / rate limit errors
  if (
    isFirestoreQuotaMessage(effective) ||
    code === 'resource-exhausted' ||
    lower.includes('quota exceeded')
  ) {
    return 'Service is temporarily busy right now. Please try again in a moment.';
  }

  // Permission errors
  if (
    code === 'permission-denied' ||
    lower.includes('missing or insufficient permissions') ||
    lower.includes('permission-denied')
  ) {
    return 'You do not have permission to perform this action.';
  }

  // Offline / connectivity errors
  if (
    code === 'unavailable' ||
    lower.includes('the client is offline') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network error')
  ) {
    return 'Unable to reach the server right now. Please check your connection and try again.';
  }

  // Any internal Firestore assertion, TypeError, raw JSON, or stack trace
  if (looksTechnicalOrInternal(raw) || looksTechnicalOrInternal(effective)) {
    return fallback;
  }

  // Strip noisy FirebaseError / technical code prefixes if present
  if (lower.startsWith('firebaseerror:') || lower.startsWith('firebase:')) {
    const cleaned = effective
      .replace(/^firebase(?:error)?:\s*/i, '')
      .replace(/\s*\([a-z-]+\/[a-z0-9-]+\)\.?$/i, '')
      .trim();
    if (!cleaned || looksTechnicalOrInternal(cleaned)) {
      return fallback;
    }
    return cleaned;
  }

  if (wasStructuredJson) {
    // Even if inner error looked non-technical, avoid leaking raw Firestore paths/JSON
    if (effective.length > 140 || effective.includes('{') || effective.includes('[')) {
      return fallback;
    }
  }

  return effective;
}
