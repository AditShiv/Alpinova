import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  reauthenticateWithPopup,
  signInWithCredential,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  clearIndexedDbPersistence,
  doc,
  getDocFromServer,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentSingleTabManager,
  terminate,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { isFirestoreIndexedDbError } from './errorMessages';
import {
  isFirestoreQuotaMessage,
  recordFirestoreQuotaError,
} from './quotaTracker';

const MEMORY_FALLBACK_KEY = 'alpinova_firestore_memory_fallback';

export function markFirestoreMemoryFallbackNeeded(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(MEMORY_FALLBACK_KEY, '1');
  } catch {
    // ignore storage access errors
  }
  try {
    window.localStorage.setItem(MEMORY_FALLBACK_KEY, '1');
  } catch {
    // ignore storage access errors
  }
}

function hasMemoryFallbackFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.sessionStorage.getItem(MEMORY_FALLBACK_KEY) === '1') return true;
  } catch {
    // ignore
  }
  try {
    if (window.localStorage.getItem(MEMORY_FALLBACK_KEY) === '1') return true;
  } catch {
    // ignore
  }
  return false;
}

function isInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Probes whether IndexedDB and its backing store can actually open and commit
 * a transaction before enabling Firestore's persistentLocalCache. If IndexedDB
 * is corrupted, locked, or blocked (e.g. `Internal error opening backing store`),
 * or running inside an iframe, Firestore boots with memoryLocalCache() cleanly
 * instead of failing queries.
 */
async function probeIndexedDbUsable(): Promise<'ok' | 'timeout' | 'error'> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return 'error';
  }
  if (isInsideIframe() || hasMemoryFallbackFlag()) {
    return 'error';
  }

  return new Promise<'ok' | 'timeout' | 'error'>((resolve) => {
    let settled = false;
    const finish = (result: 'ok' | 'timeout' | 'error') => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const timer = window.setTimeout(() => {
      finish('timeout');
    }, 1800);

    try {
      const req = indexedDB.open('__alpinova_idb_probe_v1__', 1);
      req.onupgradeneeded = () => {
        try {
          const probeDb = req.result;
          if (!probeDb.objectStoreNames.contains('probe')) {
            probeDb.createObjectStore('probe');
          }
        } catch {
          // ignore store creation error; tx below will fail cleanly
        }
      };
      req.onerror = () => {
        window.clearTimeout(timer);
        finish('error');
      };
      req.onblocked = () => {
        window.clearTimeout(timer);
        finish('timeout');
      };
      req.onsuccess = () => {
        try {
          const probeDb = req.result;
          const tx = probeDb.transaction('probe', 'readwrite');
          tx.objectStore('probe').put({ t: Date.now() }, 'health');
          tx.oncomplete = () => {
            window.clearTimeout(timer);
            try {
              probeDb.close();
            } catch {
              // ignore close error
            }
            finish('ok');
          };
          tx.onerror = () => {
            window.clearTimeout(timer);
            try {
              probeDb.close();
            } catch {}
            finish('error');
          };
          tx.onabort = () => {
            window.clearTimeout(timer);
            try {
              probeDb.close();
            } catch {}
            finish('error');
          };
        } catch {
          window.clearTimeout(timer);
          finish('error');
        }
      };
    } catch {
      window.clearTimeout(timer);
      finish('error');
    }
  });
}

const app = initializeApp(firebaseConfig);
const idbProbeResult = await probeIndexedDbUsable();
const canUsePersistentIdb = idbProbeResult === 'ok';

// Only permanently remember fallback on real IDB errors/corruption; slow timeouts retry next load.
if (idbProbeResult === 'error') {
  markFirestoreMemoryFallbackNeeded();
}

// Use single-tab IndexedDB persistent cache when IndexedDB backing store is healthy,
// falling back automatically to memoryLocalCache() whenever IDB backing store is unavailable.
export const db = initializeFirestore(
  app,
  {
    localCache: canUsePersistentIdb
      ? persistentLocalCache({
          tabManager: persistentSingleTabManager({ forceOwnership: true }),
        })
      : memoryLocalCache(),
  },
  firebaseConfig.firestoreDatabaseId || '(default)'
);

