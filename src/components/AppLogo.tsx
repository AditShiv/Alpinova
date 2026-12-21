import React from 'react';
import { APP_LOGO_SRC, BRAND_NAME } from '../lib/brand';

interface AppLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  wordmarkClassName?: string;
  className?: string;
  subtitle?: string;
  badge?: string;
}

export const AppLogo: React.FC<AppLogoProps> = ({
  size = 'md',
  showWordmark = true,
  wordmarkClassName,
  className = '',
  subtitle,
  badge,
}) => {
  const dimensionMap = {
    xs: 'w-6 h-6',
    sm: 'w-7 h-7',
    md: 'w-8 h-8 sm:w-9 sm:h-9',
    lg: 'w-11 h-11 sm:w-12 sm:h-12',
  };

  const textMap = {
    xs: 'text-sm',
    sm: 'text-base font-semibold',
    md: 'text-lg sm:text-xl font-bold',
    lg: 'text-2xl sm:text-3xl font-extrabold',
  };

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div
        className={`relative ${dimensionMap[size]} shrink-0 rounded-full overflow-hidden shadow-xs ring-2 ring-emerald-500/25 bg-white flex items-center justify-center`}
      >
        <img
          src={APP_LOGO_SRC}
          alt={BRAND_NAME}
          className="w-full h-full object-cover"
          loading="eager"
          decoding="async"
        />
      </div>

      {showWordmark && (
        <div className="flex flex-col min-w-0 leading-tight">
          <div className="flex items-center gap-1.5">
            <span
              className={`font-display tracking-tight text-slate-900 truncate ${
                wordmarkClassName || textMap[size]
              }`}
            >
              {BRAND_NAME}
            </span>
            {badge && (
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 rounded-md">
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <span className="text-[10px] sm:text-[11px] text-slate-500 font-medium truncate">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
