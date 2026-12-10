'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Send,
  Eye,
  FileText,
  Upload,
  Camera,
  PenTool,
  Stamp as StampIcon,
  LayoutTemplate,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Sparkles,
  RotateCcw,
  ExternalLink,
  Paperclip,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { getApiError, useLtrCreateLetterMutation } from '../services/letters.api';
import { useLetterLookups } from '../hooks/useLetterLookups';
import { useToast } from '@/components/ToastProvider';
import type {
  ApiLetter,
  FieldErrors,
  LetterFormValues,
  SourceType,
} from '../types/letter.types';
import EthiopianDateInput from './EthiopianDateInput';
import FileDropzone from './FileDropzone';
import ImageSelect from './ImageSelect';
import LetterPreviewModal from './LetterPreviewModal';
import RecipientSelect from './RecipientSelect';
import { ImageToTextModal } from './ImageToTextModal';
import { formatEthiopianDate } from '../utils/ethiopianDate';
import { textToHtml, todayIso, type TemplateData } from '../utils/letterTemplate';
import {
  MIN_HISTORICAL_LETTER_DATE_ISO,
  maxFutureDateIso,
  validateLetterDate,
  validateTextRange,
} from '@/utils/validation';

interface ComposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSubject?: string;
  initialBody?: string;
  onViewLetter?: (letterId: number) => void;
}

const PAGE_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const SCAN_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];
const ATTACHMENT_TYPES = PAGE_TYPES;

const SOURCES: {
  value: SourceType;
  title: string;
  text: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: 'generated',
    title: 'Write in the System',
    text: 'Draft with digital signature, stamp & template',
    icon: FileText,
  },
  {
    value: 'uploaded',
    title: 'Upload Files',
    text: 'Send signed PDF, Word, or image files',
    icon: Upload,
  },
  {
    value: 'scanned',
    title: 'Scanned Pages',
    text: 'Dispatch pages from a scanner or camera',
    icon: Camera,
  },
];

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 transition';

const emptyValues: LetterFormValues = {
  source_type: 'generated',
  subject: '',
  description: '',
  address: '',
  letter_content: '',
  letter_date: '',
  recipient: null,
  signature_id: '',
  stamp_id: '',
  template_id: '',
  capture_method: 'scanner',
};

