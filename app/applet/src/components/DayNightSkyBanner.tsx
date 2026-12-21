import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sun, Moon, Sunrise, Sunset, Sparkles, Wind } from 'lucide-react';

export type TimeOfDay = 'day' | 'sunset' | 'night' | 'dawn';

interface DayNightSkyBannerProps {
  courseTitle: string;
  subject: string;
  masteryPercent: number;
  completedCount: number;
  totalCount: number;
}

const CYCLE_DURATION_SEC = 20; // Time per phase before transitioning

export const DayNightSkyBanner: React.FC<DayNightSkyBannerProps> = ({
  courseTitle,
  subject,
  masteryPercent,
  completedCount,
  totalCount,
}) => {
  const [phaseIndex, setPhaseIndex] = useState<number>(0);
  const phases: TimeOfDay[] = ['day', 'sunset', 'night', 'dawn'];
  const currentPhase = phases[phaseIndex];

  // Auto cycle through day -> sunset -> night -> dawn
  useEffect(() => {
    const timer = setInterval(() => {
      setPhaseIndex((prev) => (prev + 1) % phases.length);
    }, CYCLE_DURATION_SEC * 1000);
    return () => clearInterval(timer);
  }, [phases.length]);

  const phaseDetails = {
    day: {
      label: 'Daytime Ascent',
      sub: 'Alpine stream & warm mountain breeze',
      icon: <Sun className="w-4 h-4 text-amber-300 animate-spin-slow" />,
      gradient: 'from-sky-500 via-sky-400 to-emerald-950',
      skyElementClass: 'translate-x-12 -translate-y-4 scale-110',
    },
    sunset: {
      label: 'Golden Sunset',
      sub: 'Campfire glow & amber horizon',
      icon: <Sunset className="w-4 h-4 text-amber-200" />,
      gradient: 'from-amber-600 via-rose-600 to-slate-950',
      skyElementClass: 'translate-x-32 translate-y-2 scale-100',
    },
    night: {
      label: 'Starlit Night',
      sub: 'Crickets & nocturnal harmonic pad',
      icon: <Moon className="w-4 h-4 text-indigo-200" />,
      gradient: 'from-slate-950 via-indigo-950 to-slate-900',
      skyElementClass: 'translate-x-16 -translate-y-2 scale-95',
    },
    dawn: {
      label: 'Crisp Dawn',
      sub: 'Morning mist & awakening peaks',
      icon: <Sunrise className="w-4 h-4 text-rose-200" />,
      gradient: 'from-rose-400 via-amber-300 to-emerald-950',
      skyElementClass: 'translate-x-4 translate-y-1 scale-105',
    },
  }[currentPhase];

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-xl">
      {/* Dynamic Sky Gradient Background */}
      <motion.div
        key={currentPhase}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.5 }}
        className={`absolute inset-0 bg-gradient-to-b ${phaseDetails.gradient}`}
      />

      {/* Twinkling Stars (visible at night / dawn) */}
      {(currentPhase === 'night' || currentPhase === 'dawn') && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {[...Array(18)].map((_, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0.2, scale: 0.8 }}
              animate={{
                opacity: [0.2, 0.9, 0.2],
                scale: [0.8, 1.2, 0.8],
              }}
              transition={{
                duration: 2 + (i % 3),
                repeat: Infinity,
                delay: i * 0.2,
              }}
              className="absolute w-1 h-1 bg-white rounded-full shadow-[0_0_6px_rgba(255,255,255,0.9)]"
              style={{
                top: `${(i * 17) % 65}%`,
                left: `${(i * 23) % 95}%`,
              }}
            />
          ))}
        </div>
      )}

      {/* Floating Pollen / Leaves Particles */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {[...Array(8)].map((_, i) => (
          <motion.div
            key={i}
            initial={{ x: -20, y: 40 + i * 15, opacity: 0 }}
            animate={{
              x: ['0vw', '105vw'],
              y: [
                `${40 + (i * 12) % 100}px`,
                `${20 + ((i * 18) % 80)}px`,
                `${60 + (i * 15) % 90}px`,
              ],
              opacity: [0, 0.7, 0.7, 0],
            }}
            transition={{
              duration: 12 + (i % 5) * 3,
              repeat: Infinity,
              ease: 'easeInOut',
              delay: i * 1.5,
            }}
            className={`absolute w-2 h-2 rounded-full ${
              currentPhase === 'night' ? 'bg-sky-200/40' : 'bg-amber-200/60'
            } blur-[0.5px]`}
          />
        ))}
      </div>

      {/* Celestial Body (Sun / Moon) */}
      <div className="absolute top-6 right-10 pointer-events-none">
        <motion.div
          key={currentPhase}
          initial={{ y: 20, opacity: 0, scale: 0.8 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
          className="relative flex items-center justify-center"
        >
          {currentPhase === 'day' && (
            <div className="relative">
              <div className="absolute -inset-4 rounded-full bg-amber-300/30 blur-xl animate-pulse" />
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-amber-200 to-amber-400 shadow-[0_0_30px_rgba(252,211,77,0.8)] flex items-center justify-center">
                <Sun className="w-8 h-8 text-amber-700 animate-spin-slow" />
              </div>
            </div>
          )}
          {currentPhase === 'sunset' && (
            <div className="relative">
              <div className="absolute -inset-6 rounded-full bg-orange-500/40 blur-2xl animate-pulse" />
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-amber-400 to-rose-500 shadow-[0_0_35px_rgba(244,63,94,0.7)] flex items-center justify-center">
                <Sunset className="w-7 h-7 text-white" />
              </div>
            </div>
          )}
          {currentPhase === 'night' && (
            <div className="relative">
              <div className="absolute -inset-4 rounded-full bg-indigo-300/20 blur-xl" />
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-slate-100 to-indigo-200 shadow-[0_0_25px_rgba(199,210,254,0.6)] flex items-center justify-center">
                <Moon className="w-6 h-6 text-indigo-900" />
              </div>
            </div>
          )}
          {currentPhase === 'dawn' && (
            <div className="relative">
              <div className="absolute -inset-5 rounded-full bg-rose-300/40 blur-xl animate-pulse" />
              <div className="w-13 h-13 rounded-full bg-gradient-to-br from-rose-200 to-amber-300 shadow-[0_0_30px_rgba(253,164,175,0.8)] flex items-center justify-center">
                <Sunrise className="w-7 h-7 text-rose-800" />
              </div>
            </div>
          )}
        </motion.div>
      </div>

      {/* Content Foreground */}
      <div className="relative z-10 p-6 sm:p-8 flex flex-col justify-between min-h-[220px]">
        {/* Top bar with time badge */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setPhaseIndex((prev) => (prev + 1) % phases.length)}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/30 backdrop-blur-md border border-white/20 text-white text-xs font-mono hover:bg-black/40 transition-all cursor-pointer shadow-md"
            title="Click to manually shift day/night time cycle"
          >
            {phaseDetails.icon}
            <span className="font-semibold">{phaseDetails.label}</span>
            <span className="text-white/60">· {phaseDetails.sub}</span>
          </button>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-xs font-mono">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Auto Cycle Active</span>
          </div>
        </div>

        {/* Bottom Title & Stats */}
        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-emerald-200 mb-1 drop-shadow">
              BOTTOM-TO-TOP MASTERY CLIMB · {subject.toUpperCase()}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight drop-shadow-md">
              {courseTitle}
            </h1>
          </div>

          <div className="text-right text-white bg-black/25 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/15">
            <p className="font-mono text-2xl font-bold tabular-nums drop-shadow">{masteryPercent}%</p>
            <p className="text-xs text-slate-200 tabular-nums">
              {completedCount} / {totalCount} camps climbed
            </p>
          </div>
        </div>
      </div>

      {/* Animated Bottom Flora / Mountain Silhouette */}
      <div className="absolute bottom-0 inset-x-0 h-10 bg-gradient-to-t from-slate-950/90 to-transparent pointer-events-none flex items-end justify-between px-6 pb-1 text-emerald-400/40 text-xs font-mono">
        <div className="flex items-center gap-1">
          <Wind className="w-3.5 h-3.5 animate-pulse text-emerald-300/70" />
          <span className="text-[11px] text-emerald-200/70">Alpine Breeze & Flora Active</span>
        </div>
        <div className="hidden sm:block text-[11px] text-emerald-200/60">
          ▲ Climber Expedition Active
        </div>
      </div>
    </div>
  );
};
