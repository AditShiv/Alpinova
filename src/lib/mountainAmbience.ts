/**
 * Mountain Ambience Audio Engine
 * Synthesizes 11 individually customizable offline music, nature & mountain sound layers:
 * 1. Ambient Music Pad (warm daytime/nocturnal harmonic pad)
 * 2. Woodland & Kalimba Notes (gentle melodic notes)
 * 3. Singing Bowls & Ice Chimes
 * 4. Dawn & Day Songbirds
 * 5. Alpine Rain & Brook (continuous soft stream wash)
 * 6. Stream Water Droplets
 * 7. Campfire Hearth Glow
 * 8. Campfire Wood Crackles
 * 9. Night Meadow Crickets
 * 10. Cold Mountain Breeze (deep low-frequency breeze)
 * 11. High-Peak Wind Gusts (airy modulated mountain gusts)
 */

import { isQuizSoundMuted } from './quizAudio';

export type AmbienceLayerKey =
  | 'musicPad'
  | 'natureMelodies'
  | 'bowlsAndChimes'
  | 'songbirds'
  | 'rainAndStream'
  | 'waterDroplets'
  | 'campfireHearth'
  | 'campfireCrackles'
  | 'crickets'
  | 'alpineWind'
  | 'windGusts';

export interface AmbienceLayerMeta {
  key: AmbienceLayerKey;
  label: string;
  group: 'music' | 'nature';
  description: string;
}

export const AMBIENCE_LAYER_META: AmbienceLayerMeta[] = [
  {
    key: 'musicPad',
    label: 'Ambient Music Pad',
    group: 'music',
    description: 'Warm D-major harmonic background pad',
  },
  {
    key: 'natureMelodies',
    label: 'Woodland & Kalimba Notes',
    group: 'music',
    description: 'Gentle sunlit and nocturnal melodic notes',
  },
  {
    key: 'bowlsAndChimes',
    label: 'Singing Bowls & Ice Chimes',
    group: 'music',
    description: 'Meditative alpine singing bowls & harmonics',
  },
  {
    key: 'songbirds',
    label: 'Dawn & Day Songbirds',
    group: 'nature',
    description: 'Distant airy daytime & sunrise bird calls',
  },
  {
    key: 'rainAndStream',
    label: 'Alpine Rain & Brook',
    group: 'nature',
    description: 'Continuous soft rain & flowing mountain brook',
  },
  {
    key: 'waterDroplets',
    label: 'Stream Water Droplets',
    group: 'nature',
    description: 'Occasional gentle nocturnal water drops',
  },
  {
    key: 'campfireHearth',
    label: 'Campfire Warm Glow',
    group: 'nature',
    description: 'Soft low hearth rumble at base camp',
  },
  {
    key: 'campfireCrackles',
    label: 'Campfire Wood Crackles',
    group: 'nature',
    description: 'Popping pine ember crackles',
  },
  {
    key: 'crickets',
    label: 'Night Meadow Crickets',
    group: 'nature',
    description: 'Distant twilight and starlit crickets',
  },
  {
    key: 'alpineWind',
    label: 'Cold Mountain Breeze',
    group: 'nature',
    description: 'Deep wintry alpine air current',
  },
  {
    key: 'windGusts',
    label: 'High-Peak Wind Gusts',
    group: 'nature',
    description: 'Swirling upper-ridge wind gusts',
  },
];

export interface MountainAmbienceSettings {
  masterVolume: number;
  altitudeAdaptive: boolean;
  layers: Record<AmbienceLayerKey, number>;
}

export const DEFAULT_AMBIENCE_SETTINGS: MountainAmbienceSettings = {
  masterVolume: 0.78,
  altitudeAdaptive: true,
  layers: {
    musicPad: 0.82,
    natureMelodies: 0.78,
    bowlsAndChimes: 0.62,
    songbirds: 0.28,
    rainAndStream: 0.38,
    waterDroplets: 0.26,
    campfireHearth: 0.34,
    campfireCrackles: 0.26,
    crickets: 0.2,
    alpineWind: 0.38,
    windGusts: 0.18,
  },
};

export interface AmbiencePreset {
  id: string;
  label: string;
  settings: MountainAmbienceSettings;
}

