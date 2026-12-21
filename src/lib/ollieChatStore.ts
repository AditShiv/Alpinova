import { resolveApiUrl } from './apiBase';
import { answerMascotWithLocalAi } from '../services/chapterModelService';

export interface OllieChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: number;
  source?: 'cloud' | 'local';
}

export interface OllieChatSession {
  id: string;
  scopeKey: string;
  title: string;
  courseTitle: string;
  courseContext?: string;
  messages: OllieChatMessage[];
  createdAt: number;
  updatedAt: number;
  isArchived?: boolean;
}

const LEGACY_OLLIE_STORAGE_PREFIX = 'summitpath_ollie_chat_v1_';
const OLLIE_SESSIONS_STORAGE_KEY = 'summitpath_ollie_sessions_v2';
export const OLLIE_CHAT_EVENT = 'ollie-chat-sessions-change';
const MAX_STORED_SESSIONS = 40;
const MAX_TURNS_PER_SESSION = 60;

let inMemorySessions: OllieChatSession[] | null = null;

export function getOllieChatScopeKey(courseTitle?: string): string {
  const cleaned = (courseTitle || 'general')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || 'general';
}

function normalizeMessages(raw: unknown): OllieChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const valid: OllieChatMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<OllieChatMessage>;
    const text = typeof rec.text === 'string' ? rec.text.trim() : '';
    const role = rec.role === 'user' || rec.role === 'model' ? rec.role : null;
    if (!text || !role) continue;
    valid.push({
      id:
        typeof rec.id === 'string' && rec.id
          ? rec.id
          : `${role}_${valid.length}_${Date.now()}`,
      role,
      text,
      createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
      source: rec.source === 'cloud' || rec.source === 'local' ? rec.source : undefined,
    });
  }
  return valid.slice(-MAX_TURNS_PER_SESSION);
}

function humanizeScopeTitle(scopeKey: string): string {
  if (!scopeKey || scopeKey === 'general') return 'General Study';
  return scopeKey
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function deriveSessionTitle(
  courseTitle: string,
  messages: OllieChatMessage[],
  fallbackTitle?: string
): string {
  const cleanCourse = courseTitle.trim();
  const firstUser = messages.find((m) => m.role === 'user')?.text?.trim();
  if (firstUser) {
    const snippet = firstUser.length > 44 ? `${firstUser.slice(0, 44).trim()}…` : firstUser;
    if (cleanCourse && cleanCourse !== 'General Study' && cleanCourse !== 'Study Session') {
      return `${cleanCourse} — ${snippet}`;
    }
    return snippet;
  }
  return fallbackTitle || cleanCourse || 'New Ollie Chat';
}

function normalizeSessions(raw: unknown): OllieChatSession[] {
  if (!Array.isArray(raw)) return [];
  const valid: OllieChatSession[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<OllieChatSession>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);
    const scopeKey =
      typeof rec.scopeKey === 'string' && rec.scopeKey.trim()
        ? rec.scopeKey.trim()
        : 'general';
    const messages = normalizeMessages(rec.messages);
    const courseTitle =
      typeof rec.courseTitle === 'string' && rec.courseTitle.trim()
        ? rec.courseTitle.trim()
        : humanizeScopeTitle(scopeKey);
    const createdAt = typeof rec.createdAt === 'number' ? rec.createdAt : Date.now();
    const lastMsgTs = messages.length > 0 ? messages[messages.length - 1].createdAt : createdAt;
    const updatedAt =
      typeof rec.updatedAt === 'number' ? Math.max(rec.updatedAt, lastMsgTs) : lastMsgTs;

    valid.push({
      id,
      scopeKey,
      title:
        typeof rec.title === 'string' && rec.title.trim()
          ? rec.title.trim()
          : deriveSessionTitle(courseTitle, messages),
      courseTitle,
      courseContext: typeof rec.courseContext === 'string' ? rec.courseContext : undefined,
      messages,
      createdAt,
      updatedAt,
      isArchived: Boolean(rec.isArchived),
    });
  }
  return valid
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_STORED_SESSIONS);
}

