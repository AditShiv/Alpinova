import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Loader2,
  MessageSquare,
  PanelLeft,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  askOllieWithSession,
  deleteOllieChatSession,
  getActiveOllieSessionForScope,
  listAllOllieChatSessions,
  OLLIE_CHAT_EVENT,
  OllieChatSession,
  startNewOllieChatSession,
} from '../lib/ollieChatStore';

interface OllieFullChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialScopeKey: string;
  initialCourseTitle: string;
  initialCourseContext?: string;
  currentCoachMessage?: string;
  renderOwlAvatar: (isThinking: boolean) => React.ReactNode;
}

const STARTER_PROMPTS = [
  'Explain the main idea simply with an everyday analogy',
  'Quiz me with 3 quick questions to test my understanding',
  'What are the top mistakes students make in this topic?',
];

function formatRelativeChatTime(ts: number): string {
  if (!ts) return '';
  const now = new Date();
  const d = new Date(ts);
  const sameDay =
    now.getFullYear() === d.getFullYear() &&
    now.getMonth() === d.getMonth() &&
    now.getDate() === d.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export const OllieFullChatModal: React.FC<OllieFullChatModalProps> = ({
  isOpen,
  onClose,
  initialScopeKey,
  initialCourseTitle,
  initialCourseContext,
  currentCoachMessage,
  renderOwlAvatar,
}) => {
  const [sessions, setSessions] = useState<OllieChatSession[]>(() => listAllOllieChatSessions());
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Refresh sessions and select active scope chat when opening
  useEffect(() => {
    if (!isOpen) return;
    const all = listAllOllieChatSessions();
    setSessions(all);
    const activeForScope = getActiveOllieSessionForScope(
      initialScopeKey,
      initialCourseTitle,
      initialCourseContext
    );
    setSelectedSessionId((curr) => {
      if (curr && all.some((s) => s.id === curr)) return curr;
      return activeForScope.id;
    });
    setSendError(null);
    setFallbackNotice(null);
    setMobileSidebarOpen(false);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isOpen, initialScopeKey, initialCourseTitle, initialCourseContext]);

  // Listen for live updates across components
  useEffect(() => {
    const onSessionsChange = (e: Event) => {
      const detail = (e as CustomEvent<{ sessions?: OllieChatSession[] }>).detail;
      if (Array.isArray(detail?.sessions)) {
        setSessions(detail.sessions);
      } else {
        setSessions(listAllOllieChatSessions());
      }
    };
    window.addEventListener(OLLIE_CHAT_EVENT, onSessionsChange);
    return () => window.removeEventListener(OLLIE_CHAT_EVENT, onSessionsChange);
  }, []);

  // Resolve current session object cleanly (even if brand-new before first message)
  const activeSession: OllieChatSession = useMemo(() => {
    const found = sessions.find((s) => s.id === selectedSessionId);
    if (found) return found;
    return getActiveOllieSessionForScope(
      initialScopeKey,
      initialCourseTitle,
      initialCourseContext
    );
  }, [sessions, selectedSessionId, initialScopeKey, initialCourseTitle, initialCourseContext]);

  // Scroll to bottom when messages update
  useEffect(() => {
    if (!isOpen) return;
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [isOpen, activeSession.id, activeSession.messages.length, sending]);

  // Lock background scroll while full-screen modal is open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onEsc);
    };
  }, [isOpen, onClose]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const nonEmpty = sessions.filter((s) => s.messages.length > 0 || s.id === selectedSessionId);
    if (!q) return nonEmpty;
    return nonEmpty.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.courseTitle.toLowerCase().includes(q) ||
        s.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [sessions, searchQuery, selectedSessionId]);

  async function handleSendPrompt(textToSend: string) {
    const clean = textToSend.trim();
    if (!clean || sending) return;

    setDraft('');
    setSending(true);
    setSendError(null);
    setFallbackNotice(null);

    try {
      const res = await askOllieWithSession({
        session: activeSession,
        question: clean,
        currentCoachMessage,
      });
      setSelectedSessionId(res.session.id);
      setFallbackNotice(res.fallbackNotice);
    } catch (err: any) {
      setDraft(clean);
      setSendError(err?.message || 'Unable to connect right now. Please try again.');
    } finally {
      setSending(false);
    }
  }

  function handleStartFreshChat() {
    const fresh = startNewOllieChatSession(
      initialScopeKey,
      initialCourseTitle,
      initialCourseContext
    );
    setSessions(listAllOllieChatSessions());
    setSelectedSessionId(fresh.id);
    setSendError(null);
    setFallbackNotice(null);
    setMobileSidebarOpen(false);
    window.setTimeout(() => inputRef.current?.focus(), 60);
  }

  function handleDeleteSession(e: React.MouseEvent, sessionId: string) {
    e.stopPropagation();
    const remaining = deleteOllieChatSession(sessionId);
    setSessions(remaining);
    if (selectedSessionId === sessionId) {
      if (remaining.length > 0) {
        setSelectedSessionId(remaining[0].id);
      } else {
        const fresh = getActiveOllieSessionForScope(
          initialScopeKey,
          initialCourseTitle,
          initialCourseContext
        );
        setSelectedSessionId(fresh.id);
      }
    }
  }

  if (!isOpen || typeof document === 'undefined') return null;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-600" />
            <h2 className="font-display text-base font-bold text-slate-900">Previous Chats</h2>
          </div>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Close chat history drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleStartFreshChat}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Chat</span>
        </button>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search previous chats..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {filteredSessions.length === 0 ? (
          <div className="px-3 py-8 text-center space-y-1.5">
            <p className="text-xs font-semibold text-slate-600">No previous chats yet</p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Every conversation with Ollie is saved here automatically so you can revisit it anytime.
            </p>
          </div>
        ) : (
          filteredSessions.map((session) => {
            const isSelected = session.id === activeSession.id;
            const lastMsg = session.messages[session.messages.length - 1];
            return (
              <div
                key={session.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setSelectedSessionId(session.id);
                  setSendError(null);
                  setFallbackNotice(null);
                  setMobileSidebarOpen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedSessionId(session.id);
                    setSendError(null);
                    setFallbackNotice(null);
                    setMobileSidebarOpen(false);
                  }
                }}
                className={`group w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                  isSelected
                    ? 'bg-emerald-50/80 border-emerald-300 shadow-2xs'
                    : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p
                    className={`text-xs font-semibold truncate ${
                      isSelected ? 'text-emerald-950' : 'text-slate-900'
                    }`}
                  >
                    {session.title}
                  </p>
                  {lastMsg ? (
                    <p className="text-[11px] text-slate-500 line-clamp-1">{lastMsg.text}</p>
                  ) : (
                    <p className="text-[11px] text-slate-400 italic">New conversation</p>
                  )}
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono tabular-nums">
                    <span className="truncate max-w-[120px]">{session.courseTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span>{session.messages.length} msgs</span>
                    {session.updatedAt ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeChatTime(session.updatedAt)}</span>
                      </>
                    ) : null}
                  </div>
                </div>

                {session.messages.length > 0 && (
                  <button
                    type="button"
                    onClick={(e) => handleDeleteSession(e, session.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0 cursor-pointer"
                    title="Delete chat"
                    aria-label={`Delete ${session.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ollie Full Chat Interface"
      className="fixed inset-0 z-[70] bg-slate-50 text-slate-900 flex flex-col overflow-hidden"
    >
      {/* Top Bar */}
      <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Open previous chats"
            title="Previous chats"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <div className="shrink-0">{renderOwlAvatar(sending)}</div>

          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
              {activeSession.title || 'Ollie Study Chat'}
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-500 flex items-center gap-1.5 truncate">
              <span className="font-semibold text-emerald-700">Ollie · Study Coach</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{activeSession.courseTitle}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{activeSession.messages.length} messages</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleStartFreshChat}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4 text-emerald-600" />
            <span>New Chat</span>
          </button>

          <button
            type="button"
            data-tv-back="true"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold cursor-pointer"
            aria-label="Close Full Ollie Chat"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Desktop Persistent Sidebar */}
        <aside className="hidden md:block w-80 shrink-0 h-full">{sidebarContent}</aside>

        {/* Mobile Drawer Sidebar */}
        <AnimatePresence>
          {mobileSidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="md:hidden fixed inset-0 z-20 bg-slate-950/40 backdrop-blur-xs flex"
              onClick={() => setMobileSidebarOpen(false)}
            >
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                onClick={(e) => e.stopPropagation()}
                className="w-[82vw] max-w-xs h-full shadow-2xl"
              >
                {sidebarContent}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Conversation Column */}
        <div className="flex-1 flex flex-col min-w-0 bg-slate-50">
          <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
            <div className="tv-full-stage max-w-3xl mx-auto space-y-5">
              {activeSession.messages.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-2xs space-y-6 mt-4">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                      <BookOpen className="w-6 h-6 text-emerald-600" />
                    </div>
                    <div className="space-y-1.5">
                      <h2 className="font-display text-xl font-bold text-slate-900">
                        Chat with Ollie about {activeSession.courseTitle}
                      </h2>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Ask questions, explore concepts step by step, or follow up on any quiz topic. Ollie remembers your full conversation across turns and saves your chats in the sidebar.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => handleSendPrompt(prompt)}
                        className="p-3.5 text-left rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-emerald-50 hover:border-emerald-300 text-xs font-medium text-slate-700 hover:text-emerald-950 transition-colors cursor-pointer space-y-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                        <p className="leading-snug">{prompt}</p>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                activeSession.messages.map((turn) => (
                  <div
                    key={turn.id}
                    className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        turn.role === 'user'
                          ? 'bg-emerald-600 text-white rounded-br-xs shadow-xs'
                          : 'bg-white text-slate-800 border border-slate-200 rounded-bl-xs shadow-2xs'
                      }`}
                    >
                      <div
                        className={`flex items-center gap-2 text-[11px] font-semibold mb-1 ${
                          turn.role === 'user' ? 'text-emerald-100' : 'text-emerald-700'
                        }`}
                      >
                        <span>{turn.role === 'user' ? 'You' : 'Ollie'}</span>
                        {turn.source === 'local' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-normal text-slate-400">Local AI</span>
                          </>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap">{turn.text}</p>
                    </div>
                  </div>
                ))
              )}

              {sending && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-xs px-4 py-3 text-sm bg-white text-slate-600 border border-slate-200 shadow-2xs">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                    <span>Ollie is thinking...</span>
                  </div>
                </div>
              )}

              {fallbackNotice && (
                <p className="text-center text-xs text-slate-500">{fallbackNotice}</p>
              )}
              {sendError && (
                <p className="text-center text-xs text-rose-600 font-medium">{sendError}</p>
              )}

              <div ref={feedEndRef} />
            </div>
          </div>

          {/* Sticky Bottom Composer */}
          <div className="bg-white border-t border-slate-200 px-4 sm:px-8 py-3.5 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendPrompt(draft);
              }}
              className="tv-full-stage max-w-3xl mx-auto flex items-end gap-2.5"
            >
              <textarea
                ref={inputRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendPrompt(draft);
                  }
                }}
                placeholder={`Ask Ollie anything about ${activeSession.courseTitle || 'your studies'}...`}
                className="flex-1 min-w-0 min-h-[46px] max-h-36 resize-y px-4 py-3 text-sm bg-slate-50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{sending ? 'Sending...' : 'Send'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
