import React, { useId } from 'react';

export interface SoftShopIconProps {
  className?: string;
  size?: number | string;
}

/**
 * Soft 3D Streak Freeze Ice Shield
 */
export const SoftFreezeShieldIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-8 h-8 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 36 36" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`frz_g_${uid}`} x1="18" y1="3" x2="18" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="55%" stopColor="#06B6D4" />
          <stop offset="100%" stopColor="#0E7490" />
        </linearGradient>
        <filter id={`frz_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.6" stdDeviation="1" floodColor="#155E75" floodOpacity="0.35" />
        </filter>
      </defs>
      <g filter={`url(#frz_s_${uid})`}>
        <path
          d="M 18 3.5 L 30 8.5 V 17.2 C 30 24.8 24.8 30.2 18 32.8 C 11.2 30.2 6 24.8 6 17.2 V 8.5 L 18 3.5 Z"
          fill={`url(#frz_g_${uid})`}
        />
        <path
          d="M 18 6.2 L 27.2 10.2 V 17.2 C 27.2 23 23.2 27.4 18 29.8 C 12.8 27.4 8.8 23 8.8 17.2 V 10.2 L 18 6.2 Z"
          fill="#ECFEFF"
          opacity="0.25"
        />
        {/* Crisp snowflake star */}
        <g stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round">
          <line x1="18" y1="11" x2="18" y2="25" />
          <line x1="11.9" y1="14.5" x2="24.1" y2="21.5" />
          <line x1="24.1" y1="14.5" x2="11.9" y2="21.5" />
        </g>
        <circle cx="18" cy="18" r="2.2" fill="#FFFFFF" />
      </g>
    </svg>
  );
};

/**
 * Soft 3D Twin Freeze Defense Pack
 */
export const SoftTwinFreezeIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-9 h-9 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 40 36" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`tw_b_${uid}`} x1="13" y1="4" x2="13" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#4338CA" />
        </linearGradient>
        <linearGradient id={`tw_f_${uid}`} x1="25" y1="6" x2="25" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="100%" stopColor="#0891B2" />
        </linearGradient>
        <filter id={`tw_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1" floodColor="#1E1B4B" floodOpacity="0.3" />
        </filter>
      </defs>
      <g filter={`url(#tw_s_${uid})`}>
        <path
          d="M 14 4.5 L 24 8.5 V 16 C 24 22.5 19.8 27 14 29.2 C 8.2 27 4 22.5 4 16 V 8.5 L 14 4.5 Z"
          fill={`url(#tw_b_${uid})`}
          opacity="0.9"
        />
        <path
          d="M 26 7 L 36 11 V 18.5 C 36 25 31.8 29.5 26 31.7 C 20.2 29.5 16 25 16 18.5 V 11 L 26 7 Z"
          fill={`url(#tw_f_${uid})`}
        />
        <g stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round">
          <line x1="26" y1="13.5" x2="26" y2="25" />
          <line x1="21" y1="16.4" x2="31" y2="22.1" />
          <line x1="31" y1="16.4" x2="21" y2="22.1" />
        </g>
        <circle cx="26" cy="19.2" r="1.8" fill="#FFFFFF" />
      </g>
    </svg>
  );
};

/**
 * 1A. K2 Summit Parka & Goggles (Mascot Cosmetics)
 */
export const SoftParkaIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`prk_g_${uid}`} x1="16" y1="5" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#C2410C" />
        </linearGradient>
        <linearGradient id={`prk_fur_${uid}`} x1="16" y1="4" x2="16" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="100%" stopColor="#FDE68A" />
        </linearGradient>
        <filter id={`prk_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.9" floodColor="#7C2D12" floodOpacity="0.28" />
        </filter>
      </defs>
      <g filter={`url(#prk_s_${uid})`}>
        {/* Sleeves + Body */}
        <path
          d="M 10.5 9.5 L 5 14.5 C 4 15.5 4.2 17.2 5.4 18 L 8 19.5 L 9.5 16.5 V 25.5 C 9.5 27 10.7 28 12.2 28 H 19.8 C 21.3 28 22.5 27 22.5 25.5 V 16.5 L 24 19.5 L 26.6 18 C 27.8 17.2 28 15.5 27 14.5 L 21.5 9.5 Z"
          fill={`url(#prk_g_${uid})`}
        />
        {/* Fluffy Hood Rim */}
        <path
          d="M 10.5 8 C 10.5 5 13 4 16 4 C 19 4 21.5 5 21.5 8 C 21.5 9.8 19.5 11.2 16 11.2 C 12.5 11.2 10.5 9.8 10.5 8 Z"
          fill={`url(#prk_fur_${uid})`}
        />
        {/* Center zipper */}
        <line x1="16" y1="11.5" x2="16" y2="27.5" stroke="#FED7AA" strokeWidth="1.6" strokeLinecap="round" />
        {/* Mini ski goggles on collar */}
        <rect x="11.2" y="6.2" width="4.2" height="2.6" rx="1.2" fill="#0EA5E9" />
        <rect x="16.6" y="6.2" width="4.2" height="2.6" rx="1.2" fill="#0EA5E9" />
      </g>
    </svg>
  );
};