function loadAndMigrateSessions(): OllieChatSession[] {
  if (inMemorySessions) return inMemorySessions;
  if (typeof window === 'undefined') {
    inMemorySessions = [];
    return [];
  }

  let sessions: OllieChatSession[] = [];
  try {
    const rawV2 = window.localStorage.getItem(OLLIE_SESSIONS_STORAGE_KEY);
    if (rawV2) {
      sessions = normalizeSessions(JSON.parse(rawV2));
    }
  } catch {
    sessions = [];
  }

  // Migrate any legacy v1 scope chats into sessions so prior chats are preserved
  try {
    const migratedAny: OllieChatSession[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(LEGACY_OLLIE_STORAGE_PREFIX)) continue;
      const scopeKey = key.slice(LEGACY_OLLIE_STORAGE_PREFIX.length) || 'general';
      const alreadyHasScope = sessions.some((s) => s.scopeKey === scopeKey);
      if (alreadyHasScope) continue;
      const rawLegacy = window.localStorage.getItem(key);
      if (!rawLegacy) continue;
      const messages = normalizeMessages(JSON.parse(rawLegacy));
      if (messages.length === 0) continue;
      const courseTitle = humanizeScopeTitle(scopeKey);
      const firstTs = messages[0].createdAt || Date.now();
      const lastTs = messages[messages.length - 1].createdAt || Date.now();
      migratedAny.push({
        id: `scope_${scopeKey}`,
        scopeKey,
        title: deriveSessionTitle(courseTitle, messages),
        courseTitle,
        messages,
        createdAt: firstTs,
        updatedAt: lastTs,
        isArchived: false,
      });
    }
    if (migratedAny.length > 0) {
      sessions = [...migratedAny, ...sessions]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, MAX_STORED_SESSIONS);
      try {
        window.localStorage.setItem(OLLIE_SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
      } catch {
        // ignore quota errors
      }
    }
  } catch {
    // ignore migration failures
  }

  inMemorySessions = sessions;
  return sessions;
}

function commitSessions(next: OllieChatSession[]): OllieChatSession[] {
  const sorted = [...next]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_STORED_SESSIONS);
  inMemorySessions = sorted;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(OLLIE_SESSIONS_STORAGE_KEY, JSON.stringify(sorted));
    } catch {
      // ignore storage quota errors
    }
    window.dispatchEvent(
      new CustomEvent(OLLIE_CHAT_EVENT, {
        detail: { sessions: sorted },
      })
    );
  }
  return sorted;
}

export function listAllOllieChatSessions(): OllieChatSession[] {
  return loadAndMigrateSessions();
}

export function getActiveOllieSessionForScope(
  scopeKey: string,
  courseTitle?: string,
  courseContext?: string
): OllieChatSession {
  const sessions = loadAndMigrateSessions();
  const existing = sessions.find((s) => s.scopeKey === scopeKey && !s.isArchived);
  if (existing) {
    if (
      courseTitle &&
      (existing.courseTitle !== courseTitle || (courseContext && !existing.courseContext))
    ) {
      const updatedSession: OllieChatSession = {
        ...existing,
        courseTitle: courseTitle || existing.courseTitle,
        courseContext: courseContext || existing.courseContext,
      };
      commitSessions(sessions.map((s) => (s.id === existing.id ? updatedSession : s)));
      return updatedSession;
    }
    return existing;
  }

  const cleanTitle = (courseTitle || '').trim() || humanizeScopeTitle(scopeKey);
  const now = Date.now();
  return {
    id: `active_${scopeKey}_${now}`,
    scopeKey,
    title: cleanTitle,
    courseTitle: cleanTitle,
    courseContext,
    messages: [],
    createdAt: now,
    updatedAt: now,
    isArchived: false,
  };
}

export function startNewOllieChatSession(
  scopeKey: string,
  courseTitle?: string,
  courseContext?: string
): OllieChatSession {
  const sessions = loadAndMigrateSessions();
  const cleanTitle = (courseTitle || '').trim() || humanizeScopeTitle(scopeKey);
  const now = Date.now();

  // Archive any existing non-empty active session for this scope so previous chats are kept!
  const updatedSessions = sessions
    .map((s) => {
      if (s.scopeKey === scopeKey && !s.isArchived) {
        if (s.messages.length === 0) return null;
        return { ...s, isArchived: true };
      }
      return s;
    })
    .filter((s): s is OllieChatSession => s !== null);

  const fresh: OllieChatSession = {
    id: `chat_${scopeKey}_${now}_${Math.random().toString(36).slice(2, 6)}`,
    scopeKey,
    title: cleanTitle,
    courseTitle: cleanTitle,
    courseContext,
    messages: [],
    createdAt: now,
    updatedAt: now,
    isArchived: false,
  };

  commitSessions([fresh, ...updatedSessions]);
  return fresh;
}

export function deleteOllieChatSession(sessionId: string): OllieChatSession[] {
  const sessions = loadAndMigrateSessions();
  return commitSessions(sessions.filter((s) => s.id !== sessionId));
}

