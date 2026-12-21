import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatUserError } from '../lib/errorMessages';
import {
  createChapterRequest,
  deleteChapterRequest,
  MAX_CHAPTER_REQUEST_PDF_BYTES,
} from '../services/firestoreService';
import { ChapterRequest } from '../types/study';

interface RequestChapterModalProps {
  isOpen: boolean;
  onClose: () => void;
  uid: string;
  requesterName: string;
  availableFolders: string[];
  myRequests: ChapterRequest[];
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read selected PDF file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read PDF file.'));
    reader.readAsDataURL(file);
  });
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

export const RequestChapterModal: React.FC<RequestChapterModalProps> = ({
  isOpen,
  onClose,
  uid,
  requesterName,
  availableFolders,
  myRequests,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [chapterTitle, setChapterTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedPdf, setSelectedPdf] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  function handlePdfPick(file: File | undefined) {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Only PDF (.pdf) files can be attached.');
      return;
    }
    if (file.size > MAX_CHAPTER_REQUEST_PDF_BYTES) {
      setError(
        `PDF is ${formatFileSize(file.size)} — direct attachments are limited to 450 KB. Compress the PDF below 450 KB or describe the chapter details in Notes instead.`
      );
      return;
    }
    setError(null);
    setSelectedPdf(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const trimmedTitle = chapterTitle.trim();
    if (trimmedTitle.length < 2) {
      setError('Please enter a chapter or topic title.');
      return;
    }

    setSubmitting(true);
    try {
      let pdfBase64: string | undefined;
      let pdfFileName: string | undefined;
      let pdfSizeBytes: number | undefined;

      if (selectedPdf) {
        pdfBase64 = await readFileAsDataUrl(selectedPdf);
        pdfFileName = selectedPdf.name;
        pdfSizeBytes = selectedPdf.size;
      }

      await createChapterRequest(uid, {
        requesterName,
        chapterTitle: trimmedTitle,
        subject: subject.trim() || 'General Studies',
        notes: notes.trim(),
        pdfFileName,
        pdfSizeBytes,
        pdfBase64,
      });

      setChapterTitle('');
      setSubject('');
      setNotes('');
      setSelectedPdf(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSuccessMsg('Chapter request submitted! You can track its status below.');
    } catch (err: any) {
      setError(formatUserError(err, 'Unable to submit chapter request.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteRequest(requestId: string) {
    if (deletingId) return;
    setDeletingId(requestId);
    setError(null);
    try {
      await deleteChapterRequest(requestId);
    } catch (err: any) {
      setError(formatUserError(err, 'Could not remove request.'));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[92vh] flex flex-col shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Request a Chapter
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ask for a new topic or textbook chapter to be added to the library, with an optional PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close request modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="req-chapter-title"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Chapter or Topic Title <span className="text-rose-500">*</span>
                </label>
                <input
                  id="req-chapter-title"
                  type="text"
                  required
                  maxLength={160}
                  disabled={submitting}
                  value={chapterTitle}
                  onChange={(e) => setChapterTitle(e.target.value)}
                  placeholder="e.g. Ch. 5: Thermodynamics & Entropy"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="req-subject-folder"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Subject Folder
                </label>
                <input
                  id="req-subject-folder"
                  type="text"
                  list="request-subject-suggestions"
                  maxLength={80}
                  disabled={submitting}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Physics, Biology, History..."
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
                <datalist id="request-subject-suggestions">
                  {availableFolders.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label
                htmlFor="req-notes"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Details or Notes <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="req-notes"
                rows={3}
                maxLength={1000}
                disabled={submitting}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Mention textbook name, chapter number, key focus topics, or pages..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Optional PDF Reference <span className="font-normal text-slate-400">(max 450 KB)</span>
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => handlePdfPick(e.target.files?.[0])}
              />

              {selectedPdf ? (
                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-emerald-200 bg-emerald-50/60">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-5 h-5 text-emerald-700 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {selectedPdf.name}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {formatFileSize(selectedPdf.size)} · Ready to send
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setSelectedPdf(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 rounded-xl transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-slate-500" />
                  <span>Attach Optional PDF (up to 450 KB)</span>
                </button>
              )}
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Sending Request...' : 'Send Chapter Request'}</span>
              </button>
            </div>
          </form>

          {/* Submitted Requests History */}
          <div className="pt-5 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Your Submitted Requests ({myRequests.length})
              </h3>
            </div>

            {myRequests.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center bg-slate-50 rounded-xl border border-slate-100">
                You haven&apos;t requested any chapters yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {myRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-900">{req.chapterTitle}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-emerald-700 font-medium">{req.subject}</span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                            req.status === 'fulfilled'
                              ? 'text-emerald-700'
                              : req.status === 'dismissed'
                              ? 'text-slate-500'
                              : 'text-amber-700'
                          }`}
                        >
                          {req.status === 'pending' && <Clock className="w-3 h-3" />}
                          {req.status === 'fulfilled' && <CheckCircle2 className="w-3 h-3" />}
                          {req.status === 'fulfilled'
                            ? 'Added to Library'
                            : req.status === 'dismissed'
                            ? 'Closed'
                            : 'Pending Review'}
                        </span>
                      </div>

                      {req.notes && (
                        <p className="text-xs text-slate-600 line-clamp-2">{req.notes}</p>
                      )}

                      {req.hasPdfAttachment && req.pdfFileName && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500">
                          <FileText className="w-3 h-3 text-emerald-600" />
                          <span>
                            {req.pdfFileName} ({formatFileSize(req.pdfSizeBytes)})
                          </span>
                        </p>
                      )}

                      {req.adminNote && (
                        <p className="text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5 mt-1">
                          Response: {req.adminNote}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={deletingId === req.id}
                      onClick={() => handleDeleteRequest(req.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                      title="Delete request"
                      aria-label={`Delete request ${req.chapterTitle}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
