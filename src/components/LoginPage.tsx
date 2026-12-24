import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Cloud,
  Copy,
  Flame,
  KeyRound,
  Link2,
  Loader2,
  Presentation,
  QrCode,
  RefreshCw,
  CheckCircle2,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { StreakFlameIcon } from './StreakFlameIcon';
import { getPublicWebOrigin, isAndroidWebView as detectAndroidWebView, isNativeCapacitor, resolveApiUrl } from '../lib/apiBase';
import { formatUserError } from '../lib/errorMessages';
import { signInWithGoogle, signInWithGoogleCredential } from '../lib/firebase';
import { useUiTheme } from '../lib/uiTheme';
import { AccountRole } from '../types/study';
import { APP_VERSION_LABEL } from '../lib/version';
import { AppLogo } from './AppLogo';

export type DeviceLoginMode = 'none' | 'qr' | 'code';

interface LoginPageProps {
  onBack: () => void;
  hasSharedSummitLink?: boolean;
  hasSharedLibraryLink?: boolean;
  externalError?: string | null;
  onClearExternalError?: () => void;
  onSelectLoginRole: (role: AccountRole) => void;
  initialDeviceLoginMode?: DeviceLoginMode;
}

interface ActivePairingSession {
  sessionId: string;
  pollSecret: string;
  code: string;
  qrPath: string;
  expiresAt: number;
}

const SANCTUARY_IMG = '/src/assets/images/login_library_sanctuary_1795509105717.jpg';
const PAIRING_STORAGE_KEY = 'alpinova_active_device_pairing_v1';

interface StoredPairingState {
  mode: DeviceLoginMode;
  role: AccountRole;
  session: ActivePairingSession;
}

function loadStoredPairingState(): StoredPairingState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(PAIRING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPairingState>;
    const sess = parsed?.session;
    if (
      !sess ||
      typeof sess.sessionId !== 'string' ||
      typeof sess.pollSecret !== 'string' ||
      typeof sess.code !== 'string' ||
      typeof sess.expiresAt !== 'number' ||
      Date.now() >= sess.expiresAt - 5000
    ) {
      window.localStorage.removeItem(PAIRING_STORAGE_KEY);
      return null;
    }
    return {
      mode: parsed.mode === 'qr' ? 'qr' : 'code',
      role: parsed.role === 'teacher' ? 'teacher' : 'student',
      session: sess,
    };
  } catch {
    return null;
  }
}