function getOrInitializeAuth() {
  try {
    return getAuth(app);
  } catch {
    try {
      return initializeAuth(app, {
        persistence: [browserLocalPersistence, indexedDBLocalPersistence, inMemoryPersistence],
      });
    } catch {
      return getAuth(app);
    }
  }
}

export const auth = getOrInitializeAuth();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

interface CachedGoogleCredential {
  idToken: string;
  accessToken?: string;
  cachedAt: number;
}

const GOOGLE_CREDENTIAL_TTL_MS = 45 * 60 * 1000;
const recentGoogleCredentials = new Map<string, CachedGoogleCredential>();

function storeGoogleCredentialFromResult(result: Awaited<ReturnType<typeof signInWithPopup>>): CachedGoogleCredential | null {
  const cred = GoogleAuthProvider.credentialFromResult(result);
  if (!cred?.idToken || !result.user?.uid) {
    return null;
  }
  const entry: CachedGoogleCredential = {
    idToken: cred.idToken,
    accessToken: cred.accessToken || undefined,
    cachedAt: Date.now(),
  };
  recentGoogleCredentials.set(result.user.uid, entry);
  return entry;
}

export function getRecentGoogleCredentialForUser(uid: string): { idToken: string; accessToken?: string } | null {
  if (!uid) return null;
  const entry = recentGoogleCredentials.get(uid);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > GOOGLE_CREDENTIAL_TTL_MS) {
    recentGoogleCredentials.delete(uid);
    return null;
  }
  return { idToken: entry.idToken, accessToken: entry.accessToken };
}

export async function signInWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  storeGoogleCredentialFromResult(result);
  return result;
}

export async function reauthenticateGoogleForDeviceApproval(
  user: User
): Promise<{ idToken: string; accessToken?: string }> {
  const cached = getRecentGoogleCredentialForUser(user.uid);
  if (cached) return cached;

  const provider = new GoogleAuthProvider();
  if (user.email) {
    provider.setCustomParameters({ login_hint: user.email });
  } else {
    provider.setCustomParameters({ prompt: 'select_account' });
  }
  const result = await reauthenticateWithPopup(user, provider);
  const stored = storeGoogleCredentialFromResult(result);
  if (!stored?.idToken) {
    throw new Error('Could not obtain a fresh Google verification token. Please try again.');
  }
  return { idToken: stored.idToken, accessToken: stored.accessToken };
}

export async function signInWithGoogleCredential(idToken: string, accessToken?: string) {
  const credential = GoogleAuthProvider.credential(idToken, accessToken || undefined);
  const result = await signInWithCredential(auth, credential);
  if (result.user?.uid) {
    recentGoogleCredentials.set(result.user.uid, {
      idToken,
      accessToken: accessToken || undefined,
      cachedAt: Date.now(),
    });
  }
  return result;
}

export async function signOutUser() {
  recentGoogleCredentials.clear();
  return signOut(auth);
}

/**
 * Clears corrupted IndexedDB Firestore persistence caches safely if an internal
 * Firestore state assertion (e.g., b815) or IndexedDB backing-store failure is encountered.
 */
export async function recoverCorruptedFirestoreCache(): Promise<void> {
  markFirestoreMemoryFallbackNeeded();
  try {
    await terminate(db);
  } catch {
    // ignore termination errors
  }
  try {
    await clearIndexedDbPersistence(db);
  } catch {
    // fallback: directly delete firestore IndexedDB stores if browser exposes databases()
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
      try {
        const dbs = await indexedDB.databases();
        await Promise.all(
          dbs
            .filter((entry) => entry.name && entry.name.toLowerCase().includes('firestore'))
            .map(
              (entry) =>
                new Promise<void>((resolve) => {
                  const req = indexedDB.deleteDatabase(entry.name!);
                  req.onsuccess = () => resolve();
                  req.onerror = () => resolve();
                  req.onblocked = () => resolve();
                })
            )
        );
      } catch {
        // ignore IDB cleanup failures
      }
    }
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isFirestoreIndexedDbError(error)) {
    markFirestoreMemoryFallbackNeeded();
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  if (isFirestoreQuotaMessage(errInfo.error)) {
    recordFirestoreQuotaError(errInfo.error);
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration or network connectivity.');
    }
  }
}

testConnection();
