import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Cpu, Eye, FileText, Folder, Languages, Loader2, Lock, Pencil, RefreshCw, ShieldCheck, Sparkles, Tag, UploadCloud, X } from 'lucide-react';
import {
  BANNER_COLOR_KEYS,
  BANNER_COLOR_STYLES,
  BannerColorKey,
  normalizeBannerColor,
  sanitizeBannerText,
  useCornerBannerPresets,
} from '../lib/cornerBanners';
import {
  CHAPTER_GENERATION_MODEL_OPTIONS,
  CHAPTER_LANGUAGE_OPTIONS,
  ChapterLanguage,
  ChapterRegenerateModel,
  ChapterRegenerateProgress,
  ChapterRegenerateSourceMode,
  ChapterRegenerateThinkingLevel,
  ChapterTranslateProgress,
  formatThinkingLevelLabel,
  formatTranslatorModelName,
  isThinkingChapterModel,
  TRANSLATOR_PRIMARY_MODEL,
} from '../lib/chapterLanguage';
import { formatUserError } from '../lib/errorMessages';
import {
  getFolderRoleMeta,
  normalizeFolderRole,
  STUDY_FOLDER_ROLES,
} from '../lib/folderRoles';
import { AdminCourseGenerationMeta, DifficultyLevel, StudyCourse, StudyFolderRole } from '../types/study';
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
  generationMeta?: AdminCourseGenerationMeta | null;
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
  onRegenerate?: (
    course: StudyCourse,
    options: {
      model: ChapterRegenerateModel;
      thinkingLevel: ChapterRegenerateThinkingLevel;
      language: ChapterLanguage;
      sourceMode: ChapterRegenerateSourceMode;
      pdfFile?: File | null;
      textContent?: string;
    },
    onProgress?: (progress: ChapterRegenerateProgress) => void
  ) => Promise<{ course: StudyCourse; modelUsed: string; fallbackActive?: boolean; fallbackFrom?: string }>;
  onSaveGenerationMeta?: (
    course: StudyCourse,
    meta: {
      generatedByModel: string;
      generatedThinkingLevel?: string;
    }
  ) => Promise<void>;
}

const REGENERATE_MODEL_OPTIONS: ReadonlyArray<{
  id: ChapterRegenerateModel;
  label: string;
}> = [
  { id: 'gemini-helium', label: 'Gemini Helium (Fast & Smart · Falls back to Hydrogen)' },
  { id: 'gemini-4-hydrogen', label: 'Gemini Hydrogen (Deep Reasoning · No further fallback)' },
];

const REGENERATE_THINKING_HELIUM: ReadonlyArray<{
  id: ChapterRegenerateThinkingLevel;
  label: string;
}> = [
  { id: 'minimal', label: 'Minimal · Ultra-Fast' },
  { id: 'low', label: 'Low · Fast' },
  { id: 'medium', label: 'Medium · Balanced (Recommended)' },
  { id: 'high', label: 'High · Deep' },
  { id: 'xhigh', label: 'X-High · Maximum' },
];

const REGENERATE_THINKING_HYDROGEN: ReadonlyArray<{
  id: ChapterRegenerateThinkingLevel;
  label: string;
}> = [
  { id: 'low', label: 'Low · Fastest' },
  { id: 'medium', label: 'Medium · Balanced (Recommended)' },
  { id: 'high', label: 'High · Deep' },
  { id: 'xhigh', label: 'X-High · Maximum' },
];