export const AMBIENCE_PRESETS: AmbiencePreset[] = [
  {
    id: 'music-only',
    label: 'Pure Music Only',
    settings: {
      masterVolume: 0.84,
      altitudeAdaptive: false,
      layers: {
        musicPad: 0.9,
        natureMelodies: 0.86,
        bowlsAndChimes: 0.72,
        songbirds: 0,
        rainAndStream: 0,
        waterDroplets: 0,
        campfireHearth: 0,
        campfireCrackles: 0,
        crickets: 0,
        alpineWind: 0,
        windGusts: 0,
      },
    },
  },
  {
    id: 'balanced',
    label: 'Night & Peak Auto',
    settings: {
      ...DEFAULT_AMBIENCE_SETTINGS,
      layers: { ...DEFAULT_AMBIENCE_SETTINGS.layers },
    },
  },
  {
    id: 'zen-music-rain',
    label: 'Music + Soft Rain',
    settings: {
      masterVolume: 0.8,
      altitudeAdaptive: false,
      layers: {
        musicPad: 0.86,
        natureMelodies: 0.82,
        bowlsAndChimes: 0.72,
        songbirds: 0,
        rainAndStream: 0.56,
        waterDroplets: 0.34,
        campfireHearth: 0,
        campfireCrackles: 0,
        crickets: 0,
        alpineWind: 0,
        windGusts: 0,
      },
    },
  },
  {
    id: 'cozy-camp',
    label: 'Cozy Camp & Fire',
    settings: {
      masterVolume: 0.82,
      altitudeAdaptive: false,
      layers: {
        musicPad: 0.7,
        natureMelodies: 0.65,
        bowlsAndChimes: 0.35,
        songbirds: 0.15,
        rainAndStream: 0.65,
        waterDroplets: 0.4,
        campfireHearth: 0.8,
        campfireCrackles: 0.72,
        crickets: 0.2,
        alpineWind: 0.1,
        windGusts: 0,
      },
    },
  },
  {
    id: 'alpine-summit',
    label: 'Pure Cold Summit',
    settings: {
      masterVolume: 0.8,
      altitudeAdaptive: false,
      layers: {
        musicPad: 0.55,
        natureMelodies: 0.45,
        bowlsAndChimes: 0.82,
        songbirds: 0,
        rainAndStream: 0,
        waterDroplets: 0,
        campfireHearth: 0,
        campfireCrackles: 0,
        crickets: 0,
        alpineWind: 0.82,
        windGusts: 0.52,
      },
    },
  },
];

const AMBIENCE_PREF_KEY = 'summitpath_mountain_ambience_enabled';
const AMBIENCE_SETTINGS_KEY = 'summitpath_mountain_ambience_settings_v2';
const LEGACY_AMBIENCE_SETTINGS_KEY = 'summitpath_mountain_ambience_settings_v1';

