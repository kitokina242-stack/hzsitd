'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store';
import { apiSlice } from '@/store/apiSlice';
import { logout, switchAssignedRole } from '../features/authSlice';
import { useGetMeQuery } from '../services/authApi';
import { ChevronDown, ShieldCheck, Check, LogOut, Building2 } from 'lucide-react';
import type { RoleAssignment } from '@/types/auth';

export const RoleSwitcher: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.user);
  const activeRole = useAppSelector((state) => state.auth.activeRole);
  const activeDirectoryId = useAppSelector((state) => state.auth.activeDirectoryId);
  const token = useAppSelector((state) => state.auth.token);
  const [isOpen, setIsOpen] = useState(false);

  const { data: meData } = useGetMeQuery(undefined, {
    skip: !token || token.startsWith('mock-token-'),
  });

  const assignments: RoleAssignment[] =
    meData?.data?.role_assignments ?? currentUser?.role_assignments ?? [];

  const handleSelectAssignment = (assignment: RoleAssignment) => {
    dispatch(switchAssignedRole(assignment));
    setIsOpen(false);
  };

  const handleSignOut = () => {
    setIsOpen(false);
    try {
      localStorage.removeItem('hzsitd_token');
      localStorage.removeItem('hzsitd_user');
      localStorage.removeItem('hzsitd_refresh_token');
      sessionStorage.clear();
    } catch {}
    dispatch(logout());
    dispatch(apiSlice.util.resetApiState());
    router.push('/login');
  };

  const getRoleBadgeClass = (role: string) => {
    const lower = role.toLowerCase();
    if (lower.includes('head')) return 'bg-red-50 text-red-700 border-red-200';
    if (lower.includes('director') || lower.includes('lead'))
      return 'bg-purple-50 text-purple-700 border-purple-200';
    if (lower.includes('admin')) return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  };

  const initials =
    currentUser?.full_name
      ?.split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s.charAt(0).toUpperCase())
      .join('') || 'U';

  return (
    <div className="relative">
      <button
        type="button"
        data-testid="role-switcher-toggle"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition shadow-sm cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-emerald-700 text-white flex items-center justify-center font-bold text-sm shadow-xs flex-shrink-0">
            {initials}
          </div>
          <div className="text-left min-w-0">
            <div className="text-sm font-semibold text-slate-900 leading-tight truncate">
              {currentUser?.full_name || 'Authenticated Staff'}
            </div>
            <div className="text-xs text-slate-500 truncate">
              {currentUser?.position_title || activeRole}
            </div>
          </div>
        </div>
        <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute bottom-full left-0 right-0 mb-2 z-50 bg-white rounded-xl shadow-xl border border-slate-200 p-2.5 space-y-2">
            <div className="px-2 py-1 border-b border-slate-100">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verified Backend Session</span>
              </div>
              <div className="text-xs font-semibold text-slate-800 mt-1 truncate">
                {currentUser?.email}
              </div>
              {currentUser?.directory_name && (
                <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5 truncate">
                  <Building2 className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate">{currentUser.directory_name}</span>
                </div>
              )}
            </div>

            {assignments.length > 0 && (
              <div className="space-y-1">
                <div className="px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Assigned Backend Roles ({assignments.length})
                </div>
                {assignments.map((a, idx) => {
                  const lowerRole = (a.role_name || '').toLowerCase();
                  const mappedRole = lowerRole.includes('admin')
                    ? 'System Admin'
                    : lowerRole.includes('head')
                    ? 'Department Head'
                    : lowerRole.includes('director') || lowerRole.includes('lead')
                    ? 'Directory Lead'
                    : 'Officer';
                  const isCurrent =
                    Number(a.directory_id) === Number(activeDirectoryId ?? currentUser?.directory_id) &&
                    mappedRole === activeRole;
                  return (
                    <button
                      key={`${a.role_id}-${a.directory_id}-${idx}`}
                      type="button"
                      data-testid="role-option"
                      onClick={() => handleSelectAssignment(a)}
                      className={`w-full flex items-center justify-between p-2 rounded-lg text-left transition cursor-pointer ${
                        isCurrent ? 'bg-slate-100 font-medium' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {a.role_name || `Role #${a.role_id}`}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {a.directory_name || `Directory #${a.directory_id}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${getRoleBadgeClass(
                            a.role_name || activeRole
                          )}`}
                        >
                          {a.role_name || activeRole}
                        </span>
                        {isCurrent && <Check className="w-3.5 h-3.5 text-emerald-700" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200/80 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch Account (Sign Out)</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
