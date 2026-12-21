import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  FileText,
  FlashlightOff,
  Moon,
  RotateCcw,
  Sunrise,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  isQuizSoundMuted,
  playNightLostSound,
  setQuizSoundMuted,
} from '../lib/quizAudio';

interface NightLostCutsceneProps {
  isOpen: boolean;
  courseTitle: string;
  altitudeMeters: number;
  stepsCleared: number;
  totalSteps: number;
  earnedMarks: number;
  maxTotalMarks: number;
  hasPreviousQuestions: boolean;
  onOpenPreviousQuestions: () => void;
  onRetryDayTime: () => void;
  onReturnToMenu: () => void;
}

export const NightLostCutscene: React.FC<NightLostCutsceneProps> = ({
  isOpen,
  courseTitle,
  altitudeMeters,
  stepsCleared,
  totalSteps,
  earnedMarks,
  maxTotalMarks,
  hasPreviousQuestions,
  onOpenPreviousQuestions,
  onRetryDayTime,
  onReturnToMenu,
}) => {
  // Beat 0 (0 - 1.95s): Dying flashlight sparks weakly on the cliff edge & snaps out
  // Beat 1 (1.95 - 3.65s): Camera pulls back into freezing midnight darkness
  // Beat 2 (3.65s+): Nightfall Game Over summary + Previous Questions / Retry options
  const [beat, setBeat] = useState<0 | 1 | 2>(0);
  const [runNonce, setRunNonce] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [soundMuted, setSoundMutedState] = useState(() => isQuizSoundMuted());

  const snowGusts = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        id: i,
        yPct: 12 + ((i * 19) % 72),
        width: 85 + (i % 4) * 50,
        delay: (i % 5) * 0.2,
        dur: 0.75 + (i % 3) * 0.2,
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
    playNightLostSound();

    if (reducedMotion) {
      setBeat(2);
      return;
    }

    setBeat(0);
    const t1 = window.setTimeout(() => setBeat(1), 1950);
    const t2 = window.setTimeout(() => setBeat(2), 3650);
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
    ? { scale: [1.34, 1.24], x: [0, -8, 6, 0], y: [-10, 0] }
    : beat === 1
    ? { scale: [1.24, 1.0], x: [0, 0], y: [0, 0] }
    : { scale: 1, x: 0, y: 0 };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lost in the Night Darkness Cutscene"
      className="fixed inset-0 z-[72] pointer-events-auto flex flex-col items-center justify-center overflow-hidden select-none bg-black text-white"
    >
      {/* MIDNIGHT STORM CAMERA CONTAINER */}
      <motion.div
        key={`night-cam-${runNonce}`}
        animate={cameraAnimate}
        transition={{ duration: 1.85, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-0 w-full h-full will-change-transform"
      >
        <svg
          viewBox="0 0 1200 720"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="lostNightSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#000000" />
              <stop offset="55%" stopColor="#020617" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <radialGradient id="lostMoonHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E293B" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="lostDyingBeam" x1="0" y1="0.5" x2="1" y2="0.5">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
            </linearGradient>
          </defs>

          <rect x="-80" y="-80" width="1360" height="880" fill="url(#lostNightSky)" />

          {/* Cold Faint Moon Halo Emerging in Beat 1+ */}
          <motion.g
            animate={{ opacity: beat >= 1 ? 0.8 : 0.15 }}
            transition={{ duration: 1.4 }}
          >
            <circle cx="910" cy="175" r="145" fill="url(#lostMoonHalo)" />
            <circle cx="910" cy="175" r="24" fill="#CBD5E1" opacity="0.5" />
            <circle cx="918" cy="170" r="21" fill="#020617" />
          </motion.g>

          {/* Dark Midnight Mountain Ridge */}
          <polygon
            points="-60,740 600,200 1260,740"
            fill="#090E1A"
          />
          <polygon
            points="600,200 1260,740 600,740"
            fill="#020617"
            opacity="0.9"
          />

          {/* Stranded Climber Silhouette & Dying Flashlight Beam */}
          <g transform="translate(565, 425)">
            <ellipse cx="0" cy="4" rx="16" ry="5" fill="#000000" opacity="0.7" />
            <line x1="-3" y1="-12" x2="-7" y2="0" stroke="#1E293B" strokeWidth="4.2" strokeLinecap="round" />
            <line x1="3" y1="-12" x2="7" y2="-1" stroke="#0F172A" strokeWidth="4.2" strokeLinecap="round" />
            <rect x="-7" y="-30" width="14" height="19" rx="4" fill="#334155" />
            <circle cx="0" cy="-36" r="6" fill="#475569" />

            {/* Dying Flashlight Beam Sputtering Out Completely */}
            <motion.polygon
              points="7,-37 145,-62 145,-12"
              fill="url(#lostDyingBeam)"
              animate={
                reducedMotion
                  ? { opacity: 0 }
                  : beat === 0
                  ? { opacity: [0.82, 0.06, 0.65, 0.04, 0.22, 0] }
                  : { opacity: 0 }
              }
              transition={{ duration: 1.75, ease: 'easeOut' }}
            />
          </g>
        </svg>
      </motion.div>

      {/* FREEZING NIGHT WIND STREAKS */}
      {beat < 2 && !reducedMotion && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          {snowGusts.map((s) => (
            <motion.div
              key={s.id}
              initial={{ x: '-20vw', y: `${s.yPct}vh`, opacity: 0 }}
              animate={{ x: '120vw', y: `${s.yPct + 10}vh`, opacity: [0, 0.3, 0] }}
              transition={{ duration: s.dur, delay: s.delay, repeat: Infinity, ease: 'linear' }}
              style={{ width: s.width }}
              className="absolute h-0.5 bg-gradient-to-r from-transparent via-indigo-200/70 to-transparent rounded-full"
            />
          ))}
        </div>
      )}

      {/* DEAD FLASHLIGHT ICON FLARE IN BEAT 0 */}
      {beat === 0 && (
        <motion.div
          animate={
            reducedMotion
              ? { opacity: 0 }
              : { opacity: [0.85, 0.05, 0.6, 0.02, 0.25, 0] }
          }
          transition={{ duration: 1.75, ease: 'easeOut' }}
          className="pointer-events-none absolute inset-0 m-auto z-10 w-44 h-44 rounded-full bg-[radial-gradient(circle,rgba(254,240,138,0.28)_0%,rgba(129,140,248,0.08)_50%,transparent_72%)] flex items-center justify-center"
          aria-hidden="true"
        >
          <FlashlightOff className="w-8 h-8 text-indigo-200/70" />
        </motion.div>
      )}

      {/* CINEMASCOPE MATTE BARS */}
      <div className="pointer-events-none absolute top-0 inset-x-0 h-12 bg-gradient-to-b from-black via-black/90 to-transparent z-10" />
      <div className="pointer-events-none absolute bottom-0 inset-x-0 h-20 bg-gradient-to-t from-black via-black/90 to-transparent z-10" />

      {/* TOP BAR */}
      <div className="absolute top-0 inset-x-0 z-30 px-4 sm:px-7 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-mono text-indigo-300 tracking-wide">
          <Moon className="w-3.5 h-3.5 shrink-0" />
          <span className="font-semibold text-rose-400">Nightfall</span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-300 truncate max-w-[180px] sm:max-w-xs">{courseTitle}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-black/70 hover:bg-black/90 border border-white/15 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            {soundMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-300" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-indigo-300" />
            )}
            <span className="hidden sm:inline">{soundMuted ? 'Unmute' : 'Sound'}</span>
          </button>

          {beat < 2 && (
            <button
              type="button"
              onClick={() => setBeat(2)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-black/70 hover:bg-black/90 border border-white/20 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Skip</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* STORY SUBTITLES (Beat 0 & Beat 1) */}
      {beat < 2 && (
        <motion.div
          key={`night-cap-${beat}-${runNonce}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="relative z-20 mt-auto mb-12 px-6 text-center max-w-2xl"
        >
          <p className="text-xs font-mono tracking-[0.18em] uppercase text-rose-400 mb-2">
            {beat === 0
              ? 'Flashlight Failed · Power Depleted'
              : `Altitude ${altitudeMeters.toLocaleString()}m · Nightfall Swallowed the Ridge`}
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
            {beat === 0
              ? 'The beam dies into pitch black…'
              : 'Lost in the night darkness.'}
          </h2>
        </motion.div>
      )}

      {/* GAME OVER EXPEDITION REPORT (Beat 2) */}
      {beat === 2 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-20 max-w-xl w-[92%] max-h-[92vh] overflow-y-auto mx-auto border border-indigo-400/40 bg-slate-950/94 text-white backdrop-blur-xl rounded-2xl p-6 sm:p-8 text-center shadow-2xl space-y-5"
        >
          <div className="w-16 h-16 rounded-2xl border border-indigo-400/35 bg-indigo-500/15 flex items-center justify-center mx-auto text-indigo-300">
            <Moon className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-mono font-bold uppercase tracking-wider text-rose-400">
              NIGHTFALL REACHED · GAME OVER
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Lost in the Night Darkness
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed max-w-md mx-auto">
              Darkness closed over the ridge and your flashlight gave out before you reached the summit.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 text-left">
            <div className="p-3 rounded-xl bg-white/5 border border-white/10">
              <p className="text-[11px] text-slate-400">Altitude</p>
              <p className="font-mono text-base font-bold text-emerald-300 tabular-nums">
                {altitudeMeters.toLocaleString()}m
              </p>
            </div>
            <div className="p-3 rounded-xl bg-white/5 border border-white/10">
              <p className="text-[11px] text-slate-400">Steps Cleared</p>
              <p className="font-mono text-base font-bold text-white tabular-nums">
                {stepsCleared}/{totalSteps}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-white/5 border border-white/10">
              <p className="text-[11px] text-slate-400">Marks</p>
              <p className="font-mono text-base font-bold text-sky-300 tabular-nums">
                {earnedMarks}/{maxTotalMarks}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {hasPreviousQuestions && (
              <button
                type="button"
                onClick={onOpenPreviousQuestions}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-4 h-4" />
                <span>Previous Questions</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRetryDayTime}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sunrise className="w-4 h-4" />
              <span>Retry Day Time Climb</span>
            </button>
            <button
              type="button"
              onClick={() => setRunNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Watch Again</span>
            </button>
            <button
              type="button"
              onClick={onReturnToMenu}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-200 bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Menu</span>
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
};