export const EditCourseModal: React.FC<EditCourseModalProps> = ({
  course,
  generationMeta,
  availableFolders,
  onClose,
  onSave,
  onTranslate,
  onRegenerate,
  onSaveGenerationMeta,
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

  // Regenerate chapter state (Gemini Helium -> Gemini Hydrogen only)
  const regenPdfInputRef = useRef<HTMLInputElement>(null);
  const [regenModel, setRegenModel] = useState<ChapterRegenerateModel>('gemini-helium');
  const [regenThinking, setRegenThinking] = useState<ChapterRegenerateThinkingLevel>('medium');
  const [regenLanguage, setRegenLanguage] = useState<ChapterLanguage>('English');
  const [regenSourceMode, setRegenSourceMode] = useState<ChapterRegenerateSourceMode>('existing');
  const [regenPdfFile, setRegenPdfFile] = useState<File | null>(null);
  const [regenText, setRegenText] = useState('');
  const [regenerating, setRegenerating] = useState(false);
  const [regenPercent, setRegenPercent] = useState(0);
  const [regenStage, setRegenStage] = useState('');
  const [regenActiveModel, setRegenActiveModel] = useState<string>('gemini-helium');
  const [regenFallbackFrom, setRegenFallbackFrom] = useState<string | null>(null);
  const [regenSuccess, setRegenSuccess] = useState<string | null>(null);

  // Manual AI model assignment state (admin only, for unrecorded chapters)
  const [editingMetaModel, setEditingMetaModel] = useState(false);
  const [manualModelChoice, setManualModelChoice] = useState<string>('gemini-3-flash-preview');
  const [manualThinkingChoice, setManualThinkingChoice] = useState<string>('medium');
  const [savingMetaModel, setSavingMetaModel] = useState(false);
  const [metaModelSuccess, setMetaModelSuccess] = useState<string | null>(null);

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

      setRegenModel('gemini-helium');
      setRegenThinking('medium');
      setRegenLanguage('English');
      setRegenSourceMode('existing');
      setRegenPdfFile(null);
      setRegenText('');
      setRegenerating(false);
      setRegenPercent(0);
      setRegenStage('');
      setRegenActiveModel('gemini-helium');
      setRegenFallbackFrom(null);
      setRegenSuccess(null);

      setEditingMetaModel(false);
      setManualModelChoice(generationMeta?.generatedByModel || 'gemini-3-flash-preview');
      setManualThinkingChoice(generationMeta?.generatedThinkingLevel || 'medium');
      setSavingMetaModel(false);
      setMetaModelSuccess(null);
    }
  }, [course, generationMeta]);

  if (!course) return null;

  const isBusy = saving || translating || regenerating || savingMetaModel;

  async function handleSaveManualModel() {
    if (!course || !onSaveGenerationMeta || !manualModelChoice) return;
    setError(null);
    setMetaModelSuccess(null);
    setSavingMetaModel(true);
    try {
      await onSaveGenerationMeta(course, {
        generatedByModel: manualModelChoice,
        generatedThinkingLevel: isThinkingChapterModel(manualModelChoice)
          ? manualThinkingChoice
          : undefined,
      });
      setEditingMetaModel(false);
      setMetaModelSuccess(
        `Saved ${formatTranslatorModelName(manualModelChoice)} as the generation model.`
      );
    } catch (err: any) {
      setError(formatUserError(err, 'Could not save AI model selection.'));
    } finally {
      setSavingMetaModel(false);
    }
  }

  function handleRegenPdfPick(file: File | undefined) {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a valid PDF (.pdf) document.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('PDF exceeds the 20 MB limit. Please upload a smaller PDF.');
      return;
    }
    setError(null);
    setRegenPdfFile(file);
  }

  async function handleRegenerate() {
    if (!course || !onRegenerate || isBusy) return;
    setError(null);
    setRegenSuccess(null);

    if (regenSourceMode === 'pdf' && !regenPdfFile) {
      setError('Please choose a PDF file or switch source to Existing Chapter.');
      return;
    }
    if (regenSourceMode === 'text' && regenText.trim().length < 80) {
      setError('Please paste at least 80 characters of source text to regenerate.');
      return;
    }

    setRegenerating(true);
    setRegenPercent(6);
    setRegenActiveModel(regenModel);
    setRegenFallbackFrom(null);
    setRegenStage(
      `Preparing regeneration with ${formatTranslatorModelName(regenModel)} (${regenLanguage})...`
    );

    try {
      const result = await onRegenerate(
        course,
        {
          model: regenModel,
          thinkingLevel: regenThinking,
          language: regenLanguage,
          sourceMode: regenSourceMode,
          pdfFile: regenSourceMode === 'pdf' ? regenPdfFile : null,
          textContent: regenSourceMode === 'text' ? regenText.trim() : undefined,
        },
        (progress) => {
          setRegenPercent(progress.percent);
          if (progress.stage) setRegenStage(progress.stage);
          if (progress.model) setRegenActiveModel(progress.model);
          setRegenFallbackFrom(progress.fallbackFrom || null);
        }
      );

      setRegenActiveModel(result.modelUsed);
      setRegenFallbackFrom(null);
      setRegenPercent(100);
      setRegenStage(`Regenerated in ${regenLanguage} & saved to Firebase for all users`);
      setRegenSuccess(
        `Chapter regenerated with ${formatTranslatorModelName(result.modelUsed)}${
          result.fallbackActive ? ' (fallback from Gemini Helium)' : ''
        } in ${regenLanguage} and saved to Firebase.`
      );
      if (result.course.title) setTitle(result.course.title);
      if (result.course.difficulty) setDifficulty(result.course.difficulty);
      if (result.course.estimatedMinutes) setEstimatedMinutes(String(result.course.estimatedMinutes));
      if (result.course.sourceFileName) setSourceFileName(result.course.sourceFileName);
      if (result.course.summary?.overview) setOverview(result.course.summary.overview);
    } catch (err: any) {
      setRegenStage('');
      setError(
        err?.message || 'Please try again later, no models are currently available.'
      );
    } finally {
      setRegenerating(false);
    }
  }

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

          <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-950">
                <Cpu className="w-3.5 h-3.5 text-indigo-600" />
                <span>AI Model History</span>
              </span>
              <div className="flex items-center gap-1.5">
                {onSaveGenerationMeta &&
                  (generationMeta?.generatedByModel || generationMeta?.lastRegeneratedByModel) &&
                  !editingMetaModel && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setManualModelChoice(
                          generationMeta?.generatedByModel || 'gemini-3-flash-preview'
                        );
                        setManualThinkingChoice(generationMeta?.generatedThinkingLevel || 'medium');
                        setMetaModelSuccess(null);
                        setEditingMetaModel(true);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100/70 cursor-pointer disabled:opacity-50"
                    >
                      <Pencil className="w-2.5 h-2.5" />
                      <span>{generationMeta?.generatedByModel ? 'Edit' : 'Set Generated'}</span>
                    </button>
                  )}
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 border border-indigo-200 text-[10px] font-semibold text-indigo-800">
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span>Admin Only</span>
                </span>
              </div>
            </div>

            {generationMeta?.generatedByModel || generationMeta?.lastRegeneratedByModel ? (
              <div className="space-y-1.5 text-[11px] text-slate-700">
                {generationMeta.generatedByModel && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white/80 border border-indigo-100 rounded-lg px-2.5 py-1.5">
                    <span className="font-semibold text-slate-600">Generated by</span>
                    <span className="font-mono font-semibold text-indigo-900 text-right">
                      {formatTranslatorModelName(generationMeta.generatedByModel)}
                      {generationMeta.generatedThinkingLevel
                        ? ` · ${formatThinkingLevelLabel(generationMeta.generatedThinkingLevel)}`
                        : ''}
                      {generationMeta.generatedAtMs
                        ? ` · ${new Date(generationMeta.generatedAtMs).toLocaleDateString()}`
                        : ''}
                    </span>
                  </div>
                )}
                {generationMeta.lastRegeneratedByModel && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white/80 border border-indigo-100 rounded-lg px-2.5 py-1.5">
                    <span className="font-semibold text-slate-600">Last regenerated by</span>
                    <span className="font-mono font-semibold text-emerald-800 text-right">
                      {formatTranslatorModelName(generationMeta.lastRegeneratedByModel)}
                      {generationMeta.lastRegeneratedThinkingLevel
                        ? ` · ${formatThinkingLevelLabel(generationMeta.lastRegeneratedThinkingLevel)}`
                        : ''}
                      {generationMeta.lastRegeneratedLanguage
                        ? ` · ${generationMeta.lastRegeneratedLanguage}`
                        : ''}
                      {generationMeta.lastRegeneratedFallbackFrom
                        ? ` (fallback from ${formatTranslatorModelName(generationMeta.lastRegeneratedFallbackFrom)})`
                        : ''}
                      {generationMeta.lastRegeneratedAtMs
                        ? ` · ${new Date(generationMeta.lastRegeneratedAtMs).toLocaleDateString()}`
                        : ''}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-slate-600">
                Not recorded yet. Select the AI model that generated this chapter below to save it.
              </p>
            )}

            {onSaveGenerationMeta &&
              (editingMetaModel ||
                (!generationMeta?.generatedByModel && !generationMeta?.lastRegeneratedByModel)) && (
                <div className="rounded-lg bg-white border border-indigo-100 p-2.5 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                        Generated With Model
                      </label>
                      <select
                        disabled={isBusy}
                        value={manualModelChoice}
                        onChange={(e) => {
                          const next = e.target.value;
                          setManualModelChoice(next);
                          if (next === 'gemini-4-hydrogen' && manualThinkingChoice === 'minimal') {
                            setManualThinkingChoice('medium');
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                      >
                        {CHAPTER_GENERATION_MODEL_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {isThinkingChapterModel(manualModelChoice) && (
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          Thinking Depth (Optional)
                        </label>
                        <select
                          disabled={isBusy}
                          value={manualThinkingChoice}
                          onChange={(e) => setManualThinkingChoice(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                        >
                          <option value="">Not specified</option>
                          {manualModelChoice === 'gemini-helium' && (
                            <option value="minimal">Minimal</option>
                          )}
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="xhigh">X-High</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    {editingMetaModel && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setEditingMetaModel(false)}
                        className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSaveManualModel()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {savingMetaModel ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <span>Save Model</span>
                      )}
                    </button>
                  </div>
                </div>
              )}

            {metaModelSuccess && (
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{metaModelSuccess}</span>
              </div>
            )}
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

          {onRegenerate && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-indigo-200/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Regenerate Chapter with Better AI</span>
                </label>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-[10px] font-semibold text-indigo-800">
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span>Helium / Hydrogen Only</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Rebuild this chapter&apos;s notes, key concepts, study guide, quizzes, flashcards, and mastery climb in higher quality. Gemini Helium falls back only to Gemini Hydrogen—no other fallback models are used.
              </p>

              {/* Source Mode Selector: Existing Chapter / Optional PDF / Paste Text */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setRegenSourceMode('existing')}
                  className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                    regenSourceMode === 'existing'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <RefreshCw className="w-3 h-3 shrink-0" />
                  <span>Current</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setRegenSourceMode('pdf')}
                  className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                    regenSourceMode === 'pdf'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <UploadCloud className="w-3 h-3 shrink-0" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setRegenSourceMode('text')}
                  className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                    regenSourceMode === 'text'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <FileText className="w-3 h-3 shrink-0" />
                  <span>Text</span>
                </button>
              </div>

              {regenSourceMode === 'existing' && (
                <p className="text-[11px] text-slate-500 bg-white border border-slate-200 rounded-lg px-3 py-2">
                  Uses the chapter&apos;s current notes, concepts, and questions as the reference—no re-upload needed.
                </p>
              )}

              {regenSourceMode === 'pdf' && (
                <div className="bg-white border border-dashed border-indigo-300 rounded-lg p-3 space-y-2">
                  <input
                    ref={regenPdfInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={isBusy}
                    onChange={(e) => handleRegenPdfPick(e.target.files?.[0])}
                    className="hidden"
                  />
                  {regenPdfFile ? (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-slate-800">
                        {regenPdfFile.name}{' '}
                        <span className="font-normal text-slate-500">
                          ({(regenPdfFile.size / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRegenPdfFile(null);
                          if (regenPdfInputRef.current) regenPdfInputRef.current.value = '';
                        }}
                        className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => regenPdfInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-2 py-2 text-xs font-semibold text-indigo-700 hover:text-indigo-800 cursor-pointer disabled:opacity-50"
                    >
                      <UploadCloud className="w-4 h-4 shrink-0" />
                      <span>Choose PDF File (optional, max 20 MB)</span>
                    </button>
                  )}
                </div>
              )}

              {regenSourceMode === 'text' && (
                <textarea
                  rows={4}
                  disabled={isBusy}
                  value={regenText}
                  onChange={(e) => setRegenText(e.target.value)}
                  placeholder="Paste textbook text, lecture notes, or chapter excerpt (at least 80 characters)..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              )}

              {/* Model Selection (ONLY Gemini Helium & Gemini Hydrogen) */}
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    AI Model
                  </label>
                  <select
                    disabled={isBusy}
                    value={regenModel}
                    onChange={(e) => {
                      const nextModel = e.target.value as ChapterRegenerateModel;
                      setRegenModel(nextModel);
                      setRegenActiveModel(nextModel);
                      if (nextModel === 'gemini-4-hydrogen' && regenThinking === 'minimal') {
                        setRegenThinking('low');
                      }
                    }}
                    aria-label="Regenerate AI model"
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-800"
                  >
                    {REGENERATE_MODEL_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Thinking Level
                    </label>
                    <select
                      disabled={isBusy}
                      value={regenThinking}
                      onChange={(e) =>
                        setRegenThinking(e.target.value as ChapterRegenerateThinkingLevel)
                      }
                      aria-label="Regenerate thinking level"
                      className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-800"
                    >
                      {(regenModel === 'gemini-helium'
                        ? REGENERATE_THINKING_HELIUM
                        : REGENERATE_THINKING_HYDROGEN
                      ).map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Output Language
                    </label>
                    <select
                      disabled={isBusy}
                      value={regenLanguage}
                      onChange={(e) => setRegenLanguage(e.target.value as ChapterLanguage)}
                      aria-label="Regenerate chapter language"
                      className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-800"
                    >
                      {CHAPTER_LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.selectLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {(regenerating || regenSuccess) && (
                <div className="rounded-lg bg-white border border-slate-200 px-3 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 min-w-0">
                      <Cpu
                        className={`w-3.5 h-3.5 shrink-0 ${
                          regenerating ? 'text-indigo-600 animate-pulse' : 'text-emerald-600'
                        }`}
                      />
                      <span className="truncate">
                        {regenerating
                          ? `Current AI: ${formatTranslatorModelName(regenActiveModel)}`
                          : `Used: ${formatTranslatorModelName(regenActiveModel)}`}
                      </span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 shrink-0">
                      {regenerating ? `${regenPercent}%` : '100%'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 truncate">
                    {regenStage || `Regenerating in ${regenLanguage}...`}
                  </p>
                  {regenerating && (
                    <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 transition-all duration-300"
                        style={{ width: `${Math.max(4, regenPercent)}%` }}
                      />
                    </div>
                  )}
                  {regenerating && regenFallbackFrom && (
                    <p className="text-[10px] text-amber-700">
                      Switched from {formatTranslatorModelName(regenFallbackFrom)} to{' '}
                      {formatTranslatorModelName(regenActiveModel)}
                    </p>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={isBusy}
                onClick={handleRegenerate}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                {regenerating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {regenerating
                    ? 'Regenerating Chapter...'
                    : `Regenerate Chapter with ${formatTranslatorModelName(regenModel)}`}
                </span>
              </button>

              {regenSuccess && (
                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
                  <span>{regenSuccess}</span>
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
  initialFolderRole?: StudyFolderRole;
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
    isReleased?: boolean,
    folderRole?: StudyFolderRole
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
  const [folderRole, setFolderRole] = useState<StudyFolderRole>('general');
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
    setFolderRole(normalizeFolderRole(modalState.initialFolderRole));
    setSelectedParentId(modalState.parentId || '');
    setBannerText(modalState.initialBannerText || '');
    setBannerColor(normalizeBannerColor(modalState.initialBannerColor));
    setIsReleased(modalState.initialIsReleased !== false);
    setError(null);
  }, [modalState]);

  if (!modalState) return null;

  const selectedRoleMeta = getFolderRoleMeta(folderRole);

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
        isReleased,
        folderRole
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
              placeholder={selectedRoleMeta.placeholder}
            />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              Folder Represents
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {STUDY_FOLDER_ROLES.map((opt) => {
                const selected = folderRole === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={saving}
                    onClick={() => setFolderRole(opt.id)}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer text-left ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500/20'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">
              {selectedRoleMeta.description} — helps Alpinova detect the grade, subject, academic year, and exam board automatically.
            </p>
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
