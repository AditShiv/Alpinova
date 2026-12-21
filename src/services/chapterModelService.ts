import {
  evaluateAnswerWithLocalMiniLlm,
  generateWithLocalMiniLlm,
  isLocalMiniLlmEnabled,
} from '../lib/localMiniLlm';
import {
  cosineSimilarityFloat32,
  embedTextsLocal,
} from '../lib/localNeuralEmbedder';
import {
  CustomQuizDifficulty,
  CustomQuizQuestion,
  StudyCourse,
} from '../types/study';

export type GradingDifficulty = 'easy' | 'medium' | 'hard';

export interface ChapterModelStats {
  courseId: string;
  courseTitle: string;
  vocabularySize: number;
  conceptCount: number;
  pitfallCount: number;
  trainingSamples: number;
  acronymCount: number;
  rubricCount?: number;
  trainedAt: number;
  signature: string;
}

interface TrainedConceptEntry {
  title: string;
  stems: string[];
  charVec: Record<string, number>;
  rubricPoints?: string[];
}

interface TrainedPitfallEntry {
  misconceptionStems: string[];
  correctionStems: string[];
  misconceptionVec: Record<string, number>;
  correctionVec: Record<string, number>;
}

export interface TrainedRubricEntry {
  topic: string;
  topicStems: string[];
  combinedStems: string[];
  requiredPoints: string[];
  acceptedParaphrases: string[];
  missingHint?: string;
}

export interface TrainedChapterModel {
  version: number;
  stats: ChapterModelStats;
  idf: Record<string, number>;
  cooccurrence: Record<string, Record<string, number>>;
  acronyms: Record<string, string[]>;
  concepts: TrainedConceptEntry[];
  pitfalls: TrainedPitfallEntry[];
  rubrics: TrainedRubricEntry[];
}

export interface LocalGradeRequest {
  question: string;
  expectedAnswer: string;
  explanation?: string;
  userAnswer: string;
  difficulty: GradingDifficulty;
  timedOut?: boolean;
  keyPoints?: string[];
  acceptedParaphrases?: string[];
}

export interface LocalGradeResult {
  marks: number;
  maxMarks: 10;
  isCorrect: boolean;
  feedback: string;
  lostMarksReason?: string;
  confidence: number;
  matchedConceptTitle?: string;
  usedNeuralModel?: boolean;
  usedLocalMiniLlm?: boolean;
}

export type ClimbDisasterType = 'landslide' | 'acid-rain' | 'earthquake' | 'blizzard';

export interface ClimbDisasterEvent {
  type: ClimbDisasterType;
  title: string;
  alertText: string;
  survivalCue: string;
}

export interface GeneratedClimbQuestion {
  uid: string;
  prompt: string;
  expectedAnswer: string;
  explanation: string;
  sourceLabel: string;
  campOrder: number;
  difficulty: GradingDifficulty;
  keyPoints?: string[];
  acceptedParaphrases?: string[];
  disaster?: ClimbDisasterEvent;
}

const MODEL_VERSION = 3;
const STORAGE_PREFIX = 'summitpath_chapter_ai_v1_';
const GENERATED_QS_PREFIX = 'summitpath_chapter_ai_gen_qs_v1_';
const CUSTOM_QS_PREFIX = 'summitpath_chapter_custom_qs_v1_';
const inMemoryModels = new Map<string, TrainedChapterModel>();

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'where', 'why', 'how',
  'what', 'which', 'who', 'whom', 'whose', 'this', 'that', 'these', 'those', 'am', 'is', 'are',
  'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will',
  'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must', 'of', 'in', 'to', 'for',
  'with', 'on', 'at', 'from', 'by', 'about', 'as', 'into', 'like', 'through', 'after', 'over',
  'between', 'out', 'against', 'during', 'without', 'before', 'under', 'around', 'among',
  'it', 'its', 'they', 'them', 'their', 'we', 'our', 'you', 'your', 'he', 'she', 'his', 'her',
  'such', 'only', 'also', 'very', 'just', 'so', 'than', 'too', 'more', 'most', 'some', 'any',
  'all', 'each', 'every', 'both', 'few', 'many', 'much', 'other', 'another', 'own', 'same',
  'because', 'while', 'since', 'until', 'unless', 'although', 'though', 'within', 'across',
  'describe', 'explain', 'define', 'identify', 'meaning', 'means', 'refers', 'refer', 'called',
  'following', 'statement', 'statements', 'answer', 'question', 'concept', 'example',
]);


const RAW_SYNONYM_GROUPS: string[][] = [
  ['increase', 'rise', 'grow', 'boost', 'elevate', 'expand', 'amplify', 'raise'],
  ['decrease', 'drop', 'fall', 'reduce', 'diminish', 'decline', 'shrink', 'lower'],
  ['create', 'produce', 'generate', 'synthesize', 'form', 'make', 'build'],
  ['break', 'split', 'decompose', 'cleave', 'divide', 'breakdown'],
  ['move', 'transfer', 'transport', 'carry', 'flow', 'shift', 'pass'],
  ['store', 'save', 'retain', 'hold', 'accumulate', 'reserve'],
  ['speed', 'rate', 'velocity', 'rapid', 'quick', 'fast'],
  ['equal', 'same', 'identical', 'equivalent', 'balance', 'match'],
  ['cause', 'trigger', 'induce', 'lead', 'result', 'drive'],
  ['prevent', 'stop', 'inhibit', 'block', 'halt', 'avoid'],
  ['control', 'regulate', 'govern', 'manage', 'direct'],
  ['connect', 'link', 'bind', 'attach', 'join', 'couple'],
  ['change', 'alter', 'modify', 'transform', 'convert'],
  ['require', 'need', 'necessary', 'depend', 'essential'],
  ['protect', 'defend', 'shield', 'guard', 'preserve'],
  ['energy', 'power', 'work', 'atp'],
  ['collect', 'gather', 'acquire', 'obtain', 'capture', 'fetch'],
  ['visual', 'visualize', 'visuals', 'graph', 'graphs', 'chart', 'charts', 'diagram', 'plot', 'display', 'illustrate', 'depict'],
  ['represent', 'representation', 'representations', 'depict', 'portray', 'express'],
  ['interpret', 'understand', 'analyze', 'analyse', 'inspect', 'examine', 'evaluate', 'spot', 'discover'],
  ['pattern', 'patterns', 'trend', 'trends', 'insight', 'insights', 'relationship', 'relationships', 'correlation'],
  ['filter', 'clean', 'prepare', 'preprocess', 'refine', 'organize', 'sort', 'select'],
  ['large', 'big', 'huge', 'vast', 'massive', 'bulk', 'extensive'],
];

const LOW_SIGNAL_FRAMING_WORDS = [
  'give', 'gives', 'given', 'make', 'makes', 'made', 'use', 'uses', 'used', 'using',
  'help', 'helps', 'allow', 'allows', 'ensure', 'ensures', 'process', 'step', 'stage',
  'way', 'ways', 'thing', 'things', 'type', 'types', 'kind', 'kinds', 'form', 'forms',
  'part', 'parts', 'known', 'called', 'term', 'large', 'small', 'good', 'important',
];

export function stemWord(raw: string): string {
  let w = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (w.length <= 2) return w;
  if (/^\d+(\.\d+)?$/.test(w)) return w;

  // Common irregulars / science plurals
  const irregulars: Record<string, string> = {
    children: 'child',
    mice: 'mouse',
    electrons: 'electron',
    protons: 'proton',
    neutrons: 'neutron',
    nuclei: 'nucleus',
    fungi: 'fungus',
    criteria: 'criterion',
    phenomena: 'phenomenon',
    analyses: 'analysi',
    hypotheses: 'hypothesi',
    syntheses: 'synthesi',
    matrices: 'matrix',
    indices: 'index',
    vertices: 'vertex',
    radii: 'radius',
  };
  if (irregulars[w]) return irregulars[w];

  if (w.length > 4 && w.endsWith('ies')) {
    w = `${w.slice(0, -3)}y`;
  } else if (w.length > 4 && w.endsWith('ves')) {
    w = `${w.slice(0, -3)}f`;
  } else if (w.length > 4 && (w.endsWith('ches') || w.endsWith('shes') || w.endsWith('sses') || w.endsWith('xes'))) {
    w = w.slice(0, -2);
  } else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) {
    w = w.slice(0, -1);
  }

  const suffixes = [
    'ational', 'tional', 'ization', 'isation', 'fulness', 'ousness', 'iveness',
    'ement', 'ment', 'ness', 'ity', 'ation', 'ition', 'sion', 'tion',
    'able', 'ible', 'ally', 'ence', 'ance', 'izing', 'ising',
    'ing', 'edly', 'ed', 'ly', 'er', 'or', 'ic', 'al', 'ive', 'ous', 'ize', 'ise',
  ];

  let strippedSuffix = false;
  for (const suf of suffixes) {
    if (w.length > suf.length + 2 && w.endsWith(suf)) {
      w = w.slice(0, -suf.length);
      strippedSuffix = true;
      break;
    }
  }

  // Align verb base forms ending in silent 'e' with -ing/-ation/-ition stems (e.g. acquire -> acquir, explore -> explor, define -> defin)
  if (!strippedSuffix && w.length > 4 && w.endsWith('e') && !/[aeiou]e$/.test(w) && !w.endsWith('le')) {
    w = w.slice(0, -1);
  }

  // Collapse trailing doubled consonant (e.g. "runn" -> "run", "stopp" -> "stop")
  if (w.length >= 4 && w[w.length - 1] === w[w.length - 2] && !/[0-9aeiou]/.test(w[w.length - 1])) {
    w = w.slice(0, -1);
  }

  return w;
}


const SYNONYM_LOOKUP = new Map<string, Set<string>>();
for (const group of RAW_SYNONYM_GROUPS) {
  const stemmedSet = new Set(group.map((w) => stemWord(w)));
  for (const item of stemmedSet) {
    const existing = SYNONYM_LOOKUP.get(item);
    if (existing) {
      for (const s of stemmedSet) existing.add(s);
    } else {
      SYNONYM_LOOKUP.set(item, new Set(stemmedSet));
    }
  }
}

const LOW_SIGNAL_FRAMING_STEMS = new Set(LOW_SIGNAL_FRAMING_WORDS.map((w) => stemWord(w)));

function tokenizeRaw(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9.%+-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function tokenizeContentStems(text: string): string[] {
  const rawTokens = tokenizeRaw(text);
  const stems: string[] = [];
  for (const tok of rawTokens) {
    const clean = tok.replace(/^[.+-]+|[.+-]+$/g, '');
    if (!clean) continue;
    if (STOP_WORDS.has(clean)) continue;
    const stemmed = stemWord(clean);
    if (stemmed.length >= 2 || /^\d/.test(stemmed)) {
      stems.push(stemmed);
    }
  }
  return stems;
}

function extractNumbers(text: string): string[] {
  const matches = (text || '').match(/-?\d+(?:\.\d+)?%?/g);
  return matches ? matches.map((m) => m.toLowerCase()) : [];
}

function buildCharNgramVector(text: string): Record<string, number> {
  const cleaned = ` ${(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const vec: Record<string, number> = {};
  if (cleaned.length < 3) return vec;

  for (let i = 0; i <= cleaned.length - 3; i++) {
    const tri = cleaned.slice(i, i + 3);
    if (tri.trim().length < 2) continue;
    vec[tri] = (vec[tri] || 0) + 1;
  }

  // L2 normalize
  let normSq = 0;
  for (const val of Object.values(vec)) {
    normSq += val * val;
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (const key of Object.keys(vec)) {
      vec[key] /= norm;
    }
  }
  return vec;
}

function cosineSimilarity(a: Record<string, number>, b: Record<string, number>): number {
  let dot = 0;
  const keysA = Object.keys(a);
  if (keysA.length === 0 || Object.keys(b).length === 0) return 0;
  for (const k of keysA) {
    if (b[k]) {
      dot += a[k] * b[k];
    }
  }
  return Math.max(0, Math.min(1, dot));
}

function diceCharSimilarity(a: string, b: string): number {
  const s1 = a.toLowerCase().replace(/[^a-z0-9]/g, '');
  const s2 = b.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.length < 3 || s2.length < 3) return s1 === s2 ? 1 : 0;

  const bigrams1 = new Map<string, number>();
  for (let i = 0; i < s1.length - 1; i++) {
    const bg = s1.slice(i, i + 2);
    bigrams1.set(bg, (bigrams1.get(bg) || 0) + 1);
  }
  let overlap = 0;
  for (let i = 0; i < s2.length - 1; i++) {
    const bg = s2.slice(i, i + 2);
    const count = bigrams1.get(bg) || 0;
    if (count > 0) {
      overlap++;
      bigrams1.set(bg, count - 1);
    }
  }
  return (2 * overlap) / (s1.length - 1 + (s2.length - 1));
}

function computeCourseSignature(course: StudyCourse): string {
  const lessonsCount = course.gamifiedCourse?.lessons?.length || 0;
  const quizCount =
    (course.practiceQuiz?.length || 0) +
    (course.gamifiedCourse?.lessons || []).reduce((acc, l) => acc + (l.quizzes?.length || 0), 0);
  const conceptCount = course.keyConcepts?.length || 0;
  const pitfallCount = course.studyGuide?.commonPitfalls?.length || 0;
  return `${MODEL_VERSION}:${course.title.length}:${conceptCount}:${lessonsCount}:${quizCount}:${pitfallCount}`;
}

function extractChapterAcronyms(texts: string[]): Record<string, string[]> {
  const acronyms: Record<string, string[]> = {};
  const parenRegex = /([A-Za-z][A-Za-z0-9\s-]{3,55})\s*\(([A-Z]{2,8})\)/g;
  const reverseRegex = /\b([A-Z]{2,8})\s*\(([A-Za-z][A-Za-z0-9\s-]{3,55})\)/g;

  const registerPair = (abbr: string, phrase: string) => {
    const key = stemWord(abbr);
    const stems = tokenizeContentStems(phrase);
    if (!key || stems.length === 0) return;
    acronyms[key] = Array.from(new Set([...(acronyms[key] || []), ...stems]));
  };

  for (const txt of texts) {
    if (!txt) continue;
    let m: RegExpExecArray | null;
    parenRegex.lastIndex = 0;
    while ((m = parenRegex.exec(txt)) !== null) {
      registerPair(m[2], m[1]);
    }
    reverseRegex.lastIndex = 0;
    while ((m = reverseRegex.exec(txt)) !== null) {
      registerPair(m[1], m[2]);
    }
  }

  return acronyms;
}

export function trainChapterModel(course: StudyCourse): TrainedChapterModel {
  const signature = computeCourseSignature(course);
  const cachedMem = inMemoryModels.get(course.id);
  if (cachedMem && cachedMem.stats.signature === signature) {
    return cachedMem;
  }

  // Try loading persisted chapter model from localStorage first (instant, works offline)
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const savedRaw = window.localStorage.getItem(`${STORAGE_PREFIX}${course.id}`);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as TrainedChapterModel;
        if (parsed?.version === MODEL_VERSION && parsed?.stats?.signature === signature) {
          inMemoryModels.set(course.id, parsed);
          return parsed;
        }
      }
    } catch {
      // Ignore corrupt cache and retrain cleanly
    }
  }

  // Assemble the complete chapter-specific training corpus
  const corpusDocs: string[] = [];

  if (course.summary?.overview) {
    corpusDocs.push(course.summary.overview);
  }
  for (const sec of course.summary?.sectionSummaries || []) {
    corpusDocs.push(`${sec.heading}. ${sec.summary} ${sec.takeaway}`);
  }

  const concepts: TrainedConceptEntry[] = [];
  const rubrics: TrainedRubricEntry[] = [];

  for (const kc of course.keyConcepts || []) {
    const rubricText = Array.isArray(kc.rubricPoints) ? kc.rubricPoints.join(' ') : '';
    const fullText = `${kc.title}. ${kc.explanation} ${kc.intuition} ${kc.example} ${kc.formulaOrRule} ${rubricText}`;
    corpusDocs.push(fullText);
    concepts.push({
      title: kc.title,
      stems: Array.from(new Set(tokenizeContentStems(fullText))),
      charVec: buildCharNgramVector(fullText),
      rubricPoints: Array.isArray(kc.rubricPoints) ? kc.rubricPoints : undefined,
    });

    if (Array.isArray(kc.rubricPoints) && kc.rubricPoints.length > 0) {
      rubrics.push({
        topic: kc.title,
        topicStems: tokenizeContentStems(kc.title),
        combinedStems: Array.from(
          new Set(tokenizeContentStems(`${kc.title} ${kc.explanation} ${rubricText}`))
        ),
        requiredPoints: kc.rubricPoints.map((p) => cleanSnippet(p)).filter(Boolean),
        acceptedParaphrases: kc.intuition ? [cleanSnippet(kc.intuition)] : [],
      });
    }
  }

  for (const gr of course.studyGuide?.gradingRubrics || []) {
    const reqPts = (gr.requiredPoints || []).map((p) => cleanSnippet(p)).filter(Boolean);
    const para = (gr.acceptedParaphrases || []).map((p) => cleanSnippet(p)).filter(Boolean);
    if (!gr.topic && reqPts.length === 0) continue;
    corpusDocs.push(`${gr.topic}. ${reqPts.join(' ')} ${para.join(' ')}`);
    rubrics.push({
      topic: cleanSnippet(gr.topic),
      topicStems: tokenizeContentStems(gr.topic),
      combinedStems: Array.from(
        new Set(tokenizeContentStems(`${gr.topic} ${reqPts.join(' ')} ${para.join(' ')}`))
      ),
      requiredPoints: reqPts,
      acceptedParaphrases: para,
      missingHint: cleanSnippet(gr.missingHint || '') || undefined,
    });
  }

  for (const obj of course.studyGuide?.objectives || []) {
    corpusDocs.push(obj);
  }
  for (const ar of course.studyGuide?.activeRecallPrompts || []) {
    corpusDocs.push(`${ar.question} ${ar.modelAnswer}`);
  }

  const pitfalls: TrainedPitfallEntry[] = [];
  for (const pf of course.studyGuide?.commonPitfalls || []) {
    corpusDocs.push(`${pf.misconception} ${pf.correction}`);
    pitfalls.push({
      misconceptionStems: Array.from(new Set(tokenizeContentStems(pf.misconception))),
      correctionStems: Array.from(new Set(tokenizeContentStems(pf.correction))),
      misconceptionVec: buildCharNgramVector(pf.misconception),
      correctionVec: buildCharNgramVector(pf.correction),
    });
  }

  for (const pq of course.practiceQuiz || []) {
    const correctOpt = pq.options?.[pq.correctIndex] || '';
    const extraPts = [...(pq.keyPoints || []), ...(pq.acceptedParaphrases || [])].join(' ');
    corpusDocs.push(`${pq.question} ${correctOpt} ${pq.explanation} ${extraPts}`);
  }

  for (const lesson of course.gamifiedCourse?.lessons || []) {
    for (const slide of lesson.explanationSlides || []) {
      corpusDocs.push(`${slide.heading}. ${slide.body} ${slide.keyTakeaway} ${slide.mascotTip}`);
    }
    for (const q of lesson.quizzes || []) {
      const correctOpt = q.options?.[q.correctIndex] || '';
      corpusDocs.push(`${q.prompt} ${correctOpt} ${q.explanation}`);
    }
  }

  // Learn IDF weights across all documents in THIS chapter
  const docFreq: Record<string, number> = {};
  const coocRaw: Record<string, Record<string, number>> = {};

  for (const doc of corpusDocs) {
    const uniqueStems = Array.from(new Set(tokenizeContentStems(doc)));
    for (let i = 0; i < uniqueStems.length; i++) {
      const s1 = uniqueStems[i];
      docFreq[s1] = (docFreq[s1] || 0) + 1;

      if (!coocRaw[s1]) coocRaw[s1] = {};
      // Limit neighbor pairs per doc to avoid O(N^2) blowup on long summaries
      const limit = Math.min(uniqueStems.length, i + 18);
      for (let j = i + 1; j < limit; j++) {
        const s2 = uniqueStems[j];
        if (!coocRaw[s2]) coocRaw[s2] = {};
        coocRaw[s1][s2] = (coocRaw[s1][s2] || 0) + 1;
        coocRaw[s2][s1] = (coocRaw[s2][s1] || 0) + 1;
      }
    }
  }

  const totalDocs = Math.max(1, corpusDocs.length);
  const idf: Record<string, number> = {};
  for (const [stem, df] of Object.entries(docFreq)) {
    idf[stem] = Number((Math.log((totalDocs + 1) / (df + 1)) + 1).toFixed(3));
  }

  // Prune co-occurrence graph to top 8 strongest neighbors per stem (keeps model compact & fast)
  const cooccurrence: Record<string, Record<string, number>> = {};
  for (const [stem, neighbors] of Object.entries(coocRaw)) {
    const df1 = docFreq[stem] || 1;
    const ranked = Object.entries(neighbors)
      .map(([nb, count]) => {
        const df2 = docFreq[nb] || 1;
        const jaccard = count / (df1 + df2 - count + 1);
        return [nb, Number(jaccard.toFixed(3))] as const;
      })
      .filter(([, score]) => score >= 0.16)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    if (ranked.length > 0) {
      cooccurrence[stem] = Object.fromEntries(ranked);
    }
  }

  const acronyms = extractChapterAcronyms(corpusDocs);

  const model: TrainedChapterModel = {
    version: MODEL_VERSION,
    stats: {
      courseId: course.id,
      courseTitle: course.title,
      vocabularySize: Object.keys(idf).length,
      conceptCount: concepts.length,
      pitfallCount: pitfalls.length,
      trainingSamples: corpusDocs.length,
      acronymCount: Object.keys(acronyms).length,
      rubricCount: rubrics.length,
      trainedAt: Date.now(),
      signature,
    },
    idf,
    cooccurrence,
    acronyms,
    concepts,
    pitfalls,
    rubrics,
  };

  inMemoryModels.set(course.id, model);

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${course.id}`, JSON.stringify(model));
    } catch {
      // Storage quota full — in-memory model still works cleanly
    }
  }

  return model;
}

