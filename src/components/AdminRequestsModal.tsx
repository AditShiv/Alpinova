import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Flag,
  Inbox,
  Pencil,
  Trash2,
  UploadCloud,
  X,
  XCircle,
} from 'lucide-react';
import { formatUserError } from '../lib/errorMessages';
import {
  deleteChapterRequest,
  deleteContentReport,
  updateChapterRequestStatus,
  updateContentReportStatus,
} from '../services/firestoreService';
import {
  ChapterRequest,
  ContentReport,
  ContentReportStatus,
} from '../types/study';
import { REASON_CATEGORY_LABELS, SECTION_TYPE_LABELS } from './AiContentModals';

interface AdminRequestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  requests: ChapterRequest[];
  reports?: ContentReport[];
  onLoadIntoUploader: (req: ChapterRequest, file?: File) => void;
  onEditReportContent?: (report: ContentReport) => void;
}

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function dataUrlToPdfFile(dataUrl: string, fileName: string): File {
  const parts = dataUrl.split(',');
  const base64 = parts.length > 1 ? parts[1] : parts[0];
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const safeName = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  return new File([bytes], safeName, { type: 'application/pdf' });
}

export const AdminRequestsModal: React.FC<AdminRequestsModalProps> = ({
  isOpen,
  onClose,
  requests,
  reports = [],
  onLoadIntoUploader,
  onEditReportContent,
}) => {
  const [activeInboxTab, setActiveInboxTab] = useState<'requests' | 'reports'>('requests');
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [reportFilter, setReportFilter] = useState<'pending' | 'all'>('pending');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [reportNoteDrafts, setReportNoteDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visibleRequests = useMemo(() => {
    if (filter === 'all') return requests;
    return requests.filter((r) => r.status === 'pending');
  }, [requests, filter]);

  const visibleReports = useMemo(() => {
    if (reportFilter === 'all') return reports;
    return reports.filter((r) => r.status === 'pending');
  }, [reports, reportFilter]);

  const pendingRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  const pendingReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'pending').length,
    [reports]
  );

  const totalPendingCount = pendingRequestsCount + pendingReportsCount;

  if (!isOpen) return null;

  function handleDownloadPdf(req: ChapterRequest) {
    if (!req.pdfBase64) return;
    try {
      const file = dataUrlToPdfFile(req.pdfBase64, req.pdfFileName || 'requested-chapter.pdf');
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setError('Could not decode PDF attachment.');
    }
  }

  function handleOpenUploader(req: ChapterRequest) {
    try {
      const file = req.pdfBase64
        ? dataUrlToPdfFile(req.pdfBase64, req.pdfFileName || 'requested-chapter.pdf')
        : undefined;
      onLoadIntoUploader(req, file);
    } catch {
      onLoadIntoUploader(req);
    }
  }

  async function handleStatusUpdate(req: ChapterRequest, status: 'fulfilled' | 'dismissed') {
    if (busyId) return;
    setBusyId(req.id);
    setError(null);
    try {
      const note = noteDrafts[req.id] ?? req.adminNote ?? '';
      await updateChapterRequestStatus(req.id, status, note);
    } catch (err: any) {
      setError(formatUserError(err, 'Failed to update request status.'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(reqId: string) {
    if (busyId) return;
    setBusyId(reqId);
    setError(null);
    try {
      await deleteChapterRequest(reqId);
    } catch (err: any) {
      setError(formatUserError(err, 'Failed to delete request.'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleReportStatusUpdate(report: ContentReport, status: ContentReportStatus) {
    if (busyId) return;
    setBusyId(report.id);
    setError(null);
    try {
      const note = reportNoteDrafts[report.id] ?? report.adminNote ?? '';
      await updateContentReportStatus(report.id, status, note);
    } catch (err: any) {
      setError(formatUserError(err, 'Failed to update report status.'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteReport(reportId: string) {
    if (busyId) return;
    setBusyId(reportId);
    setError(null);
    try {
      await deleteContentReport(reportId);
    } catch (err: any) {
      setError(formatUserError(err, 'Failed to delete report.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[92vh] flex flex-col shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Inbox className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Admin Inbox ({totalPendingCount} Pending)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Review student chapter requests and reported AI content corrections.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close admin inbox"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Top Inbox Tabs: Chapter Requests vs AI Reports */}
        <div className="px-6 pt-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3">
          <div className="inline-flex items-center gap-1.5 p-1 bg-slate-200/75 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveInboxTab('requests')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeInboxTab === 'requests'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Inbox className="w-3.5 h-3.5 text-emerald-600" />
              <span>Chapter Requests</span>
              {pendingRequestsCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-md bg-amber-500 text-white">
                  {pendingRequestsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveInboxTab('reports')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeInboxTab === 'reports'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Flag className="w-3.5 h-3.5 text-amber-600" />
              <span>AI Reports</span>
              {pendingReportsCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-md bg-amber-600 text-white">
                  {pendingReportsCount}
                </span>
              )}
            </button>
          </div>

          {activeInboxTab === 'requests' ? (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setFilter('pending')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  filter === 'pending'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pending ({pendingRequestsCount})
              </button>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  filter === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({requests.length})
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setReportFilter('pending')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  reportFilter === 'pending'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pending ({pendingReportsCount})
              </button>
              <button
                type="button"
                onClick={() => setReportFilter('all')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  reportFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({reports.length})
              </button>
            </div>
          )}
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {activeInboxTab === 'requests' ? (
            visibleRequests.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                <Inbox className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">
                  {filter === 'pending' ? 'No pending chapter requests' : 'No chapter requests yet'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Student chapter requests and optional PDFs will appear here automatically.
                </p>
              </div>
            ) : (
              visibleRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3 shadow-2xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                        <span className="font-semibold text-emerald-700">{req.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span>Requested by {req.requesterName}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono font-semibold ${
                            req.status === 'fulfilled'
                              ? 'text-emerald-700'
                              : req.status === 'dismissed'
                              ? 'text-slate-500'
                              : 'text-amber-700'
                          }`}
                        >
                          {req.status === 'pending' && <Clock className="w-3 h-3" />}
                          {req.status === 'fulfilled' && <CheckCircle2 className="w-3 h-3" />}
                          {req.status === 'dismissed' && <XCircle className="w-3 h-3" />}
                          {req.status.toUpperCase()}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {req.chapterTitle}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenUploader(req)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer"
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        <span>{req.hasPdfAttachment ? 'Publish Attached PDF' : 'Publish Chapter'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleDelete(req.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-40"
                        title="Delete request"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {req.notes && (
                    <p className="text-xs sm:text-sm text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-100">
                      {req.notes}
                    </p>
                  )}

                  {req.hasPdfAttachment && req.pdfBase64 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-sky-50/70 border border-sky-200 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-sky-700 shrink-0" />
                        <span className="font-medium text-slate-800 truncate">
                          {req.pdfFileName}
                        </span>
                        <span className="font-mono text-slate-500 shrink-0">
                          ({formatSize(req.pdfSizeBytes)})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(req)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-sky-800 bg-white hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors cursor-pointer shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      maxLength={400}
                      value={noteDrafts[req.id] ?? req.adminNote ?? ''}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Optional response note for the student..."
                      className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleStatusUpdate(req, 'fulfilled')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Fulfilled</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleStatusUpdate(req, 'dismissed')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Close</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )
          ) : visibleReports.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
              <Flag className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">
                {reportFilter === 'pending' ? 'No pending AI content reports' : 'No AI content reports yet'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                When students flag incorrect AI-generated questions, topics, or notes, they will appear here for review.
              </p>
            </div>
          ) : (
            visibleReports.map((report) => (
              <div
                key={report.id}
                className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                      <span className="font-semibold text-emerald-700">{report.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-700">
                        {SECTION_TYPE_LABELS[report.sectionType] || report.sectionType}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Reported by {report.reporterName}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-mono font-semibold ${
                          report.status === 'resolved'
                            ? 'text-emerald-700'
                            : report.status === 'dismissed'
                            ? 'text-slate-500'
                            : 'text-amber-700'
                        }`}
                      >
                        {report.status === 'pending' && <Clock className="w-3 h-3" />}
                        {report.status === 'resolved' && <CheckCircle2 className="w-3 h-3" />}
                        {report.status === 'dismissed' && <XCircle className="w-3 h-3" />}
                        {report.status.toUpperCase()}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {report.courseTitle} — {report.itemLabel}
                      </h3>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                        <Flag className="w-3 h-3" />
                        <span>{REASON_CATEGORY_LABELS[report.reasonCategory] || report.reasonCategory}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {onEditReportContent && (
                      <button
                        type="button"
                        onClick={() => onEditReportContent(report)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit AI Content</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === report.id}
                      onClick={() => handleDeleteReport(report.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-40"
                      title="Delete report"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                  {report.contentSnapshot}
                </div>

                {report.details && (
                  <div className="text-xs sm:text-sm text-amber-950 bg-amber-50/70 rounded-xl px-3.5 py-2.5 border border-amber-200/80">
                    <span className="font-semibold">Student Note: </span>
                    {report.details}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    maxLength={400}
                    value={reportNoteDrafts[report.id] ?? report.adminNote ?? ''}
                    onChange={(e) =>
                      setReportNoteDrafts((prev) => ({ ...prev, [report.id]: e.target.value }))
                    }
                    placeholder="Optional admin resolution note..."
                    className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === report.id}
                      onClick={() => handleReportStatusUpdate(report, 'resolved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Resolved</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === report.id}
                      onClick={() => handleReportStatusUpdate(report, 'dismissed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Dismiss</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

