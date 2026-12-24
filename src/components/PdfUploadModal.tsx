import React, { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  FileText,
  Maximize2,
  Minimize2,
  Mountain,
  Square,
  UploadCloud,
  X,
  AlertCircle,
  Loader2,
  Clock,
  RefreshCw,
  Eye,
  Lock,
  Languages,
} from 'lucide-react';
import { resolveApiUrl } from '../lib/apiBase';
import { CHAPTER_LANGUAGE_OPTIONS, ChapterLanguage } from '../lib/chapterLanguage';
import { formatUserError } from '../lib/errorMessages';
import { auth } from '../lib/firebase';
import { GeneratedStudyPayload, StudyGoal } from '../types/study';

interface PdfUploadModalProps {
  isOpen: boolean;
  isMinimized: boolean;
  availableFolders?: string[];
  defaultSubject?: string;
  defaultIsReleased?: boolean;
  prefilledFile?: File | null;
  onMinimize: () => void;
  onRestore: () => void;
  onClose: () => void;
  onCourseReady: (
    payload: GeneratedStudyPayload,
    sourceFileName: string,
    preferredSubject?: string,
    isReleased?: boolean,
    generationMeta?: {
      modelUsed?: string;
      thinkingLevel?: string;
    }
  ) => Promise<void>;
}

const STUDY_GOALS: StudyGoal[] = ['Deep Mastery', 'Exam Prep', 'Quick Review'];

type ThinkingLevelOption = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';

