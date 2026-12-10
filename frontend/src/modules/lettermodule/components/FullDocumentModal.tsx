'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import Image from 'next/image';
import {
  useGetLetterByIdQuery,
  useExecuteLetterActionMutation,
  useAddLetterCommentMutation,
  useAttachFilesToLetterMutation,
  getLetterDisplayStatus,
  WorkflowAction,
} from '../services/letterApi';
import {
  useLtrGetLetterTimelineQuery,
  useLtrReceiveLetterMutation,
  useLtrCloseLetterMutation,
  useLtrArchiveLetterMutation,
  useLtrUnarchiveLetterMutation,
  getApiError,
} from '../services/letters.api';
import { useAppSelector } from '@/store';
import { StatusPill } from './StatusPill';
import { LetterTemplateFrame } from './LetterTemplateFrame';
import {
  useResolvedLetterTemplate,
  resolveLetterAssetUrl,
} from '../hooks/useResolvedLetterTemplate';
import {
  X,
  Printer,
  CheckCircle2,
  Clock,
  MessageSquare,
  ShieldCheck,
  Check,
  Send,
  RotateCcw,
  FileText,
  Paperclip,
  Download,
  ExternalLink,
  Upload,
  Plus,
  Loader2,
} from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

interface FullDocumentModalProps {
  letterId: number | null;
  isOpen: boolean;
  initialTab?: 'document' | 'pdf' | 'attachments' | 'timeline' | 'minutes';
  onClose: () => void;
}

