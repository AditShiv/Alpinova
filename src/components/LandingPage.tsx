import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Brain,
  CheckCircle2,
  Cloud,
  Flame,
  FolderOpen,
  Layers,
  Presentation,
  QrCode,
  Send,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { useUiTheme } from '../lib/uiTheme';
import { StreakFlameIcon } from './StreakFlameIcon';
import { MobileDownloadButton } from './MobileDownloadButton';
import { APP_VERSION_LABEL } from '../lib/version';
import { AppLogo } from './AppLogo';

interface LandingPageProps {
  onGetStarted: () => void;
  onDeviceLogin?: () => void;
  hasSharedSummitLink?: boolean;
}

const HERO_IMG = '/src/assets/images/hero_study_summit_1795509105138.jpg';
const MASCOT_IMG = '/assets/aistudio/1001018692-Picsart-AiImageEnhancer_e0b5f8b7.jpg';

export const LandingPage: React.FC<LandingPageProps> = ({
  onGetStarted,
  onDeviceLogin,
  hasSharedSummitLink = false,
}) => {
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const [heroImgError, setHeroImgError] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: Zone 1 (Wordmark) — Zone 2 (4 concise links) — Zone 3 (1 primary CTA) */}
      <header className="sticky top-0 z-30 bg-slate-50/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
          >
            <AppLogo size="sm" showWordmark={true} />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#instructions" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#capabilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Study Tools
            </a>
            <a href="#climb" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Bottom-to-Up Climb
            </a>
            <a href="#spaced" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Spaced Repetition
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {onDeviceLogin && (
              <button
                type="button"
                onClick={onDeviceLogin}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>LogIn with Another Device</span>
              </button>
            )}
            <a
              href="/quiz/join"
              onClick={(e) => {
                if (typeof window !== 'undefined') {
                  e.preventDefault();
                  window.history.pushState({}, '', '/quiz/join');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-sky-800 bg-sky-50 border border-sky-200/80 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Presentation className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Join Quiz</span>
            </a>
            <button
              type="button"
              onClick={onGetStarted}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {hasSharedSummitLink && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-3">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-950">
              <div className="flex items-center gap-2 font-medium">
                <Trophy className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Someone shared a Summit Achievement link with you—sign in to view the celebration!</span>
              </div>
              <button
                type="button"
                onClick={onGetStarted}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Sign In to View
              </button>
            </div>
          </div>
        )}
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-emerald-700 mb-3">
                Curated Study Library · Structured Notes · Gamified Mastery
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1] text-balance mb-5">
                Master every chapter with structured notes, flashcards, and Mountain Climbs.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-6">
                Explore organized subject folders, clear concept breakdowns, interactive practice quizzes,
                SM-2 spaced repetition flashcards, and Mountain Climbs from Base Camp to Chapter Summit.
              </p>

              {/* Library & Chapter Request Guide */}
              <div className="mb-7 p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-2 max-w-xl">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Send className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Explore Chapters or Request New Topics</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Jump straight into any subject folder in the library, test your understanding in <strong className="text-slate-900">Mountain Climb</strong>, or send a <strong className="text-slate-900">Chapter Request</strong> (with an optional PDF) whenever you need a new topic added.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign In to Start Studying
                  <ArrowRight className="w-4 h-4" />
                </button>
                {onDeviceLogin && (
                  <button
                    type="button"
                    onClick={onDeviceLogin}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <QrCode className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>LogIn with Another Device</span>
                  </button>
                )}
                <a
                  href="#instructions"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  How It Works
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 bg-white">
                {!heroImgError ? (
                  <img
                    src={HERO_IMG}
                    alt="An open textbook transforming into ascending stone steps leading to a sunlit mountain summit"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full min-h-[320px] flex flex-col items-center justify-center p-8 bg-gradient-to-br from-emerald-50 to-sky-50 text-slate-700">
                    <BookOpen className="w-12 h-12 text-emerald-600 mb-3" />
                    <p className="font-display text-lg font-semibold">From Textbook Page to Chapter Summit</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 3-Step Study Workflow */}
          <div id="instructions" className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4 pt-8 border-t border-slate-200">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center gap-2 text-xs font-mono font-semibold text-emerald-700 mb-2">
                <FolderOpen className="w-4 h-4" />
                <span>STEP 01 · SUBJECT FOLDERS</span>
              </div>
              <p className="font-display text-base font-semibold text-slate-900 mb-1">
                Browse Structured Chapters
              </p>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Open any subject folder to read concise chapter summaries, core formulas, worked examples, and common pitfalls.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center gap-2 text-xs font-mono font-semibold text-sky-700 mb-2">
                <Send className="w-4 h-4" />
                <span>STEP 02 · REQUEST CHAPTERS</span>
              </div>
              <p className="font-display text-base font-semibold text-slate-900 mb-1">
                Ask for Any Missing Topic
              </p>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Need a specific chapter added to your library? Submit a chapter request anytime—and attach an optional PDF if you have one.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center gap-2 text-xs font-mono font-semibold text-amber-700 mb-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>STEP 03 · PERSONAL PROGRESS</span>
              </div>
              <p className="font-display text-base font-semibold text-slate-900 mb-1">
                Private Flashcards, Streaks &amp; XP
              </p>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Your Mountain Climb scores, SM-2 flashcard schedules, daily streaks, and XP remain synced privately to your own account.
              </p>
            </div>
          </div>

          {/* 4-column Proof Strip below Instructions */}
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4 pt-8 border-t border-slate-200">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">6 Sections</p>
              <p className="text-sm text-slate-600 mt-1">Notes, concepts, study guide &amp; quizzes per chapter</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">SM-2 Engine</p>
              <p className="text-sm text-slate-600 mt-1">Adaptive spaced repetition intervals</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">Upward Path</p>
              <p className="text-sm text-slate-600 mt-1">Climb bottom-to-top from Base Camp to Summit</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">Offline Ready</p>
              <p className="text-sm text-slate-600 mt-1">Cloud-synced account with local IndexedDB cache</p>
            </div>
          </div>
        </section>

        {/* Capabilities Bento Grid */}
        <section id="capabilities" className="max-w-7xl mx-auto px-6 py-14 border-t border-slate-200">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance">
              Everything required to master a dense chapter without rereading it five times.
            </h2>
            <p className="text-slate-600 mt-3 leading-relaxed">
              Every chapter opens a complete personal study workspace organized for deep comprehension and long-term retention.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 bg-white border border-slate-200 rounded-2xl p-7">
              <div className="flex items-center gap-2.5 text-emerald-700 text-sm font-semibold mb-3">
                <BookOpen className="w-4 h-4" />
                <span>01. Structured Notes &amp; Deep Study Guide</span>
              </div>
              <h3 className="font-display text-xl font-semibold text-slate-900 mb-2">
                Clear explanations, intuition, worked examples, and common pitfalls
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Instead of raw bullet dumps, Alpinova™ organizes each chapter into an executive summary, section-by-section breakdowns, conceptual intuition, active recall self-tests, and interactive practice quizzes with graded explanations.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-slate-100 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">Key Concepts</p>
                  <p className="text-slate-500 mt-0.5">Mental models &amp; rules</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900">Active Recall</p>
                  <p className="text-slate-500 mt-0.5">Checklists &amp; prompt cards</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900">Practice Quizzes</p>
                  <p className="text-slate-500 mt-0.5">Instant rationale feedback</p>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-sky-700 text-sm font-semibold mb-3">
                  <Brain className="w-4 h-4" />
                  <span>02. Interactive Study Coach</span>
                </div>
                <h3 className="font-display text-xl font-semibold text-slate-900 mb-2">
                  Meet Ollie, your chapter owl
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Ollie celebrates streaks, drops bite-sized hints on tough slides, and answers your follow-up questions grounded directly in the active chapter.
                </p>
              </div>
              <div className="mt-6 flex items-center gap-3 pt-4 border-t border-slate-100">
                <img
                  src={MASCOT_IMG}
                  alt="Ollie the scholar owl"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl object-cover border border-slate-200"
                />
                <p className="text-xs text-slate-600 leading-snug">
                  &ldquo;Start at Base Camp and climb one concept at a time!&rdquo;
                </p>
              </div>
            </div>

            <div id="spaced" className="bg-white border border-slate-200 rounded-2xl p-7">
              <div className="flex items-center gap-2.5 text-amber-700 text-sm font-semibold mb-3">
                <Layers className="w-4 h-4" />
                <span>03. SM-2 Spaced Repetition</span>
              </div>
              <h3 className="font-display text-xl font-semibold text-slate-900 mb-2">
                Review flashcards right before you forget
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Rate cards Again, Hard, Good, or Easy. Our SM-2 scheduler calculates exact review intervals and tracks your 7-day upcoming queue automatically.
              </p>
            </div>

            <div id="sync" className="md:col-span-2 bg-white border border-slate-200 rounded-2xl p-7">
              <div className="flex items-center gap-2.5 text-emerald-700 text-sm font-semibold mb-3">
                <Cloud className="w-4 h-4" />
                <span>04. Cloud Sync, Streaks &amp; Offline Access</span>
              </div>
              <h3 className="font-display text-xl font-semibold text-slate-900 mb-2">
                Pick up on your laptop, review flashcards offline on the train
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-5">
                All study chapters and folders stay synced in your library, while your personal flashcard schedule, daily streak, and XP score stay bound to your account with persistent offline caching.
              </p>
              <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  {isNewUi ? (
                    <StreakFlameIcon size={18} animated className="w-4.5 h-4.5 shrink-0" />
                  ) : (
                    <Flame className="w-4 h-4 text-amber-600" />
                  )}
                  Daily Streak &amp; XP Goals
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-emerald-600" />
                  Student Leaderboard
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <WifiOff className="w-4 h-4 text-sky-600" />
                  IndexedDB Offline Persistence
                </span>
              </div>
              <div className="mt-6 pt-5 border-t border-slate-100">
                <MobileDownloadButton variant="hero" />
              </div>
            </div>
          </div>
        </section>

        {/* Bottom-to-Top Climb Feature Spotlight */}
        <section id="climb" className="max-w-7xl mx-auto px-6 py-14 border-t border-slate-200">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
                <div className="flex items-center justify-between text-xs font-mono text-slate-500 pb-4 mb-5 border-b border-slate-100">
                  <span>CLIMB DIRECTION: BOTTOM TO TOP</span>
                  <span>SUMMIT · 4,800M</span>
                </div>

                {/* Visual Upward Climb Preview (Top = Summit, Bottom = Base Camp) */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3.5 rounded-xl border border-amber-300 bg-amber-50/70">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0">
                        <Trophy className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-mono text-amber-800">Lesson 5 · Chapter Summit</p>
                        <p className="text-sm font-semibold text-slate-900">Boss Mastery Synthesis</p>
                      </div>
                    </div>
                    <span className="text-xs font-mono font-semibold text-amber-800">+120 XP</span>
                  </div>

                  <div className="flex justify-center">
                    <ArrowUp className="w-4 h-4 text-slate-400" />
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl border border-sky-300 bg-sky-50/70">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0 font-mono text-sm font-semibold">
                        03
                      </div>
                      <div>
                        <p className="text-xs font-mono text-sky-800">Lesson 3 · Current Step</p>
                        <p className="text-sm font-semibold text-slate-900">Worked Applications &amp; Check</p>
                      </div>
                    </div>
                    <span className="text-xs font-mono font-semibold text-sky-800">+75 XP</span>
                  </div>

                  <div className="flex justify-center">
                    <ArrowUp className="w-4 h-4 text-emerald-600" />
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-mono text-emerald-800">Lesson 1 · Base Camp (Start Here)</p>
                        <p className="text-sm font-semibold text-slate-900">Core Definitions &amp; Intuition</p>
                      </div>
                    </div>
                    <span className="text-xs font-mono font-semibold text-emerald-800">Completed</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <p className="text-sm font-semibold text-emerald-700 mb-2">
                Gamified Chapter Ascent
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance mb-4">
                Start at Base Camp and climb upward to total chapter mastery.
              </h2>
              <p className="text-slate-600 leading-relaxed mb-6">
                Traditional learning trees scroll downward. Alpinova™ flips the climb so every lesson you finish visibly lifts you higher up the mountain—combining bite-sized explanations, live coach reactions, and streak-building quizzes until you conquer the Chapter Summit.
              </p>
              <button
                type="button"
                onClick={onGetStarted}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore Curated Chapters
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-display font-bold text-slate-900 text-base">Alpinova™</span>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {APP_VERSION_LABEL}
            </span>
            <span className="text-xs font-mono font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
              Powered by Qustrium™
            </span>
          </div>
          <div className="flex items-center gap-6 text-xs sm:text-sm">
            <a href="#instructions" className="hover:text-slate-900 transition-colors">Instructions</a>
            <a href="#capabilities" className="hover:text-slate-900 transition-colors">Study Tools</a>
            <a href="#climb" className="hover:text-slate-900 transition-colors">Climb Path</a>
            <a href="#spaced" className="hover:text-slate-900 transition-colors">Spaced Repetition</a>
            <button type="button" onClick={onGetStarted} className="hover:text-slate-900 transition-colors cursor-pointer">
              Sign In
            </button>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-6 pb-8 border-t border-slate-100 pt-4 text-xs text-slate-500 space-y-1.5 leading-relaxed">
          <p className="font-semibold text-slate-700">Educational Use &amp; NCERT Attribution Disclaimer</p>
          <p>
            Alpinova™ is an independent digital study companion powered by Qustrium™ to facilitate conceptual learning, active recall, and spaced repetition. NCERT, CBSE, and respective textbook titles, chapter references, syllabi, diagrams, and marks cited or referenced belong exclusively to the National Council of Educational Research and Training (NCERT) and their respective statutory or commercial copyright holders.
          </p>
          <p>
            Alpinova™ is not affiliated with, authorized, maintained, sponsored, or endorsed by NCERT, CBSE, the Ministry of Education, or any government body. Notes, flashcards, climbs, and practice quizzes provided by or generated through Alpinova™ are intended solely as supplementary educational aids and personal revision tools under fair dealing provisions.
          </p>
        </div>
      </footer>
    </div>
  );
};
