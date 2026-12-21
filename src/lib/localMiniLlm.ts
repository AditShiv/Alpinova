import { loadTransformers } from './transformersLoader';
import {
  deleteCachedModelFiles,
  hasCachedModelWeights,
  requestPersistentModelStorage,
} from './transformersCache';

export type LocalMiniLlmStatus =
  | 'not_downloaded'
  | 'downloading'
  | 'loading_cache'
  | 'ready'
  | 'error'
  | 'disabled';

export type LlmComputeDevice = 'webgpu' | 'wasm' | 'detecting';

export interface LocalMiniLlmState {
  status: LocalMiniLlmStatus;
  progress: number; // 0..100
  downloadSizeEst: string; // e.g. "~130 MB"
  isCachedOffline: boolean;
  enabled: boolean;
  device: LlmComputeDevice;
  error?: string | null;
  activeFile?: string;
  bytesReceived?: number;
}

interface StoredModelConfig {
  modelId: string;
  device: 'webgpu' | 'wasm';
  dtype: 'q4f16' | 'q4';
}

export const LOCAL_MINI_LLM_ID = 'onnx-community/SmolLM2-135M-Instruct-ONNX';
const FALLBACK_LLM_ID = 'onnx-community/SmolLM2-135M-ONNX';
const STORAGE_ENABLED_KEY = 'summitpath_local_mini_llm_enabled';
const STORAGE_CONFIG_KEY = 'summitpath_local_mini_llm_config';
const MIN_LLM_WEIGHT_BYTES = 20 * 1024 * 1024; // >20 MB verifies real .onnx weights, not just config.json

let generatorPromise: Promise<any> | null = null;
let loadedGenerator: any = null;
let activeAbortController: AbortController | null = null;

function loadStoredEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const val = localStorage.getItem(STORAGE_ENABLED_KEY);
    return val === 'true';
  } catch {
    return false;
  }
}

function loadStoredModelConfig(): StoredModelConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredModelConfig>;
    if (
      typeof parsed?.modelId === 'string' &&
      (parsed.device === 'webgpu' || parsed.device === 'wasm') &&
      (parsed.dtype === 'q4f16' || parsed.dtype === 'q4')
    ) {
      return {
        modelId: parsed.modelId,
        device: parsed.device,
        dtype: parsed.dtype,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredModelConfig(cfg: StoredModelConfig | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!cfg) {
      localStorage.removeItem(STORAGE_CONFIG_KEY);
    } else {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(cfg));
    }
  } catch {
    // ignore storage errors
  }
}

let currentState: LocalMiniLlmState = {
  status: 'not_downloaded',
  progress: 0,
  downloadSizeEst: '~130 MB',
  isCachedOffline: false,
  enabled: loadStoredEnabled(),
  device: 'detecting',
};

const listeners = new Set<(state: LocalMiniLlmState) => void>();

function emitState(patch: Partial<LocalMiniLlmState>) {
  currentState = { ...currentState, ...patch };
  listeners.forEach((cb) => {
    try {
      cb(currentState);
    } catch {
      // ignore listener errors
    }
  });
}

export function getLocalMiniLlmState(): LocalMiniLlmState {
  return currentState;
}

export function subscribeLocalMiniLlmState(
  listener: (state: LocalMiniLlmState) => void
): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

export function isLocalMiniLlmEnabled(): boolean {
  return currentState.enabled;
}

export function setLocalMiniLlmEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
  emitState({
    enabled,
    status: !enabled
      ? currentState.isCachedOffline
        ? 'disabled'
        : 'not_downloaded'
      : currentState.isCachedOffline
      ? loadedGenerator
        ? 'ready'
        : currentState.status === 'loading_cache'
        ? 'loading_cache'
        : 'ready'
      : currentState.status,
  });

  if (enabled && currentState.isCachedOffline && !loadedGenerator) {
    void warmCachedLocalMiniLlm();
  }
}

