import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_EMAIL = 'adityashiva19912021@gmail.com';
const firebaseConfigRaw = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
) as { apiKey?: string; projectId?: string; firestoreDatabaseId?: string; oAuthClientId?: string };

async function verifyFirebaseBearerToken(
  authHeader: string | undefined
): Promise<
  | { ok: true; email: string; uid: string; displayName: string }
  | { ok: false; status: number; error: string }
> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required.',
    };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return {
      ok: false,
      status: 401,
      error: 'Missing authentication token.',
    };
  }
  if (!firebaseConfigRaw.apiKey) {
    return {
      ok: false,
      status: 500,
      error: 'Firebase configuration is missing on the server.',
    };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfigRaw.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Invalid or expired sign-in session. Please sign in again.',
      };
    }
    const payload = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        displayName?: string;
        emailVerified?: boolean;
        providerUserInfo?: Array<{ providerId?: string }>;
      }>;
    };
    const user = payload.users?.[0];
    const hasGoogleProvider = Boolean(
      user?.providerUserInfo?.some((p) => p?.providerId === 'google.com')
    );
    if (!user || !user.email || (!user.emailVerified && !hasGoogleProvider)) {
      return {
        ok: false,
        status: 403,
        error: 'A verified Google account is required.',
      };
    }
    return {
      ok: true,
      email: user.email,
      uid: user.localId || '',
      displayName: user.displayName || '',
    };
  } catch {
    return {
      ok: false,
      status: 500,
      error: 'Unable to verify account credentials.',
    };
  }
}

async function verifyAdminBearerToken(
  authHeader: string | undefined
): Promise<{ ok: true; email: string; uid: string } | { ok: false; status: number; error: string }> {
  const verified = await verifyFirebaseBearerToken(authHeader);
  if (!verified.ok) {
    return {
      ok: false,
      status: verified.status,
      error:
        verified.status === 401
          ? 'Authentication required to publish study chapters.'
          : verified.error,
    };
  }
  if (verified.email.trim().toLowerCase() !== ADMIN_EMAIL) {
    return {
      ok: false,
      status: 403,
      error: 'Curator permission is required to publish or edit library chapters.',
    };
  }
  return { ok: true, email: verified.email, uid: verified.uid };
}

const PORT = 3000;

const ADMIN_AI_KEY_DIR = path.resolve(__dirname, '.data');
const ADMIN_AI_KEY_FILE = path.resolve(ADMIN_AI_KEY_DIR, 'admin-ai-key.json');

interface AdminAiKeyConfig {
  enabled: boolean;
  customApiKey: string;
  updatedAt: number | null;
}

function loadAdminAiKeyConfig(): AdminAiKeyConfig {
  try {
    if (!fs.existsSync(ADMIN_AI_KEY_FILE)) {
      return { enabled: false, customApiKey: '', updatedAt: null };
    }
    const raw = JSON.parse(fs.readFileSync(ADMIN_AI_KEY_FILE, 'utf8')) as Partial<AdminAiKeyConfig>;
    const customApiKey = typeof raw.customApiKey === 'string' ? raw.customApiKey.trim() : '';
    const enabled = Boolean(raw.enabled && customApiKey);
    const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : null;
    return { enabled, customApiKey, updatedAt };
  } catch {
    return { enabled: false, customApiKey: '', updatedAt: null };
  }
}

function saveAdminAiKeyConfig(next: AdminAiKeyConfig): void {
  const safeTarget = path.resolve(ADMIN_AI_KEY_FILE);
  if (!safeTarget.startsWith(ADMIN_AI_KEY_DIR + path.sep)) {
    throw new Error('Invalid key storage path.');
  }
  fs.mkdirSync(ADMIN_AI_KEY_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(safeTarget, JSON.stringify(next, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

let adminAiKeyConfig: AdminAiKeyConfig = loadAdminAiKeyConfig();

// Cross-device, all-locations Firebase quota aggregation (zero Firestore quota cost)
const ACTIVE_FIREBASE_PROJECT_ID = String(firebaseConfigRaw.projectId || 'default').trim() || 'default';
const SAFE_FIREBASE_PROJECT_ID = ACTIVE_FIREBASE_PROJECT_ID.replace(/[^a-zA-Z0-9_-]/g, '_');
const FIREBASE_QUOTA_FILE = path.resolve(
  ADMIN_AI_KEY_DIR,
  `firebase-quota-totals-${SAFE_FIREBASE_PROJECT_ID}.json`
);
const MAX_QUOTA_HISTORY_DAYS = 14;
const MAX_TRACKED_DEVICES_PER_DAY = 1000;

interface DailyFirebaseQuotaRecord {
  pacificDate: string;
  reads: number;
  writes: number;
  deletes: number;
  listenerEvents: number;
  cacheHits: number;
  quotaErrorsToday: number;
  lastQuotaError: string | null;
  lastQuotaErrorAt: number | null;
  lastActivityAt: number | null;
  deviceHashes: string[];
}

interface FirebaseQuotaStore {
  days: Record<string, DailyFirebaseQuotaRecord>;
}

function createEmptyDailyFirebaseRecord(pacificDate: string): DailyFirebaseQuotaRecord {
  return {
    pacificDate,
    reads: 0,
    writes: 0,
    deletes: 0,
    listenerEvents: 0,
    cacheHits: 0,
    quotaErrorsToday: 0,
    lastQuotaError: null,
    lastQuotaErrorAt: null,
    lastActivityAt: null,
    deviceHashes: [],
  };
}

function loadFirebaseQuotaStore(): FirebaseQuotaStore {
  try {
    if (!fs.existsSync(FIREBASE_QUOTA_FILE)) {
      return { days: {} };
    }
    const raw = JSON.parse(fs.readFileSync(FIREBASE_QUOTA_FILE, 'utf8')) as Partial<FirebaseQuotaStore>;
    const days: Record<string, DailyFirebaseQuotaRecord> = {};
    if (raw && raw.days && typeof raw.days === 'object') {
      for (const [dateKey, entry] of Object.entries(raw.days)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !entry || typeof entry !== 'object') continue;
        days[dateKey] = {
          pacificDate: dateKey,
          reads: Math.max(0, Math.round(Number(entry.reads) || 0)),
          writes: Math.max(0, Math.round(Number(entry.writes) || 0)),
          deletes: Math.max(0, Math.round(Number(entry.deletes) || 0)),
          listenerEvents: Math.max(0, Math.round(Number(entry.listenerEvents) || 0)),
          cacheHits: Math.max(0, Math.round(Number(entry.cacheHits) || 0)),
          quotaErrorsToday: Math.max(0, Math.round(Number(entry.quotaErrorsToday) || 0)),
          lastQuotaError: typeof entry.lastQuotaError === 'string' ? entry.lastQuotaError.slice(0, 240) : null,
          lastQuotaErrorAt:
            typeof entry.lastQuotaErrorAt === 'number' && Number.isFinite(entry.lastQuotaErrorAt)
              ? entry.lastQuotaErrorAt
              : null,
          lastActivityAt:
            typeof entry.lastActivityAt === 'number' && Number.isFinite(entry.lastActivityAt)
              ? entry.lastActivityAt
              : null,
          deviceHashes: Array.isArray(entry.deviceHashes)
            ? entry.deviceHashes
                .filter((h): h is string => typeof h === 'string' && h.length > 0 && h.length <= 32)
                .slice(0, MAX_TRACKED_DEVICES_PER_DAY)
            : [],
        };
      }
    }
    return { days };
  } catch {
    return { days: {} };
  }
}

let firebaseQuotaStore: FirebaseQuotaStore = loadFirebaseQuotaStore();
let firebaseQuotaSaveTimer: NodeJS.Timeout | null = null;
const firebaseTelemetryLastReportByUid = new Map<string, number>();

function pruneFirebaseQuotaStore(): void {
  const keys = Object.keys(firebaseQuotaStore.days).sort();
  if (keys.length > MAX_QUOTA_HISTORY_DAYS) {
    const toRemove = keys.slice(0, keys.length - MAX_QUOTA_HISTORY_DAYS);
    for (const k of toRemove) {
      delete firebaseQuotaStore.days[k];
    }
  }
}

function flushFirebaseQuotaStoreSync(): void {
  if (firebaseQuotaSaveTimer) {
    clearTimeout(firebaseQuotaSaveTimer);
    firebaseQuotaSaveTimer = null;
  }
  try {
    pruneFirebaseQuotaStore();
    const safeTarget = path.resolve(FIREBASE_QUOTA_FILE);
    if (!safeTarget.startsWith(ADMIN_AI_KEY_DIR + path.sep)) return;
    fs.mkdirSync(ADMIN_AI_KEY_DIR, { recursive: true, mode: 0o700 });
    fs.writeFileSync(safeTarget, JSON.stringify(firebaseQuotaStore, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch {
    // non-fatal persistence error
  }
}

function scheduleFirebaseQuotaSave(): void {
  if (firebaseQuotaSaveTimer) return;
  firebaseQuotaSaveTimer = setTimeout(() => {
    flushFirebaseQuotaStoreSync();
  }, 1500);
}

function clampTelemetryInt(val: unknown, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(max, Math.round(n));
}

function hashTelemetryDeviceId(rawId: unknown, uid: string): string {
  const cleaned =
    typeof rawId === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(rawId.trim())
      ? rawId.trim()
      : uid.slice(0, 32);
  return crypto.createHash('sha256').update(`alpinova-fbq:${cleaned}`).digest('hex').slice(0, 16);
}

function getBuiltInGeminiApiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY_BETA || process.env.GEMINI_API_KEY;
  return key && key.trim() ? key.trim() : undefined;
}

function getActiveGeminiApiKey(): string | undefined {
  if (adminAiKeyConfig.enabled && adminAiKeyConfig.customApiKey) {
    return adminAiKeyConfig.customApiKey;
  }
  return getBuiltInGeminiApiKey();
}

function getActiveGeminiKeySource(): 'custom' | 'builtin' | 'none' {
  if (adminAiKeyConfig.enabled && adminAiKeyConfig.customApiKey) {
    return 'custom';
  }
  if (getBuiltInGeminiApiKey()) {
    return 'builtin';
  }
  return 'none';
}

function maskApiKey(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 10) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function scrubSecretFromMessage(msg: string, secret?: string): string {
  let out = String(msg || '');
  if (secret && secret.length >= 6) {
    out = out.split(secret).join('[REDACTED]');
  }
  return out;
}

function buildAdminAiKeyStatusPayload() {
  const hasCustomKey = Boolean(adminAiKeyConfig.customApiKey);
  const hasBuiltInKey = Boolean(getBuiltInGeminiApiKey());
  return {
    enabled: Boolean(adminAiKeyConfig.enabled && hasCustomKey),
    hasCustomKey,
    maskedCustomKey: hasCustomKey ? maskApiKey(adminAiKeyConfig.customApiKey) : null,
    hasBuiltInKey,
    activeSource: getActiveGeminiKeySource(),
    updatedAt: adminAiKeyConfig.updatedAt,
  };
}

let cachedGeminiKey = '';
let cachedAiClient: GoogleGenAI | null = null;
let cachedTtsAiClient: GoogleGenAI | null = null;

function resetGeminiClientCache(): void {
  cachedGeminiKey = '';
  cachedAiClient = null;
  cachedTtsAiClient = null;
}

function getAiClient(): GoogleGenAI {
  const activeKey = getActiveGeminiApiKey() || '';
  if (!cachedAiClient || cachedGeminiKey !== activeKey) {
    cachedGeminiKey = activeKey;
    cachedAiClient = new GoogleGenAI({
      apiKey: activeKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedTtsAiClient = new GoogleGenAI({
      apiKey: activeKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

function getTtsAiClient(): GoogleGenAI {
  const activeKey = getActiveGeminiApiKey() || '';
  if (!cachedTtsAiClient || cachedGeminiKey !== activeKey) {
    getAiClient();
  }
  return cachedTtsAiClient!;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB max PDF
  },
});

const studyResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Concise, clear title of the chapter or study source (max 120 chars).',
    },
    subject: {
      type: Type.STRING,
      description: 'Academic discipline (e.g. Biology, Microeconomics, Linear Algebra).',
    },
    difficulty: {
      type: Type.STRING,
      description: 'Must be one of: Introductory, Intermediate, Advanced.',
    },
    estimatedMinutes: {
      type: Type.INTEGER,
      description: 'Estimated total minutes to master this chapter (between 15 and 180).',
    },
    summary: {
      type: Type.OBJECT,
      properties: {
        overview: {
          type: Type.STRING,
          description: 'Clear, thorough 2-3 paragraph executive summary explaining the core thesis and big picture.',
        },
        sectionSummaries: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              heading: { type: Type.STRING },
              summary: { type: Type.STRING },
              takeaway: { type: Type.STRING },
            },
            required: ['heading', 'summary', 'takeaway'],
          },
        },
      },
      required: ['overview', 'sectionSummaries'],
    },
    keyConcepts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          explanation: { type: Type.STRING, description: 'Crystal-clear explanation of the concept.' },
          intuition: { type: Type.STRING, description: 'Simple mental model or why this works intuitively.' },
          example: { type: Type.STRING, description: 'Concrete worked example or real-world illustration.' },
          formulaOrRule: { type: Type.STRING, description: 'Key equation, definition, or governing principle (empty string if none).' },
          rubricPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 atomic checkpoint facts a student must cover to master this concept.',
          },
        },
        required: ['id', 'title', 'explanation', 'intuition', 'example', 'formulaOrRule', 'rubricPoints'],
      },
    },
    studyGuide: {
      type: Type.OBJECT,
      properties: {
        objectives: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        activeRecallPrompts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              modelAnswer: { type: Type.STRING },
            },
            required: ['question', 'modelAnswer'],
          },
        },
        commonPitfalls: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              misconception: { type: Type.STRING },
              correction: { type: Type.STRING },
            },
            required: ['misconception', 'correction'],
          },
        },
        gradingRubrics: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              topic: { type: Type.STRING },
              requiredPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              acceptedParaphrases: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              missingHint: { type: Type.STRING },
            },
            required: ['topic', 'requiredPoints', 'acceptedParaphrases', 'missingHint'],
          },
          description: '6-10 deeper chapter grading rubrics with atomic checkpoints, natural student paraphrases, and non-spoilery hints.',
        },
      },
      required: ['objectives', 'activeRecallPrompts', 'commonPitfalls', 'gradingRubrics'],
    },
    practiceQuiz: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          correctIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING },
          difficulty: { type: Type.STRING, description: 'easy, medium, or hard' },
          keyPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          acceptedParaphrases: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['id', 'question', 'options', 'correctIndex', 'explanation', 'difficulty', 'keyPoints', 'acceptedParaphrases'],
      },
    },
    flashcards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          front: { type: Type.STRING, description: 'Prompt or question on front of flashcard.' },
          back: { type: Type.STRING, description: 'Concise, memorable answer on back of flashcard.' },
          hint: { type: Type.STRING, description: 'Short clue without giving away the full answer.' },
          conceptTag: { type: Type.STRING, description: 'Short topic label.' },
        },
        required: ['id', 'front', 'back', 'hint', 'conceptTag'],
      },
    },
    gamifiedCourse: {
      type: Type.OBJECT,
      properties: {
        enabled: { type: Type.BOOLEAN },
        courseTitle: { type: Type.STRING, description: 'Engaging mountain-climb title for this chapter.' },
        mascotIntro: { type: Type.STRING, description: 'Warm, encouraging 1-2 sentence intro from Ollie the scholar owl.' },
        lessons: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              order: { type: Type.INTEGER, description: '1-based index starting at 1 (Base Camp) ascending to the final Summit Boss lesson.' },
              elevationLabel: { type: Type.STRING, description: 'e.g. Base Camp · 1,200m ascending up to Chapter Summit · 4,800m' },
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              xpReward: { type: Type.INTEGER },
              type: { type: Type.STRING, description: 'concept, practice, or boss' },
              explanationSlides: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    heading: { type: Type.STRING },
                    body: { type: Type.STRING },
                    keyTakeaway: { type: Type.STRING },
                    mascotTip: { type: Type.STRING },
                  },
                  required: ['heading', 'body', 'keyTakeaway', 'mascotTip'],
                },
              },
              quizzes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                    mascotReactionCorrect: { type: Type.STRING },
                    mascotReactionWrong: { type: Type.STRING },
                    keyPoints: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    acceptedParaphrases: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['id', 'prompt', 'options', 'correctIndex', 'explanation', 'mascotReactionCorrect', 'mascotReactionWrong', 'keyPoints', 'acceptedParaphrases'],
                },
              },
            },
            required: ['id', 'order', 'elevationLabel', 'title', 'subtitle', 'xpReward', 'type', 'explanationSlides', 'quizzes'],
          },
        },
      },
      required: ['enabled', 'courseTitle', 'mascotIntro', 'lessons'],
    },
  },
  required: [
    'title',
    'subject',
    'difficulty',
    'estimatedMinutes',
    'summary',
    'keyConcepts',
    'studyGuide',
    'practiceQuiz',
    'flashcards',
    'gamifiedCourse',
  ],
};

type SupportedChapterLanguage = 'English' | 'Hindi' | 'Telugu';

function normalizeChapterLanguage(raw: unknown): SupportedChapterLanguage {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'hindi' || val === 'hi' || val === 'हिन्दी') return 'Hindi';
  if (val === 'telugu' || val === 'te' || val === 'తెలుగు') return 'Telugu';
  return 'English';
}

function getChapterLanguageInstruction(language: SupportedChapterLanguage): string {
  if (language === 'Hindi') {
    return `TARGET OUTPUT LANGUAGE: Hindi (हिन्दी, Devanagari script).
Write ALL student-facing educational text strictly in clear, natural academic Hindi (Devanagari script), even if the uploaded source PDF or text is in English.
This includes: "title", "subject", "summary" (overview & sectionSummaries), "keyConcepts" (title, explanation, intuition, example, formulaOrRule explanations, rubricPoints), "studyGuide" (objectives, activeRecallPrompts, commonPitfalls, gradingRubrics), "practiceQuiz" (question, all 4 options, explanation, keyPoints, acceptedParaphrases), "flashcards" (front, back, hint, conceptTag), and "gamifiedCourse" (courseTitle, mascotIntro, lesson titles, subtitles, elevationLabel, explanationSlides, quizzes, mascotReactionCorrect, mascotReactionWrong).
Keep standard mathematical symbols, chemical formulas, numbers, and scientific units accurate.
IMPORTANT SCHEMA RULE: Keep JSON keys, all "id" values, top-level "difficulty" ("Introductory" | "Intermediate" | "Advanced"), practiceQuiz "difficulty" ("easy" | "medium" | "hard"), and lesson "type" ("concept" | "practice" | "boss") strictly as their exact English schema enum strings.`;
  }
  if (language === 'Telugu') {
    return `TARGET OUTPUT LANGUAGE: Telugu (తెలుగు, Telugu script).
Write ALL student-facing educational text strictly in clear, natural academic Telugu (Telugu script), even if the uploaded source PDF or text is in English.
This includes: "title", "subject", "summary" (overview & sectionSummaries), "keyConcepts" (title, explanation, intuition, example, formulaOrRule explanations, rubricPoints), "studyGuide" (objectives, activeRecallPrompts, commonPitfalls, gradingRubrics), "practiceQuiz" (question, all 4 options, explanation, keyPoints, acceptedParaphrases), "flashcards" (front, back, hint, conceptTag), and "gamifiedCourse" (courseTitle, mascotIntro, lesson titles, subtitles, elevationLabel, explanationSlides, quizzes, mascotReactionCorrect, mascotReactionWrong).
Keep standard mathematical symbols, chemical formulas, numbers, and scientific units accurate.
IMPORTANT SCHEMA RULE: Keep JSON keys, all "id" values, top-level "difficulty" ("Introductory" | "Intermediate" | "Advanced"), practiceQuiz "difficulty" ("easy" | "medium" | "hard"), and lesson "type" ("concept" | "practice" | "boss") strictly as their exact English schema enum strings.`;
  }
  return `TARGET OUTPUT LANGUAGE: English.
Write all student-facing educational text in clear, rigorous academic English.`;
}

