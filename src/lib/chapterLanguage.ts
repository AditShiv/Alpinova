export type ChapterLanguage = 'English' | 'Hindi' | 'Telugu';

export interface ChapterLanguageOption {
  id: ChapterLanguage;
  label: string;
  selectLabel: string;
  nativeName: string;
}

export const CHAPTER_LANGUAGE_OPTIONS: readonly ChapterLanguageOption[] = [
  {
    id: 'English',
    label: 'English',
    selectLabel: 'English (Default)',
    nativeName: 'English',
  },
  {
    id: 'Hindi',
    label: 'Hindi',
    selectLabel: 'Hindi · हिन्दी',
    nativeName: 'हिन्दी',
  },
  {
    id: 'Telugu',
    label: 'Telugu',
    selectLabel: 'Telugu · తెలుగు',
    nativeName: 'తెలుగు',
  },
] as const;

export function normalizeChapterLanguage(value: unknown): ChapterLanguage {
  const s = String(value || '').trim().toLowerCase();
  if (s === 'hindi' || s === 'hi' || s === 'हिन्दी') return 'Hindi';
  if (s === 'telugu' || s === 'te' || s === 'తెలుగు') return 'Telugu';
  return 'English';
}

export interface ChapterTranslateProgress {
  percent: number;
  stage: string;
  model?: string;
  modelsUsed?: string[];
  chunkIndex?: number;
  totalChunks?: number;
  fallbackFrom?: string;
}

export type ChapterRegenerateModel = 'gemini-helium' | 'gemini-4-hydrogen';
export type ChapterRegenerateThinkingLevel = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';
export type ChapterRegenerateSourceMode = 'existing' | 'pdf' | 'text';

export interface ChapterRegenerateProgress {
  percent: number;
  stage: string;
  etaSeconds?: number;
  model?: string;
  fallbackActive?: boolean;
  fallbackFrom?: string;
}

export const TRANSLATOR_PRIMARY_MODEL = 'gemini-3-flash-preview';

export function formatTranslatorModelName(model?: string): string {
  const raw = String(model || '').trim();
  if (!raw) return 'Gemini 3 Flash Preview';
  const labels: Record<string, string> = {
    'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
    'gemini-helium': 'Gemini Helium',
    'gemini-3-flash-preview': 'Gemini 3 Flash Preview',
    'gemini-3.8-flash': 'Gemini 3.8 Flash',
    'gemini-3.7-flash': 'Gemini 3.7 Flash',
    'gemini-3.6-flash': 'Gemini 3.6 Flash',
    'gemini-3.5-flash': 'Gemini 3.5 Flash',
    'gemini-flash-latest': 'Gemini Flash Latest',
    'gemini-3.5-flash-lite': 'Gemini 3.5 Flash Lite',
    'gemini-3.1-flash-lite': 'Gemini 3.1 Flash Lite',
  };
  return labels[raw] || raw;
}

