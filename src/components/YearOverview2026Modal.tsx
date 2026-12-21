import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  BookOpen,
  Calendar,
  Check,
  Compass,
  Download,
  Flame,
  Gift,
  Layers,
  Mountain,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CURRENCY_NAME, CURRENCY_SHORT, STARTER_TRAIL_COINS } from '../lib/focusCoins';
import { extractAnyTimestampMs } from '../lib/localSnapshotStore';
import {
  isQuizSoundMuted,
  playCoinSound,
  playCorrectSound,
  setQuizSoundMuted,
} from '../lib/quizAudio';
import { getNewYear2027Countdown, NewYear2027Countdown } from '../lib/newYear2027';
import { startYearOverviewMusic, YearOverviewMusicHandle } from '../lib/yearOverviewMusic';
import {
  Flashcard,
  LeaderboardEntry,
  StudyCourse,
  StudyFolder,
  SummitAchievement,
  UserProfile,
} from '../types/study';

interface YearOverview2026ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenNewYearCelebration?: () => void;
  profile: UserProfile;
  courses: StudyCourse[];
  folders: StudyFolder[];
  flashcards: Flashcard[];
  summitAchievements: SummitAchievement[];
  leaderboard: LeaderboardEntry[];
}

type HighlightPhase = 'idle' | 'cutscene' | 'revealed';

type HighlightId =
  | 'year-end-intro'
  | 'opening-2026'
  | 'streak-rhythm'
  | 'climb-mastery'
  | 'memory-forge'
  | 'summits-rewards'
  | 'scholar-crest'
  | 'jan1-reward';

interface HighlightDefinition {
  id: HighlightId;
  numeral: string;
  chapterLabel: string;
  cutsceneTitle: string;
  cutsceneCaption: string;
  accentHex: string;
  glowClass: string;
}

const HIGHLIGHTS: HighlightDefinition[] = [
  {
    id: 'year-end-intro',
    numeral: '01',
    chapterLabel: '2026 Year in Review',
    cutsceneTitle: '2026 Came to an End',
    cutsceneCaption: 'Take a breath and check your year’s highlights across every chapter and summit',
    accentHex: '#059669',
    glowClass: 'from-emerald-100/60 via-[#FAF9F5] to-amber-50/55',
  },
  {
    id: 'opening-2026',
    numeral: '02',
    chapterLabel: 'Opening Ascent',
    cutsceneTitle: 'Dawn Over 2026',
    cutsceneCaption: 'Tracing every study mile across the 2026 academic ridge',
    accentHex: '#0D9488',
    glowClass: 'from-emerald-100/50 via-[#FAF9F5] to-teal-50/45',
  },
  {
    id: 'streak-rhythm',
    numeral: '03',
    chapterLabel: 'Consistency & Rhythm',
    cutsceneTitle: 'Campfires Along the Ridge',
    cutsceneCaption: 'Each flame marks a day you showed up and moved forward',
    accentHex: '#D97706',
    glowClass: 'from-amber-100/55 via-[#FAF9F5] to-orange-50/40',
  },
  {
    id: 'climb-mastery',
    numeral: '04',
    chapterLabel: 'Chapters & Mastery Climb',
    cutsceneTitle: 'Camps Conquered',
    cutsceneCaption: 'Step by step from Base Camp foundations to high-altitude recall',
    accentHex: '#0284C7',
    glowClass: 'from-sky-100/55 via-[#FAF9F5] to-cyan-50/45',
  },
  {
    id: 'memory-forge',
    numeral: '05',
    chapterLabel: 'Memory & Recall',
    cutsceneTitle: 'Spaced Repetition Vault',
    cutsceneCaption: 'Locking core concepts into durable long-term memory',
    accentHex: '#0D9488',
    glowClass: 'from-teal-100/50 via-[#FAF9F5] to-emerald-50/45',
  },
  {
    id: 'summits-rewards',
    numeral: '06',
    chapterLabel: 'Summits & Milestones',
    cutsceneTitle: 'Flag Above the Clouds',
    cutsceneCaption: 'Peaks reached, XP earned, and trail rewards unlocked in 2026',
    accentHex: '#D97706',
    glowClass: 'from-amber-100/55 via-[#FAF9F5] to-emerald-50/45',
  },
  {
    id: 'scholar-crest',
    numeral: '07',
    chapterLabel: '2026 Scholar Crest',
    cutsceneTitle: 'Your 2026 Legacy',
    cutsceneCaption: 'Everything built this year, ready to carry higher',
    accentHex: '#059669',
    glowClass: 'from-emerald-100/55 via-[#FAF9F5] to-sky-50/45',
  },
  {
    id: 'jan1-reward',
    numeral: '08',
    chapterLabel: 'January 1st, 2027 Reward',
    cutsceneTitle: 'A New Year Gift Awaits',
    cutsceneCaption: 'Claim your shareable 2026 badge and unlock your gift after 00:00 on January 1st, 2027',
    accentHex: '#D97706',
    glowClass: 'from-amber-100/60 via-[#FAF9F5] to-emerald-100/45',
  },
];

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const CUTSCENE_DURATION_MS = 1750;

