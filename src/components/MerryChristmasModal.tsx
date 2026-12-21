import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Snowflake, Sparkles, X } from 'lucide-react';
import { useDeviceDisplayMode } from '../lib/deviceMode';
import { useUiTheme } from '../lib/uiTheme';
import { ChristmasSnowOverlay } from './ChristmasAtmosphere';

interface MerryChristmasModalProps {
  isOpen: boolean;
  displayName?: string;
  onClose: () => void;
}

/**
 * Full-screen opaque Christmas Day greeting displayed automatically once on December 25th
 * featuring a decorated animated Christmas Tree and festive snow.
 */
export const MerryChristmasModal: React.FC<MerryChristmasModalProps> = ({
  isOpen,
  displayName,
  onClose,
}) => {
  const [reducedMotion, setReducedMotion] = useState(false);
  const { resolvedUi } = useDeviceDisplayMode();
  const isNewUi = useUiTheme() === 'new';
  const isMobileUi = resolvedUi === 'mobile';
  const isTvUi = resolvedUi === 'tv';

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  if (!isOpen) return null;

  const firstName = (displayName || '').trim().split(/\s+/)[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#06131A] text-slate-100 flex flex-col overflow-y-auto select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Merry Christmas from Alpinova"
    >
      {/* Gentle Winter Night Glow & Falling Snowflakes */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-28 left-1/2 -translate-x-1/2 w-[720px] h-[420px] rounded-full bg-gradient-to-br from-emerald-500/20 via-rose-500/15 to-amber-400/15 blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 w-[560px] h-[340px] rounded-full bg-sky-500/15 blur-3xl" />
      </div>
      <ChristmasSnowOverlay />

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-5 sm:px-8 py-4">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-300/35 text-xs font-mono font-bold text-rose-200">
          <Snowflake className="w-3.5 h-3.5 shrink-0" />
          <span>December 25 · Holiday Edition</span>
        </span>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Christmas greeting"
          className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>Close</span>
        </button>
      </header>

      {/* Main Centered Greeting + Animated Christmas Tree */}
      <main
        className={`relative z-10 flex-1 flex flex-col items-center justify-center ${
          isMobileUi ? 'px-4 py-4' : isTvUi ? 'px-10 py-8' : 'px-5 sm:px-8 py-6'
        }`}
      >
        <motion.div
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className={`w-full mx-auto text-center ${
            isTvUi ? 'max-w-3xl space-y-7' : isMobileUi ? 'max-w-md space-y-4' : 'max-w-xl space-y-6'
          }`}
        >
          {/* Animated Multi-Tier Decorated Christmas Tree SVG */}
          <div
            className={`mx-auto relative flex items-center justify-center ${
              isTvUi
                ? 'w-72 h-76'
                : isMobileUi
                ? 'w-44 h-48'
                : 'w-56 h-60 sm:w-64 sm:h-68'
            }`}
          >
            <svg
              viewBox="0 0 220 240"
              className="w-full h-full drop-shadow-[0_14px_28px_rgba(16,185,129,0.22)]"
              role="img"
              aria-label="Decorated Christmas tree with twinkling lights, star topper, and gifts"
            >
              <defs>
                <linearGradient id="xmas_tree_top" x1="110" y1="36" x2="110" y2="95" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#34D399" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
                <linearGradient id="xmas_tree_mid" x1="110" y1="74" x2="110" y2="142" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#10B981" />
                  <stop offset="100%" stopColor="#047857" />
                </linearGradient>
                <linearGradient id="xmas_tree_btm" x1="110" y1="118" x2="110" y2="195" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#059669" />
                  <stop offset="100%" stopColor="#064E3B" />
                </linearGradient>
              </defs>

              {/* Soft snowy base */}
              <ellipse cx="110" cy="212" rx="74" ry="13" fill="#E0F2FE" opacity="0.22" />

              {/* Tree Trunk */}
              <rect x="97" y="182" width="26" height="30" rx="4" fill="#78350F" stroke="#451A03" strokeWidth="1.5" />

              {/* Bottom Pine Tier + Snow Tips */}
              <path
                d="M 110 110 L 182 186 Q 110 198 38 186 Z"
                fill="url(#xmas_tree_btm)"
                stroke="#064E3B"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M 44 180 Q 65 190 84 184 Q 110 193 136 184 Q 155 190 176 180"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="4.5"
                strokeLinecap="round"
                opacity="0.72"
              />

              {/* Middle Pine Tier */}
              <path
                d="M 110 70 L 164 140 Q 110 150 56 140 Z"
                fill="url(#xmas_tree_mid)"
                stroke="#065F46"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M 62 135 Q 84 144 110 140 Q 136 144 158 135"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.75"
              />

              {/* Top Pine Tier */}
              <path
                d="M 110 34 L 146 92 Q 110 100 74 92 Z"
                fill="url(#xmas_tree_top)"
                stroke="#047857"
                strokeWidth="2"
                strokeLinejoin="round"
              />

              {/* Golden Tinsel Garland Arcs */}
              <path d="M 83 78 Q 110 92 137 78" fill="none" stroke="#FDE047" strokeWidth="2.4" strokeLinecap="round" opacity="0.85" />
              <path d="M 68 121 Q 110 139 152 121" fill="none" stroke="#FDE047" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />
              <path d="M 52 165 Q 110 185 168 165" fill="none" stroke="#FDE047" strokeWidth="2.8" strokeLinecap="round" opacity="0.85" />

              {/* Twinkling Ornaments & Fairy Lights */}
              <circle cx="96" cy="70" r="4.5" fill="#EF4444" className="christmas-bulb-twinkle-a" />
              <circle cx="124" cy="74" r="4.2" fill="#38BDF8" className="christmas-bulb-twinkle-b" />
              <circle cx="110" cy="56" r="3.8" fill="#FBBF24" className="christmas-bulb-twinkle-a" />

              <circle cx="84" cy="112" r="5" fill="#FBBF24" className="christmas-bulb-twinkle-b" />
              <circle cx="110" cy="124" r="5.4" fill="#EF4444" className="christmas-bulb-twinkle-a" />
              <circle cx="136" cy="114" r="4.8" fill="#38BDF8" className="christmas-bulb-twinkle-b" />

              <circle cx="68" cy="158" r="5.5" fill="#38BDF8" className="christmas-bulb-twinkle-a" />
              <circle cx="94" cy="168" r="5.2" fill="#F43F5E" className="christmas-bulb-twinkle-b" />
              <circle cx="126" cy="169" r="5.5" fill="#FBBF24" className="christmas-bulb-twinkle-a" />
              <circle cx="152" cy="158" r="5.2" fill="#EF4444" className="christmas-bulb-twinkle-b" />

              {/* Radiant Star Topper */}
              <g className="christmas-star-glow">
                <circle cx="110" cy="24" r="16" fill="#FDE047" opacity="0.22" />
                <polygon
                  points="110,8 114.6,17.8 125.4,19 117.3,26.2 119.5,36.8 110,31.4 100.5,36.8 102.7,26.2 94.6,19 105.4,17.8"
                  fill="#FDE047"
                  stroke="#F59E0B"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </g>

              {/* Wrapped Gift Boxes Beneath Tree */}
              <g>
                <rect x="64" y="192" width="26" height="20" rx="3" fill="#DC2626" stroke="#991B1B" strokeWidth="1.2" />
                <rect x="75" y="192" width="4" height="20" fill="#FDE047" />
                <rect x="64" y="199" width="26" height="4" fill="#FDE047" />

                <rect x="131" y="194" width="28" height="18" rx="3" fill="#0284C7" stroke="#075985" strokeWidth="1.2" />
                <rect x="143" y="194" width="4" height="18" fill="#F8FAFC" />
                <rect x="131" y="201" width="28" height="4" fill="#F8FAFC" />
              </g>
            </svg>
          </div>

          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-xs font-mono font-bold text-emerald-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Season&apos;s Greetings from Basecamp</span>
            </div>

            <h1
              className={`text-transparent bg-clip-text bg-gradient-to-r from-rose-300 via-amber-200 to-emerald-300 tracking-tight leading-tight text-balance ${
                isNewUi ? 'font-fredoka' : 'font-display font-extrabold'
              } ${
                isTvUi
                  ? 'text-5xl sm:text-6xl'
                  : isMobileUi
                  ? 'text-3xl font-extrabold'
                  : 'text-4xl sm:text-5xl font-extrabold'
              }`}
            >
              Merry Christmas{firstName ? `, ${firstName}` : ''}!
            </h1>

            <p
              className={`text-slate-200 leading-relaxed mx-auto ${
                isTvUi ? 'text-xl max-w-xl' : isMobileUi ? 'text-sm max-w-xs' : 'text-base sm:text-lg max-w-md'
              }`}
            >
              Wishing you warmth, joy, and bright breakthroughs as you climb your study peaks this holiday season!
            </p>
            <p className="text-xs font-mono text-amber-200/90">
              Limited-time Christmas suits &amp; accessories are live in the Shop until Dec 27, 6:00 PM IST.
            </p>
          </div>

          <div className={isMobileUi ? 'pt-3 pb-2' : 'pt-2'}>
            <button
              type="button"
              data-tv-autofocus="true"
              onClick={onClose}
              className={`inline-flex items-center justify-center gap-2 bg-gradient-to-r from-rose-500 via-red-500 to-emerald-600 hover:from-rose-400 hover:to-emerald-500 text-white font-extrabold shadow-xl shadow-rose-950/40 transition-all cursor-pointer ${
                isMobileUi
                  ? 'w-full min-h-[52px] rounded-2xl text-base px-6'
                  : isTvUi
                  ? 'min-w-[300px] min-h-[58px] rounded-2xl text-lg px-10'
                  : isNewUi
                  ? 'w-full sm:w-auto min-w-[240px] rounded-2xl text-base px-8 py-4'
                  : 'w-full sm:w-auto min-w-[240px] rounded-xl text-base px-8 py-4'
              }`}
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>Continue to Basecamp</span>
            </button>
          </div>
        </motion.div>
      </main>
    </div>
  );
};
