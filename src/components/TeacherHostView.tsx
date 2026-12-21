import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  Loader2,
  Pencil,
  Play,
  Plus,
  Presentation,
  Radio,
  RotateCcw,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  createLiveQuizSession,
  deleteCustomChapterQuiz,
  deleteLiveQuizSession,
  subscribeHostLiveSessions,
  subscribeLiveQuizSession,
  subscribeLiveSessionParticipants,
  subscribeUserCustomQuizzes,
  updateLiveQuizSessionState,
} from '../services/firestoreService';
import {
  CustomChapterQuiz,
  CustomQuizQuestion,
  LiveQuizParticipant,
  LiveQuizSession,
  SharedChapterQuiz,
  StudyCourse,
} from '../types/study';
import { formatUserError } from '../lib/errorMessages';
import { shuffleMcqList } from '../lib/quizShuffle';
import { QuizBuilderModal } from './QuizBuilderModal';

interface TeacherHostViewProps {
  hostUid: string;
  hostName: string;
  courses: StudyCourse[];
  sharedQuizzes: SharedChapterQuiz[];
  isAdmin?: boolean;
  authUser?: User | null;
  initialCourseId?: string | null;
  initialSessionId?: string | null;
}

interface HostableQuizDeck {
  id: string;
  courseId: string;
  courseTitle: string;
  title: string;
  description: string;
  sourceLabel: string;
  questions: CustomQuizQuestion[];
  teacherQuizRef?: CustomChapterQuiz;
}

const OPTION_SHAPES = ['▲', '◆', '●', '■'] as const;

