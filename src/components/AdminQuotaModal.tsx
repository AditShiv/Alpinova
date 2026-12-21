import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  Loader2,
  RefreshCw,
  X,
  Zap,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { isAdminUser } from '../lib/admin';
import { resolveApiUrl } from '../lib/apiBase';
import { formatUserError } from '../lib/errorMessages';
import {
  FIRESTORE_FREE_TIER_CAPS,
  FirebaseQuotaSnapshot,
  getFirebaseQuotaSnapshot,
  subscribeFirebaseQuota,
} from '../lib/quotaTracker';
import {
  FirestoreProbeResult,
  probeFirestoreQuotaHealth,
} from '../services/firestoreService';

interface AdminQuotaModalProps {
  isOpen: boolean;
  user: User;
  onClose: () => void;
}

interface GeminiFeatureStat {
  key: string;
  label: string;
  requestsToday: number;
  successToday: number;
  quotaHitsToday: number;
  errorToday: number;
  lastStatus: 'ok' | 'quota' | 'error' | 'idle';
  lastModel: string | null;
  lastAt: number | null;
}

interface GeminiModelStat {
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

interface GeminiQuotaStatusResponse {
  pacificDate: string;
  serverStartedAt: number;
  uptimeSec: number;
  keyConfigured: boolean;
  ttsCooldownUntil: number;
  features: GeminiFeatureStat[];
  models: GeminiModelStat[];
}

interface GeminiProbeResultItem {
  model: string;
  ok: boolean;
  statusCode: number;
  latencyMs: number;
  quotaExceeded: boolean;
  unavailable: boolean;
  message: string;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

function formatCooldownRemaining(untilMs: number): string {
  const diff = Math.max(0, Math.ceil((untilMs - Date.now()) / 1000));
  if (diff <= 0) return 'Ready';
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  return m > 0 ? `${m}m ${s}s cooldown` : `${s}s cooldown`;
}

export const AdminQuotaModal: React.FC<AdminQuotaModalProps> = ({
  isOpen,
  user,
  onClose,
}) => {
  const isAdmin = isAdminUser(user);

  const [fbQuota, setFbQuota] = useState<FirebaseQuotaSnapshot>(() =>
    getFirebaseQuotaSnapshot()
  );
  const [fbProbe, setFbProbe] = useState<FirestoreProbeResult | null>(null);
  const [fbProbing, setFbProbing] = useState(false);

  const [geminiStatus, setGeminiStatus] = useState<GeminiQuotaStatusResponse | null>(
    null
  );
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [geminiError, setGeminiError] = useState<string | null>(null);

  const [geminiProbeResults, setGeminiProbeResults] = useState<
    GeminiProbeResultItem[] | null
  >(null);
  const [geminiProbing, setGeminiProbing] = useState(false);
  const [geminiProbedAt, setGeminiProbedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen || !isAdmin) return;
    return subscribeFirebaseQuota(setFbQuota);
  }, [isOpen, isAdmin]);

