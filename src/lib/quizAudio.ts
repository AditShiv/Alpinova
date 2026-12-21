/**
 * Quiz Sound Effects Engine for SummitPath
 * Uses Web Audio API for zero-latency, offline-capable synthesized sound effects
 * for correct answers and wrong answers.
 */

let sfxAudioCtx: AudioContext | null = null;
const SOUND_PREF_KEY = 'summitpath_quiz_sfx_muted';
const SFX_SETTINGS_KEY = 'summitpath_quiz_sfx_settings_v1';

export type QuizSfxKey =
  | 'correct'
  | 'wrong'
  | 'coins'
  | 'hint'
  | 'flashlight'
  | 'disasters'
  | 'cutscenes'
  | 'powerups';

export interface QuizSfxMeta {
  key: QuizSfxKey;
  label: string;
  description: string;
}

export const MOUNTAIN_CLIMB_SFX_META: QuizSfxMeta[] = [
  {
    key: 'correct',
    label: 'Correct Answer Chime',
    description: 'Uplifting chord when you clear a step',
  },
  {
    key: 'wrong',
    label: 'Wrong Answer Tone',
    description: 'Gentle warning cue on missed answers',
  },
  {
    key: 'coins',
    label: 'Trail Coins Earned',
    description: 'Crisp coin chime for rewards',
  },
  {
    key: 'hint',
    label: 'Hint Unlock Chime',
    description: 'Crystalline chime when revealing an AI hint',
  },
  {
    key: 'flashlight',
    label: 'Flashlight Clicks & Blackout',
    description: 'Day Time Climb beam ticks & nightfall sputter',
  },
  {
    key: 'disasters',
    label: 'Mountain Disasters',
    description: 'Landslide, quake, acid rain & blizzard alerts',
  },
  {
    key: 'cutscenes',
    label: 'Cutscenes & Summit Fanfare',
    description: 'Sunrise intro, nightfall & heroic summit score',
  },
];

export interface QuizSfxSettings {
  masterVolume: number;
  channels: Record<QuizSfxKey, number>;
}

export const DEFAULT_SFX_SETTINGS: QuizSfxSettings = {
  masterVolume: 0.85,
  channels: {
    correct: 0.9,
    wrong: 0.85,
    coins: 0.85,
    hint: 0.85,
    flashlight: 0.75,
    disasters: 0.8,
    cutscenes: 0.9,
    powerups: 0.85,
  },
};

function clamp01(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(0, Math.min(1, val));
}

