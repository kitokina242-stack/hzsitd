'use client';

import { useId, useState } from 'react';
import { Upload, ArrowUp, ArrowDown, Trash2, FileText } from 'lucide-react';

interface Props {
  label: string;
  files: File[];
  onChange: (files: File[]) => void;
  accept: string[];
  required?: boolean;
  maxFiles?: number;
  maxMb?: number;
  numbered?: boolean;
  hint?: string;
  error?: string;
}

const formatBytes = (n: number) =>
  n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

const TYPE_NAMES: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word (.docx)',
};

export default function FileDropzone({
  label,
  files,
  onChange,
  accept,
  required,
  maxFiles = 20,
  maxMb = 10,
  numbered,
  hint,
  error,
}: Props) {
  const id = useId();
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState('');

  const addFiles = (incoming: FileList | File[]) => {
    const accepted: File[] = [];
    const rejected: string[] = [];

    const acceptedExts = accept.flatMap((t) => {
      if (t === 'application/pdf') return ['.pdf'];
      if (t === 'image/png') return ['.png'];
      if (t === 'image/jpeg') return ['.jpg', '.jpeg'];
      if (t === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        return ['.docx'];
      }
      return [];
    });

    for (const f of Array.from(incoming)) {
      const lowerName = f.name.toLowerCase();
      const mimeMatches = f.type ? accept.includes(f.type) : false;
      const extMatches =
        acceptedExts.length === 0 || acceptedExts.some((ext) => lowerName.endsWith(ext));

      if (f.size <= 0) rejected.push(`${f.name}: empty file (0 bytes)`);
      else if ((f.type && !mimeMatches) || (!f.type && !extMatches)) {
        rejected.push(`${f.name}: unsupported type`);
      } else if (f.size > maxMb * 1024 * 1024) {
        rejected.push(`${f.name}: exceeds ${maxMb} MB`);
      } else accepted.push(f);
    }

    const merged = [...files, ...accepted];
    if (merged.length > maxFiles) {
      rejected.push(`Maximum ${maxFiles} files allowed; extra files were omitted.`);
    }
    setProblem(rejected.join(' · '));
    onChange(merged.slice(0, maxFiles));
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= files.length) return;
    const next = [...files];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  const remove = (i: number) => onChange(files.filter((_, idx) => idx !== i));

  return (
    <div>
      <span className="block text-xs font-bold text-slate-700 mb-1.5">
        {label}
        {required && ' *'}
      </span>

      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${
          dragging
            ? 'border-emerald-600 bg-emerald-50/70'
            : error
            ? 'border-rose-400 bg-rose-50/20'
            : 'border-slate-300 bg-slate-50/60 hover:border-emerald-500 hover:bg-emerald-50/30'
        }`}
      >
        <div className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-emerald-700 shadow-2xs mb-2">
          <Upload className="w-4 h-4" />
        </div>
        <span className="text-xs font-semibold text-slate-800">
          Drop files here or <span className="text-emerald-700 underline">browse computer</span>
        </span>
        <span className="mt-1 text-[11px] text-slate-500">
          {accept.map((t) => TYPE_NAMES[t] ?? t).join(', ')} · Up to {maxMb} MB each · Max {maxFiles} files
        </span>
        <input
          id={id}
          type="file"
          multiple
          accept={accept.join(',')}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </label>

      {hint && <p className="mt-1.5 text-[11px] text-slate-500">{hint}</p>}
      {problem && <p className="mt-1 text-xs text-amber-700 font-medium">{problem}</p>}
      {error && <p className="mt-1 text-xs text-rose-600 font-medium">{error}</p>}

      {files.length > 0 && (
        <ul className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
          {files.map((f, i) => (
            <li
              key={`${f.name}-${f.size}-${i}`}
              className="flex items-center gap-3 px-3 py-2 text-xs hover:bg-slate-50/60 transition"
            >
              {numbered ? (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800 shrink-0">
                  Page {i + 1}
                </span>
              ) : (
                <FileText className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-slate-900">{f.name}</span>
                <span className="block text-[10px] text-slate-500">{formatBytes(f.size)}</span>
              </span>
              {numbered && files.length > 1 && (
                <span className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => move(i, i - 1)}
                    disabled={i === 0}
                    aria-label={`Move ${f.name} up`}
                    className="p-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 transition"
                    title="Move page up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, i + 1)}
                    disabled={i === files.length - 1}
                    aria-label={`Move ${f.name} down`}
                    className="p-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 transition"
                    title="Move page down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={`Remove ${f.name}`}
                className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 transition"
                title="Remove file"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
