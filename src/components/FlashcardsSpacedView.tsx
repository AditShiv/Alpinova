import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Eye,
  Flag,
  Layers,
  Pencil,
  RotateCw,
  Timer,
} from 'lucide-react';
import {
  computeFocusCoinReward,
  CURRENCY_SHORT,
  useTabFocusTracker,
} from '../lib/focusCoins';
import { playCoinSound } from '../lib/quizAudio';
import { formatIntervalPreview, isCardDue, ReviewRating } from '../lib/sm2';
import { useChristmasSeasonActive } from '../lib/christmas2026';
import { useChristmasActiveStudyTimer } from '../lib/useChristmasStudyTimer';
import { useUiTheme } from '../lib/uiTheme';
import { FlashcardDeckIcon, TrailCoinIcon } from './SoftCurrencyIcons';
import { AiContentTarget, Flashcard, StudyCourse, UserProfile } from '../types/study';

interface FlashcardsSpacedViewProps {
  courses: StudyCourse[];
  selectedCourseId: string | null;
  flashcards: Flashcard[];
  profile?: UserProfile;
  onRecordActiveStudySeconds?: (deltaSeconds: number) => Promise<void>;
  onReviewCard: (card: Flashcard, rating: ReviewRating, coinsDelta?: number) => Promise<void>;
  isAdmin?: boolean;
  onEditAiContent?: (target: AiContentTarget) => void;
  onReportAiContent?: (target: AiContentTarget) => void;
}

