import React, { useEffect, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Flame,
  Inbox,
  Layers,
  Loader2,
  LogOut,
  MoreHorizontal,
  Mountain,
  Pencil,
  Plus,
  Send,
  Settings,
  ShoppingBag,
  Trash2,
  Trophy,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CURRENCY_SHORT, STARTER_TRAIL_COINS } from '../lib/focusCoins';
import { StudyCourse, UserProfile } from '../types/study';
import { StreakFlameIcon } from './StreakFlameIcon';
import { FlashcardDeckIcon, TrailCoinIcon } from './SoftCurrencyIcons';
import { AppLogo } from './AppLogo';
import {
  ChristmasMarginLightsFrame,
  NewYearMarginBuntingFrame,
} from './ChristmasAtmosphere';

export type MobileNavTabId =
  | 'library'
  | 'notes'
  | 'quiz'
  | 'climb'
  | 'flashcards'
  | 'mountain-climb'
  | 'leaderboard'
  | 'shop'
  | 'settings'
  | 'strengths';

export interface WorkspaceNavItem {
  id: MobileNavTabId;
  label: string;
  fullLabel: string;
  icon: React.ReactNode;
  badge?: number;
}

interface MobileWorkspaceShellProps {
  activeTab: MobileNavTabId;
  onSelectTab: (tab: MobileNavTabId) => void;
  navItems: WorkspaceNavItem[];
  isNewUi: boolean;
  dueCount: number;
  courses: StudyCourse[];
  selectedCourse: StudyCourse | null;
  onSelectCourse: (courseId: string) => void;
  profile: UserProfile;
  doubleRationsActive: boolean;
  doubleRationsRemainingLabel: string;
  isAdmin: boolean;
  totalAdminInboxPendingCount: number;
  isOnline: boolean;
  fromCache: boolean;
  onOpenUpload: () => void;
  onOpenAdminInbox: () => void;
  onOpenAdminQuotas: () => void;
  onRequestChapter: () => void;
  onEditCourse: (course: StudyCourse) => void;
  onDeleteCourse: (courseId: string) => void;
  confirmDeleteId: string | null;
  setConfirmDeleteId: (id: string | null) => void;
  deletingCourseId: string | null;
  onSignOut: () => void;
  christmasActive?: boolean;
  newYearActive?: boolean;
  children: React.ReactNode;
}

const PRIMARY_BOTTOM_TABS: MobileNavTabId[] = ['library', 'notes', 'climb', 'quiz'];
const SECONDARY_SHEET_TABS: MobileNavTabId[] = [
  'mountain-climb',
  'flashcards',
  'leaderboard',
  'shop',
  'settings',
];

