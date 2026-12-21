import React, { useId } from 'react';
import {
  AVATAR_BACKGROUNDS,
  AVATAR_HAIR_COLORS,
  AVATAR_OUTFIT_COLORS,
  AVATAR_SKINS,
  resolveAvatarConfig,
} from '../lib/avatars';
import { AvatarFrameStyle, isValidAvatarFrameStyle } from '../lib/userCosmetics';
import { AvatarConfig } from '../types/study';

interface UserAvatarProps {
  avatar?: Partial<AvatarConfig> | null;
  frame?: AvatarFrameStyle | string | null;
  seed?: string;
  name?: string;
  size?: number;
  className?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatar,
  frame,
  seed = 'summitpath',
  name = 'Scholar Avatar',
  size,
  className = 'w-10 h-10 rounded-full shrink-0',
}) => {
  const uid = useId().replace(/[:]/g, '_');
  const cfg = resolveAvatarConfig(avatar, seed);
  const activeFrame = isValidAvatarFrameStyle(frame) ? frame : null;

  const bg = AVATAR_BACKGROUNDS.find((b) => b.id === cfg.bg) || AVATAR_BACKGROUNDS[0];
  const skin = AVATAR_SKINS.find((s) => s.id === cfg.skin) || AVATAR_SKINS[2];
  const hairCol = AVATAR_HAIR_COLORS.find((h) => h.id === cfg.hairColor) || AVATAR_HAIR_COLORS[1];
  const outfitCol =
    AVATAR_OUTFIT_COLORS.find((o) => o.id === cfg.outfitColor) || AVATAR_OUTFIT_COLORS[0];

  const showTopHair =
    cfg.hat !== 'beanie' &&
    cfg.hat !== 'cap' &&
    cfg.hat !== 'santa_hat' &&
    cfg.hat !== 'elf_hat';

  const svgClassName = activeFrame
    ? `select-none overflow-hidden w-full h-full block rounded-[inherit]`
    : `select-none overflow-hidden ${className}`;

  const wrapperClassName = activeFrame
    ? `relative inline-flex items-center justify-center shrink-0 ${className.replace(/\boverflow-hidden\b/g, '')}`
    : '';

  const avatarSvg = (
    <svg
      viewBox="0 0 120 120"
      width={activeFrame ? undefined : size}
      height={activeFrame ? undefined : size}
      role="img"
      aria-label={name ? `${name} avatar` : 'User avatar'}
      className={svgClassName}
    >
      <defs>
        <linearGradient id={`av_bg_${uid}`} x1="15" y1="8" x2="105" y2="115" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={bg.from} />
          <stop offset="100%" stopColor={bg.to} />
        </linearGradient>
        <radialGradient id={`av_glow_${uid}`} cx="35%" cy="25%" r="65%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`av_hair_${uid}`} x1="60" y1="16" x2="60" y2="85" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={hairCol.highlight} />
          <stop offset="55%" stopColor={hairCol.base} />
          <stop offset="100%" stopColor={hairCol.shadow} />
        </linearGradient>
        <linearGradient id={`av_outfit_${uid}`} x1="60" y1="82" x2="60" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={outfitCol.highlight} />
          <stop offset="55%" stopColor={outfitCol.base} />
          <stop offset="100%" stopColor={outfitCol.shadow} />
        </linearGradient>
        <clipPath id={`av_clip_${uid}`}>
          <rect x="0" y="0" width="120" height="120" rx="28" />
        </clipPath>
      </defs>

      <g clipPath={`url(#av_clip_${uid})`}>
        {/* Backdrop Gradient + Soft Spotlight */}
        <rect x="0" y="0" width="120" height="120" fill={`url(#av_bg_${uid})`} />
        <rect x="0" y="0" width="120" height="120" fill={`url(#av_glow_${uid})`} />
        <circle cx="96" cy="24" r="22" fill={bg.accent} opacity="0.22" />
        <circle cx="20" cy="96" r="18" fill={bg.accent} opacity="0.14" />

        {/* Back Hair Layers */}
        {cfg.hair === 'long_wavy' && (
          <path
            d="M 27 52 C 23 68 21 92 26 112 L 94 112 C 99 92 97 68 93 52 C 90 30 78 21 60 21 C 42 21 30 30 27 52 Z"
            fill={hairCol.shadow}
          />
        )}
        {cfg.hair === 'bob_cut' && (
          <path
            d="M 28 48 C 25 65 26 83 34 89 L 86 89 C 94 83 95 65 92 48 C 88 28 76 21 60 21 C 44 21 32 28 28 48 Z"
            fill={hairCol.shadow}
          />
        )}
        {cfg.hair === 'curly_puff' && (
          <g fill={`url(#av_hair_${uid})`}>
            <circle cx="32" cy="40" r="14" />
            <circle cx="88" cy="40" r="14" />
            <circle cx="43" cy="26" r="15" />
            <circle cx="77" cy="26" r="15" />
            <circle cx="60" cy="22" r="16" />
            <circle cx="29" cy="56" r="10" />
            <circle cx="91" cy="56" r="10" />
          </g>
        )}
        {cfg.hair === 'ponytail' && (
          <g>
            <path
              d="M 80 30 C 96 32 103 52 96 74 C 92 84 85 88 81 80 C 85 68 85 52 78 42 Z"
              fill={hairCol.shadow}
            />
            <circle cx="81" cy="34" r="5" fill={outfitCol.highlight} />
          </g>
        )}
        {cfg.hair === 'twin_buns' && (
          <g fill={`url(#av_hair_${uid})`}>
            <circle cx="29" cy="28" r="12.5" />
            <circle cx="91" cy="28" r="12.5" />
            <circle cx="29" cy="28" r="12.5" fill="#FFFFFF" opacity="0.08" />
          </g>
        )}
        {cfg.hair === 'locs' && (
          <g fill={hairCol.shadow}>
            <rect x="25" y="42" width="9" height="58" rx="4.5" />
            <rect x="31" y="46" width="8" height="60" rx="4" />
            <rect x="86" y="42" width="9" height="58" rx="4.5" />
            <rect x="81" y="46" width="8" height="60" rx="4" />
          </g>
        )}

        {/* Headphones Back Arch */}
        {cfg.hat === 'headphones' && (
          <path
            d="M 27 58 C 27 28 42 18 60 18 C 78 18 93 28 93 58"
            fill="none"
            stroke="#1E293B"
            strokeWidth="7"
            strokeLinecap="round"
          />
        )}

        {/* Shoulders & Outfit */}
        <g>
          <path
            d="M 18 122 C 18 97 35 86 60 86 C 85 86 102 97 102 122 Z"
            fill={
              cfg.outfit === 'new_year_2027_suit'
                ? '#0B132B'
                : cfg.outfit === 'santa_claus_suit'
                ? '#B91C1C'
                : cfg.outfit === 'reindeer_knit_suit'
                ? '#065F46'
                : `url(#av_outfit_${uid})`
            }
          />
          {cfg.outfit === 'hoodie' && (
            <g>
              <path
                d="M 41 88 C 46 98 53 102 60 102 C 67 102 74 98 79 88"
                fill="none"
                stroke={outfitCol.shadow}
                strokeWidth="4"
                strokeLinecap="round"
              />
              <line x1="51" y1="99" x2="49" y2="115" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" opacity="0.9" />
              <line x1="69" y1="99" x2="71" y2="115" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" opacity="0.9" />
            </g>
          )}
          {cfg.outfit === 'sweater' && (
            <path
              d="M 44 87 C 50 97 70 97 76 87"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="4.5"
              strokeLinecap="round"
              opacity="0.88"
            />
          )}
          {cfg.outfit === 'varsity' && (
            <g>
              <path d="M 55 88 L 65 88 L 65 122 L 55 122 Z" fill="#FFFFFF" opacity="0.9" />
              <path d="M 26 104 L 38 93 L 38 122 L 22 122 Z" fill="#FFFFFF" opacity="0.22" />
              <path d="M 94 104 L 82 93 L 82 122 L 98 122 Z" fill="#FFFFFF" opacity="0.22" />
              <circle cx="60" cy="105" r="2" fill={outfitCol.shadow} />
              <circle cx="60" cy="114" r="2" fill={outfitCol.shadow} />
            </g>
          )}
          {cfg.outfit === 'blazer' && (
            <g>
              <path d="M 48 86 L 60 108 L 72 86 Z" fill="#FFFFFF" />
              <path d="M 57 90 L 63 90 L 64 114 L 60 119 L 56 114 Z" fill="#F59E0B" />
              <path d="M 43 87 L 55 110 L 45 104 Z" fill={outfitCol.shadow} />
              <path d="M 77 87 L 65 110 L 75 104 Z" fill={outfitCol.shadow} />
            </g>
          )}
          {cfg.outfit === 'tee' && (
            <path
              d="M 46 87 C 51 95 69 95 74 87 L 68 85 C 63 91 57 91 52 85 Z"
              fill="#FFFFFF"
              opacity="0.82"
            />
          )}
          {cfg.outfit === 'new_year_2027_suit' && (
            <g>
              {/* Gold shoulder trim & lapels */}
              <path
                d="M 18 122 C 18 97 35 86 60 86 C 85 86 102 97 102 122"
                fill="none"
                stroke="#FBBF24"
                strokeWidth="2.2"
                opacity="0.8"
              />
              {/* Crisp white collar V-shirt */}
              <path d="M 48 86 L 60 104 L 72 86 Z" fill="#F8FAFC" />
              {/* Gold celebratory lapels */}
              <path d="M 43 87 L 57 107 L 48 106 L 40 94 Z" fill="#F59E0B" />
              <path d="M 77 87 L 63 107 L 72 106 L 80 94 Z" fill="#F59E0B" />
              {/* Gold bow tie */}
              <path d="M 52 90 L 60 93.5 L 52 97 Z" fill="#FDE047" />
              <path d="M 68 90 L 60 93.5 L 68 97 Z" fill="#FDE047" />
              <circle cx="60" cy="93.5" r="2.2" fill="#D97706" />
              {/* Gold festive stars on shoulders */}
              <circle cx="32" cy="105" r="1.7" fill="#FDE68A" />
              <circle cx="88" cy="105" r="1.7" fill="#FDE68A" />
              <circle cx="27" cy="113" r="1.2" fill="#34D399" />
              <circle cx="93" cy="113" r="1.2" fill="#34D399" />
              {/* Printed 2027 crest pill */}
              <rect x="43" y="106.5" width="34" height="11.5" rx="5.5" fill="#1E293B" stroke="#FBBF24" strokeWidth="1.2" />
              <text
                x="60"
                y="115"
                textAnchor="middle"
                fill="#FDE047"
                fontSize="8.8"
                fontWeight="900"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                letterSpacing="0.8"
              >
                2027
              </text>
            </g>
          )}
          {cfg.outfit === 'santa_claus_suit' && (
            <g>
              {/* Soft snowy faux-fur center placket & collar */}
              <rect x="55" y="88" width="10" height="34" rx="4" fill="#F8FAFC" />
              <path
                d="M 38 88 C 44 96, 52 99, 60 99 C 68 99, 76 96, 82 88 C 77 84, 70 84, 60 85 C 50 84, 43 84, 38 88 Z"
                fill="#FFFFFF"
                stroke="#E2E8F0"
                strokeWidth="1.2"
              />
              {/* Black belt with brass-gold buckle */}
              <rect x="20" y="109" width="80" height="6.5" rx="2" fill="#0F172A" />
              <rect x="53.5" y="107.5" width="13" height="9.5" rx="2.2" fill="#FBBF24" stroke="#92400E" strokeWidth="1" />
              <rect x="57" y="110" width="6" height="4.5" rx="1" fill="#0F172A" />
              {/* Festive holly lapel accent */}
              <path d="M 37 101 Q 41 96 45 101 Q 41 104 37 101 Z" fill="#15803D" />
              <path d="M 41 103 Q 46 101 47 106 Q 42 107 41 103 Z" fill="#166534" />
              <circle cx="42" cy="102" r="1.8" fill="#EF4444" />
              <circle cx="44.5" cy="100.5" r="1.5" fill="#DC2626" />
            </g>
          )}
          {cfg.outfit === 'reindeer_knit_suit' && (
            <g>
              {/* Nordic patterned horizontal band */}
              <path d="M 21 104 L 99 104 L 101 113 L 19 113 Z" fill="#047857" />
              <path
                d="M 24 108.5 L 29 105 L 34 108.5 L 39 105 L 44 108.5 L 49 105 L 54 108.5 L 60 105 L 66 108.5 L 71 105 L 76 108.5 L 81 105 L 86 108.5 L 91 105 L 96 108.5"
                fill="none"
                stroke="#FDE68A"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Snowflake motifs */}
              <circle cx="33" cy="117" r="1.5" fill="#F8FAFC" opacity="0.85" />
              <circle cx="87" cy="117" r="1.5" fill="#F8FAFC" opacity="0.85" />
              {/* Cozy crimson scarf wrap */}
              <path
                d="M 42 87 C 49 95, 71 95, 78 87 C 81 91, 78 97, 73 99 C 65 102, 55 102, 47 99 C 42 97, 39 91, 42 87 Z"
                fill="#DC2626"
                stroke="#991B1B"
                strokeWidth="1.2"
              />
              <path d="M 65 96 L 75 95 L 78 117 L 66 117 Z" fill="#B91C1C" />
              <line x1="66" y1="111" x2="77.5" y2="111" stroke="#FBBF24" strokeWidth="2.2" />
              {/* Reindeer nose emblem */}
              <circle cx="60" cy="109" r="3" fill="#B45309" stroke="#FDE047" strokeWidth="1" />
              <circle cx="60" cy="109" r="1.2" fill="#EF4444" />
            </g>
          )}
        </g>

        {/* Neck & Chin Shadow */}
        <rect x="51" y="74" width="18" height="19" rx="8" fill={skin.base} />
        <path d="M 51 78 C 55 84 65 84 69 78 L 69 74 L 51 74 Z" fill={skin.shadow} opacity="0.7" />

        {/* Ears */}
        <circle cx="33" cy="60" r="6.5" fill={skin.base} />
        <circle cx="33.5" cy="60.5" r="3.2" fill={skin.shadow} opacity="0.55" />
        <circle cx="87" cy="60" r="6.5" fill={skin.base} />
        <circle cx="86.5" cy="60.5" r="3.2" fill={skin.shadow} opacity="0.55" />

        {/* Head */}
        <rect x="34" y="30" width="52" height="53" rx="25" fill={skin.base} />
        {/* Soft Face Contour Highlight */}
        <ellipse cx="60" cy="44" rx="18" ry="10" fill="#FFFFFF" opacity="0.12" />

        {/* Cheek Blush */}
        <ellipse cx="43.5" cy="64" rx="5.5" ry="3.2" fill={skin.blush} opacity="0.38" />
        <ellipse cx="76.5" cy="64" rx="5.5" ry="3.2" fill={skin.blush} opacity="0.38" />

        {/* Soft Nose */}
        <path
          d="M 58.2 59.5 Q 60 62.5 61.8 59.5"
          fill="none"
          stroke={skin.shadow}
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* Eyebrows */}
        <path
          d="M 42 48.5 Q 47 46 52 48"
          fill="none"
          stroke={hairCol.shadow}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d={cfg.eyes === 'cool' ? 'M 68 47 Q 73 44.5 78 47.5' : 'M 68 48 Q 73 46 78 48.5'}
          fill="none"
          stroke={hairCol.shadow}
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Eyes & Mouth Expressions */}
        {cfg.eyes === 'happy' && (
          <g>
            <circle cx="47" cy="55" r="4" fill="#1E293B" />
            <circle cx="48.3" cy="53.6" r="1.4" fill="#FFFFFF" />
            <circle cx="73" cy="55" r="4" fill="#1E293B" />
            <circle cx="74.3" cy="53.6" r="1.4" fill="#FFFFFF" />
            <path d="M 52 68 Q 60 74.5 68 68" fill="none" stroke="#8C3B32" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        )}
        {cfg.eyes === 'joy' && (
          <g>
            <path d="M 43 56 Q 47 51 51 56" fill="none" stroke="#1E293B" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M 69 56 Q 73 51 77 56" fill="none" stroke="#1E293B" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M 51 67 Q 60 77 69 67 Z" fill="#991B1B" />
            <path d="M 53 67.4 L 67 67.4 Q 60 70.5 53 67.4 Z" fill="#FFFFFF" />
          </g>
        )}
        {cfg.eyes === 'wink' && (
          <g>
            <circle cx="47" cy="55" r="4" fill="#1E293B" />
            <circle cx="48.3" cy="53.6" r="1.4" fill="#FFFFFF" />
            <path d="M 69 55.5 Q 73 52 77 55.5" fill="none" stroke="#1E293B" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M 52 68 Q 61 74 69 67" fill="none" stroke="#8C3B32" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        )}
        {cfg.eyes === 'calm' && (
          <g>
            <ellipse cx="47" cy="55" rx="3.8" ry="3.4" fill="#1E293B" />
            <circle cx="48.2" cy="53.8" r="1.3" fill="#FFFFFF" />
            <ellipse cx="73" cy="55" rx="3.8" ry="3.4" fill="#1E293B" />
            <circle cx="74.2" cy="53.8" r="1.3" fill="#FFFFFF" />
            <path d="M 54 68.5 Q 60 71.5 66 68.5" fill="none" stroke="#8C3B32" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        )}
        {cfg.eyes === 'cool' && (
          <g>
            <circle cx="47" cy="55" r="3.8" fill="#1E293B" />
            <circle cx="48.2" cy="53.8" r="1.3" fill="#FFFFFF" />
            <circle cx="73" cy="55" r="3.8" fill="#1E293B" />
            <circle cx="74.2" cy="53.8" r="1.3" fill="#FFFFFF" />
            <path d="M 53 69 Q 61 72 68 66.5" fill="none" stroke="#8C3B32" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}
        {cfg.eyes === 'spark' && (
          <g>
            <circle cx="47" cy="55" r="4.4" fill="#1E293B" />
            <circle cx="48.5" cy="53.3" r="1.6" fill="#FFFFFF" />
            <circle cx="45.6" cy="56.5" r="0.8" fill="#FDE68A" />
            <circle cx="73" cy="55" r="4.4" fill="#1E293B" />
            <circle cx="74.5" cy="53.3" r="1.6" fill="#FFFFFF" />
            <circle cx="71.6" cy="56.5" r="0.8" fill="#FDE68A" />
            <path d="M 51.5 67.5 Q 60 75 68.5 67.5" fill="none" stroke="#8C3B32" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        )}

        {/* Front Hair Layer */}
        {showTopHair && (
          <g fill={`url(#av_hair_${uid})`}>
            {cfg.hair === 'short_tousled' && (
              <path d="M 32 48 C 30 31 44 20 61 20 C 79 20 90 31 88 49 C 85 41 78 36 69 38 C 61 40 53 34 45 39 C 38 43 34 45 32 48 Z" />
            )}
            {cfg.hair === 'side_part' && (
              <path d="M 32 49 C 30 30 43 19 60 19 C 78 19 90 30 88 49 C 85 39 74 34 60 35 C 48 36 39 42 32 49 Z" />
            )}
            {cfg.hair === 'curly_puff' && (
              <g>
                <circle cx="42" cy="34" r="9" />
                <circle cx="54" cy="31" r="9.5" />
                <circle cx="67" cy="31" r="9.5" />
                <circle cx="78" cy="35" r="9" />
              </g>
            )}
            {(cfg.hair === 'long_wavy' || cfg.hair === 'bob_cut') && (
              <path d="M 32 50 C 31 30 43 20 60 20 C 77 20 89 30 88 50 C 83 39 72 34 62 35 C 55 36 53 41 46 42 C 39 43 35 45 32 50 Z" />
            )}
            {(cfg.hair === 'ponytail' || cfg.hair === 'twin_buns') && (
              <path d="M 33 48 C 33 30 45 22 60 22 C 75 22 87 30 87 48 C 80 39 69 36 60 36 C 51 36 40 39 33 48 Z" />
            )}
            {cfg.hair === 'spiky' && (
              <path d="M 32 47 L 34 32 L 42 35 L 48 20 L 57 30 L 65 18 L 72 30 L 82 23 L 85 35 L 89 47 C 81 38 71 36 60 36 C 49 36 39 39 32 47 Z" />
            )}
            {cfg.hair === 'locs' && (
              <g>
                <path d="M 32 46 C 32 28 44 20 60 20 C 76 20 88 28 88 46 C 81 37 71 34 60 34 C 49 34 39 37 32 46 Z" />
                <rect x="33" y="34" width="6" height="14" rx="3" />
                <rect x="81" y="34" width="6" height="14" rx="3" />
              </g>
            )}
            {cfg.hair === 'buzz' && (
              <path d="M 34 45 C 35 28 45 22 60 22 C 75 22 85 28 86 45 C 80 37 71 34 60 34 C 49 34 40 37 34 45 Z" />
            )}
          </g>
        )}

        {/* Eyewear / Glasses */}
        {cfg.glasses === 'round' && (
          <g stroke="#1E293B" strokeWidth="2.3" fill="rgba(255,255,255,0.18)">
            <circle cx="47" cy="55" r="8.5" />
            <circle cx="73" cy="55" r="8.5" />
            <path d="M 55.5 55 Q 60 53 64.5 55" fill="none" />
            <line x1="34" y1="54" x2="38.5" y2="54.5" />
            <line x1="81.5" y1="54.5" x2="86" y2="54" />
          </g>
        )}
        {cfg.glasses === 'square' && (
          <g stroke="#334155" strokeWidth="2.4" fill="rgba(255,255,255,0.16)">
            <rect x="38" y="48.5" width="18" height="13" rx="4" />
            <rect x="64" y="48.5" width="18" height="13" rx="4" />
            <line x1="56" y1="54" x2="64" y2="54" />
            <line x1="34" y1="53" x2="38" y2="53.5" />
            <line x1="82" y1="53.5" x2="86" y2="53" />
          </g>
        )}
        {cfg.glasses === 'shades' && (
          <g>
            <rect x="37.5" y="48.5" width="19" height="13" rx="4.5" fill="#0F172A" stroke="#0F172A" strokeWidth="1.5" />
            <rect x="63.5" y="48.5" width="19" height="13" rx="4.5" fill="#0F172A" stroke="#0F172A" strokeWidth="1.5" />
            <line x1="56.5" y1="53.5" x2="63.5" y2="53.5" stroke="#0F172A" strokeWidth="2.5" />
            <line x1="41" y1="51.5" x2="46" y2="58.5" stroke="#FFFFFF" strokeWidth="1.6" opacity="0.35" strokeLinecap="round" />
            <line x1="67" y1="51.5" x2="72" y2="58.5" stroke="#FFFFFF" strokeWidth="1.6" opacity="0.35" strokeLinecap="round" />
          </g>
        )}
        {cfg.glasses === 'cateye' && (
          <g stroke="#9F1239" strokeWidth="2.3" fill="rgba(255,255,255,0.16)">
            <path d="M 37 50 L 55 51 C 55 58 51 61.5 46 61.5 C 41 61.5 37.5 58 37 50 Z" />
            <path d="M 83 50 L 65 51 C 65 58 69 61.5 74 61.5 C 79 61.5 82.5 58 83 50 Z" />
            <line x1="55" y1="53" x2="65" y2="53" />
          </g>
        )}

        {/* Headwear / Flair */}
        {cfg.hat === 'grad_cap' && (
          <g>
            <path d="M 41 25 L 79 25 L 77 34 C 71 37 49 37 43 34 Z" fill="#1E293B" />
            <polygon points="60,11 94,22 60,33 26,22" fill="#0F172A" stroke="#334155" strokeWidth="1.2" />
            <circle cx="60" cy="22" r="2.2" fill="#FBBF24" />
            <path d="M 60 22 L 84 26 L 84 41" fill="none" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" />
            <circle cx="84" cy="42" r="2.6" fill="#F59E0B" />
          </g>
        )}
        {cfg.hat === 'beanie' && (
          <g>
            <circle cx="60" cy="14" r="6" fill={outfitCol.highlight} />
            <path d="M 32 42 C 33 22 44 15 60 15 C 76 15 87 22 88 42 Z" fill={outfitCol.base} />
            <rect x="30" y="37" width="60" height="10" rx="5" fill={outfitCol.shadow} />
          </g>
        )}
        {cfg.hat === 'cap' && (
          <g>
            <path d="M 32 41 C 32 23 44 17 60 17 C 76 17 88 23 88 41 Z" fill={outfitCol.base} />
            <path d="M 32 39 C 45 35 76 35 95 43 C 91 47 72 45 32 43 Z" fill={outfitCol.shadow} />
            <circle cx="60" cy="28" r="4" fill="#FFFFFF" opacity="0.85" />
          </g>
        )}
        {cfg.hat === 'headphones' && (
          <g>
            <rect x="24" y="48" width="9.5" height="22" rx="4.7" fill="#334155" />
            <rect x="26" y="51" width="5.5" height="16" rx="2.7" fill={outfitCol.highlight} />
            <rect x="86.5" y="48" width="9.5" height="22" rx="4.7" fill="#334155" />
            <rect x="88.5" y="51" width="5.5" height="16" rx="2.7" fill={outfitCol.highlight} />
          </g>
        )}
        {cfg.hat === 'crown' && (
          <g>
            <path
              d="M 41 29 L 44 16 L 53 23 L 60 12 L 67 23 L 76 16 L 79 29 Z"
              fill="#FBBF24"
              stroke="#D97706"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <circle cx="60" cy="23" r="2.2" fill="#E11D48" />
            <circle cx="49" cy="24.5" r="1.6" fill="#0284C7" />
            <circle cx="71" cy="24.5" r="1.6" fill="#059669" />
          </g>
        )}
        {cfg.hat === 'santa_hat' && (
          <g>
            {/* Slouching crimson velvet Santa crown */}
            <path
              d="M 32 41 C 32 20, 48 12, 66 14 C 82 16, 94 26, 95 39 C 89 38, 84 36, 78 36 Z"
              fill="#DC2626"
              stroke="#991B1B"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Highlight fold */}
            <path
              d="M 41 31 C 45 20, 58 17, 71 19"
              fill="none"
              stroke="#FCA5A5"
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity="0.45"
            />
            {/* Fluffy snow-white faux fur cuff */}
            <rect x="28" y="34.5" width="64" height="10.5" rx="5.2" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
            {/* Pom-pom at slouch tip */}
            <circle cx="94" cy="40" r="6.2" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
          </g>
        )}
        {cfg.hat === 'reindeer_antlers' && (
          <g>
            {/* Woodland Reindeer Antlers */}
            <path
              d="M 42 33 C 38 24, 30 19, 27 11 M 36 23 L 28 21 M 33 18 L 39 14"
              fill="none"
              stroke="#92400E"
              strokeWidth="3.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 78 33 C 82 24, 90 19, 93 11 M 84 23 L 92 21 M 87 18 L 81 14"
              fill="none"
              stroke="#92400E"
              strokeWidth="3.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Festive crimson headband */}
            <path
              d="M 33 38 C 40 28, 80 28, 87 38"
              fill="none"
              stroke="#B91C1C"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            {/* Holly leaves & winter berries */}
            <path d="M 54 29 Q 59 24 63 29 Q 59 32 54 29 Z" fill="#15803D" />
            <path d="M 58 29 Q 63 24 67 29 Q 62 32 58 29 Z" fill="#166534" />
            <circle cx="60" cy="29.5" r="2.2" fill="#EF4444" />
            <circle cx="57.5" cy="31" r="1.5" fill="#FBBF24" />
          </g>
        )}
        {cfg.hat === 'elf_hat' && (
          <g>
            {/* Evergreen pointed elf hat */}
            <path
              d="M 31 41 C 34 22, 48 11, 64 11 C 74 11, 86 18, 92 24 C 84 26, 78 29, 76 35 L 31 41 Z"
              fill="#059669"
              stroke="#064E3B"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Candy crimson diagonal stripe */}
            <path d="M 46 25 L 70 15 L 73 20 L 42 32 Z" fill="#DC2626" opacity="0.9" />
            {/* Scalloped crimson & gold cuff brim */}
            <path
              d="M 29 37 L 39 34 L 46 41 L 53 34 L 60 41 L 67 34 L 74 41 L 81 34 L 91 37 L 89 44 L 31 44 Z"
              fill="#B91C1C"
              stroke="#7F1D1D"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            {/* Golden jingle bell on tip */}
            <circle cx="92.5" cy="24.5" r="4.6" fill="#FBBF24" stroke="#B45309" strokeWidth="1.1" />
            <circle cx="93.5" cy="25.8" r="1.2" fill="#78350F" />
          </g>
        )}
      </g>
    </svg>
  );

  if (!activeFrame) {
    return avatarSvg;
  }

  return (
    <span className={wrapperClassName}>
      {avatarSvg}
      <svg
        viewBox="-14 -14 148 148"
        aria-hidden="true"
        className="pointer-events-none select-none absolute -inset-[11%] w-[122%] h-[122%] overflow-visible"
      >
        <defs>
          <linearGradient id={`fr_brass_${uid}`} x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="42%" stopColor="#D97706" />
            <stop offset="78%" stopColor="#92400E" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
          <linearGradient id={`fr_peak_${uid}`} x1="60" y1="-10" x2="60" y2="126" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="48%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id={`fr_ice_${uid}`} x1="10" y1="0" x2="110" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A5F3FC" />
            <stop offset="50%" stopColor="#06B6D4" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
        </defs>

        {activeFrame === 'compass' && (
          <g>
            <circle
              cx="60"
              cy="60"
              r="61"
              fill="none"
              stroke={`url(#fr_brass_${uid})`}
              strokeWidth="6.5"
            />
            <circle
              cx="60"
              cy="60"
              r="56.5"
              fill="none"
              stroke="#FEF3C7"
              strokeWidth="1.2"
              strokeDasharray="3 4.5"
              opacity="0.9"
            />
            {/* Cardinal Compass Needles */}
            <polygon points="60,-11 54.5,-1 65.5,-1" fill="#DC2626" stroke="#78350F" strokeWidth="1" />
            <polygon points="60,131 55,121 65,121" fill="#B45309" stroke="#78350F" strokeWidth="1" />
            <polygon points="-11,60 -1,55 -1,65" fill="#B45309" stroke="#78350F" strokeWidth="1" />
            <polygon points="131,60 121,55 121,65" fill="#B45309" stroke="#78350F" strokeWidth="1" />
            <circle cx="60" cy="-1" r="2.2" fill="#FEF3C7" />
          </g>
        )}

        {activeFrame === 'snow_peak' && (
          <g>
            <circle
              cx="60"
              cy="60"
              r="60.5"
              fill="none"
              stroke={`url(#fr_peak_${uid})`}
              strokeWidth="6.2"
            />
            {/* Twin Alpine Snow Crest at Crown */}
            <path
              d="M 33 7 L 48 -6 L 60 3 L 73 -9 L 87 7 Z"
              fill="#1E293B"
              stroke="#38BDF8"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path d="M 41 0 L 48 -6 L 54 0 L 49 2 L 45 1 Z" fill="#FFFFFF" />
            <path d="M 65 -2 L 73 -9 L 80 0 L 75 2 L 70 0 Z" fill="#FFFFFF" />
            <circle cx="24" cy="18" r="2.2" fill="#E0F2FE" />
            <circle cx="96" cy="18" r="2.2" fill="#E0F2FE" />
          </g>
        )}

        {activeFrame === 'k2_crystal' && (
          <g className="alpinova-crystal-aura">
            <circle
              cx="60"
              cy="60"
              r="61"
              fill="none"
              stroke={`url(#fr_ice_${uid})`}
              strokeWidth="5.8"
            />
            <circle
              cx="60"
              cy="60"
              r="65"
              fill="none"
              stroke="#67E8F9"
              strokeWidth="1.6"
              opacity="0.65"
            />
            {/* Crystal Shards around perimeter */}
            <polygon points="60,-12 54.5,-2 60,3 65.5,-2" fill="#E0F2FE" stroke="#0891B2" strokeWidth="1" />
            <polygon points="10,-2 6,7 15,7" fill="#A5F3FC" stroke="#0284C7" strokeWidth="0.9" />
            <polygon points="110,-2 105,7 114,7" fill="#A5F3FC" stroke="#0284C7" strokeWidth="0.9" />
            <polygon points="60,131 55,121 65,121" fill="#67E8F9" stroke="#0284C7" strokeWidth="0.9" />
          </g>
        )}
      </svg>
    </span>
  );
};