export function saveOllieSessionMessages(
  sessionMeta: {
    id: string;
    scopeKey: string;
    courseTitle: string;
    courseContext?: string;
    isArchived?: boolean;
  },
  messages: OllieChatMessage[]
): OllieChatSession {
  const sessions = loadAndMigrateSessions();
  const cleanMessages = normalizeMessages(messages);
  const existing = sessions.find((s) => s.id === sessionMeta.id);
  const now = Date.now();

  const updatedSession: OllieChatSession = {
    id: sessionMeta.id,
    scopeKey: sessionMeta.scopeKey,
    courseTitle: sessionMeta.courseTitle,
    courseContext: sessionMeta.courseContext || existing?.courseContext,
    title: deriveSessionTitle(sessionMeta.courseTitle, cleanMessages, existing?.title),
    messages: cleanMessages,
    createdAt: existing?.createdAt || now,
    updatedAt: cleanMessages.length > 0 ? now : existing?.updatedAt || now,
    isArchived: sessionMeta.isArchived ?? existing?.isArchived ?? false,
  };

  const exists = Boolean(existing);
  const nextList = exists
    ? sessions.map((s) => (s.id === sessionMeta.id ? updatedSession : s))
    : [updatedSession, ...sessions];

  commitSessions(nextList);

  // Sync legacy key if non-empty active scope so backward compatibility holds
  if (!updatedSession.isArchived && typeof window !== 'undefined') {
    try {
      const legacyKey = `${LEGACY_OLLIE_STORAGE_PREFIX}${updatedSession.scopeKey}`;
      if (cleanMessages.length === 0) {
        window.localStorage.removeItem(legacyKey);
      } else {
        window.localStorage.setItem(legacyKey, JSON.stringify(cleanMessages.slice(-24)));
      }
    } catch {
      // ignore storage errors
    }
  }

  return updatedSession;
}

export async function askOllieWithSession(params: {
  session: OllieChatSession;
  question: string;
  currentCoachMessage?: string;
}): Promise<{
  session: OllieChatSession;
  reply: string;
  source: 'cloud' | 'local';
  fallbackNotice: string | null;
}> {
  const trimmedQ = params.question.trim();
  const priorMessages = params.session.messages;
  const historyPayload = priorMessages.slice(-16).map((m) => ({
    role: m.role,
    text: m.text,
  }));

  const userTurn: OllieChatMessage = {
    id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    role: 'user',
    text: trimmedQ,
    createdAt: Date.now(),
  };

  const sessionWithUser = saveOllieSessionMessages(params.session, [
    ...priorMessages,
    userTurn,
  ]);

  const finalizeReply = (text: string, source: 'cloud' | 'local', fallbackNotice: string | null) => {
    const ollieTurn: OllieChatMessage = {
      id: `model_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      role: 'model',
      text,
      createdAt: Date.now(),
      source,
    };
    const finalSession = saveOllieSessionMessages(sessionWithUser, [
      ...sessionWithUser.messages,
      ollieTurn,
    ]);
    return {
      session: finalSession,
      reply: text,
      source,
      fallbackNotice,
    };
  };

  const runLocalFallback = async (reason: string) => {
    const localRes = await answerMascotWithLocalAi({
      question: trimmedQ,
      courseTitle: params.session.courseTitle || 'Study Session',
      courseContext: params.session.courseContext || '',
      currentCoachMessage: params.currentCoachMessage || '',
      history: historyPayload,
    });
    return finalizeReply(localRes.reply, 'local', reason);
  };

  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return await runLocalFallback('Offline mode — answered via in-app local AI');
    }

    const res = await fetch(resolveApiUrl('/api/ask-mascot'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: trimmedQ,
        history: historyPayload,
        courseTitle: params.session.courseTitle || 'Study Session',
        courseContext: params.session.courseContext || '',
        currentCoachMessage: params.currentCoachMessage || '',
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.reply) {
      const isQuota = res.status === 429 || Boolean(json?.quotaExceeded);
      return await runLocalFallback(
        isQuota
          ? 'Cloud AI quota reached — answered via in-app local AI'
          : 'Cloud AI unavailable — answered via in-app local AI'
      );
    }
    return finalizeReply(String(json.reply), 'cloud', null);
  } catch (err) {
    try {
      return await runLocalFallback('Answered via in-app local AI');
    } catch {
      // Revert user turn if both cloud and local AI failed unexpectedly
      saveOllieSessionMessages(params.session, priorMessages);
      throw err;
    }
  }
}
