import React, { useId } from 'react';

export interface SoftNavIconProps {
  className?: string;
  size?: number | string;
}

/**
 * Soft 3D Library Book Icon (Emerald & Cream)
 */
export const SoftLibraryIcon: React.FC<SoftNavIconProps> = ({
  className = 'w-4 h-4 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`lib_g_${uid}`} x1="16" y1="4" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <filter id={`lib_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="0.9" floodColor="#065F46" floodOpacity="0.32" />
        </filter>
      </defs>
      <g filter={`url(#lib_s_${uid})`}>
        {/* Back cover */}
        <rect x="6" y="4" width="20" height="24" rx="4.5" fill={`url(#lib_g_${uid})`} />
        {/* 3D bottom lip */}
        <path d="M 6 22.5 L 26 22.5 L 26 23.8 C 26 26.1 24.1 28 21.8 28 L 10.2 28 C 7.9 28 6 26.1 6 23.8 Z" fill="#047857" opacity="0.55" />
        {/* Spine accent */}
        <rect x="6" y="4" width="4.5" height="24" rx="2.2" fill="#047857" opacity="0.45" />
        {/* Cream pages strip */}
        <rect x="11.5" y="7.5" width="11.5" height="15.5" rx="2.5" fill="#FFFFFF" opacity="0.94" />
        <rect x="13.5" y="10.8" width="7.5" height="2.2" rx="1.1" fill="#10B981" />
        <rect x="13.5" y="14.6" width="5.5" height="2" rx="1" fill="#6EE7B7" />
        {/* Bookmark ribbon */}
        <path d="M 19.5 4 L 23.5 4 L 23.5 11.5 L 21.5 9.8 L 19.5 11.5 Z" fill="#FBBF24" />
      </g>
    </svg>
  );
};

/**
 * Soft 3D Notes & Guide Pad Icon (Indigo / Violet & Gold Pencil)
 */