export const FullDocumentModal: React.FC<FullDocumentModalProps> = ({
  letterId,
  isOpen,
  initialTab = 'document',
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'document' | 'pdf' | 'attachments' | 'timeline' | 'minutes'>(initialTab);
  const [selectedPdfIndex, setSelectedPdfIndex] = useState(0);
  const [minuteText, setMinuteText] = useState('');
  const attachInputRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const currentUser = useAppSelector((state) => state.auth.user);
  const toast = useToast();

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
      setSelectedPdfIndex(0);
    }
  }, [isOpen, initialTab, letterId]);

  const shouldSkip = !letterId || !isOpen;
  const { data: letterData, isLoading } = useGetLetterByIdQuery(letterId ?? 0, {
    skip: shouldSkip,
  });
  const { data: ltrTimelineData } = useLtrGetLetterTimelineQuery(letterId ?? 0, {
    skip: shouldSkip,
  });

  const [executeAction, { isLoading: isActionLoading }] = useExecuteLetterActionMutation();
  const [receiveLetterApi, { isLoading: isReceiving }] = useLtrReceiveLetterMutation();
  const [closeLetterApi, { isLoading: isClosing }] = useLtrCloseLetterMutation();
  const [archiveLetterApi, { isLoading: isArchiving }] = useLtrArchiveLetterMutation();
  const [unarchiveLetterApi, { isLoading: isUnarchiving }] = useLtrUnarchiveLetterMutation();
  const [addComment, { isLoading: isCommentLoading }] = useAddLetterCommentMutation();
  const [attachFiles, { isLoading: isAttaching }] = useAttachFilesToLetterMutation();
  const [statusFeedback, setStatusFeedback] = useState('');
  const [isWaitingTemplate, setIsWaitingTemplate] = useState(false);

  const letter = letterData?.letter;

  const { isGenerated, isResolvingAssets, templateKey, templateName, templateData } =
    useResolvedLetterTemplate(letter, isOpen);

  // Merge uploaded/scanned letter files + supporting attachments cleanly
  const allFiles = useMemo(() => {
    const letterFiles = (letter?.files || []).map((f, idx) => ({
      id: f.file_id ?? idx + 1,
      name: f.original_filename || f.file_name || `Letter Page ${f.page_number ?? idx + 1}`,
      mime: f.mime_type || 'application/pdf',
      size: f.file_size_bytes ?? 0,
      url: resolveLetterAssetUrl(f.url || f.file_url),
      role: f.file_role || 'original',
      createdAt: letter?.created_at,
    }));

    const extraAttachments = (letterData?.attachments || []).map((a, idx) => ({
      id: a.id ?? idx + 1000,
      name: a.original_name || a.filename || `Attachment ${idx + 1}`,
      mime: a.mime_type || 'application/octet-stream',
      size: a.file_size || 0,
      url: resolveLetterAssetUrl(a.file_path),
      role: 'attachment',
      createdAt: a.created_at,
    }));

    return [...letterFiles, ...extraAttachments];
  }, [letter, letterData?.attachments]);

  const pdfFiles = useMemo(
    () =>
      allFiles.filter(
        (f) =>
          f.mime.toLowerCase().includes('pdf') ||
          f.name.toLowerCase().endsWith('.pdf') ||
          f.url.toLowerCase().endsWith('.pdf')
      ),
    [allFiles]
  );

  const activePdf = pdfFiles[selectedPdfIndex] || pdfFiles[0] || allFiles[0];

  const timelineItems = useMemo(() => {
    if (ltrTimelineData?.events && ltrTimelineData.events.length > 0) {
      return ltrTimelineData.events.map((ev, i) => ({
        id: i,
        action: ev.type,
        created_at: ev.at,
        notes: ev.detail || 'Recorded system event',
        actor_name: ev.actor_user_id ? `User #${ev.actor_user_id}` : 'System',
        actor_role: 'Ledger',
      }));
    }
    return letterData?.timeline || [];
  }, [ltrTimelineData, letterData?.timeline]);

  if (!isOpen || !letterId) return null;

  const comments = letterData?.comments || [];

  const formatFileSize = (bytes: number) => {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleDownloadPdf = () => {
    if (isGenerated && activeTab === 'document') {
      const win = frameRef.current?.contentWindow;
      win?.focus();
      win?.print();
      return;
    }
    window.print();
  };

  const handleUploadNewAttachment = async (files: FileList | null) => {
    if (!files || files.length === 0 || !letterId) return;
    const formData = new FormData();
    Array.from(files).forEach((file) => {
      formData.append('files', file);
    });
    try {
      await attachFiles({ id: letterId, formData }).unwrap();
      toast.success('Attachment uploaded successfully.');
    } catch (err) {
      toast.error(getApiError(err).message || 'Failed to upload attachment.');
    }
  };

  const handleAction = async (action: WorkflowAction, notes?: string) => {
    if (!letterId) return;
    try {
      await executeAction({ id: letterId, action, notes }).unwrap();
      toast.success('Letter status updated.');
      onClose();
    } catch (err) {
      toast.error(getApiError(err).message || 'Could not execute action.');
    }
  };

  const handleAddMinute = async () => {
    if (!letterId || !minuteText.trim()) return;
    try {
      await addComment({
        id: letterId,
        comment_text: minuteText.trim(),
        comment_type: 'Minute',
      }).unwrap();
      setMinuteText('');
      toast.success('Note added to letter.');
    } catch (err) {
      toast.error(getApiError(err).message || 'Could not add note.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-slate-950/35 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-5xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-4 flex flex-col max-h-[93vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Image
              src={
                letter?.direction === 'INCOMING'
                  ? '/animated-icons/wired-outline-3090-mail-open-document-in-reveal.webp'
                  : '/animated-icons/wired-outline-177-mail-fast-in-assembly.webp'
              }
              alt="Icon"
              width={28}
              height={28}
              unoptimized
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    letter?.direction === 'INCOMING'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {letter?.direction || 'Letter'}
                </span>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 font-mono truncate">
                  {letter?.tracking_number || letter?.reference_no || `Letter #${letterId}`}
                </h3>
                {letter && <StatusPill status={getLetterDisplayStatus(letter, currentUser?.id ?? currentUser?.user_id)} />}
              </div>
              {letter?.subject && (
                <p className="text-xs text-slate-500 truncate mt-0.5">{letter.subject}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-200 bg-slate-50/70 flex-shrink-0 text-xs font-semibold overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('document')}
            className={`flex items-center gap-2 px-4 py-2.5 border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'document'
                ? 'border-emerald-700 text-slate-900 font-bold bg-white rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Image
              src="/animated-icons/wired-outline-245-file-pencil-in-reveal.webp"
              alt="Doc"
              width={16}
              height={16}
              unoptimized
            />
            <span>Official Document</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pdf')}
            className={`flex items-center gap-2 px-4 py-2.5 border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'pdf'
                ? 'border-red-600 text-red-700 font-bold bg-white rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <div className="w-4 h-4 rounded bg-red-100 text-red-700 flex items-center justify-center font-bold text-[9px]">
              PDF
            </div>
            <span>Scanned / PDF Files {pdfFiles.length > 0 && `(${pdfFiles.length})`}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('attachments')}
            className={`flex items-center gap-2 px-4 py-2.5 border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'attachments'
                ? 'border-emerald-700 text-slate-900 font-bold bg-white rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Paperclip className="w-4 h-4" />
            <span>Files &amp; Attachments ({allFiles.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            className={`flex items-center gap-2 px-4 py-2.5 border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'timeline'
                ? 'border-emerald-700 text-slate-900 font-bold bg-white rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Audit Timeline ({timelineItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('minutes')}
            className={`flex items-center gap-2 px-4 py-2.5 border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'minutes'
                ? 'border-emerald-700 text-slate-900 font-bold bg-white rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Minutes &amp; Notes ({comments.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 bg-slate-100/70">
          {isLoading ? (
            <div className="py-20 text-center">
              <div className="w-8 h-8 border-4 border-slate-200 border-t-emerald-700 rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs text-slate-500 font-medium">Retrieving official government letter…</p>
            </div>
          ) : !letter ? (
            <div className="py-20 text-center text-xs text-slate-500">Document could not be located.</div>
          ) : (
            <>
              {/* TAB 1: REAL TEMPLATE LETTER VIEWER OR UPLOADED FILES */}
              {activeTab === 'document' && (
                <div className="space-y-4">
                  {/* Metadata summary bar */}
                  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                      <div>
                        <span className="text-slate-400 font-semibold">From: </span>
                        <span className="font-bold text-slate-900">
                          {letter.sender?.full_name || letter.sender_name || 'Staff'}
                        </span>
                        {(letter.sender?.directory_name || letter.sender_dir_name) && (
                          <span className="text-slate-500">
                            {' '}
                            ({letter.sender?.directory_name || letter.sender_dir_name})
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-400 font-semibold">To: </span>
                        <span className="font-bold text-slate-900">
                          {letter.recipient?.full_name || letter.assigned_officer_name || 'Recipient'}
                        </span>
                        {(letter.recipient?.directory_name || letter.recipient_dir_name) && (
                          <span className="text-slate-500">
                            {' '}
                            ({letter.recipient?.directory_name || letter.recipient_dir_name})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-[11px]">
                        {isGenerated
                          ? templateName
                            ? `Template: ${templateName}`
                            : 'Standard Layout'
                          : `Source: ${letter.source_type || 'Uploaded'}`}
                      </span>
                    </div>
                  </div>

                  {isGenerated ? (
                    <div className="w-full h-[640px] rounded-2xl overflow-hidden border border-slate-300 bg-slate-200 shadow-inner">
                      <LetterTemplateFrame
                        templateKey={templateKey}
                        data={templateData}
                        title="Official Letter"
                        frameRef={frameRef}
                        isResolvingAssets={isResolvingAssets}
                        onWaitingChange={setIsWaitingTemplate}
                      />
                    </div>
                  ) : (
                    /* Uploaded or Scanned letter files */
                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          Uploaded / Scanned Letter Pages
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          This letter was uploaded or scanned physically. Open or download its pages below.
                        </p>
                      </div>

                      {allFiles.length === 0 ? (
                        <p className="text-xs text-slate-500 italic py-6 text-center">
                          No files attached to this letter.
                        </p>
                      ) : (
                        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                          {allFiles.map((f, idx) => (
                            <li
                              key={`${f.id}-${idx}`}
                              className="flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-slate-50 transition"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 font-bold text-[10px] shrink-0">
                                  {f.mime.includes('pdf') ? 'PDF' : 'FILE'}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate">{f.name}</div>
                                  <div className="text-[11px] text-slate-500">
                                    {formatFileSize(f.size)} · {f.role}
                                  </div>
                                </div>
                              </div>
                              {f.url && (
                                <div className="flex items-center gap-2 shrink-0">
                                  <a
                                    href={f.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 transition"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>Open</span>
                                  </a>
                                  <a
                                    href={f.url}
                                    download={f.name}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-bold text-white hover:bg-emerald-800 transition"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Download</span>
                                  </a>
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: PDF PREVIEW */}
              {activeTab === 'pdf' && (
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  {pdfFiles.length === 0 ? (
                    <div className="py-16 text-center space-y-3">
                      <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                        <FileText className="w-7 h-7" />
                      </div>
                      <h4 className="font-bold text-sm text-slate-800">No Scanned PDF Attached</h4>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        You can upload an official scanned PDF or supporting document below.
                      </p>
                      <input
                        ref={attachInputRef}
                        type="file"
                        multiple
                        accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                        className="hidden"
                        onChange={(e) => handleUploadNewAttachment(e.target.files)}
                      />
                      <button
                        type="button"
                        onClick={() => attachInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition shadow-xs"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Scanned PDF</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">{activePdf?.name}</h4>
                          <span className="text-[11px] text-slate-500">
                            {formatFileSize(activePdf?.size || 0)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {pdfFiles.length > 1 && (
                            <select
                              value={selectedPdfIndex}
                              onChange={(e) => setSelectedPdfIndex(Number(e.target.value))}
                              className="text-xs p-2 border border-slate-200 rounded-xl bg-slate-50 font-semibold focus:outline-none"
                            >
                              {pdfFiles.map((p, idx) => (
                                <option key={`${p.id}-${idx}`} value={idx}>
                                  File #{idx + 1}: {p.name}
                                </option>
                              ))}
                            </select>
                          )}
                          {activePdf?.url && (
                            <>
                              <a
                                href={activePdf.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold transition"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Open</span>
                              </a>
                              <a
                                href={activePdf.url}
                                download={activePdf.name}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold transition shadow-xs"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Download</span>
                              </a>
                            </>
                          )}
                        </div>
                      </div>

                      {activePdf?.url && (
                        <div className="w-full h-[620px] rounded-xl overflow-hidden border border-slate-300 bg-slate-100 shadow-inner">
                          <iframe
                            src={`${activePdf.url}#toolbar=1&navpanes=0`}
                            title={activePdf.name}
                            className="w-full h-full border-0"
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 3: FILES & ATTACHMENTS */}
              {activeTab === 'attachments' && (
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                    <div>
                      <h4 className="font-bold text-sm text-slate-900">
                        Letter Files &amp; Supporting Attachments
                      </h4>
                      <p className="text-xs text-slate-500">
                        Documents, scanned pages, and verification enclosures.
                      </p>
                    </div>
                    <div>
                      <input
                        ref={attachInputRef}
                        type="file"
                        multiple
                        accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                        className="hidden"
                        onChange={(e) => handleUploadNewAttachment(e.target.files)}
                      />
                      <button
                        type="button"
                        disabled={isAttaching}
                        onClick={() => attachInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition shadow-xs disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{isAttaching ? 'Attaching…' : 'Add Attachment'}</span>
                      </button>
                    </div>
                  </div>

                  {allFiles.length === 0 ? (
                    <div className="py-12 text-center space-y-2">
                      <Paperclip className="w-8 h-8 text-slate-300 mx-auto" />
                      <h5 className="font-bold text-xs text-slate-700">No Files on Record</h5>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {allFiles.map((file, idx) => (
                        <div
                          key={`${file.id}-${idx}`}
                          className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-50 transition flex flex-col justify-between space-y-3"
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs flex-shrink-0 ${
                                file.mime.includes('pdf')
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-blue-100 text-blue-700'
                              }`}
                            >
                              {file.mime.includes('pdf') ? 'PDF' : 'DOC'}
                            </div>
                            <div className="flex-1 min-w-0">
                              <h5 className="font-bold text-xs text-slate-900 truncate" title={file.name}>
                                {file.name}
                              </h5>
                              <span className="text-[11px] text-slate-500 font-medium">
                                {formatFileSize(file.size)} · {file.role}
                              </span>
                            </div>
                          </div>

                          {file.url && (
                            <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                              <a
                                href={file.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold text-xs transition"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Open</span>
                              </a>
                              <a
                                href={file.url}
                                download={file.name}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-xs"
                              >
                                <Download className="w-3 h-3" />
                                <span>Download</span>
                              </a>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: AUDIT TIMELINE */}
              {activeTab === 'timeline' && (
                <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h4 className="font-bold text-sm text-slate-900">Audit &amp; Tracking Timeline</h4>
                    <span className="text-xs text-slate-400 font-medium">
                      {timelineItems.length} Recorded Events
                    </span>
                  </div>
                  {timelineItems.length === 0 ? (
                    <p className="text-xs text-slate-400 italic py-6 text-center">
                      No timeline events recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {timelineItems.map((item, idx) => (
                        <div key={idx} className="flex items-start gap-4 text-xs">
                          <div className="w-7 h-7 rounded-full bg-emerald-700 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                            {idx + 1}
                          </div>
                          <div className="flex-1 space-y-0.5">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900 capitalize">{item.action}</span>
                              <span className="text-[10px] text-slate-400">{item.created_at}</span>
                            </div>
                            <p className="text-slate-600 text-[11px]">{item.notes || 'Recorded action'}</p>
                            <div className="text-[10px] text-slate-400 font-medium">
                              {item.actor_name} ({item.actor_role})
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: MINUTES & NOTES */}
              {activeTab === 'minutes' && (
                <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-6">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900">Internal Routing Minutes &amp; Instructions</h4>
                    <p className="text-xs text-slate-500">Official directives recorded for this correspondence.</p>
                  </div>

                  <div className="space-y-3">
                    {comments.length === 0 ? (
                      <p className="text-xs text-slate-400 italic py-4">
                        No minutes or notes recorded for this document.
                      </p>
                    ) : (
                      comments.map((comment) => (
                        <div key={comment.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                              {comment.comment_type}
                            </span>
                            <span className="text-[10px] text-slate-400">{comment.created_at}</span>
                          </div>
                          <p className="text-slate-800 text-xs font-medium leading-relaxed">
                            {comment.comment_text}
                          </p>
                          <div className="text-[10px] text-slate-500">
                            — {comment.author_name} ({comment.author_role})
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-200 space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Add Routing Minute / Directive
                    </label>
                    <textarea
                      rows={3}
                      value={minuteText}
                      onChange={(e) => setMinuteText(e.target.value)}
                      placeholder="Enter minute, instruction note, or revision remarks..."
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddMinute}
                      disabled={isCommentLoading || !minuteText.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition disabled:opacity-50 cursor-pointer"
                    >
                      {isCommentLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>{isCommentLoading ? 'Saving…' : 'Add Note'}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-t border-slate-200 bg-white flex-shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isWaitingTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isGenerated ? 'Download / Print PDF' : 'Print'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {statusFeedback && (
              <span className="text-xs font-medium text-rose-600">{statusFeedback}</span>
            )}

            {/* Real Backend Status Actions */}
            {letter?.api_status === 'send' &&
              currentUser?.id &&
              Number(letter.received_by ?? letter.recipient?.user_id) === Number(currentUser.id) && (
                <button
                  type="button"
                  disabled={isReceiving}
                  onClick={async () => {
                    setStatusFeedback('');
                    try {
                      await receiveLetterApi(letterId).unwrap();
                      toast.success('Letter marked as received.');
                    } catch (err) {
                      const msg = getApiError(err).message;
                      setStatusFeedback(msg);
                      toast.error(msg || 'Failed to mark letter as received.');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isReceiving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>{isReceiving ? 'Marking…' : 'Mark as Received'}</span>
                </button>
              )}

            {(letter?.api_status === 'received' || letter?.api_status === 'responded') && (
              <button
                type="button"
                disabled={isClosing}
                onClick={async () => {
                  setStatusFeedback('');
                  try {
                    await closeLetterApi({ letter_id: letterId }).unwrap();
                    toast.success('Letter closed successfully.');
                  } catch (err) {
                    const msg = getApiError(err).message;
                    setStatusFeedback(msg);
                    toast.error(msg || 'Failed to close letter.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isClosing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{isClosing ? 'Closing…' : 'Close Letter'}</span>
              </button>
            )}

            {letter?.api_status === 'closed' && (
              <button
                type="button"
                disabled={isArchiving}
                onClick={async () => {
                  setStatusFeedback('');
                  try {
                    await archiveLetterApi(letterId).unwrap();
                    toast.success('Letter moved to archive.');
                  } catch (err) {
                    const msg = getApiError(err).message;
                    setStatusFeedback(msg);
                    toast.error(msg || 'Failed to archive letter.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isArchiving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>{isArchiving ? 'Archiving…' : 'Archive Letter'}</span>
              </button>
            )}

            {letter?.api_status === 'archived' && (
              <button
                type="button"
                disabled={isUnarchiving}
                onClick={async () => {
                  setStatusFeedback('');
                  try {
                    await unarchiveLetterApi(letterId).unwrap();
                    toast.success('Letter restored from archive.');
                  } catch (err) {
                    const msg = getApiError(err).message;
                    setStatusFeedback(msg);
                    toast.error(msg || 'Failed to restore letter.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                {isUnarchiving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                <span>{isUnarchiving ? 'Restoring…' : 'Unarchive Letter'}</span>
              </button>
            )}

            {currentUser?.role === 'Department Head' &&
              letter?.approval_stage === 'Department Head Endorsement' && (
                <button
                  type="button"
                  onClick={() => handleAction('endorse_and_sign', 'Officially endorsed.')}
                  disabled={isActionLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  {isActionLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>{isActionLoading ? 'Signing…' : 'Approve & Sign'}</span>
                </button>
              )}

            {currentUser?.role === 'Directory Lead' &&
              letter?.approval_stage === 'Directory Lead Review' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleAction('return_for_revision', 'Returned for corrections.')}
                    disabled={isActionLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs transition border border-red-200 disabled:opacity-60 cursor-pointer"
                  >
                    {isActionLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    <span>Return</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction('approve_to_head', 'Approved and forwarded.')}
                    disabled={isActionLoading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-sm disabled:opacity-60 cursor-pointer"
                  >
                    {isActionLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>{isActionLoading ? 'Approving…' : 'Approve & Forward'}</span>
                  </button>
                </>
              )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold text-xs hover:bg-slate-50 transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
