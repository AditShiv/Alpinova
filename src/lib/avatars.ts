import { AvatarConfig } from '../types/study';
import { NEW_YEAR_2027_SUIT_ID } from './newYear2027';
import {
  CHRISTMAS_AVATAR_HAT_IDS,
  CHRISTMAS_AVATAR_OUTFIT_IDS,
} from './christmas2026';

export interface AvatarOption {
  id: string;
  label: string;
}

export interface SpecialAvatarOutfitOption extends AvatarOption {
  unlockBadge: string;
  description: string;
}

export interface AvatarGradientOption extends AvatarOption {
  from: string;
  to: string;
  accent: string;
}

export interface AvatarSkinOption extends AvatarOption {
  base: string;
  shadow: string;
  blush: string;
}

export interface AvatarColorOption extends AvatarOption {
  base: string;
  highlight: string;
  shadow: string;
}

export const AVATAR_BACKGROUNDS: AvatarGradientOption[] = [
  { id: 'emerald', label: 'Meadow', from: '#34D399', to: '#059669', accent: '#A7F3D0' },
  { id: 'sky', label: 'Alpine Sky', from: '#38BDF8', to: '#0284C7', accent: '#BAE6FD' },
  { id: 'amber', label: 'Golden Sun', from: '#FBBF24', to: '#D97706', accent: '#FDE68A' },
  { id: 'violet', label: 'Twilight', from: '#A78BFA', to: '#7C3AED', accent: '#DDD6FE' },
  { id: 'coral', label: 'Coral Glow', from: '#FB7185', to: '#E11D48', accent: '#FECDD3' },
  { id: 'teal', label: 'Glacier', from: '#2DD4BF', to: '#0D9488', accent: '#99F6E4' },
  { id: 'indigo', label: 'Starlight', from: '#6366F1', to: '#3730A3', accent: '#C7D2FE' },
  { id: 'peach', label: 'Sunrise', from: '#FDBA74', to: '#EA580C', accent: '#FED7AA' },
];

export const AVATAR_SKINS: AvatarSkinOption[] = [
  { id: 'porcelain', label: 'Porcelain', base: '#FDE7D9', shadow: '#F2C3AA', blush: '#F4978E' },
  { id: 'peach', label: 'Warm Fair', base: '#FAD5B8', shadow: '#E8AD88', blush: '#F08C7E' },
  { id: 'sand', label: 'Golden Sand', base: '#E9B991', shadow: '#CD9268', blush: '#E07A6B' },
  { id: 'amber', label: 'Warm Tan', base: '#D2986A', shadow: '#B07449', blush: '#C96A5B' },
  { id: 'caramel', label: 'Caramel', base: '#AD724A', shadow: '#895331', blush: '#A8564B' },
  { id: 'espresso', label: 'Deep Umber', base: '#75482E', shadow: '#57321D', blush: '#8C433B' },
];

export const AVATAR_HAIRS: AvatarOption[] = [
  { id: 'short_tousled', label: 'Tousled' },
  { id: 'side_part', label: 'Side Part' },
  { id: 'curly_puff', label: 'Curly Puff' },
  { id: 'long_wavy', label: 'Long Waves' },
  { id: 'bob_cut', label: 'Sleek Bob' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'twin_buns', label: 'Twin Buns' },
  { id: 'locs', label: 'Locs' },
  { id: 'buzz', label: 'Clean Fade' },
];

export const AVATAR_HAIR_COLORS: AvatarColorOption[] = [
  { id: 'black', label: 'Jet Black', base: '#1E2430', highlight: '#3A4356', shadow: '#10141C' },
  { id: 'espresso', label: 'Espresso', base: '#432818', highlight: '#6B4229', shadow: '#29170D' },
  { id: 'chestnut', label: 'Chestnut', base: '#7F4F24', highlight: '#A46D3B', shadow: '#583314' },
  { id: 'ginger', label: 'Copper', base: '#C85A27', highlight: '#EA7C46', shadow: '#943D14' },
  { id: 'blonde', label: 'Honey Gold', base: '#E5B44C', highlight: '#F6D377', shadow: '#BD8C2C' },
  { id: 'silver', label: 'Silver', base: '#CBD5E1', highlight: '#F1F5F9', shadow: '#94A3B8' },
  { id: 'emerald', label: 'Emerald', base: '#059669', highlight: '#34D399', shadow: '#047857' },
  { id: 'violet', label: 'Berry', base: '#7C3AED', highlight: '#A78BFA', shadow: '#5B21B6' },
];

export const AVATAR_EYES: AvatarOption[] = [
  { id: 'happy', label: 'Warm Smile' },
  { id: 'joy', label: 'Joyful' },
  { id: 'wink', label: 'Wink' },
  { id: 'calm', label: 'Focused' },
  { id: 'cool', label: 'Confident' },
  { id: 'spark', label: 'Starry' },
];