/**
 * 1B. Board Topper's Golden Spectacles (Mascot Cosmetics)
 */
export const SoftSpectaclesIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`spc_g_${uid}`} x1="16" y1="9" x2="16" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id={`spc_lens_${uid}`} x1="10" y1="11" x2="14" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#BAE6FD" />
        </linearGradient>
        <filter id={`spc_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#78350F" floodOpacity="0.28" />
        </filter>
      </defs>
      <g filter={`url(#spc_s_${uid})`}>
        {/* Temple arms */}
        <path d="M 4.5 14 L 7 12.5" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M 27.5 14 L 25 12.5" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
        {/* Lenses */}
        <circle cx="10.2" cy="16.5" r="5" fill={`url(#spc_lens_${uid})`} stroke={`url(#spc_g_${uid})`} strokeWidth="2.4" />
        <circle cx="21.8" cy="16.5" r="5" fill={`url(#spc_lens_${uid})`} stroke={`url(#spc_g_${uid})`} strokeWidth="2.4" />
        {/* Nose bridge */}
        <path d="M 15.2 15.8 C 15.6 14.5 16.4 14.5 16.8 15.8" stroke={`url(#spc_g_${uid})`} strokeWidth="2.2" strokeLinecap="round" />
        {/* Lens gleam */}
        <path d="M 8 14.5 L 10.5 13" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.9" />
        <path d="M 19.6 14.5 L 22.1 13" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.9" />
      </g>
    </svg>
  );
};

/**
 * 1C. Himalayan Sherpa Scarf (Mascot Cosmetics)
 */
export const SoftScarfIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`scf_g_${uid}`} x1="16" y1="6" x2="16" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F43F5E" />
          <stop offset="100%" stopColor="#BE123C" />
        </linearGradient>
        <filter id={`scf_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#881337" floodOpacity="0.28" />
        </filter>
      </defs>
      <g filter={`url(#scf_s_${uid})`}>
        {/* Hanging tail */}
        <rect x="17" y="13" width="6.5" height="14" rx="2.5" fill="#9F1239" />
        <rect x="17" y="22.5" width="6.5" height="2.2" fill="#FDE047" opacity="0.9" />
        {/* Collar loop */}
        <rect x="6" y="8" width="20" height="8.5" rx="4.2" fill={`url(#scf_g_${uid})`} />
        {/* Pattern stripe */}
        <path d="M 9.5 12.2 L 12 10 L 14.5 12.2 L 17 10 L 19.5 12.2 L 22.5 10" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
};

/**
 * 2A. Mountaineer Avatar Frames
 */
export const SoftAvatarFrameIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`avf_g_${uid}`} x1="16" y1="3" x2="16" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="50%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#4338CA" />
        </linearGradient>
        <linearGradient id={`avf_ring_${uid}`} x1="16" y1="3" x2="16" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <filter id={`avf_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#312E81" floodOpacity="0.28" />
        </filter>
      </defs>
      <g filter={`url(#avf_s_${uid})`}>
        <circle cx="16" cy="16" r="11.5" fill="#EEF2FF" stroke={`url(#avf_ring_${uid})`} strokeWidth="3.2" />
        {/* Head & shoulders silhouette */}
        <circle cx="16" cy="13.2" r="3.4" fill={`url(#avf_g_${uid})`} />
        <path d="M 10.2 22.5 C 10.8 19.2 13 17.8 16 17.8 C 19 17.8 21.2 19.2 21.8 22.5" fill={`url(#avf_g_${uid})`} />
        {/* Crown peak accent at top */}
        <path d="M 13.5 4.2 L 16 1.8 L 18.5 4.2 Z" fill="#FBBF24" />
      </g>
    </svg>
  );
};