export const YearOverview2026Modal: React.FC<YearOverview2026ModalProps> = ({
  isOpen,
  onClose,
  onOpenNewYearCelebration,
  profile,
  courses,
  folders,
  flashcards,
  summitAchievements,
  leaderboard,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const cutsceneTimerRef = useRef<number | null>(null);
  const musicRef = useRef<YearOverviewMusicHandle | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [phaseMap, setPhaseMap] = useState<Record<number, HighlightPhase>>({});
  const [replayNonces, setReplayNonces] = useState<Record<number, number>>({});
  const [reducedMotion, setReducedMotion] = useState(false);
  const [soundMuted, setSoundMutedState] = useState(() => isQuizSoundMuted());
  const [badgeStatusMsg, setBadgeStatusMsg] = useState<string | null>(null);
  const [exportingBadge, setExportingBadge] = useState(false);
  const [newYearCountdown, setNewYearCountdown] = useState<NewYear2027Countdown>(() =>
    getNewYear2027Countdown()
  );

  useEffect(() => {
    if (!isOpen) return;
    setNewYearCountdown(getNewYear2027Countdown());
    const id = window.setInterval(() => {
      setNewYearCountdown(getNewYear2027Countdown());
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handleChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  useEffect(() => {
    const onSfxChange = (e: Event) => {
      const custom = e as CustomEvent<{ muted: boolean }>;
      if (custom.detail !== undefined) {
        setSoundMutedState(custom.detail.muted);
      }
    };
    window.addEventListener('summitpath-quiz-sfx-change', onSfxChange);
    return () => window.removeEventListener('summitpath-quiz-sfx-change', onSfxChange);
  }, []);

  // Calm, dramatic background music lifecycle tied to modal open/close & mute toggle
  useEffect(() => {
    if (!isOpen) {
      if (musicRef.current) {
        musicRef.current.stop();
        musicRef.current = null;
      }
      return;
    }

    const music = startYearOverviewMusic(soundMuted);
    musicRef.current = music;

    const unlockAudio = () => {
      music.resumeIfNeeded();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    window.addEventListener('wheel', unlockAudio, { passive: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('wheel', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
      music.stop();
      if (musicRef.current === music) {
        musicRef.current = null;
      }
    };
  }, [isOpen]);

  useEffect(() => {
    musicRef.current?.setMuted(soundMuted);
  }, [soundMuted]);

  const stats = useMemo(() => {
    const studyDates2026 = Array.from(
      new Set((profile.studyHistoryDates || []).filter((d) => d.startsWith('2026-')))
    ).sort();

    const monthlyCounts = MONTH_LABELS.map((label, monthIdx) => {
      const prefix = `2026-${String(monthIdx + 1).padStart(2, '0')}-`;
      const count = studyDates2026.filter((d) => d.startsWith(prefix)).length;
      return { label, count };
    });
    const maxMonthlyCount = Math.max(1, ...monthlyCounts.map((m) => m.count));
    const peakMonth = monthlyCounts.reduce(
      (best, cur) => (cur.count > best.count ? cur : best),
      monthlyCounts[0]
    );

    const coursesExplored = courses.filter(
      (c) =>
        (c.completedLessonIds?.length || 0) > 0 ||
        (c.practiceQuizBestScore || 0) > 0 ||
        (c.earnedXp || 0) > 0
    );

    const coursesCreated2026 = courses.filter((c) => {
      const ms = extractAnyTimestampMs(c.createdAt) || extractAnyTimestampMs(c.updatedAt);
      return ms > 0 ? new Date(ms).getFullYear() === 2026 : true;
    });

    const sumLessonsDone = courses.reduce(
      (acc, c) => acc + (c.completedLessonIds?.length || 0),
      0
    );
    const totalLessonsAvailable = courses.reduce(
      (acc, c) => acc + (c.gamifiedCourse?.lessons?.length || 0),
      0
    );
    const lessonsCompleted = Math.max(profile.lessonsCompletedCount || 0, sumLessonsDone);

    const masteredCourses = courses.filter((c) => {
      const totalL = c.gamifiedCourse?.lessons?.length || 0;
      const doneL = c.completedLessonIds?.length || 0;
      const allLessonsDone = totalL > 0 && doneL >= totalL;
      const highQuiz = (c.practiceQuizBestScore || 0) >= 85;
      return allLessonsDone || highQuiz;
    });

    const scoredCourses = courses.filter((c) => (c.practiceQuizBestScore || 0) > 0);
    const bestQuizScore =
      scoredCourses.length > 0
        ? Math.max(...scoredCourses.map((c) => c.practiceQuizBestScore || 0))
        : 0;
    const avgQuizScore =
      scoredCourses.length > 0
        ? Math.round(
            scoredCourses.reduce((sum, c) => sum + (c.practiceQuizBestScore || 0), 0) /
              scoredCourses.length
          )
        : 0;
    const perfectQuizzesCount = scoredCourses.filter(
      (c) => (c.practiceQuizBestScore || 0) >= 100
    ).length;

    const subjectMap = new Map<
      string,
      { subject: string; chapters: number; lessonsDone: number; xp: number }
    >();
    for (const c of courses) {
      const subj = (c.subject || 'General Studies').trim() || 'General Studies';
      const cur = subjectMap.get(subj) || {
        subject: subj,
        chapters: 0,
        lessonsDone: 0,
        xp: 0,
      };
      cur.chapters += 1;
      cur.lessonsDone += c.completedLessonIds?.length || 0;
      cur.xp += c.earnedXp || 0;
      subjectMap.set(subj, cur);
    }
    const topSubjects = Array.from(subjectMap.values())
      .sort((a, b) => b.xp + b.lessonsDone * 50 - (a.xp + a.lessonsDone * 50))
      .slice(0, 3);

    const masteredCards = flashcards.filter((f) => f.masteryLevel === 'mastered').length;
    const activeReviewCards = flashcards.filter(
      (f) => f.masteryLevel === 'learning' || f.masteryLevel === 'review'
    ).length;
    const cardsReviewed = Math.max(profile.cardsReviewedCount || 0, masteredCards);

    const mySummits2026 = summitAchievements.filter((s) => {
      if (s.uid !== profile.uid) return false;
      const ms = s.createdAtMs || extractAnyTimestampMs(s.createdAt);
      return ms > 0 ? new Date(ms).getFullYear() === 2026 : true;
    });
    const perfectSummitsCount = mySummits2026.filter((s) => s.isPerfect).length;

    const lbIdx = leaderboard.findIndex((entry) => entry.uid === profile.uid);
    const leaderboardRank = lbIdx >= 0 ? lbIdx + 1 : null;

    const totalXp = profile.totalXp || 0;
    const level = profile.level || 1;
    const coins = profile.coins ?? STARTER_TRAIL_COINS;
    const longestStreak = Math.max(profile.longestStreak || 0, profile.streakDays || 0);

    let archetypeTitle = 'Base Camp Trailblazer';
    let archetypeSummary =
      'Every climb starts with a clear horizon. Your 2026 library is open and ready for your first big ascent.';
    if (mySummits2026.length >= 2 || masteredCourses.length >= 3) {
      archetypeTitle = '2026 Summit Conqueror';
      archetypeSummary =
        'You pushed beyond surface reading into full chapter synthesis, conquering high-altitude climbs and locking in deep recall.';
    } else if (longestStreak >= 7 || studyDates2026.length >= 12) {
      archetypeTitle = 'Relentless Ridge Climber';
      archetypeSummary =
        'Steady daily momentum defined your 2026. Showing up consistently turned complex chapters into mastered territory.';
    } else if (cardsReviewed >= 20 || masteredCards >= 10) {
      archetypeTitle = 'Memory Forge Architect';
      archetypeSummary =
        'Spaced repetition was your superpower in 2026—reinforcing key concepts right before they could fade.';
    } else if (lessonsCompleted > 0 || totalXp > 0) {
      archetypeTitle = 'Alpine Pathfinder';
      archetypeSummary =
        'You mapped out new chapters, tested your active recall, and built real upward momentum across 2026.';
    }

    return {
      studyDates2026Count: studyDates2026.length,
      monthlyCounts,
      maxMonthlyCount,
      peakMonth,
      totalCourses: courses.length,
      courses2026Count: coursesCreated2026.length,
      coursesExploredCount: coursesExplored.length,
      foldersCount: folders.length,
      lessonsCompleted,
      totalLessonsAvailable,
      masteredCoursesCount: masteredCourses.length,
      bestQuizScore,
      avgQuizScore,
      perfectQuizzesCount,
      topSubjects,
      totalCards: flashcards.length,
      masteredCards,
      activeReviewCards,
      cardsReviewed,
      mySummits2026,
      perfectSummitsCount,
      leaderboardRank,
      leaderboardTotal: leaderboard.length,
      totalXp,
      level,
      coins,
      streakDays: profile.streakDays || 0,
      longestStreak,
      dailyGoalXp: profile.dailyGoalXp || 100,
      archetypeTitle,
      archetypeSummary,
    };
  }, [courses, flashcards, folders.length, leaderboard, profile, summitAchievements]);

  const triggerHighlight = useCallback(
    (index: number, forceReplay = false) => {
      setPhaseMap((prev) => {
        const current = prev[index];
        if (!forceReplay && (current === 'cutscene' || current === 'revealed')) {
          return prev;
        }
        return {
          ...prev,
          [index]: reducedMotion ? 'revealed' : 'cutscene',
        };
      });

      if (forceReplay) {
        setReplayNonces((prev) => ({ ...prev, [index]: (prev[index] || 0) + 1 }));
      }

      if (cutsceneTimerRef.current !== null) {
        window.clearTimeout(cutsceneTimerRef.current);
        cutsceneTimerRef.current = null;
      }

      if (reducedMotion) return;

      const highlightId = HIGHLIGHTS[index]?.id;
      cutsceneTimerRef.current = window.setTimeout(() => {
        setPhaseMap((prev) => ({
          ...prev,
          [index]: 'revealed',
        }));
        if (highlightId === 'summits-rewards' || highlightId === 'jan1-reward') {
          playCoinSound();
        } else {
          playCorrectSound(Math.min(4, index));
        }
      }, CUTSCENE_DURATION_MS);
    },
    [reducedMotion]
  );

  // Reset state whenever modal opens
  useEffect(() => {
    if (!isOpen) {
      if (cutsceneTimerRef.current !== null) {
        window.clearTimeout(cutsceneTimerRef.current);
        cutsceneTimerRef.current = null;
      }
      setBadgeStatusMsg(null);
      return;
    }

    setActiveIndex(0);
    setPhaseMap({});
    setReplayNonces({});
    setBadgeStatusMsg(null);
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
    triggerHighlight(0, true);
  }, [isOpen, triggerHighlight]);

  // Observe scroll position so scrolling down launches each highlight's cutscene -> achievement reveal
  useEffect(() => {
    if (!isOpen || !scrollRef.current) return;

    const rootEl = scrollRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.52) {
            const idxAttr = entry.target.getAttribute('data-highlight-index');
            const idx = idxAttr ? Number(idxAttr) : -1;
            if (idx >= 0 && idx < HIGHLIGHTS.length) {
              setActiveIndex(idx);
              triggerHighlight(idx, false);
            }
          }
        }
      },
      {
        root: rootEl,
        threshold: [0.55],
      }
    );

    sectionRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [isOpen, triggerHighlight]);

  const scrollToHighlight = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(HIGHLIGHTS.length - 1, idx));
    const el = sectionRefs.current[clamped];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Keyboard support: Escape to close, ArrowDown/ArrowUp/PageDown/PageUp to navigate highlights
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        scrollToHighlight(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        scrollToHighlight(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, isOpen, onClose, scrollToHighlight]);

  const handleToggleMute = () => {
    const next = !soundMuted;
    setQuizSoundMuted(next);
    setSoundMutedState(next);
    musicRef.current?.setMuted(next);
  };

  const triggerPngDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleDownloadBadgeImage = async () => {
    if (exportingBadge) return;
    setExportingBadge(true);
    setBadgeStatusMsg(null);
    try {
      const blob = await render2026BadgePngBlob(profile.displayName || 'Scholar', stats);
      triggerPngDownload(blob, 'alpinova-2026-scholar-badge.png');
      setBadgeStatusMsg('2026 Badge PNG saved — ready to send to friends and family!');
    } catch {
      setBadgeStatusMsg('Could not export badge image on this browser.');
    } finally {
      setExportingBadge(false);
    }
  };

  const handleShareBadgeImage = async () => {
    if (exportingBadge) return;
    setExportingBadge(true);
    setBadgeStatusMsg(null);
    try {
      const blob = await render2026BadgePngBlob(profile.displayName || 'Scholar', stats);
      const file = new File([blob], 'alpinova-2026-scholar-badge.png', {
        type: 'image/png',
      });
      const canShareFiles =
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] }));

      if (canShareFiles) {
        try {
          await navigator.share({
            files: [file],
            title: `${profile.displayName}'s 2026 Alpinova™ Scholar Badge`,
            text: `Check out my 2026 Alpinova™ Scholar Badge (${stats.archetypeTitle} · ${stats.totalXp.toLocaleString()} XP) · Powered by Qustrium™! Unlocks a special reward after 00:00 on January 1st, 2027!`,
          });
          setBadgeStatusMsg('Badge image shared!');
          return;
        } catch (err: any) {
          if (err?.name === 'AbortError') {
            setBadgeStatusMsg('Share cancelled.');
            return;
          }
          // Fall through to PNG download if share fails
        }
      }

      triggerPngDownload(blob, 'alpinova-2026-scholar-badge.png');
      setBadgeStatusMsg(
        'Badge PNG downloaded! Send the saved image to friends & family on any chat app.'
      );
    } catch {
      setBadgeStatusMsg('Unable to generate badge image right now.');
    } finally {
      setExportingBadge(false);
    }
  };

  if (!isOpen) return null;

  const currentMeta = HIGHLIGHTS[activeIndex] || HIGHLIGHTS[0];
  const academicContextParts = [
    profile.studentBoard,
    profile.studentClass,
    profile.studentSchool,
  ].filter((x): x is string => Boolean(x));

  return (
    <div
      className="fixed inset-0 z-50 bg-[#FAF9F5] text-slate-800 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="2026 Year Overview"
    >
      {/* Top Minimal Overlay Header */}
      <header className="fixed top-0 inset-x-0 z-30 flex items-center justify-between gap-4 px-5 sm:px-8 py-4 bg-gradient-to-b from-[#FAF9F5]/95 via-[#FAF9F5]/85 to-transparent pointer-events-none">
        <div className="flex items-center gap-3 pointer-events-auto min-w-0">
          <span className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            2026 Year Overview
          </span>
          <span className="text-stone-300" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700 whitespace-nowrap shrink-0">
            {currentMeta.numeral} / 0{HIGHLIGHTS.length}
          </span>
          <span className="hidden sm:inline text-stone-300" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline text-xs font-medium text-slate-500 truncate">
            {currentMeta.chapterLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={soundMuted ? 'Unmute overview music and audio' : 'Mute overview music and audio'}
            title={soundMuted ? 'Unmute Overview Music' : 'Mute Overview Music'}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-2xl bg-white hover:bg-stone-50 border-2 border-b-4 border-stone-200/90 text-xs font-semibold text-slate-700 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            {soundMuted ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4 text-emerald-600" />}
            <span className="hidden sm:inline">{soundMuted ? 'Music Off' : 'Music On'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-2xl bg-white hover:bg-stone-50 border-2 border-b-4 border-stone-200/90 text-xs font-bold text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <X className="w-4 h-4 text-slate-600" />
            <span>Close</span>
          </button>
        </div>
      </header>

      {/* Right-Edge Vertical Progress Pips */}
      <nav
        aria-label="2026 Highlights Navigation"
        className="hidden md:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-3"
      >
        {HIGHLIGHTS.map((item, idx) => {
          const isCurrent = activeIndex === idx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToHighlight(idx)}
              title={`${item.numeral}. ${item.chapterLabel}`}
              aria-label={`Jump to highlight ${idx + 1}: ${item.chapterLabel}`}
              className="group p-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-full"
            >
              <span
                className={`block rounded-full transition-all duration-200 ${
                  isCurrent
                    ? 'w-2.5 h-7 bg-emerald-600 shadow-xs'
                    : 'w-2 h-2 bg-stone-300 group-hover:bg-stone-400'
                }`}
              />
            </button>
          );
        })}
      </nav>

      {/* Scrollable Snap Highlights */}
      <div
        ref={scrollRef}
        className="h-[100dvh] w-full overflow-y-auto snap-y snap-mandatory scroll-smooth"
      >
        {HIGHLIGHTS.map((highlight, idx) => {
          const phase: HighlightPhase = phaseMap[idx] || 'idle';
          const isCutscene = phase === 'cutscene';
          const isRevealed = phase === 'revealed';
          const nonce = replayNonces[idx] || 0;

          return (
            <section
              key={highlight.id}
              ref={(el) => {
                sectionRefs.current[idx] = el;
              }}
              data-highlight-index={idx}
              className="min-h-[100dvh] w-full snap-start relative flex flex-col justify-between px-6 sm:px-12 lg:px-20 pt-20 pb-8 overflow-hidden border-b border-stone-200/70"
            >
              {/* Soft Pastel Background Wash */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${highlight.glowClass} opacity-90`}
              />

              {/* Subtle Top Spacer */}
              <div className="h-2 shrink-0" />

              {/* Main Stage: Cutscene Phase OR Settled Split Stage */}
              <div className="relative z-10 max-w-6xl mx-auto w-full my-auto">
                <AnimatePresence mode="wait">
                  {isCutscene ? (
                    <motion.div
                      key={`cutscene-${highlight.id}-${nonce}`}
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -12 }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      className="flex flex-col items-center text-center space-y-6 py-4"
                    >
                      <motion.div
                        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 16, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ type: 'spring', stiffness: 220, damping: 22 }}
                        className="w-full max-w-2xl"
                      >
                        <HighlightCutsceneVisual
                          highlightId={highlight.id}
                          mode="featured"
                          reducedMotion={reducedMotion}
                        />
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.22, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                        className="space-y-2 max-w-xl"
                      >
                        <p className="text-xs font-mono font-semibold tracking-wider text-emerald-700">
                          Chapter {highlight.numeral} · {highlight.chapterLabel}
                        </p>
                        <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight text-balance">
                          {highlight.cutsceneTitle}
                        </h2>
                        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                          {highlight.cutsceneCaption}
                        </p>
                      </motion.div>

                      <motion.button
                        type="button"
                        whileHover={reducedMotion ? undefined : { scale: 1.03 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                        onClick={() => {
                          if (cutsceneTimerRef.current !== null) {
                            window.clearTimeout(cutsceneTimerRef.current);
                            cutsceneTimerRef.current = null;
                          }
                          setPhaseMap((prev) => ({ ...prev, [idx]: 'revealed' }));
                        }}
                        className="px-5 py-2.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-stone-50 border-2 border-b-4 border-stone-200/90 rounded-2xl transition-colors cursor-pointer"
                      >
                        Skip Cutscene
                      </motion.button>
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`revealed-${highlight.id}-${nonce}`}
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                      className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
                    >
                      {/* Left Visual Stage (Settled Cutscene Scene) */}
                      <motion.div
                        initial={isRevealed && !reducedMotion ? { opacity: 0, x: -24, scale: 0.96 } : { opacity: 0 }}
                        animate={isRevealed ? { opacity: 1, x: 0, scale: 1 } : { opacity: 0.35 }}
                        transition={{ type: 'spring', stiffness: 210, damping: 24 }}
                        className="lg:col-span-5 space-y-3"
                      >
                        <motion.div
                          whileHover={reducedMotion ? undefined : { y: -3 }}
                          transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                          className="rounded-3xl bg-white/95 border-2 border-b-4 border-stone-200/90 p-4 sm:p-5 overflow-hidden shadow-sm"
                        >
                          <HighlightCutsceneVisual
                            highlightId={highlight.id}
                            mode="compact"
                            reducedMotion={reducedMotion}
                          />
                        </motion.div>
                        {isRevealed && (
                          <div className="flex items-center justify-between text-xs text-slate-500 px-1.5">
                            <span className="font-medium">
                              {highlight.numeral} · {highlight.cutsceneTitle}
                            </span>
                            <button
                              type="button"
                              onClick={() => triggerHighlight(idx, true)}
                              className="inline-flex items-center gap-1.5 text-slate-600 hover:text-emerald-700 font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Replay Cutscene</span>
                            </button>
                          </div>
                        )}
                      </motion.div>

                      {/* Right Achievement & Text Reveal */}
                      <motion.div
                        initial={isRevealed && !reducedMotion ? { opacity: 0, y: 22 } : { opacity: 0 }}
                        animate={isRevealed ? { opacity: 1, y: 0 } : { opacity: 0 }}
                        transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                        className="lg:col-span-7 space-y-6"
                      >
                        {renderAchievementBody(
                          highlight.id,
                          profile,
                          stats,
                          academicContextParts,
                          {
                            onStartHighlights: () => scrollToHighlight(1),
                            onShareBadge: handleShareBadgeImage,
                            onDownloadBadge: handleDownloadBadgeImage,
                            exportingBadge,
                            badgeStatusMsg,
                            newYearCountdown,
                            onOpenNewYearCelebration: () => {
                              onClose();
                              onOpenNewYearCelebration?.();
                            },
                            reducedMotion,
                            isRevealed,
                          }
                        )}
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Bottom Scroll Prompt or Final Actions */}
              <div className="relative z-10 flex items-center justify-center pt-4 shrink-0">
                {idx < HIGHLIGHTS.length - 1 ? (
                  <motion.button
                    type="button"
                    onClick={() => scrollToHighlight(idx + 1)}
                    animate={
                      reducedMotion || !isRevealed
                        ? undefined
                        : { y: [0, 5, 0] }
                    }
                    transition={
                      reducedMotion || !isRevealed
                        ? undefined
                        : { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
                    }
                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-white hover:bg-stone-50 border-2 border-b-4 border-stone-200/90 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 shadow-xs transition-opacity cursor-pointer whitespace-nowrap ${
                      isRevealed ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    <span>
                      {idx === 0 ? 'Check your 2026 highlights' : 'Scroll down for next highlight'}
                    </span>
                    <ArrowDown className="w-4 h-4 text-emerald-600" />
                  </motion.button>
                ) : (
                  <div
                    className={`flex flex-wrap items-center justify-center gap-3 transition-opacity duration-300 ${
                      isRevealed ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => scrollToHighlight(0)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-white hover:bg-stone-50 border-2 border-b-4 border-stone-200/90 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ArrowUp className="w-4 h-4" />
                      <span>Back to Top</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 border-2 border-emerald-700 border-b-4 border-b-emerald-800 text-xs sm:text-sm font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Return to Library</span>
                    </button>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};

interface ComputedYearStats {
  studyDates2026Count: number;
  monthlyCounts: { label: string; count: number }[];
  maxMonthlyCount: number;
  peakMonth: { label: string; count: number };
  totalCourses: number;
  courses2026Count: number;
  coursesExploredCount: number;
  foldersCount: number;
  lessonsCompleted: number;
  totalLessonsAvailable: number;
  masteredCoursesCount: number;
  bestQuizScore: number;
  avgQuizScore: number;
  perfectQuizzesCount: number;
  topSubjects: { subject: string; chapters: number; lessonsDone: number; xp: number }[];
  totalCards: number;
  masteredCards: number;
  activeReviewCards: number;
  cardsReviewed: number;
  mySummits2026: SummitAchievement[];
  perfectSummitsCount: number;
  leaderboardRank: number | null;
  leaderboardTotal: number;
  totalXp: number;
  level: number;
  coins: number;
  streakDays: number;
  longestStreak: number;
  dailyGoalXp: number;
  archetypeTitle: string;
  archetypeSummary: string;
}

interface SlideActionHandlers {
  onStartHighlights: () => void;
  onShareBadge: () => void;
  onDownloadBadge: () => void;
  exportingBadge: boolean;
  badgeStatusMsg: string | null;
  newYearCountdown: NewYear2027Countdown;
  onOpenNewYearCelebration: () => void;
  reducedMotion: boolean;
  isRevealed: boolean;
}

/**
 * Generates a crisp 1200x1400 PNG image of the student's 2026 Scholar Badge
 * suitable for sharing to friends & family.
 */
async function render2026BadgePngBlob(
  displayName: string,
  stats: ComputedYearStats
): Promise<Blob> {
  const width = 1200;
  const height = 1400;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Background warm alpine pearl gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#FAF9F5');
  bgGrad.addColorStop(0.55, '#F0FDF4');
  bgGrad.addColorStop(1, '#FFFBEB');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Soft sunlit emerald & amber glow
  const topGlow = ctx.createRadialGradient(600, 380, 40, 600, 380, 560);
  topGlow.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
  topGlow.addColorStop(0.5, 'rgba(245, 158, 11, 0.08)');
  topGlow.addColorStop(1, 'rgba(250, 249, 245, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative warm gold sparkles
  const stars = [
    [160, 140, 3.5],
    [290, 210, 2.5],
    [940, 165, 3.5],
    [1040, 270, 2.5],
    [190, 530, 3],
    [1015, 510, 3],
    [140, 920, 2.5],
    [1060, 960, 3.5],
  ];
  ctx.fillStyle = 'rgba(217, 119, 6, 0.45)';
  for (const [sx, sy, sr] of stars) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer card frame
  const drawRoundRect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  drawRoundRect(56, 56, width - 112, height - 112, 48);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();
  ctx.lineWidth = 4;
  const borderGrad = ctx.createLinearGradient(56, 56, width - 56, height - 56);
  borderGrad.addColorStop(0, '#34D399');
  borderGrad.addColorStop(0.5, '#F59E0B');
  borderGrad.addColorStop(1, '#10B981');
  ctx.strokeStyle = borderGrad;
  ctx.stroke();

  // Header brand stamp
  ctx.textAlign = 'center';
  ctx.fillStyle = '#047857';
  ctx.font = 'bold 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('ALPINOVA™ · POWERED BY QUSTRIUM™ · 2026 BADGE', 600, 145);

  // Central Sunny Crest Emblem
  const cx = 600;
  const cy = 415;

  // Outer dashed halo
  ctx.save();
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.45)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, 205, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Badge shield ring
  const ringGrad = ctx.createLinearGradient(cx - 175, cy - 175, cx + 175, cy + 175);
  ringGrad.addColorStop(0, '#FCD34D');
  ringGrad.addColorStop(0.5, '#F59E0B');
  ringGrad.addColorStop(1, '#10B981');
  ctx.beginPath();
  ctx.arc(cx, cy, 178, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFBEB';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = ringGrad;
  ctx.stroke();

  // Inner circle sky backdrop
  ctx.beginPath();
  ctx.arc(cx, cy, 152, 0, Math.PI * 2);
  const innerGrad = ctx.createRadialGradient(cx, cy - 40, 10, cx, cy, 155);
  innerGrad.addColorStop(0, '#ECFDF5');
  innerGrad.addColorStop(1, '#D1FAE5');
  ctx.fillStyle = innerGrad;
  ctx.fill();

  // Stylized emerald mountain silhouette inside crest
  ctx.beginPath();
  ctx.moveTo(cx - 105, cy + 58);
  ctx.lineTo(cx - 35, cy - 42);
  ctx.lineTo(cx + 8, cy + 10);
  ctx.lineTo(cx + 50, cy - 68);
  ctx.lineTo(cx + 108, cy + 58);
  ctx.closePath();
  ctx.fillStyle = '#059669';
  ctx.fill();

  // Snow cap on main peak
  ctx.beginPath();
  ctx.moveTo(cx + 22, cy - 20);
  ctx.lineTo(cx + 50, cy - 68);
  ctx.lineTo(cx + 76, cy - 14);
  ctx.lineTo(cx + 58, cy - 22);
  ctx.lineTo(cx + 46, cy - 12);
  ctx.lineTo(cx + 34, cy - 22);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Gold summit flag inside crest
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx + 50, cy - 68);
  ctx.lineTo(cx + 50, cy - 115);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + 52, cy - 115);
  ctx.lineTo(cx + 104, cy - 97);
  ctx.lineTo(cx + 52, cy - 79);
  ctx.closePath();
  ctx.fillStyle = '#F59E0B';
  ctx.fill();

  // Year 2026 inside crest base
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 54px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('2026', cx, cy + 116);

  // Student Name & Archetype
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 58px system-ui, -apple-system, sans-serif';
  ctx.fillText(displayName.slice(0, 26), 600, 710);

  ctx.fillStyle = '#B45309';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(stats.archetypeTitle.toUpperCase(), 600, 770);

  // 3 Stats Boxes
  const statBoxes = [
    { label: 'TOTAL MASTERY XP', value: stats.totalXp.toLocaleString(), color: '#059669' },
    { label: 'BEST 2026 STREAK', value: `${stats.longestStreak} DAYS`, color: '#D97706' },
    { label: '2026 SUMMITS', value: `${stats.mySummits2026.length}`, color: '#0284C7' },
  ];

  statBoxes.forEach((box, idx) => {
    const bx = 118 + idx * 332;
    const by = 845;
    drawRoundRect(bx, by, 300, 155, 24);
    ctx.fillStyle = '#FAF9F5';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#E7E5E4';
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(box.label, bx + 150, by + 54);

    ctx.fillStyle = box.color;
    ctx.font = 'bold 44px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(box.value, bx + 150, by + 116);
  });

  // Reward Callout Banner at bottom
  drawRoundRect(118, 1060, width - 236, 195, 28);
  const bannerGrad = ctx.createLinearGradient(118, 1060, width - 118, 1255);
  bannerGrad.addColorStop(0, '#FEF3C7');
  bannerGrad.addColorStop(1, '#D1FAE5');
  ctx.fillStyle = bannerGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#F59E0B';
  ctx.stroke();

  ctx.fillStyle = '#92400E';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('Reward Unlocks After 00:00 · 1st Jan 2027!', 600, 1142);

  ctx.fillStyle = '#334155';
  ctx.font = '24px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Lv.${stats.level} Scholar · ${stats.lessonsCompleted} Camps Cleared · ${stats.masteredCards} Cards Mastered`,
    600,
    1202
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode badge PNG'));
    }, 'image/png');
  });
}

function renderAchievementBody(
  highlightId: HighlightId,
  profile: UserProfile,
  stats: ComputedYearStats,
  academicContextParts: string[],
  actions: SlideActionHandlers
) {
  const { reducedMotion, isRevealed } = actions;

  switch (highlightId) {
    case 'year-end-intro':
      return (
        <div className="space-y-6">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-3"
          >
            <p className="text-xs font-mono font-semibold text-emerald-700">
              01 · 2026 Year Overview
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight text-balance">
              2026 Came to an End
            </h2>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Check your year&apos;s highlights, {profile.displayName}. From your quiet late-night study streaks to every chapter summit conquered, here is the full story of your 2026 climb.
            </p>
          </motion.div>

          <div className="grid grid-cols-3 gap-4 pt-1">
            <StatTile
              icon={<Trophy className="w-4 h-4 text-emerald-600" />}
              label="Total XP"
              value={stats.totalXp.toLocaleString()}
              detail={`Level ${stats.level}`}
              delay={0.08}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<Flame className="w-4 h-4 text-amber-600" />}
              label="2026 Days"
              value={`${stats.studyDates2026Count}`}
              detail={`Best ${stats.longestStreak}d streak`}
              delay={0.16}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<Mountain className="w-4 h-4 text-sky-600" />}
              label="Summits"
              value={`${stats.mySummits2026.length}`}
              detail={`${stats.lessonsCompleted} camps cleared`}
              delay={0.24}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
          </div>

          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.28, duration: 0.4 }}
            className="pt-1"
          >
            <motion.button
              type="button"
              whileHover={reducedMotion ? undefined : { scale: 1.03, y: -1 }}
              whileTap={reducedMotion ? undefined : { scale: 0.97 }}
              onClick={actions.onStartHighlights}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 border-2 border-emerald-700 border-b-4 border-b-emerald-800 text-sm font-bold text-white transition-colors cursor-pointer"
            >
              <span>Check Your 2026 Highlights</span>
              <ArrowDown className="w-4 h-4" />
            </motion.button>
          </motion.div>
        </div>
      );

    case 'opening-2026':
      return (
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-semibold text-emerald-700">
              <span>02 · 2026 Year in Focus</span>
              {academicContextParts.length > 0 && (
                <>
                  <span className="text-stone-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-600 font-sans font-medium">
                    {academicContextParts.join(' · ')}
                  </span>
                </>
              )}
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight text-balance">
              {profile.displayName}&apos;s 2026 Climb
            </h2>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              {stats.coursesExploredCount > 0
                ? `Across 2026, you explored ${stats.coursesExploredCount} study chapter${
                    stats.coursesExploredCount === 1 ? '' : 's'
                  } within a library of ${stats.totalCourses} chapter${
                    stats.totalCourses === 1 ? '' : 's'
                  } and ${stats.foldersCount} subject folder${
                    stats.foldersCount === 1 ? '' : 's'
                  }.`
                : `Your 2026 study library holds ${stats.totalCourses} chapter${
                    stats.totalCourses === 1 ? '' : 's'
                  } organized across ${stats.foldersCount} subject folder${
                    stats.foldersCount === 1 ? '' : 's'
                  }—ready for your ascent.`}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2">
            <StatTile
              icon={<BookOpen className="w-4 h-4 text-emerald-600" />}
              label="Chapters Studied"
              value={`${stats.coursesExploredCount}`}
              detail={`of ${stats.totalCourses} in library`}
              delay={0.08}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<Calendar className="w-4 h-4 text-sky-600" />}
              label="2026 Active Days"
              value={`${stats.studyDates2026Count}`}
              detail="recorded sessions"
              delay={0.16}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<Compass className="w-4 h-4 text-amber-600" />}
              label="Scholar Level"
              value={`Lv. ${stats.level}`}
              detail={`${stats.totalXp.toLocaleString()} XP total`}
              delay={0.24}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
          </div>
        </div>
      );

    case 'streak-rhythm':
      return (
        <div className="space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-mono font-semibold text-amber-700">
              03 · Consistency &amp; Study Streak
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight text-balance">
              {stats.longestStreak > 0
                ? `${stats.longestStreak}-Day Best Streak in 2026`
                : 'Building Your 2026 Study Rhythm'}
            </h2>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              {stats.peakMonth.count > 0
                ? `${stats.peakMonth.label} 2026 was your busiest study month with ${
                    stats.peakMonth.count
                  } active day${stats.peakMonth.count === 1 ? '' : 's'}, paired with a ${
                    stats.dailyGoalXp
                  } XP daily target.`
                : `Complete a lesson, practice quiz, or flashcard review to light up your monthly 2026 rhythm bars below.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <StatTile
              icon={<Flame className="w-4 h-4 text-amber-600" />}
              label="Best Streak"
              value={`${stats.longestStreak}d`}
              detail="longest run"
              delay={0.08}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<Flame className="w-4 h-4 text-emerald-600" />}
              label="Current Streak"
              value={`${stats.streakDays}d`}
              detail="active momentum"
              delay={0.16}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<Calendar className="w-4 h-4 text-sky-600" />}
              label="Peak Month"
              value={stats.peakMonth.count > 0 ? stats.peakMonth.label : '—'}
              detail={
                stats.peakMonth.count > 0
                  ? `${stats.peakMonth.count} study days`
                  : 'no sessions logged yet'
              }
              delay={0.24}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
          </div>

          {/* 12-Month 2026 Rhythm Bar Chart */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.22, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-3xl bg-white/95 border-2 border-b-4 border-stone-200/85 p-4 sm:p-5 space-y-3 shadow-2xs"
          >
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-slate-700">2026 Monthly Study Activity</span>
              <span className="font-mono tabular-nums text-slate-600 font-medium">
                {stats.studyDates2026Count} total days logged
              </span>
            </div>
            <div className="grid grid-cols-12 gap-1.5 sm:gap-2 items-end h-24 pt-2">
              {stats.monthlyCounts.map((m, mIdx) => {
                const heightPct =
                  m.count > 0 ? Math.max(14, Math.round((m.count / stats.maxMonthlyCount) * 100)) : 6;
                return (
                  <div
                    key={m.label}
                    className="flex flex-col items-center gap-1.5 h-full justify-end"
                    title={`${m.label} 2026: ${m.count} active day${m.count === 1 ? '' : 's'}`}
                  >
                    <motion.div
                      initial={reducedMotion ? { scaleY: 1 } : { scaleY: 0 }}
                      animate={{ scaleY: isRevealed ? 1 : 0 }}
                      transition={{
                        type: 'spring',
                        stiffness: 220,
                        damping: 20,
                        delay: reducedMotion ? 0 : 0.25 + mIdx * 0.035,
                      }}
                      className={`w-full rounded-t-lg transition-colors origin-bottom ${
                        m.count > 0 ? 'bg-amber-400' : 'bg-stone-200/80'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[10px] font-mono font-medium text-slate-500">{m.label}</span>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>
      );

    case 'climb-mastery':
      return (
        <div className="space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-mono font-semibold text-sky-700">
              04 · Camps &amp; Subject Mastery
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight text-balance">
              {stats.lessonsCompleted > 0
                ? `${stats.lessonsCompleted} Climb Camp${
                    stats.lessonsCompleted === 1 ? '' : 's'
                  } Cleared`
                : 'Mountain Climb Awaits'}
            </h2>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              {stats.masteredCoursesCount > 0
                ? `You achieved mastery (85%+ quiz or full camp climb) across ${stats.masteredCoursesCount} chapter${
                    stats.masteredCoursesCount === 1 ? '' : 's'
                  }, with a peak quiz score of ${stats.bestQuizScore}%.`
                : `Across ${stats.totalLessonsAvailable} climb camps in the library, every completed camp sharpens recall and builds chapter mastery.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <StatTile
              icon={<Mountain className="w-4 h-4 text-sky-600" />}
              label="Camps Cleared"
              value={`${stats.lessonsCompleted}`}
              detail={`of ${stats.totalLessonsAvailable} available`}
              delay={0.08}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<Award className="w-4 h-4 text-emerald-600" />}
              label="Chapters Mastered"
              value={`${stats.masteredCoursesCount}`}
              detail={`${stats.perfectQuizzesCount} at 100% quiz`}
              delay={0.16}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<BookOpen className="w-4 h-4 text-amber-600" />}
              label="Quiz High / Avg"
              value={stats.bestQuizScore > 0 ? `${stats.bestQuizScore}%` : '—'}
              detail={
                stats.avgQuizScore > 0 ? `Avg ${stats.avgQuizScore}%` : 'No quizzes graded yet'
              }
              delay={0.24}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
          </div>

          {stats.topSubjects.length > 0 && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.24, duration: 0.45 }}
              className="rounded-3xl bg-white/95 border-2 border-b-4 border-stone-200/85 p-4 sm:p-5 space-y-3 shadow-2xs"
            >
              <p className="text-xs font-semibold text-slate-600">Top Subjects in Your 2026 Library</p>
              <div className="divide-y divide-stone-200/80">
                {stats.topSubjects.map((s, sIdx) => (
                  <motion.div
                    key={s.subject}
                    initial={reducedMotion ? false : { opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.28 + sIdx * 0.08, duration: 0.35 }}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs font-bold text-sky-700 tabular-nums shrink-0">
                        0{sIdx + 1}
                      </span>
                      <span className="font-semibold text-slate-900 truncate">{s.subject}</span>
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                      {s.chapters} ch · {s.lessonsDone} camps · {s.xp.toLocaleString()} XP
                    </span>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      );

    case 'memory-forge':
      return (
        <div className="space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-mono font-semibold text-teal-700">
              05 · Spaced Repetition &amp; Memory
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight text-balance">
              {stats.cardsReviewed > 0
                ? `${stats.cardsReviewed.toLocaleString()} Flashcard Reviews`
                : `${stats.totalCards} Flashcards Ready to Forge`}
            </h2>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              {stats.masteredCards > 0
                ? `You permanently locked ${stats.masteredCards} card${
                    stats.masteredCards === 1 ? '' : 's'
                  } into long-term mastery out of ${stats.totalCards} cards in your 2026 deck.`
                : `Your SM-2 spaced repetition deck holds ${stats.totalCards} cards ready to strengthen your memory before exam day.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <StatTile
              icon={<Layers className="w-4 h-4 text-teal-600" />}
              label="Total Reviews"
              value={stats.cardsReviewed.toLocaleString()}
              detail="SM-2 repetitions"
              delay={0.08}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<Award className="w-4 h-4 text-emerald-600" />}
              label="Cards Mastered"
              value={`${stats.masteredCards}`}
              detail={`of ${stats.totalCards} deck cards`}
              delay={0.16}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<BookOpen className="w-4 h-4 text-sky-600" />}
              label="In Active Review"
              value={`${stats.activeReviewCards}`}
              detail="climbing intervals"
              delay={0.24}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
          </div>
        </div>
      );

    case 'summits-rewards':
      return (
        <div className="space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-mono font-semibold text-amber-700">
              06 · Summits &amp; Trail Treasures
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight text-balance">
              {stats.mySummits2026.length > 0
                ? `${stats.mySummits2026.length} Chapter Summit${
                    stats.mySummits2026.length === 1 ? '' : 's'
                  } Conquered`
                : `${stats.totalXp.toLocaleString()} XP Climbed in 2026`}
            </h2>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              {stats.mySummits2026.length > 0
                ? `You planted your summit banner on ${stats.mySummits2026.length} chapter peak${
                    stats.mySummits2026.length === 1 ? '' : 's'
                  }${
                    stats.perfectSummitsCount > 0
                      ? ` (${stats.perfectSummitsCount} with a spotless no-hint climb)`
                      : ''
                  } and built a ${stats.coins.toLocaleString()} ${CURRENCY_SHORT} reserve.`
                : `You reached Scholar Level ${stats.level} with ${stats.totalXp.toLocaleString()} XP and ${stats.coins.toLocaleString()} ${CURRENCY_NAME}${
                    stats.leaderboardRank
                      ? `, ranking #${stats.leaderboardRank} on the global leaderboard`
                      : ''
                  }.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <StatTile
              icon={<Trophy className="w-4 h-4 text-amber-600" />}
              label="2026 Summits"
              value={`${stats.mySummits2026.length}`}
              detail={
                stats.perfectSummitsCount > 0
                  ? `${stats.perfectSummitsCount} perfect climbs`
                  : 'Mountain peaks'
              }
              delay={0.08}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<Award className="w-4 h-4 text-emerald-600" />}
              label="Total XP"
              value={stats.totalXp.toLocaleString()}
              detail={`Level ${stats.level} scholar`}
              delay={0.16}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
            <StatTile
              icon={<Compass className="w-4 h-4 text-sky-600" />}
              label={CURRENCY_NAME}
              value={`${stats.coins.toLocaleString()} ${CURRENCY_SHORT}`}
              detail={
                stats.leaderboardRank
                  ? `Rank #${stats.leaderboardRank} of ${stats.leaderboardTotal}`
                  : 'Earned through focus'
              }
              delay={0.24}
              active={isRevealed}
              reducedMotion={reducedMotion}
            />
          </div>

          {stats.mySummits2026.length > 0 && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.24, duration: 0.45 }}
              className="rounded-3xl bg-white/95 border-2 border-b-4 border-stone-200/85 p-4 sm:p-5 space-y-2.5 shadow-2xs"
            >
              <p className="text-xs font-semibold text-slate-600">2026 Summit Peaks Reached</p>
              <div className="divide-y divide-stone-200/80">
                {stats.mySummits2026.slice(0, 3).map((s, sIdx) => (
                  <motion.div
                    key={s.id}
                    initial={reducedMotion ? false : { opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.28 + sIdx * 0.08, duration: 0.35 }}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-sm"
                  >
                    <span className="font-semibold text-slate-900 truncate">{s.topic}</span>
                    <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums whitespace-nowrap shrink-0">
                      {s.scorePercent}% · {s.isPerfect ? 'Spotless' : `${s.tries} tries`}
                    </span>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      );

    case 'scholar-crest':
      return (
        <div className="space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-mono font-semibold text-emerald-700">
              07 · 2026 Scholar Archetype
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight text-balance">
              {stats.archetypeTitle}
            </h2>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              {stats.archetypeSummary}
            </p>
          </div>

          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 210, damping: 22, delay: 0.1 }}
            className="rounded-3xl bg-white/95 border-2 border-b-4 border-stone-200/90 p-5 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200/80">
              <span className="font-display text-lg font-bold text-slate-900">
                {profile.displayName} · 2026 Complete Record
              </span>
              <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                Alpinova™ 2026
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 tabular-nums">
              <div>
                <p className="text-xs font-medium text-slate-500">Total XP</p>
                <p className="font-fredoka text-xl text-slate-900 mt-0.5">
                  <AnimatedStatValue
                    target={stats.totalXp.toLocaleString()}
                    active={isRevealed}
                    reducedMotion={reducedMotion}
                  />
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">2026 Active Days</p>
                <p className="font-fredoka text-xl text-amber-600 mt-0.5">
                  <AnimatedStatValue
                    target={`${stats.studyDates2026Count}`}
                    active={isRevealed}
                    reducedMotion={reducedMotion}
                  />
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Best Streak</p>
                <p className="font-fredoka text-xl text-emerald-600 mt-0.5">
                  <AnimatedStatValue
                    target={`${stats.longestStreak} days`}
                    active={isRevealed}
                    reducedMotion={reducedMotion}
                  />
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Camps Cleared</p>
                <p className="font-fredoka text-xl text-sky-600 mt-0.5">
                  <AnimatedStatValue
                    target={`${stats.lessonsCompleted}`}
                    active={isRevealed}
                    reducedMotion={reducedMotion}
                  />
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Cards Mastered</p>
                <p className="font-fredoka text-xl text-teal-600 mt-0.5">
                  <AnimatedStatValue
                    target={`${stats.masteredCards}`}
                    active={isRevealed}
                    reducedMotion={reducedMotion}
                  />
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">2026 Summits</p>
                <p className="font-fredoka text-xl text-amber-600 mt-0.5">
                  <AnimatedStatValue
                    target={`${stats.mySummits2026.length}`}
                    active={isRevealed}
                    reducedMotion={reducedMotion}
                  />
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      );

    case 'jan1-reward':
    default: {
      const unlocked = actions.newYearCountdown.unlocked;
      const alreadyClaimed = Boolean(profile.newYear2027Claimed);
      return (
        <div className="space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-mono font-semibold text-amber-700 inline-flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5" />
              <span>08 · New Year 2027 Special Unlock</span>
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight text-balance">
              {alreadyClaimed
                ? '2027 New Year Reward Claimed!'
                : unlocked
                ? 'Happy New Year 2027! Your Reward Is Ready!'
                : 'Return After 00:00 on 1st Jan 2027!'}
            </h2>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              {alreadyClaimed
                ? 'Your 2026 Scholar Badge is officially minted and your New Year 2027 celebration bundle (2027 Suit, +250 Trail Coins & Streak Freeze Refill) is already safely added to your account.'
                : unlocked
                ? 'Midnight on January 1st, 2027 has arrived! Open your full-screen New Year 2027 celebration to unbox your 3 exclusive gifts.'
                : 'Your 2026 Scholar Badge is officially minted! Download or share it as an image with friends and family, and come back right after 00:00 on 1st January 2027 (local / IST time) for 3 special New Year rewards.'}
            </p>
          </div>

          {/* Unlock Status / Countdown Banner */}
          {alreadyClaimed ? (
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-50 border-2 border-emerald-200 text-emerald-800 text-xs sm:text-sm font-bold">
              <Check className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>New Year 2027 Reward Claimed ✓</span>
            </div>
          ) : unlocked ? (
            <div className="flex flex-wrap items-center gap-3">
              <motion.button
                type="button"
                whileHover={reducedMotion ? undefined : { scale: 1.03, y: -1 }}
                whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                onClick={actions.onOpenNewYearCelebration}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 border-2 border-amber-500 border-b-4 border-b-amber-600 text-slate-950 font-extrabold text-sm shadow-sm transition-colors cursor-pointer"
              >
                <Gift className="w-4 h-4 shrink-0" />
                <span>Open New Year 2027 Celebration</span>
              </motion.button>
            </div>
          ) : (
            <div className="inline-flex flex-wrap items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-amber-50/90 border-2 border-amber-200 text-xs sm:text-sm">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="text-slate-700 font-semibold">Unlocks in</span>
              <span className="font-mono font-bold text-amber-800 tabular-nums">
                {actions.newYearCountdown.formattedCountdown}
              </span>
              <span className="text-slate-500 text-xs">
                · 00:00 Jan 1, 2027 ({actions.newYearCountdown.timezoneLabel})
              </span>
            </div>
          )}

          {/* Shareable Official 2026 Scholar Badge Preview Card */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 210, damping: 22, delay: 0.12 }}
            whileHover={reducedMotion ? undefined : { y: -2 }}
            className="relative rounded-3xl bg-gradient-to-br from-amber-50/90 via-white to-emerald-50/85 border-2 border-b-4 border-amber-300/90 p-5 sm:p-6 shadow-sm overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-amber-200/35 blur-2xl"
            />
            <div className="relative flex flex-col sm:flex-row items-center gap-5">
              {/* Mini Crest Medallion */}
              <motion.div
                animate={reducedMotion ? undefined : { y: [0, -4, 0] }}
                transition={
                  reducedMotion
                    ? undefined
                    : { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
                }
                className="shrink-0 w-24 h-24 rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-emerald-500 p-[3px] shadow-sm"
              >
                <div className="w-full h-full rounded-full bg-[#FAF9F5] flex flex-col items-center justify-center text-center">
                  <Sparkles className="w-5 h-5 text-amber-600 mb-0.5" />
                  <span className="font-fredoka text-lg text-slate-900 leading-none">
                    2026
                  </span>
                  <span className="text-[9px] font-mono font-bold tracking-widest text-emerald-700 mt-0.5">
                    SCHOLAR
                  </span>
                </div>
              </motion.div>

              <div className="flex-1 min-w-0 text-center sm:text-left space-y-1.5">
                <p className="text-[11px] font-mono font-semibold text-emerald-700 tracking-wider">
                  OFFICIAL 2026 BADGE · JAN 1, 2027 REWARD PASS
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 truncate">
                  {profile.displayName}
                </h3>
                <p className="text-sm font-bold text-amber-700">
                  {stats.archetypeTitle}
                </p>
                <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 text-xs font-mono font-medium text-slate-600 tabular-nums">
                  <span>{stats.totalXp.toLocaleString()} XP</span>
                  <span className="text-stone-300" aria-hidden="true">·</span>
                  <span>{stats.longestStreak}d Best Streak</span>
                  <span className="text-stone-300" aria-hidden="true">·</span>
                  <span>{stats.mySummits2026.length} Summits</span>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Share / Download Badge Image Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <motion.button
              type="button"
              whileHover={reducedMotion ? undefined : { scale: 1.02 }}
              whileTap={reducedMotion ? undefined : { scale: 0.97 }}
              disabled={actions.exportingBadge}
              onClick={actions.onShareBadge}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 border-2 border-amber-500 border-b-4 border-b-amber-600 text-slate-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Share2 className="w-4 h-4" />
              <span>{actions.exportingBadge ? 'Preparing Image...' : 'Share Badge Image'}</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={reducedMotion ? undefined : { scale: 1.02 }}
              whileTap={reducedMotion ? undefined : { scale: 0.97 }}
              disabled={actions.exportingBadge}
              onClick={actions.onDownloadBadge}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-stone-50 border-2 border-b-4 border-stone-200/90 text-slate-800 font-bold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Download Badge PNG</span>
            </motion.button>
          </div>

          {actions.badgeStatusMsg && (
            <p className="inline-flex items-center gap-2 text-xs text-emerald-700 font-semibold">
              <Check className="w-4 h-4 shrink-0" />
              <span>{actions.badgeStatusMsg}</span>
            </p>
          )}
        </div>
      );
    }
  }
}

