'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Calendar, RotateCcw } from 'lucide-react';
import {
  ETHIOPIAN_MONTHS,
  daysInEthiopianMonth,
  formatEthiopianDate,
  fromEthiopianDate,
  isoToEthiopian,
  toEthiopianDate,
} from '../utils/ethiopianDate';
import {
  MIN_HISTORICAL_LETTER_DATE_ISO,
  maxFutureDateIso,
  validateLetterDate,
} from '@/utils/validation';

interface Props {
  label: string;
  /** Gregorian "YYYY-MM-DD" stored in backend, or '' when using today's date. */
  value: string;
  onChange: (iso: string) => void;
  error?: string;
  /** Earliest allowed Gregorian ISO date (defaults to 2020-01-01). */
  minIso?: string;
  /** Latest allowed Gregorian ISO date (defaults to 1 year from today). */
  maxIso?: string;
  /** Helper note explaining allowed date range. */
  rangeHint?: string;
  /** Notifies parent when the user filled only 1 or 2 of Day/Month/Year. */
  onPartialChange?: (isPartial: boolean) => void;
}

type Parts = { y: number | ''; m: number | ''; d: number | '' };
const EMPTY: Parts = { y: '', m: '', d: '' };

const partsFromIso = (iso: string): Parts => {
  const et = isoToEthiopian(iso);
  return et ? { y: et.year, m: et.month, d: et.day } : EMPTY;
};

const selectCls =
  'w-full rounded-xl border bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 transition';