export function deleteChapterModel(courseId: string): void {
  inMemoryModels.delete(courseId);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${courseId}`);
      window.localStorage.removeItem(`${GENERATED_QS_PREFIX}${courseId}`);
      window.localStorage.removeItem(`${CUSTOM_QS_PREFIX}${courseId}`);
    } catch {
      // Ignore storage error
    }
  }
}

export function retrainChapterModel(course: StudyCourse): TrainedChapterModel {
  deleteChapterModel(course.id);
  return trainChapterModel(course);
}

export function loadGeneratedChapterQuestions(courseId: string): GeneratedClimbQuestion[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(`${GENERATED_QS_PREFIX}${courseId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGeneratedChapterQuestions(
  courseId: string,
  questions: GeneratedClimbQuestion[]
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(`${GENERATED_QS_PREFIX}${courseId}`, JSON.stringify(questions));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearGeneratedChapterQuestions(courseId: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(`${GENERATED_QS_PREFIX}${courseId}`);
  } catch {
    // Ignore storage error
  }
}

export function loadCustomChapterQuestions(courseId: string): GeneratedClimbQuestion[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(`${CUSTOM_QS_PREFIX}${courseId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomChapterQuestions(
  courseId: string,
  questions: GeneratedClimbQuestion[]
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(`${CUSTOM_QS_PREFIX}${courseId}`, JSON.stringify(questions));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCustomChapterQuestions(courseId: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(`${CUSTOM_QS_PREFIX}${courseId}`);
  } catch {
    // Ignore storage error
  }
}

function normalizeUploadedDifficulty(
  raw: unknown,
  fallback: GradingDifficulty
): GradingDifficulty {
  if (typeof raw !== 'string') return fallback;
  const low = raw.trim().toLowerCase();
  if (low === 'easy' || low === 'e' || low === '1') return 'easy';
  if (low === 'hard' || low === 'h' || low === '3') return 'hard';
  if (low === 'medium' || low === 'med' || low === 'm' || low === '2') return 'medium';
  return fallback;
}

function splitCsvRow(line: string, delimiter: ',' | '\t'): string[] {
  if (delimiter === '\t') {
    return line.split('\t').map((cell) => cell.trim().replace(/^"(.*)"$/, '$1'));
  }
  const cells: string[] = [];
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
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitTargetedSentences(text: string): string[] {
  if (!text) return [];
  const rawParts = text
    .split(/\n+|(?<=[.!?])\s+|\s*;\s+/)
    .map((s) => cleanSnippet(s).replace(/^[•\-*]\s+/, '').trim())
    .filter((s) => s.length >= 22);
  return rawParts;
}

function extractQuestionTarget(prompt: string): {
  subjectPhrase: string;
  subjectStems: string[];
  isDefinitional: boolean;
  isShortChoiceQuestion: boolean;
  hasRelationalCue: boolean;
} {
  const normalized = cleanSnippet(prompt).replace(/[?!.]+$/, '').trim();
  const isDefinitional =
    /^(what\s+(?:is|are|was|were)|define|explain|describe|state\s+the\s+(?:meaning|definition)\s+of|meaning\s+of|what\s+does\b|tell\s+me\s+about|write\s+(?:a\s+)?(?:short\s+)?note\s+on)\b/i.test(
      normalized
    );
  const isShortChoiceQuestion =
    /^(which|name|who|when|where|how\s+many|what\s+does\s+.+?\s+stand\s+for|full\s+form\s+of)\b/i.test(
      normalized
    ) && !isDefinitional;
  const hasRelationalCue =
    /\b(after|before|next|follow|follows|following|precede|preceding|except|not|least|false|incorrect|without|between|differ|difference|compare|contrast|first|last|step\s+\d+)\b/i.test(
      normalized
    );

  let subject = normalized
    .replace(
      /^(?:in\s+your\s+own\s+words,?\s*)?(?:what\s+(?:is|are|was|were)|define(?:\s+the\s+term)?|explain(?:\s+(?:what|how|why))?|describe(?:\s+the)?|state\s+the\s+(?:meaning|definition)\s+of|what\s+is\s+the\s+meaning\s+of|meaning\s+of|tell\s+me\s+about|write\s+(?:a\s+)?(?:short\s+)?note\s+on|how\s+does|how\s+do|why\s+is|why\s+are)\s+(?:a|an|the)?\s*/i,
      ''
    )
    .replace(
      /\s+(?:mean|work|works|important|used\s+for|in\s+detail|in\s+brief|with\s+(?:an?\s+)?example|in\s+this\s+chapter|in\s+your\s+own\s+words)$/i,
      ''
    )
    .trim();

  if (!subject || subject.length < 2) {
    subject = normalized;
  }

  return {
    subjectPhrase: subject.toLowerCase(),
    subjectStems: tokenizeContentStems(subject),
    isDefinitional,
    isShortChoiceQuestion,
    hasRelationalCue,
  };
}

export function inferAnswerAndDifficultyWithChapterModel(
  course: StudyCourse,
  model: TrainedChapterModel,
  promptRaw: string
): {
  expectedAnswer: string;
  explanation: string;
  difficulty: GradingDifficulty;
  matchedConceptTitle?: string;
  keyPoints?: string[];
  acceptedParaphrases?: string[];
} {
  const prompt = cleanSnippet(promptRaw);
  const promptStems = tokenizeContentStems(prompt);
  const promptVec = buildCharNgramVector(prompt);
  const targetInfo = extractQuestionTarget(prompt);

  const wantsIntuition = /\b(why|intuition|reason|cause|purpose|mechanism|behind)\b/i.test(prompt);
  const wantsExample = /\b(example|instance|illustrate|real[- ]world|application|apply|scenario)\b/i.test(
    prompt
  );
  const wantsFormula = /\b(formula|equation|rule|law|calculate|expression)\b/i.test(prompt);
  const wantsPitfall = /\b(misconception|mistake|trap|wrong|false|error|pitfall|confuse|myth)\b/i.test(
    prompt
  );
  const wantsSummary = /\b(summary|summarize|takeaway|main point|overview|overall|gist)\b/i.test(
    prompt
  );

  interface KnowledgePassage {
    titleText: string;
    searchText: string;
    answerText: string;
    explanationText: string;
    kind: 'def' | 'intuition' | 'example' | 'formula' | 'pitfall' | 'summary' | 'quiz' | 'overview';
    baseDifficulty: GradingDifficulty;
    conceptTitle?: string;
    isSentenceGranular?: boolean;
  }

  const passages: KnowledgePassage[] = [];

  for (const kc of course.keyConcepts || []) {
    const title = cleanSnippet(kc.title);
    const expl = cleanSnippet(kc.explanation);
    const intu = cleanSnippet(kc.intuition);
    const ex = cleanSnippet(kc.example);
    const form = cleanSnippet(kc.formulaOrRule);
    if (!title && !expl) continue;

    if (expl) {
      passages.push({
        titleText: title,
        searchText: `${title}. ${expl}`,
        answerText: expl,
        explanationText: intu || ex || expl,
        kind: 'def',
        baseDifficulty: 'easy',
        conceptTitle: title || undefined,
      });
      for (const sent of splitTargetedSentences(expl)) {
        passages.push({
          titleText: title,
          searchText: `${title}. ${sent}`,
          answerText: sent,
          explanationText: intu || ex || expl,
          kind: 'def',
          baseDifficulty: 'easy',
          conceptTitle: title || undefined,
          isSentenceGranular: true,
        });
      }
    }
    if (intu) {
      passages.push({
        titleText: title,
        searchText: `${title} why intuition ${intu} ${expl}`,
        answerText: intu,
        explanationText: expl || intu,
        kind: 'intuition',
        baseDifficulty: 'medium',
        conceptTitle: title || undefined,
      });
    }
    if (ex) {
      passages.push({
        titleText: title,
        searchText: `${title} example application ${ex} ${expl}`,
        answerText: ex,
        explanationText: expl || intu || ex,
        kind: 'example',
        baseDifficulty: 'medium',
        conceptTitle: title || undefined,
      });
    }
    if (form) {
      passages.push({
        titleText: title,
        searchText: `${title} formula rule equation ${form} ${expl}`,
        answerText: expl ? `${form} — ${expl}` : form,
        explanationText: intu || expl || form,
        kind: 'formula',
        baseDifficulty: 'hard',
        conceptTitle: title || undefined,
      });
    }
  }

  for (const sec of course.summary?.sectionSummaries || []) {
    const heading = cleanSnippet(sec.heading);
    const summary = cleanSnippet(sec.summary);
    const takeaway = cleanSnippet(sec.takeaway);
    if (takeaway) {
      passages.push({
        titleText: heading,
        searchText: `${heading}. ${takeaway} ${summary}`,
        answerText: takeaway,
        explanationText: summary || takeaway,
        kind: 'summary',
        baseDifficulty: 'easy',
        conceptTitle: heading || undefined,
      });
    }
    if (summary) {
      passages.push({
        titleText: heading,
        searchText: `${heading}. ${summary}`,
        answerText: summary,
        explanationText: takeaway || summary,
        kind: 'summary',
        baseDifficulty: 'medium',
        conceptTitle: heading || undefined,
      });
      for (const sent of splitTargetedSentences(summary)) {
        passages.push({
          titleText: heading,
          searchText: `${heading}. ${sent}`,
          answerText: sent,
          explanationText: takeaway || summary,
          kind: 'def',
          baseDifficulty: 'easy',
          conceptTitle: heading || undefined,
          isSentenceGranular: true,
        });
      }
    }
  }

  for (const pf of course.studyGuide?.commonPitfalls || []) {
    const mis = cleanSnippet(pf.misconception);
    const corr = cleanSnippet(pf.correction);
    if (!corr) continue;
    passages.push({
      titleText: mis,
      searchText: `misconception pitfall ${mis} ${corr}`,
      answerText: corr,
      explanationText: mis ? `Avoid misconception: "${mis}" — ${corr}` : corr,
      kind: 'pitfall',
      baseDifficulty: 'hard',
    });
  }

  for (const ar of course.studyGuide?.activeRecallPrompts || []) {
    const q = cleanSnippet(ar.question);
    const a = cleanSnippet(ar.modelAnswer);
    if (!a) continue;
    passages.push({
      titleText: q,
      searchText: `${q} ${a}`,
      answerText: a,
      explanationText: a,
      kind: 'def',
      baseDifficulty: 'medium',
    });
  }

  for (const lesson of course.gamifiedCourse?.lessons || []) {
    for (const slide of lesson.explanationSlides || []) {
      const heading = cleanSnippet(slide.heading);
      const body = cleanSnippet(slide.body);
      const takeaway = cleanSnippet(slide.keyTakeaway);
      if (takeaway) {
        passages.push({
          titleText: heading || lesson.title,
          searchText: `${lesson.title} ${heading} ${takeaway} ${body}`,
          answerText: takeaway,
          explanationText: body || takeaway,
          kind: 'summary',
          baseDifficulty: 'easy',
          conceptTitle: heading || lesson.title,
        });
      }
      if (body) {
        passages.push({
          titleText: heading || lesson.title,
          searchText: `${lesson.title} ${heading} ${body}`,
          answerText: body,
          explanationText: takeaway || body,
          kind: 'summary',
          baseDifficulty: 'medium',
          conceptTitle: heading || lesson.title,
        });
        for (const sent of splitTargetedSentences(body)) {
          passages.push({
            titleText: heading || lesson.title,
            searchText: `${heading} ${sent}`,
            answerText: sent,
            explanationText: takeaway || body,
            kind: 'def',
            baseDifficulty: 'easy',
            conceptTitle: heading || lesson.title,
            isSentenceGranular: true,
          });
        }
      }
    }

    for (const q of lesson.quizzes || []) {
      const qPrompt = cleanSnippet(q.prompt);
      const correctOpt = cleanSnippet(q.options?.[q.correctIndex] || '');
      const expl = cleanSnippet(q.explanation || '');
      if (!correctOpt && !expl) continue;

      const mcqHasRelationalCue =
        /\b(after|before|next|follow|follows|following|precede|preceding|except|not|least|false|incorrect|without|first|last)\b/i.test(
          qPrompt
        );
      const isTrivialChoice = /^(all|both|none)\s+of\s+(the\s+)?above$/i.test(correctOpt);
      const optWords = correctOpt ? correctOpt.split(/\s+/).filter(Boolean).length : 0;

      // Always index quiz explanations as standalone declarative sentences so definitions inside explanations are searchable
      for (const sent of splitTargetedSentences(expl)) {
        passages.push({
          titleText: lesson.title,
          searchText: `${lesson.title} ${sent}`,
          answerText: sent,
          explanationText: expl,
          kind: 'def',
          baseDifficulty: 'easy',
          conceptTitle: lesson.title,
          isSentenceGranular: true,
        });
      }

      // Guard against relational/sequence MCQ traps (e.g. "Which stage comes after Data Acquisition?" -> "Data Exploration")
      if (isTrivialChoice || (mcqHasRelationalCue && !targetInfo.hasRelationalCue)) {
        continue;
      }

      const preferFullExpl = !targetInfo.isShortChoiceQuestion && optWords <= 4 && expl.length >= 24;
      const chosenAnswer = preferFullExpl ? expl : correctOpt || expl;
      if (!chosenAnswer) continue;

      passages.push({
        titleText: qPrompt,
        searchText: `${qPrompt} ${chosenAnswer} ${expl}`,
        answerText: chosenAnswer,
        explanationText: expl || chosenAnswer,
        kind: 'quiz',
        baseDifficulty: lesson.type === 'boss' ? 'hard' : 'medium',
        conceptTitle: lesson.title,
      });
    }
  }

  for (const pq of course.practiceQuiz || []) {
    const qPrompt = cleanSnippet(pq.question);
    const correctOpt = cleanSnippet(pq.options?.[pq.correctIndex] || '');
    const expl = cleanSnippet(pq.explanation || '');
    if (!correctOpt && !expl) continue;

    const mcqHasRelationalCue =
      /\b(after|before|next|follow|follows|following|precede|preceding|except|not|least|false|incorrect|without|first|last)\b/i.test(
        qPrompt
      );
    const isTrivialChoice = /^(all|both|none)\s+of\s+(the\s+)?above$/i.test(correctOpt);
    const optWords = correctOpt ? correctOpt.split(/\s+/).filter(Boolean).length : 0;

    for (const sent of splitTargetedSentences(expl)) {
      passages.push({
        titleText: course.title,
        searchText: sent,
        answerText: sent,
        explanationText: expl,
        kind: 'def',
        baseDifficulty: 'easy',
        isSentenceGranular: true,
      });
    }

    if (isTrivialChoice || (mcqHasRelationalCue && !targetInfo.hasRelationalCue)) {
      continue;
    }

    const preferFullExpl = !targetInfo.isShortChoiceQuestion && optWords <= 4 && expl.length >= 24;
    const chosenAnswer = preferFullExpl ? expl : correctOpt || expl;
    if (!chosenAnswer) continue;

    passages.push({
      titleText: qPrompt,
      searchText: `${qPrompt} ${chosenAnswer} ${expl}`,
      answerText: chosenAnswer,
      explanationText: expl || chosenAnswer,
      kind: 'quiz',
      baseDifficulty: pq.difficulty === 'easy' || pq.difficulty === 'hard' ? pq.difficulty : 'medium',
    });
  }

  if (course.summary?.overview) {
    for (const sent of splitTargetedSentences(course.summary.overview)) {
      passages.push({
        titleText: course.title,
        searchText: `${course.title} ${sent}`,
        answerText: sent,
        explanationText: sent,
        kind: 'overview',
        baseDifficulty: 'medium',
      });
    }
  }

  let bestPassage: KnowledgePassage | null = null;
  let bestScore = -1;

  const escapedSubject =
    targetInfo.subjectPhrase.length >= 3 ? escapeRegExp(targetInfo.subjectPhrase) : '';
  const defClauseRegex = escapedSubject
    ? new RegExp(
        `\\b${escapedSubject}\\b.{0,24}\\b(is|are|was|were|refers|means|involves|involve|collects|gathers|acquires|process|stage|step|phase|method|technique|used to|helps|allows|consists|focuses|captures)\\b|[:\\-—]\\s*`,
        'i'
      )
    : null;
  const temporalBypassRegex = escapedSubject
    ? new RegExp(
        `^(after|before|once|following|prior to|next after)\\b.{0,40}\\b(${targetInfo.subjectStems
          .map(escapeRegExp)
          .join('|')})`,
        'i'
      )
    : null;

  for (const cand of passages) {
    const candStems = tokenizeContentStems(cand.searchText);
    const answerStems = tokenizeContentStems(cand.answerText);
    const titleStems = tokenizeContentStems(cand.titleText);
    const stemSim =
      promptStems.length > 0 ? computeStemRecall(promptStems, candStems, model) : 0;
    const titleMatch =
      titleStems.length > 0 && promptStems.length > 0
        ? computeStemRecall(titleStems, promptStems, model)
        : 0;
    const charSim = cosineSimilarity(promptVec, buildCharNgramVector(cand.searchText));

    let intentBoost = 0;
    if (wantsIntuition && cand.kind === 'intuition') intentBoost += 0.16;
    if (wantsExample && cand.kind === 'example') intentBoost += 0.16;
    if (wantsFormula && cand.kind === 'formula') intentBoost += 0.18;
    if (wantsPitfall && cand.kind === 'pitfall') intentBoost += 0.18;
    if (wantsSummary && cand.kind === 'summary') intentBoost += 0.12;
    if (targetInfo.isDefinitional && (cand.kind === 'def' || cand.kind === 'summary')) {
      intentBoost += 0.08;
    }

    // Subject-targeted definitional ranking (prevents sibling/next-stage confusion)
    let subjectBoost = 0;
    if (targetInfo.subjectStems.length > 0) {
      const answerSubjectRecall = computeStemRecall(targetInfo.subjectStems, answerStems, model);
      const titleSubjectRecall = computeStemRecall(targetInfo.subjectStems, titleStems, model);
      const lowerAnswer = cand.answerText.toLowerCase();
      const lowerTitle = cand.titleText.toLowerCase();

      if (escapedSubject && lowerTitle.includes(targetInfo.subjectPhrase)) {
        subjectBoost += 0.32;
      } else if (titleSubjectRecall >= 0.85 && cand.kind !== 'quiz') {
        subjectBoost += 0.24;
      }

      if (targetInfo.isDefinitional) {
        if (escapedSubject && lowerAnswer.includes(targetInfo.subjectPhrase)) {
          subjectBoost += 0.22;
          if (defClauseRegex && defClauseRegex.test(cand.answerText)) {
            subjectBoost += 0.34;
          }
          if (
            lowerAnswer.startsWith(targetInfo.subjectPhrase) ||
            lowerAnswer.startsWith(`the ${targetInfo.subjectPhrase}`) ||
            lowerAnswer.startsWith(`in ${targetInfo.subjectPhrase}`)
          ) {
            subjectBoost += 0.18;
          }
        } else if (answerSubjectRecall >= 0.85) {
          subjectBoost += 0.16;
        }

        // Strongly penalize sentences that begin with "After <subject>, ..." (they describe the NEXT step, not <subject>!)
        if (
          temporalBypassRegex &&
          targetInfo.subjectStems.length > 0 &&
          temporalBypassRegex.test(cand.answerText)
        ) {
          subjectBoost -= 0.45;
        }

        // Strongly penalize bare 1-3 word MCQ labels when a full definition/explanation was asked
        const ansWordCount = cand.answerText.split(/\s+/).filter(Boolean).length;
        if (cand.kind === 'quiz' && ansWordCount <= 4) {
          subjectBoost -= 0.45;
        }
      }
    }

    // Slight bonus for concise single-sentence definitions when matching a focused question
    const granularityBonus =
      cand.isSentenceGranular && targetInfo.isDefinitional && targetInfo.subjectStems.length > 0
        ? 0.05
        : 0;

    const titleBonus = titleMatch >= 0.5 ? 0.2 * titleMatch : 0;
    const totalScore =
      0.46 * stemSim +
      0.14 * titleMatch +
      0.2 * charSim +
      titleBonus +
      intentBoost +
      subjectBoost +
      granularityBonus;

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestPassage = cand;
    }
  }

  let expectedAnswer = '';
  let explanation = '';
  let matchedConceptTitle: string | undefined;

  if (bestPassage && bestScore >= 0.14) {
    expectedAnswer = bestPassage.answerText;
    explanation = bestPassage.explanationText || bestPassage.answerText;
    matchedConceptTitle = bestPassage.conceptTitle;
  } else {
    const fallbackConcept = (course.keyConcepts || []).find((c) => cleanSnippet(c.explanation));
    const fallbackOverview = cleanSnippet(course.summary?.overview || '');
    const fallbackSnippet =
      fallbackConcept?.explanation ||
      fallbackOverview ||
      `Applies the core concepts from "${course.title}".`;
    expectedAnswer = cleanSnippet(fallbackSnippet);
    explanation = expectedAnswer;
    matchedConceptTitle = fallbackConcept?.title;
  }

  // Automatic difficulty classification from question depth & answer scope
  const promptWords = prompt.split(/\s+/).filter(Boolean).length;
  const answerWords = expectedAnswer.split(/\s+/).filter(Boolean).length;

  let difficulty: GradingDifficulty = 'medium';
  if (
    wantsPitfall ||
    wantsFormula ||
    /\b(compare|contrast|prove|derive|evaluate|analyze|relationship|synthesize|trade[- ]?off|always|never)\b/i.test(
      prompt
    ) ||
    promptWords >= 18 ||
    (bestPassage && bestPassage.baseDifficulty === 'hard' && bestScore >= 0.24)
  ) {
    difficulty = 'hard';
  } else if (
    /^(what is|what are|define|name|identify|list|state|who|when|which)\b/i.test(prompt) &&
    promptWords <= 12 &&
    answerWords <= 28
  ) {
    difficulty = 'easy';
  } else if (bestPassage && bestScore >= 0.24) {
    difficulty = bestPassage.baseDifficulty;
  }

  const rubricFields = findRubricFieldsForConcept(model, matchedConceptTitle);

  return {
    expectedAnswer,
    explanation,
    difficulty,
    matchedConceptTitle,
    keyPoints: rubricFields?.requiredPoints,
    acceptedParaphrases: rubricFields?.acceptedParaphrases,
  };
}

function findRubricFieldsForConcept(
  model: TrainedChapterModel,
  conceptTitle?: string
): { requiredPoints?: string[]; acceptedParaphrases?: string[] } | undefined {
  if (!conceptTitle) return undefined;
  const lower = conceptTitle.toLowerCase();
  const matchedConcept = model.concepts.find((c) => c.title.toLowerCase() === lower);
  const matchedRubric = model.rubrics.find((r) => r.topic.toLowerCase() === lower);
  const reqPts = Array.from(
    new Set([
      ...(matchedConcept?.rubricPoints || []),
      ...(matchedRubric?.requiredPoints || []),
    ])
  ).slice(0, 6);
  const paras = (matchedRubric?.acceptedParaphrases || []).slice(0, 4);
  if (reqPts.length === 0 && paras.length === 0) return undefined;
  return {
    requiredPoints: reqPts.length > 0 ? reqPts : undefined,
    acceptedParaphrases: paras.length > 0 ? paras : undefined,
  };
}

export async function inferAnswerAndDifficultyWithChapterModelAsync(
  course: StudyCourse,
  model: TrainedChapterModel,
  promptRaw: string
): Promise<{
  expectedAnswer: string;
  explanation: string;
  difficulty: GradingDifficulty;
  matchedConceptTitle?: string;
  keyPoints?: string[];
  acceptedParaphrases?: string[];
}> {
  const base = inferAnswerAndDifficultyWithChapterModel(course, model, promptRaw);
  const prompt = cleanSnippet(promptRaw);
  if (!prompt || prompt.length < 4) return base;

  const targetInfo = extractQuestionTarget(prompt);
  const candidates: Array<{
    title: string;
    answerText: string;
    explanationText: string;
    conceptTitle?: string;
    difficulty: GradingDifficulty;
  }> = [];

  for (const kc of course.keyConcepts || []) {
    const title = cleanSnippet(kc.title);
    const expl = cleanSnippet(kc.explanation);
    if (expl) {
      candidates.push({
        title,
        answerText: expl,
        explanationText: cleanSnippet(kc.intuition || kc.example || expl),
        conceptTitle: title || undefined,
        difficulty: 'easy',
      });
      for (const sent of splitTargetedSentences(expl)) {
        candidates.push({
          title,
          answerText: sent,
          explanationText: cleanSnippet(kc.intuition || expl),
          conceptTitle: title || undefined,
          difficulty: 'easy',
        });
      }
    }
  }
  for (const sec of course.summary?.sectionSummaries || []) {
    for (const sent of splitTargetedSentences(sec.summary || '')) {
      candidates.push({
        title: cleanSnippet(sec.heading),
        answerText: sent,
        explanationText: cleanSnippet(sec.takeaway || sec.summary),
        conceptTitle: cleanSnippet(sec.heading) || undefined,
        difficulty: 'medium',
      });
    }
  }
  for (const lesson of course.gamifiedCourse?.lessons || []) {
    for (const slide of lesson.explanationSlides || []) {
      for (const sent of splitTargetedSentences(slide.body || '')) {
        candidates.push({
          title: cleanSnippet(slide.heading || lesson.title),
          answerText: sent,
          explanationText: cleanSnippet(slide.keyTakeaway || slide.body),
          conceptTitle: cleanSnippet(slide.heading || lesson.title),
          difficulty: 'easy',
        });
      }
    }
  }

  if (candidates.length === 0) return base;

  // Keep up to top 18 lexical candidates + base answer to keep neural embedding snappy
  const promptStems = tokenizeContentStems(prompt);
  const scoredPool = candidates
    .map((c) => {
      const s = computeStemRecall(promptStems, tokenizeContentStems(`${c.title} ${c.answerText}`), model);
      return { c, lexScore: s };
    })
    .sort((a, b) => b.lexScore - a.lexScore)
    .slice(0, 18);

  const textsToEmbed = [
    prompt,
    `${base.matchedConceptTitle || course.title}: ${base.expectedAnswer}`,
    ...scoredPool.map((item) => `${item.c.title}: ${item.c.answerText}`),
  ];

  const embeddings = await embedTextsLocal(textsToEmbed);
  const promptVec = embeddings[0];
  if (!promptVec) return base;

  const baseNeuralSim = cosineSimilarityFloat32(promptVec, embeddings[1]);
  let bestCandidate: (typeof scoredPool)[number] | null = null;
  let bestCombined = baseNeuralSim * 0.55 + 0.35;

  for (let idx = 0; idx < scoredPool.length; idx++) {
    const item = scoredPool[idx];
    const emb = embeddings[idx + 2];
    const neuralSim = cosineSimilarityFloat32(promptVec, emb);
    const lowerAns = item.c.answerText.toLowerCase();
    const isTemporalBypass =
      targetInfo.isDefinitional &&
      /^(after|before|once|following|prior to)\b/i.test(lowerAns) &&
      targetInfo.subjectStems.some((st) => lowerAns.slice(0, 50).includes(st));
    const bonus =
      (targetInfo.subjectPhrase.length >= 3 &&
      item.c.title.toLowerCase().includes(targetInfo.subjectPhrase)
        ? 0.14
        : 0) - (isTemporalBypass ? 0.35 : 0);

    const combined = 0.58 * neuralSim + 0.42 * item.lexScore + bonus;
    if (combined > bestCombined && combined >= 0.75 && neuralSim >= 0.62) {
      bestCombined = combined;
      bestCandidate = item;
    }
  }

  if (bestCandidate && bestCandidate.c.answerText !== base.expectedAnswer) {
    const chosen = bestCandidate.c;
    const promptWords = prompt.split(/\s+/).filter(Boolean).length;
    const answerWords = chosen.answerText.split(/\s+/).filter(Boolean).length;
    const difficulty: GradingDifficulty =
      targetInfo.isDefinitional && promptWords <= 12 && answerWords <= 28
        ? 'easy'
        : base.difficulty;
    const chosenConcept = chosen.conceptTitle || base.matchedConceptTitle;
    const rubricFields = findRubricFieldsForConcept(model, chosenConcept);
    return {
      expectedAnswer: chosen.answerText,
      explanation: chosen.explanationText || chosen.answerText,
      difficulty,
      matchedConceptTitle: chosenConcept,
      keyPoints: rubricFields?.requiredPoints || base.keyPoints,
      acceptedParaphrases: rubricFields?.acceptedParaphrases || base.acceptedParaphrases,
    };
  }

  // If base matched no concept but user enabled Full Local Mini-LLM in browser, synthesize answer with local LLM
  if (isLocalMiniLlmEnabled() && prompt.length >= 8) {
    try {
      const generated = await generateWithLocalMiniLlm(
        `Chapter "${course.title}". Define "${prompt}" in 1 short sentence.`,
        { maxNewTokens: 28, temperature: 0, timeoutMs: 2600, nonBlockingWarmup: true }
      );
      if (generated && generated.length >= 10) {
        let cleanAns = generated
          .replace(/^(here is|sure|based on|the answer is|data acquisition is|data exploration is)\b[^:.\n]*[:.]?\s*/i, '')
          .trim();
          if (cleanAns.length < 10) cleanAns = generated;
          cleanAns = cleanAns.charAt(0).toUpperCase() + cleanAns.slice(1);
        return {
          expectedAnswer: cleanAns,
          explanation: cleanAns,
          difficulty: base.difficulty,
          matchedConceptTitle: `Local LLM · ${course.title}`,
        };
      }
    } catch {
      // fallback to base
    }
  }

  return base;
}

export function parseUploadedClimbQuestions(
  rawText: string,
  course?: StudyCourse,
  model?: TrainedChapterModel,
  fileName?: string
): { questions: GeneratedClimbQuestion[]; skippedCount: number } {
  const text = (rawText || '').replace(/^\uFEFF/, '').trim();
  if (!text) return { questions: [], skippedCount: 0 };

  const timestamp = Date.now();
  const results: GeneratedClimbQuestion[] = [];
  let skippedCount = 0;

  const pushQuestion = (
    promptRaw: unknown,
    answerRaw?: unknown,
    explanationRaw?: unknown,
    difficultyRaw?: unknown
  ) => {
    const prompt = cleanSnippet(
      typeof promptRaw === 'string' ? promptRaw : String(promptRaw ?? '')
    )
      .replace(/^[-*•]\s+/, '')
      .replace(/^\d+[.)]\s+/, '')
      .replace(/^(?:q|question)\s*[:.)-]\s+/i, '')
      .trim();

    if (!prompt || prompt.length < 3) {
      skippedCount++;
      return;
    }

    const explicitAnswer = cleanSnippet(
      typeof answerRaw === 'string' ? answerRaw : String(answerRaw ?? '')
    );
    const explicitExpl = cleanSnippet(
      typeof explanationRaw === 'string' ? explanationRaw : String(explanationRaw ?? '')
    );

    const inferred =
      course && model
        ? inferAnswerAndDifficultyWithChapterModel(course, model, prompt)
        : null;

    const expectedAnswer = explicitAnswer || inferred?.expectedAnswer || '';
    if (!expectedAnswer) {
      skippedCount++;
      return;
    }

    const difficulty: GradingDifficulty =
      typeof difficultyRaw === 'string' && /^(easy|medium|hard|e|m|h|1|2|3)$/i.test(difficultyRaw.trim())
        ? normalizeUploadedDifficulty(difficultyRaw, inferred?.difficulty || 'medium')
        : inferred?.difficulty || 'medium';

    results.push({
      uid: `custom_${timestamp}_${results.length}`,
      prompt,
      expectedAnswer,
      explanation: explicitExpl || inferred?.explanation || expectedAnswer,
      sourceLabel: inferred?.matchedConceptTitle
        ? `My Question · AI Matched: ${inferred.matchedConceptTitle}`
        : 'My Question · Chapter AI Answered',
      campOrder: results.length + 1,
      difficulty,
      keyPoints: inferred?.keyPoints,
      acceptedParaphrases: inferred?.acceptedParaphrases,
    });
  };

  // 1. JSON array of strings or objects, or { questions: [...] }
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.questions)
        ? parsed.questions
        : Array.isArray(parsed?.items)
        ? parsed.items
        : null;
      if (list) {
        for (const item of list) {
          if (typeof item === 'string') {
            pushQuestion(item);
            continue;
          }
          if (!item || typeof item !== 'object') {
            skippedCount++;
            continue;
          }
          const rec = item as Record<string, unknown>;
          const prompt = rec.prompt ?? rec.question ?? rec.q ?? rec.term ?? '';
          let answer =
            rec.expectedAnswer ??
            rec.answer ??
            rec.modelAnswer ??
            rec.a ??
            rec.definition ??
            '';
          if (
            !answer &&
            Array.isArray(rec.options) &&
            typeof rec.correctIndex === 'number'
          ) {
            answer = rec.options[rec.correctIndex] ?? '';
          }
          const explanation = rec.explanation ?? rec.reason ?? rec.note ?? '';
          const difficulty = rec.difficulty ?? rec.level;
          pushQuestion(prompt, answer, explanation, difficulty);
        }
        return { questions: results, skippedCount };
      }
    } catch {
      // Fall through to text/CSV parsing if not valid JSON
    }
  }

  // 2. Q:/A: labeled blocks (supports question-only Q: blocks too!)
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const hasExplicitQaAnswers =
    lines.some((l) => /^\s*(q|question)\s*[:.)-]/i.test(l)) &&
    lines.some((l) => /^\s*(a|ans|answer)\s*[:.)-]/i.test(l));

  if (hasExplicitQaAnswers) {
    let curQ = '';
    let curA = '';
    let curE = '';
    let curD = '';
    let activeField: 'q' | 'a' | 'e' | null = null;

    const flush = () => {
      if (curQ) {
        pushQuestion(curQ, curA, curE, curD);
      }
      curQ = '';
      curA = '';
      curE = '';
      curD = '';
      activeField = null;
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        if (curQ) flush();
        continue;
      }
      const qMatch = line.match(/^(?:\d+[.)]\s*)?(?:q|question)\s*[:.)-]\s*(.+)$/i);
      if (qMatch) {
        if (curQ) flush();
        curQ = qMatch[1];
        activeField = 'q';
        continue;
      }
      const aMatch = line.match(/^(?:a|ans|answer)\s*[:.)-]\s*(.+)$/i);
      if (aMatch) {
        curA = aMatch[1];
        activeField = 'a';
        continue;
      }
      const eMatch = line.match(/^(?:e|exp|explanation|why|note)\s*[:.)-]\s*(.+)$/i);
      if (eMatch) {
        curE = eMatch[1];
        activeField = 'e';
        continue;
      }
      const dMatch = line.match(/^(?:d|diff|difficulty)\s*[:.)-]\s*(.+)$/i);
      if (dMatch) {
        curD = dMatch[1];
        activeField = null;
        continue;
      }
      if (activeField === 'q') curQ = `${curQ} ${line}`;
      else if (activeField === 'a') curA = `${curA} ${line}`;
      else if (activeField === 'e') curE = `${curE} ${line}`;
    }
    flush();
    return { questions: results, skippedCount };
  }

  // 3. Explicit delimited lines: pipe (|), double-colon (::), arrow (->), tab, or true CSV file
  const nonEmptyLines = lines.map((l) => l.trim()).filter(Boolean);
  const looksLikePipe = nonEmptyLines.some(
    (l) => l.includes('|') || l.includes('::') || l.includes('->')
  );
  const looksLikeTab = nonEmptyLines.some((l) => l.includes('\t'));
  const firstLine = nonEmptyLines[0] || '';
  const hasCsvHeader = /^\s*"?(q|question|prompt)"?\s*,/i.test(firstLine);
  const isCsvExt = Boolean(fileName && /\.(csv)$/i.test(fileName));
  const looksLikeCsv =
    !looksLikePipe &&
    !looksLikeTab &&
    (hasCsvHeader || (isCsvExt && nonEmptyLines.every((l) => l.includes(','))));

  if (looksLikePipe) {
    for (const line of nonEmptyLines) {
      if (/^question\s*(\||::|->)\s*answer/i.test(line)) continue;
      const parts = line.includes('|')
        ? line.split('|')
        : line.includes('::')
        ? line.split('::')
        : line.split('->');
      if (parts.length >= 2) {
        const diffIdx = parts.findIndex(
          (p, i) => i >= 2 && /^(easy|medium|hard)$/i.test(p.trim())
        );
        const diff = diffIdx >= 0 ? parts[diffIdx] : undefined;
        const expParts = parts.slice(2).filter((_, idx) => idx + 2 !== diffIdx);
        pushQuestion(parts[0], parts[1], expParts.join(' '), diff);
      } else {
        pushQuestion(parts[0]);
      }
    }
    return { questions: results, skippedCount };
  }

  if (looksLikeTab || looksLikeCsv) {
    const delim: '\t' | ',' = looksLikeTab ? '\t' : ',';
    nonEmptyLines.forEach((line, idx) => {
      const cells = splitCsvRow(line, delim);
      if (
        idx === 0 &&
        cells.length >= 1 &&
        /^(q|question|prompt)$/i.test(cells[0])
      ) {
        return;
      }
      const answerCell = cells.length >= 2 ? cells[1] : '';
      const diffCell = cells[2] && /^(easy|medium|hard)$/i.test(cells[2]) ? cells[2] : cells[3];
      const expCell = cells[2] && !/^(easy|medium|hard)$/i.test(cells[2]) ? cells[2] : cells[3];
      pushQuestion(cells[0], answerCell, expCell, diffCell);
    });
    return { questions: results, skippedCount };
  }

  // 4. Question-only lines! (One question per line, numbered list, bullet list, or Q: prefixes)
  // Trained Chapter AI automatically synthesizes each answer, explanation, and difficulty.
  for (const line of nonEmptyLines) {
    if (/^(questions?|prompts?)\s*:?$/i.test(line)) continue;
    pushQuestion(line);
  }

  return { questions: results, skippedCount };
}

export function refreshAiAnsweredCustomQuestions(
  course: StudyCourse,
  model: TrainedChapterModel,
  questions: GeneratedClimbQuestion[]
): { questions: GeneratedClimbQuestion[]; updatedCount: number } {
  if (!Array.isArray(questions) || questions.length === 0) {
    return { questions, updatedCount: 0 };
  }

  let updatedCount = 0;
  const refreshed = questions.map((q) => {
    const isAiAnswered =
      q.sourceLabel === 'My Question · Chapter AI Answered' ||
      q.sourceLabel.startsWith('My Question · AI Matched:');
    if (!isAiAnswered) return q;

    const inferred = inferAnswerAndDifficultyWithChapterModel(course, model, q.prompt);
    const nextSourceLabel = inferred.matchedConceptTitle
      ? `My Question · AI Matched: ${inferred.matchedConceptTitle}`
      : 'My Question · Chapter AI Answered';

    if (
      inferred.expectedAnswer !== q.expectedAnswer ||
      inferred.explanation !== q.explanation ||
      inferred.difficulty !== q.difficulty ||
      nextSourceLabel !== q.sourceLabel
    ) {
      updatedCount++;
      return {
        ...q,
        expectedAnswer: inferred.expectedAnswer,
        explanation: inferred.explanation,
        difficulty: inferred.difficulty,
        sourceLabel: nextSourceLabel,
      };
    }
    return q;
  });

  if (updatedCount > 0) {
    saveCustomChapterQuestions(course.id, refreshed);
  }

  return { questions: refreshed, updatedCount };
}

export async function refreshAiAnsweredCustomQuestionsAsync(
  course: StudyCourse,
  model: TrainedChapterModel,
  questions: GeneratedClimbQuestion[]
): Promise<{ questions: GeneratedClimbQuestion[]; updatedCount: number }> {
  if (!Array.isArray(questions) || questions.length === 0) {
    return { questions, updatedCount: 0 };
  }

  let updatedCount = 0;
  const refreshed: GeneratedClimbQuestion[] = [];
  for (const q of questions) {
    const isAiAnswered =
      q.sourceLabel === 'My Question · Chapter AI Answered' ||
      q.sourceLabel.startsWith('My Question · AI Matched:');
    if (!isAiAnswered) {
      refreshed.push(q);
      continue;
    }

    const inferred = await inferAnswerAndDifficultyWithChapterModelAsync(course, model, q.prompt);
    const nextSourceLabel = inferred.matchedConceptTitle
      ? `My Question · AI Matched: ${inferred.matchedConceptTitle}`
      : 'My Question · Chapter AI Answered';

    if (
      inferred.expectedAnswer !== q.expectedAnswer ||
      inferred.explanation !== q.explanation ||
      inferred.difficulty !== q.difficulty ||
      nextSourceLabel !== q.sourceLabel ||
      (!q.keyPoints && inferred.keyPoints) ||
      (!q.acceptedParaphrases && inferred.acceptedParaphrases)
    ) {
      updatedCount++;
      refreshed.push({
        ...q,
        expectedAnswer: inferred.expectedAnswer,
        explanation: inferred.explanation,
        difficulty: inferred.difficulty,
        sourceLabel: nextSourceLabel,
        keyPoints: q.keyPoints || inferred.keyPoints,
        acceptedParaphrases: q.acceptedParaphrases || inferred.acceptedParaphrases,
      });
    } else {
      refreshed.push(q);
    }
  }

  if (updatedCount > 0) {
    saveCustomChapterQuestions(course.id, refreshed);
  }

  return { questions: refreshed, updatedCount };
}

export async function parseUploadedClimbQuestionsAsync(
  rawText: string,
  course?: StudyCourse,
  model?: TrainedChapterModel,
  fileName?: string
): Promise<{ questions: GeneratedClimbQuestion[]; skippedCount: number }> {
  const parsed = parseUploadedClimbQuestions(rawText, course, model, fileName);
  if (!course || !model || parsed.questions.length === 0) {
    return parsed;
  }

  const upgraded: GeneratedClimbQuestion[] = [];
  for (const q of parsed.questions) {
    const isAiAnswered =
      q.sourceLabel === 'My Question · Chapter AI Answered' ||
      q.sourceLabel.startsWith('My Question · AI Matched:');
    if (!isAiAnswered) {
      upgraded.push(q);
      continue;
    }
    const inferred = await inferAnswerAndDifficultyWithChapterModelAsync(course, model, q.prompt);
    const nextSourceLabel = inferred.matchedConceptTitle
      ? `My Question · AI Matched: ${inferred.matchedConceptTitle}`
      : 'My Question · Chapter AI Answered';
    upgraded.push({
      ...q,
      expectedAnswer: inferred.expectedAnswer,
      explanation: inferred.explanation,
      difficulty: inferred.difficulty,
      sourceLabel: nextSourceLabel,
      keyPoints: q.keyPoints || inferred.keyPoints,
      acceptedParaphrases: q.acceptedParaphrases || inferred.acceptedParaphrases,
    });
  }
  return { questions: upgraded, skippedCount: parsed.skippedCount };
}

function cleanSnippet(text: string): string {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function cleanCourseTopicTitle(title: string): string {
  const cleaned = cleanSnippet(title);
  if (!cleaned) return 'this topic';
  const stripped = cleaned
    .replace(
      /^(?:(?:part|unit|module|section|chapter|lesson|topic|theme)\s*[a-z0-9ivx.\-]*\s*[:\-–—]\s*)+/i,
      ''
    )
    .trim();
  return stripped.length >= 3 ? stripped : cleaned;
}

const GENERIC_WRAPPER_RE =
  /^(?:overview|summary|introduction|intro|conclusion|recap|takeaway|key takeaway|key takeaways|highlights|objectives|learning objectives|background|context|discussion|analysis|key points|important points|wrap[\s-]?up|review|pitfalls|common pitfalls|common mistakes|case study|activity|example|examples|exercise|exercises|practice|further reading|notes|study notes|core idea|core ideas|main idea|main points|quick check|concept check)(?:\s*\d+[a-z0-9.\-]*)?$/i;

const STRUCTURAL_LABEL_RE =
  /^(?:section|part|unit|chapter|lesson|camp|slide|module|topic|step|stage|phase|activity|figure|table|box|example)\s*[a-z0-9ivx.\-]*(?:\s*[:\-–—].*)?$/i;

const DANGLING_ASPECT_RE =
  /^(?:advantages|disadvantages|advantages and disadvantages|pros and cons|merits|demerits|merits and demerits|uses|applications|real[\s-]?world applications|properties|characteristics|features|types|kinds|classification|importance|significance|role|purpose|benefits|limitations|drawbacks|causes|effects|causes and effects|working|mechanism|process|steps|stages|structure|function|functions|components|elements|factors|comparison|difference|differences|rules|formula|formulas|principle|principles|concept|concepts)$/i;

const PRONOUN_PREFIX_RE =
  /^(?:it|its|they|them|their|theirs|this|that|these|those|such|above|below|the above|the following|the same|the former|the latter)\b/i;

function isGenericOrPointerTitle(raw: string): boolean {
  const s = cleanSnippet(raw).replace(/^["']|["']$/g, '');
  if (!s || s.length < 3) return true;
  if (GENERIC_WRAPPER_RE.test(s)) return true;
  if (STRUCTURAL_LABEL_RE.test(s)) return true;
  if (PRONOUN_PREFIX_RE.test(s)) return true;
  if (DANGLING_ASPECT_RE.test(s) && !/\b(?:of|for|in|between|on)\b/i.test(s)) {
    return true;
  }
  return false;
}

function extractSubjectPhraseFromSentence(text: string): string {
  const clean = cleanSnippet(text);
  if (!clean) return '';
  const firstSentence = clean.split(/(?<=[.!?])\s+/)[0] || clean;
  const match = firstSentence.match(
    /^([A-Z][A-Za-z0-9\s\-/()]{2,55}?)\s+(?:is|are|was|were|means|refers to|describes|represents|involves|occurs|occurs when|states that|explains|measures|controls|determines|produces|enables)\b/
  );
  if (match && match[1]) {
    const candidate = cleanSnippet(match[1]).replace(/^(?:a|an|the)\s+/i, '').trim();
    if (
      candidate.length >= 3 &&
      candidate.length <= 55 &&
      !PRONOUN_PREFIX_RE.test(candidate) &&
      !isGenericOrPointerTitle(candidate)
    ) {
      return candidate;
    }
  }
  return '';
}

function findBestConcreteTopic(
  course: StudyCourse,
  model: TrainedChapterModel,
  supportingText: string,
  rawHint = ''
): string {
  const hintClean = cleanSnippet(rawHint).replace(/^["']|["']$/g, '');
  const courseTopic = cleanCourseTopicTitle(course.title);

  // If hint itself is already a concrete, self-contained topic name, keep it
  if (hintClean && !isGenericOrPointerTitle(hintClean)) {
    return hintClean;
  }

  // Otherwise find the best matching concrete KeyConcept from the chapter
  const validConcepts = (course.keyConcepts || []).filter(
    (kc) => kc.title && !isGenericOrPointerTitle(kc.title)
  );
  const supStems = tokenizeContentStems(supportingText);
  const supVec = buildCharNgramVector(supportingText);
  let bestConceptTitle = '';
  let bestScore = 0;

  for (const kc of validConcepts) {
    const kcText = `${kc.title} ${kc.explanation || ''} ${kc.intuition || ''} ${kc.formulaOrRule || ''}`;
    const score =
      0.65 * computeStemRecall(tokenizeContentStems(kcText), supStems, model) +
      0.35 * cosineSimilarity(supVec, buildCharNgramVector(kcText));
    if (score > bestScore) {
      bestScore = score;
      bestConceptTitle = cleanSnippet(kc.title);
    }
  }

  const extractedSubject = extractSubjectPhraseFromSentence(supportingText);
  const baseTopic =
    (bestScore >= 0.14 && bestConceptTitle) ||
    extractedSubject ||
    bestConceptTitle ||
    courseTopic;

  // If the hint was a dangling aspect like "Advantages and Disadvantages" or "Applications",
  // attach what it actually refers to!
  if (
    hintClean &&
    DANGLING_ASPECT_RE.test(hintClean) &&
    !baseTopic.toLowerCase().includes(hintClean.toLowerCase())
  ) {
    return `${hintClean} of ${baseTopic}`;
  }

  return baseTopic;
}

function makePromptSelfContained(
  promptText: string,
  concreteTopic: string,
  supportingText: string,
  course: StudyCourse,
  model: TrainedChapterModel
): string {
  let prompt = cleanSnippet(promptText);
  if (!prompt) return '';

  const topic = findBestConcreteTopic(course, model, `${prompt} ${supportingText}`, concreteTopic);

  // Strip any leftover AI-summary / section / lesson / slide wrapper references
  prompt = prompt
    .replace(
      /\b(?:based on|according to|from|in|as shown in|as discussed in|mentioned in|covered in)\s+(?:the\s+)?(?:ai[\s-]generated\s+)?(?:summary|section|lesson|slide|camp|notes summary|study guide)\s*(?:\d+\s*)?(?:["“][^"”]+["”])?\s*[,:-]?\s*/gi,
      ''
    )
    .replace(
      /\b(?:what is the (?:main|central|key|core)\s+takeaway\s+(?:from|of)\s+(?:the\s+)?(?:section|lesson|slide|camp)\s*(?:\d+\s*)?["“][^"”]+["”]\??)/gi,
      `Explain the core principle and significance of "${topic}".`
    )
    .replace(/\b(?:mentioned|shown|described|listed|given)\s+(?:above|below)\b/gi, `related to "${topic}"`)
    .trim();

  if (!prompt) {
    return `Explain "${topic}" and how it operates.`;
  }

  // Replace explicit vague pointer phrases ("this concept", "this process", "the method", etc.)
  const explicitPointerRe =
    /\b(?:this|that|the)\s+(?:concept|process|principle|method|technique|phenomenon|rule|law|mechanism|system|approach|idea|topic|property|effect|reaction|factor|step|stage|type|feature|behavior|behaviour|change|outcome|result|equation|formula|relationship|structure|function|component|element|part|case|scenario|event|pattern|trend|model|theory|definition|statement|claim|example|device|organism|substance|material)\b/gi;
  if (explicitPointerRe.test(prompt)) {
    prompt = prompt.replace(explicitPointerRe, `"${topic}"`);
  }

  // Replace dangling leading demonstratives / pronouns when the topic isn't already named clearly
  const topicLower = topic.toLowerCase();
  const hasTopicNamed =
    topic.length >= 3 && prompt.toLowerCase().includes(topicLower);

  if (!hasTopicNamed) {
    // Question patterns like "Why does it...", "How does it...", "What happens when it..."
    prompt = prompt
      .replace(/^(Why|How|When|Where)\s+(does|did|do|can|would|will|is|are)\s+(?:it|this|that|they)\b/i, (_m, q, aux) => `${q} ${aux} "${topic}"`)
      .replace(/^What\s+(?:is|are)\s+(?:it|this|that|they)\b/i, `What is "${topic}"`)
      .replace(/^What\s+(?:does|do)\s+(?:it|this|that|they)\b/i, `What does "${topic}"`)
      .replace(/^What\s+happens\s+(?:when|if)\s+(?:it|this|that|they)\b/i, `What happens when "${topic}"`)
      .replace(/^(?:It|This|That)\s+(is|are|was|were|works|helps|causes|shows|means|allows|prevents|occurs|increases|decreases)\b/i, `"${topic}" $1`)
      .replace(/^Explain\s+(?:why|how)\s+(?:it|this|that|they)\b/i, (m) =>
        m.replace(/\b(?:it|this|that|they)\b/i, `"${topic}"`)
      )
      .replace(/^(?:Explain|Describe|State|Define|Analyze)\s+(?:it|this|that|these|those)\b/i, (m) =>
        m.replace(/\b(?:it|this|that|these|those)\b/i, `"${topic}"`)
      );

    // Replace unambiguous prepositional or subject "it" references without touching complementizer "that"
    if (!prompt.toLowerCase().includes(topicLower)) {
      prompt = prompt.replace(
        /\b(of|for|in|on|by|with|to|from|into|about|without|against|through|between)\s+(?:it|this)\b(?![\s,]+[a-z])/i,
        `$1 "${topic}"`
      );
    }
    if (!prompt.toLowerCase().includes(topicLower)) {
      prompt = prompt.replace(
        /\bit\s+(works|helps|causes|shows|means|allows|prevents|occurs|operates|functions|acts|reacts|forms|produces|creates|transfers|converts|breaks|builds|moves|flows|grows|changes|increases|decreases|depends|differs|applies|connects|relates|controls|determines|measures|supports|affects|influences)\b/i,
        `"${topic}" $1`
      );
    }

    // If the prompt still has an unanchored pronoun or dangling aspect phrase without naming the topic,
    // explicitly anchor the prompt with "Regarding <topic>, ..."
    const stillMissingTopic = !prompt.toLowerCase().includes(topicLower);
    const hasDanglingPronoun = /\b(?:it|its|they|them|their|theirs|this|these|those)\b/i.test(prompt);
    const hasDanglingAspect =
      /\b(?:advantages|disadvantages|pros and cons|applications|limitations|benefits|drawbacks|uses|properties|characteristics|features|steps|stages|types|causes|effects|importance|significance|role|purpose|working|mechanism)\b/i.test(
        prompt
      ) && !/\b(?:of|for|in|between|on)\s+["A-Z]/i.test(prompt);

    if (stillMissingTopic && (hasDanglingPronoun || hasDanglingAspect)) {
      prompt = `Regarding "${topic}", ${prompt.charAt(0).toLowerCase()}${prompt.slice(1)}`;
    }
  }

  return prompt.charAt(0).toUpperCase() + prompt.slice(1);
}

function turnObjectiveIntoQuestion(
  obj: string,
  concreteTopic?: string
): string {
  let cleaned = cleanSnippet(obj)
    .replace(/[.?!]+$/, '')
    .replace(
      /^(?:by the end of this (?:chapter|section|lesson|unit|module),?\s*(?:students|you)\s*(?:will|should)\s*(?:be able to)?\s*)/i,
      ''
    )
    .trim();
  if (!cleaned) return '';

  // Avoid objectives that point only to a summary/section/slide
  if (/\b(?:section|summary|slide|camp)\b/i.test(cleaned) && !concreteTopic) {
    cleaned = cleaned.replace(/\b(?:from|in)\s+(?:the\s+)?(?:section|summary|slide|camp)\b.*$/i, '').trim();
  }
  if (cleaned.length < 8) return '';

  if (/^(what|how|why|when|where|which|who)\b/i.test(cleaned)) {
    return `${cleaned}?`;
  }
  const lowerFirst = cleaned.charAt(0).toLowerCase() + cleaned.slice(1);
  return `Explain how to ${lowerFirst.replace(/^(?:understand|learn|master|know)\s+/i, '')}.`;
}

export function generateNewQuestionsWithChapterModel(
  course: StudyCourse,
  model: TrainedChapterModel,
  excludedItems: Array<{ prompt: string; expectedAnswer?: string }>,
  requestedCount = 8,
  existingGenerated: GeneratedClimbQuestion[] = []
): { added: GeneratedClimbQuestion[]; allGenerated: GeneratedClimbQuestion[] } {
  const candidates: GeneratedClimbQuestion[] = [];
  const courseTopic = cleanCourseTopicTitle(course.title);

  // 1. Key Concepts -> multiple distinct self-contained question styles (no summary/section headings)
  (course.keyConcepts || []).forEach((kc, idx) => {
    const rawTitle = cleanSnippet(kc.title);
    const explanation = cleanSnippet(kc.explanation);
    const intuition = cleanSnippet(kc.intuition);
    const example = cleanSnippet(kc.example);
    const formula = cleanSnippet(kc.formulaOrRule);
    const title = findBestConcreteTopic(
      course,
      model,
      `${explanation} ${intuition} ${example} ${formula}`,
      rawTitle
    );
    const rubricFields = findRubricFieldsForConcept(model, rawTitle || title);
    const kcKeyPoints = Array.from(
      new Set([...(kc.rubricPoints || []), ...(rubricFields?.requiredPoints || [])])
    ).slice(0, 6);
    const kcParaphrases = rubricFields?.acceptedParaphrases;
    if (!title || isGenericOrPointerTitle(title)) return;

    if (explanation.length >= 20) {
      candidates.push({
        uid: `ai_kc_def_${idx}`,
        prompt: `In your own words, explain what "${title}" is and how it works.`,
        expectedAnswer: explanation,
        explanation: intuition || example || explanation,
        sourceLabel: `Chapter AI · Concept: ${title}`,
        campOrder: idx + 1,
        difficulty: 'easy',
        keyPoints: kcKeyPoints.length > 0 ? kcKeyPoints : undefined,
        acceptedParaphrases: kcParaphrases,
      });
    }

    if (intuition.length >= 20 && intuition.toLowerCase() !== explanation.toLowerCase()) {
      candidates.push({
        uid: `ai_kc_int_${idx}`,
        prompt: `Why does "${title}" behave the way it does? Explain the underlying mechanism.`,
        expectedAnswer: intuition,
        explanation: explanation || intuition,
        sourceLabel: `Chapter AI · Mechanism: ${title}`,
        campOrder: idx + 1,
        difficulty: 'medium',
        keyPoints: kcKeyPoints.length > 0 ? kcKeyPoints : undefined,
        acceptedParaphrases: kcParaphrases,
      });
    }

    if (example.length >= 20) {
      candidates.push({
        uid: `ai_kc_ex_${idx}`,
        prompt: `Give or describe a concrete example showing "${title}" in action.`,
        expectedAnswer: example,
        explanation: explanation || intuition,
        sourceLabel: `Chapter AI · Application: ${title}`,
        campOrder: idx + 1,
        difficulty: 'hard',
        keyPoints: kcKeyPoints.length > 0 ? kcKeyPoints : undefined,
      });
    }

    if (formula.length >= 6) {
      candidates.push({
        uid: `ai_kc_rule_${idx}`,
        prompt: `State the governing rule or formula for "${title}" and explain what each part describes.`,
        expectedAnswer: `${formula}${explanation ? `. ${explanation}` : ''}`,
        explanation: intuition || explanation,
        sourceLabel: `Chapter AI · Rule/Formula: ${title}`,
        campOrder: idx + 1,
        difficulty: 'hard',
        keyPoints: kcKeyPoints.length > 0 ? kcKeyPoints : undefined,
        acceptedParaphrases: kcParaphrases,
      });
    }
  });

  // 2. Real Subject Mechanisms from chapter body (strictly naming the real topic, never AI summary headings)
  (course.summary?.sectionSummaries || []).forEach((sec, idx) => {
    const takeaway = cleanSnippet(sec.takeaway);
    const summary = cleanSnippet(sec.summary);
    const combined = `${takeaway} ${summary}`;
    if (combined.length < 24) return;

    const concreteTopic = findBestConcreteTopic(course, model, combined);
    if (!concreteTopic || isGenericOrPointerTitle(concreteTopic) || concreteTopic === courseTopic) {
      return;
    }

    if (takeaway.length >= 22) {
      candidates.push({
        uid: `ai_topic_tk_${idx}`,
        prompt: `Explain the core principle behind "${concreteTopic}" and why it matters.`,
        expectedAnswer: takeaway,
        explanation: summary || takeaway,
        sourceLabel: `Chapter AI · Concept: ${concreteTopic}`,
        campOrder: idx + 1,
        difficulty: 'easy',
      });
    }

    if (summary.length >= 35) {
      candidates.push({
        uid: `ai_topic_proc_${idx}`,
        prompt: `Explain the step-by-step process or cause-and-effect relationships involved in "${concreteTopic}".`,
        expectedAnswer: summary,
        explanation: takeaway || summary,
        sourceLabel: `Chapter AI · Mechanism: ${concreteTopic}`,
        campOrder: idx + 1,
        difficulty: 'medium',
      });
    }
  });

  // 3. Common Pitfalls -> Self-contained Misconception Challenges (pronouns resolved to named topic)
  (course.studyGuide?.commonPitfalls || []).forEach((pf, idx) => {
    const rawMis = cleanSnippet(pf.misconception).replace(/[.]+$/, '');
    const corr = cleanSnippet(pf.correction);
    if (rawMis.length < 15 || corr.length < 15) return;

    const concreteTopic = findBestConcreteTopic(course, model, `${rawMis} ${corr}`);
    const resolvedMis = makePromptSelfContained(rawMis, concreteTopic, corr, course, model).replace(
      /[.?!]+$/,
      ''
    );

    candidates.push({
      uid: `ai_pit_${idx}`,
      prompt: `A classmate claims about "${concreteTopic}": "${resolvedMis}." Explain why that claim is inaccurate and state the true principle.`,
      expectedAnswer: corr,
      explanation: `Common misconception corrected: ${corr}`,
      sourceLabel: `Chapter AI · Misconception Check: ${concreteTopic}`,
      campOrder: idx + 1,
      difficulty: 'hard',
    });
  });

  // 4. Learning Objectives -> Matched via Trained Chapter Model to Concepts (explicitly naming topic)
  (course.studyGuide?.objectives || []).forEach((obj, idx) => {
    const objStems = tokenizeContentStems(obj);
    const objVec = buildCharNgramVector(obj);

    let bestAnswer = '';
    let bestExplanation = '';
    let bestTopic = '';
    let bestScore = 0;

    for (const kc of course.keyConcepts || []) {
      const text = `${kc.title} ${kc.explanation}`;
      const score =
        0.6 * computeStemRecall(tokenizeContentStems(text), objStems, model) +
        0.4 * cosineSimilarity(objVec, buildCharNgramVector(text));
      if (score > bestScore && cleanSnippet(kc.explanation).length >= 20) {
        bestScore = score;
        bestTopic = findBestConcreteTopic(course, model, text, kc.title);
        bestAnswer = cleanSnippet(kc.explanation);
        bestExplanation = cleanSnippet(kc.intuition || kc.example);
      }
    }

    for (const sec of course.summary?.sectionSummaries || []) {
      const text = `${sec.summary} ${sec.takeaway}`;
      const score =
        0.6 * computeStemRecall(tokenizeContentStems(text), objStems, model) +
        0.4 * cosineSimilarity(objVec, buildCharNgramVector(text));
      if (score > bestScore && cleanSnippet(sec.takeaway || sec.summary).length >= 20) {
        bestScore = score;
        bestTopic = findBestConcreteTopic(course, model, text);
        bestAnswer = cleanSnippet(sec.takeaway || sec.summary);
        bestExplanation = cleanSnippet(sec.summary);
      }
    }

    const qPrompt = makePromptSelfContained(
      turnObjectiveIntoQuestion(obj, bestTopic),
      bestTopic || courseTopic,
      bestAnswer,
      course,
      model
    );
    if (!qPrompt) return;

    if (bestScore >= 0.25 && bestAnswer) {
      candidates.push({
        uid: `ai_obj_${idx}`,
        prompt: qPrompt,
        expectedAnswer: bestAnswer,
        explanation: bestExplanation || bestAnswer,
        sourceLabel: `Chapter AI · Concept Mastery: ${bestTopic || courseTopic}`,
        campOrder: idx + 1,
        difficulty: 'medium',
      });
    }
  });

  // Build strict exclusion index of ALL camp questions, practice questions, and already-generated questions
  const excludedEntries: Array<{
    normPrompt: string;
    promptStems: string[];
    promptVec: Record<string, number>;
    answerStems: string[];
    answerVec: Record<string, number>;
  }> = [];

  const registerExcluded = (prompt: string, answer = '') => {
    const cleanP = cleanSnippet(prompt);
    if (!cleanP) return;
    excludedEntries.push({
      normPrompt: cleanP.toLowerCase(),
      promptStems: tokenizeContentStems(cleanP),
      promptVec: buildCharNgramVector(cleanP),
      answerStems: tokenizeContentStems(answer),
      answerVec: buildCharNgramVector(answer),
    });
  };

  for (const lesson of course.gamifiedCourse?.lessons || []) {
    for (const q of lesson.quizzes || []) {
      const exp = q.options?.[q.correctIndex] || q.explanation || '';
      registerExcluded(q.prompt, exp);
    }
  }
  for (const pq of course.practiceQuiz || []) {
    const exp = pq.options?.[pq.correctIndex] || pq.explanation || '';
    registerExcluded(pq.question, exp);
  }
  for (const item of excludedItems) {
    registerExcluded(item.prompt, item.expectedAnswer || '');
  }
  for (const gen of existingGenerated) {
    registerExcluded(gen.prompt, gen.expectedAnswer || '');
  }

  const isDuplicateOfExisting = (cand: GeneratedClimbQuestion): boolean => {
    const normCand = cand.prompt.toLowerCase();
    const candPromptStems = tokenizeContentStems(cand.prompt);
    const candPromptVec = buildCharNgramVector(cand.prompt);
    const candAnsVec = buildCharNgramVector(cand.expectedAnswer);

    for (const ex of excludedEntries) {
      if (normCand === ex.normPrompt) return true;

      const promptSim =
        0.5 * computeStemRecall(ex.promptStems, candPromptStems, model) +
        0.5 * cosineSimilarity(candPromptVec, ex.promptVec);
      if (promptSim >= 0.56) return true;

      if (ex.answerVec && Object.keys(ex.answerVec).length > 0) {
        const ansSim = cosineSimilarity(candAnsVec, ex.answerVec);
        if (promptSim >= 0.36 && ansSim >= 0.72) return true;
      }
    }
    return false;
  };

  // Shuffle candidates for variety across concepts, sections, pitfalls, and difficulties
  const shuffled = [...candidates];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const added: GeneratedClimbQuestion[] = [];
  const timestamp = Date.now();

  for (const cand of shuffled) {
    if (added.length >= requestedCount) break;
    if (isDuplicateOfExisting(cand)) continue;

    const finalized: GeneratedClimbQuestion = {
      ...cand,
      uid: `${cand.uid}_${timestamp}_${added.length}`,
    };
    added.push(finalized);
    registerExcluded(finalized.prompt, finalized.expectedAnswer);
  }

  const allGenerated = [...existingGenerated, ...added];
  if (added.length > 0) {
    saveGeneratedChapterQuestions(course.id, allGenerated);
  }

  return { added, allGenerated };
}

export const CLIMB_DISASTERS: ClimbDisasterEvent[] = [
  {
    type: 'landslide',
    title: 'Rock & Landslide',
    alertText: 'Loose boulders are tearing down the scree slope!',
    survivalCue: 'Solve this HARD Chapter AI challenge to anchor your rope and cross safely.',
  },
  {
    type: 'acid-rain',
    title: 'Corrosive Acid Rain',
    alertText: 'Burning acidic squalls are pelting the upper granite wall!',
    survivalCue: 'Answer this HARD Chapter AI synthesis question to seal your shelter.',
  },
  {
    type: 'earthquake',
    title: 'Mountain Earthquake',
    alertText: 'A sudden seismic tremor is shaking the ridge beneath your boots!',
    survivalCue: 'Master this HARD Chapter AI question to hold your footing on the ledge.',
  },
  {
    type: 'blizzard',
    title: 'Whiteout Blizzard',
    alertText: 'Freezing gale winds just dropped visibility to zero!',
    survivalCue: 'Clear this HARD Chapter AI problem to keep the trail beacon lit.',
  },
];

export function pickRandomClimbDisaster(previousType?: ClimbDisasterType): ClimbDisasterEvent {
  const pool = previousType
    ? CLIMB_DISASTERS.filter((d) => d.type !== previousType)
    : CLIMB_DISASTERS;
  return pool[Math.floor(Math.random() * pool.length)] || CLIMB_DISASTERS[0];
}

export interface NextClimbQuestionOptions {
  targetDifficulty: GradingDifficulty | 'mixed';
  excludePrompts: string[];
  stepIndex: number;
  totalSteps: number;
  disaster?: ClimbDisasterEvent;
  dayTimeMode?: boolean;
  studentBoard?: string;
  studentClass?: string;
  studentCountry?: string;
  studentSchool?: string;
}

type ClimbArchetype =
  | 'concept_def'
  | 'concept_int'
  | 'concept_app'
  | 'concept_rule'
  | 'concept_edge'
  | 'synthesis'
  | 'pitfall'
  | 'topic_principle'
  | 'topic_mechanism'
  | 'overview';

type BoardFamily = 'cbse' | 'icse' | 'cambridge' | 'ib' | 'us' | 'state';

function detectBoardFamily(board?: string): BoardFamily {
  const b = (board || '').toLowerCase();
  if (b.includes('icse') || b.includes('isc') || b.includes('cisce')) return 'icse';
  if (b.includes('cambridge') || b.includes('igcse') || b.includes('o-level') || b.includes('a-level') || b.includes('edexcel')) {
    return 'cambridge';
  }
  if (b.includes('ib') || b.includes('baccalaureate') || b.includes('myp') || b.includes('dp')) {
    return 'ib';
  }
  if (b.includes('common core') || b.includes('ap ') || b === 'ap' || b.includes('us ')) {
    return 'us';
  }
  if (b.includes('state')) return 'state';
  return 'cbse';
}

function buildBoardAwarePrompt(
  archetype: ClimbArchetype,
  board: string,
  studentClass: string,
  vars: {
    title?: string;
    titleB?: string;
    courseTitle: string;
    misconception?: string;
  }
): string {
  const family = detectBoardFamily(board);
  const t = vars.title || vars.courseTitle;
  const tb = vars.titleB || '';
  const clsSuffix = studentClass ? ` (${studentClass})` : '';

  if (family === 'cbse') {
    switch (archetype) {
      case 'concept_def':
        return `Define "${t}" in "${vars.courseTitle}" and explain its key role${clsSuffix}.`;
      case 'concept_int':
        return `Give conceptual reasons why "${t}" works the way it does in "${vars.courseTitle}".`;
      case 'concept_app':
        return `Case-Based Application: How does "${t}" apply to a real-world or textbook situation, and what outcome follows?`;
      case 'concept_rule':
        return `State the governing law, rule, or formula for "${t}" and explain what each part controls.`;
      case 'concept_edge':
        return `Analyze what would happen if "${t}" failed or were reversed. Justify your answer with scientific or conceptual reasoning.`;
      case 'synthesis':
        return `Differentiate between or connect "${t}" and "${tb}" in "${vars.courseTitle}" with two key points.`;
      case 'pitfall':
        return `Assertion-Error Check on "${t}": Identify why this claim is incorrect — "${vars.misconception}" — and state the correct principle.`;
      case 'topic_principle':
        return `Explain the core principle of "${t}" and why it matters in "${vars.courseTitle}".`;
      case 'topic_mechanism':
        return `Explain the step-by-step mechanism and cause-and-effect behind "${t}".`;
      default:
        return `Explain the central principle and key concepts of "${vars.courseTitle}".`;
    }
  }

  if (family === 'icse') {
    switch (archetype) {
      case 'concept_def':
        return `State the precise definition of "${t}" using accurate terminology in "${vars.courseTitle}".`;
      case 'concept_int':
        return `Give a structured reason explaining the underlying mechanism of "${t}".`;
      case 'concept_app':
        return `Illustrate with a specific textbook or practical example how "${t}" leads to its outcome.`;
      case 'concept_rule':
        return `Write the exact rule or formula for "${t}" and specify what each term represents.`;
      case 'concept_edge':
        return `What consequence occurs if "${t}" does not hold? Explain step by step.`;
      case 'synthesis':
        return `Distinguish clearly between "${t}" and "${tb}" in "${vars.courseTitle}".`;
      case 'pitfall':
        return `Correct this inaccurate statement about "${t}": "${vars.misconception}." State the exact technical principle.`;
      case 'topic_principle':
        return `State the key scientific or conceptual principle behind "${t}".`;
      case 'topic_mechanism':
        return `Describe in sequence the mechanisms and processes involved in "${t}".`;
      default:
        return `Explain the foundational principles and definitions of "${vars.courseTitle}".`;
    }
  }

  if (family === 'cambridge') {
    switch (archetype) {
      case 'concept_def':
        return `State what is meant by "${t}" in "${vars.courseTitle}".`;
      case 'concept_int':
        return `Explain why "${t}" behaves as it does, linking cause and effect clearly.`;
      case 'concept_app':
        return `Suggest how "${t}" operates in a practical scenario and describe the expected outcome.`;
      case 'concept_rule':
        return `State the governing relationship or rule for "${t}" and describe how each variable affects it.`;
      case 'concept_edge':
        return `Predict and explain the effect if "${t}" were removed or inverted.`;
      case 'synthesis':
        return `Compare and link "${t}" and "${tb}" in "${vars.courseTitle}".`;
      case 'pitfall':
        return `A student claims about "${t}": "${vars.misconception}." State why this is incorrect and give the valid explanation.`;
      case 'topic_principle':
        return `State the key principle of "${t}" and explain its significance.`;
      case 'topic_mechanism':
        return `Describe how "${t}" works and explain why each step occurs.`;
      default:
        return `Describe the key principles and explain their significance in "${vars.courseTitle}".`;
    }
  }

  if (family === 'ib') {
    switch (archetype) {
      case 'concept_def':
        return `Outline the core concept of "${t}" and its role within "${vars.courseTitle}".`;
      case 'concept_int':
        return `Analyze the underlying mechanism of "${t}" and explain why it holds.`;
      case 'concept_app':
        return `Examine how "${t}" applies to an authentic real-world context and justify the outcome.`;
      case 'concept_rule':
        return `Formulate the governing principle for "${t}" and examine how its components interact.`;
      case 'concept_edge':
        return `To what extent would outcomes change if "${t}" failed or were inverted?`;
      case 'synthesis':
        return `Evaluate the connection and contrast between "${t}" and "${tb}" in "${vars.courseTitle}".`;
      case 'pitfall':
        return `Critically evaluate and refute this misconception about "${t}": "${vars.misconception}."`;
      case 'topic_principle':
        return `Outline the central insight behind "${t}" and its real-world relevance.`;
      case 'topic_mechanism':
        return `Analyze the cause-and-effect relationships governing "${t}".`;
      default:
        return `Evaluate the central concepts and real-world implications of "${vars.courseTitle}".`;
    }
  }

  if (family === 'us') {
    switch (archetype) {
      case 'concept_def':
        return `Explain what "${t}" means and how it functions in "${vars.courseTitle}".`;
      case 'concept_int':
        return `Construct an evidence-based explanation for why "${t}" works the way it does.`;
      case 'concept_app':
        return `Apply "${t}" to a real-world scenario and support the outcome with evidence.`;
      case 'concept_rule':
        return `State the governing rule or formula for "${t}" and explain how each variable shapes the result.`;
      case 'concept_edge':
        return `Analyze the impact if "${t}" were disrupted or reversed.`;
      case 'synthesis':
        return `Compare and synthesize how "${t}" and "${tb}" interact in "${vars.courseTitle}".`;
      case 'pitfall':
        return `Identify the reasoning error in this claim about "${t}": "${vars.misconception}," and explain the accurate principle.`;
      case 'topic_principle':
        return `Explain the core principle of "${t}" and why it is significant.`;
      case 'topic_mechanism':
        return `Break down the mechanisms and cause-and-effect steps involved in "${t}".`;
      default:
        return `Explain the central theme, evidence, and significance of "${vars.courseTitle}".`;
    }
  }

  // State Board & custom board calibration
  switch (archetype) {
    case 'concept_def':
      return `Define "${t}" clearly as studied in "${vars.courseTitle}" (${board}${clsSuffix}) and explain its main role.`;
    case 'concept_int':
      return `Explain why "${t}" works the way it does and describe the reasoning behind it.`;
    case 'concept_app':
      return `Apply "${t}" to a textbook or real-life example and explain the outcome.`;
    case 'concept_rule':
      return `State the rule, law, or formula for "${t}" and explain each part.`;
    case 'concept_edge':
      return `Explain what would happen if "${t}" failed or were reversed.`;
    case 'synthesis':
      return `Compare and connect "${t}" and "${tb}" in "${vars.courseTitle}".`;
    case 'pitfall':
      return `Spot and correct the mistake in this claim about "${t}": "${vars.misconception}." State the right principle.`;
    case 'topic_principle':
      return `Explain the main principle behind "${t}" and why it matters.`;
    case 'topic_mechanism':
      return `Explain the steps and cause-and-effect process involved in "${t}".`;
    default:
      return `Explain the central ideas and importance of "${vars.courseTitle}".`;
  }
}

/**
 * In-app Chapter AI sequential generator: synthesizes the NEXT single question on demand
 * after the climber finishes the previous step. Uses ONLY the in-app trained Chapter Model
 * and Local Mini-LLM (with board-specific syllabus alignment) — NEVER Gemini.
 * Strictly avoids referencing AI summary headings, section titles, or slide/camp wrappers,
 * and ensures every question explicitly names any concept or referent it points to.
 */
export async function generateNextClimbQuestionAsync(
  course: StudyCourse,
  model: TrainedChapterModel,
  options: NextClimbQuestionOptions
): Promise<GeneratedClimbQuestion> {
  const forceHard = Boolean(options.disaster || options.dayTimeMode || options.targetDifficulty === 'hard');
  const desiredDifficulty: GradingDifficulty = forceHard
    ? 'hard'
    : options.targetDifficulty === 'mixed'
    ? options.stepIndex % 3 === 0
      ? 'easy'
      : options.stepIndex % 3 === 1
      ? 'medium'
      : 'hard'
    : options.targetDifficulty;

  const board = options.studentBoard?.trim() || 'CBSE';
  const studentCls = options.studentClass?.trim() || '';
  const studentCountry = options.studentCountry?.trim() || '';
  const studentSchool = options.studentSchool?.trim() || '';
  const courseTopic = cleanCourseTopicTitle(course.title);

  const candidates: GeneratedClimbQuestion[] = [];
  const concepts = course.keyConcepts || [];
  const sections = course.summary?.sectionSummaries || [];

  // A. Key Concept Questions (Easy / Medium / Hard) tailored to student's Board
  concepts.forEach((kc, idx) => {
    const rawTitle = cleanSnippet(kc.title);
    const explanation = cleanSnippet(kc.explanation);
    const intuition = cleanSnippet(kc.intuition);
    const example = cleanSnippet(kc.example);
    const formula = cleanSnippet(kc.formulaOrRule);
    const title = findBestConcreteTopic(
      course,
      model,
      `${explanation} ${intuition} ${example} ${formula}`,
      rawTitle
    );
    const rubricFields = findRubricFieldsForConcept(model, rawTitle || title);
    const kcKeyPoints = Array.from(
      new Set([...(kc.rubricPoints || []), ...(rubricFields?.requiredPoints || [])])
    ).slice(0, 6);
    const kcParaphrases = rubricFields?.acceptedParaphrases;
    if (!title || isGenericOrPointerTitle(title)) return;

    if (explanation.length >= 16) {
      candidates.push({
        uid: `seq_kc_def_${idx}`,
        prompt: buildBoardAwarePrompt('concept_def', board, studentCls, {
          title,
          courseTitle: courseTopic,
        }),
        expectedAnswer: explanation,
        explanation: intuition || example || explanation,
        sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Concept`,
        campOrder: idx + 1,
        difficulty: 'easy',
        keyPoints: kcKeyPoints.length > 0 ? kcKeyPoints : undefined,
        acceptedParaphrases: kcParaphrases,
      });
    }

    if (intuition.length >= 16) {
      candidates.push({
        uid: `seq_kc_int_${idx}`,
        prompt: buildBoardAwarePrompt('concept_int', board, studentCls, {
          title,
          courseTitle: courseTopic,
        }),
        expectedAnswer: intuition,
        explanation: explanation || intuition,
        sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Reasoning`,
        campOrder: idx + 1,
        difficulty: 'medium',
        keyPoints: kcKeyPoints.length > 0 ? kcKeyPoints : undefined,
        acceptedParaphrases: kcParaphrases,
      });
    }

    if (example.length >= 16) {
      candidates.push({
        uid: `seq_kc_app_${idx}`,
        prompt: buildBoardAwarePrompt('concept_app', board, studentCls, {
          title,
          courseTitle: courseTopic,
        }),
        expectedAnswer: example,
        explanation: explanation || intuition,
        sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Application`,
        campOrder: idx + 1,
        difficulty: 'hard',
        keyPoints: kcKeyPoints.length > 0 ? kcKeyPoints : undefined,
        acceptedParaphrases: kcParaphrases,
      });
    }

    if (formula.length >= 5) {
      candidates.push({
        uid: `seq_kc_rule_${idx}`,
        prompt: buildBoardAwarePrompt('concept_rule', board, studentCls, {
          title,
          courseTitle: courseTopic,
        }),
        expectedAnswer: `${formula}${explanation ? `. ${explanation}` : ''}`,
        explanation: intuition || explanation,
        sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Rule Mastery`,
        campOrder: idx + 1,
        difficulty: 'hard',
        keyPoints: kcKeyPoints.length > 0 ? kcKeyPoints : undefined,
        acceptedParaphrases: kcParaphrases,
      });
    }

    if (explanation.length >= 18) {
      candidates.push({
        uid: `seq_kc_break_${idx}`,
        prompt: buildBoardAwarePrompt('concept_edge', board, studentCls, {
          title,
          courseTitle: courseTopic,
        }),
        expectedAnswer: `${explanation}${intuition ? ` ${intuition}` : ''}`,
        explanation: intuition || example || explanation,
        sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Edge Analysis`,
        campOrder: idx + 1,
        difficulty: 'hard',
        keyPoints: kcKeyPoints.length > 0 ? kcKeyPoints : undefined,
        acceptedParaphrases: kcParaphrases,
      });
    }
  });

  // B. Cross-Concept HARD Synthesis Pairs
  for (let i = 0; i < concepts.length; i++) {
    for (let j = i + 1; j < concepts.length && j <= i + 3; j++) {
      const a = concepts[i];
      const b = concepts[j];
      const aAns = cleanSnippet(a.explanation || a.intuition);
      const bAns = cleanSnippet(b.explanation || b.intuition);
      const aTitle = findBestConcreteTopic(course, model, aAns, cleanSnippet(a.title));
      const bTitle = findBestConcreteTopic(course, model, bAns, cleanSnippet(b.title));
      if (
        !aTitle ||
        !bTitle ||
        aTitle === bTitle ||
        isGenericOrPointerTitle(aTitle) ||
        isGenericOrPointerTitle(bTitle) ||
        aAns.length < 15 ||
        bAns.length < 15
      ) {
        continue;
      }

      candidates.push({
        uid: `seq_syn_${i}_${j}`,
        prompt: buildBoardAwarePrompt('synthesis', board, studentCls, {
          title: aTitle,
          titleB: bTitle,
          courseTitle: courseTopic,
        }),
        expectedAnswer: `${aTitle}: ${aAns} In contrast or connection, ${bTitle}: ${bAns}`,
        explanation: `${aTitle} (${cleanSnippet(a.intuition || aAns)}) works alongside ${bTitle} (${cleanSnippet(b.intuition || bAns)}).`,
        sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Synthesis`,
        campOrder: i + 1,
        difficulty: 'hard',
        keyPoints: [aAns, bAns].slice(0, 4),
      });
    }
  }

  // C. Active Recall Prompts from Study Guide (made 100% self-contained with named concepts)
  (course.studyGuide?.activeRecallPrompts || []).forEach((ar, idx) => {
    const rawQ = cleanSnippet(ar.question);
    const a = cleanSnippet(ar.modelAnswer);
    if (rawQ.length < 10 || a.length < 12) return;
    const concreteTopic = findBestConcreteTopic(course, model, `${rawQ} ${a}`);
    const q = makePromptSelfContained(rawQ, concreteTopic, a, course, model);
    if (!q || q.length < 12) return;
    candidates.push({
      uid: `seq_ar_${idx}`,
      prompt: q,
      expectedAnswer: a,
      explanation: a,
      sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Active Recall`,
      campOrder: idx + 1,
      difficulty: a.length > 130 ? 'hard' : 'medium',
    });
  });

  // D. Common Pitfalls -> HARD Misconception Challenges (pronouns/pointers explicitly resolved)
  (course.studyGuide?.commonPitfalls || []).forEach((pf, idx) => {
    const rawMis = cleanSnippet(pf.misconception).replace(/[.]+$/, '');
    const corr = cleanSnippet(pf.correction);
    if (rawMis.length < 12 || corr.length < 12) return;
    const concreteTopic = findBestConcreteTopic(course, model, `${rawMis} ${corr}`);
    const resolvedMis = makePromptSelfContained(rawMis, concreteTopic, corr, course, model).replace(
      /[.?!]+$/,
      ''
    );

    candidates.push({
      uid: `seq_pit_${idx}`,
      prompt: buildBoardAwarePrompt('pitfall', board, studentCls, {
        title: concreteTopic,
        courseTitle: courseTopic,
        misconception: resolvedMis,
      }),
      expectedAnswer: corr,
      explanation: `Corrected misconception: ${corr}`,
      sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Pitfall Check`,
      campOrder: idx + 1,
      difficulty: 'hard',
    });
  });

  // E. Concrete Subject Mechanisms extracted from content (NEVER using AI summary section headings)
  sections.forEach((sec, idx) => {
    const takeaway = cleanSnippet(sec.takeaway);
    const summary = cleanSnippet(sec.summary);
    const combined = `${takeaway} ${summary}`;
    if (combined.length < 24) return;

    const concreteTopic = findBestConcreteTopic(course, model, combined);
    if (!concreteTopic || isGenericOrPointerTitle(concreteTopic) || concreteTopic === courseTopic) {
      return;
    }

    if (takeaway.length >= 20) {
      candidates.push({
        uid: `seq_top_pr_${idx}`,
        prompt: buildBoardAwarePrompt('topic_principle', board, studentCls, {
          title: concreteTopic,
          courseTitle: courseTopic,
        }),
        expectedAnswer: takeaway,
        explanation: summary || takeaway,
        sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Concept`,
        campOrder: idx + 1,
        difficulty: 'easy',
      });
    }
    if (summary.length >= 30) {
      candidates.push({
        uid: `seq_top_mech_${idx}`,
        prompt: buildBoardAwarePrompt('topic_mechanism', board, studentCls, {
          title: concreteTopic,
          courseTitle: courseTopic,
        }),
        expectedAnswer: summary,
        explanation: takeaway || summary,
        sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Deep Analysis`,
        campOrder: idx + 1,
        difficulty: 'medium',
      });
    }
  });

  // F. Learning Objectives (only self-contained, topic-explicit questions — no slide/lesson/summary headings)
  (course.studyGuide?.objectives || []).forEach((obj, idx) => {
    const inferred = inferAnswerAndDifficultyWithChapterModel(course, model, obj);
    const concreteTopic = findBestConcreteTopic(
      course,
      model,
      `${obj} ${inferred.expectedAnswer}`,
      inferred.matchedConceptTitle || ''
    );
    const qPrompt = makePromptSelfContained(
      turnObjectiveIntoQuestion(obj, concreteTopic),
      concreteTopic,
      inferred.expectedAnswer,
      course,
      model
    );
    if (!qPrompt) return;
    if (inferred.expectedAnswer.length >= 16) {
      candidates.push({
        uid: `seq_obj_${idx}`,
        prompt: qPrompt,
        expectedAnswer: inferred.expectedAnswer,
        explanation: inferred.explanation,
        sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Mastery Check`,
        campOrder: idx + 1,
        difficulty: 'medium',
        keyPoints: inferred.keyPoints,
        acceptedParaphrases: inferred.acceptedParaphrases,
      });
    }
  });

  // Guarantee non-empty fallback even for minimal/overview-only courses
  if (candidates.length === 0) {
    const overview = cleanSnippet(course.summary?.overview || course.title);
    candidates.push({
      uid: 'seq_overview_fallback',
      prompt: buildBoardAwarePrompt('overview', board, studentCls, {
        courseTitle: courseTopic,
      }),
      expectedAnswer: overview,
      explanation: overview,
      sourceLabel: `${board}${studentCls ? ` · ${studentCls}` : ''} · Synthesis`,
      campOrder: 1,
      difficulty: desiredDifficulty,
    });
  }

  // Deduplicate strictly against previously asked prompts in this expedition
  const excludedMeta = options.excludePrompts
    .map((p) => cleanSnippet(p))
    .filter(Boolean)
    .map((p) => ({
      norm: p.toLowerCase(),
      stems: tokenizeContentStems(p),
      vec: buildCharNgramVector(p),
    }));

  const isNovel = (cand: GeneratedClimbQuestion, threshold: number): boolean => {
    const normCand = cand.prompt.toLowerCase();
    const candStems = tokenizeContentStems(cand.prompt);
    const candVec = buildCharNgramVector(cand.prompt);
    for (const ex of excludedMeta) {
      if (normCand === ex.norm) return false;
      const sim =
        0.5 * computeStemRecall(ex.stems, candStems, model) +
        0.5 * cosineSimilarity(candVec, ex.vec);
      if (sim >= threshold) return false;
    }
    return true;
  };

  // Shuffle helper
  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const exactDiffPool = shuffle(candidates.filter((c) => c.difficulty === desiredDifficulty));
  const fallbackPool = shuffle(
    candidates.filter((c) => c.difficulty !== desiredDifficulty)
  );

  // Pick novel candidate matching desired difficulty first, relaxing smoothly if chapter is small
  const chosen: GeneratedClimbQuestion =
    exactDiffPool.find((c) => isNovel(c, 0.58)) ||
    exactDiffPool.find((c) => isNovel(c, 0.78)) ||
    fallbackPool.find((c) => isNovel(c, 0.58)) ||
    fallbackPool.find((c) => isNovel(c, 0.78)) ||
    exactDiffPool.find((c) => !excludedMeta.some((e) => e.norm === c.prompt.toLowerCase())) ||
    candidates.find((c) => !excludedMeta.some((e) => e.norm === c.prompt.toLowerCase())) ||
    exactDiffPool[0] ||
    candidates[Math.floor(Math.random() * candidates.length)];

  const finalDiff: GradingDifficulty = forceHard ? 'hard' : chosen.difficulty;
  const resolvedTopicForChosen = findBestConcreteTopic(
    course,
    model,
    `${chosen.prompt} ${chosen.expectedAnswer}`
  );
  let promptText = makePromptSelfContained(
    chosen.prompt,
    resolvedTopicForChosen,
    chosen.expectedAnswer,
    course,
    model
  );
  let usedMiniLlmRewrite = false;

  // If browser Local Mini-LLM is enabled & warm, craft a board-specific exam phrasing grounded in the chapter fact
  if (isLocalMiniLlmEnabled()) {
    try {
      const profileLine = [
        `Board: ${board}`,
        studentCls ? `Class: ${studentCls}` : '',
        studentCountry ? `Country: ${studentCountry}` : '',
        studentSchool ? `School: ${studentSchool}` : '',
      ]
        .filter(Boolean)
        .join(', ');
      const llmPrompt = `Write ONE clear ${finalDiff} self-contained exam question strictly matching ${profileLine} about "${resolvedTopicForChosen}" (${courseTopic}). Explicitly name "${resolvedTopicForChosen}" (do NOT use vague pronouns like "it" or "this", and do NOT mention sections, summaries, lessons, or slides). Fact: "${chosen.expectedAnswer.slice(0, 260)}". Question:`;
      const generated = await generateWithLocalMiniLlm(llmPrompt, {
        maxNewTokens: 48,
        temperature: 0.25,
        timeoutMs: 2600,
        nonBlockingWarmup: true,
      });
      const cleaned = cleanSnippet(
        (generated || '').replace(/^(?:question|q\d*|prompt)\s*[:.-]\s*/i, '')
      );
      const hasMetaWrapper =
        /\b(?:section\s*\d*|summary|slide\s*\d*|camp\s*\d+|lesson\s*\d+|study guide|takeaway|chapter overview|notes|above|below|the following)\b/i.test(
          cleaned
        );
      const validConceptTitlesLower = new Set(
        (course.keyConcepts || []).map((kc) => cleanSnippet(kc.title).toLowerCase()).filter(Boolean)
      );
      const summaryHeadingSet = new Set(
        [
          ...(course.summary?.sectionSummaries || []).map((s) => cleanSnippet(s.heading).toLowerCase()),
          ...(course.gamifiedCourse?.lessons || []).flatMap((l) => [
            cleanSnippet(l.title).toLowerCase(),
            ...(l.explanationSlides || []).map((sl) => cleanSnippet(sl.heading).toLowerCase()),
          ]),
        ].filter((h) => h.length >= 6 && !validConceptTitlesLower.has(h))
      );
      const quotesSummaryHeading = Array.from(summaryHeadingSet).some((h) =>
        cleaned.toLowerCase().includes(h)
      );
      if (
        !hasMetaWrapper &&
        !quotesSummaryHeading &&
        cleaned.length >= 24 &&
        cleaned.length <= 240 &&
        cleaned.includes(' ')
      ) {
        const expectedStems = tokenizeContentStems(`${chosen.prompt} ${chosen.expectedAnswer}`);
        const genStems = tokenizeContentStems(cleaned);
        const overlap = computeStemRecall(expectedStems, genStems, model);
        const duplicateWithPrev = excludedMeta.some(
          (ex) =>
            ex.norm === cleaned.toLowerCase() ||
            0.5 * computeStemRecall(ex.stems, genStems, model) +
              0.5 * cosineSimilarity(buildCharNgramVector(cleaned), ex.vec) >=
              0.78
        );
        if (overlap >= 0.14 && !duplicateWithPrev) {
          const selfContainedLlm = makePromptSelfContained(
            cleaned,
            resolvedTopicForChosen,
            chosen.expectedAnswer,
            course,
            model
          );
          promptText = /[?.\!]$/.test(selfContainedLlm)
            ? selfContainedLlm
            : `${selfContainedLlm}?`;
          usedMiniLlmRewrite = true;
        }
      }
    } catch {
      // Seamlessly keep the board-calibrated chapter model prompt
    }
  }

  if (!usedMiniLlmRewrite) {
    // Yield a tiny async frame so UI displays smooth AI crafting feedback without blocking paint
    await new Promise((resolve) => window.setTimeout(resolve, 140));
  }

  const baseSource = `${board}${studentCls ? ` · ${studentCls}` : ''} ${
    usedMiniLlmRewrite ? 'Mini-LLM' : 'Chapter AI'
  }`;

  const sourceLabel = options.disaster
    ? `${options.disaster.title} · HARD ${baseSource}`
    : options.dayTimeMode
    ? `Day Time Climb · HARD ${baseSource}`
    : baseSource;

  return {
    ...chosen,
    prompt: promptText,
    uid: `${chosen.uid}_step${options.stepIndex}_${Date.now()}`,
    difficulty: finalDiff,
    sourceLabel,
    disaster: options.disaster,
  };
}

