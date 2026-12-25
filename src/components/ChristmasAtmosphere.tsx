import React, { useId } from 'react';
import { useDeviceDisplayMode } from '../lib/deviceMode';
import { usePerformanceMode } from '../lib/performanceMode';
import { useUiTheme } from '../lib/uiTheme';

interface SnowFlakeSpec {
  left: string;
  size: number;
  duration: string;
  delay: string;
  drift: string;
  driftEnd: string;
  opacity: number;
  fancy: boolean;
}

const SNOWFLAKES: readonly SnowFlakeSpec[] = [
  { left: '3%', size: 8, duration: '11.5s', delay: '-2.1s', drift: '22px', driftEnd: '-10px', opacity: 0.85, fancy: false },
  { left: '7%', size: 14, duration: '14.2s', delay: '-7.4s', drift: '-24px', driftEnd: '14px', opacity: 0.78, fancy: true },
  { left: '11%', size: 7, duration: '9.8s', delay: '-4.2s', drift: '16px', driftEnd: '-12px', opacity: 0.72, fancy: false },
  { left: '15%', size: 11, duration: '12.6s', delay: '-9.1s', drift: '-18px', driftEnd: '18px', opacity: 0.82, fancy: false },
  { left: '19%', size: 16, duration: '15.4s', delay: '-1.8s', drift: '28px', driftEnd: '-16px', opacity: 0.88, fancy: true },
  { left: '23%', size: 8, duration: '10.4s', delay: '-6.0s', drift: '-14px', driftEnd: '12px', opacity: 0.75, fancy: false },
  { left: '27%', size: 12, duration: '13.1s', delay: '-3.5s', drift: '24px', driftEnd: '-18px', opacity: 0.8, fancy: false },
  { left: '31%', size: 15, duration: '14.8s', delay: '-10.2s', drift: '-22px', driftEnd: '16px', opacity: 0.86, fancy: true },
  { left: '35%', size: 7, duration: '9.2s', delay: '-5.4s', drift: '18px', driftEnd: '-8px', opacity: 0.7, fancy: false },
  { left: '39%', size: 11, duration: '12.0s', delay: '-0.9s', drift: '-20px', driftEnd: '14px', opacity: 0.82, fancy: false },
  { left: '43%', size: 16, duration: '16.0s', delay: '-8.3s', drift: '26px', driftEnd: '-20px', opacity: 0.84, fancy: true },
  { left: '47%', size: 8, duration: '10.7s', delay: '-4.9s', drift: '-16px', driftEnd: '10px', opacity: 0.74, fancy: false },
  { left: '51%', size: 12, duration: '13.4s', delay: '-11.1s', drift: '20px', driftEnd: '-14px', opacity: 0.85, fancy: false },
  { left: '55%', size: 14, duration: '14.5s', delay: '-2.7s', drift: '-26px', driftEnd: '18px', opacity: 0.88, fancy: true },
  { left: '59%', size: 7, duration: '9.5s', delay: '-7.8s', drift: '15px', driftEnd: '-10px', opacity: 0.72, fancy: false },
  { left: '63%', size: 10, duration: '11.9s', delay: '-3.1s', drift: '-18px', driftEnd: '16px', opacity: 0.8, fancy: false },
  { left: '67%', size: 15, duration: '15.1s', delay: '-9.6s', drift: '25px', driftEnd: '-15px', opacity: 0.86, fancy: true },
  { left: '71%', size: 8, duration: '10.2s', delay: '-1.2s', drift: '-14px', driftEnd: '11px', opacity: 0.76, fancy: false },
  { left: '75%', size: 12, duration: '12.9s', delay: '-6.5s', drift: '22px', driftEnd: '-16px', opacity: 0.84, fancy: false },
  { left: '79%', size: 16, duration: '15.8s', delay: '-4.0s', drift: '-28px', driftEnd: '20px', opacity: 0.88, fancy: true },
  { left: '83%', size: 7, duration: '9.9s', delay: '-8.7s', drift: '16px', driftEnd: '-12px', opacity: 0.74, fancy: false },
  { left: '87%', size: 11, duration: '12.4s', delay: '-2.4s', drift: '-20px', driftEnd: '14px', opacity: 0.82, fancy: false },
  { left: '91%', size: 15, duration: '14.6s', delay: '-10.5s', drift: '24px', driftEnd: '-14px', opacity: 0.86, fancy: true },
  { left: '95%', size: 9, duration: '11.1s', delay: '-5.8s', drift: '-18px', driftEnd: '12px', opacity: 0.78, fancy: false },
];

/**
 * Non-blocking viewport snowfall overlay (pointer-events-none so scrolling and buttons work undisturbed).
 * Automatically adapts flake count, scale, and opacity per Device Special UI (PC / Phone / Smart TV).
 */
export const ChristmasSnowOverlay: React.FC = () => {
  const { resolvedUi } = useDeviceDisplayMode();
  const { isLowPerf } = usePerformanceMode();
  if (isLowPerf) return null;
  const visibleFlakes =
    resolvedUi === 'mobile'
      ? SNOWFLAKES.filter((_, idx) => idx % 2 === 0 || idx % 5 === 0)
      : resolvedUi === 'tv'
      ? SNOWFLAKES.filter((_, idx) => idx % 3 !== 2)
      : SNOWFLAKES;
  const sizeScale = resolvedUi === 'tv' ? 1.25 : resolvedUi === 'mobile' ? 0.88 : 1;
  const opacityScale = resolvedUi === 'tv' ? 0.84 : 1;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
    >
      {visibleFlakes.map((flake, idx) => (
        <div
          key={idx}
          style={
            {
              left: flake.left,
              top: 0,
              width: Math.round(flake.size * sizeScale),
              height: Math.round(flake.size * sizeScale),
              '--xmas-snow-dur': flake.duration,
              '--xmas-snow-drift': flake.drift,
              '--xmas-snow-drift-end': flake.driftEnd,
              '--xmas-snow-opacity': String(Number((flake.opacity * opacityScale).toFixed(2))),
              animationDelay: flake.delay,
            } as React.CSSProperties
          }
          className="christmas-snowflake absolute"
        >
          {flake.fancy ? (
            <svg viewBox="0 0 20 20" className="w-full h-full drop-shadow-[0_1px_2px_rgba(15,23,42,0.28)]">
              <g stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round">
                <line x1="10" y1="2" x2="10" y2="18" />
                <line x1="3.1" y1="6" x2="16.9" y2="14" />
                <line x1="16.9" y1="6" x2="3.1" y2="14" />
              </g>
              <circle cx="10" cy="10" r="2.1" fill="#E0F2FE" />
            </svg>
          ) : (
            <div className="w-full h-full rounded-full bg-white/95 shadow-[0_1px_4px_rgba(148,163,184,0.65)] ring-1 ring-sky-100/70" />
          )}
        </div>
      ))}
    </div>
  );
};

