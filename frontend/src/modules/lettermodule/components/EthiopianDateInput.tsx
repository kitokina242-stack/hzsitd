'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import {
  ETHIOPIAN_MONTHS,
  daysInEthiopianMonth,
  formatEthiopianDate,
  fromEthiopianDate,
  isoToEthiopian,
  toEthiopianDate,
} from '../utils/ethiopianDate';

interface Props {
  label: string;
  /** Gregorian "YYYY-MM-DD" stored in backend, or '' when using today's date. */
  value: string;
  onChange: (iso: string) => void;
  error?: string;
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

export default function EthiopianDateInput({ label, value, onChange, error }: Props) {
  const id = useId();
  const [parts, setParts] = useState<Parts>(() => partsFromIso(value));
  const [today, setToday] = useState<{ year: number; text: string } | null>(null);
  const lastEmitted = useRef(value);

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
    }
  }, [value]);

  const update = (patch: Partial<Parts>) => {
    const next = { ...parts, ...patch };
    if (next.y !== '' && next.m !== '' && next.d !== '') {
      next.d = Math.min(next.d, daysInEthiopianMonth(next.y, next.m));
    }
    setParts(next);

    const iso =
      next.y !== '' && next.m !== '' && next.d !== ''
        ? fromEthiopianDate(next.y, next.m, next.d)
        : '';
    lastEmitted.current = iso;
    onChange(iso);
  };

  const maxDay = parts.m === 13 ? (parts.y !== '' ? daysInEthiopianMonth(parts.y, 13) : 6) : 30;
  const years: number[] = [];
  if (today) for (let y = today.year + 1; y >= today.year - 10; y--) years.push(y);
  if (parts.y !== '' && !years.includes(parts.y)) years.push(parts.y);

  const toNumber = (v: string): number | '' => (v === '' ? '' : Number(v));
  const border = error ? 'border-rose-400' : 'border-slate-200';

  return (
    <fieldset aria-describedby={`${id}-help`}>
      <legend className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
        <Calendar className="w-3.5 h-3.5 text-emerald-700" />
        <span>{label}</span>
        <span className="text-[10px] font-normal text-slate-400">(Ethiopian Calendar · ዓ.ም)</span>
      </legend>

      <div className="grid grid-cols-[1fr_2fr_1.2fr] gap-2">
        <select
          aria-label="Day"
          value={parts.d}
          onChange={(e) => update({ d: toNumber(e.target.value) })}
          className={`${selectCls} ${border}`}
        >
          <option value="">ቀን (Day)</option>
          {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        <select
          aria-label="Month"
          value={parts.m}
          onChange={(e) => update({ m: toNumber(e.target.value) })}
          className={`${selectCls} ${border}`}
        >
          <option value="">ወር (Month)</option>
          {ETHIOPIAN_MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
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
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
            {formatEthiopianDate(value)} ({gregorianText(value)})
          </span>
        ) : today ? (
          `Leave blank to automatically date today: ${today.text}`
        ) : (
          'Leave blank to use today’s date'
        )}
      </p>
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </fieldset>
  );
}
