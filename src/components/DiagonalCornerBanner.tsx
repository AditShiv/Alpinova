import React from 'react';
import { BannerColorKey, BANNER_COLOR_STYLES, normalizeBannerColor, sanitizeBannerText } from '../lib/cornerBanners';

interface DiagonalCornerBannerProps {
  text?: string;
  color?: BannerColorKey;
}

export const DiagonalCornerBanner: React.FC<DiagonalCornerBannerProps> = ({ text, color }) => {
  const cleaned = sanitizeBannerText(text);
  if (!cleaned) return null;

  const style = BANNER_COLOR_STYLES[normalizeBannerColor(color)];

  return (
    <div
      aria-label={`Tag: ${cleaned}`}
      className="pointer-events-none absolute top-0 left-0 w-32 h-32 overflow-hidden z-10 select-none"
    >
      <div
        className={`absolute top-[15px] -left-[42px] w-[148px] -rotate-45 text-center py-0.5 text-[10px] font-extrabold uppercase tracking-wider shadow-xs border-y ${style.ribbonBg} ${style.ribbonText} ${style.ribbonBorder}`}
      >
        <span className="block truncate px-4 leading-tight">{cleaned}</span>
      </div>
    </div>
  );
};

export const CompactCornerBannerTag: React.FC<DiagonalCornerBannerProps> = ({ text, color }) => {
  const cleaned = sanitizeBannerText(text);
  if (!cleaned) return null;

  const style = BANNER_COLOR_STYLES[normalizeBannerColor(color)];

  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider rounded-sm shrink-0 ${style.badgeBg} ${style.badgeText}`}
    >
      {cleaned}
    </span>
  );
};
