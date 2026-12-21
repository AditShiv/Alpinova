import React, { useEffect, useState } from 'react';
import { Sparkles, Trophy, X } from 'lucide-react';
import {
  getVictoryConfettiOption,
  subscribeVictoryCelebrations,
  VictoryCelebrationPayload,
  VictoryConfettiStyle,
} from '../lib/userCosmetics';

interface ParticleSpec {
  id: number;
  startX: number;
  startY: number;
  tx: number;
  ty: number;
  rot: number;
  dur: number;
  delay: number;
  size: number;
  color: string;
  shape: 'star' | 'snow' | 'spark';
}

const STAR_COLORS = ['#F59E0B', '#FBBF24', '#FDE68A', '#D97706', '#10B981'];
const SNOW_COLORS = ['#38BDF8', '#7DD3FC', '#E0F2FE', '#0EA5E9', '#A5F3FC'];
const FIREWORK_COLORS = ['#F59E0B', '#6366F1', '#10B981', '#EC4899', '#38BDF8'];

function buildParticlesForStyle(style: VictoryConfettiStyle): ParticleSpec[] {
  const list: ParticleSpec[] = [];

  if (style === 'golden_stars') {
    for (let i = 0; i < 28; i += 1) {
      const sideOrigin = i % 2 === 0 ? 18 + (i % 7) * 4 : 82 - (i % 7) * 4;
      const spreadX = (Math.sin(i * 1.9) * 260) | 0;
      const spreadY = (-120 - (i % 5) * 35) + (i % 3) * 110;
      list.push({
        id: i,
        startX: sideOrigin,
        startY: 36 + (i % 4) * 5,
        tx: spreadX,
        ty: spreadY,
        rot: 140 + (i % 5) * 55,
        dur: 1.9 + (i % 4) * 0.25,
        delay: (i % 6) * 0.06,
        size: 14 + (i % 4) * 4,
        color: STAR_COLORS[i % STAR_COLORS.length],
        shape: 'star',
      });
    }
    return list;
  }

  if (style === 'snowbursts') {
    for (let i = 0; i < 30; i += 1) {
      const startX = 10 + ((i * 7) % 82);
      const tx = Math.round(Math.cos(i * 1.4) * 140);
      const ty = 220 + (i % 5) * 45;
      list.push({
        id: i,
        startX,
        startY: 8 + (i % 4) * 6,
        tx,
        ty,
        rot: 120 + (i % 4) * 60,
        dur: 2.1 + (i % 4) * 0.22,
        delay: (i % 7) * 0.07,
        size: 13 + (i % 4) * 4,
        color: SNOW_COLORS[i % SNOW_COLORS.length],
        shape: 'snow',
      });
    }
    return list;
  }

  // Summit Fireworks: 2 radial firework blooms (left-top + right-top)
  const centers = [
    { x: 24, y: 28 },
    { x: 76, y: 24 },
  ];
  let idx = 0;
  for (let b = 0; b < centers.length; b += 1) {
    const center = centers[b];
    const spokes = 14;
    for (let s = 0; s < spokes; s += 1) {
      const angle = (Math.PI * 2 * s) / spokes;
      const dist = 115 + (s % 3) * 38;
      list.push({
        id: idx++,
        startX: center.x,
        startY: center.y,
        tx: Math.round(Math.cos(angle) * dist),
        ty: Math.round(Math.sin(angle) * dist),
        rot: 0,
        dur: 1.45 + (s % 3) * 0.22,
        delay: b * 0.28 + (s % 3) * 0.04,
        size: 11 + (s % 3) * 3,
        color: FIREWORK_COLORS[(s + b) % FIREWORK_COLORS.length],
        shape: 'spark',
      });
    }
  }
  return list;
}