/**
 * 2B. Climber Titles & Badges
 */
export const SoftClimberBadgeIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`bdg_g_${uid}`} x1="16" y1="4" x2="16" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A5B4FC" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
        <filter id={`bdg_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#312E81" floodOpacity="0.28" />
        </filter>
      </defs>
      <g filter={`url(#bdg_s_${uid})`}>
        {/* Ribbon tails */}
        <path d="M 11.5 18 L 9 28 L 13.5 25.5 L 16 28.5 L 18.5 25.5 L 23 28 L 20.5 18 Z" fill="#F59E0B" />
        {/* Rosette medal */}
        <circle cx="16" cy="13" r="9.2" fill={`url(#bdg_g_${uid})`} />
        <circle cx="16" cy="13" r="6.8" fill="#FFFFFF" opacity="0.22" />
        {/* Crisp star */}
        <path
          d="M 16 8.2 L 17.4 11.1 L 20.6 11.5 L 18.3 13.7 L 18.8 16.9 L 16 15.3 L 13.2 16.9 L 13.7 13.7 L 11.4 11.5 L 14.6 11.1 Z"
          fill="#FEF08A"
        />
      </g>
    </svg>
  );
};

/**
 * 2C. Animated Nameplate Effects
 */
export const SoftNameplateIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`nmp_g_${uid}`} x1="4" y1="10" x2="28" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6366F1" />
          <stop offset="50%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#EC4899" />
        </linearGradient>
        <filter id={`nmp_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#4C1D95" floodOpacity="0.28" />
        </filter>
      </defs>
      <g filter={`url(#nmp_s_${uid})`}>
        <rect x="4" y="10" width="24" height="12" rx="4.5" fill={`url(#nmp_g_${uid})`} />
        <rect x="7" y="14.6" width="12" height="2.8" rx="1.4" fill="#FFFFFF" opacity="0.92" />
        {/* Sparkle stars */}
        <path d="M 23.5 6.5 Q 23.5 9.5 26.5 9.5 Q 23.5 9.5 23.5 12.5 Q 23.5 9.5 20.5 9.5 Q 23.5 9.5 23.5 6.5 Z" fill="#FDE047" />
        <path d="M 8.5 20.5 Q 8.5 22.8 10.8 22.8 Q 8.5 22.8 8.5 25.1 Q 8.5 22.8 6.2 22.8 Q 8.5 22.8 8.5 20.5 Z" fill="#FDE047" />
      </g>
    </svg>
  );
};

/**
 * 2D. Victory Confetti Packs
 */
export const SoftConfettiIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`cnf_g_${uid}`} x1="7" y1="15" x2="17" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <filter id={`cnf_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#7C2D12" floodOpacity="0.28" />
        </filter>
      </defs>
      <g filter={`url(#cnf_s_${uid})`}>
        {/* Cone */}
        <path d="M 6 26 L 11.5 12.5 L 19.5 20.5 Z" fill={`url(#cnf_g_${uid})`} />
        <path d="M 10 16 L 16 22" stroke="#FEF08A" strokeWidth="1.8" strokeLinecap="round" />
        {/* Burst ribbons & stars */}
        <path d="M 17 11 C 18 7 21 6 23 7.5" stroke="#6366F1" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M 20 15 C 23 13 26 14 27 16.5" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="15" cy="7" r="1.8" fill="#F43F5E" />
        <circle cx="25" cy="11" r="1.6" fill="#FBBF24" />
        <circle cx="23" cy="21" r="1.6" fill="#38BDF8" />
      </g>
    </svg>
  );
};

/**
 * 3A. Double Rations (2x Coins Boost)
 */