const AnimatedStatValue: React.FC<{
  target: string;
  active: boolean;
  reducedMotion: boolean;
}> = ({ target, active, reducedMotion }) => {
  const parsed = useMemo(() => {
    const match = target.match(/^([^0-9]*)([\d,]+)(.*)$/);
    if (!match) return null;
    const num = Number(match[2].replace(/,/g, ''));
    if (!Number.isFinite(num)) return null;
    return {
      prefix: match[1] || '',
      value: num,
      hasCommas: match[2].includes(','),
      suffix: match[3] || '',
    };
  }, [target]);

  const [displayNum, setDisplayNum] = useState(parsed ? (reducedMotion ? parsed.value : 0) : 0);

  useEffect(() => {
    if (!parsed) return;
    if (reducedMotion || !active) {
      setDisplayNum(active ? parsed.value : 0);
      return;
    }

    let rafId = 0;
    const duration = 850;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayNum(Math.round(parsed.value * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active, parsed, reducedMotion]);

  if (!parsed) return <>{target}</>;
  const formatted = parsed.hasCommas ? displayNum.toLocaleString() : String(displayNum);
  return <>{`${parsed.prefix}${formatted}${parsed.suffix}`}</>;
};

const StatTile: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
  delay?: number;
  active?: boolean;
  reducedMotion?: boolean;
}> = ({ icon, label, value, detail, delay = 0, active = true, reducedMotion = false }) => (
  <motion.div
    initial={reducedMotion ? false : { opacity: 0, y: 14, scale: 0.96 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={{ type: 'spring', stiffness: 240, damping: 22, delay: reducedMotion ? 0 : delay }}
    whileHover={reducedMotion ? undefined : { y: -3 }}
    className="rounded-2xl bg-white/95 border-2 border-b-4 border-stone-200/85 p-4 space-y-1.5 shadow-2xs"
  >
    <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
      {icon}
      <span className="truncate">{label}</span>
    </div>
    <p className="font-fredoka text-xl sm:text-2xl text-slate-900 tabular-nums">
      <AnimatedStatValue target={value} active={active} reducedMotion={reducedMotion} />
    </p>
    <p className="text-xs text-slate-500 truncate">{detail}</p>
  </motion.div>
);

/**
 * Bespoke animated SVG / motion cutscene visual tailored to each of the 2026 highlights.
 * Animates strictly compositor-only properties (transform, opacity).
 */
const HighlightCutsceneVisual: React.FC<{
  highlightId: HighlightId;
  mode: 'featured' | 'compact';
  reducedMotion: boolean;
}> = ({ highlightId, mode, reducedMotion }) => {
  const heightClass = mode === 'featured' ? 'h-56 sm:h-72' : 'h-52 sm:h-64';

  return (
    <div
      className={`relative w-full ${heightClass} rounded-2xl bg-gradient-to-b from-sky-50 via-[#FAF9F5] to-emerald-50/75 border border-stone-200/80 overflow-hidden flex items-center justify-center`}
    >
      {/* Soft sunlit horizon glow */}
      <motion.div
        aria-hidden="true"
        initial={reducedMotion ? { opacity: 0.7 } : { opacity: 0, scale: 0.7 }}
        animate={{ opacity: 0.85, scale: 1 }}
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_62%,rgba(16,185,129,0.14),transparent_68%)]"
      />

      {highlightId === 'year-end-intro' && (
        <svg viewBox="0 0 480 260" className="w-full h-full" aria-hidden="true">
          {/* Drifting soft alpine clouds */}
          <motion.g
            animate={reducedMotion ? undefined : { x: [-10, 14, -10] }}
            transition={reducedMotion ? undefined : { duration: 9, repeat: Infinity, ease: 'easeInOut' }}
            opacity={0.75}
          >
            <ellipse cx="98" cy="64" rx="34" ry="12" fill="#FFFFFF" />
            <ellipse cx="114" cy="56" rx="22" ry="11" fill="#FFFFFF" />
          </motion.g>
          <motion.g
            animate={reducedMotion ? undefined : { x: [10, -12, 10] }}
            transition={reducedMotion ? undefined : { duration: 11, repeat: Infinity, ease: 'easeInOut' }}
            opacity={0.7}
          >
            <ellipse cx="380" cy="54" rx="32" ry="11" fill="#FFFFFF" />
            <ellipse cx="364" cy="48" rx="20" ry="10" fill="#FFFFFF" />
          </motion.g>

          {/* Gentle sunlit sparkles */}
          {[
            [70, 52],
            [140, 34],
            [335, 42],
            [405, 64],
            [240, 26],
            [110, 96],
            [370, 102],
          ].map(([cx, cy], i) => (
            <motion.circle
              key={`${cx}-${cy}`}
              cx={cx}
              cy={cy}
              r={i % 2 === 0 ? 3 : 2.2}
              fill="#F59E0B"
              initial={reducedMotion ? { opacity: 0.65 } : { opacity: 0, scale: 0.5 }}
              animate={reducedMotion ? { opacity: 0.65 } : { opacity: [0.3, 0.9, 0.3], scale: [0.8, 1.25, 0.8] }}
              transition={{ duration: 2.4, delay: i * 0.18, repeat: Infinity }}
            />
          ))}
          <motion.circle
            cx="240"
            cy="145"
            r="64"
            fill="#10B981"
            fillOpacity="0.14"
            initial={reducedMotion ? { opacity: 1 } : { scale: 0.7, opacity: 0 }}
            animate={reducedMotion ? { opacity: 1 } : { scale: [1, 1.08, 1], opacity: 1 }}
            transition={{
              opacity: { duration: 0.9 },
              scale: { duration: 4.5, repeat: Infinity, ease: 'easeInOut' },
            }}
          />
          <motion.path
            d="M0 218 L110 158 L195 192 L285 135 L380 184 L480 150 L480 260 L0 260 Z"
            fill="#A7F3D0"
            initial={reducedMotion ? false : { y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
          />
          <motion.path
            d="M0 232 L135 178 L235 212 L335 162 L480 202 L480 260 L0 260 Z"
            fill="#059669"
            fillOpacity="0.82"
            initial={reducedMotion ? false : { y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.85, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
          />
          <motion.text
            x="240"
            y="122"
            textAnchor="middle"
            fill="#0F172A"
            fontSize="42"
            fontWeight="800"
            fontFamily="monospace"
            letterSpacing="8"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 18, delay: 0.18 }}
          >
            2026
          </motion.text>
          <motion.text
            x="240"
            y="152"
            textAnchor="middle"
            fill="#047857"
            fontSize="12"
            fontWeight="700"
            fontFamily="monospace"
            letterSpacing="4"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 0.95, y: 0 }}
            transition={{ duration: 0.65, delay: 0.4 }}
          >
            YEAR IN REVIEW
          </motion.text>
        </svg>
      )}

      {highlightId === 'opening-2026' && (
        <svg viewBox="0 0 480 260" className="w-full h-full" aria-hidden="true">
          <motion.circle
            cx="240"
            cy="152"
            r="60"
            fill="#FDE68A"
            fillOpacity="0.68"
            initial={reducedMotion ? { opacity: 1 } : { y: 45, opacity: 0, scale: 0.8 }}
            animate={reducedMotion ? { opacity: 1 } : { y: 0, opacity: 1, scale: [1, 1.09, 1] }}
            transition={{
              y: { duration: 1.0, ease: [0.16, 1, 0.3, 1] },
              opacity: { duration: 0.9 },
              scale: { duration: 4, repeat: Infinity, ease: 'easeInOut' },
            }}
          />
          <motion.circle
            cx="240"
            cy="152"
            r="34"
            fill="#FBBF24"
            fillOpacity="0.95"
            initial={reducedMotion ? { opacity: 1 } : { y: 45, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
          />
          <motion.g
            animate={reducedMotion ? undefined : { x: [-8, 12, -8] }}
            transition={reducedMotion ? undefined : { duration: 8, repeat: Infinity, ease: 'easeInOut' }}
            opacity={0.75}
          >
            <ellipse cx="105" cy="70" rx="28" ry="10" fill="#FFFFFF" />
            <ellipse cx="375" cy="84" rx="24" ry="9" fill="#FFFFFF" />
          </motion.g>
          <motion.path
            d="M0 220 L95 140 L175 182 L255 95 L345 170 L415 128 L480 190 L480 260 L0 260 Z"
            fill="#6EE7B7"
            initial={reducedMotion ? { opacity: 1 } : { y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.14 }}
          />
          <motion.path
            d="M0 240 L120 175 L220 205 L310 148 L410 198 L480 172 L480 260 L0 260 Z"
            fill="#059669"
            fillOpacity="0.88"
            initial={reducedMotion ? { opacity: 1 } : { y: 32, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.9, delay: 0.28 }}
          />
          <motion.text
            x="240"
            y="82"
            textAnchor="middle"
            fill="#0F172A"
            fontSize="26"
            fontWeight="800"
            fontFamily="monospace"
            letterSpacing="6"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 0.95, y: 0 }}
            transition={{ duration: 0.7, delay: 0.4 }}
          >
            2026
          </motion.text>
        </svg>
      )}

      {highlightId === 'streak-rhythm' && (
        <svg viewBox="0 0 480 260" className="w-full h-full" aria-hidden="true">
          <path
            d="M0 205 L110 165 L225 188 L355 152 L480 185 L480 260 L0 260 Z"
            fill="#A7F3D0"
          />
          <path
            d="M0 224 L135 190 L260 212 L385 182 L480 208 L480 260 L0 260 Z"
            fill="#10B981"
            fillOpacity="0.75"
          />
          {[90, 165, 240, 315, 390].map((cx, i) => {
            const cyBase = 170 - (i % 2) * 14;
            return (
              <motion.g
                key={cx}
                initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 240, damping: 18, delay: 0.14 * i }}
              >
                <motion.circle
                  cx={cx}
                  cy={cyBase}
                  r="18"
                  fill="#FDE68A"
                  fillOpacity="0.78"
                  animate={reducedMotion ? undefined : { scale: [1, 1.15, 1] }}
                  transition={
                    reducedMotion
                      ? undefined
                      : { duration: 1.8, delay: i * 0.25, repeat: Infinity, ease: 'easeInOut' }
                  }
                  style={{ transformOrigin: `${cx}px ${cyBase}px` }}
                />
                <motion.path
                  d={`M${cx} ${150 - (i % 2) * 14} C${cx + 10} ${164 - (i % 2) * 14}, ${cx + 8} ${
                    176 - (i % 2) * 14
                  }, ${cx} ${178 - (i % 2) * 14} C${cx - 8} ${176 - (i % 2) * 14}, ${cx - 10} ${
                    164 - (i % 2) * 14
                  }, ${cx} ${150 - (i % 2) * 14} Z`}
                  fill="#D97706"
                  animate={reducedMotion ? undefined : { scaleY: [1, 1.12, 0.96, 1], rotate: [-2, 2, -2] }}
                  transition={
                    reducedMotion
                      ? undefined
                      : { duration: 1.4, delay: i * 0.2, repeat: Infinity, ease: 'easeInOut' }
                  }
                  style={{ transformOrigin: `${cx}px ${178 - (i % 2) * 14}px` }}
                />
              </motion.g>
            );
          })}
          <motion.path
            d="M90 170 Q165 130 240 170 T390 170"
            fill="none"
            stroke="#D97706"
            strokeWidth="2.5"
            strokeDasharray="6 6"
            initial={reducedMotion ? { opacity: 0.8 } : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 0.85 }}
            transition={{ duration: 1.1, delay: 0.45, ease: 'easeOut' }}
          />
        </svg>
      )}

      {highlightId === 'climb-mastery' && (
        <svg viewBox="0 0 480 260" className="w-full h-full" aria-hidden="true">
          <path
            d="M0 245 L150 185 L270 130 L385 68 L480 120 L480 260 L0 260 Z"
            fill="#BAE6FD"
          />
          <path
            d="M0 250 L165 202 L290 158 L398 112 L480 152 L480 260 L0 260 Z"
            fill="#38BDF8"
            fillOpacity="0.35"
          />
          <motion.path
            d="M65 220 L155 180 L240 145 L315 108 L385 68"
            fill="none"
            stroke="#0284C7"
            strokeWidth="4"
            strokeLinecap="round"
            initial={reducedMotion ? { opacity: 1 } : { pathLength: 0, opacity: 0.3 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
          />
          {[
            [65, 220],
            [155, 180],
            [240, 145],
            [315, 108],
            [385, 68],
          ].map(([x, y], i) => (
            <motion.g
              key={x}
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.2 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 280, damping: 18, delay: 0.16 * i }}
            >
              <motion.circle
                cx={x}
                cy={y}
                r="11"
                fill="#0284C7"
                fillOpacity="0.22"
                animate={reducedMotion || i !== 4 ? undefined : { scale: [1, 1.45, 1], opacity: [0.35, 0.1, 0.35] }}
                transition={reducedMotion || i !== 4 ? undefined : { duration: 2.2, repeat: Infinity }}
                style={{ transformOrigin: `${x}px ${y}px` }}
              />
              <circle cx={x} cy={y} r="6" fill="#0284C7" stroke="#FFFFFF" strokeWidth="2" />
            </motion.g>
          ))}
        </svg>
      )}

      {highlightId === 'memory-forge' && (
        <svg viewBox="0 0 480 260" className="w-full h-full" aria-hidden="true">
          {[
            { rotate: -14, x: -58, y: 8, opacity: 0.72, delay: 0.1 },
            { rotate: 14, x: 58, y: 8, opacity: 0.72, delay: 0.2 },
            { rotate: 0, x: 0, y: -4, opacity: 1, delay: 0.32 },
          ].map((card, i) => (
            <motion.g
              key={i}
              initial={reducedMotion ? { opacity: card.opacity } : { opacity: 0, y: 36, scale: 0.9 }}
              animate={
                reducedMotion
                  ? { opacity: card.opacity, y: card.y, rotate: card.rotate, x: card.x }
                  : {
                      opacity: card.opacity,
                      y: [card.y, card.y - (i === 2 ? 6 : 3), card.y],
                      rotate: card.rotate,
                      x: card.x,
                      scale: 1,
                    }
              }
              transition={{
                opacity: { duration: 0.6, delay: card.delay },
                scale: { type: 'spring', stiffness: 220, damping: 20, delay: card.delay },
                rotate: { duration: 0.7, delay: card.delay },
                x: { duration: 0.7, delay: card.delay },
                y: {
                  duration: 3.2 + i * 0.4,
                  delay: card.delay + 0.5,
                  repeat: Infinity,
                  ease: 'easeInOut',
                },
              }}
              style={{ transformOrigin: '240px 135px' }}
            >
              <rect
                x="185"
                y="68"
                width="110"
                height="136"
                rx="16"
                fill="#FFFFFF"
                stroke="#0D9488"
                strokeWidth="2.5"
              />
              <line x1="205" y1="104" x2="275" y2="104" stroke="#0D9488" strokeWidth="3.5" strokeLinecap="round" />
              <line x1="205" y1="124" x2="262" y2="124" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="205" y1="142" x2="250" y2="142" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
            </motion.g>
          ))}
        </svg>
      )}

      {highlightId === 'summits-rewards' && (
        <svg viewBox="0 0 480 260" className="w-full h-full" aria-hidden="true">
          <motion.path
            d="M20 260 L240 74 L460 260 Z"
            fill="#10B981"
            initial={reducedMotion ? false : { y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          />
          <motion.path
            d="M180 125 L240 74 L300 125 L268 116 L240 132 L212 116 Z"
            fill="#FFFFFF"
            initial={reducedMotion ? false : { y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          />
          <motion.g
            initial={reducedMotion ? { opacity: 1 } : { y: -24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 240, damping: 18, delay: 0.25 }}
          >
            <line x1="240" y1="28" x2="240" y2="76" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
            <motion.path
              d="M241 30 L286 42 L241 55 Z"
              fill="#F59E0B"
              animate={reducedMotion ? undefined : { skewY: [-3, 3, -3] }}
              transition={reducedMotion ? undefined : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '241px 42px' }}
            />
          </motion.g>
          {[
            [135, 110],
            [180, 62],
            [305, 58],
            [348, 102],
            [240, 22],
          ].map(([cx, cy], i) => (
            <motion.circle
              key={`${cx}-${cy}`}
              cx={cx}
              cy={cy}
              r={i === 4 ? 5 : 3.5}
              fill="#F59E0B"
              initial={reducedMotion ? { opacity: 0.9 } : { opacity: 0, y: 18, scale: 0.5 }}
              animate={
                reducedMotion
                  ? { opacity: 0.9 }
                  : { opacity: [0.5, 1, 0.5], y: [0, -8, 0], scale: [0.9, 1.15, 0.9] }
              }
              transition={{ duration: 2.6, delay: 0.2 + i * 0.2, repeat: Infinity, ease: 'easeInOut' }}
            />
          ))}
        </svg>
      )}

      {highlightId === 'scholar-crest' && (
        <svg viewBox="0 0 480 260" className="w-full h-full" aria-hidden="true">
          <motion.circle
            cx="240"
            cy="130"
            r="78"
            fill="none"
            stroke="#10B981"
            strokeWidth="2.5"
            strokeDasharray="10 8"
            strokeOpacity="0.45"
            initial={reducedMotion ? { opacity: 1 } : { scale: 0.7, opacity: 0 }}
            animate={reducedMotion ? { opacity: 1 } : { scale: 1, opacity: 1, rotate: 360 }}
            transition={{
              scale: { duration: 0.8 },
              opacity: { duration: 0.8 },
              rotate: { duration: 32, repeat: Infinity, ease: 'linear' },
            }}
            style={{ transformOrigin: '240px 130px' }}
          />
          <motion.circle
            cx="240"
            cy="130"
            r="56"
            fill="#FFFFFF"
            stroke="#059669"
            strokeWidth="3"
            initial={reducedMotion ? { opacity: 1 } : { scale: 0.75, opacity: 0 }}
            animate={reducedMotion ? { opacity: 1 } : { scale: [1, 1.03, 1], opacity: 1 }}
            transition={{
              opacity: { duration: 0.65, delay: 0.12 },
              scale: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' },
            }}
            style={{ transformOrigin: '240px 130px' }}
          />
          <motion.path
            d="M204 152 L226 116 L240 134 L256 104 L276 152 Z"
            fill="#059669"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 20, delay: 0.26 }}
          />
          <motion.text
            x="240"
            y="174"
            textAnchor="middle"
            fill="#B45309"
            fontSize="13"
            fontWeight="800"
            fontFamily="monospace"
            letterSpacing="3"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.4 }}
          >
            2026
          </motion.text>
        </svg>
      )}

      {highlightId === 'jan1-reward' && (
        <svg viewBox="0 0 480 260" className="w-full h-full" aria-hidden="true">
          <motion.circle
            cx="240"
            cy="130"
            r="86"
            fill="none"
            stroke="#D97706"
            strokeWidth="2.5"
            strokeDasharray="8 6"
            strokeOpacity="0.55"
            initial={reducedMotion ? { opacity: 1 } : { scale: 0.75, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, rotate: reducedMotion ? 0 : 360 }}
            transition={{
              opacity: { duration: 0.7 },
              scale: { duration: 0.7 },
              rotate: { duration: 28, repeat: Infinity, ease: 'linear' },
            }}
            style={{ transformOrigin: '240px 130px' }}
          />
          <motion.circle
            cx="240"
            cy="130"
            r="72"
            fill="none"
            stroke="#10B981"
            strokeWidth="1.8"
            strokeDasharray="4 10"
            strokeOpacity="0.45"
            animate={reducedMotion ? undefined : { rotate: -360 }}
            transition={reducedMotion ? undefined : { duration: 22, repeat: Infinity, ease: 'linear' }}
            style={{ transformOrigin: '240px 130px' }}
          />
          {[
            [140, 62],
            [340, 62],
            [128, 194],
            [352, 194],
          ].map(([sx, sy], i) => (
            <motion.circle
              key={`${sx}-${sy}`}
              cx={sx}
              cy={sy}
              r="4"
              fill="#F59E0B"
              animate={reducedMotion ? undefined : { scale: [0.8, 1.35, 0.8], opacity: [0.4, 1, 0.4] }}
              transition={reducedMotion ? undefined : { duration: 2.2, delay: i * 0.35, repeat: Infinity }}
              style={{ transformOrigin: `${sx}px ${sy}px` }}
            />
          ))}
          <motion.circle
            cx="240"
            cy="130"
            r="62"
            fill="#FFFBEB"
            stroke="#F59E0B"
            strokeWidth="3.5"
            initial={reducedMotion ? { opacity: 1 } : { scale: 0.75, opacity: 0 }}
            animate={reducedMotion ? { opacity: 1 } : { scale: [1, 1.03, 1], opacity: 1 }}
            transition={{
              opacity: { duration: 0.65, delay: 0.12 },
              scale: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' },
            }}
            style={{ transformOrigin: '240px 130px' }}
          />
          <motion.path
            d="M210 144 L224 114 L240 128 L256 106 L270 144 Z"
            fill="#059669"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 18, delay: 0.25 }}
          />
          <motion.text
            x="240"
            y="168"
            textAnchor="middle"
            fill="#92400E"
            fontSize="15"
            fontWeight="800"
            fontFamily="monospace"
            letterSpacing="2.5"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.4 }}
          >
            JAN 1 · 2027
          </motion.text>
        </svg>
      )}
    </div>
  );
};
