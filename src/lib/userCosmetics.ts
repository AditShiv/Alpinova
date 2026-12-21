import { useEffect, useState } from 'react';
import type { UserProfile } from '../types/study';

export const USER_COSMETIC_PACK_IDS = [
  'user_avatar_frames',
  'user_climber_titles',
  'user_nameplate_effects',
  'user_victory_confetti',
] as const;

export type UserCosmeticPackId = (typeof USER_COSMETIC_PACK_IDS)[number];

export type UserCosmeticSlot =
  | 'avatarFrame'
  | 'climberTitle'
  | 'nameplateEffect'
  | 'victoryCelebration';

export const AVATAR_FRAME_STYLES = ['compass', 'snow_peak', 'k2_crystal'] as const;
export type AvatarFrameStyle = (typeof AVATAR_FRAME_STYLES)[number];

export const CLIMBER_TITLE_STYLES = [
  'night_owl',
  'centum_hunter',
  'peak_chaser',
  'ncert_scholar',
] as const;
export type ClimberTitleStyle = (typeof CLIMBER_TITLE_STYLES)[number];

export const NAMEPLATE_EFFECT_STYLES = ['gold_shimmer', 'snowfall'] as const;
export type NameplateEffectStyle = (typeof NAMEPLATE_EFFECT_STYLES)[number];

export const VICTORY_CONFETTI_STYLES = ['golden_stars', 'snowbursts', 'fireworks'] as const;
export type VictoryConfettiStyle = (typeof VICTORY_CONFETTI_STYLES)[number];

export type AnyUserCosmeticStyle =
  | AvatarFrameStyle
  | ClimberTitleStyle
  | NameplateEffectStyle
  | VictoryConfettiStyle;

export interface CosmeticStyleOption<T extends string = string> {
  id: T;
  label: string;
  tagline: string;
  accentColor: string;
}

export interface UserCosmeticPackItem {
  id: UserCosmeticPackId;
  slot: UserCosmeticSlot;
  title: string;
  shortTitle: string;
  price: number;
  slotLabel: string;
  description: string;
  isPublicOnLeaderboard: boolean;
  styles: readonly CosmeticStyleOption[];
}

export const AVATAR_FRAME_OPTIONS: readonly CosmeticStyleOption<AvatarFrameStyle>[] = [
  {
    id: 'compass',
    label: 'Brass Compass',
    tagline: 'Engraved bronze cardinal dial with ruby bearings',
    accentColor: '#B45309',
  },
  {
    id: 'snow_peak',
    label: 'Snow-Capped Peak',
    tagline: 'Alpine slate crest topped with crisp glacier snow',
    accentColor: '#0369A1',
  },
  {
    id: 'k2_crystal',
    label: 'K2 Ice Crystal',
    tagline: 'Luminous faceted sapphire prism ring',
    accentColor: '#06B6D4',
  },
];

export const CLIMBER_TITLE_OPTIONS: readonly CosmeticStyleOption<ClimberTitleStyle>[] = [
  {
    id: 'night_owl',
    label: 'Night Owl',
    tagline: 'Late-night deep revisionist',
    accentColor: '#4338CA',
  },
  {
    id: 'centum_hunter',
    label: 'Centum Hunter',
    tagline: 'Chasing flawless 100% scores',
    accentColor: '#B45309',
  },
  {
    id: 'peak_chaser',
    label: 'Peak Chaser',
    tagline: 'Climbing the 11 Alpine Leagues',
    accentColor: '#047857',
  },
  {
    id: 'ncert_scholar',
    label: 'NCERT Scholar',
    tagline: 'Master of core textbook concepts',
    accentColor: '#0369A1',
  },
];

export const NAMEPLATE_EFFECT_OPTIONS: readonly CosmeticStyleOption<NameplateEffectStyle>[] = [
  {
    id: 'gold_shimmer',
    label: 'Metallic Gold Shimmer',
    tagline: 'Warm brushed gold gleam sweeping across your row',
    accentColor: '#D97706',
  },
  {
    id: 'snowfall',
    label: 'Falling Snow Particles',
    tagline: 'Gentle alpine snowflakes drifting behind your rank',
    accentColor: '#0284C7',
  },
];

