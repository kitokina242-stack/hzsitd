'use client';

import { useEffect, useRef, useState } from 'react';
import { X, FileCheck, Printer } from 'lucide-react';
import type { TemplateData } from '../utils/letterTemplate';
import { LetterTemplateFrame } from './LetterTemplateFrame';

interface Props {
  open: boolean;
  onClose: () => void;
  templateKey: string | null;
  templateName?: string;
  data: TemplateData;
}

/**
 * Executive modal rendering the selected Cloudinary/backend HTML template populated
 * with the live draft values, Ethiopian date, stamp image, and signature image.
 */
export default function LetterPreviewModal({
  open,
  onClose,
  templateKey,
  templateName,
  data,
}: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [isWaiting, setIsWaiting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handlePrint = () => {
    const win = frameRef.current?.contentWindow;
    win?.focus();
    win?.print();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-3 sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="letter-preview-title"
        className="flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <FileCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="letter-preview-title"
                className="font-serif-executive text-base font-bold text-slate-900"
              >
                Official Letter Template Preview
              </h2>
              <p className="truncate text-xs text-slate-500">
                {templateName
                  ? `Active Template: ${templateName}`
                  : 'Standard Fallback Layout (no backend template chosen)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isWaiting}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Preview</span>
            </button>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 bg-slate-200/80">
          <LetterTemplateFrame
            templateKey={templateKey}
            data={data}
            title="Letter preview"
            frameRef={frameRef}
            onWaitingChange={setIsWaiting}
            fallbackNotice="Could not download the template HTML file from storage, so the standard fallback layout is displayed. Your selected template ID will still be attached on submission."
          />
        </div>

        <div className="border-t border-slate-200 bg-slate-50 px-6 py-2.5 text-[11px] text-slate-500 flex items-center justify-between">
          <span>Draft preview only — nothing has been transmitted yet.</span>
          <span className="font-mono text-slate-400">
            Tracking number will be assigned upon dispatch
          </span>
        </div>
      </div>
    </div>
  );
}