/**
 * Builds a helpful, non-spoiling in-app hint for any Mountain Climb question using the chapter's
 * concepts, intuition, rubric checkpoints, and anchor keywords (no external Gemini API calls).
 */
export function generateClimbQuestionHint(
  course: StudyCourse,
  question: GeneratedClimbQuestion
): string {
  const promptStems = new Set(tokenizeContentStems(question.prompt || ''));
  const expText = cleanSnippet(question.expectedAnswer || '');
  const explText = cleanSnippet(question.explanation || '');

  // 1. Find best matching KeyConcept in the chapter
  let matchedConcept: (typeof course.keyConcepts)[number] | undefined;
  let bestScore = 0;
  const targetStems = tokenizeContentStems(`${question.prompt} ${expText} ${question.sourceLabel}`);

  for (const kc of course.keyConcepts || []) {
    const titleLower = (kc.title || '').toLowerCase();
    const labelHit =
      titleLower && question.sourceLabel.toLowerCase().includes(titleLower) ? 0.6 : 0;
    const kcStems = new Set(
      tokenizeContentStems(`${kc.title} ${kc.explanation} ${kc.intuition} ${kc.formulaOrRule}`)
    );
    let overlap = 0;
    for (const s of targetStems) {
      if (kcStems.has(s)) overlap++;
    }
    const score = labelHit + (targetStems.length > 0 ? overlap / targetStems.length : 0);
    if (score > bestScore) {
      bestScore = score;
      matchedConcept = kc;
    }
  }

  const clues: string[] = [];

  if (matchedConcept?.title && !isGenericOrPointerTitle(matchedConcept.title)) {
    clues.push(`Topic: ${cleanSnippet(matchedConcept.title)}`);
  } else {
    const topicFallback = extractSubjectPhraseFromSentence(`${question.prompt} ${expText}`);
    if (topicFallback) {
      clues.push(`Topic: ${topicFallback}`);
    }
  }

  // Add non-spoiling intuition or rule clue if distinct from verbatim expectedAnswer
  const normExp = expText.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (matchedConcept?.intuition) {
    const intClean = cleanSnippet(matchedConcept.intuition);
    const normInt = intClean.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (intClean && normInt !== normExp && !normExp.includes(normInt)) {
      clues.push(`Intuition: ${intClean.slice(0, 150)}${intClean.length > 150 ? '...' : ''}`);
    }
  } else if (matchedConcept?.formulaOrRule) {
    const ruleClean = cleanSnippet(matchedConcept.formulaOrRule);
    const normRule = ruleClean.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (ruleClean && normRule !== normExp) {
      clues.push(`Key Rule: ${ruleClean.slice(0, 130)}${ruleClean.length > 130 ? '...' : ''}`);
    }
  }

  // Extract high-signal anchor keywords from expectedAnswer (excluding prompt words)
  const rawExpWords = expText
    .replace(/[^a-zA-Z0-9\s\-+=/%]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const keywordCandidates: string[] = [];
  const seenLower = new Set<string>();
  for (const w of rawExpWords) {
    const low = w.toLowerCase();
    if (STOP_WORDS.has(low) || seenLower.has(low)) continue;
    const stems = tokenizeContentStems(w);
    if (stems.length > 0 && stems.every((s) => promptStems.has(s))) continue;
    seenLower.add(low);
    keywordCandidates.push(w);
    if (keywordCandidates.length >= 4) break;
  }

  if (keywordCandidates.length > 0) {
    const maskedKeys = keywordCandidates.map((kw) =>
      kw.length <= 4
        ? `${kw[0]}${'•'.repeat(Math.max(1, kw.length - 1))}`
        : `${kw.slice(0, 2)}${'•'.repeat(Math.min(4, kw.length - 3))}${kw.slice(-1)}`
    );
    if (clues.length === 0) {
      clues.push(`Include ideas linked to: ${keywordCandidates.slice(0, 2).join(', ')}`);
      if (maskedKeys.length > 2) {
        clues.push(`Word clues: ${maskedKeys.slice(2).join(', ')}`);
      }
    } else {
      clues.push(`Anchor word clues: ${maskedKeys.slice(0, 3).join(', ')}`);
    }
  }

  // If explanation adds something distinct from expectedAnswer and we still have < 2 clues
  if (clues.length < 2 && explText) {
    const normExpl = explText.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normExpl && normExpl !== normExp && !normExp.includes(normExpl)) {
      clues.push(`Context: ${explText.slice(0, 120)}${explText.length > 120 ? '...' : ''}`);
    }
  }

  if (clues.length === 0 && expText) {
    const words = expText.split(/\s+/).filter(Boolean);
    const firstWord = words[0] || '';
    const opening = firstWord.length > 2 ? `${firstWord.slice(0, 2)}${'•'.repeat(firstWord.length - 2)}` : firstWord;
    const topicLabel =
      (matchedConcept?.title && !isGenericOrPointerTitle(matchedConcept.title)
        ? cleanSnippet(matchedConcept.title)
        : '') || cleanCourseTopicTitle(course.title);
    clues.push(`Aim for ~${words.length} words starting with "${opening}..." explaining "${topicLabel}".`);
  }

  return clues.join(' · ');
}