export function isMountainAmbienceEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem(AMBIENCE_PREF_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setMountainAmbienceEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AMBIENCE_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

function clamp01(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(0, Math.min(1, val));
}

export function loadMountainAmbienceSettings(): MountainAmbienceSettings {
  const defaultsCopy: MountainAmbienceSettings = {
    ...DEFAULT_AMBIENCE_SETTINGS,
    layers: { ...DEFAULT_AMBIENCE_SETTINGS.layers },
  };
  if (typeof window === 'undefined') return defaultsCopy;

  try {
    const rawV2 = window.localStorage.getItem(AMBIENCE_SETTINGS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<MountainAmbienceSettings>;
      const l = (parsed.layers || {}) as Partial<Record<AmbienceLayerKey, number>>;
      return {
        masterVolume: clamp01(parsed.masterVolume, DEFAULT_AMBIENCE_SETTINGS.masterVolume),
        altitudeAdaptive:
          typeof parsed.altitudeAdaptive === 'boolean'
            ? parsed.altitudeAdaptive
            : DEFAULT_AMBIENCE_SETTINGS.altitudeAdaptive,
        layers: {
          musicPad: clamp01(l.musicPad, DEFAULT_AMBIENCE_SETTINGS.layers.musicPad),
          natureMelodies: clamp01(
            l.natureMelodies,
            DEFAULT_AMBIENCE_SETTINGS.layers.natureMelodies
          ),
          bowlsAndChimes: clamp01(
            l.bowlsAndChimes,
            DEFAULT_AMBIENCE_SETTINGS.layers.bowlsAndChimes
          ),
          songbirds: clamp01(l.songbirds, DEFAULT_AMBIENCE_SETTINGS.layers.songbirds),
          rainAndStream: clamp01(l.rainAndStream, DEFAULT_AMBIENCE_SETTINGS.layers.rainAndStream),
          waterDroplets: clamp01(l.waterDroplets, DEFAULT_AMBIENCE_SETTINGS.layers.waterDroplets),
          campfireHearth: clamp01(
            l.campfireHearth,
            DEFAULT_AMBIENCE_SETTINGS.layers.campfireHearth
          ),
          campfireCrackles: clamp01(
            l.campfireCrackles,
            DEFAULT_AMBIENCE_SETTINGS.layers.campfireCrackles
          ),
          crickets: clamp01(l.crickets, DEFAULT_AMBIENCE_SETTINGS.layers.crickets),
          alpineWind: clamp01(l.alpineWind, DEFAULT_AMBIENCE_SETTINGS.layers.alpineWind),
          windGusts: clamp01(l.windGusts, DEFAULT_AMBIENCE_SETTINGS.layers.windGusts),
        },
      };
    }

    // Migrate gracefully from legacy v1 settings if present
    const rawLegacy = window.localStorage.getItem(LEGACY_AMBIENCE_SETTINGS_KEY);
    if (rawLegacy) {
      const legacy = JSON.parse(rawLegacy) as {
        masterVolume?: number;
        altitudeAdaptive?: boolean;
        layers?: Record<string, number>;
      };
      const legLayers = legacy.layers || {};
      const legacyMusic = clamp01(legLayers.natureMusic, 0.78);
      const legacyRain = clamp01(legLayers.rainAndStream, 0.38);
      const legacyFire = clamp01(legLayers.campfire, 0.34);
      const legacyWind = clamp01(legLayers.alpineWind, 0.38);
      return {
        masterVolume: clamp01(legacy.masterVolume, DEFAULT_AMBIENCE_SETTINGS.masterVolume),
        altitudeAdaptive:
          typeof legacy.altitudeAdaptive === 'boolean'
            ? legacy.altitudeAdaptive
            : DEFAULT_AMBIENCE_SETTINGS.altitudeAdaptive,
        layers: {
          musicPad: legacyMusic,
          natureMelodies: legacyMusic,
          bowlsAndChimes: clamp01(
            legLayers.bowlsAndChimes,
            DEFAULT_AMBIENCE_SETTINGS.layers.bowlsAndChimes
          ),
          songbirds: Math.min(legacyMusic, DEFAULT_AMBIENCE_SETTINGS.layers.songbirds),
          rainAndStream: legacyRain,
          waterDroplets: Math.min(legacyRain, DEFAULT_AMBIENCE_SETTINGS.layers.waterDroplets),
          campfireHearth: legacyFire,
          campfireCrackles: Math.min(legacyFire, DEFAULT_AMBIENCE_SETTINGS.layers.campfireCrackles),
          crickets: clamp01(legLayers.crickets, DEFAULT_AMBIENCE_SETTINGS.layers.crickets),
          alpineWind: legacyWind,
          windGusts: Math.min(legacyWind, DEFAULT_AMBIENCE_SETTINGS.layers.windGusts),
        },
      };
    }

    return defaultsCopy;
  } catch {
    return defaultsCopy;
  }
}

export function saveMountainAmbienceSettings(settings: MountainAmbienceSettings): void {
  currentSettings = {
    masterVolume: clamp01(settings.masterVolume, DEFAULT_AMBIENCE_SETTINGS.masterVolume),
    altitudeAdaptive: Boolean(settings.altitudeAdaptive),
    layers: {
      musicPad: clamp01(settings.layers.musicPad, DEFAULT_AMBIENCE_SETTINGS.layers.musicPad),
      natureMelodies: clamp01(
        settings.layers.natureMelodies,
        DEFAULT_AMBIENCE_SETTINGS.layers.natureMelodies
      ),
      bowlsAndChimes: clamp01(
        settings.layers.bowlsAndChimes,
        DEFAULT_AMBIENCE_SETTINGS.layers.bowlsAndChimes
      ),
      songbirds: clamp01(settings.layers.songbirds, DEFAULT_AMBIENCE_SETTINGS.layers.songbirds),
      rainAndStream: clamp01(
        settings.layers.rainAndStream,
        DEFAULT_AMBIENCE_SETTINGS.layers.rainAndStream
      ),
      waterDroplets: clamp01(
        settings.layers.waterDroplets,
        DEFAULT_AMBIENCE_SETTINGS.layers.waterDroplets
      ),
      campfireHearth: clamp01(
        settings.layers.campfireHearth,
        DEFAULT_AMBIENCE_SETTINGS.layers.campfireHearth
      ),
      campfireCrackles: clamp01(
        settings.layers.campfireCrackles,
        DEFAULT_AMBIENCE_SETTINGS.layers.campfireCrackles
      ),
      crickets: clamp01(settings.layers.crickets, DEFAULT_AMBIENCE_SETTINGS.layers.crickets),
      alpineWind: clamp01(settings.layers.alpineWind, DEFAULT_AMBIENCE_SETTINGS.layers.alpineWind),
      windGusts: clamp01(settings.layers.windGusts, DEFAULT_AMBIENCE_SETTINGS.layers.windGusts),
    },
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(AMBIENCE_SETTINGS_KEY, JSON.stringify(currentSettings));
    } catch {
      // ignore storage errors
    }
  }

  if (activeSession && !activeSession.stopped) {
    applyMix(activeSession, currentAltitudeProgress, false);
  }
}

