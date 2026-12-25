import React from 'react';
import {
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  Flame,
  Inbox,
  Layers,
  LogOut,
  Mountain,
  Plus,
  Send,
  Settings,
  Tv,
  Zap,
} from 'lucide-react';
import { CURRENCY_SHORT, STARTER_TRAIL_COINS } from '../lib/focusCoins';
import { APP_VERSION_LABEL } from '../lib/version';
import { StudyCourse, UserProfile } from '../types/study';
import { MobileNavTabId, WorkspaceNavItem } from './MobileWorkspaceShell';
import { StreakFlameIcon } from './StreakFlameIcon';
import { TrailCoinIcon } from './SoftCurrencyIcons';
import { AppLogo } from './AppLogo';
import {
  ChristmasCardOrnaments,
  ChristmasMarginLightsFrame,
  NewYearCardOrnaments,
  NewYearMarginBuntingFrame,
} from './ChristmasAtmosphere';

interface TvWorkspaceShellProps {
  activeTab: MobileNavTabId;
  onSelectTab: (tab: MobileNavTabId) => void;
  navItems: WorkspaceNavItem[];
  courses: StudyCourse[];
  selectedCourse: StudyCourse | null;
  onSelectCourse: (courseId: string) => void;
  profile: UserProfile;
  dueCount: number;
  doubleRationsActive: boolean;
  doubleRationsRemainingLabel: string;
  isAdmin: boolean;
  totalAdminInboxPendingCount: number;
  onOpenUpload: () => void;
  onOpenAdminInbox: () => void;
  onRequestChapter: () => void;
  onSignOut: () => void;
  christmasActive?: boolean;
  newYearActive?: boolean;
  children: React.ReactNode;
}