export async function isLocalMiniLlmCachedOffline(): Promise<boolean> {
  return hasCachedModelWeights(
    ['SmolLM2-135M', 'smollm2-135m', 'SmolLM2'],
    MIN_LLM_WEIGHT_BYTES
  );
}

async function detectDeviceCapabilities(): Promise<{
  device: 'webgpu' | 'wasm';
  supportsFp16: boolean;
}> {
  if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
    try {
      const gpu = (navigator as any).gpu;
      const adapter = await gpu.requestAdapter();
      if (adapter) {
        const supportsFp16 = Boolean(adapter.features?.has?.('shader-f16'));
        return { device: 'webgpu', supportsFp16 };
      }
    } catch {
      // fallback
    }
  }
  return { device: 'wasm', supportsFp16: false };
}

export async function checkDeviceSupport(): Promise<'webgpu' | 'wasm'> {
  const { device } = await detectDeviceCapabilities();
  return device;
}

// Initial probe of cache status on module import
const initialProbePromise: Promise<void> =
  typeof window !== 'undefined'
    ? (async () => {
        const [{ device }, isCached] = await Promise.all([
          detectDeviceCapabilities(),
          isLocalMiniLlmCachedOffline(),
        ]);
        emitState({
          device,
          isCachedOffline: isCached,
          status:
            currentState.status === 'downloading' || currentState.status === 'loading_cache'
              ? currentState.status
              : isCached
              ? currentState.enabled
                ? 'ready'
                : 'disabled'
              : 'not_downloaded',
        });
        if (isCached && currentState.enabled && !loadedGenerator && !generatorPromise) {
          window.setTimeout(() => {
            if (currentState.enabled && !loadedGenerator && !generatorPromise) {
              void downloadAndInitLocalMiniLlm({ autoFromCacheOnly: true });
            }
          }, 400);
        }
      })()
    : Promise.resolve();

export async function deleteLocalMiniLlmCache(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const deletedCount = await deleteCachedModelFiles(['SmolLM2', 'smollm']);
    saveStoredModelConfig(null);
    loadedGenerator = null;
    generatorPromise = null;
    emitState({
      status: 'not_downloaded',
      isCachedOffline: false,
      progress: 0,
      activeFile: undefined,
      error: null,
    });
    return deletedCount > 0;
  } catch (err) {
    console.warn('[LocalMiniLLM] Failed to delete cache:', err);
    return false;
  }
}

export function cancelLocalMiniLlmDownload(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  generatorPromise = null;
  loadedGenerator = null;
  emitState({
    status: currentState.isCachedOffline
      ? currentState.enabled
        ? 'ready'
        : 'disabled'
      : 'not_downloaded',
    progress: 0,
    activeFile: undefined,
  });
}

export async function warmCachedLocalMiniLlm(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  await initialProbePromise;
  if (!currentState.enabled) return false;
  if (loadedGenerator) return true;
  const cached = await isLocalMiniLlmCachedOffline();
  if (!cached) return false;
  return downloadAndInitLocalMiniLlm({ autoFromCacheOnly: true });
}

