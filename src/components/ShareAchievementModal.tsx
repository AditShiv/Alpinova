import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Mountain,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buildAchievementShareUrl,
  copyAchievementCardImage,
  downloadAchievementCardPng,
  formatAchievementDate,
  renderAchievementCardBlob,
  renderAchievementCardDataUrl,
} from '../lib/achievementCardImage';
import { formatUserError } from '../lib/errorMessages';
import { shareSummitAchievement } from '../services/firestoreService';
import { SummitAchievement } from '../types/study';

interface ShareAchievementModalProps {
  isOpen: boolean;
  onClose: () => void;
  uid: string;
  defaultPersonName: string;
  courseId: string;
  defaultTopic: string;
  defaultTries: number;
  scorePercent: number;
  isPerfect: boolean;
  onShared?: (achievement: SummitAchievement) => void;
}

export function formatTriesLabel(tries: number): string {
  const n = Math.max(1, Math.round(tries || 1));
  return `${n} ${n === 1 ? 'try' : 'tries'}`;
}

function getStoredClassName(uid: string): string {
  if (typeof window === 'undefined' || !uid) return '';
  try {
    return window.localStorage.getItem(`summitpath_class_name_${uid}`) || '';
  } catch {
    return '';
  }
}

function saveStoredClassName(uid: string, className: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`summitpath_class_name_${uid}`, className.trim());
  } catch {
    // ignore storage errors
  }
}

function getStoredSchoolName(uid: string): string {
  if (typeof window === 'undefined' || !uid) return '';
  try {
    return window.localStorage.getItem(`summitpath_school_name_${uid}`) || '';
  } catch {
    return '';
  }
}

function saveStoredSchoolName(uid: string, schoolName: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`summitpath_school_name_${uid}`, schoolName.trim());
  } catch {
    // ignore storage errors
  }
}