export function loadQuizSfxSettings(): QuizSfxSettings {
  const fallback: QuizSfxSettings = {
    masterVolume: DEFAULT_SFX_SETTINGS.masterVolume,
    channels: { ...DEFAULT_SFX_SETTINGS.channels },
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(SFX_SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<QuizSfxSettings>;
    const ch = (parsed.channels || {}) as Partial<Record<QuizSfxKey, number>>;
    return {
      masterVolume: clamp01(parsed.masterVolume, DEFAULT_SFX_SETTINGS.masterVolume),
      channels: {
        correct: clamp01(ch.correct, DEFAULT_SFX_SETTINGS.channels.correct),
        wrong: clamp01(ch.wrong, DEFAULT_SFX_SETTINGS.channels.wrong),
        coins: clamp01(ch.coins, DEFAULT_SFX_SETTINGS.channels.coins),
        hint: clamp01(ch.hint, DEFAULT_SFX_SETTINGS.channels.hint),
        flashlight: clamp01(ch.flashlight, DEFAULT_SFX_SETTINGS.channels.flashlight),
        disasters: clamp01(ch.disasters, DEFAULT_SFX_SETTINGS.channels.disasters),
        cutscenes: clamp01(ch.cutscenes, DEFAULT_SFX_SETTINGS.channels.cutscenes),
        powerups: clamp01(ch.powerups, DEFAULT_SFX_SETTINGS.channels.powerups),
      },
    };
  } catch {
    return fallback;
  }
}

let cachedSfxSettings: QuizSfxSettings = loadQuizSfxSettings();

export function saveQuizSfxSettings(settings: QuizSfxSettings): void {
  cachedSfxSettings = {
    masterVolume: clamp01(settings.masterVolume, DEFAULT_SFX_SETTINGS.masterVolume),
    channels: {
      correct: clamp01(settings.channels.correct, DEFAULT_SFX_SETTINGS.channels.correct),
      wrong: clamp01(settings.channels.wrong, DEFAULT_SFX_SETTINGS.channels.wrong),
      coins: clamp01(settings.channels.coins, DEFAULT_SFX_SETTINGS.channels.coins),
      hint: clamp01(settings.channels.hint, DEFAULT_SFX_SETTINGS.channels.hint),
      flashlight: clamp01(settings.channels.flashlight, DEFAULT_SFX_SETTINGS.channels.flashlight),
      disasters: clamp01(settings.channels.disasters, DEFAULT_SFX_SETTINGS.channels.disasters),
      cutscenes: clamp01(settings.channels.cutscenes, DEFAULT_SFX_SETTINGS.channels.cutscenes),
      powerups: clamp01(settings.channels.powerups, DEFAULT_SFX_SETTINGS.channels.powerups),
    },
  };
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SFX_SETTINGS_KEY, JSON.stringify(cachedSfxSettings));
    window.dispatchEvent(
      new CustomEvent('summitpath-quiz-sfx-settings-change', { detail: cachedSfxSettings })
    );
  } catch {
    // ignore storage errors
  }
}

function getSfxGainScale(key: QuizSfxKey): number {
  if (isQuizSoundMuted()) return 0;
  return cachedSfxSettings.masterVolume * (cachedSfxSettings.channels[key] ?? 1);
}

function getSfxAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sfxAudioCtx || sfxAudioCtx.state === 'closed') {
    sfxAudioCtx = new AudioCtx();
  }
  if (sfxAudioCtx.state === 'suspended') {
    void sfxAudioCtx.resume().catch(() => {});
  }
  return sfxAudioCtx;
}

export function isQuizSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SOUND_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setQuizSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, muted ? 'true' : 'false');
    window.dispatchEvent(
      new CustomEvent('summitpath-quiz-sfx-change', { detail: { muted } })
    );
  } catch {
    // ignore storage errors
  }
}

/**
 * Plays an uplifting, crisp celebratory arpeggio chime for correct answers.
 * Optionally elevates pitch slightly for multi-answer streaks/combos.
 */
export function playCorrectSound(combo = 0): void {
  const scale = getSfxGainScale('correct');
  if (scale <= 0.002) return;
  const ctx = getSfxAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Semitone multiplier for combo (max 4 semitones up)
  const semitones = Math.min(4, Math.max(0, combo));
  const pitchMult = Math.pow(2, semitones / 12);

  // Ascending cheerful major chord notes: C5, E5, G5, C6
  const notes = [
    { freq: 523.25 * pitchMult, start: 0.0, dur: 0.18 },
    { freq: 659.25 * pitchMult, start: 0.07, dur: 0.22 },
    { freq: 783.99 * pitchMult, start: 0.14, dur: 0.26 },
    { freq: 1046.50 * pitchMult, start: 0.21, dur: 0.45 },
  ];

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.28 * scale, now);
  masterGain.connect(ctx.destination);

  notes.forEach(({ freq, start, dur }) => {
    const osc = ctx.createOscillator();
    const noteGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + start);

    // Warm harmonics layer
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now + start);

    const startTime = now + start;
    const endTime = startTime + dur;

    // Envelope
    noteGain.gain.setValueAtTime(0.001, startTime);
    noteGain.gain.exponentialRampToValueAtTime(0.35, startTime + 0.02);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    overtoneGain.gain.setValueAtTime(0.001, startTime);
    overtoneGain.gain.exponentialRampToValueAtTime(0.08, startTime + 0.02);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc.connect(noteGain);
    overtone.connect(overtoneGain);
    noteGain.connect(masterGain);
    overtoneGain.connect(masterGain);

    osc.start(startTime);
    osc.stop(endTime);
    overtone.start(startTime);
    overtone.stop(endTime);
  });
}

