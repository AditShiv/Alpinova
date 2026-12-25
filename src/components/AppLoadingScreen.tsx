import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Snowflake, Sparkles, Volume2, VolumeX } from 'lucide-react';
import ollieAlpinePortrait from '../assets/images/ollie_alpine_portrait_1797650858847.jpg';
import { AppLogo } from './AppLogo';
import { useChristmasSeasonActive } from '../lib/christmas2026';
import { useNewYearDecorationsActive } from '../lib/newYear2027';

const CHRISTMAS_OLLIE_SLEIGH_PORTRAIT_SRC = '/assets/aistudio/1797651316961_e17d3acd.png';
const CHRISTMAS_OLLIE_SLEIGH_LANDSCAPE_SRC = '/assets/aistudio/1797651355607_1a5f14b9.png';
const NEW_YEAR_OLLIE_PORTRAIT_SRC = '/assets/new-year-loading-mobile.png';
const NEW_YEAR_OLLIE_LANDSCAPE_SRC = '/assets/aistudio/1798198341145_c3e327db.png';

interface AppLoadingScreenProps {
  isReady: boolean;
  statusText?: string;
  onComplete?: () => void;
  /** Minimum display duration in ms so the loading bar glides cleanly instead of flashing. */
  minDurationMs?: number;
  musicMuted?: boolean;
  musicNeedsGesture?: boolean;
  onToggleMusic?: () => void;
}

const GENERAL_STUDY_TIPS: readonly string[] = [
  'Short, daily Climb Camps lock concepts into long-term memory faster than long cramming sessions.',
  'Review due flashcards before starting a new chapter to keep your spaced repetition queue light.',
  'Explaining a concept out loud in your own words reveals gaps twice as fast as re-reading notes.',
  'Use active recall in quizzes first—checking the explanation right after boosts retention.',
  'Build your streak steadily; a Streak Freeze protects your progress on unexpectedly busy days.',
  'Break tough chapters into small climbs and celebrate each camp milestone along the way.',
  'Switch to Flashcards or Mountain Climb when you have five spare minutes between classes.',
  'Key concepts and study guides work best when paired with at least one quick practice quiz.',
];

const CHRISTMAS_STUDY_TIPS: readonly string[] = [
  'Keep your active streak climbing this holiday to unlock the Santa Explorer and Festive Reindeer suits.',
  'Active study time in Camps, Flashcards, Quizzes, and Mountain Climb all count toward limited holiday gear.',
  'Short, daily Climb Camps lock concepts into long-term memory faster than long cramming sessions.',
  'Complete Climb Camps and Chapters before Dec 27 to earn every limited winter outfit.',
  'Review due flashcards before starting a new chapter to keep your spaced repetition queue light.',
  'Explaining a concept out loud in your own words reveals gaps twice as fast as re-reading notes.',
];

const NEW_YEAR_STUDY_TIPS: readonly string[] = [
  'Start the new year strong — short, daily Climb Camps lock concepts into memory faster than long cramming sessions.',
  'The limited 2027 New Year Suit quest opens in the Shop on January 1: complete 20 Camps and earn 1,000 XP before January 10!',
  'Review due flashcards before starting a new chapter to keep your spaced repetition queue light.',
  'Use active recall in quizzes first—checking the explanation right after boosts retention.',
  'Build your streak steadily; a Streak Freeze protects your progress on unexpectedly busy days.',
  'Break tough chapters into small climbs and celebrate each camp milestone along the way.',
];

const NEW_YEAR_CONFETTI_COLORS = ['#EAB308', '#F08074', '#64A9A3', '#FDE68A'];

interface AmbientFlake {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
}

function buildAmbientFlakes(count: number): AmbientFlake[] {
  const flakes: AmbientFlake[] = [];
  for (let i = 0; i < count; i++) {
    const seed = (i * 9301 + 49297) % 233280;
    const r1 = seed / 233280;
    const r2 = ((seed * 7 + 13) % 233280) / 233280;
    const r3 = ((seed * 11 + 29) % 233280) / 233280;
    flakes.push({
      id: i,
      leftPct: Math.round(r1 * 1000) / 10,
      sizePx: 2 + Math.round(r2 * 3),
      durationSec: 7.5 + r3 * 6.5,
      delaySec: -(r2 * 9),
      driftPx: Math.round((r3 - 0.5) * 30),
      opacity: 0.35 + r1 * 0.45,
    });
  }
  return flakes;
}

