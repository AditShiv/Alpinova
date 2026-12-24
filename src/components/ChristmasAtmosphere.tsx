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
