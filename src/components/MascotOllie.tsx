import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Award,
  BookOpen,
  Flame,
  Loader2,
  Maximize2,
  MessageCircle,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { StreakFlameIcon } from './StreakFlameIcon';
import { useEquippedMascotGear } from '../lib/mascotCosmetics';
import {
  askOllieWithSession,
  getActiveOllieSessionForScope,
  getOllieChatScopeKey,
  OLLIE_CHAT_EVENT,
  OllieChatSession,
  startNewOllieChatSession,
} from '../lib/ollieChatStore';
import { useUiTheme } from '../lib/uiTheme';
import { MascotMood } from '../types/study';
import { OllieFullChatModal } from './OllieFullChatModal';

interface MascotOllieProps {
  mood: MascotMood;
  message: string;
  courseTitle?: string;
  courseContext?: string;
  compact?: boolean;
  suppressAutoSpeak?: boolean;
  equippedGearOverride?: string[];
  christmasActive?: boolean;
  onTipRequest?: () => void;
}

const MASCOT_IMAGE = '/assets/aistudio/1001018692-Picsart-AiImageEnhancer_e0b5f8b7.jpg';

const MOOD_ANIMATION: Record<MascotMood, { y: number[]; rotate: number[]; scale: number[] }> = {
  idle: { y: [0, -3, 0], rotate: [0, 0, 0], scale: [1, 1, 1] },
  cheering: { y: [0, -8, 0, -5, 0], rotate: [-3, 3, -2, 0], scale: [1, 1.05, 1] },
  celebrating: { y: [0, -10, 0, -6, 0], rotate: [-4, 4, -4, 0], scale: [1, 1.08, 1] },
  thinking: { y: [0, -2, 0], rotate: [0, -4, -4, 0], scale: [1, 1, 1] },
  encouraging: { y: [0, -4, 0], rotate: [2, -2, 0], scale: [1, 1.02, 1] },
  streak: { y: [0, -7, 0], rotate: [0, 3, -3, 0], scale: [1, 1.06, 1] },
};

const MOOD_LABEL: Record<MascotMood, string> = {
  idle: 'Ollie · Study Coach',
  cheering: 'Ollie · Celebrating Progress',
  celebrating: 'Ollie · Summit Reached',
  thinking: 'Ollie · Deep Analysis',
  encouraging: 'Ollie · Keep Climbing',
  streak: 'Ollie · Streak Active',
};

export interface AnimatedScholarOwlProps {
  mood: MascotMood;
  isSpeaking?: boolean;
  isLoading?: boolean;
  compact?: boolean;
  equippedGear?: string[];
  sizeClassName?: string;
}

/**
 * Unboxed, animated Alpinova Snowy Alpine Owl mascot character (Ollie).
 * - Palette aligned with Alpinova & Study PDF themes: snow-white & frost-slate plumage,
 *   glacial ice-blue heart facial disc (#E0F2FE), dark navy mortarboard cap with gold tassel,
 *   warm terracotta-amber scarf & notebook (#C86D2D) with gold trim (#F59E0B), and bronze glasses.
 * - Supports live Snowy Owl Cosmetics: K2 Summit Parka & Goggles, Board Topper's Golden Spectacles,
 *   and Himalayan Sherpa Scarf (individually or combined).
 */