const gregorianText = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export default function EthiopianDateInput({
  label,
  value,
  onChange,
  error,
  minIso = MIN_HISTORICAL_LETTER_DATE_ISO,
  maxIso,
  rangeHint,
  onPartialChange,
}: Props) {
  const id = useId();
  const [parts, setParts] = useState<Parts>(() => partsFromIso(value));
  const [today, setToday] = useState<{ year: number; text: string } | null>(null);
  const lastEmitted = useRef(value);

  const effectiveMinIso = minIso < MIN_HISTORICAL_LETTER_DATE_ISO ? MIN_HISTORICAL_LETTER_DATE_ISO : minIso;
  const effectiveMaxIso = useMemo(() => maxIso || maxFutureDateIso(1), [maxIso]);

  useEffect(() => {
    const now = new Date();
    setToday({
      year: toEthiopianDate(now.getFullYear(), now.getMonth() + 1, now.getDate()).year,
      text: formatEthiopianDate(now),
    });
  }, []);

  useEffect(() => {
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      setParts(partsFromIso(value));
      onPartialChange?.(false);
    }
  }, [value, onPartialChange]);

  const update = (patch: Partial<Parts>) => {
    const next = { ...parts, ...patch };
    if (next.y !== '' && next.m !== '' && next.d !== '') {
      next.d = Math.min(next.d, daysInEthiopianMonth(next.y, next.m));
    }
    setParts(next);

    const filledCount = [next.y, next.m, next.d].filter((x) => x !== '').length;
    const partial = filledCount > 0 && filledCount < 3;
    onPartialChange?.(partial);

    const iso =
      next.y !== '' && next.m !== '' && next.d !== ''
        ? fromEthiopianDate(next.y, next.m, next.d)
        : '';
    lastEmitted.current = iso;
    onChange(iso);
  };

  const clearParts = () => {
    setParts(EMPTY);
    onPartialChange?.(false);
    lastEmitted.current = '';
    onChange('');
  };

  const filledCount = [parts.y, parts.m, parts.d].filter((x) => x !== '').length;
  const isPartial = filledCount > 0 && filledCount < 3;

  const liveBoundsError = useMemo(() => {
    if (!value) return null;
    return validateLetterDate(value, {
      minIso: effectiveMinIso,
      maxIso: effectiveMaxIso,
    });
  }, [value, effectiveMinIso, effectiveMaxIso]);

  const displayError = error || liveBoundsError || '';
  const maxDay = parts.m === 13 ? (parts.y !== '' ? daysInEthiopianMonth(parts.y, 13) : 6) : 30;

  const years = useMemo(() => {
    const minEtYear = isoToEthiopian(effectiveMinIso)?.year ?? (today?.year ?? 2019);
    const maxEtYear = isoToEthiopian(effectiveMaxIso)?.year ?? minEtYear + 1;
    const startYear = Math.max(maxEtYear, minEtYear);
    const list: number[] = [];
    for (let y = startYear; y >= minEtYear; y--) list.push(y);
    return list;
  }, [effectiveMinIso, effectiveMaxIso, today]);

  const isDateInBounds = (y: number, m: number, d: number): boolean => {
    const iso = fromEthiopianDate(y, m, d);
    return iso >= effectiveMinIso && iso <= effectiveMaxIso;
  };

  const isMonthValid = (m: number): boolean => {
    if (parts.y === '') return true;
    const monthStart = fromEthiopianDate(parts.y, m, 1);
    const monthEnd = fromEthiopianDate(parts.y, m, daysInEthiopianMonth(parts.y, m));
    return monthEnd >= effectiveMinIso && monthStart <= effectiveMaxIso;
  };

  const toNumber = (v: string): number | '' => (v === '' ? '' : Number(v));
  const border = displayError ? 'border-rose-400' : 'border-slate-200';

  return (
    <fieldset aria-describedby={`${id}-help`}>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <legend className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <Calendar className="w-3.5 h-3.5 text-emerald-700" />
          <span>{label}</span>
          <span className="text-[10px] font-normal text-slate-400">(Ethiopian Calendar · ዓ.ም)</span>
        </legend>
        {filledCount > 0 && (
          <button
            type="button"
            onClick={clearParts}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-emerald-700 transition cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Clear (Use Today)</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-[1fr_2fr_1.2fr] gap-2">
        <select
          aria-label="Day"
          value={parts.d}
          onChange={(e) => update({ d: toNumber(e.target.value) })}
          className={`${selectCls} ${border}`}
        >
          <option value="">ቀን (Day)</option>
          {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => {
            const disabled =
              parts.y !== '' && parts.m !== '' ? !isDateInBounds(parts.y, parts.m, d) : false;
            return (
              <option key={d} value={d} disabled={disabled}>
                {d}
              </option>
            );
          })}
        </select>

        <select
          aria-label="Month"
          value={parts.m}
          onChange={(e) => update({ m: toNumber(e.target.value) })}
          className={`${selectCls} ${border}`}
        >
          <option value="">ወር (Month)</option>
          {ETHIOPIAN_MONTHS.map((name, i) => {
            const m = i + 1;
            const disabled = !isMonthValid(m);
            return (
              <option key={name} value={m} disabled={disabled}>
                {name}
              </option>
            );
          })}
        </select>

        <select
          aria-label="Year (E.C.)"
          value={parts.y}
          onChange={(e) => update({ y: toNumber(e.target.value) })}
          className={`${selectCls} ${border}`}
        >
          <option value="">ዓ.ም (Year)</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>

      <p id={`${id}-help`} className="mt-1.5 text-[11px] text-slate-500">
        {value ? (
          <span
            className={`inline-flex items-center gap-1.5 font-medium px-2 py-0.5 rounded-md border ${
              displayError
                ? 'text-rose-700 bg-rose-50 border-rose-200'
                : 'text-emerald-800 bg-emerald-50 border-emerald-200'
            }`}
          >
            {formatEthiopianDate(value)} ({gregorianText(value)})
          </span>
        ) : isPartial ? (
          <span className="text-amber-700 font-medium">
            Complete Day, Month, and Year — or click Clear to use today’s date.
          </span>
        ) : today ? (
          `Leave blank to automatically date today: ${today.text}${rangeHint ? ` · ${rangeHint}` : ''}`
        ) : (
          'Leave blank to use today’s date'
        )}
      </p>
      {displayError && <p className="mt-1 text-xs text-rose-600 font-medium">{displayError}</p>}
    </fieldset>
  );
}
