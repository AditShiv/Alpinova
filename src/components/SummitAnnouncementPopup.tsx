import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Link2,
  Mountain,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  buildAchievementShareUrl,
  downloadAchievementCardPng,
  formatAchievementDate,
} from '../lib/achievementCardImage';
import { SummitAchievement } from '../types/study';
import { formatTriesLabel } from './ShareAchievementModal';

interface SummitAnnouncementPopupProps {
  achievements: SummitAchievement[];
  currentUid: string;
  isAdmin: boolean;
  onDismiss: (seenIds: string[]) => void;
  onDeleteAchievement?: (achievementId: string) => Promise<void>;
}

function formatRelativeTime(createdAtMs?: number): string {
  if (!createdAtMs) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - createdAtMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(createdAtMs).toLocaleDateString();
}

export const SummitAnnouncementPopup: React.FC<SummitAnnouncementPopupProps> = ({
  achievements,
  currentUid,
  isAdmin,
  onDismiss,
  onDeleteAchievement,
}) => {
  const [index, setIndex] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (index >= achievements.length && achievements.length > 0) {
      setIndex(achievements.length - 1);
    } else if (achievements.length === 0) {
      setIndex(0);
    }
  }, [achievements.length, index]);

  if (achievements.length === 0) return null;

  const current = achievements[Math.min(index, achievements.length - 1)];
  if (!current) return null;

  const canDelete = Boolean(
    onDeleteAchievement && (isAdmin || current.uid === currentUid)
  );
  const triesText = formatTriesLabel(current.tries);
  const autoDateText = formatAchievementDate(current.createdAtMs);
  const cleanSchool = (current.schoolName || '').trim();

  async function handleDeleteCurrent() {
    if (!onDeleteAchievement || !current || deletingId) return;
    setDeletingId(current.id);
    try {
      await onDeleteAchievement(current.id);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCopyLink() {
    if (!current) return;
    const url = buildAchievementShareUrl(current.id);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(current.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === current.id ? null : prev)), 2200);
    } catch {
      // ignore clipboard restrictions
    }
  }

  async function handleSaveImage() {
    if (!current) return;
    await downloadAchievementCardPng({
      personName: current.personName,
      className: current.className,
      schoolName: cleanSchool,
      tries: current.tries,
      topic: current.topic,
      scorePercent: current.scorePercent,
      isPerfect: current.isPerfect,
      dateText: autoDateText,
    });
  }

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Summit Achievement Announcement"
        className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
      >
        <motion.div
          key={current.id}
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="relative max-w-lg w-full bg-white border border-amber-300 rounded-2xl shadow-2xl overflow-hidden text-slate-900"
        >
          {/* Decorative Alpine Accent Strip */}
          <div className="h-2 bg-gradient-to-r from-emerald-500 via-amber-400 to-sky-500" />

          <div className="p-6 sm:p-7 space-y-5">
            {/* Top Bar */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-100 via-emerald-50 to-sky-100 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                  <Trophy className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono font-semibold text-amber-700">
                    <span>SUMMIT CONQUERED</span>
                    {achievements.length > 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {index + 1} of {achievements.length}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Shared Milestone · {autoDateText} · {formatRelativeTime(current.createdAtMs)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {canDelete && (
                  <button
                    type="button"
                    disabled={deletingId === current.id}
                    onClick={handleDeleteCurrent}
                    title="Delete announcement"
                    aria-label="Delete announcement"
                    className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDismiss([current.id])}
                  title="Close popup"
                  aria-label="Close popup"
                  className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Exact Core Announcement Message */}
            <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50/90 via-white to-amber-50/70 border border-emerald-200 space-y-3">
              <p className="font-display text-xl sm:text-2xl font-bold text-slate-900 leading-snug text-balance">
                <span className="text-emerald-700">{current.personName}</span> of{' '}
                <span className="text-slate-950 underline decoration-amber-400 decoration-2 underline-offset-4">
                  {current.className}
                </span>
                {cleanSchool && (
                  <>
                    , <span className="text-emerald-900">{cleanSchool}</span>
                  </>
                )}{' '}
                reached the summit in{' '}
                <span className="font-mono text-amber-700">{triesText}</span> in{' '}
                <span className="text-sky-800">{current.topic}</span>!
              </p>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-medium pt-1">
                <span className="inline-flex items-center gap-1 text-emerald-800">
                  <Mountain className="w-3.5 h-3.5" />
                  Summit Reached
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  {autoDateText}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{current.scorePercent}% Score</span>
                {current.isPerfect && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                      <Sparkles className="w-3.5 h-3.5" />
                      Perfect Run
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Share as Link / Image Row */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                {copiedId === current.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleSaveImage}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save Image</span>
              </button>
            </div>

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
              {achievements.length > 1 ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => setIndex((i) => Math.max(0, i - 1))}
                    aria-label="Previous announcement"
                    className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index >= achievements.length - 1}
                    onClick={() =>
                      setIndex((i) => Math.min(achievements.length - 1, i + 1))
                    }
                    aria-label="Next announcement"
                    className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismiss(achievements.map((a) => a.id))}
                    className="px-3 py-2 min-h-[40px] text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Dismiss All
                  </button>
                </div>
              ) : (
                <div />
              )}

              <button
                type="button"
                onClick={() => {
                  onDismiss([current.id]);
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer ml-auto"
              >
                <span>Celebrate &amp; Continue</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