export const AVATAR_GLASSES: AvatarOption[] = [
  { id: 'none', label: 'None' },
  { id: 'round', label: 'Scholar Round' },
  { id: 'square', label: 'Classic Frames' },
  { id: 'shades', label: 'Sunglasses' },
  { id: 'cateye', label: 'Cat-Eye' },
];

export const AVATAR_HATS: AvatarOption[] = [
  { id: 'none', label: 'None' },
  { id: 'grad_cap', label: 'Grad Cap' },
  { id: 'beanie', label: 'Summit Beanie' },
  { id: 'cap', label: 'Explorer Cap' },
  { id: 'headphones', label: 'Headphones' },
  { id: 'crown', label: 'Gold Crown' },
];

export const SPECIAL_AVATAR_HATS: SpecialAvatarOutfitOption[] = [
  {
    id: CHRISTMAS_AVATAR_HAT_IDS[0],
    label: 'Santa Hat',
    unlockBadge: 'Christmas Shop · Limited',
    description: 'Plush crimson Santa cap with snowy trim and fluffy pom-pom.',
  },
  {
    id: CHRISTMAS_AVATAR_HAT_IDS[1],
    label: 'Reindeer Antlers',
    unlockBadge: 'Christmas Shop · Limited',
    description: 'Festive woodland antlers accented with holly leaves and winter berries.',
  },
  {
    id: CHRISTMAS_AVATAR_HAT_IDS[2],
    label: 'Elf Bell Cap',
    unlockBadge: 'Christmas Shop · Limited',
    description: 'Cheerful evergreen & crimson Alpine elf hat with a golden bell.',
  },
];

export const ALL_AVATAR_HATS: AvatarOption[] = [...AVATAR_HATS, ...SPECIAL_AVATAR_HATS];

export const AVATAR_OUTFITS: AvatarOption[] = [
  { id: 'hoodie', label: 'Cozy Hoodie' },
  { id: 'sweater', label: 'Scholar Knit' },
  { id: 'varsity', label: 'Varsity' },
  { id: 'blazer', label: 'Honor Blazer' },
  { id: 'tee', label: 'Crew Tee' },
];

export const SPECIAL_AVATAR_OUTFITS: SpecialAvatarOutfitOption[] = [
  {
    id: NEW_YEAR_2027_SUIT_ID,
    label: '2027 New Year Suit',
    unlockBadge: 'Jan 1–9 Quest',
    description: 'Festive midnight-and-gold gala tuxedo featuring a celebratory 2027 crest. Earned via the Shop Quest (20 Camps + 1,000 XP, Jan 1–9).',
  },
  {
    id: CHRISTMAS_AVATAR_OUTFIT_IDS[0],
    label: 'Santa Explorer Coat',
    unlockBadge: 'Christmas Shop · Limited',
    description: 'Velvet crimson Santa coat with snowy faux-fur collar, brass belt, and holly pin.',
  },
  {
    id: CHRISTMAS_AVATAR_OUTFIT_IDS[1],
    label: 'Reindeer Knit Suit',
    unlockBadge: 'Christmas Shop · Limited',
    description: 'Evergreen Nordic knit holiday sweater with golden snowflake trim and red scarf.',
  },
];

export const ALL_AVATAR_OUTFITS: AvatarOption[] = [...AVATAR_OUTFITS, ...SPECIAL_AVATAR_OUTFITS];

export const AVATAR_OUTFIT_COLORS: AvatarColorOption[] = [
  { id: 'emerald', label: 'Emerald', base: '#059669', highlight: '#34D399', shadow: '#065F46' },
  { id: 'navy', label: 'Deep Navy', base: '#1E3A8A', highlight: '#3B82F6', shadow: '#172554' },
  { id: 'crimson', label: 'Crimson', base: '#E11D48', highlight: '#FB7185', shadow: '#9F1239' },
  { id: 'amber', label: 'Marigold', base: '#D97706', highlight: '#FBBF24', shadow: '#92400E' },
  { id: 'violet', label: 'Violet', base: '#7C3AED', highlight: '#A78BFA', shadow: '#5B21B6' },
  { id: 'slate', label: 'Charcoal', base: '#334155', highlight: '#64748B', shadow: '#1E293B' },
  { id: 'teal', label: 'Teal', base: '#0D9488', highlight: '#2DD4BF', shadow: '#115E59' },
];

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  bg: 'emerald',
  skin: 'sand',
  hair: 'short_tousled',
  hairColor: 'espresso',
  eyes: 'happy',
  glasses: 'none',
  hat: 'none',
  outfit: 'hoodie',
  outfitColor: 'emerald',
};

