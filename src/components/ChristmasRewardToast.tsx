import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Gift, PartyPopper, Snowflake, Sparkles, X } from 'lucide-react';
import {
  ChristmasCosmeticId,
  ChristmasShopItem,
  subscribeChristmasRewardNotifications,
  useChristmasSeasonActive,
} from '../lib/christmas2026';
import {
  subscribeNewYearSuitUnlockedNotification,
  useNewYearSeasonActive,
} from '../lib/newYear2027';
import { useDeviceDisplayMode } from '../lib/deviceMode';
import { useUiTheme } from '../lib/uiTheme';
import {
  SoftElfCapIcon,
  SoftNewYear2027SuitIcon,
  SoftOwlElfIcon,
  SoftOwlSantaIcon,
  SoftReindeerAntlersIcon,
  SoftReindeerSweaterIcon,
  SoftSantaHatIcon,
  SoftSantaSuitIcon,
} from './SoftShopIcons';

interface QueuedNotification {
  key: string;
  item: ChristmasShopItem;
  extraCount: number;
}

function renderRewardArtwork(id: ChristmasCosmeticId) {
  switch (id) {
    case 'santa_claus_suit':
      return <SoftSantaSuitIcon size={36} className="w-9 h-9" />;
    case 'reindeer_knit_suit':
      return <SoftReindeerSweaterIcon size={36} className="w-9 h-9" />;
    case 'santa_hat':
      return <SoftSantaHatIcon size={36} className="w-9 h-9" />;
    case 'reindeer_antlers':
    case 'owl_reindeer_antlers':
      return <SoftReindeerAntlersIcon size={36} className="w-9 h-9" />;
    case 'elf_hat':
      return <SoftElfCapIcon size={36} className="w-9 h-9" />;
    case 'owl_santa_suit':
      return <SoftOwlSantaIcon size={36} className="w-9 h-9" />;
    case 'owl_elf_coat':
      return <SoftOwlElfIcon size={36} className="w-9 h-9" />;
  }
}

interface ChristmasRewardNotificationHostProps {
  onOpenShop?: () => void;
}

const GARLAND_BULB_COLORS = ['#F43F5E', '#10B981', '#F59E0B', '#38BDF8', '#F43F5E', '#10B981', '#F59E0B'];