function getLocalizedFallbacks(language: SupportedChapterLanguage) {
  if (language === 'Hindi') {
    return {
      untitledChapter: 'अध्ययन अध्याय',
      generalStudies: 'सामान्य अध्ययन',
      section: 'अनुभाग',
      conceptBreakdown: 'मुख्य अवधारणा',
      mascotTip: 'इसे अपने शब्दों में समझने के लिए एक पल लें!',
      reactionCorrect: 'बहुत बढ़िया! आपने यह चरण बिल्कुल सही हल किया।',
      reactionWrong: 'करीब थे! नीचे दिए गए स्पष्टीकरण को पढ़ें और आगे बढ़ें।',
      courseTitle: 'अध्याय मास्टरी क्लाइम्ब',
      mascotIntro: 'बेस कैंप से अध्याय शिखर तक चढ़ाई के लिए तैयार हैं? हर पाठ पिछले पाठ की नींव पर बना है!',
      options: ['विकल्प A', 'विकल्प B', 'विकल्प C', 'विकल्प D'],
    };
  }
  if (language === 'Telugu') {
    return {
      untitledChapter: 'అధ్యయన అధ్యాయం',
      generalStudies: 'సాధారణ అధ్యయనాలు',
      section: 'విభాగం',
      conceptBreakdown: 'కీలక భావన',
      mascotTip: 'దీన్ని ఆచరణలో ఊహించుకోవడానికి ఒక్క క్షణం ఆలోచించండి!',
      reactionCorrect: 'అద్భుతం! మీరు ఈ దశను సరిగ్గా పూర్తి చేశారు.',
      reactionWrong: 'దగ్గరగా వచ్చారు! క్రింది వివరణను చూసి ముందుకు సాగండి.',
      courseTitle: 'అధ్యాయ మాస్టరీ క్లైంబ్',
      mascotIntro: 'బేస్ క్యాంప్ నుండి అధ్యాయ శిఖరం వరకు ఎక్కడానికి సిద్ధమా? ప్రతి పాఠం మునుపటి పాఠంపై ఆధారపడి ఉంటుంది!',
      options: ['ఎంపిక A', 'ఎంపిక B', 'ఎంపిక C', 'ఎంపిక D'],
    };
  }
  return {
    untitledChapter: 'Untitled Study Chapter',
    generalStudies: 'General Studies',
    section: 'Section',
    conceptBreakdown: 'Concept Breakdown',
    mascotTip: 'Take a moment to picture this in action!',
    reactionCorrect: 'Spot on! You nailed that step.',
    reactionWrong: 'Close! Review the reasoning below and keep climbing.',
    courseTitle: 'Chapter Mastery Climb',
    mascotIntro: 'Ready to climb from Base Camp to the Chapter Summit? Each lesson builds on the last!',
    options: ['Option A', 'Option B', 'Option C', 'Option D'],
  };
}

function buildPrompt(
  studyGoal: string,
  includeGamifiedCourse: boolean,
  extraHint?: string,
  language: SupportedChapterLanguage = 'English'
): string {
  return `You are an expert academic educator and curriculum architect.
Analyze the provided textbook chapter or study source thoroughly and synthesize a complete, crystal-clear mastery package tailored for a student whose study goal is "${studyGoal}".
${extraHint ? `Source context / title hint: ${extraHint}` : ''}

${getChapterLanguageInstruction(language)}

Produce strictly accurate, well-structured educational content grounded in the source:
1. "summary": Write a clear 2-3 paragraph executive overview plus 4-6 sectionSummaries with concrete takeaways.
2. "keyConcepts": Extract 8-12 essential concepts. For each, provide a clear explanation, an intuitive mental model ("intuition"), a concrete worked example, a formulaOrRule (or "" if conceptual), and 2-3 short atomic "rubricPoints" capturing the essential ideas for grading.
3. "studyGuide": Include 5-8 measurable learning objectives, 5-6 active recall questions with model answers, 4-5 common student pitfalls/misconceptions with corrections, and 6-10 "gradingRubrics" (each with topic, 2-4 concise requiredPoints, 1-2 natural student acceptedParaphrases in simple everyday language, and a short non-spoilery missingHint).
4. "practiceQuiz": Create 8-12 multiple-choice practice questions (exactly 4 options each, 0-based correctIndex, detailed explanation, difficulty easy/medium/hard, 2-3 atomic "keyPoints", and 1-2 "acceptedParaphrases" in plain student words).
5. "flashcards": Create 14-18 high-yield flashcards for spaced repetition (concise front prompt, clear back answer, helpful hint, short conceptTag).
6. "gamifiedCourse": ${
    includeGamifiedCourse
      ? `Set enabled: true. Design an exhaustive, complete 8-to-10 lesson mastery climb ordered from Lesson 1 (foundations at Base Camp) up to the final lesson (comprehensive Chapter Summit boss synthesis) so the student masters every single topic in the source.
         - Give each lesson a distinct ascending elevationLabel (e.g., "Base Camp · 1,000m" ascending to "Chapter Summit · 5,000m", written naturally in ${language}).
         - Make the final lesson type: "boss", earlier lessons alternate thoughtfully between "concept" and "practice".
         - Each lesson MUST include 4-5 rich, distinct explanationSlides (covering multiple subtopics, concrete examples, formulas/rules, and a friendly tip from Ollie the scholar owl) and 5-7 interactive quiz questions (4 options each, 0-based correctIndex, detailed explanation, 2-3 atomic keyPoints, 1-2 plain-word acceptedParaphrases, plus short enthusiastic mascotReactionCorrect and supportive mascotReactionWrong) testing both conceptual understanding and application.
         - Award xpReward between 60 and 150 depending on lesson depth.`
      : `Set enabled: false, courseTitle: "", mascotIntro: "", and lessons: []`
  }

Make sure every single ID is unique, alphanumeric with underscores/hyphens (e.g. "concept_1", "lesson_1", "q_1", "card_1"), and every correctIndex is within 0..3.`;
}

function sanitizeStudyPayload(
  raw: any,
  generateGamified: boolean,
  language: SupportedChapterLanguage = 'English'
) {
  const fb = getLocalizedFallbacks(language);
  const difficulty = ['Introductory', 'Intermediate', 'Advanced'].includes(raw?.difficulty)
    ? raw.difficulty
    : 'Intermediate';

  const lessons = Array.isArray(raw?.gamifiedCourse?.lessons)
    ? raw.gamifiedCourse.lessons.map((lesson: any, idx: number) => ({
        id: `lesson_${idx + 1}`,
        order: Number.isFinite(lesson?.order) ? lesson.order : idx + 1,
        elevationLabel: String(lesson?.elevationLabel || `Stage ${idx + 1}`),
        title: String(lesson?.title || `Lesson ${idx + 1}`).slice(0, 120),
        subtitle: String(lesson?.subtitle || '').slice(0, 200),
        xpReward: Math.min(200, Math.max(30, Number(lesson?.xpReward) || 60)),
        type: ['concept', 'practice', 'boss'].includes(lesson?.type) ? lesson.type : idx === raw.gamifiedCourse.lessons.length - 1 ? 'boss' : 'concept',
        explanationSlides: Array.isArray(lesson?.explanationSlides)
          ? lesson.explanationSlides.slice(0, 8).map((s: any) => ({
              heading: String(s?.heading || fb.conceptBreakdown),
              body: String(s?.body || ''),
              keyTakeaway: String(s?.keyTakeaway || ''),
              mascotTip: String(s?.mascotTip || fb.mascotTip),
            }))
          : [],
        quizzes: Array.isArray(lesson?.quizzes)
          ? lesson.quizzes.slice(0, 10).map((q: any, qIdx: number) => {
              const opts = Array.isArray(q?.options) && q.options.length >= 2
                ? q.options.slice(0, 4).map(String)
                : fb.options;
              const ci = Number(q?.correctIndex);
              return {
                id: `lq_${idx + 1}_${qIdx + 1}`,
                prompt: String(q?.prompt || ''),
                options: opts,
                correctIndex: Number.isInteger(ci) && ci >= 0 && ci < opts.length ? ci : 0,
                explanation: String(q?.explanation || ''),
                mascotReactionCorrect: String(q?.mascotReactionCorrect || fb.reactionCorrect),
                mascotReactionWrong: String(q?.mascotReactionWrong || fb.reactionWrong),
                keyPoints: Array.isArray(q?.keyPoints) ? q.keyPoints.slice(0, 4).map(String) : [],
                acceptedParaphrases: Array.isArray(q?.acceptedParaphrases) ? q.acceptedParaphrases.slice(0, 3).map(String) : [],
              };
            })
          : [],
      }))
    : [];

  lessons.sort((a: any, b: any) => a.order - b.order);

  const practiceQuiz = Array.isArray(raw?.practiceQuiz)
    ? raw.practiceQuiz.slice(0, 15).map((q: any, idx: number) => {
        const opts = Array.isArray(q?.options) && q.options.length >= 2
          ? q.options.slice(0, 4).map(String)
          : fb.options;
        const ci = Number(q?.correctIndex);
        return {
          id: `pq_${idx + 1}`,
          question: String(q?.question || ''),
          options: opts,
          correctIndex: Number.isInteger(ci) && ci >= 0 && ci < opts.length ? ci : 0,
          explanation: String(q?.explanation || ''),
          difficulty: ['easy', 'medium', 'hard'].includes(q?.difficulty) ? q.difficulty : 'medium',
          keyPoints: Array.isArray(q?.keyPoints) ? q.keyPoints.slice(0, 4).map(String) : [],
          acceptedParaphrases: Array.isArray(q?.acceptedParaphrases) ? q.acceptedParaphrases.slice(0, 3).map(String) : [],
        };
      })
    : [];

  const flashcards = Array.isArray(raw?.flashcards)
    ? raw.flashcards.slice(0, 20).map((c: any, idx: number) => ({
        id: `fc_${idx + 1}`,
        front: String(c?.front || '').slice(0, 580),
        back: String(c?.back || '').slice(0, 1180),
        hint: String(c?.hint || '').slice(0, 380),
        conceptTag: String(c?.conceptTag || 'Core').slice(0, 75),
      }))
    : [];

  const keyConcepts = Array.isArray(raw?.keyConcepts)
    ? raw.keyConcepts.slice(0, 15).map((k: any, idx: number) => ({
        id: `kc_${idx + 1}`,
        title: String(k?.title || `Concept ${idx + 1}`),
        explanation: String(k?.explanation || ''),
        intuition: String(k?.intuition || ''),
        example: String(k?.example || ''),
        formulaOrRule: String(k?.formulaOrRule || ''),
        rubricPoints: Array.isArray(k?.rubricPoints) ? k.rubricPoints.slice(0, 5).map(String) : [],
      }))
    : [];

  return {
    title: String(raw?.title || fb.untitledChapter).slice(0, 150),
    subject: String(raw?.subject || fb.generalStudies).slice(0, 75),
    difficulty,
    estimatedMinutes: Math.min(240, Math.max(10, Number(raw?.estimatedMinutes) || 35)),
    summary: {
      overview: String(raw?.summary?.overview || ''),
      sectionSummaries: Array.isArray(raw?.summary?.sectionSummaries)
        ? raw.summary.sectionSummaries.slice(0, 10).map((s: any) => ({
            heading: String(s?.heading || fb.section),
            summary: String(s?.summary || ''),
            takeaway: String(s?.takeaway || ''),
          }))
        : [],
    },
    keyConcepts,
    studyGuide: {
      objectives: Array.isArray(raw?.studyGuide?.objectives)
        ? raw.studyGuide.objectives.slice(0, 10).map(String)
        : [],
      activeRecallPrompts: Array.isArray(raw?.studyGuide?.activeRecallPrompts)
        ? raw.studyGuide.activeRecallPrompts.slice(0, 10).map((p: any) => ({
            question: String(p?.question || ''),
            modelAnswer: String(p?.modelAnswer || ''),
          }))
        : [],
      commonPitfalls: Array.isArray(raw?.studyGuide?.commonPitfalls)
        ? raw.studyGuide.commonPitfalls.slice(0, 10).map((p: any) => ({
            misconception: String(p?.misconception || ''),
            correction: String(p?.correction || ''),
          }))
        : [],
      gradingRubrics: Array.isArray(raw?.studyGuide?.gradingRubrics)
        ? raw.studyGuide.gradingRubrics.slice(0, 12).map((r: any) => ({
            topic: String(r?.topic || ''),
            requiredPoints: Array.isArray(r?.requiredPoints) ? r.requiredPoints.slice(0, 5).map(String) : [],
            acceptedParaphrases: Array.isArray(r?.acceptedParaphrases) ? r.acceptedParaphrases.slice(0, 4).map(String) : [],
            missingHint: String(r?.missingHint || ''),
          }))
        : [],
    },
    practiceQuiz,
    flashcards,
    gamifiedCourse: {
      enabled: generateGamified && lessons.length > 0,
      courseTitle: String(raw?.gamifiedCourse?.courseTitle || raw?.title || fb.courseTitle),
      mascotIntro: String(
        raw?.gamifiedCourse?.mascotIntro || fb.mascotIntro
      ),
      lessons: generateGamified ? lessons : [],
    },
  };
}

// Ordered from strongest working non-lite primary models down to lite fallbacks (Auto default)
const MODEL_CASCADE = [
  'gemini-3-flash-preview',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-flash-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
] as const;

// Newer Gemini 4 / Helium models selectable explicitly in PDF upload (uses Interactions API + thinking_level)
const INTERACTIONS_PDF_MODELS = ['gemini-4-hydrogen', 'gemini-helium'] as const;

type AllowedModel = (typeof MODEL_CASCADE)[number];
type SelectablePdfModel = AllowedModel | (typeof INTERACTIONS_PDF_MODELS)[number];
type PdfThinkingLevel = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';

function isInteractionsPdfModel(model: string): model is (typeof INTERACTIONS_PDF_MODELS)[number] {
  return (INTERACTIONS_PDF_MODELS as readonly string[]).includes(model);
}

function sanitizeThinkingLevel(model: string, rawLevel?: unknown): PdfThinkingLevel {
  const s = String(rawLevel || '').trim().toLowerCase();
  if (model === 'gemini-helium') {
    if (s === 'minimal' || s === 'low' || s === 'medium' || s === 'high' || s === 'xhigh') {
      return s;
    }
    return 'medium';
  }
  if (model === 'gemini-4-hydrogen') {
    // gemini-4-hydrogen does NOT support 'minimal' (returns 400); map to 'low'
    if (s === 'minimal') return 'low';
    if (s === 'low' || s === 'medium' || s === 'high' || s === 'xhigh') {
      return s;
    }
    return 'medium';
  }
  return 'medium';
}

function getStartupTimeoutMsForThinking(level: PdfThinkingLevel): number {
  switch (level) {
    case 'minimal':
      return 25000;
    case 'low':
      return 35000;
    case 'medium':
      return 55000;
    case 'high':
      return 90000;
    case 'xhigh':
      return 150000;
    default:
      return 55000;
  }
}