export const ShareAchievementModal: React.FC<ShareAchievementModalProps> = ({
  isOpen,
  onClose,
  uid,
  defaultPersonName,
  courseId,
  defaultTopic,
  defaultTries,
  scorePercent,
  isPerfect,
  onShared,
}) => {
  // Locked fields — verified from account & climb session (not editable by user)
  const lockedPersonName = (defaultPersonName || 'Climber').trim().slice(0, 60) || 'Climber';
  const lockedTopic = (defaultTopic || 'Chapter Summit').trim().slice(0, 120) || 'Chapter Summit';
  const lockedTries = Math.max(1, Math.min(999, Math.round(defaultTries || 1)));
  const lockedTriesText = formatTriesLabel(lockedTries);

  // Editable profile details for the shared announcement: Class & School
  const [className, setClassName] = useState(() => getStoredClassName(uid));
  const [schoolName, setSchoolName] = useState(() => getStoredSchoolName(uid));
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sharedRecord, setSharedRecord] = useState<SummitAchievement | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [imageCopied, setImageCopied] = useState<'idle' | 'copied' | 'downloaded'>('idle');
  const [downloadingImg, setDownloadingImg] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setClassName((prev) => prev || getStoredClassName(uid));
    setSchoolName((prev) => prev || getStoredSchoolName(uid));
    setErrorMsg(null);
    setSharedRecord(null);
    setLinkCopied(false);
    setImageCopied('idle');
  }, [isOpen, uid]);

  const effectiveClass = sharedRecord?.className || className.trim() || 'Your Class';
  const effectiveSchool = sharedRecord?.schoolName || schoolName.trim() || 'Your School';
  const autoDateText = formatAchievementDate(sharedRecord?.createdAtMs || Date.now());

  const cardParams = useMemo(
    () => ({
      personName: sharedRecord?.personName || lockedPersonName,
      className: effectiveClass,
      schoolName: effectiveSchool,
      tries: sharedRecord?.tries || lockedTries,
      topic: sharedRecord?.topic || lockedTopic,
      scorePercent: sharedRecord?.scorePercent ?? scorePercent,
      isPerfect: sharedRecord?.isPerfect ?? isPerfect,
      dateText: autoDateText,
    }),
    [
      sharedRecord,
      lockedPersonName,
      effectiveClass,
      effectiveSchool,
      lockedTries,
      lockedTopic,
      scorePercent,
      isPerfect,
      autoDateText,
    ]
  );

  const previewCardUrl = useMemo(() => {
    if (!isOpen || typeof document === 'undefined') return '';
    return renderAchievementCardDataUrl(cardParams);
  }, [isOpen, cardParams]);

  if (!isOpen) return null;

  const shareUrl = sharedRecord ? buildAchievementShareUrl(sharedRecord.id) : '';
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  function requireCleanClass(): string | null {
    const cleanClass = (sharedRecord?.className || className).trim().slice(0, 40);
    if (!cleanClass) {
      setErrorMsg('Please enter your class first (for example: Class 10-A).');
      return null;
    }
    return cleanClass;
  }

  function requireCleanSchool(): string | null {
    const cleanSchool = (sharedRecord?.schoolName || schoolName).trim().slice(0, 80);
    if (!cleanSchool) {
      setErrorMsg('Please enter your school name first (for example: Oakridge High School).');
      return null;
    }
    return cleanSchool;
  }

  async function publishAchievement(): Promise<SummitAchievement | null> {
    if (sharedRecord) return sharedRecord;
    const cleanClass = requireCleanClass();
    if (!cleanClass) return null;
    const cleanSchool = requireCleanSchool();
    if (!cleanSchool) return null;

    setErrorMsg(null);
    setSubmitting(true);
    try {
      saveStoredClassName(uid, cleanClass);
      saveStoredSchoolName(uid, cleanSchool);
      const saved = await shareSummitAchievement(uid, {
        personName: lockedPersonName,
        className: cleanClass,
        schoolName: cleanSchool,
        tries: lockedTries,
        topic: lockedTopic,
        courseId,
        scorePercent,
        isPerfect,
      });
      setSharedRecord(saved);
      onShared?.(saved);
      return saved;
    } catch (err) {
      setErrorMsg(
        formatUserError(
          err,
          'Could not share your achievement. Please check your connection and try again.'
        )
      );
      return null;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    await publishAchievement();
  }

  async function handleCopyLink() {
    const record = await publishAchievement();
    if (!record) return;
    const url = buildAchievementShareUrl(record.id);
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2600);
    } catch {
      setErrorMsg('Copy failed—you can copy the link directly from the field above.');
    }
  }

  async function handleDownloadImage() {
    const cleanClass = requireCleanClass();
    if (!cleanClass) return;
    const cleanSchool = requireCleanSchool();
    if (!cleanSchool) return;
    setErrorMsg(null);
    setDownloadingImg(true);
    try {
      saveStoredClassName(uid, cleanClass);
      saveStoredSchoolName(uid, cleanSchool);
      await downloadAchievementCardPng({
        ...cardParams,
        className: cleanClass,
        schoolName: cleanSchool,
      });
    } finally {
      setDownloadingImg(false);
    }
  }

  async function handleCopyImage() {
    const cleanClass = requireCleanClass();
    if (!cleanClass) return;
    const cleanSchool = requireCleanSchool();
    if (!cleanSchool) return;
    setErrorMsg(null);
    saveStoredClassName(uid, cleanClass);
    saveStoredSchoolName(uid, cleanSchool);
    const result = await copyAchievementCardImage({
      ...cardParams,
      className: cleanClass,
      schoolName: cleanSchool,
    });
    if (result === 'copied') {
      setImageCopied('copied');
      window.setTimeout(() => setImageCopied('idle'), 2600);
    } else {
      await downloadAchievementCardPng({
        ...cardParams,
        className: cleanClass,
        schoolName: cleanSchool,
      });
      setImageCopied('downloaded');
      window.setTimeout(() => setImageCopied('idle'), 2600);
    }
  }

  async function handleNativeShare() {
    const record = await publishAchievement();
    if (!record || !canNativeShare) return;
    const url = buildAchievementShareUrl(record.id);
    const recordDate = formatAchievementDate(record.createdAtMs);
    const schoolPart = record.schoolName ? `, ${record.schoolName}` : '';
    const text = `${record.personName} of ${record.className}${schoolPart} reached the summit in ${formatTriesLabel(record.tries)} in ${record.topic} on ${recordDate}!`;
    try {
      const blob = await renderAchievementCardBlob({
        personName: record.personName,
        className: record.className,
        schoolName: record.schoolName || '',
        tries: record.tries,
        topic: record.topic,
        scorePercent: record.scorePercent,
        isPerfect: record.isPerfect,
        dateText: recordDate,
      });
      const file = new File([blob], 'summit-achievement.png', { type: 'image/png' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Alpinova™ Achievement',
          text,
          url,
          files: [file],
        });
        return;
      }
      await navigator.share({
        title: 'Alpinova™ Achievement',
        text,
        url,
      });
    } catch {
      // ignore user-cancelled share sheets
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share Summit Achievement"
      className="fixed inset-0 z-[85] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden text-slate-900 my-auto">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 leading-tight">
                Share Summit Achievement
              </h2>
              <p className="text-xs text-slate-500">
                Broadcast to everyone&apos;s home screen or share as a link or image
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Locked Verified Summary (Non-editable Name, Topic, Tries) */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-emerald-700">
                <Lock className="w-3.5 h-3.5" />
                <span>VERIFIED ACHIEVEMENT DETAILS</span>
              </span>
              {isPerfect && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                  <Sparkles className="w-3.5 h-3.5" />
                  100% Perfect
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="px-3 py-2 rounded-lg bg-white border border-slate-200">
                <p className="text-slate-400 font-mono uppercase text-[10px]">Name</p>
                <p className="font-semibold text-slate-900 truncate" title={lockedPersonName}>
                  {lockedPersonName}
                </p>
              </div>
              <div className="px-3 py-2 rounded-lg bg-white border border-slate-200">
                <p className="text-slate-400 font-mono uppercase text-[10px]">Tries</p>
                <p className="font-mono font-bold text-amber-700 tabular-nums">{lockedTriesText}</p>
              </div>
              <div className="px-3 py-2 rounded-lg bg-white border border-slate-200">
                <p className="text-slate-400 font-mono uppercase text-[10px]">Topic</p>
                <p className="font-semibold text-slate-900 truncate" title={lockedTopic}>
                  {lockedTopic}
                </p>
              </div>
              <div className="px-3 py-2 rounded-lg bg-white border border-slate-200">
                <p className="text-slate-400 font-mono uppercase text-[10px]">Date (Auto)</p>
                <p className="font-semibold text-slate-900 truncate" title={autoDateText}>
                  {autoDateText}
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-700 pt-0.5 leading-relaxed">
              <strong className="text-slate-950">{lockedPersonName}</strong> of{' '}
              <strong className="text-emerald-700">{effectiveClass}</strong>,{' '}
              <strong className="text-slate-900">{effectiveSchool}</strong> reached the summit in{' '}
              <strong className="font-mono text-amber-700">{lockedTriesText}</strong> in{' '}
              <strong className="text-slate-950">{lockedTopic}</strong> ({autoDateText}).
            </p>
          </div>

          {/* Editable details: Class & School */}
          {!sharedRecord ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  Enter Your Class <span className="text-rose-600">*</span>
                </span>
                <input
                  type="text"
                  value={className}
                  maxLength={40}
                  required
                  autoFocus
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="e.g. Class 10-A"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  Enter Your School <span className="text-rose-600">*</span>
                </span>
                <input
                  type="text"
                  value={schoolName}
                  maxLength={80}
                  required
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="e.g. Oakridge High School"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />
              </label>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs sm:text-sm text-emerald-950">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Shared to Everyone&apos;s Home Screen!</p>
                <p className="text-emerald-800 text-xs mt-0.5">
                  Anyone signed into Alpinova™ will see your achievement popup on the Home screen.
                </p>
              </div>
            </div>
          )}

          {/* Shareable Card Image Preview */}
          {previewCardUrl && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <ImageIcon className="w-3.5 h-3.5 text-sky-600" />
                  <span>Achievement Card Image Preview</span>
                </span>
                <span className="font-mono text-[11px]">1200 × 675 PNG</span>
              </div>
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                <img
                  src={previewCardUrl}
                  alt={`${lockedPersonName} of ${effectiveClass}, ${effectiveSchool} summit achievement card`}
                  className="w-full h-auto block"
                />
              </div>
            </div>
          )}

          {/* Shareable Link Box (Shown once published) */}
          {sharedRecord && shareUrl && (
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Link2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Shareable Achievement Link</span>
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer shrink-0"
                >
                  {linkCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </p>
          )}

          {/* Link & Image Export Bar */}
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadImage}
              disabled={downloadingImg}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloadingImg ? 'Saving...' : 'Download Image'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyImage}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              {imageCopied === 'copied' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Image Copied</span>
                </>
              ) : imageCopied === 'downloaded' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Saved PNG</span>
                </>
              ) : (
                <>
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Copy Image</span>
                </>
              )}
            </button>

            {!sharedRecord && (
              <button
                type="button"
                onClick={handleCopyLink}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                {linkCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Link Copied!</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            )}

            {canNativeShare && (
              <button
                type="button"
                onClick={handleNativeShare}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share App...</span>
              </button>
            )}
          </div>

          {/* Primary Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 min-h-[42px] text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              {sharedRecord ? 'Close' : 'Cancel'}
            </button>

            {!sharedRecord ? (
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sharing...</span>
                  </>
                ) : (
                  <>
                    <Mountain className="w-4 h-4" />
                    <span>Share to Home Screen</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Done</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