  const fetchGeminiStatus = useCallback(async () => {
    if (!isAdmin) return;
    setGeminiLoading(true);
    setGeminiError(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(resolveApiUrl('/api/admin/quota-status'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(json?.error || 'Could not load Gemini quota telemetry.');
      }
      setGeminiStatus(json as GeminiQuotaStatusResponse);
    } catch (err: any) {
      setGeminiError(formatUserError(err, 'Unable to load Gemini quota status.'));
    } finally {
      setGeminiLoading(false);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    if (isOpen && isAdmin) {
      void fetchGeminiStatus();
    }
  }, [isOpen, isAdmin, fetchGeminiStatus]);

  async function handleRunGeminiProbe() {
    if (!isAdmin || geminiProbing) return;
    setGeminiProbing(true);
    setGeminiError(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(resolveApiUrl('/api/admin/quota-probe'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(json?.error || 'Could not run Gemini quota probe.');
      }
      setGeminiProbeResults(Array.isArray(json?.results) ? json.results : []);
      setGeminiProbedAt(typeof json?.probedAt === 'number' ? json.probedAt : Date.now());
      await fetchGeminiStatus();
    } catch (err: any) {
      setGeminiError(formatUserError(err, 'Failed to probe Gemini quota.'));
    } finally {
      setGeminiProbing(false);
    }
  }

  async function handleRunFirestoreProbe() {
    if (!isAdmin || fbProbing) return;
    setFbProbing(true);
    try {
      const res = await probeFirestoreQuotaHealth();
      setFbProbe(res);
    } finally {
      setFbProbing(false);
    }
  }

  if (!isOpen || !isAdmin) return null;

  const firestoreConsoleUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;
  const readPct = Math.min(
    100,
    Math.round((fbQuota.reads / FIRESTORE_FREE_TIER_CAPS.readUnitsPerDay) * 100)
  );
  const writeUnits = fbQuota.writes + fbQuota.deletes;
  const writePct = Math.min(
    100,
    Math.round((writeUnits / FIRESTORE_FREE_TIER_CAPS.writeUnitsPerDay) * 100)
  );
  const listenerPct = Math.min(
    100,
    Math.round(
      (fbQuota.listenerEvents / FIRESTORE_FREE_TIER_CAPS.realtimeUpdatesPerDay) * 100
    )
  );

  const now = Date.now();
  const ttsCooldownActive = Boolean(
    geminiStatus && geminiStatus.ttsCooldownUntil > now
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Firebase and Gemini Quota Checker"
    >
      <div className="w-full max-w-5xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 truncate">
                  Firebase &amp; Gemini Quota Checker
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-100 text-emerald-800 rounded-md whitespace-nowrap">
                  <CheckCircle2 className="w-3 h-3" />
                  Curator Only
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Daily reset date (Pacific):{' '}
                <span className="font-mono font-medium text-slate-700">
                  {geminiStatus?.pacificDate || fbQuota.pacificDate}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchGeminiStatus()}
              disabled={geminiLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${geminiLoading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quota checker"
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Firebase Firestore Card */}
            <section className="border border-slate-200 rounded-2xl p-5 bg-white space-y-4 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Firebase Cloud Firestore
                    </h3>
                    <p className="text-xs text-slate-500">
                      Free Tier · Project{' '}
                      <span className="font-mono">{firebaseConfig.projectId}</span>
                    </p>
                  </div>
                </div>
                <a
                  href={firestoreConsoleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Console</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {fbQuota.quotaErrorsToday > 0 && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      {fbQuota.quotaErrorsToday} Firestore quota error
                      {fbQuota.quotaErrorsToday === 1 ? '' : 's'} detected today
                    </p>
                    {fbQuota.lastQuotaError && (
                      <p className="mt-0.5 text-rose-700 break-words">
                        {fbQuota.lastQuotaError}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Daily Caps vs Tracked Browser Ops */}
              <div className="space-y-3 bg-slate-50 border border-slate-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    This Browser Session Today
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Official daily project caps
                  </span>
                </div>

                {/* Reads */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Document Reads</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {fbQuota.reads.toLocaleString()} /{' '}
                      {FIRESTORE_FREE_TIER_CAPS.readUnitsPerDay.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{ width: `${Math.max(readPct, fbQuota.reads > 0 ? 2 : 0)}%` }}
                    />
                  </div>
                </div>

                {/* Writes + Deletes */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">
                      Writes &amp; Deletes ({fbQuota.writes}w / {fbQuota.deletes}d)
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {writeUnits.toLocaleString()} /{' '}
                      {FIRESTORE_FREE_TIER_CAPS.writeUnitsPerDay.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-sky-600 transition-all"
                      style={{ width: `${Math.max(writePct, writeUnits > 0 ? 2 : 0)}%` }}
                    />
                  </div>
                </div>

                {/* Realtime Updates */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Realtime Listener Updates</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {fbQuota.listenerEvents.toLocaleString()} /{' '}
                      {FIRESTORE_FREE_TIER_CAPS.realtimeUpdatesPerDay.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all"
                      style={{
                        width: `${Math.max(
                          listenerPct,
                          fbQuota.listenerEvents > 0 ? 2 : 0
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Live Firestore Probe */}
              <div className="space-y-3 mt-auto">
                <button
                  type="button"
                  onClick={handleRunFirestoreProbe}
                  disabled={fbProbing}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  {fbProbing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Testing Firestore &amp; Counting Collections...</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-3.5 h-3.5" />
                      <span>Test Live Firestore Quota &amp; Counts</span>
                    </>
                  )}
                </button>

                {fbProbe && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                      fbProbe.ok
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        {fbProbe.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-rose-600" />
                        )}
                        {fbProbe.ok
                          ? 'Firestore Backend Healthy'
                          : fbProbe.quotaExceeded
                          ? 'Firestore Quota Exceeded'
                          : 'Firestore Probe Failed'}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums">
                        {fbProbe.latencyMs} ms
                      </span>
                    </div>

                    {fbProbe.counts && (
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="bg-white/80 border border-emerald-200/70 rounded-lg px-2.5 py-1.5">
                          <p className="text-[10px] text-slate-500">Chapters</p>
                          <p className="font-mono font-bold text-slate-900 tabular-nums">
                            {fbProbe.counts.courses}
                          </p>
                        </div>
                        <div className="bg-white/80 border border-emerald-200/70 rounded-lg px-2.5 py-1.5">
                          <p className="text-[10px] text-slate-500">Folders</p>
                          <p className="font-mono font-bold text-slate-900 tabular-nums">
                            {fbProbe.counts.folders}
                          </p>
                        </div>
                        <div className="bg-white/80 border border-emerald-200/70 rounded-lg px-2.5 py-1.5">
                          <p className="text-[10px] text-slate-500">Quizzes</p>
                          <p className="font-mono font-bold text-slate-900 tabular-nums">
                            {fbProbe.counts.sharedQuizzes}
                          </p>
                        </div>
                        <div className="bg-white/80 border border-emerald-200/70 rounded-lg px-2.5 py-1.5">
                          <p className="text-[10px] text-slate-500">Requests</p>
                          <p className="font-mono font-bold text-slate-900 tabular-nums">
                            {fbProbe.counts.chapterRequests}
                          </p>
                        </div>
                        <div className="bg-white/80 border border-emerald-200/70 rounded-lg px-2.5 py-1.5">
                          <p className="text-[10px] text-slate-500">Summits</p>
                          <p className="font-mono font-bold text-slate-900 tabular-nums">
                            {fbProbe.counts.summitAchievements}
                          </p>
                        </div>
                        <div className="bg-white/80 border border-emerald-200/70 rounded-lg px-2.5 py-1.5">
                          <p className="text-[10px] text-slate-500">Leaderboard</p>
                          <p className="font-mono font-bold text-slate-900 tabular-nums">
                            {fbProbe.counts.leaderboard}
                          </p>
                        </div>
                      </div>
                    )}

                    {fbProbe.errorMessage && (
                      <p className="text-xs text-rose-800 break-words">
                        {fbProbe.errorMessage}
                      </p>
                    )}
                  </div>
                )}

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Client telemetry tracks real network reads/writes from this browser today. Open Firebase Console above for aggregate multi-user project billing totals.
                </p>
              </div>
            </section>

            {/* Gemini Cloud AI Card */}
            <section className="border border-slate-200 rounded-2xl p-5 bg-white space-y-4 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <Cpu className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Gemini Cloud AI &amp; Fallback Status
                    </h3>
                    <p className="text-xs text-slate-500">
                      {geminiStatus
                        ? `Server uptime ${formatDuration(geminiStatus.uptimeSec)} · Key ${
                            geminiStatus.keyConfigured ? 'Configured' : 'Missing'
                          }`
                        : 'Loading server telemetry...'}
                    </p>
                  </div>
                </div>
                <a
                  href="https://aistudio.google.com/usage"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <span>AI Studio</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {geminiError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{geminiError}</span>
                </div>
              )}

              {/* Quick Status Pills */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <p className="text-[11px] text-slate-500">API Key</p>
                  <p className="text-xs font-bold text-slate-900 mt-0.5">
                    {geminiStatus?.keyConfigured ? 'Active' : 'Missing'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <p className="text-[11px] text-slate-500">Cloud TTS</p>
                  <p
                    className={`text-xs font-bold mt-0.5 ${
                      ttsCooldownActive ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {ttsCooldownActive && geminiStatus
                      ? formatCooldownRemaining(geminiStatus.ttsCooldownUntil)
                      : 'Ready'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <p className="text-[11px] text-slate-500">Local Fallbacks</p>
                  <p className="text-xs font-bold text-emerald-700 mt-0.5">
                    Quiz + Ollie Armed
                  </p>
                </div>
              </div>

              {/* Feature Request Breakdown */}
              {geminiStatus && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Endpoint Quota Telemetry Today
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Since server boot
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
                    {geminiStatus.features.map((feat) => (
                      <div
                        key={feat.key}
                        className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 truncate">
                            {feat.label}
                          </p>
                          {feat.lastModel && (
                            <p className="text-[11px] text-slate-400 font-mono truncate">
                              {feat.lastModel}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums font-mono text-[11px]">
                          <span className="text-slate-600">
                            {feat.requestsToday} req
                          </span>
                          {feat.quotaHitsToday > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                              {feat.quotaHitsToday} 429
                            </span>
                          )}
                          {feat.errorToday > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">
                              {feat.errorToday} err
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded font-sans font-semibold ${
                              feat.lastStatus === 'ok'
                                ? 'bg-emerald-100 text-emerald-800'
                                : feat.lastStatus === 'quota'
                                ? 'bg-amber-100 text-amber-800'
                                : feat.lastStatus === 'error'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {feat.lastStatus === 'ok'
                              ? 'OK'
                              : feat.lastStatus === 'quota'
                              ? 'Quota'
                              : feat.lastStatus === 'error'
                              ? 'Error'
                              : 'Idle'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Live Gemini Probe Button & Results */}
              <div className="space-y-3 mt-auto">
                <button
                  type="button"
                  onClick={handleRunGeminiProbe}
                  disabled={geminiProbing}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  {geminiProbing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Probing Gemini Models (~2 tokens)...</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-3.5 h-3.5" />
                      <span>Run Live Gemini Quota Probe</span>
                    </>
                  )}
                </button>

                {geminiProbeResults && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-700">
                        Live Probe Results
                      </span>
                      {geminiProbedAt && (
                        <span className="font-mono">
                          {new Date(geminiProbedAt).toLocaleTimeString()}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {geminiProbeResults.map((r) => (
                        <div
                          key={r.model}
                          className="flex items-center justify-between gap-2 text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {r.ok ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <AlertTriangle
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  r.quotaExceeded ? 'text-amber-600' : 'text-rose-600'
                                }`}
                              />
                            )}
                            <span className="font-mono font-medium text-slate-800 truncate">
                              {r.model}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-[11px] font-semibold ${
                                r.ok
                                  ? 'text-emerald-700'
                                  : r.quotaExceeded
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {r.ok
                                ? 'Available'
                                : r.quotaExceeded
                                ? 'Quota 429'
                                : `HTTP ${r.statusCode}`}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {r.latencyMs}ms
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Model Cascade Health Matrix */}
          {geminiStatus && geminiStatus.models.length > 0 && (
            <section className="border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Gemini Model Cascade Health
                </h4>
                <span className="text-[11px] text-slate-500">
                  Note: Gemini API does not return remaining daily RPD counts; cooldowns &amp; 429 hits are tracked live.
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-semibold">Model</th>
                      <th className="px-4 py-2 font-semibold">Status</th>
                      <th className="px-4 py-2 font-semibold text-right">Requests</th>
                      <th className="px-4 py-2 font-semibold text-right">Success</th>
                      <th className="px-4 py-2 font-semibold text-right">429 Quotas</th>
                      <th className="px-4 py-2 font-semibold">Last Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {geminiStatus.models.map((m) => {
                      const inCooldown = m.cooldownUntil > now;
                      return (
                        <tr key={m.model}>
                          <td className="px-4 py-2 font-mono text-slate-800 whitespace-nowrap">
                            {m.model}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                                inCooldown
                                  ? 'bg-amber-100 text-amber-800'
                                  : m.status === 'healthy'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : m.status === 'degraded'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {inCooldown
                                ? formatCooldownRemaining(m.cooldownUntil)
                                : m.status === 'healthy'
                                ? 'Healthy'
                                : m.status === 'degraded'
                                ? 'Degraded'
                                : 'Untested'}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-700">
                            {m.requestsToday}
                          </td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums text-emerald-700">
                            {m.successToday}
                          </td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums text-amber-700">
                            {m.quotaHitsToday}
                          </td>
                          <td className="px-4 py-2 text-slate-500 max-w-xs truncate">
                            {m.lastError || (m.lastStatusCode ? `HTTP ${m.lastStatusCode}` : '—')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
