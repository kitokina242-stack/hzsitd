'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Check, ImageOff } from 'lucide-react';

export interface ImageOption {
  value: number;
  label: string;
  sublabel?: string;
  imageUrl?: string | null;
}

interface Props {
  label: string;
  icon?: React.ReactNode;
  value: number | '';
  onChange: (value: number | '') => void;
  options: ImageOption[];
  required?: boolean;
  showImages?: boolean;
  allowClear?: boolean;
  isLoading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  emptyText?: string;
  error?: string;
}

function Thumb({ src }: { src?: string | null }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400">
        <ImageOff className="w-4 h-4" />
      </span>
    );
  }
  return (
    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100/70 p-0.5 overflow-hidden shadow-2xs">
      {!loaded && (
        <span className="absolute inset-0 animate-pulse bg-slate-200/70" aria-hidden="true" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full object-contain transition-opacity duration-150 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </span>
  );
}

export default function ImageSelect({
  label,
  icon,
  value,
  onChange,
  options,
  required,
  showImages = true,
  allowClear,
  isLoading,
  disabled,
  placeholder = 'Select…',
  emptyText = 'Nothing available',
  error,
}: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = (v: number | '') => {
    onChange(v);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <span id={`${id}-label`} className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
        {icon}
        <span>
          {label}
          {required && ' *'}
        </span>
      </span>

      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label`}
        disabled={disabled || isLoading}
        onClick={() => setOpen((o) => !o)}
        className={`flex w-full items-center gap-2.5 rounded-xl border bg-slate-50/70 px-3 py-2 text-left text-xs focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 disabled:text-slate-400 transition cursor-pointer ${
          error ? 'border-rose-400' : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        {selected ? (
          <>
            {showImages && <Thumb src={selected.imageUrl} />}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-900">{selected.label}</span>
              {selected.sublabel && (
                <span className="block truncate text-[11px] text-slate-500">{selected.sublabel}</span>
              )}
            </span>
          </>
        ) : (
          <span className="flex-1 py-1.5 text-slate-400 font-medium">
            {isLoading ? 'Loading from server…' : placeholder}
          </span>
        )}
        <ChevronDown className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-labelledby={`${id}-label`}
          className="absolute z-30 mt-1.5 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl"
        >
          {allowClear && (
            <li role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={value === ''}
                onClick={() => pick('')}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs text-slate-600 hover:bg-slate-50 ${
                  value === '' ? 'bg-slate-50 font-semibold text-slate-900' : ''
                }`}
              >
                <span>None (Omit)</span>
                {value === '' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
              </button>
            </li>
          )}
          {options.length === 0 && (
            <li className="px-3 py-3 text-xs text-slate-500 italic">{emptyText}</li>
          )}
          {options.map((o) => {
            const active = o.value === value;
            return (
              <li key={o.value} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => pick(o.value)}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs hover:bg-emerald-50/70 transition ${
                    active ? 'bg-emerald-50' : ''
                  }`}
                >
                  {showImages && <Thumb src={o.imageUrl} />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-900">{o.label}</span>
                    {o.sublabel && (
                      <span className="block truncate text-[11px] text-slate-500">{o.sublabel}</span>
                    )}
                  </span>
                  {active && <Check className="w-4 h-4 shrink-0 text-emerald-600" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {error && <span className="mt-1 block text-xs text-rose-600 font-medium">{error}</span>}
    </div>
  );
}
