import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  CheckCircle2,
  Flag,
  Mountain,
  RotateCcw,
  Share2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  HeroicScoreHandle,
  isQuizSoundMuted,
  setQuizSoundMuted,
  startSummitHeroicScore,
} from '../lib/quizAudio';

interface SummitCutsceneProps {
  isOpen: boolean;
  courseTitle: string;
  totalQuestions: number;
  earnedMarks?: number;
  maxTotalMarks?: number;
  altitudeMeters?: number;
  attemptNumber?: number;
  isLight?: boolean;
  subtitle?: string;
  onShareAchievement?: () => void;
  onComplete: () => void;
}

export function formatOrdinalAttempt(n: number): string {
  const safe = Math.max(1, Math.round(n || 1));
  const mod100 = safe % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${safe}th`;
  switch (safe % 10) {
    case 1:
      return `${safe}st`;
    case 2:
      return `${safe}nd`;
    case 3:
      return `${safe}rd`;
    default:
      return `${safe}th`;
  }
}

const CUTSCENE_DURATION_MS = 10800;

interface EmberMote {
  id: number;
  xPct: number;
  delay: number;
  duration: number;
  driftX: number;
  size: number;
  color: string;
}

interface StormStreak {
  id: number;
  yPct: number;
  width: number;
  delay: number;
  duration: number;
  opacity: number;
}

export const SummitCutscene: React.FC<SummitCutsceneProps> = ({
  isOpen,
  courseTitle,
  totalQuestions,
  earnedMarks,
  maxTotalMarks,
  altitudeMeters = 4800,
  attemptNumber = 1,
  subtitle,
  onShareAchievement,
  onComplete,
}) => {
  // Beat 0: Storm Ridge Ascent (0 - 2.25s)
  // Beat 1: Banner Strike & Sky Break (2.25 - 5.25s)
  // Beat 2: Sweeping Panoramic Glory (5.25 - 7.35s)
  // Beat 3: Hero Victory Crest Reveal (7.35 - 10.8s)
  const [beat, setBeat] = useState<0 | 1 | 2 | 3>(0);
  const [runNonce, setRunNonce] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [soundMuted, setSoundMutedState] = useState(() => isQuizSoundMuted());
  const scoreHandleRef = useRef<HeroicScoreHandle | null>(null);

  const stormStreaks = useMemo<StormStreak[]>(() => {
    return Array.from({ length: 14 }, (_, i) => ({
      id: i,
      yPct: 10 + ((i * 19) % 72),
      width: 90 + (i % 4) * 55,
      delay: (i % 5) * 0.16,
      duration: 0.65 + (i % 3) * 0.18,
      opacity: 0.25 + (i % 3) * 0.15,
    }));
  }, []);

  const embers = useMemo<EmberMote[]>(() => {
    const palette = ['#FDE047', '#F59E0B', '#34D399', '#FEF9C3', '#38BDF8'];
    return Array.from({ length: 24 }, (_, i) => ({
      id: i,
      xPct: 8 + ((i * 37) % 84),
      delay: (i % 7) * 0.24,
      duration: 2.8 + (i % 4) * 0.55,
      driftX: i % 2 === 0 ? 34 : -34,
      size: 4 + (i % 3) * 2.5,
      color: palette[i % palette.length],
    }));
  }, []);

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
        if (custom.detail.muted) {
          scoreHandleRef.current?.stop();
        }
      }
    };
    window.addEventListener('summitpath-quiz-sfx-change', onSfxChange);
    return () => window.removeEventListener('summitpath-quiz-sfx-change', onSfxChange);
  }, []);

  const stopAudio = useCallback(() => {
    scoreHandleRef.current?.stop();
    scoreHandleRef.current = null;
  }, []);

  const handleFinish = useCallback(() => {
    stopAudio();
    onComplete();
  }, [onComplete, stopAudio]);

  useEffect(() => {
    if (!isOpen) {
      stopAudio();
      return;
    }

    stopAudio();
    scoreHandleRef.current = startSummitHeroicScore();

    if (reducedMotion) {
      setBeat(3);
      const doneTimer = window.setTimeout(handleFinish, 5200);
      return () => {
        window.clearTimeout(doneTimer);
        stopAudio();
      };
    }

    setBeat(0);
    const t1 = window.setTimeout(() => setBeat(1), 2250);
    const t2 = window.setTimeout(() => setBeat(2), 5250);
    const t3 = window.setTimeout(() => setBeat(3), 7350);
    const tDone = window.setTimeout(handleFinish, CUTSCENE_DURATION_MS);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(tDone);
      stopAudio();
    };
  }, [isOpen, runNonce, handleFinish, reducedMotion, stopAudio]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleFinish();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleFinish]);

  const handleToggleMute = () => {
    const nextMuted = !soundMuted;
    setQuizSoundMuted(nextMuted);
    setSoundMutedState(nextMuted);
    if (nextMuted) {
      stopAudio();
    } else if (beat < 3) {
      scoreHandleRef.current = startSummitHeroicScore();
    }
  };

  if (!isOpen) return null;

  const marksSummary =
    typeof earnedMarks === 'number' && typeof maxTotalMarks === 'number' && maxTotalMarks > 0
      ? `${earnedMarks}/${maxTotalMarks}`
      : '100%';
  const attemptOrdinal = formatOrdinalAttempt(attemptNumber);
  const attemptLabel = `${attemptOrdinal} Attempt`;

  // Dynamic camera framing across the 4 dramatic acts
  const cameraAnimate = reducedMotion
    ? { scale: 1, x: 0, y: 0 }
    : beat === 0
    ? { scale: [1.24, 1.34], x: [28, 0], y: [-18, -28] }
    : beat === 1
    ? {
        scale: [1.34, 1.18],
        x: [0, -10, 10, -6, 4, 0],
        y: [-28, 12, -10, 6, -3, -8],
      }
    : { scale: 1, x: 0, y: 0 };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Heroic Summit Victory Cutscene"
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden select-none bg-slate-950 text-white"
    >
      {/* CAMERA CONTAINER (GPU-composited zoom, pan & impact tremor) */}
      <motion.div
        key={`cam-${runNonce}`}
        animate={cameraAnimate}
        transition={
          beat === 1
            ? { duration: 0.75, ease: [0.16, 1, 0.3, 1] }
            : { duration: 2.2, ease: [0.22, 1, 0.36, 1] }
        }
        className="absolute inset-0 w-full h-full will-change-transform"
      >
        <svg
          viewBox="0 0 1200 720"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="heroSkyNight" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#020617" />
              <stop offset="55%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#1E293B" />
            </linearGradient>
            <linearGradient id="heroSkyDawn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#090D1F" />
              <stop offset="44%" stopColor="#1E293B" />
              <stop offset="78%" stopColor="#9A3412" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
            <radialGradient id="heroSunburstCore" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FEF9C3" stopOpacity="0.98" />
              <stop offset="28%" stopColor="#FDE047" stopOpacity="0.72" />
              <stop offset="62%" stopColor="#EA580C" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="heroAuroraRibbon" x1="0" y1="0" x2="1" y2="0.3">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0" />
              <stop offset="35%" stopColor="#34D399" stopOpacity="0.36" />
              <stop offset="68%" stopColor="#38BDF8" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="heroRayGrad" x1="0.5" y1="1" x2="0.5" y2="0">
              <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.46" />
              <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="heroPeakLit" x1="0" y1="0" x2="0.7" y2="1">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="38%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#1E293B" />
            </linearGradient>
            <linearGradient id="heroPeakShade" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="100%" stopColor="#020617" />
            </linearGradient>
            <linearGradient id="heroSeaOfClouds" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0.88" />
            </linearGradient>
            <linearGradient id="heroHeadlamp" x1="0" y1="0.5" x2="1" y2="0.5">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.68" />
              <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Act I Dark Storm Sky -> Crossfading into Act II/III Blazing Dawn */}
          <rect x="-80" y="-80" width="1360" height="880" fill="url(#heroSkyNight)" />
          <motion.rect
            x="-80"
            y="-80"
            width="1360"
            height="880"
            fill="url(#heroSkyDawn)"
            initial={{ opacity: 0 }}
            animate={{ opacity: beat >= 1 ? 0.94 : 0 }}
            transition={{ duration: 1.4, ease: 'easeOut' }}
          />

          {/* Twinkling High-Altitude Starfield */}
          <g fill="#F8FAFC" opacity={beat >= 1 ? 0.48 : 0.78}>
            <circle cx="120" cy="95" r="1.7" className="mc-star" />
            <circle cx="240" cy="68" r="1.3" className="mc-star" style={{ animationDelay: '0.5s' }} />
            <circle cx="385" cy="112" r="1.8" fill="#FDE68A" className="mc-star" style={{ animationDelay: '1.3s' }} />
            <circle cx="790" cy="76" r="1.9" fill="#FDE68A" className="mc-star" style={{ animationDelay: '0.2s' }} />
            <circle cx="945" cy="118" r="1.4" className="mc-star" style={{ animationDelay: '1.8s' }} />
            <circle cx="1095" cy="82" r="1.6" className="mc-star" style={{ animationDelay: '0.9s' }} />
          </g>

          {/* Sweeping Polar Aurora Curtain */}
          <motion.path
            d="M -120 195 Q 310 70 620 170 T 1320 110 L 1320 285 Q 920 330 560 235 T -120 300 Z"
            fill="url(#heroAuroraRibbon)"
            initial={{ opacity: 0, x: -45 }}
            animate={{ opacity: beat >= 1 ? 0.95 : 0.25, x: 35 }}
            transition={{ duration: 4.8, ease: 'easeInOut' }}
          />

          {/* Volumetric Rotating Golden Sunburst & God Rays Behind Peak (Act II & III) */}
          <g transform="translate(600, 335)">
            <motion.g
              initial={{ opacity: 0, scale: 0.45 }}
              animate={{
                opacity: beat >= 1 ? 1 : 0.08,
                scale: beat >= 2 ? 1.26 : beat >= 1 ? 1.05 : 0.5,
              }}
              transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
            >
              <circle cx="0" cy="0" r="390" fill="url(#heroSunburstCore)" />
              {!reducedMotion && (
                <motion.g
                  animate={{ rotate: 360 }}
                  transition={{ duration: 46, repeat: Infinity, ease: 'linear' }}
                >
                  {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                    <polygon
                      key={deg}
                      points="-26,0 26,0 85,-420 -85,-420"
                      fill="url(#heroRayGrad)"
                      transform={`rotate(${deg})`}
                      opacity="0.55"
                    />
                  ))}
                </motion.g>
              )}
            </motion.g>

            {/* Expanding Shockwave Rings on Banner Impact */}
            {beat >= 1 && !reducedMotion && (
              <>
                <motion.circle
                  cx="0"
                  cy="0"
                  r="70"
                  fill="none"
                  stroke="#FDE047"
                  strokeWidth="4"
                  initial={{ scale: 0.35, opacity: 0.95 }}
                  animate={{ scale: 5.4, opacity: 0 }}
                  transition={{ duration: 1.45, ease: 'easeOut' }}
                />
                <motion.circle
                  cx="0"
                  cy="0"
                  r="60"
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="2.5"
                  initial={{ scale: 0.3, opacity: 0.85 }}
                  animate={{ scale: 4.5, opacity: 0 }}
                  transition={{ duration: 1.7, delay: 0.14, ease: 'easeOut' }}
                />
              </>
            )}
          </g>

          {/* Far Mountain Range Horizon */}
          <polygon
            points="-100,720 70,455 255,555 460,395 660,525 895,380 1125,515 1300,425 1300,720"
            fill="#0B1222"
            opacity="0.9"
          />

          {/* Parting Storm Clouds Splitting Left & Right at Impact */}
          <motion.g
            animate={{
              x: beat >= 1 ? -240 : 0,
              opacity: beat >= 1 ? 0.25 : 0.72,
            }}
            transition={{ duration: 2.2, ease: [0.22, 1, 0.36, 1] }}
            fill="#1E293B"
          >
            <ellipse cx="260" cy="310" rx="220" ry="62" />
            <ellipse cx="420" cy="285" rx="180" ry="54" />
          </motion.g>
          <motion.g
            animate={{
              x: beat >= 1 ? 240 : 0,
              opacity: beat >= 1 ? 0.25 : 0.72,
            }}
            transition={{ duration: 2.2, ease: [0.22, 1, 0.36, 1] }}
            fill="#1E293B"
          >
            <ellipse cx="940" cy="300" rx="225" ry="60" />
            <ellipse cx="775" cy="278" rx="185" ry="52" />
          </motion.g>

          {/* Sea of Clouds Rolling Below Summit Peak (Act II/III) */}
          <motion.path
            d="M -100 575 Q 180 515 440 565 Q 720 605 980 540 Q 1140 505 1320 555 L 1320 760 L -100 760 Z"
            fill="url(#heroSeaOfClouds)"
            animate={{ opacity: beat >= 1 ? 0.92 : 0.3 }}
            transition={{ duration: 1.6 }}
          />

          {/* TOWERING HERO SUMMIT CREST */}
          <g>
            {/* Lit granite/snow left ridge */}
            <polygon points="-40,760 600,330 600,760" fill="url(#heroPeakLit)" />
            {/* Dramatic shadowed right cliff face */}
            <polygon points="600,330 1240,760 600,760" fill="url(#heroPeakShade)" />
            {/* Sharp alpine crest ridges */}
            <polygon points="600,330 430,520 600,565" fill="#E2E8F0" opacity="0.28" />
            <polygon points="600,330 780,535 600,565" fill="#020617" opacity="0.45" />
            {/* Crisp summit snow cap */}
            <polygon
              points="600,330 392,478 468,466 532,494 600,455 670,492 730,464 806,478"
              fill="#F8FAFC"
              opacity="0.97"
            />
            <polygon
              points="600,330 600,455 670,492 730,464 806,478"
              fill="#94A3B8"
              opacity="0.4"
            />
          </g>

          {/* Soaring Alpine Eagles Circling the Conquered Peak (Act II/III) */}
          {beat >= 1 && !reducedMotion && (
            <g stroke="#FDE68A" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.88">
              <motion.path
                d="M 0 0 Q 12 -10 24 0 Q 36 -10 48 0"
                initial={{ x: 180, y: 270, opacity: 0 }}
                animate={{ x: [180, 520, 960], y: [270, 210, 175], opacity: [0, 1, 0] }}
                transition={{ duration: 4.8, ease: 'easeInOut' }}
              />
              <motion.path
                d="M 0 0 Q 9 -8 18 0 Q 27 -8 36 0"
                initial={{ x: 240, y: 310, opacity: 0 }}
                animate={{ x: [240, 580, 1020], y: [310, 245, 208], opacity: [0, 0.85, 0] }}
                transition={{ duration: 5.2, delay: 0.45, ease: 'easeInOut' }}
              />
            </g>
          )}

          {/* HEROIC SUMMIT BANNER (Plunges Down with Authority at Beat 1 Strike!) */}
          <g transform="translate(622, 336)">
            <motion.g
              initial={{ y: -140, opacity: 0 }}
              animate={
                beat >= 1
                  ? { y: 0, opacity: 1 }
                  : { y: -140, opacity: 0 }
              }
              transition={{ type: 'spring', stiffness: 320, damping: 16 }}
            >
              {/* Golden Pole Crown */}
              <line x1="0" y1="8" x2="0" y2="-92" stroke="#F8FAFC" strokeWidth="5" strokeLinecap="round" />
              <circle cx="0" cy="-95" r="5.5" fill="#FDE047" />
              {/* Flowing Pennant Banner */}
              <motion.polygon
                points="4,-90 86,-68 4,-46"
                fill="#10B981"
                stroke="#A7F3D0"
                strokeWidth="1.5"
                animate={reducedMotion ? undefined : { skewY: [0, 6, 0, -5, 0] }}
                transition={{ duration: 1.35, repeat: Infinity, ease: 'easeInOut' }}
              />
              <polygon points="4,-90 86,-68 4,-74" fill="#FDE047" opacity="0.28" />
              <text
                x="14"
                y="-63"
                fontSize="14"
                fontFamily="monospace"
                fontWeight="bold"
                fill="#FFFFFF"
              >
                100%
              </text>
            </motion.g>
          </g>

          {/* THE CONQUEROR: Mountaineer Hero Climbing the Knife-Edge & Raising Ice Axe */}
          <motion.g
            initial={{ x: 432, y: 452 }}
            animate={
              beat === 0
                ? { x: 568, y: 354 }
                : { x: 582, y: 342 }
            }
            transition={{ duration: 2.15, ease: [0.22, 1, 0.36, 1] }}
          >
            <g transform="scale(1.75)">
              <ellipse cx="0" cy="4" rx="15" ry="4.5" fill="#020617" opacity="0.5" />

              {/* Headlamp beam slicing the storm during Act I */}
              <motion.polygon
                points="7,-37 86,-56 86,-18"
                fill="url(#heroHeadlamp)"
                animate={{ opacity: beat === 0 ? 0.9 : 0.2 }}
                transition={{ duration: 0.7 }}
              />

              {/* Dramatic Long Hero Crimson Scarf/Cape whipping in the alpine wind */}
              <motion.path
                d="M -4 -30 Q -20 -35 -36 -25 Q -46 -20 -54 -27"
                stroke="#EF4444"
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
                animate={
                  reducedMotion
                    ? undefined
                    : {
                        d: [
                          'M -4 -30 Q -20 -35 -36 -25 Q -46 -20 -54 -27',
                          'M -4 -30 Q -22 -24 -38 -32 Q -48 -36 -56 -28',
                          'M -4 -30 Q -20 -35 -36 -25 Q -46 -20 -54 -27',
                        ],
                      }
                }
                transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
              />

              {/* Backpack */}
              <rect x="-13" y="-28" width="9" height="15" rx="3" fill="#0EA5E9" stroke="#0369A1" strokeWidth="1" />
              <ellipse cx="-8.5" cy="-29" rx="4.5" ry="2.2" fill="#F59E0B" />

              {/* Hero Stance Legs */}
              <line x1="-2" y1="-12" x2="-6" y2="-1" stroke="#1E293B" strokeWidth="4.3" strokeLinecap="round" />
              <line x1="3" y1="-12" x2="7" y2="-2" stroke="#0F172A" strokeWidth="4.3" strokeLinecap="round" />
              <ellipse cx="-6" cy="0" rx="3.8" ry="2.2" fill="#78350F" />
              <ellipse cx="7" cy="-1" rx="3.8" ry="2.2" fill="#78350F" />

              {/* Orange Alpine Jacket */}
              <rect x="-6.5" y="-29" width="13" height="18" rx="4" fill="#F97316" stroke="#C2410C" strokeWidth="1" />
              <line x1="-6" y1="-15" x2="6" y2="-15" stroke="#FDE047" strokeWidth="1.8" />

              {/* Raised Ice Axe Arm Victory Salute */}
              <motion.g
                animate={
                  beat >= 1
                    ? { rotate: -34, y: -6, x: 2 }
                    : { rotate: 6, y: 2, x: 0 }
                }
                transition={{ duration: 0.42, ease: 'easeOut' }}
              >
                <line x1="4" y1="-24" x2="15" y2="-32" stroke="#EA580C" strokeWidth="3.8" strokeLinecap="round" />
                <line x1="15" y1="-48" x2="15" y2="-12" stroke="#F1F5F9" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M 9 -48 L 20 -48 L 24 -43" fill="none" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
              </motion.g>

              {/* Helmet */}
              <circle cx="0" cy="-35" r="6.2" fill="#FDE68A" />
              <path d="M -7 -36 C -7 -43.5, 7 -43.5, 7 -36 Z" fill="#FACC15" stroke="#CA8A04" strokeWidth="1" />
              <rect x="4" y="-39.5" width="4" height="2.8" rx="1" fill="#FEF9C3" />
              <circle cx="3.2" cy="-34.2" r="1.1" fill="#0F172A" />
            </g>
          </motion.g>
        </svg>
      </motion.div>

      {/* ACT I BLIZZARD WIND STREAKS (Clears Away at Beat 1 Impact!) */}
      {beat === 0 && !reducedMotion && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          {stormStreaks.map((s) => (
            <motion.div
              key={s.id}
              initial={{ x: '-20vw', y: `${s.yPct}vh`, opacity: 0 }}
              animate={{ x: '120vw', y: `${s.yPct + 8}vh`, opacity: [0, s.opacity, 0] }}
              transition={{
                duration: s.duration,
                delay: s.delay,
                repeat: Infinity,
                ease: 'linear',
              }}
              style={{ width: `${s.width}px` }}
              className="absolute h-0.5 bg-gradient-to-r from-transparent via-sky-100 to-transparent rounded-full"
            />
          ))}
        </div>
      )}

      {/* ACT II GOLDEN SUMMIT IMPACT FLASH */}
      {beat >= 1 && !reducedMotion && (
        <motion.div
          key={`flash-${runNonce}`}
          initial={{ opacity: 0.78 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.95, ease: 'easeOut' }}
          className="absolute inset-0 pointer-events-none bg-gradient-to-b from-amber-100 via-amber-300/60 to-transparent"
          aria-hidden="true"
        />
      )}

      {/* ACT II & III ASCENDING GOLDEN EMBERS */}
      {beat >= 1 && !reducedMotion && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          {embers.map((m) => (
            <motion.div
              key={m.id}
              initial={{
                opacity: 0,
                x: `${m.xPct}vw`,
                y: '84vh',
                scale: 0.4,
                rotate: 0,
              }}
              animate={{
                opacity: [0, 1, 0.85, 0],
                x: `calc(${m.xPct}vw + ${m.driftX}px)`,
                y: ['84vh', '42vh', '8vh'],
                scale: [0.5, 1.25, 0.7],
                rotate: 240,
              }}
              transition={{
                duration: m.duration,
                delay: m.delay,
                repeat: Infinity,
                ease: 'easeOut',
              }}
              style={{
                width: `${m.size}px`,
                height: `${m.size}px`,
                backgroundColor: m.color,
              }}
              className="absolute rounded-sm"
            />
          ))}
        </div>
      )}

      {/* CINEMASCOPE WIDESCREEN LETTERBOX MATTE BARS */}
      <div className="pointer-events-none absolute top-0 inset-x-0 h-11 sm:h-14 bg-gradient-to-b from-black via-black/90 to-transparent z-10" />
      <div className="pointer-events-none absolute bottom-0 inset-x-0 h-20 sm:h-24 bg-gradient-to-t from-black via-black/90 to-transparent z-10" />

      {/* TOP CINEMATIC CONTROL STRIP */}
      <div className="absolute top-0 inset-x-0 z-30 px-4 sm:px-7 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-mono text-slate-300 tracking-wide">
          <Mountain className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="text-amber-300 font-semibold">Perfect Ascent</span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-300 font-semibold">{attemptLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate max-w-[160px] sm:max-w-xs">{courseTitle}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            title={soundMuted ? 'Unmute victory music' : 'Mute victory music'}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-black/65 hover:bg-black/85 border border-white/15 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            {soundMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 text-amber-300" />}
            <span className="hidden sm:inline">{soundMuted ? 'Unmute' : 'Music'}</span>
          </button>

          <button
            type="button"
            onClick={handleFinish}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-black/65 hover:bg-black/85 border border-white/20 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Skip</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* DRAMATIC SUBTITLE / STORY BEATS (ACT I, II, III) */}
      {beat < 3 && (
        <motion.div
          key={`beat-caption-${beat}-${runNonce}`}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-20 mt-auto mb-10 sm:mb-12 px-6 text-center max-w-2xl"
        >
          <p className="text-xs font-mono tracking-[0.2em] uppercase text-amber-300 mb-2 drop-shadow">
            {beat === 0
              ? `Final Ridge · ${attemptLabel} · ${altitudeMeters.toLocaleString()}m`
              : beat === 1
              ? `Banner Planted · ${attemptLabel} · Zero Mistakes`
              : `100% Score · ${attemptLabel} · Above Every Cloud`}
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight text-balance drop-shadow-xl">
            {beat === 0
              ? 'One final climb through the gale…'
              : beat === 1
              ? 'The summit falls to you.'
              : 'Flawless mastery etched at the peak.'}
          </h2>
        </motion.div>
      )}

      {/* ACT IV: HEROIC SUMMIT VICTORY CREST */}
      {beat === 3 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-20 max-w-xl w-[92%] mx-auto rounded-2xl bg-slate-950/88 border border-amber-300/35 backdrop-blur-xl p-6 sm:p-8 text-center shadow-2xl space-y-6"
        >
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-400/25 via-emerald-500/20 to-sky-500/20 border border-amber-300/45 flex items-center justify-center text-amber-300">
            <Trophy className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-mono text-amber-300">
              <span>Perfect Ascent</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-300 font-semibold">{attemptLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{altitudeMeters.toLocaleString()}m Peak</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight text-balance">
              Summit Conquered
            </h2>
            <p className="text-sm sm:text-base text-slate-300 max-w-md mx-auto leading-relaxed">
              {subtitle ||
                `Conquered on your ${attemptOrdinal} attempt of "${courseTitle}"—every question answered with complete mastery.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 text-left">
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Score</span>
              </div>
              <p className="font-mono text-lg font-bold text-emerald-300 tabular-nums">
                {marksSummary}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                <Flag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Perfect Qs</span>
              </div>
              <p className="font-mono text-lg font-bold text-amber-300 tabular-nums">
                {totalQuestions}/{totalQuestions}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                <Award className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Mistakes</span>
              </div>
              <p className="font-mono text-lg font-bold text-sky-300 tabular-nums">0</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {onShareAchievement && (
              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  onShareAchievement();
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-amber-400 hover:bg-amber-300 text-sm font-bold text-slate-950 transition-colors cursor-pointer whitespace-nowrap shadow-lg"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Achievement</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setRunNonce((n) => n + 1)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Watch Again</span>
            </button>
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Continue to Results</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* Smooth Bottom Progress Timeline */}
      <div className="absolute bottom-0 inset-x-0 z-30 h-1 bg-white/10">
        <motion.div
          key={`bar-${runNonce}`}
          className="h-full bg-gradient-to-r from-sky-400 via-amber-300 to-emerald-400 origin-left"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{
            duration: reducedMotion ? 5.2 : CUTSCENE_DURATION_MS / 1000,
            ease: 'linear',
          }}
        />
      </div>
    </div>
  );
};
