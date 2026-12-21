import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  MonitorSmartphone,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { resolveApiUrl } from '../lib/apiBase';
import { formatUserError } from '../lib/errorMessages';
import {
  getRecentGoogleCredentialForUser,
  reauthenticateGoogleForDeviceApproval,
  signInWithGoogle,
} from '../lib/firebase';
import { AccountRole } from '../types/study';

interface DeviceLoginAltViewProps {
  authUser: User | null;
  onNavigateHome: () => void;
  onSelectLoginRole: (role: AccountRole) => void;
}

interface LookupSessionInfo {
  code: string;
  expiresAt: number;
  requestedRole: AccountRole;
  qrVerified: boolean;
}

function formatCodeInput(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (cleaned.length <= 4) return cleaned;
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4, 8)}`;
}

export const DeviceLoginAltView: React.FC<DeviceLoginAltViewProps> = ({
  authUser,
  onNavigateHome,
  onSelectLoginRole,
}) => {
  const initialParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const initialCode = formatCodeInput(initialParams?.get('code') || '');
  const initialQrSecret = (initialParams?.get('s') || '').trim();

  const [codeInput, setCodeInput] = useState(initialCode);
  const [qrSecret] = useState(initialQrSecret);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [sessionInfo, setSessionInfo] = useState<LookupSessionInfo | null>(null);
  const [approving, setApproving] = useState(false);
  const [approvedEmail, setApprovedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  const autoLookupDoneRef = useRef(false);
  const autoApproveTriedRef = useRef(false);

  const lookupCode = useCallback(
    async (rawCode: string, secretOverride?: string) => {
      const normalized = formatCodeInput(rawCode);
      if (normalized.replace(/[^A-Z0-9]/g, '').length !== 8) {
        setError('Please enter the full 8-character code shown on your other screen.');
        return;
      }

      setLookupLoading(true);
      setError(null);
      try {
        const res = await fetch(resolveApiUrl('/api/device-login/lookup'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: normalized,
            qrSecret: secretOverride ?? qrSecret,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok) {
          setSessionInfo(null);
          setError(data?.error || 'Could not verify that code. Check the code and try again.');
          return;
        }
        setCodeInput(data.code);
        setSessionInfo({
          code: data.code,
          expiresAt: Number(data.expiresAt) || Date.now() + 300_000,
          requestedRole: data.requestedRole === 'teacher' ? 'teacher' : 'student',
          qrVerified: Boolean(data.qrVerified),
        });
      } catch {
        setError('Network error while checking code. Please try again.');
      } finally {
        setLookupLoading(false);
      }
    },
    [qrSecret]
  );

  useEffect(() => {
    if (autoLookupDoneRef.current) return;
    if (initialCode.replace(/[^A-Z0-9]/g, '').length === 8) {
      autoLookupDoneRef.current = true;
      void lookupCode(initialCode, initialQrSecret);
    }
  }, [initialCode, initialQrSecret, lookupCode]);

  useEffect(() => {
    if (!sessionInfo || approvedEmail) return;
    const updateTimer = () => {
      const secs = Math.max(0, Math.ceil((sessionInfo.expiresAt - Date.now()) / 1000));
      setRemainingSeconds(secs);
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [sessionInfo, approvedEmail]);

  const sendApprovalToServer = useCallback(
    async (targetUser: User, code: string, googleIdToken: string, googleAccessToken?: string) => {
      const firebaseIdToken = await targetUser.getIdToken(true);
      const res = await fetch(resolveApiUrl('/api/device-login/approve'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${firebaseIdToken}`,
        },
        body: JSON.stringify({
          code,
          googleIdToken,
          googleAccessToken,
          qrSecret,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Could not authorize your other device.');
      }
      setApprovedEmail(data.approverEmail || targetUser.email || 'your account');
    },
    [qrSecret]
  );

  // If this device was scanned via QR and ALREADY holds a fresh in-memory Google token, approve immediately
  useEffect(() => {
    if (!authUser || !sessionInfo || approvedEmail || approving) return;
    if (!sessionInfo.qrVerified || autoApproveTriedRef.current) return;
    const cachedCred = getRecentGoogleCredentialForUser(authUser.uid);
    if (!cachedCred?.idToken) return;

    autoApproveTriedRef.current = true;
    setApproving(true);
    setError(null);
    void sendApprovalToServer(authUser, sessionInfo.code, cachedCred.idToken, cachedCred.accessToken)
      .catch((err: any) => {
        setError(formatUserError(err, 'Could not complete automatic device approval. Tap Approve below.'));
      })
      .finally(() => {
        setApproving(false);
      });
  }, [authUser, sessionInfo, approvedEmail, approving, sendApprovalToServer]);

  async function handleSignedInUserApprove() {
    if (!authUser || !sessionInfo || approving) return;
    setApproving(true);
    setError(null);
    try {
      const cred = await reauthenticateGoogleForDeviceApproval(authUser);
      await sendApprovalToServer(authUser, sessionInfo.code, cred.idToken, cred.accessToken);
    } catch (err: any) {
      setError(
        formatUserError(
          err,
          'Could not verify your Google account to approve the other device. Please try again.'
        )
      );
    } finally {
      setApproving(false);
    }
  }

  async function handleSignInAndApprove() {
    if (!sessionInfo || approving) return;
    setApproving(true);
    setError(null);
    onSelectLoginRole(sessionInfo.requestedRole);
    try {
      const result = await signInWithGoogle();
      const cred = getRecentGoogleCredentialForUser(result.user.uid);
      if (!cred?.idToken) {
        const refreshed = await reauthenticateGoogleForDeviceApproval(result.user);
        await sendApprovalToServer(result.user, sessionInfo.code, refreshed.idToken, refreshed.accessToken);
      } else {
        await sendApprovalToServer(result.user, sessionInfo.code, cred.idToken, cred.accessToken);
      }
    } catch (err: any) {
      setError(formatUserError(err, 'Sign-in was cancelled or blocked. Please try again.'));
    } finally {
      setApproving(false);
    }
  }

  function handleCodeFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void lookupCode(codeInput);
  }

  const mm = Math.floor(remainingSeconds / 60);
  const ss = String(remainingSeconds % 60).padStart(2, '0');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-5 sm:p-8">
      <header className="max-w-lg w-full mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{authUser ? 'Back to Workspace' : 'Back to Alpinova™'}</span>
        </button>
        <span className="font-display text-lg font-bold tracking-tight text-slate-900">
          Alpinova™
        </span>
      </header>

      <main className="max-w-lg w-full mx-auto my-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <MonitorSmartphone className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-mono font-semibold uppercase tracking-wider text-emerald-700">
                /device-login-alt
              </p>
              <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
                Log In Another Device
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                Approve sign-in for your laptop, tablet, or TV screen using the 8-character code displayed on it.
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 font-medium">
              {error}
            </div>
          )}

          {approvedEmail ? (
            <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-base font-bold text-emerald-950">
                    Other Device Signed In!
                  </p>
                  <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed">
                    Your other screen is now logged in as <strong className="font-semibold">{approvedEmail}</strong>. You can keep studying here or return to that device.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Open Workspace Here</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setApprovedEmail(null);
                    setSessionInfo(null);
                    setCodeInput('');
                    setError(null);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                >
                  <span>Connect Another Code</span>
                </button>
              </div>
            </div>
          ) : !sessionInfo ? (
            <form onSubmit={handleCodeFormSubmit} className="space-y-4">
              {authUser && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Already signed in here as <strong className="text-slate-900">{authUser.email}</strong>
                  </span>
                </div>
              )}

              <div>
                <label
                  htmlFor="device-code-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2"
                >
                  Enter Code Visible on Screen
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="device-code-input"
                    type="text"
                    inputMode="text"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(formatCodeInput(e.target.value));
                      setError(null);
                    }}
                    placeholder="ABCD-EFGH"
                    className="w-full pl-10 pr-4 py-3 text-lg font-mono font-bold tracking-[0.18em] uppercase text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                  />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Type the 8-character code displayed on your other device&apos;s login screen.
                </p>
              </div>

              <button
                type="submit"
                disabled={lookupLoading || codeInput.replace(/[^A-Z0-9]/g, '').length !== 8}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
              >
                {lookupLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Checking Code...</span>
                  </>
                ) : (
                  <span>Verify Code &amp; Continue</span>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Linking Device Code
                  </p>
                  <p className="font-mono text-xl font-bold tracking-widest text-slate-900 mt-0.5">
                    {sessionInfo.code}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-medium text-slate-500">
                    {remainingSeconds > 0 ? `Expires in ${mm}:${ss}` : 'Code expired'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSessionInfo(null);
                      setError(null);
                    }}
                    className="text-xs font-medium text-sky-700 hover:text-sky-800 cursor-pointer mt-0.5"
                  >
                    Change code
                  </button>
                </div>
              </div>

              {remainingSeconds <= 0 ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  This code has expired. Refresh the QR code or code on your other screen and enter the new code.
                </div>
              ) : authUser ? (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Already signed in as {authUser.email}
                      </p>
                      <p className="text-emerald-900/80 mt-0.5">
                        Confirm below to sign your other device directly into this account.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSignedInUserApprove}
                    disabled={approving}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                  >
                    {approving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Logging In Other Device...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confirm &amp; Log In Other Device</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Sign in with Google on this device to unlock and automatically sign in your other screen.
                  </p>
                  <button
                    type="button"
                    onClick={handleSignInAndApprove}
                    disabled={approving}
                    className="w-full flex items-center justify-center gap-3 px-5 py-3.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 hover:border-slate-400 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {approving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                        <span>Signing In &amp; Linking Device...</span>
                      </>
                    ) : (
                      <>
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
                        <span>Sign in with Google &amp; Log In Other Device</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <footer className="max-w-lg w-full mx-auto text-center text-[11px] text-slate-400">
        One-time encrypted device link expires automatically after 5 minutes.
      </footer>
    </div>
  );
};
