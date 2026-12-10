'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Shield,
  Key,
  Plus,
  Search,
  ArrowLeft,
  Check,
  AlertCircle,
  X,
  Pencil,
  Trash2,
  Users,
  Building2,
  CheckCircle2,
  UserCheck,
  Ban,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import {
  useGetRolesQuery,
  useCreateRoleMutation,
  useUpdateRoleMutation,
  useDeleteRoleMutation,
  useGetRolePermissionsQuery,
  useGetPermissionsQuery,
  useCreatePermissionMutation,
  useUpdatePermissionMutation,
  useDeletePermissionMutation,
  useAssignRolePermissionMutation,
  useRevokeRolePermissionMutation,
  useReplaceRolePermissionsMutation,
  Role,
  Permission,
} from '@/modules/lettermodule/services/securityAssetsApi';
import {
  useGetAdminUsersListQuery,
  useGetRoleAssignmentsQuery,
  useCreateRoleAssignmentMutation,
  useUpdateRoleAssignmentMutation,
  useDeactivateRoleAssignmentMutation,
} from '@/modules/users/services/userManagementApi';
import { useGetDirectoriesListQuery } from '@/modules/directories/services/directoryApi';
import { mergeDirectories } from '@/modules/directories/constants/directories';
import { getApiError } from '@/modules/lettermodule/services/letters.api';
import { useAppSelector } from '@/store';
import { hasPermission, hasAnyPermission } from '@/modules/authmodule/utils/permissions';
import { validatePermissionCode, validateTextRange } from '@/utils/validation';

interface RolesPermissionsManagerProps {
  onBackToDashboard: () => void;
  initialTab?: 'matrix' | 'assignments';
  initialUserId?: number | null;
}

const isSystemAdminRole = (role?: { role_id?: number; role_name?: string } | null) =>
  Boolean(role && (Number(role.role_id) === 1 || /^system\s*admin$/i.test((role.role_name || '').trim())));

const isBuiltInAdminUser = (u: {
  uid?: number;
  user_id?: number;
  id?: number;
  email?: string;
  fullName?: string;
  full_name?: string;
}) => {
  const uid = Number(u.uid ?? u.user_id ?? u.id);
  const email = (u.email || '').trim().toLowerCase();
  const name = (u.fullName || u.full_name || '').trim();
  return (
    uid === 1 ||
    email === 'admin@example.gov.et' ||
    email === 'newadmin@email.com' ||
    /^(system|new)\s*admin$/i.test(name)
  );
};

