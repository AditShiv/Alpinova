const IDB_NAME = 'summitpath-ai-models';
const IDB_VERSION = 1;
const IDB_STORE = 'model_files';
const LEGACY_CACHE_NAME = 'transformers-cache';

interface CachedFileRecord {
  url: string;
  buffer: ArrayBuffer;
  contentType: string;
  byteLength: number;
  status: number;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
let persistRequested = false;

export async function requestPersistentModelStorage(): Promise<boolean> {
  if (persistRequested || typeof navigator === 'undefined') return false;
  persistRequested = true;
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const already =
        typeof navigator.storage.persisted === 'function'
          ? await navigator.storage.persisted()
          : false;
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // ignore permission / browser restriction
  }
  return false;
}

function openModelsDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'url' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function normalizeCacheKey(request: RequestInfo | URL): string {
  if (typeof request === 'string') return request;
  if (request instanceof URL) return request.href;
  return request.url;
}

async function idbGetRecord(url: string): Promise<CachedFileRecord | undefined> {
  const db = await openModelsDb();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(url);
      req.onsuccess = () => resolve(req.result as CachedFileRecord | undefined);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

async function idbPutRecord(record: CachedFileRecord): Promise<boolean> {
  const db = await openModelsDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.put(record);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbDeleteRecord(url: string): Promise<boolean> {
  const db = await openModelsDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.delete(url);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbListRecordsMeta(): Promise<Array<{ url: string; byteLength: number }>> {
  const db = await openModelsDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const items: Array<{ url: string; byteLength: number }> = [];
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor) {
          resolve(items);
          return;
        }
        const val = cursor.value as CachedFileRecord | undefined;
        if (val?.url) {
          items.push({
            url: val.url,
            byteLength:
              typeof val.byteLength === 'number'
                ? val.byteLength
                : val.buffer?.byteLength || 0,
          });
        }
        cursor.continue();
      };
      cursorReq.onerror = () => resolve(items);
    } catch {
      resolve([]);
    }
  });
}

function buildResponseFromRecord(record: CachedFileRecord): Response {
  const headers = new Headers();
  if (record.contentType) {
    headers.set('content-type', record.contentType);
  }
  const len = record.buffer.byteLength;
  headers.set('content-length', String(len));
  return new Response(record.buffer, {
    status: record.status || 200,
    headers,
  });
}

export interface DurableTransformersCache {
  match(request: RequestInfo | URL): Promise<Response | undefined>;
  put(request: RequestInfo | URL, response: Response): Promise<void>;
  delete(request: RequestInfo | URL): Promise<boolean>;
}

let cachedCustomCacheInstance: DurableTransformersCache | null = null;

export function getDurableTransformersCache(): DurableTransformersCache | null {
  if (typeof window === 'undefined') return null;
  if (cachedCustomCacheInstance) return cachedCustomCacheInstance;

  cachedCustomCacheInstance = {
    async match(request: RequestInfo | URL): Promise<Response | undefined> {
      const url = normalizeCacheKey(request);

      // 1. Check durable IndexedDB storage first
      const record = await idbGetRecord(url);
      if (record && record.buffer && record.buffer.byteLength > 0) {
        return buildResponseFromRecord(record);
      }

      // 2. Fallback to legacy Web Cache API ('transformers-cache') so previously cached models are still found
      if ('caches' in window) {
        try {
          const cache = await window.caches.open(LEGACY_CACHE_NAME);
          const legacyHit = await cache.match(url);
          if (legacyHit) {
            // Migrate small/valid legacy files quietly into IndexedDB so everything stays durable
            try {
              const buf = await legacyHit.clone().arrayBuffer();
              if (buf.byteLength > 0) {
                void idbPutRecord({
                  url,
                  buffer: buf,
                  contentType: legacyHit.headers.get('content-type') || 'application/octet-stream',
                  byteLength: buf.byteLength,
                  status: legacyHit.status || 200,
                  updatedAt: Date.now(),
                });
              }
            } catch {
              // ignore migration errors; still return legacyHit
            }
            return legacyHit;
          }
        } catch {
          // ignore
        }
      }

      return undefined;
    },

    async put(request: RequestInfo | URL, response: Response): Promise<void> {
      const url = normalizeCacheKey(request);
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        return;
      }

      void requestPersistentModelStorage();

      let buffer: ArrayBuffer;
      try {
        buffer = await response.clone().arrayBuffer();
      } catch {
        buffer = await response.arrayBuffer();
      }

      if (!buffer || buffer.byteLength === 0) return;

      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      const status = response.status || 200;

      const savedToIdb = await idbPutRecord({
        url,
        buffer,
        contentType,
        byteLength: buffer.byteLength,
        status,
        updatedAt: Date.now(),
      });

      // Mirror smaller metadata/tokenizer files or fall back to CacheStorage if IDB wasn't available
      if ((!savedToIdb || buffer.byteLength <= 16 * 1024 * 1024) && 'caches' in window) {
        try {
          const cache = await window.caches.open(LEGACY_CACHE_NAME);
          const headers = new Headers();
          headers.set('content-type', contentType);
          headers.set('content-length', String(buffer.byteLength));
          await cache.put(url, new Response(buffer, { status, headers }));
        } catch {
          // CacheStorage is optional when IndexedDB succeeded
        }
      }
    },

    async delete(request: RequestInfo | URL): Promise<boolean> {
      const url = normalizeCacheKey(request);
      let deleted = await idbDeleteRecord(url);
      if ('caches' in window) {
        try {
          const cache = await window.caches.open(LEGACY_CACHE_NAME);
          const cacheDel = await cache.delete(url);
          deleted = deleted || cacheDel;
        } catch {
          // ignore
        }
      }
      return deleted;
    },
  };

  return cachedCustomCacheInstance;
}