function saveStoredPairingState(state: StoredPairingState | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (!state || state.mode === 'none') {
      window.localStorage.removeItem(PAIRING_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PAIRING_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onBack,
  hasSharedSummitLink = false,
  hasSharedLibraryLink = false,
  externalError = null,
  onClearExternalError,
  onSelectLoginRole,
  initialDeviceLoginMode = 'none',
}) => {
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const [restoredPairing] = useState<StoredPairingState | null>(() =>
    initialDeviceLoginMode === 'none' ? loadStoredPairingState() : null
  );
  const [selectedRole, setSelectedRole] = useState<AccountRole>(
    restoredPairing?.role || 'student'
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  const [deviceLoginMode, setDeviceLoginMode] = useState<DeviceLoginMode>(
    initialDeviceLoginMode !== 'none'
      ? initialDeviceLoginMode
      : restoredPairing?.mode || 'none'
  );
  const [pairingSession, setPairingSession] = useState<ActivePairingSession | null>(
    initialDeviceLoginMode === 'none' ? restoredPairing?.session || null : null
  );
  const [pairingLoading, setPairingLoading] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [pairingRemainingSecs, setPairingRemainingSecs] = useState<number>(0);
  const [copiedTarget, setCopiedTarget] = useState<'code' | 'link' | null>(null);
  const pairingRef = useRef<ActivePairingSession | null>(pairingSession);
  const loadingRef = useRef(false);
  const selectedRoleRef = useRef<AccountRole>(selectedRole);
  const onClearExternalErrorRef = useRef(onClearExternalError);
  const onSelectLoginRoleRef = useRef(onSelectLoginRole);

  useEffect(() => {
    pairingRef.current = pairingSession;
    if (pairingSession && deviceLoginMode !== 'none') {
      saveStoredPairingState({
        mode: deviceLoginMode,
        role: selectedRole,
        session: pairingSession,
      });
    } else if (deviceLoginMode === 'none' || !pairingSession) {
      saveStoredPairingState(null);
    }
  }, [pairingSession, deviceLoginMode, selectedRole]);

  useEffect(() => {
    if (!pairingSession || deviceLoginMode !== 'qr' || qrDataUrl) return;
    const origin = getPublicWebOrigin();
    const qrFullUrl = `${origin}${pairingSession.qrPath}`;
    void QRCode.toDataURL(qrFullUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((dataUrl) => setQrDataUrl(dataUrl))
      .catch(() => {});
  }, [pairingSession, deviceLoginMode, qrDataUrl]);

  useEffect(() => {
    loadingRef.current = loading;
  }, [loading]);

  useEffect(() => {
    selectedRoleRef.current = selectedRole;
  }, [selectedRole]);

  useEffect(() => {
    onClearExternalErrorRef.current = onClearExternalError;
  }, [onClearExternalError]);

  useEffect(() => {
    onSelectLoginRoleRef.current = onSelectLoginRole;
  }, [onSelectLoginRole]);

  useEffect(() => {
    if (initialDeviceLoginMode !== 'none') {
      setDeviceLoginMode(initialDeviceLoginMode);
    }
  }, [initialDeviceLoginMode]);

  useEffect(() => {
    if (externalError) {
      setError(formatUserError(externalError, 'Some error occurred. Please try again.'));
      setLoading(false);
    }
  }, [externalError]);

  const cancelPairingSession = useCallback((sess: ActivePairingSession | null) => {
    if (!sess) return;
    void fetch(resolveApiUrl('/api/device-login/cancel'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: sess.sessionId,
        pollSecret: sess.pollSecret,
      }),
    }).catch(() => {});
  }, []);

  const ackPairingSession = useCallback((sess: ActivePairingSession) => {
    saveStoredPairingState(null);
    void fetch(resolveApiUrl('/api/device-login/ack'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: sess.sessionId,
        pollSecret: sess.pollSecret,
      }),
    }).catch(() => {});
  }, []);

  const createPairingSession = useCallback(async () => {
    setPairingLoading(true);
    setError(null);
    onClearExternalErrorRef.current?.();
    try {
      cancelPairingSession(pairingRef.current);
      const res = await fetch(resolveApiUrl('/api/device-login/create'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestedRole: selectedRoleRef.current }),
      });
      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
      if (!res.ok || !data?.sessionId || !data?.code) {
        if (isNativeCapacitor() && (res.status === 404 || !contentType.includes('application/json'))) {
          throw new Error(
            'Could not reach your live Alpinova server to generate a login code. Make sure your app is published and configured with its live backend URL.'
          );
        }
        throw new Error(data?.error || 'Could not start device pairing session.');
      }
      const nextSession: ActivePairingSession = {
        sessionId: data.sessionId,
        pollSecret: data.pollSecret,
        code: data.code,
        qrPath: data.qrPath,
        expiresAt: Number(data.expiresAt) || Date.now() + 300_000,
      };
      setPairingSession(nextSession);

      const origin = getPublicWebOrigin();
      const qrFullUrl = `${origin}${nextSession.qrPath}`;
      const dataUrl = await QRCode.toDataURL(qrFullUrl, {
        width: 220,
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      });
      setQrDataUrl(dataUrl);
    } catch (err: any) {
      setError(
        isNativeCapacitor() && !err?.message
          ? 'Could not reach your live Alpinova server to generate a login code. Check your connection and try again.'
          : formatUserError(err, 'Unable to generate device login code right now.')
      );
    } finally {
      setPairingLoading(false);
    }
  }, [cancelPairingSession]);

  useEffect(() => {
    if (deviceLoginMode === 'none') {
      if (pairingRef.current) {
        cancelPairingSession(pairingRef.current);
        saveStoredPairingState(null);
        setPairingSession(null);
        setQrDataUrl(null);
      }
      return;
    }
    if (!pairingRef.current || Date.now() >= pairingRef.current.expiresAt) {
      void createPairingSession();
    }
  }, [deviceLoginMode, createPairingSession, cancelPairingSession]);

  useEffect(() => {
    if (!pairingSession || deviceLoginMode === 'none') return;

    const updateCountdown = () => {
      const secs = Math.max(0, Math.ceil((pairingSession.expiresAt - Date.now()) / 1000));
      setPairingRemainingSecs(secs);
    };
    updateCountdown();
    const countdownTimer = window.setInterval(updateCountdown, 1000);

    let cancelled = false;
    let pollTimeout: number | null = null;
    let inFlight = false;
    let consecutiveMisses = 0;

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      if (pollTimeout !== null) window.clearTimeout(pollTimeout);
      pollTimeout = window.setTimeout(() => {
        void runPoll();
      }, delayMs);
    };

    const runPoll = async () => {
      if (cancelled || inFlight || loadingRef.current) return;
      inFlight = true;
      try {
        const res = await fetch(resolveApiUrl('/api/device-login/poll'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: pairingSession.sessionId,
            pollSecret: pairingSession.pollSecret,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (data?.status === 'approved' && data?.googleIdToken) {
          consecutiveMisses = 0;
          setLoading(true);
          loadingRef.current = true;
          onSelectLoginRoleRef.current(selectedRoleRef.current);
          try {
            await signInWithGoogleCredential(data.googleIdToken, data.googleAccessToken);
            ackPairingSession(pairingSession);
            setPairingSession(null);
            setQrDataUrl(null);
            return;
          } catch (err: any) {
            setError(
              formatUserError(err, 'Could not complete sign-in from the other device. Please try again.')
            );
            setLoading(false);
            loadingRef.current = false;
            return;
          }
        }

        if (data?.status === 'expired' || res.status === 404) {
          consecutiveMisses += 1;
          if (consecutiveMisses >= 2 || data?.reason === 'expired') {
            setPairingSession(null);
            setQrDataUrl(null);
            setError(
              data?.reason === 'not_found'
                ? 'Your login session reset on the server before this device finished signing in. Tap Generate Fresh Code and try again.'
                : 'This login code expired. Tap Generate Fresh Code and try again.'
            );
            return;
          }
          scheduleNext(1000);
          return;
        }

        consecutiveMisses = 0;
        scheduleNext(2000);
      } catch {
        // Ignore transient network poll hiccups and retry smoothly
        scheduleNext(2500);
      } finally {
        inFlight = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !cancelled && !inFlight && !loadingRef.current) {
        void runPoll();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    scheduleNext(1500);

    return () => {
      cancelled = true;
      window.clearInterval(countdownTimer);
      if (pollTimeout !== null) window.clearTimeout(pollTimeout);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [pairingSession, deviceLoginMode, ackPairingSession]);

  const isAndroidWebView = detectAndroidWebView();

  async function handleGoogleLogin() {
    setLoading(true);
    setError(null);
    onClearExternalError?.();
    onSelectLoginRole(selectedRole);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      const code = String(err?.code || '').toLowerCase();
      const msg = String(err?.message || '').toLowerCase();
      if (
        isAndroidWebView ||
        code.includes('popup-blocked') ||
        code.includes('operation-not-supported') ||
        msg.includes('disallowed_useragent')
      ) {
        setError(
          'Google blocked direct sign-in inside the app browser. Tap "Code at /device-login-alt" or "Scan QR Code" below, open the link in Chrome, and approve to sign in right away.'
        );
      } else {
        setError(formatUserError(err, 'Sign-in was cancelled or blocked. Please try again.'));
      }
      setLoading(false);
    }
  }

  function handleCopyText(text: string, target: 'code' | 'link') {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 2000);
    });
  }

  const isTeacher = selectedRole === 'teacher';
  const appOrigin = getPublicWebOrigin();
  const altLoginUrl = `${appOrigin}/device-login-alt`;
  const mm = Math.floor(pairingRemainingSecs / 60);
  const ss = String(pairingRemainingSecs % 60).padStart(2, '0');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Column: Auth Card */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-white border-b lg:border-b-0 lg:border-r border-slate-200">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>
          <AppLogo size="sm" showWordmark={true} />
        </div>

        <div className="max-w-md w-full mx-auto my-10">
          {hasSharedSummitLink && (
            <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2.5 text-xs text-amber-950 font-medium">
              <Trophy className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Sign in with Google to view the shared Summit Achievement!</span>
            </div>
          )}

          {hasSharedLibraryLink && !hasSharedSummitLink && (
            <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs text-emerald-950 font-medium">
              <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Sign in with Google to open the shared study library folder!</span>
            </div>
          )}

          {/* Account Role Selector */}
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Choose Account Type
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setSelectedRole('student');
                  setError(null);
                  onClearExternalError?.();
                }}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                  selectedRole === 'student'
                    ? 'border-emerald-600 bg-emerald-50/70 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <BookOpen
                    className={`w-4 h-4 shrink-0 ${
                      selectedRole === 'student' ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  />
                  <span>Student</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Study notes, Mountain Climb, solo &amp; live quizzes.
                </p>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setSelectedRole('teacher');
                  setError(null);
                  onClearExternalError?.();
                }}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                  selectedRole === 'teacher'
                    ? 'border-sky-600 bg-sky-50/70 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <Presentation
                    className={`w-4 h-4 shrink-0 ${
                      selectedRole === 'teacher' ? 'text-sky-700' : 'text-slate-400'
                    }`}
                  />
                  <span>Teacher</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Host live chapter quiz sessions for your class.
                </p>
              </button>
            </div>
          </div>

          <p className={`text-sm font-semibold mb-2 ${isTeacher ? 'text-sky-700' : 'text-emerald-700'}`}>
            {isTeacher ? 'Teacher Host Sign In' : 'Student Workspace Sign In'}
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 mb-3 text-balance">
            {isTeacher
              ? 'Launch live chapter quizzes with real-time standings.'
              : 'Save every note, streak, and ascent to your account.'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            {isTeacher
              ? 'Sign in with your Google account to host live Beacon Relay rooms for any chapter quiz with join codes and live class leaderboards.'
              : 'Sign in with Google to access subject folders and study chapters, generate AI practice quizzes, join live teacher rooms, and track your Mountain Climb milestones.'}
          </p>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 px-5 py-3.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 hover:border-slate-400 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>
              {loading
                ? 'Connecting to Google...'
                : isTeacher
                ? 'Continue as Teacher with Google'
                : 'Continue as Student with Google'}
            </span>
          </button>

          <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
            Each Google email is permanently linked to either a Student or Teacher account and cannot switch roles later.
          </p>

          {isAndroidWebView && (
            <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
              <strong className="font-semibold">Using the Android app?</strong> If Google blocks the pop-up above, tap <strong className="font-semibold">Code at /device-login-alt</strong> or <strong className="font-semibold">Scan QR Code</strong> below and approve sign-in in Chrome.
            </div>
          )}

          {/* 2 Alternate Cross-Device Sign-In Options */}
          <div className="mt-5 pt-5 border-t border-slate-200 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Or LogIn with Another Device
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  setDeviceLoginMode((prev) => (prev === 'qr' ? 'none' : 'qr'))
                }
                className={`flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                  deviceLoginMode === 'qr'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <QrCode className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Scan QR Code</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  setDeviceLoginMode((prev) => (prev === 'code' ? 'none' : 'code'))
                }
                className={`flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                  deviceLoginMode === 'code'
                    ? 'border-sky-600 bg-sky-50 text-sky-900'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <KeyRound className="w-4 h-4 text-sky-600 shrink-0" />
                <span>Code at /device-login-alt</span>
              </button>
            </div>

            {deviceLoginMode !== 'none' && (
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-3.5">
                {pairingLoading ? (
                  <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                    <span>Preparing secure device login...</span>
                  </div>
                ) : !pairingSession ? (
                  <div className="py-4 text-center space-y-2.5">
                    <p className="text-xs text-slate-600">
                      This login code expired or has not started yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => void createPairingSession()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Generate Fresh Code</span>
                    </button>
                  </div>
                ) : deviceLoginMode === 'qr' ? (
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="p-2.5 bg-white border border-slate-200 rounded-xl shadow-2xs shrink-0">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt="QR code for logging in with another device"
                          className="w-36 h-36 block"
                        />
                      ) : (
                        <div className="w-36 h-36 flex items-center justify-center text-xs text-slate-400">
                          Generating QR...
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                      <p className="text-xs font-semibold text-slate-900">
                        Scan with Camera or Google Lens
                      </p>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Open the scanned link on your phone or tablet to sign in—or approve right away if you are already signed in there.
                      </p>
                      <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          {pairingRemainingSecs > 0 ? `Valid ${mm}:${ss}` : 'Expired'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void createPairingSession()}
                          className="inline-flex items-center gap-1 text-sky-700 hover:text-sky-800 font-medium cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Refresh</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeviceLoginMode('code')}
                        className="text-[11px] font-medium text-sky-700 hover:text-sky-800 underline cursor-pointer"
                      >
                        Trouble scanning? Go to /device-login-alt &amp; enter code
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-900">
                        1. Open this link on your other device
                      </p>
                      <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-slate-200">
                        <Link2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <a
                          href={altLoginUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-mono text-sky-700 hover:underline truncate flex-1"
                        >
                          {altLoginUrl}
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyText(altLoginUrl, 'link')}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-md cursor-pointer shrink-0"
                        >
                          {copiedTarget === 'link' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-900">
                        2. Enter this code on that device
                      </p>
                      <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-slate-200">
                        <span className="font-mono text-xl font-bold tracking-[0.2em] text-slate-900">
                          {pairingSession.code}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyText(pairingSession.code, 'code')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                          >
                            {copiedTarget === 'code' ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void createPairingSession()}
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg cursor-pointer"
                            title="Generate new code"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />
                        <span>Waiting for approval on /device-login-alt...</span>
                      </span>
                      <span className="font-mono font-semibold text-slate-700">
                        {pairingRemainingSecs > 0 ? `${mm}:${ss}` : 'Expired'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <div className="mt-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
              {error}
            </div>
          )}

          <div className="mt-8 pt-6 border-t border-slate-100 space-y-3 text-xs text-slate-600">
            <div className="flex items-center gap-2.5">
              <Cloud className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Real-time cloud synchronization across laptop, tablet, and phone</span>
            </div>
            <div className="flex items-center gap-2.5">
              <WifiOff className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Offline-capable study notes &amp; flashcard reviews via local cache</span>
            </div>
            <div className="flex items-center gap-2.5">
              {isNewUi ? (
                <StreakFlameIcon size={18} animated className="w-4.5 h-4.5 shrink-0" />
              ) : (
                <Flame className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span>Daily study streak tracking and live classroom quiz hosting</span>
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-4 border-t border-slate-100 text-xs text-slate-400">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600">Alpinova™</span>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {APP_VERSION_LABEL}
              </span>
            </div>
            <span className="font-mono text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
              Powered by Qustrium™
            </span>
          </div>
          <p className="text-[11px] leading-relaxed">
            NCERT and textbook trademarks belong to their respective copyright holders. Alpinova™ is an independent study and revision companion not affiliated with or endorsed by NCERT or CBSE.
          </p>
        </div>
      </div>

      {/* Right Column: Editorial Library Sanctuary */}
      <div className="lg:w-[52%] relative min-h-[320px] bg-slate-900 overflow-hidden">
        {!imgError ? (
          <img
            src={SANCTUARY_IMG}
            alt="Sunlit university library hall with students studying"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/35 to-transparent flex flex-col justify-end p-8 sm:p-12">
          <p className="text-xs font-mono text-emerald-300 mb-2">
            BASE CAMP TO CHAPTER SUMMIT
          </p>
          <p className="font-display text-2xl sm:text-3xl font-semibold text-white leading-snug max-w-lg">
            &ldquo;Active recall and spaced repetition cut revision time in half while doubling retention.&rdquo;
          </p>
        </div>
      </div>
    </div>
  );
};