export const VICTORY_CONFETTI_OPTIONS: readonly CosmeticStyleOption<VictoryConfettiStyle>[] = [
  {
    id: 'golden_stars',
    label: 'Golden Stars',
    tagline: 'Radiant star burst for 100% quizzes & promotions',
    accentColor: '#D97706',
  },
  {
    id: 'snowbursts',
    label: 'Alpine Snowbursts',
    tagline: 'Crisp glacier crystals swirling in celebration',
    accentColor: '#0891B2',
  },
  {
    id: 'fireworks',
    label: 'Summit Fireworks',
    tagline: 'Dual sky-bloom cascades across Basecamp',
    accentColor: '#4F46E5',
  },
];

export const USER_COSMETIC_PACK_CATALOG: readonly UserCosmeticPackItem[] = [
  {
    id: 'user_avatar_frames',
    slot: 'avatarFrame',
    title: 'Mountaineer Avatar Frames',
    shortTitle: 'Avatar Frames',
    price: 400,
    slotLabel: 'Avatar Ring',
    description:
      'Custom profile rings styled like a brass compass, snow-capped peak, or glowing K2 ice crystal.',
    isPublicOnLeaderboard: true,
    styles: AVATAR_FRAME_OPTIONS,
  },
  {
    id: 'user_climber_titles',
    slot: 'climberTitle',
    title: 'Climber Titles & Badges',
    shortTitle: 'Climber Titles',
    price: 250,
    slotLabel: 'Rank Tagline',
    description:
      'Custom role tags shown alongside your name on leaderboards: "Night Owl", "Centum Hunter", "Peak Chaser", or "NCERT Scholar".',
    isPublicOnLeaderboard: true,
    styles: CLIMBER_TITLE_OPTIONS,
  },
  {
    id: 'user_nameplate_effects',
    slot: 'nameplateEffect',
    title: 'Animated Nameplate Effects',
    shortTitle: 'Nameplate FX',
    price: 700,
    slotLabel: 'Leaderboard FX',
    description:
      'Subtle metallic gold shimmer or falling snow particles on your leaderboard row and profile banner.',
    isPublicOnLeaderboard: true,
    styles: NAMEPLATE_EFFECT_OPTIONS,
  },
  {
    id: 'user_victory_confetti',
    slot: 'victoryCelebration',
    title: 'Victory Confetti Packs',
    shortTitle: 'Victory Confetti',
    price: 300,
    slotLabel: 'Celebration FX',
    description:
      'Custom celebration bursts — Golden Stars, Alpine Snowbursts, or Summit Fireworks — on 100% quizzes and league promotions.',
    isPublicOnLeaderboard: false,
    styles: VICTORY_CONFETTI_OPTIONS,
  },
];

const PACK_MAP: Record<UserCosmeticPackId, UserCosmeticPackItem> = {
  user_avatar_frames: USER_COSMETIC_PACK_CATALOG[0],
  user_climber_titles: USER_COSMETIC_PACK_CATALOG[1],
  user_nameplate_effects: USER_COSMETIC_PACK_CATALOG[2],
  user_victory_confetti: USER_COSMETIC_PACK_CATALOG[3],
};

export function isUserCosmeticPackId(id: string): id is UserCosmeticPackId {
  return (
    id === 'user_avatar_frames' ||
    id === 'user_climber_titles' ||
    id === 'user_nameplate_effects' ||
    id === 'user_victory_confetti'
  );
}

export function getUserCosmeticPackById(id: string): UserCosmeticPackItem | null {
  return isUserCosmeticPackId(id) ? PACK_MAP[id] : null;
}

export function getDefaultStyleForPack(packId: UserCosmeticPackId): AnyUserCosmeticStyle {
  return PACK_MAP[packId].styles[0].id as AnyUserCosmeticStyle;
}