export const SoftDoubleCoinsIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`dbc_g_${uid}`} x1="16" y1="5" x2="16" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE55C" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <filter id={`dbc_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#B45309" floodOpacity="0.3" />
        </filter>
      </defs>
      <g filter={`url(#dbc_s_${uid})`}>
        <circle cx="20.5" cy="13.5" r="7.5" fill="#F59E0B" />
        <circle cx="20.5" cy="13.5" r="5.5" fill="#FEF3C7" opacity="0.55" />
        <circle cx="12.5" cy="18.5" r="8.5" fill={`url(#dbc_g_${uid})`} />
        <circle cx="12.5" cy="18.5" r="6.2" fill="#FEF9C3" opacity="0.7" />
        <text
          x="12.5"
          y="21.5"
          textAnchor="middle"
          fill="#92400E"
          fontSize="8.5"
          fontWeight="800"
          fontFamily="sans-serif"
        >
          2x
        </text>
      </g>
    </svg>
  );
};

/**
 * 3B. Compass Clue (Quiz Lifeline)
 */
export const SoftCompassClueIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`cmp_g_${uid}`} x1="16" y1="4" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <filter id={`cmp_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#065F46" floodOpacity="0.28" />
        </filter>
      </defs>
      <g filter={`url(#cmp_s_${uid})`}>
        <circle cx="16" cy="16" r="11.5" fill={`url(#cmp_g_${uid})`} />
        <circle cx="16" cy="16" r="8.5" fill="#ECFDF5" />
        {/* Compass diamond needle */}
        <path d="M 20.5 11.5 L 17.5 17.5 L 14.5 14.5 Z" fill="#EF4444" />
        <path d="M 11.5 20.5 L 14.5 14.5 L 17.5 17.5 Z" fill="#047857" />
        <circle cx="16" cy="16" r="1.4" fill="#FFFFFF" />
      </g>
    </svg>
  );
};

/**
 * 3C. Weekend Amulet (Streak Saver)
 */
export const SoftAmuletShieldIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`aml_g_${uid}`} x1="16" y1="6" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2DD4BF" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
        <filter id={`aml_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#134E4A" floodOpacity="0.28" />
        </filter>
      </defs>
      <g filter={`url(#aml_s_${uid})`}>
        {/* Gold loop */}
        <circle cx="16" cy="6.2" r="2.6" stroke="#F59E0B" strokeWidth="2" />
        {/* Hexagonal emerald amulet */}
        <path d="M 16 8.5 L 24.5 13.2 V 22.8 L 16 27.5 L 7.5 22.8 V 13.2 Z" fill={`url(#aml_g_${uid})`} />
        <path d="M 16 11.5 L 21.5 14.8 V 21.2 L 16 24.5 L 10.5 21.2 V 14.8 Z" fill="#99F6E4" opacity="0.45" />
        {/* Glowing diamond heart */}
        <path d="M 16 13.5 L 19.2 18 L 16 22.5 L 12.8 18 Z" fill="#FFFFFF" opacity="0.92" />
      </g>
    </svg>
  );
};

/**
 * 4A. Midnight K2 Dark Theme
 */
export const SoftMidnightThemeIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`mdn_g_${uid}`} x1="16" y1="4" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#1E1B4B" />
        </linearGradient>
        <filter id={`mdn_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#0F172A" floodOpacity="0.3" />
        </filter>
      </defs>
      <g filter={`url(#mdn_s_${uid})`}>
        <rect x="4.5" y="4.5" width="23" height="23" rx="6.5" fill={`url(#mdn_g_${uid})`} />
        {/* Crescent moon */}
        <path
          d="M 18.5 10.2 C 15.2 10.5 12.8 13.3 13.1 16.6 C 13.4 19.6 15.9 21.8 18.8 21.8 C 16.3 23.3 12.8 22.8 10.8 20.5 C 8.6 17.9 8.8 13.9 11.4 11.6 C 13.4 9.8 16.2 9.4 18.5 10.2 Z"
          fill="#FDE047"
        />
        {/* Star */}
        <circle cx="21.5" cy="12" r="1.4" fill="#A5B4FC" />
        <circle cx="22.8" cy="17.5" r="1" fill="#E0E7FF" />
      </g>
    </svg>
  );
};

/**
 * 4B. Aurora League Banner
 */