/**
 * Plays a gentle, encouraging "uh-oh" descending tone for incorrect answers.
 * Clear feedback without being harsh or punishing.
 */
export function playWrongSound(): void {
  const scale = getSfxGainScale('wrong');
  if (scale <= 0.002) return;
  const ctx = getSfxAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.24 * scale, now);
  masterGain.connect(ctx.destination);

  // Soft low-pass filter to keep sound warm and rounded
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(650, now);
  filter.connect(masterGain);

  // Two descending notes: Eb4 -> Db4
  const steps = [
    { startFreq: 311.13, endFreq: 277.18, start: 0.0, dur: 0.16 },
    { startFreq: 246.94, endFreq: 196.00, start: 0.12, dur: 0.32 },
  ];

  steps.forEach(({ startFreq, endFreq, start, dur }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    const startTime = now + start;
    const endTime = startTime + dur;

    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, endTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.32, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc.connect(gain);
    gain.connect(filter);

    osc.start(startTime);
    osc.stop(endTime);
  });
}

export interface HeroicScoreHandle {
  stop: () => void;
}

/**
 * Plays a dramatic, multi-act heroic orchestral score (timpani impacts, sweeping French-horn brass,
 * warm alpine string pads, and shimmering chimes with mountain reverb tail) synced to the Summit Cutscene.
 * Respects mute state and returns a clean stop() handle if the user skips early.
 */