export async function downloadAndInitLocalMiniLlm(options?: {
  autoFromCacheOnly?: boolean;
}): Promise<boolean> {
  const autoFromCacheOnly = Boolean(options?.autoFromCacheOnly);

  if (loadedGenerator) {
    emitState({
      status: currentState.enabled || !autoFromCacheOnly ? 'ready' : 'disabled',
      progress: 100,
      isCachedOffline: true,
    });
    return true;
  }
  if (typeof window === 'undefined') return false;
  if (generatorPromise) {
    const res = await generatorPromise;
    return Boolean(res);
  }

  await initialProbePromise;
  const alreadyCached = await isLocalMiniLlmCachedOffline();

  if (autoFromCacheOnly && (!alreadyCached || !currentState.enabled)) {
    return false;
  }

  const { device, supportsFp16 } = await detectDeviceCapabilities();
  void requestPersistentModelStorage();

  emitState({
    status: alreadyCached ? 'loading_cache' : 'downloading',
    progress: alreadyCached ? 10 : 2,
    isCachedOffline: alreadyCached,
    device,
    error: null,
  });

  generatorPromise = (async () => {
    try {
      const transformers = await loadTransformers();
      if (!transformers) throw new Error('Transformers library could not be loaded from CDN.');
      const { pipeline, env } = transformers;

      env.allowLocalModels = false;
      env.useBrowserCache = true;

      const fileProgress = new Map<string, number>();

      const progressCallback = (info: any) => {
        if (!info) return;
        if (info.status === 'progress' && typeof info.progress === 'number') {
          const rawFile = String(info.file || 'model.onnx');
          const shortName = rawFile.split('/').pop() || rawFile;
          fileProgress.set(rawFile, Math.min(100, Math.max(0, info.progress)));

          const values = Array.from(fileProgress.values());
          const avg =
            values.length > 0
              ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
              : Math.round(info.progress);

          emitState({
            status: alreadyCached ? 'loading_cache' : 'downloading',
            isCachedOffline: alreadyCached,
            progress: Math.max(alreadyCached ? 10 : 2, Math.min(99, avg)),
            activeFile: shortName,
            bytesReceived: typeof info.loaded === 'number' ? info.loaded : undefined,
          });
        }
      };

      const storedConfig = loadStoredModelConfig();
      const rawCandidates: StoredModelConfig[] = [];

      // Always try the previously verified cached config FIRST so we never re-download a different variant
      if (storedConfig) {
        rawCandidates.push(storedConfig);
      }
      if (device === 'webgpu') {
        if (supportsFp16) {
          rawCandidates.push({ modelId: LOCAL_MINI_LLM_ID, device: 'webgpu', dtype: 'q4f16' });
        }
        rawCandidates.push({ modelId: LOCAL_MINI_LLM_ID, device: 'webgpu', dtype: 'q4' });
      }
      rawCandidates.push({ modelId: LOCAL_MINI_LLM_ID, device: 'wasm', dtype: 'q4' });
      rawCandidates.push({ modelId: FALLBACK_LLM_ID, device: 'wasm', dtype: 'q4' });

      const seenCfg = new Set<string>();
      const candidateConfigs = rawCandidates.filter((c) => {
        const key = `${c.modelId}|${c.device}|${c.dtype}`;
        if (seenCfg.has(key)) return false;
        seenCfg.add(key);
        return true;
      });

      let generator: any = null;
      let winningConfig: StoredModelConfig | null = null;
      let lastErr: any = null;

      for (const cfg of candidateConfigs) {
        try {
          generator = await pipeline('text-generation', cfg.modelId, {
            device: cfg.device,
            dtype: cfg.dtype,
            progress_callback: progressCallback,
          });
          if (generator) {
            winningConfig = cfg;
            emitState({ device: cfg.device });
            break;
          }
        } catch (err) {
          lastErr = err;
          console.warn(
            `[LocalMiniLLM] Init attempt with ${cfg.modelId} (${cfg.device}, ${cfg.dtype}) failed, trying fallback:`,
            err
          );
        }
      }

      if (!generator || !winningConfig) {
        throw lastErr || new Error('Could not initialize local Mini-LLM pipeline.');
      }

      loadedGenerator = generator;
      saveStoredModelConfig(winningConfig);

      const verifiedCached = await isLocalMiniLlmCachedOffline();
      const nextEnabled = autoFromCacheOnly ? currentState.enabled : true;

      if (!autoFromCacheOnly) {
        try {
          localStorage.setItem(STORAGE_ENABLED_KEY, 'true');
        } catch {
          // ignore
        }
      }

      emitState({
        status: nextEnabled ? 'ready' : 'disabled',
        progress: 100,
        isCachedOffline: verifiedCached,
        enabled: nextEnabled,
        activeFile: undefined,
        error: null,
      });
      return generator;
    } catch (err: any) {
      console.warn('[LocalMiniLLM] Download or execution failed:', err);
      loadedGenerator = null;
      generatorPromise = null;
      const verifiedStillCached = await isLocalMiniLlmCachedOffline();
      const errMsg = err?.message || 'Download interrupted or unsupported by browser.';
      emitState({
        status: verifiedStillCached
          ? currentState.enabled
            ? 'ready'
            : 'disabled'
          : 'error',
        isCachedOffline: verifiedStillCached,
        progress: 0,
        activeFile: undefined,
        error: errMsg,
      });
      return null;
    }
  })();

  const res = await generatorPromise;
  return Boolean(res);
}