interface ChristmasMarginLightsFrameProps {
  children: React.ReactNode;
  /** True on Library page (enables accumulated button snow caps); false on Shop (keeps perimeter lights & bottom snow without decorating non-Christmas cards/buttons). */
  enableButtonSnow?: boolean;
  className?: string;
}

/**
 * Scroll-synced Christmas perimeter lights (top, bottom, left, right margins) + accumulated
 * winter snowbank along the bottom edge. Because lights are positioned `absolute` inside this
 * document-flow container rather than `fixed`, scrolling the page naturally scrolls the lights.
 */
export const ChristmasMarginLightsFrame: React.FC<ChristmasMarginLightsFrameProps> = ({
  children,
  enableButtonSnow = false,
  className = '',
}) => {
  const { resolvedUi } = useDeviceDisplayMode();
  const isMobileUi = resolvedUi === 'mobile';
  const isTvUi = resolvedUi === 'tv';

  const uid = useId().replace(/[:]/g, '_');
  const patTop = `xmas_top_${uid}`;
  const patBottom = `xmas_btm_${uid}`;
  const patLeft = `xmas_lft_${uid}`;
  const patRight = `xmas_rgt_${uid}`;
  const glowFilter = `xmas_glow_${uid}`;

  return (
    <div
      className={`relative overflow-x-clip ${
        enableButtonSnow ? 'christmas-library-stage' : ''
      } ${className}`}
    >
      {/* Top Margin Christmas Light Strand (scrolls with page) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 right-0 z-30 overflow-hidden ${
          isMobileUi ? 'h-6' : isTvUi ? 'h-10' : 'h-8'
        }`}
      >
        <svg className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <filter id={glowFilter} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <pattern id={patTop} width="144" height="32" patternUnits="userSpaceOnUse">
              <path
                d="M 0 5 Q 18 14 36 6 Q 54 14 72 6 Q 90 14 108 6 Q 126 14 144 5"
                fill="none"
                stroke="#14532D"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              {/* Bulb 1: Ruby Red */}
              <g filter={`url(#${glowFilter})`} className="christmas-bulb-twinkle-a">
                <rect x="15.5" y="10" width="5" height="3.5" rx="1" fill="#334155" />
                <ellipse cx="18" cy="19" rx="4.2" ry="6.2" fill="#EF4444" />
                <ellipse cx="16.8" cy="17" rx="1.2" ry="2.2" fill="#FECACA" opacity="0.85" />
              </g>
              {/* Bulb 2: Warm Gold */}
              <g filter={`url(#${glowFilter})`} className="christmas-bulb-twinkle-b">
                <rect x="51.5" y="10" width="5" height="3.5" rx="1" fill="#334155" />
                <ellipse cx="54" cy="19" rx="4.2" ry="6.2" fill="#FBBF24" />
                <ellipse cx="52.8" cy="17" rx="1.2" ry="2.2" fill="#FEF9C3" opacity="0.9" />
              </g>
              {/* Bulb 3: Emerald Pine */}
              <g filter={`url(#${glowFilter})`} className="christmas-bulb-twinkle-a">
                <rect x="87.5" y="10" width="5" height="3.5" rx="1" fill="#334155" />
                <ellipse cx="90" cy="19" rx="4.2" ry="6.2" fill="#10B981" />
                <ellipse cx="88.8" cy="17" rx="1.2" ry="2.2" fill="#A7F3D0" opacity="0.85" />
              </g>
              {/* Bulb 4: Frost Blue */}
              <g filter={`url(#${glowFilter})`} className="christmas-bulb-twinkle-b">
                <rect x="123.5" y="10" width="5" height="3.5" rx="1" fill="#334155" />
                <ellipse cx="126" cy="19" rx="4.2" ry="6.2" fill="#38BDF8" />
                <ellipse cx="124.8" cy="17" rx="1.2" ry="2.2" fill="#E0F2FE" opacity="0.9" />
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="32" fill={`url(#${patTop})`} />
        </svg>
      </div>

      {/* Left Margin Vertical Christmas Light Strand (scrolls with page) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none block absolute top-6 bottom-8 left-0 z-30 overflow-hidden ${
          isMobileUi ? 'w-3.5' : isTvUi ? 'w-8' : 'w-5 sm:w-7'
        }`}
      >
        <svg className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <pattern id={patLeft} width="28" height="144" patternUnits="userSpaceOnUse">
              <path
                d="M 5 0 Q 13 18 5 36 Q 13 54 5 72 Q 13 90 5 108 Q 13 126 5 144"
                fill="none"
                stroke="#14532D"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <g className="christmas-bulb-twinkle-a">
                <rect x="9" y="15.5" width="3.5" height="5" rx="1" fill="#334155" />
                <ellipse cx="18" cy="18" rx="5.8" ry="4" fill="#EF4444" />
                <ellipse cx="16.5" cy="16.8" rx="2" ry="1.1" fill="#FECACA" opacity="0.85" />
              </g>
              <g className="christmas-bulb-twinkle-b">
                <rect x="9" y="51.5" width="3.5" height="5" rx="1" fill="#334155" />
                <ellipse cx="18" cy="54" rx="5.8" ry="4" fill="#FBBF24" />
                <ellipse cx="16.5" cy="52.8" rx="2" ry="1.1" fill="#FEF9C3" opacity="0.9" />
              </g>
              <g className="christmas-bulb-twinkle-a">
                <rect x="9" y="87.5" width="3.5" height="5" rx="1" fill="#334155" />
                <ellipse cx="18" cy="90" rx="5.8" ry="4" fill="#10B981" />
                <ellipse cx="16.5" cy="88.8" rx="2" ry="1.1" fill="#A7F3D0" opacity="0.85" />
              </g>
              <g className="christmas-bulb-twinkle-b">
                <rect x="9" y="123.5" width="3.5" height="5" rx="1" fill="#334155" />
                <ellipse cx="18" cy="126" rx="5.8" ry="4" fill="#38BDF8" />
                <ellipse cx="16.5" cy="124.8" rx="2" ry="1.1" fill="#E0F2FE" opacity="0.9" />
              </g>
            </pattern>
          </defs>
          <rect width="28" height="100%" fill={`url(#${patLeft})`} />
        </svg>
      </div>

      {/* Right Margin Vertical Christmas Light Strand (scrolls with page) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none block absolute top-6 bottom-8 right-0 z-30 overflow-hidden ${
          isMobileUi ? 'w-3.5' : isTvUi ? 'w-8' : 'w-5 sm:w-7'
        }`}
      >
        <svg className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <pattern id={patRight} width="28" height="144" patternUnits="userSpaceOnUse">
              <path
                d="M 23 0 Q 15 18 23 36 Q 15 54 23 72 Q 15 90 23 108 Q 15 126 23 144"
                fill="none"
                stroke="#14532D"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <g className="christmas-bulb-twinkle-b">
                <rect x="15.5" y="15.5" width="3.5" height="5" rx="1" fill="#334155" />
                <ellipse cx="10" cy="18" rx="5.8" ry="4" fill="#38BDF8" />
                <ellipse cx="11.5" cy="16.8" rx="2" ry="1.1" fill="#E0F2FE" opacity="0.9" />
              </g>
              <g className="christmas-bulb-twinkle-a">
                <rect x="15.5" y="51.5" width="3.5" height="5" rx="1" fill="#334155" />
                <ellipse cx="10" cy="54" rx="5.8" ry="4" fill="#EF4444" />
                <ellipse cx="11.5" cy="52.8" rx="2" ry="1.1" fill="#FECACA" opacity="0.85" />
              </g>
              <g className="christmas-bulb-twinkle-b">
                <rect x="15.5" y="87.5" width="3.5" height="5" rx="1" fill="#334155" />
                <ellipse cx="10" cy="90" rx="5.8" ry="4" fill="#FBBF24" />
                <ellipse cx="11.5" cy="88.8" rx="2" ry="1.1" fill="#FEF9C3" opacity="0.9" />
              </g>
              <g className="christmas-bulb-twinkle-a">
                <rect x="15.5" y="123.5" width="3.5" height="5" rx="1" fill="#334155" />
                <ellipse cx="10" cy="126" rx="5.8" ry="4" fill="#10B981" />
                <ellipse cx="11.5" cy="124.8" rx="2" ry="1.1" fill="#A7F3D0" opacity="0.85" />
              </g>
            </pattern>
          </defs>
          <rect width="28" height="100%" fill={`url(#${patRight})`} />
        </svg>
      </div>

      {/* Main Content with device-tuned clearance for lights, TV remote focus rings & bottom snow */}
      <div
        className={`relative z-10 ${
          isMobileUi
            ? 'pt-4 pb-11 px-4'
            : isTvUi
            ? 'pt-9 pb-16 px-8 lg:px-10'
            : 'pt-6 pb-14 px-5 sm:px-9'
        }`}
      >
        {children}
      </div>

      {/* Bottom Margin Christmas Light Strand (above bottom snowbank, scrolls with page) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 right-0 z-30 overflow-hidden ${
          isMobileUi ? 'bottom-3.5 h-6' : isTvUi ? 'bottom-6 h-10' : 'bottom-5 h-8'
        }`}
      >
        <svg className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <pattern id={patBottom} width="144" height="32" patternUnits="userSpaceOnUse">
              <path
                d="M 0 26 Q 18 17 36 25 Q 54 17 72 25 Q 90 17 108 25 Q 126 17 144 26"
                fill="none"
                stroke="#14532D"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <g className="christmas-bulb-twinkle-b">
                <rect x="15.5" y="18" width="5" height="3.5" rx="1" fill="#334155" />
                <ellipse cx="18" cy="13" rx="4.2" ry="6.2" fill="#10B981" />
                <ellipse cx="16.8" cy="11.5" rx="1.2" ry="2.2" fill="#A7F3D0" opacity="0.85" />
              </g>
              <g className="christmas-bulb-twinkle-a">
                <rect x="51.5" y="18" width="5" height="3.5" rx="1" fill="#334155" />
                <ellipse cx="54" cy="13" rx="4.2" ry="6.2" fill="#EF4444" />
                <ellipse cx="52.8" cy="11.5" rx="1.2" ry="2.2" fill="#FECACA" opacity="0.85" />
              </g>
              <g className="christmas-bulb-twinkle-b">
                <rect x="87.5" y="18" width="5" height="3.5" rx="1" fill="#334155" />
                <ellipse cx="90" cy="13" rx="4.2" ry="6.2" fill="#38BDF8" />
                <ellipse cx="88.8" cy="11.5" rx="1.2" ry="2.2" fill="#E0F2FE" opacity="0.9" />
              </g>
              <g className="christmas-bulb-twinkle-a">
                <rect x="123.5" y="18" width="5" height="3.5" rx="1" fill="#334155" />
                <ellipse cx="126" cy="13" rx="4.2" ry="6.2" fill="#FBBF24" />
                <ellipse cx="124.8" cy="11.5" rx="1.2" ry="2.2" fill="#FEF9C3" opacity="0.9" />
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="32" fill={`url(#${patBottom})`} />
        </svg>
      </div>

      {/* Accumulated Uneven Winter Snowbank at Bottom of Page */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 right-0 z-20 overflow-hidden ${
          isMobileUi ? 'h-10' : isTvUi ? 'h-16' : 'h-14'
        }`}
      >
        <svg viewBox="0 0 1200 56" preserveAspectRatio="none" className="w-full h-full">
          {/* Cool glacial shadow drift beneath the powder */}
          <path
            d="M 0 18 C 52 8 104 20 156 32 C 218 44 268 38 322 24 C 378 10 434 14 486 28 C 534 40 582 36 626 22 C 674 8 724 12 778 29 C 824 43 876 34 926 19 C 974 5 1030 16 1086 28 C 1132 37 1168 24 1200 15 L 1200 56 L 0 56 Z"
            fill="#BAE6FD"
            opacity="0.72"
          />
          {/* Crisp asymmetrical fresh powder mounds */}
          <path
            d="M 0 26 C 48 14 96 27 148 39 C 204 49 264 42 318 30 C 372 17 424 21 478 34 C 530 46 586 40 634 27 C 682 14 736 18 790 35 C 836 48 886 38 938 24 C 986 11 1042 22 1094 34 C 1138 43 1172 30 1200 22 L 1200 56 L 0 56 Z"
            fill="#F0F9FF"
            opacity="0.95"
          />
          <path
            d="M 0 34 C 60 22 118 34 176 44 C 242 52 310 38 368 31 C 426 24 476 41 534 46 C 596 51 650 31 710 30 C 768 29 816 46 876 43 C 938 39 988 22 1048 27 C 1104 32 1154 42 1200 32 L 1200 56 L 0 56 Z"
            fill="#FFFFFF"
          />
        </svg>
      </div>
    </div>
  );
};

interface ChristmasSectionLightsFrameProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Targeted Christmas Fairy-Light Border Frame used ONLY around the Limited-Time Christmas Shop section.
 */
export const ChristmasSectionLightsFrame: React.FC<ChristmasSectionLightsFrameProps> = ({
  children,
  className = '',
}) => {
  const { resolvedUi } = useDeviceDisplayMode();
  const isNewUi = useUiTheme() === 'new';
  const uid = useId().replace(/[:]/g, '_');
  const patShop = `xmas_shop_str_${uid}`;

  const frameChromeClass =
    resolvedUi === 'mobile'
      ? 'rounded-2xl p-3.5 border-2'
      : resolvedUi === 'tv'
      ? 'rounded-3xl p-6 lg:p-8 border-2 shadow-lg'
      : isNewUi
      ? 'rounded-3xl p-5 border-2 shadow-md'
      : 'rounded-2xl p-5 border-2 shadow-sm';

  return (
    <div
      className={`relative bg-gradient-to-br from-rose-50/90 via-white to-emerald-50/90 border-rose-300/90 overflow-hidden ${frameChromeClass} ${className}`}
    >
      {/* Top Festive String of Lights dedicated to the Christmas Shop Booth */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 right-0 z-20 ${
          resolvedUi === 'mobile' ? 'h-5' : resolvedUi === 'tv' ? 'h-8' : 'h-6'
        }`}
      >
        <svg className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <pattern id={patShop} width="112" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 0 3 Q 14 10 28 4 Q 42 10 56 4 Q 70 10 84 4 Q 98 10 112 3"
                fill="none"
                stroke="#14532D"
                strokeWidth="2"
              />
              <ellipse cx="14" cy="14" rx="3.4" ry="5" fill="#EF4444" className="christmas-bulb-twinkle-a" />
              <ellipse cx="42" cy="14" rx="3.4" ry="5" fill="#FBBF24" className="christmas-bulb-twinkle-b" />
              <ellipse cx="70" cy="14" rx="3.4" ry="5" fill="#10B981" className="christmas-bulb-twinkle-a" />
              <ellipse cx="98" cy="14" rx="3.4" ry="5" fill="#38BDF8" className="christmas-bulb-twinkle-b" />
            </pattern>
          </defs>
          <rect width="100%" height="24" fill={`url(#${patShop})`} />
        </svg>
      </div>

      {/* Uneven settled snowdrift along the bottom edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-6 opacity-85"
      >
        <svg viewBox="0 0 800 24" preserveAspectRatio="none" className="w-full h-full">
          <path
            d="M 0 14 C 46 6 92 17 148 16 C 210 15 262 5 322 10 C 378 15 430 18 492 12 C 554 6 610 14 670 15 C 722 16 762 7 800 12 L 800 24 L 0 24 Z"
            fill="#E0F2FE"
          />
          <path
            d="M 0 17 C 54 11 102 19 162 18 C 224 17 278 8 338 13 C 394 18 446 20 508 15 C 566 10 624 16 686 17 C 734 18 770 11 800 15 L 800 24 L 0 24 Z"
            fill="#FFFFFF"
          />
        </svg>
      </div>

      <div className="relative z-10 pt-3">{children}</div>
    </div>
  );
};

export type ChristmasCardVariant = 'hero' | 'folder' | 'subfolder' | 'lesson' | 'sidebar';

interface ChristmasCardOrnamentsProps {
  variant: ChristmasCardVariant;
}

/**
 * Distinct non-blocking seasonal corner ornament per Library card type.
 * Positioned at top-right / bottom-right so it never overlaps top-left diagonal corner banners.
 */
export const ChristmasCardOrnaments: React.FC<ChristmasCardOrnamentsProps> = ({ variant }) => {
  const { resolvedUi } = useDeviceDisplayMode();
  const isTvUi = resolvedUi === 'tv';
  const isMobileUi = resolvedUi === 'mobile';

  if (variant === 'hero') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute top-2 right-2.5 z-10 flex items-center gap-1.5 opacity-95">
        <svg viewBox="0 0 72 28" className={`${isTvUi ? 'w-20 h-7' : isMobileUi ? 'w-14 h-5' : 'w-16 h-6'} overflow-visible`}>
          <path d="M 2 6 Q 18 14 36 6 Q 54 14 70 6" fill="none" stroke="#166534" strokeWidth="2" strokeLinecap="round" />
          <circle cx="18" cy="14" r="3.4" fill="#EF4444" className="christmas-bulb-twinkle-a" />
          <circle cx="36" cy="12" r="3.4" fill="#FBBF24" className="christmas-bulb-twinkle-b" />
          <circle cx="54" cy="14" r="3.4" fill="#10B981" className="christmas-bulb-twinkle-a" />
        </svg>
      </div>
    );
  }

  if (variant === 'folder') {
    // Pine evergreen wreath sprig & crimson holly berries on folder top-right
    return (
      <div aria-hidden="true" className="pointer-events-none absolute top-1.5 right-2 z-10 opacity-90">
        <svg viewBox="0 0 32 32" className={isTvUi ? 'w-8 h-8' : isMobileUi ? 'w-6 h-6' : 'w-7 h-7'}>
          <path d="M 8 15 Q 15 6 22 13 Q 16 18 8 15 Z" fill="#15803D" />
          <path d="M 14 17 Q 22 11 27 19 Q 20 23 14 17 Z" fill="#047857" />
          <circle cx="17" cy="15" r="2.5" fill="#EF4444" />
          <circle cx="20.5" cy="17.5" r="2.1" fill="#DC2626" />
          <circle cx="18" cy="12.5" r="1.8" fill="#FBBF24" />
        </svg>
      </div>
    );
  }

  if (variant === 'subfolder') {
    // Crisp Glacial Ice Snowflake crystal on subfolder cards
    return (
      <div aria-hidden="true" className="pointer-events-none absolute top-1.5 right-2 z-10 opacity-90">
        <svg viewBox="0 0 28 28" className={isTvUi ? 'w-7 h-7' : isMobileUi ? 'w-5 h-5' : 'w-6 h-6'}>
          <g stroke="#0284C7" strokeWidth="1.8" strokeLinecap="round">
            <line x1="14" y1="3" x2="14" y2="25" />
            <line x1="4.5" y1="8.5" x2="23.5" y2="19.5" />
            <line x1="23.5" y1="8.5" x2="4.5" y2="19.5" />
          </g>
          <circle cx="14" cy="14" r="3" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.3" />
        </svg>
      </div>
    );
  }

  if (variant === 'lesson') {
    // Golden Jingle Bell & crimson bow on lesson/chapter cards
    return (
      <div aria-hidden="true" className="pointer-events-none absolute top-1.5 right-2 z-10 opacity-95">
        <svg viewBox="0 0 28 28" className={isTvUi ? 'w-7 h-7' : isMobileUi ? 'w-5 h-5' : 'w-6 h-6'}>
          <path d="M 10 19 C 10 12 13 9 16 9 C 19 9 22 12 22 19 L 24 21.5 H 8 Z" fill="#FBBF24" stroke="#B45309" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="16" cy="22.5" r="2" fill="#D97706" />
          <path d="M 11 9 L 15 11 L 12 13 Z" fill="#EF4444" />
          <path d="M 21 9 L 17 11 L 20 13 Z" fill="#EF4444" />
          <circle cx="16" cy="10.5" r="1.8" fill="#DC2626" />
        </svg>
      </div>
    );
  }

  // sidebar: Golden Star crest
  return (
    <div aria-hidden="true" className="pointer-events-none absolute top-2 right-2.5 z-10 opacity-90">
      <svg viewBox="0 0 24 24" className={isTvUi ? 'w-6 h-6' : 'w-5 h-5'}>
        <polygon
          points="12,2 14.9,8.3 21.8,9 16.6,13.6 18.1,20.4 12,16.9 5.9,20.4 7.4,13.6 2.2,9 9.1,8.3"
          fill="#FBBF24"
          stroke="#B45309"
          strokeWidth="1.1"
        />
      </svg>
    </div>
  );
};

/* ==========================================================================
   New Year Festive Atmosphere (replaces Christmas lights & snow on Jan 1–9)
   Palette matches the New Year Ollie artwork: Gold, Coral, Mint Teal & Navy
   ========================================================================== */
interface ConfettiSpec {
  left: string;
  w: number;
  h: number;
  duration: string;
  delay: string;
  drift: string;
  driftEnd: string;
  opacity: number;
  color: string;
  kind: 'ribbon' | 'curl' | 'diamond' | 'star';
}

const CONFETTI_PIECES: readonly ConfettiSpec[] = [
  { left: '3%', w: 10, h: 24, duration: '9.2s', delay: '-1.4s', drift: '28px', driftEnd: '-16px', opacity: 0.92, color: '#EAB308', kind: 'ribbon' },
  { left: '7%', w: 14, h: 26, duration: '11.4s', delay: '-5.8s', drift: '-22px', driftEnd: '18px', opacity: 0.88, color: '#F08074', kind: 'curl' },
  { left: '11%', w: 10, h: 10, duration: '8.6s', delay: '-3.1s', drift: '18px', driftEnd: '-14px', opacity: 0.9, color: '#64A9A3', kind: 'diamond' },
  { left: '15%', w: 14, h: 14, duration: '10.8s', delay: '-7.2s', drift: '-20px', driftEnd: '20px', opacity: 0.95, color: '#F59E0B', kind: 'star' },
  { left: '19%', w: 9, h: 22, duration: '9.9s', delay: '-2.0s', drift: '26px', driftEnd: '-18px', opacity: 0.88, color: '#1E3A5F', kind: 'ribbon' },
  { left: '23%', w: 13, h: 24, duration: '11.8s', delay: '-6.5s', drift: '-16px', driftEnd: '16px', opacity: 0.86, color: '#64A9A3', kind: 'curl' },
  { left: '27%', w: 10, h: 10, duration: '8.9s', delay: '-4.0s', drift: '24px', driftEnd: '-20px', opacity: 0.9, color: '#F08074', kind: 'diamond' },
  { left: '31%', w: 14, h: 26, duration: '12.1s', delay: '-8.4s', drift: '-24px', driftEnd: '18px', opacity: 0.92, color: '#EAB308', kind: 'curl' },
  { left: '35%', w: 8, h: 20, duration: '9.0s', delay: '-1.1s', drift: '18px', driftEnd: '-12px', opacity: 0.85, color: '#64A9A3', kind: 'ribbon' },
  { left: '39%', w: 13, h: 13, duration: '10.5s', delay: '-5.2s', drift: '-20px', driftEnd: '15px', opacity: 0.94, color: '#F59E0B', kind: 'star' },
  { left: '43%', w: 10, h: 24, duration: '10.2s', delay: '-3.7s', drift: '28px', driftEnd: '-22px', opacity: 0.9, color: '#F08074', kind: 'ribbon' },
  { left: '47%', w: 10, h: 10, duration: '8.4s', delay: '-6.9s', drift: '-18px', driftEnd: '14px', opacity: 0.86, color: '#1E3A5F', kind: 'diamond' },
  { left: '51%', w: 14, h: 26, duration: '11.6s', delay: '-2.8s', drift: '22px', driftEnd: '-16px', opacity: 0.92, color: '#EAB308', kind: 'curl' },
  { left: '55%', w: 10, h: 22, duration: '9.6s', delay: '-8.1s', drift: '-24px', driftEnd: '18px', opacity: 0.88, color: '#64A9A3', kind: 'ribbon' },
  { left: '59%', w: 13, h: 13, duration: '11.1s', delay: '-0.6s', drift: '16px', driftEnd: '-12px', opacity: 0.93, color: '#F59E0B', kind: 'star' },
  { left: '63%', w: 13, h: 24, duration: '10.4s', delay: '-4.9s', drift: '-20px', driftEnd: '18px', opacity: 0.88, color: '#F08074', kind: 'curl' },
  { left: '67%', w: 10, h: 10, duration: '8.7s', delay: '-7.6s', drift: '25px', driftEnd: '-15px', opacity: 0.9, color: '#EAB308', kind: 'diamond' },
  { left: '71%', w: 9, h: 22, duration: '9.4s', delay: '-1.9s', drift: '-16px', driftEnd: '14px', opacity: 0.88, color: '#1E3A5F', kind: 'ribbon' },
  { left: '75%', w: 14, h: 26, duration: '11.9s', delay: '-6.0s', drift: '24px', driftEnd: '-18px', opacity: 0.9, color: '#64A9A3', kind: 'curl' },
  { left: '79%', w: 14, h: 14, duration: '10.6s', delay: '-3.3s', drift: '-26px', driftEnd: '20px', opacity: 0.95, color: '#F59E0B', kind: 'star' },
  { left: '83%', w: 9, h: 20, duration: '9.1s', delay: '-7.9s', drift: '18px', driftEnd: '-14px', opacity: 0.86, color: '#F08074', kind: 'ribbon' },
  { left: '87%', w: 10, h: 10, duration: '8.8s', delay: '-2.5s', drift: '-20px', driftEnd: '16px', opacity: 0.9, color: '#64A9A3', kind: 'diamond' },
  { left: '91%', w: 14, h: 26, duration: '11.2s', delay: '-5.4s', drift: '24px', driftEnd: '-16px', opacity: 0.92, color: '#EAB308', kind: 'curl' },
  { left: '95%', w: 10, h: 22, duration: '9.7s', delay: '-4.2s', drift: '-18px', driftEnd: '12px', opacity: 0.88, color: '#1E3A5F', kind: 'ribbon' },
];

/**
 * Non-blocking viewport falling confetti ribbons, streamers & sparkles (replaces snow during Jan 1–9).
 */
export const NewYearConfettiOverlay: React.FC = () => {
  const { resolvedUi } = useDeviceDisplayMode();
  const { isLowPerf } = usePerformanceMode();
  if (isLowPerf) return null;
  const visiblePieces =
    resolvedUi === 'mobile'
      ? CONFETTI_PIECES.filter((_, idx) => idx % 2 === 0 || idx % 5 === 0)
      : resolvedUi === 'tv'
      ? CONFETTI_PIECES.filter((_, idx) => idx % 3 !== 2)
      : CONFETTI_PIECES;
  const sizeScale = resolvedUi === 'tv' ? 1.2 : resolvedUi === 'mobile' ? 0.9 : 1;
  const opacityScale = resolvedUi === 'tv' ? 0.86 : 1;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
    >
      {visiblePieces.map((piece, idx) => (
        <div
          key={idx}
          style={
            {
              left: piece.left,
              top: 0,
              width: Math.round(piece.w * sizeScale),
              height: Math.round(piece.h * sizeScale),
              '--ny-conf-dur': piece.duration,
              '--ny-conf-drift': piece.drift,
              '--ny-conf-drift-end': piece.driftEnd,
              '--ny-conf-opacity': String(Number((piece.opacity * opacityScale).toFixed(2))),
              animationDelay: piece.delay,
            } as React.CSSProperties
          }
          className="new-year-confetti absolute"
        >
          {piece.kind === 'curl' ? (
            <svg viewBox="0 0 16 28" className="w-full h-full drop-shadow-[0_1px_2px_rgba(30,58,95,0.2)]">
              <path
                d="M 8 1 C 14 5 2 9 8 14 C 14 19 2 23 8 27"
                fill="none"
                stroke={piece.color}
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </svg>
          ) : piece.kind === 'ribbon' ? (
            <svg viewBox="0 0 12 24" className="w-full h-full drop-shadow-[0_1px_2px_rgba(30,58,95,0.18)]">
              <path
                d="M 3 1 Q 9 7 3 13 Q 9 19 3 23 L 8 23 Q 12 18 8 13 Q 12 7 8 1 Z"
                fill={piece.color}
              />
            </svg>
          ) : piece.kind === 'star' ? (
            <svg viewBox="0 0 20 20" className="w-full h-full drop-shadow-[0_1px_2px_rgba(180,83,9,0.28)]">
              <path
                d="M 10 1 L 12.2 7.8 L 19 10 L 12.2 12.2 L 10 19 L 7.8 12.2 L 1 10 L 7.8 7.8 Z"
                fill={piece.color}
              />
            </svg>
          ) : (
            <svg viewBox="0 0 14 14" className="w-full h-full drop-shadow-[0_1px_2px_rgba(30,58,95,0.16)]">
              <polygon points="7,1 13,7 7,13 1,7" fill={piece.color} />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
};

interface NewYearMarginBuntingFrameProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Scroll-synced New Year pennant bunting garlands + golden starburst sparkles on margins +
 * festive confetti ribbon floor along the bottom (replaces Christmas lights & snowbank during Jan 1–9).
 */
export const NewYearMarginBuntingFrame: React.FC<NewYearMarginBuntingFrameProps> = ({
  children,
  className = '',
}) => {
  const { resolvedUi } = useDeviceDisplayMode();
  const isMobileUi = resolvedUi === 'mobile';
  const isTvUi = resolvedUi === 'tv';

  const uid = useId().replace(/[:]/g, '_');
  const patTop = `ny_top_${uid}`;
  const patLeft = `ny_lft_${uid}`;
  const patRight = `ny_rgt_${uid}`;
  const patBottom = `ny_btm_${uid}`;

  return (
    <div className={`relative overflow-x-clip ${className}`}>
      {/* Top Festive Pennant Bunting & Golden Sparkles */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 right-0 z-30 overflow-hidden ${
          isMobileUi ? 'h-6' : isTvUi ? 'h-10' : 'h-8'
        }`}
      >
        <svg className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <pattern id={patTop} width="160" height="32" patternUnits="userSpaceOnUse">
              <path
                d="M 0 4 Q 40 16 80 4 Q 120 16 160 4"
                fill="none"
                stroke="#B48A4E"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              {/* Pennant flags matching New Year Ollie artwork */}
              <polygon points="10,7 28,11 16,24" fill="#F2C96B" stroke="#D9A84E" strokeWidth="0.6" />
              <polygon points="32,10 50,10 41,25" fill="#F08074" stroke="#DC6B5F" strokeWidth="0.6" />
              <polygon points="54,10 70,6 66,22" fill="#64A9A3" stroke="#4D8F89" strokeWidth="0.6" />
              <polygon points="90,7 108,11 96,24" fill="#1E3A5F" stroke="#152B47" strokeWidth="0.6" />
              <polygon points="112,10 130,10 121,25" fill="#F2C96B" stroke="#D9A84E" strokeWidth="0.6" />
              <polygon points="134,10 150,6 146,22" fill="#F08074" stroke="#DC6B5F" strokeWidth="0.6" />
              {/* Hanging Sparkles */}
              <path
                d="M 80 8 L 81.8 14.2 L 88 16 L 81.8 17.8 L 80 24 L 78.2 17.8 L 72 16 L 78.2 14.2 Z"
                fill="#F59E0B"
                className="new-year-sparkle-a"
              />
              <circle cx="80" cy="4" r="1.8" fill="#EAB308" />
              <path
                d="M 0 12 L 1.2 15.8 L 5 17 L 1.2 18.2 L 0 22"
                fill="none"
                stroke="#64A9A3"
                strokeWidth="1.2"
                className="new-year-sparkle-b"
              />
            </pattern>
          </defs>
          <rect width="100%" height="32" fill={`url(#${patTop})`} />
        </svg>
      </div>

      {/* Left Vertical Starburst & Ribbon Streamer Margin */}
      <div
        aria-hidden="true"
        className={`pointer-events-none block absolute top-6 bottom-8 left-0 z-30 overflow-hidden ${
          isMobileUi ? 'w-3.5' : isTvUi ? 'w-8' : 'w-5 sm:w-7'
        }`}
      >
        <svg className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <pattern id={patLeft} width="28" height="140" patternUnits="userSpaceOnUse">
              <path
                d="M 8 0 C 16 18 2 34 10 52 C 18 70 2 88 10 106 C 16 122 6 132 8 140"
                fill="none"
                stroke="#EAB308"
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.72"
              />
              <polygon points="18,16 22,20 18,24 14,20" fill="#F08074" />
              <path
                d="M 18 46 L 19.6 51.4 L 25 53 L 19.6 54.6 L 18 60 L 16.4 54.6 L 11 53 L 16.4 51.4 Z"
                fill="#F59E0B"
                className="new-year-sparkle-a"
              />
              <circle cx="17" cy="84" r="3.4" fill="#64A9A3" />
              <path
                d="M 19 112 L 20.5 116.5 L 25 118 L 20.5 119.5 L 19 124 L 17.5 119.5 L 13 118 L 17.5 116.5 Z"
                fill="#1E3A5F"
                className="new-year-sparkle-b"
              />
            </pattern>
          </defs>
          <rect width="28" height="100%" fill={`url(#${patLeft})`} />
        </svg>
      </div>

      {/* Right Vertical Starburst & Ribbon Streamer Margin */}
      <div
        aria-hidden="true"
        className={`pointer-events-none block absolute top-6 bottom-8 right-0 z-30 overflow-hidden ${
          isMobileUi ? 'w-3.5' : isTvUi ? 'w-8' : 'w-5 sm:w-7'
        }`}
      >
        <svg className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <pattern id={patRight} width="28" height="140" patternUnits="userSpaceOnUse">
              <path
                d="M 20 0 C 12 18 26 34 18 52 C 10 70 26 88 18 106 C 12 122 22 132 20 140"
                fill="none"
                stroke="#64A9A3"
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.72"
              />
              <path
                d="M 10 18 L 11.6 23.4 L 17 25 L 11.6 26.6 L 10 32 L 8.4 26.6 L 3 25 L 8.4 23.4 Z"
                fill="#F59E0B"
                className="new-year-sparkle-b"
              />
              <polygon points="10,54 14,58 10,62 6,58" fill="#1E3A5F" />
              <circle cx="11" cy="92" r="3.4" fill="#F08074" />
              <path
                d="M 10 116 L 11.4 120.6 L 16 122 L 11.4 123.4 L 10 128 L 8.6 123.4 L 4 122 L 8.6 120.6 Z"
                fill="#EAB308"
                className="new-year-sparkle-a"
              />
            </pattern>
          </defs>
          <rect width="28" height="100%" fill={`url(#${patRight})`} />
        </svg>
      </div>

      {/* Main Content */}
      <div
        className={`relative z-10 ${
          isMobileUi
            ? 'pt-5 pb-12 px-4'
            : isTvUi
            ? 'pt-9 pb-16 px-8 lg:px-10'
            : 'pt-6 pb-14 px-5 sm:px-9'
        }`}
      >
        {children}
      </div>

      {/* Bottom Scattered Confetti Ribbon Floor */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 right-0 z-20 overflow-hidden ${
          isMobileUi ? 'h-9' : isTvUi ? 'h-14' : 'h-12'
        }`}
      >
        <svg className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <pattern id={patBottom} width="180" height="48" patternUnits="userSpaceOnUse">
              <path d="M 0 34 C 30 28 60 40 90 32 C 120 24 150 38 180 34 L 180 48 L 0 48 Z" fill="#FEF3C7" opacity="0.65" />
              <path d="M 0 40 C 40 34 80 44 120 38 C 150 34 168 42 180 39 L 180 48 L 0 48 Z" fill="#E0F2FE" opacity="0.55" />
              <path d="M 10 38 Q 18 30 26 37" fill="none" stroke="#EAB308" strokeWidth="2.8" strokeLinecap="round" />
              <rect x="42" y="34" width="11" height="5" rx="1.5" transform="rotate(-18 42 34)" fill="#F08074" />
              <path d="M 68 42 Q 76 33 84 40" fill="none" stroke="#64A9A3" strokeWidth="2.6" strokeLinecap="round" />
              <polygon points="104,31 110,36 104,41 98,36" fill="#1E3A5F" />
              <rect x="126" y="36" width="12" height="5" rx="1.5" transform="rotate(14 126 36)" fill="#EAB308" />
              <circle cx="154" cy="34" r="3" fill="#F08074" />
              <path d="M 164 41 Q 170 35 176 41" fill="none" stroke="#64A9A3" strokeWidth="2.4" strokeLinecap="round" />
            </pattern>
          </defs>
          <rect width="100%" height="48" fill={`url(#${patBottom})`} />
        </svg>
      </div>
    </div>
  );
};

interface NewYearSectionBuntingFrameProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Festive New Year bunting & starburst frame for the Limited-Time New Year Suit Quest booth in the Shop.
 */
export const NewYearSectionBuntingFrame: React.FC<NewYearSectionBuntingFrameProps> = ({
  children,
  className = '',
}) => {
  const { resolvedUi } = useDeviceDisplayMode();
  const isNewUi = useUiTheme() === 'new';
  const uid = useId().replace(/[:]/g, '_');
  const patShop = `ny_shop_bunting_${uid}`;

  const frameChromeClass =
    resolvedUi === 'mobile'
      ? 'rounded-2xl p-3.5 border-2'
      : resolvedUi === 'tv'
      ? 'rounded-3xl p-6 lg:p-8 border-2 shadow-lg'
      : isNewUi
      ? 'rounded-3xl p-5 border-2 shadow-md'
      : 'rounded-2xl p-5 border-2 shadow-sm';

  return (
    <div
      className={`relative bg-gradient-to-br from-amber-50/90 via-white to-sky-50/90 border-amber-300/90 overflow-hidden ${frameChromeClass} ${className}`}
    >
      {/* Top Festive Bunting Garland */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 right-0 z-20 ${
          resolvedUi === 'mobile' ? 'h-5' : resolvedUi === 'tv' ? 'h-8' : 'h-7'
        }`}
      >
        <svg className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <pattern id={patShop} width="128" height="28" patternUnits="userSpaceOnUse">
              <path
                d="M 0 3 Q 32 13 64 3 Q 96 13 128 3"
                fill="none"
                stroke="#B48A4E"
                strokeWidth="1.6"
              />
              <polygon points="8,5 22,9 12,20" fill="#F2C96B" />
              <polygon points="25,8 40,8 32,21" fill="#F08074" />
              <polygon points="43,8 56,5 53,18" fill="#64A9A3" />
              <path
                d="M 64 6 L 65.5 11.5 L 71 13 L 65.5 14.5 L 64 20 L 62.5 14.5 L 57 13 L 62.5 11.5 Z"
                fill="#F59E0B"
                className="new-year-sparkle-a"
              />
              <polygon points="72,5 86,9 76,20" fill="#1E3A5F" />
              <polygon points="89,8 104,8 96,21" fill="#F2C96B" />
              <polygon points="107,8 120,5 117,18" fill="#F08074" />
            </pattern>
          </defs>
          <rect width="100%" height="28" fill={`url(#${patShop})`} />
        </svg>
      </div>

      {/* Subtle Confetti Ribbon Floor along Bottom of Booth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-5 opacity-80"
      >
        <svg viewBox="0 0 800 20" preserveAspectRatio="none" className="w-full h-full">
          <path d="M 0 14 Q 200 6 400 13 T 800 12 L 800 20 L 0 20 Z" fill="#FEF3C7" />
          <path d="M 40 15 Q 52 9 64 15" fill="none" stroke="#F08074" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="145" y="10" width="12" height="5" rx="1.5" fill="#64A9A3" />
          <circle cx="260" cy="14" r="3" fill="#EAB308" />
          <polygon points="390,9 396,14 390,19 384,14" fill="#1E3A5F" />
          <path d="M 520 15 Q 532 8 544 14" fill="none" stroke="#EAB308" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="650" y="11" width="11" height="5" rx="1.5" fill="#F08074" />
          <circle cx="745" cy="13" r="2.8" fill="#64A9A3" />
        </svg>
      </div>

      <div className="relative z-10 pt-3.5">{children}</div>
    </div>
  );
};

/**
 * Distinct non-blocking New Year ornament per Library card type (replaces Christmas wreaths/snowflakes/bells).
 */
export const NewYearCardOrnaments: React.FC<ChristmasCardOrnamentsProps> = ({ variant }) => {
  const { resolvedUi } = useDeviceDisplayMode();
  const isTvUi = resolvedUi === 'tv';
  const isMobileUi = resolvedUi === 'mobile';

  if (variant === 'hero') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute top-2 right-2.5 z-10 opacity-95">
        <svg viewBox="0 0 76 26" className={`${isTvUi ? 'w-20 h-7' : isMobileUi ? 'w-14 h-5' : 'w-16 h-6'} overflow-visible`}>
          <path d="M 2 5 Q 38 14 74 5" fill="none" stroke="#B48A4E" strokeWidth="1.6" strokeLinecap="round" />
          <polygon points="10,7 22,10 14,20" fill="#F2C96B" />
          <polygon points="30,10 44,10 37,22" fill="#F08074" />
          <polygon points="52,10 64,7 60,20" fill="#64A9A3" />
          <path d="M 68 8 L 69.2 12 L 73 13 L 69.2 14 L 68 18 L 66.8 14 L 63 13 L 66.8 12 Z" fill="#1E3A5F" className="new-year-sparkle-a" />
        </svg>
      </div>
    );
  }

  if (variant === 'folder') {
    // Golden Firework Starburst
    return (
      <div aria-hidden="true" className="pointer-events-none absolute top-1.5 right-2 z-10 opacity-90">
        <svg viewBox="0 0 32 32" className={isTvUi ? 'w-8 h-8' : isMobileUi ? 'w-6 h-6' : 'w-7 h-7'}>
          <g strokeLinecap="round" strokeWidth="2">
            <line x1="16" y1="4" x2="16" y2="11" stroke="#EAB308" />
            <line x1="16" y1="21" x2="16" y2="28" stroke="#EAB308" />
            <line x1="4" y1="16" x2="11" y2="16" stroke="#64A9A3" />
            <line x1="21" y1="16" x2="28" y2="16" stroke="#64A9A3" />
            <line x1="7.5" y1="7.5" x2="12" y2="12" stroke="#F08074" />
            <line x1="20" y1="20" x2="24.5" y2="24.5" stroke="#F08074" />
            <line x1="24.5" y1="7.5" x2="20" y2="12" stroke="#1E3A5F" />
            <line x1="12" y1="20" x2="7.5" y2="24.5" stroke="#1E3A5F" />
          </g>
          <circle cx="16" cy="16" r="2.6" fill="#F59E0B" />
        </svg>
      </div>
    );
  }

  if (variant === 'subfolder') {
    // Swirling Party Ribbon
    return (
      <div aria-hidden="true" className="pointer-events-none absolute top-1.5 right-2 z-10 opacity-90">
        <svg viewBox="0 0 28 28" className={isTvUi ? 'w-7 h-7' : isMobileUi ? 'w-5 h-5' : 'w-6 h-6'}>
          <path d="M 7 23 C 16 18 4 12 13 7 C 19 4 23 8 20 12" fill="none" stroke="#64A9A3" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="21" cy="7" r="2.2" fill="#F08074" />
          <circle cx="9" cy="9" r="1.8" fill="#EAB308" />
        </svg>
      </div>
    );
  }

  if (variant === 'lesson') {
    // Mini Golden Party Popper
    return (
      <div aria-hidden="true" className="pointer-events-none absolute top-1.5 right-2 z-10 opacity-95">
        <svg viewBox="0 0 28 28" className={isTvUi ? 'w-7 h-7' : isMobileUi ? 'w-5 h-5' : 'w-6 h-6'}>
          <polygon points="5,23 11,11 19,17" fill="#F2C96B" stroke="#B45309" strokeWidth="1.1" strokeLinejoin="round" />
          <line x1="16" y1="9" x2="21" y2="4" stroke="#F08074" strokeWidth="2" strokeLinecap="round" />
          <line x1="20" y1="13" x2="25" y2="12" stroke="#64A9A3" strokeWidth="2" strokeLinecap="round" />
          <circle cx="19" cy="6" r="1.6" fill="#1E3A5F" />
          <circle cx="23" cy="8" r="1.5" fill="#EAB308" />
        </svg>
      </div>
    );
  }

  // sidebar: Midnight-and-Gold 4-point Sparkle Star
  return (
    <div aria-hidden="true" className="pointer-events-none absolute top-2 right-2.5 z-10 opacity-95">
      <svg viewBox="0 0 24 24" className={isTvUi ? 'w-6 h-6' : 'w-5 h-5'}>
        <path
          d="M 12 2 L 14.4 9.6 L 22 12 L 14.4 14.4 L 12 22 L 9.6 14.4 L 2 12 L 9.6 9.6 Z"
          fill="#F59E0B"
          stroke="#1E3A5F"
          strokeWidth="1"
          className="new-year-sparkle-a"
        />
      </svg>
    </div>
  );
};
