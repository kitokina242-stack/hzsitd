'use client';

import { useId } from 'react';
import { UserCheck } from 'lucide-react';
import type { Recipient, RecipientGroup } from '../types/letter.types';

interface Props {
  value: Recipient | null;
  onChange: (recipient: Recipient | null) => void;
  options: Recipient[];
  isLoading?: boolean;
  error?: string;
  loadError?: string;
  helperText?: string;
}

const GROUPS: { key: RecipientGroup; label: string }[] = [
  { key: 'department', label: 'My Directorate Staff' },
  { key: 'director', label: 'Other Directorate Heads' },
  { key: 'admin', label: 'System Administrators' },
  { key: 'other', label: 'Other Directorate Staff' },
];

const selectCls =
  'w-full rounded-xl border bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 disabled:text-slate-400 transition';

const keyOf = (r: Recipient) => `${r.user_id}:${r.directory_id}`;

function makeLabel(options: Recipient[]) {
  const count = new Map<string, number>();
  for (const o of options) count.set(o.full_name, (count.get(o.full_name) ?? 0) + 1);
  return (r: Recipient) =>
    (count.get(r.full_name) ?? 0) > 1
      ? `${r.full_name} — ${r.role_name} (${r.directory_name})`
      : `${r.full_name} — ${r.role_name} · ${r.directory_name}`;
}

export default function RecipientSelect({
  value,
  onChange,
  options,
  isLoading,
  error,
  loadError,
  helperText,
}: Props) {
  const id = useId();
  const labelOf = makeLabel(options);

  const groups = GROUPS.map((g) => ({
    ...g,
    rows: options.filter((o) => o.group === g.key),
  })).filter((g) => g.rows.length > 0);

  const showHeadings = groups.length > 1;

  const renderOption = (r: Recipient) => (
    <option key={keyOf(r)} value={keyOf(r)}>
      {labelOf(r)}
    </option>
  );

  const isEmpty = !isLoading && !loadError && options.length === 0;

  return (
    <div>
      <label htmlFor={id} className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
        <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
        <span>Send To *</span>
      </label>
      <select
        id={id}
        value={value ? keyOf(value) : ''}
        disabled={isLoading}
        aria-invalid={!!error}
        aria-describedby={error || loadError || isEmpty ? `${id}-help` : undefined}
        onChange={(e) => onChange(options.find((o) => keyOf(o) === e.target.value) ?? null)}
        className={`${selectCls} ${error ? 'border-rose-400' : 'border-slate-200'}`}
      >
        <option value="">{isLoading ? 'Loading authorized recipients…' : 'Choose designated recipient'}</option>
        {showHeadings
          ? groups.map((g) => (
              <optgroup key={g.key} label={g.label}>
                {g.rows.map(renderOption)}
              </optgroup>
            ))
          : groups.flatMap((g) => g.rows).map(renderOption)}
      </select>

      <div id={`${id}-help`}>
        {error && <span className="mt-1 block text-xs text-rose-600 font-medium">{error}</span>}
        {!error && loadError && <span className="mt-1 block text-xs text-rose-600">{loadError}</span>}
        {!error && !loadError && helperText && options.length > 0 && (
          <span className="mt-1 block text-[11px] text-slate-500">{helperText}</span>
        )}
        {isEmpty && (
          <span className="mt-1 block text-[11px] text-slate-500">
            No allowed recipients found for your role and directorate.
          </span>
        )}
      </div>
    </div>
  );
}
