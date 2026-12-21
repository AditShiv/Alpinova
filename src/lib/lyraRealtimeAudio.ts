export interface LyraTrack {
  id: string;
  title: string;
  subtitle: string;
  tempo: number; // BPM
  mood: string;
  tags: string[];
  description: string;
  rootFrequency: number;
}

export const LYRA_TRACKS: LyraTrack[] = [
  {
    id: 'lofi-chill',
    title: 'Lofi Mountain Study',
    subtitle: 'Warm jazz chords, vinyl crackle & slow hip-hop pulse',
    tempo: 74,
    mood: 'Relaxed & Cozy',
    tags: ['Lofi Beats', 'Warm Rhodes', 'Vinyl', '74 BPM'],
    description: 'Gentle 7th chord progressions designed to ease mental fatigue after intense quiz climbs.',
    rootFrequency: 130.81, // C3
  },
  {
    id: 'mountain-zen',
    title: 'Summit Sunrise Meditation',
    subtitle: 'Ethereal ambient pads, singing bowl & acoustic chimes',
    tempo: 60,
    mood: 'Peaceful & Expansive',
    tags: ['Ambient', 'Tibetan Bowl', 'Chimes', '60 BPM'],
    description: 'Drifting harmonic textures that evoke crisp morning air above the clouds.',
    rootFrequency: 146.83, // D3
  },
  {
    id: 'deep-focus',
    title: 'Deep Focus Alpha Waves',
    subtitle: '12Hz binaural frequency tones & hypnotic sub-bass',
    tempo: 65,
    mood: 'Deep Concentration',
    tags: ['Binaural', 'Alpha State', 'Focus Drone', '65 BPM'],
    description: 'Calibrated acoustic pulses that encourage alpha-brainwave relaxation and focus.',
    rootFrequency: 110.0, // A2
  },
  {
    id: 'peaceful-piano',
    title: 'Rainy Library Sanctuary',
    subtitle: 'Soft piano melodies, rainfall & warm fireplace crackle',
    tempo: 68,
    mood: 'Nostalgic & Reflective',
    tags: ['Piano Solos', 'Rain Backdrop', 'Fireplace', '68 BPM'],
    description: 'Quiet, reflective piano intervals that let your mind process and organize newly learned facts.',
    rootFrequency: 164.81, // E3
  },
  {
    id: 'synth-summit',
    title: 'Cosmic Summit Ridge',
    subtitle: 'Warm retro analog synth arpeggios & deep atmospheric reverb',
    tempo: 82,
    mood: 'Inspiring & Dreamy',
    tags: ['Synthwave', 'Analog Dream', 'Arpeggios', '82 BPM'],
    description: 'Gentle rhythmic arpeggios that re-energize your brain for the next climbing chapter.',
    rootFrequency: 174.61, // F3
  },
];

export interface AmbientLayerConfig {
  id: string;
  label: string;
  iconName: string;
  volume: number; // 0.0 to 1.0
  active: boolean;
}

// Chord scales (frequencies in Hz)
const CHORD_PALETTES: Record<string, number[][]> = {
  'lofi-chill': [
    [130.81, 164.81, 196.0, 246.94], // Cmaj7
    [110.0, 130.81, 164.81, 196.0],  // Am7
    [146.83, 174.61, 220.0, 261.63], // Dm7
    [98.0, 123.47, 146.83, 174.61],  // G7
  ],
  'mountain-zen': [
    [146.83, 220.0, 293.66, 369.99], // Dadd9
    [164.81, 246.94, 329.63, 392.0],  // Em9
    [174.61, 261.63, 349.23, 440.0],  // Fmaj7#11
    [196.0, 293.66, 392.0, 493.88],  // Gsus2
  ],
  'deep-focus': [
    [110.0, 164.81, 220.0, 277.18],  // A major add9
    [98.0, 146.83, 196.0, 246.94],   // G add9
    [87.31, 130.81, 174.61, 220.0],  // Fmaj7
    [98.0, 146.83, 196.0, 246.94],   // G
  ],
  'peaceful-piano': [
    [164.81, 207.65, 246.94, 311.13], // Emaj7
    [138.59, 174.61, 207.65, 277.18], // C#m9
    [146.83, 185.0, 220.0, 293.66],  // Dmaj7
    [123.47, 155.56, 185.0, 246.94], // Badd9
  ],
  'synth-summit': [
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 369.99], // G6
    [146.83, 174.61, 220.0, 261.63], // Dm7
    [130.81, 164.81, 196.0, 246.94], // Cmaj7
  ],
};

class LyraRealtimeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private isRunning = false;
  private currentTrackId = 'lofi-chill';
  private timerId: number | null = null;
  private step = 0;
  private chordIndex = 0;

  // Ambient Noise Generators
  private rainNode: AudioNode | null = null;
  private rainGain: GainNode | null = null;
  private vinylNode: AudioNode | null = null;
  private vinylGain: GainNode | null = null;
  private windNode: AudioNode | null = null;
  private windGain: GainNode | null = null;
  private fireNode: AudioNode | null = null;
  private fireGain: GainNode | null = null;

  private beatsEnabled = true;

  private listeners = new Set<(playing: boolean, trackId: string) => void>();

  constructor() {
    // Lazy initialized on first user interaction
  }

  private initContext() {
    if (this.ctx && this.ctx.state !== 'closed') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.7, this.ctx.currentTime);

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.8;

    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    this.setupAmbientGenerators();
  }

  private setupAmbientGenerators() {
    if (!this.ctx || !this.masterGain) return;

    // 1. Vinyl Crackle generator (filtered white noise + micro-clicks)
    const vinylBufferSize = this.ctx.sampleRate * 2;
    const vinylBuffer = this.ctx.createBuffer(1, vinylBufferSize, this.ctx.sampleRate);
    const vData = vinylBuffer.getChannelData(0);
    for (let i = 0; i < vinylBufferSize; i++) {
      const click = Math.random() < 0.002 ? (Math.random() - 0.5) * 0.4 : (Math.random() - 0.5) * 0.015;
      vData[i] = click;
    }
    const vinylSrc = this.ctx.createBufferSource();
    vinylSrc.buffer = vinylBuffer;
    vinylSrc.loop = true;

    const vinylFilter = this.ctx.createBiquadFilter();
    vinylFilter.type = 'bandpass';
    vinylFilter.frequency.value = 1800;
    vinylFilter.Q.value = 1.2;

    this.vinylGain = this.ctx.createGain();
    this.vinylGain.gain.value = 0.0;
    vinylSrc.connect(vinylFilter);
    vinylFilter.connect(this.vinylGain);
    this.vinylGain.connect(this.masterGain);
    vinylSrc.start();
    this.vinylNode = vinylSrc;

    // 2. Rain Sound Generator (Brownian / Pinkish noise filter)
    const rainBufferSize = this.ctx.sampleRate * 2;
    const rainBuffer = this.ctx.createBuffer(1, rainBufferSize, this.ctx.sampleRate);
    const rData = rainBuffer.getChannelData(0);
    let lastOut = 0.0;
    for (let i = 0; i < rainBufferSize; i++) {
      const white = Math.random() * 2 - 1;
      rData[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = rData[i];
      rData[i] *= 3.5;
    }
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = rainBuffer;
    rainSrc.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 850;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0; // off by default, toggleable
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();
    this.rainNode = rainSrc;

    // 3. Mountain Wind Generator (Slow swept resonant filter)
    const windBufferSize = this.ctx.sampleRate * 2;
    const windBuffer = this.ctx.createBuffer(1, windBufferSize, this.ctx.sampleRate);
    const wData = windBuffer.getChannelData(0);
    for (let i = 0; i < windBufferSize; i++) {
      wData[i] = (Math.random() * 2 - 1) * 0.3;
    }
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = windBuffer;
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 350;
    windFilter.Q.value = 3.5;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.0; // off by default
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();
    this.windNode = windSrc;
  }

  private notify() {
    this.listeners.forEach((cb) => cb(this.isRunning, this.currentTrackId));
  }

  public subscribe(cb: (playing: boolean, trackId: string) => void): () => void {
    this.listeners.add(cb);
    cb(this.isRunning, this.currentTrackId);
    return () => this.listeners.delete(cb);
  }

  public isAudioPlaying(): boolean {
    return this.isRunning;
  }

  public getSelectedTrack(): LyraTrack {
    return LYRA_TRACKS.find((t) => t.id === this.currentTrackId) || LYRA_TRACKS[0];
  }

  public getAnalyserData(dataArray: Uint8Array<any>): void {
    if (this.analyser && this.isRunning) {
      (this.analyser as any).getByteFrequencyData(dataArray);
    } else {
      dataArray.fill(0);
    }
  }

  public setMasterVolume(val: number) {
    if (this.masterGain && this.ctx) {
      const clamped = Math.max(0, Math.min(1, val));
      this.masterGain.gain.setValueAtTime(clamped, this.ctx.currentTime);
    }
  }

  public setAmbientVolume(type: 'vinyl' | 'rain' | 'wind', val: number) {
    if (val > 0) {
      this.initContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    }
    if (!this.ctx) return;
    const clamped = Math.max(0, Math.min(1, val));
    const now = this.ctx.currentTime;
    if (type === 'vinyl' && this.vinylGain) {
      this.vinylGain.gain.setValueAtTime(clamped * 0.3, now);
    } else if (type === 'rain' && this.rainGain) {
      this.rainGain.gain.setValueAtTime(clamped * 0.4, now);
    } else if (type === 'wind' && this.windGain) {
      this.windGain.gain.setValueAtTime(clamped * 0.35, now);
    }
  }

  public stopAll(): void {
    this.stopTrack();
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.vinylGain?.gain.setValueAtTime(0, now);
      this.rainGain?.gain.setValueAtTime(0, now);
      this.windGain?.gain.setValueAtTime(0, now);
    }
  }

  public toggleBeats(enabled: boolean) {
    this.beatsEnabled = enabled;
  }

  public async startTrack(trackId?: string): Promise<void> {
    this.initContext();
    if (!this.ctx || !this.masterGain) return;

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (trackId && trackId !== this.currentTrackId) {
      this.currentTrackId = trackId;
      this.chordIndex = 0;
      this.step = 0;
    }

    if (this.isRunning) {
      this.notify();
      return;
    }

    this.isRunning = true;
    this.notify();

    const track = this.getSelectedTrack();
    const intervalMs = Math.round((60 / track.tempo / 4) * 1000); // 16th note tick

    this.tickScheduler();
    this.timerId = window.setInterval(() => {
      this.tickScheduler();
    }, intervalMs);
  }

  public stopTrack(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.isRunning = false;
    this.notify();
  }

  private tickScheduler() {
    if (!this.ctx || !this.masterGain || !this.isRunning) return;

    const chords = CHORD_PALETTES[this.currentTrackId] || CHORD_PALETTES['lofi-chill'];
    const currentChord = chords[this.chordIndex % chords.length];

    // Every 16 steps (1 bar), change chord
    if (this.step % 16 === 0) {
      this.playChordPads(currentChord);
      this.chordIndex = (this.chordIndex + 1) % chords.length;
    }

    // Melodic notes on selected steps (pentatonic arpeggios)
    if (this.step % 4 === 0 || (this.step % 2 === 0 && Math.random() < 0.4)) {
      const noteFreq = currentChord[Math.floor(Math.random() * currentChord.length)] * 2;
      this.playRhodesNote(noteFreq);
    }

    // Sub-Bass note on beat 1 and 9
    if (this.step % 16 === 0 || this.step % 16 === 10) {
      this.playSubBass(currentChord[0] / 2);
    }

    // Drum beat (Kick on 0, 8; Rimshot on 4, 12; Shaker on 2, 6, 10, 14)
    if (this.beatsEnabled) {
      const beat = this.step % 16;
      if (beat === 0 || beat === 8) {
        this.playLofiKick();
      } else if (beat === 4 || beat === 12) {
        this.playLofiRimshot();
      }
      if (beat % 2 === 0) {
        this.playSoftHiHat();
      }
    }

    this.step += 1;
  }

  private playChordPads(chord: number[]) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const dur = 3.6;

    chord.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      const filter = this.ctx!.createBiquadFilter();

      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(450 + idx * 70, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.8);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(now);
      osc.stop(now + dur + 0.1);
    });
  }

  private playRhodesNote(freq: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(500, now + 1.2);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 1.3);
  }

  private playSubBass(freq: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 1.7);
  }

  private playLofiKick() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.25);
  }

  private playLofiRimshot() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290, now);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.1);
  }

  private playSoftHiHat() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'highpass' as any;
    // Simple synthesized tick
    const bufferSize = this.ctx.sampleRate * 0.04;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    src.connect(gain);
    gain.connect(this.masterGain);

    src.start(now);
  }
}

export const lyraEngine = new LyraRealtimeEngine();