export const SoftAuroraBannerIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`aur_bg_${uid}`} x1="4" y1="6" x2="28" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#312E81" />
        </linearGradient>
        <linearGradient id={`aur_w_${uid}`} x1="6" y1="10" x2="26" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="50%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#C084FC" />
        </linearGradient>
        <filter id={`aur_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#1E1B4B" floodOpacity="0.3" />
        </filter>
      </defs>
      <g filter={`url(#aur_s_${uid})`}>
        <rect x="4" y="6" width="24" height="20" rx="5.5" fill={`url(#aur_bg_${uid})`} stroke="#A855F7" strokeWidth="1.6" />
        <path
          d="M 6.5 19 C 10 12 14 17 18 11 C 21.5 6.5 24 12.5 25.5 11.5 L 25.5 20 C 21 18 15.5 22 11 19.5 Z"
          fill={`url(#aur_w_${uid})`}
          opacity="0.85"
        />
        <path d="M 6 24 L 12 18 L 17 22 L 22 17 L 26 24 Z" fill="#1E293B" />
      </g>
    </svg>
  );
};

/**
 * 4C. Royal Navy PDF Cover Theme
 */
export const SoftPdfCoverIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-7 h-7 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`pdf_g_${uid}`} x1="16" y1="4" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E3A8A" />
          <stop offset="100%" stopColor="#172554" />
        </linearGradient>
        <filter id={`pdf_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.3" stdDeviation="0.8" floodColor="#0F172A" floodOpacity="0.3" />
        </filter>
      </defs>
      <g filter={`url(#pdf_s_${uid})`}>
        <rect x="6.5" y="4" width="19" height="24" rx="3.8" fill={`url(#pdf_g_${uid})`} />
        {/* Spine gold edge */}
        <rect x="6.5" y="4" width="3.5" height="24" rx="1.8" fill="#FBBF24" />
        {/* Royal crest & lines */}
        <rect x="12.5" y="9" width="9.5" height="2.6" rx="1.2" fill="#FDE047" />
        <rect x="12.5" y="13.5" width="7.5" height="1.8" rx="0.9" fill="#93C5FD" opacity="0.85" />
        <circle cx="17.5" cy="21" r="2.8" fill="#F59E0B" />
        <circle cx="17.5" cy="21" r="1.4" fill="#FEF3C7" />
      </g>
    </svg>
  );
};

/**
 * 2E. 2027 New Year Suit (User Cosmetics Special Unlock)
 */
export const SoftNewYear2027SuitIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-8 h-8 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 36 36" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`ny_suit_${uid}`} x1="18" y1="5" x2="18" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#090F1F" />
        </linearGradient>
        <linearGradient id={`ny_gold_${uid}`} x1="10" y1="6" x2="26" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <filter id={`ny_s_${uid}`} x="-12%" y="-12%" width="128%" height="128%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1" floodColor="#0F172A" floodOpacity="0.35" />
        </filter>
      </defs>
      <g filter={`url(#ny_s_${uid})`}>
        {/* Jacket shoulders & sleeves */}
        <path
          d="M 11.5 9 L 4.5 15 C 3.5 16 3.7 17.8 5 18.8 L 7.8 20.5 L 9.5 17.5 V 29 C 9.5 30.8 10.8 32 12.6 32 H 23.4 C 25.2 32 26.5 30.8 26.5 29 V 17.5 L 28.2 20.5 L 31 18.8 C 32.3 17.8 32.5 16 31.5 15 L 24.5 9 Z"
          fill={`url(#ny_suit_${uid})`}
          stroke={`url(#ny_gold_${uid})`}
          strokeWidth="1.2"
        />
        {/* Crisp white dress shirt V */}
        <path d="M 13.5 9 L 18 17.5 L 22.5 9 Z" fill="#F8FAFC" />
        {/* Golden lapels */}
        <path d="M 11.5 9 L 17 18 L 13 17.8 L 10.5 12.2 Z" fill={`url(#ny_gold_${uid})`} />
        <path d="M 24.5 9 L 19 18 L 23 17.8 L 25.5 12.2 Z" fill={`url(#ny_gold_${uid})`} />
        {/* Golden bow tie */}
        <path d="M 14.5 10.6 L 18 12.4 L 14.5 14.2 Z" fill="#FDE047" />
        <path d="M 21.5 10.6 L 18 12.4 L 21.5 14.2 Z" fill="#FDE047" />
        <circle cx="18" cy="12.4" r="1.2" fill="#B45309" />
        {/* Printed 2027 celebratory badge */}
        <rect x="11" y="21" width="14" height="7" rx="3" fill="#0F172A" stroke="#FBBF24" strokeWidth="1" />
        <text
          x="18"
          y="26.1"
          textAnchor="middle"
          fill="#FDE047"
          fontSize="5.2"
          fontWeight="900"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          letterSpacing="0.3"
        >
          2027
        </text>
        {/* Festive sparkles */}
        <circle cx="6.5" cy="8.5" r="1.3" fill="#FDE047" />
        <circle cx="29.5" cy="8.5" r="1.3" fill="#34D399" />
      </g>
    </svg>
  );
};