function hasOption<T extends { id: string }>(list: T[], id: unknown): id is string {
  return typeof id === 'string' && list.some((item) => item.id === id);
}

export function sanitizeAvatarConfig(raw?: Partial<AvatarConfig> | null): AvatarConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  return {
    bg: hasOption(AVATAR_BACKGROUNDS, raw.bg) ? raw.bg : DEFAULT_AVATAR_CONFIG.bg,
    skin: hasOption(AVATAR_SKINS, raw.skin) ? raw.skin : DEFAULT_AVATAR_CONFIG.skin,
    hair: hasOption(AVATAR_HAIRS, raw.hair) ? raw.hair : DEFAULT_AVATAR_CONFIG.hair,
    hairColor: hasOption(AVATAR_HAIR_COLORS, raw.hairColor)
      ? raw.hairColor
      : DEFAULT_AVATAR_CONFIG.hairColor,
    eyes: hasOption(AVATAR_EYES, raw.eyes) ? raw.eyes : DEFAULT_AVATAR_CONFIG.eyes,
    glasses: hasOption(AVATAR_GLASSES, raw.glasses) ? raw.glasses : DEFAULT_AVATAR_CONFIG.glasses,
    hat: hasOption(ALL_AVATAR_HATS, raw.hat) ? raw.hat : DEFAULT_AVATAR_CONFIG.hat,
    outfit: hasOption(ALL_AVATAR_OUTFITS, raw.outfit) ? raw.outfit : DEFAULT_AVATAR_CONFIG.outfit,
    outfitColor: hasOption(AVATAR_OUTFIT_COLORS, raw.outfitColor)
      ? raw.outfitColor
      : DEFAULT_AVATAR_CONFIG.outfitColor,
  };
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function getDefaultAvatarForSeed(seed: string): AvatarConfig {
  const s = seed || 'summitpath';
  const h1 = hashSeed(`${s}_1`);
  const h2 = hashSeed(`${s}_2`);
  const h3 = hashSeed(`${s}_3`);

  const glassesPool = ['none', 'none', 'none', 'round', 'square'];
  const hatPool = ['none', 'none', 'none', 'none', 'beanie', 'headphones', 'cap'];

  return {
    bg: AVATAR_BACKGROUNDS[h1 % AVATAR_BACKGROUNDS.length].id,
    skin: AVATAR_SKINS[(h1 >>> 4) % AVATAR_SKINS.length].id,
    hair: AVATAR_HAIRS[h2 % AVATAR_HAIRS.length].id,
    hairColor: AVATAR_HAIR_COLORS[(h2 >>> 5) % AVATAR_HAIR_COLORS.length].id,
    eyes: AVATAR_EYES[h3 % AVATAR_EYES.length].id,
    glasses: glassesPool[(h3 >>> 3) % glassesPool.length],
    hat: hatPool[(h1 >>> 8) % hatPool.length],
    outfit: AVATAR_OUTFITS[(h2 >>> 9) % AVATAR_OUTFITS.length].id,
    outfitColor: AVATAR_OUTFIT_COLORS[(h3 >>> 7) % AVATAR_OUTFIT_COLORS.length].id,
  };
}

export function resolveAvatarConfig(
  avatar: Partial<AvatarConfig> | undefined | null,
  seed: string
): AvatarConfig {
  return sanitizeAvatarConfig(avatar) || getDefaultAvatarForSeed(seed);
}

export function createRandomAvatarConfig(): AvatarConfig {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const glassesChoices = ['none', 'none', 'round', 'square', 'shades', 'cateye'];
  const hatChoices = ['none', 'none', 'none', 'grad_cap', 'beanie', 'cap', 'headphones', 'crown'];
  return {
    bg: pick(AVATAR_BACKGROUNDS).id,
    skin: pick(AVATAR_SKINS).id,
    hair: pick(AVATAR_HAIRS).id,
    hairColor: pick(AVATAR_HAIR_COLORS).id,
    eyes: pick(AVATAR_EYES).id,
    glasses: pick(glassesChoices),
    hat: pick(hatChoices),
    outfit: pick(AVATAR_OUTFITS).id,
    outfitColor: pick(AVATAR_OUTFIT_COLORS).id,
  };
}

export function areAvatarsEqual(a?: AvatarConfig | null, b?: AvatarConfig | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.bg === b.bg &&
    a.skin === b.skin &&
    a.hair === b.hair &&
    a.hairColor === b.hairColor &&
    a.eyes === b.eyes &&
    a.glasses === b.glasses &&
    a.hat === b.hat &&
    a.outfit === b.outfit &&
    a.outfitColor === b.outfitColor
  );
}
