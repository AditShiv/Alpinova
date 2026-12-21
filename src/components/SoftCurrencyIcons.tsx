import React, { useId } from 'react';
import { motion } from 'motion/react';

export interface SoftCurrencyIconProps {
  className?: string;
  size?: number | string;
  animated?: boolean;
}

/**
 * Custom Duolingo-inspired soft 3D Trail Coin Icon.
 * Plump golden coin with warm highlights and a cute star/gem core.
 */
export const TrailCoinIcon: React.FC<SoftCurrencyIconProps> = ({
  className = 'w-5 h-5 shrink-0 inline-block',
  size,
  animated = false,
}) => {
  const uniqueId = useId().replace(/[:]/g, '_');
  const gradId = `coin_grad_${uniqueId}`;
  const rimGradId = `coin_rim_${uniqueId}`;

  const svgContent = (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Trail Coins"
      role="img"
    >
      <defs>
        <linearGradient id={gradId} x1="16" y1="2" x2="16" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE55C" />
          <stop offset="50%" stopColor="#FFC107" />
          <stop offset="100%" stopColor="#F57C00" />
        </linearGradient>
        <linearGradient id={rimGradId} x1="16" y1="4" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF9C4" />
          <stop offset="100%" stopColor="#FFA000" />
        </linearGradient>
        <filter id={`coin_sh_${uniqueId}`} x="-10%" y="-10%" width="125%" height="125%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1" floodColor="#E65100" floodOpacity="0.35" />
        </filter>
      </defs>

      <g filter={`url(#coin_sh_${uniqueId})`}>
        {/* Outer coin body */}
        <circle cx="16" cy="16" r="14" fill={`url(#${gradId})`} />
        {/* 3D bottom thickness */}
        <path d="M 4 18 C 4 24, 10 28, 16 28 C 22 28, 28 24, 28 18 C 28 23, 22 30, 16 30 C 10 30, 4 23, 4 18 Z" fill="#E65100" opacity="0.4" />
        {/* Inner rim */}
        <circle cx="16" cy="16" r="11" fill={`url(#${rimGradId})`} />
        {/* Sparkle star in center */}
        <path
          d="M 16 8
             Q 16 13, 21 13
             Q 16 13, 16 18
             Q 16 13, 11 13
             Q 16 13, 16 8 Z"
          fill="#FFFFFF"
        />
        <circle cx="16" cy="13" r="1.5" fill="#FF8F00" />
      </g>
    </svg>
  );

  if (animated) {
    return (
      <motion.div
        className="inline-flex items-center justify-center shrink-0"
        animate={{ y: [0, -2, 0], rotate: [0, 5, -5, 0] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
      >
        {svgContent}
      </motion.div>
    );
  }
  return svgContent;
};

/**
 * Custom Duolingo-inspired soft 3D XP Gem Icon.
 */
export const XpGemIcon: React.FC<SoftCurrencyIconProps> = ({
  className = 'w-5 h-5 shrink-0 inline-block',
  size,
  animated = false,
}) => {
  const uniqueId = useId().replace(/[:]/g, '_');
  const gemGradId = `gem_grad_${uniqueId}`;

  const svgContent = (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Mastery XP"
      role="img"
    >
      <defs>
        <linearGradient id={gemGradId} x1="16" y1="2" x2="16" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="50%" stopColor="#059669" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <filter id={`gem_sh_${uniqueId}`} x="-10%" y="-10%" width="125%" height="125%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1" floodColor="#064E3B" floodOpacity="0.4" />
        </filter>
      </defs>

      <g filter={`url(#gem_sh_${uniqueId})`}>
        {/* Diamond gem shape */}
        <path
          d="M 16 2 L 28 12 L 20 30 L 12 30 L 4 12 Z"
          fill={`url(#${gemGradId})`}
        />
        {/* Facet highlights */}
        <path d="M 16 2 L 28 12 L 16 16 Z" fill="#6EE7B7" opacity="0.6" />
        <path d="M 16 2 L 4 12 L 16 16 Z" fill="#A7F3D0" opacity="0.8" />
        <path d="M 4 12 L 16 16 L 12 30 Z" fill="#047857" opacity="0.5" />
      </g>
    </svg>
  );

  if (animated) {
    return (
      <motion.div
        className="inline-flex items-center justify-center shrink-0"
        animate={{ scale: [1, 1.06, 1], rotate: [0, 3, -3, 0] }}
        transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
      >
        {svgContent}
      </motion.div>
    );
  }
  return svgContent;
};

/**
 * Custom Duolingo-inspired soft 3D Flashcards Deck Icon.
 * Layered plump rounded cards with sky-blue gradient and crisp highlight lines.
 */
export const FlashcardDeckIcon: React.FC<SoftCurrencyIconProps> = ({
  className = 'w-5 h-5 shrink-0 inline-block',
  size,
  animated = false,
}) => {
  const uniqueId = useId().replace(/[:]/g, '_');
  const frontGradId = `fc_front_${uniqueId}`;
  const backGradId = `fc_back_${uniqueId}`;

  const svgContent = (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Flashcards"
      role="img"
    >
      <defs>
        <linearGradient id={backGradId} x1="18" y1="3" x2="22" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93C5FD" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>
        <linearGradient id={frontGradId} x1="12" y1="6" x2="14" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="55%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <filter id={`fc_sh_${uniqueId}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1" floodColor="#0369A1" floodOpacity="0.35" />
        </filter>
      </defs>

      <g filter={`url(#fc_sh_${uniqueId})`}>
        {/* Back tilted card */}
        <g transform="rotate(9 19 16)">
          <rect x="9" y="4" width="18" height="22" rx="4.5" fill={`url(#${backGradId})`} />
        </g>
        {/* Front plump card */}
        <g transform="rotate(-5 14 17)">
          <rect x="5" y="6" width="18" height="22" rx="4.5" fill={`url(#${frontGradId})`} />
          {/* 3D bottom lip */}
          <path
            d="M 5 22.5 L 5 23.5 C 5 26 7 28 9.5 28 L 18.5 28 C 21 28 23 26 23 23.5 L 23 22.5 C 23 24.8 21 26.2 18.5 26.2 L 9.5 26.2 C 7 26.2 5 24.8 5 22.5 Z"
            fill="#0369A1"
            opacity="0.45"
          />
          {/* Inner glossy highlight card face */}
          <rect x="7.2" y="8.2" width="13.6" height="15.8" rx="3" fill="#FFFFFF" opacity="0.92" />
          {/* Prompt lines */}
          <rect x="9.6" y="11.4" width="8.8" height="2.4" rx="1.2" fill="#0284C7" />
          <rect x="9.6" y="15.4" width="6.5" height="2" rx="1" fill="#7DD3FC" />
          <circle cx="17.2" cy="20.4" r="1.5" fill="#FBBF24" />
        </g>
      </g>
    </svg>
  );

  if (animated) {
    return (
      <motion.div
        className="inline-flex items-center justify-center shrink-0"
        animate={{ y: [0, -1.5, 0], rotate: [0, -2, 2, 0] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        {svgContent}
      </motion.div>
    );
  }
  return svgContent;
};

export default { TrailCoinIcon, XpGemIcon, FlashcardDeckIcon };