export function startSummitHeroicScore(): HeroicScoreHandle {
  const noop: HeroicScoreHandle = { stop: () => {} };
  const scale = getSfxGainScale('cutscenes');
  if (scale <= 0.002) return noop;
  const ctx = getSfxAudioContext();
  if (!ctx) return noop;

  const now = ctx.currentTime + 0.02;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.001, now);
  masterGain.gain.linearRampToValueAtTime(0.36 * scale, now + 0.12);
  masterGain.connect(ctx.destination);

  // Mountain valley echo bus (gentle stereo-like delay feedback through lowpass)
  const echoIn = ctx.createGain();
  echoIn.gain.setValueAtTime(0.32, now);
  const delayA = ctx.createDelay(1.0);
  delayA.delayTime.setValueAtTime(0.24, now);
  const delayB = ctx.createDelay(1.0);
  delayB.delayTime.setValueAtTime(0.41, now);
  const echoFilter = ctx.createBiquadFilter();
  echoFilter.type = 'lowpass';
  echoFilter.frequency.setValueAtTime(1600, now);
  const feedback = ctx.createGain();
  feedback.gain.setValueAtTime(0.26, now);

  echoIn.connect(delayA);
  delayA.connect(echoFilter);
  echoFilter.connect(masterGain);
  echoFilter.connect(delayB);
  delayB.connect(feedback);
  feedback.connect(delayA);
  delayB.connect(masterGain);

  const activeNodes: Array<{ stop: (when?: number) => void }> = [];
  let stopped = false;

  const trackOsc = (osc: AudioScheduledSourceNode, startT: number, stopT: number) => {
    activeNodes.push(osc);
    osc.start(startT);
    osc.stop(stopT);
  };

  // Helper: Deep Timpani / War Drum Impact
  const playTimpani = (timeOffset: number, pitchStart: number, pitchEnd: number, gainPeak: number, dur = 0.65) => {
    const t0 = now + timeOffset;
    const t1 = t0 + dur;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitchStart, t0);
    osc.frequency.exponentialRampToValueAtTime(pitchEnd, t0 + 0.16);

    const punch = ctx.createOscillator();
    const pg = ctx.createGain();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(pitchStart * 1.45, t0);
    punch.frequency.exponentialRampToValueAtTime(pitchEnd * 0.9, t0 + 0.09);

    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t1);

    pg.gain.setValueAtTime(0.001, t0);
    pg.gain.linearRampToValueAtTime(gainPeak * 0.55, t0 + 0.01);
    pg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);

    osc.connect(g);
    punch.connect(pg);
    g.connect(masterGain);
    g.connect(echoIn);
    pg.connect(masterGain);

    trackOsc(osc, t0, t1);
    trackOsc(punch, t0, t0 + 0.16);
  };

  // Helper: Lush Heroic Brass Horn (Dual detuned sawtooth -> swept warm low-pass filter)
  const playBrass = (freq: number, timeOffset: number, dur: number, amp: number, bright = 2400) => {
    const t0 = now + timeOffset;
    const t1 = t0 + dur;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.4, t0);
    filter.frequency.setValueAtTime(Math.max(260, freq * 1.4), t0);
    filter.frequency.exponentialRampToValueAtTime(bright, t0 + Math.min(0.16, dur * 0.35));
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.1), t1);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(amp, t0 + 0.065);
    g.gain.setValueAtTime(amp * 0.86, Math.max(t0 + 0.08, t1 - 0.14));
    g.gain.exponentialRampToValueAtTime(0.0001, t1);

    filter.connect(g);
    g.connect(masterGain);
    g.connect(echoIn);

    [-5, 5].forEach((cents) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t0);
      osc.detune.setValueAtTime(cents, t0);
      osc.connect(filter);
      trackOsc(osc, t0, t1);
    });
  };

  // Helper: Soaring Symphonic String Pad
  const playStringPad = (freqs: number[], timeOffset: number, dur: number, amp: number) => {
    const t0 = now + timeOffset;
    const t1 = t0 + dur;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, t0);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(amp, t0 + 0.32);
    g.gain.setValueAtTime(amp * 0.9, Math.max(t0 + 0.35, t1 - 0.45));
    g.gain.exponentialRampToValueAtTime(0.0001, t1);

    filter.connect(g);
    g.connect(masterGain);
    g.connect(echoIn);

    freqs.forEach((f) => {
      [-7, 7].forEach((cents) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t0);
        osc.detune.setValueAtTime(cents, t0);
        osc.connect(filter);
        trackOsc(osc, t0, t1);
      });
    });
  };

  // Helper: Shimmering Hero Bell / Chime Accent
  const playHeroBell = (freq: number, timeOffset: number, dur: number, amp: number) => {
    const t0 = now + timeOffset;
    const t1 = t0 + dur;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const g = ctx.createGain();
    const og = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, t0);

    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(amp, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t1);

    og.gain.setValueAtTime(0.001, t0);
    og.gain.linearRampToValueAtTime(amp * 0.28, t0 + 0.012);
    og.gain.exponentialRampToValueAtTime(0.0001, t1 * 0.99);

    osc.connect(g);
    overtone.connect(og);
    g.connect(masterGain);
    og.connect(masterGain);
    g.connect(echoIn);

    trackOsc(osc, t0, t1);
    trackOsc(overtone, t0, t1);
  };

  // === ACT I (0.0s – 2.25s): Storm Ascent & Building Tension ===
  // Driving timpani heartbeat building to the flag strike at 2.25s
  playTimpani(0.0, 120, 58, 0.42, 0.55);
  playTimpani(0.55, 125, 60, 0.44, 0.5);
  playTimpani(1.1, 132, 62, 0.5, 0.48);
  playTimpani(1.52, 138, 64, 0.52, 0.4);
  playTimpani(1.88, 146, 68, 0.58, 0.36);
  playTimpani(2.08, 154, 72, 0.62, 0.25);

  // Rising tension bass/strings (Bb2 -> C3 -> rising anticipation)
  playStringPad([116.54, 174.61, 233.08], 0.0, 1.35, 0.09);
  playStringPad([130.81, 196.0, 261.63], 1.15, 1.15, 0.12);
  playBrass(116.54, 0.05, 1.05, 0.14, 950);
  playBrass(130.81, 1.15, 1.08, 0.18, 1450);

  // === ACT II (2.25s – 5.25s): FLAG STRIKE & EPIC HEROIC FANFARE (D Major!) ===
  // Massive Impact Boom at 2.25s synced with Banner Plant!
  playTimpani(2.25, 168, 46, 0.85, 1.35);
  playTimpani(3.0, 130, 52, 0.55, 0.7);
  playTimpani(3.75, 138, 55, 0.62, 0.75);
  playTimpani(4.5, 146, 55, 0.68, 0.9);

  // Epic Blockbuster Chord Foundation: D -> Bb -> C -> D (bVI - bVII - I!)
  playStringPad([146.83, 220.0, 293.66, 369.99], 2.25, 1.65, 0.14); // D major radiant open
  playStringPad([116.54, 174.61, 233.08, 293.66], 3.75, 0.85, 0.14); // Bb major heroic lift
  playStringPad([130.81, 196.0, 261.63, 329.63], 4.5, 0.85, 0.15); // C major drive

  // Soaring French Horn / Brass Hero Melody
  playBrass(293.66, 2.25, 0.62, 0.26, 2600); // D4!
  playBrass(440.0, 2.75, 0.42, 0.24, 2800); // A4
  playBrass(392.0, 3.12, 0.36, 0.22, 2500); // G4
  playBrass(440.0, 3.45, 0.35, 0.24, 2700); // A4
  playBrass(587.33, 3.75, 0.72, 0.28, 3200); // D5 (over Bb chord - goosebump lift!)
  playBrass(659.25, 4.5, 0.72, 0.29, 3400); // E5 (over C chord!)

  // Sparkling high bells emphasizing the banner plant & sunrise rays
  playHeroBell(1174.66, 2.26, 0.95, 0.18); // D6
  playHeroBell(1479.98, 2.65, 0.85, 0.14); // F#6
  playHeroBell(1760.0, 3.75, 1.05, 0.16); // A6

  // === ACT III (5.25s – 9.4s): SUMMIT GLORY & TRIUMPHANT FINALE ===
  playTimpani(5.25, 170, 48, 0.85, 1.4);
  playTimpani(6.45, 130, 52, 0.5, 0.8);
  playTimpani(7.05, 165, 46, 0.78, 1.6);

  // Full D Major Climax Strings + Deep Bass Brass
  playStringPad([146.83, 220.0, 293.66, 369.99, 587.33], 5.25, 4.1, 0.16);
  playBrass(146.83, 5.25, 1.75, 0.22, 2100); // Low D3 horn pedal
  playBrass(220.0, 5.25, 1.75, 0.18, 2400); // A3 fifth harmony

  // Final Heroic Fanfare Phrase: F#5 -> E5 -> F#5 -> A5 -> D6!
  playBrass(739.99, 5.25, 1.05, 0.29, 3600); // F#5 glorious resolution!
  playBrass(659.25, 6.22, 0.42, 0.24, 3200); // E5
  playBrass(739.99, 6.62, 0.42, 0.26, 3500); // F#5
  playBrass(880.0, 7.05, 2.1, 0.28, 3800); // A5 soaring hold
  playBrass(587.33, 7.05, 2.1, 0.22, 2800); // D5 octave richness

  // Alpine Chime Crown Cascade
  playHeroBell(1174.66, 5.26, 1.4, 0.18); // D6
  playHeroBell(1479.98, 5.65, 1.4, 0.16); // F#6
  playHeroBell(1760.0, 6.1, 1.5, 0.16); // A6
  playHeroBell(2349.32, 7.05, 2.3, 0.17); // D7 crystal peak ring!

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      try {
        const stopAt = ctx.currentTime + 0.18;
        masterGain.gain.cancelScheduledValues(ctx.currentTime);
        masterGain.gain.setValueAtTime(masterGain.gain.value, ctx.currentTime);
        masterGain.gain.linearRampToValueAtTime(0.0001, stopAt);
        window.setTimeout(() => {
          activeNodes.forEach((n) => {
            try {
              n.stop();
            } catch {
              // ignore already stopped nodes
            }
          });
        }, 210);
      } catch {
        // ignore audio context cleanup errors
      }
    },
  };
}