export const TvWorkspaceShell: React.FC<TvWorkspaceShellProps> = ({
  activeTab,
  onSelectTab,
  navItems,
  courses,
  selectedCourse,
  onSelectCourse,
  profile,
  isAdmin,
  totalAdminInboxPendingCount,
  onOpenUpload,
  onOpenAdminInbox,
  onRequestChapter,
  onSignOut,
  christmasActive = false,
  newYearActive = false,
  children,
}) => {
  const isSeasonalPageActive = Boolean(
    (christmasActive || newYearActive) && (activeTab === 'library' || activeTab === 'shop')
  );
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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 10-Foot Smart TV Light Header */}
      <header className="bg-white border-b border-slate-200 shadow-2xs px-5 sm:px-8 lg:px-10 py-3.5">
        <div className="w-full flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab('library')}
              className="inline-flex items-center gap-2.5 px-3 py-2 min-h-[48px] rounded-2xl hover:bg-slate-100 text-slate-900 transition-colors cursor-pointer"
              aria-label="Alpinova TV Home"
            >
              <AppLogo size="sm" showWordmark={true} badge="TV" />
            </button>
          </div>

          <nav aria-label="TV Primary Navigation" className="flex flex-wrap items-center gap-1.5">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[46px] rounded-xl text-sm font-semibold whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-emerald-600 text-white font-bold shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-900 border border-slate-200/80'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 tabular-nums shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab('leaderboard')}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[46px] rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-fredoka text-sm"
              title="Daily Streak"
            >
              <StreakFlameIcon size={18} animated className="w-[18px] h-[18px] shrink-0" />
              <span>{profile.streakDays || 0}d</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('shop')}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[46px] rounded-xl bg-yellow-50 border border-yellow-300 text-yellow-900 font-fredoka text-sm"
              title="Coins & Shop"
            >
              <TrailCoinIcon size={17} animated className="w-4 h-4 shrink-0" />
              <span>
                {(profile.coins ?? STARTER_TRAIL_COINS).toLocaleString()} {CURRENCY_SHORT}
              </span>
            </button>

            {isAdmin ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenAdminInbox}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[46px] rounded-xl bg-slate-100 border border-slate-200 text-slate-800 text-sm font-semibold"
                >
                  <Inbox className="w-4 h-4 text-amber-600" />
                  <span>Inbox ({totalAdminInboxPendingCount})</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenUpload}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[46px] rounded-xl bg-emerald-600 text-white text-sm font-bold"
                >
                  <Plus className="w-4 h-4" />
                  <span>Upload</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onRequestChapter}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[46px] rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold"
              >
                <Send className="w-4 h-4" />
                <span>Request</span>
              </button>
            )}

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[46px] rounded-xl bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 hover:text-slate-900 text-sm font-semibold"
              title={`Sign Out (${profile.displayName})`}
            >
              <LogOut className="w-4 h-4" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main 10-Foot Light Stage */}
      <main
        className={`flex-1 w-full ${
          isSeasonalPageActive ? '' : 'px-5 sm:px-8 lg:px-10 py-6'
        }`}
      >
        {showChapterBar && selectedCourse && (
          <div className="mb-6 rounded-2xl bg-white border border-slate-200 shadow-2xs p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono uppercase tracking-wider text-emerald-700 font-semibold">
                Active Chapter
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-sm font-semibold text-slate-700">{selectedCourse.subject}</span>
            </div>

            <div className="flex items-center gap-2.5 flex-1 min-w-[280px]">
              <button
                type="button"
                disabled={!prevCourse}
                onClick={() => prevCourse && onSelectCourse(prevCourse.id)}
                className="inline-flex items-center gap-1.5 px-4 min-h-[48px] rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-sm font-semibold disabled:opacity-35"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>

              <select
                aria-label="Select Active Chapter"
                value={selectedCourse.id}
                onChange={(e) => onSelectCourse(e.target.value)}
                className="flex-1 min-w-0 min-h-[48px] px-4 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 text-sm font-semibold focus:outline-none"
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
                onClick={() => nextCourse && onSelectCourse(nextCourse.id)}
                className="inline-flex items-center gap-1.5 px-4 min-h-[48px] rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-sm font-semibold disabled:opacity-35"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {isSeasonalPageActive ? (
          newYearActive ? (
            <NewYearMarginBuntingFrame className="min-h-full">
              <div className="px-2 sm:px-4 lg:px-6">{children}</div>
            </NewYearMarginBuntingFrame>
          ) : (
            <ChristmasMarginLightsFrame
              enableButtonSnow={activeTab === 'library'}
              className="min-h-full"
            >
              <div className="px-2 sm:px-4 lg:px-6">{children}</div>
            </ChristmasMarginLightsFrame>
          )
        ) : (
          children
        )}
      </main>

      {/* Crisp Light TV Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white py-4 px-5 sm:px-8 lg:px-10 text-xs text-slate-600">
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-slate-900 text-sm">Alpinova™ TV</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              {APP_VERSION_LABEL}
            </span>
            <span className="text-slate-300">·</span>
            <span>D-Pad Arrows: Move</span>
            <span>·</span>
            <span>OK / Enter: Select</span>
            <span>·</span>
            <span>Back / Esc: Return</span>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 font-semibold"
          >
            <Settings className="w-3.5 h-3.5 text-emerald-700" />
            <span>Change Display Mode</span>
          </button>
        </div>
      </footer>
    </div>
  );
};

interface TvLibraryHeroBannerProps {
  selectedCourse: StudyCourse | null;
  coursesCount: number;
  dueCount: number;
  streakDays: number;
  isAdmin: boolean;
  christmasActive?: boolean;
  newYearActive?: boolean;
  onLaunchTab: (tab: MobileNavTabId) => void;
  onOpenYearOverview: () => void;
}

export const TvLibraryHeroBanner: React.FC<TvLibraryHeroBannerProps> = ({
  selectedCourse,
  coursesCount,
  dueCount,
  streakDays,
  isAdmin,
  christmasActive = false,
  newYearActive = false,
  onLaunchTab,
  onOpenYearOverview,
}) => {
  const isHeroSeasonal = christmasActive || newYearActive;
  return (
    <section
      className={`relative overflow-hidden rounded-3xl p-6 lg:p-8 shadow-sm space-y-6 ${
        isHeroSeasonal
          ? newYearActive
            ? 'bg-gradient-to-br from-[#FFFDF4] via-[#FEF9E7] to-[#EEF4FA] border-2 border-amber-300/90'
            : 'christmas-card-hero border-2 border-emerald-300/90'
          : 'bg-gradient-to-br from-white via-emerald-50/40 to-sky-50/40 border border-slate-200'
      }`}
    >
      {newYearActive ? (
        <NewYearCardOrnaments variant="hero" />
      ) : christmasActive ? (
        <ChristmasCardOrnaments variant="hero" />
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="space-y-2 max-w-4xl flex-1">
          <p
            className={`text-xs font-mono uppercase tracking-widest font-semibold flex items-center gap-2 ${
              newYearActive ? 'text-[#1E3A5F]' : 'text-emerald-700'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>
              {newYearActive
                ? 'New Year Celebration Stage · '
                : christmasActive
                ? 'Winter Holiday Stage · '
                : ''}
              {isAdmin ? 'Curator TV Stage' : 'Living Room Study Stage'} · {coursesCount} Chapters
            </span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {selectedCourse ? selectedCourse.title : 'Choose a Chapter Below to Start'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
            {selectedCourse?.summary?.overview ||
              'Use your TV remote directional pad to select a chapter, read study notes, explore camps, or play Mountain Climb.'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 tabular-nums">
          <div className="px-4 py-3 rounded-2xl bg-white border border-slate-200 text-center shadow-2xs">
            <p className="text-xs text-slate-500 flex items-center justify-center gap-1">
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              <span>Streak</span>
            </p>
            <p className="font-display text-xl font-bold text-slate-900 mt-0.5">{streakDays}d</p>
          </div>
          <div className="px-4 py-3 rounded-2xl bg-white border border-slate-200 text-center shadow-2xs">
            <p className="text-xs text-slate-500 flex items-center justify-center gap-1">
              <Layers className="w-3.5 h-3.5 text-sky-600" />
              <span>Due Cards</span>
            </p>
            <p className="font-display text-xl font-bold text-slate-900 mt-0.5">{dueCount}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          data-tv-autofocus="true"
          onClick={() => onLaunchTab('climb')}
          className="flex items-center justify-center gap-2.5 px-4 py-3.5 min-h-[54px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm"
        >
          <Compass className="w-5 h-5" />
          <span>Start Climb</span>
        </button>

        <button
          type="button"
          onClick={() => onLaunchTab('notes')}
          className="flex items-center justify-center gap-2.5 px-4 py-3.5 min-h-[54px] rounded-2xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-900 font-semibold text-sm shadow-2xs"
        >
          <FileText className="w-5 h-5 text-emerald-600" />
          <span>Read Notes</span>
        </button>

        <button
          type="button"
          onClick={() => onLaunchTab('quiz')}
          className="flex items-center justify-center gap-2.5 px-4 py-3.5 min-h-[54px] rounded-2xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-900 font-semibold text-sm shadow-2xs"
        >
          <Zap className="w-5 h-5 text-amber-500" />
          <span>Chapter Quiz</span>
        </button>

        <button
          type="button"
          onClick={() => onLaunchTab('mountain-climb')}
          className="flex items-center justify-center gap-2.5 px-4 py-3.5 min-h-[54px] rounded-2xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-900 font-semibold text-sm shadow-2xs"
        >
          <Mountain className="w-5 h-5 text-sky-600" />
          <span>Mountain Climb</span>
        </button>

        <button
          type="button"
          onClick={dueCount > 0 ? () => onLaunchTab('flashcards') : onOpenYearOverview}
          className="flex items-center justify-center gap-2.5 px-4 py-3.5 min-h-[54px] rounded-2xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-900 font-semibold text-sm shadow-2xs"
        >
          {dueCount > 0 ? (
            <>
              <Layers className="w-5 h-5 text-sky-600" />
              <span>Review {dueCount} Cards</span>
            </>
          ) : (
            <>
              <Calendar className="w-5 h-5 text-emerald-600" />
              <span>2026 Overview</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
};