export function isValidAvatarFrameStyle(val: unknown): val is AvatarFrameStyle {
  return val === 'compass' || val === 'snow_peak' || val === 'k2_crystal';
}

export function isValidClimberTitleStyle(val: unknown): val is ClimberTitleStyle {
  return (
    val === 'night_owl' ||
    val === 'centum_hunter' ||
    val === 'peak_chaser' ||
    val === 'ncert_scholar'
  );
}

export function isValidNameplateEffectStyle(val: unknown): val is NameplateEffectStyle {
  return val === 'gold_shimmer' || val === 'snowfall';
}

export function isValidVictoryConfettiStyle(val: unknown): val is VictoryConfettiStyle {
  return val === 'golden_stars' || val === 'snowbursts' || val === 'fireworks';
}

function hasUnlockIfProvided(unlocked: unknown, packId: UserCosmeticPackId): boolean {
  if (unlocked === undefined) return true;
  if (!Array.isArray(unlocked)) return false;
  return unlocked.includes(packId);
}

export function sanitizeAvatarFrame(
  raw: unknown,
  unlockedCosmetics?: unknown
): AvatarFrameStyle | '' {
  if (!isValidAvatarFrameStyle(raw)) return '';
  return hasUnlockIfProvided(unlockedCosmetics, 'user_avatar_frames') ? raw : '';
}

export function sanitizeClimberTitle(
  raw: unknown,
  unlockedCosmetics?: unknown
): ClimberTitleStyle | '' {
  if (!isValidClimberTitleStyle(raw)) return '';
  return hasUnlockIfProvided(unlockedCosmetics, 'user_climber_titles') ? raw : '';
}

export function sanitizeNameplateEffect(
  raw: unknown,
  unlockedCosmetics?: unknown
): NameplateEffectStyle | '' {
  if (!isValidNameplateEffectStyle(raw)) return '';
  return hasUnlockIfProvided(unlockedCosmetics, 'user_nameplate_effects') ? raw : '';
}

export function sanitizeVictoryCelebration(
  raw: unknown,
  unlockedCosmetics?: unknown
): VictoryConfettiStyle | '' {
  if (!isValidVictoryConfettiStyle(raw)) return '';
  return hasUnlockIfProvided(unlockedCosmetics, 'user_victory_confetti') ? raw : '';
}

export function getClimberTitleOption(
  style: string | undefined | null
): CosmeticStyleOption<ClimberTitleStyle> | null {
  if (!isValidClimberTitleStyle(style)) return null;
  return CLIMBER_TITLE_OPTIONS.find((opt) => opt.id === style) || null;
}

export function getAvatarFrameOption(
  style: string | undefined | null
): CosmeticStyleOption<AvatarFrameStyle> | null {
  if (!isValidAvatarFrameStyle(style)) return null;
  return AVATAR_FRAME_OPTIONS.find((opt) => opt.id === style) || null;
}

export function getNameplateEffectOption(
  style: string | undefined | null
): CosmeticStyleOption<NameplateEffectStyle> | null {
  if (!isValidNameplateEffectStyle(style)) return null;
  return NAMEPLATE_EFFECT_OPTIONS.find((opt) => opt.id === style) || null;
}

export function getVictoryConfettiOption(
  style: string | undefined | null
): CosmeticStyleOption<VictoryConfettiStyle> | null {
  if (!isValidVictoryConfettiStyle(style)) return null;
  return VICTORY_CONFETTI_OPTIONS.find((opt) => opt.id === style) || null;
}

// --- Reactive Active Victory Celebration State & Event Bus ---

const VICTORY_STORAGE_KEY = 'alpinova_active_victory_confetti_v1';
const VICTORY_CHANGE_EVENT = 'alpinova-victory-pack-change';
const VICTORY_TRIGGER_EVENT = 'alpinova-victory-celebration-trigger';

export type VictoryCelebrationReason =
  | 'quiz_100'
  | 'league_promoted'
  | 'finals_winner'
  | 'shop_preview';