const evalResultCache = new Map<
  string,
  { marks: number; feedback: string; lostMarksReason?: string }
>();
let activeInferencePromise: Promise<any> | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  if (ms <= 0) return promise;
  return new Promise<T>((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(fallback);
        }
      });
  });
}

async function ensureGeneratorFast(nonBlockingWarmup: boolean): Promise<boolean> {
  if (loadedGenerator) return true;
  if (
    currentState.status === 'ready' ||
    currentState.status === 'loading_cache' ||
    currentState.isCachedOffline
  ) {
    if (nonBlockingWarmup) {
      // Warm quietly in background; wait at most 280ms if already mid-init so active quiz never freezes
      const warmPromise = generatorPromise
        ? generatorPromise.then((res) => Boolean(res))
        : warmCachedLocalMiniLlm();
      return withTimeout(warmPromise, 280, false);
    }
    return downloadAndInitLocalMiniLlm({ autoFromCacheOnly: true });
  }
  return false;
}

export async function generateWithLocalMiniLlm(
  prompt: string,
  options?: {
    maxNewTokens?: number;
    temperature?: number;
    timeoutMs?: number;
    nonBlockingWarmup?: boolean;
  }
): Promise<string | null> {
  const ready = await ensureGeneratorFast(Boolean(options?.nonBlockingWarmup));
  if (!ready || !loadedGenerator) return null;

  // Avoid queuing multiple slow WASM/WebGPU calls back-to-back if an earlier call is still busy
  if (activeInferencePromise && options?.nonBlockingWarmup) {
    const busyCleared = await withTimeout(
      activeInferencePromise.then(() => true),
      200,
      false
    );
    if (!busyCleared) return null;
  }

  const timeoutMs = options?.timeoutMs ?? 4500;
  const maxTokens = Math.max(4, Math.min(96, options?.maxNewTokens ?? 48));
  const temperature = options?.temperature ?? 0;
  const useSampling = temperature > 0.05;
  const compactPrompt = (prompt || '').trim().slice(0, 650);

  const runGeneration = async (): Promise<string | null> => {
    try {
      const genConfig: Record<string, any> = {
        max_new_tokens: maxTokens,
        do_sample: useSampling,
        return_full_text: false,
      };
      if (useSampling) {
        genConfig.temperature = temperature;
      }

      const messages = [
        {
          role: 'system',
          content: 'Concise tutor. Reply directly in minimal words.',
        },
        { role: 'user', content: compactPrompt },
      ];

      let output: any;
      try {
        if (typeof loadedGenerator.tokenizer?.apply_chat_template === 'function') {
          const formatted = loadedGenerator.tokenizer.apply_chat_template(messages, {
            tokenize: false,
            add_generation_prompt: true,
          });
          output = await loadedGenerator(formatted, genConfig);
        } else {
          output = await loadedGenerator(messages, genConfig);
        }
      } catch {
        const flatPrompt = `<|im_start|>system\nConcise tutor.<|im_end|>\n<|im_start|>user\n${compactPrompt}<|im_end|>\n<|im_start|>assistant\n`;
        output = await loadedGenerator(flatPrompt, genConfig);
      }

      if (!output) return null;

      let text = '';
      if (Array.isArray(output)) {
        const first = output[0];
        if (typeof first?.generated_text === 'string') {
          text = first.generated_text;
        } else if (Array.isArray(first?.generated_text)) {
          const lastMsg = first.generated_text[first.generated_text.length - 1];
          text = String(lastMsg?.content || '');
        } else if (typeof first?.text === 'string') {
          text = first.text;
        }
      } else if (typeof output === 'string') {
        text = output;
      } else if (output?.generated_text) {
        text =
          typeof output.generated_text === 'string'
            ? output.generated_text
            : String(output.generated_text);
      }

      text = text
        .replace(/<\|im_start\|>[\s\S]*?<\|im_end\|>/g, '')
        .replace(/<\|im_start\|>/g, '')
        .replace(/<\|im_end\|>/g, '')
        .replace(/assistant[:\n]/gi, '')
        .trim();

      return text || null;
    } catch (err) {
      console.warn('[LocalMiniLLM] Text generation error:', err);
      return null;
    }
  };

  const promise = runGeneration();
  activeInferencePromise = promise.finally(() => {
    if (activeInferencePromise === promise) {
      activeInferencePromise = null;
    }
  });

  return withTimeout(promise, timeoutMs, null);
}

