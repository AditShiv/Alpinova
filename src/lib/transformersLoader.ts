import { getDurableTransformersCache, requestPersistentModelStorage } from './transformersCache';

const TRANSFORMERS_CDN_URLS = [
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/+esm',
  'https://esm.run/@huggingface/transformers@4.3.2',
];

let loadPromise: Promise<any> | null = null;

function configureTransformersEnv(mod: any) {
  if (!mod?.env) return;
  mod.env.allowLocalModels = false;
  mod.env.useBrowserCache = true;
  const customCache = getDurableTransformersCache();
  if (customCache) {
    mod.env.useCustomCache = true;
    mod.env.customCache = customCache;
  }
  try {
    const wasm = mod.env.backends?.onnx?.wasm;
    if (wasm) {
      wasm.simd = true;
      const canMultiThread =
        typeof self !== 'undefined' && Boolean((self as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated);
      const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
      wasm.numThreads = canMultiThread ? Math.min(4, Math.max(2, cores)) : 1;
    }
  } catch {
    // ignore backend tuning errors on unsupported browsers
  }
}

export async function loadTransformers(): Promise<any> {
  if (typeof window === 'undefined') return null;
  if (!loadPromise) {
    loadPromise = (async () => {
      void requestPersistentModelStorage();
      for (const url of TRANSFORMERS_CDN_URLS) {
        try {
          const mod = await import(/* @vite-ignore */ url);
          if (mod) {
            configureTransformersEnv(mod);
            return mod;
          }
        } catch {
          // try next url
        }
      }
      console.warn('[TransformersLoader] All CDN loading attempts failed.');
      loadPromise = null;
      return null;
    })();
  }
  return loadPromise;
}
