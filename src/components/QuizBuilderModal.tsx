import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Cpu,
  FileSpreadsheet,
  Loader2,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { resolveApiUrl } from '../lib/apiBase';
import { formatUserError } from '../lib/errorMessages';
import {
  saveCustomChapterQuiz,
  saveSharedChapterQuiz,
} from '../services/firestoreService';
import { generateMcqQuizWithChapterModel } from '../services/chapterModelService';
import {
  CustomChapterQuiz,
  CustomQuizDifficulty,
  CustomQuizQuestion,
  CustomQuizSource,
  SharedChapterQuiz,
  StudyCourse,
} from '../types/study';

interface QuizBuilderModalProps {
  isOpen: boolean;
  initialTab: 'ai' | 'manual';
  uid: string;
  authUser?: User | null;
  isAdmin?: boolean;
  isTeacher?: boolean;
  course: StudyCourse;
  editingQuiz?: CustomChapterQuiz | null;
  editingSharedQuiz?: SharedChapterQuiz | null;
  onClose: () => void;
  onSaved: (
    quiz: CustomChapterQuiz | SharedChapterQuiz,
    playImmediately: boolean,
    isShared: boolean
  ) => void;
}

function buildChapterContextForAi(course: StudyCourse): string {
  const parts: string[] = [];
  parts.push(
    `Title: ${course.title} | Subject: ${course.subject} | Difficulty: ${course.difficulty}`
  );
  if (course.summary?.overview) {
    parts.push(`Overview: ${course.summary.overview}`);
  }
  if (course.summary?.sectionSummaries?.length) {
    parts.push(
      'Sections:\n' +
        course.summary.sectionSummaries
          .slice(0, 8)
          .map((s) => `- ${s.heading}: ${s.summary} (Takeaway: ${s.takeaway})`)
          .join('\n')
    );
  }
  if (course.keyConcepts?.length) {
    parts.push(
      'Key Concepts:\n' +
        course.keyConcepts
          .slice(0, 12)
          .map(
            (k) =>
              `- ${k.title}: ${k.explanation}${
                k.formulaOrRule ? ` [Formula/Rule: ${k.formulaOrRule}]` : ''
              }${k.example ? ` (Example: ${k.example})` : ''}`
          )
          .join('\n')
    );
  }
  if (course.studyGuide?.objectives?.length) {
    parts.push(`Learning Objectives: ${course.studyGuide.objectives.slice(0, 8).join('; ')}`);
  }
  if (course.studyGuide?.commonPitfalls?.length) {
    parts.push(
      'Common Misconceptions:\n' +
        course.studyGuide.commonPitfalls
          .slice(0, 6)
          .map((p) => `- Trap: ${p.misconception} -> Fact: ${p.correction}`)
          .join('\n')
    );
  }
  return parts.join('\n\n').slice(0, 11500);
}

