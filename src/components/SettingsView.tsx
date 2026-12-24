import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Coins,
  Copy,
  Crown,
  Flame,
  Layers,
  Loader2,
  LogOut,
  Palette,
  Settings,
  Target,
  Tv,
  Building,
  Globe,
  GraduationCap,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  Trophy,
  ShieldCheck,
  User as UserIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { isAdminUser } from '../lib/admin';
import { APP_VERSION_LABEL } from '../lib/version';
import {
  BANNER_COLOR_KEYS,
  BANNER_COLOR_STYLES,
  BannerColorKey,
  CornerBannerPreset,
  resetCustomBannerPresets,
  sanitizeBannerText,
  saveCustomBannerPresets,
  useCornerBannerPresets,
} from '../lib/cornerBanners';
import { formatUserError } from '../lib/errorMessages';
import { CURRENCY_NAME, STARTER_TRAIL_COINS } from '../lib/focusCoins';
import { getLeagueById, normalizeLeagueId } from '../lib/leagues';
import { Monitor, Music, PauseCircle, ShoppingBag, Smartphone } from 'lucide-react';
import {
  setAmbientMusicPreferences,
  useAmbientMusicPreferences,
} from '../lib/ambientMusicPrefs';
import {
  DeviceDisplayPreference,
  setStoredDevicePreference,
  useDeviceDisplayMode,
} from '../lib/deviceMode';
import {
  PerformancePreference,
  usePerformanceMode,
} from '../lib/performanceMode';
import {
  setStoredTvTextScale,
  TV_TEXT_SCALE_OPTIONS,
  TvTextScale,
  useTvTextScale,
} from '../lib/tvMode';
import { isQuizSoundMuted, setQuizSoundMuted } from '../lib/quizAudio';
import { computeLevel } from '../lib/streak';
import { getAutoSpeakPreference, setAutoSpeakPreference } from '../lib/tts';
import { AppUiTheme, getStoredUiTheme, setStoredUiTheme, useUiTheme } from '../lib/uiTheme';
import {
  sanitizeAvatarFrame,
  sanitizeClimberTitle,
  sanitizeNameplateEffect,
} from '../lib/userCosmetics';
import {
  AcademicProfileUpdate,
  CloudProgressRecoveryScan,
  deleteEntireAccount,
  restoreUserProgressStats,
  scanCloudProgressForRecovery,
  updateAcademicProfile,
  updateDisplayName,
  updateUserAvatar,
} from '../services/firestoreService';
import { AvatarConfig, UserProfile } from '../types/study';
import { AdminAiKeyCard } from './AdminAiKeyCard';
import { AlpinovaTiersModal } from './AlpinovaTiersModal';
import { AvatarCustomizer } from './AvatarCustomizer';
import { DiagonalCornerBanner } from './DiagonalCornerBanner';
import { FinalsWinnerBadge, LeagueEmblemIcon } from './LeagueIcons';
import {
  FlashcardDeckIcon,
  TrailCoinIcon,
  XpGemIcon,
} from './SoftCurrencyIcons';
import { StreakFlameIcon } from './StreakFlameIcon';
import { UserAvatar } from './UserAvatar';
import {
  ClimberTitleTag,
  getNameplateCardAccentClass,
  NameplateEffectOverlay,
} from './UserCosmeticsEffects';

interface SettingsViewProps {
  user: User;
  profile: UserProfile;
  coursesCount: number;
  flashcardsCount: number;
  onUpdateDailyGoal: (goalXp: number) => Promise<void>;
  onUpdateAcademicProfile?: (updates: AcademicProfileUpdate) => Promise<void>;
  onOpenTransfer: () => void;
  onOpenAdminQuotas?: () => void;
  onProfileRestored?: (profile: UserProfile) => void;
  onSignOut: () => Promise<void>;
}