export const FlashcardsSpacedView: React.FC<FlashcardsSpacedViewProps> = ({
  courses,
  selectedCourseId,
  flashcards,
  profile,
  onRecordActiveStudySeconds,
  onReviewCard,
  isAdmin = false,
  onEditAiContent,
  onReportAiContent,
}) => {
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const christmasSeasonActive = useChristmasSeasonActive();
  const [scope, setScope] = useState<'course' | 'all'>(selectedCourseId ? 'course' : 'all');
  const [queueMode, setQueueMode] = useState<'due' | 'browse'>('due');
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [browseIndex, setBrowseIndex] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const [lastEarnedCoinMsg, setLastEarnedCoinMsg] = useState<string | null>(null);
  const cardFocusTracker = useTabFocusTracker();

  const scopedCards = useMemo(() => {
    if (scope === 'course' && selectedCourseId) {
      return flashcards.filter((c) => c.courseId === selectedCourseId);
    }
    return flashcards;
  }, [flashcards, scope, selectedCourseId]);

  const now = Date.now();
  const dueCards = useMemo(() => {
    return scopedCards.filter((c) => isCardDue(c, now));
  }, [scopedCards, now]);

  const stats = useMemo(() => {
    const counts = { new: 0, learning: 0, review: 0, mastered: 0 };
    scopedCards.forEach((c) => {
      counts[c.masteryLevel] = (counts[c.masteryLevel] || 0) + 1;
    });
    return counts;
  }, [scopedCards]);

  // 7-day spaced repetition schedule forecast
  const forecast = useMemo(() => {
    const days: { label: string; count: number }[] = [];
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    for (let d = 0; d < 7; d++) {
      const start = todayStart.getTime() + d * 86400000;
      const end = start + 86400000;
      const dateObj = new Date(start);
      const label =
        d === 0
          ? 'Today'
          : dateObj.toLocaleDateString('en-US', { weekday: 'short' });

      const count = scopedCards.filter((c) => {
        if (d === 0) return c.nextReviewAt <= end;
        return c.nextReviewAt > start && c.nextReviewAt <= end;
      }).length;
      days.push({ label, count });
    }
    return days;
  }, [scopedCards]);

  const maxForecast = Math.max(1, ...forecast.map((f) => f.count));

  const activeDeck = queueMode === 'due' ? dueCards : scopedCards;
  const safeIndex = activeDeck.length > 0 ? browseIndex % activeDeck.length : 0;
  const currentCard = queueMode === 'due' ? dueCards[0] : activeDeck[safeIndex];

  useEffect(() => {
    if (currentCard?.id) {
      cardFocusTracker.startTracking();
    } else {
      cardFocusTracker.stopTracking();
    }
  }, [currentCard?.id, cardFocusTracker]);

  const {
    isAfkPaused: isStudyAfkPaused,
    formattedSessionTime: formattedStudyTime,
  } = useChristmasActiveStudyTimer({
    isStudying: Boolean(currentCard?.id),
    knownProfileSeconds: profile?.christmasLearningSeconds,
    onFlushSeconds: onRecordActiveStudySeconds,
  });

  const activeCourseTitle =
    courses.find((c) => c.id === selectedCourseId)?.title || 'Current Course';

  async function handleRate(rating: ReviewRating) {
    if (!currentCard || reviewing) return;
    setReviewing(true);
    const snap = cardFocusTracker.getSnapshot();
    const perf = rating === 5 ? 1 : rating === 4 ? 0.9 : rating === 3 ? 0.7 : 0.4;
    const reward = computeFocusCoinReward({
      activity: 'flashcard',
      performanceRatio: perf,
      elapsedSec: snap.elapsedSec,
      stayedOnTab: snap.stayedOnTab,
      itemCount: 1,
    });
    try {
      await onReviewCard(currentCard, rating, reward.coinsAwarded);
      if (reward.coinsAwarded > 0) {
        playCoinSound();
        setLastEarnedCoinMsg(
          `+${reward.coinsAwarded} ${CURRENCY_SHORT} · ${reward.reasonLabel}`
        );
      }
      setFlipped(false);
      setShowHint(false);
      if (queueMode === 'browse') {
        setBrowseIndex((i) => i + 1);
      }
      cardFocusTracker.startTracking();
    } finally {
      setReviewing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div
        className={
          isNewUi
            ? 'bg-white/95 border-2 border-b-4 border-stone-200/90 rounded-3xl p-6 shadow-sm'
            : 'bg-white border border-slate-200 rounded-2xl p-6'
        }
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            {isNewUi && (
              <FlashcardDeckIcon size={32} animated className="w-8 h-8 shrink-0 mt-0.5" />
            )}
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Flashcards &amp; Spaced Repetition Scheduler
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                SM-2 scheduling adapts intervals to your memory strength, builds Trail Coins &amp; streaks, and keeps your decks synced offline (flashcards do not award XP).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedCourseId && (
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setScope('course');
                    setBrowseIndex(0);
                    setFlipped(false);
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    scope === 'course'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  This Chapter
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope('all');
                    setBrowseIndex(0);
                    setFlipped(false);
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    scope === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Chapters
                </button>
              </div>
            )}

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setQueueMode('due');
                  setFlipped(false);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  queueMode === 'due'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Due Queue ({dueCards.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setQueueMode('browse');
                  setFlipped(false);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  queueMode === 'browse'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Browse All ({scopedCards.length})
              </button>
            </div>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <p className="text-xs text-slate-500">Due Now</p>
            <p className="font-mono text-2xl font-semibold text-sky-700 tabular-nums mt-0.5">
              {dueCards.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">New / Learning</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-0.5">
              {stats.new + stats.learning}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">In Review</p>
            <p className="font-mono text-2xl font-semibold text-amber-700 tabular-nums mt-0.5">
              {stats.review}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Mastered (21d+)</p>
            <p className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-0.5">
              {stats.mastered}
            </p>
          </div>
        </div>
      </div>

      {/* Main Split: Card Deck + 7-Day Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Flashcard Stage */}
        <div className="lg:col-span-8">
          {scopedCards.length === 0 ? (
            <div
              className={
                isNewUi
                  ? 'bg-white/95 border-2 border-b-4 border-stone-200/90 rounded-3xl p-12 text-center shadow-sm'
                  : 'bg-white border border-slate-200 rounded-2xl p-12 text-center'
              }
            >
              {isNewUi ? (
                <FlashcardDeckIcon size={44} className="w-11 h-11 mx-auto mb-3" />
              ) : (
                <Layers className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              )}
              <h3 className="font-display text-lg font-semibold text-slate-900">
                No flashcards yet
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Chapters published by the admin automatically unlock spaced repetition flashcards here for your account.
              </p>
            </div>
          ) : !currentCard ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto mb-3" />
              <h3 className="font-display text-xl font-bold text-slate-900">
                All due cards reviewed for {scope === 'course' ? activeCourseTitle : 'now'}
              </h3>
              <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
                Your SM-2 schedule is up to date. Come back when the next interval opens, or switch to Browse All for extra practice.
              </p>
              <button
                type="button"
                onClick={() => setQueueMode('browse')}
                className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Browse All {scopedCards.length} Cards
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Card Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
                <span>
                  {currentCard.courseTitle} · {currentCard.conceptTag}
                </span>
                <div className="flex items-center gap-2">
                  {christmasSeasonActive && (
                    <span
                      className={`tv-hide inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border tabular-nums ${
                        isStudyAfkPaused
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                      title="Active study timer counts toward Festive Antlers Holiday Quests (pauses automatically when idle or AFK)"
                    >
                      <Timer className="w-3 h-3 shrink-0" />
                      <span>{isStudyAfkPaused ? 'Paused (AFK)' : formattedStudyTime}</span>
                    </span>
                  )}
                  <span
                    className={`tv-hide inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                      cardFocusTracker.stayedOnTab
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{cardFocusTracker.stayedOnTab ? 'Focus Active' : 'Tab Switched'}</span>
                  </span>
                  <span className="font-mono tabular-nums">
                    {queueMode === 'due'
                      ? `${dueCards.length} remaining due`
                      : `Card ${safeIndex + 1} of ${activeDeck.length}`}
                  </span>
                  {(() => {
                    const targetCourse = courses.find((c) => c.id === currentCard.courseId);
                    const target: AiContentTarget = {
                      courseId: currentCard.courseId,
                      courseTitle: currentCard.courseTitle || targetCourse?.title || 'Flashcard Deck',
                      subject: targetCourse?.subject || 'General Studies',
                      sectionType: 'flashcard',
                      itemId: currentCard.id,
                      itemLabel: currentCard.conceptTag || currentCard.courseTitle,
                      contentSnapshot: `Front: ${currentCard.front}\nBack: ${currentCard.back}${
                        currentCard.hint ? `\nHint: ${currentCard.hint}` : ''
                      }`,
                    };
                    if (isAdmin && onEditAiContent) {
                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditAiContent(target);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-[11px] font-semibold text-slate-700 hover:text-emerald-800 transition-colors cursor-pointer"
                          title="Edit flashcard"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      );
                    }
                    if (!isAdmin && onReportAiContent) {
                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onReportAiContent(target);
                          }}
                          className="tv-hide inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50/80 hover:bg-amber-100 border border-amber-200 text-[11px] font-semibold text-amber-800 transition-colors cursor-pointer"
                          title="Report incorrect flashcard"
                        >
                          <Flag className="w-3 h-3" />
                          <span>Report</span>
                        </button>
                      );
                    }
                    return null;
                  })()}
                </div>
              </div>

              {/* 3D Flip Card */}
              <div className="perspective-1000">
                <div
                  role="button"
                  tabIndex={0}
                  data-tv-focusable="true"
                  data-tv-autofocus={!flipped ? 'true' : undefined}
                  aria-label="Flip flashcard"
                  onClick={() => setFlipped((f) => !f)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'NumpadEnter' || e.key === ' ') {
                      e.preventDefault();
                      setFlipped((f) => !f);
                    }
                  }}
                  className={`relative min-h-[300px] sm:min-h-[330px] w-full transition-transform duration-500 preserve-3d cursor-pointer ${
                    flipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Front */}
                  <div className="absolute inset-0 backface-hidden bg-white border border-slate-200 rounded-2xl p-7 sm:p-10 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-mono">PROMPT</span>
                      <span className="inline-flex items-center gap-1">
                        <RotateCw className="w-3.5 h-3.5" />
                        Click card to flip
                      </span>
                    </div>

                    <div className="my-auto py-4 text-center">
                      <p className="font-display text-xl sm:text-2xl font-semibold text-slate-900 leading-snug text-balance">
                        {currentCard.front}
                      </p>
                      {showHint && currentCard.hint && (
                        <p className="mt-4 text-xs text-sky-700 bg-sky-50 border border-sky-200 rounded-lg px-3 py-2 inline-block">
                          Hint: {currentCard.hint}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowHint((h) => !h);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {showHint ? 'Hide Hint' : 'Show Hint'}
                      </button>
                      <span className="text-xs font-mono text-slate-400 capitalize">
                        Status: {currentCard.masteryLevel}
                      </span>
                    </div>
                  </div>

                  {/* Back */}
                  <div className="absolute inset-0 backface-hidden rotate-y-180 bg-emerald-50/40 border border-emerald-200 rounded-2xl p-7 sm:p-10 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs text-emerald-700">
                      <span className="font-mono font-semibold">ANSWER</span>
                      <span className="font-mono tabular-nums">
                        Ease {currentCard.easeFactor.toFixed(2)} · Reps {currentCard.repetitions}
                      </span>
                    </div>

                    <div className="my-auto py-4 text-center">
                      <p className="text-base sm:text-lg text-slate-900 leading-relaxed max-w-xl mx-auto">
                        {currentCard.back}
                      </p>
                    </div>

                    <div className="flex items-center justify-center text-xs text-slate-500 pt-3 border-t border-emerald-100">
                      Rate how well you recalled this to schedule the next review
                    </div>
                  </div>
                </div>
              </div>

              {/* Rating Buttons (Always clickable once flipped, or click Reveal Answer first) */}
              {flipped ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { rating: 1 as ReviewRating, label: 'Again', tone: 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100' },
                    { rating: 3 as ReviewRating, label: 'Hard', tone: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100' },
                    { rating: 4 as ReviewRating, label: 'Good', tone: 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100' },
                    { rating: 5 as ReviewRating, label: 'Easy', tone: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100' },
                  ].map((btn) => (
                    <button
                      key={btn.rating}
                      type="button"
                      disabled={reviewing}
                      data-tv-autofocus={btn.rating === 4 ? 'true' : undefined}
                      onClick={() => handleRate(btn.rating)}
                      className={`p-3 rounded-xl border text-center transition-colors cursor-pointer disabled:opacity-50 ${btn.tone}`}
                    >
                      <p className="text-sm font-bold">{btn.label}</p>
                      <p className="text-xs font-mono mt-0.5 tabular-nums">
                        {formatIntervalPreview(currentCard, btn.rating)}
                      </p>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className="flex-1 py-3 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Reveal Answer
                  </button>
                  {queueMode === 'browse' && activeDeck.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setBrowseIndex((i) => i + 1);
                        setShowHint(false);
                      }}
                      className="px-4 py-3 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Skip Card
                    </button>
                  )}
                </div>
              )}

              {lastEarnedCoinMsg && (
                <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 inline-flex items-center gap-2 font-medium">
                  {isNewUi ? (
                    <TrailCoinIcon size={16} className="w-4 h-4 shrink-0" />
                  ) : (
                    <Coins className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  )}
                  <span>{lastEarnedCoinMsg}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Panel: Spaced Repetition 7-Day Schedule Forecast */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <span>7-Day Review Forecast</span>
          </div>

          <div className="space-y-3">
            {forecast.map((day) => {
              const pct = Math.round((day.count / maxForecast) * 100);
              return (
                <div key={day.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{day.label}</span>
                    <span className="font-mono text-slate-500 tabular-nums">{day.count} cards</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                      style={{ width: `${day.count > 0 ? Math.max(8, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 space-y-2">
            <div className="flex items-center gap-2 text-slate-700 font-medium">
              <Clock className="w-3.5 h-3.5 text-sky-600" />
              <span>How SM-2 Scheduling Works</span>
            </div>
            <p className="leading-relaxed">
              Cards rated <span className="font-semibold text-slate-800">Good</span> or{' '}
              <span className="font-semibold text-slate-800">Easy</span> expand exponentially across days and weeks. Cards rated{' '}
              <span className="font-semibold text-slate-800">Again</span> return in 10 minutes so weak concepts stick.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};
