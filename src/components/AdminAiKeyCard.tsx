import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import { isAdminUser } from '../lib/admin';
import { resolveApiUrl } from '../lib/apiBase';
import { formatUserError } from '../lib/errorMessages';

interface AdminAiKeyCardProps {
  user: User;
}

interface AdminAiKeyStatus {
  enabled: boolean;
  hasCustomKey: boolean;
  maskedCustomKey: string | null;
  hasBuiltInKey: boolean;
  activeSource: 'custom' | 'builtin' | 'none';
  updatedAt: number | null;
}

export const AdminAiKeyCard: React.FC<AdminAiKeyCardProps> = ({ user }) => {
  const isAdmin = isAdminUser(user);

  const [status, setStatus] = useState<AdminAiKeyStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showInput, setShowInput] = useState(false);

  const [savingKey, setSavingKey] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [testing, setTesting] = useState(false);
  const [removing, setRemoving] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

  const loadStatus = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(resolveApiUrl('/api/admin/ai-key'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not load API key settings.');
      }
      setStatus(data as AdminAiKeyStatus);
    } catch (err: any) {
      setError(formatUserError(err, 'Unable to load API key settings.'));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  if (!isAdmin) return null;

  function showTemporaryNotice(msg: string) {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  }

  async function handleSaveKey(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      setError('Please paste a valid Gemini API key before saving.');
      return;
    }
    setSavingKey(true);
    setError(null);
    setNotice(null);
    setTestResult(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(resolveApiUrl('/api/admin/ai-key'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          apiKey: trimmed,
          // Keep current toggle state if a key already existed; auto-enable on first key save
          enabled: status?.hasCustomKey ? status.enabled : true,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not save custom API key.');
      }
      setStatus(data as AdminAiKeyStatus);
      setApiKeyInput('');
      setShowInput(false);
      showTemporaryNotice(
        data.enabled
          ? 'Custom API key saved and enabled for all AI features.'
          : 'Custom API key saved securely (currently disabled — using built-in key).'
      );
    } catch (err: any) {
      setError(formatUserError(err, 'Failed to save custom API key.'));
    } finally {
      setSavingKey(false);
    }
  }

  async function handleToggleEnabled() {
    if (!status || toggling) return;
    if (!status.enabled && !status.hasCustomKey) {
      setError('Save a custom API key first before enabling it.');
      return;
    }
    const nextEnabled = !status.enabled;
    setToggling(true);
    setError(null);
    setNotice(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(resolveApiUrl('/api/admin/ai-key'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not update API key mode.');
      }
      setStatus(data as AdminAiKeyStatus);
      showTemporaryNotice(
        nextEnabled
          ? 'Custom Admin API key enabled for all AI features.'
          : 'Switched back to the app’s built-in API key.'
      );
    } catch (err: any) {
      setError(formatUserError(err, 'Failed to toggle custom API key.'));
    } finally {
      setToggling(false);
    }
  }

  async function handleTestKey() {
    if (testing) return;
    const candidate = apiKeyInput.trim();
    if (!candidate && !status?.hasCustomKey) {
      setError('Enter or save a custom API key to test it.');
      return;
    }
    setTesting(true);
    setError(null);
    setTestResult(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(resolveApiUrl('/api/admin/ai-key/test'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(candidate ? { apiKey: candidate } : {}),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setTestResult({
          ok: false,
          message: data?.message || data?.error || 'Key test failed.',
          latencyMs: typeof data?.latencyMs === 'number' ? data.latencyMs : undefined,
        });
        return;
      }
      setTestResult({
        ok: Boolean(data?.ok),
        message: data?.message || (data?.ok ? 'Custom API key works properly.' : 'Key test failed.'),
        latencyMs: typeof data?.latencyMs === 'number' ? data.latencyMs : undefined,
      });
    } catch (err: any) {
      setTestResult({
        ok: false,
        message: formatUserError(err, 'Could not test the API key right now.'),
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleRemoveKey() {
    if (!status?.hasCustomKey || removing) return;
    setRemoving(true);
    setError(null);
    setNotice(null);
    setTestResult(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(resolveApiUrl('/api/admin/ai-key'), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not remove custom API key.');
      }
      setStatus(data as AdminAiKeyStatus);
      setApiKeyInput('');
      showTemporaryNotice('Custom API key removed. App is now using the built-in key.');
    } catch (err: any) {
      setError(formatUserError(err, 'Failed to remove custom API key.'));
    } finally {
      setRemoving(false);
    }
  }

  const isCustomActive = status?.activeSource === 'custom';

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <KeyRound className="w-4 h-4 text-slate-800" />
            <span>Custom Gemini API Key (Admin Only)</span>
          </div>
          <p className="text-xs text-slate-600 max-w-xl leading-relaxed">
            When enabled, all AI features—including PDF Upload, Lesson Regenerate, Translate, Ollie Chat, Quiz AI, TTS, and Grading—use your custom key. When disabled, Alpinova uses the built-in server key.
          </p>
        </div>

        {/* Enable / Disable Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <p
              className={`text-xs font-semibold ${
                isCustomActive ? 'text-emerald-700' : 'text-slate-700'
              }`}
            >
              {loading
                ? 'Loading...'
                : isCustomActive
                ? 'Custom Key Active'
                : status?.hasBuiltInKey
                ? 'Built-in Key Active'
                : 'No Key Active'}
            </p>
            <p className="text-[11px] text-slate-500">
              {status?.enabled ? 'Custom key enabled' : 'Custom key disabled'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(status?.enabled)}
            aria-label="Enable custom Gemini API key"
            disabled={loading || toggling || (!status?.enabled && !status?.hasCustomKey)}
            onClick={() => void handleToggleEnabled()}
            className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              status?.enabled ? 'bg-emerald-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                status?.enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Current Saved Key Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          {loading ? (
            <span className="text-slate-500">Checking server key configuration...</span>
          ) : status?.hasCustomKey ? (
            <span className="text-slate-700 truncate">
              Saved custom key:{' '}
              <span className="font-mono font-semibold text-slate-900">
                {status.maskedCustomKey}
              </span>
              {status.updatedAt ? (
                <span className="text-slate-500">
                  {' '}
                  · Updated {new Date(status.updatedAt).toLocaleString()}
                </span>
              ) : null}
            </span>
          ) : (
            <span className="text-slate-600">
              No custom API key saved yet. Built-in key is{' '}
              <span className="font-semibold text-slate-800">
                {status?.hasBuiltInKey ? 'configured' : 'not configured'}
              </span>
              .
            </span>
          )}
        </div>

        {status?.hasCustomKey && (
          <button
            type="button"
            disabled={removing || savingKey}
            onClick={() => void handleRemoveKey()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {removing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>Remove Key</span>
          </button>
        )}
      </div>

      {/* Add / Replace Key Form */}
      <form onSubmit={handleSaveKey} className="space-y-3">
        <label
          htmlFor="admin-custom-api-key"
          className="block text-xs font-medium text-slate-700"
        >
          {status?.hasCustomKey ? 'Replace Custom Gemini API Key' : 'Enter Custom Gemini API Key'}
        </label>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <input
              id="admin-custom-api-key"
              type={showInput ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Paste Gemini API key (stored securely on server only)"
              className="w-full pr-10 pl-3.5 py-2.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="button"
              onClick={() => setShowInput((v) => !v)}
              aria-label={showInput ? 'Hide API key input' : 'Show API key input'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {showInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="button"
            disabled={testing || (!apiKeyInput.trim() && !status?.hasCustomKey)}
            onClick={() => void handleTestKey()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
            <span>Test Key</span>
          </button>

          <button
            type="submit"
            disabled={savingKey || !apiKeyInput.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
          >
            {savingKey ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <KeyRound className="w-3.5 h-3.5" />
            )}
            <span>{status?.hasCustomKey ? 'Update Key' : 'Save Key'}</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          Your key stays strictly on the server and is never returned to or stored in any browser. Quota cooldowns reset automatically whenever you switch keys.
        </p>
      </form>

      {/* Feedback messages */}
      {error && (
        <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {testResult && (
        <div
          className={`flex items-start gap-2 px-3.5 py-2.5 rounded-xl border text-xs ${
            testResult.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          {testResult.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>
            {testResult.message}
            {typeof testResult.latencyMs === 'number' ? (
              <span className="font-mono"> ({testResult.latencyMs}ms)</span>
            ) : null}
          </span>
        </div>
      )}
    </section>
  );
};