/**
 * 5A. Santa Explorer Coat (Christmas Limited Avatar Suit)
 */
export const SoftSantaSuitIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-8 h-8 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 36 36" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`xm_santa_${uid}`} x1="18" y1="6" x2="18" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EF4444" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
      </defs>
      <path
        d="M 11.5 9 L 4.5 15 C 3.5 16 3.7 17.8 5 18.8 L 7.8 20.5 L 9.5 17.5 V 29 C 9.5 30.8 10.8 32 12.6 32 H 23.4 C 25.2 32 26.5 30.8 26.5 29 V 17.5 L 28.2 20.5 L 31 18.8 C 32.3 17.8 32.5 16 31.5 15 L 24.5 9 Z"
        fill={`url(#xm_santa_${uid})`}
      />
      <rect x="16" y="10" width="4" height="22" rx="1.6" fill="#FFFFFF" />
      <path d="M 11 9 C 14 13 22 13 25 9" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
      <rect x="9.5" y="21.5" width="17" height="3.2" fill="#0F172A" />
      <rect x="15" y="20.6" width="6" height="5" rx="1.2" fill="#FBBF24" stroke="#92400E" strokeWidth="0.8" />
    </svg>
  );
};

/**
 * 5B. Festive Reindeer Sweater (Christmas Limited Avatar Suit)
 */
export const SoftReindeerSweaterIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-8 h-8 shrink-0 inline-block',
  size,
}) => {
  const uid = useId().replace(/[:]/g, '_');
  return (
    <svg viewBox="0 0 36 36" width={size} height={size} fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`xm_knit_${uid}`} x1="18" y1="6" x2="18" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#065F46" />
        </linearGradient>
      </defs>
      <path
        d="M 11.5 9 L 4.5 15 C 3.5 16 3.7 17.8 5 18.8 L 7.8 20.5 L 9.5 17.5 V 29 C 9.5 30.8 10.8 32 12.6 32 H 23.4 C 25.2 32 26.5 30.8 26.5 29 V 17.5 L 28.2 20.5 L 31 18.8 C 32.3 17.8 32.5 16 31.5 15 L 24.5 9 Z"
        fill={`url(#xm_knit_${uid})`}
      />
      <path d="M 10.5 20.5 L 13 18 L 15.5 20.5 L 18 18 L 20.5 20.5 L 23 18 L 25.5 20.5" stroke="#FDE68A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 12 9.5 Q 18 13.5 24 9.5" stroke="#EF4444" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="18" cy="25" r="2.2" fill="#EF4444" stroke="#FDE68A" strokeWidth="0.9" />
    </svg>
  );
};

/**
 * 5C. Classic Santa Hat (Christmas Limited Avatar Accessory)
 */
export const SoftSantaHatIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-8 h-8 shrink-0 inline-block',
  size,
}) => (
  <svg viewBox="0 0 36 36" width={size} height={size} fill="none" className={className} aria-hidden="true">
    <path d="M 7 23 C 8 11, 16 7, 23 9 C 28 11, 31 17, 30 23 Z" fill="#DC2626" stroke="#991B1B" strokeWidth="1.1" />
    <rect x="5" y="21.5" width="23" height="5.5" rx="2.7" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.1" />
    <circle cx="30" cy="24.5" r="3.4" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.1" />
  </svg>
);

/**
 * 5D. Festive Antlers Headband (Christmas Limited Avatar Accessory)
 */
export const SoftReindeerAntlersIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-8 h-8 shrink-0 inline-block',
  size,
}) => (
  <svg viewBox="0 0 36 36" width={size} height={size} fill="none" className={className} aria-hidden="true">
    <path d="M 12 22 C 10 15, 7 12, 6 7 M 9.5 14.5 L 5.5 14 M 8 11 L 11.5 9" stroke="#92400E" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M 24 22 C 26 15, 29 12, 30 7 M 26.5 14.5 L 30.5 14 M 28 11 L 24.5 9" stroke="#92400E" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M 8 27 C 11 19, 25 19, 28 27" stroke="#B91C1C" strokeWidth="3.2" strokeLinecap="round" />
    <circle cx="18" cy="21" r="2" fill="#EF4444" />
    <circle cx="15.5" cy="20" r="1.4" fill="#15803D" />
    <circle cx="20.5" cy="20" r="1.4" fill="#15803D" />
  </svg>
);