function computeStemRecall(
  targetStems: string[],
  userStems: string[],
  model: TrainedChapterModel,
  rawUserTokens: string[] = []
): number {
  if (targetStems.length === 0) return 0;

  const userSet = new Set(userStems);
  // Expand user stems with chapter-learned acronyms
  const expandedUser = new Set(userStems);
  for (const us of userStems) {
    const abbrExpansions = model.acronyms[us];
    if (abbrExpansions) {
      abbrExpansions.forEach((s) => expandedUser.add(s));
    }
  }
  for (const [abbr, expList] of Object.entries(model.acronyms)) {
    const matched = expList.filter((s) => userSet.has(s)).length;
    if (expList.length > 0 && matched >= Math.max(1, Math.ceil(expList.length * 0.6))) {
      expandedUser.add(abbr);
    }
  }

  let totalWeight = 0;
  let earnedWeight = 0;

  const uniqueTargets = Array.from(new Set(targetStems));
  for (const ts of uniqueTargets) {
    const baseW = model.idf[ts] || 1.6;
    const w = LOW_SIGNAL_FRAMING_STEMS.has(ts) ? baseW * 0.35 : baseW;
    totalWeight += w;

    if (expandedUser.has(ts)) {
      earnedWeight += w * 1.0;
      continue;
    }

    // Check synonym cluster match
    const synGroup = SYNONYM_LOOKUP.get(ts);
    if (synGroup && Array.from(expandedUser).some((us) => synGroup.has(us))) {
      earnedWeight += w * 0.9;
      continue;
    }

    // Check chapter-learned acronym match
    const targetAbbrExp = model.acronyms[ts];
    if (targetAbbrExp && targetAbbrExp.some((s) => expandedUser.has(s))) {
      earnedWeight += w * 0.92;
      continue;
    }

    // Check close morphological / spelling typo similarity (Dice >= 0.78, or >= 0.74 against raw unstemmed tokens)
    let bestFuzzy = 0;
    for (const us of expandedUser) {
      if (ts.length >= 4 && us.length >= 4) {
        const sim = diceCharSimilarity(ts, us);
        if (sim > bestFuzzy) bestFuzzy = sim;
      }
    }
    if (bestFuzzy < 0.78 && rawUserTokens.length > 0 && ts.length >= 4) {
      for (const rt of rawUserTokens) {
        if (rt.length >= 5) {
          const prefixMatch = rt.slice(0, Math.min(rt.length, ts.length + 1));
          const sim = Math.max(diceCharSimilarity(ts, rt), diceCharSimilarity(ts, prefixMatch));
          if (sim > bestFuzzy) bestFuzzy = sim;
        }
      }
    }
    if (bestFuzzy >= 0.78) {
      earnedWeight += w * 0.85;
      continue;
    }

    // Check chapter co-occurrence neighbor match (terms strongly linked in this chapter)
    const neighbors = model.cooccurrence[ts];
    if (neighbors) {
      let maxNeighborBoost = 0;
      for (const us of expandedUser) {
        const linkStrength = neighbors[us] || 0;
        if (linkStrength > maxNeighborBoost) maxNeighborBoost = linkStrength;
      }
      if (maxNeighborBoost >= 0.25) {
        earnedWeight += w * Math.min(0.55, maxNeighborBoost * 1.2);
      }
    }
  }

  return totalWeight > 0 ? Math.min(1, earnedWeight / totalWeight) : 0;
}