export const RolesPermissionsManager: React.FC<RolesPermissionsManagerProps> = ({
  onBackToDashboard,
  initialTab = 'matrix',
  initialUserId = null,
}) => {
  const currentUser = useAppSelector((state) => state.auth.user);
  const activeRoleName = useAppSelector((state) => state.auth.activeRole);

  const canManageRoles = hasAnyPermission(currentUser, activeRoleName, [
    'role.create',
    'role.update',
    'role.delete',
  ]);
  const canCreateRole = hasPermission(currentUser, activeRoleName, 'role.create');
  const canUpdateRole = hasPermission(currentUser, activeRoleName, 'role.update');
  const canDeleteRole = hasPermission(currentUser, activeRoleName, 'role.delete');
  const canCreatePermission = hasPermission(currentUser, activeRoleName, 'permission.create');
  const canUpdatePermission = hasPermission(currentUser, activeRoleName, 'permission.update');
  const canDeletePermission = hasPermission(currentUser, activeRoleName, 'permission.delete');
  const canCreateAssignment = hasPermission(currentUser, activeRoleName, 'role_assignment.create');
  const canUpdateAssignment = hasPermission(currentUser, activeRoleName, 'role_assignment.update');

  const [activeTab, setActiveTab] = useState<'matrix' | 'assignments'>(initialTab);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Matrix Queries & Mutations
  const { data: remoteRoles, isLoading: isRolesLoading, isError: isRolesError } = useGetRolesQuery();
  const { data: remotePermissions, isLoading: isPermsLoading, isError: isPermsError } = useGetPermissionsQuery();
  const [createRoleApi, { isLoading: isCreatingRole }] = useCreateRoleMutation();
  const [updateRoleApi, { isLoading: isUpdatingRole }] = useUpdateRoleMutation();
  const [deleteRoleApi] = useDeleteRoleMutation();
  const [createPermissionApi, { isLoading: isCreatingPerm }] = useCreatePermissionMutation();
  const [updatePermissionApi, { isLoading: isUpdatingPerm }] = useUpdatePermissionMutation();
  const [deletePermissionApi] = useDeletePermissionMutation();
  const [assignApi, { isLoading: isAssigning }] = useAssignRolePermissionMutation();
  const [revokeApi, { isLoading: isRevoking }] = useRevokeRolePermissionMutation();
  const [replacePermsApi, { isLoading: isReplacingPerms }] = useReplaceRolePermissionsMutation();

  // Assignment Queries & Mutations
  const { data: usersData, isLoading: isUsersLoading } = useGetAdminUsersListQuery();
  const { data: dirsData } = useGetDirectoriesListQuery();
  const { data: assignmentsData, isLoading: isAssignmentsLoading } = useGetRoleAssignmentsQuery();
  const [createAssignmentApi, { isLoading: isAssigningUserRole }] = useCreateRoleAssignmentMutation();
  const [updateAssignmentApi, { isLoading: isUpdatingAssignment }] = useUpdateRoleAssignmentMutation();
  const [deactivateAssignmentApi] = useDeactivateRoleAssignmentMutation();

  const [selectedRoleId, setSelectedRoleId] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFeedback, setActionFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Role Modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleNameInput, setRoleNameInput] = useState('');
  const [roleDescInput, setRoleDescInput] = useState('');
  const [roleModalError, setRoleModalError] = useState('');

  // Permission Modal state
  const [permModalOpen, setPermModalOpen] = useState(false);
  const [editingPerm, setEditingPerm] = useState<Permission | null>(null);
  const [permCodeInput, setPermCodeInput] = useState('');
  const [permNameInput, setPermNameInput] = useState('');
  const [permDescInput, setPermDescInput] = useState('');
  const [permModalError, setPermModalError] = useState('');

  // User Assignment state
  const [userSearch, setUserSearch] = useState('');
  const [userFilterMode, setUserFilterMode] = useState<'all' | 'unassigned'>('all');
  const [selectedUserId, setSelectedUserId] = useState<number | null>(initialUserId);
  const [newAssignRoleId, setNewAssignRoleId] = useState<number | ''>('');
  const [newAssignDirId, setNewAssignDirId] = useState<number | ''>('');
  const [editingAssignmentId, setEditingAssignmentId] = useState<number | null>(null);
  const [editAssignRoleId, setEditAssignRoleId] = useState<number>(0);
  const [editAssignDirId, setEditAssignDirId] = useState<number>(0);
  const [confirmingNewAssign, setConfirmingNewAssign] = useState(false);
  const [confirmingEditAssignId, setConfirmingEditAssignId] = useState<number | null>(null);

  useEffect(() => {
    if (initialUserId) {
      setSelectedUserId(initialUserId);
      setActiveTab('assignments');
    }
  }, [initialUserId]);

  const rolesList: Role[] = remoteRoles?.data || [];
  const assignableRoles: Role[] = useMemo(
    () => rolesList.filter((r) => !isSystemAdminRole(r)),
    [rolesList]
  );
  const permissionsList: Permission[] = remotePermissions?.data || [];
  const directories = useMemo(() => mergeDirectories(dirsData?.data), [dirsData?.data]);
  const assignmentsList = assignmentsData?.data || [];
  const rawUsers = usersData?.data || [];

  const activeRole =
    rolesList.find((r) => r.role_id === selectedRoleId) || assignableRoles[0] || rolesList[0];
  const isSelectedRoleSystemAdmin = isSystemAdminRole(activeRole);

  const {
    data: activeRolePermsData,
    isLoading: isRolePermsLoading,
    refetch: refetchRolePerms,
  } = useGetRolePermissionsQuery(activeRole?.role_id ?? 0, {
    skip: !activeRole?.role_id,
  });

  const activePerms = (activeRolePermsData?.data || []).map((p) => p.permission_code);

  // Sync default selections for new assignment form (never auto-select System Admin)
  useEffect(() => {
    if (newAssignRoleId === '' && assignableRoles.length > 0) {
      setNewAssignRoleId(assignableRoles[0].role_id);
    }
  }, [newAssignRoleId, assignableRoles]);

  useEffect(() => {
    if (newAssignDirId === '' && directories.length > 0) {
      setNewAssignDirId(Number(directories[0].id || directories[0].directory_id));
    }
  }, [newAssignDirId, directories]);

  // Role Permission Toggle
  const handleTogglePermission = async (perm: Permission) => {
    if (!activeRole || isSelectedRoleSystemAdmin) return;
    setActionFeedback(null);
    const isGranted = activePerms.includes(perm.permission_code);

    try {
      if (isGranted) {
        await revokeApi({
          role_id: activeRole.role_id,
          permission_id: perm.permission_id,
        }).unwrap();
      } else {
        await assignApi({
          role_id: activeRole.role_id,
          permission_id: perm.permission_id,
        }).unwrap();
      }
      refetchRolePerms();
    } catch (err) {
      setActionFeedback({ type: 'error', text: getApiError(err).message });
    }
  };

  const handleBulkSyncFiltered = async (grant: boolean) => {
    if (!activeRole || isSelectedRoleSystemAdmin) return;
    setActionFeedback(null);
    const currentSet = new Set(
      (activeRolePermsData?.data || []).map((p) => p.permission_id)
    );
    filteredPermissions.forEach((p) => {
      if (grant) currentSet.add(p.permission_id);
      else currentSet.delete(p.permission_id);
    });
    try {
      await replacePermsApi({
        role_id: activeRole.role_id,
        permission_ids: Array.from(currentSet),
      }).unwrap();
      refetchRolePerms();
      setActionFeedback({
        type: 'success',
        text: `${grant ? 'Granted' : 'Revoked'} ${filteredPermissions.length} filtered permission(s) for ${activeRole.role_name}.`,
      });
    } catch (err) {
      setActionFeedback({ type: 'error', text: getApiError(err).message });
    }
  };

  // Role CRUD handlers
  const openCreateRoleModal = () => {
    setEditingRole(null);
    setRoleNameInput('');
    setRoleDescInput('');
    setRoleModalError('');
    setRoleModalOpen(true);
  };

  const openEditRoleModal = (role: Role, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingRole(role);
    setRoleNameInput(role.role_name);
    setRoleDescInput(role.description || '');
    setRoleModalError('');
    setRoleModalOpen(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoleModalError('');
    const nameErr = validateTextRange(roleNameInput, {
      label: 'Role Name',
      required: true,
      min: 2,
      max: 100,
    });
    const descErr = validateTextRange(roleDescInput, {
      label: 'Description',
      required: false,
      min: 0,
      max: 1000,
    });
    if (nameErr || descErr) {
      setRoleModalError(nameErr || descErr || 'Enter a valid role name.');
      return;
    }
    setActionFeedback(null);
    try {
      if (editingRole) {
        await updateRoleApi({
          role_id: editingRole.role_id,
          role_name: roleNameInput.trim(),
          description: roleDescInput.trim() || null,
        }).unwrap();
        setActionFeedback({ type: 'success', text: `Role "${roleNameInput.trim()}" updated.` });
      } else {
        const res = await createRoleApi({
          role_name: roleNameInput.trim(),
          description: roleDescInput.trim() || null,
        }).unwrap();
        if (res.data?.role_id) setSelectedRoleId(res.data.role_id);
        setActionFeedback({ type: 'success', text: `Role "${roleNameInput.trim()}" created.` });
      }
      setRoleModalOpen(false);
    } catch (err) {
      setRoleModalError(getApiError(err).message);
    }
  };

  const handleDeleteRole = async (role: Role, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Delete role "${role.role_name}"? Users assigned to it will lose its permissions.`)) return;
    setActionFeedback(null);
    try {
      await deleteRoleApi(role.role_id).unwrap();
      setActionFeedback({ type: 'success', text: `Role "${role.role_name}" deleted.` });
    } catch (err) {
      setActionFeedback({ type: 'error', text: getApiError(err).message });
    }
  };

  // Permission CRUD handlers
  const openCreatePermModal = () => {
    setEditingPerm(null);
    setPermCodeInput('');
    setPermNameInput('');
    setPermDescInput('');
    setPermModalError('');
    setPermModalOpen(true);
  };

  const openEditPermModal = (perm: Permission, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingPerm(perm);
    setPermCodeInput(perm.permission_code);
    setPermNameInput(perm.permission_name);
    setPermDescInput(perm.description || '');
    setPermModalError('');
    setPermModalOpen(true);
  };

  const handleSavePerm = async (e: React.FormEvent) => {
    e.preventDefault();
    setPermModalError('');
    const codeErr = editingPerm ? null : validatePermissionCode(permCodeInput);
    const nameErr = validateTextRange(permNameInput, {
      label: 'Display Name',
      required: true,
      min: 2,
      max: 150,
    });
    const descErr = validateTextRange(permDescInput, {
      label: 'Description',
      required: false,
      min: 0,
      max: 1000,
    });
    if (codeErr || nameErr || descErr) {
      setPermModalError(codeErr || nameErr || descErr || 'Fix highlighted fields.');
      return;
    }
    setActionFeedback(null);
    try {
      if (editingPerm) {
        await updatePermissionApi({
          permission_id: editingPerm.permission_id,
          permission_name: permNameInput.trim(),
          description: permDescInput.trim() || null,
        }).unwrap();
        setActionFeedback({
          type: 'success',
          text: `Permission "${editingPerm.permission_code}" updated.`,
        });
      } else {
        await createPermissionApi({
          permission_code: permCodeInput.trim(),
          permission_name: permNameInput.trim(),
          description: permDescInput.trim() || null,
        }).unwrap();
        setActionFeedback({
          type: 'success',
          text: `Permission "${permCodeInput.trim()}" created.`,
        });
      }
      setPermModalOpen(false);
    } catch (err) {
      setPermModalError(getApiError(err).message);
    }
  };

  const handleDeletePerm = async (perm: Permission, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Delete permission "${perm.permission_name}" (${perm.permission_code})?`)) return;
    setActionFeedback(null);
    try {
      await deletePermissionApi(perm.permission_id).unwrap();
      setActionFeedback({ type: 'success', text: `Permission "${perm.permission_code}" deleted.` });
    } catch (err) {
      setActionFeedback({ type: 'error', text: getApiError(err).message });
    }
  };

  // User Assignment Handlers
  const handleAssignUserRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || !newAssignRoleId || !newAssignDirId) return;
    if (!confirmingNewAssign) {
      setConfirmingNewAssign(true);
      return;
    }
    setActionFeedback(null);
    try {
      await createAssignmentApi({
        user_id: selectedUserId,
        role_id: Number(newAssignRoleId),
        directory_id: Number(newAssignDirId),
        is_active: true,
      }).unwrap();
      setConfirmingNewAssign(false);
      setActionFeedback({
        type: 'success',
        text: 'Role and department assigned to user successfully.',
      });
    } catch (err) {
      setConfirmingNewAssign(false);
      setActionFeedback({ type: 'error', text: getApiError(err).message });
    }
  };

  const handleSaveEditAssignment = async (assignmentId: number) => {
    if (!editAssignRoleId || !editAssignDirId) return;
    if (confirmingEditAssignId !== assignmentId) {
      setConfirmingEditAssignId(assignmentId);
      return;
    }
    setActionFeedback(null);
    try {
      await updateAssignmentApi({
        assignment_id: assignmentId,
        role_id: editAssignRoleId,
        directory_id: editAssignDirId,
      }).unwrap();
      setConfirmingEditAssignId(null);
      setEditingAssignmentId(null);
      setActionFeedback({ type: 'success', text: 'Role & department assignment updated.' });
    } catch (err) {
      setConfirmingEditAssignId(null);
      setActionFeedback({ type: 'error', text: getApiError(err).message });
    }
  };

  const handleToggleAssignmentActive = async (assignmentId: number, currentlyActive: boolean) => {
    setActionFeedback(null);
    try {
      if (currentlyActive) {
        await deactivateAssignmentApi(assignmentId).unwrap();
        setActionFeedback({ type: 'success', text: 'Role assignment deactivated.' });
      } else {
        await updateAssignmentApi({ assignment_id: assignmentId, is_active: true }).unwrap();
        setActionFeedback({ type: 'success', text: 'Role assignment reactivated.' });
      }
    } catch (err) {
      setActionFeedback({ type: 'error', text: getApiError(err).message });
    }
  };

  const filteredPermissions = permissionsList.filter(
    (p) =>
      p.permission_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.permission_code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const currentAuthUid = Number(currentUser?.id ?? currentUser?.user_id ?? 0);

  const normalizedUsers = useMemo(() => {
    return rawUsers
      .filter((u: any) => {
        const uid = Number(u.user_id ?? u.id);
        const fullName =
          u.full_name || `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email;
        if (isBuiltInAdminUser({ uid, email: u.email, fullName })) return false;
        if (currentAuthUid && uid === currentAuthUid) return false;
        return true;
      })
      .map((u: any) => {
        const uid = Number(u.user_id ?? u.id);
        const userAssigns = assignmentsList.filter((a) => Number(a.user_id) === uid);
        const activeCount = userAssigns.filter((a) => a.is_active).length;
        const fullName =
          u.full_name || `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email;
        return {
          uid,
          fullName,
          email: u.email || '',
          employeeNumber: u.employee_number || '',
          accountStatus: u.account_status || 'active',
          assignments: userAssigns,
          activeCount,
        };
      });
  }, [rawUsers, assignmentsList, currentAuthUid]);

  useEffect(() => {
    if (!selectedUserId && normalizedUsers.length > 0) {
      setSelectedUserId(normalizedUsers[0].uid);
    }
  }, [selectedUserId, normalizedUsers]);

  const filteredUsers = normalizedUsers.filter((u) => {
    if (userFilterMode === 'unassigned' && u.activeCount > 0) return false;
    if (!userSearch.trim()) return true;
    const q = userSearch.toLowerCase();
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.employeeNumber.toLowerCase().includes(q)
    );
  });

  const selectedUserObj =
    normalizedUsers.find((u) => u.uid === selectedUserId) || normalizedUsers[0] || null;

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-slate-200 rounded-2xl shadow-sm">
        <div>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 font-semibold mb-2 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard Overview</span>
          </button>
          <h1 className="font-serif-executive text-2xl sm:text-3xl text-slate-900 flex items-center gap-2.5">
            <Shield className="w-7 h-7 text-amber-600" />
            <span>Roles, Permissions &amp; Department Assignments</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Configure roles and granular permissions, and assign roles &amp; departments to existing user accounts.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
            {rolesList.length} Roles
          </span>
          <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 border border-slate-200">
            {permissionsList.length} Permissions
          </span>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('matrix')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'matrix'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Key className="w-3.5 h-3.5" />
          <span>Roles &amp; Permissions Matrix</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('assignments')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'assignments'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Assign Roles &amp; Departments to Users</span>
          {normalizedUsers.filter((u) => u.activeCount === 0).length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-100 text-amber-900">
              {normalizedUsers.filter((u) => u.activeCount === 0).length} unassigned
            </span>
          )}
        </button>
      </div>

      {(isRolesError || isPermsError || actionFeedback) && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            actionFeedback?.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionFeedback?.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span>
              {actionFeedback?.text || 'Could not load complete RBAC roles/permissions from backend.'}
            </span>
          </div>
          {actionFeedback && (
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              className="font-bold hover:opacity-75 cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: ROLES & PERMISSIONS MATRIX + ROLE/PERMISSION MANAGEMENT        */}
      {/* ===================================================================== */}
      {activeTab === 'matrix' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Roles Selector + Create/Edit/Delete */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                System Roles Roster
              </h2>
              {canCreateRole && (
                <button
                  type="button"
                  onClick={openCreateRoleModal}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded-lg border border-amber-200 transition cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>New Role</span>
                </button>
              )}
            </div>

            {isRolesLoading ? (
              <div className="p-6 bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
                Loading roles from server...
              </div>
            ) : rolesList.length === 0 ? (
              <div className="p-6 bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
                No roles configured on backend.
              </div>
            ) : (
              <div className="space-y-2">
                {rolesList.map((role) => {
                  const isSelected = activeRole?.role_id === role.role_id;
                  const grantedCount = isSelected
                    ? activePerms.length
                    : (role.permissions || []).length;
                  return (
                    <div
                      key={role.role_id}
                      onClick={() => setSelectedRoleId(role.role_id)}
                      className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                        isSelected
                          ? 'bg-amber-50/70 border-amber-300 ring-2 ring-amber-500/20 shadow-xs'
                          : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">{role.role_name}</span>
                        <div className="flex items-center gap-1">
                          {isSystemAdminRole(role) && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                              Locked
                            </span>
                          )}
                          {isSelected && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-900">
                              {isRolePermsLoading ? '…' : `${grantedCount} perms`}
                            </span>
                          )}
                          {canUpdateRole && !isSystemAdminRole(role) && (
                            <button
                              type="button"
                              onClick={(e) => openEditRoleModal(role, e)}
                              title="Edit role"
                              className="p-1 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-white transition"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeleteRole && !isSystemAdminRole(role) && (
                            <button
                              type="button"
                              onClick={(e) => handleDeleteRole(role, e)}
                              title="Delete role"
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                        {role.description || 'No description'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Permissions Matrix + Permission Management */}
          <div className="lg:col-span-2 space-y-4">
            <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-slate-900">
                      Permissions Matrix: {activeRole?.role_name || 'Select a role'}
                    </span>
                    {activeRole && (
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        {isRolePermsLoading ? 'Loading…' : `${activePerms.length} Active`}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isSelectedRoleSystemAdmin
                      ? 'System Admin holds top-level governance access and cannot have permissions self-granted or revoked here.'
                      : isAssigning || isRevoking || isReplacingPerms
                      ? 'Saving permission changes…'
                      : 'Click any permission to grant or revoke it for this role, or edit permission details.'}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {canCreatePermission && (
                    <button
                      type="button"
                      onClick={openCreatePermModal}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Permission</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Filter permissions by name or code..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {(canManageRoles || canUpdateRole) &&
                  activeRole &&
                  !isSelectedRoleSystemAdmin &&
                  filteredPermissions.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isReplacingPerms}
                      onClick={() => handleBulkSyncFiltered(true)}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer"
                    >
                      Grant Filtered
                    </button>
                    <button
                      type="button"
                      disabled={isReplacingPerms}
                      onClick={() => handleBulkSyncFiltered(false)}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition cursor-pointer"
                    >
                      Revoke Filtered
                    </button>
                  </div>
                )}
              </div>
            </div>

            {isPermsLoading ? (
              <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
                Loading permissions from server...
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredPermissions.map((perm) => {
                  const hasPerm = activePerms.includes(perm.permission_code);
                  return (
                    <div
                      key={perm.permission_id}
                      onClick={() => !isSelectedRoleSystemAdmin && handleTogglePermission(perm)}
                      className={`p-4 rounded-xl border transition flex items-start gap-3 select-none ${
                        isSelectedRoleSystemAdmin ? 'cursor-default' : 'cursor-pointer'
                      } ${
                        hasPerm
                          ? 'bg-emerald-50/50 border-emerald-300 ring-1 ring-emerald-500/20'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5 transition ${
                          hasPerm
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-300 bg-slate-50 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {perm.permission_name}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {canUpdatePermission && (
                              <button
                                type="button"
                                onClick={(e) => openEditPermModal(perm, e)}
                                title="Edit permission label or description"
                                className="p-1 rounded text-slate-400 hover:text-slate-800 hover:bg-white transition"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            {canDeletePermission && (
                              <button
                                type="button"
                                onClick={(e) => handleDeletePerm(perm, e)}
                                title="Delete permission"
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-white transition"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <code className="text-[10px] text-slate-500 font-mono block mt-0.5">
                          {perm.permission_code}
                        </code>
                        {perm.description && (
                          <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">
                            {perm.description}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: ASSIGN ROLES & DEPARTMENTS TO CREATED USERS                    */}
      {/* ===================================================================== */}
      {activeTab === 'assignments' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Users List */}
          <div className="space-y-3">
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search user by name, email, ID..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setUserFilterMode('all')}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    userFilterMode === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All Users ({normalizedUsers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setUserFilterMode('unassigned')}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    userFilterMode === 'unassigned'
                      ? 'bg-amber-600 text-white'
                      : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  Unassigned ({normalizedUsers.filter((u) => u.activeCount === 0).length})
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {isUsersLoading ? (
                <div className="p-6 bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
                  Loading users...
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="p-6 bg-white rounded-2xl border border-slate-200 text-xs text-slate-500 text-center">
                  No matching users found.
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const isSelected = selectedUserObj?.uid === u.uid;
                  return (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => {
                        setSelectedUserId(u.uid);
                        setEditingAssignmentId(null);
                        setConfirmingNewAssign(false);
                        setConfirmingEditAssignId(null);
                      }}
                      className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                        isSelected
                          ? 'bg-purple-50/70 border-purple-300 ring-2 ring-purple-500/20'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {u.fullName}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                            u.activeCount > 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {u.activeCount > 0 ? `${u.activeCount} assigned` : 'Unassigned'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">{u.email}</div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Selected User's Assignments + Add/Edit Form */}
          <div className="lg:col-span-2 space-y-4">
            {!selectedUserObj ? (
              <div className="p-10 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
                Select a user on the left to assign or update their roles and departments.
              </div>
            ) : (
              <>
                {/* Assign New Role & Department Card */}
                <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-purple-600" />
                        <span>{selectedUserObj.fullName}</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {selectedUserObj.email}
                        {selectedUserObj.employeeNumber ? ` · ${selectedUserObj.employeeNumber}` : ''}
                      </p>
                    </div>
                  </div>

                  {canCreateAssignment && (
                    <form
                      onSubmit={handleAssignUserRole}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                    >
                      <div className="text-xs font-bold text-slate-800">
                        Assign New Role &amp; Department
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Role *
                          </label>
                          <select
                            value={newAssignRoleId}
                            onChange={(e) => {
                              setNewAssignRoleId(Number(e.target.value));
                              setConfirmingNewAssign(false);
                            }}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                            required
                          >
                            <option value="">Choose Role...</option>
                            {assignableRoles.map((r) => (
                              <option key={r.role_id} value={r.role_id}>
                                {r.role_name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Department / Directorate *
                          </label>
                          <select
                            value={newAssignDirId}
                            onChange={(e) => {
                              setNewAssignDirId(Number(e.target.value));
                              setConfirmingNewAssign(false);
                            }}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                            required
                          >
                            <option value="">Choose Department...</option>
                            {directories.map((d) => {
                              const dId = Number(d.id || d.directory_id);
                              return (
                                <option key={dId} value={dId}>
                                  [{d.code || d.directory_code || 'DIR'}] {d.name || d.directory_name}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      </div>
                      <p className="text-[11px] text-amber-700 font-medium">
                        Selecting from the dropdown only previews your choice — click below to confirm and save.
                      </p>
                      {confirmingNewAssign ? (
                        <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 flex flex-wrap items-center justify-between gap-2.5">
                          <span className="text-xs font-semibold text-purple-900">
                            Confirm assigning{' '}
                            <strong>
                              {assignableRoles.find((r) => r.role_id === Number(newAssignRoleId))
                                ?.role_name || 'Role'}
                            </strong>{' '}
                            (
                            {directories.find(
                              (d) => Number(d.id || d.directory_id) === Number(newAssignDirId)
                            )?.name ||
                              directories.find(
                                (d) => Number(d.id || d.directory_id) === Number(newAssignDirId)
                              )?.directory_name ||
                              'Department'}
                            ) to <strong>{selectedUserObj.fullName}</strong>?
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isAssigningUserRole}
                              onClick={() => setConfirmingNewAssign(false)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={isAssigningUserRole || !newAssignRoleId || !newAssignDirId}
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-50 transition cursor-pointer"
                            >
                              {isAssigningUserRole ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Confirming Change…</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Confirm Change</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap justify-end">
                          <button
                            type="submit"
                            disabled={isAssigningUserRole || !newAssignRoleId || !newAssignDirId}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-50 transition cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Assign Role &amp; Department</span>
                          </button>
                        </div>
                      )}
                    </form>
                  )}
                </div>

                {/* Existing Assignments List */}
                <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Role &amp; Department History ({selectedUserObj.assignments.length})
                  </div>

                  {isAssignmentsLoading ? (
                    <p className="text-xs text-slate-500">Loading assignments...</p>
                  ) : selectedUserObj.assignments.length === 0 ? (
                    <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
                      This user has no role or department assignments yet. Use the form above to assign one.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedUserObj.assignments.map((a) => {
                        const roleObj = rolesList.find((r) => Number(r.role_id) === Number(a.role_id));
                        const dirObj = directories.find(
                          (d) => Number(d.id || d.directory_id) === Number(a.directory_id)
                        );
                        const isEditing = editingAssignmentId === a.assignment_id;

                        return (
                          <div
                            key={a.assignment_id}
                            className={`p-3.5 rounded-xl border text-xs ${
                              a.is_active
                                ? 'bg-white border-slate-200'
                                : 'bg-slate-50 border-slate-200/70 opacity-75'
                            }`}
                          >
                            {isEditing ? (
                              <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <select
                                    value={editAssignRoleId}
                                    onChange={(e) => {
                                      setEditAssignRoleId(Number(e.target.value));
                                      setConfirmingEditAssignId(null);
                                    }}
                                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                                  >
                                    {assignableRoles.map((r) => (
                                      <option key={r.role_id} value={r.role_id}>
                                        {r.role_name}
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    value={editAssignDirId}
                                    onChange={(e) => {
                                      setEditAssignDirId(Number(e.target.value));
                                      setConfirmingEditAssignId(null);
                                    }}
                                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                                  >
                                    {directories.map((d) => {
                                      const dId = Number(d.id || d.directory_id);
                                      return (
                                        <option key={dId} value={dId}>
                                          [{d.code || d.directory_code}] {d.name || d.directory_name}
                                        </option>
                                      );
                                    })}
                                  </select>
                                </div>
                                {confirmingEditAssignId === a.assignment_id ? (
                                  <div className="p-2.5 rounded-lg bg-purple-50 border border-purple-200 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold text-purple-900">
                                      Confirm updating role to{' '}
                                      <strong>
                                        {assignableRoles.find((r) => r.role_id === editAssignRoleId)
                                          ?.role_name || `Role #${editAssignRoleId}`}
                                      </strong>
                                      ?
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={isUpdatingAssignment}
                                        onClick={() => setConfirmingEditAssignId(null)}
                                        className="px-2.5 py-1 rounded-lg text-xs text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isUpdatingAssignment}
                                        onClick={() => handleSaveEditAssignment(a.assignment_id)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50 cursor-pointer"
                                      >
                                        {isUpdatingAssignment ? (
                                          <>
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                            <span>Confirming Change…</span>
                                          </>
                                        ) : (
                                          <>
                                            <Check className="w-3 h-3" />
                                            <span>Confirm Change</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] text-amber-700 font-medium">
                                      Not saved yet — click Save Changes to confirm.
                                    </span>
                                    <div className="flex justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setConfirmingEditAssignId(null);
                                          setEditingAssignmentId(null);
                                        }}
                                        className="px-3 py-1 rounded-lg text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isUpdatingAssignment}
                                        onClick={() => handleSaveEditAssignment(a.assignment_id)}
                                        className="px-3 py-1 rounded-lg text-xs font-bold bg-purple-600 text-white hover:bg-purple-700 cursor-pointer"
                                      >
                                        Save Changes
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-900">
                                      {roleObj?.role_name || `Role #${a.role_id}`}
                                    </span>
                                    <span
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                        a.is_active
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-slate-200 text-slate-600'
                                      }`}
                                    >
                                      {a.is_active ? 'Active' : 'Inactive'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 text-slate-500">
                                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                                    <span>
                                      {dirObj?.name || dirObj?.directory_name || `Directory #${a.directory_id}`}
                                    </span>
                                  </div>
                                </div>

                                {canUpdateAssignment && (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmingEditAssignId(null);
                                        setEditingAssignmentId(a.assignment_id);
                                        setEditAssignRoleId(Number(a.role_id));
                                        setEditAssignDirId(Number(a.directory_id));
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer"
                                    >
                                      <Pencil className="w-3 h-3" />
                                      <span>Change</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleAssignmentActive(a.assignment_id, a.is_active)
                                      }
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                                        a.is_active
                                          ? 'text-rose-700 bg-rose-50 hover:bg-rose-100'
                                          : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                      }`}
                                    >
                                      {a.is_active ? (
                                        <>
                                          <Ban className="w-3 h-3" />
                                          <span>Deactivate</span>
                                        </>
                                      ) : (
                                        <>
                                          <RotateCcw className="w-3 h-3" />
                                          <span>Reactivate</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Role Create/Edit Modal */}
      {roleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">
                {editingRole ? 'Edit Role' : 'Create New Role'}
              </h3>
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRole} noValidate className="p-5 space-y-4">
              {roleModalError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{roleModalError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role Name *</label>
                <input
                  type="text"
                  maxLength={100}
                  value={roleNameInput}
                  onChange={(e) => {
                    setRoleNameInput(e.target.value);
                    if (roleModalError) setRoleModalError('');
                  }}
                  placeholder="e.g. Records Officer"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={roleDescInput}
                  onChange={(e) => setRoleDescInput(e.target.value)}
                  placeholder="Describe the responsibilities and scope of this role..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRoleModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingRole || isUpdatingRole || roleNameInput.trim().length < 2}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {(isCreatingRole || isUpdatingRole) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isCreatingRole || isUpdatingRole ? 'Saving…' : 'Save Role'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permission Create/Edit Modal */}
      {permModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">
                {editingPerm ? 'Edit Permission' : 'Create New Permission'}
              </h3>
              <button
                type="button"
                onClick={() => setPermModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePerm} noValidate className="p-5 space-y-4">
              {permModalError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{permModalError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Permission Code *
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={permCodeInput}
                  onChange={(e) => {
                    setPermCodeInput(e.target.value);
                    if (permModalError) setPermModalError('');
                  }}
                  disabled={Boolean(editingPerm)}
                  placeholder="e.g. signature.create"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono disabled:opacity-60 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
                {editingPerm && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    Permission code is locked to preserve backend authorization bindings.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Display Name *
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={permNameInput}
                  onChange={(e) => {
                    setPermNameInput(e.target.value);
                    if (permModalError) setPermModalError('');
                  }}
                  placeholder="e.g. Create Official Signatures"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={permDescInput}
                  onChange={(e) => setPermDescInput(e.target.value)}
                  placeholder="Explain what this permission allows..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPermModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isCreatingPerm ||
                    isUpdatingPerm ||
                    permNameInput.trim().length < 2 ||
                    (!editingPerm && validatePermissionCode(permCodeInput) !== null)
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {(isCreatingPerm || isUpdatingPerm) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isCreatingPerm || isUpdatingPerm ? 'Saving…' : 'Save Permission'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