export async function evaluateAnswerWithLocalMiniLlm(params: {
  question: string;
  expectedAnswer: string;
  userAnswer: string;
  difficulty?: string;
  rubricPoints?: string[];
}): Promise<{ marks: number; feedback: string; lostMarksReason?: string } | null> {
  if (!currentState.enabled) return null;

  const { question, expectedAnswer, userAnswer, rubricPoints } = params;
  const cacheKey = `${question.trim().toLowerCase()}|${expectedAnswer.trim().toLowerCase()}|${userAnswer.trim().toLowerCase()}`;
  const cached = evalResultCache.get(cacheKey);
  if (cached) return cached;

  const ready = await ensureGeneratorFast(true);
  if (!ready || !loadedGenerator) return null;

  try {
    const compactQ = (question || '').trim().slice(0, 160);
    const compactExp = (expectedAnswer || '').trim().slice(0, 200);
    const compactUser = (userAnswer || '').trim().slice(0, 240);
    const rubricSnippet =
      rubricPoints && rubricPoints.length > 0
        ? `\nKey points: ${rubricPoints.slice(0, 2).join('; ').slice(0, 120)}`
        : '';

    // Ultra-short scoring prompt + 6-token greedy generation cuts WASM/WebGPU latency ~10x
    const evalPrompt = `Grade 0-10 by meaning only. Reply ONLY with a score like 9/10.\nQ: ${compactQ}\nExpected: ${compactExp}${rubricSnippet}\nStudent: ${compactUser}\nScore:`;

    const raw = await generateWithLocalMiniLlm(evalPrompt, {
      maxNewTokens: 6,
      temperature: 0,
      timeoutMs: 2100,
      nonBlockingWarmup: true,
    });

    if (!raw) return null;

    const marksMatch =
      raw.match(/marks?\s*[:=]\s*(\d{1,2})/i) ||
      raw.match(/(\d{1,2})\s*\/\s*10/) ||
      raw.match(/\b(10|[0-9])\b/);
    if (!marksMatch) return null;

    const marks = Math.max(0, Math.min(10, parseInt(marksMatch[1], 10)));
    const result = {
      marks,
      feedback: `${marks}/10 marks`,
    };

    if (evalResultCache.size >= 250) {
      const oldest = evalResultCache.keys().next().value;
      if (oldest !== undefined) evalResultCache.delete(oldest);
    }
    evalResultCache.set(cacheKey, result);
    return result;
  } catch (err) {
    console.warn('[LocalMiniLLM] Local evaluation error:', err);
    return null;
  }
}