function computeBigramCohesion(targetStems: string[], userStems: string[]): number {
  if (targetStems.length < 2 || userStems.length < 2) return 0;
  const userBigrams = new Set<string>();
  for (let i = 0; i < userStems.length - 1; i++) {
    userBigrams.add(`${userStems[i]}_${userStems[i + 1]}`);
  }
  let hits = 0;
  const total = targetStems.length - 1;
  for (let i = 0; i < total; i++) {
    if (userBigrams.has(`${targetStems[i]}_${targetStems[i + 1]}`)) {
      hits++;
    }
  }
  return total > 0 ? hits / total : 0;
}

export function gradeWithChapterModel(
  model: TrainedChapterModel,
  req: LocalGradeRequest
): LocalGradeResult {
  const userRaw = (req.userAnswer || '').trim();
  if (!userRaw) {
    return {
      marks: 0,
      maxMarks: 10,
      isCorrect: false,
      confidence: 1,
      feedback: req.timedOut
        ? 'Time ran out before an answer was entered (0/10 marks).'
        : 'Please write your answer before submitting.',
      lostMarksReason: req.timedOut
        ? 'No answer was written before the timer expired, so 10 marks were lost.'
        : 'Answer field was empty.',
    };
  }

  const expectedText = (req.expectedAnswer || '').trim();
  const explanationText = (req.explanation || '').trim();
  const questionText = (req.question || '').trim();

  // Reject clear non-answers
  const lowRaw = userRaw.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (
    ['idk', 'i dont know', 'dont know', 'no idea', 'skip', 'pass', 'none', 'na', 'test', 'asdf'].includes(
      lowRaw
    )
  ) {
    return {
      marks: 0,
      maxMarks: 10,
      isCorrect: false,
      confidence: 0.98,
      feedback: req.timedOut
        ? 'Time ran out — 0/10 marks earned.'
        : 'Give it a real try based on the chapter concepts so your climber can earn marks!',
      lostMarksReason:
        'All 10 marks were deducted because no substantive explanation was provided.',
    };
  }

  const targetStems = tokenizeContentStems(expectedText);
  const explanationStems = tokenizeContentStems(explanationText);
  const questionStems = new Set(tokenizeContentStems(questionText));
  const rawUserStems = tokenizeContentStems(userRaw);

  // Guard against copying/echoing the question prompt back without adding answer substance
  const targetStemSet = new Set([...targetStems, ...explanationStems]);
  const nonQuestionUserStems = rawUserStems.filter(
    (s) => !questionStems.has(s) || targetStemSet.has(s)
  );
  const echoedOnlyCount = rawUserStems.length - nonQuestionUserStems.length;
  const userOnlyRepeatsQuestionWords =
    rawUserStems.length >= 2 &&
    rawUserStems.every((s) => questionStems.has(s)) &&
    targetStems.some((s) => !questionStems.has(s));
  const isPureQuestionEcho =
    userOnlyRepeatsQuestionWords ||
    (rawUserStems.length >= 3 &&
      nonQuestionUserStems.length === 0 &&
      echoedOnlyCount >= 2);

  if (isPureQuestionEcho) {
    return {
      marks: 1,
      maxMarks: 10,
      isCorrect: false,
      confidence: 0.92,
      feedback:
        '1/10 marks — you mostly repeated words from the question. Explain the actual answer or outcome in your own words.',
      lostMarksReason:
        'Lost 9 marks because your response echoed words from the question instead of explaining the answer.',
    };
  }

  // Exact or near-exact fast path
  const normalizedUser = userRaw.toLowerCase().replace(/[^a-z0-9]/g, '');
  const normalizedExp = expectedText.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (normalizedUser && normalizedUser === normalizedExp) {
    return {
      marks: 10,
      maxMarks: 10,
      isCorrect: true,
      confidence: 1,
      feedback: '10/10 marks! Exact chapter mastery.',
    };
  }

  // Check numbers/values exactness
  const expectedNums = extractNumbers(expectedText);
  const userNums = extractNumbers(userRaw);
  let numericMismatch = false;
  if (expectedNums.length > 0 && userNums.length > 0) {
    const expNumSet = new Set(expectedNums);
    const hasMatch = userNums.some((n) => expNumSet.has(n));
    if (!hasMatch) numericMismatch = true;
  }


  // Detect known chapter misconception pitfalls
  const userCharVec = buildCharNgramVector(userRaw);
  let hitPitfall = false;
  for (const pf of model.pitfalls) {
    const misSim =
      0.55 * computeStemRecall(pf.misconceptionStems, rawUserStems, model) +
      0.45 * cosineSimilarity(userCharVec, pf.misconceptionVec);
    const corrSim =
      0.55 * computeStemRecall(pf.correctionStems, rawUserStems, model) +
      0.45 * cosineSimilarity(userCharVec, pf.correctionVec);
    if (misSim >= 0.56 && misSim > corrSim + 0.14) {
      hitPitfall = true;
      break;
    }
  }

  // Find closest trained chapter KeyConcept using harmonic specificity + title match
  let matchedConceptTitle: string | undefined;
  let bestConceptScore = 0;
  const qTarget = extractQuestionTarget(questionText);
  for (const c of model.concepts) {
    const targetLink = computeStemRecall(targetStems, c.stems, model);
    const precisionLink = computeStemRecall(c.stems, targetStems, model);
    const f1 =
      targetLink + precisionLink > 0
        ? (2 * targetLink * precisionLink) / (targetLink + precisionLink)
        : 0;
    const titleStems = tokenizeContentStems(c.title);
    const titleMatch =
      titleStems.length > 0 && qTarget.subjectStems.length > 0
        ? computeStemRecall(titleStems, qTarget.subjectStems, model)
        : 0;
    const combinedConceptScore = 0.55 * f1 + 0.25 * targetLink + 0.2 * titleMatch;
    if (combinedConceptScore > bestConceptScore) {
      bestConceptScore = combinedConceptScore;
      if (targetLink >= 0.35 || titleMatch >= 0.8) {
        matchedConceptTitle = c.title;
      }
    }
  }

  // Separate prompt-shared stems & optional parenthetical examples from core answer stems
  const rawUserTokens = tokenizeRaw(userRaw);
  const asksForExample = /\b(example|instance|illustrate|scenario)\b/i.test(questionText);
  const coreExpectedText = asksForExample
    ? expectedText
    : expectedText.replace(/\([^)]{1,60}\)/g, ' ');
  const coreTargetStems = tokenizeContentStems(coreExpectedText);
  const newCoreStems = coreTargetStems.filter((s) => !questionStems.has(s));
  const newTargetStems = targetStems.filter((s) => !questionStems.has(s));
  const newExpStems = explanationStems.filter((s) => !questionStems.has(s));
  const effectiveTargetStems =
    newCoreStems.length >= 2
      ? newCoreStems
      : newTargetStems.length >= 2
      ? newTargetStems
      : targetStems;
  const effectiveExpStems = newExpStems.length >= 2 ? newExpStems : explanationStems;

  // Short-target scoring (1-3 meaningful tokens like "ATP", "Mitochondria", "Newton's Second Law")
  let rawScore = 0;
  let targetRecall = 0;
  let expRecall = 0;
  if (effectiveTargetStems.length <= 3) {
    targetRecall = computeStemRecall(effectiveTargetStems, rawUserStems, model, rawUserTokens);
    expRecall =
      effectiveExpStems.length > 0
        ? computeStemRecall(effectiveExpStems, rawUserStems, model, rawUserTokens)
        : targetRecall;
    const charSim = cosineSimilarity(userCharVec, buildCharNgramVector(expectedText));
    const diceBest =
      effectiveTargetStems.length === 1 && rawUserStems.length > 0
        ? Math.max(...rawUserStems.map((us) => diceCharSimilarity(effectiveTargetStems[0], us)))
        : 0;
    const contextBoost = expRecall * 0.45;

    rawScore = Math.max(targetRecall, charSim * 0.92, diceBest, targetRecall * 0.65 + contextBoost);
  } else {
    // Rich conceptual subjective answer scoring
    const coreRecall = computeStemRecall(effectiveTargetStems, rawUserStems, model, rawUserTokens);
    const fullRecall = computeStemRecall(targetStems, rawUserStems, model, rawUserTokens);
    targetRecall =
      newTargetStems.length >= 2 ? 0.85 * coreRecall + 0.15 * fullRecall : fullRecall;

    expRecall =
      effectiveExpStems.length > 0
        ? computeStemRecall(effectiveExpStems, rawUserStems, model, rawUserTokens)
        : targetRecall;
    const charSimExpected = cosineSimilarity(userCharVec, buildCharNgramVector(expectedText));
    const charSimCombined = cosineSimilarity(
      userCharVec,
      buildCharNgramVector(`${expectedText} ${explanationText}`)
    );
    const bigramCohesion = computeBigramCohesion(
      [...effectiveTargetStems, ...effectiveExpStems],
      rawUserStems
    );

    rawScore =
      0.54 * targetRecall +
      0.22 * expRecall +
      0.16 * Math.max(charSimExpected, charSimCombined) +
      0.08 * bigramCohesion;
  }

  // Boost from pre-compiled chapter rubrics & accepted paraphrases even before MiniLM finishes loading
  const syncRubric = findBestRubricForQuestion(
    model,
    questionText,
    expectedText,
    matchedConceptTitle
  );
  const syncParaphrases = Array.from(
    new Set([
      ...(req.acceptedParaphrases || []),
      ...(syncRubric?.acceptedParaphrases || []),
    ].filter((s) => s && s.trim().length >= 8))
  );
  if (syncParaphrases.length > 0) {
    let bestPara = 0;
    for (const para of syncParaphrases) {
      const pStems = tokenizeContentStems(para).filter((s) => !questionStems.has(s) || targetStemSet.has(s));
      const pRecall =
        pStems.length > 0
          ? computeStemRecall(pStems, rawUserStems, model, rawUserTokens)
          : 0;
      const pChar = cosineSimilarity(userCharVec, buildCharNgramVector(para));
      const pBlend = 0.72 * pRecall + 0.28 * pChar;
      if (pBlend > bestPara) bestPara = pBlend;
    }
    rawScore = Math.max(rawScore, bestPara * 0.96);
  }

  let cpAvg = 0;
  const syncKeyPoints = Array.from(
    new Set([
      ...(req.keyPoints || []),
      ...(syncRubric?.requiredPoints || []),
    ].filter((s) => s && s.trim().length >= 8))
  );
  if (syncKeyPoints.length > 0) {
    const cpScores = syncKeyPoints.map((kp) =>
      computeStemRecall(tokenizeContentStems(kp), rawUserStems, model, rawUserTokens)
    );
    cpAvg = cpScores.reduce((a, b) => a + b, 0) / cpScores.length;
    rawScore = Math.max(rawScore, 0.55 * cpAvg + 0.45 * rawScore);
  }

  // Difficulty curve calibration (generous for textbook-aligned answers)
  let difficultyMultiplier = 13.5;
  if (req.difficulty === 'easy') difficultyMultiplier = 14.5;
  if (req.difficulty === 'hard') difficultyMultiplier = 12.2;

  let marks = Math.round(Math.max(0, Math.min(10, (rawScore * 0.25 + 0.75 * Math.max(rawScore, cpAvg)) * difficultyMultiplier)));

  // Guardrail caps (never reward reversed logic, wrong numbers, or known chapter traps)
  if (numericMismatch && marks > 4) {
    marks = 4;
  }
  if (hitPitfall && marks > 4) {
    marks = 4;
  }

  const singleWordPenalty = rawUserStems.length === 1 && targetStems.length >= 5 && marks > 5;
  if (singleWordPenalty) {
    marks = 5;
  }

  const isCorrect = marks >= 6;
  const lostMarks = 10 - marks;

  // Build specific non-spoilery reason whenever any marks were lost
  let lostMarksReason: string | undefined;
  if (lostMarks > 0) {
    const reasons: string[] = [];
    if (hitPitfall) {
      reasons.push(
        `your response resembles a common chapter misconception${
          matchedConceptTitle ? ` around "${matchedConceptTitle}"` : ''
        }`
      );
    }
    if (numericMismatch) {
      reasons.push('the number or quantitative value in your answer does not match the chapter rule');
    }
    if (singleWordPenalty) {
      reasons.push('a single keyword was given where a fuller multi-part explanation was expected');
    }

    if (reasons.length === 0) {
      if (req.timedOut && rawUserStems.length <= 2) {
        reasons.push('time ran out before a complete explanation could be finished');
      } else if (targetRecall < 0.45) {
        reasons.push(
          `key concepts${
            matchedConceptTitle ? ` related to "${matchedConceptTitle}"` : ''
          } were missing from your explanation`
        );
      } else if (targetRecall < 0.78) {
        reasons.push(
          'you covered part of the main point, but left out supporting conditions or details'
        );
      } else if (expRecall < 0.45) {
        reasons.push(
          'you identified the core answer, but did not include the underlying reasoning ("how" or "why")'
        );
      } else {
        reasons.push(
          `slightly more precision in terminology was needed for full 10/10 marks at ${req.difficulty} difficulty`
        );
      }
    }

    lostMarksReason = `Lost ${lostMarks} mark${lostMarks === 1 ? '' : 's'} because ${reasons.join(' and ')}.`;
  }

  // Build encouraging, non-spoilery coaching feedback tailored to what the local chapter AI saw
  let feedback: string;
  if (hitPitfall) {
    feedback = `${marks}/10 marks — watch out for a common chapter pitfall here.`;
  } else if (numericMismatch) {
    feedback = `${marks}/10 marks — double-check the specific number or value.`;
  } else if (marks === 10) {
    feedback = `10/10 marks! Outstanding mastery${
      matchedConceptTitle ? ` of ${matchedConceptTitle}` : ''
    } — climbing at full speed!`;
  } else if (marks >= 7) {
    feedback = `${marks}/10 marks! Solid answer${
      matchedConceptTitle ? ` on ${matchedConceptTitle}` : ''
    }.`;
  } else if (marks === 6) {
    feedback = `6/10 marks — acceptable core idea, though some detail was missed.`;
  } else if (marks >= 3) {
    feedback = `${marks}/10 marks — partially on track. Connect the core mechanism or result in your own words.`;
  } else {
    feedback = `${marks}/10 marks — revisit ${
      matchedConceptTitle ? `the "${matchedConceptTitle}" concept` : 'the core chapter rule'
    } and try explaining how it works.`;
  }

  return {
    marks,
    maxMarks: 10,
    isCorrect,
    confidence: Number(Math.min(0.99, Math.max(0.45, rawScore + 0.25)).toFixed(2)),
    feedback,
    lostMarksReason,
    matchedConceptTitle,
    usedNeuralModel: false,
  };
}

