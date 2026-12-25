import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Gift,
  Loader2,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { resolveAvatarConfig } from '../lib/avatars';
import { CURRENCY_NAME, STARTER_TRAIL_COINS } from '../lib/focusCoins';
import {
  NEW_YEAR_2027_BASE_COINS,
  NEW_YEAR_2027_FREEZE_BONUS_COINS,
  NEW_YEAR_2027_SUIT_ID,
} from '../lib/newYear2027';
import {
  isQuizSoundMuted,
  playCoinSound,
  playCorrectSound,
  setQuizSoundMuted,
} from '../lib/quizAudio';
import {
  claimNewYear2027Reward,
  MAX_STREAK_FREEZES,
  NewYear2027ClaimResult,
  NewYearRewardAlreadyClaimedError,
  updateUserAvatar,
} from '../services/firestoreService';
import { UserProfile } from '../types/study';
import { TrailCoinIcon } from './SoftCurrencyIcons';
import { SoftNewYear2027SuitIcon, SoftTwinFreezeIcon } from './SoftShopIcons';
import { UserAvatar } from './UserAvatar';

interface NewYear2027CelebrationModalProps {
  isOpen: boolean;
  uid: string;
  profile: UserProfile;
  onClose: () => void;
  onProfileUpdated?: (updated: UserProfile) => void;
}

type CelebrationStep = 0 | 1 | 2 | 3;

const CONFETTI_PARTICLES = [
  { x: '8%', y: '14%', color: '#FDE047', delay: 0.1, size: 7 },
  { x: '18%', y: '28%', color: '#34D399', delay: 0.4, size: 5 },
  { x: '27%', y: '10%', color: '#38BDF8', delay: 0.2, size: 6 },
  { x: '42%', y: '16%', color: '#FBBF24', delay: 0.55, size: 5 },
  { x: '58%', y: '12%', color: '#F472B6', delay: 0.15, size: 6 },
  { x: '73%', y: '22%', color: '#34D399', delay: 0.65, size: 7 },
  { x: '85%', y: '13%', color: '#FDE047', delay: 0.3, size: 6 },
  { x: '91%', y: '30%', color: '#38BDF8', delay: 0.5, size: 5 },
  { x: '14%', y: '72%', color: '#FBBF24', delay: 0.35, size: 6 },
  { x: '84%', y: '75%', color: '#34D399', delay: 0.25, size: 6 },
];