export const AnimatedScholarOwl: React.FC<AnimatedScholarOwlProps> = ({
  mood,
  isSpeaking = false,
  isLoading = false,
  compact = false,
  equippedGear,
  sizeClassName,
}) => {
  const uniqueId = useId().replace(/[:]/g, '_');
  const [isBlinking, setIsBlinking] = useState(false);
  const globalEquippedGear = useEquippedMascotGear();
  const activeGear = equippedGear !== undefined ? equippedGear : globalEquippedGear;

  const hasParka = activeGear.includes('owl_k2_parka');
  const hasGoldenSpectacles = activeGear.includes('owl_golden_spectacles');
  const hasSherpaScarf = activeGear.includes('owl_sherpa_scarf');
  const hasSantaSuit = activeGear.includes('owl_santa_suit');
  const hasReindeerAntlers = activeGear.includes('owl_reindeer_antlers');
  const hasElfCoat = activeGear.includes('owl_elf_coat');

  // Precedence for full-body outerwear: Santa Suit > Elf Coat > K2 Parka
  const activeOuterwear = hasSantaSuit ? 'santa' : hasElfCoat ? 'elf' : hasParka ? 'parka' : null;

  // Natural periodic eye blink (plus occasional double-blink) when idle or speaking
  useEffect(() => {
    let active = true;
    let timerA: number | null = null;
    let timerB: number | null = null;

    const scheduleNextBlink = () => {
      const delay = 2600 + Math.random() * 2400;
      timerA = window.setTimeout(() => {
        if (!active) return;
        setIsBlinking(true);
        timerB = window.setTimeout(() => {
          if (!active) return;
          setIsBlinking(false);
          if (Math.random() < 0.25) {
            timerB = window.setTimeout(() => {
              if (!active) return;
              setIsBlinking(true);
              window.setTimeout(() => {
                if (active) setIsBlinking(false);
              }, 115);
            }, 120);
          }
          scheduleNextBlink();
        }, 145);
      }, delay);
    };

    scheduleNextBlink();
    return () => {
      active = false;
      if (timerA !== null) window.clearTimeout(timerA);
      if (timerB !== null) window.clearTimeout(timerB);
    };
  }, []);

  const isCelebrating = mood === 'celebrating' || mood === 'cheering';
  const sizeClass = sizeClassName || (compact ? 'w-20 h-20' : 'w-24 h-24 sm:w-28 sm:h-28');

  return (
    <div className={`relative ${sizeClass} flex items-center justify-center select-none`}>
      {/* Soft shadow on ground below Ollie */}
      <motion.div
        aria-hidden="true"
        className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-14 h-2.5 rounded-full bg-slate-900/15 blur-[2px]"
        animate={
          isSpeaking
            ? { scaleX: [1, 0.88, 1.04, 0.9, 1], opacity: [0.35, 0.22, 0.35] }
            : { scaleX: [1, 0.94, 1], opacity: [0.3, 0.24, 0.3] }
        }
        transition={{
          duration: isSpeaking ? 0.65 : 2.8,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />

      <motion.svg
        viewBox="0 0 120 120"
        className="w-full h-full overflow-visible drop-shadow-[0_6px_12px_rgba(15,23,42,0.14)]"
        aria-label="Ollie the Alpinova snowy alpine owl mascot"
        role="img"
        animate={
          isSpeaking
            ? {
                y: [0, -4, 0, -3, 0],
                rotate: [-2, 2, -1.5, 1.5, 0],
                scale: [1, 1.03, 1, 1.02, 1],
              }
            : isCelebrating
            ? {
                y: [0, -8, 0, -5, 0],
                rotate: [-3, 3, -2, 0],
                scale: [1, 1.05, 1],
              }
            : {
                y: [0, -3.5, 0],
                rotate: mood === 'thinking' ? [0, -3, -3, 0] : [0, 0.8, 0, -0.8, 0],
                scale: [1, 1.015, 1],
              }
        }
        transition={{
          duration: isSpeaking ? 0.72 : isCelebrating ? 1.4 : 3.1,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        <defs>
          <linearGradient id={`alpi_body_${uniqueId}`} x1="60" y1="16" x2="60" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="65%" stopColor="#F1F5F9" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <linearGradient id={`alpi_wing_${uniqueId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="55%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>
          <linearGradient id={`alpi_face_${uniqueId}`} x1="60" y1="24" x2="60" y2="68" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F0F9FF" />
            <stop offset="100%" stopColor="#E0F2FE" />
          </linearGradient>
          <linearGradient id={`alpi_scarf_${uniqueId}`} x1="28" y1="64" x2="92" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D97736" />
            <stop offset="55%" stopColor="#C86D2D" />
            <stop offset="100%" stopColor="#9A3412" />
          </linearGradient>
          <linearGradient id={`alpi_parka_${uniqueId}`} x1="60" y1="58" x2="60" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FB923C" />
            <stop offset="52%" stopColor="#EA580C" />
            <stop offset="100%" stopColor="#C2410C" />
          </linearGradient>
          <linearGradient id={`alpi_fur_${uniqueId}`} x1="60" y1="54" x2="60" y2="74" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="100%" stopColor="#FDE68A" />
          </linearGradient>
          <linearGradient id={`alpi_goldspec_${uniqueId}`} x1="36" y1="32" x2="84" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="48%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={`alpi_sherpa_${uniqueId}`} x1="28" y1="60" x2="88" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F43F5E" />
            <stop offset="52%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#9F1239" />
          </linearGradient>
          <linearGradient id={`alpi_goggle_${uniqueId}`} x1="34" y1="35" x2="86" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.42" />
            <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#0284C7" stopOpacity="0.34" />
          </linearGradient>
          <linearGradient id={`alpi_santa_${uniqueId}`} x1="60" y1="58" x2="60" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EF4444" />
            <stop offset="55%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#991B1B" />
          </linearGradient>
          <linearGradient id={`alpi_elf_${uniqueId}`} x1="60" y1="58" x2="60" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="55%" stopColor="#059669" />
            <stop offset="100%" stopColor="#065F46" />
          </linearGradient>
        </defs>

        {/* Tail plumage behind torso */}
        <g>
          <path
            d="M 48 98 L 41 111 L 52 108 L 60 113 L 68 108 L 79 111 L 72 98 Z"
            fill="#94A3B8"
            stroke="#334155"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </g>

        {/* Warm amber-gold alpine talons */}
        <g>
          <path d="M 41 105 C 41 101, 51 101, 52 105 L 49 109 L 46 107 L 43 109 Z" fill="#F59E0B" stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M 68 105 C 69 101, 79 101, 79 105 L 77 109 L 74 107 L 71 109 Z" fill="#F59E0B" stroke="#78350F" strokeWidth="1.3" strokeLinejoin="round" />
        </g>

        {/* Left Wing ("Hand") holding mini Alpinova Study Notebook — gestures while speaking */}
        <motion.g
          style={{ transformOrigin: '32px 66px' }}
          animate={
            isSpeaking
              ? {
                  rotate: [6, 36, 12, 42, 10, 6],
                  x: [0, -3, -1, -3.5, 0],
                  y: [0, -3, 0, -4, 0],
                }
              : isCelebrating
              ? {
                  rotate: [14, 52, 16, 48, 14],
                  y: [0, -4, 0],
                }
              : {
                  rotate: [0, 3.5, 0],
                }
          }
          transition={{
            duration: isSpeaking ? 0.85 : isCelebrating ? 1.1 : 3.1,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          {/* Mini Terracotta-Amber & Gold Study Packet Notebook */}
          <g transform="translate(10, 66) rotate(-14)">
            <rect x="0" y="0" width="16" height="20" rx="2.5" fill="#C86D2D" stroke="#78350F" strokeWidth="1.4" />
            <rect x="3.5" y="1.5" width="3.5" height="17" fill="#FFFBEB" />
            <rect x="11" y="0" width="2.5" height="20" fill="#F59E0B" opacity="0.9" />
          </g>
          <path
            d="M 33 61 C 17 65, 11 84, 19 95 C 24 100, 33 93, 36 80 Z"
            fill={`url(#alpi_wing_${uniqueId})`}
            stroke="#334155"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {activeOuterwear === 'santa' ? (
            <g>
              <path
                d="M 34 61 C 21 63.5, 14 76.5, 15.5 85.5 L 29.5 87.5 C 33 82, 35 74, 36 66 Z"
                fill={`url(#alpi_santa_${uniqueId})`}
                stroke="#7F1D1D"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M 15.2 84.5 Q 22.5 88 29.8 86.2"
                stroke="#FFFFFF"
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          ) : activeOuterwear === 'elf' ? (
            <g>
              <path
                d="M 34 61 C 21 63.5, 14 76.5, 15.5 85.5 L 29.5 87.5 C 33 82, 35 74, 36 66 Z"
                fill={`url(#alpi_elf_${uniqueId})`}
                stroke="#064E3B"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M 15.2 84.5 Q 22.5 88 29.8 86.2"
                stroke="#DC2626"
                strokeWidth="3.2"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          ) : activeOuterwear === 'parka' ? (
            <g>
              {/* Quilted K2 Summit Parka Sleeve on Left Wing */}
              <path
                d="M 34 61 C 21 63.5, 14 76.5, 15.5 85.5 L 29.5 87.5 C 33 82, 35 74, 36 66 Z"
                fill={`url(#alpi_parka_${uniqueId})`}
                stroke="#7C2D12"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M 19.5 74 Q 25 76.5 32.5 74"
                stroke="#9A3412"
                strokeWidth="1.2"
                fill="none"
              />
              <path
                d="M 15.2 84.5 Q 22.5 88 29.8 86.2"
                stroke={`url(#alpi_fur_${uniqueId})`}
                strokeWidth="3.2"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          ) : (
            /* Layered wing feather scallops */
            <path
              d="M 20 82 Q 24 85 28 81 M 19 88 Q 24 91 29 87"
              stroke="#64748B"
              strokeWidth="1.5"
              strokeLinecap="round"
              fill="none"
            />
          )}
        </motion.g>

        {/* Right Wing ("Hand") — animated explanatory gestures while speaking */}
        <motion.g
          style={{ transformOrigin: '88px 66px' }}
          animate={
            isSpeaking
              ? {
                  rotate: [-8, -44, -14, -36, -12, -8],
                  x: [0, 3, 1, 4, 0],
                  y: [0, -4, 0, -3, 0],
                }
              : isCelebrating
              ? {
                  rotate: [-15, -56, -18, -52, -15],
                  y: [0, -4, 0],
                }
              : {
                  rotate: [0, -3.5, 0],
                }
          }
          transition={{
            duration: isSpeaking ? 0.78 : isCelebrating ? 1.1 : 3.1,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          <path
            d="M 87 61 C 103 65, 109 84, 101 95 C 96 100, 87 93, 84 80 Z"
            fill={`url(#alpi_wing_${uniqueId})`}
            stroke="#334155"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {activeOuterwear === 'santa' ? (
            <g>
              <path
                d="M 86 61 C 99 63.5, 106 76.5, 104.5 85.5 L 90.5 87.5 C 87 82, 85 74, 84 66 Z"
                fill={`url(#alpi_santa_${uniqueId})`}
                stroke="#7F1D1D"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M 104.8 84.5 Q 97.5 88 90.2 86.2"
                stroke="#FFFFFF"
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          ) : activeOuterwear === 'elf' ? (
            <g>
              <path
                d="M 86 61 C 99 63.5, 106 76.5, 104.5 85.5 L 90.5 87.5 C 87 82, 85 74, 84 66 Z"
                fill={`url(#alpi_elf_${uniqueId})`}
                stroke="#064E3B"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M 104.8 84.5 Q 97.5 88 90.2 86.2"
                stroke="#DC2626"
                strokeWidth="3.2"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          ) : activeOuterwear === 'parka' ? (
            <g>
              {/* Quilted K2 Summit Parka Sleeve on Right Wing */}
              <path
                d="M 86 61 C 99 63.5, 106 76.5, 104.5 85.5 L 90.5 87.5 C 87 82, 85 74, 84 66 Z"
                fill={`url(#alpi_parka_${uniqueId})`}
                stroke="#7C2D12"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M 100.5 74 Q 95 76.5 87.5 74"
                stroke="#9A3412"
                strokeWidth="1.2"
                fill="none"
              />
              <path
                d="M 104.8 84.5 Q 97.5 88 90.2 86.2"
                stroke={`url(#alpi_fur_${uniqueId})`}
                strokeWidth="3.2"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          ) : (
            <path
              d="M 100 82 Q 96 85 92 81 M 101 88 Q 96 91 91 87"
              stroke="#64748B"
              strokeWidth="1.5"
              strokeLinecap="round"
              fill="none"
            />
          )}
        </motion.g>

        {/* Subtle snowy & slate-tipped ear tufts peeking out from under the graduation cap */}
        <g>
          <path d="M 34 32 L 23 19 L 40 24 Z" fill="#E2E8F0" stroke="#334155" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M 28 24 L 23 19 L 31 22 Z" fill="#94A3B8" />
          <path d="M 86 32 L 97 19 L 80 24 Z" fill="#E2E8F0" stroke="#334155" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M 92 24 L 97 19 L 89 22 Z" fill="#94A3B8" />
        </g>

        {/* Snowy rounded-teardrop owl head & body */}
        <path
          d="M 60 17 C 79 17, 90 29, 90 47 C 90 56, 92 67, 90 79 C 87 96, 75 105, 60 105 C 45 105, 33 96, 30 79 C 28 67, 30 56, 30 47 C 30 29, 41 17, 60 17 Z"
          fill={`url(#alpi_body_${uniqueId})`}
          stroke="#1E293B"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />

        {activeOuterwear === 'santa' ? (
          /* Plush Velvet Santa Coat Torso with Snow-White Fur Trim & Gold Belt */
          <g>
            <path
              d="M 29 56 C 26 64, 30 70, 39 71.5 L 81 71.5 C 90 70, 94 64, 91 56 C 85 63, 73 66, 60 66 C 47 66, 35 63, 29 56 Z"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M 30 64 C 28 74, 30 89, 34.5 98.5 C 41 104.5, 79 104.5, 85.5 98.5 C 90 89, 92 74, 90 64 C 79 70, 41 70, 30 64 Z"
              fill={`url(#alpi_santa_${uniqueId})`}
              stroke="#7F1D1D"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            {/* Fluffy white center placket */}
            <rect x="56.5" y="68" width="7" height="33" rx="3.2" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
            {/* White coat bottom fur trim */}
            <path
              d="M 34 97.5 C 43 103.5, 77 103.5, 86 97.5"
              stroke="#FFFFFF"
              strokeWidth="4.2"
              strokeLinecap="round"
              fill="none"
            />
            {/* Leather belt & golden buckle */}
            <path d="M 31 85 Q 60 89.5 89 85 L 88.5 90 Q 60 94.5 31.5 90 Z" fill="#0F172A" />
            <rect x="54.2" y="84.2" width="11.6" height="8" rx="2" fill="#FBBF24" stroke="#92400E" strokeWidth="1" />
            <rect x="57.2" y="86.2" width="5.6" height="4" rx="0.9" fill="#0F172A" />
          </g>
        ) : activeOuterwear === 'elf' ? (
          /* Snowy North Pole Workshop Evergreen Elf Tunic */
          <g>
            {/* Scalloped red collar points */}
            <path
              d="M 29 58 L 39 71 L 47 64 L 54 73 L 60 66 L 66 73 L 73 64 L 81 71 L 91 58 C 78 65, 42 65, 29 58 Z"
              fill="#DC2626"
              stroke="#991B1B"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M 30 64 C 28 74, 30 89, 34.5 98.5 C 41 104.5, 79 104.5, 85.5 98.5 C 90 89, 92 74, 90 64 C 79 70, 41 70, 30 64 Z"
              fill={`url(#alpi_elf_${uniqueId})`}
              stroke="#064E3B"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            {/* Golden jingle buttons */}
            <circle cx="60" cy="76.5" r="2.1" fill="#FDE047" stroke="#92400E" strokeWidth="0.8" />
            <circle cx="60" cy="85.5" r="2.1" fill="#FDE047" stroke="#92400E" strokeWidth="0.8" />
            <circle cx="60" cy="94.5" r="2.1" fill="#FDE047" stroke="#92400E" strokeWidth="0.8" />
            {/* Candy-cane red belt */}
            <path d="M 31 87.5 Q 60 91.5 89 87.5 L 88.5 91.2 Q 60 95 31.5 91.2 Z" fill="#B91C1C" />
            <rect x="55" y="86.8" width="10" height="6.2" rx="1.6" fill="#FBBF24" stroke="#92400E" strokeWidth="0.9" />
          </g>
        ) : activeOuterwear === 'parka' ? (
          /* Heavy-Duty K2 Summit Parka Jacket Shell */
          <g>
            {/* Plush cream shearling collar hood trim framing lower cheeks */}
            <path
              d="M 29 56 C 26 64, 30 70, 39 71.5 L 81 71.5 C 90 70, 94 64, 91 56 C 85 63, 73 66, 60 66 C 47 66, 35 63, 29 56 Z"
              fill={`url(#alpi_fur_${uniqueId})`}
              stroke="#B45309"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Insulated quilted parka torso */}
            <path
              d="M 30 64 C 28 74, 30 89, 34.5 98.5 C 41 104.5, 79 104.5, 85.5 98.5 C 90 89, 92 74, 90 64 C 79 70, 41 70, 30 64 Z"
              fill={`url(#alpi_parka_${uniqueId})`}
              stroke="#7C2D12"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            {/* Slate-navy alpine shoulder yoke */}
            <path
              d="M 30.2 64.2 C 41 70, 79 70, 89.8 64.2 C 90 69, 88.5 73.5, 85 75.5 C 73 79.5, 47 79.5, 35 75.5 C 31.5 73.5, 30 69, 30.2 64.2 Z"
              fill="#334155"
              stroke="#1E293B"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Horizontal puffer baffle stitch lines */}
            <path
              d="M 32.5 83.5 Q 60 88.5 87.5 83.5 M 33.8 92.5 Q 60 97 86.2 92.5"
              stroke="#9A3412"
              strokeWidth="1.3"
              strokeLinecap="round"
              fill="none"
            />
            {/* Warm hem rib */}
            <path
              d="M 35 98.5 C 43 103.8, 77 103.8, 85 98.5"
              stroke="#1E293B"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
            />
            {/* Center storm placket & zipper */}
            <rect
              x="57.4"
              y="68"
              width="5.2"
              height="35"
              rx="1.8"
              fill="#9A3412"
              stroke="#7C2D12"
              strokeWidth="1"
            />
            <line
              x1="60"
              y1="69"
              x2="60"
              y2="102"
              stroke="#FED7AA"
              strokeWidth="1.4"
              strokeDasharray="2 1.8"
            />
            <rect x="58.7" y="75.5" width="2.6" height="4" rx="0.9" fill="#FDE047" stroke="#78350F" strokeWidth="0.6" />
            {/* Pocket flaps */}
            <rect x="36.5" y="86.5" width="12.5" height="8.5" rx="2.2" fill="#C2410C" stroke="#7C2D12" strokeWidth="1.1" />
            <line x1="37" y1="89.5" x2="48.5" y2="89.5" stroke="#FED7AA" strokeWidth="1" opacity="0.8" />
            <rect x="71" y="86.5" width="12.5" height="8.5" rx="2.2" fill="#C2410C" stroke="#7C2D12" strokeWidth="1.1" />
            <line x1="71.5" y1="89.5" x2="83" y2="89.5" stroke="#FED7AA" strokeWidth="1" opacity="0.8" />
            {/* Embroidered K2 Summit Expedition Patch on chest */}
            <g transform="translate(74, 79)">
              <polygon points="0,-3.5 5.5,4.2 -5.5,4.2" fill="#0EA5E9" stroke="#F8FAFC" strokeWidth="0.9" strokeLinejoin="round" />
              <polygon points="0,-3.5 2,-0.5 -2,-0.5" fill="#FFFFFF" />
            </g>
          </g>
        ) : (
          /* Soft snowy chest feather flecks */
          <path
            d="M 46 84 Q 50 88 54 84 M 66 84 Q 70 88 74 84 M 56 92 Q 60 96 64 92 M 49 95 Q 52 98 55 95 M 65 95 Q 68 98 71 95"
            stroke="#94A3B8"
            strokeWidth="1.7"
            strokeLinecap="round"
            fill="none"
            opacity="0.8"
          />
        )}

        {/* Signature Barn/Snowy Owl Heart-Shaped Ice-Blue Facial Disc */}
        <path
          d="M 60 28 C 67 22, 83 24, 84 42 C 85 57, 72 64, 60 66 C 48 64, 35 57, 36 42 C 37 24, 53 22, 60 28 Z"
          fill={`url(#alpi_face_${uniqueId})`}
          stroke="#94A3B8"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Cozy Glacial-Blue Cheek Blush */}
        <ellipse cx="39" cy="52" rx="4" ry="2.3" fill="#7DD3FC" opacity="0.45" />
        <ellipse cx="81" cy="52" rx="4" ry="2.3" fill="#7DD3FC" opacity="0.45" />

        {/* Eyes + Natural Blink */}
        {isBlinking ? (
          <g>
            <path d="M 41 44 Q 47.5 48 54 44" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M 66 44 Q 72.5 48 79 44" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          </g>
        ) : (
          <motion.g
            animate={
              mood === 'thinking'
                ? { x: [0, 1.6, 1.6, 0], y: [0, -1, -1, 0] }
                : isSpeaking
                ? { y: [0, -0.7, 0] }
                : { x: [0, 0, 0] }
            }
            transition={{ duration: 2.2, repeat: Infinity }}
          >
            {/* Left eye */}
            <circle cx="47.5" cy="44" r="5.6" fill="#0F172A" />
            <circle cx="49.2" cy="41.8" r="2" fill="#FFFFFF" />
            <circle cx="45.8" cy="46.2" r="0.9" fill="#BAE6FD" opacity="0.85" />
            {/* Right eye */}
            <circle cx="72.5" cy="44" r="5.6" fill="#0F172A" />
            <circle cx="74.2" cy="41.8" r="2" fill="#FFFFFF" />
            <circle cx="70.8" cy="46.2" r="0.9" fill="#BAE6FD" opacity="0.85" />
          </motion.g>
        )}

        {/* Eyewear Layer: Board Topper's Golden Spectacles, K2 Snow Goggles, or Default Bronze Glasses */}
        {hasGoldenSpectacles ? (
          <g>
            {/* Sleek 24k Gold-Rimmed Board Topper's Scholar Spectacles */}
            <circle
              cx="47.5"
              cy="44"
              r="10.7"
              fill="rgba(224,242,254,0.22)"
              stroke={`url(#alpi_goldspec_${uniqueId})`}
              strokeWidth="2.5"
            />
            <circle
              cx="72.5"
              cy="44"
              r="10.7"
              fill="rgba(224,242,254,0.22)"
              stroke={`url(#alpi_goldspec_${uniqueId})`}
              strokeWidth="2.5"
            />
            {/* Nose bridge & delicate nose pads */}
            <path
              d="M 58.2 43.2 Q 60 40.8 61.8 43.2"
              stroke={`url(#alpi_goldspec_${uniqueId})`}
              strokeWidth="2.2"
              strokeLinecap="round"
              fill="none"
            />
            <line x1="57.2" y1="45" x2="57.8" y2="47" stroke="#F59E0B" strokeWidth="1.1" strokeLinecap="round" />
            <line x1="62.8" y1="45" x2="62.2" y2="47" stroke="#F59E0B" strokeWidth="1.1" strokeLinecap="round" />
            {/* Gold temple arms */}
            <line x1="32.5" y1="42.5" x2="36.8" y2="44" stroke={`url(#alpi_goldspec_${uniqueId})`} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="83.2" y1="44" x2="87.5" y2="42.5" stroke={`url(#alpi_goldspec_${uniqueId})`} strokeWidth="2.2" strokeLinecap="round" />
            {/* Crisp specular lens glints */}
            <path d="M 40.8 39.2 L 45.2 36.2" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.92" />
            <path d="M 65.8 39.2 L 70.2 36.2" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.92" />
            <circle cx="37.5" cy="43.8" r="1.2" fill="#FEF08A" />
            <circle cx="82.5" cy="43.8" r="1.2" fill="#FEF08A" />
          </g>
        ) : hasParka ? (
          <g>
            {/* K2 Expedition Alpine Snow Goggles (over eyes — translucent ice lens so blinking eyes stay clear) */}
            <path d="M 29.5 43.5 Q 32 43.5 34 44" stroke="#1E293B" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M 86 44 Q 88 43.5 90.5 43.5" stroke="#1E293B" strokeWidth="4.2" strokeLinecap="round" />
            {/* Outer sculpted charcoal frame */}
            <path
              d="M 33.5 38.5 C 35.5 33.5, 53 33.5, 57.2 39 Q 60 41.5 62.8 39 C 67 33.5, 84.5 33.5, 86.5 38.5 C 88.5 45, 85.5 52, 76 52 C 67 52, 62.8 48, 60 46.8 C 57.2 48, 53 52, 44 52 C 34.5 52, 31.5 45, 33.5 38.5 Z"
              fill={`url(#alpi_goggle_${uniqueId})`}
              stroke="#1E293B"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            {/* Vibrant orange inner gasket trim */}
            <path
              d="M 35 39 C 36.8 35, 52.5 35, 56.8 39.8 Q 60 42.2 63.2 39.8 C 67.5 35, 83.2 35, 85 39 C 86.6 44.6, 84 50.4, 75.8 50.4 C 67.5 50.4, 63.2 47, 60 45.6 C 56.8 47, 52.5 50.4, 44.2 50.4 C 36 50.4, 33.4 44.6, 35 39 Z"
              fill="none"
              stroke="#EA580C"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Anti-glare ski visor streaks */}
            <path d="M 39 39.5 L 44.5 36.5 M 67 39.5 L 72.5 36.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
          </g>
        ) : (
          /* Warm Bronze-Brass Round Scholar Glasses */
          <g>
            <circle cx="47.5" cy="44" r="10.5" fill="rgba(224,242,254,0.22)" stroke="#92400E" strokeWidth="2.2" />
            <circle cx="72.5" cy="44" r="10.5" fill="rgba(224,242,254,0.22)" stroke="#92400E" strokeWidth="2.2" />
            <path d="M 58 43.5 Q 60 41.5 62 43.5" stroke="#92400E" strokeWidth="2" strokeLinecap="round" fill="none" />
            <line x1="34" y1="43" x2="37" y2="44" stroke="#92400E" strokeWidth="2" strokeLinecap="round" />
            <line x1="83" y1="44" x2="86" y2="43" stroke="#92400E" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {/* Animated Amber-Gold Beak */}
        <g>
          {/* Upper curved beak */}
          <path
            d="M 55.5 51 Q 60 48.5 64.5 51 L 60 58.5 Z"
            fill="#F59E0B"
            stroke="#92400E"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Lower speaking mouth cavity & lower beak */}
          <motion.g
            style={{ transformOrigin: '60px 55px' }}
            animate={
              isSpeaking
                ? {
                    scaleY: [0.25, 1.25, 0.5, 1.35, 0.4, 1.1, 0.25],
                    y: [0, 1.1, 0.3, 1.3, 0.2, 0.9, 0],
                  }
                : { scaleY: 0.28, y: 0 }
            }
            transition={{
              duration: 0.52,
              repeat: isSpeaking ? Infinity : 0,
              ease: 'easeInOut',
            }}
          >
            <ellipse cx="60" cy="56.8" rx="3.1" ry="2.6" fill="#78350F" />
            <path d="M 57 56.4 L 63 56.4 L 60 60.5 Z" fill="#D97706" />
          </motion.g>
        </g>

        {hasSherpaScarf ? (
          /* Woven Patterned Himalayan Sherpa Scarf (Crimson, Saffron Gold & Glacial Turquoise) */
          <g>
            {/* Draped Sherpa scarf tail — sways smoothly while idle & speaking */}
            <motion.g
              style={{ transformOrigin: '72px 72px' }}
              animate={
                isSpeaking || isCelebrating
                  ? { rotate: [-4, 7, -3, 6, -4] }
                  : { rotate: [-1.5, 2.5, -1.5] }
              }
              transition={{
                duration: isSpeaking ? 0.9 : 3.2,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            >
              <path
                d="M 67 71 L 80 71 L 83.5 94.5 L 68.5 94.5 Z"
                fill={`url(#alpi_sherpa_${uniqueId})`}
                stroke="#881337"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              {/* Woven turquoise & cream band */}
              <path d="M 68.2 79.5 L 81.4 79.5 L 81.8 82.2 L 68.4 82.2 Z" fill="#38BDF8" />
              {/* Saffron-gold diamond weave band */}
              <path d="M 68.5 85 L 82.2 85 L 82.9 90.2 L 68.6 90.2 Z" fill="#FDE047" />
              <path
                d="M 69.5 87.6 L 72.5 85.4 L 75.5 87.6 L 78.5 85.4 L 81.5 87.6"
                stroke="#9F1239"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              {/* Soft cream & gold fringe tassels */}
              <path
                d="M 70.5 94.5 L 70.5 99 M 74 94.5 L 74 99 M 77.5 94.5 L 77.5 99 M 81 94.5 L 81 98.5"
                stroke="#FDE68A"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </motion.g>

            {/* Wrapped Himalayan Sherpa collar around neck */}
            <path
              d="M 30.5 61 C 41 68.5, 79 68.5, 89.5 61 C 91.5 66, 89.5 72.5, 85.5 74.5 C 73 79.5, 47 79.5, 34.5 74.5 C 30.5 72.5, 28.5 66, 30.5 61 Z"
              fill={`url(#alpi_sherpa_${uniqueId})`}
              stroke="#881337"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Traditional woven saffron zigzag pattern across collar */}
            <path
              d="M 35 67.5 L 40 65.2 L 45 69 L 50 65.8 L 55 69.4 L 60 66.2 L 65 69.4 L 70 65.8 L 75 69 L 80 65.2 L 85 67.5"
              stroke="#FDE68A"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M 36.5 71.8 Q 60 76.2 83.5 71.8"
              stroke="#38BDF8"
              strokeWidth="1.4"
              strokeLinecap="round"
              fill="none"
              opacity="0.9"
            />

            {/* Himalayan Brass & Turquoise Crest Clasp Pin */}
            <circle cx="74" cy="70.8" r="3.4" fill="#FDE047" stroke="#92400E" strokeWidth="1" />
            <polygon points="74,68.6 76.2,72.2 71.8,72.2" fill="#0EA5E9" />
          </g>
        ) : hasReindeerAntlers && !hasSantaSuit && !hasElfCoat ? (
          /* Cozy Crimson & Evergreen Holiday Jingle Scarf */
          <g>
            <motion.g
              style={{ transformOrigin: '72px 72px' }}
              animate={
                isSpeaking || isCelebrating
                  ? { rotate: [-4, 7, -3, 6, -4] }
                  : { rotate: [-1.5, 2.5, -1.5] }
              }
              transition={{
                duration: isSpeaking ? 0.9 : 3.2,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            >
              <path
                d="M 67 71 L 80 71 L 83 94 L 69 94 Z"
                fill="#DC2626"
                stroke="#7F1D1D"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path d="M 67.8 78 L 81 78 L 81.5 82.5 L 68 82.5 Z" fill="#059669" />
              <path d="M 68.5 86 L 82 86 L 82.4 89.2 L 68.8 89.2 Z" fill="#FBBF24" />
              <path
                d="M 71 94 L 71 98 M 75 94 L 75 98 M 79 94 L 79 98 M 82 94 L 82 97.5"
                stroke="#FDE68A"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </motion.g>
            <path
              d="M 31 61 C 41 68, 79 68, 89 61 C 91 66, 89 72, 85 74 C 73 79, 47 79, 35 74 C 31 72, 29 66, 31 61 Z"
              fill="#DC2626"
              stroke="#7F1D1D"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M 36 69 Q 60 74 84 69"
              stroke="#059669"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="74" cy="71" r="3" fill="#FBBF24" stroke="#92400E" strokeWidth="0.9" />
          </g>
        ) : (
          /* Cozy Warm Terracotta-Amber Knit Alpine Scarf (#C86D2D) + Gold Stripe (#F59E0B) + Golden Nova Pin */
          <g>
            {/* Draped scarf tail — sways smoothly while idle & speaking */}
            <motion.g
              style={{ transformOrigin: '72px 72px' }}
              animate={
                isSpeaking || isCelebrating
                  ? { rotate: [-4, 7, -3, 6, -4] }
                  : { rotate: [-1.5, 2.5, -1.5] }
              }
              transition={{
                duration: isSpeaking ? 0.9 : 3.2,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            >
              <path
                d="M 67 71 L 80 71 L 83 94 L 69 94 Z"
                fill={`url(#alpi_scarf_${uniqueId})`}
                stroke="#78350F"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              {/* Warm gold stripe on scarf tail */}
              <path d="M 68.5 85.5 L 82 85.5 L 82.5 89.5 L 68.8 89.5 Z" fill="#F59E0B" />
              {/* Fringe tassels */}
              <path
                d="M 71 94 L 71 98 M 75 94 L 75 98 M 79 94 L 79 98 M 82 94 L 82 97.5"
                stroke="#B45309"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </motion.g>

            {/* Wrapped scarf collar around neck */}
            <path
              d="M 31 61 C 41 68, 79 68, 89 61 C 91 66, 89 72, 85 74 C 73 79, 47 79, 35 74 C 31 72, 29 66, 31 61 Z"
              fill={`url(#alpi_scarf_${uniqueId})`}
              stroke="#78350F"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Subtle knit fold highlight */}
            <path
              d="M 38 69 Q 60 74 82 69"
              stroke="#FBBF24"
              strokeWidth="1.2"
              strokeLinecap="round"
              fill="none"
              opacity="0.45"
            />

            {/* Golden Alpinova "Nova" Star Pin on Scarf */}
            <path
              d="M 74 67.5 L 75.2 70 L 78 70.4 L 76 72.3 L 76.5 75 L 74 73.7 L 71.5 75 L 72 72.3 L 70 70.4 L 72.8 70 Z"
              fill="#FDE047"
              stroke="#92400E"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Snow Goggles Resting on Brow when combined with Board Topper's Golden Spectacles */}
        {hasParka && hasGoldenSpectacles && (
          <g transform="translate(60, 27.5) scale(0.84) translate(-60, -43)">
            <path d="M 29.5 43.5 Q 32 43.5 34 44" stroke="#1E293B" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M 86 44 Q 88 43.5 90.5 43.5" stroke="#1E293B" strokeWidth="4.2" strokeLinecap="round" />
            <path
              d="M 33.5 38.5 C 35.5 33.5, 53 33.5, 57.2 39 Q 60 41.5 62.8 39 C 67 33.5, 84.5 33.5, 86.5 38.5 C 88.5 45, 85.5 52, 76 52 C 67 52, 62.8 48, 60 46.8 C 57.2 48, 53 52, 44 52 C 34.5 52, 31.5 45, 33.5 38.5 Z"
              fill="#38BDF8"
              fillOpacity="0.88"
              stroke="#1E293B"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path
              d="M 35 39 C 36.8 35, 52.5 35, 56.8 39.8 Q 60 42.2 63.2 39.8 C 67.5 35, 83.2 35, 85 39 C 86.6 44.6, 84 50.4, 75.8 50.4 C 67.5 50.4, 63.2 47, 60 45.6 C 56.8 47, 52.5 50.4, 44.2 50.4 C 36 50.4, 33.4 44.6, 35 39 Z"
              fill="none"
              stroke="#EA580C"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path d="M 39 39.5 L 44.5 36.5 M 67 39.5 L 72.5 36.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.9" />
          </g>
        )}

        {/* Woodland Reindeer Antlers for Ollie (with golden jingle bells) */}
        {hasReindeerAntlers && (
          <g>
            <path
              d="M 38 24 C 31 15, 22 10, 20 3 M 30 14 L 22 13 M 26 9 L 33 5"
              fill="none"
              stroke="#78350F"
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 82 24 C 89 15, 98 10, 100 3 M 90 14 L 98 13 M 94 9 L 87 5"
              fill="none"
              stroke="#78350F"
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Dangling jingle bells */}
            <circle cx="23" cy="17" r="2.6" fill="#FBBF24" stroke="#B45309" strokeWidth="0.9" />
            <circle cx="97" cy="17" r="2.6" fill="#FBBF24" stroke="#B45309" strokeWidth="0.9" />
            {/* Holly ribbon across brow */}
            {!hasSantaSuit && !hasElfCoat && (
              <g>
                <circle cx="60" cy="21" r="2.1" fill="#EF4444" />
                <path d="M 54 20 Q 57 16 60 20 Q 57 22 54 20 Z" fill="#15803D" />
                <path d="M 60 20 Q 63 16 66 20 Q 63 22 60 20 Z" fill="#166534" />
              </g>
            )}
          </g>
        )}

        {/* Headwear: Santa Hat > Elf Bell Hat > Scholarly Mortarboard */}
        {hasSantaSuit ? (
          <g>
            {/* Plush crimson Santa hat */}
            <path
              d="M 32 23 C 36 8, 56 3, 72 8 C 82 11, 90 21, 92 28 C 86 27, 81 24, 76 23 Z"
              fill="#DC2626"
              stroke="#991B1B"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <rect x="30" y="18.5" width="60" height="7.8" rx="3.9" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.1" />
            <circle cx="92" cy="29" r="5" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.1" />
          </g>
        ) : hasElfCoat ? (
          <g>
            {/* Evergreen & Crimson Pointed Elf Workshop Hat */}
            <path
              d="M 32 23 C 36 8, 56 3, 74 7 C 84 10, 91 17, 94 22 C 85 21, 79 22, 76 23 Z"
              fill="#059669"
              stroke="#064E3B"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path d="M 48 13 L 71 7 L 75 11 L 46 18 Z" fill="#DC2626" opacity="0.9" />
            <path
              d="M 31 20 L 40 17.5 L 47 23 L 54 17.5 L 60 23 L 66 17.5 L 73 23 L 80 17.5 L 88 21 L 86 25.5 L 32 25.5 Z"
              fill="#DC2626"
              stroke="#7F1D1D"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <circle cx="94" cy="22.5" r="4" fill="#FBBF24" stroke="#B45309" strokeWidth="1" />
            <circle cx="94.8" cy="23.4" r="1" fill="#78350F" />
          </g>
        ) : (
          /* Dark Navy Scholarly Graduation Mortarboard Cap with Swaying Gold Tassel */
          <g transform={hasParka && hasGoldenSpectacles ? 'translate(0, -6)' : 'translate(0, -3)'}>
            <path d="M 44 21 L 44 27.5 Q 60 32.5 76 27.5 L 76 21" fill="#334155" stroke="#0F172A" strokeWidth="1.2" />
            <path d="M 35 19 L 60 9 L 85 19 L 60 27 Z" fill="#1E293B" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
            {/* Gold button & swaying tassel */}
            <circle cx="60" cy="18" r="1.8" fill="#F59E0B" />
            <motion.g
              style={{ transformOrigin: '39px 19px' }}
              animate={isSpeaking || isCelebrating ? { rotate: [-9, 13, -6, 10, -9] } : { rotate: [-2, 3, -2] }}
              transition={{ duration: isSpeaking ? 0.9 : 3.2, repeat: Infinity, ease: 'easeInOut' }}
            >
              <path d="M 60 18 Q 45 17 39 20" stroke="#F59E0B" strokeWidth="1.6" fill="none" strokeLinecap="round" />
              <line x1="39" y1="20" x2="38" y2="31" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
              <circle cx="38" cy="31.5" r="2.2" fill="#D97706" />
              <path d="M 36.2 33 L 39.8 33 L 40.6 38 L 35.4 38 Z" fill="#FBBF24" stroke="#92400E" strokeWidth="0.8" strokeLinejoin="round" />
            </motion.g>
          </g>
        )}

        {/* Subtle glacial-blue loading indicator dot when speech is preparing */}
        {isLoading && (
          <motion.circle
            cx="96"
            cy="24"
            r="5"
            fill="#0284C7"
            animate={{ scale: [0.8, 1.3, 0.8], opacity: [0.6, 1, 0.6] }}
            transition={{ duration: 0.9, repeat: Infinity }}
          />
        )}
      </motion.svg>
    </div>
  );
};

export const MascotOllie: React.FC<MascotOllieProps> = ({
  mood,
  message,
  courseTitle,
  courseContext,
  compact = false,
  equippedGearOverride,
  christmasActive = false,
  onTipRequest,
}) => {
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const globalEquippedGear = useEquippedMascotGear();
  const effectiveEquippedGear =
    equippedGearOverride !== undefined ? equippedGearOverride : globalEquippedGear;

  const effectiveCourseTitle = (courseTitle || '').trim() || 'General Study';
  const chatScopeKey = getOllieChatScopeKey(effectiveCourseTitle);
  const [imgError, setImgError] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [fullChatOpen, setFullChatOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<OllieChatSession>(() =>
    getActiveOllieSessionForScope(chatScopeKey, effectiveCourseTitle, courseContext)
  );
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [localFallbackNotice, setLocalFallbackNotice] = useState<string | null>(null);

  const chatMessages = activeSession.messages;
  const displayedText = reply || message;
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveSession(
      getActiveOllieSessionForScope(chatScopeKey, effectiveCourseTitle, courseContext)
    );
    setReply(null);
    setAskError(null);
    setLocalFallbackNotice(null);
  }, [chatScopeKey, effectiveCourseTitle, courseContext]);

  useEffect(() => {
    setReply(null);
  }, [message]);

  useEffect(() => {
    const onSessionsChange = () => {
      setActiveSession(
        getActiveOllieSessionForScope(chatScopeKey, effectiveCourseTitle, courseContext)
      );
    };
    window.addEventListener(OLLIE_CHAT_EVENT, onSessionsChange);
    return () => {
      window.removeEventListener(OLLIE_CHAT_EVENT, onSessionsChange);
    };
  }, [chatScopeKey, effectiveCourseTitle, courseContext]);

  useEffect(() => {
    if (!chatOpen || !chatScrollRef.current) return;
    chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
  }, [chatOpen, chatMessages.length, asking]);

  const formalAnim = MOOD_ANIMATION[mood];

  function handleStartFreshChat() {
    const fresh = startNewOllieChatSession(
      chatScopeKey,
      effectiveCourseTitle,
      courseContext
    );
    setActiveSession(fresh);
    setReply(null);
    setAskError(null);
    setLocalFallbackNotice(null);
  }

  async function handleAskSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedQ = question.trim();
    if (!trimmedQ || asking) return;

    const currentSession = getActiveOllieSessionForScope(
      chatScopeKey,
      effectiveCourseTitle,
      courseContext
    );

    setQuestion('');
    setAsking(true);
    setAskError(null);
    setLocalFallbackNotice(null);

    try {
      const res = await askOllieWithSession({
        session: currentSession,
        question: trimmedQ,
        currentCoachMessage: message || '',
      });
      setActiveSession(res.session);
      setReply(res.reply);
      setLocalFallbackNotice(res.fallbackNotice);
    } catch (err: any) {
      setQuestion(trimmedQ);
      setAskError(err?.message || 'Unable to connect right now.');
    } finally {
      setAsking(false);
    }
  }

  const chatPanelContent = (
    <AnimatePresence>
      {chatOpen && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
          className="mt-4 pt-4 border-t border-slate-100"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-medium text-slate-500">
              Ask Ollie about {effectiveCourseTitle}
              {chatMessages.length > 0 ? ' · Remembers this chat' : ''}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setFullChatOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                title="Open the full-screen Main Ollie Chat Interface with all previous chats"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Full Chat</span>
              </button>
              {chatMessages.length > 0 && (
                <button
                  type="button"
                  onClick={handleStartFreshChat}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-700 px-2 py-1 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                  title="Archive this chat and start a fresh conversation"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>New chat</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setChatOpen(false);
                  setAskError(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                aria-label="Close Ask Ollie"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {chatMessages.length > 0 && (
            <div
              ref={chatScrollRef}
              className="mb-3 max-h-60 overflow-y-auto space-y-2.5 pr-1 py-1"
            >
              {chatMessages.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                      turn.role === 'user'
                        ? 'bg-emerald-600 text-white rounded-br-xs'
                        : 'bg-slate-100 text-slate-800 border border-slate-200/80 rounded-bl-xs'
                    }`}
                  >
                    <span
                      className={`block text-[10px] font-semibold mb-0.5 ${
                        turn.role === 'user' ? 'text-emerald-100' : 'text-emerald-700'
                      }`}
                    >
                      {turn.role === 'user' ? 'You' : 'Ollie'}
                    </span>
                    <p className="whitespace-pre-wrap">{turn.text}</p>
                  </div>
                </div>
              ))}
              {asking && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-xs px-3 py-2 text-xs bg-slate-100 text-slate-500 border border-slate-200/80">
                    <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />
                    <span>Ollie is thinking...</span>
                  </div>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleAskSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                chatMessages.length > 0
                  ? 'Ask a follow-up question...'
                  : 'e.g. Explain this with an everyday analogy...'
              }
              className={`flex-1 min-w-0 px-3 py-2 text-sm bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white ${
                isNewUi ? 'rounded-xl' : 'rounded-lg'
              }`}
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isNewUi ? 'rounded-xl' : 'rounded-lg'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              {asking ? 'Thinking...' : 'Ask'}
            </button>
          </form>
          {askError && <p className="mt-2 text-xs text-rose-600">{askError}</p>}
        </motion.div>
      )}
    </AnimatePresence>
  );

  const fullChatModal = (
    <OllieFullChatModal
      isOpen={fullChatOpen}
      onClose={() => setFullChatOpen(false)}
      initialScopeKey={chatScopeKey}
      initialCourseTitle={effectiveCourseTitle}
      initialCourseContext={courseContext}
      currentCoachMessage={message}
      renderOwlAvatar={(isThinking) => (
        <AnimatedScholarOwl
          mood={isThinking ? 'thinking' : mood}
          compact
          equippedGear={effectiveEquippedGear}
          sizeClassName="w-10 h-10"
        />
      )}
    />
  );

  // NEW UI: Ollie stands freely outside the box with animated hands/wings & blinking eyes
  if (isNewUi) {
    return (
      <>
        <div className="relative flex flex-col sm:flex-row items-center sm:items-end gap-3 sm:gap-4">
          {/* Unboxed standing Ollie mascot */}
          <button
            type="button"
            data-xmas-no-snow="true"
            onClick={() => {
              if (onTipRequest) onTipRequest();
              else setChatOpen((v) => !v);
            }}
            className="relative shrink-0 bg-transparent border-0 p-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-2xl transition-transform hover:scale-[1.04] active:scale-[0.97]"
            title={onTipRequest ? 'Ask Ollie for a hint' : 'Click to chat with Ollie'}
          >
            <AnimatedScholarOwl
              mood={mood}
              compact={compact}
              equippedGear={effectiveEquippedGear}
            />
          </button>

          {/* Speech Bubble Card next to unboxed Ollie */}
          <div
            data-xmas-card={christmasActive ? 'mascot' : undefined}
            className={`relative min-w-0 flex-1 w-full bg-white/95 border-2 border-b-4 rounded-3xl p-5 shadow-sm ${
              christmasActive ? 'christmas-card-mascot border-emerald-300' : 'border-stone-200/90'
            }`}
          >
            {/* Speech bubble pointer toward Ollie on larger screens */}
            <div
              aria-hidden="true"
              className={`hidden sm:block absolute -left-2.5 bottom-7 w-4 h-4 bg-white border-l-2 border-b-2 rotate-45 rounded-bl-xs ${
                christmasActive ? 'border-emerald-300' : 'border-stone-200/90'
              }`}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                {mood === 'streak' ? (
                  <StreakFlameIcon size={16} animated className="w-4 h-4 shrink-0" />
                ) : mood === 'celebrating' || mood === 'cheering' ? (
                  <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <BookOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                )}
                <span>{MOOD_LABEL[mood]}</span>
                {christmasActive && (
                  <span className="ml-1 text-[11px] font-bold text-rose-700">
                    · Festive Guide
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setChatOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800 whitespace-nowrap shrink-0 cursor-pointer px-2 py-1 rounded-xl hover:bg-sky-50 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>
                    {chatOpen
                      ? 'Close'
                      : chatMessages.length > 0
                      ? `Ask Ollie (${Math.ceil(chatMessages.length / 2)})`
                      : 'Ask Ollie'}
                  </span>
                </button>
              </div>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{displayedText}</p>

            {localFallbackNotice && (
              <p className="mt-1.5 text-xs text-slate-500">{localFallbackNotice}</p>
            )}

            {chatPanelContent}
          </div>
        </div>
        {fullChatModal}
      </>
    );
  }

  // FORMAL UI: Classic boxed Ollie portrait & flat slate-200 border card
  return (
    <>
      <div
        data-xmas-card={christmasActive ? 'mascot' : undefined}
        className={`relative bg-white border rounded-2xl p-5 ${
          christmasActive ? 'christmas-card-mascot border-emerald-300' : 'border-slate-200'
        }`}
      >
        <div className="flex items-start gap-4">
          <motion.button
            type="button"
            onClick={() => {
              if (onTipRequest) onTipRequest();
              else setChatOpen((v) => !v);
            }}
            animate={formalAnim}
            transition={{
              duration: mood === 'idle' ? 3 : 0.7,
              repeat: mood === 'idle' ? Infinity : 0,
              ease: 'easeInOut',
            }}
            className="relative shrink-0 w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-[#F8FCFA] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 transition-shadow"
            title={onTipRequest ? 'Ask Ollie for a hint' : 'Click to chat with Ollie'}
          >
            {effectiveEquippedGear.length > 0 ? (
              <div className="w-full h-full flex items-center justify-center p-0.5">
                <AnimatedScholarOwl
                  mood={mood}
                  compact
                  equippedGear={effectiveEquippedGear}
                  sizeClassName="w-14 h-14"
                />
              </div>
            ) : !imgError ? (
              <img
                src={MASCOT_IMAGE}
                alt="Ollie the scholar owl mascot"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-emerald-50 text-emerald-700">
                <BookOpen className="w-7 h-7" />
              </div>
            )}
          </motion.button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                {mood === 'streak' ? (
                  <Flame className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                ) : mood === 'celebrating' || mood === 'cheering' ? (
                  <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <BookOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                )}
                <span>{MOOD_LABEL[mood]}</span>
                {christmasActive && (
                  <span className="ml-1 text-[11px] font-bold text-rose-700">
                    · Festive Guide
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setChatOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800 whitespace-nowrap shrink-0 cursor-pointer px-2 py-1 rounded-lg hover:bg-sky-50 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>
                    {chatOpen
                      ? 'Close'
                      : chatMessages.length > 0
                      ? `Ask Ollie (${Math.ceil(chatMessages.length / 2)})`
                      : 'Ask Ollie'}
                  </span>
                </button>
              </div>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{displayedText}</p>

            {localFallbackNotice && (
              <p className="mt-1.5 text-xs text-slate-500">{localFallbackNotice}</p>
            )}
          </div>
        </div>

        {chatPanelContent}
      </div>
      {fullChatModal}
    </>
  );
};