function createBlankQuestion(): CustomQuizQuestion {
  return {
    id: `mq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    prompt: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    explanation: '',
    difficulty: 'medium',
    timeLimitSec: 22,
  };
}

function splitCsvRow(line: string): string[] {
  const cols: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cols.push(current.trim());
  return cols;
}

function resolveCorrectOptionIndex(raw: unknown, options: string[]): number {
  if (typeof raw === 'number' && Number.isInteger(raw)) {
    if (raw >= 0 && raw < options.length) return raw;
    if (raw >= 1 && raw <= options.length) return raw - 1;
  }
  const str = String(raw ?? '').trim();
  if (!str) return 0;
  const upper = str.toUpperCase();
  if (upper === 'A' || upper === 'OPTION A') return 0;
  if (upper === 'B' || upper === 'OPTION B') return Math.min(1, options.length - 1);
  if (upper === 'C' || upper === 'OPTION C') return Math.min(2, options.length - 1);
  if (upper === 'D' || upper === 'OPTION D') return Math.min(3, options.length - 1);
  if (/^[1-4]$/.test(upper)) {
    return Math.min(options.length - 1, Math.max(0, Number(upper) - 1));
  }
  const exactIdx = options.findIndex((o) => o.toLowerCase() === str.toLowerCase());
  return exactIdx >= 0 ? exactIdx : 0;
}

function parseManualQuestionsText(rawText: string): CustomQuizQuestion[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // 1. Try JSON array or { questions: [...] }
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.questions)
        ? parsed.questions
        : [];
      if (arr.length > 0) {
        const mapped = arr
          .slice(0, 25)
          .map((item: any, idx: number) => {
            const prompt = String(item?.prompt || item?.question || '').trim().slice(0, 500);
            const rawOpts = Array.isArray(item?.options)
              ? item.options.map((o: unknown) => String(o || '').trim().slice(0, 220)).filter(Boolean)
              : [item?.optionA, item?.optionB, item?.optionC, item?.optionD]
                  .map((o) => String(o || '').trim().slice(0, 220))
                  .filter(Boolean);
            if (!prompt || rawOpts.length < 2) return null;
            const opts = rawOpts.slice(0, 4);
            while (opts.length < 4) opts.push('');
            const nonEmptyCount = opts.filter(Boolean).length;
            const correctIndex = Math.min(
              nonEmptyCount - 1,
              resolveCorrectOptionIndex(
                item?.correctIndex ?? item?.answer ?? item?.correct,
                opts.slice(0, nonEmptyCount)
              )
            );
            const diffRaw = String(item?.difficulty || 'medium').toLowerCase();
            const difficulty: 'easy' | 'medium' | 'hard' =
              diffRaw === 'easy' || diffRaw === 'hard' ? diffRaw : 'medium';
            const secRaw = Number(item?.timeLimitSec ?? item?.timeLimit);
            const timeLimitSec = Number.isFinite(secRaw)
              ? Math.max(10, Math.min(60, Math.round(secRaw)))
              : 22;
            return {
              id: `imp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
              prompt,
              options: opts,
              correctIndex,
              explanation: String(item?.explanation || '').trim().slice(0, 600),
              difficulty,
              timeLimitSec,
            } as CustomQuizQuestion;
          })
          .filter((x: CustomQuizQuestion | null): x is CustomQuizQuestion => Boolean(x));
        if (mapped.length > 0) return mapped;
      }
    } catch {
      // fall through to line/block parsers
    }
  }

  // 2. Try structured Q&A blocks (Q: / 1. followed by A) B) C) D) and Answer:)
  const blocks = trimmed.split(/\n\s*\n+/);
  const blockParsed: CustomQuizQuestion[] = [];
  for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
    const lines = blocks[bIdx]
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 3) continue;

    let prompt = '';
    const opts: string[] = [];
    let answerRaw = '';
    let explanation = '';

    for (const line of lines) {
      const optMatch = line.match(/^(?:[A-Da-d][\)\.\:]|[-*])\s+(.+)$/);
      const ansMatch = line.match(/^(?:Answer|Correct|Ans)\s*[:\-]\s*(.+)$/i);
      const expMatch = line.match(/^(?:Explanation|Note)\s*[:\-]\s*(.+)$/i);
      if (ansMatch) {
        answerRaw = ansMatch[1].trim();
      } else if (expMatch) {
        explanation = expMatch[1].trim();
      } else if (optMatch && opts.length < 4) {
        opts.push(optMatch[1].trim().slice(0, 220));
      } else if (!prompt) {
        prompt = line.replace(/^(?:Q\d*[:\.\)]\s*|\d+[\.\)]\s*)/i, '').trim().slice(0, 500);
      }
    }

    if (prompt && opts.length >= 2) {
      const ci = resolveCorrectOptionIndex(answerRaw, opts);
      while (opts.length < 4) opts.push('');
      blockParsed.push({
        id: `imp_${Date.now()}_${bIdx}_${Math.random().toString(36).slice(2, 5)}`,
        prompt,
        options: opts,
        correctIndex: ci,
        explanation: explanation.slice(0, 600),
        difficulty: 'medium',
        timeLimitSec: 22,
      });
    }
  }
  if (blockParsed.length > 0) return blockParsed.slice(0, 25);

  // 3. Try CSV / Pipe (|) / Tab (\t) rows
  const rows = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const lineParsed: CustomQuizQuestion[] = [];

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const line = rows[rIdx];
    const cols = line.includes('\t')
      ? line.split('\t').map((c) => c.trim())
      : line.includes('|')
      ? line.split('|').map((c) => c.trim())
      : splitCsvRow(line);

    if (cols.length < 3) continue;
    // Skip obvious CSV header row
    if (
      rIdx === 0 &&
      /^(question|prompt)/i.test(cols[0]) &&
      /^(option|choice|a\b)/i.test(cols[1])
    ) {
      continue;
    }

    const prompt = cols[0].slice(0, 500);
    // Support 2 to 4 options before correct indicator
    let opts = cols.slice(1, 5).map((o) => o.slice(0, 220));
    let correctCol = cols[5] ?? '';
    let explanation = cols[6] ?? '';

    // If user put only 2 or 3 options and col 3 or 4 is the answer key (A/B/C/D)
    if (cols.length === 4 && /^[A-Da-d1-4]$/.test(cols[3])) {
      opts = [cols[1], cols[2], '', ''];
      correctCol = cols[3];
      explanation = '';
    } else if (cols.length === 5 && /^[A-Da-d1-4]$/.test(cols[4])) {
      opts = [cols[1], cols[2], cols[3], ''];
      correctCol = cols[4];
      explanation = '';
    }

    const filledOpts = opts.filter(Boolean);
    if (!prompt || filledOpts.length < 2) continue;
    while (opts.length < 4) opts.push('');

    const ci = Math.min(filledOpts.length - 1, resolveCorrectOptionIndex(correctCol, filledOpts));
    lineParsed.push({
      id: `imp_${Date.now()}_${rIdx}_${Math.random().toString(36).slice(2, 5)}`,
      prompt,
      options: opts.slice(0, 4),
      correctIndex: ci,
      explanation: explanation.slice(0, 600),
      difficulty: 'medium',
      timeLimitSec: 22,
    });
  }

  return lineParsed.slice(0, 25);
}

