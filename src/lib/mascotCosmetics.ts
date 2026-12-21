import { useEffect, useState } from 'react';
import type { UserProfile } from '../types/study';

export const OWL_COSMETIC_IDS = [
  'owl_k2_parka',
  'owl_golden_spectacles',
  'owl_sherpa_scarf',
  'owl_santa_suit',
  'owl_reindeer_antlers',
  'owl_elf_coat',
] as const;

export type OwlCosmeticId = (typeof OWL_COSMETIC_IDS)[number];

export type MascotCosmeticCategory = 'outerwear' | 'eyewear' | 'scarf' | 'headwear';

export interface MascotCosmeticItem {
  id: OwlCosmeticId;
  title: string;
  shortTitle: string;
  price: number;
  slot: MascotCosmeticCategory;
  slotLabel: string;
  description: string;
  equippedSummary: string;
  seasonal?: boolean;
}

export const OWL_COSMETIC_CATALOG: readonly MascotCosmeticItem[] = [
  {
    id: 'owl_k2_parka',
    title: 'K2 Summit Parka & Goggles',
    shortTitle: 'K2 Parka & Goggles',
    price: 500,
    slot: 'outerwear',
    slotLabel: 'Summit Outerwear',
    description: 'Heavy-duty mountaineering jacket and snow goggles for your owl.',
    equippedSummary: 'Insulated K2 expedition parka & icy anti-glare goggles',
  },
  {
    id: 'owl_golden_spectacles',
    title: "Board Topper's Golden Spectacles",
    shortTitle: 'Golden Spectacles',
    price: 350,
    slot: 'eyewear',
    slotLabel: 'Scholar Eyewear',
    description: 'Sleek gold-rimmed scholar glasses for exam season.',
    equippedSummary: '24k gold-rimmed scholar frames with crystal lenses',
  },
  {
    id: 'owl_sherpa_scarf',
    title: 'Himalayan Sherpa Scarf',
    shortTitle: 'Sherpa Scarf',
    price: 300,
    slot: 'scarf',
    slotLabel: 'Neckwear',
    description: 'A woven patterned scarf replacing the default terracotta one.',
    equippedSummary: 'Crimson & saffron woven Sherpa wrap with alpine pin',
  },
];

export const OWL_CHRISTMAS_COSMETIC_CATALOG: readonly MascotCosmeticItem[] = [
  {
    id: 'owl_santa_suit',
    title: 'Santa Owl Suit & Hat',
    shortTitle: 'Ollie Santa Suit',
    price: 500,
    slot: 'outerwear',
    slotLabel: 'Christmas Outfit',
    description: 'Dresses Ollie in a plush crimson Santa coat, brass belt, and Santa hat.',
    equippedSummary: 'Velvet Santa cloak, golden belt & snowy crimson cap',
    seasonal: true,
  },
  {
    id: 'owl_reindeer_antlers',
    title: 'Reindeer Antlers & Jingle Scarf',
    shortTitle: 'Reindeer Gear',
    price: 350,
    slot: 'headwear',
    slotLabel: 'Christmas Accessory',
    description: 'Gives Ollie festive reindeer antlers with golden bells and a cozy holiday wrap.',
    equippedSummary: 'Woodland antlers, jingle bells & red-green winter scarf',
    seasonal: true,
  },
  {
    id: 'owl_elf_coat',
    title: 'Snowy Elf Tunic & Bell Hat',
    shortTitle: 'Elf Suit & Hat',
    price: 400,
    slot: 'outerwear',
    slotLabel: 'Christmas Outfit',
    description: 'North Pole workshop evergreen tunic with candy-cane trim and pointed bell hat.',
    equippedSummary: 'Evergreen workshop tunic & golden-bell pointed elf hat',
    seasonal: true,
  },
];

