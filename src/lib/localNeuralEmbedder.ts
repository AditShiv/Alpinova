import { loadTransformers } from './transformersLoader';
import { hasCachedModelWeights } from './transformersCache';

export type NeuralEngineStatus = 'idle' | 'loading' | 'ready' | 'unavailable';

export interface NeuralEngineState {
  status: NeuralEngineStatus;
  progress: number; // 0..100
  isCachedOffline?: boolean;
}

const NEURAL_MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
const MAX_EMBED_CACHE = 900;

let extractorPromise: Promise<any> | null = null;
let loadedExtractor: any = null;
let currentState: NeuralEngineState = {
  status: 'idle',
  progress: 0,
};

const listeners = new Set<(state: NeuralEngineState) => void>();
const embeddingCache = new Map<string, Float32Array>();

function emitState(next: Partial<NeuralEngineState>) {
  currentState = { ...currentState, ...next };
  listeners.forEach((cb) => {
    try {
      cb(currentState);
    } catch {
      // ignore listener errors
    }
  });
}

export function getNeuralEngineState(): NeuralEngineState {
  return currentState;
}

export function subscribeNeuralEngineState(
  listener: (state: NeuralEngineState) => void
): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

export async function isNeuralModelCachedOffline(): Promise<boolean> {
  return hasCachedModelWeights(['all-MiniLM-L6-v2'], 5 * 1024 * 1024);
}

export async function ensureNeuralModelReady(): Promise<boolean> {
  if (loadedExtractor) {
    emitState({ status: 'ready', progress: 100, isCachedOffline: true });
    return true;
  }
  if (typeof window === 'undefined') return false;
  if (extractorPromise) {
    const res = await extractorPromise;
    return Boolean(res);
  }

  const cachedBefore = await isNeuralModelCachedOffline();
  emitState({ status: 'loading', progress: cachedBefore ? 40 : 5, isCachedOffline: cachedBefore });

  extractorPromise = (async () => {
    try {
      const transformers = await loadTransformers();
      if (!transformers) throw new Error('Transformers library could not be loaded from CDN.');
      const { pipeline, env } = transformers;

      env.allowLocalModels = false;
      env.useBrowserCache = true;

      const fileProgress = new Map<string, number>();

      const extractor = await pipeline('feature-extraction', NEURAL_MODEL_ID, {
        dtype: 'q8',
        progress_callback: (info: any) => {
          if (!info) return;
          if (info.status === 'progress' && typeof info.progress === 'number') {
            const key = String(info.file || 'model');
            fileProgress.set(key, Math.min(100, Math.max(0, info.progress)));
            const values = Array.from(fileProgress.values());
            const avg =
              values.length > 0
                ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
                : Math.round(info.progress);
            emitState({ status: 'loading', progress: Math.max(5, Math.min(99, avg)) });
          } else if (info.status === 'ready') {
            emitState({ status: 'ready', progress: 100, isCachedOffline: true });
          }
        },
      });

      loadedExtractor = extractor;
      emitState({ status: 'ready', progress: 100, isCachedOffline: true });
      return extractor;
    } catch (err) {
      console.warn('[ChapterNeuralAI] Falling back to fast lexical engine:', err);
      loadedExtractor = null;
      extractorPromise = null;
      emitState({ status: 'unavailable', progress: 0 });
      return null;
    }
  })();

  const result = await extractorPromise;
  return Boolean(result);
}

function setCachedEmbedding(key: string, vec: Float32Array) {
  if (embeddingCache.size >= MAX_EMBED_CACHE) {
    const oldest = embeddingCache.keys().next().value;
    if (oldest !== undefined) embeddingCache.delete(oldest);
  }
  embeddingCache.set(key, vec);
}

export async function embedTextsLocal(texts: string[]): Promise<Array<Float32Array | null>> {
  const normalized = texts.map((t) => (t || '').replace(/\s+/g, ' ').trim());
  const results: Array<Float32Array | null> = normalized.map(() => null);
  const missingIndices: number[] = [];
  const missingTexts: string[] = [];

  normalized.forEach((txt, idx) => {
    if (!txt) return;
    const hit = embeddingCache.get(txt);
    if (hit) {
      results[idx] = hit;
    } else {
      missingIndices.push(idx);
      missingTexts.push(txt);
    }
  });

  if (missingTexts.length === 0) return results;

  const ready = await ensureNeuralModelReady();
  if (!ready || !loadedExtractor) {
    return results;
  }

  try {
    // Process in small batches to keep UI responsive at 60fps
    const batchSize = 16;
    for (let start = 0; start < missingTexts.length; start += batchSize) {
      const batchTexts = missingTexts.slice(start, start + batchSize);
      const output = await loadedExtractor(batchTexts, {
        pooling: 'mean',
        normalize: true,
      });

      const dims = output?.dims?.[1] || 384;
      const flatData = output?.data as Float32Array | number[] | undefined;
      if (!flatData) continue;

      for (let j = 0; j < batchTexts.length; j++) {
        const offset = j * dims;
        const vec = new Float32Array(dims);
        for (let k = 0; k < dims; k++) {
          vec[k] = Number(flatData[offset + k] ?? 0);
        }
        const origIdx = missingIndices[start + j];
        results[origIdx] = vec;
        setCachedEmbedding(batchTexts[j], vec);
      }
    }
  } catch (err) {
    console.warn('[ChapterNeuralAI] Embedding inference failed, using lexical fallback:', err);
  }

  return results;
}

export async function embedSingleTextLocal(text: string): Promise<Float32Array | null> {
  const [vec] = await embedTextsLocal([text]);
  return vec ?? null;
}

export function cosineSimilarityFloat32(a: Float32Array | null, b: Float32Array | null): number {
  if (!a || !b || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
  }
  return Math.max(0, Math.min(1, dot));
}