function extractAutoCheckpoints(expectedText: string, explanationText: string): string[] {
  const cleaned = cleanSnippet(expectedText).replace(/\([^)]{1,60}\)/g, ' ');
  const parts = cleaned
    .split(/\s*;\s*|,\s+(?:and|while|which|then|to)\s+|\s+(?:so that|in order to|before)\s+/i)
    .map((p) => cleanSnippet(p))
    .filter((p) => p.split(/\s+/).filter(Boolean).length >= 3);

  if (parts.length >= 2) return parts.slice(0, 4);

  const expSents = splitTargetedSentences(explanationText).slice(0, 2);
  return Array.from(new Set([cleaned, ...expSents].filter((s) => s.length >= 16))).slice(0, 3);
}

function findBestRubricForQuestion(
  model: TrainedChapterModel,
  questionText: string,
  expectedText: string,
  matchedConceptTitle?: string
): TrainedRubricEntry | undefined {
  if (!model.rubrics || model.rubrics.length === 0) return undefined;
  const qStems = tokenizeContentStems(`${questionText} ${matchedConceptTitle || ''}`);
  const expStems = tokenizeContentStems(expectedText);

  let best: TrainedRubricEntry | undefined;
  let bestScore = 0;

  for (const r of model.rubrics) {
    const titleHit =
      matchedConceptTitle &&
      r.topic.toLowerCase() === matchedConceptTitle.toLowerCase()
        ? 0.45
        : 0;
    const topicSim = computeStemRecall(r.topicStems, qStems, model);
    const bodySim = computeStemRecall(expStems, r.combinedStems, model);
    const score = titleHit + 0.45 * topicSim + 0.4 * bodySim;
    if (score > bestScore && score >= 0.42) {
      bestScore = score;
      best = r;
    }
  }

  return best;
}

