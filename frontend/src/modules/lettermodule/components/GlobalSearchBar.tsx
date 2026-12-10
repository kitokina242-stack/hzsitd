'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  FileText,
  Loader2,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { Directory, UserRole } from '@/types/auth';
import { useGetLettersQuery } from '../services/letterApi';
import { useLtrGetRecipientsQuery } from '../services/letters.api';
import { useGetAdminUsersListQuery } from '@/modules/users/services/userManagementApi';
import { useGetDirectoryUsersQuery } from '@/modules/directories/services/directoryApi';
import { filterRecipientsByRoleAndDirectory } from '../hooks/useLetterLookups';

interface GlobalSearchBarProps {
  activeRole: UserRole;
  ownDirectoryId?: number | null;
  currentUserId?: number | null;
  accessibleDirectories: Directory[];
  onSelectLetter: (letterId: number) => void;
  onSelectDirectory: (directoryId: number) => void;
  onSelectStaff?: (queryOrName: string) => void;
}

type SuggestionItem =
  | {
      kind: 'letter';
      id: string;
      letterId: number;
      title: string;
      subtitle: string;
      badge: string;
    }
  | {
      kind: 'staff';
      id: string;
      name: string;
      subtitle: string;
      badge: string;
    }
  | {
      kind: 'directory';
      id: string;
      directoryId: number;
      title: string;
      subtitle: string;
      badge: string;
    };