export const MobileWorkspaceShell: React.FC<MobileWorkspaceShellProps> = ({
  activeTab,
  onSelectTab,
  navItems,
  isNewUi,
  dueCount,
  courses,
  selectedCourse,
  onSelectCourse,
  profile,
  doubleRationsActive,
  doubleRationsRemainingLabel,
  isAdmin,
  totalAdminInboxPendingCount,
  isOnline,
  fromCache,
  onOpenUpload,
  onOpenAdminInbox,
  onOpenAdminQuotas,
  onRequestChapter,
  onEditCourse,
  onDeleteCourse,
  confirmDeleteId,
  setConfirmDeleteId,
  deletingCourseId,
  onSignOut,
  christmasActive = false,
  newYearActive = false,
  children,
}) => {
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

  const isSeasonalPageActive = Boolean(
    (christmasActive || newYearActive) && (activeTab === 'library' || activeTab === 'shop')
  );
  const isSecondaryTabActive = SECONDARY_SHEET_TABS.includes(activeTab);
  const showChapterBar =
    courses.length > 0 &&
    selectedCourse &&
    (activeTab === 'notes' ||
      activeTab === 'quiz' ||
      activeTab === 'climb' ||
      activeTab === 'mountain-climb');

  const selectedIdx = selectedCourse
    ? courses.findIndex((c) => c.id === selectedCourse.id)
    : -1;
  const prevCourse = selectedIdx > 0 ? courses[selectedIdx - 1] : null;
  const nextCourse =
    selectedIdx >= 0 && selectedIdx < courses.length - 1 ? courses[selectedIdx + 1] : null;

  useEffect(() => {
    setMoreSheetOpen(false);
  }, [activeTab]);

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-200 ${
        isNewUi ? 'bg-[#FAF9F5] text-slate-800' : 'bg-slate-50 text-slate-900'
      }`}
    >
      {/* Compact 52px Mobile Top Header */}
      <header
        className={`sticky top-0 z-30 h-[52px] backdrop-blur border-b px-3.5 flex items-center justify-between gap-2 ${
          isNewUi
            ? 'bg-[#FAF9F5]/95 border-stone-200/80 shadow-2xs'
            : 'bg-white/95 border-slate-200'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectTab('library')}
          className="whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] flex items-center"
          aria-label="Alpinova Home"
        >
          <AppLogo size="xs" showWordmark={true} />
        </button>

        <div className="flex items-center gap-1.5 tabular-nums shrink-0">
          <button
            type="button"
            onClick={() => onSelectTab('leaderboard')}
            className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-fredoka text-xs cursor-pointer"
            title="Daily Streak"
          >
            {isNewUi ? (
              <StreakFlameIcon size={16} animated className="w-4 h-4 shrink-0" />
            ) : (
              <Flame className="w-3.5 h-3.5 text-amber-600" />
            )}
            <span>{profile.streakDays || 0}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('shop')}
            className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-xl bg-yellow-50 border border-yellow-300 text-yellow-900 font-fredoka text-xs cursor-pointer"
            title="Coins & Shop"
          >
            {isNewUi ? (
              <TrailCoinIcon size={15} animated className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <span className="font-bold text-yellow-600">{CURRENCY_SHORT}</span>
            )}
            <span>{(profile.coins ?? STARTER_TRAIL_COINS).toLocaleString()}</span>
            {doubleRationsActive && (
              <span className="text-[10px] font-sans font-bold text-amber-800">2x</span>
            )}
          </button>

          {isAdmin ? (
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1 px-3 min-h-[36px] rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
              aria-label="Upload PDF"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequestChapter}
              className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold cursor-pointer"
              aria-label="Request Chapter"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Request</span>
            </button>
          )}
        </div>
      </header>

      {/* Scrollable Mobile Stage */}
      <main
        className={`flex-1 w-full max-w-2xl mx-auto ${
          isSeasonalPageActive ? 'pb-20' : 'px-3.5 pt-4 pb-24'
        }`}
      >
        {/* Inline Touch Chapter Switcher on Study Tabs */}
        {showChapterBar && selectedCourse && (
          <div className="mb-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs p-2.5 space-y-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!prevCourse}
                onClick={() => {
                  if (prevCourse) {
                    onSelectCourse(prevCourse.id);
                    setConfirmDeleteId(null);
                  }
                }}
                aria-label="Previous Chapter"
                className="w-11 h-11 shrink-0 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-700 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <select
                aria-label="Active Chapter"
                value={selectedCourse.id}
                onChange={(e) => {
                  onSelectCourse(e.target.value);
                  setConfirmDeleteId(null);
                }}
                className="flex-1 min-w-0 h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={!nextCourse}
                onClick={() => {
                  if (nextCourse) {
                    onSelectCourse(nextCourse.id);
                    setConfirmDeleteId(null);
                  }
                }}
                aria-label="Next Chapter"
                className="w-11 h-11 shrink-0 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-700 disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {isAdmin && (
              <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onEditCourse(selectedCourse)}
                  className="inline-flex items-center gap-1 px-3 min-h-[36px] text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Chapter</span>
                </button>
                {confirmDeleteId === selectedCourse.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deletingCourseId === selectedCourse.id}
                      onClick={() => onDeleteCourse(selectedCourse.id)}
                      className="inline-flex items-center gap-1 px-3 min-h-[36px] text-xs font-semibold text-white bg-rose-600 rounded-xl disabled:opacity-50 cursor-pointer"
                    >
                      {deletingCourseId === selectedCourse.id && (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      )}
                      <span>Confirm</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 min-h-[36px] text-xs text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedCourse.id)}
                    className="inline-flex items-center gap-1 px-3 min-h-[36px] text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {isSeasonalPageActive ? (
          newYearActive ? (
            <NewYearMarginBuntingFrame>{children}</NewYearMarginBuntingFrame>
          ) : (
            <ChristmasMarginLightsFrame enableButtonSnow={activeTab === 'library'}>
              {children}
            </ChristmasMarginLightsFrame>
          )
        ) : (
          children
        )}
      </main>

      {/* Fixed 60px Bottom Thumb Tab Bar */}
      <nav
        aria-label="Phone Bottom Navigation"
        className={`fixed bottom-0 inset-x-0 z-30 h-[60px] border-t backdrop-blur grid grid-cols-5 px-1 pb-[env(safe-area-inset-bottom)] ${
          isNewUi
            ? 'bg-[#FAF9F5]/95 border-stone-200/90 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]'
            : 'bg-white/95 border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]'
        }`}
      >
        {PRIMARY_BOTTOM_TABS.map((tabId) => {
          const item = navItems.find((n) => n.id === tabId);
          if (!item) return null;
          const isActive = activeTab === tabId;
          return (
            <button
              key={tabId}
              type="button"
              onClick={() => {
                setMoreSheetOpen(false);
                onSelectTab(tabId);
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
                isActive ? 'text-emerald-700 font-bold' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <span
                className={`p-1 rounded-xl transition-colors ${
                  isActive ? 'bg-emerald-50 text-emerald-700' : ''
                }`}
              >
                {item.icon}
              </span>
              <span className="text-[11px] leading-none">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreSheetOpen((v) => !v)}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
            moreSheetOpen || isSecondaryTabActive
              ? 'text-emerald-700 font-bold'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <span
            className={`p-1 rounded-xl transition-colors ${
              moreSheetOpen || isSecondaryTabActive ? 'bg-emerald-50 text-emerald-700' : ''
            }`}
          >
            <MoreHorizontal className="w-[18px] h-[18px]" />
          </span>
          <span className="text-[11px] leading-none">More</span>
          {dueCount > 0 && (
            <span className="top-1 right-3 absolute min-w-[16px] h-4 px-1 rounded-full bg-sky-600 text-white text-[9px] font-mono font-bold flex items-center justify-center leading-none">
              {dueCount}
            </span>
          )}
        </button>
      </nav>

      {/* Slide-Up Bottom Sheet ("More" Hub) */}
      <AnimatePresence>
        {moreSheetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-xs flex items-end justify-center"
            onClick={() => setMoreSheetOpen(false)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-t-3xl bg-white border-t border-slate-200 shadow-2xl px-4 pt-3 pb-7 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              {/* Drag Handle */}
              <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto" />

              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-display text-base font-bold text-slate-900">
                    {profile.displayName}
                  </p>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                    {isOnline && !fromCache ? (
                      <>
                        <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Cloud Synced</span>
                      </>
                    ) : (
                      <>
                        <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                        <span>Offline Cache Active</span>
                      </>
                    )}
                    {doubleRationsActive && (
                      <span>· 2x XP ({doubleRationsRemainingLabel})</span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMoreSheetOpen(false)}
                  aria-label="Close menu"
                  className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Navigation Tiles */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false);
                    onSelectTab('mountain-climb');
                  }}
                  className={`flex items-center gap-3 p-3.5 rounded-2xl border text-left min-h-[54px] cursor-pointer ${
                    activeTab === 'mountain-climb'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <Mountain className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span className="text-sm font-semibold">Mountain Climb</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false);
                    onSelectTab('flashcards');
                  }}
                  className={`flex items-center gap-3 p-3.5 rounded-2xl border text-left min-h-[54px] cursor-pointer ${
                    activeTab === 'flashcards'
                      ? 'bg-sky-50 border-sky-400 text-sky-950 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  {isNewUi ? (
                    <FlashcardDeckIcon size={20} className="w-5 h-5 shrink-0" />
                  ) : (
                    <Layers className="w-5 h-5 text-sky-600 shrink-0" />
                  )}
                  <span className="text-sm font-semibold">Cards ({dueCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false);
                    onSelectTab('leaderboard');
                  }}
                  className={`flex items-center gap-3 p-3.5 rounded-2xl border text-left min-h-[54px] cursor-pointer ${
                    activeTab === 'leaderboard'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <Trophy className="w-5 h-5 text-amber-600 shrink-0" />
                  <span className="text-sm font-semibold">Ranks &amp; Streaks</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false);
                    onSelectTab('shop');
                  }}
                  className={`flex items-center gap-3 p-3.5 rounded-2xl border text-left min-h-[54px] cursor-pointer ${
                    activeTab === 'shop'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <ShoppingBag className="w-5 h-5 text-yellow-600 shrink-0" />
                  <span className="text-sm font-semibold">Trail Shop</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false);
                    onSelectTab('settings');
                  }}
                  className={`col-span-2 flex items-center gap-3 p-3.5 rounded-2xl border text-left min-h-[54px] cursor-pointer ${
                    activeTab === 'settings'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <Settings className="w-5 h-5 text-slate-700 shrink-0" />
                  <span className="text-sm font-semibold">Settings &amp; Device UI</span>
                </button>
              </div>

              {isAdmin && (
                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreSheetOpen(false);
                      onOpenAdminInbox();
                    }}
                    className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs font-semibold min-h-[46px] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Inbox className="w-4 h-4 text-amber-600" />
                      Admin Inbox
                    </span>
                    {totalAdminInboxPendingCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-600 text-white text-[10px] font-mono">
                        {totalAdminInboxPendingCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreSheetOpen(false);
                      onOpenAdminQuotas();
                    }}
                    className="flex items-center gap-2 p-3 rounded-2xl bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold min-h-[46px] cursor-pointer"
                  >
                    <Activity className="w-4 h-4 text-slate-600" />
                    <span>System Quotas</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setMoreSheetOpen(false);
                  onSignOut();
                }}
                className="w-full flex items-center justify-center gap-2 p-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold min-h-[48px] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
