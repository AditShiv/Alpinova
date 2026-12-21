import React from 'react';
import { Award, Compass, Moon, Sparkles } from 'lucide-react';
import {
  ClimberTitleStyle,
  getClimberTitleOption,
  isValidClimberTitleStyle,
  isValidNameplateEffectStyle,
  NameplateEffectStyle,
} from '../lib/userCosmetics';

interface ClimberTitleTagProps {
  titleStyle?: ClimberTitleStyle | string | null;
  compact?: boolean;
}

/**
 * Refined academic rank tagline displayed cleanly next to or below a student's name
 * without garish pill stacks.
 */
export const ClimberTitleTag: React.FC<ClimberTitleTagProps> = ({
  titleStyle,
  compact = false,
}) => {
  if (!isValidClimberTitleStyle(titleStyle)) return null;
  const opt = getClimberTitleOption(titleStyle);
  if (!opt) return null;

  const palette =
    titleStyle === 'night_owl'
      ? {
          wrap: 'text-indigo-800 border-indigo-200/90 bg-indigo-50/75',
          icon: <Moon className="w-3 h-3 text-indigo-600 shrink-0" />,
        }
      : titleStyle === 'centum_hunter'
      ? {
          wrap: 'text-amber-900 border-amber-300/90 bg-amber-50/85',
          icon: <Award className="w-3 h-3 text-amber-600 shrink-0" />,
        }
      : titleStyle === 'peak_chaser'
      ? {
          wrap: 'text-emerald-900 border-emerald-200/90 bg-emerald-50/75',
          icon: <Compass className="w-3 h-3 text-emerald-600 shrink-0" />,
        }
      : {
          wrap: 'text-sky-900 border-sky-200/90 bg-sky-50/75',
          icon: <Sparkles className="w-3 h-3 text-sky-600 shrink-0" />,
        };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border font-semibold tracking-tight whitespace-nowrap shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${palette.wrap}`}
      title={opt.tagline}
    >
      {palette.icon}
      <span>{opt.label}</span>
    </span>
  );
};

const SNOWFLAKE_POSITIONS: ReadonlyArray<{
  left: string;
  delay: string;
  duration: string;
  size: number;
}> = [
  { left: '8%', delay: '0s', duration: '3.2s', size: 7 },
  { left: '22%', delay: '-1.4s', duration: '3.8s', size: 6 },
  { left: '39%', delay: '-0.7s', duration: '3.1s', size: 8 },
  { left: '54%', delay: '-2.2s', duration: '3.6s', size: 6 },
  { left: '71%', delay: '-1.1s', duration: '3.3s', size: 7 },
  { left: '86%', delay: '-2.7s', duration: '3.9s', size: 6 },
  { left: '94%', delay: '-0.4s', duration: '3.0s', size: 7 },
];

export function getNameplateRowClass(effect?: NameplateEffectStyle | string | null): string {
  if (!isValidNameplateEffectStyle(effect)) return '';
  if (effect === 'gold_shimmer') {
    return 'bg-gradient-to-r from-amber-50/85 via-yellow-50/65 to-amber-50/85';
  }
  return 'bg-gradient-to-r from-sky-50/80 via-cyan-50/55 to-indigo-50/75';
}

export function getNameplateCardAccentClass(effect?: NameplateEffectStyle | string | null): string {
  if (!isValidNameplateEffectStyle(effect)) return '';
  if (effect === 'gold_shimmer') {
    return 'ring-1 ring-amber-300/70 bg-gradient-to-br from-amber-50/90 via-yellow-50/50 to-white';
  }
  return 'ring-1 ring-sky-300/70 bg-gradient-to-br from-sky-50/85 via-cyan-50/45 to-white';
}

interface NameplateEffectOverlayProps {
  effect?: NameplateEffectStyle | string | null;
}

/**
 * Subtle GPU-composited Metallic Gold Shimmer or Falling Snow Particles layer.
 * Mount inside any `relative overflow-hidden` leaderboard cell, podium card, or profile banner.
 */
export const NameplateEffectOverlay: React.FC<NameplateEffectOverlayProps> = ({ effect }) => {
  if (!isValidNameplateEffectStyle(effect)) return null;

  if (effect === 'gold_shimmer') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      >
        <div
          className="alpinova-shimmer-beam absolute inset-y-0 left-0 w-1/3"
          style={{
            background:
              'linear-gradient(90deg, rgba(251,191,36,0) 0%, rgba(253,230,138,0.48) 50%, rgba(251,191,36,0) 100%)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
    >
      {SNOWFLAKE_POSITIONS.map((flake, idx) => (
        <span
          key={idx}
          className="alpinova-snow-particle absolute -top-2 inline-flex items-center justify-center text-sky-500/70"
          style={{
            left: flake.left,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
          }}
        >
          <svg width={flake.size} height={flake.size} viewBox="0 0 12 12" fill="none">
            <circle cx="6" cy="6" r="2.3" fill="currentColor" opacity="0.65" />
            <path
              d="M6 1V11M1 6H11M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
        </span>
      ))}
    </div>
  );
};
