import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Flame,
  Flashlight,
  RotateCcw,
  Sunrise,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  isQuizSoundMuted,
  playDawnFlashlightIntroSound,
  setQuizSoundMuted,
} from '../lib/quizAudio';

interface DayTimeStartCutsceneProps {
  isOpen: boolean;
  courseTitle: string;
  totalQuestions: number;
  dayTimeDurationSec: number;
  onBeginAscent: () => void;
  onBackToMenu: () => void;
}

function formatSecClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const DayTimeStartCutscene: React.FC<DayTimeStartCutsceneProps> = ({
  isOpen,
  courseTitle,
  totalQuestions,
  dayTimeDurationSec,
  onBeginAscent,
  onBackToMenu,
}) => {
  // Beat 0 (0 - 1.95s): Pre-dawn blackness; flashlight blinks over empty base camp cache
  // Beat 1 (1.95 - 3.9s): Sunrise breaks over ridge; urgency call
  // Beat 2 (3.9s+): Tactical Dawn Briefing card
  const [beat, setBeat] = useState<0 | 1 | 2>(0);
  const [runNonce, setRunNonce] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [soundMuted, setSoundMutedState] = useState(() => isQuizSoundMuted());

  const dawnDust = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        id: i,
        xPct: 10 + ((i * 29) % 80),
        yPct: 18 + ((i * 23) % 62),
        size: 3 + (i % 3) * 2,
        delay: (i % 5) * 0.28,
        dur: 2.8 + (i % 3) * 0.7,
      })),
    []
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const onSfxChange = (e: Event) => {
      const custom = e as CustomEvent<{ muted: boolean }>;
      if (custom.detail !== undefined) {
        setSoundMutedState(custom.detail.muted);
      }
    };
    window.addEventListener('summitpath-quiz-sfx-change', onSfxChange);
    return () => window.removeEventListener('summitpath-quiz-sfx-change', onSfxChange);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    playDawnFlashlightIntroSound();

    if (reducedMotion) {
      setBeat(2);
      return;
    }

    setBeat(0);
    const t1 = window.setTimeout(() => setBeat(1), 1950);
    const t2 = window.setTimeout(() => setBeat(2), 3900);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isOpen, runNonce, reducedMotion]);

  if (!isOpen) return null;

  const handleToggleMute = () => {
    const nextMuted = !soundMuted;
    setQuizSoundMuted(nextMuted);
    setSoundMutedState(nextMuted);
  };

  const cameraAnimate = reducedMotion
    ? { scale: 1, x: 0, y: 0 }
    : beat === 0
    ? { scale: [1.18, 1.24], x: [-12, 8], y: [10, -4] }
    : beat === 1
    ? { scale: [1.24, 1.06], x: [8, 0], y: [-4, 0] }
    : { scale: 1, x: 0, y: 0 };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Day Time Climb Dawn Briefing Cutscene"
      className="fixed inset-0 z-[72] pointer-events-auto flex flex-col items-center justify-center overflow-hidden select-none bg-slate-950 text-white"
    >
      {/* CINEMATIC CAMERA SVG STAGE */}
      <motion.div
        key={`dawn-cam-${runNonce}`}
        animate={cameraAnimate}
        transition={{ duration: 1.9, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-0 w-full h-full will-change-transform"
      >
        <svg
          viewBox="0 0 1200 720"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="dawnPreSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#020617" />
              <stop offset="65%" stopColor="#0B1120" />
              <stop offset="100%" stopColor="#1E293B" />
            </linearGradient>
            <linearGradient id="dawnSunSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="45%" stopColor="#334155" />
              <stop offset="78%" stopColor="#B45309" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
            <radialGradient id="dawnSunGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
              <stop offset="35%" stopColor="#F59E0B" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="dawnFlashCone" x1="0" y1="0" x2="1" y2="0.4">
              <stop offset="0%" stopColor="#FEF9C3" stopOpacity="0.88" />
              <stop offset="55%" stopColor="#FDE047" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#FDE047" stopOpacity="0" />
            </linearGradient>
          </defs>

          <rect x="-80" y="-80" width="1360" height="880" fill="url(#dawnPreSky)" />
          <motion.rect
            x="-80"
            y="-80"
            width="1360"
            height="880"
            fill="url(#dawnSunSky)"
            initial={{ opacity: 0 }}
            animate={{ opacity: beat >= 1 ? 0.96 : 0.08 }}
            transition={{ duration: 1.5, ease: 'easeOut' }}
          />

          {/* Rising Sun Behind Peak */}
          <motion.g
            initial={{ y: 120, opacity: 0.1 }}
            animate={{ y: beat >= 1 ? 0 : 115, opacity: beat >= 1 ? 1 : 0.1 }}
            transition={{ duration: 1.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <circle cx="600" cy="360" r="320" fill="url(#dawnSunGlow)" />
            <circle cx="600" cy="358" r="56" fill="#FEF08A" />
          </motion.g>

          {/* Mountain Silhouettes */}
          <polygon
            points="-60,740 240,390 480,530 600,255 770,480 990,330 1260,740"
            fill={beat >= 1 ? '#1E293B' : '#090E1A'}
          />
          <polygon
            points="-60,740 310,565 600,490 920,585 1260,740"
            fill="#020617"
            opacity="0.92"
          />

          {/* Empty Base Camp Crate & Dead Campfire Ring in Middle Foreground */}
          <g transform="translate(560, 560)">
            {/* Stone fire ring — extinguished embers */}
            <ellipse cx="40" cy="32" rx="34" ry="11" fill="#0F172A" stroke="#334155" strokeWidth="2" />
            <circle cx="32" cy="31" r="4" fill="#475569" />
            <circle cx="48" cy="32" r="3" fill="#334155" />

            {/* Open empty supply crate */}
            <rect
              x="-72"
              y="-4"
              width="58"
              height="36"
              rx="4"
              fill="#1E293B"
              stroke="#475569"
              strokeWidth="2"
            />
            <polygon points="-76,-4 -40,-20 -10,-4" fill="#0F172A" stroke="#334155" strokeWidth="1.5" />
          </g>

          {/* Centered Blinking Flashlight Sweeping Over Empty Supplies */}
          <motion.g
            animate={
              reducedMotion
                ? { opacity: beat === 0 ? 0.75 : 0.15 }
                : beat === 0
                ? {
                    opacity: [0.08, 0.95, 0.12, 0.98, 0.1, 0.92],
                  }
                : { opacity: 0.16 }
            }
            transition={{ duration: 1.85, ease: 'easeInOut' }}
          >
            <polygon
              points="460,415 785,540 715,635"
              fill="url(#dawnFlashCone)"
            />
            <circle cx="600" cy="545" r="95" fill="#FEF9C3" opacity="0.14" />
          </motion.g>
        </svg>
      </motion.div>

      {/* Subtle Floating Morning Dust Motes (Beat 1+) */}
      {beat >= 1 && !reducedMotion && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          {dawnDust.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: `${m.yPct + 6}vh`, x: `${m.xPct}vw` }}
              animate={{
                opacity: [0, 0.65, 0],
                y: [`${m.yPct + 6}vh`, `${m.yPct - 8}vh`],
              }}
              transition={{ duration: m.dur, delay: m.delay, repeat: Infinity, ease: 'easeInOut' }}
              style={{ width: m.size, height: m.size }}
              className="absolute rounded-full bg-amber-200/80"
            />
          ))}
        </div>
      )}

      {/* CENTER FLASHLIGHT LENS BLINK INDICATOR (Beat 0) */}
      {beat === 0 && (
        <motion.div
          animate={
            reducedMotion
              ? { opacity: 0.7 }
              : { opacity: [0.1, 1, 0.12, 1, 0.08, 0.92], scale: [0.92, 1.06, 0.95, 1.05, 0.9, 1] }
          }
          transition={{ duration: 1.8, ease: 'easeInOut' }}
          className="pointer-events-none absolute inset-0 m-auto z-10 w-52 h-52 rounded-full bg-[radial-gradient(circle,rgba(254,249,195,0.34)_0%,rgba(253,224,71,0.12)_48%,transparent_72%)] flex items-center justify-center"
          aria-hidden="true"
        >
          <Flashlight className="w-8 h-8 text-amber-200/80" />
        </motion.div>
      )}

      {/* LETTERBOX MATTE BARS */}
      <div className="pointer-events-none absolute top-0 inset-x-0 h-12 bg-gradient-to-b from-black via-black/85 to-transparent z-10" />
      <div className="pointer-events-none absolute bottom-0 inset-x-0 h-20 bg-gradient-to-t from-black via-black/90 to-transparent z-10" />

      {/* TOP STRIP */}
      <div className="absolute top-0 inset-x-0 z-30 px-4 sm:px-7 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-mono text-amber-300 tracking-wide">
          <Sunrise className="w-3.5 h-3.5 shrink-0" />
          <span className="font-semibold">Day Time Climb</span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-300 truncate max-w-[180px] sm:max-w-xs">{courseTitle}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-black/65 hover:bg-black/85 border border-white/15 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            {soundMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-300" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span className="hidden sm:inline">{soundMuted ? 'Unmute' : 'Sound'}</span>
          </button>

          {beat < 2 && (
            <button
              type="button"
              onClick={() => setBeat(2)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-black/65 hover:bg-black/85 border border-white/20 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Skip Intro</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* STORY CAPTIONS (Beat 0 & Beat 1) */}
      {beat < 2 && (
        <motion.div
          key={`dawn-cap-${beat}-${runNonce}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="relative z-20 mt-auto mb-12 px-6 text-center max-w-2xl"
        >
          <p className="text-xs font-mono tracking-[0.18em] uppercase text-amber-300 mb-2">
            {beat === 0
              ? 'Base Camp · Supplies Exhausted · Beam Flickering'
              : `Sunrise Window · ${formatSecClock(dayTimeDurationSec)} Until Nightfall`}
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
            {beat === 0
              ? 'No light. No fuel. Nothing left.'
              : 'Reach the summit before night steals the trail.'}
          </h2>
        </motion.div>
      )}

      {/* TACTICAL BRIEFING CARD (Beat 2) */}
      {beat === 2 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-20 max-w-xl w-[92%] max-h-[92vh] overflow-y-auto mx-auto rounded-2xl border border-amber-300/50 bg-slate-950/90 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-amber-300 text-xs font-mono font-bold uppercase tracking-wider">
              <Sunrise className="w-4 h-4" />
              <span>Dawn Emergency · Day Time Climb</span>
            </div>
            <span className="font-mono text-xs font-bold text-rose-300 tabular-nums">
              {formatSecClock(dayTimeDurationSec)} DAYLIGHT
            </span>
          </div>

          <div className="space-y-2.5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-amber-100">
              All Supplies Are Gone. Reach the Summit Before Nightfall.
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              Your base camp lantern is running on its last flickering charge.{' '}
              <span className="font-semibold text-amber-200">
                No extra light. No fuel. No backup warmth.
              </span>{' '}
              As the sun drops toward sunset, your center flashlight will blink faster—if the clock hits 0:00, darkness takes the mountain.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-left text-xs">
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/25">
              <div className="flex items-center gap-1.5 text-amber-300 mb-0.5 font-semibold">
                <Timer className="w-3.5 h-3.5 shrink-0" />
                <span>Daylight</span>
              </div>
              <p className="font-mono font-bold text-white tabular-nums">
                {formatSecClock(dayTimeDurationSec)} MAX
              </p>
            </div>
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/25">
              <div className="flex items-center gap-1.5 text-rose-300 mb-0.5 font-semibold">
                <Flame className="w-3.5 h-3.5 shrink-0" />
                <span>Difficulty</span>
              </div>
              <p className="font-mono font-bold text-white tabular-nums">
                {totalQuestions} HARD Qs
              </p>
            </div>
            <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-400/25">
              <div className="flex items-center gap-1.5 text-sky-300 mb-0.5 font-semibold">
                <Flashlight className="w-3.5 h-3.5 shrink-0" />
                <span>Beacon</span>
              </div>
              <p className="font-mono font-bold text-white">Blinks on Dusk</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setRunNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Watch Intro</span>
            </button>

            <div className="flex flex-wrap items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onBackToMenu}
                className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                Back to Menu
              </button>
              <button
                type="button"
                onClick={onBeginAscent}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold transition-colors cursor-pointer shadow-lg whitespace-nowrap"
              >
                <Sunrise className="w-4 h-4" />
                <span>Begin Sunrise Ascent</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
};