/**
 * 5E. Alpine Elf Bell Cap (Christmas Limited Avatar Accessory)
 */
export const SoftElfCapIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-8 h-8 shrink-0 inline-block',
  size,
}) => (
  <svg viewBox="0 0 36 36" width={size} height={size} fill="none" className={className} aria-hidden="true">
    <path d="M 7 24 C 8 12, 16 7, 24 8 C 28 9, 31 13, 32 16 C 28 17, 26 19, 25 23 Z" fill="#059669" stroke="#064E3B" strokeWidth="1.1" />
    <path d="M 13 15 L 23 9 L 25 12 L 11 19 Z" fill="#DC2626" />
    <path d="M 6 22 L 11 20 L 14.5 24.5 L 18 20 L 21.5 24.5 L 25 20 L 28 23.5 L 27 26.5 L 7 26.5 Z" fill="#B91C1C" />
    <circle cx="32" cy="16" r="2.8" fill="#FBBF24" stroke="#B45309" strokeWidth="0.9" />
  </svg>
);

/**
 * 5F. Santa Owl Suit & Hat (Christmas Limited Ollie Outfit)
 */
export const SoftOwlSantaIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-8 h-8 shrink-0 inline-block',
  size,
}) => (
  <svg viewBox="0 0 36 36" width={size} height={size} fill="none" className={className} aria-hidden="true">
    <circle cx="18" cy="19" r="10.5" fill="#DC2626" stroke="#991B1B" strokeWidth="1.2" />
    <ellipse cx="18" cy="16.5" rx="7" ry="4.5" fill="#F0F9FF" />
    <circle cx="15.2" cy="16" r="1.4" fill="#0F172A" />
    <circle cx="20.8" cy="16" r="1.4" fill="#0F172A" />
    <polygon points="18,17.2 16.5,19.4 19.5,19.4" fill="#F59E0B" />
    <path d="M 10 12 C 11 5.5, 19 4, 24.5 7 C 26.5 8.5, 28 11.5, 28 13 Z" fill="#DC2626" />
    <rect x="9.5" y="10.8" width="16.5" height="3.2" rx="1.6" fill="#FFFFFF" />
    <circle cx="28.5" cy="13" r="2" fill="#FFFFFF" />
    <rect x="8.5" y="23.5" width="19" height="2.4" fill="#0F172A" />
    <rect x="16" y="22.8" width="4" height="3.8" rx="0.8" fill="#FBBF24" />
  </svg>
);

/**
 * 5G. Ollie Elf Tunic & Bell Hat (Christmas Limited Ollie Outfit)
 */
export const SoftOwlElfIcon: React.FC<SoftShopIconProps> = ({
  className = 'w-8 h-8 shrink-0 inline-block',
  size,
}) => (
  <svg viewBox="0 0 36 36" width={size} height={size} fill="none" className={className} aria-hidden="true">
    <circle cx="18" cy="19.5" r="10.2" fill="#059669" stroke="#064E3B" strokeWidth="1.2" />
    <ellipse cx="18" cy="17" rx="6.8" ry="4.4" fill="#F0F9FF" />
    <circle cx="15.2" cy="16.5" r="1.4" fill="#0F172A" />
    <circle cx="20.8" cy="16.5" r="1.4" fill="#0F172A" />
    <polygon points="18,17.8 16.5,19.8 19.5,19.8" fill="#F59E0B" />
    <path d="M 10 12.5 C 12 6, 20 4.5, 27 8 L 28.5 11.5 L 10 12.5 Z" fill="#059669" />
    <rect x="9.8" y="11" width="16.5" height="2.8" rx="1.2" fill="#DC2626" />
    <circle cx="28.8" cy="11.5" r="2" fill="#FBBF24" />
    <circle cx="18" cy="24.5" r="1.2" fill="#FDE047" />
    <circle cx="18" cy="28" r="1.2" fill="#FDE047" />
  </svg>
);