export async function gradeWithChapterModelAsync(
  model: TrainedChapterModel,
  req: LocalGradeRequest
): Promise<LocalGradeResult> {
  // 1. Run fast deterministic & lexical grader first (handles empty, echoes, exact match, guardrails)
  const baseResult = gradeWithChapterModel(model, req);
  const userRaw = (req.userAnswer || '').trim();
  const expectedText = (req.expectedAnswer || '').trim();
  const explanationText = (req.explanation || '').trim();
  const questionText = (req.question || '').trim();

  if (!userRaw || !expectedText || baseResult.marks === 10 || baseResult.confidence === 1) {
    return baseResult;
  }

  const lowRaw = userRaw.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (
    ['idk', 'i dont know', 'dont know', 'no idea', 'skip', 'pass', 'none', 'na', 'test', 'asdf'].includes(
      lowRaw
    )
  ) {
    return baseResult;
  }

  const rawUserStems = tokenizeContentStems(userRaw);
  const rawUserTokens = tokenizeRaw(userRaw);
  const targetStems = tokenizeContentStems(expectedText);
  const questionStems = new Set(tokenizeContentStems(questionText));

  // Preserve pure question-echo check
  if (
    rawUserStems.length >= 2 &&
    rawUserStems.every((s) => questionStems.has(s)) &&
    targetStems.some((s) => !questionStems.has(s))
  ) {
    return baseResult;
  }

  // 2. Gather chapter rubric checkpoints & valid paraphrases
  const matchedRubric = findBestRubricForQuestion(
    model,
    questionText,
    expectedText,
    baseResult.matchedConceptTitle
  );
  const checkpoints = Array.from(
    new Set([
      ...(req.keyPoints || []),
      ...(matchedRubric?.requiredPoints || []),
      ...extractAutoCheckpoints(expectedText, explanationText),
    ].map((s) => cleanSnippet(s)).filter((s) => s.length >= 10))
  ).slice(0, 6);

  const paraphrases = Array.from(
    new Set([
      ...(req.acceptedParaphrases || []),
      ...(matchedRubric?.acceptedParaphrases || []),
    ].map((s) => cleanSnippet(s)).filter((s) => s.length >= 10))
  ).slice(0, 4);

  const userSentences = userRaw
    .split(/\n+|(?<=[.!?])\s+|\s*;\s+/)
    .map((s) => cleanSnippet(s))
    .filter((s) => s.length >= 12);
  const userChunks = Array.from(new Set([userRaw, ...userSentences])).slice(0, 6);

  // 3. Batch-compute offline MiniLM neural embeddings
  const batchTexts = [
    ...userChunks,
    expectedText,
    explanationText || expectedText,
    questionText,
    ...checkpoints,
    ...paraphrases,
  ];
  const embeddings = await embedTextsLocal(batchTexts);
  const userFullVec = embeddings[0];
  if (!userFullVec) {
    return baseResult;
  }

  const userChunkVecs = embeddings.slice(0, userChunks.length);
  const expOffset = userChunks.length;
  const expectedVec = embeddings[expOffset];
  const explanationVec = embeddings[expOffset + 1];
  const questionVec = embeddings[expOffset + 2];
  const cpOffset = expOffset + 3;
  const cpVecs = embeddings.slice(cpOffset, cpOffset + checkpoints.length);
  const paraOffset = cpOffset + checkpoints.length;
  const paraVecs = embeddings.slice(paraOffset, paraOffset + paraphrases.length);

  const simToExpected = Math.max(
    ...userChunkVecs.map((v) => cosineSimilarityFloat32(v, expectedVec))
  );
  const simToExplanation = Math.max(
    ...userChunkVecs.map((v) => cosineSimilarityFloat32(v, explanationVec))
  );
  const simToQuestion = cosineSimilarityFloat32(userFullVec, questionVec);
  const simToParaphrase =
    paraVecs.length > 0
      ? Math.max(
          ...paraVecs.map((pv) =>
            Math.max(...userChunkVecs.map((uv) => cosineSimilarityFloat32(uv, pv)))
          )
        )
      : 0;

  // Evaluate atomic rubric checkpoints
  let hitCount = 0;
  let cpTotalScore = 0;
  const missedCheckpoints: string[] = [];

  checkpoints.forEach((cp, idx) => {
    const cpVec = cpVecs[idx];
    const cpNeural = Math.max(
      ...userChunkVecs.map((uv) => cosineSimilarityFloat32(uv, cpVec))
    );
    const cpLex = computeStemRecall(
      tokenizeContentStems(cp),
      rawUserStems,
      model,
      rawUserTokens
    );
    // Map MiniLM cosine similarity (0.24=noise, 0.72=strong match) into 0..1
    const cpNeuralNorm = Math.max(0, Math.min(1, (cpNeural - 0.24) / 0.46));
    const cpScore = Math.max(cpNeuralNorm, cpLex);
    cpTotalScore += cpScore;
    if (cpScore >= 0.54) {
      hitCount++;
    } else {
      missedCheckpoints.push(cp);
    }
  });

  const checkpointAvg = checkpoints.length > 0 ? cpTotalScore / checkpoints.length : 0;

  // Guard against paraphrasing only the question prompt with no answer content
  const isNeuralQuestionEcho =
    simToQuestion > simToExpected + 0.14 &&
    simToExpected < 0.42 &&
    checkpointAvg < 0.28 &&
    baseResult.marks <= 3;
  if (isNeuralQuestionEcho) {
    return {
      ...baseResult,
      marks: Math.min(baseResult.marks, 2),
      isCorrect: false,
      usedNeuralModel: true,
    };
  }

  // Calibrated semantic similarity (MiniLM cosine 0.24..0.74 -> 0..1)
  const bestSemanticSim = Math.max(simToExpected, simToExplanation * 0.94, simToParaphrase);
  const neuralNorm = Math.max(0, Math.min(1, (bestSemanticSim - 0.24) / 0.5));
  const lexicalApprox = Math.max(0, Math.min(1, baseResult.marks / 11.5));

  const semanticBlended =
    checkpoints.length > 0
      ? 0.44 * neuralNorm + 0.36 * checkpointAvg + 0.2 * lexicalApprox
      : 0.65 * neuralNorm + 0.35 * lexicalApprox;

  // Difficulty curve calibration (generous for textbook-aligned answers)
  let difficultyMultiplier = 13.5;
  if (req.difficulty === 'easy') difficultyMultiplier = 14.5;
  if (req.difficulty === 'hard') difficultyMultiplier = 12.2;

  let neuralMarks = Math.round(Math.max(0, Math.min(10, (semanticBlended * 0.2 + 0.8 * Math.max(semanticBlended, checkpointAvg)) * difficultyMultiplier)));

  // Re-apply strict deterministic guardrails (wrong numbers, chapter pitfalls, 1-word answers)
  const expectedNums = extractNumbers(expectedText);
  const userNums = extractNumbers(userRaw);
  const numericMismatch =
    expectedNums.length > 0 &&
    userNums.length > 0 &&
    !userNums.some((n) => new Set(expectedNums).has(n));
  const singleWordPenalty = rawUserStems.length === 1 && targetStems.length >= 5;

  if (numericMismatch && neuralMarks > 4) neuralMarks = 4;
  if (singleWordPenalty && neuralMarks > 5) neuralMarks = 5;

  // Preserve pitfall guardrail if base result detected a chapter pitfall
  const baseWasPitfall = baseResult.lostMarksReason?.includes('common chapter misconception');
  if (baseWasPitfall && neuralMarks > 4) neuralMarks = 4;

  // Never artificially drop a valid keyword-rich answer below its deterministic score unless neural echo triggered
  let finalMarks = Math.max(baseResult.marks, neuralMarks);

  // If user chose to download and enable Option 2 (Full Local Mini-LLM in Browser), run local LLM evaluation
  let usedLocalMiniLlm = false;
  // Fast path: if neural + rubric scoring already gave 10/10 or strong confidence, skip heavy generative round-trip for speed
  const skipLlmRoundtrip = finalMarks >= 10 || (baseResult.confidence >= 0.78 && neuralMarks >= 8);
  if (isLocalMiniLlmEnabled() && !skipLlmRoundtrip) {
    try {
      const llmEval = await evaluateAnswerWithLocalMiniLlm({
        question: questionText,
        expectedAnswer: expectedText,
        userAnswer: userRaw,
        difficulty: req.difficulty,
        rubricPoints: checkpoints,
      });
      if (llmEval && typeof llmEval.marks === 'number') {
        usedLocalMiniLlm = true;
        let llmMarks = llmEval.marks;
        if (numericMismatch && llmMarks > 4) llmMarks = 4;
        if (singleWordPenalty && llmMarks > 5) llmMarks = 5;
        if (baseWasPitfall && llmMarks > 4) llmMarks = 4;

        finalMarks = Math.max(finalMarks, llmMarks);
        if (llmEval.lostMarksReason && finalMarks < 10) {
          baseResult.lostMarksReason = llmEval.lostMarksReason;
        }
      }
    } catch {
      // Continue cleanly with neural + rubric scores
    }
  }

  const isCorrect = finalMarks >= 6;
  const lostMarks = 10 - finalMarks;
  const conceptLabel = baseResult.matchedConceptTitle || matchedRubric?.topic;

  let lostMarksReason = baseResult.lostMarksReason;
  if (lostMarks === 0) {
    lostMarksReason = undefined;
  } else if (
    !numericMismatch &&
    !baseWasPitfall &&
    !singleWordPenalty
  ) {
    if (matchedRubric?.missingHint && finalMarks < 9) {
      lostMarksReason = `Lost ${lostMarks} mark${lostMarks === 1 ? '' : 's'} because ${
        hitCount > 0 ? 'you covered part of the idea, though ' : ''
      }${matchedRubric.missingHint.charAt(0).toLowerCase()}${matchedRubric.missingHint.slice(1)}`;
    } else if (missedCheckpoints.length > 0 && finalMarks >= 6) {
      lostMarksReason = `Lost ${lostMarks} mark${lostMarks === 1 ? '' : 's'} because one key detail was missed (e.g., "${missedCheckpoints[0]}").`;
    } else if (finalMarks >= 7) {
      lostMarksReason = `Lost ${lostMarks} mark${lostMarks === 1 ? '' : 's'} because slightly sharper precision on ${
        conceptLabel ? `"${conceptLabel}"` : 'all chapter details'
      } was needed for 10/10.`;
    }
  }

  let feedback: string;
  if (numericMismatch || baseWasPitfall) {
    feedback = baseResult.feedback.replace(/^\d+\/10/, `${finalMarks}/10`);
  } else if (finalMarks === 10) {
    feedback = `10/10 marks! Outstanding mastery${
      conceptLabel ? ` of ${conceptLabel}` : ''
    } — climbing at full speed!`;
  } else if (finalMarks >= 7) {
    feedback = `${finalMarks}/10 marks! Solid answer${conceptLabel ? ` on ${conceptLabel}` : ''}.`;
  } else if (finalMarks === 6) {
    feedback = `6/10 marks — acceptable core idea, though some detail was missed.`;
  } else if (finalMarks >= 3) {
    feedback = `${finalMarks}/10 marks — partially on track. Connect the core mechanism or result in your own words.`;
  } else {
    feedback = `${finalMarks}/10 marks — revisit ${
      conceptLabel ? `the "${conceptLabel}" concept` : 'the core chapter rule'
    } and try explaining how it works.`;
  }

  return {
    marks: finalMarks,
    maxMarks: 10,
    isCorrect,
    confidence: Number(
      Math.min(0.99, Math.max(baseResult.confidence, bestSemanticSim + 0.18)).toFixed(2)
    ),
    feedback,
    lostMarksReason,
    matchedConceptTitle: conceptLabel,
    usedNeuralModel: true,
    usedLocalMiniLlm,
  };
}