const DAILY_GOAL_PRESETS = [50, 100, 200, 300];
const SHOW_ACCOUNT_BACKUP_OPTION = false;

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  profile,
  coursesCount,
  flashcardsCount,
  onUpdateDailyGoal,
  onUpdateAcademicProfile,
  onOpenTransfer,
  onOpenAdminQuotas,
  onProfileRestored,
  onSignOut,
}) => {
  const isAdmin = isAdminUser(user);
  const activeAvatarFrame = sanitizeAvatarFrame(profile.avatarFrame, profile.unlockedCosmetics);
  const activeClimberTitle = sanitizeClimberTitle(profile.climberTitle, profile.unlockedCosmetics);
  const activeNameplateEffect = sanitizeNameplateEffect(
    profile.nameplateEffect,
    profile.unlockedCosmetics
  );
  // Display name editing
  const [displayNameInput, setDisplayNameInput] = useState(profile.displayName || '');
  const [savingName, setSavingName] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  // Daily goal editing
  const [goalInput, setGoalInput] = useState<string>(String(profile.dailyGoalXp || 100));
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalSaved, setGoalSaved] = useState(false);

  // Academic Curriculum Profile editing
  const [boardInput, setBoardInput] = useState('CBSE');
  const [classInput, setClassInput] = useState('Class 10');
  const [countryInput, setCountryInput] = useState(profile.studentCountry || 'India');
  const [schoolInput, setSchoolInput] = useState(profile.studentSchool || '');
  const [savingAcademic, setSavingAcademic] = useState(false);
  const [academicSaved, setAcademicSaved] = useState(false);
  const [academicError, setAcademicError] = useState<string | null>(null);

  // UI Theme (Formal UI vs New UI)
  const currentUiTheme = useUiTheme();
  const [uiTheme, setUiThemeState] = useState<AppUiTheme>(() => getStoredUiTheme());
  const isNewUi = uiTheme === 'new';

  useEffect(() => {
    setUiThemeState(currentUiTheme);
  }, [currentUiTheme]);

  function handleSelectTheme(theme: AppUiTheme) {
    setUiThemeState(theme);
    setStoredUiTheme(theme);
  }

  // Device Display UI & TV Remote Navigation Mode
  const { preference: devicePreference, resolvedUi } = useDeviceDisplayMode();
  const tvTextScale = useTvTextScale();
  const {
    preference: perfPreference,
    resolvedMode: resolvedPerfMode,
    detectedLowHardware,
    setPreference: setPerfPreference,
  } = usePerformanceMode();

  function handleSelectDeviceUi(pref: DeviceDisplayPreference) {
    setStoredDevicePreference(pref);
  }

  function handleSelectTvTextScale(scale: TvTextScale) {
    setStoredTvTextScale(scale);
  }

  // Audio preferences
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => getAutoSpeakPreference());
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => isQuizSoundMuted());
  const musicPrefs = useAmbientMusicPreferences();

  // Copy UID feedback
  const [copiedUid, setCopiedUid] = useState(false);

  // Account deletion state
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteProgress, setDeleteProgress] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Sign out loading
  const [signingOut, setSigningOut] = useState(false);

  // Alpinova Tiers (Coming Soon) modal
  const [tiersModalOpen, setTiersModalOpen] = useState(false);

  // Admin custom corner banner presets
  const bannerPresets = useCornerBannerPresets();
  const [newBannerText, setNewBannerText] = useState('');
  const [newBannerColor, setNewBannerColor] = useState<BannerColorKey>('rose');
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  // Admin progress & Trail Coins recovery state
  const [recoveryScan, setRecoveryScan] = useState<CloudProgressRecoveryScan | null>(null);
  const [scanningCloud, setScanningCloud] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [restoreXpInput, setRestoreXpInput] = useState<string>(String(profile.totalXp || 0));
  const [restoreLevelInput, setRestoreLevelInput] = useState<string>(String(profile.level || 1));
  const [restoreCoinsInput, setRestoreCoinsInput] = useState<string>(
    String(profile.coins ?? STARTER_TRAIL_COINS)
  );
  const [restoreStreakInput, setRestoreStreakInput] = useState<string>(
    String(profile.streakDays || 0)
  );
  const [restoringStats, setRestoringStats] = useState(false);
  const [restoreSuccess, setRestoreSuccess] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayNameInput(profile.displayName || '');
  }, [profile.displayName]);

  useEffect(() => {
    setRestoreXpInput(String(profile.totalXp || 0));
    setRestoreLevelInput(String(profile.level || 1));
    setRestoreCoinsInput(String(profile.coins ?? STARTER_TRAIL_COINS));
    setRestoreStreakInput(String(profile.streakDays || 0));
  }, [profile.totalXp, profile.level, profile.coins, profile.streakDays]);

  useEffect(() => {
    setGoalInput(String(profile.dailyGoalXp || 100));
  }, [profile.dailyGoalXp]);

  useEffect(() => {
    setBoardInput('CBSE');
    setClassInput('Class 10');
    setCountryInput(profile.studentCountry || 'India');
    setSchoolInput(profile.studentSchool || '');
  }, [profile.studentBoard, profile.studentClass, profile.studentCountry, profile.studentSchool]);

  async function handleSaveAcademic(e: React.FormEvent) {
    e.preventDefault();
    const finalBoard = 'CBSE';
    const finalClass = 'Class 10';
    setAcademicError(null);
    setSavingAcademic(true);
    setAcademicSaved(false);
    try {
      const updates = {
        studentBoard: finalBoard,
        studentClass: finalClass,
        studentCountry: countryInput.trim() || 'India',
        studentSchool: schoolInput.trim(),
      };
      if (onUpdateAcademicProfile) {
        await onUpdateAcademicProfile(updates);
      } else {
        await updateAcademicProfile(user.uid, updates);
      }
      setAcademicSaved(true);
      window.setTimeout(() => setAcademicSaved(false), 3500);
    } catch (err: any) {
      setAcademicError(formatUserError(err, 'Could not update curriculum settings.'));
    } finally {
      setSavingAcademic(false);
    }
  }

  useEffect(() => {
    const onAutoSpeakChange = (e: Event) => {
      const custom = e as CustomEvent<boolean>;
      if (typeof custom.detail === 'boolean') setAutoSpeak(custom.detail);
    };
    const onSfxChange = (e: Event) => {
      const custom = e as CustomEvent<{ muted: boolean }>;
      if (custom.detail !== undefined) setSfxMuted(custom.detail.muted);
    };
    window.addEventListener('ollie-autospeak-change', onAutoSpeakChange);
    window.addEventListener('summitpath-quiz-sfx-change', onSfxChange);
    return () => {
      window.removeEventListener('ollie-autospeak-change', onAutoSpeakChange);
      window.removeEventListener('summitpath-quiz-sfx-change', onSfxChange);
    };
  }, []);

  async function handleSaveDisplayName(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = displayNameInput.trim();
    if (!trimmed) {
      setNameError('Display name cannot be empty.');
      return;
    }
    setNameError(null);
    setNameSaved(false);
    setSavingName(true);
    try {
      await updateDisplayName(user.uid, trimmed);
      setNameSaved(true);
      window.setTimeout(() => setNameSaved(false), 3000);
    } catch (err) {
      setNameError(formatUserError(err, 'Could not update display name.'));
    } finally {
      setSavingName(false);
    }
  }

  async function handleSaveGoal(nextGoal: number) {
    const clamped = Math.min(5000, Math.max(10, Math.round(nextGoal || 100)));
    setGoalInput(String(clamped));
    setSavingGoal(true);
    setGoalSaved(false);
    try {
      await onUpdateDailyGoal(clamped);
      setGoalSaved(true);
      window.setTimeout(() => setGoalSaved(false), 3000);
    } finally {
      setSavingGoal(false);
    }
  }

  function handleAddBannerPreset(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = sanitizeBannerText(newBannerText);
    if (!cleaned) return;
    const duplicate = bannerPresets.some(
      (p) => p.text.toLowerCase() === cleaned.toLowerCase() && p.color === newBannerColor
    );
    if (duplicate) {
      setBannerNotice('That banner tag already exists.');
      window.setTimeout(() => setBannerNotice(null), 2500);
      return;
    }
    const next: CornerBannerPreset[] = [
      ...bannerPresets,
      { id: `preset_${Date.now()}`, text: cleaned, color: newBannerColor },
    ];
    saveCustomBannerPresets(next);
    setNewBannerText('');
    setBannerNotice('Added custom banner tag!');
    window.setTimeout(() => setBannerNotice(null), 2500);
  }

  function handleRemoveBannerPreset(presetId: string) {
    const next = bannerPresets.filter((p) => p.id !== presetId);
    saveCustomBannerPresets(next);
  }

  function handleResetBannerPresets() {
    resetCustomBannerPresets();
    setBannerNotice('Restored default banner tags.');
    window.setTimeout(() => setBannerNotice(null), 2500);
  }

  async function handleScanCloudProgress() {
    setScanningCloud(true);
    setScanError(null);
    setRestoreSuccess(null);
    try {
      const scan = await scanCloudProgressForRecovery(user.uid);
      setRecoveryScan(scan);
      if (scan.suggestedRecoverableXp > (profile.totalXp || 0)) {
        setRestoreXpInput(String(scan.suggestedRecoverableXp));
        setRestoreLevelInput(String(scan.suggestedRecoverableLevel));
      }
      if (scan.suggestedRecoverableCoins > (profile.coins ?? STARTER_TRAIL_COINS)) {
        setRestoreCoinsInput(String(scan.suggestedRecoverableCoins));
      }
    } catch (err) {
      setScanError(formatUserError(err, 'Could not scan cloud progress records right now.'));
    } finally {
      setScanningCloud(false);
    }
  }

  async function handleRestoreProgressSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || restoringStats) return;
    setRestoreError(null);
    setRestoreSuccess(null);
    setRestoringStats(true);
    try {
      const targetXp = Math.max(0, Math.min(10000000, Math.round(Number(restoreXpInput) || 0)));
      const targetCoins = Math.max(
        0,
        Math.min(10000000, Math.round(Number(restoreCoinsInput) || 0))
      );
      const targetStreak = Math.max(
        0,
        Math.min(10000, Math.round(Number(restoreStreakInput) || 0))
      );
      const restored = await restoreUserProgressStats(user.uid, {
        totalXp: targetXp,
        coins: targetCoins,
        streakDays: targetStreak,
        longestStreak: Math.max(profile.longestStreak || 0, targetStreak),
        lessonsCompletedCount: Math.max(
          profile.lessonsCompletedCount || 0,
          recoveryScan?.courseCompletedLessonsCount || 0
        ),
        cardsReviewedCount: Math.max(
          profile.cardsReviewedCount || 0,
          recoveryScan?.flashcardReviewsCount || 0
        ),
        displayName: profile.displayName || user.displayName || 'Student',
        photoURL: profile.photoURL || user.photoURL || undefined,
        email: profile.email || user.email || undefined,
      });
      onProfileRestored?.(restored);
      setRestoreSuccess(
        `Restored ${restored.totalXp.toLocaleString()} XP (Lv.${restored.level}) and ${(restored.coins ?? 0).toLocaleString()} Trail Coins to your cloud account.`
      );
    } catch (err) {
      setRestoreError(formatUserError(err, 'Could not restore your progress right now.'));
    } finally {
      setRestoringStats(false);
    }
  }

  function handleCopyUid() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(user.uid).then(() => {
        setCopiedUid(true);
        window.setTimeout(() => setCopiedUid(false), 2000);
      });
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  }

  async function handleDeleteAccount() {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeleteError(null);
    setDeletingAccount(true);
    setDeleteProgress('Starting account deletion...');
    try {
      await deleteEntireAccount(user, (step) => setDeleteProgress(step));
    } catch (err: any) {
      setDeleteError(
        formatUserError(err, 'Could not delete your account. Please try again.')
      );
      setDeletingAccount(false);
      setDeleteProgress('');
    }
  }

  async function handleSaveAvatar(nextAvatar: AvatarConfig) {
    await updateUserAvatar(user.uid, nextAvatar, profile);
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Page Header */}
      <div
        className={`relative overflow-hidden border border-slate-200 rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
          activeNameplateEffect ? getNameplateCardAccentClass(activeNameplateEffect) : 'bg-white'
        }`}
      >
        <NameplateEffectOverlay effect={activeNameplateEffect} />
        <div className="relative z-10 flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() =>
              document.getElementById('avatar-customizer')?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              })
            }
            title="Customize your scholar avatar"
            className={`rounded-2xl border border-slate-200 shadow-xs hover:ring-2 hover:ring-emerald-500/40 transition-all cursor-pointer shrink-0 ${
              activeAvatarFrame ? 'overflow-visible' : 'overflow-hidden'
            }`}
          >
            <UserAvatar
              avatar={profile.avatar}
              frame={activeAvatarFrame}
              seed={user.uid}
              name={profile.displayName}
              size={56}
              className="w-14 h-14 rounded-2xl block"
            />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-700 font-semibold mb-0.5">
              <Settings className="w-3.5 h-3.5" />
              <span>ACCOUNT SETTINGS</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-slate-900 truncate">
                {profile.displayName}
              </h1>
              <ClimberTitleTag titleStyle={activeClimberTitle} />
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800">
                <LeagueEmblemIcon leagueId={normalizeLeagueId(profile.leagueId)} size={16} />
                <span>{getLeagueById(profile.leagueId).name}</span>
              </span>
              {(profile.finalsWins || 0) > 0 && (
                <FinalsWinnerBadge winsCount={profile.finalsWins} compact />
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 truncate">{user.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut || deletingAccount}
          className="relative z-10 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50 shrink-0"
        >
          {signingOut ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <LogOut className="w-4 h-4" />
          )}
          <span>Log Out</span>
        </button>
      </div>

      {/* Alpinova Tiers (Coming Soon) */}
      <button
        type="button"
        onClick={() => setTiersModalOpen(true)}
        className={`w-full text-left flex items-center justify-between gap-4 px-5 py-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
          isNewUi
            ? 'bg-white border-2 border-b-4 border-amber-200 hover:bg-amber-50/40 rounded-3xl shadow-2xs'
            : 'bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-2xl'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
              Alpinova Tiers (Coming Soon)
            </p>
            <p className="text-xs text-slate-500 truncate">
              Compare Free, Premium, Pro &amp; Ultra perks and pricing (₹ / $)
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
          View Plans
          <ChevronRight className="w-4 h-4" />
        </span>
      </button>

      {/* Account Overview Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <div
          className={
            isNewUi
              ? 'bg-emerald-50/50 border-2 border-b-4 border-emerald-200 rounded-3xl p-4 shadow-2xs'
              : 'bg-white border border-slate-200 rounded-2xl p-4'
          }
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-600 mb-1">
            {isNewUi ? (
              <XpGemIcon size={16} className="w-4 h-4 shrink-0" />
            ) : (
              <Trophy className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span>Total XP</span>
          </div>
          <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">
            {profile.totalXp} <span className="text-xs font-normal text-slate-500">Lv.{profile.level}</span>
          </p>
        </div>
        <div
          className={
            isNewUi
              ? 'bg-amber-50/80 border-2 border-b-4 border-amber-300 rounded-3xl p-4 shadow-2xs'
              : 'bg-amber-50/60 border border-amber-200 rounded-2xl p-4'
          }
        >
          <div className="flex items-center gap-1.5 text-xs text-amber-800 mb-1">
            {isNewUi ? (
              <TrailCoinIcon size={16} className="w-4 h-4 shrink-0" />
            ) : (
              <Coins className="w-3.5 h-3.5 text-amber-500" />
            )}
            <span>{CURRENCY_NAME}</span>
          </div>
          <p className="font-mono text-xl font-bold text-amber-800 tabular-nums">
            {(profile.coins ?? STARTER_TRAIL_COINS).toLocaleString()}
          </p>
        </div>
        <div
          className={
            isNewUi
              ? 'bg-orange-50/50 border-2 border-b-4 border-orange-200 rounded-3xl p-4 shadow-2xs'
              : 'bg-white border border-slate-200 rounded-2xl p-4'
          }
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-600 mb-1">
            {isNewUi ? (
              <StreakFlameIcon size={16} animated className="w-4 h-4 shrink-0" />
            ) : (
              <Flame className="w-3.5 h-3.5 text-amber-600" />
            )}
            <span>Current Streak</span>
          </div>
          <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">
            {profile.streakDays}d <span className="text-xs font-normal text-slate-500">best {profile.longestStreak}d</span>
          </p>
        </div>
        <div
          className={
            isNewUi
              ? 'bg-white border-2 border-b-4 border-stone-200 rounded-3xl p-4 shadow-2xs'
              : 'bg-white border border-slate-200 rounded-2xl p-4'
          }
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
            <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
            <span>Chapters</span>
          </div>
          <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">{coursesCount}</p>
        </div>
        <div
          className={
            isNewUi
              ? 'bg-sky-50/50 border-2 border-b-4 border-sky-200 rounded-3xl p-4 shadow-2xs'
              : 'bg-white border border-slate-200 rounded-2xl p-4'
          }
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-600 mb-1">
            {isNewUi ? (
              <FlashcardDeckIcon size={16} className="w-4 h-4 shrink-0" />
            ) : (
              <Layers className="w-3.5 h-3.5 text-sky-600" />
            )}
            <span>Flashcards</span>
          </div>
          <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">{flashcardsCount}</p>
        </div>
      </div>

      {/* Profile Details */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <UserIcon className="w-4 h-4 text-emerald-600" />
          <span>Profile Details</span>
        </div>

        <form onSubmit={handleSaveDisplayName} className="space-y-2">
          <label htmlFor="settings-display-name" className="block text-xs font-medium text-slate-600">
            Display Name (shown in workspace &amp; leaderboard)
          </label>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              id="settings-display-name"
              type="text"
              maxLength={80}
              value={displayNameInput}
              onChange={(e) => setDisplayNameInput(e.target.value)}
              className="flex-1 min-w-[220px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
              placeholder="Your display name"
            />
            <button
              type="submit"
              disabled={savingName || displayNameInput.trim() === profile.displayName}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl disabled:opacity-40 transition-colors cursor-pointer"
            >
              {savingName ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>Save Name</span>
            </button>
            {nameSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Saved
              </span>
            )}
          </div>
          {nameError && <p className="text-xs text-rose-600">{nameError}</p>}
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
          <div>
            <p className="text-slate-500 mb-1">Google Email</p>
            <p className="font-medium text-slate-900">{user.email || 'Connected via Google'}</p>
          </div>
          <div>
            <p className="text-slate-500 mb-1">Account ID (UID)</p>
            <div className="flex items-center gap-2">
              <code className="font-mono text-[11px] bg-slate-100 text-slate-700 px-2 py-1 rounded-md truncate max-w-[220px]">
                {user.uid}
              </code>
              <button
                type="button"
                onClick={handleCopyUid}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
              >
                {copiedUid ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{copiedUid ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Custom Avatar Studio */}
      <AvatarCustomizer
        uid={user.uid}
        displayName={profile.displayName}
        currentAvatar={profile.avatar}
        avatarFrame={activeAvatarFrame}
        unlockedCosmetics={profile.unlockedCosmetics}
        isAdmin={isAdmin}
        isNewUi={isNewUi}
        onSaveAvatar={handleSaveAvatar}
      />

      {/* Interface Theme Selection: Formal UI vs New UI */}
      <section className={`border p-6 sm:p-7 space-y-5 transition-all ${
        uiTheme === 'new'
          ? 'rounded-3xl bg-white/95 border-stone-200/70 shadow-sm'
          : 'rounded-2xl bg-white border-slate-200'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
            <Palette className="w-4 h-4 text-emerald-600" />
            <span>Interface Style &amp; Appearance</span>
          </div>
          <span className="text-xs font-mono font-medium text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200/80">
            Selected: {uiTheme === 'new' ? 'New UI (Soft Modern)' : 'Formal UI (Classic)'}
          </span>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
          Choose between Alpinova™&apos;s traditional structured academic interface and the new soft, organic human-crafted UI with gentle squircle cards, warm tones, and calm typography.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Option 1: Formal UI (Current one) */}
          <button
            type="button"
            onClick={() => handleSelectTheme('formal')}
            className={`p-5 text-left border transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
              uiTheme === 'formal'
                ? 'rounded-2xl border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20 shadow-xs'
                : 'rounded-2xl border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-slate-700'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-slate-900 text-base">
                  Formal UI
                </span>
                {uiTheme === 'formal' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-white px-2 py-0.5 rounded-md border border-emerald-300">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    Active
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400 font-mono">Current Style</span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Structured academic presentation with crisp hairline borders, deep slate headers, high information density, and classic card geometry.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-200/60 flex items-center gap-2 text-[11px] font-mono text-slate-500">
              <span>Crisp Borders</span>
              <span>·</span>
              <span>Structured Grid</span>
              <span>·</span>
              <span>High Contrast</span>
            </div>
          </button>

          {/* Option 2: New UI (New one) */}
          <button
            type="button"
            onClick={() => handleSelectTheme('new')}
            className={`p-5 text-left border transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
              uiTheme === 'new'
                ? 'rounded-3xl border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20 shadow-sm'
                : 'rounded-3xl border-stone-200 bg-stone-50/70 hover:bg-stone-100/70 text-slate-700'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-slate-900 text-base flex items-center gap-2">
                  <span>New UI</span>
                  <span className="text-[10px] font-sans font-bold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-full">
                    Recommended
                  </span>
                </span>
                {uiTheme === 'new' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-white px-2.5 py-0.5 rounded-full border border-emerald-300 shadow-2xs">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    Active
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400 font-mono">Soft Style</span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Soft, organic, and calm. Features gentle squircle cards, warm natural canvas tones, tactile elevations, unboxed typography, and authentic academic icons without AI clichés.
              </p>
            </div>
            <div className="pt-3 border-t border-emerald-200/60 flex items-center gap-2 text-[11px] font-mono text-emerald-800">
              <span>Soft Squircle</span>
              <span>·</span>
              <span>Warm Pearl Canvas</span>
              <span>·</span>
              <span>Gentle Lighting</span>
            </div>
          </button>
        </div>
      </section>

      {/* Device Display & Navigation UI (PC / Phone / Smart TV) */}
      <section className={`border p-6 sm:p-7 space-y-5 transition-all ${
        uiTheme === 'new'
          ? 'rounded-3xl bg-white/95 border-stone-200/70 shadow-sm'
          : 'rounded-2xl bg-white border-slate-200'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
            <Tv className="w-4 h-4 text-emerald-600" />
            <span>Device Display &amp; Navigation UI</span>
          </div>
          <span className={`text-xs font-mono font-medium px-3 py-1 rounded-full border ${
            resolvedUi === 'tv'
              ? 'text-emerald-800 bg-emerald-50 border-emerald-200/80'
              : 'text-slate-600 bg-slate-50 border-slate-200'
          }`}>
            Active UI: {resolvedUi === 'tv' ? 'TV Light UI' : resolvedUi === 'mobile' ? 'Phone Touch UI' : 'PC / Desktop UI'}
            {devicePreference === 'auto' ? ' (Auto)' : ''}
          </span>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
          Defaults automatically to the classic Computer UI on PCs and the thumb-friendly Phone UI on mobile screens. Switch to <strong className="text-slate-800">TV Display &amp; Remote UI</strong> anytime on a Smart TV for a clean 10-foot light layout, large readable text, hidden web cursors, and D-pad remote control.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => handleSelectDeviceUi('auto')}
            className={`p-5 text-left border transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
              devicePreference === 'auto'
                ? 'rounded-2xl border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20 shadow-xs'
                : 'rounded-2xl border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-slate-700'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-slate-900 text-base flex items-center gap-2">
                  <span>Auto (PC / Phone)</span>
                  <span className="text-[10px] font-sans font-bold text-slate-700 bg-slate-200/80 px-2 py-0.5 rounded-full">
                    Default
                  </span>
                </span>
                {devicePreference === 'auto' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-white px-2.5 py-0.5 rounded-full border border-emerald-300">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    Active
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400 font-mono">Responsive</span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Uses the familiar PC layout on laptops and desktops, and automatically switches to the Phone bottom-bar touch layout on smaller mobile screens.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-200/60 flex items-center gap-2 text-[11px] font-mono text-slate-500">
              <span>PC &amp; Computers</span>
              <span>·</span>
              <span>Auto Mobile Touch</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectDeviceUi('tv')}
            className={`p-5 text-left border transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
              devicePreference === 'tv'
                ? 'rounded-2xl border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20 shadow-sm'
                : 'rounded-2xl border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-slate-700'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-slate-900 text-base flex items-center gap-2">
                  <span>TV Display UI</span>
                  <span className="text-[10px] font-sans font-bold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-full">
                    Remote Ready
                  </span>
                </span>
                {devicePreference === 'tv' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-white px-2.5 py-0.5 rounded-full border border-emerald-300">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    Active
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400 font-mono">Smart TV / Android TV</span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                10-foot light display layout with large navigation tiles, scaled text, cursor override, D-pad remote control, and 4-button choices in Mountain Climb.
              </p>
            </div>
            <div className="pt-3 border-t border-emerald-200/60 flex flex-wrap items-center gap-2 text-[11px] font-mono text-emerald-800">
              <span>Arrows: Move</span>
              <span>·</span>
              <span>OK / Enter: Select</span>
              <span>·</span>
              <span>Back: Return</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectDeviceUi('mobile')}
            className={`p-4 text-left border transition-all cursor-pointer flex items-center justify-between gap-3 ${
              devicePreference === 'mobile'
                ? 'rounded-2xl border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20 shadow-xs'
                : 'rounded-2xl border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Smartphone className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="min-w-0">
                <p className="font-display font-bold text-slate-900 text-sm">Phone Touch UI</p>
                <p className="text-[11px] text-slate-500">Thumb bottom bar + swipeable chapter bar</p>
              </div>
            </div>
            {devicePreference === 'mobile' && (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleSelectDeviceUi('pc')}
            className={`p-4 text-left border transition-all cursor-pointer flex items-center justify-between gap-3 ${
              devicePreference === 'pc'
                ? 'rounded-2xl border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20 shadow-xs'
                : 'rounded-2xl border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Monitor className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="min-w-0">
                <p className="font-display font-bold text-slate-900 text-sm">PC / Desktop UI</p>
                <p className="text-[11px] text-slate-500">Classic widescreen computer workspace</p>
              </div>
            </div>
            {devicePreference === 'pc' && (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
          </button>
        </div>

        {/* Graphics & Performance Mode (Low RAM / Low GPU support) */}
        <div className="pt-5 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Graphics &amp; Performance Mode
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Lite Mode pauses heavy animations, blurs, and background indexing so Alpinova stays fast on low-RAM phones, TVs, and older GPUs.
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
              Active: {resolvedPerfMode === 'lite' ? 'Lite' : 'Full'}
              {perfPreference === 'auto'
                ? detectedLowHardware
                  ? ' (auto-detected)'
                  : ' (auto)'
                : ''}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                {
                  id: 'auto',
                  title: 'Auto',
                  desc: detectedLowHardware
                    ? 'Chooses Lite on this device'
                    : 'Adapts automatically to hardware',
                },
                {
                  id: 'lite',
                  title: 'Lite (Low RAM & GPU)',
                  desc: 'Minimal animations, blur, and memory use',
                },
                {
                  id: 'full',
                  title: 'Full Graphics',
                  desc: 'All animations, blur, and visual effects',
                },
              ] as Array<{ id: PerformancePreference; title: string; desc: string }>
            ).map((opt) => {
              const isActive = perfPreference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPerfPreference(opt.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer space-y-1 ${
                    isActive
                      ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20 text-slate-900'
                      : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm">{opt.title}</span>
                    {isActive && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-snug">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {resolvedUi === 'tv' && (
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  TV Text Size
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Adjusts text and Climb explanation size for TV mode only. PC and Phone layouts are unaffected.
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                {TV_TEXT_SCALE_OPTIONS.find((opt) => opt.value === tvTextScale)?.label || 'Large'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {TV_TEXT_SCALE_OPTIONS.map((opt) => {
                const isActive = tvTextScale === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectTvTextScale(opt.value)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1 ${
                      isActive
                        ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20 text-slate-900'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm">
                        {opt.label}
                      </span>
                      {isActive && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
              <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                Climb Explanation Preview
              </p>
              <p className="tv-climb-explanation text-slate-700">
                Photosynthesis turns sunlight, water, and carbon dioxide into glucose and oxygen—giving plants the energy they need to grow.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Academic Curriculum & Board Settings */}
      <section className={`border p-6 space-y-5 transition-all ${
        uiTheme === 'new'
          ? 'rounded-3xl bg-white/95 border-stone-200/70 shadow-sm'
          : 'rounded-2xl bg-white border-slate-200'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <GraduationCap className="w-4 h-4 text-emerald-600" />
            <span>Academic Curriculum &amp; Board Settings</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-200">
            <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              Active: {profile.studentBoard || 'CBSE'} · {profile.studentClass || 'Class 10'}
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed">
          Questions generated on the spot in Mountain Climb will strictly adhere to your board syllabus, difficulty, and examination pattern (e.g. CBSE NCERT pattern, ICSE rigorous concepts, Cambridge command words).
        </p>

        <form onSubmit={handleSaveAcademic} className="space-y-4 text-xs">
          {/* Board Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
              <span>Curriculum Board</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'CBSE', label: 'CBSE (NCERT)', available: true },
                { id: 'ICSE', label: 'ICSE / ISC', available: false },
                { id: 'State Board', label: 'State Board', available: false },
                { id: 'Cambridge / IGCSE', label: 'Cambridge / IGCSE', available: false },
                { id: 'IB', label: 'IB (MYP / DP)', available: false },
                { id: 'US Common Core / AP', label: 'US / Common Core', available: false },
                { id: 'Other', label: 'Other Board', available: false },
              ].map((b) => {
                const isSelected = boardInput === b.id && b.available;
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={!b.available}
                    onClick={() => {
                      if (!b.available) return;
                      setBoardInput(b.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold ring-2 ring-emerald-500/20 cursor-pointer'
                        : 'border-slate-200 bg-slate-50/60 text-slate-400 opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <span>{b.label}</span>
                    {!b.available && (
                      <span className="text-[10px] font-normal text-slate-400">· Coming Soon</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Class / Grade Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
              <span>Class / Grade Level</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'Class 9', label: 'Class 9', available: false },
                { id: 'Class 10', label: 'Grade 10 (Class 10)', available: true },
                { id: 'Class 11', label: 'Class 11', available: false },
                { id: 'Class 12', label: 'Class 12', available: false },
                { id: 'Grade 6-8', label: 'Grade 6-8', available: false },
                { id: 'College / Degree', label: 'College / Degree', available: false },
                { id: 'Other', label: 'Other', available: false },
              ].map((cls) => {
                const isSelected = classInput === cls.id && cls.available;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    disabled={!cls.available}
                    onClick={() => {
                      if (!cls.available) return;
                      setClassInput(cls.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs cursor-pointer'
                        : 'border-slate-200 bg-slate-50/60 text-slate-400 opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <span>{cls.label}</span>
                    {!cls.available && (
                      <span className="text-[10px] font-normal text-slate-400">· Coming Soon</span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              Only Grade 10 (CBSE) is available right now. More grades and boards are coming soon.
            </p>
          </div>

          {/* Country & School Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-emerald-600" />
                <span>Country</span>
              </label>
              <select
                value={countryInput}
                onChange={(e) => setCountryInput(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white cursor-pointer"
              >
                {[
                  'India',
                  'United States',
                  'United Kingdom',
                  'United Arab Emirates',
                  'Canada',
                  'Singapore',
                  'Australia',
                  'Other',
                ].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-emerald-600" />
                <span>School Name <span className="font-normal text-slate-400">(optional)</span></span>
              </label>
              <input
                type="text"
                maxLength={120}
                value={schoolInput}
                onChange={(e) => setSchoolInput(e.target.value)}
                placeholder="e.g. Delhi Public School"
                className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              />
            </div>
          </div>

          {academicError && <p className="text-xs text-rose-600">{academicError}</p>}

          <div className="pt-2 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-400">
              Local Mini-LLM &amp; Chapter AI apply your syllabus guidelines on every climb step.
            </span>

            <div className="flex items-center gap-2.5">
              {academicSaved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 animate-in fade-in">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Saved!
                </span>
              )}
              <button
                type="submit"
                disabled={savingAcademic}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
              >
                {savingAcademic ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>{savingAcademic ? 'Saving...' : 'Save Curriculum'}</span>
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Study & Audio Preferences */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Target className="w-4 h-4 text-emerald-600" />
          <span>Study &amp; Audio Preferences</span>
        </div>

        {/* Daily Goal XP */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-slate-900">Daily XP Goal</p>
              <p className="text-xs text-slate-500">
                Set how much XP you aim to earn each day to keep your study momentum.
              </p>
            </div>
            {goalSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Updated
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {DAILY_GOAL_PRESETS.map((preset) => {
              const active = Number(goalInput) === preset && profile.dailyGoalXp === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={savingGoal}
                  onClick={() => handleSaveGoal(preset)}
                  className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {preset} XP
                </button>
              );
            })}
            <div className="flex items-center gap-1.5 ml-auto">
              <input
                type="number"
                min={10}
                max={5000}
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                className="w-24 px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                aria-label="Custom daily XP goal"
              />
              <button
                type="button"
                disabled={savingGoal}
                onClick={() => handleSaveGoal(Number(goalInput))}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-40 transition-colors cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>
        </div>

        {/* Toggles */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <Volume2 className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-slate-900">Ollie Auto-Speak Voice</p>
                <p className="text-xs text-slate-500">
                  Automatically read Ollie&apos;s coaching tips and quiz reactions aloud during lessons.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoSpeak}
              onClick={() => {
                const next = !autoSpeak;
                setAutoSpeak(next);
                setAutoSpeakPreference(next);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                autoSpeak ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  autoSpeak ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100">
            <div className="flex items-start gap-2.5">
              {sfxMuted ? (
                <VolumeX className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              )}
              <div>
                <p className="text-sm font-medium text-slate-900">Quiz Sound Effects</p>
                <p className="text-xs text-slate-500">
                  Play chime and gentle alert tones when checking quiz answers.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!sfxMuted}
              onClick={() => {
                const nextMuted = !sfxMuted;
                setSfxMuted(nextMuted);
                setQuizSoundMuted(nextMuted);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                !sfxMuted ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  !sfxMuted ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Background Tab / Window / App Music Auto-Pause */}
          <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100">
            <div className="flex items-start gap-2.5">
              <PauseCircle
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  musicPrefs.pauseWhenBackgrounded ? 'text-emerald-600' : 'text-slate-400'
                }`}
              />
              <div>
                <p className="text-sm font-medium text-slate-900">
                  Pause Music When Switching Tabs or Apps
                </p>
                <p className="text-xs text-slate-500">
                  Smoothly fade out and stop background music whenever you switch browser tabs, minimize the window, or switch to another app.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={musicPrefs.pauseWhenBackgrounded}
              onClick={() =>
                setAmbientMusicPreferences({
                  pauseWhenBackgrounded: !musicPrefs.pauseWhenBackgrounded,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                musicPrefs.pauseWhenBackgrounded ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  musicPrefs.pauseWhenBackgrounded ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Per-Page Background Music Mutes */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-900">Page Background Music</p>
                  <p className="text-xs text-slate-500">
                    Choose which screens play ambient music with smooth fade transitions.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 divide-y divide-slate-200/70">
              {/* Loading Screen Music */}
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Sparkles
                    className={`w-4 h-4 shrink-0 ${
                      !musicPrefs.muteLoadingScreen ? 'text-amber-500' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-medium text-slate-800">Loading Screen</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {musicPrefs.muteLoadingScreen
                        ? 'Muted on app launch'
                        : 'Plays on startup & fades out into Home'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Toggle Loading Screen music"
                  aria-checked={!musicPrefs.muteLoadingScreen}
                  onClick={() =>
                    setAmbientMusicPreferences({
                      muteLoadingScreen: !musicPrefs.muteLoadingScreen,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    !musicPrefs.muteLoadingScreen ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      !musicPrefs.muteLoadingScreen ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Library Music */}
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BookOpen
                    className={`w-4 h-4 shrink-0 ${
                      !musicPrefs.muteLibrary ? 'text-sky-600' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-medium text-slate-800">Library</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {musicPrefs.muteLibrary
                        ? 'Muted in Library'
                        : 'Gentle loop while browsing chapters'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Toggle Library music"
                  aria-checked={!musicPrefs.muteLibrary}
                  onClick={() =>
                    setAmbientMusicPreferences({
                      muteLibrary: !musicPrefs.muteLibrary,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    !musicPrefs.muteLibrary ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      !musicPrefs.muteLibrary ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Shop Music */}
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ShoppingBag
                    className={`w-4 h-4 shrink-0 ${
                      !musicPrefs.muteShop ? 'text-rose-500' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-medium text-slate-800">Shop</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {musicPrefs.muteShop
                        ? 'Muted in Shop'
                        : 'Plays in Shop & warms near holiday offers'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Toggle Shop music"
                  aria-checked={!musicPrefs.muteShop}
                  onClick={() =>
                    setAmbientMusicPreferences({
                      muteShop: !musicPrefs.muteShop,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    !musicPrefs.muteShop ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      !musicPrefs.muteShop ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Admin-only Custom Corner Banner Tags */}
      {isAdmin && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Tag className="w-4 h-4 text-emerald-600" />
                <span>Library Corner Banners &amp; Tags</span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize quick diagonal top-left corner banner presets available when editing folders and lessons.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetBannerPresets}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {bannerPresets.map((preset) => {
              const style = BANNER_COLOR_STYLES[preset.color];
              return (
                <div
                  key={preset.id}
                  className="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${style.swatch}`} />
                  <span>{preset.text}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveBannerPreset(preset.id)}
                    title={`Remove ${preset.text}`}
                    className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
            {bannerPresets.length === 0 && (
              <p className="text-xs text-slate-400 italic">No presets saved yet. Add a custom banner below.</p>
            )}
          </div>

          <form
            onSubmit={handleAddBannerPreset}
            className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
          >
            <div className="md:col-span-8 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={24}
                  value={newBannerText}
                  onChange={(e) => setNewBannerText(e.target.value)}
                  placeholder="New banner label (e.g. BOARD EXAM, SALE, MUST READ)"
                  className="flex-1 min-w-[200px] px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={!sanitizeBannerText(newBannerText)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-45 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Tag</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {BANNER_COLOR_KEYS.map((colorKey) => {
                  const style = BANNER_COLOR_STYLES[colorKey];
                  const active = newBannerColor === colorKey;
                  return (
                    <button
                      key={colorKey}
                      type="button"
                      onClick={() => setNewBannerColor(colorKey)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${style.swatch} border border-white/40`} />
                      <span>{style.label}</span>
                    </button>
                  );
                })}
              </div>
              {bannerNotice && (
                <p className="text-xs font-semibold text-emerald-700">{bannerNotice}</p>
              )}
            </div>

            <div className="md:col-span-4">
              <div className="relative overflow-hidden bg-slate-50 border border-slate-200 rounded-2xl p-4 pt-8 shadow-2xs">
                <DiagonalCornerBanner
                  text={sanitizeBannerText(newBannerText) || 'PREVIEW'}
                  color={newBannerColor}
                />
                <p className="font-display text-sm font-bold text-slate-900 truncate">Sample Folder / Lesson</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Live top-left corner banner preview</p>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Admin-only Custom Gemini API Key */}
      {isAdmin && <AdminAiKeyCard user={user} />}

      {/* Admin-only Firebase & Gemini Quota Checker */}
      {isAdmin && onOpenAdminQuotas && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Activity className="w-4 h-4 text-slate-800" />
              <span>Firebase &amp; Gemini Quota Checker</span>
            </div>
            <p className="text-xs text-slate-600 max-w-xl leading-relaxed">
              Inspect live Firestore reads/writes/counts, Gemini model health, cooldowns, and fallback status.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenAdminQuotas}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Activity className="w-4 h-4" />
            <span>Open Quota Checker</span>
          </button>
        </section>
      )}

      {/* Admin-only Progress, XP, Level & Trail Coins Recovery */}
      {isAdmin && (
        <section className="bg-white border border-emerald-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Trophy className="w-4 h-4 text-emerald-600" />
                <span>Admin Progress &amp; Trail Coins Recovery</span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Scan cloud leaderboard/chapter records or restore your XP, Level, Streak, and Trail Coins if they ever dropped out of sync.
              </p>
            </div>
            <button
              type="button"
              onClick={handleScanCloudProgress}
              disabled={scanningCloud || restoringStats}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              {scanningCloud ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              <span>{scanningCloud ? 'Scanning...' : 'Scan Cloud & Local Records'}</span>
            </button>
          </div>

          {scanError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{scanError}</span>
            </div>
          )}

          {recoveryScan && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
              <p className="font-semibold text-slate-800">Detected Records for Your Account</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                  <p className="text-[10px] text-slate-400 font-sans">User Doc</p>
                  <p className="font-bold text-slate-900">
                    {recoveryScan.currentTotalXp.toLocaleString()} XP · Lv.{recoveryScan.currentLevel}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                  <p className="text-[10px] text-slate-400 font-sans">Leaderboard</p>
                  <p className="font-bold text-slate-900">
                    {recoveryScan.leaderboardXp.toLocaleString()} XP · Lv.{recoveryScan.leaderboardLevel}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                  <p className="text-[10px] text-slate-400 font-sans">Chapter Progress</p>
                  <p className="font-bold text-slate-900">
                    {recoveryScan.courseProgressXpSum.toLocaleString()} XP · {recoveryScan.courseCompletedLessonsCount} camps
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                  <p className="text-[10px] text-slate-400 font-sans">Browser Snapshot</p>
                  <p className="font-bold text-slate-900">
                    {recoveryScan.localBackupXp > 0
                      ? `${recoveryScan.localBackupXp.toLocaleString()} XP · Lv.${recoveryScan.localBackupLevel}`
                      : 'None yet'}
                  </p>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleRestoreProgressSubmit} className="space-y-4 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                Each level is 250 XP (e.g. Level 48 starts at 11,750 XP). XP &amp; Level are permanently protected against dropping downward.
              </span>
              <button
                type="button"
                onClick={() => {
                  setRestoreLevelInput('48');
                  setRestoreXpInput('11750');
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
              >
                Preset: Lv.48 (11,750 XP)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Total XP
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000000}
                  disabled={restoringStats}
                  value={restoreXpInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRestoreXpInput(val);
                    const num = Math.max(0, Math.round(Number(val) || 0));
                    setRestoreLevelInput(String(computeLevel(num)));
                  }}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Level (auto-syncs XP)
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  disabled={restoringStats}
                  value={restoreLevelInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRestoreLevelInput(val);
                    const lvl = Math.max(1, Math.min(500, Math.round(Number(val) || 1)));
                    const minXpForLevel = (lvl - 1) * 250;
                    setRestoreXpInput(String(minXpForLevel));
                  }}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {CURRENCY_NAME}
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000000}
                  disabled={restoringStats}
                  value={restoreCoinsInput}
                  onChange={(e) => setRestoreCoinsInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Streak Days
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  disabled={restoringStats}
                  value={restoreStreakInput}
                  onChange={(e) => setRestoreStreakInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>
            </div>

            {restoreError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{restoreError}</span>
              </div>
            )}

            {restoreSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{restoreSuccess}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={restoringStats}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-50 transition-colors cursor-pointer"
              >
                {restoringStats ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>{restoringStats ? 'Restoring...' : 'Restore & Sync Cloud'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Transfer & Backup Data (visible to admin only unless SHOW_ACCOUNT_BACKUP_OPTION is enabled) */}
      {(isAdmin || SHOW_ACCOUNT_BACKUP_OPTION) && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ArrowLeftRight className="w-4 h-4 text-emerald-600" />
              <span>Transfer or Backup Account Data</span>
            </div>
            <p className="text-xs text-slate-600 max-w-xl leading-relaxed">
              {isAdmin
                ? 'Export all folders, chapters, quizzes, diagnostics, climb progress, flashcards, XP, and streaks to a free .json backup file—or restore a backup.'
                : 'Export your personal climb progress, flashcards, playlists, XP, and streaks to a backup file—or restore your personal progress into another Google account.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenTransfer}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>Transfer / Backup Data</span>
          </button>
        </section>
      )}

      {/* Legal & Curriculum Notice */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Alpinova™ Legal &amp; Curriculum Notice</span>
          </div>
          <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200/80">
            Powered by Qustrium™
          </span>
        </div>

        <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
          <p>
            <strong className="text-slate-800">Educational Attribution:</strong> NCERT, CBSE, and respective textbook titles or syllabus marks referenced across Alpinova™ are property of their respective copyright and trademark owners. Alpinova™ is an independent supplementary revision and mastery platform created for non-commercial academic support.
          </p>
          <p>
            <strong className="text-slate-800">Fair Dealing &amp; Non-Affiliation:</strong> Alpinova™ is not affiliated with, sponsored by, authorized by, or endorsed by the National Council of Educational Research and Training (NCERT), the Central Board of Secondary Education (CBSE), or any governmental department. All quizzes, adaptive practice sets, and summaries are independently crafted for personal study.
          </p>
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              © {new Date().getFullYear()} Alpinova™ · <span className="font-mono tabular-nums">{APP_VERSION_LABEL}</span> · All rights reserved.
            </span>
            <span>Powered by Qustrium™</span>
          </div>
        </div>
      </section>

      {/* Session & Danger Zone */}
      <section className="bg-white border border-rose-200 rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-rose-800">
          <AlertTriangle className="w-4 h-4 text-rose-600" />
          <span>Session &amp; Account Deletion</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-slate-100">
          <div>
            <p className="text-sm font-medium text-slate-900">Sign Out of Alpinova™</p>
            <p className="text-xs text-slate-500">
              Your cloud data stays safely synced so you can sign back in anytime or switch accounts.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut || deletingAccount}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log Out</span>
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-rose-900">Delete Account Permanently</p>
              <p className="text-xs text-slate-600 max-w-xl leading-relaxed">
                Permanently deletes your profile, personal progress across {coursesCount} chapter(s), {flashcardsCount} flashcard(s), XP, streaks, leaderboard ranking, and login account. This action cannot be undone.
              </p>
            </div>
            {!confirmDeleteOpen && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(true);
                  setDeleteError(null);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Account</span>
              </button>
            )}
          </div>

          {confirmDeleteOpen && (
            <div className="p-4 rounded-xl bg-rose-50/80 border border-rose-200 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">This action cannot be undone.</p>
                  <p className="mt-0.5 text-rose-800">
                    Type <strong className="font-mono">DELETE</strong> below to confirm permanently removing <strong>{user.email}</strong>. You may be asked to re-confirm your Google sign-in.
                  </p>
                </div>
              </div>

              {deleteError && (
                <div className="p-3 rounded-lg bg-white border border-rose-300 text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{deleteError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  disabled={deletingAccount}
                  placeholder="Type DELETE to confirm"
                  className="px-3 py-2 text-xs font-mono bg-white border border-rose-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-600"
                />
                <button
                  type="button"
                  disabled={
                    deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'DELETE'
                  }
                  onClick={handleDeleteAccount}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {deletingAccount ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{deleteProgress || 'Deleting...'}</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Permanently Delete Account</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => {
                    setConfirmDeleteOpen(false);
                    setDeleteConfirmText('');
                    setDeleteError(null);
                  }}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <AlpinovaTiersModal
        isOpen={tiersModalOpen}
        onClose={() => setTiersModalOpen(false)}
      />
    </div>
  );
};