function HighlightText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const idx = lower.indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-emerald-100 text-emerald-900 rounded px-0.5 font-semibold">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export const GlobalSearchBar: React.FC<GlobalSearchBarProps> = ({
  activeRole,
  ownDirectoryId,
  currentUserId,
  accessibleDirectories,
  onSelectLetter,
  onSelectDirectory,
  onSelectStaff,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  // Dismiss dropdown when clicking outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const trimmed = debouncedQuery.trim();
  const hasQuery = trimmed.length >= 1;
  const isOrgWide = activeRole === 'System Admin' || activeRole === 'Department Head';

  const { data: lettersResp, isFetching: isFetchingLetters } = useGetLettersQuery(
    { search: trimmed, limit: 6 },
    { skip: !hasQuery }
  );

  const { data: adminUsersResp, isFetching: isFetchingAdminUsers } = useGetAdminUsersListQuery(
    { q: trimmed },
    { skip: !hasQuery || !isOrgWide }
  );

  const { data: dirUsersResp, isFetching: isFetchingDirUsers } = useGetDirectoryUsersQuery(
    { id: Number(ownDirectoryId), q: trimmed },
    { skip: !hasQuery || isOrgWide || !ownDirectoryId }
  );

  const { data: recipientsResp, isFetching: isFetchingRecipients } = useLtrGetRecipientsQuery(
    trimmed,
    { skip: !hasQuery }
  );

  const isSearching =
    hasQuery &&
    (isFetchingLetters || isFetchingAdminUsers || isFetchingDirUsers || isFetchingRecipients);

  const suggestions = useMemo<SuggestionItem[]>(() => {
    if (!hasQuery) return [];
    const items: SuggestionItem[] = [];
    const qLower = trimmed.toLowerCase();

    // 1. Letters & tracking references
    const letters = (lettersResp?.letters || lettersResp?.data || []).slice(0, 5);
    for (const l of letters) {
      items.push({
        kind: 'letter',
        id: `letter-${l.id}`,
        letterId: l.id,
        title: l.subject || l.reference_no,
        subtitle: `${l.sender_name || l.sender_dir_name || 'Office'} → ${l.assigned_officer_name || l.recipient_dir_name || 'Recipient'}`,
        badge: l.reference_no || l.tracking_number || `#${l.id}`,
      });
    }

    // 2. RBAC-scoped staff suggestions
    const allowedRecipients = filterRecipientsByRoleAndDirectory(
      Array.isArray(recipientsResp) ? recipientsResp : [],
      activeRole,
      ownDirectoryId,
      currentUserId
    );
    const recipientById = new Map(allowedRecipients.map((r) => [Number(r.user_id), r]));
    const seenUserIds = new Set<number>();

    if (isOrgWide) {
      const adminRows = Array.isArray(adminUsersResp?.data) ? adminUsersResp.data : [];
      for (const u of adminRows) {
        const uid = Number(u.user_id ?? u.id);
        if (seenUserIds.has(uid)) continue;
        seenUserIds.add(uid);
        const name = `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email || `User #${uid}`;
        const recMeta = recipientById.get(uid);
        items.push({
          kind: 'staff',
          id: `staff-${uid}`,
          name,
          subtitle: `${u.email || ''}${u.employee_number ? ` · ${u.employee_number}` : ''}`,
          badge: recMeta?.role_name || 'Staff',
        });
        if (seenUserIds.size >= 4) break;
      }
    } else if (Array.isArray(dirUsersResp?.data) && dirUsersResp.data.length > 0) {
      for (const u of dirUsersResp.data) {
        const uid = Number(u.user_id);
        if (seenUserIds.has(uid)) continue;
        seenUserIds.add(uid);
        const name = `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email || `User #${uid}`;
        const recMeta = recipientById.get(uid);
        items.push({
          kind: 'staff',
          id: `staff-${uid}`,
          name,
          subtitle: `${u.email || ''}${u.employee_number ? ` · ${u.employee_number}` : ''}`,
          badge: recMeta?.role_name || 'Department Staff',
        });
        if (seenUserIds.size >= 4) break;
      }
    } else {
      for (const r of allowedRecipients) {
        const uid = Number(r.user_id);
        if (seenUserIds.has(uid)) continue;
        seenUserIds.add(uid);
        items.push({
          kind: 'staff',
          id: `staff-${uid}`,
          name: r.full_name,
          subtitle: `${r.directory_name} · ${r.email}`,
          badge: r.role_name,
        });
        if (seenUserIds.size >= 4) break;
      }
    }

    // 3. Accessible directories
    const matchingDirs = accessibleDirectories
      .filter((d) => {
        const dId = Number(d.id ?? d.directory_id);
        if (!isOrgWide && ownDirectoryId && dId !== Number(ownDirectoryId) && Number(d.parent_directory_id ?? d.parent_id) !== Number(ownDirectoryId)) {
          return false;
        }
        return (
          (d.name || d.directory_name || '').toLowerCase().includes(qLower) ||
          (d.code || d.directory_code || '').toLowerCase().includes(qLower)
        );
      })
      .slice(0, 3);

    for (const d of matchingDirs) {
      const dirId = Number(d.id ?? d.directory_id);
      items.push({
        kind: 'directory',
        id: `dir-${dirId}`,
        directoryId: dirId,
        title: d.name || d.directory_name || `Directorate #${dirId}`,
        subtitle: d.description || 'Department folder',
        badge: d.code || d.directory_code || 'DIR',
      });
    }

    return items;
  }, [
    hasQuery,
    trimmed,
    lettersResp,
    adminUsersResp,
    dirUsersResp,
    recipientsResp,
    activeRole,
    ownDirectoryId,
    currentUserId,
    isOrgWide,
    accessibleDirectories,
  ]);

  const handleSelectItem = (item: SuggestionItem) => {
    setIsOpen(false);
    setActiveIndex(-1);
    if (item.kind === 'letter') {
      onSelectLetter(item.letterId);
    } else if (item.kind === 'directory') {
      onSelectDirectory(item.directoryId);
    } else if (item.kind === 'staff') {
      setQuery(item.name);
      onSelectStaff?.(item.name);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }
    if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (suggestions.length === 0 ? -1 : (i + 1) % suggestions.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) =>
        suggestions.length === 0 ? -1 : (i - 1 + suggestions.length) % suggestions.length
      );
    } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      handleSelectItem(suggestions[activeIndex]);
    }
  };

  return (
    <div ref={containerRef} className="relative w-52 xl:w-72">
      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-controls="global-search-listbox"
        placeholder="Search letters, LTR IDs, staff..."
        value={query}
        onFocus={() => setIsOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setIsOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        aria-label="Global search"
        aria-expanded={isOpen && hasQuery}
        className="w-full pl-9 pr-14 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600 focus:bg-white focus:outline-none transition"
      />

      {query ? (
        <button
          type="button"
          onClick={() => {
            setQuery('');
            setActiveIndex(-1);
            inputRef.current?.focus();
          }}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
          aria-label="Clear search"
        >
          {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" /> : <X className="w-3.5 h-3.5" />}
        </button>
      ) : (
        <kbd className="hidden xl:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono font-bold bg-white border border-slate-200 px-1.5 py-0.5 rounded text-slate-400 shadow-2xs pointer-events-none">
          Ctrl K
        </kbd>
      )}

      {isOpen && query.trim().length > 0 && (
        <div
          id="global-search-listbox"
          role="listbox"
          className="absolute right-0 left-0 sm:left-auto sm:w-96 mt-2 bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150"
        >
          <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/80 flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-semibold">Instant Search Results</span>
            {isSearching && (
              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                <Loader2 className="w-3 h-3 animate-spin" />
                Searching…
              </span>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {suggestions.length === 0 && !isSearching ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No matching letters, staff members, or departments found for &ldquo;{query.trim()}&rdquo;.
              </div>
            ) : (
              suggestions.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onClick={() => handleSelectItem(item)}
                    className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 transition cursor-pointer ${
                      isActive ? 'bg-emerald-50/90' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        item.kind === 'letter'
                          ? 'bg-emerald-50 text-emerald-700'
                          : item.kind === 'staff'
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-purple-50 text-purple-700'
                      }`}
                    >
                      {item.kind === 'letter' ? (
                        <FileText className="w-3.5 h-3.5" />
                      ) : item.kind === 'staff' ? (
                        <UserIcon className="w-3.5 h-3.5" />
                      ) : (
                        <Building2 className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          <HighlightText
                            text={item.kind === 'staff' ? item.name : item.title}
                            query={query}
                          />
                        </span>
                        <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                          <HighlightText text={item.badge} query={query} />
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        <HighlightText text={item.subtitle} query={query} />
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
