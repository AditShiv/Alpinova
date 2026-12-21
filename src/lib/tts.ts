import { resolveApiUrl } from './apiBase';
import { MascotMood } from '../types/study';

export interface SpeechState {
  status: 'idle' | 'loading' | 'speaking';
  activeText: string | null;
  activeTag: string | null;
  error: string | null;
  notice: string | null;
}

const AUTO_SPEAK_KEY = 'summitpath_ollie_autospeak';
const MAX_CACHE_ENTRIES = 1000;
const MAX_PERSISTENT_CACHE_ENTRIES = 2500;
const TTS_DB_NAME = 'summitpath_tts_cache';
const TTS_STORE_NAME = 'wav_entries';
const MAX_CONCURRENT_PRELOADS = 2;

const wavUrlCache = new Map<string, string>();
const inFlightPreloads = new Map<string, Promise<string | null>>();
const preloadQueue: Array<() => void> = [];
let activePreloadCount = 0;

let sharedAudioCtx: AudioContext | null = null;
let activeAudio: HTMLAudioElement | null = null;
let activeController: AbortController | null = null;
const activeStreamSources = new Set<AudioBufferSourceNode>();
let streamEndTimer: number | null = null;
let geminiCooldownUntil = 0;

let cachedBestVoice: SpeechSynthesisVoice | null = null;

let state: SpeechState = {
  status: 'idle',
  activeText: null,
  activeTag: null,
  error: null,
  notice: null,
};

const listeners = new Set<(next: SpeechState) => void>();

function emit(partial: Partial<SpeechState>) {
  state = { ...state, ...partial };
  listeners.forEach((cb) => cb(state));
}

export function getSpeechState(): SpeechState {
  return state;
}

export function subscribeSpeechState(cb: (next: SpeechState) => void): () => void {
  listeners.add(cb);
  cb(state);
  return () => {
    listeners.delete(cb);
  };
}

export function getAutoSpeakPreference(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(AUTO_SPEAK_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAutoSpeakPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTO_SPEAK_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('ollie-autospeak-change', { detail: enabled }));
  } catch {
    // ignore storage quota errors
  }
}

function pickBestEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return cachedBestVoice;

  const preferredNames = [
    'Google US English',
    'Google UK English Female',
    'Google UK English Male',
    'Samantha',
    'Daniel',
    'Karen',
    'Serena',
    'Microsoft Aria Online (Natural)',
    'Microsoft Jenny Online (Natural)',
    'Microsoft Guy Online (Natural)',
    'Microsoft Aria',
    'Microsoft Jenny',
    'Microsoft Zira',
    'Alex',
  ];

  for (const name of preferredNames) {
    const match = voices.find((v) => v.name.toLowerCase().includes(name.toLowerCase()));
    if (match) {
      cachedBestVoice = match;
      return match;
    }
  }

  const naturalEn = voices.find(
    (v) => v.lang.toLowerCase().startsWith('en') && /natural|neural|premium|enhanced/i.test(v.name)
  );
  if (naturalEn) {
    cachedBestVoice = naturalEn;
    return naturalEn;
  }

  const enUs = voices.find((v) => v.lang.toLowerCase().startsWith('en-us'));
  if (enUs) {
    cachedBestVoice = enUs;
    return enUs;
  }

  const anyEn = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  cachedBestVoice = anyEn || voices[0] || null;
  return cachedBestVoice;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  pickBestEnglishVoice();
  try {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      pickBestEnglishVoice();
    });
  } catch {
    window.speechSynthesis.onvoiceschanged = () => {
      pickBestEnglishVoice();
    };
  }
}

