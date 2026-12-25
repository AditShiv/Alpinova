import React, { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Clock,
  Gift,
  Snowflake,
  Shield,
  ShieldCheck,
  Sparkles,
  Lock,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Eye,
  RotateCcw,
  Loader2,
  Check,
} from 'lucide-react';
import { UserProfile } from '../types/study';
import { resolveAvatarConfig } from '../lib/avatars';
import { isAdminEmail } from '../lib/admin';
import { CURRENCY_NAME, STARTER_TRAIL_COINS } from '../lib/focusCoins';
import {
  CHRISTMAS_SHOP_CATALOG,
  ChristmasCosmeticId,
  getActiveChristmasStreakDays,
  getChristmasLearningMinutes,
  getChristmasPromoCountdown,
  getChristmasTaskProgress,
  useChristmasSeasonActive,
} from '../lib/christmas2026';
import {
  getOwlCosmeticById,
  OWL_CHRISTMAS_COSMETIC_CATALOG,
  OWL_COSMETIC_CATALOG,
  OwlCosmeticId,
  sanitizeEquippedMascotGear,
} from '../lib/mascotCosmetics';
import {
  getNewYearSeasonCountdown,
  getNewYearSuitQuestProgress,
  isNewYear2027Unlocked,
  NEW_YEAR_2027_SUIT_ID,
  useNewYearSeasonActive,
} from '../lib/newYear2027';
import {
  activateDoubleRations,
  buyMascotCosmetic,
  buyStreakFreeze,
  buyStudyPerk,
  buyUserCosmeticPack,
  claimChristmasTaskReward,
  MAX_STREAK_FREEZES,
  STREAK_FREEZE_PRICE_1,
  STREAK_FREEZE_PRICE_2,
  toggleEquipMascotCosmetic,
  updateUserAvatar,
  updateUserCosmeticStyle,
} from '../services/firestoreService';
import {
  isWeekendCurrentlyProtected,
  PERK_COMPASS_CLUE_ID,
  PERK_DOUBLE_RATIONS_ID,
  PERK_WEEKEND_AMULET_ID,
  sanitizeCompassClueCount,
  sanitizeWeekendAmuletCount,
  STUDY_PERK_CATALOG,
  StudyPerkId,
  useDoubleRationsStatus,
} from '../lib/studyPerks';
import {
  getAvatarFrameOption,
  getClimberTitleOption,
  getDefaultStyleForPack,
  getNameplateEffectOption,
  getVictoryConfettiOption,
  sanitizeAvatarFrame,
  sanitizeClimberTitle,
  sanitizeNameplateEffect,
  sanitizeVictoryCelebration,
  triggerVictoryCelebration,
  USER_COSMETIC_PACK_CATALOG,
  UserCosmeticPackId,
  VictoryConfettiStyle,
} from '../lib/userCosmetics';
import { getLeagueById, normalizeLeagueId } from '../lib/leagues';
import { useDeviceDisplayMode } from '../lib/deviceMode';
import { useUiTheme } from '../lib/uiTheme';
import { AnimatedScholarOwl } from './MascotOllie';
import {
  ChristmasSectionLightsFrame,
  NewYearSectionBuntingFrame,
} from './ChristmasAtmosphere';
import { UserAvatar } from './UserAvatar';
import {
  ClimberTitleTag,
  getNameplateRowClass,
  NameplateEffectOverlay,
} from './UserCosmeticsEffects';
import { FlashcardDeckIcon, TrailCoinIcon } from './SoftCurrencyIcons';
import { SoftLibraryIcon, SoftQuizIcon } from './SoftNavIcons';
import {
  SoftAmuletShieldIcon,
  SoftAuroraBannerIcon,
  SoftAvatarFrameIcon,
  SoftClimberBadgeIcon,
  SoftCompassClueIcon,
  SoftConfettiIcon,
  SoftDoubleCoinsIcon,
  SoftElfCapIcon,
  SoftFreezeShieldIcon,
  SoftMidnightThemeIcon,
  SoftNameplateIcon,
  SoftNewYear2027SuitIcon,
  SoftOwlElfIcon,
  SoftOwlSantaIcon,
  SoftParkaIcon,
  SoftPdfCoverIcon,
  SoftReindeerAntlersIcon,
  SoftReindeerSweaterIcon,
  SoftSantaHatIcon,
  SoftSantaSuitIcon,
  SoftScarfIcon,
  SoftSpectaclesIcon,
  SoftTwinFreezeIcon,
} from './SoftShopIcons';

interface ShopViewProps {
  uid: string;
  profile: UserProfile;
  onProfileUpdated?: (updated: UserProfile) => void;
  onNavigateTab?: (tab: string) => void;
  onOpenNewYearCelebration?: () => void;
  onChristmasOffersProximityChange?: (isNear: boolean) => void;
}