export const AppLoadingScreen: React.FC<AppLoadingScreenProps> = ({
  isReady,
  statusText,
  onComplete,
  minDurationMs = 2100,
  musicMuted = false,
  musicNeedsGesture = false,
  onToggleMusic,
}) => {
  const rawChristmasActive = useChristmasSeasonActive();
  const newYearActive = useNewYearDecorationsActive();
  const christmasActive = rawChristmasActive && !newYearActive;
  const isNightTheme = christmasActive || newYearActive;
  const prefersReducedMotion = useReducedMotion();
  const tips = newYearActive
    ? NEW_YEAR_STUDY_TIPS
    : christmasActive
    ? CHRISTMAS_STUDY_TIPS
    : GENERAL_STUDY_TIPS;

  const [tipIndex, setTipIndex] = useState<number>(() =>
    Math.floor(Math.random() * GENERAL_STUDY_TIPS.length) % tips.length
  );
  const [progress, setProgress] = useState<number>(6);
  const [imageError, setImageError] = useState<boolean>(false);

  const startedAtRef = useRef<number>(Date.now());
  const finishedRef = useRef<boolean>(false);
  const ambientFlakes = useMemo(() => buildAmbientFlakes(24), []);

  // Reset fallback flag if artwork switches at season boundary
  useEffect(() => {
    setImageError(false);
  }, [christmasActive, newYearActive]);

  // Rotate study tips gently while screen is visible
  useEffect(() => {
    const id = window.setInterval(() => {
      setTipIndex((prev) => (prev + 1) % tips.length);
    }, 2800);
    return () => window.clearInterval(id);
  }, [tips.length]);

  // Smooth progress driver coupled to real readiness + clean minimum showcase duration
  useEffect(() => {
    let rafId = 0;
    let completeTimer: number | null = null;

    const tick = () => {
      const elapsed = Date.now() - startedAtRef.current;
      const minFraction = Math.min(1, elapsed / Math.max(400, minDurationMs));

      setProgress((prev) => {
        if (finishedRef.current) return 100;
        let target: number;
        if (!isReady) {
          target = Math.min(82, 8 + minFraction * 74);
        } else {
          target = minFraction < 1 ? Math.max(prev, 10 + minFraction * 88) : 100;
        }
        const next = prev + (target - prev) * 0.14;
        if (isReady && minFraction >= 1 && next >= 99.1) {
          return 100;
        }
        return Math.min(99.4, Math.max(prev, next));
      });

      if (isReady && elapsed >= minDurationMs && !finishedRef.current) {
        finishedRef.current = true;
        setProgress(100);
        completeTimer = window.setTimeout(() => {
          onComplete?.();
        }, 260);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (completeTimer !== null) window.clearTimeout(completeTimer);
    };
  }, [isReady, minDurationMs, onComplete]);

  const roundedPercent = Math.round(progress);
  const currentTip = tips[tipIndex % tips.length];
  const artworkSrc = newYearActive
    ? NEW_YEAR_OLLIE_PORTRAIT_SRC
    : christmasActive
    ? CHRISTMAS_OLLIE_SLEIGH_PORTRAIT_SRC
    : ollieAlpinePortrait;
  const artworkAlt = newYearActive
    ? 'Ollie wearing a 2027 party hat and starry navy sweater on a lantern-lit rooftop watching fireworks over the city'
    : christmasActive
    ? 'Ollie wearing a Santa suit flying a reindeer sleigh over a snowy village under the moon'
    : 'Hand-painted watercolor illustration of Ollie the snowy owl gliding over alpine mountains with a wool scarf and satchel';

  const resolvedStatus =
    roundedPercent >= 100
      ? 'Ready to climb!'
      : statusText ||
        (roundedPercent < 35
          ? 'Starting Alpinova™...'
          : roundedPercent < 72
          ? 'Loading your study library...'
          : 'Preparing your workspace...');

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label="Loading Alpinova"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0.12 : 0.4, ease: [0.16, 1, 0.3, 1] }}
      className={`fixed inset-0 z-[120] overflow-hidden select-none ${
        newYearActive ? 'bg-[#0b1128]' : christmasActive ? 'bg-[#17214a]' : 'bg-[#e3ebec]'
      }`}
    >
      {/* Atmospheric side backdrop for non-seasonal portrait artwork on widescreen desktop */}
      {!isNightTheme && !imageError && (
        <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
          <img
            src={artworkSrc}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center scale-110 blur-2xl opacity-55"
          />
          <div className="absolute inset-0 bg-[#eef2ee]/45" />
        </div>
      )}

      {/* Full-screen artwork: dedicated landscape & portrait images during New Year & Christmas updates */}
      <div className="absolute inset-0 flex items-center justify-center">
        {!imageError ? (
          newYearActive ? (
            <picture className="w-full h-full">
              <source
                media="(orientation: landscape)"
                srcSet={NEW_YEAR_OLLIE_LANDSCAPE_SRC}
              />
              <motion.img
                src={NEW_YEAR_OLLIE_PORTRAIT_SRC}
                alt={artworkAlt}
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                initial={prefersReducedMotion ? undefined : { opacity: 0.92, scale: 1.015 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                loading="eager"
                decoding="async"
                className="w-full h-full object-cover object-center"
              />
            </picture>
          ) : christmasActive ? (
            <picture className="w-full h-full">
              <source
                media="(orientation: landscape)"
                srcSet={CHRISTMAS_OLLIE_SLEIGH_LANDSCAPE_SRC}
              />
              <motion.img
                src={CHRISTMAS_OLLIE_SLEIGH_PORTRAIT_SRC}
                alt={artworkAlt}
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                initial={prefersReducedMotion ? undefined : { opacity: 0.92, scale: 1.015 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                loading="eager"
                decoding="async"
                className="w-full h-full object-cover object-center"
              />
            </picture>
          ) : (
            <motion.img
              src={artworkSrc}
              alt={artworkAlt}
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              initial={prefersReducedMotion ? undefined : { opacity: 0.92, scale: 1.015 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              loading="eager"
              decoding="async"
              className="w-full h-full object-cover object-center md:w-auto md:max-w-full md:aspect-[9/16] md:shadow-[0_0_80px_rgba(30,41,59,0.14)]"
            />
          )
        ) : (
          <div
            className={`w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center ${
              newYearActive
                ? 'bg-gradient-to-b from-[#0b1128] via-[#17234d] to-[#0f1630] text-white'
                : christmasActive
                ? 'bg-gradient-to-b from-[#1a2452] via-[#26366d] to-[#131b3d] text-white'
                : 'bg-gradient-to-b from-[#dbe7ec] via-[#f4f6f2] to-[#e4ece7] text-slate-800'
            }`}
          >
            {newYearActive ? (
              <Sparkles className="w-12 h-12 text-amber-300" aria-hidden="true" />
            ) : (
              <Snowflake
                className={`w-12 h-12 ${christmasActive ? 'text-sky-200' : 'text-slate-600'}`}
                aria-hidden="true"
              />
            )}
            <p className="font-display text-xl font-bold">
              {newYearActive
                ? 'Ollie is celebrating the New Year'
                : christmasActive
                ? 'Ollie is flying over the winter village'
                : 'Ready for your next climb'}
            </p>
          </div>
        )}
      </div>

      {/* Subtle falling confetti specks during New Year, snow during Christmas */}
      {isNightTheme && !prefersReducedMotion && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {ambientFlakes.map((flake) => (
            <motion.span
              key={flake.id}
              className={`absolute -top-2 ${newYearActive ? 'rounded-[2px] rotate-12' : 'rounded-full bg-white'}`}
              style={{
                left: `${flake.leftPct}%`,
                width: `${newYearActive ? flake.sizePx + 2 : flake.sizePx}px`,
                height: `${newYearActive ? Math.max(2, flake.sizePx - 1) : flake.sizePx}px`,
                opacity: flake.opacity,
                ...(newYearActive
                  ? { backgroundColor: NEW_YEAR_CONFETTI_COLORS[flake.id % NEW_YEAR_CONFETTI_COLORS.length] }
                  : {}),
              }}
              animate={{
                y: ['0vh', '106vh'],
                x: [0, flake.driftPx, 0],
                ...(newYearActive ? { rotate: [0, flake.id % 2 === 0 ? 180 : -180] } : {}),
              }}
              transition={{
                duration: flake.durationSec,
                repeat: Infinity,
                ease: 'linear',
                delay: flake.delaySec,
              }}
            />
          ))}
        </div>
      )}

      {/* Measured top & bottom gradient scrims for crisp text legibility */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b ${
          isNightTheme
            ? 'from-[#080f24]/82 via-[#101a3b]/40 to-transparent'
            : 'from-[#e4ecee]/85 via-[#eaf0f1]/40 to-transparent'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t ${
          isNightTheme
            ? 'from-[#080e22]/92 via-[#111938]/74 to-transparent'
            : 'from-[#f4f3ec]/95 via-[#f4f3ec]/78 to-transparent'
        }`}
      />

      {/* Foreground HUD overlay: Top App Name, Bottom Tips + Loading Bar */}
      <div className="relative z-10 w-full h-full flex flex-col justify-between">
        {/* Quiet top-right music toggle during Christmas update */}
        {christmasActive && onToggleMusic && (
          <button
            type="button"
            onClick={onToggleMusic}
            aria-label={
              musicMuted || musicNeedsGesture ? 'Play loading music' : 'Mute loading music'
            }
            title={
              musicMuted || musicNeedsGesture ? 'Play music' : 'Mute music'
            }
            className="absolute top-5 right-5 sm:top-7 sm:right-7 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-[#0f1636]/45 text-white/90 border border-white/20 backdrop-blur-sm hover:bg-[#0f1636]/65 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/80"
          >
            {musicMuted || musicNeedsGesture ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}

        {/* Top zone: App Name */}
        <header className="w-full pt-9 sm:pt-11 px-6 flex flex-col items-center text-center shrink-0">
          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center gap-1"
          >
            <AppLogo
              size="lg"
              wordmarkClassName={`text-2xl sm:text-3xl font-bold tracking-tight ${
                isNightTheme
                  ? 'text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.4)]'
                  : 'text-slate-900'
              }`}
            />
            {newYearActive ? (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-100/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span>New Year Edition</span>
                <span aria-hidden="true">·</span>
                <span>Learn, climb &amp; celebrate</span>
              </p>
            ) : christmasActive ? (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-100/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
                <Snowflake className="w-3.5 h-3.5 text-amber-200" aria-hidden="true" />
                <span>Winter Edition</span>
                <span aria-hidden="true">·</span>
                <span>Learn, climb &amp; celebrate</span>
              </p>
            ) : null}
          </motion.div>
        </header>

        {/* Bottom zone: Rotating tips directly above the bottom loading bar */}
        <footer className="w-full px-6 pb-8 sm:pb-10 pt-4 flex flex-col items-center gap-4 shrink-0">
          {/* Tips */}
          <div className="w-full max-w-md sm:max-w-lg min-h-[3.25rem] flex items-center justify-center text-center">
            <AnimatePresence mode="wait">
              <motion.p
                key={`${newYearActive ? 'ny' : christmasActive ? 'x' : 'd'}_${tipIndex}`}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -5 }}
                transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                className={`text-[13.5px] sm:text-[15px] leading-relaxed font-medium max-w-[46ch] text-balance ${
                  isNightTheme
                    ? 'text-slate-100 drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]'
                    : 'text-slate-800'
                }`}
              >
                <span
                  className={`font-semibold ${
                    isNightTheme ? 'text-amber-300' : 'text-[#8c4b2b]'
                  }`}
                >
                  Tip
                </span>
                <span
                  className={`mx-2 ${isNightTheme ? 'text-white/50' : 'text-slate-500'}`}
                  aria-hidden="true"
                >
                  ·
                </span>
                <span>{currentTip}</span>
              </motion.p>
            </AnimatePresence>
          </div>

          {/* Bottom loading bar */}
          <div className="w-full max-w-md sm:max-w-lg space-y-2">
            <div
              className={`flex items-center justify-between gap-4 text-xs sm:text-[13px] font-medium ${
                isNightTheme
                  ? 'text-slate-100 drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]'
                  : 'text-slate-700'
              }`}
            >
              <span className="truncate">{resolvedStatus}</span>
              <span
                className={`font-mono tabular-nums font-semibold shrink-0 ${
                  isNightTheme ? 'text-white' : 'text-slate-900'
                }`}
              >
                {roundedPercent}%
              </span>
            </div>
            <div
              className={`relative h-2 w-full rounded-full overflow-hidden ${
                isNightTheme ? 'bg-white/20' : 'bg-slate-900/12'
              }`}
              role="progressbar"
              aria-valuenow={roundedPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={resolvedStatus}
            >
              <div
                className={`h-full w-full origin-left rounded-full transition-transform duration-150 ease-out ${
                  newYearActive
                    ? 'bg-gradient-to-r from-[#64A9A3] via-[#EAB308] to-[#F08074]'
                    : christmasActive
                    ? 'bg-gradient-to-r from-[#dc2626] via-[#f59e0b] to-[#fde047]'
                    : 'bg-gradient-to-r from-[#3a6b56] via-[#4a7d6c] to-[#8c4b2b]'
                }`}
                style={{ transform: `scaleX(${Math.max(0.02, progress / 100)})` }}
              />
            </div>
          </div>
        </footer>
      </div>
    </motion.div>
  );
};