export const SoftNotesIcon: React.FC<SoftNavIconProps> = ({
  className = 'w-4 h-4 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`not_g_${uid}`} x1="15" y1="3" x2="15" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
        <filter id={`not_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="0.9" floodColor="#3730A3" floodOpacity="0.32" />
        </filter>
      </defs>
      <g filter={`url(#not_s_${uid})`}>
        <rect x="5" y="4" width="19" height="24" rx="4.5" fill={`url(#not_g_${uid})`} />
        <rect x="7.5" y="6.8" width="14" height="18.2" rx="2.5" fill="#FFFFFF" opacity="0.94" />
        <rect x="9.6" y="10" width="9.8" height="2.3" rx="1.1" fill="#6366F1" />
        <rect x="9.6" y="14" width="8.2" height="2" rx="1" fill="#A5B4FC" />
        <rect x="9.6" y="17.8" width="6.2" height="2" rx="1" fill="#C7D2FE" />
        {/* Plump pencil overlapping corner */}
        <g transform="rotate(32 23 18)">
          <rect x="20.5" y="9" width="5" height="15" rx="2" fill="#FBBF24" />
          <rect x="20.5" y="9" width="5" height="3.2" rx="1.5" fill="#FB7185" />
          <path d="M 20.5 23.2 L 25.5 23.2 L 23 27.5 Z" fill="#FDE68A" />
          <circle cx="23" cy="26.4" r="0.9" fill="#1E293B" />
        </g>
      </g>
    </svg>
  );
};

/**
 * Soft 3D Quiz Arena Lightning Badge Icon (Amber / Orange Spark)
 */
export const SoftQuizIcon: React.FC<SoftNavIconProps> = ({
  className = 'w-4 h-4 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`qz_bg_${uid}`} x1="16" y1="3" x2="16" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
        <linearGradient id={`qz_bolt_${uid}`} x1="16" y1="7" x2="16" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <filter id={`qz_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="0.9" floodColor="#5B21B6" floodOpacity="0.35" />
        </filter>
      </defs>
      <g filter={`url(#qz_s_${uid})`}>
        <rect x="3" y="3" width="26" height="26" rx="8" fill={`url(#qz_bg_${uid})`} />
        <path d="M 3 21.5 L 29 21.5 L 29 21 C 29 25.4 25.4 29 21 29 L 11 29 C 6.6 29 3 25.4 3 21 Z" fill="#5B21B6" opacity="0.4" />
        <path
          d="M 17.8 6.5 L 9.8 16.8 L 15.6 16.8 L 13.8 25.5 L 22.6 14.5 L 16.6 14.5 Z"
          fill={`url(#qz_bolt_${uid})`}
          stroke="#FFFFFF"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
};

/**
 * Soft 3D Climb Path Compass Icon (Rose / Coral & Teal)
 */
export const SoftClimbIcon: React.FC<SoftNavIconProps> = ({
  className = 'w-4 h-4 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`cl_g_${uid}`} x1="16" y1="2" x2="16" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2DD4BF" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
        <filter id={`cl_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="0.9" floodColor="#115E59" floodOpacity="0.35" />
        </filter>
      </defs>
      <g filter={`url(#cl_s_${uid})`}>
        <circle cx="16" cy="16" r="13.5" fill={`url(#cl_g_${uid})`} />
        <circle cx="16" cy="16" r="10" fill="#F0FDFA" />
        {/* North needle (Coral/Red) */}
        <path d="M 16 8.2 L 19.6 16 L 12.4 16 Z" fill="#F43F5E" />
        {/* South needle (Slate/Sky) */}
        <path d="M 16 23.8 L 19.6 16 L 12.4 16 Z" fill="#0284C7" opacity="0.7" />
        <circle cx="16" cy="16" r="2.2" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.2" />
      </g>
    </svg>
  );
};

/**
 * Soft 3D Mountain Climb Peak Icon (Snow-Capped Teal Mountain & Gold Flag)
 */
export const SoftMountainIcon: React.FC<SoftNavIconProps> = ({
  className = 'w-4 h-4 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`mt_g_${uid}`} x1="16" y1="6" x2="16" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>
        <filter id={`mt_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="0.9" floodColor="#0C4A6E" floodOpacity="0.35" />
        </filter>
      </defs>
      <g filter={`url(#mt_s_${uid})`}>
        {/* Flag pole + gold pennant */}
        <line x1="16" y1="3" x2="16" y2="10" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M 16.5 3.2 L 24 5.8 L 16.5 8.5 Z" fill="#FBBF24" />
        {/* Back secondary peak */}
        <path d="M 15 28 L 23.5 13.5 C 24 12.6 25.2 12.6 25.7 13.5 L 30.5 24.5 C 31.1 26.2 29.8 28 28 28 Z" fill="#0284C7" />
        {/* Main plump peak */}
        <path
          d="M 4 28 C 2.2 28 1 26.2 1.8 24.5 L 13.4 8.2 C 14.5 6.6 17.5 6.6 18.6 8.2 L 26.5 24.5 C 27.3 26.2 26.1 28 24.3 28 Z"
          fill={`url(#mt_g_${uid})`}
        />
        {/* Crisp snow cap */}
        <path
          d="M 13.4 8.2 C 14.5 6.6 17.5 6.6 18.6 8.2 L 21.1 13.4 L 18.5 12 L 16 14.4 L 13.5 12 L 10.6 13.6 Z"
          fill="#FFFFFF"
          opacity="0.95"
        />
      </g>
    </svg>
  );
};

/**
 * Soft 3D Leaderboard Trophy Icon (Warm Gold Cup)
 */
export const SoftRanksIcon: React.FC<SoftNavIconProps> = ({
  className = 'w-4 h-4 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`rk_g_${uid}`} x1="16" y1="4" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE55C" />
          <stop offset="55%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <filter id={`rk_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="0.9" floodColor="#B45309" floodOpacity="0.35" />
        </filter>
      </defs>
      <g filter={`url(#rk_s_${uid})`}>
        {/* Side handles */}
        <path d="M 8 7.5 C 4 7.5 3.5 13 7.5 14.5" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        <path d="M 24 7.5 C 28 7.5 28.5 13 24.5 14.5" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        {/* Stem & Base */}
        <rect x="13.5" y="19" width="5" height="5" rx="1.5" fill="#D97706" />
        <rect x="9.5" y="23.5" width="13" height="4.5" rx="2.2" fill={`url(#rk_g_${uid})`} />
        {/* Cup body */}
        <path d="M 7.5 5.5 C 7.5 4.4 8.4 3.5 9.5 3.5 L 22.5 3.5 C 23.6 3.5 24.5 4.4 24.5 5.5 L 24.5 12 C 24.5 16.8 20.8 20.5 16 20.5 C 11.2 20.5 7.5 16.8 7.5 12 Z" fill={`url(#rk_g_${uid})`} />
        {/* Cup shine */}
        <path d="M 10.5 6.5 L 10.5 12.2 C 10.5 14.2 11.8 15.8 13.5 16.6" stroke="#FEF9C3" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.8" />
      </g>
    </svg>
  );
};

/**
 * Soft 3D Settings Gear Icon (Friendly Rounded Lavender-Slate Gear)
 */
export const SoftSettingsIcon: React.FC<SoftNavIconProps> = ({
  className = 'w-4 h-4 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`st_g_${uid}`} x1="16" y1="3" x2="16" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <filter id={`st_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="0.9" floodColor="#1E293B" floodOpacity="0.32" />
        </filter>
      </defs>
      <g filter={`url(#st_s_${uid})`}>
        {/* Plump gear teeth + ring */}
        <path
          d="M 13.8 3.5 C 14.5 2.5 17.5 2.5 18.2 3.5 L 19.2 5.8 C 20.2 6.1 21.1 6.5 21.9 7.1 L 24.2 6.1 C 25.3 5.8 27.3 7.8 27 8.9 L 26 11.2 C 26.6 12 27 12.9 27.3 13.9 L 29.6 14.9 C 30.6 15.6 30.6 18.6 29.6 19.3 L 27.3 20.3 C 27 21.3 26.6 22.2 26 23 L 27 25.3 C 27.3 26.4 25.3 28.4 24.2 28.1 L 21.9 27.1 C 21.1 27.7 20.2 28.1 19.2 28.4 L 18.2 30.7 C 17.5 31.7 14.5 31.7 13.8 30.7 L 12.8 28.4 C 11.8 28.1 10.9 27.7 10.1 27.1 L 7.8 28.1 C 6.7 28.4 4.7 26.4 5 25.3 L 6 23 C 5.4 22.2 5 21.3 4.7 20.3 L 2.4 19.3 C 1.4 18.6 1.4 15.6 2.4 14.9 L 4.7 13.9 C 5 12.9 5.4 12 6 11.2 L 5 8.9 C 4.7 7.8 6.7 5.8 7.8 6.1 L 10.1 7.1 C 10.9 6.5 11.8 6.1 12.8 5.8 Z"
          transform="translate(0 -1)"
          fill={`url(#st_g_${uid})`}
        />
        <circle cx="16" cy="16.1" r="6.2" fill="#FFFFFF" opacity="0.95" />
        <circle cx="16" cy="16.1" r="3" fill="#64748B" />
      </g>
    </svg>
  );
};

/**
 * Soft 3D Alpine Supply Shop Bag Icon (Warm Emerald & Gold Star/Coin Tag)
 */
export const SoftShopIcon: React.FC<SoftNavIconProps> = ({
  className = 'w-4 h-4 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`shp_g_${uid}`} x1="16" y1="9" x2="16" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <linearGradient id={`shp_tag_${uid}`} x1="16" y1="13" x2="16" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FCD34D" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <filter id={`shp_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="0.9" floodColor="#064E3B" floodOpacity="0.32" />
        </filter>
      </defs>
      <g filter={`url(#shp_s_${uid})`}>
        {/* Handle */}
        <path
          d="M 11 11 C 11 6.5 21 6.5 21 11"
          stroke="#FCD34D"
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        />
        {/* Bag body */}
        <path
          d="M 6.5 11 C 6.5 9.8 7.5 9 8.7 9 L 23.3 9 C 24.5 9 25.5 9.8 25.5 11 L 27 24.5 C 27 26.5 25.4 28 23.4 28 L 8.6 28 C 6.6 28 5 26.5 5 24.5 Z"
          fill={`url(#shp_g_${uid})`}
        />
        {/* Bag rim flap */}
        <path
          d="M 6 12 L 26 12 L 25.5 15.5 C 25.5 16.5 24.6 17.2 23.6 17.2 L 8.4 17.2 C 7.4 17.2 6.5 16.5 6.5 15.5 Z"
          fill="#059669"
          opacity="0.85"
        />
        {/* Golden star / coin seal */}
        <circle cx="16" cy="20.5" r="4.2" fill={`url(#shp_tag_${uid})`} />
        <circle cx="16" cy="20.5" r="2.8" stroke="#FEF3C7" strokeWidth="1" fill="none" opacity="0.9" />
        <path d="M 16 18.2 L 16.8 19.8 L 18.5 20 L 17.2 21.2 L 17.6 22.8 L 16 21.9 L 14.4 22.8 L 14.8 21.2 L 13.5 20 L 15.2 19.8 Z" fill="#78350F" />
      </g>
    </svg>
  );
};
