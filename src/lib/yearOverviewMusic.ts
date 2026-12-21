/**
 * Calm, Dramatic Ambient Score Engine for the 2026 Year Overview.
 * Synthesizes warm cinematic string pads, gentle sub-bass swells, and delicate
 * felt-piano / chime arpeggios via the Web Audio API.
 */

export interface YearOverviewMusicHandle {
  setMuted: (muted: boolean) => void;
  resumeIfNeeded: () => void;
  stop: () => void;
}

interface ChordBar {
  pad: number[]; // Mid-register lush chord voices
  bass: number; // Deep warm root note
  arp: number[]; // Gentle melodic high chimes/piano tones
}

// Cinematic nostalgic progression: Fmaj7 -> G6 -> Em7 -> Am9 -> Dm9 -> G6sus4 -> Cmaj9 -> Cmaj7/E
const PROGRESSION: ChordBar[] = [
  {
    pad: [174.61, 220.0, 261.63, 329.63], // Fmaj7
    bass: 87.31,
    arp: [523.25, 659.25, 783.99, 659.25],
  },
  {
    pad: [196.0, 246.94, 293.66, 329.63], // G6
    bass: 98.0,
    arp: [587.33, 659.25, 783.99, 987.77],
  },
  {
    pad: [164.81, 246.94, 293.66, 392.0], // Em7
    bass: 82.41,
    arp: [493.88, 587.33, 783.99, 659.25],
  },
  {
    pad: [220.0, 261.63, 329.63, 493.88], // Am9
    bass: 110.0,
    arp: [659.25, 783.99, 987.77, 880.0],
  },
  {
    pad: [146.83, 220.0, 261.63, 329.63], // Dm9
    bass: 73.42,
    arp: [523.25, 659.25, 880.0, 659.25],
  },
  {
    pad: [196.0, 261.63, 293.66, 329.63], // G6sus4
    bass: 98.0,
    arp: [587.33, 783.99, 880.0, 783.99],
  },
  {
    pad: [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
    bass: 65.41,
    arp: [523.25, 659.25, 783.99, 1046.5],
  },
  {
    pad: [164.81, 196.0, 246.94, 329.63], // Cmaj7/E
    bass: 82.41,
    arp: [659.25, 783.99, 987.77, 783.99],
  },
];

const BAR_DURATION_SEC = 4.0;

export function startYearOverviewMusic(initialMuted: boolean): YearOverviewMusicHandle {
  const noop: YearOverviewMusicHandle = {
    setMuted: () => {},
    resumeIfNeeded: () => {},
    stop: () => {},
  };

  if (typeof window === 'undefined') return noop;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return noop;

  let ctx: AudioContext;
  try {
    ctx = new AudioCtx();
  } catch {
    return noop;
  }

  let disposed = false;
  let muted = initialMuted;
  let barIndex = 0;
  let schedulerTimer: number | null = null;
  let nextBarTime = ctx.currentTime + 0.08;

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(muted ? 0.0001 : 0.22, ctx.currentTime);
  masterGain.connect(ctx.destination);

  // Warm atmospheric valley reverb-like dual delay bus
  const reverbSend = ctx.createGain();
  reverbSend.gain.setValueAtTime(0.42, ctx.currentTime);

  const delayL = ctx.createDelay(1.5);
  delayL.delayTime.setValueAtTime(0.36, ctx.currentTime);
  const delayR = ctx.createDelay(1.5);
  delayR.delayTime.setValueAtTime(0.54, ctx.currentTime);

  const dampFilter = ctx.createBiquadFilter();
  dampFilter.type = 'lowpass';
  dampFilter.frequency.setValueAtTime(1450, ctx.currentTime);

  const feedback = ctx.createGain();
  feedback.gain.setValueAtTime(0.34, ctx.currentTime);

  reverbSend.connect(delayL);
  delayL.connect(dampFilter);
  dampFilter.connect(masterGain);
  dampFilter.connect(delayR);
  delayR.connect(feedback);
  feedback.connect(delayL);
  delayR.connect(masterGain);

  const activeOscs = new Set<OscillatorNode>();

  const schedulePadVoice = (freq: number, t0: number, dur: number, amp: number, wave: OscillatorType) => {
    if (disposed) return;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(720, t0);
    filter.frequency.linearRampToValueAtTime(1150, t0 + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(640, t0 + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(amp, t0 + 1.15);
    g.gain.setValueAtTime(amp * 0.88, Math.max(t0 + 1.25, t0 + dur - 1.15));
    g.gain.linearRampToValueAtTime(0.0001, t0 + dur);

    filter.connect(g);
    g.connect(masterGain);
    g.connect(reverbSend);

    [-6, 6].forEach((cents) => {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, t0);
      osc.detune.setValueAtTime(cents, t0);
      osc.connect(filter);
      activeOscs.add(osc);
      osc.onended = () => activeOscs.delete(osc);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    });
  };

  const scheduleBassSwell = (freq: number, t0: number, dur: number) => {
    if (disposed) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.24, t0 + 0.9);
    g.gain.setValueAtTime(0.2, t0 + dur - 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(g);
    g.connect(masterGain);
    activeOscs.add(osc);
    osc.onended = () => activeOscs.delete(osc);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  };

  const scheduleFeltNote = (freq: number, t0: number, dur: number, amp: number) => {
    if (disposed) return;
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const hg = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 2, t0);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, t0);
    filter.frequency.exponentialRampToValueAtTime(620, t0 + dur);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(amp, t0 + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    hg.gain.setValueAtTime(0.0001, t0);
    hg.gain.linearRampToValueAtTime(amp * 0.16, t0 + 0.02);
    hg.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.65);

    osc.connect(filter);
    harmonic.connect(hg);
    hg.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    g.connect(reverbSend);

    activeOscs.add(osc);
    activeOscs.add(harmonic);
    osc.onended = () => activeOscs.delete(osc);
    harmonic.onended = () => activeOscs.delete(harmonic);

    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
    harmonic.start(t0);
    harmonic.stop(t0 + dur + 0.05);
  };

  const scheduleNextBars = () => {
    if (disposed) return;
    const lookahead = ctx.currentTime + BAR_DURATION_SEC * 1.3;
    while (nextBarTime < lookahead) {
      const bar = PROGRESSION[barIndex % PROGRESSION.length];
      const t0 = Math.max(ctx.currentTime + 0.03, nextBarTime);

      // Dramatic warm bass swell + soft overlapping pads
      scheduleBassSwell(bar.bass, t0, BAR_DURATION_SEC + 0.5);
      bar.pad.forEach((f, idx) => {
        schedulePadVoice(
          f,
          t0,
          BAR_DURATION_SEC + 0.65,
          idx === 0 ? 0.065 : 0.048,
          idx % 2 === 0 ? 'triangle' : 'sawtooth'
        );
      });

      // Calm arpeggiated piano / chime notes across the 4-second bar
      bar.arp.forEach((noteFreq, nIdx) => {
        const noteStart = t0 + nIdx * (BAR_DURATION_SEC / 4) + 0.12;
        scheduleFeltNote(noteFreq, noteStart, 2.35, 0.11);
      });

      barIndex += 1;
      nextBarTime += BAR_DURATION_SEC;
    }
  };

  const resumeIfNeeded = () => {
    if (disposed) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  };

  // Start immediately (browsers that block autoplay will unlock via resumeIfNeeded on user interaction)
  resumeIfNeeded();
  scheduleNextBars();
  schedulerTimer = window.setInterval(scheduleNextBars, 1200);

  return {
    setMuted: (nextMuted: boolean) => {
      if (disposed) return;
      muted = nextMuted;
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.exponentialRampToValueAtTime(muted ? 0.0001 : 0.22, now + 0.25);
      if (!muted) resumeIfNeeded();
    },
    resumeIfNeeded,
    stop: () => {
      if (disposed) return;
      disposed = true;
      if (schedulerTimer !== null) {
        window.clearInterval(schedulerTimer);
        schedulerTimer = null;
      }
      try {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      } catch {
        // ignore audio ramp errors on teardown
      }
      window.setTimeout(() => {
        activeOscs.forEach((osc) => {
          try {
            osc.stop();
          } catch {
            // ignore already stopped
          }
        });
        activeOscs.clear();
        void ctx.close().catch(() => {});
      }, 240);
    },
  };
}