/**
 * Plays a heroic summit victory score (backwards-compatible helper).
 */
export function playSummitFanfare(): void {
  void startSummitHeroicScore();
}

export type DisasterSfxType = 'landslide' | 'acid-rain' | 'earthquake' | 'blizzard';

/**
 * Plays an atmospheric hazard sound + low mountain rumble when a disaster strikes.
 */
export function playDisasterSound(type: DisasterSfxType): void {
  const scale = getSfxGainScale('disasters');
  if (scale <= 0.002) return;
  const ctx = getSfxAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.32 * scale, now);
  master.connect(ctx.destination);

  // Urgent warning interval (tritone / minor second pulse)
  const warnFreqs =
    type === 'earthquake'
      ? [185, 130]
      : type === 'acid-rain'
      ? [587.33, 415.3]
      : type === 'blizzard'
      ? [440, 311.13]
      : [277.18, 196];

  warnFreqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type === 'acid-rain' ? 'sawtooth' : 'triangle';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'acid-rain' ? 1400 : 850, now);

    const t0 = now + idx * 0.14;
    const t1 = t0 + 0.34;
    osc.frequency.setValueAtTime(f, t0);
    osc.frequency.exponentialRampToValueAtTime(f * 0.84, t1);

    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(0.28, t0 + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t1);

    osc.connect(filter);
    filter.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t1);
  });

  // Low geological / wind noise burst
  try {
    const dur = 0.75;
    const bufSize = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = type === 'blizzard' || type === 'acid-rain' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(
      type === 'earthquake' ? 140 : type === 'landslide' ? 240 : type === 'acid-rain' ? 1800 : 900,
      now
    );

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(type === 'earthquake' ? 0.55 : 0.34, now + 0.05);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(filter);
    filter.connect(ng);
    ng.connect(master);
    noise.start(now);
    noise.stop(now + dur);
  } catch {
    // ignore noise generation error
  }
}