interface AmbienceSession {
  ctx: AudioContext;
  masterGain: GainNode;
  layerGains: Record<AmbienceLayerKey, GainNode>;
  cricketsWarmFilter: BiquadFilterNode;
  padFilter: BiquadFilterNode;
  droneOscs: OscillatorNode[];
  lfoOscs: OscillatorNode[];
  noiseSources: AudioBufferSourceNode[];
  timers: number[];
  stopped: boolean;
}

let activeSession: AmbienceSession | null = null;
let currentAltitudeProgress = 0;
let currentDayNightProgress = 0.08; // Starts in bright Daytime (Light Mode)
let currentSettings: MountainAmbienceSettings = loadMountainAmbienceSettings();

/**
 * Computes smooth atmospheric audio weights from 0..1 day/night loop:
 * 0.00..0.34: Daytime
 * 0.34..0.50: Golden Sunset -> Dusk
 * 0.50..0.84: Starlit Night
 * 0.84..1.00: Crisp Dawn -> Morning
 */
function getDayNightAudioFactors(t: number): {
  dayFactor: number;
  nightFactor: number;
  dawnSunsetFactor: number;
} {
  const c = ((t % 1) + 1) % 1;
  const smoothstep = (e0: number, e1: number, x: number) => {
    const u = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return u * u * (3 - 2 * u);
  };

  let nightFactor = 0;
  if (c < 0.34) {
    nightFactor = 0;
  } else if (c < 0.52) {
    nightFactor = smoothstep(0.34, 0.52, c);
  } else if (c < 0.82) {
    nightFactor = 1;
  } else {
    nightFactor = 1 - smoothstep(0.82, 0.98, c);
  }

  const dayFactor = 1 - nightFactor;
  const sunsetBell = c >= 0.3 && c <= 0.54 ? Math.sin(((c - 0.3) / 0.24) * Math.PI) : 0;
  const dawnBell = c >= 0.8 && c <= 1.0 ? Math.sin(((c - 0.8) / 0.2) * Math.PI) : 0;
  const dawnSunsetFactor = Math.max(sunsetBell, dawnBell);

  return { dayFactor, nightFactor, dawnSunsetFactor };
}

function createNoiseBuffer(
  ctx: AudioContext,
  seconds: number,
  kind: 'pink' | 'brown'
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (kind === 'brown') {
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = Math.max(-1, Math.min(1, lastOut * 3.4));
    }
  } else {
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      data[i] = Math.max(-1, Math.min(1, pink * 0.11));
    }
  }

  const fadeSamples = Math.min(2048, Math.floor(length * 0.05));
  for (let i = 0; i < fadeSamples; i++) {
    const t = i / fadeSamples;
    data[i] = data[i] * t + data[length - fadeSamples + i] * (1 - t);
  }

  return buffer;
}

function scheduleTimer(session: AmbienceSession, fn: () => void, ms: number): void {
  if (session.stopped) return;
  const id = window.setTimeout(() => {
    session.timers = session.timers.filter((t) => t !== id);
    fn();
  }, ms);
  session.timers.push(id);
}

/**
 * Relaxing distant night crickets:
 * Uses a soft low-passed warm sine (~2.8–3.2 kHz), gentle 35ms swells, low gain,
 * soft stereo distance panning, and calm 1.5s–3.2s breathing rests between chirps.
 */
function scheduleRelaxingCricket(session: AmbienceSession): void {
  if (session.stopped) return;
  const { ctx, cricketsWarmFilter } = session;

  if (ctx.state === 'running' && currentSettings.layers.crickets > 0.01) {
    const now = ctx.currentTime + 0.03;
    const baseFreq = 2850 + Math.random() * 420;
    const trillCount = Math.random() > 0.45 ? 3 : 2;
    const trillStep = 0.085;
    const pan = Math.random() * 1.1 - 0.55;

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.0001, now);

    let dest: AudioNode = cricketsWarmFilter;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, now);
      panner.connect(cricketsWarmFilter);
      dest = panner;
    }

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);

    const peak = 0.012 + Math.random() * 0.007;
    for (let i = 0; i < trillCount; i++) {
      const t0 = now + i * trillStep;
      envGain.gain.setValueAtTime(0.0001, t0);
      envGain.gain.exponentialRampToValueAtTime(peak, t0 + 0.024);
      envGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.072);
    }

    const stopAt = now + trillCount * trillStep + 0.08;
    osc.connect(envGain);
    envGain.connect(dest);
    osc.start(now);
    osc.stop(stopAt);
  }

  const nextDelayMs = 1350 + Math.random() * 1850;
  scheduleTimer(session, () => scheduleRelaxingCricket(session), nextDelayMs);
}

