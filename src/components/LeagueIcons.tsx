import React, { useId } from 'react';
import { LeagueId } from '../types/study';
import { normalizeLeagueId } from '../lib/leagues';

export interface LeagueEmblemIconProps {
  leagueId: LeagueId | string;
  size?: number;
  className?: string;
}

/**
 * Progressive custom SVG League Emblems for Leagues 1-11 + K2 Tournament Semi Finals & Finals.
 * Color richness, metallic/prismatic layering, and geometric complexity escalate strictly from 1 -> 11.
 */
export const LeagueEmblemIcon: React.FC<LeagueEmblemIconProps> = ({
  leagueId,
  size = 44,
  className = 'shrink-0',
}) => {
  const id = normalizeLeagueId(leagueId);
  const uid = useId().replace(/[:]/g, '_');

  switch (id) {
    // 1. Dunesea League — Minimal warm sand disc, single rolling dune & sun
    case 'dunesea':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`ds_bg_${uid}`} x1="24" y1="4" x2="24" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
            <linearGradient id={`ds_dune_${uid}`} x1="24" y1="24" x2="24" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="19" fill={`url(#ds_bg_${uid})`} stroke="#D97706" strokeWidth="2.5" />
          <circle cx="30" cy="16" r="4.5" fill="#FFFBEB" opacity="0.92" />
          <path d="M 6.5 29 C 14 23 24 27 32 23.5 C 36.5 21.5 40 23.5 41.5 26 C 41 35 33 42.5 24 42.5 C 14 42.5 7 36 6.5 29 Z" fill={`url(#ds_dune_${uid})`} />
        </svg>
      );

    // 2. Archgate League — Bronze/terracotta shield with stepped arch gate & keystone
    case 'archgate':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`ag_bg_${uid}`} x1="24" y1="4" x2="24" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDBA74" />
              <stop offset="60%" stopColor="#EA580C" />
              <stop offset="100%" stopColor="#9A3412" />
            </linearGradient>
          </defs>
          <path d="M 8 11 C 8 7.5 11 5.5 24 5.5 C 37 5.5 40 7.5 40 11 L 40 24 C 40 34.5 24 43 24 43 C 24 43 8 34.5 8 24 Z" fill={`url(#ag_bg_${uid})`} stroke="#7C2D12" strokeWidth="2.2" />
          <path d="M 12 13 L 36 13 L 36 24 C 36 31.5 24 38.2 24 38.2 C 24 38.2 12 31.5 12 24 Z" fill="#FFF7ED" opacity="0.22" />
          {/* Stone Archway */}
          <path d="M 15 33 L 15 21 A 9 9 0 0 1 33 21 L 33 33 L 28.5 33 L 28.5 22 A 4.5 4.5 0 0 0 19.5 22 L 19.5 33 Z" fill="#FFF7ED" stroke="#9A3412" strokeWidth="1.4" />
          <path d="M 21.5 11.5 L 26.5 11.5 L 25.5 16.5 L 22.5 16.5 Z" fill="#FDE68A" />
        </svg>
      );

    // 3. Bonewhite League — Faceted ivory-pearl heater shield with twin chevron ridges & horn notches
    case 'bonewhite':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`bw_bg_${uid}`} x1="10" y1="5" x2="38" y2="43" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
          </defs>
          <path d="M 8 8 L 16 11 L 24 5 L 32 11 L 40 8 L 39 26 L 24 43 L 9 26 Z" fill={`url(#bw_bg_${uid})`} stroke="#475569" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M 24 5 L 24 43" stroke="#94A3B8" strokeWidth="1.2" opacity="0.65" />
          <path d="M 13 18 L 24 27 L 35 18 L 35 22.5 L 24 31.5 L 13 22.5 Z" fill="#475569" />
          <path d="M 16 12.5 L 24 18.5 L 32 12.5" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24" cy="13" r="2.2" fill="#F8FAFC" stroke="#475569" strokeWidth="1.2" />
        </svg>
      );

    // 4. Frosthorn League — Glacial pointed crest with sweeping frost horns & faceted ice shard
    case 'frosthorn':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`fh_bg_${uid}`} x1="24" y1="4" x2="24" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="50%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0369A1" />
            </linearGradient>
          </defs>
          {/* Twin curved frost horns */}
          <path d="M 11 19 C 4 15 4 7 9 4 C 8 10 11 13 16 14" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M 37 19 C 44 15 44 7 39 4 C 40 10 37 13 32 14" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M 11 12 L 24 8 L 37 12 L 35 29 L 24 43 L 13 29 Z" fill={`url(#fh_bg_${uid})`} stroke="#075985" strokeWidth="2" strokeLinejoin="round" />
          {/* Ice crystal core */}
          <polygon points="24,13 31,24 24,36 17,24" fill="#F0F9FF" stroke="#0284C7" strokeWidth="1.4" />
          <polygon points="24,13 31,24 24,24" fill="#7DD3FC" opacity="0.7" />
          <polygon points="24,24 17,24 24,36" fill="#0EA5E9" opacity="0.55" />
        </svg>
      );

    // 5. Coilhorn League — Hexagonal emerald-jade crest with spiraling golden-jade horns & rivets
    case 'coilhorn':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`ch_bg_${uid}`} x1="24" y1="4" x2="24" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="55%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#065F46" />
            </linearGradient>
          </defs>
          <polygon points="24,4 40,13 40,32 24,44 8,32 8,13" fill={`url(#ch_bg_${uid})`} stroke="#064E3B" strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="24,8 36,15.5 36,30 24,39.5 12,30 12,15.5" fill="#ECFDF5" opacity="0.18" />
          {/* Spiraled coil horns */}
          <path d="M 18 17 C 11 16 10 25 15 27 C 18 28 19 25 17 23" stroke="#FDE68A" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <path d="M 30 17 C 37 16 38 25 33 27 C 30 28 29 25 31 23" stroke="#FDE68A" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <polygon points="24,14 30,24 24,34 18,24" fill="#FBBF24" stroke="#065F46" strokeWidth="1.5" />
          <circle cx="24" cy="24" r="2.6" fill="#FFFBEB" />
          <circle cx="24" cy="8.5" r="1.4" fill="#FDE68A" />
          <circle cx="12" cy="15.5" r="1.2" fill="#A7F3D0" />
          <circle cx="36" cy="15.5" r="1.2" fill="#A7F3D0" />
        </svg>
      );

    // 6. Shatterpeak League — Cobalt twin-wing fractured crystal crest with lightning fissure
    case 'shatterpeak':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`sp_bg_${uid}`} x1="24" y1="4" x2="24" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#93C5FD" />
              <stop offset="48%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </linearGradient>
          </defs>
          {/* Outer wing spurs */}
          <polygon points="4,18 12,14 14,28 6,26" fill="#38BDF8" stroke="#1E40AF" strokeWidth="1.5" />
          <polygon points="44,18 36,14 34,28 42,26" fill="#38BDF8" stroke="#1E40AF" strokeWidth="1.5" />
          <polygon points="24,4 38,13 36,31 24,44 12,31 10,13" fill={`url(#sp_bg_${uid})`} stroke="#172554" strokeWidth="2.2" strokeLinejoin="round" />
          {/* Fractured mountain peaks */}
          <polygon points="13,31 21,15 24,22 28,13 35,31" fill="#DBEAFE" opacity="0.92" />
          {/* Electric fissure */}
          <polyline points="25,7 21,18 27,22 22,36" stroke="#FDE047" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    // 7. Thornspire League — Amethyst gothic lancet spire with briar thorn wings & triple gem
    case 'thornspire':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`ts_bg_${uid}`} x1="24" y1="3" x2="24" y2="45" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E9D5FF" />
              <stop offset="45%" stopColor="#9333EA" />
              <stop offset="100%" stopColor="#4C1D95" />
            </linearGradient>
          </defs>
          {/* Thorny briar wings */}
          <path d="M 12 22 L 3 15 L 8 24 L 4 30 L 13 31" fill="#A855F7" stroke="#3B0764" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M 36 22 L 45 15 L 40 24 L 44 30 L 35 31" fill="#A855F7" stroke="#3B0764" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M 24 3 L 36 14 L 34 32 L 24 45 L 14 32 L 12 14 Z" fill={`url(#ts_bg_${uid})`} stroke="#3B0764" strokeWidth="2" strokeLinejoin="round" />
          {/* Central gothic spire */}
          <path d="M 24 7 L 28.5 22 L 24 39 L 19.5 22 Z" fill="#F5D0FE" stroke="#581C87" strokeWidth="1.3" />
          <polygon points="24,18 29,24 24,30 19,24" fill="#C026D3" stroke="#FAF5FF" strokeWidth="1.2" />
          <circle cx="17.5" cy="18" r="1.7" fill="#F3E8FF" />
          <circle cx="30.5" cy="18" r="1.7" fill="#F3E8FF" />
        </svg>
      );

    // 8. Tuskrows League — Crimson war crest with overlapping ivory tusk rows & ruby core
    case 'tuskrows':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`tr_bg_${uid}`} x1="24" y1="3" x2="24" y2="45" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDA4AF" />
              <stop offset="45%" stopColor="#E11D48" />
              <stop offset="100%" stopColor="#881337" />
            </linearGradient>
          </defs>
          {/* Outer war tusks */}
          <path d="M 10 30 C 3 24 3 13 8 8 C 8 15 10 19 14 21" fill="#FEF3C7" stroke="#881337" strokeWidth="1.6" />
          <path d="M 38 30 C 45 24 45 13 40 8 C 40 15 38 19 34 21" fill="#FEF3C7" stroke="#881337" strokeWidth="1.6" />
          <path d="M 24 4 L 38 12 L 35 32 L 24 44 L 13 32 L 10 12 Z" fill={`url(#tr_bg_${uid})`} stroke="#4C0519" strokeWidth="2.2" strokeLinejoin="round" />
          {/* Inner tusk rows */}
          <path d="M 14 27 C 13 21 16 17 20 15 C 18 19 18 24 20 28 Z" fill="#FFFBEB" stroke="#9F1239" strokeWidth="1" />
          <path d="M 34 27 C 35 21 32 17 28 15 C 30 19 30 24 28 28 Z" fill="#FFFBEB" stroke="#9F1239" strokeWidth="1" />
          <path d="M 18 34 L 24 28 L 30 34 L 24 40 Z" fill="#FDE68A" stroke="#881337" strokeWidth="1.2" />
          <polygon points="24,14 29,22 24,29 19,22" fill="#FB7185" stroke="#FFFBEB" strokeWidth="1.3" />
          <circle cx="24" cy="21.5" r="2.2" fill="#FFF1F2" />
        </svg>
      );

    // 9. Rimefire League — Dual-elemental blazing orange flame vs crystalline cyan ice diamond crest
    case 'rimefire':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`rf_bg_${uid}`} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FB923C" />
              <stop offset="48%" stopColor="#DC2626" />
              <stop offset="52%" stopColor="#0284C7" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>
            <linearGradient id={`rf_core_${uid}`} x1="16" y1="16" x2="32" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#A5F3FC" />
            </linearGradient>
          </defs>
          {/* Left fire plume + Right ice spikes */}
          <path d="M 14 34 C 5 29 4 17 11 9 C 11 15 14 17 17 14" fill="#F97316" stroke="#9A3412" strokeWidth="1.5" strokeLinejoin="round" />
          <polygon points="34,34 44,24 39,19 43,10 33,15" fill="#38BDF8" stroke="#075985" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Diamond crest */}
          <polygon points="24,3 39,18 35,35 24,45 13,35 9,18" fill={`url(#rf_bg_${uid})`} stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="24,8 34,20 24,39 14,20" fill="#0F172A" opacity="0.28" />
          {/* Swirling dual energy */}
          <path d="M 24 10 C 17 15 16 24 22 30" stroke="#FDE047" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M 24 38 C 31 33 32 24 26 18" stroke="#67E8F9" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="24" cy="24" r="5.2" fill={`url(#rf_core_${uid})`} stroke="#0F172A" strokeWidth="1.4" />
        </svg>
      );

    // 10. Everest League — Grand obsidian & imperial gold winged 3-peak massif with summit star
    case 'everest':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`ev_gold_${uid}`} x1="24" y1="3" x2="24" y2="45" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
            <linearGradient id={`ev_sky_${uid}`} x1="24" y1="8" x2="24" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </linearGradient>
          </defs>
          {/* Imperial golden wings */}
          <path d="M 11 26 L 2 17 L 7 26 L 4 31 L 12 33" fill={`url(#ev_gold_${uid})`} stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M 37 26 L 46 17 L 41 26 L 44 31 L 36 33" fill={`url(#ev_gold_${uid})`} stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
          {/* Outer gold crest & dark obsidian interior */}
          <polygon points="24,4 39,13 37,33 24,45 11,33 9,13" fill={`url(#ev_gold_${uid})`} stroke="#78350F" strokeWidth="1.8" strokeLinejoin="round" />
          <polygon points="24,8 35,15 33.5,31 24,40.5 14.5,31 13,15" fill={`url(#ev_sky_${uid})`} />
          {/* 3-peak massif */}
          <polygon points="13,32 19,21 23,27 24,14 29,26 32,20 35,32" fill="#38BDF8" opacity="0.35" />
          <polygon points="15,32 24,15 33,32" fill="#E2E8F0" />
          <polygon points="24,15 28.5,24 24,22 21,24.5" fill="#FFFFFF" />
          <polygon points="24,15 33,32 24,32" fill="#94A3B8" opacity="0.45" />
          {/* Summit star */}
          <path d="M 24 7.5 L 25.3 10.7 L 28.5 12 L 25.3 13.3 L 24 16.5 L 22.7 13.3 L 19.5 12 L 22.7 10.7 Z" fill="#FEF08A" />
        </svg>
      );

    // 11. K2 League — Apex hardest prismatic sovereign crest: serrated wings, rune ring, triple crown & diamond core
    case 'k2':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`k2_rim_${uid}`} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F43F5E" />
              <stop offset="35%" stopColor="#F59E0B" />
              <stop offset="70%" stopColor="#A855F7" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>
            <linearGradient id={`k2_core_${uid}`} x1="24" y1="6" x2="24" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1E1B4B" />
              <stop offset="55%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#4C0519" />
            </linearGradient>
            <linearGradient id={`k2_peak_${uid}`} x1="24" y1="12" x2="24" y2="36" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="45%" stopColor="#FDE047" />
              <stop offset="100%" stopColor="#F43F5E" />
            </linearGradient>
          </defs>
          {/* Serrated sovereign outer wings */}
          <path d="M 11 21 L 2 11 L 7 21 L 2 25 L 8 29 L 4 35 L 13 34" fill={`url(#k2_rim_${uid})`} stroke="#0F172A" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M 37 21 L 46 11 L 41 21 L 46 25 L 40 29 L 44 35 L 35 34" fill={`url(#k2_rim_${uid})`} stroke="#0F172A" strokeWidth="1.2" strokeLinejoin="round" />
          {/* Crown spires */}
          <polygon points="16,10 19,3 22,8 24,2 26,8 29,3 32,10" fill="#FDE047" stroke="#881337" strokeWidth="1.1" strokeLinejoin="round" />
          {/* Main prismatic frame */}
          <polygon points="24,6 39,14 37,33 24,45 11,33 9,14" fill={`url(#k2_rim_${uid})`} stroke="#0F172A" strokeWidth="1.6" strokeLinejoin="round" />
          <polygon points="24,9.5 35.5,16 34,31.5 24,41 14,31.5 12.5,16" fill={`url(#k2_core_${uid})`} />
          {/* Concentric rune ring */}
          <circle cx="24" cy="25" r="9.5" stroke="#F59E0B" strokeWidth="1" strokeDasharray="2.5 2" opacity="0.85" />
          {/* Razor K2 pyramid pinnacle */}
          <polygon points="24,12 33,33 24,37 15,33" fill={`url(#k2_peak_${uid})`} stroke="#FFFBEB" strokeWidth="1" strokeLinejoin="round" />
          <polygon points="24,12 33,33 24,37" fill="#0F172A" opacity="0.28" />
          {/* Luminous star-diamond heart */}
          <polygon points="24,20 27.5,25 24,30 20.5,25" fill="#FFFFFF" stroke="#A855F7" strokeWidth="1" />
        </svg>
      );

    // K2 Tournament Semi Finals — Crossed alpine ice axes behind sapphire-gold octagonal crest
    case 'k2_semifinals':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`sf_bg_${uid}`} x1="24" y1="6" x2="24" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="50%" stopColor="#312E81" />
              <stop offset="100%" stopColor="#1E1B4B" />
            </linearGradient>
          </defs>
          {/* Crossed alpine ice axes */}
          <line x1="8" y1="40" x2="38" y2="10" stroke="#FBBF24" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="40" y1="40" x2="10" y2="10" stroke="#FBBF24" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M 33 7 L 42 10 L 39 16 Z" fill="#E2E8F0" stroke="#1E293B" strokeWidth="1" />
          <path d="M 15 7 L 6 10 L 9 16 Z" fill="#E2E8F0" stroke="#1E293B" strokeWidth="1" />
          {/* Octagon crest */}
          <polygon points="18,9 30,9 39,18 39,30 30,39 18,39 9,30 9,18" fill={`url(#sf_bg_${uid})`} stroke="#FDE047" strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="24,14 32,24 24,34 16,24" fill="#E0E7FF" stroke="#F59E0B" strokeWidth="1.4" />
          <text x="24" y="27" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#1E1B4B" fontFamily="sans-serif">SF</text>
        </svg>
      );

    // K2 Tournament Finals — Radiant championship chalice-summit crest
    case 'k2_finals':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size} fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`fn_g_${uid}`} x1="24" y1="3" x2="24" y2="45" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF9C3" />
              <stop offset="45%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          {/* Radiant championship wings */}
          <path d="M 12 22 L 2 12 L 6 23 L 3 29 L 13 31" fill={`url(#fn_g_${uid})`} stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M 36 22 L 46 12 L 42 23 L 45 29 L 35 31" fill={`url(#fn_g_${uid})`} stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
          <circle cx="24" cy="24" r="16.5" fill="#1E1B4B" stroke={`url(#fn_g_${uid})`} strokeWidth="3" />
          {/* Crown + chalice */}
          <path d="M 16 14 L 19 10 L 24 13 L 29 10 L 32 14 Z" fill="#FDE047" />
          <path d="M 16 17 L 32 17 L 29.5 27 C 28.5 30.5 26 32 24 32 C 22 32 19.5 30.5 18.5 27 Z" fill={`url(#fn_g_${uid})`} />
          <rect x="22" y="31.5" width="4" height="4.5" fill="#F59E0B" />
          <rect x="18" y="35.5" width="12" height="3" rx="1.5" fill="#FDE047" />
          <polygon points="24,19.5 26.5,23.5 24,27.5 21.5,23.5" fill="#FFFBEB" />
        </svg>
      );
  }
};