/**
 * Tense sunrise survival cue for Day Time Climb intro ("all resources depleted — reach summit before night!").
 */
export function playSunriseUrgencySound(): void {
  const scale = getSfxGainScale('cutscenes');
  if (scale <= 0.002) return;
  const ctx = getSfxAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.02;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.26 * scale, now);
  master.connect(ctx.destination);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1250, now);
  filter.connect(master);

  // Tense rising horn call: A3 -> E4 -> F4 -> A4
  const notes = [
    { f: 220, t: 0, d: 0.45 },
    { f: 329.63, t: 0.35, d: 0.45 },
    { f: 349.23, t: 0.72, d: 0.5 },
    { f: 440, t: 1.15, d: 0.95 },
  ];

  notes.forEach(({ f, t, d }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f, now + t);

    g.gain.setValueAtTime(0.001, now + t);
    g.gain.linearRampToValueAtTime(0.24, now + t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t + d);

    osc.connect(g);
    g.connect(filter);
    osc.start(now + t);
    osc.stop(now + t + d);
  });
}

/**
 * Somber falling nightfall cue when Day Time Climb timer expires and climber is lost in darkness.
 */
export function playNightLostSound(): void {
  const scale = getSfxGainScale('cutscenes');
  if (scale <= 0.002) return;
  const ctx = getSfxAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.02;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.28 * scale, now);
  master.connect(ctx.destination);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(900, now);
  filter.frequency.exponentialRampToValueAtTime(220, now + 1.8);
  filter.connect(master);

  const notes = [
    { f: 293.66, t: 0, d: 0.48 },
    { f: 261.63, t: 0.42, d: 0.48 },
    { f: 220.0, t: 0.85, d: 0.55 },
    { f: 146.83, t: 1.32, d: 1.0 },
  ];

  notes.forEach(({ f, t, d }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, now + t);

    g.gain.setValueAtTime(0.001, now + t);
    g.gain.linearRampToValueAtTime(0.34, now + t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t + d);

    osc.connect(g);
    g.connect(filter);
    osc.start(now + t);
    osc.stop(now + t + d);
  });
}