/**
 * Soft nocturnal stream water droplets (now controlled independently via waterDroplets layer)
 */
function scheduleWaterDroplet(session: AmbienceSession): void {
  if (session.stopped) return;
  const { ctx, layerGains } = session;

  if (ctx.state === 'running' && currentSettings.layers.waterDroplets > 0.01) {
    const now = ctx.currentTime + 0.02;
    const startFreq = 580 + Math.random() * 380;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.45, now + 0.09);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.014, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(layerGains.waterDroplets);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  scheduleTimer(session, () => scheduleWaterDroplet(session), 850 + Math.random() * 1650);
}

/**
 * Gentle cozy campfire wooden ember crackles (controlled independently via campfireCrackles)
 */
function scheduleCampfireCrackle(session: AmbienceSession): void {
  if (session.stopped) return;
  const { ctx, layerGains } = session;

  if (ctx.state === 'running' && currentSettings.layers.campfireCrackles > 0.01) {
    const now = ctx.currentTime + 0.01;
    const dur = 0.035;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      const env = Math.pow(1 - i / ch.length, 3);
      ch[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520 + Math.random() * 520, now);
    filter.Q.setValueAtTime(2.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.03 + Math.random() * 0.035, now);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(layerGains.campfireCrackles);
    src.start(now);
  }

  scheduleTimer(session, () => scheduleCampfireCrackle(session), 320 + Math.random() * 1150);
}

const NIGHT_WOODLAND_NOTES = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33]; // D major pentatonic
const DAY_BRIGHT_NOTES = [369.99, 440.0, 493.88, 587.33, 659.25, 739.99]; // Sunlit upper D major
const SINGING_BOWL_NOTES = [220.0, 293.66, 329.63, 440.0, 587.33, 659.25];