export const ComposeModal: React.FC<ComposeModalProps> = ({
  isOpen,
  onClose,
  initialSubject = '',
  initialBody = '',
  onViewLetter,
}) => {
  const [values, setValues] = useState<LetterFormValues>(emptyValues);
  const [pages, setPages] = useState<File[]>([]);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isDatePartial, setIsDatePartial] = useState(false);
  const [formError, setFormError] = useState('');
  const [sent, setSent] = useState<ApiLetter | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const toast = useToast();
  const lookups = useLetterLookups(!isOpen);
  const [createLetter, { isLoading: isSending }] = useLtrCreateLetterMutation();

  useEffect(() => {
    if (isOpen) {
      setValues({
        ...emptyValues,
        subject: initialSubject || '',
        letter_content: initialBody || '',
      });
      setPages([]);
      setAttachments([]);
      setErrors({});
      setIsDatePartial(false);
      setFormError('');
      setSent(null);
      setPreviewOpen(false);
      setScannerOpen(false);
    }
  }, [isOpen, initialSubject, initialBody]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !previewOpen && !scannerOpen) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, previewOpen, scannerOpen, onClose]);

  if (!isOpen) return null;

  const isGenerated = values.source_type === 'generated';
  const selectedTemplate = lookups.templates.find(
    (t) => t.template_id === values.template_id
  );

  const buildPreviewData = (): TemplateData => {
    const v = values;
    const letterDate = v.letter_date || todayIso();
    return {
      tracking_number: `LTR-${new Date().getFullYear()}-XXXXXX`,
      letter_date: letterDate,
      letter_date_et: formatEthiopianDate(letterDate),
      address: v.address.trim(),
      subject: v.subject.trim(),
      body: textToHtml(v.letter_content),
      owning_directory_name: lookups.senderDirectoryName,
      received_directory_name: v.recipient?.directory_name ?? '',
      received_by_name: v.recipient?.full_name ?? '',
      received_username: v.recipient?.full_name ?? '',
      sender_name: lookups.senderName,
      sender_title: lookups.senderTitle,
      signature_image:
        lookups.signatures.find((x) => x.signature_id === v.signature_id)
          ?.signature_image_url ?? '',
      stamp_image:
        lookups.stamps.find((x) => x.stamp_id === v.stamp_id)?.stamp_image_url ?? '',
    };
  };

  const set = <K extends keyof LetterFormValues>(key: K, value: LetterFormValues[K]) => {
    setValues((s) => ({ ...s, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const changeSource = (source: SourceType) => {
    setValues((s) => ({ ...s, source_type: source }));
    setErrors({});
    if (source === 'generated') setPages([]);
  };

  const validate = (): FieldErrors => {
    const e: FieldErrors = {};
    const v = values;

    const subjectErr = validateTextRange(v.subject, {
      label: 'Subject',
      required: true,
      min: 3,
      max: 255,
    });
    if (subjectErr) e.subject = subjectErr;

    const dateErr = validateLetterDate(v.letter_date, {
      minIso: isGenerated ? todayIso() : MIN_HISTORICAL_LETTER_DATE_ISO,
      maxIso: maxFutureDateIso(1),
      isPartial: isDatePartial,
    });
    if (dateErr) e.letter_date = dateErr;

    const descErr = validateTextRange(v.description, {
      label: 'Description',
      required: false,
      min: 0,
      max: 1000,
    });
    if (descErr) e.description = descErr;

    const addrErr = validateTextRange(v.address, {
      label: 'Address',
      required: false,
      min: 0,
      max: 255,
    });
    if (addrErr) e.address = addrErr;

    if (!v.recipient) {
      e.recipient = 'Choose who receives the letter';
    } else if (
      !lookups.recipients.some(
        (r) =>
          Number(r.user_id) === Number(v.recipient!.user_id) &&
          Number(r.directory_id) === Number(v.recipient!.directory_id)
      )
    ) {
      e.recipient = 'Selected recipient is not allowed under your role routing policy.';
    }

    if (isGenerated) {
      if (
        v.signature_id === '' ||
        !lookups.signatures.some((s) => Number(s.signature_id) === Number(v.signature_id))
      ) {
        e.signature_id = 'Choose a valid active signature';
      }
      if (
        v.stamp_id === '' ||
        !lookups.stamps.some((s) => Number(s.stamp_id) === Number(v.stamp_id))
      ) {
        e.stamp_id = 'Choose a valid active official stamp';
      }
      const bodyErr = validateTextRange(v.letter_content, {
        label: 'Letter text',
        required: true,
        min: 3,
        max: 50000,
      });
      if (bodyErr) e.letter_content = bodyErr;
    } else if (pages.length === 0) {
      e.files = 'Add at least one file';
    }
    return e;
  };

  const buildFormData = (): FormData => {
    const v = values;
    const fd = new FormData();
    fd.append('subject', v.subject.trim());
    fd.append('source_type', v.source_type);
    fd.append('received_directory_id', String(v.recipient!.directory_id));
    fd.append('received_by', String(v.recipient!.user_id));

    if (v.description.trim()) fd.append('description', v.description.trim());
    if (v.address.trim()) fd.append('address', v.address.trim());
    fd.append('letter_date', v.letter_date || todayIso());

    if (isGenerated) {
      fd.append('letter_content', textToHtml(v.letter_content));
      fd.append('signature_id', String(v.signature_id));
      if (v.stamp_id !== '') fd.append('stamp_id', String(v.stamp_id));
      if (v.template_id !== '') fd.append('template_id', String(v.template_id));
    } else {
      fd.append('capture_method', v.source_type === 'scanned' ? v.capture_method : 'upload');
      pages.forEach((f) => fd.append('files', f));
    }
    attachments.forEach((f) => fd.append('attachments', f));
    return fd;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length > 0) {
      setFormError('Please fix the highlighted fields and try again.');
      return;
    }

    try {
      const created = await createLetter(buildFormData()).unwrap();
      setSent(created);
      toast.success(
        `Letter ${created.tracking_number || ''} sent successfully.`,
        'Letter Dispatched'
      );
    } catch (err) {
      const apiError = getApiError(err);
      const fromServer: FieldErrors = {};
      apiError.details.forEach((d) => {
        fromServer[d.field === 'received_by' ? 'recipient' : d.field] = d.message;
      });
      setErrors(fromServer);
      setFormError(apiError.message);
      toast.error(apiError.message || 'Could not send letter.');
    }
  };

  const handleReset = () => {
    setValues(emptyValues);
    setPages([]);
    setAttachments([]);
    setErrors({});
    setIsDatePartial(false);
    setFormError('');
    setSent(null);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
          onClick={onClose}
        />

        {/* Modal Card */}
        <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 flex flex-col max-h-[92vh]">
          {/* Executive Header */}
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-serif-executive text-lg font-bold text-slate-900 leading-tight">
                  Compose Official Correspondence
                </h2>
                <p className="text-[11px] text-slate-500">
                  {lookups.senderName
                    ? `Sending as ${lookups.senderName}${lookups.senderDirectoryName ? ` · ${lookups.senderDirectoryName}` : ''}`
                    : 'Hadiya Zone Innovation and Technology Department'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          {sent ? (
            <div className="p-8 sm:p-10 flex-1 overflow-y-auto flex flex-col items-center justify-center text-center bg-slate-50/40">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 border border-emerald-200 text-emerald-700 flex items-center justify-center mb-4 shadow-xs">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="font-serif-executive text-xl font-bold text-slate-900">
                Official Letter Dispatched
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md">
                Your correspondence has been recorded on the server ledger and routed to the designated recipient.
              </p>

              <div className="mt-5 px-5 py-3 rounded-xl bg-white border border-emerald-200 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Assigned Tracking Number
                </div>
                <div className="font-mono text-base font-bold text-emerald-800 mt-0.5">
                  {sent.tracking_number}
                </div>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                {onViewLetter && sent.letter_id && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = sent.letter_id;
                      onClose();
                      onViewLetter(id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View Letter Document</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Write Another Letter</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-500 transition cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form
              id="hzsitd-compose-form"
              onSubmit={handleSubmit}
              noValidate
              className="flex-1 overflow-y-auto p-6 space-y-5 bg-slate-50/50"
            >
              {lookups.error && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{lookups.error}</span>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{formError}</span>
                </div>
              )}

              {/* 1. Letter Source Mode */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  1. How Do You Want to Create the Letter?
                </h3>
                <fieldset>
                  <legend className="sr-only">Letter source</legend>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {SOURCES.map((s) => {
                      const Icon = s.icon;
                      const active = values.source_type === s.value;
                      return (
                        <label
                          key={s.value}
                          className={`flex items-start gap-2.5 cursor-pointer rounded-xl border p-3.5 transition ${
                            active
                              ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-600/15'
                              : 'border-slate-200 bg-white hover:border-emerald-400'
                          }`}
                        >
                          <input
                            type="radio"
                            name="source_type"
                            value={s.value}
                            checked={active}
                            onChange={() => changeSource(s.value)}
                            className="sr-only"
                          />
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="block text-xs font-bold text-slate-900">
                              {s.title}
                            </span>
                            <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                              {s.text}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </section>

              {/* 2. Letter Details */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  2. Letter Details
                </h3>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Subject *
                  </label>
                  <input
                    className={`${inputCls} ${errors.subject ? 'border-rose-400' : ''}`}
                    value={values.subject}
                    maxLength={255}
                    placeholder="Enter concise official letter subject (ጉዳዩ)..."
                    onChange={(e) => set('subject', e.target.value)}
                  />
                  {errors.subject && (
                    <span className="mt-1 block text-xs text-rose-600 font-medium">
                      {errors.subject}
                    </span>
                  )}
                </div>

                <EthiopianDateInput
                  label="Date on the Letter"
                  value={values.letter_date}
                  onChange={(iso) => set('letter_date', iso)}
                  minIso={isGenerated ? todayIso() : MIN_HISTORICAL_LETTER_DATE_ISO}
                  maxIso={maxFutureDateIso(1)}
                  rangeHint={isGenerated ? 'Today or future date only' : '2020 onward'}
                  onPartialChange={setIsDatePartial}
                  error={errors.letter_date}
                />

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Description
                    <span className="text-[10px] font-normal text-slate-400 ml-1">(Optional summary)</span>
                  </label>
                  <textarea
                    className={`${inputCls} ${errors.description ? 'border-rose-400' : ''}`}
                    rows={2}
                    maxLength={1000}
                    value={values.description}
                    placeholder="Short administrative summary for tracking and search..."
                    onChange={(e) => set('description', e.target.value)}
                  />
                  {errors.description && (
                    <span className="mt-1 block text-xs text-rose-600 font-medium">
                      {errors.description}
                    </span>
                  )}
                </div>
              </section>

              {/* 3. Recipient & Address */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  3. Recipient &amp; Destination
                </h3>

                <RecipientSelect
                  value={values.recipient}
                  onChange={(r) => set('recipient', r)}
                  options={lookups.recipients}
                  isLoading={lookups.isLoadingRecipients}
                  error={errors.recipient}
                  loadError={lookups.recipientError}
                  helperText={lookups.routingPolicyHint}
                />

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Address (አድራሻ)</span>
                  </label>
                  <input
                    className={`${inputCls} ${errors.address ? 'border-rose-400' : ''}`}
                    value={values.address}
                    maxLength={255}
                    placeholder="e.g. Hossana / Addis Ababa — printed on the official letter"
                    onChange={(e) => set('address', e.target.value)}
                  />
                  <span className="mt-1 block text-[11px] text-slate-400">
                    City or sub-city of the receiving office (optional).
                  </span>
                  {errors.address && (
                    <span className="mt-1 block text-xs text-rose-600 font-medium">
                      {errors.address}
                    </span>
                  )}
                </div>
              </section>

              {/* 4. Signature, Stamp & Template (generated mode only) */}
              {isGenerated && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      4. Signature, Stamp &amp; Template
                    </h3>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      Live Server Assets
                    </span>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <ImageSelect
                      label="Signature"
                      icon={<PenTool className="w-3.5 h-3.5 text-emerald-700" />}
                      required
                      value={values.signature_id}
                      onChange={(v) => set('signature_id', v)}
                      isLoading={lookups.isLoadingBase}
                      placeholder="Choose your active signature"
                      emptyText="No active signature on your account. Register one in Signatures."
                      error={errors.signature_id}
                      options={lookups.signatures.map((s) => ({
                        value: s.signature_id,
                        label: s.signature_reference || `Signature #${s.signature_id}`,
                        sublabel: s.signature_type.replace(/_/g, ' '),
                        imageUrl: s.signature_image_url,
                      }))}
                    />

                    <ImageSelect
                      label="Official Stamp"
                      icon={<StampIcon className="w-3.5 h-3.5 text-emerald-700" />}
                      required
                      value={values.stamp_id}
                      onChange={(v) => set('stamp_id', v)}
                      isLoading={lookups.isLoadingBase}
                      placeholder="Choose official stamp"
                      emptyText="No active departmental stamp available. Register one in Stamps."
                      error={errors.stamp_id}
                      options={lookups.stamps.map((s) => ({
                        value: s.stamp_id,
                        label: s.stamp_name,
                        sublabel: s.directory_id ? `Directory #${s.directory_id}` : 'Global Seal',
                        imageUrl: s.stamp_image_url,
                      }))}
                    />
                  </div>

                  <ImageSelect
                    label="Letter Template"
                    icon={<LayoutTemplate className="w-3.5 h-3.5 text-emerald-700" />}
                    allowClear
                    showImages={false}
                    value={values.template_id}
                    onChange={(v) => set('template_id', v)}
                    isLoading={lookups.isLoadingBase}
                    placeholder="No template (Standard plain layout)"
                    emptyText="No active template available"
                    options={lookups.templates.map((t) => ({
                      value: t.template_id,
                      label: t.template_name,
                      sublabel: t.description ?? undefined,
                    }))}
                  />
                </section>
              )}

              {/* 5. Content OR Uploaded/Scanned Pages */}
              {isGenerated ? (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        5. Letter Text *
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Separate paragraphs with a blank line.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/40 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Scan Paper Letter (OCR)</span>
                    </button>
                  </div>

                  <textarea
                    className={`${inputCls} leading-relaxed font-serif-executive text-sm ${
                      errors.letter_content ? 'border-rose-400' : ''
                    }`}
                    rows={10}
                    value={values.letter_content}
                    placeholder="Write the official body of the letter here..."
                    onChange={(e) => set('letter_content', e.target.value)}
                  />
                  {errors.letter_content && (
                    <span className="block text-xs text-rose-600 font-medium">
                      {errors.letter_content}
                    </span>
                  )}
                </section>
              ) : (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      4. {values.source_type === 'scanned' ? 'Scanned Pages *' : 'Letter Files *'}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      This physical document is already signed and stamped, so digital signature, stamp, and template are omitted.
                    </p>
                  </div>

                  {values.source_type === 'scanned' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Captured With
                      </label>
                      <select
                        className={inputCls}
                        value={values.capture_method}
                        onChange={(e) =>
                          set('capture_method', e.target.value as 'scanner' | 'camera')
                        }
                      >
                        <option value="scanner">Office Scanner</option>
                        <option value="camera">Mobile / Document Camera</option>
                      </select>
                    </div>
                  )}

                  <FileDropzone
                    label={values.source_type === 'scanned' ? 'Scanned Pages' : 'Letter Files'}
                    required
                    numbered
                    files={pages}
                    onChange={(f) => {
                      setPages(f);
                      setErrors((x) => ({ ...x, files: undefined }));
                    }}
                    accept={values.source_type === 'scanned' ? SCAN_TYPES : PAGE_TYPES}
                    hint="Pages are stored and ordered exactly as numbered above."
                    error={errors.files}
                  />
                </section>
              )}

              {/* 6. Supporting Attachments */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>{isGenerated ? '6.' : '5.'} Supporting Attachments</span>
                </h3>
                <FileDropzone
                  label="Supporting Documents"
                  files={attachments}
                  onChange={setAttachments}
                  accept={ATTACHMENT_TYPES}
                  hint="Optional enclosures dispatched together with the letter."
                />
              </section>
            </form>
          )}

          {/* Modal Footer */}
          {!sent && (
            <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Form</span>
              </button>

              <div className="flex items-center gap-2.5">
                {isGenerated && (
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    disabled={!values.subject.trim() && !values.letter_content.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/40 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-45 transition cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview Template</span>
                  </button>
                )}

                <button
                  type="submit"
                  form="hzsitd-compose-form"
                  disabled={isSending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-5 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-60 transition cursor-pointer"
                >
                  {isSending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{isSending ? 'Sending…' : 'Send Official Letter'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live HTML Template Preview */}
      {isGenerated && (
        <LetterPreviewModal
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          templateKey={selectedTemplate?.template_storage_key ?? null}
          templateName={selectedTemplate?.template_name}
          data={buildPreviewData()}
        />
      )}

      {/* Existing Amharic & English OCR Scanner */}
      {isGenerated && (
        <ImageToTextModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onInsertBody={(text, mode) =>
            set(
              'letter_content',
              mode === 'replace'
                ? text
                : [values.letter_content, text].filter(Boolean).join('\n\n')
            )
          }
          onInsertSubject={(text) => set('subject', text.slice(0, 255))}
        />
      )}
    </>
  );
};