function splitIntoSpeechChunks(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= 180) return [normalized];

  const rawSentences = normalized.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || [normalized];
  const chunks: string[] = [];
  let buffer = '';

  for (const sentence of rawSentences) {
    const s = sentence.trim();
    if (!s) continue;
    if ((buffer + ' ' + s).trim().length > 190 && buffer) {
      chunks.push(buffer.trim());
      buffer = s;
    } else {
      buffer = (buffer + ' ' + s).trim();
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

function makeCacheKey(text: string, mood: MascotMood): string {
  return `${mood}:${text.trim().slice(0, 1200)}`;
}

function getCachedUrl(key: string): string | undefined {
  const hit = wavUrlCache.get(key);
  if (hit) {
    wavUrlCache.delete(key);
    wavUrlCache.set(key, hit);
  }
  return hit;
}

function setCachedUrl(key: string, url: string) {
  if (wavUrlCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = wavUrlCache.keys().next().value;
    if (oldestKey) {
      const oldUrl = wavUrlCache.get(oldestKey);
      if (oldUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(oldUrl);
      }
      wavUrlCache.delete(oldestKey);
    }
  }
  wavUrlCache.set(key, url);
}

let ttsDbPromise: Promise<IDBDatabase | null> | null = null;

function openTtsDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (ttsDbPromise) return ttsDbPromise;

  ttsDbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(TTS_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TTS_STORE_NAME)) {
          const store = db.createObjectStore(TTS_STORE_NAME, { keyPath: 'key' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return ttsDbPromise;
}

async function getPersistentCachedBlobUrl(key: string): Promise<string | null> {
  try {
    const db = await openTtsDb();
    if (!db) return null;

    const record = await new Promise<{ buffer: ArrayBuffer; mimeType?: string } | null>((resolve) => {
      try {
        const tx = db.transaction(TTS_STORE_NAME, 'readonly');
        const store = tx.objectStore(TTS_STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    if (!record?.buffer) return null;

    // Touch updatedAt asynchronously for LRU recency
    try {
      const tx = db.transaction(TTS_STORE_NAME, 'readwrite');
      tx.objectStore(TTS_STORE_NAME).put({
        key,
        buffer: record.buffer,
        mimeType: record.mimeType || 'audio/wav',
        updatedAt: Date.now(),
      });
    } catch {
      // ignore LRU touch failure
    }

    const blob = new Blob([record.buffer], { type: record.mimeType || 'audio/wav' });
    const blobUrl = URL.createObjectURL(blob);
    setCachedUrl(key, blobUrl);
    return blobUrl;
  } catch {
    return null;
  }
}

async function savePersistentBlob(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openTtsDb();
    if (!db) return;
    const buffer = await blob.arrayBuffer();

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(TTS_STORE_NAME, 'readwrite');
        const store = tx.objectStore(TTS_STORE_NAME);
        store.put({
          key,
          buffer,
          mimeType: blob.type || 'audio/wav',
          updatedAt: Date.now(),
        });

        const countReq = store.count();
        countReq.onsuccess = () => {
          const excess = countReq.result - MAX_PERSISTENT_CACHE_ENTRIES;
          if (excess > 0) {
            const index = store.index('updatedAt');
            let removed = 0;
            const cursorReq = index.openCursor();
            cursorReq.onsuccess = () => {
              const cursor = cursorReq.result;
              if (cursor && removed < excess) {
                cursor.delete();
                removed += 1;
                cursor.continue();
              }
            };
          }
        };

        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // ignore storage errors
  }
}

function base64ToUint8Array(base64: string): Uint8Array {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function wavBase64ToBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const bytes = base64ToUint8Array(base64);
  return new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
}

function pcmChunksToWavBlob(chunks: Uint8Array[]): Blob {
  const totalLen = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const wav = new Uint8Array(44 + totalLen);
  const view = new DataView(wav.buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) wav[offset + i] = s.charCodeAt(i);
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 24000, true);
  view.setUint32(28, 48000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalLen, true);

  let offset = 44;
  for (const chunk of chunks) {
    wav.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new Blob([wav.buffer], { type: 'audio/wav' });
}

async function fetchServerCachedWavUrl(
  text: string,
  mood: MascotMood,
  cacheKey: string,
  signal?: AbortSignal
): Promise<string | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  try {
    const res = await fetch(resolveApiUrl('/api/mascot-tts'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        mood,
        voiceName: 'Puck',
        cacheOnly: true,
      }),
      signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.audioBase64) return null;
    const blob = wavBase64ToBlob(json.audioBase64, json.mimeType || 'audio/wav');
    const blobUrl = URL.createObjectURL(blob);
    setCachedUrl(cacheKey, blobUrl);
    void savePersistentBlob(cacheKey, blob);
    return blobUrl;
  } catch {
    return null;
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx({ sampleRate: 24000 });
  }
  return sharedAudioCtx;
}

function stopActiveMediaOnly(): void {
  if (activeController) {
    activeController.abort();
    activeController = null;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.src = '';
    activeAudio = null;
  }
  if (streamEndTimer !== null) {
    window.clearTimeout(streamEndTimer);
    streamEndTimer = null;
  }
  activeStreamSources.forEach((src) => {
    try {
      src.stop();
      src.disconnect();
    } catch {
      // already stopped
    }
  });
  activeStreamSources.clear();

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function stopOllieSpeech(): void {
  stopActiveMediaOnly();
  emit({
    status: 'idle',
    activeText: null,
    activeTag: null,
    error: null,
    notice: null,
  });
}

function runPreloadQueue() {
  while (activePreloadCount < MAX_CONCURRENT_PRELOADS && preloadQueue.length > 0) {
    const next = preloadQueue.shift();
    if (next) next();
  }
}

export async function preloadOllieSpeech(params: {
  text: string;
  mood?: MascotMood;
}): Promise<string | null> {
  const cleanText = params.text.trim().slice(0, 1200);
  if (!cleanText) return null;

  const mood = params.mood || 'idle';
  const cacheKey = makeCacheKey(cleanText, mood);

  // Always check local memory & persistent IndexedDB caches first (even during quota cooldown)
  const cached = getCachedUrl(cacheKey);
  if (cached) return cached;

  const persistentUrl = await getPersistentCachedBlobUrl(cacheKey);
  if (persistentUrl) return persistentUrl;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null;
  }

  // If in quota cooldown, only check if server already has this phrase cached
  if (Date.now() < geminiCooldownUntil) {
    return fetchServerCachedWavUrl(cleanText, mood, cacheKey);
  }

  const existing = inFlightPreloads.get(cacheKey);
  if (existing) return existing;

  const promise = new Promise<string | null>((resolve) => {
    const startTask = async () => {
      activePreloadCount += 1;
      try {
        const res = await fetch(resolveApiUrl('/api/mascot-tts'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanText,
            mood,
            voiceName: 'Puck',
          }),
        });
        if (!res.ok) {
          if (res.status === 429) {
            geminiCooldownUntil = Date.now() + 10 * 60 * 1000;
          }
          resolve(null);
          return;
        }
        const json = await res.json();
        if (!json?.audioBase64) {
          resolve(null);
          return;
        }
        const blob = wavBase64ToBlob(json.audioBase64, json.mimeType || 'audio/wav');
        const blobUrl = URL.createObjectURL(blob);
        setCachedUrl(cacheKey, blobUrl);
        void savePersistentBlob(cacheKey, blob);
        resolve(blobUrl);
      } catch {
        resolve(null);
      } finally {
        activePreloadCount = Math.max(0, activePreloadCount - 1);
        inFlightPreloads.delete(cacheKey);
        runPreloadQueue();
      }
    };

    preloadQueue.push(startTask);
    runPreloadQueue();
  });

  inFlightPreloads.set(cacheKey, promise);
  return promise;
}

async function playBlobUrl(
  blobUrl: string,
  cleanText: string,
  tag: string | null,
  controller: AbortController
): Promise<void> {
  if (controller.signal.aborted) return;
  const audio = new Audio(blobUrl);
  activeAudio = audio;

  audio.onended = () => {
    if (activeAudio === audio) {
      activeAudio = null;
      emit({ status: 'idle', activeText: null, activeTag: null, error: null, notice: null });
    }
  };

  audio.onerror = () => {
    if (activeAudio === audio) {
      activeAudio = null;
      emit({
        status: 'idle',
        activeText: null,
        activeTag: null,
        error: 'Audio playback failed in this browser.',
        notice: null,
      });
    }
  };

  emit({
    status: 'speaking',
    activeText: cleanText,
    activeTag: tag,
    error: null,
    notice: null,
  });
  await audio.play();
}

function speakWithNaturalNeuralSynth(text: string, tag: string | null): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const synth = window.speechSynthesis;
  const chunks = splitIntoSpeechChunks(text);
  if (chunks.length === 0) return false;

  const voice = pickBestEnglishVoice();
  emit({
    status: 'speaking',
    activeText: text,
    activeTag: tag,
    error: null,
    notice: 'HD quota reached — using built-in device voice.',
  });

  let idx = 0;
  const speakChunk = () => {
    if (idx >= chunks.length) {
      emit({ status: 'idle', activeText: null, activeTag: null, error: null, notice: null });
      return;
    }
    const utterance = new SpeechSynthesisUtterance(chunks[idx]);
    if (voice) utterance.voice = voice;
    utterance.rate = 1.02;
    utterance.pitch = 1.05;
    utterance.onend = () => {
      idx += 1;
      speakChunk();
    };
    utterance.onerror = () => {
      emit({ status: 'idle', activeText: null, activeTag: null, error: null, notice: null });
    };
    synth.speak(utterance);
  };
  speakChunk();
  return true;
}

export async function playOllieSpeech(params: {
  text: string;
  mood?: MascotMood;
  tag?: string;
  quietAutoplayError?: boolean;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 3500);
  if (!cleanText) return;

  const mood = params.mood || 'idle';
  const tag = params.tag || null;

  stopActiveMediaOnly();

  const geminiText = cleanText.slice(0, 1200);
  const cacheKey = makeCacheKey(geminiText, mood);
  const controller = new AbortController();
  activeController = controller;

  emit({
    status: 'loading',
    activeText: cleanText,
    activeTag: tag,
    error: null,
    notice: null,
  });

  try {
    // 1. Always check in-memory saved HD voice cache FIRST (even after TTS quota is over)
    const cachedUrl = getCachedUrl(cacheKey);
    if (cachedUrl) {
      activeController = null;
      await playBlobUrl(cachedUrl, cleanText, tag, controller);
      return;
    }

    // 2. Always check persistent IndexedDB saved HD voice cache SECOND (survives page reloads & quota)
    const persistentUrl = await getPersistentCachedBlobUrl(cacheKey);
    if (controller.signal.aborted) return;
    if (persistentUrl) {
      activeController = null;
      await playBlobUrl(persistentUrl, cleanText, tag, controller);
      return;
    }

    // 3. If Gemini quota is exceeded in this session, still check server's saved cache before falling back to device TTS
    if (Date.now() < geminiCooldownUntil) {
      const serverCachedUrl = await fetchServerCachedWavUrl(
        geminiText,
        mood,
        cacheKey,
        controller.signal
      );
      if (controller.signal.aborted) return;
      if (serverCachedUrl) {
        activeController = null;
        await playBlobUrl(serverCachedUrl, cleanText, tag, controller);
        return;
      }
      activeController = null;
      speakWithNaturalNeuralSynth(cleanText, tag);
      return;
    }

    const audioCtx = getAudioContext();
    if (!audioCtx) {
      const res = await fetch(resolveApiUrl('/api/mascot-tts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: geminiText, mood, voiceName: 'Puck' }),
        signal: controller.signal,
      });
      const json = await res.json();
      if (!res.ok || !json?.audioBase64) {
        if (res.status === 429 || json?.quotaExceeded) {
          geminiCooldownUntil = Date.now() + 10 * 60 * 1000;
          speakWithNaturalNeuralSynth(cleanText, tag);
          return;
        }
        throw new Error(json?.error || 'Could not synthesize Ollie voice.');
      }
      const blob = wavBase64ToBlob(json.audioBase64, json.mimeType || 'audio/wav');
      const blobUrl = URL.createObjectURL(blob);
      setCachedUrl(cacheKey, blobUrl);
      void savePersistentBlob(cacheKey, blob);
      activeController = null;
      await playBlobUrl(blobUrl, cleanText, tag, controller);
      return;
    }

    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {});
    }

    const res = await fetch(resolveApiUrl('/api/mascot-tts-stream'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: geminiText,
        mood,
        voiceName: 'Puck',
      }),
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      const json = await res.json();
      if (!res.ok || !json?.audioBase64) {
        if (res.status === 429 || json?.quotaExceeded) {
          geminiCooldownUntil = Date.now() + 10 * 60 * 1000;
          speakWithNaturalNeuralSynth(cleanText, tag);
          return;
        }
        throw new Error(json?.error || 'Could not synthesize Ollie voice.');
      }
      const blob = wavBase64ToBlob(json.audioBase64, json.mimeType || 'audio/wav');
      const blobUrl = URL.createObjectURL(blob);
      setCachedUrl(cacheKey, blobUrl);
      void savePersistentBlob(cacheKey, blob);
      activeController = null;
      await playBlobUrl(blobUrl, cleanText, tag, controller);
      return;
    }

    if (!res.ok || !res.body) {
      if (res.status === 429) {
        geminiCooldownUntil = Date.now() + 10 * 60 * 1000;
        speakWithNaturalNeuralSynth(cleanText, tag);
        return;
      }
      throw new Error('Could not stream Ollie voice.');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let lineBuffer = '';
    const pcmChunks: Uint8Array[] = [];
    let nextStartTime = audioCtx.currentTime + 0.03;
    let startedSpeaking = false;

    const schedulePcmChunk = (pcmBase64: string) => {
      if (controller.signal.aborted) return;
      const bytes = base64ToUint8Array(pcmBase64);
      if (bytes.byteLength < 2) return;
      pcmChunks.push(bytes);

      const sampleCount = Math.floor(bytes.byteLength / 2);
      const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
      const float32 = new Float32Array(sampleCount);
      for (let i = 0; i < sampleCount; i++) {
        float32[i] = view.getInt16(i * 2, true) / 32768;
      }

      const audioBuffer = audioCtx.createBuffer(1, sampleCount, 24000);
      audioBuffer.getChannelData(0).set(float32);

      const source = audioCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioCtx.destination);
      activeStreamSources.add(source);
      source.onended = () => {
        activeStreamSources.delete(source);
      };

      const startAt = Math.max(audioCtx.currentTime + 0.02, nextStartTime);
      source.start(startAt);
      nextStartTime = startAt + audioBuffer.duration;

      if (!startedSpeaking) {
        startedSpeaking = true;
        emit({
          status: 'speaking',
          activeText: cleanText,
          activeTag: tag,
          error: null,
          notice: null,
        });
      }
    };

    const handleStreamEvent = (evt: any) => {
      if (evt.error) {
        if (evt.quotaExceeded) {
          geminiCooldownUntil = Date.now() + 10 * 60 * 1000;
        }
        throw new Error(evt.error);
      }
      if (evt.pcm) {
        schedulePcmChunk(evt.pcm);
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (controller.signal.aborted) return;

      lineBuffer += decoder.decode(value, { stream: true });
      const lines = lineBuffer.split('\n');
      lineBuffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        handleStreamEvent(JSON.parse(line));
      }
    }

    if (lineBuffer.trim()) {
      handleStreamEvent(JSON.parse(lineBuffer.trim()));
    }

    if (controller.signal.aborted) return;
    activeController = null;

    if (pcmChunks.length === 0) {
      throw new Error('No audio chunks received.');
    }

    const wavBlob = pcmChunksToWavBlob(pcmChunks);
    setCachedUrl(cacheKey, URL.createObjectURL(wavBlob));
    void savePersistentBlob(cacheKey, wavBlob);

    if (audioCtx.state === 'suspended' && params.quietAutoplayError) {
      stopOllieSpeech();
      emit({
        status: 'idle',
        activeText: null,
        activeTag: null,
        error: 'Tap Speak once to allow browser audio playback.',
        notice: null,
      });
      return;
    }

    const remainingMs = Math.max(50, Math.round((nextStartTime - audioCtx.currentTime) * 1000) + 80);
    streamEndTimer = window.setTimeout(() => {
      streamEndTimer = null;
      if (!controller.signal.aborted) {
        emit({ status: 'idle', activeText: null, activeTag: null, error: null, notice: null });
      }
    }, remainingMs);
  } catch (err: any) {
    if (err?.name === 'AbortError' || controller.signal.aborted) {
      return;
    }

    const errMsg = String(err?.message || '');
    const isAutoplayBlocked =
      err?.name === 'NotAllowedError' ||
      errMsg.toLowerCase().includes("user didn't interact");

    activeAudio = null;
    activeController = null;

    if (isAutoplayBlocked) {
      emit({
        status: 'idle',
        activeText: null,
        activeTag: null,
        error: params.quietAutoplayError
          ? 'Tap Speak once to allow browser audio playback.'
          : 'Tap Speak again to allow browser audio playback.',
        notice: null,
      });
      return;
    }

    const isQuota =
      Boolean(err?.quotaExceeded) ||
      errMsg.toLowerCase().includes('quota') ||
      errMsg.toLowerCase().includes('429');

    if (isQuota) {
      geminiCooldownUntil = Date.now() + 10 * 60 * 1000;
      speakWithNaturalNeuralSynth(cleanText, tag);
      return;
    }

    emit({
      status: 'idle',
      activeText: null,
      activeTag: null,
      error: errMsg || 'Unable to play Ollie voice right now.',
      notice: null,
    });
  }
}
