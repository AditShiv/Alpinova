import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Cpu, Eye, Folder, Languages, Loader2, Lock, Pencil, ShieldCheck, Tag, X } from 'lucide-react';
import {
  BANNER_COLOR_KEYS,
  BANNER_COLOR_STYLES,
  BannerColorKey,
  normalizeBannerColor,
  sanitizeBannerText,
  useCornerBannerPresets,
} from '../lib/cornerBanners';
import {
  CHAPTER_LANGUAGE_OPTIONS,
  ChapterLanguage,
  ChapterTranslateProgress,
  formatTranslatorModelName,
  TRANSLATOR_PRIMARY_MODEL,
} from '../lib/chapterLanguage';
import { formatUserError } from '../lib/errorMessages';
import { DifficultyLevel, StudyCourse } from '../types/study';
import { DiagonalCornerBanner } from './DiagonalCornerBanner';

interface CornerBannerPickerProps {
  bannerText: string;
  bannerColor: BannerColorKey;
  disabled?: boolean;
  previewTitle: string;
  onChangeText: (text: string) => void;
  onChangeColor: (color: BannerColorKey) => void;
}

const CornerBannerPicker: React.FC<CornerBannerPickerProps> = ({
  bannerText,
  bannerColor,
  disabled,
  previewTitle,
  onChangeText,
  onChangeColor,
}) => {
  const presets = useCornerBannerPresets();
  const cleanedText = sanitizeBannerText(bannerText);

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
          <Tag className="w-3.5 h-3.5 text-emerald-600" />
          <span>Top-Left Corner Banner</span>
          <span className="font-normal text-slate-400">(optional)</span>
        </label>
        {cleanedText && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChangeText('')}
            className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 cursor-pointer disabled:opacity-50"
          >
            Clear Banner
          </button>
        )}
      </div>

      {/* Quick Presets from Settings */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChangeText('')}
          title="Automatically show NEW for 72 hours or UPDATED for 7 days"
          className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer ${
            !cleanedText
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          Auto (NEW / UPDATED)
        </button>
        {presets.map((preset) => {
          const isSelected =
            cleanedText.toUpperCase() === preset.text.toUpperCase() &&
            bannerColor === preset.color;
          const style = BANNER_COLOR_STYLES[preset.color];
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              onClick={() => {
                onChangeText(preset.text);
                onChangeColor(preset.color);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${
                isSelected
                  ? 'border-emerald-600 ring-2 ring-emerald-500/25 bg-white text-slate-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${style.swatch}`} />
              <span>{preset.text}</span>
            </button>
          );
        })}
      </div>

      {/* Custom Text & Color Swatches + Mini Preview */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <div className="sm:col-span-7 space-y-2">
          <input
            type="text"
            maxLength={24}
            disabled={disabled}
            value={bannerText}
            onChange={(e) => onChangeText(e.target.value)}
            placeholder="Custom label (e.g. SALE, NEW, HIGH YIELD)"
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {BANNER_COLOR_KEYS.map((colorKey) => {
              const style = BANNER_COLOR_STYLES[colorKey];
              const active = bannerColor === colorKey;
              return (
                <button
                  key={colorKey}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChangeColor(colorKey)}
                  title={style.label}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-semibold cursor-pointer transition-all ${
                    active
                      ? 'border-slate-900 bg-white text-slate-900 ring-1 ring-slate-900/20'
                      : 'border-slate-200 bg-white text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${style.swatch}`} />
                  <span>{style.label.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mini Live Card Preview */}
        <div className="sm:col-span-5">
          <div
            className={`relative overflow-hidden bg-white border border-slate-200 rounded-xl p-3 shadow-2xs min-h-[68px] flex flex-col justify-center ${
              cleanedText ? 'pt-7' : ''
            }`}
          >
            <DiagonalCornerBanner text={cleanedText} color={bannerColor} />
            <p className="text-[11px] font-bold text-slate-800 truncate">{previewTitle || 'Preview Title'}</p>
            <p className="text-[10px] text-slate-400">
              {cleanedText ? 'Custom corner ribbon active' : 'Auto NEW (72h) / UPDATED (7d)'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

interface EditCourseModalProps {
  course: StudyCourse | null;
  availableFolders: string[];
  onClose: () => void;
  onSave: (
    course: StudyCourse,
    updates: {
      title: string;
      subject: string;
      difficulty: DifficultyLevel;
      estimatedMinutes: number;
      sourceFileName: string;
      overview: string;
      bannerText?: string;
      bannerColor?: BannerColorKey;
      isReleased: boolean;
    }
  ) => Promise<void>;
  onTranslate?: (
    course: StudyCourse,
    targetLanguage: ChapterLanguage,
    onProgress?: (progress: ChapterTranslateProgress) => void
  ) => Promise<{ course: StudyCourse; modelUsed?: string; modelsUsed?: string[] }>;
}

export const EditCourseModal: React.FC<EditCourseModalProps> = ({
  course,
  availableFolders,
  onClose,
  onSave,
  onTranslate,
}) => {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Intermediate');
  const [estimatedMinutes, setEstimatedMinutes] = useState('20');
  const [sourceFileName, setSourceFileName] = useState('');
  const [overview, setOverview] = useState('');
  const [bannerText, setBannerText] = useState('');
  const [bannerColor, setBannerColor] = useState<BannerColorKey>('rose');
  const [isReleased, setIsReleased] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [translateLang, setTranslateLang] = useState<ChapterLanguage>('English');
  const [translating, setTranslating] = useState(false);
  const [translatePercent, setTranslatePercent] = useState(0);
  const [translateStage, setTranslateStage] = useState('');
  const [translateModel, setTranslateModel] = useState<string>(TRANSLATOR_PRIMARY_MODEL);
  const [translateModelsUsed, setTranslateModelsUsed] = useState<string[]>([]);
  const [translateChunkLabel, setTranslateChunkLabel] = useState('');
  const [translateFallbackFrom, setTranslateFallbackFrom] = useState<string | null>(null);
  const [translateSuccess, setTranslateSuccess] = useState<string | null>(null);
  const lastCourseIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!course) {
      lastCourseIdRef.current = null;
      return;
    }
    const isDifferentCourse = lastCourseIdRef.current !== course.id;
    lastCourseIdRef.current = course.id;
    setTitle(course.title || '');
    setSubject(course.subject || 'General Studies');
    setDifficulty(course.difficulty || 'Intermediate');
    setEstimatedMinutes(String(course.estimatedMinutes || 20));
    setSourceFileName(course.sourceFileName || '');
    setOverview(course.summary?.overview || '');
    setBannerText(course.bannerText || '');
    setBannerColor(normalizeBannerColor(course.bannerColor));
    setIsReleased(course.isReleased !== false);
    setError(null);
    if (isDifferentCourse) {
      setTranslateLang('English');
      setTranslating(false);
      setTranslatePercent(0);
      setTranslateStage('');
      setTranslateModel(TRANSLATOR_PRIMARY_MODEL);
      setTranslateModelsUsed([]);
      setTranslateChunkLabel('');
      setTranslateFallbackFrom(null);
      setTranslateSuccess(null);
    }
  }, [course]);

  if (!course) return null;

  const isBusy = saving || translating;

  async function handleTranslate() {
    if (!course || !onTranslate || isBusy) return;
    setError(null);
    setTranslateSuccess(null);
    setTranslating(true);
    setTranslatePercent(5);
    setTranslateModel(TRANSLATOR_PRIMARY_MODEL);
    setTranslateModelsUsed([]);
    setTranslateChunkLabel('');
    setTranslateFallbackFrom(null);
    setTranslateStage(`Preparing translation to ${translateLang}...`);
    try {
      const result = await onTranslate(course, translateLang, (progress) => {
        setTranslatePercent(progress.percent);
        if (progress.stage) setTranslateStage(progress.stage);
        if (progress.model) setTranslateModel(progress.model);
        if (Array.isArray(progress.modelsUsed) && progress.modelsUsed.length > 0) {
          setTranslateModelsUsed(progress.modelsUsed);
        }
        if (progress.chunkIndex && progress.totalChunks) {
          setTranslateChunkLabel(`Chunk ${progress.chunkIndex}/${progress.totalChunks}`);
        }
        setTranslateFallbackFrom(progress.fallbackFrom || null);
      });
      const finalModels =
        result.modelsUsed && result.modelsUsed.length > 0
          ? result.modelsUsed
          : result.modelUsed
          ? [result.modelUsed]
          : translateModelsUsed.length > 0
          ? translateModelsUsed
          : [translateModel];
      setTranslateModelsUsed(finalModels);
      setTranslateModel(result.modelUsed || finalModels[finalModels.length - 1] || translateModel);
      setTranslateFallbackFrom(null);
      setTranslatePercent(100);
      setTranslateStage(`Translated to ${translateLang} & updated in Firebase for all users`);
      setTranslateSuccess(
        `All notes, key concepts, study guide, quizzes, flashcards, and climb lessons were accurately translated to ${translateLang} and saved in Firebase for everyone.`
      );
    } catch (err: any) {
      setTranslateStage('');
      setError(formatUserError(err, `Failed to translate chapter to ${translateLang}.`));
    } finally {
      setTranslating(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!course) return;
    if (!title.trim()) {
      setError('Chapter title is required.');
      return;
    }
    if (!subject.trim()) {
      setError('Subject folder is required.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(course, {
        title: title.trim(),
        subject: subject.trim(),
        difficulty,
        estimatedMinutes: Math.max(1, Math.min(2000, Number(estimatedMinutes) || 15)),
        sourceFileName: sourceFileName.trim() || course.sourceFileName,
        overview: overview.trim(),
        bannerText: sanitizeBannerText(bannerText),
        bannerColor,
        isReleased,
      });
      onClose();
    } catch (err: any) {
      setError(formatUserError(err, 'Failed to update chapter details.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      onClick={() => {
        if (!isBusy) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Pencil className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">Edit Chapter File</h2>
              <p className="text-xs text-slate-500">Update metadata, translate content, corner banner, or refine overview</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Chapter Title</label>
            <input
              type="text"
              maxLength={160}
              disabled={isBusy}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              placeholder="Chapter title"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Subject Folder</label>
              <input
                type="text"
                list="edit-course-folders-list"
                maxLength={80}
                disabled={isBusy}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                placeholder="e.g. Biology"
              />
              <datalist id="edit-course-folders-list">
                {availableFolders.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Difficulty</label>
              <select
                disabled={isBusy}
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              >
                <option value="Introductory">Introductory</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              Visibility (Admin Control)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setIsReleased(true)}
                className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  isReleased
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-500/20'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Released (Public)</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setIsReleased(false)}
                className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  !isReleased
                    ? 'border-amber-600 bg-amber-50 text-amber-900 ring-1 ring-amber-500/20'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Secret (Admin Only)</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              {isReleased
                ? 'Visible to all users in the library.'
                : 'Hidden from all users. Only you can view and access this chapter.'}
            </p>
          </div>

          <CornerBannerPicker
            bannerText={bannerText}
            bannerColor={bannerColor}
            disabled={isBusy}
            previewTitle={title || course.title}
            onChangeText={setBannerText}
            onChangeColor={setBannerColor}
          />

          {onTranslate && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Languages className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Translate Chapter Content (For All Users)</span>
                </label>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-800">
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span>Admin Only</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Accurately translates the chapter title, notes, key concepts, study guide, quizzes, flashcards, and climb lessons without changing facts, options, or answers. Saves directly to Firebase for everyone.
              </p>

              {/* Current AI Model & Live Process Status (Directly Above Translate Button) */}
              <div className="rounded-lg bg-white border border-slate-200 px-3 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 min-w-0">
                    <Cpu className={`w-3.5 h-3.5 shrink-0 ${translating ? 'text-emerald-600 animate-pulse' : 'text-slate-500'}`} />
                    <span className="truncate">
                      {translating
                        ? `Current AI: ${formatTranslatorModelName(translateModel)}`
                        : translateSuccess
                        ? `AI Used: ${
                            translateModelsUsed.length > 0
                              ? translateModelsUsed.map(formatTranslatorModelName).join(' → ')
                              : formatTranslatorModelName(translateModel)
                          }`
                        : `Selected AI: ${formatTranslatorModelName(translateModel)}`}
                    </span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 shrink-0">
                    {translating
                      ? `${translatePercent}%`
                      : translateSuccess
                      ? '100%'
                      : 'Auto-fallback'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span className="truncate">
                    {translating
                      ? translateStage || `Translating to ${translateLang}...`
                      : translateSuccess
                      ? translateStage || `Updated in Firebase for all users`
                      : 'Process: Notes & Guide → Quiz & Flashcards → Climb Lessons → Firebase Sync'}
                  </span>
                  {translating && translateChunkLabel && (
                    <span className="font-mono text-[10px] text-slate-500 shrink-0">
                      {translateChunkLabel}
                    </span>
                  )}
                </div>

                {translating && (
                  <>
                    <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 transition-all duration-300"
                        style={{ width: `${Math.max(4, translatePercent)}%` }}
                      />
                    </div>
                    {translateFallbackFrom && (
                      <p className="text-[10px] text-amber-700">
                        Switched from <span className="font-mono">{translateFallbackFrom}</span> to{' '}
                        <span className="font-mono">{translateModel}</span>
                      </p>
                    )}
                  </>
                )}

                {!translating && (
                  <p className="text-[10px] text-slate-400 font-mono truncate">
                    Model ID: {translateModel}
                    {!translateSuccess && ' · Falls back across Gemini Flash & Lite models if busy'}
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <select
                  disabled={isBusy}
                  value={translateLang}
                  onChange={(e) => setTranslateLang(e.target.value as ChapterLanguage)}
                  aria-label="Target chapter language"
                  className="flex-1 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 text-slate-800"
                >
                  {CHAPTER_LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.selectLabel}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleTranslate}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {translating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Languages className="w-3.5 h-3.5" />
                  )}
                  <span>{translating ? 'Translating...' : 'Translate Chapter'}</span>
                </button>
              </div>

              {translateSuccess && (
                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
                  <span>{translateSuccess}</span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Source File Label</label>
              <input
                type="text"
                maxLength={200}
                disabled={isBusy}
                value={sourceFileName}
                onChange={(e) => setSourceFileName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                placeholder="chapter.pdf"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Estimated Study Minutes</label>
              <input
                type="number"
                min={1}
                max={2000}
                disabled={isBusy}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Chapter Overview</label>
            <textarea
              rows={3}
              disabled={isBusy}
              value={overview}
              onChange={(e) => setOverview(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              placeholder="Summary overview shown in Notes..."
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export interface FolderModalState {
  mode: 'create' | 'edit';
  folderId?: string;
  initialName: string;
  initialDescription: string;
  initialBannerText?: string;
  initialBannerColor?: BannerColorKey;
  initialIsReleased?: boolean;
  courseCount: number;
  parentId?: string | null;
  parentFolderName?: string;
}

interface FolderEditModalProps {
  modalState: FolderModalState | null;
  allFolders?: { id?: string; name: string; parentId?: string | null }[];
  onClose: () => void;
  onSubmit: (
    state: FolderModalState,
    name: string,
    description: string,
    parentId?: string | null,
    bannerText?: string,
    bannerColor?: BannerColorKey,
    isReleased?: boolean
  ) => Promise<void>;
}

export const FolderEditModal: React.FC<FolderEditModalProps> = ({
  modalState,
  allFolders = [],
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedParentId, setSelectedParentId] = useState<string>('');
  const [bannerText, setBannerText] = useState('');
  const [bannerColor, setBannerColor] = useState<BannerColorKey>('rose');
  const [isReleased, setIsReleased] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!modalState) return;
    setName(modalState.initialName);
    setDescription(modalState.initialDescription);
    setSelectedParentId(modalState.parentId || '');
    setBannerText(modalState.initialBannerText || '');
    setBannerColor(normalizeBannerColor(modalState.initialBannerColor));
    setIsReleased(modalState.initialIsReleased !== false);
    setError(null);
  }, [modalState]);

  if (!modalState) return null;

  // Filter out the folder itself and any descendants if editing to prevent cycles
  const descendantIds = new Set<string>();
  if (modalState.mode === 'edit' && modalState.folderId) {
    descendantIds.add(modalState.folderId);
    let added = true;
    while (added) {
      added = false;
      for (const f of allFolders) {
        if (f.id && f.parentId && descendantIds.has(f.parentId) && !descendantIds.has(f.id)) {
          descendantIds.add(f.id);
          added = true;
        }
      }
    }
  }
  const eligibleParentFolders = allFolders.filter((f) => {
    if (!f.id) return false;
    if (descendantIds.has(f.id)) return false;
    return true;
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!modalState) return;
    if (!name.trim()) {
      setError('Folder name cannot be empty.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const parentIdToSave = selectedParentId ? selectedParentId : null;
      await onSubmit(
        modalState,
        name.trim(),
        description.trim(),
        parentIdToSave,
        sanitizeBannerText(bannerText),
        bannerColor,
        isReleased
      );
      onClose();
    } catch (err: any) {
      setError(formatUserError(err, 'Could not save folder.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      onClick={() => {
        if (!saving) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Folder className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {modalState.mode === 'create'
                  ? modalState.parentFolderName
                    ? `New Subfolder in ${modalState.parentFolderName}`
                    : 'Create Subject Folder'
                  : 'Edit Subject Folder'}
              </h2>
              <p className="text-xs text-slate-500">
                {modalState.mode === 'create'
                  ? 'Organize chapters into dedicated folders and subfolders'
                  : modalState.courseCount > 0
                  ? `Renaming will also update ${modalState.courseCount} chapter(s) inside`
                  : 'Update folder name, corner banner, description, or parent location'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Folder Name</label>
            <input
              type="text"
              maxLength={80}
              disabled={saving}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              placeholder="e.g. Organic Chemistry"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              Folder Visibility (Admin Control)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setIsReleased(true)}
                className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  isReleased
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-500/20'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Released (Public)</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setIsReleased(false)}
                className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  !isReleased
                    ? 'border-amber-600 bg-amber-50 text-amber-900 ring-1 ring-amber-500/20'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Secret (Admin Only)</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              {isReleased
                ? 'Visible to all users in the library.'
                : 'This folder and everything inside it stay hidden from all users.'}
            </p>
          </div>

          <CornerBannerPicker
            bannerText={bannerText}
            bannerColor={bannerColor}
            disabled={saving}
            previewTitle={name || 'Subject Folder'}
            onChangeText={setBannerText}
            onChangeColor={setBannerColor}
          />

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Location / Parent Folder
            </label>
            <select
              disabled={saving}
              value={selectedParentId}
              onChange={(e) => setSelectedParentId(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
            >
              <option value="">📁 Root (Top-level Library)</option>
              {eligibleParentFolders.map((f) => (
                <option key={f.id} value={f.id}>
                  📁 {f.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400 mt-1">
              Folders can also be dragged directly inside or outside like Windows Explorer.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              rows={2}
              maxLength={300}
              disabled={saving}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              placeholder="Short note about chapters in this folder..."
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {saving
                  ? 'Saving...'
                  : modalState.mode === 'create'
                  ? 'Create Folder'
                  : 'Save Folder'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