// ============================================================================
// LOCAL AI FALLBACKS (used when cloud AI quota is exhausted or offline)
// ============================================================================

export async function answerMascotWithLocalAi(params: {
  question: string;
  courseTitle?: string;
  courseContext?: string;
  currentCoachMessage?: string;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
}): Promise<{ reply: string; usedMiniLlm: boolean }> {
  const question = (params.question || '').trim();
  const courseTitle = (params.courseTitle || 'this chapter').trim();
  const context = (params.courseContext || '').trim();
  const currentCoachMessage = (params.currentCoachMessage || '').trim();
  const recentHistory = (params.history || [])
    .filter((h) => h && typeof h.text === 'string' && h.text.trim())
    .slice(-6);

  if (!question) {
    return {
      reply: `Ask me any question about ${courseTitle} and I will help break it down!`,
      usedMiniLlm: false,
    };
  }

  const lastTurnsText = recentHistory
    .slice(-2)
    .map((h) => h.text.trim())
    .join(' ');
  const isFollowUpQuery =
    question.split(/\s+/).length <= 8 ||
    /\b(it|that|this|they|those|these|why|how|feedback|explain|more|clarify|mean|example|above|previous)\b/i.test(
      question
    );
  const effectiveQuery = isFollowUpQuery
    ? [question, lastTurnsText || currentCoachMessage].filter(Boolean).join(' ')
    : question;

  const qStems = tokenizeContentStems(effectiveQuery);
  const qVec = buildCharNgramVector(effectiveQuery);
  const qStemSet = new Set(qStems);

  interface ContextChunk {
    text: string;
    label?: string;
    lexicalScore: number;
  }

  const chunks: ContextChunk[] = [];
  const rawSegments = context
    .split(/\n+/)
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter((line) => line.length >= 20);

  for (const seg of rawSegments) {
    // Further split very long paragraphs into 1-2 sentence chunks for sharper answers
    if (seg.length > 260) {
      const sentences = seg.match(/[^.!?]+[.!?]+/g) || [seg];
      for (let i = 0; i < sentences.length; i += 2) {
        const piece = `${sentences[i] || ''} ${sentences[i + 1] || ''}`.trim();
        if (piece.length >= 20) chunks.push({ text: piece, lexicalScore: 0 });
      }
    } else {
      chunks.push({ text: seg, lexicalScore: 0 });
    }
  }

  // Enrich with any locally trained chapter model matching courseTitle
  const titleLower = courseTitle.toLowerCase();
  for (const model of inMemoryModels.values()) {
    if (
      model.stats.courseTitle.toLowerCase() === titleLower ||
      titleLower.includes(model.stats.courseTitle.toLowerCase())
    ) {
      for (const r of model.rubrics || []) {
        if (r.requiredPoints.length > 0) {
          chunks.push({
            label: r.topic,
            text: `${r.topic}: ${r.requiredPoints.join('; ')}`,
            lexicalScore: 0,
          });
        }
      }
      for (const pf of model.pitfalls || []) {
        // Pitfalls don't keep raw string fields on TrainedPitfallEntry; skip safely
        void pf;
      }
    }
  }

  if (chunks.length === 0) {
    return {
      reply: `Good question about ${courseTitle}! Review the core rule and worked example in the chapter notes, then trace how each variable or concept causes the outcome step by step.`,
      usedMiniLlm: false,
    };
  }

  for (const chunk of chunks) {
    const cStems = tokenizeContentStems(chunk.text);
    const cStemSet = new Set(cStems);
    let overlap = 0;
    for (const st of qStemSet) {
      if (cStemSet.has(st)) overlap++;
      else {
        const syns = SYNONYM_LOOKUP.get(st);
        if (syns) {
          for (const syn of syns) {
            if (cStemSet.has(syn)) {
              overlap += 0.7;
              break;
            }
          }
        }
      }
    }
    const stemRatio = qStemSet.size > 0 ? overlap / qStemSet.size : 0;
    const charSim = cosineSimilarity(qVec, buildCharNgramVector(chunk.text));
    chunk.lexicalScore = stemRatio * 0.65 + charSim * 0.35;
  }

  // Optional neural embedding re-ranking on top candidates
  chunks.sort((a, b) => b.lexicalScore - a.lexicalScore);
  const topPool = chunks.slice(0, 10);
  try {
    const vectors = await embedTextsLocal([effectiveQuery, ...topPool.map((c) => c.text)]);
    if (vectors && vectors.length === topPool.length + 1) {
      const qEmb = vectors[0];
      topPool.forEach((chunk, idx) => {
        const sim = cosineSimilarityFloat32(qEmb, vectors[idx + 1]);
        chunk.lexicalScore = chunk.lexicalScore * 0.45 + Math.max(0, sim) * 0.55;
      });
      topPool.sort((a, b) => b.lexicalScore - a.lexicalScore);
    }
  } catch {
    // Keep lexical ranking
  }

  const best = topPool[0];
  const second = topPool.find(
    (c) => c !== best && c.text.toLowerCase() !== best.text.toLowerCase()
  );

  // If browser mini-LLM is enabled & ready, synthesize a smooth Ollie reply grounded in the matched facts + recent conversation
  if (isLocalMiniLlmEnabled()) {
    try {
      const snippetBlock = [best.text, second?.text].filter(Boolean).join('\n');
      const historyBlock = recentHistory
        .map((h) => `${h.role === 'user' ? 'Student' : 'Ollie'}: ${h.text}`)
        .join('\n');
      const prompt = [
        `You are Ollie, a helpful owl study coach. Answer the student's latest question in 2-3 clear sentences using these chapter facts and the conversation so far.`,
        `Chapter facts:\n${snippetBlock}`,
        historyBlock ? `Recent conversation:\n${historyBlock}` : '',
        !historyBlock && currentCoachMessage
          ? `Latest coach feedback: ${currentCoachMessage}`
          : '',
        `Student: ${question}\nOllie:`,
      ]
        .filter(Boolean)
        .join('\n\n');
      const generated = await generateWithLocalMiniLlm(prompt, { maxNewTokens: 120 });
      const cleanReply = (generated || '')
        .replace(/^(?:Answer|Ollie)\s*:\s*/i, '')
        .trim();
      if (cleanReply.length >= 24) {
        return { reply: cleanReply.slice(0, 520), usedMiniLlm: true };
      }
    } catch {
      // Fall back cleanly to structured chapter synthesis
    }
  }

  const cleanBest = best.text.replace(/\s+/g, ' ').trim();
  const cleanSecond = second ? second.text.replace(/\s+/g, ' ').trim() : '';

  if (best.lexicalScore < 0.14) {
    return {
      reply: `In ${courseTitle}, focus on this core idea: ${cleanBest.slice(0, 260)}${
        cleanBest.length > 260 ? '...' : ''
      } Try connecting your question back to how this principle behaves in the chapter's main example!`,
      usedMiniLlm: false,
    };
  }

  const combined =
    cleanSecond && cleanBest.length < 180
      ? `${cleanBest} Also keep in mind: ${cleanSecond}`
      : cleanBest;

  return {
    reply: `Here is how ${courseTitle} explains that: ${combined.slice(0, 420)}${
      combined.length > 420 ? '...' : ''
    }`,
    usedMiniLlm: false,
  };
}

function shuffleWithCorrect<T>(items: T[], correctItem: T): { list: T[]; correctIndex: number } {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return {
    list: arr,
    correctIndex: Math.max(0, arr.indexOf(correctItem)),
  };
}

export function generateMcqQuizWithChapterModel(
  course: StudyCourse,
  options: {
    questionCount?: number;
    difficulty?: CustomQuizDifficulty;
    focusPrompt?: string;
    customTitle?: string;
  }
): {
  title: string;
  description: string;
  difficulty: CustomQuizDifficulty;
  questions: CustomQuizQuestion[];
} {
  trainChapterModel(course);
  const requestedCount = Math.max(3, Math.min(20, Math.round(options.questionCount || 8)));
  const targetDifficulty = options.difficulty || 'mixed';
  const focusPrompt = (options.focusPrompt || '').trim();
  const focusStems = new Set(tokenizeContentStems(focusPrompt));
  const focusVec = focusPrompt ? buildCharNgramVector(focusPrompt) : null;

  interface CandidateMcq {
    prompt: string;
    correct: string;
    distractors: string[];
    explanation: string;
    difficulty: 'easy' | 'medium' | 'hard';
    relevance: number;
  }

  const candidates: CandidateMcq[] = [];
  const conceptTitles = (course.keyConcepts || [])
    .map((k) => cleanSnippet(k.title))
    .filter((t) => t.length >= 3);
  const conceptExplanations = (course.keyConcepts || [])
    .map((k) => cleanSnippet(k.explanation))
    .filter((e) => e.length >= 16);
  const sectionTakeaways = (course.summary?.sectionSummaries || [])
    .map((s) => cleanSnippet(s.takeaway))
    .filter((t) => t.length >= 16);

  const pickDistractors = (correctText: string, pool: string[], fallbackPrefix: string): string[] => {
    const correctLow = correctText.trim().toLowerCase();
    const filtered = Array.from(
      new Set(
        pool
          .map((item) => item.trim().slice(0, 180))
          .filter((item) => item.length >= 4 && item.toLowerCase() !== correctLow)
      )
    );
    const picked: string[] = [];
    const shuffled = [...filtered].sort(() => Math.random() - 0.5);
    for (const item of shuffled) {
      if (picked.length >= 3) break;
      picked.push(item);
    }
    const genericFallbacks = [
      `${fallbackPrefix} only applies when all external conditions remain static`,
      `An unrelated side-effect outside ${course.subject || 'this chapter'}`,
      `The reverse mechanism where inputs and outputs are swapped`,
    ];
    for (const fb of genericFallbacks) {
      if (picked.length >= 3) break;
      if (fb.toLowerCase() !== correctLow) picked.push(fb);
    }
    return picked.slice(0, 3);
  };

  // 1. Key Concepts -> Concept Identification & Explanation MCQs
  (course.keyConcepts || []).forEach((kc) => {
    const title = cleanSnippet(kc.title);
    const explanation = cleanSnippet(kc.explanation).slice(0, 180);
    const intuition = cleanSnippet(kc.intuition).slice(0, 180);
    const formula = cleanSnippet(kc.formulaOrRule).slice(0, 180);
    const example = cleanSnippet(kc.example).slice(0, 180);
    if (!title) return;

    if (explanation.length >= 16) {
      candidates.push({
        prompt: `Which description best captures the concept "${title}"?`,
        correct: explanation,
        distractors: pickDistractors(explanation, [...conceptExplanations, ...sectionTakeaways], title),
        explanation: intuition || explanation,
        difficulty: 'easy',
        relevance: 0,
      });

      if (conceptTitles.length >= 3) {
        candidates.push({
          prompt: `Which chapter concept matches this description: "${explanation}"?`,
          correct: title,
          distractors: pickDistractors(title, conceptTitles, 'Concept'),
          explanation: `${title}: ${intuition || explanation}`,
          difficulty: 'medium',
          relevance: 0,
        });
      }
    }

    if (formula.length >= 8) {
      candidates.push({
        prompt: `Which rule or formula governs "${title}"?`,
        correct: formula,
        distractors: pickDistractors(
          formula,
          (course.keyConcepts || []).map((k) => cleanSnippet(k.formulaOrRule)).filter(Boolean).concat(conceptExplanations),
          title
        ),
        explanation: explanation || intuition || formula,
        difficulty: 'hard',
        relevance: 0,
      });
    }

    if (example.length >= 20) {
      candidates.push({
        prompt: `Which example accurately illustrates "${title}" in action?`,
        correct: example,
        distractors: pickDistractors(
          example,
          (course.keyConcepts || []).map((k) => cleanSnippet(k.example)).filter(Boolean).concat(sectionTakeaways),
          title
        ),
        explanation: `${title} works here because: ${intuition || explanation}`,
        difficulty: 'hard',
        relevance: 0,
      });
    }
  });

  // 2. Common Pitfalls -> True Correction vs Misconception Traps
  (course.studyGuide?.commonPitfalls || []).forEach((pf) => {
    const mis = cleanSnippet(pf.misconception).slice(0, 180);
    const corr = cleanSnippet(pf.correction).slice(0, 180);
    if (mis.length < 15 || corr.length < 15) return;

    candidates.push({
      prompt: `A common mistake is thinking "${mis}". What is actually true?`,
      correct: corr,
      distractors: pickDistractors(
        corr,
        [mis, ...sectionTakeaways, ...conceptExplanations],
        'Common pitfall'
      ),
      explanation: `Avoid the trap "${mis}" — instead: ${corr}`,
      difficulty: 'hard',
      relevance: 0,
    });
  });

  // 3. Section Summaries -> Takeaway MCQs
  (course.summary?.sectionSummaries || []).forEach((sec) => {
    const heading = cleanSnippet(sec.heading);
    const takeaway = cleanSnippet(sec.takeaway).slice(0, 180);
    if (!heading || takeaway.length < 15) return;

    candidates.push({
      prompt: `What is the central takeaway from "${heading}"?`,
      correct: takeaway,
      distractors: pickDistractors(takeaway, [...sectionTakeaways, ...conceptExplanations], heading),
      explanation: cleanSnippet(sec.summary) || takeaway,
      difficulty: 'medium',
      relevance: 0,
    });
  });

  // 4. Existing Chapter Practice & Camp MCQs
  (course.practiceQuiz || []).forEach((pq) => {
    const opts = (pq.options || []).map((o) => o.trim()).filter(Boolean);
    if (!pq.question || opts.length < 2) return;
    const ci = Math.max(0, Math.min(opts.length - 1, pq.correctIndex));
    const correct = opts[ci];
    const others = opts.filter((_, i) => i !== ci);
    while (others.length < 3) {
      const extra = pickDistractors(correct, [...conceptTitles, ...sectionTakeaways], 'Option');
      others.push(extra[others.length % extra.length]);
    }
    candidates.push({
      prompt: pq.question,
      correct,
      distractors: others.slice(0, 3),
      explanation: pq.explanation || 'Review the chapter notes for details.',
      difficulty: pq.difficulty || 'medium',
      relevance: 0,
    });
  });

  (course.gamifiedCourse?.lessons || []).forEach((lesson) => {
    (lesson.quizzes || []).forEach((lq) => {
      const opts = (lq.options || []).map((o) => o.trim()).filter(Boolean);
      if (!lq.prompt || opts.length < 2) return;
      const ci = Math.max(0, Math.min(opts.length - 1, lq.correctIndex));
      const correct = opts[ci];
      const others = opts.filter((_, i) => i !== ci);
      while (others.length < 3) {
        const extra = pickDistractors(correct, [...conceptTitles, ...sectionTakeaways], 'Option');
        others.push(extra[others.length % extra.length]);
      }
      candidates.push({
        prompt: lq.prompt,
        correct,
        distractors: others.slice(0, 3),
        explanation: lq.explanation || `Covered in ${lesson.title}.`,
        difficulty: lesson.type === 'boss' ? 'hard' : lesson.type === 'practice' ? 'medium' : 'easy',
        relevance: 0,
      });
    });
  });

  // Score by focus prompt & difficulty fit
  for (const c of candidates) {
    let score = Math.random() * 0.25;
    if (targetDifficulty !== 'mixed') {
      score += c.difficulty === targetDifficulty ? 1.0 : 0.1;
    } else {
      score += 0.5;
    }
    if (focusStems.size > 0 && focusVec) {
      const cText = `${c.prompt} ${c.correct} ${c.explanation}`;
      const cStems = new Set(tokenizeContentStems(cText));
      let hit = 0;
      for (const st of focusStems) {
        if (cStems.has(st)) hit++;
      }
      const lexical = hit / focusStems.size;
      const charSim = cosineSimilarity(focusVec, buildCharNgramVector(cText));
      score += lexical * 2.0 + charSim * 1.2;
    }
    c.relevance = score;
  }

  candidates.sort((a, b) => b.relevance - a.relevance);

  const seenPrompts = new Set<string>();
  const finalQuestions: CustomQuizQuestion[] = [];
  for (let i = 0; i < candidates.length && finalQuestions.length < requestedCount; i++) {
    const c = candidates[i];
    const key = c.prompt.toLowerCase();
    if (seenPrompts.has(key)) continue;
    seenPrompts.add(key);

    const { list, correctIndex } = shuffleWithCorrect(
      [c.correct, ...c.distractors.slice(0, 3)],
      c.correct
    );
    finalQuestions.push({
      id: `locq_${Date.now()}_${finalQuestions.length + 1}`,
      prompt: c.prompt.slice(0, 500),
      options: list.map((o) => o.slice(0, 220)),
      correctIndex,
      explanation: c.explanation.slice(0, 600),
      difficulty: targetDifficulty === 'mixed' ? c.difficulty : targetDifficulty,
      timeLimitSec: c.difficulty === 'hard' ? 30 : c.difficulty === 'easy' ? 18 : 24,
    });
  }

  const title = (options.customTitle || `${course.title} Chapter Quiz`).trim().slice(0, 120);
  const description = `In-app AI generated ${finalQuestions.length}-question challenge on ${course.title}.`.slice(
    0,
    240
  );

  return {
    title,
    description,
    difficulty: targetDifficulty,
    questions: finalQuestions,
  };
}