export const FinalsWinnerBadge: React.FC<{
  winsCount?: number;
  compact?: boolean;
  className?: string;
}> = ({ winsCount = 1, compact = false, className = '' }) => {
  const uid = useId().replace(/[:]/g, '_');
  const count = Math.max(1, Math.round(winsCount));
  return (
    <span
      title={`K2 Tournament Finals Winner${count > 1 ? ` (${count}× Champion)` : ''}`}
      className={`inline-flex items-center gap-1 rounded-md border border-amber-400/90 bg-gradient-to-r from-amber-100 via-yellow-100 to-amber-100 text-amber-950 font-bold shadow-2xs shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${className}`}
    >
      <svg viewBox="0 0 20 20" width={compact ? 12 : 14} height={compact ? 12 : 14} fill="none" aria-hidden="true" className="shrink-0">
        <defs>
          <linearGradient id={`fwb_${uid}`} x1="10" y1="2" x2="10" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="55%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>
        <path d="M 10 2 L 12.4 6.2 L 17 7 L 13.7 10.3 L 14.5 15 L 10 12.8 L 5.5 15 L 6.3 10.3 L 3 7 L 7.6 6.2 Z" fill={`url(#fwb_${uid})`} stroke="#78350F" strokeWidth="1" strokeLinejoin="round" />
        <circle cx="10" cy="9.2" r="1.8" fill="#FFFBEB" />
      </svg>
      <span>Finals Winner{count > 1 ? ` ×${count}` : ''}</span>
    </span>
  );
};