export interface VictoryCelebrationPayload {
  id: string;
  style: VictoryConfettiStyle;
  reason: VictoryCelebrationReason;
  headline?: string;
  subtitle?: string;
}

export function getActiveVictoryCelebration(): VictoryConfettiStyle | '' {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(VICTORY_STORAGE_KEY) || '';
    return isValidVictoryConfettiStyle(raw) ? raw : '';
  } catch {
    return '';
  }
}

export function setActiveVictoryCelebration(style: string): void {
  const clean = isValidVictoryConfettiStyle(style) ? style : '';
  const current = getActiveVictoryCelebration();
  if (current === clean) return;

  if (typeof window !== 'undefined') {
    try {
      if (!clean) {
        window.localStorage.removeItem(VICTORY_STORAGE_KEY);
      } else {
        window.localStorage.setItem(VICTORY_STORAGE_KEY, clean);
      }
      window.dispatchEvent(new CustomEvent(VICTORY_CHANGE_EVENT, { detail: { style: clean } }));
    } catch {
      // ignore storage errors
    }
  }
}

export function syncActiveUserCosmeticsFromProfile(
  profile: Pick<UserProfile, 'victoryCelebration' | 'unlockedCosmetics'> | null | undefined
): void {
  if (!profile) {
    setActiveVictoryCelebration('');
    return;
  }
  const clean = sanitizeVictoryCelebration(profile.victoryCelebration, profile.unlockedCosmetics);
  setActiveVictoryCelebration(clean);
}

export function clearActiveUserCosmetics(): void {
  setActiveVictoryCelebration('');
}

export function useActiveVictoryCelebration(): VictoryConfettiStyle | '' {
  const [style, setStyle] = useState<VictoryConfettiStyle | ''>(() =>
    getActiveVictoryCelebration()
  );

  useEffect(() => {
    setStyle(getActiveVictoryCelebration());
    if (typeof window === 'undefined') return;
    const handler = (e: Event) => {
      const detailStyle = (e as CustomEvent<{ style?: string }>).detail?.style;
      if (detailStyle !== undefined) {
        setStyle(isValidVictoryConfettiStyle(detailStyle) ? detailStyle : '');
      } else {
        setStyle(getActiveVictoryCelebration());
      }
    };
    window.addEventListener(VICTORY_CHANGE_EVENT, handler);
    return () => window.removeEventListener(VICTORY_CHANGE_EVENT, handler);
  }, []);

  return style;
}

let lastTriggerMs = 0;

/**
 * Fires the student's active Victory Confetti / Celebration pack if equipped (or uses explicit
 * styleOverride when previewing from the Basecamp Shop).
 */
export function triggerVictoryCelebration(params: {
  reason: VictoryCelebrationReason;
  styleOverride?: VictoryConfettiStyle;
  headline?: string;
  subtitle?: string;
}): boolean {
  if (typeof window === 'undefined') return false;
  const resolvedStyle = params.styleOverride || getActiveVictoryCelebration();
  if (!isValidVictoryConfettiStyle(resolvedStyle)) {
    return false;
  }

  const now = Date.now();
  if (params.reason !== 'shop_preview' && now - lastTriggerMs < 1800) {
    return false;
  }
  lastTriggerMs = now;

  const payload: VictoryCelebrationPayload = {
    id: `${now}_${Math.random().toString(36).slice(2, 7)}`,
    style: resolvedStyle,
    reason: params.reason,
    headline: params.headline,
    subtitle: params.subtitle,
  };

  window.dispatchEvent(new CustomEvent(VICTORY_TRIGGER_EVENT, { detail: payload }));
  return true;
}

export function subscribeVictoryCelebrations(
  callback: (payload: VictoryCelebrationPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<VictoryCelebrationPayload>).detail;
    if (detail && isValidVictoryConfettiStyle(detail.style)) {
      callback(detail);
    }
  };
  window.addEventListener(VICTORY_TRIGGER_EVENT, handler);
  return () => window.removeEventListener(VICTORY_TRIGGER_EVENT, handler);
}