export const VictoryCelebrationOverlay: React.FC = () => {
  const [active, setActive] = useState<VictoryCelebrationPayload | null>(null);
  const [particles, setParticles] = useState<ParticleSpec[]>([]);

  useEffect(() => {
    let dismissTimer: number | undefined;

    const unsubscribe = subscribeVictoryCelebrations((payload) => {
      if (dismissTimer) {
        window.clearTimeout(dismissTimer);
      }
      setParticles(buildParticlesForStyle(payload.style));
      setActive(payload);
      dismissTimer = window.setTimeout(() => {
        setActive(null);
      }, 3400);
    });

    return () => {
      unsubscribe();
      if (dismissTimer) window.clearTimeout(dismissTimer);
    };
  }, []);

  if (!active) return null;

  const styleMeta = getVictoryConfettiOption(active.style);
  const headline =
    active.headline ||
    (active.reason === 'league_promoted'
      ? 'League Promoted!'
      : active.reason === 'finals_winner'
      ? 'K2 Finals Champion!'
      : active.reason === 'shop_preview'
      ? `${styleMeta?.label || 'Celebration'} Preview`
      : '100% Quiz Mastery!');

  const subtitle =
    active.subtitle ||
    (active.reason === 'league_promoted'
      ? 'Your summit climb carried you into the next tier.'
      : active.reason === 'finals_winner'
      ? 'Flawless summit victory in the K2 Finals.'
      : active.reason === 'shop_preview'
      ? 'Plays automatically on 100% quiz scores and league promotions.'
      : 'Every question conquered cleanly — Centum celebration!');

  return (
    <div
      className="fixed inset-0 z-[70] pointer-events-none overflow-hidden select-none"
      aria-live="polite"
    >
      {/* Floating compact celebratory toast */}
      <div className="pt-5 px-4 flex justify-center">
        <div className="pointer-events-auto inline-flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/95 text-white border border-amber-300/60 shadow-xl animate-fadeIn max-w-md">
          <span className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
            {active.reason === 'league_promoted' || active.reason === 'finals_winner' ? (
              <Trophy className="w-4 h-4 text-amber-300" />
            ) : (
              <Sparkles className="w-4 h-4 text-amber-300" />
            )}
          </span>
          <div className="min-w-0">
            <p className="font-fredoka text-sm leading-tight text-amber-200">{headline}</p>
            <p className="text-[11px] text-slate-200 truncate">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setActive(null)}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Close celebration notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* GPU-composited SVG particles */}
      {particles.map((p) => (
        <span
          key={`${active.id}_${p.id}`}
          className={
            p.shape === 'spark'
              ? 'alpinova-firework-spark absolute'
              : 'alpinova-victory-particle absolute'
          }
          style={
            {
              left: `${p.startX}%`,
              top: `${p.startY}%`,
              color: p.color,
              animationDelay: `${p.delay}s`,
              '--vc-tx': `${p.tx}px`,
              '--vc-ty': `${p.ty}px`,
              '--vc-rot': `${p.rot}deg`,
              '--vc-dur': `${p.dur}s`,
              '--fw-tx': `${p.tx}px`,
              '--fw-ty': `${p.ty}px`,
              '--fw-dur': `${p.dur}s`,
            } as React.CSSProperties
          }
        >
          {p.shape === 'star' && (
            <svg width={p.size} height={p.size} viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2L14.9 8.6L22 9.3L16.6 14L18.2 21L12 17.3L5.8 21L7.4 14L2 9.3L9.1 8.6L12 2Z" />
            </svg>
          )}
          {p.shape === 'snow' && (
            <svg width={p.size} height={p.size} viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="3.2" fill="currentColor" />
              <path
                d="M12 2V22M2 12H22M4.9 4.9L19.1 19.1M19.1 4.9L4.9 19.1"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          )}
          {p.shape === 'spark' && (
            <svg width={p.size} height={p.size} viewBox="0 0 16 16" fill="currentColor">
              <circle cx="8" cy="8" r="4.5" />
              <circle cx="8" cy="8" r="7.5" fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" />
            </svg>
          )}
        </span>
      ))}
    </div>
  );
};