const MODEL_OPTIONS = [
  { id: 'auto', label: 'Auto (Best Non-Lite Models First)' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen · Deep Reasoning' },
  { id: 'gemini-helium', label: 'Gemini Helium · Fast & Smart (Gemini 4)' },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview · Primary' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash · Flagship Flash' },
  { id: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash · High Capability' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash · Balanced Flash' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash · Reliable Flash' },
  { id: 'gemini-flash-latest', label: 'Gemini Flash Latest · Non-Lite' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite · Lite Fallback' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite · Lite Fallback' },
] as const;

const HYDROGEN_THINKING_OPTIONS: ReadonlyArray<{
  id: ThinkingLevelOption;
  label: string;
  hint: string;
}> = [
  { id: 'low', label: 'Low · Fastest', hint: 'Quick extraction with light reasoning and lowest token use.' },
  { id: 'medium', label: 'Medium · Balanced (Recommended)', hint: 'Best speed and accuracy balance for notes, quizzes & flashcards.' },
  { id: 'high', label: 'High · Deep (Default)', hint: 'Full standard reasoning depth for dense or technical chapters.' },
  { id: 'xhigh', label: 'X-High · Maximum', hint: 'Deepest multi-step reasoning for complex STEM & textbook proofs (slower).' },
];

const HELIUM_THINKING_OPTIONS: ReadonlyArray<{
  id: ThinkingLevelOption;
  label: string;
  hint: string;
}> = [
  { id: 'minimal', label: 'Minimal · Ultra-Fast', hint: 'Near-off thinking for fastest drafts on clean text chapters.' },
  { id: 'low', label: 'Low · Fast', hint: 'Low latency and token cost while keeping accurate structure.' },
  { id: 'medium', label: 'Medium · Balanced (Recommended)', hint: 'Great speed/quality sweet spot for study guides & climb lessons.' },
  { id: 'high', label: 'High · Deep (Default)', hint: 'Stronger reasoning for harder questions, formulas & rubrics.' },
  { id: 'xhigh', label: 'X-High · Maximum', hint: 'Maximum reasoning depth for multi-concept synthesis (slower).' },
];

function isThinkingModel(modelId: string): boolean {
  return modelId === 'gemini-4-hydrogen' || modelId === 'gemini-helium';
}

function formatEta(seconds: number): string {
  if (seconds <= 1) return 'Almost done...';
  if (seconds < 60) return `~${seconds}s left`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return `~${mins}m ${rem}s left`;
}

export const PdfUploadModal: React.FC<PdfUploadModalProps> = ({
  isOpen,
  isMinimized,
  availableFolders = [],
  defaultSubject = '',
  defaultIsReleased = true,
  prefilledFile = null,
  onMinimize,
  onRestore,
  onClose,
  onCourseReady,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [inputMode, setInputMode] = useState<'pdf' | 'text'>('pdf');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [textTitle, setTextTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [targetFolder, setTargetFolder] = useState(defaultSubject);
  const [studyGoal, setStudyGoal] = useState<StudyGoal>('Deep Mastery');
  const [language, setLanguage] = useState<ChapterLanguage>('English');
  const [preferredModel, setPreferredModel] = useState<string>('auto');
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevelOption>('medium');
  const [generateGamifiedCourse, setGenerateGamifiedCourse] = useState(true);
  const [isReleased, setIsReleased] = useState<boolean>(defaultIsReleased);

  const [submitting, setSubmitting] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [etaSeconds, setEtaSeconds] = useState<number>(20);
  const [stageMessage, setStageMessage] = useState('');
  const [activeModel, setActiveModel] = useState<string>('');
  const [fallbackActive, setFallbackActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Smoothly tick estimated time left down every second while actively generating
  useEffect(() => {
    if (!submitting) return;
    const timer = window.setInterval(() => {
      setEtaSeconds((prev) => (prev > 2 ? prev - 1 : prev));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [submitting]);

  useEffect(() => {
    if (isOpen) {
      setTargetFolder(defaultSubject || '');
      setIsReleased(defaultIsReleased);
      if (prefilledFile) {
        setInputMode('pdf');
        setSelectedFile(prefilledFile);
        setError(null);
      }
    }
  }, [isOpen, defaultSubject, defaultIsReleased, prefilledFile]);

  if (!isOpen) return null;

  function handleFilePick(file: File | undefined) {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a valid PDF (.pdf) document.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('PDF exceeds the 20 MB limit. Please upload a single chapter or compressed PDF.');
      return;
    }
    setError(null);
    setSelectedFile(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (inputMode === 'pdf' && !selectedFile) {
      setError('Please choose a PDF file to analyze.');
      return;
    }
    if (inputMode === 'text' && textContent.trim().length < 80) {
      setError('Please paste at least 80 characters of textbook or lecture material.');
      return;
    }

    setSubmitting(true);
    setProgressPercent(6);
    const usesThinkingModel = isThinkingModel(preferredModel);
    const initialEta = generateGamifiedCourse
      ? usesThinkingModel && thinkingLevel === 'xhigh'
        ? 85
        : usesThinkingModel && thinkingLevel === 'high'
        ? 55
        : usesThinkingModel && (thinkingLevel === 'low' || thinkingLevel === 'minimal')
        ? 24
        : 34
      : usesThinkingModel && thinkingLevel === 'xhigh'
      ? 45
      : usesThinkingModel && thinkingLevel === 'high'
      ? 30
      : 16;
    setEtaSeconds(initialEta);
    setStageMessage('Uploading source document...');
    setActiveModel(preferredModel === 'auto' ? 'gemini-3-flash-preview' : preferredModel);
    setFallbackActive(false);

    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error('Admin sign-in session required to upload files.');
      }

      let res: Response;
      if (inputMode === 'pdf' && selectedFile) {
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('studyGoal', studyGoal);
        formData.append('language', language);
        formData.append('generateGamifiedCourse', String(generateGamifiedCourse));
        if (preferredModel !== 'auto') {
          formData.append('preferredModel', preferredModel);
        }
        if (usesThinkingModel) {
          formData.append('thinkingLevel', thinkingLevel);
        }
        res = await fetch(resolveApiUrl('/api/analyze-pdf?stream=1'), {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
          body: formData,
        });
      } else {
        res = await fetch(resolveApiUrl('/api/analyze-pdf?stream=1'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            textContent: textContent.trim(),
            titleHint: textTitle.trim() || 'Study Excerpt',
            studyGoal,
            language,
            generateGamifiedCourse,
            ...(preferredModel !== 'auto' ? { preferredModel } : {}),
            ...(usesThinkingModel ? { thinkingLevel } : {}),
          }),
        });
      }

      const contentType = res.headers.get('content-type') || '';

      if (!res.ok && !contentType.includes('application/x-ndjson')) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to synthesize study material.');
      }

      let completedData: GeneratedStudyPayload | null = null;
      let completedFileName = selectedFile?.name || textTitle.trim() || 'Study Source';
      let completedModelUsed = preferredModel === 'auto' ? '' : preferredModel;

      if (contentType.includes('application/x-ndjson') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            const event = JSON.parse(trimmed);

            if (event.type === 'progress') {
              if (typeof event.percent === 'number') setProgressPercent(event.percent);
              if (typeof event.stage === 'string') setStageMessage(event.stage);
              if (typeof event.etaSeconds === 'number') setEtaSeconds(event.etaSeconds);
              if (typeof event.model === 'string') {
                setActiveModel(event.model);
                completedModelUsed = event.model;
              }
              if (typeof event.fallbackActive === 'boolean') setFallbackActive(event.fallbackActive);
            } else if (event.type === 'complete') {
              completedData = event.data as GeneratedStudyPayload;
              completedFileName = event.sourceFileName || completedFileName;
              if (typeof event.modelUsed === 'string' && event.modelUsed) {
                completedModelUsed = event.modelUsed;
              }
            } else if (event.type === 'error') {
              throw new Error(event.error || 'Model analysis failed.');
            }
          }
        }

        if (buffer.trim()) {
          const event = JSON.parse(buffer.trim());
          if (event.type === 'complete') {
            completedData = event.data as GeneratedStudyPayload;
            completedFileName = event.sourceFileName || completedFileName;
            if (typeof event.modelUsed === 'string' && event.modelUsed) {
              completedModelUsed = event.modelUsed;
            }
          } else if (event.type === 'error') {
            throw new Error(event.error || 'Model analysis failed.');
          }
        }
      } else {
        const json = await res.json();
        completedData = json.data as GeneratedStudyPayload;
        completedFileName = json.sourceFileName || completedFileName;
        if (typeof json.modelUsed === 'string' && json.modelUsed) {
          completedModelUsed = json.modelUsed;
        }
      }

      if (!completedData) {
        throw new Error('Synthesis ended before returning course data. Please try again.');
      }

      const resolvedModelUsed = completedModelUsed || activeModel || undefined;

      setProgressPercent(97);
      setEtaSeconds(1);
      setStageMessage('Saving course and flashcards to shared cloud library...');
      await onCourseReady(
        completedData,
        completedFileName,
        targetFolder.trim() || undefined,
        isReleased,
        {
          modelUsed: resolvedModelUsed,
          thinkingLevel:
            resolvedModelUsed && isThinkingModel(resolvedModelUsed)
              ? thinkingLevel
              : undefined,
        }
      );

      setProgressPercent(100);
      setSelectedFile(null);
      setTextContent('');
      setTextTitle('');
      setTargetFolder('');
      setLanguage('English');
      setIsReleased(true);
      onClose();
    } catch (err: any) {
      setError(formatUserError(err, 'Unable to process this document. Please try again.'));
      if (isMinimized) {
        onRestore();
      }
    } finally {
      setSubmitting(false);
      setStageMessage('');
    }
  }

  const activeSourceLabel =
    selectedFile?.name || textTitle.trim() || 'Study Source';

  if (isMinimized) {
    return (
      <div className="fixed top-16 right-4 z-40 w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-2xl shadow-lg p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {submitting ? (
              <Loader2 className="w-4 h-4 text-emerald-600 animate-spin shrink-0" />
            ) : (
              <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {submitting ? `Generating: ${activeSourceLabel}` : `Draft: ${activeSourceLabel}`}
              </p>
              <p className="text-[11px] font-mono text-slate-500 truncate">
                {submitting
                  ? `${progressPercent}% · ${formatEta(etaSeconds)}`
                  : 'Paused · Click expand to continue'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onRestore}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"
              title="Expand upload window"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Expand</span>
            </button>
            {!submitting && (
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Close minimized upload"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {submitting && (
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              {stageMessage || 'Synthesizing study package...'}
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      onClick={() => {
        if (submitting) onMinimize();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Create Study Package from Source
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Synthesizes notes, key concepts, practice quizzes, flashcards, and a gamified climb
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onMinimize}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              title="Minimize window and continue studying while generating"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Minimize</span>
            </button>
            <button
              type="button"
              onClick={submitting ? onMinimize : onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label={submitting ? 'Minimize modal' : 'Close modal'}
              title={submitting ? 'Minimize while generating' : 'Close'}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6">
          {/* Input Mode Segmented Switch */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setInputMode('pdf');
                setError(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                inputMode === 'pdf'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Upload Textbook PDF
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setInputMode('text');
                setError(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                inputMode === 'text'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Paste Chapter Text
            </button>
          </div>

          {inputMode === 'pdf' ? (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => handleFilePick(e.target.files?.[0])}
              />
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFilePick(e.dataTransfer.files?.[0]);
                }}
                onClick={() => !submitting && fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
                  isDragging
                    ? 'border-emerald-500 bg-emerald-50/60'
                    : selectedFile
                    ? 'border-emerald-300 bg-emerald-50/30'
                    : 'border-slate-300 hover:border-slate-400 bg-slate-50/60'
                }`}
              >
                {selectedFile ? (
                  <div className="flex flex-col items-center">
                    <FileText className="w-10 h-10 text-emerald-600 mb-2" />
                    <p className="text-sm font-semibold text-slate-900">{selectedFile.name}</p>
                    <p className="text-xs font-mono text-slate-500 mt-1">
                      {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Ready to synthesize
                    </p>
                    <span className="mt-3 text-xs font-medium text-emerald-700 underline">
                      Click to choose a different PDF
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <UploadCloud className="w-10 h-10 text-slate-400 mb-2" />
                    <p className="text-sm font-semibold text-slate-900">
                      Drop your textbook chapter or lecture PDF here
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Or click to browse · PDF up to 20 MB
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Chapter or Topic Title
                </label>
                <input
                  type="text"
                  disabled={submitting}
                  value={textTitle}
                  onChange={(e) => setTextTitle(e.target.value)}
                  placeholder="e.g. Chapter 4: Cellular Respiration & ATP Synthesis"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Paste Textbook or Lecture Notes
                </label>
                <textarea
                  rows={6}
                  disabled={submitting}
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  placeholder="Paste paragraphs, theorems, or lecture transcripts here (minimum 80 characters)..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>
            </div>
          )}

          {/* Target Subject Folder (Optional) */}
          <div>
            <label htmlFor="upload-target-folder" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Subject Folder <span className="font-normal text-slate-400">(leave blank to auto-detect from PDF)</span>
            </label>
            <input
              id="upload-target-folder"
              type="text"
              list="upload-folder-suggestions"
              disabled={submitting}
              maxLength={80}
              value={targetFolder}
              onChange={(e) => setTargetFolder(e.target.value)}
              placeholder="Auto-detect or enter folder name..."
              className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
            />
            <datalist id="upload-folder-suggestions">
              {availableFolders.map((folderName) => (
                <option key={folderName} value={folderName} />
              ))}
            </datalist>
          </div>

          {/* Study Focus */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Study Focus
            </label>
            <div className="grid grid-cols-3 gap-2">
              {STUDY_GOALS.map((goal) => (
                <button
                  key={goal}
                  type="button"
                  disabled={submitting}
                  onClick={() => setStudyGoal(goal)}
                  className={`px-2.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                    studyGoal === goal
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {goal}
                </button>
              ))}
            </div>
          </div>

          {/* Chapter Language & Primary AI Model */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="chapter-language-select"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-2"
              >
                <Languages className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Chapter Language</span>
              </label>
              <select
                id="chapter-language-select"
                value={language}
                disabled={submitting}
                onChange={(e) => setLanguage(e.target.value as ChapterLanguage)}
                className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:opacity-60"
              >
                {CHAPTER_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.selectLabel}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                AI generates notes, flashcards, quizzes, and climb lessons in {language}.
              </p>
            </div>

            <div>
              <label htmlFor="preferred-model-select" className="block text-xs font-semibold text-slate-700 mb-2">
                Primary AI Model
              </label>
              <select
                id="preferred-model-select"
                value={preferredModel}
                disabled={submitting}
                onChange={(e) => {
                  const nextModel = e.target.value;
                  setPreferredModel(nextModel);
                  if (nextModel === 'gemini-4-hydrogen' && thinkingLevel === 'minimal') {
                    setThinkingLevel('low');
                  }
                }}
                className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:opacity-60"
              >
                {MODEL_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {isThinkingModel(preferredModel) && (
                <div className="mt-2.5">
                  <label htmlFor="thinking-level-select" className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Thinking Level
                  </label>
                  <select
                    id="thinking-level-select"
                    value={thinkingLevel}
                    disabled={submitting}
                    onChange={(e) => setThinkingLevel(e.target.value as ThinkingLevelOption)}
                    className="w-full px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:opacity-60"
                  >
                    {(preferredModel === 'gemini-helium'
                      ? HELIUM_THINKING_OPTIONS
                      : HYDROGEN_THINKING_OPTIONS
                    ).map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {(preferredModel === 'gemini-helium'
                      ? HELIUM_THINKING_OPTIONS
                      : HYDROGEN_THINKING_OPTIONS
                    ).find((opt) => opt.id === thinkingLevel)?.hint}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Gamified Course Plan Toggle */}
          <button
            type="button"
            disabled={submitting}
            onClick={() => setGenerateGamifiedCourse((v) => !v)}
            className={`w-full flex items-start gap-3.5 p-4 rounded-xl border text-left transition-colors cursor-pointer ${
              generateGamifiedCourse
                ? 'border-emerald-300 bg-emerald-50/50'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="mt-0.5 text-emerald-600 shrink-0">
              {generateGamifiedCourse ? (
                <CheckSquare className="w-5 h-5" />
              ) : (
                <Square className="w-5 h-5 text-slate-400" />
              )}
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <Mountain className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-sm font-semibold text-slate-900">
                  Auto-Generate Gamified Mastery Climb (Bottom-to-Up)
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Builds an interactive gamified mastery path rising upward from Base Camp to Chapter Summit with bite-sized lessons, XP points, Ollie coaching tips, and boss quizzes.
              </p>
            </div>
          </button>

          {/* Release Visibility Selector */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              Visibility After Saving
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setIsReleased(true)}
                className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  isReleased
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-500/20'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Release Immediately</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setIsReleased(false)}
                className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  !isReleased
                    ? 'border-amber-600 bg-amber-50 text-amber-900 ring-1 ring-amber-500/20'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Keep Secret (Admin Only)</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              {isReleased
                ? 'Users can see and study this chapter immediately after saving.'
                : 'Only you (admin) can see and test this chapter until you release it later.'}
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Percentage Completed Bar + Estimated Time Left */}
          {submitting && (
            <div className="p-4 rounded-xl bg-sky-50/80 border border-sky-200 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-sky-950 truncate">
                    {stageMessage || 'Synthesizing study package...'}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-xs">
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <Clock className="w-3.5 h-3.5 text-sky-600" />
                    {formatEta(etaSeconds)}
                  </span>
                  <span className="font-bold text-emerald-700">
                    {progressPercent}%
                  </span>
                </div>
              </div>

              <div
                role="progressbar"
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 w-full rounded-full bg-white border border-sky-200 overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-300 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                <span>
                  {fallbackActive ? (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                      <RefreshCw className="w-3 h-3" />
                      Fallback Active · {activeModel}
                    </span>
                  ) : (
                    <span>Model · {activeModel || 'gemini-3-flash-preview'}</span>
                  )}
                </span>
                <span>Non-lite models first · auto-fallback</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            {submitting ? (
              <button
                type="button"
                onClick={onMinimize}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" />
                <span>Minimize &amp; Study</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submitting ? `Generating (${progressPercent}%)...` : 'Generate Notes & Course'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