function toJsonSchema(schema: any): any {
  if (!schema || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) return schema.map(toJsonSchema);
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'type' && typeof v === 'string') {
      out[k] = v.toLowerCase();
    } else if (k === 'properties' && v && typeof v === 'object') {
      const props: Record<string, any> = {};
      for (const [pk, pv] of Object.entries(v)) {
        props[pk] = toJsonSchema(pv);
      }
      out[k] = props;
    } else if (k === 'items') {
      out[k] = toJsonSchema(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

const studyResponseJsonSchema = toJsonSchema(studyResponseSchema);

function buildCascadeOrder(preferredModel?: string): SelectablePdfModel[] {
  if (preferredModel && isInteractionsPdfModel(preferredModel)) {
    return [preferredModel, ...MODEL_CASCADE];
  }
  if (preferredModel && (MODEL_CASCADE as readonly string[]).includes(preferredModel)) {
    const picked = preferredModel as AllowedModel;
    return [picked, ...MODEL_CASCADE.filter((m) => m !== picked)];
  }
  return [...MODEL_CASCADE];
}

function shouldFallbackToNextModel(err: any): boolean {
  const status = err?.status ?? err?.code ?? err?.error?.code;
  const msg = String(err?.message || err?.error?.message || '').toLowerCase();
  return (
    err?.name === 'AbortError' ||
    err?.name === 'TimeoutError' ||
    status === 503 ||
    status === 429 ||
    status === 404 ||
    status === 403 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    msg.includes('high demand') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('not_found') ||
    msg.includes('not found') ||
    msg.includes('permission_denied') ||
    msg.includes('subscription') ||
    msg.includes('billing') ||
    msg.includes('not supported') ||
    msg.includes('empty response') ||
    msg.includes('aborted') ||
    msg.includes('timeout') ||
    msg.includes('econnreset')
  );
}

function isTransientModelError(err: any): boolean {
  const status = err?.status ?? err?.code ?? err?.error?.code;
  const msg = String(err?.message || err?.error?.message || '').toLowerCase();
  return (
    status === 503 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    msg.includes('high demand') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('resource_exhausted') ||
    msg.includes('timeout') ||
    msg.includes('econnreset')
  );
}

function isQuotaError(err: any): boolean {
  const status = err?.status ?? err?.code ?? err?.error?.code;
  const msg = String(err?.message || err?.error?.message || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests')
  );
}

const SHARED_QUOTA_BUCKETS: Record<string, string> = {
  'gemini-3-flash-preview': 'gemini-3-flash',
  'gemini-3.8-flash': 'gemini-3.8-flash',
  'gemini-3.7-flash': 'gemini-3.8-flash',
  'gemini-flash-latest': 'gemini-3.8-flash',
  'gemini-3.6-flash': 'gemini-3.6-flash',
  'gemini-3.5-flash': 'gemini-3.6-flash',
};

const quotaBucketCooldownUntil = new Map<string, number>();

function getQuotaBucketForModel(model: string): string {
  return SHARED_QUOTA_BUCKETS[model] || model;
}

function formatRetryDuration(ms: number): string {
  const totalSeconds = Math.max(1, Math.ceil(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const totalMinutes = Math.ceil(totalSeconds / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function extractQuotaCooldownInfo(err: any): {
  bucketModel?: string;
  retryMs: number;
  isDailyLimit: boolean;
} {
  const rawMessage = String(err?.message || err?.error?.message || '');
  const lower = rawMessage.toLowerCase();
  const isDailyLimit =
    lower.includes('per day') || lower.includes('generaterequestsperday');

  let retryMs = isDailyLimit ? 15 * 60 * 1000 : 60 * 1000;
  let bucketModel: string | undefined;

  // Parse Google RPC RetryInfo delay (e.g. "retryDelay":"9298s" or "retry in 2h34m58s")
  const retryDelayMatch = rawMessage.match(/"retryDelay"\s*:\s*"([0-9.]+)s"/i);
  if (retryDelayMatch) {
    const secs = Number(retryDelayMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      retryMs = Math.min(6 * 60 * 60 * 1000, Math.max(15 * 1000, Math.round(secs * 1000)));
    }
  } else {
    const humanMatch = rawMessage.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:([0-9.]+)s)?/i);
    if (humanMatch && (humanMatch[1] || humanMatch[2] || humanMatch[3])) {
      const h = Number(humanMatch[1] || 0);
      const m = Number(humanMatch[2] || 0);
      const s = Number(humanMatch[3] || 0);
      const totalMs = Math.round((h * 3600 + m * 60 + s) * 1000);
      if (totalMs > 0) {
        retryMs = Math.min(6 * 60 * 60 * 1000, Math.max(15 * 1000, totalMs));
      }
    }
  }

  // Parse underlying quota bucket model (e.g. "quotaDimensions":{"model":"gemini-3.8-flash"})
  const modelDimMatch = rawMessage.match(/"quotaDimensions"\s*:\s*\{[^}]*"model"\s*:\s*"([^"]+)"/i);
  if (modelDimMatch?.[1]) {
    bucketModel = modelDimMatch[1].trim();
  } else {
    const textModelMatch = rawMessage.match(/limit:\s*\d+\s*,\s*model:\s*([a-z0-9._-]+)/i);
    if (textModelMatch?.[1]) {
      bucketModel = textModelMatch[1].trim();
    }
  }

  return { bucketModel, retryMs, isDailyLimit };
}

function getModelCooldownRemainingMs(model: string): number {
  const now = Date.now();
  const stat = modelStats.get(model);
  const modelUntil = stat?.cooldownUntil || 0;
  const bucketUntil = quotaBucketCooldownUntil.get(getQuotaBucketForModel(model)) || 0;
  const directBucketUntil = quotaBucketCooldownUntil.get(model) || 0;
  return Math.max(0, Math.max(modelUntil, bucketUntil, directBucketUntil) - now);
}

function buildFriendlyQuotaError(retryMs: number, isDailyLimit: boolean): Error & { status: number } {
  const waitLabel = retryMs > 0 ? formatRetryDuration(retryMs) : 'a little while';
  const msg = isDailyLimit
    ? `All available Gemini free-tier models have reached today's request limit (retry in ~${waitLabel}). To continue right away, select a billing-enabled API key in Settings > Secrets, or try again after the quota resets.`
    : `Gemini API rate limit reached across available models (retry in ~${waitLabel}). Please wait a moment and try again.`;
  const error = new Error(msg) as Error & { status: number };
  error.status = 429;
  return error;
}

function getClientForModel(_model: string) {
  return getTtsAiClient();
}

type GeminiFeatureKey =
  | 'pdf'
  | 'mascotChat'
  | 'quizAi'
  | 'grade'
  | 'tts'
  | 'lyria'
  | 'liveCall';

interface FeatureQuotaStats {
  label: string;
  requestsToday: number;
  successToday: number;
  quotaHitsToday: number;
  errorToday: number;
  lastStatus: 'ok' | 'quota' | 'error' | 'idle';
  lastModel: string | null;
  lastAt: number | null;
}

interface ModelQuotaStats {
  model: string;
  requestsToday: number;
  successToday: number;
  quotaHitsToday: number;
  errorToday: number;
  status: 'healthy' | 'quota_cooldown' | 'degraded' | 'unknown';
  lastStatusCode: number | null;
  lastError: string | null;
  lastUsedAt: number | null;
  cooldownUntil: number;
}

const FEATURE_LABELS: Record<GeminiFeatureKey, string> = {
  pdf: 'PDF Chapter Extraction',
  mascotChat: 'Ollie Text Chat',
  quizAi: 'Admin Quiz AI Generator',
  grade: 'Subjective Answer Grader',
  tts: 'Ollie Cloud Voice (TTS)',
  lyria: 'Lyria Cloud Music',
  liveCall: 'Ollie Live Voice Call',
};

function getPacificDateKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

const serverStartedAt = Date.now();
let telemetryDateKey = getPacificDateKey();
const featureStats = new Map<GeminiFeatureKey, FeatureQuotaStats>();
const modelStats = new Map<string, ModelQuotaStats>();

function initTelemetryMaps() {
  (Object.keys(FEATURE_LABELS) as GeminiFeatureKey[]).forEach((key) => {
    featureStats.set(key, {
      label: FEATURE_LABELS[key],
      requestsToday: 0,
      successToday: 0,
      quotaHitsToday: 0,
      errorToday: 0,
      lastStatus: 'idle',
      lastModel: null,
      lastAt: null,
    });
  });
  for (const model of [...MODEL_CASCADE, ...INTERACTIONS_PDF_MODELS]) {
    modelStats.set(model, {
      model,
      requestsToday: 0,
      successToday: 0,
      quotaHitsToday: 0,
      errorToday: 0,
      status: 'unknown',
      lastStatusCode: null,
      lastError: null,
      lastUsedAt: null,
      cooldownUntil: 0,
    });
  }
}

initTelemetryMaps();

function ensureTelemetryDate() {
  const today = getPacificDateKey();
  if (today !== telemetryDateKey) {
    telemetryDateKey = today;
    quotaBucketCooldownUntil.clear();
    initTelemetryMaps();
  }
}

function recordGeminiEvent(params: {
  feature: GeminiFeatureKey;
  model: string;
  ok: boolean;
  err?: any;
}) {
  ensureTelemetryDate();
  const now = Date.now();
  const quotaHit = !params.ok && isQuotaError(params.err);
  const rawStatus = params.err?.status ?? params.err?.code ?? params.err?.error?.code;
  const statusCode =
    typeof rawStatus === 'number'
      ? rawStatus
      : quotaHit
      ? 429
      : params.ok
      ? 200
      : 500;
  const errMsg = !params.ok
    ? String(params.err?.message || params.err?.error?.message || 'Unknown error').slice(0, 220)
    : null;

  const feat = featureStats.get(params.feature) || {
    label: FEATURE_LABELS[params.feature],
    requestsToday: 0,
    successToday: 0,
    quotaHitsToday: 0,
    errorToday: 0,
    lastStatus: 'idle' as const,
    lastModel: null,
    lastAt: null,
  };
  feat.requestsToday += 1;
  if (params.ok) {
    feat.successToday += 1;
    feat.lastStatus = 'ok';
  } else if (quotaHit) {
    feat.quotaHitsToday += 1;
    feat.lastStatus = 'quota';
  } else {
    feat.errorToday += 1;
    feat.lastStatus = 'error';
  }
  feat.lastModel = params.model;
  feat.lastAt = now;
  featureStats.set(params.feature, feat);

  const m = modelStats.get(params.model) || {
    model: params.model,
    requestsToday: 0,
    successToday: 0,
    quotaHitsToday: 0,
    errorToday: 0,
    status: 'unknown' as const,
    lastStatusCode: null,
    lastError: null,
    lastUsedAt: null,
    cooldownUntil: 0,
  };
  m.requestsToday += 1;
  m.lastUsedAt = now;
  m.lastStatusCode = statusCode;
  if (params.ok) {
    m.successToday += 1;
    m.status = 'healthy';
    m.lastError = null;
    m.cooldownUntil = 0;
    quotaBucketCooldownUntil.delete(getQuotaBucketForModel(params.model));
    quotaBucketCooldownUntil.delete(params.model);
  } else if (quotaHit) {
    const info = extractQuotaCooldownInfo(params.err);
    const cooldownUntil = now + info.retryMs;
    m.quotaHitsToday += 1;
    m.status = 'quota_cooldown';
    m.lastError = info.isDailyLimit
      ? `Daily quota reached (retry in ~${formatRetryDuration(info.retryMs)})`
      : `Rate limit reached (retry in ~${formatRetryDuration(info.retryMs)})`;
    m.cooldownUntil = Math.max(m.cooldownUntil || 0, cooldownUntil);

    const mappedBucket = getQuotaBucketForModel(params.model);
    quotaBucketCooldownUntil.set(
      mappedBucket,
      Math.max(quotaBucketCooldownUntil.get(mappedBucket) || 0, cooldownUntil)
    );
    if (info.bucketModel) {
      quotaBucketCooldownUntil.set(
        info.bucketModel,
        Math.max(quotaBucketCooldownUntil.get(info.bucketModel) || 0, cooldownUntil)
      );
    }
  } else {
    m.errorToday += 1;
    m.status = 'degraded';
    m.lastError = errMsg;
  }
  modelStats.set(params.model, m);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function inferStreamingStage(accumulated: string): string {
  if (accumulated.includes('"gamifiedCourse"')) {
    return 'Designing bottom-to-top gamified climb lessons...';
  }
  if (accumulated.includes('"flashcards"')) {
    return 'Creating SM-2 spaced repetition flashcards...';
  }
  if (accumulated.includes('"practiceQuiz"')) {
    return 'Drafting interactive practice quiz...';
  }
  if (accumulated.includes('"studyGuide"')) {
    return 'Building active recall study guide & pitfalls...';
  }
  if (accumulated.includes('"keyConcepts"')) {
    return 'Extracting key concepts, intuition & examples...';
  }
  return 'Synthesizing chapter overview & section summaries...';
}

async function generateTextWithFallback(params: {
  contents: any;
  systemInstruction: string;
  preferredModel?: string;
  feature?: GeminiFeatureKey;
}): Promise<{ text: string; modelUsed: string }> {
  let lastError: any;
  const cascade = buildCascadeOrder(params.preferredModel).filter(
    (m): m is AllowedModel => !isInteractionsPdfModel(m)
  );

  for (let mIdx = 0; mIdx < cascade.length; mIdx++) {
    const model = cascade[mIdx];
    const client = getClientForModel(model);
    try {
      const response = await client.models.generateContent({
        model,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          abortSignal: AbortSignal.timeout(15000),
        },
      });
      const text = response.text?.trim() || '';
      if (!text) {
        throw new Error(`Model ${model} returned an empty response.`);
      }
      if (params.feature) {
        recordGeminiEvent({ feature: params.feature, model, ok: true });
      }
      return {
        text,
        modelUsed: model,
      };
    } catch (err: any) {
      lastError = err;
      if (params.feature) {
        recordGeminiEvent({ feature: params.feature, model, ok: false, err });
      }
      const errMsg = String(err?.message || err).slice(0, 180);
      console.warn(`[Gemini] ${model} failed, trying next model:`, errMsg);
      if (!shouldFallbackToNextModel(err)) {
        throw err;
      }
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  const allowedNativeOrigins = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
  ]);
  app.use((req, res, next) => {
    const origin = String(req.headers.origin || '');
    if (origin && allowedNativeOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS' && origin && allowedNativeOrigins.has(origin)) {
      return res.sendStatus(204);
    }
    next();
  });
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/models', (_req, res) => {
    res.json({ cascade: MODEL_CASCADE });
  });

  app.post('/api/analyze-pdf', upload.single('file'), async (req, res) => {
    const wantsStream = req.query.stream === '1';

    const sendEvent = (payload: Record<string, unknown>) => {
      if (wantsStream && !res.writableEnded) {
        res.write(`${JSON.stringify(payload)}\n`);
      }
    };

    try {
      const authCheck = await verifyAdminBearerToken(req.headers.authorization);
      if (!authCheck.ok) {
        return res.status(authCheck.status).json({ error: authCheck.error });
      }

      if (!getActiveGeminiApiKey()) {
        return res.status(500).json({
          error: 'No Gemini API key is configured. Please add a built-in key or enable your custom admin API key in Settings.',
        });
      }

      const studyGoal = String(req.body?.studyGoal || 'Deep Mastery');
      const language = normalizeChapterLanguage(req.body?.language);
      const generateGamifiedCourse = String(req.body?.generateGamifiedCourse ?? 'true') !== 'false';
      const titleHint = String(req.body?.titleHint || '');
      const preferredModel = typeof req.body?.preferredModel === 'string' ? req.body.preferredModel.trim() : undefined;
      const requestedThinkingLevel = req.body?.thinkingLevel;
      const textContent = typeof req.body?.textContent === 'string' ? req.body.textContent.trim() : '';

      const parts: any[] = [];
      const interactionInput: any[] = [];

      if (req.file) {
        if (req.file.mimetype !== 'application/pdf' && !req.file.originalname.toLowerCase().endsWith('.pdf')) {
          return res.status(400).json({ error: 'Please upload a valid PDF (.pdf) file.' });
        }
        const pdfBase64 = req.file.buffer.toString('base64');
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: pdfBase64,
          },
        });
        interactionInput.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: pdfBase64,
        });
      } else if (textContent.length >= 80) {
        const slicedText = `SOURCE MATERIAL:\n${textContent.slice(0, 80000)}`;
        parts.push({
          text: slicedText,
        });
        interactionInput.push({
          type: 'text',
          text: slicedText,
        });
      } else {
        return res.status(400).json({
          error: 'Please upload a textbook PDF file or paste at least 80 characters of study material.',
        });
      }

      const builtPrompt = buildPrompt(
        studyGoal,
        generateGamifiedCourse,
        titleHint || req.file?.originalname,
        language
      );
      parts.push({
        text: builtPrompt,
      });
      interactionInput.push({
        type: 'text',
        text: builtPrompt,
      });

      if (wantsStream) {
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
      }

      const expectedChars = generateGamifiedCourse ? 26000 : 7500;
      const sourceFileName = req.file?.originalname || titleHint || 'Pasted Study Excerpt';
      const cascade = buildCascadeOrder(preferredModel);

      let rawText = '';
      let modelUsed = cascade[0] as string;
      let lastError: any;
      let succeeded = false;

      const systemLanguageNote =
        language === 'Hindi'
          ? ' Write all educational content in natural academic Hindi (Devanagari script), while keeping JSON enum values ("Introductory"/"Intermediate"/"Advanced", "easy"/"medium"/"hard", "concept"/"practice"/"boss") and IDs in ASCII.'
          : language === 'Telugu'
          ? ' Write all educational content in natural academic Telugu (Telugu script), while keeping JSON enum values ("Introductory"/"Intermediate"/"Advanced", "easy"/"medium"/"hard", "concept"/"practice"/"boss") and IDs in ASCII.'
          : ' Write all educational content in clear academic English.';

      const systemInstruction =
        'You are Alpinova™, a rigorous yet encouraging academic study mentor. Always ground every explanation, flashcard, quiz, and lesson directly in the uploaded source material.' +
        systemLanguageNote;

      // Instant pass across all models (explicit Gemini 4/Helium choice or strongest non-lite -> lite fallbacks)
      for (let mIdx = 0; mIdx < cascade.length && !succeeded; mIdx++) {
        const model = cascade[mIdx];
        const isFallback = mIdx > 0;
        const usesInteractions = isInteractionsPdfModel(model);
        const thinkingLevel = usesInteractions
          ? sanitizeThinkingLevel(model, requestedThinkingLevel)
          : undefined;
        const startupTimeoutMs = thinkingLevel
          ? getStartupTimeoutMsForThinking(thinkingLevel)
          : 18000;
        const baseEtaSeconds = generateGamifiedCourse
          ? thinkingLevel === 'xhigh'
            ? 85
            : thinkingLevel === 'high'
            ? 55
            : thinkingLevel === 'low' || thinkingLevel === 'minimal'
            ? 24
            : 34
          : thinkingLevel === 'xhigh'
          ? 45
          : thinkingLevel === 'high'
          ? 30
          : 16;
        const client = getClientForModel(model);
        const startedAt = Date.now();
        rawText = '';

        sendEvent({
          type: 'progress',
          percent: isFallback ? Math.min(24, 12 + mIdx * 2) : 12,
          stage: isFallback
            ? `Switching to next model (${model})...`
            : thinkingLevel
            ? `Connecting to ${model} (thinking: ${thinkingLevel}) & reading source (${language})...`
            : `Connecting to ${model} and reading source (${language})...`,
          etaSeconds: baseEtaSeconds,
          model,
          fallbackActive: isFallback,
        });

        const startupAbort = new AbortController();
        const firstChunkTimer = setTimeout(() => {
          startupAbort.abort(new Error(`${model} startup timeout`));
        }, startupTimeoutMs);

        try {
          let lastEmitAt = 0;
          let gotFirstChunk = false;
          let notifiedThinking = false;

          const emitStreamingProgress = (chunkText: string) => {
            if (!chunkText) return;
            rawText += chunkText;

            const now = Date.now();
            if (now - lastEmitAt >= 280) {
              lastEmitAt = now;
              const ratio = Math.min(0.95, rawText.length / expectedChars);
              const percent = Math.min(92, Math.max(20, Math.round(20 + ratio * 72)));
              const elapsedSec = (now - startedAt) / 1000;

              let etaSeconds = Math.max(3, Math.round((1 - ratio) * 20));
              if (rawText.length >= 400 && elapsedSec > 1.2) {
                const charsPerSec = rawText.length / elapsedSec;
                const remainingChars = Math.max(400, expectedChars - rawText.length);
                etaSeconds = Math.min(45, Math.max(2, Math.round(remainingChars / charsPerSec) + 2));
              }

              sendEvent({
                type: 'progress',
                percent,
                stage: inferStreamingStage(rawText),
                etaSeconds,
                model,
                fallbackActive: isFallback,
              });
            }
          };

          if (usesInteractions && thinkingLevel) {
            const stream = await getAiClient().interactions.create(
              {
                model,
                input: interactionInput,
                system_instruction: systemInstruction,
                generation_config: {
                  thinking_level: thinkingLevel,
                },
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: studyResponseJsonSchema,
                },
                stream: true,
                store: false,
              },
              {
                signal: startupAbort.signal,
                timeout_ms: 240000,
              }
            );

            for await (const event of stream) {
              if (!gotFirstChunk && (event.event_type === 'step.start' || event.event_type === 'step.delta')) {
                gotFirstChunk = true;
                clearTimeout(firstChunkTimer);
              }
              if (
                event.event_type === 'step.delta' &&
                event.delta?.type === 'thought_summary' &&
                !notifiedThinking &&
                rawText.length === 0
              ) {
                notifiedThinking = true;
                sendEvent({
                  type: 'progress',
                  percent: 16,
                  stage: `Reasoning deeply with ${model} (${thinkingLevel})...`,
                  etaSeconds: Math.max(10, baseEtaSeconds - 4),
                  model,
                  fallbackActive: isFallback,
                });
              }
              if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
                emitStreamingProgress(event.delta.text);
              }
            }
          } else {
            const stream = await client.models.generateContentStream({
              model,
              contents: { parts },
              config: {
                responseMimeType: 'application/json',
                responseSchema: studyResponseSchema,
                abortSignal: startupAbort.signal,
                systemInstruction,
              },
            });

            for await (const chunk of stream) {
              if (!gotFirstChunk) {
                gotFirstChunk = true;
                clearTimeout(firstChunkTimer);
              }
              const chunkText = chunk.text ?? '';
              emitStreamingProgress(chunkText);
            }
          }
          clearTimeout(firstChunkTimer);

          if (!rawText.trim()) {
            throw new Error(`Model ${model} returned an empty response.`);
          }

          const parsed = JSON.parse(rawText);
          const sanitized = sanitizeStudyPayload(parsed, generateGamifiedCourse, language);

          modelUsed = model;
          succeeded = true;
          recordGeminiEvent({ feature: 'pdf', model, ok: true });

          sendEvent({
            type: 'progress',
            percent: 95,
            stage: 'Saving notes, quizzes & flashcards to your cloud library...',
            etaSeconds: 2,
            model: modelUsed,
            fallbackActive: isFallback,
          });

          if (wantsStream) {
            sendEvent({
              type: 'complete',
              data: sanitized,
              sourceFileName,
              modelUsed,
              fallbackActive: isFallback,
            });
            return res.end();
          }

          return res.json({
            data: sanitized,
            sourceFileName,
            modelUsed,
          });
        } catch (err: any) {
          clearTimeout(firstChunkTimer);
          lastError = err;
          recordGeminiEvent({ feature: 'pdf', model, ok: false, err });
          console.warn(`[AnalyzePDF] ${model} failed, advancing:`, err?.message || err);

          const canAdvance = shouldFallbackToNextModel(err) || err instanceof SyntaxError;
          if (!canAdvance) {
            throw err;
          }
        }
      }

      throw lastError || new Error('All AI models are temporarily busy. Please try again in a moment.');
    } catch (err: any) {
      console.error('Error in /api/analyze-pdf:', err);
      const message =
        err?.message || 'The models are temporarily overloaded. Please try again in a moment.';
      const status = typeof err?.status === 'number' ? err.status : 500;

      if (wantsStream && res.headersSent) {
        sendEvent({ type: 'error', error: message });
        return res.end();
      }

      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
      });
    }
  });

  app.post('/api/translate-chapter', async (req, res) => {
    const wantsStream = req.query.stream === '1';

    const sendEvent = (payload: Record<string, unknown>) => {
      if (wantsStream && !res.writableEnded) {
        res.write(`${JSON.stringify(payload)}\n`);
      }
    };

    try {
      const authCheck = await verifyAdminBearerToken(req.headers.authorization);
      if (!authCheck.ok) {
        return res.status(authCheck.status).json({ error: authCheck.error });
      }

      if (!getActiveGeminiApiKey()) {
        return res.status(500).json({
          error: 'No Gemini API key is configured. Please add a built-in key or enable your custom admin API key in Settings.',
        });
      }

      const rawTarget = String(req.body?.targetLanguage || '').trim().toLowerCase();
      if (!['english', 'hindi', 'telugu'].includes(rawTarget)) {
        return res.status(400).json({
          error: 'Please select English, Hindi, or Telugu as the target translation language.',
        });
      }
      const targetLanguage = normalizeChapterLanguage(rawTarget);
      const course = req.body?.course;
      if (!course || typeof course !== 'object') {
        return res.status(400).json({ error: 'Chapter payload is required.' });
      }

      if (wantsStream) {
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
      }

      const targetScriptHint =
        targetLanguage === 'Hindi'
          ? 'Hindi (हिन्दी in Devanagari script)'
          : targetLanguage === 'Telugu'
          ? 'Telugu (తెలుగు in Telugu script)'
          : 'English';

      const cascade = buildCascadeOrder(
        typeof req.body?.preferredModel === 'string' ? req.body.preferredModel.trim() : undefined
      ).filter((m): m is AllowedModel => !isInteractionsPdfModel(m));

      const modelsUsedSet = new Set<string>();
      const localExhaustedBuckets = new Set<string>();
      let stickyWorkingModel: AllowedModel | null = null;

      async function translateJsonChunkWithFallback<T>(params: {
        stageLabel: string;
        progressLabel: string;
        percent: number;
        chunkIndex: number;
        totalChunks: number;
        schema: Record<string, any>;
        payloadToTranslate: unknown;
      }): Promise<{ parsed: T; modelUsed: string }> {
        let lastErr: any;
        let sawQuotaErr = false;
        let sawDailyLimit = false;
        let minRetryMs = Infinity;

        const promptText = `You are a precision academic translator.
Translate ALL human-readable text values in the provided JSON into natural, accurate academic ${targetScriptHint}.

STRICT RULES:
1. Preserve 100% of the exact meaning, technical accuracy, examples, facts, explanations, and educational depth WITHOUT adding, omitting, shortening, or changing the underlying content.
2. Keep EVERY array length, item order, and element alignment 100% IDENTICAL to the input JSON.
3. For quiz questions and options: preserve the exact order of all options so the correct answer remains at its exact original index.
4. Preserve all "id" strings exactly unchanged, and preserve numbers, mathematical symbols, chemical formulas, units, and scientific notation accurately while translating descriptive text.
5. Return strictly valid JSON matching the schema.

INPUT JSON TO TRANSLATE:
${JSON.stringify(params.payloadToTranslate)}`;

        // Prefer the model that already succeeded earlier in this request so we don't re-hit exhausted aliases.
        const orderedCandidates: AllowedModel[] = stickyWorkingModel
          ? [stickyWorkingModel, ...cascade.filter((m) => m !== stickyWorkingModel)]
          : cascade;

        // Filter out models / shared quota buckets currently known to be on cooldown.
        const readyCandidates = orderedCandidates.filter((m) => {
          const bucket = getQuotaBucketForModel(m);
          if (localExhaustedBuckets.has(bucket) || localExhaustedBuckets.has(m)) return false;
          const remaining = getModelCooldownRemainingMs(m);
          if (remaining > 0) {
            sawQuotaErr = true;
            minRetryMs = Math.min(minRetryMs, remaining);
            if (remaining >= 5 * 60 * 1000) sawDailyLimit = true;
            return false;
          }
          return true;
        });

        if (readyCandidates.length === 0) {
          throw buildFriendlyQuotaError(
            Number.isFinite(minRetryMs) ? minRetryMs : 60 * 1000,
            sawDailyLimit
          );
        }

        let prevAttemptedModel: string | undefined;
        for (let mIdx = 0; mIdx < readyCandidates.length; mIdx++) {
          const model = readyCandidates[mIdx];
          const bucket = getQuotaBucketForModel(model);
          if (localExhaustedBuckets.has(bucket) || localExhaustedBuckets.has(model)) {
            continue;
          }
          const remaining = getModelCooldownRemainingMs(model);
          if (remaining > 0) {
            sawQuotaErr = true;
            minRetryMs = Math.min(minRetryMs, remaining);
            if (remaining >= 5 * 60 * 1000) sawDailyLimit = true;
            continue;
          }

          const client = getClientForModel(model);
          sendEvent({
            type: 'progress',
            percent: params.percent,
            stage: prevAttemptedModel
              ? `${params.progressLabel} (switched to fallback model)`
              : params.progressLabel,
            model,
            modelsUsed: Array.from(modelsUsedSet),
            chunkIndex: params.chunkIndex,
            totalChunks: params.totalChunks,
            ...(prevAttemptedModel ? { fallbackFrom: prevAttemptedModel } : {}),
          });
          prevAttemptedModel = model;

          try {
            const response = await client.models.generateContent({
              model,
              contents: promptText,
              config: {
                responseMimeType: 'application/json',
                responseSchema: params.schema,
                abortSignal: AbortSignal.timeout(90000),
                systemInstruction: `You translate structured educational chapter JSON faithfully into ${targetScriptHint} without changing facts, item counts, option order, or meaning.`,
              },
            });
            const raw = response.text?.trim() || '';
            if (!raw) {
              throw new Error(`Model ${model} returned an empty translation response.`);
            }
            const parsed = JSON.parse(raw) as T;
            modelsUsedSet.add(model);
            stickyWorkingModel = model;
            recordGeminiEvent({ feature: 'pdf', model, ok: true });
            return { parsed, modelUsed: model };
          } catch (err: any) {
            lastErr = err;
            recordGeminiEvent({ feature: 'pdf', model, ok: false, err });

            if (isQuotaError(err)) {
              const info = extractQuotaCooldownInfo(err);
              sawQuotaErr = true;
              if (info.isDailyLimit) sawDailyLimit = true;
              minRetryMs = Math.min(minRetryMs, info.retryMs);
              localExhaustedBuckets.add(model);
              localExhaustedBuckets.add(bucket);
              if (info.bucketModel) {
                localExhaustedBuckets.add(info.bucketModel);
              }
              if (stickyWorkingModel === model) stickyWorkingModel = null;
              console.warn(
                `[TranslateChapter] ${model} quota hit on "${params.stageLabel}" (${
                  info.isDailyLimit ? 'daily limit' : 'rate limit'
                }, retry in ~${formatRetryDuration(info.retryMs)}) — skipping bucket "${
                  info.bucketModel || bucket
                }"`
              );
              continue;
            }

            if (err?.name === 'AbortError' || err?.name === 'TimeoutError' || String(err?.message || '').toLowerCase().includes('aborted')) {
              console.warn(`[TranslateChapter] ${model} timed out after 90s on "${params.stageLabel}" — switching model`);
            } else {
              console.warn(
                `[TranslateChapter] ${model} failed on "${params.stageLabel}":`,
                String(err?.message || err).slice(0, 220)
              );
            }

            const canAdvance = shouldFallbackToNextModel(err) || err instanceof SyntaxError;
            if (!canAdvance) {
              throw err;
            }
          }
        }

        if (sawQuotaErr) {
          throw buildFriendlyQuotaError(
            Number.isFinite(minRetryMs) ? minRetryMs : 60 * 1000,
            sawDailyLimit
          );
        }
        throw lastErr || new Error('All AI models are temporarily busy. Please try again in a moment.');
      }

      const origSummary = course.summary || { overview: '', sectionSummaries: [] };
      const origSectionSummaries = Array.isArray(origSummary.sectionSummaries) ? origSummary.sectionSummaries : [];
      const origKeyConcepts = Array.isArray(course.keyConcepts) ? course.keyConcepts.slice(0, 30) : [];
      const origStudyGuide = course.studyGuide || {
        objectives: [],
        activeRecallPrompts: [],
        commonPitfalls: [],
        gradingRubrics: [],
      };
      const origObjectives = Array.isArray(origStudyGuide.objectives) ? origStudyGuide.objectives : [];
      const origPrompts = Array.isArray(origStudyGuide.activeRecallPrompts) ? origStudyGuide.activeRecallPrompts : [];
      const origPitfalls = Array.isArray(origStudyGuide.commonPitfalls) ? origStudyGuide.commonPitfalls : [];
      const origRubrics = Array.isArray(origStudyGuide.gradingRubrics) ? origStudyGuide.gradingRubrics : [];
      const origPracticeQuiz = Array.isArray(course.practiceQuiz) ? course.practiceQuiz.slice(0, 30) : [];
      const origFlashcardDrafts = Array.isArray(course.flashcardDrafts) ? course.flashcardDrafts.slice(0, 60) : [];
      const origGamified = course.gamifiedCourse || { enabled: false, courseTitle: '', mascotIntro: '', lessons: [] };
      const origLessons = Array.isArray(origGamified.lessons) ? origGamified.lessons : [];

      const lessonBatches: any[][] = [];
      for (let i = 0; i < origLessons.length; i += 6) {
        lessonBatches.push(origLessons.slice(i, i + 6));
      }
      const totalSteps = 1 + (origPracticeQuiz.length > 0 || origFlashcardDrafts.length > 0 ? 1 : 0) + lessonBatches.length;
      let completedSteps = 0;

      sendEvent({
        type: 'progress',
        percent: 8,
        stage: `Translating chapter overview, concepts & study guide to ${targetLanguage}...`,
        model: cascade[0],
        modelsUsed: [],
        chunkIndex: 1,
        totalChunks: totalSteps,
      });

      const coreSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          subject: { type: Type.STRING },
          overview: { type: Type.STRING },
          sectionSummaries: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                heading: { type: Type.STRING },
                summary: { type: Type.STRING },
                takeaway: { type: Type.STRING },
              },
              required: ['heading', 'summary', 'takeaway'],
            },
          },
          keyConcepts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                explanation: { type: Type.STRING },
                intuition: { type: Type.STRING },
                example: { type: Type.STRING },
                formulaOrRule: { type: Type.STRING },
                rubricPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['id', 'title', 'explanation', 'intuition', 'example', 'formulaOrRule', 'rubricPoints'],
            },
          },
          studyGuide: {
            type: Type.OBJECT,
            properties: {
              objectives: { type: Type.ARRAY, items: { type: Type.STRING } },
              activeRecallPrompts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    modelAnswer: { type: Type.STRING },
                  },
                  required: ['question', 'modelAnswer'],
                },
              },
              commonPitfalls: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    misconception: { type: Type.STRING },
                    correction: { type: Type.STRING },
                  },
                  required: ['misconception', 'correction'],
                },
              },
              gradingRubrics: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    topic: { type: Type.STRING },
                    requiredPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                    acceptedParaphrases: { type: Type.ARRAY, items: { type: Type.STRING } },
                    missingHint: { type: Type.STRING },
                  },
                  required: ['topic', 'requiredPoints', 'acceptedParaphrases', 'missingHint'],
                },
              },
            },
            required: ['objectives', 'activeRecallPrompts', 'commonPitfalls', 'gradingRubrics'],
          },
          gamifiedCourseTitle: { type: Type.STRING },
          gamifiedMascotIntro: { type: Type.STRING },
        },
        required: [
          'title',
          'subject',
          'overview',
          'sectionSummaries',
          'keyConcepts',
          'studyGuide',
          'gamifiedCourseTitle',
          'gamifiedMascotIntro',
        ],
      };

      const coreInput = {
        title: String(course.title || ''),
        subject: String(course.subject || ''),
        overview: String(origSummary.overview || ''),
        sectionSummaries: origSectionSummaries.map((s: any) => ({
          heading: String(s?.heading || ''),
          summary: String(s?.summary || ''),
          takeaway: String(s?.takeaway || ''),
        })),
        keyConcepts: origKeyConcepts.map((k: any) => ({
          id: String(k?.id || ''),
          title: String(k?.title || ''),
          explanation: String(k?.explanation || ''),
          intuition: String(k?.intuition || ''),
          example: String(k?.example || ''),
          formulaOrRule: String(k?.formulaOrRule || ''),
          rubricPoints: Array.isArray(k?.rubricPoints) ? k.rubricPoints.map(String) : [],
        })),
        studyGuide: {
          objectives: origObjectives.map(String),
          activeRecallPrompts: origPrompts.map((p: any) => ({
            question: String(p?.question || ''),
            modelAnswer: String(p?.modelAnswer || ''),
          })),
          commonPitfalls: origPitfalls.map((p: any) => ({
            misconception: String(p?.misconception || ''),
            correction: String(p?.correction || ''),
          })),
          gradingRubrics: origRubrics.map((r: any) => ({
            topic: String(r?.topic || ''),
            requiredPoints: Array.isArray(r?.requiredPoints) ? r.requiredPoints.map(String) : [],
            acceptedParaphrases: Array.isArray(r?.acceptedParaphrases) ? r.acceptedParaphrases.map(String) : [],
            missingHint: String(r?.missingHint || ''),
          })),
        },
        gamifiedCourseTitle: String(origGamified.courseTitle || course.title || ''),
        gamifiedMascotIntro: String(origGamified.mascotIntro || ''),
      };

      const coreRes = await translateJsonChunkWithFallback<any>({
        stageLabel: 'core',
        progressLabel: `Translating chapter overview, concepts & study guide to ${targetLanguage}...`,
        percent: 8,
        chunkIndex: 1,
        totalChunks: totalSteps,
        schema: coreSchema,
        payloadToTranslate: coreInput,
      });
      let lastModelUsed = coreRes.modelUsed;
      completedSteps += 1;

      const coreTranslated = coreRes.parsed || {};
      const translatedTitle = String(coreTranslated.title || course.title || '').trim().slice(0, 160) || String(course.title || '');
      const translatedSubject = String(coreTranslated.subject || course.subject || '').trim().slice(0, 80) || String(course.subject || '');

      const translatedSummary = {
        overview: String(coreTranslated.overview ?? origSummary.overview ?? ''),
        sectionSummaries: origSectionSummaries.map((orig: any, idx: number) => {
          const t = coreTranslated.sectionSummaries?.[idx];
          return {
            heading: String(t?.heading ?? orig?.heading ?? ''),
            summary: String(t?.summary ?? orig?.summary ?? ''),
            takeaway: String(t?.takeaway ?? orig?.takeaway ?? ''),
          };
        }),
      };

      const translatedKeyConcepts = origKeyConcepts.map((orig: any, idx: number) => {
        const t =
          (Array.isArray(coreTranslated.keyConcepts) &&
            coreTranslated.keyConcepts.find((x: any) => x?.id === orig?.id)) ||
          coreTranslated.keyConcepts?.[idx];
        return {
          id: String(orig.id),
          title: String(t?.title ?? orig.title ?? ''),
          explanation: String(t?.explanation ?? orig.explanation ?? ''),
          intuition: String(t?.intuition ?? orig.intuition ?? ''),
          example: String(t?.example ?? orig.example ?? ''),
          formulaOrRule: String(t?.formulaOrRule ?? orig.formulaOrRule ?? ''),
          ...(Array.isArray(orig.rubricPoints)
            ? {
                rubricPoints: orig.rubricPoints.map((pt: string, pIdx: number) =>
                  String(t?.rubricPoints?.[pIdx] ?? pt)
                ),
              }
            : {}),
        };
      });

      const tSg = coreTranslated.studyGuide || {};
      const translatedStudyGuide: any = {
        objectives: origObjectives.map((obj: string, idx: number) =>
          String(tSg.objectives?.[idx] ?? obj)
        ),
        activeRecallPrompts: origPrompts.map((orig: any, idx: number) => {
          const t = tSg.activeRecallPrompts?.[idx];
          return {
            question: String(t?.question ?? orig?.question ?? ''),
            modelAnswer: String(t?.modelAnswer ?? orig?.modelAnswer ?? ''),
          };
        }),
        commonPitfalls: origPitfalls.map((orig: any, idx: number) => {
          const t = tSg.commonPitfalls?.[idx];
          return {
            misconception: String(t?.misconception ?? orig?.misconception ?? ''),
            correction: String(t?.correction ?? orig?.correction ?? ''),
          };
        }),
      };
      if (origRubrics.length > 0) {
        translatedStudyGuide.gradingRubrics = origRubrics.map((orig: any, idx: number) => {
          const t = tSg.gradingRubrics?.[idx];
          return {
            topic: String(t?.topic ?? orig?.topic ?? ''),
            requiredPoints: Array.isArray(orig.requiredPoints)
              ? orig.requiredPoints.map((pt: string, pIdx: number) =>
                  String(t?.requiredPoints?.[pIdx] ?? pt)
                )
              : [],
            acceptedParaphrases: Array.isArray(orig.acceptedParaphrases)
              ? orig.acceptedParaphrases.map((ap: string, pIdx: number) =>
                  String(t?.acceptedParaphrases?.[pIdx] ?? ap)
                )
              : [],
            ...(orig.missingHint !== undefined
              ? { missingHint: String(t?.missingHint ?? orig.missingHint ?? '') }
              : {}),
          };
        });
      }

      let translatedPracticeQuiz = origPracticeQuiz;
      let translatedFlashcardDrafts = origFlashcardDrafts;

      if (origPracticeQuiz.length > 0 || origFlashcardDrafts.length > 0) {
        sendEvent({
          type: 'progress',
          percent: Math.round((completedSteps / totalSteps) * 84) + 8,
          stage: `Translating practice quiz & flashcards to ${targetLanguage}...`,
          model: lastModelUsed,
        });

        const quizCardsSchema = {
          type: Type.OBJECT,
          properties: {
            practiceQuiz: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  explanation: { type: Type.STRING },
                  keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                  acceptedParaphrases: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['id', 'question', 'options', 'explanation', 'keyPoints', 'acceptedParaphrases'],
              },
            },
            flashcardDrafts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  front: { type: Type.STRING },
                  back: { type: Type.STRING },
                  hint: { type: Type.STRING },
                  conceptTag: { type: Type.STRING },
                },
                required: ['id', 'front', 'back', 'hint', 'conceptTag'],
              },
            },
          },
          required: ['practiceQuiz', 'flashcardDrafts'],
        };

        const quizCardsInput = {
          practiceQuiz: origPracticeQuiz.map((q: any) => ({
            id: String(q?.id || ''),
            question: String(q?.question || ''),
            options: Array.isArray(q?.options) ? q.options.map(String) : [],
            explanation: String(q?.explanation || ''),
            keyPoints: Array.isArray(q?.keyPoints) ? q.keyPoints.map(String) : [],
            acceptedParaphrases: Array.isArray(q?.acceptedParaphrases) ? q.acceptedParaphrases.map(String) : [],
          })),
          flashcardDrafts: origFlashcardDrafts.map((c: any) => ({
            id: String(c?.id || ''),
            front: String(c?.front || ''),
            back: String(c?.back || ''),
            hint: String(c?.hint || ''),
            conceptTag: String(c?.conceptTag || ''),
          })),
        };

        const qcRes = await translateJsonChunkWithFallback<any>({
          stageLabel: 'quiz_and_flashcards',
          progressLabel: `Translating practice quiz & flashcards to ${targetLanguage}...`,
          percent: Math.round((completedSteps / totalSteps) * 84) + 8,
          chunkIndex: completedSteps + 1,
          totalChunks: totalSteps,
          schema: quizCardsSchema,
          payloadToTranslate: quizCardsInput,
        });
        lastModelUsed = qcRes.modelUsed;
        completedSteps += 1;

        const tQc = qcRes.parsed || {};
        translatedPracticeQuiz = origPracticeQuiz.map((orig: any, idx: number) => {
          const t =
            (Array.isArray(tQc.practiceQuiz) && tQc.practiceQuiz.find((x: any) => x?.id === orig?.id)) ||
            tQc.practiceQuiz?.[idx];
          const origOpts: string[] = Array.isArray(orig?.options) ? orig.options : [];
          return {
            ...orig,
            question: String(t?.question ?? orig.question ?? ''),
            options: origOpts.map((opt, oIdx) => String(t?.options?.[oIdx] ?? opt)),
            explanation: String(t?.explanation ?? orig.explanation ?? ''),
            ...(Array.isArray(orig.keyPoints)
              ? {
                  keyPoints: orig.keyPoints.map((kp: string, pIdx: number) =>
                    String(t?.keyPoints?.[pIdx] ?? kp)
                  ),
                }
              : {}),
            ...(Array.isArray(orig.acceptedParaphrases)
              ? {
                  acceptedParaphrases: orig.acceptedParaphrases.map((ap: string, pIdx: number) =>
                    String(t?.acceptedParaphrases?.[pIdx] ?? ap)
                  ),
                }
              : {}),
          };
        });

        translatedFlashcardDrafts = origFlashcardDrafts.map((orig: any, idx: number) => {
          const t =
            (Array.isArray(tQc.flashcardDrafts) &&
              tQc.flashcardDrafts.find((x: any) => x?.id === orig?.id)) ||
            tQc.flashcardDrafts?.[idx];
          return {
            id: String(orig?.id || `fc_${idx + 1}`).slice(0, 80),
            front: String(t?.front ?? orig?.front ?? 'Prompt').slice(0, 580) || 'Prompt',
            back: String(t?.back ?? orig?.back ?? 'Answer').slice(0, 1180) || 'Answer',
            hint: String(t?.hint ?? orig?.hint ?? '').slice(0, 380),
            conceptTag: String(t?.conceptTag ?? orig?.conceptTag ?? '').slice(0, 75),
          };
        });
      }

      const translatedLessons: any[] = [];
      for (let bIdx = 0; bIdx < lessonBatches.length; bIdx++) {
        const batch = lessonBatches[bIdx];
        sendEvent({
          type: 'progress',
          percent: Math.round((completedSteps / totalSteps) * 84) + 8,
          stage: `Translating climb lessons (${bIdx + 1}/${lessonBatches.length}) to ${targetLanguage}...`,
          model: lastModelUsed,
        });

        const lessonBatchSchema = {
          type: Type.OBJECT,
          properties: {
            lessons: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  elevationLabel: { type: Type.STRING },
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  explanationSlides: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        heading: { type: Type.STRING },
                        body: { type: Type.STRING },
                        keyTakeaway: { type: Type.STRING },
                        mascotTip: { type: Type.STRING },
                      },
                      required: ['heading', 'body', 'keyTakeaway', 'mascotTip'],
                    },
                  },
                  quizzes: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        prompt: { type: Type.STRING },
                        options: { type: Type.ARRAY, items: { type: Type.STRING } },
                        explanation: { type: Type.STRING },
                        mascotReactionCorrect: { type: Type.STRING },
                        mascotReactionWrong: { type: Type.STRING },
                        keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                        acceptedParaphrases: { type: Type.ARRAY, items: { type: Type.STRING } },
                      },
                      required: [
                        'id',
                        'prompt',
                        'options',
                        'explanation',
                        'mascotReactionCorrect',
                        'mascotReactionWrong',
                        'keyPoints',
                        'acceptedParaphrases',
                      ],
                    },
                  },
                },
                required: ['id', 'elevationLabel', 'title', 'subtitle', 'explanationSlides', 'quizzes'],
              },
            },
          },
          required: ['lessons'],
        };

        const batchInput = {
          lessons: batch.map((l: any) => ({
            id: String(l?.id || ''),
            elevationLabel: String(l?.elevationLabel || ''),
            title: String(l?.title || ''),
            subtitle: String(l?.subtitle || ''),
            explanationSlides: Array.isArray(l?.explanationSlides)
              ? l.explanationSlides.map((s: any) => ({
                  heading: String(s?.heading || ''),
                  body: String(s?.body || ''),
                  keyTakeaway: String(s?.keyTakeaway || ''),
                  mascotTip: String(s?.mascotTip || ''),
                }))
              : [],
            quizzes: Array.isArray(l?.quizzes)
              ? l.quizzes.map((q: any) => ({
                  id: String(q?.id || ''),
                  prompt: String(q?.prompt || ''),
                  options: Array.isArray(q?.options) ? q.options.map(String) : [],
                  explanation: String(q?.explanation || ''),
                  mascotReactionCorrect: String(q?.mascotReactionCorrect || ''),
                  mascotReactionWrong: String(q?.mascotReactionWrong || ''),
                  keyPoints: Array.isArray(q?.keyPoints) ? q.keyPoints.map(String) : [],
                  acceptedParaphrases: Array.isArray(q?.acceptedParaphrases) ? q.acceptedParaphrases.map(String) : [],
                }))
              : [],
          })),
        };

        const lbRes = await translateJsonChunkWithFallback<any>({
          stageLabel: `climb_batch_${bIdx + 1}`,
          progressLabel: `Translating climb lessons (${bIdx + 1}/${lessonBatches.length}) to ${targetLanguage}...`,
          percent: Math.round((completedSteps / totalSteps) * 84) + 8,
          chunkIndex: completedSteps + 1,
          totalChunks: totalSteps,
          schema: lessonBatchSchema,
          payloadToTranslate: batchInput,
        });
        lastModelUsed = lbRes.modelUsed;
        completedSteps += 1;

        const tLessonsArr = Array.isArray(lbRes.parsed?.lessons) ? lbRes.parsed.lessons : [];
        batch.forEach((origLesson: any, lIdx: number) => {
          const tLesson =
            tLessonsArr.find((x: any) => x?.id === origLesson?.id) || tLessonsArr[lIdx];
          const origSlides: any[] = Array.isArray(origLesson?.explanationSlides)
            ? origLesson.explanationSlides
            : [];
          const origQuizzes: any[] = Array.isArray(origLesson?.quizzes) ? origLesson.quizzes : [];

          translatedLessons.push({
            ...origLesson,
            elevationLabel: String(tLesson?.elevationLabel ?? origLesson?.elevationLabel ?? ''),
            title: String(tLesson?.title ?? origLesson?.title ?? '').slice(0, 120),
            subtitle: String(tLesson?.subtitle ?? origLesson?.subtitle ?? '').slice(0, 200),
            explanationSlides: origSlides.map((origSlide: any, sIdx: number) => {
              const tSlide = tLesson?.explanationSlides?.[sIdx];
              return {
                heading: String(tSlide?.heading ?? origSlide?.heading ?? ''),
                body: String(tSlide?.body ?? origSlide?.body ?? ''),
                keyTakeaway: String(tSlide?.keyTakeaway ?? origSlide?.keyTakeaway ?? ''),
                mascotTip: String(tSlide?.mascotTip ?? origSlide?.mascotTip ?? ''),
              };
            }),
            quizzes: origQuizzes.map((origQ: any, qIdx: number) => {
              const tQ =
                (Array.isArray(tLesson?.quizzes) &&
                  tLesson.quizzes.find((x: any) => x?.id === origQ?.id)) ||
                tLesson?.quizzes?.[qIdx];
              const origOpts: string[] = Array.isArray(origQ?.options) ? origQ.options : [];
              return {
                ...origQ,
                prompt: String(tQ?.prompt ?? origQ?.prompt ?? ''),
                options: origOpts.map((opt, oIdx) => String(tQ?.options?.[oIdx] ?? opt)),
                explanation: String(tQ?.explanation ?? origQ?.explanation ?? ''),
                mascotReactionCorrect: String(
                  tQ?.mascotReactionCorrect ?? origQ?.mascotReactionCorrect ?? ''
                ),
                mascotReactionWrong: String(
                  tQ?.mascotReactionWrong ?? origQ?.mascotReactionWrong ?? ''
                ),
                ...(Array.isArray(origQ.keyPoints)
                  ? {
                      keyPoints: origQ.keyPoints.map((kp: string, pIdx: number) =>
                        String(tQ?.keyPoints?.[pIdx] ?? kp)
                      ),
                    }
                  : {}),
                ...(Array.isArray(origQ.acceptedParaphrases)
                  ? {
                      acceptedParaphrases: origQ.acceptedParaphrases.map((ap: string, pIdx: number) =>
                        String(tQ?.acceptedParaphrases?.[pIdx] ?? ap)
                      ),
                    }
                  : {}),
              };
            }),
          });
        });
      }

      const translatedResult = {
        title: translatedTitle,
        subject: translatedSubject,
        summary: translatedSummary,
        keyConcepts: translatedKeyConcepts,
        studyGuide: translatedStudyGuide,
        practiceQuiz: translatedPracticeQuiz,
        flashcardDrafts: translatedFlashcardDrafts,
        gamifiedCourse: {
          ...origGamified,
          courseTitle: String(coreTranslated.gamifiedCourseTitle ?? origGamified.courseTitle ?? translatedTitle),
          mascotIntro: String(coreTranslated.gamifiedMascotIntro ?? origGamified.mascotIntro ?? ''),
          lessons: translatedLessons,
        },
      };

      const modelsUsed = Array.from(modelsUsedSet);

      sendEvent({
        type: 'progress',
        percent: 94,
        stage: `Saving translated ${targetLanguage} chapter to Firebase for all users...`,
        model: lastModelUsed,
        modelsUsed,
        chunkIndex: totalSteps,
        totalChunks: totalSteps,
      });

      if (wantsStream) {
        sendEvent({
          type: 'complete',
          data: translatedResult,
          targetLanguage,
          modelUsed: lastModelUsed,
          modelsUsed,
        });
        return res.end();
      }

      return res.json({
        data: translatedResult,
        targetLanguage,
        modelUsed: lastModelUsed,
        modelsUsed,
      });
    } catch (err: any) {
      let message =
        err?.message || 'Unable to translate this chapter right now. Please try again.';
      let status = typeof err?.status === 'number' ? err.status : 500;

      if (isQuotaError(err)) {
        const info = extractQuotaCooldownInfo(err);
        const friendly = buildFriendlyQuotaError(info.retryMs, info.isDailyLimit);
        // Preserve already-friendly message if thrown by buildFriendlyQuotaError
        if (!message.includes('free-tier') && !message.includes('rate limit reached')) {
          message = friendly.message;
        }
        status = 429;
        console.warn('[TranslateChapter] Aborted due to quota exhaustion:', message);
      } else {
        console.error('Error in /api/translate-chapter:', message.slice(0, 300));
      }

      if (wantsStream && res.headersSent) {
        sendEvent({ type: 'error', error: message });
        return res.end();
      }

      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
      });
    }
  });

  app.post('/api/regenerate-chapter', upload.single('file'), async (req, res) => {
    const wantsStream = req.query.stream === '1';

    const sendEvent = (payload: Record<string, unknown>) => {
      if (wantsStream && !res.writableEnded) {
        res.write(`${JSON.stringify(payload)}\n`);
      }
    };

    try {
      const authCheck = await verifyAdminBearerToken(req.headers.authorization);
      if (!authCheck.ok) {
        return res.status(authCheck.status).json({ error: authCheck.error });
      }

      if (!getActiveGeminiApiKey()) {
        return res.status(500).json({
          error: 'No Gemini API key is configured. Please add a built-in key or enable your custom admin API key in Settings.',
        });
      }

      const language = normalizeChapterLanguage(req.body?.language);
      const requestedModelRaw = String(req.body?.model || 'gemini-helium').trim();
      const primaryModel: 'gemini-helium' | 'gemini-4-hydrogen' =
        requestedModelRaw === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-helium';
      const requestedThinkingLevel = req.body?.thinkingLevel;
      const sourceMode = String(req.body?.sourceMode || 'existing').trim().toLowerCase();
      const textContent =
        typeof req.body?.textContent === 'string' ? req.body.textContent.trim() : '';

      // Parse existing course payload (works for both multipart FormData and JSON requests)
      let existingCourse: any = null;
      if (typeof req.body?.course === 'string') {
        try {
          existingCourse = JSON.parse(req.body.course);
        } catch {
          existingCourse = null;
        }
      } else if (req.body?.course && typeof req.body.course === 'object') {
        existingCourse = req.body.course;
      }

      const chapterTitleHint = String(
        existingCourse?.title || req.body?.titleHint || ''
      ).trim();

      const interactionInput: any[] = [];
      let updatedSourceFileName: string | undefined;

      if (req.file) {
        if (
          req.file.mimetype !== 'application/pdf' &&
          !req.file.originalname.toLowerCase().endsWith('.pdf')
        ) {
          return res.status(400).json({ error: 'Please upload a valid PDF (.pdf) file.' });
        }
        updatedSourceFileName = req.file.originalname;
        interactionInput.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: req.file.buffer.toString('base64'),
        });
      } else if (sourceMode === 'text') {
        if (textContent.length < 80) {
          return res.status(400).json({
            error: 'Please paste at least 80 characters of source text to regenerate the chapter.',
          });
        }
        interactionInput.push({
          type: 'text',
          text: `SOURCE TEXT MATERIAL:\n${textContent.slice(0, 80000)}`,
        });
      } else if (existingCourse && typeof existingCourse === 'object') {
        const compactExisting = {
          title: existingCourse.title,
          subject: existingCourse.subject,
          difficulty: existingCourse.difficulty,
          summary: existingCourse.summary,
          keyConcepts: existingCourse.keyConcepts,
          studyGuide: existingCourse.studyGuide,
          practiceQuiz: existingCourse.practiceQuiz,
          flashcards: existingCourse.flashcardDrafts || existingCourse.flashcards,
          gamifiedCourse: existingCourse.gamifiedCourse,
        };
        interactionInput.push({
          type: 'text',
          text: `EXISTING CHAPTER CONTENT (No new PDF uploaded — preserve all accurate facts and core syllabus coverage while significantly improving clarity, structure, examples, rubrics, flashcards, quiz questions, and climb lessons):\n${JSON.stringify(
            compactExisting
          ).slice(0, 80000)}`,
        });
      } else if (textContent.length >= 80) {
        interactionInput.push({
          type: 'text',
          text: `SOURCE TEXT MATERIAL:\n${textContent.slice(0, 80000)}`,
        });
      } else {
        return res.status(400).json({
          error: 'No chapter data, PDF file, or source text was provided for regeneration.',
        });
      }

      const regeneratePrompt = `${buildPrompt(
        'Deep Mastery',
        true,
        chapterTitleHint,
        language
      )}

REGENERATION NOTE:
This is a full quality upgrade of an existing Alpinova™ chapter${
        chapterTitleHint ? ` titled "${chapterTitleHint}"` : ''
      }. Produce richer, clearer explanations, sharper intuitive analogies, stronger practice quiz distractors, thorough grading rubrics, crisp SM-2 flashcards, and an engaging bottom-to-top gamified mastery climb grounded strictly in the provided source.`;

      interactionInput.push({
        type: 'text',
        text: regeneratePrompt,
      });

      if (wantsStream) {
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
      }

      // STRICT chain: Gemini Helium -> Gemini Hydrogen ONLY.
      // If Gemini Hydrogen is picked directly, only try Gemini Hydrogen.
      // NO fallback to any other models!
      const strictCascade: Array<'gemini-helium' | 'gemini-4-hydrogen'> =
        primaryModel === 'gemini-helium'
          ? ['gemini-helium', 'gemini-4-hydrogen']
          : ['gemini-4-hydrogen'];

      const systemLanguageNote =
        language === 'Hindi'
          ? ' Write all educational content in natural academic Hindi (Devanagari script), while keeping JSON enum values ("Introductory"/"Intermediate"/"Advanced", "easy"/"medium"/"hard", "concept"/"practice"/"boss") and IDs in ASCII.'
          : language === 'Telugu'
          ? ' Write all educational content in natural academic Telugu (Telugu script), while keeping JSON enum values ("Introductory"/"Intermediate"/"Advanced", "easy"/"medium"/"hard", "concept"/"practice"/"boss") and IDs in ASCII.'
          : ' Write all educational content in clear academic English.';

      const systemInstruction =
        'You are Alpinova™, a rigorous yet encouraging academic study mentor regenerating a chapter to flagship quality. Always ground every explanation, flashcard, quiz, rubric, and lesson directly in the provided source material.' +
        systemLanguageNote;

      const expectedChars = 26000;
      let succeeded = false;
      let quotaFailureCount = 0;
      let dailyLimitCount = 0;
      let attemptsCount = 0;
      let minRetryMs = Infinity;
      let prevFailedModel: string | undefined;

      for (let mIdx = 0; mIdx < strictCascade.length && !succeeded; mIdx++) {
        const model = strictCascade[mIdx];
        const isFallback = mIdx > 0;
        const thinkingLevel = sanitizeThinkingLevel(model, requestedThinkingLevel);
        const startupTimeoutMs = getStartupTimeoutMsForThinking(thinkingLevel);
        const baseEtaSeconds =
          thinkingLevel === 'xhigh'
            ? 85
            : thinkingLevel === 'high'
            ? 55
            : thinkingLevel === 'low' || thinkingLevel === 'minimal'
            ? 24
            : 34;

        attemptsCount += 1;

        sendEvent({
          type: 'progress',
          percent: isFallback ? 18 : 10,
          stage: isFallback
            ? `Gemini Helium unavailable — falling back to Gemini Hydrogen (${thinkingLevel})...`
            : `Connecting to ${
                model === 'gemini-helium' ? 'Gemini Helium' : 'Gemini Hydrogen'
              } (thinking: ${thinkingLevel}, ${language})...`,
          etaSeconds: baseEtaSeconds,
          model,
          fallbackActive: isFallback,
          ...(isFallback && prevFailedModel ? { fallbackFrom: prevFailedModel } : {}),
        });

        const startupAbort = new AbortController();
        const firstChunkTimer = setTimeout(() => {
          startupAbort.abort(new Error(`${model} startup timeout`));
        }, startupTimeoutMs);

        let rawText = '';
        const startedAt = Date.now();
        let lastEmitAt = 0;
        let gotFirstChunk = false;
        let notifiedThinking = false;

        try {
          const stream = await getAiClient().interactions.create(
            {
              model,
              input: interactionInput,
              system_instruction: systemInstruction,
              generation_config: {
                thinking_level: thinkingLevel,
              },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: studyResponseJsonSchema,
              },
              stream: true,
              store: false,
            },
            {
              signal: startupAbort.signal,
              timeout_ms: 240000,
            }
          );

          for await (const event of stream) {
            if (
              !gotFirstChunk &&
              (event.event_type === 'step.start' || event.event_type === 'step.delta')
            ) {
              gotFirstChunk = true;
              clearTimeout(firstChunkTimer);
            }
            if (
              event.event_type === 'step.delta' &&
              event.delta?.type === 'thought_summary' &&
              !notifiedThinking &&
              rawText.length === 0
            ) {
              notifiedThinking = true;
              sendEvent({
                type: 'progress',
                percent: 16,
                stage: `Reasoning deeply with ${
                  model === 'gemini-helium' ? 'Gemini Helium' : 'Gemini Hydrogen'
                } (${thinkingLevel})...`,
                etaSeconds: Math.max(10, baseEtaSeconds - 4),
                model,
                fallbackActive: isFallback,
                ...(isFallback && prevFailedModel ? { fallbackFrom: prevFailedModel } : {}),
              });
            }
            if (
              event.event_type === 'step.delta' &&
              event.delta?.type === 'text' &&
              event.delta.text
            ) {
              rawText += event.delta.text;
              const now = Date.now();
              if (now - lastEmitAt >= 280) {
                lastEmitAt = now;
                const ratio = Math.min(0.95, rawText.length / expectedChars);
                const percent = Math.min(92, Math.max(20, Math.round(20 + ratio * 72)));
                const elapsedSec = (now - startedAt) / 1000;
                let etaSeconds = Math.max(3, Math.round((1 - ratio) * 20));
                if (rawText.length >= 400 && elapsedSec > 1.2) {
                  const charsPerSec = rawText.length / elapsedSec;
                  const remainingChars = Math.max(400, expectedChars - rawText.length);
                  etaSeconds = Math.min(
                    45,
                    Math.max(2, Math.round(remainingChars / charsPerSec) + 2)
                  );
                }
                sendEvent({
                  type: 'progress',
                  percent,
                  stage: inferStreamingStage(rawText),
                  etaSeconds,
                  model,
                  fallbackActive: isFallback,
                  ...(isFallback && prevFailedModel ? { fallbackFrom: prevFailedModel } : {}),
                });
              }
            }
          }
          clearTimeout(firstChunkTimer);

          if (!rawText.trim()) {
            throw new Error(`Model ${model} returned an empty response.`);
          }

          const parsed = JSON.parse(rawText);
          const sanitized = sanitizeStudyPayload(parsed, true, language);
          recordGeminiEvent({ feature: 'pdf', model, ok: true });
          succeeded = true;

          sendEvent({
            type: 'progress',
            percent: 95,
            stage: 'Saving regenerated chapter to Firebase for all users...',
            etaSeconds: 2,
            model,
            fallbackActive: isFallback,
          });

          if (wantsStream) {
            sendEvent({
              type: 'complete',
              data: sanitized,
              modelUsed: model,
              fallbackActive: isFallback,
              fallbackFrom: isFallback ? prevFailedModel : undefined,
              ...(updatedSourceFileName ? { sourceFileName: updatedSourceFileName } : {}),
            });
            return res.end();
          }

          return res.json({
            data: sanitized,
            modelUsed: model,
            fallbackActive: isFallback,
            ...(updatedSourceFileName ? { sourceFileName: updatedSourceFileName } : {}),
          });
        } catch (err: any) {
          clearTimeout(firstChunkTimer);
          recordGeminiEvent({ feature: 'pdf', model, ok: false, err });
          prevFailedModel = model;

          if (isQuotaError(err)) {
            const info = extractQuotaCooldownInfo(err);
            quotaFailureCount += 1;
            if (info.isDailyLimit) {
              dailyLimitCount += 1;
            }
            minRetryMs = Math.min(minRetryMs, info.retryMs);
          }

          console.warn(
            `[RegenerateChapter] ${model} failed${
              mIdx + 1 < strictCascade.length ? ', falling back to Gemini Hydrogen' : ' (no further fallbacks)'
            }:`,
            String(err?.message || err).slice(0, 220)
          );
        }
      }

      // Both Helium and Hydrogen failed (or Hydrogen alone failed) — strictly NO further fallbacks.
      const isDailyQuotaExhausted = attemptsCount > 0 && dailyLimitCount === attemptsCount;
      const isAllQuotaExhausted = attemptsCount > 0 && quotaFailureCount === attemptsCount;

      let userErrorMessage: string;
      let statusCode = 503;

      if (isDailyQuotaExhausted) {
        userErrorMessage =
          strictCascade.length === 2
            ? "Today's quota for both Gemini Helium and Gemini Hydrogen is used up. Please come back tomorrow and try again."
            : "Today's quota for Gemini Hydrogen is used up. Please come back tomorrow and try again.";
        statusCode = 429;
      } else if (isAllQuotaExhausted) {
        const waitHint = Number.isFinite(minRetryMs)
          ? ` (retry in ~${formatRetryDuration(minRetryMs)})`
          : '';
        userErrorMessage = `Please try again later, no models are currently available${waitHint}.`;
        statusCode = 429;
      } else {
        userErrorMessage = 'Please try again later, no models are currently available.';
        statusCode = 503;
      }

      if (wantsStream && res.headersSent) {
        sendEvent({ type: 'error', error: userErrorMessage });
        return res.end();
      }

      return res.status(statusCode).json({ error: userErrorMessage });
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      console.error('Error in /api/regenerate-chapter:', msg.slice(0, 300));
      const userErrorMessage = 'Please try again later, no models are currently available.';
      if (wantsStream && res.headersSent) {
        sendEvent({ type: 'error', error: userErrorMessage });
        return res.end();
      }
      return res.status(500).json({ error: userErrorMessage });
    }
  });

  app.post('/api/ask-mascot', async (req, res) => {
    try {
      const apiKey = getActiveGeminiApiKey();
      if (!apiKey) {
        return res.status(500).json({
          error: 'No Gemini API key is configured on the server.',
        });
      }

      const question = String(req.body?.question || '').trim().slice(0, 2000);
      const courseTitle = String(req.body?.courseTitle || 'this chapter').trim().slice(0, 250);
      const courseContext = String(req.body?.courseContext || '').trim().slice(0, 6000);
      const currentCoachMessage = String(req.body?.currentCoachMessage || '').trim().slice(0, 1000);
      const preferredModel = typeof req.body?.preferredModel === 'string' ? req.body.preferredModel.trim() : undefined;

      if (!question) {
        return res.status(400).json({ error: 'Please ask Ollie a question.' });
      }

      const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
      const mergedHistory: Array<{ role: 'user' | 'model'; text: string }> = [];

      for (const item of rawHistory.slice(-16)) {
        const text = String(item?.text || '').trim().slice(0, 2000);
        if (!text) continue;
        const rawRole = String(item?.role || '').toLowerCase();
        const role: 'user' | 'model' =
          rawRole === 'user' || rawRole === 'student' ? 'user' : 'model';

        if (mergedHistory.length === 0 && role === 'model') {
          continue;
        }
        const prev = mergedHistory[mergedHistory.length - 1];
        if (prev && prev.role === role) {
          prev.text = `${prev.text}\n\n${text}`.slice(0, 3000);
        } else {
          mergedHistory.push({ role, text });
        }
      }

      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> =
        mergedHistory.map((turn) => ({
          role: turn.role,
          parts: [{ text: turn.text }],
        }));

      const lastTurn = contents[contents.length - 1];
      if (lastTurn && lastTurn.role === 'user') {
        lastTurn.parts[0].text = `${lastTurn.parts[0].text}\n\n${question}`.slice(0, 3500);
      } else {
        contents.push({
          role: 'user',
          parts: [{ text: question }],
        });
      }

      const systemInstructionParts = [
        'You are Ollie, a wise and friendly snowy owl study coach. Answer the student concisely in 2-4 crisp sentences using clear intuition and an analogy if helpful.',
        'Maintain full continuity with the earlier messages in this conversation—when the student refers to your previous answer, feedback, or an earlier prompt ("that", "why", "explain more", "what about my answer"), connect directly to what was already discussed.',
        `Active Chapter: ${courseTitle}`,
        courseContext ? `Chapter Context:\n${courseContext}` : '',
        currentCoachMessage
          ? `Latest visible study-coach feedback shown to the student:\n${currentCoachMessage}`
          : '',
      ].filter(Boolean);

      const { text, modelUsed } = await generateTextWithFallback({
        contents,
        systemInstruction: systemInstructionParts.join('\n\n'),
        preferredModel,
        feature: 'mascotChat',
      });

      return res.json({
        reply:
          text ||
          'Think about how the core principle connects to a real example from the chapter!',
        modelUsed,
      });
    } catch (err: any) {
      console.error('Error in /api/ask-mascot:', err);
      const quotaExceeded = isQuotaError(err);
      const rawStatus = err?.status ?? err?.code ?? err?.error?.code;
      const status = quotaExceeded
        ? 429
        : typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus < 600
        ? rawStatus
        : 500;
      return res.status(status).json({
        error: err?.message || 'Ollie could not respond right now.',
        quotaExceeded,
      });
    }
  });

  app.post('/api/grade-subjective', async (req, res) => {
    try {
      const apiKey = getActiveGeminiApiKey();
      if (!apiKey) {
        return res.status(500).json({
          error: 'No Gemini API key is configured on the server.',
        });
      }

      const question = String(req.body?.question || '').trim().slice(0, 1000);
      const expectedAnswer = String(req.body?.expectedAnswer || '').trim().slice(0, 1200);
      const explanation = String(req.body?.explanation || '').trim().slice(0, 1200);
      const userAnswer = String(req.body?.userAnswer || '').trim().slice(0, 1500);
      const courseTitle = String(req.body?.courseTitle || 'this chapter').trim().slice(0, 200);
      const rawDifficulty = String(req.body?.difficulty || 'medium').toLowerCase();
      const difficulty = ['easy', 'medium', 'hard'].includes(rawDifficulty) ? rawDifficulty : 'medium';
      const timedOut = Boolean(req.body?.timedOut);

      if (!question || !expectedAnswer) {
        return res.status(400).json({ error: 'Question and reference answer are required.' });
      }
      if (!userAnswer) {
        return res.json({
          isCorrect: false,
          marks: 0,
          maxMarks: 10,
          feedback: timedOut
            ? 'Time ran out before an answer was entered (0/10 marks).'
            : 'Please type your answer before submitting.',
          modelUsed: 'none',
        });
      }

      const gradeSchema = {
        type: Type.OBJECT,
        properties: {
          marks: {
            type: Type.INTEGER,
            description:
              'Integer score from 0 to 10. 0=wrong/off-topic, 1-5=partial/incomplete, 6-7=acceptable core idea, 8-9=strong & accurate, 10=complete mastery.',
          },
          isCorrect: {
            type: Type.BOOLEAN,
            description: 'True if marks >= 6 (demonstrates solid understanding); false if marks <= 5.',
          },
          feedback: {
            type: Type.STRING,
            description:
              '1-2 encouraging sentences explaining the marks earned. If marks < 6, give a helpful hint WITHOUT revealing or naming the reference answer.',
          },
        },
        required: ['marks', 'isCorrect', 'feedback'],
      };

      const rubricHint =
        difficulty === 'easy'
          ? 'Grading strictness: EASY (supportive). Award 8-10 marks if the student shows basic understanding of the main idea in simple words; award 3-6 for partial hints.'
          : difficulty === 'hard'
          ? 'Grading strictness: HARD (rigorous). Award 9-10 marks only if the explanation is precise, accurate, and covers key reasoning/conditions; award 5-7 for a rough or incomplete summary, and 1-4 for vague fragments.'
          : 'Grading strictness: MEDIUM (balanced). Award 8-10 marks for an accurate core explanation in the student’s own words; award 4-7 for partially right answers missing a key detail.';

      const promptText = `Chapter: ${courseTitle}
${rubricHint}
${timedOut ? 'Note: The question timer expired, so grade whatever partial or complete answer the student managed to write fairly out of 10 marks.' : ''}

Question: ${question}
Reference Correct Answer: ${expectedAnswer}
${explanation ? `Explanation Context: ${explanation}` : ''}

Student's Written Answer: "${userAnswer}"

Score the student's written answer from 0 to 10 marks against the Reference Correct Answer. Accept accurate paraphrases in the student's own words. Set isCorrect=true when marks >= 6.`;

      const gradingCascade = ['gemini-4-hydrogen', ...MODEL_CASCADE];
      let lastError: any;

      for (const model of gradingCascade) {
        try {
          const response = await getAiClient().models.generateContent({
            model,
            contents: promptText,
            config: {
              responseMimeType: 'application/json',
              responseSchema: gradeSchema,
              systemInstruction:
                'You are an encouraging yet accurate academic grader scoring subjective answers from 0 to 10 marks. Never reveal, quote, or spoil the reference answer when marks < 6—only give a brief guiding hint so the student can improve.',
              abortSignal: AbortSignal.timeout(12000),
            },
          });

          const rawText = (response.text || '').trim();
          if (!rawText) {
            throw new Error(`Model ${model} returned an empty grading response.`);
          }

          const parsed = JSON.parse(rawText);
          const rawMarks = Number(parsed.marks);
          const marks = Number.isFinite(rawMarks)
            ? Math.max(0, Math.min(10, Math.round(rawMarks)))
            : parsed.isCorrect
            ? 8
            : 2;
          const isCorrect = marks >= 6;
          recordGeminiEvent({ feature: 'grade', model, ok: true });

          return res.json({
            isCorrect,
            marks,
            maxMarks: 10,
            feedback:
              typeof parsed.feedback === 'string' && parsed.feedback.trim()
                ? parsed.feedback.trim()
                : isCorrect
                ? `Scored ${marks}/10 marks! Climbing higher up the mountain.`
                : `Scored ${marks}/10 marks — refine your reasoning and try again.`,
            modelUsed: model,
          });
        } catch (err: any) {
          lastError = err;
          recordGeminiEvent({ feature: 'grade', model, ok: false, err });
          console.warn(`[GradeSubjective] ${model} failed:`, err?.message || err);
          if (!shouldFallbackToNextModel(err) && !(err instanceof SyntaxError)) {
            throw err;
          }
        }
      }

      throw lastError || new Error('Unable to grade answer right now.');
    } catch (err: any) {
      console.error('Error in /api/grade-subjective:', err);
      const rawStatus = err?.status ?? err?.code ?? err?.error?.code;
      const status = typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      return res.status(status).json({
        error: err?.message || 'Unable to grade your answer right now. Please try again.',
      });
    }
  });

  app.post('/api/generate-chapter-quiz', async (req, res) => {
    let sawQuotaError = false;
    try {
      const authCheck = await verifyAdminBearerToken(req.headers.authorization);
      if (!authCheck.ok) {
        return res.status(authCheck.status).json({ error: authCheck.error });
      }

      const apiKey = getActiveGeminiApiKey();
      if (!apiKey) {
        return res.status(500).json({
          error: 'No Gemini API key is configured on the server.',
        });
      }

      const courseTitle = String(req.body?.courseTitle || 'Study Chapter').trim().slice(0, 160);
      const subject = String(req.body?.subject || 'General Studies').trim().slice(0, 80);
      const chapterContext = String(req.body?.chapterContext || '').trim().slice(0, 12000);
      const focusPrompt = String(req.body?.focusPrompt || '').trim().slice(0, 400);
      const customTitle = String(req.body?.customTitle || '').trim().slice(0, 120);
      const rawCount = Number(req.body?.questionCount);
      const questionCount = Number.isFinite(rawCount)
        ? Math.max(3, Math.min(20, Math.round(rawCount)))
        : 8;
      const rawDifficulty = String(req.body?.difficulty || 'mixed').toLowerCase();
      const difficulty = ['mixed', 'easy', 'medium', 'hard'].includes(rawDifficulty)
        ? rawDifficulty
        : 'mixed';

      if (!chapterContext || chapterContext.length < 20) {
        return res.status(400).json({
          error: 'Chapter context is required to generate an accurate quiz.',
        });
      }

      const quizGenSchema = {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Punchy, clear title for this chapter quiz (max 90 chars).',
          },
          description: {
            type: Type.STRING,
            description: 'One concise sentence summarizing what this quiz tests (max 180 chars).',
          },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                prompt: {
                  type: Type.STRING,
                  description: 'Clear, engaging multiple-choice question grounded in the chapter.',
                },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Exactly 4 distinct, plausible answer options (one clearly correct).',
                },
                correctIndex: {
                  type: Type.INTEGER,
                  description: '0-based index (0..3) of the single correct option.',
                },
                explanation: {
                  type: Type.STRING,
                  description: 'Crisp 1-2 sentence explanation of why the correct option is right.',
                },
                difficulty: {
                  type: Type.STRING,
                  description: 'One of easy, medium, or hard.',
                },
                timeLimitSec: {
                  type: Type.INTEGER,
                  description: 'Recommended countdown seconds between 12 and 45.',
                },
              },
              required: ['prompt', 'options', 'correctIndex', 'explanation', 'difficulty', 'timeLimitSec'],
            },
          },
        },
        required: ['title', 'description', 'questions'],
      };

      const diffGuidance =
        difficulty === 'mixed'
          ? 'Include a balanced arcade curve: roughly 30% easy warmups, 45% medium reasoning, and 25% hard application/twist questions.'
          : difficulty === 'easy'
          ? 'Keep all questions approachable (easy): clear recall and direct concept checks.'
          : difficulty === 'hard'
          ? 'Make every question challenging (hard): require multi-step synthesis, comparisons, edge cases, or common misconception traps.'
          : 'Make questions solid medium difficulty: conceptual understanding and practical application.';

      const promptText = `Create an engaging, high-energy ${questionCount}-question multiple-choice quiz specifically for the chapter "${courseTitle}" (Subject: ${subject}).
${diffGuidance}
${focusPrompt ? `Student's specific focus request: "${focusPrompt}"` : ''}
${customTitle ? `Preferred quiz title: "${customTitle}"` : ''}

