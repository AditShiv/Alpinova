import React, { useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  Download,
  FileJson,
  Flame,
  Layers,
  Loader2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { isAdminUser } from '../lib/admin';
import { formatUserError } from '../lib/errorMessages';
import {
  AccountBackupBundle,
  downloadBackupJson,
  exportAccountBackup,
  importAccountBackup,
  ImportSummary,
  parseBackupFile,
} from '../services/accountTransferService';
import { UserProfile } from '../types/study';

interface AccountTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  profile: UserProfile;
}

export const AccountTransferModal: React.FC<AccountTransferModalProps> = ({
  isOpen,
  onClose,
  user,
  profile,
}) => {
  const isAdmin = isAdminUser(user);
  const [mode, setMode] = useState<'export' | 'import'>('export');
  const [exporting, setExporting] = useState(false);
  const [exportDone, setExportDone] = useState<AccountBackupBundle | null>(null);

  const [selectedBundle, setSelectedBundle] = useState<AccountBackupBundle | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<string>('');
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  async function handleExport() {
    setError(null);
    setExporting(true);
    try {
      const bundle = await exportAccountBackup(user, profile);
      downloadBackupJson(bundle);
      setExportDone(bundle);
    } catch (err) {
      setError(
        formatUserError(err, 'Failed to export account data. Please try again.')
      );
    } finally {
      setExporting(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setImportSummary(null);
    try {
      const bundle = await parseBackupFile(file);
      setSelectedBundle(bundle);
      setSelectedFileName(file.name);
    } catch (err) {
      setSelectedBundle(null);
      setSelectedFileName('');
      setError(formatUserError(err, 'Could not read backup file.'));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleImport() {
    if (!selectedBundle) return;
    setError(null);
    setImporting(true);
    setImportProgress('Preparing transfer...');
    try {
      const summary = await importAccountBackup(user, profile, selectedBundle, (status) => {
        setImportProgress(status);
      });
      setImportSummary(summary);
    } catch (err) {
      setError(
        formatUserError(err, 'Failed to import backup into this account. Please try again.')
      );
    } finally {
      setImporting(false);
      setImportProgress('');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div>
              <h2 id="transfer-modal-title" className="font-display text-base font-bold text-slate-900">
                Transfer or Backup Account Data
              </h2>
              <p className="text-xs text-slate-500 truncate max-w-[320px]">
                Signed in as <span className="font-medium text-slate-700">{user.email}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing || exporting}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('export');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === 'export'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>1. Export from Old Account</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('import');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === 'import'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>2. Import into New Account</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'export' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="text-sm font-semibold text-slate-900">
                  Move everything cleanly to another Google account
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isAdmin
                    ? 'Exports a free .json backup directly from your app (no Blaze billing needed) containing all folders, chapters (with release/banner settings), published quizzes, custom quizzes, diagnostics, climb progress, flashcards, XP, and streaks.'
                    : 'Export downloads a single .json bundle containing your personal climb progress, quiz scores, SM-2 flashcards, playlists, XP, and streaks.'}
                </p>
              </div>

              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-2 text-xs text-emerald-950">
                <p className="font-semibold text-emerald-900">Quick 3-Step Transfer (Free Plan Friendly):</p>
                <ol className="list-decimal list-inside space-y-1 text-emerald-900/90">
                  <li>While signed into your current database/account, click <strong>Download Backup File</strong> below (reads from local cache first to save quota).</li>
                  <li>Sign into your target account or new Firebase Standard database.</li>
                  <li>Open <strong>Settings → Transfer Data</strong>, switch to <strong>Import into New Account</strong>, and select the downloaded file.</li>
                </ol>
              </div>

              {exportDone && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Backup Downloaded!</span>
                  </div>
                  <p className="text-xs text-emerald-800">
                    Exported {exportDone.folders?.length || 0} folder(s), {exportDone.courses.length} chapter(s), {(exportDone.sharedQuizzes?.length || 0) + (exportDone.customQuizzes?.length || 0)} quiz(zes), {exportDone.flashcards.length} flashcard(s), and {exportDone.profile.totalXp} XP.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={handleExport}
                disabled={exporting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {exporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Preparing Backup...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download Account Backup (.json)</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <p className="text-sm font-semibold text-slate-900">
                  Restore Backup into {user.email}
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isAdmin
                    ? 'Select a .json backup file to publish chapters and restore flashcards, streaks, and XP.'
                    : 'Select a .json backup file to restore your personal progress, flashcards for published chapters, playlists, streaks, and XP. (Only the admin can upload or import new chapters.)'}
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileSelect}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={importing}
                className="w-full p-5 border-2 border-dashed border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/30 rounded-2xl flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <FileJson className="w-7 h-7 text-emerald-600" />
                <span className="text-sm font-semibold text-slate-800">
                  {selectedFileName ? selectedFileName : 'Choose Alpinova™ Backup (.json)'}
                </span>
                <span className="text-xs text-slate-500">
                  Click to browse your exported backup file
                </span>
              </button>

              {selectedBundle && (
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      From:{' '}
                      <strong className="text-slate-800">
                        {selectedBundle.sourceEmail || 'Previous Account'}
                      </strong>
                    </span>
                    <span className="font-mono">
                      {new Date(selectedBundle.exportedAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="flex items-center gap-1 text-slate-500 mb-0.5">
                        <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Chapters</span>
                      </div>
                      <p className="font-mono font-bold text-slate-900">
                        {selectedBundle.courses.length}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="flex items-center gap-1 text-slate-500 mb-0.5">
                        <Layers className="w-3.5 h-3.5 text-sky-600" />
                        <span>Flashcards</span>
                      </div>
                      <p className="font-mono font-bold text-slate-900">
                        {selectedBundle.flashcards.length}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="flex items-center gap-1 text-slate-500 mb-0.5">
                        <Trophy className="w-3.5 h-3.5 text-amber-600" />
                        <span>Total XP</span>
                      </div>
                      <p className="font-mono font-bold text-slate-900">
                        {selectedBundle.profile.totalXp}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="flex items-center gap-1 text-slate-500 mb-0.5">
                        <Flame className="w-3.5 h-3.5 text-orange-600" />
                        <span>Streak</span>
                      </div>
                      <p className="font-mono font-bold text-slate-900">
                        {selectedBundle.profile.streakDays}d
                      </p>
                    </div>
                  </div>

                  {importSummary ? (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-emerald-950">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>Transfer Complete!</span>
                      </div>
                      <p>
                        Imported {importSummary.foldersImported} folder(s), {importSummary.coursesImported} chapter(s), {importSummary.sharedQuizzesImported + importSummary.customQuizzesImported} quiz(zes), {importSummary.diagnosticsImported} diagnostic(s), and {importSummary.flashcardsImported} flashcard(s), and synced your XP &amp; streak.
                        {importSummary.coursesSkipped > 0
                          ? ` (${importSummary.coursesSkipped} duplicate chapter(s) skipped.)`
                          : ''}
                      </p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleImport}
                      disabled={importing}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {importing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{importProgress || 'Transferring...'}</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4" />
                          <span>Transfer &amp; Restore Everything</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