export const TeacherHostView: React.FC<TeacherHostViewProps> = ({
  hostUid,
  hostName,
  courses,
  sharedQuizzes,
  isAdmin = false,
  authUser = null,
  initialCourseId = null,
  initialSessionId = null,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    initialCourseId || courses[0]?.id || ''
  );
  const [timerOverrideSec, setTimerOverrideSec] = useState<number>(0); // 0 = use question default
  const [hostSessions, setHostSessions] = useState<LiveQuizSession[]>([]);
  const [teacherQuizzes, setTeacherQuizzes] = useState<CustomChapterQuiz[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(initialSessionId);
  const [liveSession, setLiveSession] = useState<LiveQuizSession | null>(null);
  const [participants, setParticipants] = useState<LiveQuizParticipant[]>([]);

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState<CustomChapterQuiz | null>(null);
  const [deletingQuizId, setDeletingQuizId] = useState<string | null>(null);

  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [timeLeftSec, setTimeLeftSec] = useState<number>(0);

  useEffect(() => {
    if (initialSessionId) {
      setActiveSessionId(initialSessionId);
    }
  }, [initialSessionId]);

  useEffect(() => {
    if (courses.length > 0 && !courses.some((c) => c.id === selectedCourseId)) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  useEffect(() => {
    const unsub = subscribeHostLiveSessions(hostUid, (sessions) => {
      setHostSessions(sessions);
    });
    return () => unsub();
  }, [hostUid]);

  useEffect(() => {
    const unsub = subscribeUserCustomQuizzes(hostUid, (quizzes) => {
      setTeacherQuizzes(isAdmin ? quizzes : quizzes.filter((q) => q.source === 'manual'));
    });
    return () => unsub();
  }, [hostUid, isAdmin]);

  useEffect(() => {
    if (!activeSessionId) {
      setLiveSession(null);
      setParticipants([]);
      return;
    }
    const unsubSession = subscribeLiveQuizSession(activeSessionId, (sess) => {
      setLiveSession(sess);
    });
    const unsubParts = subscribeLiveSessionParticipants(activeSessionId, (parts) => {
      setParticipants(parts);
    });
    return () => {
      unsubSession();
      unsubParts();
    };
  }, [activeSessionId]);

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || courses[0] || null,
    [courses, selectedCourseId]
  );

  const hostableDecks = useMemo<HostableQuizDeck[]>(() => {
    if (!activeCourse) return [];
    const list: HostableQuizDeck[] = [];

    if (activeCourse.practiceQuiz && activeCourse.practiceQuiz.length > 0) {
      list.push({
        id: `builtin_${activeCourse.id}`,
        courseId: activeCourse.id,
        courseTitle: activeCourse.title,
        title: `${activeCourse.title} Core Quiz`,
        description: `Chapter review quiz with ${activeCourse.practiceQuiz.length} questions.`,
        sourceLabel: 'Chapter Core',
        questions: activeCourse.practiceQuiz.map((pq, idx) => ({
          id: pq.id || `core_${idx}`,
          prompt: pq.question,
          options: pq.options.slice(0, 4),
          correctIndex: Math.max(0, Math.min(pq.options.length - 1, pq.correctIndex)),
          explanation: pq.explanation || '',
          difficulty: pq.difficulty || 'medium',
          timeLimitSec: pq.difficulty === 'hard' ? 28 : pq.difficulty === 'easy' ? 18 : 22,
        })),
      });
    }

    for (const tq of teacherQuizzes) {
      if (tq.courseId === activeCourse.id && tq.questions.length > 0) {
        list.push({
          id: tq.id,
          courseId: tq.courseId,
          courseTitle: tq.courseTitle || activeCourse.title,
          title: tq.title,
          description: tq.description || `Custom deck with ${tq.questions.length} questions.`,
          sourceLabel:
            tq.source === 'ai'
              ? 'AI Crafted'
              : tq.source === 'hybrid'
              ? 'AI + Edited'
              : isAdmin
              ? 'Custom Built'
              : 'Teacher Manual',
          questions: tq.questions,
          teacherQuizRef: tq,
        });
      }
    }

    for (const sq of sharedQuizzes) {
      if (sq.courseId === activeCourse.id && sq.questions.length > 0) {
        list.push({
          id: sq.id,
          courseId: sq.courseId,
          courseTitle: sq.courseTitle || activeCourse.title,
          title: sq.title,
          description: sq.description || `${sq.questions.length}-question chapter quiz`,
          sourceLabel: 'Published Quiz',
          questions: sq.questions,
        });
      }
    }

    return list;
  }, [activeCourse, sharedQuizzes, teacherQuizzes]);

  const activeOpenSessions = useMemo(
    () => hostSessions.filter((s) => s.status !== 'finished'),
    [hostSessions]
  );

  const currentQuestion =
    liveSession &&
    liveSession.currentQuestionIndex >= 0 &&
    liveSession.currentQuestionIndex < liveSession.questions.length
      ? liveSession.questions[liveSession.currentQuestionIndex]
      : null;

  // Countdown tick during QUESTION phase + automatic reveal on timeout
  useEffect(() => {
    if (!liveSession || liveSession.status !== 'question' || !currentQuestion) {
      setTimeLeftSec(0);
      return;
    }
    const durationMs = Math.max(10, currentQuestion.timeLimitSec || 20) * 1000;
    const startMs = liveSession.questionStartedAtMs || Date.now();
    let autoRevealed = false;

    const updateClock = () => {
      const elapsed = Math.max(0, Date.now() - startMs);
      const remaining = Math.max(0, durationMs - elapsed);
      setTimeLeftSec(Math.ceil(remaining / 1000));

      if (remaining <= 0 && !autoRevealed && elapsed >= durationMs + 1200) {
        autoRevealed = true;
        void updateLiveQuizSessionState(
          liveSession.id,
          'reveal',
          liveSession.currentQuestionIndex,
          false
        );
      }
    };

    updateClock();
    const timer = window.setInterval(updateClock, 250);
    return () => window.clearInterval(timer);
  }, [
    liveSession?.id,
    liveSession?.status,
    liveSession?.currentQuestionIndex,
    liveSession?.questionStartedAtMs,
    currentQuestion,
  ]);

  async function handleLaunchRoom(deck: HostableQuizDeck) {
    if (creatingId) return;
    setErrorMsg(null);
    setCreatingId(deck.id);
    try {
      const created = await createLiveQuizSession({
        hostUid,
        hostName,
        courseId: deck.courseId,
        courseTitle: deck.courseTitle,
        quizId: deck.id,
        quizTitle: deck.title,
        questions: shuffleMcqList(deck.questions),
        timerOverrideSec: timerOverrideSec > 0 ? timerOverrideSec : null,
      });
      setActiveSessionId(created.id);
    } catch (err) {
      setErrorMsg(formatUserError(err, 'Unable to create live quiz room.'));
    } finally {
      setCreatingId(null);
    }
  }

  async function handleStartQuiz() {
    if (!liveSession || advancing) return;
    setAdvancing(true);
    try {
      await updateLiveQuizSessionState(liveSession.id, 'question', 0, true);
    } catch (err) {
      setErrorMsg(formatUserError(err, 'Could not start quiz.'));
    } finally {
      setAdvancing(false);
    }
  }

  async function handleRevealAnswer() {
    if (!liveSession || advancing) return;
    setAdvancing(true);
    try {
      await updateLiveQuizSessionState(
        liveSession.id,
        'reveal',
        liveSession.currentQuestionIndex,
        false
      );
    } catch (err) {
      setErrorMsg(formatUserError(err, 'Could not reveal answer.'));
    } finally {
      setAdvancing(false);
    }
  }

  async function handleNextQuestionOrFinish() {
    if (!liveSession || advancing) return;
    setAdvancing(true);
    const nextIdx = liveSession.currentQuestionIndex + 1;
    try {
      if (nextIdx >= liveSession.questions.length) {
        await updateLiveQuizSessionState(
          liveSession.id,
          'finished',
          liveSession.questions.length - 1,
          false
        );
      } else {
        await updateLiveQuizSessionState(liveSession.id, 'question', nextIdx, true);
      }
    } catch (err) {
      setErrorMsg(formatUserError(err, 'Could not advance session.'));
    } finally {
      setAdvancing(false);
    }
  }

  async function handleCloseRoom(sessionId: string) {
    setErrorMsg(null);
    try {
      await deleteLiveQuizSession(sessionId);
      if (activeSessionId === sessionId) {
        setActiveSessionId(null);
      }
    } catch (err) {
      setErrorMsg(formatUserError(err, 'Could not close room.'));
    }
  }

  async function handleDeleteTeacherQuiz(quizId: string) {
    if (deletingQuizId) return;
    setDeletingQuizId(quizId);
    setErrorMsg(null);
    try {
      await deleteCustomChapterQuiz(hostUid, quizId);
    } catch (err) {
      setErrorMsg(formatUserError(err, 'Could not delete manual quiz.'));
    } finally {
      setDeletingQuizId(null);
    }
  }

  function handleCopyJoinCode(code: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code).then(() => {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 2000);
      });
    }
  }

  // === ACTIVE LIVE HOST ROOM ===
  if (liveSession) {
    const respondedThisQ = participants.filter(
      (p) => p.lastAnsweredQuestionIndex === liveSession.currentQuestionIndex
    );
    const optionCounts = [0, 0, 0, 0];
    respondedThisQ.forEach((p) => {
      if (p.lastSelectedOption >= 0 && p.lastSelectedOption < 4) {
        optionCounts[p.lastSelectedOption] += 1;
      }
    });

    return (
      <div className="space-y-6">
        <section className="rounded-2xl bg-slate-950 border border-slate-800 text-white overflow-hidden shadow-2xl">
          {/* Room Header Bar */}
          <div className="px-5 py-4 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
                <Presentation className="w-4 h-4 text-sky-300" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-mono text-sky-400 truncate">
                  {liveSession.courseTitle} · LIVE HOST
                </p>
                <h1 className="font-display text-base sm:text-lg font-bold text-white truncate">
                  {liveSession.quizTitle}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 font-mono">
                <span className="text-[11px] text-slate-400">ROOM CODE</span>
                <span className="text-sm font-bold tracking-widest text-emerald-300">
                  {liveSession.joinCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyJoinCode(liveSession.joinCode)}
                  className="p-1 rounded-md hover:bg-slate-800 text-slate-300 cursor-pointer"
                  title="Copy room code"
                >
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 font-mono text-xs text-slate-200 tabular-nums">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                <span>{participants.length} Students</span>
              </span>

              {liveSession.status === 'finished' ? (
                <button
                  type="button"
                  onClick={() => setActiveSessionId(null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <span>Back to Host Catalog</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleCloseRoom(liveSession.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-xs font-semibold text-rose-200 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>End &amp; Close</span>
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="mx-6 mt-5 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* LOBBY STAGE */}
          {liveSession.status === 'lobby' && (
            <div className="p-6 sm:p-10 space-y-8">
              <div className="max-w-xl mx-auto text-center space-y-4">
                <p className="text-xs font-mono font-bold uppercase tracking-widest text-sky-400">
                  WAITING FOR STUDENTS TO JOIN
                </p>
                <div className="inline-flex flex-col items-center px-8 py-5 rounded-2xl bg-slate-900 border-2 border-emerald-500/60 shadow-lg">
                  <span className="text-xs text-slate-400 mb-1">
                    Tell students to open Quiz Arena and enter code:
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-4xl sm:text-5xl font-bold tracking-[0.25em] text-emerald-300">
                      {liveSession.joinCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyJoinCode(liveSession.joinCode)}
                      className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      aria-label="Copy join code"
                    >
                      {copiedCode ? (
                        <Check className="w-5 h-5 text-emerald-400" />
                      ) : (
                        <Copy className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={advancing || participants.length === 0}
                    onClick={() => void handleStartQuiz()}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-sm font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    {advancing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    <span>
                      {participants.length === 0
                        ? 'Waiting for at least 1 student...'
                        : `Start Quiz (${liveSession.questions.length} Qs)`}
                    </span>
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-800 pt-6">
                <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">
                  Joined Roster ({participants.length})
                </h2>
                {participants.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-500">
                    No students have entered room {liveSession.joinCode} yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {participants.map((p) => (
                      <div
                        key={p.uid}
                        className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-2 text-xs font-semibold text-white truncate"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">{p.displayName}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* LIVE QUESTION OR REVEAL STAGE */}
          {(liveSession.status === 'question' || liveSession.status === 'reveal') && currentQuestion && (
            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                <span className="text-sky-300 font-bold tabular-nums">
                  QUESTION {liveSession.currentQuestionIndex + 1} OF {liveSession.questions.length} ·{' '}
                  {currentQuestion.difficulty.toUpperCase()}
                </span>

                <div className="flex items-center gap-4 tabular-nums">
                  <span className="text-slate-300">
                    Responses: <strong className="text-white">{respondedThisQ.length}</strong> /{' '}
                    {participants.length}
                  </span>
                  {liveSession.status === 'question' ? (
                    <span
                      className={`inline-flex items-center gap-1.5 font-bold ${
                        timeLeftSec <= 5 ? 'text-rose-400' : 'text-emerald-300'
                      }`}
                    >
                      <Clock className="w-4 h-4" />
                      <span>{timeLeftSec}s</span>
                    </span>
                  ) : (
                    <span className="text-amber-300 font-bold">ANSWER REVEALED</span>
                  )}
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-slate-900 border border-slate-700 text-center">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                  {currentQuestion.prompt}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuestion.options.map((opt, idx) => {
                  const isCorrect = idx === currentQuestion.correctIndex;
                  const showResult = liveSession.status === 'reveal';
                  const votes = optionCounts[idx] || 0;
                  const pct =
                    respondedThisQ.length > 0
                      ? Math.round((votes / respondedThisQ.length) * 100)
                      : 0;

                  return (
                    <div
                      key={idx}
                      className={`p-4 rounded-xl border-2 space-y-2 transition-colors ${
                        showResult
                          ? isCorrect
                            ? 'bg-emerald-600/25 border-emerald-400 text-white'
                            : 'bg-slate-900/70 border-slate-800 text-slate-400'
                          : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-slate-950 border border-white/15 flex items-center justify-center font-mono text-sm font-bold shrink-0">
                            {OPTION_SHAPES[idx] || idx + 1}
                          </span>
                          <span className="text-sm sm:text-base font-semibold leading-snug">
                            {opt}
                          </span>
                        </div>
                        {showResult && (
                          <span className="font-mono text-xs font-bold tabular-nums shrink-0">
                            {votes} ({pct}%)
                          </span>
                        )}
                      </div>
                      {showResult && (
                        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full ${isCorrect ? 'bg-emerald-400' : 'bg-slate-600'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {liveSession.status === 'reveal' && currentQuestion.explanation && (
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-300 leading-relaxed">
                  <strong className="text-emerald-300">Explanation: </strong>
                  {currentQuestion.explanation}
                </div>
              )}

              {/* Live Standings Preview */}
              {liveSession.status === 'reveal' && participants.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                  <p className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300">
                    Top Standings
                  </p>
                  <div className="space-y-1.5">
                    {participants.slice(0, 6).map((p, idx) => (
                      <div
                        key={p.uid}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-950/70 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono font-bold text-slate-400 w-5 tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="font-semibold text-white truncate">{p.displayName}</span>
                          {p.streak >= 2 && (
                            <span className="inline-flex items-center gap-0.5 font-mono text-[11px] text-amber-300">
                              <Flame className="w-3 h-3" />
                              {p.streak}x
                            </span>
                          )}
                        </div>
                        <span className="font-mono font-bold text-emerald-300 tabular-nums">
                          {p.score.toLocaleString()} pts
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                {liveSession.status === 'question' ? (
                  <button
                    type="button"
                    disabled={advancing}
                    onClick={() => void handleRevealAnswer()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs sm:text-sm font-bold text-slate-950 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <span>Reveal Answer &amp; Standings</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={advancing}
                    onClick={() => void handleNextQuestionOrFinish()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <span>
                      {liveSession.currentQuestionIndex + 1 >= liveSession.questions.length
                        ? 'Show Final Podium'
                        : 'Next Question'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* FINISHED PODIUM */}
          {liveSession.status === 'finished' && (
            <div className="p-6 sm:p-8 space-y-6">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
                  <Trophy className="w-7 h-7" />
                </div>
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
                  SESSION COMPLETE
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Final Class Leaderboard
                </h2>
              </div>

              {participants.length === 0 ? (
                <p className="text-center text-sm text-slate-400">
                  No student responses were recorded in this session.
                </p>
              ) : (
                <div className="max-w-2xl mx-auto space-y-2.5">
                  {participants.map((p, idx) => (
                    <div
                      key={p.uid}
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-4 ${
                        idx === 0
                          ? 'bg-amber-500/15 border-amber-400/60'
                          : idx === 1
                          ? 'bg-slate-800/80 border-slate-600'
                          : idx === 2
                          ? 'bg-orange-500/10 border-orange-400/40'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-sm font-bold text-amber-300 w-7 tabular-nums">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{p.displayName}</p>
                          <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                            {p.correctCount} / {liveSession.questions.length} correct
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-base font-bold text-emerald-300 tabular-nums">
                        {p.score.toLocaleString()} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveSessionId(null)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Host Another Quiz</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  // === TEACHER HOST QUIZ CATALOG ===
  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-slate-900 border border-slate-800 text-white p-6 sm:p-7 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-sky-400">
              <Presentation className="w-4 h-4" />
              <span>{isAdmin ? 'Admin Live Quiz Host' : 'Teacher Live Quiz Host'}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {isAdmin ? 'Host Live Chapter Quiz Sessions' : 'Host Live Chapter Quizzes for Your Class'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Select a chapter below, launch a live room with a 6-character code, and guide participants through synchronized rounds with instant response charts and live standings.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3 shrink-0">
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-slate-400 font-semibold">Timer Override</span>
              <select
                value={timerOverrideSec}
                onChange={(e) => setTimerOverrideSec(Number(e.target.value))}
                className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
              >
                <option value={0}>Quiz Default Timer</option>
                <option value={15}>15s per Question</option>
                <option value={20}>20s per Question</option>
                <option value={30}>30s per Question</option>
                <option value={45}>45s per Question</option>
              </select>
            </label>

            {activeCourse && (
              <button
                type="button"
                onClick={() => {
                  setEditingQuiz(null);
                  setBuilderOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs sm:text-sm font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                <span>{isAdmin ? 'Create / Upload Quiz' : 'Upload Manual Questions'}</span>
              </button>
            )}
          </div>
        </div>

        {courses.length > 0 && (
          <div className="mt-5 pt-4 border-t border-slate-800 flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-400">Chapter:</span>
            <select
              aria-label="Select chapter to host"
              value={activeCourse?.id || ''}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500 max-w-sm"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.subject})
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
          {errorMsg}
        </div>
      )}

      {/* Active Open Sessions Resume Strip */}
      {activeOpenSessions.length > 0 && (
        <section className="rounded-2xl bg-white border border-sky-200 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Radio className="w-4 h-4 text-sky-600" />
              <span>Your Active Hosted Rooms</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeOpenSessions.map((sess) => (
              <div
                key={sess.id}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold text-sky-700">
                    CODE: {sess.joinCode} · {sess.status.toUpperCase()}
                  </p>
                  <p className="text-sm font-bold text-slate-900 truncate">{sess.quizTitle}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveSessionId(sess.id)}
                    className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    Open Room
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCloseRoom(sess.id)}
                    title="Close room"
                    className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Hostable Quizzes Grid */}
      {courses.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
          <Award className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-slate-900">No chapters available yet</h2>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
            Chapter quizzes will appear here ready for live hosting as soon as chapters are added to the library.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {hostableDecks.map((deck) => (
            <article
              key={deck.id}
              className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-sm hover:border-sky-300 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-mono">
                  <span className="font-bold text-sky-700">{deck.sourceLabel}</span>
                  <span className="text-slate-500 tabular-nums">{deck.questions.length} Qs</span>
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900 leading-snug">
                  {deck.title}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">{deck.description}</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={creatingId === deck.id}
                  onClick={() => void handleLaunchRoom(deck)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {creatingId === deck.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                  ) : (
                    <Presentation className="w-3.5 h-3.5 text-sky-400" />
                  )}
                  <span>Host Live Quiz</span>
                </button>
                {deck.teacherQuizRef && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuiz(deck.teacherQuizRef!);
                        setBuilderOpen(true);
                      }}
                      title="Edit manual quiz"
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingQuizId === deck.teacherQuizRef.id}
                      onClick={() => void handleDeleteTeacherQuiz(deck.teacherQuizRef!.id)}
                      title="Delete manual quiz"
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-200 text-slate-600 hover:text-rose-600 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}

          {activeCourse && (
            <article className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 flex flex-col items-center justify-center text-center gap-3">
              <Plus className="w-7 h-7 text-emerald-600" />
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Add Your Own Questions
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                  Write manual questions or upload a CSV, TXT, or JSON question file for this chapter to host live.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingQuiz(null);
                  setBuilderOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Create Manual Quiz</span>
              </button>
            </article>
          )}
        </div>
      )}

      {activeCourse && (
        <QuizBuilderModal
          isOpen={builderOpen}
          initialTab={isAdmin ? 'ai' : 'manual'}
          uid={hostUid}
          authUser={authUser}
          isAdmin={isAdmin}
          isTeacher={!isAdmin}
          course={activeCourse}
          editingQuiz={editingQuiz}
          onClose={() => {
            setBuilderOpen(false);
            setEditingQuiz(null);
          }}
          onSaved={() => {
            setBuilderOpen(false);
            setEditingQuiz(null);
          }}
        />
      )}
    </div>
  );
};