const OWL_COSMETIC_MAP: Record<OwlCosmeticId, MascotCosmeticItem> = {
  owl_k2_parka: OWL_COSMETIC_CATALOG[0],
  owl_golden_spectacles: OWL_COSMETIC_CATALOG[1],
  owl_sherpa_scarf: OWL_COSMETIC_CATALOG[2],
  owl_santa_suit: OWL_CHRISTMAS_COSMETIC_CATALOG[0],
  owl_reindeer_antlers: OWL_CHRISTMAS_COSMETIC_CATALOG[1],
  owl_elf_coat: OWL_CHRISTMAS_COSMETIC_CATALOG[2],
};

export function isOwlCosmeticId(id: string): id is OwlCosmeticId {
  return (
    id === 'owl_k2_parka' ||
    id === 'owl_golden_spectacles' ||
    id === 'owl_sherpa_scarf' ||
    id === 'owl_santa_suit' ||
    id === 'owl_reindeer_antlers' ||
    id === 'owl_elf_coat'
  );
}

export function getOwlCosmeticById(id: string): MascotCosmeticItem | null {
  return isOwlCosmeticId(id) ? OWL_COSMETIC_MAP[id] : null;
}

/**
 * Sanitizes equipped owl gear list against allowed cosmetic IDs and (if supplied) unlocked inventory.
 */
export function sanitizeEquippedMascotGear(
  rawGear: unknown,
  unlockedCosmetics?: unknown
): OwlCosmeticId[] {
  if (!Array.isArray(rawGear)) return [];

  const unlockedSet = Array.isArray(unlockedCosmetics)
    ? new Set(unlockedCosmetics.filter((x): x is string => typeof x === 'string'))
    : null;

  const unique: OwlCosmeticId[] = [];
  for (const item of rawGear) {
    if (typeof item !== 'string' || !isOwlCosmeticId(item)) continue;
    if (unlockedSet && !unlockedSet.has(item)) continue;
    if (!unique.includes(item)) {
      unique.push(item);
    }
    if (unique.length >= 10) break;
  }
  return unique;
}

// --- Reactive in-app mascot outfit state (mirrors profile across all MascotOllie instances) ---

const STORAGE_KEY = 'alpinova_active_mascot_gear_v1';
const EVENT_NAME = 'alpinova-mascot-gear-change';

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function getActiveMascotGear(): OwlCosmeticId[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return sanitizeEquippedMascotGear(parsed);
  } catch {
    return [];
  }
}

export function setActiveMascotGear(gear: readonly string[]): void {
  const clean = sanitizeEquippedMascotGear(gear);
  const current = getActiveMascotGear();
  if (arraysEqual(current, clean)) return;

  if (typeof window !== 'undefined') {
    try {
      if (clean.length === 0) {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      }
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { gear: clean } }));
    } catch {
      // ignore storage errors
    }
  }
}

export function clearActiveMascotGear(): void {
  setActiveMascotGear([]);
}

export function syncActiveMascotGearFromProfile(
  profile: Pick<UserProfile, 'equippedMascotGear' | 'unlockedCosmetics'> | null | undefined
): void {
  if (!profile) {
    clearActiveMascotGear();
    return;
  }
  const clean = sanitizeEquippedMascotGear(
    profile.equippedMascotGear,
    profile.unlockedCosmetics
  );
  setActiveMascotGear(clean);
}

export function subscribeActiveMascotGear(
  callback: (gear: OwlCosmeticId[]) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<{ gear?: OwlCosmeticId[] }>;
    if (Array.isArray(custom.detail?.gear)) {
      callback(custom.detail.gear);
    } else {
      callback(getActiveMascotGear());
    }
  };
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}

/**
 * React hook returning the student's currently equipped Snowy Owl mascot cosmetics.
 */
export function useEquippedMascotGear(): OwlCosmeticId[] {
  const [gear, setGear] = useState<OwlCosmeticId[]>(() => getActiveMascotGear());
  useEffect(() => {
    setGear(getActiveMascotGear());
    return subscribeActiveMascotGear(setGear);
  }, []);
  return gear;
}
