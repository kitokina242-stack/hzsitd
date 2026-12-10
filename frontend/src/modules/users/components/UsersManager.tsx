'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Shield,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  X,
  Lock,
  Key,
  Mail,
  Building,
  Check,
  Ban,
  Phone,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  FileBadge,
  Stamp,
  PenTool,
  Hash,
  Briefcase,
  Loader2
} from 'lucide-react';
import { User, Directory, UserRole, AccountStatus } from '@/types/auth';
import {
  isValidEmail,
  validateOptionalPhone,
  validatePassword,
  validateTextRange,
} from '@/utils/validation';
import {
  useGetAdminUsersListQuery,
  useCreateAdminUserMutation,
  useSetUserStatusMutation,
  useResetUserPasswordByAdminMutation,
  useGetRolesListQuery,
  useGetRoleAssignmentsQuery,
  useCreateRoleAssignmentMutation,
  useDeactivateRoleAssignmentMutation,
  RoleAssignmentRecord,
} from '../services/userManagementApi';
import {
  useGetDirectoriesListQuery,
  useGetDirectoryUsersQuery,
} from '@/modules/directories/services/directoryApi';
import { mergeDirectories } from '@/modules/directories/constants/directories';
import {
  getApiError,
  useLtrGetRecipientsQuery,
} from '@/modules/lettermodule/services/letters.api';
import { useAppSelector } from '@/store';
import { hasPermission, hasAnyPermission } from '@/modules/authmodule/utils/permissions';
import { useToast } from '@/components/ToastProvider';

interface UsersManagerProps {
  onBackToDashboard: () => void;
  directories: Directory[];
  onNavigateToRolesAssignments?: (userId?: number) => void;
}

const DEFAULT_STAFF: User[] = [
  {
    id: 1,
    user_id: 1,
    employee_number: 'EMP-001',
    first_name: 'Bezabih',
    last_name: 'Alemu',
    full_name: 'Dr. Bezabih Alemu',
    username: 'dr_bezabih',
    email: 'bezabih.alemu@hzsitd.gov.et',
    phone: '+251 91 122 3344',
    role: 'Department Head',
    position_title: 'Head of Department',
    directory_id: 1,
    directory_name: 'Executive Office & Department Leadership',
    account_status: 'active'
  },
  {
    id: 2,
    user_id: 2,
    employee_number: 'EMP-002',
    first_name: 'Yohannes',
    last_name: 'Haile',
    full_name: 'Eng. Yohannes Haile',
    username: 'eng_yohannes',
    email: 'yohannes.haile@hzsitd.gov.et',
    phone: '+251 91 233 4455',
    role: 'Directory Lead',
    position_title: 'Director, Software Development & Systems',
    directory_id: 2,
    directory_name: 'Software Development & Systems Directorate',
    account_status: 'active'
  },
  {
    id: 4,
    user_id: 4,
    employee_number: 'EMP-004',
    first_name: 'Almaz',
    last_name: 'Tesfaye',
    full_name: 'Almaz Tesfaye',
    username: 'almaz_t',
    email: 'almaz.tesfaye@hzsitd.gov.et',
    phone: '+251 91 344 5566',
    role: 'Officer',
    position_title: 'Senior Systems Analysis Officer',
    directory_id: 2,
    directory_name: 'Software Development & Systems Directorate',
    account_status: 'active'
  },
  {
    id: 7,
    user_id: 7,
    employee_number: 'EMP-007',
    first_name: 'Abebe',
    last_name: 'Kebede',
    full_name: 'Abebe Kebede',
    username: 'abebe_k',
    email: 'abebe.kebede@hzsitd.gov.et',
    phone: '+251 91 455 6677',
    role: 'Officer',
    position_title: 'Zonal Network Support Officer',
    directory_id: 3,
    directory_name: 'IT Infrastructure & Network Administration',
    account_status: 'pending'
  },
  {
    id: 8,
    user_id: 8,
    employee_number: 'EMP-008',
    first_name: 'Solomon',
    last_name: 'Bekele',
    full_name: 'Solomon Bekele',
    username: 'admin_solomon',
    email: 'solomon.bekele@hzsitd.gov.et',
    phone: '+251 91 566 7788',
    role: 'System Admin',
    position_title: 'Lead IT Systems Administrator',
    directory_id: 1,
    directory_name: 'Executive Office & Department Leadership',
    account_status: 'active'
  }
];