export const NewYear2027CelebrationModal: React.FC<NewYear2027CelebrationModalProps> = ({
  isOpen,
  uid,
  profile,
  onClose,
  onProfileUpdated,
}) => {
  const [step, setStep] = useState<CelebrationStep>(0);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [alreadyClaimedNotice, setAlreadyClaimedNotice] = useState(false);
  const [claimResult, setClaimResult] = useState<NewYear2027ClaimResult | null>(null);
  const [equippingSuit, setEquippingSuit] = useState(false);
  const [suitEquipped, setSuitEquipped] = useState(false);
  const [animatedCoinDisplay, setAnimatedCoinDisplay] = useState(0);
  const [soundMuted, setSoundMutedState] = useState(() => isQuizSoundMuted());
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setStep(0);
      setClaiming(false);
      setClaimError(null);
      setAlreadyClaimedNotice(false);
      setClaimResult(null);
      setEquippingSuit(false);
      setSuitEquipped(false);
      setAnimatedCoinDisplay(0);
    } else {
      setAlreadyClaimedNotice(Boolean(profile.newYear2027Claimed));
      setSuitEquipped(profile.avatar?.outfit === NEW_YEAR_2027_SUIT_ID);
    }
  }, [isOpen, profile.avatar?.outfit, profile.newYear2027Claimed]);

  // Animate coin counter on Step 2 (and bonus coins on Step 3 when maxed)
  useEffect(() => {
    if (!isOpen) return;
    if (step === 2) {
      if (!soundMuted) playCoinSound();
      if (reducedMotion) {
        setAnimatedCoinDisplay(NEW_YEAR_2027_BASE_COINS);
        return;
      }
      setAnimatedCoinDisplay(0);
      const start = performance.now();
      const duration = 850;
      let raf = 0;
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setAnimatedCoinDisplay(Math.round(eased * NEW_YEAR_2027_BASE_COINS));
        if (progress < 1) {
          raf = window.requestAnimationFrame(tick);
        }
      };
      raf = window.requestAnimationFrame(tick);
      return () => window.cancelAnimationFrame(raf);
    }
    if (step === 3 && !soundMuted) {
      if (claimResult?.freezesAlreadyMaxed) {
        playCoinSound();
      } else {
        playCorrectSound(4);
      }
    }
  }, [step, isOpen, reducedMotion, soundMuted, claimResult?.freezesAlreadyMaxed]);

  const previewAvatarWithSuit = useMemo(() => {
    const base = resolveAvatarConfig(profile.avatar, uid);
    return {
      ...base,
      outfit: NEW_YEAR_2027_SUIT_ID,
    };
  }, [profile.avatar, uid]);

  if (!isOpen) return null;

  const handleToggleMute = () => {
    const next = !soundMuted;
    setQuizSoundMuted(next);
    setSoundMutedState(next);
  };

  const handleClaimAndReveal = async () => {
    if (claiming) return;
    setClaimError(null);
    setClaiming(true);
    try {
      const result = await claimNewYear2027Reward(uid, profile);
      setClaimResult(result);
      onProfileUpdated?.(result.updatedProfile);
      if (!soundMuted) {
        playCorrectSound(3);
      }
      setStep(1);
    } catch (err) {
      if (err instanceof NewYearRewardAlreadyClaimedError) {
        setAlreadyClaimedNotice(true);
        setClaimError(null);
      } else {
        setClaimError(
          err instanceof Error
            ? err.message
            : 'Unable to claim your New Year 2027 reward right now.'
        );
      }
    } finally {
      setClaiming(false);
    }
  };

  const handleEquipSuitNow = async () => {
    if (equippingSuit || suitEquipped) return;
    setEquippingSuit(true);
    try {
      const latestProfile = claimResult?.updatedProfile || profile;
      const saved = await updateUserAvatar(uid, previewAvatarWithSuit, latestProfile);
      const nextProf: UserProfile = {
        ...latestProfile,
        avatar: saved,
      };
      onProfileUpdated?.(nextProf);
      setSuitEquipped(true);
      if (!soundMuted) playCorrectSound(2);
    } catch {
      // Allow continuing smoothly even if avatar save fails
    } finally {
      setEquippingSuit(false);
    }
  };

  const currentWalletAfterClaim =
    claimResult?.newCoinsBalance ?? profile.coins ?? STARTER_TRAIL_COINS;

  const currentStepLabel =
    step === 0 ? 'Happy New Year 2027' : `Reward ${step} of 3`;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#050A17] text-slate-100 flex flex-col overflow-y-auto select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Happy New Year 2027 Celebration"
    >
      {/* Ambient Aurora & Festive Starlight Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[780px] h-[460px] rounded-full bg-gradient-to-br from-amber-400/20 via-emerald-500/15 to-sky-500/15 blur-3xl" />
        <div className="absolute -bottom-32 left-1/4 w-[540px] h-[360px] rounded-full bg-emerald-500/15 blur-3xl" />
        {CONFETTI_PARTICLES.map((p, idx) => (
          <motion.span
            key={idx}
            style={{
              left: p.x,
              top: p.y,
              width: p.size,
              height: p.size,
              backgroundColor: p.color,
            }}
            className="absolute rounded-full"
            initial={reducedMotion ? { opacity: 0.7 } : { opacity: 0.2, scale: 0.7 }}
            animate={
              reducedMotion
                ? { opacity: 0.75 }
                : { opacity: [0.35, 1, 0.35], scale: [0.8, 1.35, 0.8], y: [0, -8, 0] }
            }
            transition={{
              duration: 2.6,
              delay: p.delay,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>

      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-5 sm:px-8 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/35 text-xs font-mono font-bold text-amber-300 whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{currentStepLabel}</span>
          </span>
          <div className="hidden sm:flex items-center gap-1.5">
            {[0, 1, 2, 3].map((dot) => (
              <span
                key={dot}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  step === dot
                    ? 'w-7 bg-amber-400'
                    : step > dot
                    ? 'w-3 bg-emerald-400'
                    : 'w-2 bg-white/20'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={soundMuted ? 'Unmute celebration audio' : 'Mute celebration audio'}
            className="inline-flex items-center gap-1.5 px-3 h-10 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            {soundMuted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            )}
            <span className="hidden sm:inline">{soundMuted ? 'Muted' : 'Sound On'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close celebration"
            className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>
      </header>

      {/* Main Centered Reveal Stage */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 sm:px-8 py-6">
        <div className="w-full max-w-2xl mx-auto">
          <AnimatePresence mode="wait">
            {step === 0 && (
              <motion.div
                key="ny-step-0"
                initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -14, scale: 0.98 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="text-center space-y-7"
              >
                {/* Festive 2027 Medallion */}
                <div className="mx-auto w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-gradient-to-br from-amber-300 via-yellow-400 to-emerald-500 p-[3px] shadow-2xl shadow-amber-500/25">
                  <div className="w-full h-full rounded-full bg-[#091124] flex flex-col items-center justify-center">
                    <Sparkles className="w-6 h-6 text-amber-300 mb-1" />
                    <span className="font-mono text-2xl sm:text-3xl font-extrabold text-white tracking-wider leading-none">
                      2027
                    </span>
                    <span className="text-[10px] font-mono tracking-widest text-emerald-400 mt-1">
                      ALPINOVA™
                    </span>
                  </div>
                </div>

                <div className="space-y-4">
                  <p className="text-xs sm:text-sm font-mono uppercase tracking-widest text-emerald-400">
                    1st January 2027 · A Special New Year Gift
                  </p>
                  <h1 className="font-display text-4xl sm:text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-yellow-300 to-emerald-300 tracking-tight leading-tight">
                    Happy New Year 2027!
                  </h1>
                  <p className="text-base sm:text-xl text-slate-200 leading-relaxed max-w-xl mx-auto">
                    Thank you for climbing with us in 2026! We can&apos;t wait to reach new peaks with you in 2027 too.
                  </p>
                </div>

                {/* Teaser of 3 Gifts */}
                <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto text-left">
                  <div className="p-3.5 rounded-2xl bg-white/[0.05] border border-white/10 space-y-1">
                    <span className="text-[10px] font-mono text-amber-300 uppercase">Gift 01</span>
                    <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                      2027 New Year Suit
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white/[0.05] border border-white/10 space-y-1">
                    <span className="text-[10px] font-mono text-amber-300 uppercase">Gift 02</span>
                    <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                      +250 {CURRENCY_NAME}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white/[0.05] border border-white/10 space-y-1">
                    <span className="text-[10px] font-mono text-cyan-300 uppercase">Gift 03</span>
                    <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                      Streak Freeze Refill
                    </p>
                  </div>
                </div>

                {claimError && (
                  <div className="max-w-md mx-auto p-3.5 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-xs sm:text-sm flex items-start gap-2.5 text-left">
                    <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                    <span>{claimError}</span>
                  </div>
                )}

                {alreadyClaimedNotice ? (
                  <div className="space-y-4 max-w-md mx-auto">
                    <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-sm flex items-center justify-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      <span>
                        Your New Year 2027 gift bundle has already been claimed on this account!
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-all cursor-pointer"
                    >
                      <span>Return to Library</span>
                    </button>
                  </div>
                ) : (
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={claiming}
                      onClick={handleClaimAndReveal}
                      className="w-full sm:w-auto min-w-[260px] inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-base shadow-xl shadow-amber-500/25 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-60"
                    >
                      {claiming ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Unlocking Your Rewards...</span>
                        </>
                      ) : (
                        <>
                          <Gift className="w-5 h-5" />
                          <span>Continue</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {step === 1 && (
              <motion.div
                key="ny-step-1"
                initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 20, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -16 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="text-center space-y-6"
              >
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-xs font-mono font-bold text-indigo-200">
                    Limited-Time Quest · Jan 1–9
                  </span>
                  <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
                    2027 New Year Suit
                  </h2>
                  <p className="text-sm sm:text-base text-slate-300 max-w-lg mx-auto">
                    Complete <strong className="text-amber-300">20 Camps</strong> and earn <strong className="text-amber-300">1,000 XP</strong> in the Shop Quest between <strong className="text-white">Jan 1 and Jan 9</strong> to unlock this festive suit for free!
                  </p>
                </div>

                {/* Live Showcase */}
                <div className="relative max-w-md mx-auto rounded-3xl bg-gradient-to-br from-slate-900 via-[#0E1A30] to-indigo-950/90 border-2 border-amber-400/50 p-6 shadow-2xl">
                  <div className="flex items-center justify-center gap-6">
                    <div className="relative">
                      <UserAvatar
                        avatar={previewAvatarWithSuit}
                        seed={uid}
                        name={profile.displayName}
                        size={128}
                        className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl border-4 border-amber-300/80 shadow-xl"
                      />
                      <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-mono text-[10px] font-extrabold tracking-wider shadow">
                        2027 EDITION
                      </span>
                    </div>
                    <div className="flex flex-col items-center space-y-2">
                      <div className="w-16 h-16 rounded-2xl bg-slate-950/80 border border-amber-400/40 flex items-center justify-center">
                        <SoftNewYear2027SuitIcon size={44} className="w-11 h-11" />
                      </div>
                      <span className="text-[11px] font-mono text-amber-300 font-semibold">
                        {profile.unlockedCosmetics?.includes(NEW_YEAR_2027_SUIT_ID)
                          ? 'Unlocked in Inventory ✓'
                          : '20 Camps + 1,000 XP Quest'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-center">
                    {profile.unlockedCosmetics?.includes(NEW_YEAR_2027_SUIT_ID) ? (
                      <button
                        type="button"
                        disabled={equippingSuit || suitEquipped}
                        onClick={handleEquipSuitNow}
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          suitEquipped
                            ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                            : 'bg-white/10 hover:bg-white/15 border border-white/20 text-white'
                        }`}
                      >
                        {equippingSuit ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : suitEquipped ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                        )}
                        <span>
                          {suitEquipped
                            ? 'Equipped on Your Avatar ✓'
                            : equippingSuit
                            ? 'Equipping...'
                            : 'Equip 2027 Suit Now'}
                        </span>
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-amber-200">
                        Visit the Shop page to track your New Year Quest progress!
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="w-full sm:w-auto min-w-[240px] inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-base shadow-xl shadow-amber-500/20 transition-all cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="ny-step-2"
                initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 20, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -16 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="text-center space-y-6"
              >
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-xs font-mono font-bold text-amber-200">
                    Reward 2 of 3 · {CURRENCY_NAME}
                  </span>
                  <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
                    +{NEW_YEAR_2027_BASE_COINS} {CURRENCY_NAME}
                  </h2>
                  <p className="text-sm sm:text-base text-slate-300 max-w-md mx-auto">
                    Added directly to your wallet so you can gear up for new peaks in 2027.
                  </p>
                </div>

                {/* Celebratory Coin Showcase */}
                <div className="max-w-sm mx-auto rounded-3xl bg-gradient-to-br from-amber-500/15 via-slate-900 to-yellow-500/10 border-2 border-amber-400/50 p-7 shadow-2xl space-y-4">
                  <motion.div
                    initial={reducedMotion ? { scale: 1 } : { scale: 0.6, rotate: -12 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 16 }}
                    className="mx-auto w-24 h-24 rounded-3xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center shadow-inner"
                  >
                    <TrailCoinIcon size={58} className="w-14 h-14" />
                  </motion.div>

                  <div>
                    <div className="font-fredoka text-5xl sm:text-6xl font-extrabold text-amber-300 tabular-nums">
                      +{animatedCoinDisplay}
                    </div>
                    <p className="text-xs font-mono text-slate-300 mt-2">
                      Wallet Balance:{' '}
                      <strong className="text-white">
                        {currentWalletAfterClaim.toLocaleString()} {CURRENCY_NAME}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="w-full sm:w-auto min-w-[240px] inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-base shadow-xl shadow-amber-500/20 transition-all cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="ny-step-3"
                initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 20, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -16 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="text-center space-y-6"
              >
                {claimResult?.freezesAlreadyMaxed ? (
                  <>
                    <div className="space-y-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-xs font-mono font-bold text-cyan-200">
                        Reward 3 of 3 · Streak Freezes Bonus
                      </span>
                      <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight text-balance">
                        Streak Freezes Already Maxed (2/2)!
                      </h2>
                      <p className="text-sm sm:text-base text-slate-300 max-w-lg mx-auto">
                        Your Streak Freeze shields were already at the <strong className="text-cyan-300">2/2 maximum</strong> — so we awarded you <strong className="text-amber-300">+{NEW_YEAR_2027_FREEZE_BONUS_COINS} Bonus {CURRENCY_NAME}</strong> instead!
                      </p>
                    </div>

                    <div className="max-w-md mx-auto rounded-3xl bg-gradient-to-br from-cyan-500/15 via-slate-900 to-amber-500/15 border-2 border-cyan-400/45 p-7 shadow-2xl space-y-5">
                      <div className="flex items-center justify-center gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center">
                          <SoftTwinFreezeIcon size={40} className="w-10 h-10" />
                        </div>
                        <ArrowRight className="w-5 h-5 text-slate-400" />
                        <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
                          <TrailCoinIcon size={40} className="w-10 h-10" />
                        </div>
                      </div>

                      <div>
                        <div className="font-fredoka text-4xl sm:text-5xl font-extrabold text-amber-300">
                          +{NEW_YEAR_2027_FREEZE_BONUS_COINS} Bonus Coins
                        </div>
                        <p className="text-xs font-mono text-slate-300 mt-2">
                          2/2 Freeze Shields Ready · Updated Balance:{' '}
                          <strong className="text-white">
                            {currentWalletAfterClaim.toLocaleString()} Coins
                          </strong>
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-xs font-mono font-bold text-cyan-200">
                        Reward 3 of 3 · Streak Defense
                      </span>
                      <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
                        Full Streak Freeze Refill!
                      </h2>
                      <p className="text-sm sm:text-base text-slate-300 max-w-lg mx-auto">
                        Your Streak Freeze shields have been restored from{' '}
                        <strong className="text-cyan-300">
                          {claimResult?.freezesBefore ?? 0}/{MAX_STREAK_FREEZES}
                        </strong>{' '}
                        all the way to <strong className="text-cyan-300">2/2 Max Capacity</strong>!
                      </p>
                    </div>

                    <div className="max-w-md mx-auto rounded-3xl bg-gradient-to-br from-cyan-500/20 via-slate-900 to-indigo-950 border-2 border-cyan-400/50 p-7 shadow-2xl space-y-5">
                      <div className="mx-auto w-20 h-20 rounded-3xl bg-cyan-400/20 border border-cyan-300/50 flex items-center justify-center">
                        <SoftTwinFreezeIcon size={48} className="w-12 h-12" />
                      </div>

                      <div className="flex items-center justify-center gap-3">
                        {[1, 2].map((slot) => (
                          <motion.div
                            key={slot}
                            initial={reducedMotion ? { scale: 1 } : { scale: 0.7, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ delay: slot * 0.16, type: 'spring', stiffness: 260 }}
                            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-cyan-500/25 border border-cyan-300/60 text-cyan-100 text-xs font-bold"
                          >
                            <Snowflake className="w-4 h-4 text-cyan-300" />
                            <span>Shield #{slot} Active</span>
                          </motion.div>
                        ))}
                      </div>

                      <div className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-300">
                        <ShieldCheck className="w-4 h-4" />
                        <span>2 / 2 Streak Freezes Protected</span>
                      </div>
                    </div>
                  </>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full sm:w-auto min-w-[240px] inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-base shadow-xl shadow-emerald-500/25 transition-all cursor-pointer"
                  >
                    <span>Continue</span>
                    <CheckCircle2 className="w-5 h-5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
};