/**
 * Bright, crisp coin chime when earning Trail Coins.
 */
export function playCoinSound(): void {
  const scale = getSfxGainScale('coins');
  if (scale <= 0.002) return;
  const ctx = getSfxAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.01;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.18 * scale, now);
  master.connect(ctx.destination);

  const notes = [
    { f: 987.77, t: 0, d: 0.1 }, // B5
    { f: 1318.51, t: 0.065, d: 0.24 }, // E6
  ];

  notes.forEach(({ f, t, d }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now + t);
    g.gain.setValueAtTime(0.001, now + t);
    g.gain.exponentialRampToValueAtTime(0.4, now + t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t + d);
    osc.connect(g);
    g.connect(master);
    osc.start(now + t);
    osc.stop(now + t + d);
  });
}

/**
 * Warm crystalline hint reveal tone when spending Trail Coins on a Hint.
 */
export function playHintSound(): void {
  const scale = getSfxGainScale('hint');
  if (scale <= 0.002) return;
  const ctx = getSfxAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.01;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.2 * scale, now);
  master.connect(ctx.destination);

  [659.25, 880, 1174.66].forEach((f, idx) => {
    const t = idx * 0.055;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, now + t);
    g.gain.setValueAtTime(0.001, now + t);
    g.gain.exponentialRampToValueAtTime(0.28, now + t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.25);
    osc.connect(g);
    g.connect(master);
    osc.start(now + t);
    osc.stop(now + t + 0.26);
  });
}

/**
 * Crisp subtle mechanical relay / filament tick when the flashlight blinks.
 */
export function playFlashlightClickSound(loud = false): void {
  const scale = getSfxGainScale('flashlight');
  if (scale <= 0.002) return;
  const ctx = getSfxAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.005;
  const master = ctx.createGain();
  master.gain.setValueAtTime((loud ? 0.16 : 0.065) * scale, now);
  master.connect(ctx.destination);

  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(loud ? 1650 : 1280, now);
  osc.frequency.exponentialRampToValueAtTime(280, now + 0.032);

  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(1, now + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

  osc.connect(g);
  g.connect(master);
  osc.start(now);
  osc.stop(now + 0.045);
}

/**
 * Rapid flashlight sputter blinks followed by power-off click and rising dark nightfall sting.
 */
export function playFlashlightPowerDownSequence(): void {
  const scale = getSfxGainScale('flashlight');
  if (scale <= 0.002) return;
  const ctx = getSfxAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.01;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.26 * scale, now);
  master.connect(ctx.destination);

  // Rapid dying electrical sputter ticks
  const ticks = [0.0, 0.16, 0.29, 0.44, 0.56, 0.72, 0.88, 1.08];
  ticks.forEach((offset, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = idx === ticks.length - 1 ? 'square' : 'triangle';
    const fStart = idx === ticks.length - 1 ? 420 : 1480 - idx * 90;
    osc.frequency.setValueAtTime(fStart, now + offset);
    osc.frequency.exponentialRampToValueAtTime(140, now + offset + 0.048);

    g.gain.setValueAtTime(0.001, now + offset);
    g.gain.linearRampToValueAtTime(idx === ticks.length - 1 ? 0.48 : 0.3, now + offset + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.055);

    osc.connect(g);
    g.connect(master);
    osc.start(now + offset);
    osc.stop(now + offset + 0.06);
  });

  // Low dying hum fading into pitch blackness
  const hum = ctx.createOscillator();
  const hg = ctx.createGain();
  hum.type = 'sawtooth';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(480, now);
  filter.frequency.exponentialRampToValueAtTime(95, now + 1.2);
  hum.frequency.setValueAtTime(145, now);
  hum.frequency.exponentialRampToValueAtTime(58, now + 1.25);

  hg.gain.setValueAtTime(0.001, now);
  hg.gain.linearRampToValueAtTime(0.18, now + 0.08);
  hg.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

  hum.connect(filter);
  filter.connect(hg);
  hg.connect(master);
  hum.start(now);
  hum.stop(now + 1.38);
}