function scheduleNatureMelodies(session: AmbienceSession): void {
  if (session.stopped) return;
  const { ctx, layerGains } = session;

  if (ctx.state === 'running' && currentSettings.layers.natureMelodies > 0.01) {
    const now = ctx.currentTime + 0.04;
    const { dayFactor } = getDayNightAudioFactors(currentDayNightProgress);
    const palette = dayFactor >= 0.55 ? DAY_BRIGHT_NOTES : NIGHT_WOODLAND_NOTES;
    const freq = palette[Math.floor(Math.random() * palette.length)];

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(dayFactor >= 0.55 ? 1420 : 880, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(dayFactor >= 0.55 ? 0.038 : 0.044, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(layerGains.natureMelodies);
    osc.start(now);
    osc.stop(now + 3.3);
  }

  scheduleTimer(session, () => scheduleNatureMelodies(session), 2300 + Math.random() * 2200);
}

/**
 * Soft distant daytime/dawn alpine birds (now controlled independently via songbirds layer)
 */
function scheduleAlpineSongbird(session: AmbienceSession): void {
  if (session.stopped) return;
  const { ctx, layerGains } = session;
  const { dayFactor, dawnSunsetFactor } = getDayNightAudioFactors(currentDayNightProgress);
  const birdActivity = currentSettings.altitudeAdaptive
    ? Math.max(dayFactor, dawnSunsetFactor * 0.75)
    : 1;

  if (
    ctx.state === 'running' &&
    birdActivity > 0.2 &&
    currentSettings.layers.songbirds > 0.01
  ) {
    const now = ctx.currentTime + 0.04;
    const chirpCount = Math.random() > 0.5 ? 2 : 1;
    const baseFreq = 1650 + Math.random() * 480;

    for (let i = 0; i < chirpCount; i++) {
      const t0 = now + i * 0.19;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(
        baseFreq * (1.14 + Math.random() * 0.12),
        t0 + 0.08
      );

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, t0);

      const peak = 0.0085 * birdActivity;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(layerGains.songbirds);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    }
  }

  scheduleTimer(session, () => scheduleAlpineSongbird(session), 3200 + Math.random() * 3800);
}

function scheduleSingingBowl(session: AmbienceSession): void {
  if (session.stopped) return;
  const { ctx, layerGains } = session;

  if (ctx.state === 'running' && currentSettings.layers.bowlsAndChimes > 0.01) {
    const now = ctx.currentTime + 0.05;
    const baseFreq = SINGING_BOWL_NOTES[Math.floor(Math.random() * SINGING_BOWL_NOTES.length)];

    [
      { f: baseFreq, peak: 0.028, decay: 4.5 },
      { f: baseFreq * 2.002, peak: 0.01, decay: 3.4 },
    ].forEach(({ f, peak, decay }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

      osc.connect(gain);
      gain.connect(layerGains.bowlsAndChimes);
      osc.start(now);
      osc.stop(now + decay + 0.1);
    });
  }

  scheduleTimer(session, () => scheduleSingingBowl(session), 3400 + Math.random() * 2800);
}

function applyMix(session: AmbienceSession, progress: number, immediate = false): void {
  const clamped = Math.max(0, Math.min(1, progress));
  currentAltitudeProgress = clamped;

  const { masterVolume, altitudeAdaptive, layers } = currentSettings;
  const { dayFactor, nightFactor, dawnSunsetFactor } = getDayNightAudioFactors(
    currentDayNightProgress
  );

  // Altitude multipliers when altitudeAdaptive is enabled
  const lowerCampFactor = altitudeAdaptive
    ? clamped <= 0.25
      ? 1
      : clamped >= 0.72
      ? 0.12
      : 1 - ((clamped - 0.25) / 0.47) * 0.88
    : 1;

  const musicAndRainFactor = altitudeAdaptive ? Math.max(0.42, 1 - clamped * 0.42) : 1;

  const highWindFactor = altitudeAdaptive
    ? clamped <= 0.12
      ? 0.08
      : Math.min(1, 0.08 + Math.pow((clamped - 0.12) / 0.88, 1.05) * 0.92)
    : 1;

  const summitBowlsFactor = altitudeAdaptive ? 0.42 + clamped * 0.58 : 1;

  // Time-of-day crossfade weights when altitudeAdaptive is on; direct manual control when off
  const cricketTimeFactor = altitudeAdaptive
    ? Math.min(1, Math.pow(nightFactor, 1.2) + dawnSunsetFactor * 0.22)
    : 1;
  const campfireTimeFactor = altitudeAdaptive
    ? 0.18 + 0.82 * Math.min(1, nightFactor + dawnSunsetFactor * 0.65)
    : 1;
  const rainDayNightFactor = altitudeAdaptive ? 0.78 + 0.22 * dayFactor : 1;
  const bowlTimeFactor = altitudeAdaptive ? 0.7 + 0.3 * Math.max(nightFactor, dawnSunsetFactor) : 1;
  const songbirdTimeFactor = altitudeAdaptive
    ? Math.max(0.15, Math.max(dayFactor, dawnSunsetFactor * 0.75))
    : 1;

  const targets: Record<AmbienceLayerKey, number> = {
    musicPad: layers.musicPad * musicAndRainFactor,
    natureMelodies: layers.natureMelodies * musicAndRainFactor,
    bowlsAndChimes: layers.bowlsAndChimes * summitBowlsFactor * bowlTimeFactor,
    songbirds: layers.songbirds * lowerCampFactor * songbirdTimeFactor,
    rainAndStream: layers.rainAndStream * musicAndRainFactor * rainDayNightFactor,
    waterDroplets: layers.waterDroplets * lowerCampFactor * rainDayNightFactor,
    campfireHearth: layers.campfireHearth * lowerCampFactor * campfireTimeFactor,
    campfireCrackles: layers.campfireCrackles * lowerCampFactor * campfireTimeFactor,
    crickets: layers.crickets * lowerCampFactor * cricketTimeFactor,
    alpineWind: layers.alpineWind * highWindFactor,
    windGusts: layers.windGusts * highWindFactor,
  };

  const now = session.ctx.currentTime;
  const masterTarget = masterVolume <= 0.001 ? 0 : Math.max(0.0001, masterVolume * 0.82);
  // Brighter harmonic pad in daylight (~940Hz), warmer soothing nocturnal pad at night (~450Hz)
  const padFreqTarget = 450 + dayFactor * 490 + dawnSunsetFactor * 160;

  if (immediate) {
    session.masterGain.gain.setValueAtTime(masterTarget, now);
    session.padFilter.frequency.setValueAtTime(padFreqTarget, now);
    (Object.keys(targets) as AmbienceLayerKey[]).forEach((k) => {
      session.layerGains[k].gain.setValueAtTime(targets[k], now);
    });
  } else {
    session.masterGain.gain.setTargetAtTime(masterTarget, now, 0.25);
    session.padFilter.frequency.setTargetAtTime(padFreqTarget, now, 1.0);
    (Object.keys(targets) as AmbienceLayerKey[]).forEach((k) => {
      session.layerGains[k].gain.setTargetAtTime(targets[k], now, 0.3);
    });
  }
}

export function startMountainAmbience(initialProgress = 0, initialDayNightProgress?: number): void {
  if (typeof window === 'undefined') return;
  if (typeof initialDayNightProgress === 'number') {
    currentDayNightProgress = ((initialDayNightProgress % 1) + 1) % 1;
  }
  if (isQuizSoundMuted() || !isMountainAmbienceEnabled()) return;

  if (activeSession && !activeSession.stopped) {
    if (activeSession.ctx.state === 'suspended') {
      void activeSession.ctx.resume().catch(() => {});
    }
    applyMix(activeSession, initialProgress, false);
    return;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  masterGain.connect(ctx.destination);

  const layerGains: Record<AmbienceLayerKey, GainNode> = {
    musicPad: ctx.createGain(),
    natureMelodies: ctx.createGain(),
    bowlsAndChimes: ctx.createGain(),
    songbirds: ctx.createGain(),
    rainAndStream: ctx.createGain(),
    waterDroplets: ctx.createGain(),
    campfireHearth: ctx.createGain(),
    campfireCrackles: ctx.createGain(),
    crickets: ctx.createGain(),
    alpineWind: ctx.createGain(),
    windGusts: ctx.createGain(),
  };

  (Object.values(layerGains) as GainNode[]).forEach((g) => g.connect(masterGain));

  // Warm lowpass dedicated to smoothing crickets so they feel gentle & soothing
  const cricketsWarmFilter = ctx.createBiquadFilter();
  cricketsWarmFilter.type = 'lowpass';
  cricketsWarmFilter.frequency.setValueAtTime(3400, ctx.currentTime);
  cricketsWarmFilter.connect(layerGains.crickets);

  const droneOscs: OscillatorNode[] = [];
  const lfoOscs: OscillatorNode[] = [];
  const noiseSources: AudioBufferSourceNode[] = [];

  // 1. Night & Day Music Warm Ambient Pad (D3 + A3 + F#4 + C#5)
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.setValueAtTime(520, ctx.currentTime);
  padFilter.connect(layerGains.musicPad);

  [
    { freq: 146.83, amp: 0.032 },
    { freq: 220.0, amp: 0.022 },
    { freq: 369.99, amp: 0.011 },
    { freq: 554.37, amp: 0.005 },
  ].forEach(({ freq, amp }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    g.gain.setValueAtTime(amp, ctx.currentTime);
    osc.connect(g);
    g.connect(padFilter);
    osc.start();
    droneOscs.push(osc);
  });

  // 2. Gentle Rain & Brook Continuous Layer
  const pinkNoiseBuffer = createNoiseBuffer(ctx, 5.0, 'pink');
  const brownNoiseBuffer = createNoiseBuffer(ctx, 4.5, 'brown');

  const rainSrc = ctx.createBufferSource();
  rainSrc.buffer = pinkNoiseBuffer;
  rainSrc.loop = true;
  const rainHp = ctx.createBiquadFilter();
  rainHp.type = 'highpass';
  rainHp.frequency.setValueAtTime(160, ctx.currentTime);
  const rainLp = ctx.createBiquadFilter();
  rainLp.type = 'lowpass';
  rainLp.frequency.setValueAtTime(1020, ctx.currentTime);
  const rainGain = ctx.createGain();
  rainGain.gain.setValueAtTime(0.11, ctx.currentTime);
  rainSrc.connect(rainHp);
  rainHp.connect(rainLp);
  rainLp.connect(rainGain);
  rainGain.connect(layerGains.rainAndStream);
  rainSrc.start();
  noiseSources.push(rainSrc);

  // 3. Cozy Campfire Warm Hearth Glow
  const fireSrc = ctx.createBufferSource();
  fireSrc.buffer = brownNoiseBuffer;
  fireSrc.loop = true;
  const fireLp = ctx.createBiquadFilter();
  fireLp.type = 'lowpass';
  fireLp.frequency.setValueAtTime(220, ctx.currentTime);
  const fireGain = ctx.createGain();
  fireGain.gain.setValueAtTime(0.12, ctx.currentTime);
  fireSrc.connect(fireLp);
  fireLp.connect(fireGain);
  fireGain.connect(layerGains.campfireHearth);
  fireSrc.start();
  noiseSources.push(fireSrc);

  // 4. Cold Mountain Breeze (deep non-harsh low breeze)
  const galeSrc = ctx.createBufferSource();
  galeSrc.buffer = brownNoiseBuffer;
  galeSrc.loop = true;
  const galeLp = ctx.createBiquadFilter();
  galeLp.type = 'lowpass';
  galeLp.frequency.setValueAtTime(175, ctx.currentTime);
  const galeGain = ctx.createGain();
  galeGain.gain.setValueAtTime(0.22, ctx.currentTime);
  galeSrc.connect(galeLp);
  galeLp.connect(galeGain);
  galeGain.connect(layerGains.alpineWind);
  galeSrc.start();
  noiseSources.push(galeSrc);

  // 5. High-Peak Wind Gusts (smoothed, independent layer)
  const howlSrc = ctx.createBufferSource();
  howlSrc.buffer = pinkNoiseBuffer;
  howlSrc.loop = true;
  const howlBp = ctx.createBiquadFilter();
  howlBp.type = 'bandpass';
  howlBp.frequency.setValueAtTime(520, ctx.currentTime);
  howlBp.Q.setValueAtTime(2.2, ctx.currentTime);
  const howlGain = ctx.createGain();
  howlGain.gain.setValueAtTime(0.11, ctx.currentTime);

  const howlFreqLfo = ctx.createOscillator();
  const howlFreqLfoGain = ctx.createGain();
  howlFreqLfo.frequency.setValueAtTime(0.11, ctx.currentTime);
  howlFreqLfoGain.gain.setValueAtTime(140, ctx.currentTime);
  howlFreqLfo.connect(howlFreqLfoGain);
  howlFreqLfoGain.connect(howlBp.frequency);
  howlFreqLfo.start();
  lfoOscs.push(howlFreqLfo);

  const gustLfo = ctx.createOscillator();
  const gustLfoGain = ctx.createGain();
  gustLfo.frequency.setValueAtTime(0.085, ctx.currentTime);
  gustLfoGain.gain.setValueAtTime(0.055, ctx.currentTime);
  gustLfo.connect(gustLfoGain);
  gustLfoGain.connect(howlGain.gain);
  gustLfo.start();
  lfoOscs.push(gustLfo);

  howlSrc.connect(howlBp);
  howlBp.connect(howlGain);
  howlGain.connect(layerGains.windGusts);
  howlSrc.start();
  noiseSources.push(howlSrc);

  const breezeSrc = ctx.createBufferSource();
  breezeSrc.buffer = pinkNoiseBuffer;
  breezeSrc.loop = true;
  const breezeBp = ctx.createBiquadFilter();
  breezeBp.type = 'bandpass';
  breezeBp.frequency.setValueAtTime(980, ctx.currentTime);
  breezeBp.Q.setValueAtTime(2.4, ctx.currentTime);
  const breezeGain = ctx.createGain();
  breezeGain.gain.setValueAtTime(0.04, ctx.currentTime);

  const breezeLfo = ctx.createOscillator();
  const breezeLfoGain = ctx.createGain();
  breezeLfo.frequency.setValueAtTime(0.07, ctx.currentTime);
  breezeLfoGain.gain.setValueAtTime(210, ctx.currentTime);
  breezeLfo.connect(breezeLfoGain);
  breezeLfoGain.connect(breezeBp.frequency);
  breezeLfo.start();
  lfoOscs.push(breezeLfo);

  breezeSrc.connect(breezeBp);
  breezeBp.connect(breezeGain);
  breezeGain.connect(layerGains.windGusts);
  breezeSrc.start();
  noiseSources.push(breezeSrc);

  const session: AmbienceSession = {
    ctx,
    masterGain,
    layerGains,
    cricketsWarmFilter,
    padFilter,
    droneOscs,
    lfoOscs,
    noiseSources,
    timers: [],
    stopped: false,
  };

  activeSession = session;
  applyMix(session, initialProgress, false);

  scheduleTimer(session, () => scheduleRelaxingCricket(session), 600);
  scheduleTimer(session, () => scheduleWaterDroplet(session), 950);
  scheduleTimer(session, () => scheduleCampfireCrackle(session), 500);
  scheduleTimer(session, () => scheduleNatureMelodies(session), 1100);
  scheduleTimer(session, () => scheduleSingingBowl(session), 1800);
  scheduleTimer(session, () => scheduleAlpineSongbird(session), 1500);
}

export function updateMountainAmbienceAltitude(progress: number): void {
  currentAltitudeProgress = Math.max(0, Math.min(1, progress));
  if (activeSession && !activeSession.stopped) {
    applyMix(activeSession, currentAltitudeProgress, false);
  }
}

export function updateMountainAmbienceTimeOfDay(cycleProgress: number): void {
  currentDayNightProgress = ((cycleProgress % 1) + 1) % 1;
  if (activeSession && !activeSession.stopped) {
    applyMix(activeSession, currentAltitudeProgress, false);
  }
}

export function stopMountainAmbience(): void {
  const session = activeSession;
  if (!session) return;
  activeSession = null;
  session.stopped = true;

  session.timers.forEach((id) => window.clearTimeout(id));
  session.timers = [];

  try {
    const now = session.ctx.currentTime;
    session.masterGain.gain.cancelScheduledValues(now);
    session.masterGain.gain.setValueAtTime(Math.max(0.0001, session.masterGain.gain.value), now);
    session.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
  } catch {
    // ignore ramp error
  }

  window.setTimeout(() => {
    try {
      session.droneOscs.forEach((o) => o.stop());
      session.lfoOscs.forEach((o) => o.stop());
      session.noiseSources.forEach((s) => s.stop());
      void session.ctx.close();
    } catch {
      // ignore close error
    }
  }, 350);
}