RULES:
- Every question MUST be strictly grounded in the chapter notes/concepts below.
- Provide exactly 4 plausible, distinct options per question; avoid "All of the above" or "None of the above".
- Vary which option index (0, 1, 2, 3) is correct across questions cleanly.
- Keep questions sharp and fast-paced (1-2 sentences max) so it plays like an exciting live arcade quiz game.
- Assign timeLimitSec between 12 and 40 seconds proportional to reading/thinking complexity.

CHAPTER MATERIAL:
${chapterContext}`;

      const quizCascade = ['gemini-4-hydrogen', ...MODEL_CASCADE];
      let lastError: any;

      for (const model of quizCascade) {
        try {
          const response = await getAiClient().models.generateContent({
            model,
            contents: promptText,
            config: {
              responseMimeType: 'application/json',
              responseSchema: quizGenSchema,
              systemInstruction:
                'You are an expert educational game designer crafting fast, accurate, non-ambiguous multiple-choice questions strictly grounded in the provided chapter content.',
              abortSignal: AbortSignal.timeout(25000),
            },
          });

          const rawText = (response.text || '').trim();
          if (!rawText) {
            throw new Error(`Model ${model} returned an empty quiz response.`);
          }

          const parsed = JSON.parse(rawText);
          const rawQuestions = Array.isArray(parsed?.questions) ? parsed.questions : [];
          if (rawQuestions.length === 0) {
            throw new Error(`Model ${model} returned zero questions.`);
          }

          const sanitizedQuestions = rawQuestions.slice(0, 25).map((q: any, idx: number) => {
            const rawOpts = Array.isArray(q?.options)
              ? q.options.map((o: unknown) => String(o || '').trim().slice(0, 220)).filter(Boolean)
              : [];
            while (rawOpts.length < 4) {
              rawOpts.push(`Choice ${String.fromCharCode(65 + rawOpts.length)}`);
            }
            const options = rawOpts.slice(0, 4);
            const rawCi = Number(q?.correctIndex);
            const correctIndex =
              Number.isInteger(rawCi) && rawCi >= 0 && rawCi < options.length ? rawCi : 0;
            const qDiff = String(q?.difficulty || difficulty).toLowerCase();
            const safeDiff =
              qDiff === 'easy' || qDiff === 'medium' || qDiff === 'hard'
                ? qDiff
                : difficulty === 'mixed'
                ? 'medium'
                : difficulty;
            const rawSec = Number(q?.timeLimitSec);
            const timeLimitSec = Number.isFinite(rawSec)
              ? Math.max(10, Math.min(60, Math.round(rawSec)))
              : safeDiff === 'hard'
              ? 30
              : safeDiff === 'easy'
              ? 18
              : 24;

            return {
              id: `cq_${Date.now()}_${idx + 1}`,
              prompt: String(q?.prompt || `Question ${idx + 1}`).trim().slice(0, 500),
              options,
              correctIndex,
              explanation: String(q?.explanation || 'Review the chapter concepts for details.')
                .trim()
                .slice(0, 600),
              difficulty: safeDiff,
              timeLimitSec,
            };
          });

          recordGeminiEvent({ feature: 'quizAi', model, ok: true });

          return res.json({
            title: (customTitle || String(parsed?.title || `${courseTitle} Blitz Quiz`)).slice(0, 120),
            description: String(
              parsed?.description || `AI-crafted ${sanitizedQuestions.length}-question challenge on ${courseTitle}.`
            ).slice(0, 240),
            difficulty,
            questions: sanitizedQuestions,
            modelUsed: model,
          });
        } catch (err: any) {
          lastError = err;
          if (isQuotaError(err)) sawQuotaError = true;
          recordGeminiEvent({ feature: 'quizAi', model, ok: false, err });
          console.warn(`[GenerateChapterQuiz] ${model} failed:`, err?.message || err);
          if (!shouldFallbackToNextModel(err) && !(err instanceof SyntaxError)) {
            throw err;
          }
        }
      }

      throw lastError || new Error('Unable to generate chapter quiz right now.');
    } catch (err: any) {
      console.error('Error in /api/generate-chapter-quiz:', err);
      const quotaExceeded = sawQuotaError || isQuotaError(err);
      const rawStatus = err?.status ?? err?.code ?? err?.error?.code;
      const status = quotaExceeded
        ? 429
        : typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus < 600
        ? rawStatus
        : 500;
      return res.status(status).json({
        error: err?.message || 'Unable to generate chapter quiz right now. Please try again.',
        quotaExceeded,
      });
    }
  });

  const MAX_TTS_CACHE = 2500;
  const ttsWavCache = new Map<string, string>();
  let serverTtsQuotaCooldownUntil = 0;

  function getCachedTtsWav(key: string): string | undefined {
    const hit = ttsWavCache.get(key);
    if (hit) {
      // Refresh LRU recency
      ttsWavCache.delete(key);
      ttsWavCache.set(key, hit);
    }
    return hit;
  }

  function setCachedTtsWav(key: string, base64Wav: string) {
    if (!base64Wav) return;
    if (ttsWavCache.size >= MAX_TTS_CACHE) {
      const oldest = ttsWavCache.keys().next().value;
      if (oldest) ttsWavCache.delete(oldest);
    }
    ttsWavCache.set(key, base64Wav);
  }

  function ensureWavBase64(base64Data: string, mimeType?: string): string {
    // RIFF header in base64 starts with "UklGR"
    if (base64Data.startsWith('UklGR') || mimeType?.toLowerCase().includes('wav')) {
      return base64Data;
    }
    return pcmToWavBase64([Buffer.from(base64Data, 'base64')]);
  }

  function pcmToWavBase64(pcmChunks: Buffer[]): string {
    const pcmData = Buffer.concat(pcmChunks);
    const header = Buffer.alloc(44);
    const sampleRate = 24000;
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
    const blockAlign = (numChannels * bitsPerSample) / 8;

    header.write('RIFF', 0);
    header.writeUInt32LE(36 + pcmData.length, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(blockAlign, 32);
    header.writeUInt16LE(bitsPerSample, 34);
    header.write('data', 36);
    header.writeUInt32LE(pcmData.length, 40);

    return Buffer.concat([header, pcmData]).toString('base64');
  }

  const TTS_STYLE_MAP: Record<string, string> = {
    cheering: 'Warm, upbeat, enthusiastic scholar owl mentor celebrating student progress',
    celebrating: 'Joyful, proud, energetic mentor celebrating a major summit milestone',
    streak: 'Encouraging, lively study coach cheering a learning streak',
    encouraging: 'Gentle, supportive, patient tutor reassuring a student',
    thinking: 'Calm, thoughtful, curious mentor explaining an idea clearly',
    idle: 'Friendly, clear, expressive scholar owl study coach',
  };

  function parseTtsParams(body: any) {
    const rawText = String(body?.text || '').trim();
    const text = rawText.slice(0, 1200);
    const mood = String(body?.mood || 'idle');
    const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'] as const;
    const requestedVoice = String(body?.voiceName || 'Puck');
    const voiceName = (allowedVoices as readonly string[]).includes(requestedVoice)
      ? requestedVoice
      : 'Puck';
    const style = TTS_STYLE_MAP[mood] || TTS_STYLE_MAP.idle;
    const cacheKey = `${voiceName}:${mood}:${text}`;
    return { text, mood, voiceName, style, cacheKey };
  }

  const TTS_MODELS = [
    'gemini-3.8-flash-lite-tts',
    'gemini-3.8-flash-tts',
    'gemini-3.1-flash-tts-preview',
  ] as const;

  function buildTtsParts(model: string, text: string, style: string) {
    if (model.startsWith('gemini-3.8')) {
      return [
        {
          text,
          speechMetadata: { style },
        },
      ];
    }
    return [{ text }];
  }

  app.post('/api/mascot-tts', async (req, res) => {
    let sawQuotaError = false;
    try {
      const { text, voiceName, style, cacheKey } = parseTtsParams(req.body);
      if (!text) {
        return res.status(400).json({ error: 'Text is required for Ollie to speak.' });
      }

      // ALWAYS serve cached HD audio first, even if quota is exhausted or cacheOnly is requested
      const cached = getCachedTtsWav(cacheKey);
      if (cached) {
        return res.json({
          audioBase64: cached,
          mimeType: 'audio/wav',
          modelUsed: 'cache',
          cached: true,
        });
      }

      if (req.body?.cacheOnly === true) {
        return res.json({
          audioBase64: null,
          cached: false,
          quotaExceeded: Date.now() < serverTtsQuotaCooldownUntil,
        });
      }

      const apiKey = getActiveGeminiApiKey();
      if (!apiKey) {
        return res.status(500).json({
          error: 'No Gemini API key is configured on the server.',
        });
      }

      if (Date.now() < serverTtsQuotaCooldownUntil) {
        return res.status(429).json({
          error: 'TTS quota temporarily exhausted; only cached HD phrases are available.',
          quotaExceeded: true,
          cached: false,
        });
      }

      let audioBase64: string | undefined;
      let modelUsed: string = TTS_MODELS[0];
      let lastErr: any;

      for (let i = 0; i < TTS_MODELS.length && !audioBase64; i++) {
        const model = TTS_MODELS[i];
        try {
          const response = await getTtsAiClient().models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: buildTtsParts(model, text, style),
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              abortSignal: AbortSignal.timeout(12000),
            },
          });

          const inlinePart = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (inlinePart?.data) {
            audioBase64 = ensureWavBase64(inlinePart.data, inlinePart.mimeType);
            modelUsed = model;
            recordGeminiEvent({ feature: 'tts', model, ok: true });
          } else {
            throw new Error('TTS model returned no audio data.');
          }
        } catch (err: any) {
          lastErr = err;
          if (isQuotaError(err)) sawQuotaError = true;
          recordGeminiEvent({ feature: 'tts', model, ok: false, err });
          console.warn(`[MascotTTS] ${model} failed:`, err?.message || err);
          if (!shouldFallbackToNextModel(err)) {
            throw err;
          }
        }
      }

      if (!audioBase64) {
        throw lastErr || new Error('Unable to synthesize Ollie voice right now.');
      }

      setCachedTtsWav(cacheKey, audioBase64);

      return res.json({
        audioBase64,
        mimeType: 'audio/wav',
        modelUsed,
        cached: false,
      });
    } catch (err: any) {
      console.error('Error in /api/mascot-tts:', err);
      const quotaExceeded = sawQuotaError || isQuotaError(err);
      if (quotaExceeded) {
        serverTtsQuotaCooldownUntil = Date.now() + 10 * 60 * 1000;
      }
      const rawStatus = err?.status ?? err?.code ?? err?.error?.code;
      const status = quotaExceeded ? 429 : typeof rawStatus === 'number' ? rawStatus : 500;
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: err?.message || 'Unable to synthesize speech right now.',
        quotaExceeded,
      });
    }
  });

  app.post('/api/mascot-tts-stream', async (req, res) => {
    let sawQuotaError = false;
    try {
      const { text, voiceName, style, cacheKey } = parseTtsParams(req.body);
      if (!text) {
        return res.status(400).json({ error: 'Text is required for Ollie to speak.' });
      }

      // Instant hit if already synthesized and cached on server (works even during quota cooldown)
      const cachedWav = getCachedTtsWav(cacheKey);
      if (cachedWav) {
        return res.json({
          audioBase64: cachedWav,
          mimeType: 'audio/wav',
          modelUsed: 'cache',
          cached: true,
        });
      }

      const apiKey = getActiveGeminiApiKey();
      if (!apiKey) {
        return res.status(500).json({
          error: 'No Gemini API key is configured on the server.',
        });
      }

      if (Date.now() < serverTtsQuotaCooldownUntil) {
        return res.status(429).json({
          error: 'TTS quota temporarily exhausted; only cached HD phrases are available.',
          quotaExceeded: true,
          cached: false,
        });
      }

      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      let streamedAny = false;
      let lastErr: any;

      for (let i = 0; i < TTS_MODELS.length && !streamedAny; i++) {
        const model = TTS_MODELS[i];
        const pcmChunks: Buffer[] = [];
        try {
          const responseStream = await getTtsAiClient().models.generateContentStream({
            model,
            contents: [
              {
                role: 'user',
                parts: buildTtsParts(model, text, style),
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              abortSignal: AbortSignal.timeout(15000),
            },
          });

          for await (const chunk of responseStream) {
            if (res.writableEnded) break;
            const pcmBase64 = chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (pcmBase64) {
              streamedAny = true;
              pcmChunks.push(Buffer.from(pcmBase64, 'base64'));
              res.write(`${JSON.stringify({ pcm: pcmBase64 })}\n`);
            }
          }

          if (streamedAny && pcmChunks.length > 0) {
            setCachedTtsWav(cacheKey, pcmToWavBase64(pcmChunks));
            recordGeminiEvent({ feature: 'tts', model, ok: true });
            res.write(`${JSON.stringify({ done: true, modelUsed: model })}\n`);
            return res.end();
          }
          throw new Error('TTS stream returned no audio chunks.');
        } catch (err: any) {
          lastErr = err;
          if (isQuotaError(err)) sawQuotaError = true;
          recordGeminiEvent({ feature: 'tts', model, ok: false, err });
          console.warn(`[MascotTTSStream] ${model} failed:`, err?.message || err);
          if (streamedAny || !shouldFallbackToNextModel(err)) {
            break;
          }
        }
      }

      if (!res.writableEnded) {
        const quotaExceeded = sawQuotaError || isQuotaError(lastErr);
        if (quotaExceeded) {
          serverTtsQuotaCooldownUntil = Date.now() + 10 * 60 * 1000;
        }
        res.write(
          `${JSON.stringify({
            error: lastErr?.message || 'Unable to stream Ollie voice right now.',
            quotaExceeded,
          })}\n`
        );
        return res.end();
      }
    } catch (err: any) {
      console.error('Error in /api/mascot-tts-stream:', err);
      const quotaExceeded = sawQuotaError || isQuotaError(err);
      if (quotaExceeded) {
        serverTtsQuotaCooldownUntil = Date.now() + 10 * 60 * 1000;
      }
      if (!res.headersSent) {
        return res.status(quotaExceeded ? 429 : 500).json({
          error: err?.message || 'Unable to stream Ollie voice right now.',
          quotaExceeded,
        });
      }
      if (!res.writableEnded) {
        res.write(
          `${JSON.stringify({
            error: err?.message || 'TTS stream error.',
            quotaExceeded,
          })}\n`
        );
        return res.end();
      }
    }
  });

  app.post('/api/lyria-music', async (req, res) => {
    try {
      if (!getActiveGeminiApiKey()) {
        return res.status(500).json({
          error: 'No Gemini API key is configured on the server.',
        });
      }

      const prompt = String(
        req.body?.prompt || 'Relaxing lofi study beats for a refreshing focus break'
      ).trim().slice(0, 500);

      const model = 'lyria-3-clip-preview';

      try {
        const response = await getAiClient().models.generateContentStream({
          model,
          contents: prompt,
        });

        const audioChunks: Buffer[] = [];
        let lyrics = '';
        let mimeType = 'audio/mpeg';

        for await (const chunk of response) {
          const parts = chunk.candidates?.[0]?.content?.parts;
          if (!parts) continue;
          for (const part of parts) {
            if (part.inlineData?.data) {
              if (audioChunks.length === 0 && part.inlineData.mimeType) {
                mimeType = part.inlineData.mimeType;
              }
              audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
            }
            if (part.text) {
              lyrics += part.text;
            }
          }
        }

        if (audioChunks.length > 0) {
          const audioBase64 = Buffer.concat(audioChunks).toString('base64');
          recordGeminiEvent({ feature: 'lyria', model, ok: true });
          return res.json({
            audioDataUrl: `data:${mimeType};base64,${audioBase64}`,
            lyrics,
            modelUsed: model,
          });
        }

        throw new Error('Lyria model returned no audio chunks.');
      } catch (err: any) {
        recordGeminiEvent({ feature: 'lyria', model, ok: false, err });
        const status = err?.status ?? err?.code ?? 500;
        const msg = String(err?.message || '').toLowerCase();
        const isPaid =
          status === 403 ||
          status === 404 ||
          msg.includes('not found') ||
          msg.includes('permission_denied') ||
          msg.includes('scopes') ||
          msg.includes('subscription') ||
          msg.includes('billing');

        return res.status(isPaid ? 403 : 500).json({
          error: isPaid
            ? 'Lyria cloud generative music requires a paid Google AI Studio API tier. Lyra Realtime is playing on the zero-latency real-time synthesis engine instead!'
            : err?.message || 'Music generation failed.',
          paidRequired: isPaid,
        });
      }
    } catch (err: any) {
      console.error('Error in /api/lyria-music:', err);
      return res.status(500).json({
        error: err?.message || 'Server error generating music.',
      });
    }
  });

  // Discover trending full-length songs made by independent artists (via Audius open music API)
  app.get('/api/music/discover', async (req, res) => {
    try {
      const genre = typeof req.query.genre === 'string' ? req.query.genre.trim() : 'Lo-Fi';
      const genreParam =
        genre && genre.toLowerCase() !== 'all' ? `&genre=${encodeURIComponent(genre)}` : '';
      const url = `https://api.audius.co/v1/tracks/trending?limit=16${genreParam}&app_name=Alpinova`;

      const upstream = await fetch(url, {
        signal: AbortSignal.timeout(7000),
      });
      if (!upstream.ok) {
        return res.status(502).json({ error: 'Could not reach external music catalog.' });
      }
      const json = (await upstream.json()) as { data?: any[] };
      const tracks = (json.data || [])
        .filter((t) => t?.stream?.url && t?.is_streamable !== false)
        .map((t) => ({
          id: `audius-${t.id}`,
          title: String(t.title || 'Untitled Track'),
          artist: String(t.user?.name || 'Independent Artist'),
          genre: String(t.genre || genre || 'Music'),
          duration: Number(t.duration) || 0,
          artworkUrl: t.artwork?.['480x480'] || t.artwork?.['150x150'] || null,
          streamUrl: String(t.stream.url),
          source: 'Audius' as const,
          isFullTrack: true,
          externalUrl: t.permalink ? `https://audius.co${t.permalink}` : 'https://audius.co',
        }));

      return res.json({ tracks });
    } catch (err: any) {
      console.error('Error in /api/music/discover:', err);
      return res.status(500).json({
        error: err?.message || 'Failed to discover external tracks.',
      });
    }
  });

  // Search pre-made songs by other artists across Audius (full songs) & Apple/iTunes catalog (previews)
  app.get('/api/music/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
      const source = typeof req.query.source === 'string' ? req.query.source.trim().toLowerCase() : 'all';

      if (!q) {
        return res.status(400).json({ error: 'Search query is required.' });
      }

      const tasks: Promise<any[]>[] = [];

      if (source === 'all' || source === 'audius') {
        tasks.push(
          fetch(
            `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&limit=12&app_name=Alpinova`,
            { signal: AbortSignal.timeout(7000) }
          )
            .then((r) => (r.ok ? r.json() : { data: [] }))
            .then((json: any) =>
              (json?.data || [])
                .filter((t: any) => t?.stream?.url && t?.is_streamable !== false)
                .map((t: any) => ({
                  id: `audius-${t.id}`,
                  title: String(t.title || 'Untitled Track'),
                  artist: String(t.user?.name || 'Independent Artist'),
                  genre: String(t.genre || 'Independent'),
                  duration: Number(t.duration) || 0,
                  artworkUrl: t.artwork?.['480x480'] || t.artwork?.['150x150'] || null,
                  streamUrl: String(t.stream.url),
                  source: 'Audius' as const,
                  isFullTrack: true,
                  externalUrl: t.permalink ? `https://audius.co${t.permalink}` : 'https://audius.co',
                }))
            )
            .catch(() => [])
        );
      }

      if (source === 'all' || source === 'itunes') {
        tasks.push(
          fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=10`,
            { signal: AbortSignal.timeout(7000) }
          )
            .then((r) => (r.ok ? r.json() : { results: [] }))
            .then((json: any) =>
              (json?.results || [])
                .filter((t: any) => Boolean(t?.previewUrl))
                .map((t: any) => ({
                  id: `itunes-${t.trackId}`,
                  title: String(t.trackName || 'Unknown Song'),
                  artist: String(t.artistName || 'Artist'),
                  genre: String(t.primaryGenreName || 'Music'),
                  duration: 30,
                  artworkUrl: typeof t.artworkUrl100 === 'string'
                    ? t.artworkUrl100.replace('100x100bb', '300x300bb')
                    : null,
                  streamUrl: String(t.previewUrl),
                  source: 'Apple Music Preview' as const,
                  isFullTrack: false,
                  externalUrl: String(t.trackViewUrl || 'https://music.apple.com'),
                }))
            )
            .catch(() => [])
        );
      }

      const batches = await Promise.all(tasks);
      const tracks = batches.flat();
      return res.json({ tracks });
    } catch (err: any) {
      console.error('Error in /api/music/search:', err);
      return res.status(500).json({
        error: err?.message || 'Failed to search external music.',
      });
    }
  });

  // Mint ephemeral Gemini Live API auth token (v1alpha required by Live ephemeral tokens)
  app.post('/api/gemini-live-token', async (_req, res) => {
    try {
      const apiKey = getActiveGeminiApiKey();
      if (!apiKey) {
        return res.status(500).json({
          error: 'No Gemini API key is configured on the server.',
        });
      }

      const client = new GoogleGenAI({
        apiKey,
        httpOptions: {
          apiVersion: 'v1alpha',
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const token = await client.authTokens.create({
        config: {
          uses: 3,
          expireTime: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          newSessionExpireTime: new Date(Date.now() + 2 * 60 * 1000).toISOString(),
        },
      });

      recordGeminiEvent({ feature: 'liveCall', model: 'gemini-live-ephemeral', ok: true });
      return res.json({ token: token.name });
    } catch (err: any) {
      recordGeminiEvent({ feature: 'liveCall', model: 'gemini-live-ephemeral', ok: false, err });
      console.error('Error in /api/gemini-live-token:', err);
      return res.status(500).json({
        error: err?.message || 'Failed to create Gemini Live ephemeral token.',
      });
    }
  });

  // Admin-only Gemini Quota & Health Inspector
  app.get('/api/admin/quota-status', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    ensureTelemetryDate();
    const apiKeyPresent = Boolean(getActiveGeminiApiKey());

    return res.json({
      pacificDate: telemetryDateKey,
      serverStartedAt,
      uptimeSec: Math.round((Date.now() - serverStartedAt) / 1000),
      keyConfigured: apiKeyPresent,
      keySource: getActiveGeminiKeySource(),
      ttsCooldownUntil: serverTtsQuotaCooldownUntil,
      features: (Object.keys(FEATURE_LABELS) as GeminiFeatureKey[]).map((key) => ({
        key,
        ...(featureStats.get(key) || {
          label: FEATURE_LABELS[key],
          requestsToday: 0,
          successToday: 0,
          quotaHitsToday: 0,
          errorToday: 0,
          lastStatus: 'idle',
          lastModel: null,
          lastAt: null,
        }),
      })),
      models: Array.from(modelStats.values()),
    });
  });

  app.post('/api/admin/quota-probe', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    ensureTelemetryDate();
    const apiKey = getActiveGeminiApiKey();
    if (!apiKey) {
      return res.status(500).json({
        error: 'Gemini API key is not configured on the server.',
      });
    }

    const probeModels = ['gemini-3-flash-preview', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
    const results = await Promise.all(
      probeModels.map(async (model) => {
        const startedAt = Date.now();
        try {
          await getTtsAiClient().models.generateContent({
            model,
            contents: 'ok',
            config: {
              maxOutputTokens: 2,
              abortSignal: AbortSignal.timeout(7000),
            },
          });
          recordGeminiEvent({ feature: 'quizAi', model, ok: true });
          return {
            model,
            ok: true,
            statusCode: 200,
            latencyMs: Date.now() - startedAt,
            quotaExceeded: false,
            unavailable: false,
            message: 'Healthy — quota available',
          };
        } catch (err: any) {
          recordGeminiEvent({ feature: 'quizAi', model, ok: false, err });
          const quotaExceeded = isQuotaError(err);
          const rawStatus = err?.status ?? err?.code ?? err?.error?.code;
          const statusCode =
            typeof rawStatus === 'number' ? rawStatus : quotaExceeded ? 429 : 500;
          const rawMessage = String(err?.message || err?.error?.message || 'Probe failed').slice(
            0,
            180
          );
          const unavailable =
            statusCode === 404 ||
            rawMessage.toLowerCase().includes('not found') ||
            rawMessage.toLowerCase().includes('permission_denied');
          return {
            model,
            ok: false,
            statusCode,
            latencyMs: Date.now() - startedAt,
            quotaExceeded,
            unavailable,
            message: quotaExceeded
              ? 'Quota exhausted (429 / RESOURCE_EXHAUSTED)'
              : rawMessage,
          };
        }
      })
    );

    return res.json({
      probedAt: Date.now(),
      pacificDate: telemetryDateKey,
      results,
    });
  });

  // Cross-device, all-locations Firebase quota telemetry (zero Firestore quota cost)
  app.post('/api/telemetry/firebase-usage', async (req, res) => {
    const authCheck = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    const nowMs = Date.now();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const incomingProjectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
    if (incomingProjectId && incomingProjectId !== ACTIVE_FIREBASE_PROJECT_ID) {
      return res.json({ ok: true, ignored: true, reason: 'different_project' });
    }
    const reads = clampTelemetryInt(body.reads, 50000);
    const writes = clampTelemetryInt(body.writes, 20000);
    const deletes = clampTelemetryInt(body.deletes, 20000);
    const listenerEvents = clampTelemetryInt(body.listenerEvents, 50000);
    const cacheHits = clampTelemetryInt(body.cacheHits, 50000);
    const quotaErrorsToday = clampTelemetryInt(body.quotaErrorsToday, 100);
    const force = body.force === true;

    const totalDelta = reads + writes + deletes + listenerEvents + cacheHits + quotaErrorsToday;
    if (totalDelta === 0) {
      return res.json({ ok: true, ignored: true });
    }

    const prevReportAt = firebaseTelemetryLastReportByUid.get(authCheck.uid) || 0;
    if (!force && nowMs - prevReportAt < 5000) {
      return res.status(429).json({ ok: false, error: 'Too many telemetry reports; retry shortly.' });
    }
    firebaseTelemetryLastReportByUid.set(authCheck.uid, nowMs);
    if (firebaseTelemetryLastReportByUid.size > 2000) {
      const oldestKey = firebaseTelemetryLastReportByUid.keys().next().value;
      if (oldestKey) firebaseTelemetryLastReportByUid.delete(oldestKey);
    }

    const todayKey = getPacificDateKey();
    const record =
      firebaseQuotaStore.days[todayKey] || createEmptyDailyFirebaseRecord(todayKey);

    record.reads += reads;
    record.writes += writes;
    record.deletes += deletes;
    record.listenerEvents += listenerEvents;
    record.cacheHits += cacheHits;
    record.quotaErrorsToday += quotaErrorsToday;
    record.lastActivityAt = nowMs;

    if (typeof body.lastQuotaError === 'string' && body.lastQuotaError.trim() && quotaErrorsToday > 0) {
      record.lastQuotaError = body.lastQuotaError.trim().slice(0, 240);
      record.lastQuotaErrorAt = nowMs;
    }

    const deviceHash = hashTelemetryDeviceId(body.deviceId, authCheck.uid);
    if (
      !record.deviceHashes.includes(deviceHash) &&
      record.deviceHashes.length < MAX_TRACKED_DEVICES_PER_DAY
    ) {
      record.deviceHashes.push(deviceHash);
    }

    firebaseQuotaStore.days[todayKey] = record;
    scheduleFirebaseQuotaSave();

    return res.json({ ok: true, pacificDate: todayKey });
  });

  app.get('/api/admin/firebase-quota', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    const todayKey = getPacificDateKey();
    const todayRecord =
      firebaseQuotaStore.days[todayKey] || createEmptyDailyFirebaseRecord(todayKey);

    const history = Object.keys(firebaseQuotaStore.days)
      .sort()
      .reverse()
      .slice(0, 7)
      .map((dateKey) => {
        const entry = firebaseQuotaStore.days[dateKey];
        return {
          pacificDate: dateKey,
          reads: entry.reads,
          writes: entry.writes,
          deletes: entry.deletes,
          listenerEvents: entry.listenerEvents,
          cacheHits: entry.cacheHits,
          quotaErrorsToday: entry.quotaErrorsToday,
          activeDevicesCount: entry.deviceHashes.length,
        };
      });

    return res.json({
      projectId: ACTIVE_FIREBASE_PROJECT_ID,
      firestoreDatabaseId: String(firebaseConfigRaw.firestoreDatabaseId || '(default)'),
      pacificDate: todayKey,
      today: {
        pacificDate: todayKey,
        reads: todayRecord.reads,
        writes: todayRecord.writes,
        deletes: todayRecord.deletes,
        listenerEvents: todayRecord.listenerEvents,
        cacheHits: todayRecord.cacheHits,
        quotaErrorsToday: todayRecord.quotaErrorsToday,
        lastQuotaError: todayRecord.lastQuotaError,
        lastQuotaErrorAt: todayRecord.lastQuotaErrorAt,
        lastActivityAt: todayRecord.lastActivityAt,
        activeDevicesCount: todayRecord.deviceHashes.length,
      },
      history,
    });
  });

  app.post('/api/admin/firebase-quota/reset', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    const todayKey = getPacificDateKey();
    firebaseQuotaStore.days[todayKey] = createEmptyDailyFirebaseRecord(todayKey);
    flushFirebaseQuotaStoreSync();

    return res.json({ ok: true, pacificDate: todayKey });
  });

  // Admin-only Custom Gemini API Key Management (server-side storage only)
  app.get('/api/admin/ai-key', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    return res.json(buildAdminAiKeyStatusPayload());
  });

  app.post('/api/admin/ai-key', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    const hasApiKeyField = typeof req.body?.apiKey === 'string';
    const hasEnabledField = typeof req.body?.enabled === 'boolean';

    let nextKey = adminAiKeyConfig.customApiKey;
    if (hasApiKeyField) {
      const candidate = String(req.body.apiKey).trim();
      if (!candidate || candidate.length < 10 || candidate.length > 256 || /\s/.test(candidate)) {
        return res.status(400).json({
          error: 'Please enter a valid API key without spaces (10–256 characters).',
        });
      }
      nextKey = candidate;
    }

    const nextEnabled = hasEnabledField ? Boolean(req.body.enabled) : adminAiKeyConfig.enabled;
    if (nextEnabled && !nextKey) {
      return res.status(400).json({
        error: 'Please save a custom API key before enabling it.',
      });
    }

    const nextConfig: AdminAiKeyConfig = {
      enabled: nextEnabled,
      customApiKey: nextKey,
      updatedAt: Date.now(),
    };

    try {
      saveAdminAiKeyConfig(nextConfig);
    } catch {
      return res.status(500).json({
        error: 'Unable to save custom API key configuration on the server.',
      });
    }

    adminAiKeyConfig = nextConfig;
    resetGeminiClientCache();
    quotaBucketCooldownUntil.clear();
    serverTtsQuotaCooldownUntil = 0;

    return res.json(buildAdminAiKeyStatusPayload());
  });

  app.delete('/api/admin/ai-key', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    const nextConfig: AdminAiKeyConfig = {
      enabled: false,
      customApiKey: '',
      updatedAt: Date.now(),
    };

    try {
      saveAdminAiKeyConfig(nextConfig);
    } catch {
      return res.status(500).json({
        error: 'Unable to clear custom API key configuration on the server.',
      });
    }

    adminAiKeyConfig = nextConfig;
    resetGeminiClientCache();
    quotaBucketCooldownUntil.clear();
    serverTtsQuotaCooldownUntil = 0;

    return res.json(buildAdminAiKeyStatusPayload());
  });

  app.post('/api/admin/ai-key/test', async (req, res) => {
    const authCheck = await verifyAdminBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    const providedKey =
      typeof req.body?.apiKey === 'string' && req.body.apiKey.trim()
        ? req.body.apiKey.trim()
        : '';
    const keyToTest = providedKey || adminAiKeyConfig.customApiKey;

    if (!keyToTest) {
      return res.status(400).json({
        ok: false,
        message: 'Enter or save a custom API key to test it.',
      });
    }
    if (keyToTest.length < 10 || keyToTest.length > 256 || /\s/.test(keyToTest)) {
      return res.status(400).json({
        ok: false,
        message: 'Please enter a valid API key without spaces (10–256 characters).',
      });
    }

    const startedAt = Date.now();
    try {
      const testClient = new GoogleGenAI({
        apiKey: keyToTest,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      await testClient.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: 'ok',
        config: {
          maxOutputTokens: 2,
          abortSignal: AbortSignal.timeout(8000),
        },
      });
      return res.json({
        ok: true,
        latencyMs: Date.now() - startedAt,
        message: 'Custom API key verified and ready to use.',
      });
    } catch (err: any) {
      const rawMessage = String(err?.message || err?.error?.message || 'Key test failed.');
      const cleanMessage = scrubSecretFromMessage(rawMessage, keyToTest).slice(0, 180);
      const quotaExceeded = isQuotaError(err);
      return res.status(200).json({
        ok: false,
        latencyMs: Date.now() - startedAt,
        message: quotaExceeded
          ? 'Key reached quota limit (429 / RESOURCE_EXHAUSTED).'
          : cleanMessage,
      });
    }
  });

  // ============================================================================
  // Cross-Device Login Pairing Relay (QR Code + /device-login-alt Code)
  // ============================================================================
  interface DevicePairingSession {
    sessionId: string;
    pollSecret: string;
    qrSecret: string;
    code: string;
    requestedRole: 'student' | 'teacher';
    status: 'pending' | 'approved';
    createdAt: number;
    expiresAt: number;
    deliveredAt?: number;
    failedLookups: number;
    googleIdToken?: string;
    googleAccessToken?: string;
    approverEmail?: string;
    approverName?: string;
  }

  const DEVICE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const DEVICE_PAIRING_TTL_MS = 5 * 60 * 1000;
  const DEVICE_PAIRING_APPROVAL_GRACE_MS = 180 * 1000;
  const DEVICE_PAIRING_DELIVERY_GRACE_MS = 60 * 1000;
  const DEVICE_PAIRING_MAX_SESSIONS = 1000;
  const pairingBySessionId = new Map<string, DevicePairingSession>();
  const pairingIdByCode = new Map<string, string>();
  const pairingIpCreateTimestamps = new Map<string, number[]>();
  const pairingIpFailedLookups = new Map<string, number[]>();

  function normalizePairingCode(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const stripped = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (stripped.length !== 8) return null;
    for (const ch of stripped) {
      if (!DEVICE_CODE_ALPHABET.includes(ch)) return null;
    }
    return `${stripped.slice(0, 4)}-${stripped.slice(4, 8)}`;
  }

  function generatePairingCode(): string {
    for (let attempt = 0; attempt < 25; attempt++) {
      const bytes = crypto.randomBytes(8);
      let raw = '';
      for (let i = 0; i < 8; i++) {
        raw += DEVICE_CODE_ALPHABET[bytes[i] % DEVICE_CODE_ALPHABET.length];
      }
      const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
      if (!pairingIdByCode.has(formatted)) {
        return formatted;
      }
    }
    return crypto.randomBytes(4).toString('hex').toUpperCase().replace(/(.{4})(.{4})/, '$1-$2');
  }

  function safeEqualHex(a: unknown, b: string): boolean {
    if (typeof a !== 'string' || !a) return false;
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  function pruneExpiredDevicePairings() {
    const now = Date.now();
    for (const [id, sess] of pairingBySessionId.entries()) {
      const deliveryExpired =
        typeof sess.deliveredAt === 'number' &&
        now > sess.deliveredAt + DEVICE_PAIRING_DELIVERY_GRACE_MS;
      if (now > sess.expiresAt || deliveryExpired) {
        pairingBySessionId.delete(id);
        pairingIdByCode.delete(sess.code);
      }
    }
  }

  function checkRateBucket(bucketMap: Map<string, number[]>, ipKey: string, limitCount: number, windowMs: number): boolean {
    const now = Date.now();
    const recent = (bucketMap.get(ipKey) || []).filter((t) => now - t < windowMs);
    if (recent.length >= limitCount) {
      bucketMap.set(ipKey, recent);
      return false;
    }
    recent.push(now);
    bucketMap.set(ipKey, recent);
    return true;
  }

  function decodeJwtPayload(jwtToken: string): Record<string, any> | null {
    const parts = jwtToken.split('.');
    if (parts.length !== 3) return null;
    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
      const parsed = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  app.post('/api/device-login/create', (req, res) => {
    pruneExpiredDevicePairings();
    const ipKey = String(req.ip || req.headers['x-forwarded-for'] || 'unknown').slice(0, 64);
    if (!checkRateBucket(pairingIpCreateTimestamps, ipKey, 30, 10 * 60 * 1000)) {
      return res.status(429).json({
        error: 'Too many device login codes generated recently. Please wait a few minutes and try again.',
      });
    }
    if (pairingBySessionId.size >= DEVICE_PAIRING_MAX_SESSIONS) {
      const oldestKey = pairingBySessionId.keys().next().value;
      if (oldestKey) {
        const old = pairingBySessionId.get(oldestKey);
        pairingBySessionId.delete(oldestKey);
        if (old) pairingIdByCode.delete(old.code);
      }
    }

    const requestedRole = req.body?.requestedRole === 'teacher' ? 'teacher' : 'student';
    const sessionId = crypto.randomBytes(16).toString('hex');
    const pollSecret = crypto.randomBytes(24).toString('hex');
    const qrSecret = crypto.randomBytes(16).toString('hex');
    const code = generatePairingCode();
    const now = Date.now();
    const expiresAt = now + DEVICE_PAIRING_TTL_MS;

    const session: DevicePairingSession = {
      sessionId,
      pollSecret,
      qrSecret,
      code,
      requestedRole,
      status: 'pending',
      createdAt: now,
      expiresAt,
      failedLookups: 0,
    };

    pairingBySessionId.set(sessionId, session);
    pairingIdByCode.set(code, sessionId);

    return res.json({
      sessionId,
      pollSecret,
      qrSecret,
      code,
      qrPath: `/device-login-alt?code=${encodeURIComponent(code)}&s=${encodeURIComponent(qrSecret)}`,
      expiresAt,
    });
  });

  app.post('/api/device-login/lookup', (req, res) => {
    pruneExpiredDevicePairings();
    const ipKey = String(req.ip || req.headers['x-forwarded-for'] || 'unknown').slice(0, 64);
    const recentFails = (pairingIpFailedLookups.get(ipKey) || []).filter((t) => Date.now() - t < 10 * 60 * 1000);
    if (recentFails.length >= 25) {
      return res.status(429).json({
        error: 'Too many invalid code attempts. Please wait a few minutes and generate a fresh code.',
      });
    }

    const code = normalizePairingCode(req.body?.code);
    if (!code) {
      checkRateBucket(pairingIpFailedLookups, ipKey, 999, 10 * 60 * 1000);
      return res.status(400).json({ error: 'Please enter the valid 8-character code shown on your other device.' });
    }

    const sessionId = pairingIdByCode.get(code);
    const session = sessionId ? pairingBySessionId.get(sessionId) : undefined;
    if (!session || Date.now() > session.expiresAt) {
      checkRateBucket(pairingIpFailedLookups, ipKey, 999, 10 * 60 * 1000);
      if (session) {
        pairingBySessionId.delete(session.sessionId);
        pairingIdByCode.delete(session.code);
      }
      return res.status(404).json({
        error: 'That login code is invalid or expired. Refresh the code on the other device and try again.',
      });
    }

    if (session.status !== 'pending') {
      return res.status(409).json({
        error: 'This device login code has already been used.',
      });
    }

    const qrSecret = typeof req.body?.qrSecret === 'string' ? req.body.qrSecret.trim() : '';
    const qrVerified = Boolean(qrSecret && safeEqualHex(qrSecret, session.qrSecret));

    return res.json({
      ok: true,
      code: session.code,
      status: session.status,
      expiresAt: session.expiresAt,
      requestedRole: session.requestedRole,
      qrVerified,
    });
  });

  app.post('/api/device-login/approve', async (req, res) => {
    pruneExpiredDevicePairings();
    const authCheck = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    const code = normalizePairingCode(req.body?.code);
    const googleIdToken = typeof req.body?.googleIdToken === 'string' ? req.body.googleIdToken.trim() : '';
    const googleAccessToken =
      typeof req.body?.googleAccessToken === 'string' ? req.body.googleAccessToken.trim().slice(0, 4096) : undefined;

    if (!code) {
      return res.status(400).json({ error: 'Invalid device login code.' });
    }
    if (!googleIdToken || googleIdToken.length > 8192) {
      return res.status(400).json({ error: 'Missing Google verification token. Please confirm with Google and try again.' });
    }

    const jwtPayload = decodeJwtPayload(googleIdToken);
    const tokenEmail = typeof jwtPayload?.email === 'string' ? jwtPayload.email.trim().toLowerCase() : '';
    const tokenExpMs = typeof jwtPayload?.exp === 'number' ? jwtPayload.exp * 1000 : 0;
    const tokenAud = typeof jwtPayload?.aud === 'string' ? jwtPayload.aud.trim() : '';
    if (
      !jwtPayload ||
      !tokenEmail ||
      jwtPayload.email_verified === false ||
      tokenEmail !== authCheck.email.trim().toLowerCase() ||
      tokenExpMs <= Date.now() ||
      (firebaseConfigRaw.oAuthClientId && tokenAud && tokenAud !== firebaseConfigRaw.oAuthClientId)
    ) {
      return res.status(400).json({ error: 'Google token could not be matched to your signed-in account. Please confirm again.' });
    }

    const sessionId = pairingIdByCode.get(code);
    const session = sessionId ? pairingBySessionId.get(sessionId) : undefined;
    if (!session || Date.now() > session.expiresAt) {
      if (session) {
        pairingBySessionId.delete(session.sessionId);
        pairingIdByCode.delete(session.code);
      }
      return res.status(404).json({
        error: 'That device login code expired before approval. Generate a fresh code on your other screen.',
      });
    }

    if (session.status !== 'pending') {
      return res.status(409).json({
        error: 'This device login request has already been completed.',
      });
    }

    session.status = 'approved';
    session.googleIdToken = googleIdToken;
    session.googleAccessToken = googleAccessToken;
    session.approverEmail = authCheck.email;
    session.approverName = authCheck.displayName;
    // Allow 3 minutes for a backgrounded mobile app or slow connection to pick up the approval
    session.expiresAt = Math.max(session.expiresAt, Date.now() + DEVICE_PAIRING_APPROVAL_GRACE_MS);

    return res.json({
      ok: true,
      code: session.code,
      approverEmail: authCheck.email,
    });
  });

  app.post('/api/device-login/poll', (req, res) => {
    pruneExpiredDevicePairings();
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const pollSecret = typeof req.body?.pollSecret === 'string' ? req.body.pollSecret.trim() : '';

    const session = sessionId ? pairingBySessionId.get(sessionId) : undefined;
    if (!session || !safeEqualHex(pollSecret, session.pollSecret)) {
      return res.status(404).json({
        status: 'expired',
        reason: 'not_found',
        error: 'Pairing session was lost or expired on the server. Please generate a fresh code.',
      });
    }

    const now = Date.now();
    if (now > session.expiresAt) {
      pairingBySessionId.delete(session.sessionId);
      pairingIdByCode.delete(session.code);
      return res.json({
        status: 'expired',
        reason: 'expired',
      });
    }

    if (session.status === 'approved' && session.googleIdToken) {
      // Idempotent delivery window: keep readable by the same pollSecret for 60s
      // (or until /ack is called) so dropped or overlapping mobile polls don't lose login.
      if (!session.deliveredAt) {
        session.deliveredAt = now;
        session.expiresAt = Math.min(session.expiresAt, now + DEVICE_PAIRING_DELIVERY_GRACE_MS);
      }
      return res.json({
        status: 'approved' as const,
        googleIdToken: session.googleIdToken,
        googleAccessToken: session.googleAccessToken,
        approverEmail: session.approverEmail,
      });
    }

    return res.json({
      status: 'pending',
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/device-login/ack', (req, res) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const pollSecret = typeof req.body?.pollSecret === 'string' ? req.body.pollSecret.trim() : '';
    const session = sessionId ? pairingBySessionId.get(sessionId) : undefined;
    if (session && safeEqualHex(pollSecret, session.pollSecret)) {
      pairingBySessionId.delete(session.sessionId);
      pairingIdByCode.delete(session.code);
    }
    return res.json({ ok: true });
  });

  app.post('/api/device-login/cancel', (req, res) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const pollSecret = typeof req.body?.pollSecret === 'string' ? req.body.pollSecret.trim() : '';
    const session = sessionId ? pairingBySessionId.get(sessionId) : undefined;
    if (session && safeEqualHex(pollSecret, session.pollSecret)) {
      // Never cancel an already-approved session during a transient UI unmount
      if (session.status !== 'approved') {
        pairingBySessionId.delete(session.sessionId);
        pairingIdByCode.delete(session.code);
      }
    }
    return res.json({ ok: true });
  });

  const httpServer = http.createServer(app);
  let viteReadyPromise: Promise<Awaited<ReturnType<typeof createViteServer>>> | null = null;

  if (process.env.NODE_ENV !== 'production') {
    app.get('/dev-sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.send(`
        self.addEventListener('install', () => {
          self.skipWaiting();
        });
        self.addEventListener('activate', (event) => {
          event.waitUntil(
            caches.keys()
              .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
              .then(() => self.registration.unregister())
          );
        });
      `);
    });

    const disableHmr = process.env.DISABLE_HMR === 'true';
    let viteInstance: Awaited<ReturnType<typeof createViteServer>> | null = null;

    viteReadyPromise = createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : true,
        ws: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    }).then((vite) => {
      viteInstance = vite;
      return vite;
    });

    app.use((req, res, next) => {
      if (viteInstance) {
        return viteInstance.middlewares(req, res, next);
      }
      viteReadyPromise!.then((vite) => vite.middlewares(req, res, next)).catch(next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base.startsWith('workbox-')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Alpinova™ server running on http://0.0.0.0:${PORT}`);
  });

  if (viteReadyPromise) {
    await viteReadyPromise;
  }
}

startServer().catch((err) => {
  console.error('Failed to start Alpinova™ server:', err);
  process.exit(1);
});