/**
 * Atmospheric pre-dawn flashlight check -> urgent sunrise chord for Hard Day Time Climb start cutscene.
 */
export function playDawnFlashlightIntroSound(): void {
  const scale = getSfxGainScale('cutscenes');
  if (scale <= 0.002) return;
  const ctx = getSfxAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.02;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.24 * scale, now);
  master.connect(ctx.destination);

  // Beat 0: Two flashlight clicks in pre-dawn darkness
  [0.18, 0.62, 1.02].forEach((offset, idx) => {
    const click = ctx.createOscillator();
    const cg = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(1550 - idx * 140, now + offset);
    click.frequency.exponentialRampToValueAtTime(260, now + offset + 0.038);
    cg.gain.setValueAtTime(0.001, now + offset);
    cg.gain.linearRampToValueAtTime(0.32, now + offset + 0.005);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.045);
    click.connect(cg);
    cg.connect(master);
    click.start(now + offset);
    click.stop(now + offset + 0.05);
  });

  // Beat 1: Swelling golden sunrise chord (A3 -> E4 -> C#5 -> A5)
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(420, now + 1.35);
  filter.frequency.exponentialRampToValueAtTime(2200, now + 2.8);
  filter.connect(master);

  const chord = [
    { f: 220.0, t: 1.4, d: 1.9 },
    { f: 329.63, t: 1.55, d: 1.75 },
    { f: 440.0, t: 1.75, d: 1.6 },
    { f: 554.37, t: 1.95, d: 1.5 },
  ];

  chord.forEach(({ f, t, d }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f, now + t);
    g.gain.setValueAtTime(0.001, now + t);
    g.gain.linearRampToValueAtTime(0.18, now + t + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t + d);
    osc.connect(g);
    g.connect(filter);
    osc.start(now + t);
    osc.stop(now + t + d + 0.02);
  });
}

/**
 * Kinetic arcade power-up sound effect for the Chapter Quiz Arena game.
 */
export function playPowerUpSound(kind: 'sonar' | 'freeze' | 'surge' | 'shield' = 'surge'): void {
  const scale = getSfxGainScale('powerups');
  if (scale <= 0.002) return;
  const ctx = getSfxAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + 0.01;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.22 * scale, now);
  master.connect(ctx.destination);

  const sequence =
    kind === 'freeze'
      ? [1046.5, 880, 1318.51]
      : kind === 'sonar'
      ? [587.33, 880, 1174.66]
      : kind === 'shield'
      ? [392.0, 523.25, 783.99]
      : [440, 659.25, 880, 1318.51];

  sequence.forEach((freq, idx) => {
    const t = idx * 0.045;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = kind === 'freeze' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, now + t);
    g.gain.setValueAtTime(0.001, now + t);
    g.gain.linearRampToValueAtTime(0.32, now + t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.18);
    osc.connect(g);
    g.connect(master);
    osc.start(now + t);
    osc.stop(now + t + 0.2);
  });
}

/**
 * Plays a quick preview of an individual SFX channel at its current customized volume.
 */
export function previewQuizSfx(key: QuizSfxKey): void {
  switch (key) {
    case 'correct':
      playCorrectSound(1);
      break;
    case 'wrong':
      playWrongSound();
      break;
    case 'coins':
      playCoinSound();
      break;
    case 'hint':
      playHintSound();
      break;
    case 'flashlight':
      playFlashlightClickSound(true);
      break;
    case 'disasters':
      playDisasterSound('landslide');
      break;
    case 'cutscenes':
      playSunriseUrgencySound();
      break;
    case 'powerups':
      playPowerUpSound('surge');
      break;
  }
}