export const ChristmasRewardNotificationHost: React.FC<ChristmasRewardNotificationHostProps> = ({
  onOpenShop,
}) => {
  const christmasSeasonActive = useChristmasSeasonActive();
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const { resolvedUi } = useDeviceDisplayMode();
  const isMobileUi = resolvedUi === 'mobile';
  const isTvUi = resolvedUi === 'tv';

  const [queue, setQueue] = useState<QueuedNotification[]>([]);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!christmasSeasonActive) {
      setQueue([]);
      return;
    }
    return subscribeChristmasRewardNotifications((items) => {
      if (!items.length) return;
      setQueue((prev) => {
        const existingIds = new Set(prev.map((entry) => entry.item.id));
        const fresh = items.filter((item) => !existingIds.has(item.id));
        if (fresh.length === 0) return prev;
        const additions: QueuedNotification[] = fresh.map((item, idx) => ({
          key: `${item.id}_${Date.now()}_${idx}`,
          item,
          extraCount: 0,
        }));
        return [...prev, ...additions];
      });
    });
  }, [christmasSeasonActive]);

  const current = queue[0] ?? null;

  useEffect(() => {
    if (!current || paused || !christmasSeasonActive) return;
    const timer = window.setTimeout(() => {
      setQueue((prev) => prev.slice(1));
    }, 8500);
    return () => window.clearTimeout(timer);
  }, [current, paused, christmasSeasonActive]);

  if (!christmasSeasonActive) return null;

  const remainingQueuedCount = Math.max(0, queue.length - 1);

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[120] flex justify-center px-3 pt-2.5 sm:pt-3.5"
    >
      <AnimatePresence mode="wait">
        {current && (
          <motion.div
            key={current.key}
            initial={{ opacity: 0, y: -44, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -32, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            className={`pointer-events-auto relative w-full overflow-hidden border-2 border-emerald-500/80 bg-gradient-to-br from-rose-50 via-white to-emerald-50 shadow-[0_14px_38px_-10px_rgba(190,18,60,0.34)] ring-2 ring-rose-500/20 ${
              isTvUi
                ? 'max-w-xl rounded-3xl'
                : isMobileUi
                ? 'max-w-md rounded-2xl'
                : isNewUi
                ? 'max-w-lg rounded-3xl'
                : 'max-w-lg rounded-2xl'
            }`}
          >
            {/* Festive Christmas Top Ribbon & Fairy Lights Garland */}
            <div className="relative bg-gradient-to-r from-rose-700 via-red-600 to-emerald-700 px-3.5 py-2 text-white">
              {/* Twinkling garland wire */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/25">
                    <Gift className="h-3.5 w-3.5 text-amber-200" />
                  </span>
                  <span
                    className={`truncate font-bold tracking-wide text-amber-50 ${
                      isNewUi ? 'font-fredoka text-xs sm:text-sm' : 'text-xs uppercase'
                    }`}
                  >
                    Holiday Quest Completed
                  </span>
                </div>

                {/* Miniature glowing lights */}
                <div className="hidden sm:flex items-center gap-2" aria-hidden="true">
                  {GARLAND_BULB_COLORS.map((color, idx) => (
                    <span
                      key={idx}
                      className="h-2.5 w-2 rounded-full"
                      style={{
                        backgroundColor: color,
                        boxShadow: `0 0 8px ${color}`,
                      }}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setQueue((prev) => prev.slice(1))}
                  className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg bg-white/15 text-white/90 hover:bg-white/25 transition-colors cursor-pointer"
                  aria-label="Dismiss holiday reward notification"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {/* Frost trim line */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-white/50 via-sky-100 to-white/50 opacity-85"
              />
            </div>

            {/* Decorative floating snowflakes in background */}
            <Snowflake
              aria-hidden="true"
              className="pointer-events-none absolute right-5 bottom-2 h-14 w-14 text-sky-200/55 rotate-12"
            />

            {/* Notification Body */}
            <div className={`relative flex items-center gap-3.5 ${isTvUi ? 'p-4.5' : 'p-3.5 sm:p-4'}`}>
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-rose-200 bg-gradient-to-br from-rose-50 via-white to-emerald-50 shadow-inner">
                {renderRewardArtwork(current.item.id)}
                <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs ring-2 ring-white">
                  <Sparkles className="h-3 w-3" />
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4
                    className={`font-bold text-slate-900 leading-tight ${
                      isNewUi ? 'font-fredoka' : 'font-display'
                    } ${isTvUi ? 'text-lg' : 'text-sm sm:text-base'}`}
                  >
                    {current.item.title} Unlocked!
                  </h4>
                  {remainingQueuedCount > 0 && (
                    <span className="text-[11px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded-md">
                      +{remainingQueuedCount} more
                    </span>
                  )}
                </div>

                <p className={`${isTvUi ? 'text-sm' : 'text-xs'} text-emerald-800 font-medium`}>
                  Task finished: <span className="font-bold">{current.item.taskTitle}</span>
                </p>

                <div className="pt-1 flex flex-wrap items-center gap-2">
                  {onOpenShop && (
                    <button
                      type="button"
                      onClick={() => {
                        setQueue((prev) => prev.slice(1));
                        onOpenShop();
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-emerald-600 hover:from-rose-700 hover:to-emerald-700 px-3 font-semibold text-white shadow-xs transition-all cursor-pointer ${
                        isMobileUi
                          ? 'min-h-[44px] text-xs'
                          : isTvUi
                          ? 'min-h-[44px] text-sm px-4'
                          : 'py-1.5 text-xs'
                      }`}
                    >
                      <span>View &amp; Equip in Shop</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface NewYearRewardNotificationHostProps {
  onOpenShop?: () => void;
}

const CONFETTI_DOT_COLORS = ['#EAB308', '#F08074', '#64A9A3', '#1E3A5F', '#EAB308', '#F08074', '#64A9A3'];

export const NewYearRewardNotificationHost: React.FC<NewYearRewardNotificationHostProps> = ({
  onOpenShop,
}) => {
  const newYearSeasonActive = useNewYearSeasonActive();
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const { resolvedUi } = useDeviceDisplayMode();
  const isMobileUi = resolvedUi === 'mobile';
  const isTvUi = resolvedUi === 'tv';

  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!newYearSeasonActive) {
      setVisible(false);
      return;
    }
    return subscribeNewYearSuitUnlockedNotification(() => {
      setVisible(true);
    });
  }, [newYearSeasonActive]);

  useEffect(() => {
    if (!visible || paused || !newYearSeasonActive) return;
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 9000);
    return () => window.clearTimeout(timer);
  }, [visible, paused, newYearSeasonActive]);

  if (!newYearSeasonActive) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[120] flex justify-center px-3 pt-2.5 sm:pt-3.5"
    >
      <AnimatePresence mode="wait">
        {visible && (
          <motion.div
            key="new-year-suit-unlocked"
            initial={{ opacity: 0, y: -44, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -32, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            className={`pointer-events-auto relative w-full overflow-hidden border-2 border-amber-400/90 bg-gradient-to-br from-[#FFFDF4] via-white to-[#EEF4FA] shadow-[0_14px_38px_-10px_rgba(30,58,95,0.32)] ring-2 ring-amber-300/30 ${
              isTvUi
                ? 'max-w-xl rounded-3xl'
                : isMobileUi
                ? 'max-w-md rounded-2xl'
                : isNewUi
                ? 'max-w-lg rounded-3xl'
                : 'max-w-lg rounded-2xl'
            }`}
          >
            <div className="relative bg-gradient-to-r from-[#1E3A5F] via-[#274C77] to-[#1E3A5F] px-3.5 py-2 text-white">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 ring-1 ring-amber-300/40">
                    <PartyPopper className="h-3.5 w-3.5 text-amber-300" />
                  </span>
                  <span
                    className={`truncate font-bold tracking-wide text-amber-100 ${
                      isNewUi ? 'font-fredoka text-xs sm:text-sm' : 'text-xs uppercase'
                    }`}
                  >
                    New Year Quest Completed
                  </span>
                </div>

                <div className="hidden sm:flex items-center gap-2" aria-hidden="true">
                  {CONFETTI_DOT_COLORS.map((color, idx) => (
                    <span
                      key={idx}
                      className="h-2.5 w-2 rounded-sm rotate-12"
                      style={{
                        backgroundColor: color,
                      }}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setVisible(false)}
                  className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg bg-white/15 text-white/90 hover:bg-white/25 transition-colors cursor-pointer"
                  aria-label="Dismiss New Year reward notification"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className={`relative flex items-center gap-3.5 ${isTvUi ? 'p-4.5' : 'p-3.5 sm:p-4'}`}>
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-sky-50 shadow-inner">
                <SoftNewYear2027SuitIcon size={36} className="w-9 h-9" />
                <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#1E3A5F] text-amber-300 shadow-xs ring-2 ring-white">
                  <Sparkles className="h-3 w-3" />
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <h4
                  className={`font-bold text-slate-900 leading-tight ${
                    isNewUi ? 'font-fredoka' : 'font-display'
                  } ${isTvUi ? 'text-lg' : 'text-sm sm:text-base'}`}
                >
                  2027 New Year Suit Unlocked!
                </h4>
                <p className={`${isTvUi ? 'text-sm' : 'text-xs'} text-[#1E3A5F] font-medium`}>
                  Quest finished: <span className="font-bold">20 Camps + 1,000 XP</span>
                </p>

                <div className="pt-1 flex flex-wrap items-center gap-2">
                  {onOpenShop && (
                    <button
                      type="button"
                      onClick={() => {
                        setVisible(false);
                        onOpenShop();
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1E3A5F] to-amber-600 hover:from-[#162C49] hover:to-amber-700 px-3 font-semibold text-white shadow-xs transition-all cursor-pointer ${
                        isMobileUi
                          ? 'min-h-[44px] text-xs'
                          : isTvUi
                          ? 'min-h-[44px] text-sm px-4'
                          : 'py-1.5 text-xs'
                      }`}
                    >
                      <span>Equip in Shop</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