export async function hasCachedModelWeights(
  urlSubstrings: string[],
  minWeightBytes = 10 * 1024 * 1024
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const lowerPatterns = urlSubstrings.map((s) => s.toLowerCase());

  const matchesModelUrl = (url: string) => {
    const lower = url.toLowerCase();
    return lowerPatterns.some((p) => lower.includes(p));
  };

  const isWeightFile = (url: string) => {
    const lower = url.toLowerCase();
    return lower.includes('.onnx');
  };

  // 1. Check durable IndexedDB first
  try {
    const records = await idbListRecordsMeta();
    const idbHasWeights = records.some(
      (r) =>
        matchesModelUrl(r.url) &&
        isWeightFile(r.url) &&
        r.byteLength >= minWeightBytes
    );
    if (idbHasWeights) return true;
  } catch {
    // ignore
  }

  // 2. Fallback check in legacy CacheStorage ('transformers-cache')
  if ('caches' in window) {
    try {
      const cache = await window.caches.open(LEGACY_CACHE_NAME);
      const keys = await cache.keys();
      for (const req of keys) {
        if (!matchesModelUrl(req.url) || !isWeightFile(req.url)) continue;
        const hit = await cache.match(req);
        if (!hit) continue;
        const lenHeader = hit.headers.get('content-length');
        const declaredSize = lenHeader ? parseInt(lenHeader, 10) : 0;
        if (declaredSize >= minWeightBytes) return true;
        // If content-length header wasn't present, verify actual blob size
        try {
          const blob = await hit.blob();
          if (blob.size >= minWeightBytes) return true;
        } catch {
          // ignore unreadable entry
        }
      }
    } catch {
      // ignore
    }
  }

  return false;
}

export async function deleteCachedModelFiles(urlSubstrings: string[]): Promise<number> {
  if (typeof window === 'undefined') return 0;
  const lowerPatterns = urlSubstrings.map((s) => s.toLowerCase());
  const matches = (url: string) => {
    const lower = url.toLowerCase();
    return lowerPatterns.some((p) => lower.includes(p));
  };

  let deletedCount = 0;

  // 1. Remove from IndexedDB
  try {
    const records = await idbListRecordsMeta();
    for (const r of records) {
      if (matches(r.url)) {
        const ok = await idbDeleteRecord(r.url);
        if (ok) deletedCount++;
      }
    }
  } catch {
    // ignore
  }

  // 2. Remove from legacy CacheStorage
  if ('caches' in window) {
    try {
      const cache = await window.caches.open(LEGACY_CACHE_NAME);
      const keys = await cache.keys();
      for (const req of keys) {
        if (matches(req.url)) {
          const ok = await cache.delete(req);
          if (ok) deletedCount++;
        }
      }
    } catch {
      // ignore
    }
  }

  return deletedCount;
}