export const UsersManager: React.FC<UsersManagerProps> = ({
  onBackToDashboard,
  directories,
  onNavigateToRolesAssignments,
}) => {
  const currentUser = useAppSelector((state) => state.auth.user);
  const activeRole = useAppSelector((state) => state.auth.activeRole);
  const toast = useToast();
  const isAdmin = activeRole === 'System Admin';
  const ownDirId = currentUser?.directory_id ? Number(currentUser.directory_id) : undefined;
  const canCreateUsers = isAdmin && hasPermission(currentUser, activeRole, 'user.create');
  const canManageStatus = isAdmin && hasPermission(currentUser, activeRole, 'user.manage_status');
  const canResetPassword = isAdmin && hasPermission(currentUser, activeRole, 'user.reset_password');
  const canAssignRoles =
    isAdmin &&
    hasAnyPermission(currentUser, activeRole, [
      'role_assignment.create',
      'role_assignment.update',
    ]);
  const canReadRoleAssignments = isAdmin;

  const {
    data: adminUsersData,
    isLoading: isAdminUsersLoading,
    isError: isAdminUsersError,
    refetch: refetchAdminUsers,
  } = useGetAdminUsersListQuery(undefined, { skip: !isAdmin });
  const {
    data: dirUsersData,
    isLoading: isDirUsersLoading,
    isError: isDirUsersError,
    refetch: refetchDirUsers,
  } = useGetDirectoryUsersQuery(ownDirId as number, { skip: isAdmin || !ownDirId });
  const { data: recipientsLookupData } = useLtrGetRecipientsQuery('', { skip: isAdmin });
  const { data: rolesData } = useGetRolesListQuery(undefined, {
    skip: !canReadRoleAssignments,
  });
  const { data: assignmentsData } = useGetRoleAssignmentsQuery(undefined, {
    skip: !canReadRoleAssignments,
  });
  const [createUserApi, { isLoading: isCreating }] = useCreateAdminUserMutation();
  const [setUserStatusApi] = useSetUserStatusMutation();
  const [resetPasswordApi, { isLoading: isResettingPassword }] = useResetUserPasswordByAdminMutation();
  const [createAssignmentApi, { isLoading: isAssigningRole }] = useCreateRoleAssignmentMutation();
  const [deactivateAssignmentApi] = useDeactivateRoleAssignmentMutation();

  const isUsersLoading = isAdmin ? isAdminUsersLoading : isDirUsersLoading;
  const isUsersError = isAdmin
    ? isAdminUsersError
    : isDirUsersError && !(recipientsLookupData && recipientsLookupData.length > 0);
  const refetchUsers = () => {
    if (isAdmin) refetchAdminUsers();
    else if (ownDirId) refetchDirUsers();
  };

  const [localStaff, setLocalStaff] = useState<User[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusBusyId, setStatusBusyId] = useState<number | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Reset Password Modal
  const [resetModalUser, setResetModalUser] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  // Assign Role & Department Modal (Step 2 after creating user)
  const [assignModalUser, setAssignModalUser] = useState<User | null>(null);
  const [assignRoleId, setAssignRoleId] = useState<number | ''>('');
  const [assignDirId, setAssignDirId] = useState<number | ''>('');
  const [assignFeedback, setAssignFeedback] = useState<string | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [confirmingAssign, setConfirmingAssign] = useState(false);
  const [recentlyCreatedUserId, setRecentlyCreatedUserId] = useState<number | null>(null);

  // Synchronize directories across custom additions and defaults
  const [dirsUpdateTick, setDirsUpdateTick] = useState(0);
  useEffect(() => {
    const handleUpdate = () => setDirsUpdateTick((t) => t + 1);
    window.addEventListener('hzsitd_directories_updated', handleUpdate);
    return () => window.removeEventListener('hzsitd_directories_updated', handleUpdate);
  }, []);

  const availableDirectories = useMemo(
    () => mergeDirectories(directories),
    [directories, dirsUpdateTick]
  );

  // Form State (Step 1: Pure User Creation — role & department assigned afterwards)
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [employeeNumber, setEmployeeNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [initialAccountStatus, setInitialAccountStatus] = useState<AccountStatus>('active');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const rolesList = rolesData?.data || [];
  const assignableRoles = useMemo(
    () =>
      rolesList.filter(
        (r) => !(Number(r.role_id) === 1 || /^system\s*admin$/i.test((r.role_name || '').trim()))
      ),
    [rolesList]
  );
  const assignmentsList: RoleAssignmentRecord[] = assignmentsData?.data || [];

  const staffList: User[] = useMemo(() => {
    const rolesById = new Map<number, string>(
      rolesList.map((r) => [Number(r.role_id), r.role_name])
    );
    const assignByUser = new Map<number, RoleAssignmentRecord[]>();
    assignmentsList.forEach((a) => {
      if (a.is_active) {
        const uid = Number(a.user_id);
        const existing = assignByUser.get(uid) || [];
        existing.push(a);
        assignByUser.set(uid, existing);
      }
    });

    const recipientsById = new Map(
      (recipientsLookupData || []).map((r) => [Number(r.user_id), r])
    );

    const mapRawUsers = (rows: any[], scopedDirId?: number): User[] =>
      rows.map((u: any) => {
        const uid = Number(u.user_id ?? u.id);
        const userAssignments = assignByUser.get(uid) || [];
        const primaryAssign = userAssignments[0];
        const recipientMeta = recipientsById.get(uid);
        const isCurrentUser =
          Boolean(currentUser?.id || currentUser?.user_id) &&
          uid === Number(currentUser?.id ?? currentUser?.user_id);

        const roleName =
          u.role_name ||
          (isCurrentUser && !isAdmin ? activeRole : undefined) ||
          (primaryAssign ? rolesById.get(Number(primaryAssign.role_id)) : undefined) ||
          recipientMeta?.role_name ||
          (isCurrentUser ? currentUser?.position_title || activeRole : '') ||
          '';

        const lowerRole = roleName.toLowerCase();
        const mappedRole: UserRole =
          lowerRole.includes('admin')
            ? 'System Admin'
            : lowerRole.includes('head')
            ? 'Department Head'
            : lowerRole.includes('director') || lowerRole.includes('lead')
            ? 'Directory Lead'
            : 'Officer';

        const resolvedDirId =
          u.directory_id ??
          primaryAssign?.directory_id ??
          recipientMeta?.directory_id ??
          scopedDirId;
        const dirObj = availableDirectories.find(
          (d) => Number(d.id || d.directory_id) === Number(resolvedDirId)
        );
        const resolvedDirName =
          u.directory_name ||
          recipientMeta?.directory_name ||
          dirObj?.name ||
          dirObj?.directory_name ||
          (isCurrentUser ? currentUser?.directory_name : undefined);

        return {
          id: uid,
          user_id: uid,
          employee_number: u.employee_number,
          first_name: u.first_name,
          last_name: u.last_name,
          full_name: u.full_name || `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email,
          username: (u.email || '').split('@')[0],
          email: u.email,
          phone: u.phone,
          role: mappedRole,
          position_title:
            u.position_title || roleName || (isAdmin ? 'Unassigned Staff' : mappedRole),
          directory_id: resolvedDirId,
          directory_name: resolvedDirName,
          role_assignments: userAssignments.map((a) => {
            const d = availableDirectories.find(
              (dir) => Number(dir.id || dir.directory_id) === Number(a.directory_id)
            );
            return {
              role_id: a.role_id,
              directory_id: a.directory_id,
              role_name: rolesById.get(Number(a.role_id)) || `Role #${a.role_id}`,
              directory_name: d?.name || d?.directory_name || `Dept #${a.directory_id}`,
            };
          }),
          account_status: (u.account_status || 'active') as AccountStatus,
          clearance_level: u.clearance_level,
          can_sign: u.can_sign,
          can_seal: u.can_seal,
          is_cross_directorate: u.is_cross_directorate,
          must_change_password: u.must_change_password,
        };
      });

    if (isAdmin) {
      const rawUsers = adminUsersData?.data;
      if (!Array.isArray(rawUsers)) return localStaff;
      return mapRawUsers(rawUsers);
    }

    if (!ownDirId) return [];

    const dirUsers = dirUsersData?.data;
    if (Array.isArray(dirUsers)) {
      return mapRawUsers(dirUsers, ownDirId).filter(
        (u) => Number(u.directory_id) === Number(ownDirId)
      );
    }

    // Fallback if caller lacks directory.read: derive strictly own-directorate roster from recipients
    const dirRecipients = (recipientsLookupData || []).filter(
      (r) => Number(r.directory_id) === Number(ownDirId)
    );
    const mapped = mapRawUsers(
      dirRecipients.map((r) => ({
        user_id: r.user_id,
        full_name: r.full_name,
        email: r.email,
        role_name: r.role_name,
        directory_id: r.directory_id,
        directory_name: r.directory_name,
      })),
      ownDirId
    );
    if (currentUser && !mapped.some((u) => Number(u.id) === Number(currentUser.id))) {
      return [
        {
          ...currentUser,
          role: activeRole,
          directory_id: ownDirId,
        },
        ...mapped,
      ];
    }
    return mapped;
  }, [
    isAdmin,
    ownDirId,
    adminUsersData?.data,
    dirUsersData?.data,
    recipientsLookupData,
    rolesList,
    assignmentsList,
    availableDirectories,
    localStaff,
    currentUser,
    activeRole,
  ]);

  const generateNextEmployeeNumber = () => {
    const existingNums = staffList
      .map((u) => {
        const match = u.employee_number?.match(/EMP-(\d+)/i);
        return match ? parseInt(match[1], 10) : null;
      })
      .filter((n): n is number => n !== null);

    const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : staffList.length + 1;
    return `EMP-${String(nextNum).padStart(3, '0')}`;
  };

  const handleOpenCreateModal = () => {
    setFirstName('');
    setLastName('');
    setEmail('');
    setEmployeeNumber(generateNextEmployeeNumber());
    setPhone('+251 91 ');
    setPassword('');
    setInitialAccountStatus('active');
    setFormError(null);
    setFormSuccess(null);
    setRecentlyCreatedUserId(null);
    setIsModalOpen(true);
  };

  const openAssignModal = (user: User) => {
    setAssignModalUser(user);
    setAssignRoleId(assignableRoles[0]?.role_id ?? '');
    setAssignDirId(
      Number(availableDirectories[0]?.id || availableDirectories[0]?.directory_id || '') || ''
    );
    setAssignFeedback(null);
    setAssignError(null);
    setConfirmingAssign(false);
  };

  const handleAssignRoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalUser || !assignRoleId || !assignDirId) {
      setAssignError('Please choose both a role and a department.');
      return;
    }
    if (!confirmingAssign) {
      setConfirmingAssign(true);
      return;
    }
    setAssignError(null);
    setAssignFeedback(null);
    try {
      await createAssignmentApi({
        user_id: assignModalUser.id,
        role_id: Number(assignRoleId),
        directory_id: Number(assignDirId),
        is_active: true,
      }).unwrap();
      setConfirmingAssign(false);
      setAssignFeedback('Role and department assigned successfully.');
      refetchUsers();
    } catch (err: any) {
      setConfirmingAssign(false);
      setAssignError(getApiError(err).message || 'Failed to assign role and department.');
    }
  };

  const handleDeactivateAssignment = async (assignmentId: number) => {
    setAssignError(null);
    try {
      await deactivateAssignmentApi(assignmentId).unwrap();
      refetchUsers();
    } catch (err: any) {
      setAssignError(getApiError(err).message || 'Failed to remove assignment.');
    }
  };

  const handleGeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let generated = 'HZS@';
    for (let i = 0; i < 6; i++) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(generated);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const firstErr = validateTextRange(firstName, {
      label: 'First Name',
      required: true,
      min: 2,
      max: 100,
    });
    const lastErr = validateTextRange(lastName, {
      label: 'Last Name',
      required: true,
      min: 2,
      max: 100,
    });
    const emailErr = isValidEmail(email)
      ? null
      : 'Please enter a valid official email address.';
    const empErr = validateTextRange(employeeNumber, {
      label: 'Staff / Employee ID',
      required: false,
      min: 2,
      max: 50,
    });
    const phoneErr = validateOptionalPhone(phone);
    const passErr = validatePassword(password, 'Temporary password');

    const firstFailure = firstErr || lastErr || emailErr || empErr || phoneErr || passErr;
    if (firstFailure) {
      setFormError(firstFailure);
      return;
    }

    const normalizedPhone = phone.trim();
    const payload = {
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      email: email.trim(),
      employee_number: employeeNumber.trim() || undefined,
      phone: normalizedPhone && normalizedPhone !== '+251 91' ? normalizedPhone : undefined,
      password,
      account_status: initialAccountStatus,
    };

    try {
      const res = await createUserApi(payload).unwrap();
      const newUserId = Number(res?.data?.user_id || res?.data?.id || 0);
      if (newUserId && initialAccountStatus === 'active') {
        try {
          await setUserStatusApi({ user_id: newUserId, account_status: 'active' }).unwrap();
        } catch (statusErr) {
          console.warn('Auto-activation note:', statusErr);
        }
      }

      setRecentlyCreatedUserId(newUserId || null);
      setFormSuccess(
        'User account created! Next, assign a role and department below or on the Roles & Permissions page.'
      );
      refetchUsers();
    } catch (err: any) {
      console.error('Failed to create user on server:', err);
      const apiMsg = getApiError(err).message;
      setFormError(apiMsg || 'Could not create user account on server.');
    }
  };

  const handleToggleStatus = async (user: User, newStatus: AccountStatus) => {
    setStatusBusyId(user.id);
    try {
      await setUserStatusApi({ user_id: user.id, account_status: newStatus }).unwrap();
      toast.success(
        newStatus === 'active'
          ? `${user.full_name} is now active.`
          : `${user.full_name} account updated to ${newStatus}.`
      );
      refetchUsers();
    } catch (err: any) {
      toast.error(getApiError(err).message || 'Could not update account status.');
    } finally {
      setStatusBusyId(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalUser) return;
    setResetError(null);
    setResetSuccess(null);
    const passErr = validatePassword(newPassword, 'New password');
    if (passErr) {
      setResetError(passErr);
      return;
    }

    try {
      const res = await resetPasswordApi({
        user_id: resetModalUser.id,
        new_password: newPassword,
      }).unwrap();
      const msg = res?.message || `Password reset for ${resetModalUser.full_name}.`;
      setResetSuccess(msg);
      toast.success(msg);
      setTimeout(() => {
        setResetModalUser(null);
        setNewPassword('');
        setResetSuccess(null);
        setResetError(null);
      }, 900);
    } catch (err: any) {
      const msg = getApiError(err).message || 'Failed to reset staff password.';
      setResetError(msg);
      toast.error(msg);
    }
  };

  const filteredStaff = staffList.filter((u) => {
    const matchesSearch =
      u.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.employee_number && u.employee_number.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus =
      isAdmin ? (statusFilter === 'all' || u.account_status === statusFilter) : true;

    const matchesRole =
      !isAdmin ? (roleFilter === 'all' || u.role === roleFilter) : true;

    return matchesSearch && matchesStatus && matchesRole;
  });

  const pendingCount = staffList.filter((u) => u.account_status === 'pending').length;

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* Top Header Card (Role-Adaptive: Executive Directory vs IT RBAC) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-slate-200 rounded-2xl shadow-sm">
        <div>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 transition mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard Overview</span>
          </button>
          <h1 className="font-serif-executive text-2xl sm:text-3xl text-slate-900 flex items-center gap-2.5">
            {isAdmin ? (
              <Shield className="w-7 h-7 text-purple-600" />
            ) : (
              <Users className="w-7 h-7 text-emerald-600" />
            )}
            <span>
              {isAdmin
                ? 'Staff Accounts & Access Management'
                : `${currentUser?.directory_name || 'Department'} Staff`}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {isAdmin
              ? 'Manage user accounts, role permissions, approval states, and credentials.'
              : `Staff members assigned to ${currentUser?.directory_name || 'your directorate'}.`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isAdmin ? (
            <>
              {pendingCount > 0 && (
                <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 animate-pulse">
                  {pendingCount} Pending Approval
                </span>
              )}
              {canCreateUsers && (
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 transition shadow-sm cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Create User Account</span>
                </button>
              )}
            </>
          ) : (
            <span className="text-xs font-bold px-3.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200">
              {staffList.length} {staffList.length === 1 ? 'Team Member' : 'Team Members'}
            </span>
          )}
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-2 overflow-x-auto">
          {isAdmin ? (
            ['all', 'active', 'pending', 'suspended'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  statusFilter === tab
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab === 'all' ? 'All Personnel' : tab}
              </button>
            ))
          ) : (
            [
              { id: 'all', label: 'All Staff' },
              { id: 'Directory Lead', label: 'Directors' },
              { id: 'Officer', label: 'Officers' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  roleFilter === tab.id
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))
          )}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, or employee ID..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {isUsersError && (
        <div className="p-4 rounded-2xl border border-red-200 bg-red-50 flex items-center justify-between text-xs text-red-700">
          <span>Could not load staff accounts from backend (`/users`).</span>
          <button
            type="button"
            onClick={() => refetchUsers()}
            className="px-3 py-1 rounded-lg bg-white border border-red-200 font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Staff Grid */}
      {isUsersLoading ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
          Loading personnel directory from server...
        </div>
      ) : filteredStaff.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
          No personnel accounts match your filter.
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredStaff.map((user) => {
          const isPending = user.account_status === 'pending';
          const isSuspended = user.account_status === 'suspended';

          return (
            <div
              key={user.id}
              className={`p-5 rounded-2xl bg-white border shadow-sm flex flex-col justify-between transition-all ${
                isPending
                  ? 'border-amber-300 ring-1 ring-amber-300/50'
                  : 'border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                    {user.full_name.charAt(0)}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        user.role === 'Department Head'
                          ? 'bg-rose-100 text-rose-800'
                          : user.role === 'Directory Lead'
                          ? 'bg-blue-100 text-blue-800'
                          : user.role === 'System Admin'
                          ? 'bg-purple-100 text-purple-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {user.role}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                        isPending
                          ? 'bg-amber-100 text-amber-800'
                          : isSuspended
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {user.account_status}
                    </span>
                  </div>
                </div>

                <h3 className="font-bold text-sm text-slate-900">{user.full_name}</h3>
                <div className="text-[11px] text-slate-500 mt-0.5">{user.position_title}</div>

                <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>Staff ID:</span>
                    <span className="font-mono text-emerald-700 font-semibold">{user.employee_number || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 truncate">
                    <span>Email:</span>
                    <span className="text-slate-700 font-mono text-[11px] truncate max-w-[170px]">{user.email}</span>
                  </div>
                  {user.phone && (
                    <div className="flex justify-between text-slate-500">
                      <span>Phone:</span>
                      <span className="text-slate-700">{user.phone}</span>
                    </div>
                  )}
                  {user.clearance_level && (
                    <div className="flex justify-between text-slate-500">
                      <span>Clearance:</span>
                      <span className="text-slate-800 font-medium truncate max-w-[170px]">{user.clearance_level.split('-')[0].trim()}</span>
                    </div>
                  )}
                  {(user.can_sign || user.can_seal) && (
                    <div className="flex items-center gap-1.5 pt-1.5 text-[10px] text-slate-600 font-semibold border-t border-slate-100">
                      {user.can_sign && (
                        <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200">
                          <PenTool className="w-2.5 h-2.5" /> Signatory
                        </span>
                      )}
                      {user.can_seal && (
                        <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded border border-blue-200">
                          <Stamp className="w-2.5 h-2.5" /> Seal Custodian
                        </span>
                      )}
                    </div>
                  )}
                  {(user.role_assignments && user.role_assignments.length > 0) ? (
                    <div className="pt-1.5 border-t border-slate-100 space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Assigned Roles &amp; Departments
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {user.role_assignments.map((ra, idx) => (
                          <span
                            key={`${ra.role_id}-${ra.directory_id}-${idx}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-semibold"
                          >
                            {ra.role_name} · {ra.directory_name}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : isAdmin ? (
                    <div className="pt-1.5 border-t border-slate-100 text-[10px] text-amber-700 font-semibold">
                      No role &amp; department assigned yet
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Action Buttons: Role-Adaptive (Quick Contact for Executive/Staff vs IT Admin Actions) */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                {!isAdmin ? (
                  <>
                    <a
                      href={`mailto:${user.email}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-semibold bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 transition"
                      title={`Send official email to ${user.email}`}
                    >
                      <Mail className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600" />
                      <span>Official Email</span>
                    </a>
                    {user.phone && (
                      <a
                        href={`tel:${user.phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center justify-center py-1.5 px-3 rounded-lg text-xs font-semibold bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 transition gap-1.5"
                        title={`Call ${user.phone}`}
                      >
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>Call</span>
                      </a>
                    )}
                  </>
                ) : (
                  <>
                    {canAssignRoles &&
                      Number(user.id) !== 1 &&
                      !['admin@example.gov.et', 'newadmin@email.com'].includes(
                        (user.email || '').toLowerCase()
                      ) && (
                        <button
                          type="button"
                          onClick={() => openAssignModal(user)}
                          className="text-xs text-purple-700 hover:text-purple-900 bg-purple-50 hover:bg-purple-100 px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>Assign Role / Dept</span>
                        </button>
                      )}

                    {isPending && canManageStatus ? (
                      <button
                        type="button"
                        disabled={statusBusyId === user.id}
                        onClick={() => handleToggleStatus(user, 'active')}
                        className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 transition cursor-pointer"
                      >
                        {statusBusyId === user.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>{statusBusyId === user.id ? 'Activating…' : 'Approve & Activate'}</span>
                      </button>
                    ) : (
                      <>
                        {canResetPassword && (
                          <button
                            type="button"
                            onClick={() => {
                              setResetError(null);
                              setResetSuccess(null);
                              setNewPassword('');
                              setResetModalUser(user);
                            }}
                            className="text-xs text-slate-600 hover:text-slate-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Key className="w-3.5 h-3.5 text-slate-400" />
                            <span>Reset Pass</span>
                          </button>
                        )}

                        {canManageStatus &&
                          Number(user.id) !== 1 &&
                          !['admin@example.gov.et', 'newadmin@email.com'].includes(
                            (user.email || '').toLowerCase()
                          ) && (
                            <button
                              type="button"
                              disabled={statusBusyId === user.id}
                              onClick={() =>
                                handleToggleStatus(user, isSuspended ? 'active' : 'suspended')
                              }
                              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg disabled:opacity-60 transition cursor-pointer ${
                                isSuspended
                                  ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                  : 'text-rose-600 hover:bg-rose-50'
                              }`}
                            >
                              {statusBusyId === user.id && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>
                                {statusBusyId === user.id
                                  ? 'Updating…'
                                  : isSuspended
                                  ? 'Reactivate'
                                  : 'Suspend'}
                              </span>
                            </button>
                          )}
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Create User Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/90 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shadow-xs">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Step 1: Create Civil Servant User Account</h3>
                  <p className="text-xs text-slate-500">Create the user account first, then assign roles &amp; departments on the Roles &amp; Permissions page</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleCreateUser} noValidate className="flex-1 overflow-y-auto p-6 space-y-6">
              {formSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-2.5">
                  <div className="flex gap-2.5 items-center">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold">{formSuccess}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap pl-6">
                    {recentlyCreatedUserId && canAssignRoles && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetUser = staffList.find((u) => u.id === recentlyCreatedUserId) || {
                            id: recentlyCreatedUserId,
                            user_id: recentlyCreatedUserId,
                            full_name: `${firstName} ${lastName}`.trim() || email,
                            username: email.split('@')[0],
                            email,
                            role: 'Officer' as UserRole,
                            position_title: 'Unassigned Staff',
                          };
                          setIsModalOpen(false);
                          openAssignModal(targetUser);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-[11px] transition cursor-pointer"
                      >
                        <Shield className="w-3.5 h-3.5" />
                        <span>Assign Role &amp; Department Now</span>
                      </button>
                    )}
                    {onNavigateToRolesAssignments && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsModalOpen(false);
                          onNavigateToRolesAssignments(recentlyCreatedUserId ?? undefined);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 font-bold text-[11px] transition cursor-pointer"
                      >
                        <span>Open Roles &amp; Permissions Page</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
              {formError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex gap-2.5 items-center">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="font-medium">{formError}</span>
                </div>
              )}

              {/* SECTION 1: CIVIL SERVANT IDENTITY */}
              <div className="space-y-3.5">
                <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Section 1: Civil Servant Identity &amp; Designation
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">First Name *</label>
                    <input
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="e.g. Dawit"
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Last Name *</label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="e.g. Tadesse"
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Official Email *</label>
                    <div className="relative">
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@hzsitd.gov.et"
                        required
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
                      />
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Official Phone Number</label>
                    <div className="relative">
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+251 91 100 0000"
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
                      />
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Staff / Employee ID</label>
                    <button
                      type="button"
                      onClick={() => setEmployeeNumber(generateNextEmployeeNumber())}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-purple-700 hover:text-purple-800 transition cursor-pointer"
                      title="Auto-calculate next sequential ID"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>Auto-Assign</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={employeeNumber}
                      onChange={(e) => setEmployeeNumber(e.target.value)}
                      placeholder="EMP-010"
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium focus:ring-2 focus:ring-purple-500 focus:outline-none"
                    />
                    <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Optional unique employee number (per official API specification).
                  </p>
                </div>
              </div>

              {/* SECTION 2: SECURITY & ONBOARDING CREDENTIALS */}
              <div className="space-y-3.5">
                <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Section 2: Security &amp; Credentials
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700">Temporary Password *</label>
                      <button
                        type="button"
                        onClick={handleGeneratePassword}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-purple-700 hover:text-purple-800 transition cursor-pointer"
                        title="Generate a random secure temporary password"
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>Generate</span>
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min. 8 characters"
                        minLength={8}
                        required
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:ring-2 focus:ring-purple-500 focus:outline-none"
                      />
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Must be at least 8 characters (or click Generate).
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Account Status</label>
                    <select
                      value={initialAccountStatus}
                      onChange={(e) => setInitialAccountStatus(e.target.value as AccountStatus)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none text-slate-800 font-medium"
                    >
                      <option value="active">Active (Immediate Login Permitted)</option>
                      <option value="pending">Pending HR / Verification</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isCreating ||
                    firstName.trim().length < 2 ||
                    lastName.trim().length < 2 ||
                    !isValidEmail(email) ||
                    password.length < 8
                  }
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer flex items-center gap-2"
                >
                  {isCreating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  <span>{isCreating ? 'Creating User…' : 'Create User Account'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Step 2: Assign Role & Department Modal */}
      {assignModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/90">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Assign Role &amp; Department
                </h3>
                <p className="text-xs text-slate-500">
                  {assignModalUser.full_name} ({assignModalUser.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalUser(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {assignFeedback && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{assignFeedback}</span>
                </div>
              )}
              {assignError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{assignError}</span>
                </div>
              )}

              {/* Current Active Assignments */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Current Active Assignments
                </div>
                {assignmentsList.filter((a) => Number(a.user_id) === assignModalUser.id && a.is_active).length === 0 ? (
                  <p className="text-xs text-slate-500 italic bg-slate-50 p-3 rounded-xl border border-dashed border-slate-200">
                    No active role &amp; department assignments yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {assignmentsList
                      .filter((a) => Number(a.user_id) === assignModalUser.id && a.is_active)
                      .map((a) => {
                        const rName =
                          rolesList.find((r) => Number(r.role_id) === Number(a.role_id))?.role_name ||
                          `Role #${a.role_id}`;
                        const dObj = availableDirectories.find(
                          (d) => Number(d.id || d.directory_id) === Number(a.directory_id)
                        );
                        return (
                          <div
                            key={a.assignment_id}
                            className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                          >
                            <div>
                              <span className="font-bold text-slate-900">{rName}</span>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className="text-slate-700">
                                {dObj?.name || dObj?.directory_name || `Dept #${a.directory_id}`}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeactivateAssignment(a.assignment_id)}
                              className="text-[11px] font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Add Assignment Form */}
              <form onSubmit={handleAssignRoleSubmit} className="space-y-3 pt-3 border-t border-slate-100">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Role *</label>
                    <select
                      value={assignRoleId}
                      onChange={(e) => {
                        setAssignRoleId(Number(e.target.value));
                        setConfirmingAssign(false);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none font-semibold text-slate-800"
                      required
                    >
                      <option value="">Select Role...</option>
                      {assignableRoles.map((r) => (
                        <option key={r.role_id} value={r.role_id}>
                          {r.role_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Department / Directorate *</label>
                    <select
                      value={assignDirId}
                      onChange={(e) => {
                        setAssignDirId(Number(e.target.value));
                        setConfirmingAssign(false);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none font-semibold text-slate-800"
                      required
                    >
                      <option value="">Select Department...</option>
                      {availableDirectories.map((d) => {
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
                  Selecting an option only previews it — click Confirm Change to save on the server.
                </p>

                {confirmingAssign ? (
                  <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 flex flex-wrap items-center justify-between gap-2.5">
                    <span className="text-xs font-semibold text-purple-900">
                      Confirm assigning{' '}
                      <strong>
                        {assignableRoles.find((r) => r.role_id === Number(assignRoleId))?.role_name ||
                          'Role'}
                      </strong>{' '}
                      to <strong>{assignModalUser.full_name}</strong>?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isAssigningRole}
                        onClick={() => setConfirmingAssign(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isAssigningRole || !assignRoleId || !assignDirId}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 cursor-pointer"
                      >
                        {isAssigningRole ? (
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
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    {onNavigateToRolesAssignments ? (
                      <button
                        type="button"
                        onClick={() => {
                          const uid = assignModalUser.id;
                          setAssignModalUser(null);
                          onNavigateToRolesAssignments(uid);
                        }}
                        className="text-xs font-semibold text-purple-700 hover:text-purple-900 cursor-pointer"
                      >
                        Open Full Roles &amp; Permissions Page →
                      </button>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAssignModalUser(null)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Close
                      </button>
                      <button
                        type="submit"
                        disabled={isAssigningRole || !assignRoleId || !assignDirId}
                        className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 cursor-pointer"
                      >
                        Assign Role &amp; Dept
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Admin Reset Password Modal */}
      {resetModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <h3 className="text-sm font-bold text-slate-900">Reset Staff Password</h3>
              <button onClick={() => setResetModalUser(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} noValidate className="p-5 space-y-4">
              {resetSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex gap-2 items-center">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{resetSuccess}</span>
                </div>
              )}
              {resetError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex gap-2 items-center">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{resetError}</span>
                </div>
              )}
              <p className="text-xs text-slate-600">
                Setting new password for <strong className="text-slate-900">{resetModalUser.full_name}</strong> ({resetModalUser.email}).
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (Min. 8 chars)</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isResettingPassword}
                  onClick={() => setResetModalUser(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResettingPassword || newPassword.trim().length < 8}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isResettingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isResettingPassword ? 'Resetting…' : 'Reset Password'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default UsersManager;
