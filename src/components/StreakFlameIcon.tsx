import React, { useId } from 'react';
import { motion } from 'motion/react';

export interface StreakFlameIconProps {
  className?: string;
  size?: number | string;
  withFace?: boolean;
  animated?: boolean;
  sparkle?: boolean;
  active?: boolean;
  variant?: 'mascot' | 'minimal' | 'fireball';
}

/**
 * Custom Duolingo-inspired friendly Streak Flame Icon.
 * Features a plump organic flame shape, rich dual-tone gradient embers,
 * glossy catchlights, and an expressive cute cartoon face.
 */
export const StreakFlameIcon: React.FC<StreakFlameIconProps> = ({
  className = 'w-5 h-5 shrink-0 inline-block',
  size,
  withFace = true,
  animated = false,
  sparkle = true,
  active = true,
  variant = 'mascot',
}) => {
  const uniqueId = useId().replace(/[:]/g, '_');
  const outerGradId = `duo_flame_outer_${uniqueId}`;
  const innerGradId = `duo_flame_inner_${uniqueId}`;
  const sparkGradId = `duo_flame_spark_${uniqueId}`;

  const showFace = withFace && variant !== 'minimal';

  const svgContent = (
    <svg
      viewBox="0 0 32 36"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Daily Streak Fire"
      role="img"
    >
      <defs>
        {/* Outer vibrant Duolingo fire gradient: golden tip -> juicy warm orange -> fiery base */}
        <linearGradient id={outerGradId} x1="16" y1="1" x2="16" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFC837" />
          <stop offset="28%" stopColor="#FF8008" />
          <stop offset="70%" stopColor="#FF4B1F" />
          <stop offset="100%" stopColor="#E52D27" />
        </linearGradient>

        {/* Inner radiant belly core */}
        <linearGradient id={innerGradId} x1="16" y1="11" x2="16" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF9A6" />
          <stop offset="45%" stopColor="#FFEA61" />
          <stop offset="100%" stopColor="#FFAA00" />
        </linearGradient>

        {/* Twinkling star spark */}
        <linearGradient id={sparkGradId} x1="24" y1="3" x2="30" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FFE066" />
        </linearGradient>

        {/* Drop shadow filter for extra tactile 3D pop */}
        <filter id={`duo_shadow_${uniqueId}`} x="-10%" y="-10%" width="125%" height="125%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1" floodColor="#C0260D" floodOpacity="0.4" />
        </filter>
      </defs>

      {/* Main Plump Flame Body */}
      <g filter={active ? `url(#duo_shadow_${uniqueId})` : undefined}>
        <path
          d="M 16 1.8
             C 17.8 6.5, 22.5 9.8, 25.2 15.2
             C 27.6 20, 27.2 26.2, 23.6 30.5
             C 20.8 33.8, 16.5 35.2, 12.2 34.4
             C 7.5 33.5, 3.8 29.5, 3.5 24.5
             C 3.2 19.5, 6.2 15.2, 8.8 11.8
             C 9.8 10.5, 11 9.2, 11.2 7.5
             C 11.4 6.2, 10.8 4.8, 9.8 3.8
             C 12.6 3.8, 14.8 5.8, 15.6 8.5
             C 15.8 5.8, 15.8 3.6, 16 1.8 Z"
          fill={`url(#${outerGradId})`}
        />

        {/* Tactile 3D bottom shading edge */}
        <path
          d="M 6.5 28.5
             C 9 32.5, 14 34.5, 18.5 33.8
             C 21.8 33.2, 24.5 30.8, 25.5 28
             C 24.2 31.2, 20.5 33.2, 17 33.5
             C 12.5 33.8, 8.5 31.8, 6.5 28.5 Z"
          fill="#B91C1C"
          opacity="0.5"
        />

        {/* Inner Glowing Warm Belly */}
        <path
          d="M 16 12
             C 17.5 15, 21.5 18, 21.8 22.5
             C 22.2 26.5, 19.5 30.2, 16 31.2
             C 12.5 30.2, 9.8 26.5, 10.2 22.5
             C 10.5 18.5, 14 15, 16 12 Z"
          fill={`url(#${innerGradId})`}
        />

        {/* Glossy top-left specular highlight */}
        <path
          d="M 8.5 14.5
             C 6.8 17.5, 6.5 21.5, 7.8 25"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.55"
        />

        {/* Expressive Duolingo Face */}
        {showFace && (
          <g className="duo-flame-face">
            {/* Left Eye */}
            <ellipse cx="12.6" cy="20.5" rx="1.8" ry="2.5" fill="#261002" />
            <circle cx="11.9" cy="19.2" r="0.8" fill="#FFFFFF" />
            <circle cx="13.2" cy="21.6" r="0.4" fill="#FFFFFF" opacity="0.8" />

            {/* Right Eye */}
            <ellipse cx="19.4" cy="20.5" rx="1.8" ry="2.5" fill="#261002" />
            <circle cx="18.7" cy="19.2" r="0.8" fill="#FFFFFF" />
            <circle cx="20" cy="21.6" r="0.4" fill="#FFFFFF" opacity="0.8" />

            {/* Cute rosy blush cheeks */}
            <ellipse cx="9.6" cy="23.2" rx="1.6" ry="1" fill="#FF2E4C" opacity="0.5" />
            <ellipse cx="22.4" cy="23.2" rx="1.6" ry="1" fill="#FF2E4C" opacity="0.5" />

            {/* Cheerful open smile */}
            <path
              d="M 14.2 23.8
                 Q 16 26.2 17.8 23.8"
              stroke="#261002"
              strokeWidth="1.3"
              strokeLinecap="round"
              fill="#D92800"
            />
          </g>
        )}

        {/* Twinkling star sparkle at top right */}
        {sparkle && (
          <g>
            <path
              d="M 26.5 4.5
                 Q 26.5 7.5 29 7.5
                 Q 26.5 7.5 26.5 10.5
                 Q 26.5 7.5 24 7.5
                 Q 26.5 7.5 26.5 4.5 Z"
              fill={`url(#${sparkGradId})`}
            />
            <circle cx="26.5" cy="7.5" r="0.8" fill="#FFFFFF" />
          </g>
        )}
      </g>
    </svg>
  );

  if (animated) {
    return (
      <motion.div
        className="inline-flex items-center justify-center shrink-0"
        animate={{
          scale: [1, 1.08, 0.98, 1.05, 1],
          rotate: [-2, 3, -1, 2, -2],
        }}
        transition={{
          duration: 2.2,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        {svgContent}
      </motion.div>
    );
  }

  return svgContent;
};

export default StreakFlameIcon;