export const ShopView: React.FC<ShopViewProps> = ({
  uid,
  profile,
  onProfileUpdated,
  onNavigateTab,
  onOpenNewYearCelebration,
  onChristmasOffersProximityChange,
}) => {
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const { resolvedUi } = useDeviceDisplayMode();
  const isMobileUi = resolvedUi === 'mobile';
  const isTvUi = resolvedUi === 'tv';
  const isAdmin = isAdminEmail(profile.email);

  const [purchasing, setPurchasing] = useState<number | null>(null);
  const [buyingCosmeticId, setBuyingCosmeticId] = useState<OwlCosmeticId | null>(null);
  const [equippingCosmeticId, setEquippingCosmeticId] = useState<OwlCosmeticId | null>(null);
  const [previewGearOverride, setPreviewGearOverride] = useState<OwlCosmeticId[] | null>(null);
  const [buyingUserPackId, setBuyingUserPackId] = useState<UserCosmeticPackId | null>(null);
  const [updatingUserPackId, setUpdatingUserPackId] = useState<UserCosmeticPackId | null>(null);
  const [buyingPerkId, setBuyingPerkId] = useState<StudyPerkId | null>(null);
  const [activatingDoubleRations, setActivatingDoubleRations] = useState(false);
  const [previewUserCosmetics, setPreviewUserCosmetics] = useState<{
    avatarFrame?: string;
    climberTitle?: string;
    nameplateEffect?: string;
    victoryCelebration?: string;
  } | null>(null);
  const [equippingSuit, setEquippingSuit] = useState(false);
  const christmasSeasonActive = useChristmasSeasonActive();
  const [christmasCountdown, setChristmasCountdown] = useState(() =>
    getChristmasPromoCountdown()
  );
  const newYearSeasonActive = useNewYearSeasonActive();
  const [newYearCountdown, setNewYearCountdown] = useState(() =>
    getNewYearSeasonCountdown()
  );
  const [buyingChristmasId, setBuyingChristmasId] = useState<ChristmasCosmeticId | null>(null);
  const [equippingChristmasAvatarId, setEquippingChristmasAvatarId] = useState<string | null>(null);
  const [previewChristmasAvatar, setPreviewChristmasAvatar] = useState<{
    outfit?: string;
    hat?: string;
  } | null>(null);
  const [purchaseSuccess, setPurchaseSuccess] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  const christmasSectionRef = useRef<HTMLElement | null>(null);
  const lastNearChristmasRef = useRef<boolean | null>(null);

  useEffect(() => {
    if (!christmasSeasonActive) {
      lastNearChristmasRef.current = false;
      onChristmasOffersProximityChange?.(false);
      return;
    }

    let rafId = 0;

    const measureProximity = () => {
      rafId = 0;
      const el = christmasSectionRef.current;
      if (!el) {
        if (lastNearChristmasRef.current !== false) {
          lastNearChristmasRef.current = false;
          onChristmasOffersProximityChange?.(false);
        }
        return;
      }
      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight || document.documentElement.clientHeight || 800;
      // Consider the user "near Christmas offers" while a meaningful part of the section is in view
      // (returns cleanly to 10% once they scroll past it or away from it).
      const margin = 80;
      const isNear = rect.bottom > margin && rect.top < viewportH - margin;
      if (lastNearChristmasRef.current !== isNear) {
        lastNearChristmasRef.current = isNear;
        onChristmasOffersProximityChange?.(isNear);
      }
    };

    const scheduleMeasure = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(measureProximity);
    };

    measureProximity();
    // Capture-phase scroll listener catches both window scrolling and nested scroll containers
    window.addEventListener('scroll', scheduleMeasure, { passive: true, capture: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleMeasure, { capture: true });
      window.removeEventListener('resize', scheduleMeasure);
      lastNearChristmasRef.current = false;
      onChristmasOffersProximityChange?.(false);
    };
  }, [christmasSeasonActive, onChristmasOffersProximityChange]);

  useEffect(() => {
    if (!christmasSeasonActive) return;
    setChristmasCountdown(getChristmasPromoCountdown());
    const id = window.setInterval(() => {
      setChristmasCountdown(getChristmasPromoCountdown());
    }, 1000);
    return () => window.clearInterval(id);
  }, [christmasSeasonActive]);

  useEffect(() => {
    if (!newYearSeasonActive) return;
    setNewYearCountdown(getNewYearSeasonCountdown());
    const id = window.setInterval(() => {
      setNewYearCountdown(getNewYearSeasonCountdown());
    }, 1000);
    return () => window.clearInterval(id);
  }, [newYearSeasonActive]);

  const currentCoins =
    typeof profile.coins === 'number' && Number.isFinite(profile.coins)
      ? Math.max(0, Math.round(profile.coins))
      : STARTER_TRAIL_COINS;

  const currentFreezes =
    typeof profile.streakFreezeCount === 'number' && Number.isFinite(profile.streakFreezeCount)
      ? Math.max(0, Math.min(MAX_STREAK_FREEZES, Math.round(profile.streakFreezeCount)))
      : 2;

  const streakDays = profile.streakDays || 0;
  const activeHolidayStreak = getActiveChristmasStreakDays(profile);
  const unlockedCosmetics = Array.isArray(profile.unlockedCosmetics)
    ? profile.unlockedCosmetics
    : [];
  const equippedOwlGear = sanitizeEquippedMascotGear(
    profile.equippedMascotGear,
    unlockedCosmetics
  );
  const displayedPreviewGear =
    previewGearOverride !== null ? previewGearOverride : equippedOwlGear;
  const isPreviewingUnsaved = previewGearOverride !== null;
  const visibleOwlCatalog = [
    ...OWL_COSMETIC_CATALOG,
    ...OWL_CHRISTMAS_COSMETIC_CATALOG.filter((item) => unlockedCosmetics.includes(item.id)),
  ];
  const ownedOwlCount = visibleOwlCatalog.filter((item) =>
    unlockedCosmetics.includes(item.id)
  ).length;
  const resolvedBaseAvatar = resolveAvatarConfig(profile.avatar, uid);
  const previewHolidayAvatarConfig = {
    ...resolvedBaseAvatar,
    ...(previewChristmasAvatar?.outfit ? { outfit: previewChristmasAvatar.outfit } : {}),
    ...(previewChristmasAvatar?.hat ? { hat: previewChristmasAvatar.hat } : {}),
  };
  const equippedAvatarFrame = sanitizeAvatarFrame(profile.avatarFrame, unlockedCosmetics);
  const equippedClimberTitle = sanitizeClimberTitle(profile.climberTitle, unlockedCosmetics);
  const equippedNameplateEffect = sanitizeNameplateEffect(
    profile.nameplateEffect,
    unlockedCosmetics
  );
  const equippedVictoryCelebration = sanitizeVictoryCelebration(
    profile.victoryCelebration,
    unlockedCosmetics
  );
  const previewAvatarFrame =
    previewUserCosmetics?.avatarFrame !== undefined
      ? previewUserCosmetics.avatarFrame
      : equippedAvatarFrame;
  const previewClimberTitle =
    previewUserCosmetics?.climberTitle !== undefined
      ? previewUserCosmetics.climberTitle
      : equippedClimberTitle;
  const previewNameplateEffect =
    previewUserCosmetics?.nameplateEffect !== undefined
      ? previewUserCosmetics.nameplateEffect
      : equippedNameplateEffect;
  const previewVictoryConfetti =
    previewUserCosmetics?.victoryCelebration !== undefined
      ? previewUserCosmetics.victoryCelebration
      : equippedVictoryCelebration;
  const isPreviewingUserFlex = previewUserCosmetics !== null;
  const ownedUserPacksCount = USER_COSMETIC_PACK_CATALOG.filter((pack) =>
    unlockedCosmetics.includes(pack.id)
  ).length;
  const hasNewYearSuit = Boolean(unlockedCosmetics.includes(NEW_YEAR_2027_SUIT_ID));
  const isWearingNewYearSuit = profile.avatar?.outfit === NEW_YEAR_2027_SUIT_ID;
  const newYearUnlocked = isNewYear2027Unlocked();
  const newYearQuestProgress = getNewYearSuitQuestProgress(profile);

  const doubleRationsStatus = useDoubleRationsStatus(profile);
  const compassClueCount = sanitizeCompassClueCount(profile.compassClueCount);
  const weekendAmuletCount = sanitizeWeekendAmuletCount(profile.weekendAmuletCount);
  const weekendShieldActive = isWeekendCurrentlyProtected(profile);

  async function handleBuyPerk(perkId: StudyPerkId) {
    if (buyingPerkId || activatingDoubleRations) return;
    setPurchaseError(null);
    setPurchaseSuccess(null);
    setBuyingPerkId(perkId);
    try {
      const res = await buyStudyPerk(uid, perkId, profile);
      onProfileUpdated?.(res.updatedProfile);
      setPurchaseSuccess(
        res.perk.id === PERK_DOUBLE_RATIONS_ID
          ? `Added 1 Double Rations charge (${res.newCount} held). Activate anytime for 20 minutes of 2x Trail Coins!`
          : res.perk.id === PERK_COMPASS_CLUE_ID
          ? `Added 1 Compass Clue lifeline (${res.newCount} ready). Use up to 1 per quiz to eliminate a wrong option.`
          : `Added 1 Weekend Amulet (${res.newCount} held). Automatically shields Saturday & Sunday streaks!`
      );
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Unable to purchase study perk.');
    } finally {
      setBuyingPerkId(null);
    }
  }

  async function handleActivateDoubleRations() {
    if (buyingPerkId || activatingDoubleRations) return;
    setPurchaseError(null);
    setPurchaseSuccess(null);
    setActivatingDoubleRations(true);
    try {
      const updated = await activateDoubleRations(uid, profile);
      onProfileUpdated?.(updated);
      setPurchaseSuccess(
        'Double Rations activated! Earn 2x Trail Coins across quiz revision for the next 20 minutes (Climb XP stays fair).'
      );
    } catch (err) {
      setPurchaseError(
        err instanceof Error ? err.message : 'Unable to activate Double Rations right now.'
      );
    } finally {
      setActivatingDoubleRations(false);
    }
  }

  async function handleEquipNewYearSuit() {
    if (equippingSuit || !hasNewYearSuit || isWearingNewYearSuit) return;
    setPurchaseError(null);
    setPurchaseSuccess(null);
    setEquippingSuit(true);
    try {
      const nextAvatar = {
        ...resolveAvatarConfig(profile.avatar, uid),
        outfit: NEW_YEAR_2027_SUIT_ID,
      };
      const saved = await updateUserAvatar(uid, nextAvatar, profile);
      const updated = { ...profile, avatar: saved };
      onProfileUpdated?.(updated);
      setPurchaseSuccess('Equipped your 2027 New Year Suit on your scholar avatar!');
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Unable to equip suit right now.');
    } finally {
      setEquippingSuit(false);
    }
  }

  async function handleClaimChristmasItem(cosmeticId: ChristmasCosmeticId) {
    if (buyingChristmasId || equippingChristmasAvatarId || equippingCosmeticId) return;
    setPurchaseError(null);
    setPurchaseSuccess(null);
    setBuyingChristmasId(cosmeticId);
    try {
      const res = await claimChristmasTaskReward(uid, cosmeticId, profile);
      if (res.item.target === 'owl') {
        setPreviewGearOverride(null);
      } else {
        setPreviewChristmasAvatar((prev) => {
          if (!prev) return null;
          const next = { ...prev };
          if (res.item.target === 'avatar_outfit') delete next.outfit;
          if (res.item.target === 'avatar_hat') delete next.hat;
          return Object.keys(next).length > 0 ? next : null;
        });
      }
      setPurchaseSuccess(
        res.item.target === 'owl'
          ? `Claimed & equipped ${res.item.title}! Ollie is spreading holiday cheer.`
          : `Claimed & equipped ${res.item.title} on your scholar avatar!`
      );
      onProfileUpdated?.(res.updatedProfile);
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Unable to claim Christmas reward.');
    } finally {
      setBuyingChristmasId(null);
    }
  }

  async function handleToggleChristmasAvatarPiece(
    target: 'avatar_outfit' | 'avatar_hat',
    itemId: string,
    currentlyEquipped: boolean
  ) {
    if (buyingChristmasId || equippingChristmasAvatarId) return;
    setPurchaseError(null);
    setPurchaseSuccess(null);
    setEquippingChristmasAvatarId(itemId);
    try {
      const base = resolveAvatarConfig(profile.avatar, uid);
      const nextAvatar =
        target === 'avatar_outfit'
          ? { ...base, outfit: currentlyEquipped ? 'blazer' : itemId }
          : { ...base, hat: currentlyEquipped ? 'none' : itemId };
      const saved = await updateUserAvatar(uid, nextAvatar, profile);
      setPreviewChristmasAvatar((prev) => {
        if (!prev) return null;
        const next = { ...prev };
        if (target === 'avatar_outfit') delete next.outfit;
        else delete next.hat;
        return Object.keys(next).length > 0 ? next : null;
      });
      onProfileUpdated?.({ ...profile, avatar: saved });
      setPurchaseSuccess(
        currentlyEquipped
          ? 'Updated your scholar avatar outfit.'
          : 'Equipped your limited Christmas style on your scholar avatar!'
      );
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Unable to update avatar style.');
    } finally {
      setEquippingChristmasAvatarId(null);
    }
  }

  async function handleBuyFreeze(count: 1 | 2) {
    if (purchasing) return;
    setPurchaseError(null);
    setPurchaseSuccess(null);
    setPurchasing(count);

    try {
      const res = await buyStreakFreeze(uid, count, profile);
      setPurchaseSuccess(
        count === 1
          ? 'Refueled! 1 Streak Freeze shield added. Your streak is protected.'
          : 'Fully Refueled! 2 Streak Freeze shields active (Maximum capacity).'
      );
      if (onProfileUpdated) {
        onProfileUpdated(res.updatedProfile);
      }
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Unable to complete purchase.');
    } finally {
      setPurchasing(null);
    }
  }

  function handleTogglePreview(itemId: OwlCosmeticId) {
    setPreviewGearOverride((prev) => {
      const base = prev !== null ? prev : equippedOwlGear;
      return base.includes(itemId)
        ? base.filter((id) => id !== itemId)
        : [...base, itemId];
    });
  }

  async function handleBuyMascotCosmetic(itemId: OwlCosmeticId) {
    if (buyingCosmeticId || equippingCosmeticId) return;
    setPurchaseError(null);
    setPurchaseSuccess(null);
    setBuyingCosmeticId(itemId);
    try {
      const res = await buyMascotCosmetic(uid, itemId, profile);
      setPreviewGearOverride(null);
      setPurchaseSuccess(
        `Unlocked & equipped ${res.item.title}! Ollie is wearing it across your study workspace.`
      );
      onProfileUpdated?.(res.updatedProfile);
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Unable to unlock outfit.');
    } finally {
      setBuyingCosmeticId(null);
    }
  }

  async function handleToggleEquipMascotCosmetic(itemId: OwlCosmeticId, nextEquip: boolean) {
    if (buyingCosmeticId || equippingCosmeticId) return;
    setPurchaseError(null);
    setPurchaseSuccess(null);
    setEquippingCosmeticId(itemId);
    try {
      const updated = await toggleEquipMascotCosmetic(uid, itemId, nextEquip, profile);
      setPreviewGearOverride(null);
      const item = getOwlCosmeticById(itemId);
      setPurchaseSuccess(
        nextEquip
          ? `Equipped ${item?.title || 'outfit'} on Ollie!`
          : `Removed ${item?.title || 'outfit'} from Ollie.`
      );
      onProfileUpdated?.(updated);
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Unable to update Ollie outfit.');
    } finally {
      setEquippingCosmeticId(null);
    }
  }

  async function handleBuyUserPack(packId: UserCosmeticPackId) {
    if (buyingUserPackId || updatingUserPackId) return;
    setPurchaseError(null);
    setPurchaseSuccess(null);
    setBuyingUserPackId(packId);
    try {
      const res = await buyUserCosmeticPack(uid, packId, profile);
      setPreviewUserCosmetics((prev) => {
        if (!prev) return null;
        const next = { ...prev };
        delete next[res.pack.slot];
        return Object.keys(next).length > 0 ? next : null;
      });
      if (packId === 'user_victory_confetti') {
        triggerVictoryCelebration({
          reason: 'shop_preview',
          styleOverride: res.equippedStyle as VictoryConfettiStyle,
          headline: 'Victory Confetti Unlocked!',
          subtitle: 'Golden Stars burst ready for your next 100% score or league promotion.',
        });
      }
      setPurchaseSuccess(
        res.pack.isPublicOnLeaderboard
          ? `Unlocked & equipped ${res.pack.title}! Your style is live on your profile & leaderboard.`
          : `Unlocked & equipped ${res.pack.title}! Plays automatically on 100% quizzes & promotions.`
      );
      onProfileUpdated?.(res.updatedProfile);
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Unable to unlock cosmetic pack.');
    } finally {
      setBuyingUserPackId(null);
    }
  }

  async function handleSelectUserCosmeticStyle(packId: UserCosmeticPackId, styleId: string) {
    if (buyingUserPackId || updatingUserPackId) return;
    setPurchaseError(null);
    setPurchaseSuccess(null);
    setUpdatingUserPackId(packId);
    try {
      const updated = await updateUserCosmeticStyle(uid, packId, styleId, profile);
      setPreviewUserCosmetics((prev) => {
        if (!prev) return null;
        const next = { ...prev };
        const packMeta = USER_COSMETIC_PACK_CATALOG.find((p) => p.id === packId);
        if (packMeta) delete next[packMeta.slot];
        return Object.keys(next).length > 0 ? next : null;
      });
      if (packId === 'user_victory_confetti' && styleId) {
        triggerVictoryCelebration({
          reason: 'shop_preview',
          styleOverride: styleId as VictoryConfettiStyle,
        });
      }
      const packMeta = USER_COSMETIC_PACK_CATALOG.find((p) => p.id === packId);
      const chosenOption = packMeta?.styles.find((s) => s.id === styleId);
      setPurchaseSuccess(
        styleId
          ? `Equipped ${chosenOption?.label || styleId} (${packMeta?.shortTitle || 'Cosmetic'})!`
          : `Unequipped ${packMeta?.shortTitle || 'cosmetic'}.`
      );
      onProfileUpdated?.(updated);
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Unable to update cosmetic style.');
    } finally {
      setUpdatingUserPackId(null);
    }
  }

  function handlePreviewUserStyle(packId: UserCosmeticPackId, styleId: string) {
    const packMeta = USER_COSMETIC_PACK_CATALOG.find((p) => p.id === packId);
    if (!packMeta) return;
    if (packId === 'user_victory_confetti') {
      triggerVictoryCelebration({
        reason: 'shop_preview',
        styleOverride: styleId as VictoryConfettiStyle,
      });
    }
    setPreviewUserCosmetics((prev) => ({
      ...(prev || {}),
      [packMeta.slot]: styleId,
    }));
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 md:py-8 space-y-8 animate-fadeIn">
      {/* Top Header Card */}
      <div
        className={`p-6 sm:p-8 rounded-3xl border transition-all ${
          isNewUi
            ? 'bg-gradient-to-br from-amber-50/70 via-stone-50 to-emerald-50/40 border-stone-200/90 shadow-sm'
            : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100/80 border border-amber-300 text-amber-900 text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              Alpine Trail Supply
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-fredoka text-slate-900 tracking-tight">
              Basecamp Shop
            </h1>
            <p className="text-sm text-slate-600 max-w-xl">
              Spend Trail Coins earned during focused study sessions and quizzes on streak defense
              shields and mountaineer equipment.
            </p>
          </div>

          {/* Balance & Inventory Pill Cards */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
            {/* Trail Coins Card */}
            <div
              className={`flex-1 sm:flex-none flex items-center gap-3 px-4 py-3 rounded-2xl border min-w-[150px] ${
                isNewUi
                  ? 'bg-amber-50/90 border-2 border-b-4 border-amber-300 shadow-2xs'
                  : 'bg-yellow-50 border border-yellow-300'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300 flex items-center justify-center shrink-0">
                <TrailCoinIcon size={24} className="w-6 h-6 shrink-0" />
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase text-amber-800 tracking-wide">
                  {CURRENCY_NAME}
                </div>
                <div className="text-xl sm:text-2xl font-fredoka text-amber-950 font-bold leading-none mt-0.5">
                  {currentCoins.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Streak Freeze Inventory Card */}
            <div
              className={`flex-1 sm:flex-none flex items-center gap-3 px-4 py-3 rounded-2xl border min-w-[170px] ${
                isNewUi
                  ? 'bg-cyan-50/90 border-2 border-b-4 border-cyan-300 shadow-2xs'
                  : 'bg-cyan-50 border border-cyan-300'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-cyan-400/20 border border-cyan-300 flex items-center justify-center shrink-0">
                <SoftFreezeShieldIcon size={24} className="w-6 h-6 shrink-0" />
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase text-cyan-800 tracking-wide flex items-center gap-1">
                  Freeze Shields
                </div>
                <div className="text-xl sm:text-2xl font-fredoka text-cyan-950 font-bold leading-none mt-0.5 flex items-center gap-1.5">
                  <span>{currentFreezes} / {MAX_STREAK_FREEZES}</span>
                  <span className="text-xs font-sans font-normal text-cyan-700">
                    {currentFreezes === 2 ? '(Full)' : currentFreezes === 1 ? '(1 Free)' : '(Empty)'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Feedback alerts */}
        {purchaseSuccess && (
          <div className="mt-5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm flex items-center gap-2.5 animate-fadeIn">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="font-medium">{purchaseSuccess}</span>
          </div>
        )}
        {purchaseError && (
          <div className="mt-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-sm flex items-center gap-2.5 animate-fadeIn">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span className="font-medium">{purchaseError}</span>
          </div>
        )}
      </div>

      {/* Limited-Time Christmas Collection (active every Dec 20–26, hides Dec 27) */}
      {christmasSeasonActive && (
        <section ref={christmasSectionRef} className="space-y-4">
          <ChristmasSectionLightsFrame>
            <div className="space-y-5">
              {/* Booth Header & Live Countdown (adapted per Device Special UI) */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-rose-800 text-xs font-bold uppercase tracking-wider">
                    <Gift className="w-3.5 h-3.5 text-rose-600" />
                    <span>Limited-Time Holiday Collection</span>
                  </div>
                  <h2
                    className={`font-bold text-slate-900 ${
                      isNewUi ? 'font-fredoka' : 'font-display'
                    } ${isTvUi ? 'text-2xl sm:text-3xl' : isMobileUi ? 'text-lg' : 'text-xl sm:text-2xl'}`}
                  >
                    Christmas Holiday Quests &amp; Suits
                  </h2>
                  <p className={`${isTvUi ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'} text-slate-600 max-w-2xl`}>
                    Complete the festive learning tasks below before Dec 27 to earn exclusive Santa, Reindeer, and Elf gear — no Trail Coins required or spent. Active streaks count; Camps, active study minutes (Camps, Flashcards, Quizzes & Mountain Climb, non-AFK), and Chapters track fresh from this update!
                  </p>
                </div>

                <div
                  className={`inline-flex items-center gap-2.5 bg-white/95 border border-rose-200 shadow-xs shrink-0 ${
                    isMobileUi ? 'w-full justify-between px-3.5 py-2 rounded-xl' : 'self-start lg:self-auto px-4 py-2.5 rounded-2xl'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-900 uppercase tracking-wide">
                    <Clock className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Ends Dec 27</span>
                  </span>
                  <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                    {christmasCountdown.formatted} left
                  </span>
                </div>
              </div>

              {/* Live Holiday Quest Counters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-2xl bg-white/95 border border-rose-200/80 px-3.5 py-2.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-rose-800">
                    Active Streak
                  </div>
                  <div className="text-lg font-fredoka font-bold text-slate-900 mt-0.5 tabular-nums">
                    {activeHolidayStreak} {activeHolidayStreak === 1 ? 'day' : 'days'}
                  </div>
                  <div className="text-[11px] text-slate-500">Must be active (0 if broken)</div>
                </div>
                <div className="rounded-2xl bg-white/95 border border-emerald-200/80 px-3.5 py-2.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                    Camps Cleared
                  </div>
                  <div className="text-lg font-fredoka font-bold text-slate-900 mt-0.5 tabular-nums">
                    {Array.isArray(profile.christmasCampsCompleted)
                      ? profile.christmasCampsCompleted.length
                      : 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Counted from update</div>
                </div>
                <div className="rounded-2xl bg-white/95 border border-amber-200/80 px-3.5 py-2.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
                    Active Study Time
                  </div>
                  <div className="text-lg font-fredoka font-bold text-slate-900 mt-0.5 tabular-nums">
                    {getChristmasLearningMinutes(profile)} min
                  </div>
                  <div className="text-[11px] text-slate-500">Camps, Flashcards, Quiz &amp; Climb</div>
                </div>
                <div className="rounded-2xl bg-white/95 border border-sky-200/80 px-3.5 py-2.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-sky-800">
                    Chapters Cleared
                  </div>
                  <div className="text-lg font-fredoka font-bold text-slate-900 mt-0.5 tabular-nums">
                    {Array.isArray(profile.christmasChaptersCompleted)
                      ? profile.christmasChaptersCompleted.length
                      : 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Counted from update</div>
                </div>
              </div>

              {/* Dual Live Holiday Try-On Stage (Avatar + Ollie) */}
              <div
                className={`bg-white/90 border border-emerald-200/90 flex flex-col md:flex-row items-center justify-between shadow-xs ${
                  isMobileUi
                    ? 'p-3.5 rounded-2xl gap-3.5'
                    : isTvUi
                    ? 'p-6 rounded-3xl gap-6'
                    : isNewUi
                    ? 'p-5 rounded-3xl gap-5'
                    : 'p-4 sm:p-5 rounded-2xl gap-5'
                }`}
              >
                <div className="flex items-center gap-4 sm:gap-5">
                  <div className="flex flex-col items-center gap-1">
                    <div
                      className={`rounded-2xl bg-gradient-to-br from-rose-50 via-white to-emerald-50 border border-rose-200 flex items-center justify-center p-1.5 shadow-inner ${
                        isMobileUi ? 'w-20 h-20' : isTvUi ? 'w-28 h-28' : 'w-24 h-24 sm:w-28 sm:h-28'
                      }`}
                    >
                      <UserAvatar
                        avatar={previewHolidayAvatarConfig}
                        frame={equippedAvatarFrame}
                        seed={uid}
                        name={profile.displayName}
                        size={isMobileUi ? 68 : 88}
                        className={`${isMobileUi ? 'w-16 h-16' : 'w-20 h-20 sm:w-24 sm:h-24'} rounded-full`}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600">Scholar Avatar</span>
                  </div>

                  <div className="flex flex-col items-center gap-1">
                    <div
                      className={`rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-sky-50 border border-emerald-200 flex items-center justify-center p-1 shadow-inner ${
                        isMobileUi ? 'w-20 h-20' : isTvUi ? 'w-28 h-28' : 'w-24 h-24 sm:w-28 sm:h-28'
                      }`}
                    >
                      <AnimatedScholarOwl
                        mood="cheering"
                        equippedGear={displayedPreviewGear}
                        sizeClassName={isMobileUi ? 'w-16 h-16' : 'w-20 h-20 sm:w-24 sm:h-24'}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600">Ollie Owl</span>
                  </div>
                </div>

                <div className="flex-1 text-center md:text-left space-y-2 min-w-0">
                  <h3
                    className={`font-bold text-slate-900 ${
                      isNewUi ? 'font-fredoka' : 'font-display'
                    } ${isTvUi ? 'text-xl' : 'text-base sm:text-lg'}`}
                  >
                    Holiday Dressing Room Preview
                  </h3>
                  <p className={`${isTvUi ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'} text-slate-600 leading-relaxed`}>
                    {isTvUi
                      ? 'Select Try On on any outfit, hat, or Ollie accessory with your remote to preview it while you complete Holiday Quests.'
                      : 'Tap Try On on any suit, hat, or Ollie accessory to preview it live while completing your Holiday Quests.'}
                  </p>
                  {(previewChristmasAvatar !== null || previewGearOverride !== null) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewChristmasAvatar(null);
                        setPreviewGearOverride(null);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer transition-colors ${
                        isMobileUi ? 'min-h-[44px] w-full sm:w-auto' : isTvUi ? 'min-h-[46px] text-sm px-4' : 'py-1.5'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Holiday Preview</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 8 Limited-Time Christmas Items Grid */}
              <div
                className={`grid ${
                  isMobileUi
                    ? 'grid-cols-1 gap-3'
                    : isTvUi
                    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'
                }`}
              >
                {CHRISTMAS_SHOP_CATALOG.map((item) => {
                  const isOwned = unlockedCosmetics.includes(item.id);
                  const isOwlItem = item.target === 'owl';
                  const isEquipped = isOwlItem
                    ? equippedOwlGear.includes(item.id as OwlCosmeticId)
                    : item.target === 'avatar_outfit'
                    ? resolvedBaseAvatar.outfit === item.id
                    : resolvedBaseAvatar.hat === item.id;
                  const isInPreview = isOwlItem
                    ? displayedPreviewGear.includes(item.id as OwlCosmeticId)
                    : item.target === 'avatar_outfit'
                    ? previewHolidayAvatarConfig.outfit === item.id
                    : previewHolidayAvatarConfig.hat === item.id;
                  const taskProgress = getChristmasTaskProgress(item, profile);
                  const remainingAmount = Math.max(0, taskProgress.target - taskProgress.current);
                  const isBusy =
                    buyingChristmasId === item.id ||
                    equippingChristmasAvatarId === item.id ||
                    equippingCosmeticId === item.id;

                  const renderSeasonalIcon = () => {
                    switch (item.id) {
                      case 'santa_claus_suit':
                        return <SoftSantaSuitIcon size={34} className="w-8 h-8" />;
                      case 'reindeer_knit_suit':
                        return <SoftReindeerSweaterIcon size={34} className="w-8 h-8" />;
                      case 'santa_hat':
                        return <SoftSantaHatIcon size={34} className="w-8 h-8" />;
                      case 'reindeer_antlers':
                      case 'owl_reindeer_antlers':
                        return <SoftReindeerAntlersIcon size={34} className="w-8 h-8" />;
                      case 'elf_hat':
                        return <SoftElfCapIcon size={34} className="w-8 h-8" />;
                      case 'owl_santa_suit':
                        return <SoftOwlSantaIcon size={34} className="w-8 h-8" />;
                      case 'owl_elf_coat':
                        return <SoftOwlElfIcon size={34} className="w-8 h-8" />;
                    }
                  };

                  return (
                    <div
                      key={item.id}
                      className={`flex flex-col justify-between p-4 border bg-white/95 transition-all shadow-xs hover:shadow-md ${
                        isNewUi || isTvUi ? 'rounded-3xl' : 'rounded-2xl'
                      } ${
                        isEquipped
                          ? 'border-emerald-400 ring-2 ring-emerald-400/20'
                          : isOwned || taskProgress.completed
                          ? 'border-emerald-300'
                          : 'border-rose-200/90 hover:border-rose-300'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-rose-700">
                            {isOwlItem ? 'Ollie' : item.target === 'avatar_outfit' ? 'Suit' : 'Accessory'}
                          </span>
                          {isOwned ? (
                            <span
                              className={`text-xs font-fredoka font-semibold flex items-center gap-1 ${
                                isEquipped ? 'text-emerald-700' : 'text-emerald-600'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>{isEquipped ? 'Equipped' : 'Unlocked'}</span>
                            </span>
                          ) : taskProgress.completed ? (
                            <span className="text-xs font-fredoka font-semibold flex items-center gap-1 text-emerald-700">
                              <Gift className="w-3.5 h-3.5 shrink-0" />
                              <span>Ready to Claim</span>
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wide">
                              Quest Reward
                            </span>
                          )}
                        </div>

                        <div className="flex items-start gap-3">
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-50 to-emerald-50 border border-rose-200/80 flex items-center justify-center shrink-0">
                            {renderSeasonalIcon()}
                          </div>
                          <div className="min-w-0">
                            <h4
                              className={`font-bold text-slate-900 leading-snug ${
                                isNewUi ? 'font-fredoka' : 'font-display'
                              } ${isTvUi ? 'text-base' : 'text-sm'}`}
                            >
                              {item.title}
                            </h4>
                            <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                              {item.description}
                            </p>
                          </div>
                        </div>

                        {/* Quest Task Progress Box */}
                        <div className="rounded-xl bg-rose-50/60 border border-rose-200/70 p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-rose-900 truncate">{item.taskTitle}</span>
                            <span className="font-mono font-bold text-slate-800 shrink-0 tabular-nums">
                              {Math.min(taskProgress.current, taskProgress.target)} / {taskProgress.target} {taskProgress.unit}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-white border border-rose-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                taskProgress.completed || isOwned
                                  ? 'bg-emerald-500'
                                  : 'bg-gradient-to-r from-rose-500 to-amber-500'
                              }`}
                              style={{ width: `${isOwned ? 100 : taskProgress.pct}%` }}
                            />
                          </div>
                          <p className="text-[10px] text-slate-600 leading-snug">
                            {item.taskDescription}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isOwlItem) {
                              handleTogglePreview(item.id as OwlCosmeticId);
                            } else {
                              setPreviewChristmasAvatar((prev) => {
                                const current = prev || {};
                                if (item.target === 'avatar_outfit') {
                                  return current.outfit === item.id
                                    ? { ...current, outfit: undefined }
                                    : { ...current, outfit: item.id };
                                }
                                return current.hat === item.id
                                  ? { ...current, hat: undefined }
                                  : { ...current, hat: item.id };
                              });
                            }
                          }}
                          className={`w-full px-3 rounded-xl font-fredoka text-xs transition-all flex items-center justify-center gap-1.5 border cursor-pointer ${
                            isMobileUi ? 'min-h-[44px]' : isTvUi ? 'min-h-[46px] text-sm' : 'py-1.5'
                          } ${
                            isInPreview
                              ? 'bg-sky-50 border-sky-300 text-sky-900'
                              : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span>{isInPreview ? 'Previewing' : 'Try On'}</span>
                        </button>

                        {isOwned ? (
                          <button
                            type="button"
                            disabled={
                              buyingChristmasId !== null ||
                              equippingChristmasAvatarId !== null ||
                              equippingCosmeticId !== null
                            }
                            onClick={() => {
                              if (item.target === 'owl') {
                                void handleToggleEquipMascotCosmetic(
                                  item.id as OwlCosmeticId,
                                  !isEquipped
                                );
                              } else {
                                void handleToggleChristmasAvatarPiece(
                                  item.target,
                                  item.id,
                                  isEquipped
                                );
                              }
                            }}
                            className={`w-full px-3 rounded-xl font-fredoka text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                              isMobileUi ? 'min-h-[44px]' : isTvUi ? 'min-h-[48px] text-sm' : 'py-2'
                            } ${
                              isEquipped
                                ? 'bg-emerald-50 hover:bg-rose-50 border border-emerald-400 hover:border-rose-300 text-emerald-800 hover:text-rose-800'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : (
                              <Check className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>
                              {isBusy ? 'Updating...' : isEquipped ? 'Equipped · Remove' : 'Equip Now'}
                            </span>
                          </button>
                        ) : (taskProgress.completed || isAdmin) ? (
                          <button
                            type="button"
                            disabled={
                              buyingChristmasId !== null ||
                              equippingChristmasAvatarId !== null ||
                              equippingCosmeticId !== null
                            }
                            onClick={() => void handleClaimChristmasItem(item.id)}
                            className={`w-full px-3 rounded-xl font-fredoka text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer bg-gradient-to-r from-rose-600 to-emerald-600 hover:from-rose-700 hover:to-emerald-700 text-white shadow-xs ${
                              isMobileUi ? 'min-h-[44px]' : isTvUi ? 'min-h-[48px] text-sm' : 'py-2'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : (
                              <Gift className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{isBusy ? 'Claiming...' : isAdmin && !taskProgress.completed ? 'Admin Unlock & Equip' : 'Claim & Equip Free'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className={`w-full px-3 rounded-xl font-fredoka text-xs flex items-center justify-center gap-1.5 bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed ${
                              isMobileUi ? 'min-h-[44px]' : isTvUi ? 'min-h-[48px] text-sm' : 'py-2'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Need {remainingAmount} more {taskProgress.unit}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </ChristmasSectionLightsFrame>
        </section>
      )}

      {/* Limited-Time New Year Suit Quest Booth (active every Jan 1–9, hides Jan 10) */}
      {newYearSeasonActive && (
        <section className="space-y-4">
          <NewYearSectionBuntingFrame>
            <div className="space-y-5">
              {/* Booth Header & Live Countdown */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-amber-800 text-xs font-bold uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>Limited-Time New Year Quest</span>
                  </div>
                  <h2
                    className={`font-bold text-slate-900 ${
                      isNewUi ? 'font-fredoka' : 'font-display'
                    } ${isTvUi ? 'text-2xl sm:text-3xl' : isMobileUi ? 'text-lg' : 'text-xl sm:text-2xl'}`}
                  >
                    New Year 2027 Gala Suit Quest
                  </h2>
                  <p className={`${isTvUi ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'} text-slate-600 max-w-2xl`}>
                    Complete <strong>20 Camps</strong> and earn <strong>1,000 XP</strong> after the New Year update to unlock the exclusive 2027 New Year Suit for free — no Trail Coins required!
                  </p>
                </div>

                <div
                  className={`inline-flex items-center gap-2.5 bg-white/95 border border-amber-200 shadow-xs shrink-0 ${
                    isMobileUi ? 'w-full justify-between px-3.5 py-2 rounded-xl' : 'self-start lg:self-auto px-4 py-2.5 rounded-2xl'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 uppercase tracking-wide">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Ends Jan 10</span>
                  </span>
                  <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                    {newYearCountdown.formatted} left
                  </span>
                </div>
              </div>

              {/* Quest Showcase Card */}
              <div
                className={`rounded-3xl border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5 transition-all ${
                  hasNewYearSuit
                    ? 'border-amber-300 bg-gradient-to-r from-[#0F213B] via-[#173054] to-[#1E3A5F] text-white shadow-md'
                    : 'border-amber-200 bg-white/95 text-slate-900 shadow-xs'
                }`}
              >
                <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                  <div
                    className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 ${
                      hasNewYearSuit
                        ? 'bg-amber-400/15 border border-amber-300/40'
                        : 'bg-amber-50 border border-amber-200'
                    }`}
                  >
                    <SoftNewYear2027SuitIcon size={42} className="w-10 h-10" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={`font-bold font-fredoka text-lg ${hasNewYearSuit ? 'text-white' : 'text-slate-900'}`}>
                        2027 New Year Suit
                      </h3>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                          hasNewYearSuit
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {hasNewYearSuit ? 'UNLOCKED ✓' : 'QUEST ONLY · JAN 1–9'}
                      </span>
                    </div>

                    {/* Two Progress Bars: 20 Camps & 1,000 XP */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className={hasNewYearSuit ? 'text-amber-200' : 'text-slate-700'}>
                            Complete 20 Camps
                          </span>
                          <span className={`font-mono tabular-nums ${hasNewYearSuit ? 'text-emerald-300' : newYearQuestProgress.campsDone ? 'text-emerald-700' : 'text-slate-900'}`}>
                            {Math.min(newYearQuestProgress.campsCurrent, newYearQuestProgress.campsTarget)} / {newYearQuestProgress.campsTarget}
                          </span>
                        </div>
                        <div className={`h-2.5 rounded-full overflow-hidden ${hasNewYearSuit ? 'bg-white/15' : 'bg-slate-200'}`}>
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              newYearQuestProgress.campsDone || hasNewYearSuit
                                ? 'bg-emerald-500'
                                : 'bg-gradient-to-r from-amber-400 to-orange-500'
                            }`}
                            style={{ width: `${hasNewYearSuit ? 100 : newYearQuestProgress.campsPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className={hasNewYearSuit ? 'text-amber-200' : 'text-slate-700'}>
                            Earn 1,000 XP
                          </span>
                          <span className={`font-mono tabular-nums ${hasNewYearSuit ? 'text-emerald-300' : newYearQuestProgress.xpDone ? 'text-emerald-700' : 'text-slate-900'}`}>
                            {Math.min(newYearQuestProgress.xpCurrent, newYearQuestProgress.xpTarget).toLocaleString()} / {newYearQuestProgress.xpTarget.toLocaleString()}
                          </span>
                        </div>
                        <div className={`h-2.5 rounded-full overflow-hidden ${hasNewYearSuit ? 'bg-white/15' : 'bg-slate-200'}`}>
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              newYearQuestProgress.xpDone || hasNewYearSuit
                                ? 'bg-emerald-500'
                                : 'bg-gradient-to-r from-sky-500 to-indigo-600'
                            }`}
                            style={{ width: `${hasNewYearSuit ? 100 : newYearQuestProgress.xpPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {hasNewYearSuit ? (
                    <button
                      type="button"
                      disabled={equippingSuit || isWearingNewYearSuit}
                      onClick={handleEquipNewYearSuit}
                      className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl font-fredoka text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap ${
                        isWearingNewYearSuit
                          ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 cursor-default'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold shadow-xs'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {isWearingNewYearSuit
                          ? 'Equipped on Avatar ✓'
                          : equippingSuit
                          ? 'Equipping...'
                          : 'Equip Suit'}
                      </span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 font-fredoka text-xs font-bold whitespace-nowrap">
                      <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>{newYearQuestProgress.overallPct}% Complete</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </NewYearSectionBuntingFrame>
        </section>
      )}

      {/* Main Feature: Streak Freeze Refuel Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold font-fredoka text-slate-900 flex items-center gap-2">
              <Snowflake className="w-6 h-6 text-cyan-600" />
              Streak Freeze Refuel
            </h2>
            <p className="text-sm text-slate-600">
              Never let a missed day reset your hard-earned streak. Shields trigger automatically.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Inventory Status:</span>
            <div className="flex items-center gap-1.5">
              {[1, 2].map((slot) => {
                const isFilled = currentFreezes >= slot;
                return (
                  <div
                    key={slot}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center border transition-all ${
                      isFilled
                        ? 'bg-cyan-500 border-cyan-600 text-white shadow-xs'
                        : 'bg-slate-100 border-dashed border-slate-300 text-slate-400'
                    }`}
                    title={isFilled ? `Shield #${slot} active` : `Shield #${slot} empty`}
                  >
                    <Snowflake className="w-4 h-4" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Explanatory banner */}
        <div className="p-4 rounded-2xl bg-cyan-50/70 border border-cyan-200 text-cyan-950 text-xs sm:text-sm flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-cyan-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-cyan-950">
              How Streak Freeze Works:
            </p>
            <p className="text-cyan-800 leading-relaxed">
              Whenever you miss a calendar study day, Ollie automatically consumes 1 freeze shield to
              preserve your <strong className="font-semibold text-cyan-950">{streakDays}d streak</strong>.
              You can hold a maximum of 2 freeze shields. They never expire until used.
            </p>
          </div>
        </div>

        {/* Two Purchase Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Option 1: 1 Streak Freeze for 200 Coins */}
          {(() => {
            const cost = STREAK_FREEZE_PRICE_1;
            const isFull = currentFreezes >= MAX_STREAK_FREEZES;
            const canAfford = currentCoins >= cost;
            const canBuy = !isFull && canAfford;

            let buttonLabel = `Purchase for ${cost} Coins`;
            if (isFull) buttonLabel = 'Inventory Full (2/2 Shields)';
            else if (!canAfford) buttonLabel = `Need ${cost - currentCoins} More Coins`;

            return (
              <div
                className={`relative flex flex-col justify-between p-6 rounded-3xl border transition-all ${
                  isNewUi
                    ? 'bg-white border-stone-200 hover:border-cyan-300 shadow-sm hover:shadow-md'
                    : 'bg-white border-slate-200 hover:border-cyan-400 shadow-xs'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-100 text-cyan-900 text-xs font-semibold">
                      <Shield className="w-3.5 h-3.5 text-cyan-700" />
                      Single Shield
                    </span>
                    <div className="flex items-center gap-1.5 font-fredoka text-amber-600 text-lg">
                      <Coins className="w-5 h-5 text-amber-500" />
                      <span>{cost}</span>
                      <span className="text-xs font-sans text-slate-500 font-normal">coins</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-50 to-cyan-100 border border-cyan-200 flex items-center justify-center shrink-0 shadow-inner">
                      <SoftFreezeShieldIcon size={40} className="w-10 h-10" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold font-fredoka text-slate-900">
                        +1 Streak Freeze
                      </h3>
                      <p className="text-xs text-slate-600 leading-snug mt-0.5">
                        Protects your streak for 1 missed study day. Automatically applied when you're away.
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-100 flex items-center justify-between">
                    <span>Resulting capacity:</span>
                    <span className="font-semibold text-slate-700">
                      {Math.min(MAX_STREAK_FREEZES, currentFreezes + 1)} / {MAX_STREAK_FREEZES} shields
                    </span>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={!canBuy || purchasing !== null}
                    onClick={() => handleBuyFreeze(1)}
                    className={`w-full py-3 px-4 rounded-2xl font-fredoka text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      canBuy
                        ? isNewUi
                          ? 'bg-cyan-500 hover:bg-cyan-600 active:translate-y-0.5 border-2 border-b-4 border-cyan-700 text-white shadow-sm'
                          : 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    {purchasing === 1 ? (
                      <Snowflake className="w-4 h-4 animate-spin" />
                    ) : (
                      <Snowflake className="w-4 h-4" />
                    )}
                    <span>{buttonLabel}</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Option 2: 2 Streak Freezes for 400 Coins */}
          {(() => {
            const cost = STREAK_FREEZE_PRICE_2;
            const isFull = currentFreezes >= MAX_STREAK_FREEZES;
            const onlyOneSlot = currentFreezes === 1;
            const canAfford = currentCoins >= cost;
            const canBuy = currentFreezes === 0 && canAfford;

            let buttonLabel = `Full Refuel for ${cost} Coins`;
            if (isFull) buttonLabel = 'Inventory Full (2/2 Shields)';
            else if (onlyOneSlot) buttonLabel = 'Only 1 Slot Open (Choose +1)';
            else if (!canAfford) buttonLabel = `Need ${cost - currentCoins} More Coins`;

            return (
              <div
                className={`relative flex flex-col justify-between p-6 rounded-3xl border transition-all ${
                  isNewUi
                    ? 'bg-white border-stone-200 hover:border-cyan-300 shadow-sm hover:shadow-md'
                    : 'bg-white border-slate-200 hover:border-cyan-400 shadow-xs'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-100 text-indigo-900 text-xs font-semibold">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-700" />
                      Twin Defense Pack
                    </span>
                    <div className="flex items-center gap-1.5 font-fredoka text-amber-600 text-lg">
                      <Coins className="w-5 h-5 text-amber-500" />
                      <span>{cost}</span>
                      <span className="text-xs font-sans text-slate-500 font-normal">coins</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-50 via-cyan-50 to-indigo-100 border border-indigo-200 flex items-center justify-center shrink-0 shadow-inner">
                      <SoftTwinFreezeIcon size={42} className="w-11 h-10" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold font-fredoka text-slate-900">
                        +2 Streak Freezes (Full)
                      </h3>
                      <p className="text-xs text-slate-600 leading-snug mt-0.5">
                        Refuels your entire defense inventory to maximum 2/2 shields. Best value for peace of mind.
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-100 flex items-center justify-between">
                    <span>Resulting capacity:</span>
                    <span className="font-semibold text-slate-700">
                      2 / 2 shields (Maximum)
                    </span>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={!canBuy || purchasing !== null}
                    onClick={() => handleBuyFreeze(2)}
                    className={`w-full py-3 px-4 rounded-2xl font-fredoka text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      canBuy
                        ? isNewUi
                          ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-700 hover:to-cyan-700 active:translate-y-0.5 border-2 border-b-4 border-indigo-800 text-white shadow-sm'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    {purchasing === 2 ? (
                      <Snowflake className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    <span>{buttonLabel}</span>
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      </section>

      {/* Category 1: Snowy Owl Outfits & Gear */}
      <section className="space-y-5 pt-4 border-t border-slate-200/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold font-fredoka text-slate-900 flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-amber-500" />
              1. Snowy Owl Outfits &amp; Gear (Mascot Cosmetics)
            </h2>
            <p className="text-sm text-slate-600">
              Dress Ollie in real expedition gear — unlocked outfits appear live across every study screen.
            </p>
          </div>
          <span className="text-xs font-semibold text-amber-900">
            Wardrobe: {ownedOwlCount} / {visibleOwlCatalog.length} Unlocked
          </span>
        </div>

        {/* Live Ollie Dressing Room Stage */}
        <div
          className={`p-5 sm:p-6 rounded-3xl border flex flex-col sm:flex-row items-center gap-5 sm:gap-7 transition-all ${
            isNewUi
              ? 'bg-gradient-to-br from-[#FAF9F5] via-amber-50/70 to-sky-50/50 border-stone-200 shadow-xs'
              : 'bg-gradient-to-br from-slate-50 via-amber-50/50 to-sky-50/40 border-slate-200'
          }`}
        >
          <div className="relative flex items-center justify-center w-36 h-36 sm:w-40 sm:h-40 rounded-3xl bg-white/90 border border-amber-200/80 shadow-inner shrink-0">
            <AnimatedScholarOwl
              mood="cheering"
              equippedGear={displayedPreviewGear}
              sizeClassName="w-32 h-32 sm:w-36 sm:h-36"
            />
          </div>

          <div className="flex-1 text-center sm:text-left space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
              <h3 className="font-bold font-fredoka text-slate-900 text-lg">
                {isPreviewingUnsaved ? 'Dressing Room Preview' : "Ollie's Active Mountaineer Look"}
              </h3>
              {isPreviewingUnsaved && (
                <button
                  type="button"
                  onClick={() => setPreviewGearOverride(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-stone-50 border border-stone-300 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Equipped</span>
                </button>
              )}
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {displayedPreviewGear.length === 0
                ? 'Ollie is wearing his classic scholar mortarboard, terracotta scarf, and bronze glasses. Tap Try On below to mix and match any pieces!'
                : `Wearing ${displayedPreviewGear
                    .map((id) => getOwlCosmeticById(id)?.shortTitle || id)
                    .join(' + ')}${
                    isPreviewingUnsaved
                      ? ' (Preview only — unlock or equip below to save).'
                      : ' — active across your Mountain Climb and study guides.'
                  }`}
            </p>

            {equippedOwlGear.length > 0 && isPreviewingUnsaved && (
              <p className="text-xs font-medium text-emerald-700">
                Currently saved on Ollie:{' '}
                {equippedOwlGear
                  .map((id) => getOwlCosmeticById(id)?.shortTitle || id)
                  .join(', ')}
              </p>
            )}
          </div>
        </div>

        {/* Real Purchasable & Equippable Mascot Outfit Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {visibleOwlCatalog.map((item) => {
            const isOwned = unlockedCosmetics.includes(item.id);
            const isEquipped = equippedOwlGear.includes(item.id);
            const isInPreview = displayedPreviewGear.includes(item.id);
            const canAfford = currentCoins >= item.price;
            const isBusy =
              buyingCosmeticId === item.id || equippingCosmeticId === item.id;

            const renderItemIcon = () => {
              if (item.id === 'owl_k2_parka') {
                return <SoftParkaIcon size={34} className="w-8 h-8" />;
              }
              if (item.id === 'owl_golden_spectacles') {
                return <SoftSpectaclesIcon size={34} className="w-8 h-8" />;
              }
              if (item.id === 'owl_santa_suit') {
                return <SoftOwlSantaIcon size={34} className="w-8 h-8" />;
              }
              if (item.id === 'owl_reindeer_antlers') {
                return <SoftReindeerAntlersIcon size={34} className="w-8 h-8" />;
              }
              if (item.id === 'owl_elf_coat') {
                return <SoftOwlElfIcon size={34} className="w-8 h-8" />;
              }
              return <SoftScarfIcon size={34} className="w-8 h-8" />;
            };

            return (
              <div
                key={item.id}
                className={`relative flex flex-col justify-between p-5 sm:p-6 rounded-3xl border transition-all ${
                  isEquipped
                    ? 'bg-gradient-to-b from-amber-50/60 via-white to-white border-amber-400 shadow-sm'
                    : isOwned
                    ? 'bg-white border-emerald-300 shadow-xs'
                    : isNewUi
                    ? 'bg-white border-stone-200 hover:border-amber-300 shadow-sm hover:shadow-md'
                    : 'bg-white border-slate-200 hover:border-amber-400 shadow-xs'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                      {item.slotLabel}
                    </span>
                    {isOwned ? (
                      <span
                        className={`text-xs font-fredoka font-semibold flex items-center gap-1 ${
                          isEquipped ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{isEquipped ? 'Equipped' : 'Owned'}</span>
                      </span>
                    ) : (
                      <div className="flex items-center gap-1 font-fredoka text-amber-700 text-base">
                        <TrailCoinIcon size={18} className="w-4 h-4 shrink-0" />
                        <span>{item.price}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-14 h-14 rounded-2xl border flex items-center justify-center shrink-0 shadow-inner ${
                        isEquipped
                          ? 'bg-amber-100 border-amber-300'
                          : 'bg-amber-50 border-amber-200'
                      }`}
                    >
                      {renderItemIcon()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold font-fredoka text-slate-900 text-base leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleTogglePreview(item.id)}
                    className={`w-full min-h-[40px] py-2 px-3 rounded-xl font-fredoka text-xs transition-all flex items-center justify-center gap-1.5 border cursor-pointer whitespace-nowrap ${
                      isInPreview && isPreviewingUnsaved
                        ? 'bg-sky-50 border-sky-300 text-sky-900'
                        : 'bg-stone-50 hover:bg-stone-100 border-stone-200 text-slate-700'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isInPreview
                        ? isPreviewingUnsaved
                          ? 'Hide from Preview'
                          : 'Visible on Ollie'
                        : 'Try On Ollie'}
                    </span>
                  </button>

                  {isOwned ? (
                    <button
                      type="button"
                      disabled={buyingCosmeticId !== null || equippingCosmeticId !== null}
                      onClick={() => handleToggleEquipMascotCosmetic(item.id, !isEquipped)}
                      className={`w-full min-h-[44px] py-2.5 px-4 rounded-2xl font-fredoka text-sm transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                        isEquipped
                          ? 'bg-emerald-50 hover:bg-rose-50 border-2 border-emerald-400 hover:border-rose-300 text-emerald-800 hover:text-rose-800'
                          : isNewUi
                          ? 'bg-amber-500 hover:bg-amber-600 active:translate-y-0.5 border-2 border-b-4 border-amber-700 text-white shadow-xs'
                          : 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <Check className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {isBusy
                          ? 'Updating...'
                          : isEquipped
                          ? 'Equipped · Take Off'
                          : 'Equip on Ollie'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford || buyingCosmeticId !== null || equippingCosmeticId !== null}
                      onClick={() => handleBuyMascotCosmetic(item.id)}
                      className={`w-full min-h-[44px] py-2.5 px-4 rounded-2xl font-fredoka text-sm transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                        canAfford
                          ? isNewUi
                            ? 'bg-amber-500 hover:bg-amber-600 active:translate-y-0.5 border-2 border-b-4 border-amber-700 text-white shadow-sm'
                            : 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <TrailCoinIcon size={16} className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {isBusy
                          ? 'Unlocking...'
                          : canAfford
                          ? `Unlock for ${item.price} Coins`
                          : `Need ${item.price - currentCoins} More Coins`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Category 2: User Cosmetics */}
      <section className="space-y-5 pt-4 border-t border-slate-200/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold font-fredoka text-slate-900 flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-indigo-500" />
              2. User Cosmetics (Profile &amp; Leaderboard Flexes)
            </h2>
            <p className="text-sm text-slate-600">
              Customize your avatar frame, climber title, leaderboard nameplate FX, and victory celebrations.
            </p>
          </div>
          <span className="text-xs font-semibold text-indigo-900">
            Flexes: {ownedUserPacksCount} / {USER_COSMETIC_PACK_CATALOG.length} Packs Unlocked
          </span>
        </div>

        {/* Live Leaderboard & Profile Flex Preview Stage */}
        <div
          className={`p-5 sm:p-6 rounded-3xl border space-y-4 transition-all ${
            isNewUi
              ? 'bg-gradient-to-br from-[#FAF9F5] via-indigo-50/45 to-amber-50/45 border-stone-200 shadow-xs'
              : 'bg-gradient-to-br from-slate-50 via-indigo-50/35 to-white border-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold font-fredoka text-slate-900 text-base sm:text-lg">
                {isPreviewingUserFlex
                  ? 'Live Leaderboard Flex Preview'
                  : 'Your Active Leaderboard & Profile Look'}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {isPreviewingUserFlex
                  ? 'Previewing unowned/unsaved styles below — unlock or select to save across the leagues.'
                  : 'Other climbers see your equipped frame, title, and nameplate effect in Ranks.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerVictoryCelebration({
                    reason: 'shop_preview',
                    styleOverride:
                      (previewVictoryConfetti as VictoryConfettiStyle) || 'golden_stars',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Test{' '}
                  {getVictoryConfettiOption(previewVictoryConfetti)?.label || 'Victory Confetti'}
                </span>
              </button>
              {isPreviewingUserFlex && (
                <button
                  type="button"
                  onClick={() => setPreviewUserCosmetics(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-stone-50 border border-stone-300 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Reset Preview</span>
                </button>
              )}
            </div>
          </div>

          {/* Live Simulated Leaderboard Row */}
          <div
            className={`relative overflow-hidden rounded-2xl border border-slate-200/90 px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-2xs ${
              getNameplateRowClass(previewNameplateEffect) || 'bg-white'
            }`}
          >
            <NameplateEffectOverlay effect={previewNameplateEffect} />
            <div className="relative z-10 flex items-center gap-3.5 min-w-0">
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-amber-100 text-amber-900 border border-amber-300/80 shrink-0">
                #1
              </span>
              <UserAvatar
                avatar={profile.avatar}
                frame={previewAvatarFrame}
                seed={uid}
                name={profile.displayName}
                size={42}
                className="w-11 h-11 rounded-full border border-slate-200 shadow-2xs shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900 truncate max-w-[200px] text-sm sm:text-base">
                    {profile.displayName}
                  </span>
                  <ClimberTitleTag titleStyle={previewClimberTitle} compact />
                  <span className="text-[10px] font-sans font-bold text-emerald-800 bg-emerald-100/90 px-1.5 py-0.5 rounded-md">
                    You
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {getLeagueById(normalizeLeagueId(profile.leagueId)).name} · Lv.{profile.level} ·{' '}
                  {streakDays}d streak
                </p>
              </div>
            </div>
            <div className="relative z-10 flex items-center gap-4 text-right font-mono tabular-nums text-xs">
              <div>
                <div className="text-[10px] uppercase text-slate-500 font-semibold">Frame</div>
                <div className="font-semibold text-slate-800">
                  {getAvatarFrameOption(previewAvatarFrame)?.label || 'Classic'}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-500 font-semibold">Nameplate</div>
                <div className="font-semibold text-slate-800">
                  {getNameplateEffectOption(previewNameplateEffect)?.label || 'Standard'}
                </div>
              </div>
              <div className="font-bold text-emerald-700 text-sm">
                {(profile.leagueXp ?? profile.totalXp ?? 0).toLocaleString()} XP
              </div>
            </div>
          </div>
        </div>

        {/* Special Event Outfit Card: 2027 New Year Suit */}
        <div
          className={`p-5 rounded-3xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
            hasNewYearSuit
              ? 'border-amber-300 bg-gradient-to-r from-slate-900 via-[#101C33] to-emerald-950 text-white shadow-md'
              : 'border-dashed border-amber-300 bg-amber-50/50 text-slate-900'
          }`}
        >
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                hasNewYearSuit
                  ? 'bg-amber-400/15 border border-amber-300/40'
                  : 'bg-amber-100/80 border border-amber-200'
              }`}
            >
              <SoftNewYear2027SuitIcon size={36} className="w-9 h-9" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4
                  className={`font-bold font-fredoka text-base ${
                    hasNewYearSuit ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  2027 New Year Suit
                </h4>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                    hasNewYearSuit
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-amber-200/80 text-amber-900'
                  }`}
                >
                  NEW YEAR 2027 EDITION
                </span>
              </div>
              <p
                className={`text-xs mt-1 leading-relaxed ${
                  hasNewYearSuit ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                {hasNewYearSuit
                  ? 'Complete festive New Year 2027 gala outfit printed with "2027" — unlocked in your User Cosmetics inventory!'
                  : 'Complete festive outfit printed with "2027". Earn it for free via the New Year Quest (20 Camps + 1,000 XP, Jan 1–9) — never sold for coins!'}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            {hasNewYearSuit ? (
              <button
                type="button"
                disabled={equippingSuit || isWearingNewYearSuit}
                onClick={handleEquipNewYearSuit}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl font-fredoka text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap ${
                  isWearingNewYearSuit
                    ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 cursor-default'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold shadow-xs'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isWearingNewYearSuit
                    ? 'Equipped on Avatar ✓'
                    : equippingSuit
                    ? 'Equipping...'
                    : 'Equip Suit'}
                </span>
              </button>
            ) : newYearSeasonActive ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-amber-200 text-xs font-fredoka text-amber-900 whitespace-nowrap">
                <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Quest: {newYearQuestProgress.campsCurrent}/20 Camps · {newYearQuestProgress.xpCurrent.toLocaleString()}/1,000 XP</span>
              </span>
            ) : newYearUnlocked && !profile.newYear2027Claimed && onOpenNewYearCelebration ? (
              <button
                type="button"
                onClick={onOpenNewYearCelebration}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-fredoka font-bold text-xs sm:text-sm shadow-xs transition-all cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Claim New Year Coins</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-amber-200 text-xs font-fredoka text-amber-800 whitespace-nowrap">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Jan 1–9 Quest</span>
              </span>
            )}
          </div>
        </div>

        {/* 4 Real Purchasable & Customizable User Cosmetic Packs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {USER_COSMETIC_PACK_CATALOG.map((pack) => {
            const isOwned = unlockedCosmetics.includes(pack.id);
            const activeEquippedStyle =
              pack.slot === 'avatarFrame'
                ? equippedAvatarFrame
                : pack.slot === 'climberTitle'
                ? equippedClimberTitle
                : pack.slot === 'nameplateEffect'
                ? equippedNameplateEffect
                : equippedVictoryCelebration;
            const previewedStyle =
              pack.slot === 'avatarFrame'
                ? previewAvatarFrame
                : pack.slot === 'climberTitle'
                ? previewClimberTitle
                : pack.slot === 'nameplateEffect'
                ? previewNameplateEffect
                : previewVictoryConfetti;
            const hasActiveEquipped = Boolean(activeEquippedStyle);
            const canAfford = currentCoins >= pack.price;
            const isBusy = buyingUserPackId === pack.id || updatingUserPackId === pack.id;

            const renderPackIcon = () => {
              if (pack.id === 'user_avatar_frames') {
                return <SoftAvatarFrameIcon size={32} className="w-8 h-8" />;
              }
              if (pack.id === 'user_climber_titles') {
                return <SoftClimberBadgeIcon size={32} className="w-8 h-8" />;
              }
              if (pack.id === 'user_nameplate_effects') {
                return <SoftNameplateIcon size={32} className="w-8 h-8" />;
              }
              return <SoftConfettiIcon size={32} className="w-8 h-8" />;
            };

            const activeLabel =
              pack.styles.find((s) => s.id === activeEquippedStyle)?.label || '';

            return (
              <div
                key={pack.id}
                className={`relative flex flex-col justify-between p-5 sm:p-6 rounded-3xl border transition-all ${
                  hasActiveEquipped
                    ? 'bg-gradient-to-b from-indigo-50/55 via-white to-white border-indigo-400 shadow-sm'
                    : isOwned
                    ? 'bg-white border-emerald-300 shadow-xs'
                    : isNewUi
                    ? 'bg-white border-stone-200 hover:border-indigo-300 shadow-sm hover:shadow-md'
                    : 'bg-white border-slate-200 hover:border-indigo-400 shadow-xs'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-indigo-800">
                      {pack.slotLabel}
                    </span>
                    {isOwned ? (
                      <span
                        className={`text-xs font-fredoka font-semibold flex items-center gap-1 ${
                          hasActiveEquipped ? 'text-indigo-700' : 'text-emerald-700'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          {hasActiveEquipped ? `Active: ${activeLabel}` : 'Owned · Off'}
                        </span>
                      </span>
                    ) : (
                      <div className="flex items-center gap-1 font-fredoka text-amber-700 text-base">
                        <TrailCoinIcon size={18} className="w-4 h-4 shrink-0" />
                        <span>{pack.price}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-14 h-14 rounded-2xl border flex items-center justify-center shrink-0 shadow-inner ${
                        hasActiveEquipped
                          ? 'bg-indigo-100 border-indigo-300'
                          : 'bg-indigo-50 border-indigo-200'
                      }`}
                    >
                      {renderPackIcon()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold font-fredoka text-slate-900 text-base leading-snug">
                        {pack.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {pack.description}
                      </p>
                    </div>
                  </div>

                  {/* Selectable Style Options */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                      <span>{isOwned ? 'Choose Active Style:' : 'Tap any style to Preview:'}</span>
                      {pack.id === 'user_climber_titles' && isOwned && (
                        <span>
                          {getClimberTitleOption(activeEquippedStyle)?.label || 'None equipped'}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {pack.styles.map((opt) => {
                        const isEquippedStyle = isOwned && activeEquippedStyle === opt.id;
                        const isPreviewSelected = !isOwned && previewedStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={buyingUserPackId !== null || updatingUserPackId !== null}
                            onClick={() => {
                              if (isOwned) {
                                void handleSelectUserCosmeticStyle(pack.id, opt.id);
                              } else {
                                handlePreviewUserStyle(pack.id, opt.id);
                              }
                            }}
                            title={opt.tagline}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                              isEquippedStyle
                                ? 'bg-indigo-600 border-indigo-700 text-white shadow-2xs'
                                : isPreviewSelected
                                ? 'bg-sky-50 border-sky-400 text-sky-900 ring-1 ring-sky-300'
                                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                            }`}
                          >
                            {isEquippedStyle ? (
                              <Check className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: opt.accentColor }}
                              />
                            )}
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                  {isOwned ? (
                    <>
                      {pack.id === 'user_victory_confetti' && (
                        <button
                          type="button"
                          onClick={() =>
                            triggerVictoryCelebration({
                              reason: 'shop_preview',
                              styleOverride:
                                (activeEquippedStyle as VictoryConfettiStyle) ||
                                (getDefaultStyleForPack(pack.id) as VictoryConfettiStyle),
                            })
                          }
                          className="flex-1 min-h-[42px] py-2 px-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-fredoka text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Sparkles className="w-4 h-4 shrink-0" />
                          <span>Play Burst</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={buyingUserPackId !== null || updatingUserPackId !== null}
                        onClick={() =>
                          handleSelectUserCosmeticStyle(
                            pack.id,
                            hasActiveEquipped ? '' : getDefaultStyleForPack(pack.id)
                          )
                        }
                        className={`flex-1 min-h-[42px] py-2 px-4 rounded-2xl font-fredoka text-xs sm:text-sm transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                          hasActiveEquipped
                            ? 'bg-emerald-50 hover:bg-rose-50 border-2 border-emerald-400 hover:border-rose-300 text-emerald-800 hover:text-rose-800'
                            : isNewUi
                            ? 'bg-indigo-600 hover:bg-indigo-700 active:translate-y-0.5 border-2 border-b-4 border-indigo-800 text-white shadow-xs'
                            : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        ) : (
                          <Check className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {isBusy
                            ? 'Updating...'
                            : hasActiveEquipped
                            ? 'Unequip'
                            : `Equip ${pack.shortTitle}`}
                        </span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          handlePreviewUserStyle(
                            pack.id,
                            previewedStyle || getDefaultStyleForPack(pack.id)
                          )
                        }
                        className="min-h-[44px] py-2.5 px-3.5 rounded-2xl bg-stone-50 hover:bg-stone-100 border border-stone-200 text-slate-700 font-fredoka text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Eye className="w-4 h-4 shrink-0" />
                        <span>{pack.id === 'user_victory_confetti' ? 'Test Burst' : 'Preview'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canAfford || buyingUserPackId !== null || updatingUserPackId !== null}
                        onClick={() => handleBuyUserPack(pack.id)}
                        className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-2xl font-fredoka text-sm transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                          canAfford
                            ? isNewUi
                              ? 'bg-indigo-600 hover:bg-indigo-700 active:translate-y-0.5 border-2 border-b-4 border-indigo-800 text-white shadow-sm'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        ) : (
                          <TrailCoinIcon size={16} className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {isBusy
                            ? 'Unlocking...'
                            : canAfford
                            ? `Unlock for ${pack.price} Coins`
                            : `Need ${pack.price - currentCoins} More Coins`}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Category 3: Study & Revision Perks */}
      <section className="space-y-4 pt-4 border-t border-slate-200/80">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold font-fredoka text-slate-900 flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-emerald-500" />
              3. Study &amp; Revision Perks (Zero League XP Advantage)
            </h2>
            <p className="text-sm text-slate-600">
              Helpful study tools and coin multipliers that never alter competitive Climb XP or League ranks.
            </p>
          </div>
          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap">
            Fair Play · 0 XP Boost
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {STUDY_PERK_CATALOG.map((perk) => {
            const isDoubleRations = perk.id === PERK_DOUBLE_RATIONS_ID;
            const isCompassClue = perk.id === PERK_COMPASS_CLUE_ID;
            const isWeekendAmulet = perk.id === PERK_WEEKEND_AMULET_ID;

            const heldCount = isDoubleRations
              ? doubleRationsStatus.charges
              : isCompassClue
              ? compassClueCount
              : weekendAmuletCount;
            const isAtCap = heldCount >= perk.maxHeld;
            const canAfford = currentCoins >= perk.price;
            const isBuying = buyingPerkId === perk.id;

            const iconNode = isDoubleRations ? (
              <SoftDoubleCoinsIcon size={32} className="w-8 h-8" />
            ) : isCompassClue ? (
              <SoftCompassClueIcon size={32} className="w-8 h-8" />
            ) : (
              <SoftAmuletShieldIcon size={32} className="w-8 h-8" />
            );

            return (
              <div
                key={perk.id}
                className={`p-5 sm:p-6 flex flex-col justify-between space-y-5 transition-all ${
                  isDoubleRations && doubleRationsStatus.isActive
                    ? isNewUi
                      ? 'bg-emerald-50/75 border-2 border-b-4 border-emerald-400 rounded-3xl shadow-sm'
                      : 'bg-emerald-50/70 border-2 border-emerald-400 rounded-2xl shadow-sm'
                    : isNewUi
                    ? 'bg-white border-2 border-b-4 border-stone-200 rounded-3xl shadow-sm'
                    : 'bg-white border border-slate-200 rounded-2xl shadow-xs'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shadow-2xs shrink-0">
                      {iconNode}
                    </div>
                    <div className="flex flex-col items-end gap-1.5 text-right">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100/90 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                        {heldCount}/{perk.maxHeld} Held
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                        {perk.ruleBadge}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold font-fredoka text-slate-900 text-lg leading-snug">
                      {perk.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                      {perk.description}
                    </p>
                  </div>

                  {isDoubleRations && (
                    <div
                      className={`p-3 rounded-2xl border text-xs flex items-center justify-between gap-2 ${
                        doubleRationsStatus.isActive
                          ? 'bg-emerald-100/80 border-emerald-300 text-emerald-950 font-semibold'
                          : 'bg-stone-50 border-stone-200 text-slate-600'
                      }`}
                    >
                      <span>
                        {doubleRationsStatus.isActive
                          ? `2x Trail Coins Active · ${doubleRationsStatus.remainingLabel} left`
                          : heldCount > 0
                          ? 'Ready to activate for 20 minutes of quiz revision.'
                          : 'Buy a charge, then activate before a quiz session.'}
                      </span>
                    </div>
                  )}

                  {isCompassClue && (
                    <div className="p-3 rounded-2xl bg-stone-50 border border-stone-200 text-xs text-slate-600 flex items-center justify-between gap-2">
                      <span>Use inside Practice Quiz, Climb Quiz, or Quiz Arena solo play.</span>
                    </div>
                  )}

                  {isWeekendAmulet && (
                    <div
                      className={`p-3 rounded-2xl border text-xs flex items-center justify-between gap-2 ${
                        weekendShieldActive
                          ? 'bg-teal-50 border-teal-200 text-teal-900 font-semibold'
                          : 'bg-stone-50 border-stone-200 text-slate-600'
                      }`}
                    >
                      <span>
                        {weekendShieldActive
                          ? 'This weekend (Sat & Sun) is shielded automatically.'
                          : heldCount > 0
                          ? 'Auto-activates if you miss Saturday or Sunday.'
                          : 'Protects both Saturday and Sunday per amulet.'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-stone-100 flex flex-col gap-2.5">
                  {isDoubleRations && heldCount > 0 && !doubleRationsStatus.isActive && (
                    <button
                      type="button"
                      disabled={activatingDoubleRations || buyingPerkId !== null}
                      onClick={handleActivateDoubleRations}
                      className={`w-full min-h-[42px] py-2 px-4 rounded-2xl font-fredoka text-sm transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                        isNewUi
                          ? 'bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 border-2 border-b-4 border-amber-600 text-amber-950 shadow-xs'
                          : 'bg-amber-400 hover:bg-amber-300 text-amber-950 font-semibold'
                      }`}
                    >
                      {activatingDoubleRations ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <Sparkles className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {activatingDoubleRations ? 'Activating...' : 'Activate 20m 2x Boost'}
                      </span>
                    </button>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={isAtCap || !canAfford || buyingPerkId !== null || activatingDoubleRations}
                      onClick={() => handleBuyPerk(perk.id)}
                      className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-2xl font-fredoka text-sm transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                        isAtCap
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                          : canAfford
                          ? isNewUi
                            ? 'bg-emerald-600 hover:bg-emerald-700 active:translate-y-0.5 border-2 border-b-4 border-emerald-800 text-white shadow-sm'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                      }`}
                    >
                      {isBuying ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : isAtCap ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <TrailCoinIcon size={16} className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {isBuying
                          ? 'Purchasing...'
                          : isAtCap
                          ? `Max Capacity (${perk.maxHeld}/${perk.maxHeld})`
                          : canAfford
                          ? `Buy for ${perk.price} Coins`
                          : `Need ${perk.price - currentCoins} More Coins`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Category 4: App Themes & Study Packet Styles */}
      <section className="space-y-4 pt-4 border-t border-slate-200/80">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold font-fredoka text-slate-900 flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-purple-500" />
              4. App Themes & Study Packet Styles
            </h2>
            <p className="text-sm text-slate-600">
              Personalize your Alpinova™ workspace aesthetic and PDF study packets.
            </p>
          </div>
          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-purple-100 text-purple-800 border border-purple-300">
            Coming Soon
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-3xl border border-dashed border-stone-300 bg-stone-50/60 flex flex-col justify-between space-y-4 relative opacity-90">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-purple-100/70 border border-purple-200/80 flex items-center justify-center shadow-2xs">
                <SoftMidnightThemeIcon size={30} className="w-7 h-7" />
              </div>
              <div>
                <h4 className="font-bold font-fredoka text-slate-800 text-base">
                  Midnight K2 Dark Theme
                </h4>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Unlocks a deep slate-and-aurora dark mode across the entire Alpinova™ app.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-stone-200/60 flex items-center justify-between">
              <span className="text-xs font-fredoka text-purple-700 font-medium flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" /> Coming Soon
              </span>
              <span className="text-xs font-fredoka text-purple-900">600 Coins</span>
            </div>
          </div>

          <div className="p-5 rounded-3xl border border-dashed border-stone-300 bg-stone-50/60 flex flex-col justify-between space-y-4 relative opacity-90">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-purple-100/70 border border-purple-200/80 flex items-center justify-center shadow-2xs">
                <SoftAuroraBannerIcon size={30} className="w-7 h-7" />
              </div>
              <div>
                <h4 className="font-bold font-fredoka text-slate-800 text-base">
                  Aurora League Banner
                </h4>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Adds an animated northern-lights border around your profile card in the 11 Leagues.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-stone-200/60 flex items-center justify-between">
              <span className="text-xs font-fredoka text-purple-700 font-medium flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" /> Coming Soon
              </span>
              <span className="text-xs font-fredoka text-purple-900">800 Coins</span>
            </div>
          </div>

          <div className="p-5 rounded-3xl border border-dashed border-stone-300 bg-stone-50/60 flex flex-col justify-between space-y-4 relative opacity-90">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-purple-100/70 border border-purple-200/80 flex items-center justify-center shadow-2xs">
                <SoftPdfCoverIcon size={30} className="w-7 h-7" />
              </div>
              <div>
                <h4 className="font-bold font-fredoka text-slate-800 text-base">
                  Royal Navy PDF Cover Theme
                </h4>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Unlocks an alternate dark-navy academic header style for generated study PDFs.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-stone-200/60 flex items-center justify-between">
              <span className="text-xs font-fredoka text-purple-700 font-medium flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" /> Coming Soon
              </span>
              <span className="text-xs font-fredoka text-purple-900">400 Coins</span>
            </div>
          </div>
        </div>
      </section>

      {/* Coin Earning Tips */}
      <section
        className={`p-5 sm:p-6 rounded-3xl border ${
          isNewUi ? 'bg-amber-50/50 border-amber-200/70' : 'bg-yellow-50/70 border-yellow-200'
        }`}
      >
        <div className="flex items-center gap-2 mb-3">
          <HelpCircle className="w-5 h-5 text-amber-700" />
          <h3 className="font-bold font-fredoka text-slate-900 text-base">
            How to Earn More Trail Coins
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm text-slate-700">
          <div className="p-3 bg-white/80 rounded-2xl border border-amber-200/60 flex items-start gap-2.5">
            <SoftLibraryIcon size={20} className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-900 block mb-0.5">Complete Lessons</span>
              Earn up to <strong>+50 Coins</strong> for completing new gamified slides and concept climbs.
            </div>
          </div>
          <div className="p-3 bg-white/80 rounded-2xl border border-amber-200/60 flex items-start gap-2.5">
            <FlashcardDeckIcon size={20} className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-900 block mb-0.5">Spaced Repetition</span>
              Review due flashcards daily to earn <strong>+5 Coins</strong> per mastered card.
            </div>
          </div>
          <div className="p-3 bg-white/80 rounded-2xl border border-amber-200/60 flex items-start gap-2.5">
            <SoftQuizIcon size={20} className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-900 block mb-0.5">Steady Focus</span>
              Finishing chapter quizzes without tab switching yields bonus focus coin rewards.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