export const QuizBuilderModal: React.FC<QuizBuilderModalProps> = ({
  isOpen,
  initialTab,
  uid,
  authUser = null,
  isAdmin = false,
  isTeacher = false,
  course,
  editingQuiz,
  editingSharedQuiz,
  onClose,
  onSaved,
}) => {
  // Students cannot create AI or manual quizzes
  const canAuthor = Boolean(isAdmin || isTeacher);
  const effectiveInitialTab: 'ai' | 'manual' = isAdmin ? initialTab : 'manual';

  const [builderTab, setBuilderTab] = useState<'ai' | 'manual'>(effectiveInitialTab);
  const [publishShared, setPublishShared] = useState<boolean>(Boolean(isAdmin));

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [difficulty, setDifficulty] = useState<CustomQuizDifficulty>('mixed');
  const [source, setSource] = useState<CustomQuizSource>(isAdmin ? 'ai' : 'manual');
  const [questions, setQuestions] = useState<CustomQuizQuestion[]>([createBlankQuestion()]);

  // Bulk Manual Upload / Import state
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [replaceOnImport, setReplaceOnImport] = useState(true);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Admin-only AI Generator options
  const [aiQuestionCount, setAiQuestionCount] = useState<number>(8);
  const [aiDifficulty, setAiDifficulty] = useState<CustomQuizDifficulty>('mixed');
  const [aiFocusPrompt, setAiFocusPrompt] = useState('');
  const [aiCustomTitle, setAiCustomTitle] = useState('');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiModelNote, setAiModelNote] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setAiModelNote(null);
    setImportOpen(false);
    setImportText('');
    setImportNotice(null);

    const editTarget = isAdmin
      ? editingSharedQuiz || editingQuiz
      : isTeacher
      ? editingQuiz
      : null;

    if (editTarget) {
      setBuilderTab('manual');
      setPublishShared(Boolean(isAdmin && editingSharedQuiz));
      setTitle(editTarget.title);
      setDescription(editTarget.description);
      setDifficulty(editTarget.difficulty);
      setSource(isAdmin ? editTarget.source : 'manual');
      setQuestions(
        editTarget.questions.length > 0
          ? editTarget.questions.map((q) => {
              const padded = [...q.options];
              while (padded.length < 4) padded.push('');
              return {
                ...q,
                options: padded.slice(0, 4),
              };
            })
          : [createBlankQuestion()]
      );
    } else {
      const nextTab = isAdmin ? initialTab : 'manual';
      setBuilderTab(nextTab);
      setPublishShared(Boolean(isAdmin));
      setTitle(`${course.title} Chapter Quiz`);
      setDescription('');
      setDifficulty('mixed');
      setSource(isAdmin && nextTab === 'ai' ? 'ai' : 'manual');
      setQuestions([createBlankQuestion()]);
      setAiQuestionCount(8);
      setAiDifficulty('mixed');
      setAiFocusPrompt('');
      setAiCustomTitle('');
    }
  }, [isOpen, initialTab, editingQuiz, editingSharedQuiz, course.title, isAdmin, isTeacher]);

  if (!isOpen || !canAuthor) return null;

  const handleGenerateWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || isGeneratingAi) return;
    setErrorMsg(null);
    setIsGeneratingAi(true);

    const runLocalFallback = (reasonPrefix: string) => {
      const localQuiz = generateMcqQuizWithChapterModel(course, {
        questionCount: aiQuestionCount,
        difficulty: aiDifficulty,
        focusPrompt: aiFocusPrompt.trim(),
        customTitle: aiCustomTitle.trim(),
      });
      if (!localQuiz.questions.length) {
        throw new Error(
          'Chapter does not have enough structured study data for local fallback generation.'
        );
      }
      setTitle(localQuiz.title);
      setDescription(localQuiz.description);
      setDifficulty(aiDifficulty);
      setSource('ai');
      setQuestions(localQuiz.questions);
      setAiModelNote(
        `${reasonPrefix} — generated ${localQuiz.questions.length} questions using In-App Local AI! Review or customize below, then save.`
      );
      setBuilderTab('manual');
    };

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        runLocalFallback('Offline mode detected');
        return;
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authUser) {
        const token = await authUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }

      const resp = await fetch(resolveApiUrl('/api/generate-chapter-quiz'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          courseTitle: course.title,
          subject: course.subject,
          chapterContext: buildChapterContextForAi(course),
          questionCount: aiQuestionCount,
          difficulty: aiDifficulty,
          focusPrompt: aiFocusPrompt.trim(),
          customTitle: aiCustomTitle.trim(),
        }),
      });

      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        if (resp.status === 401 || resp.status === 403) {
          throw new Error(payload?.error || 'Admin authorization is required for Cloud Quiz AI.');
        }
        const isQuota = resp.status === 429 || Boolean(payload?.quotaExceeded);
        runLocalFallback(
          isQuota
            ? 'Cloud AI quota reached'
            : 'Cloud AI unavailable'
        );
        return;
      }

      const generatedQuestions: CustomQuizQuestion[] = Array.isArray(payload?.questions)
        ? payload.questions
        : [];
      if (generatedQuestions.length === 0) {
        runLocalFallback('Cloud AI returned an empty set');
        return;
      }

      setTitle(String(payload?.title || aiCustomTitle || `${course.title} AI Quiz`));
      setDescription(String(payload?.description || ''));
      setDifficulty(aiDifficulty);
      setSource('ai');
      setQuestions(generatedQuestions);
      setAiModelNote(
        `Generated ${generatedQuestions.length} questions — review or customize below, then save.`
      );
      setBuilderTab('manual');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Admin authorization')) {
        setErrorMsg(formatUserError(msg, 'Admin permission is required.'));
      } else {
        try {
          runLocalFallback('Cloud AI unreachable');
        } catch (fallbackErr) {
          setErrorMsg(formatUserError(fallbackErr, 'Failed to generate quiz with AI.'));
        }
      }
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const text = await file.text();
      setImportText(text.slice(0, 60000));
      const parsed = parseManualQuestionsText(text);
      if (parsed.length === 0) {
        setErrorMsg(
          'Could not detect questions in that file. Check the CSV, Q&A text, or JSON format below.'
        );
      } else {
        setQuestions((prev) => {
          const hasOnlyBlank =
            prev.length === 1 && !prev[0].prompt.trim() && prev[0].options.every((o) => !o.trim());
          if (replaceOnImport || hasOnlyBlank) return parsed.slice(0, 25);
          return [...prev, ...parsed].slice(0, 25);
        });
        setImportNotice(`Loaded ${parsed.length} question${parsed.length === 1 ? '' : 's'} from ${file.name}.`);
        setImportOpen(false);
      }
    } catch {
      setErrorMsg('Unable to read that file. Please check it is UTF-8 .csv, .txt, or .json.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleParsePastedImport = () => {
    setErrorMsg(null);
    const parsed = parseManualQuestionsText(importText);
    if (parsed.length === 0) {
      setErrorMsg(
        'No valid questions found. Use "Question | Option A | Option B | Option C | Option D | A" or Q:/A)/Answer: format.'
      );
      return;
    }
    setQuestions((prev) => {
      const hasOnlyBlank =
        prev.length === 1 && !prev[0].prompt.trim() && prev[0].options.every((o) => !o.trim());
      if (replaceOnImport || hasOnlyBlank) return parsed.slice(0, 25);
      return [...prev, ...parsed].slice(0, 25);
    });
    setImportNotice(`Imported ${parsed.length} question${parsed.length === 1 ? '' : 's'} into the editor.`);
    setImportOpen(false);
  };

  const updateQuestion = (index: number, patch: Partial<CustomQuizQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== index) return q;
        return { ...q, ...patch };
      })
    );
    if (isAdmin && source === 'ai') setSource('hybrid');
  };

  const updateOption = (qIndex: number, optIndex: number, val: string) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        const nextOpts = [...q.options];
        nextOpts[optIndex] = val;
        return { ...q, options: nextOpts };
      })
    );
    if (isAdmin && source === 'ai') setSource('hybrid');
  };

  const addQuestion = () => {
    if (questions.length >= 25) return;
    setQuestions((prev) => [...prev, createBlankQuestion()]);
    if (isAdmin && source === 'ai') setSource('hybrid');
  };

  const removeQuestion = (idx: number) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
    if (isAdmin && source === 'ai') setSource('hybrid');
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleSaveQuiz = async (playImmediately: boolean) => {
    if (isSaving) return;
    setErrorMsg(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg('Please give this chapter quiz a title.');
      return;
    }

    const preparedQuestions: CustomQuizQuestion[] = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const prompt = q.prompt.trim();
      const nonEmptyOpts = q.options.map((o) => o.trim()).filter(Boolean);
      if (!prompt) {
        setErrorMsg(`Question ${i + 1} is missing its prompt.`);
        return;
      }
      if (nonEmptyOpts.length < 2) {
        setErrorMsg(`Question ${i + 1} needs at least 2 filled answer options.`);
        return;
      }
      const chosenOptText = q.options[q.correctIndex]?.trim() || '';
      const mappedIndex = nonEmptyOpts.indexOf(chosenOptText);
      preparedQuestions.push({
        ...q,
        prompt,
        options: nonEmptyOpts.slice(0, 4),
        correctIndex: mappedIndex >= 0 ? mappedIndex : 0,
        explanation: q.explanation.trim(),
      });
    }

    setIsSaving(true);
    try {
      if (isAdmin && publishShared && authUser) {
        const savedShared = await saveSharedChapterQuiz(authUser, {
          id: editingSharedQuiz?.id,
          courseId: course.id,
          courseTitle: course.title,
          title: trimmedTitle,
          description: description.trim(),
          source,
          difficulty,
          questions: preparedQuestions,
        });
        onSaved(savedShared, playImmediately, true);
      } else {
        const saved = await saveCustomChapterQuiz(
          uid,
          {
            id: editingQuiz?.id,
            courseId: course.id,
            courseTitle: course.title,
            title: trimmedTitle,
            description: description.trim(),
            source: isAdmin ? source : 'manual',
            difficulty,
            questions: preparedQuestions,
            bestScorePercent: editingQuiz?.bestScorePercent,
            timesPlayed: editingQuiz?.timesPlayed,
          },
          isAdmin ? 'admin' : 'teacher'
        );
        onSaved(saved, playImmediately, false);
      }
    } catch (err) {
      setErrorMsg(formatUserError(err, 'Could not save quiz.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chapter Quiz Maker"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-700 bg-slate-900 text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-mono text-emerald-400 truncate">{course.title}</p>
            <h2 className="font-display text-xl font-bold text-white">
              {isAdmin
                ? editingQuiz || editingSharedQuiz
                  ? 'Edit Chapter Quiz'
                  : 'Create Chapter Quiz'
                : editingQuiz
                ? 'Edit Manual Quiz'
                : 'Upload Manual Questions'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quiz Maker"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher (AI Generator restricted strictly to Admin) */}
        {isAdmin && (
          <div className="px-6 pt-4 flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setBuilderTab('ai')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                builderTab === 'ai'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI to Make Quiz</span>
            </button>
            <button
              type="button"
              onClick={() => setBuilderTab('manual')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                builderTab === 'manual'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Quiz Editor ({questions.length} Qs)</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {(aiModelNote || importNotice) && (
            <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{importNotice || aiModelNote}</span>
            </div>
          )}

          {isAdmin && builderTab === 'ai' ? (
            <form onSubmit={handleGenerateWithAi} className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700 flex items-start gap-3">
                <Cpu className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-300 leading-relaxed">
                  <p className="font-semibold text-white mb-0.5">
                    Chapter-Grounded AI Quiz Builder
                  </p>
                  <p>
                    AI reads <span className="text-emerald-300 font-medium">{course.title}</span>{' '}
                    ({course.keyConcepts?.length || 0} concepts &amp; summary sections) to build an
                    arcade-ready multiple-choice deck you can customize and publish.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Number of Questions
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {[5, 8, 10, 12, 15].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setAiQuestionCount(cnt)}
                        className={`px-3 py-2 rounded-lg font-mono text-xs font-bold cursor-pointer border transition-colors ${
                          aiQuestionCount === cnt
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Target Difficulty
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'mixed', label: 'Mixed Curve' },
                        { id: 'easy', label: 'Easy' },
                        { id: 'medium', label: 'Medium' },
                        { id: 'hard', label: 'Hard' },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setAiDifficulty(d.id)}
                        className={`px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer border transition-colors ${
                          aiDifficulty === d.id
                            ? 'bg-amber-500 border-amber-400 text-slate-950'
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ai-quiz-title" className="block text-xs font-semibold text-slate-300">
                  Custom Title (Optional)
                </label>
                <input
                  id="ai-quiz-title"
                  type="text"
                  maxLength={120}
                  value={aiCustomTitle}
                  onChange={(e) => setAiCustomTitle(e.target.value)}
                  placeholder={`e.g. ${course.title} Rapid Fire`}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ai-focus-prompt"
                  className="block text-xs font-semibold text-slate-300"
                >
                  Focus Instructions (Optional)
                </label>
                <textarea
                  id="ai-focus-prompt"
                  rows={2}
                  maxLength={400}
                  value={aiFocusPrompt}
                  onChange={(e) => setAiFocusPrompt(e.target.value)}
                  placeholder="e.g. Focus on key formulas, real-life applications, or tricky exam misconceptions..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isGeneratingAi}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-sm font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isGeneratingAi ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Generating {aiQuestionCount} Questions...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Generate Quiz with AI</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Quiz Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-800/60 border border-slate-700">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="quiz-title-input" className="text-xs font-semibold text-slate-300">
                    Quiz Title
                  </label>
                  <input
                    id="quiz-title-input"
                    type="text"
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enter quiz title..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="quiz-diff-select"
                    className="text-xs font-semibold text-slate-300"
                  >
                    Difficulty
                  </label>
                  <select
                    id="quiz-diff-select"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as CustomQuizDifficulty)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="mixed">Mixed</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label htmlFor="quiz-desc-input" className="text-xs font-semibold text-slate-300">
                    Short Description (Optional)
                  </label>
                  <input
                    id="quiz-desc-input"
                    type="text"
                    maxLength={300}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What topics or skills does this quiz cover?"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                {isAdmin && !editingQuiz && !editingSharedQuiz && (
                  <div className="sm:col-span-3 pt-2 border-t border-slate-700/70 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-emerald-300">
                        Publish for Students &amp; Teachers
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Published chapter quizzes can be played solo by students and hosted live by
                        teachers.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      aria-label="Publish quiz for students and teachers"
                      checked={publishShared}
                      onChange={(e) => setPublishShared(e.target.checked)}
                      className="w-4 h-4 accent-emerald-500 cursor-pointer"
                    />
                  </div>
                )}
              </div>

              {/* Bulk Manual Question Upload / Paste Bar */}
              <div className="rounded-xl border border-slate-700 bg-slate-800/40 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <FileSpreadsheet className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="font-semibold text-white">
                      Bulk Upload Manual Questions
                    </span>
                    <span className="hidden sm:inline text-slate-400">
                      (.csv, .txt, or .json up to 25 Qs)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.txt,.json"
                      onChange={handleImportFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportOpen((prev) => !prev)}
                      className="px-3 py-1.5 rounded-lg border border-slate-600 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      {importOpen ? 'Hide Paste Box' : 'Paste Questions'}
                    </button>
                  </div>
                </div>

                {importOpen && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-700/70">
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Supported formats: <strong className="text-slate-200">CSV / Pipe</strong>{' '}
                      (<code>Question | Option A | Option B | Option C | Option D | A</code>),{' '}
                      <strong className="text-slate-200">Q&amp;A blocks</strong> (
                      <code>Q: ... / A) ... / B) ... / Answer: B</code>), or{' '}
                      <strong className="text-slate-200">JSON array</strong>.
                    </p>
                    <textarea
                      rows={5}
                      value={importText}
                      onChange={(e) => setImportText(e.target.value)}
                      placeholder={
                        'What is the powerhouse of the cell? | Nucleus | Mitochondria | Ribosome | Golgi body | B\nWhich organelle performs photosynthesis? | Chloroplast | Lysosome | Vacuole | Centriole | A'
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={replaceOnImport}
                          onChange={(e) => setReplaceOnImport(e.target.checked)}
                          className="accent-sky-500"
                        />
                        <span>Replace current questions</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleParsePastedImport}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
                      >
                        Add Parsed Questions
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Questions Editor */}
              <div className="space-y-4">
                {questions.map((q, qIdx) => (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl bg-slate-950/75 border border-slate-700 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-emerald-400">
                          Q{qIdx + 1}
                        </span>
                        <select
                          aria-label={`Difficulty for question ${qIdx + 1}`}
                          value={q.difficulty}
                          onChange={(e) =>
                            updateQuestion(qIdx, {
                              difficulty: e.target.value as 'easy' | 'medium' | 'hard',
                            })
                          }
                          className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200"
                        >
                          <option value="easy">Easy</option>
                          <option value="medium">Medium</option>
                          <option value="hard">Hard</option>
                        </select>
                        <label className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Clock className="w-3.5 h-3.5" />
                          <select
                            aria-label={`Timer for question ${qIdx + 1}`}
                            value={q.timeLimitSec}
                            onChange={(e) =>
                              updateQuestion(qIdx, { timeLimitSec: Number(e.target.value) || 20 })
                            }
                            className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-200"
                          >
                            {[12, 15, 20, 25, 30, 45, 60].map((sec) => (
                              <option key={sec} value={sec}>
                                {sec}s
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={qIdx === 0}
                          onClick={() => moveQuestion(qIdx, -1)}
                          title="Move up"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={qIdx === questions.length - 1}
                          onClick={() => moveQuestion(qIdx, 1)}
                          title="Move down"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={questions.length <= 1}
                          onClick={() => removeQuestion(qIdx)}
                          title="Delete question"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      maxLength={500}
                      value={q.prompt}
                      onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                      placeholder="Write your question here..."
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[0, 1, 2, 3].map((optIdx) => {
                        const isCorrect = q.correctIndex === optIdx;
                        const label = String.fromCharCode(65 + optIdx);
                        return (
                          <div
                            key={optIdx}
                            className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 transition-colors ${
                              isCorrect
                                ? 'border-emerald-500 bg-emerald-500/10'
                                : 'border-slate-700 bg-slate-900'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => updateQuestion(qIdx, { correctIndex: optIdx })}
                              title={`Mark option ${label} as correct`}
                              className={`w-6 h-6 rounded-md text-xs font-mono font-bold shrink-0 cursor-pointer transition-colors ${
                                isCorrect
                                  ? 'bg-emerald-500 text-slate-950'
                                  : 'bg-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              {label}
                            </button>
                            <input
                              type="text"
                              maxLength={220}
                              value={q.options[optIdx] ?? ''}
                              onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                              placeholder={`Option ${label}${optIdx >= 2 ? ' (optional)' : ''}`}
                              className="w-full bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      maxLength={600}
                      value={q.explanation}
                      onChange={(e) => updateQuestion(qIdx, { explanation: e.target.value })}
                      placeholder="Short explanation shown after answering (optional)..."
                      className="w-full rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-300 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                ))}

                {questions.length < 25 && (
                  <button
                    type="button"
                    onClick={addQuestion}
                    className="w-full py-2.5 rounded-xl border border-dashed border-slate-700 hover:border-emerald-500 text-xs font-semibold text-slate-300 hover:text-emerald-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Question ({questions.length}/25)</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {builderTab === 'manual' && (
          <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/70 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSaveQuiz(false)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-50 cursor-pointer whitespace-nowrap ${
                  isTeacher && !isAdmin
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-slate-800 hover:bg-slate-700 border border-slate-600'
                }`}
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>
                  {isAdmin && publishShared
                    ? 'Publish Quiz'
                    : isTeacher && !isAdmin
                    ? 'Save Manual Quiz'
                    : 'Save Quiz'}
                </span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSaveQuiz(true)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>{publishShared ? 'Publish & Play' : 'Save & Play Beacon Relay'}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
