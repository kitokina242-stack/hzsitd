'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useAppSelector, useAppDispatch } from '@/store';
import { apiSlice } from '@/store/apiSlice';
import { logout } from '@/modules/authmodule/features/authSlice';
import {
  useGetLettersQuery,
  useGetInboxLettersQuery,
  useGetOutboxLettersQuery,
  useExecuteLetterActionMutation,
  WorkflowAction,
} from '../services/letterApi';
import { useGetDirectoriesQuery, useGetMeQuery, useGetUsersQuery } from '@/modules/authmodule/services/authApi';
import { useGetDirectoryUsersQuery } from '@/modules/directories/services/directoryApi';
import { getApiError, useLtrGetRecipientsQuery } from '../services/letters.api';
import { hasPermission, hasAnyPermission } from '@/modules/authmodule/utils/permissions';
import { SidebarNav } from '../components/SidebarNav';
import { GlobalSearchBar } from '../components/GlobalSearchBar';
import { useToast } from '@/components/ToastProvider';
import {
  useGetRoleAssignmentsQuery,
  useGetRolesListQuery,
} from '@/modules/users/services/userManagementApi';
import {
  useGetSignaturesQuery,
  useGetStampsQuery,
  useGetTemplatesQuery,
} from '../services/securityAssetsApi';
import { useGetAuditLogsQuery } from '@/modules/audit/services/auditApi';
import { User, UserRole } from '@/types/auth';
import { mergeDirectories } from '@/modules/directories/constants/directories';
import { Letter } from '@/types/letter';
import { MetricCard } from '../components/MetricCard';
import { stripHtml } from '../utils/letterTemplate';
import { LetterTable } from '../components/LetterTable';
import { LetterDetailsSheet } from '../components/LetterDetailsSheet';
import { FullDocumentModal } from '../components/FullDocumentModal';
import { ComposeModal } from '../components/ComposeModal';
import { AssignMinuteModal } from '../components/AssignMinuteModal';
import { RoleSwitcher } from '@/modules/authmodule/components/RoleSwitcher';
import { UserProfileModal } from '@/modules/authmodule/components/UserProfileModal';
import { MessagingDrawer } from '@/modules/messagemodule/components/MessagingDrawer';
import { DirectoriesManager } from '@/modules/directories/components/DirectoriesManager';
import { UsersManager } from '@/modules/users/components/UsersManager';
import { AuditLogViewer } from '@/modules/audit/components/AuditLogViewer';
import { WebsiteCmsManager } from '@/modules/website/components/WebsiteCmsManager';
import { StampsManager } from '@/modules/system/components/StampsManager';
import { SignaturesManager } from '@/modules/system/components/SignaturesManager';
import { TemplatesManager } from '@/modules/system/components/TemplatesManager';
import { RolesPermissionsManager } from '@/modules/system/components/RolesPermissionsManager';
import { useSocket } from '@/modules/messagemodule/hooks/useSocket';
import { NotificationDropdown } from '@/modules/messagemodule/components/NotificationDropdown';
import { StatusPill } from '../components/StatusPill';
import { PriorityBadge } from '../components/PriorityBadge';
import {
  Search,
  Building2,
  Plus,
  Home,
  Mail,
  Send,
  FileText,
  Archive,
  Shield,
  CheckSquare,
  Layers,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Folder,
  Users,
  Settings,
  Download,
  RotateCcw,
  ArrowLeft,
  Clock,
  Printer,
  Share2,
  UserCheck,
  AlertTriangle,
  FileEdit,
  CornerDownRight,
  Paperclip,
  ExternalLink,
  LogOut,
  MessageSquare,
  Key,
  Loader2,
} from 'lucide-react';

export type NavKey =
  | 'dashboard'
  | 'inbox'
  | 'sent'
  | 'drafts'
  | 'archived'
  | 'endorsements'
  | 'clearance'
  | 'directives'
  | 'directory'
  | 'directories'
  | 'audit'
  | 'users'
  | 'stamps'
  | 'signatures'
  | 'templates'
  | 'roles'
  | 'settings';

interface LetterSubjectCellProps {
  letter: Letter;
  onOpenPdf?: (id: number) => void;
}

const LetterSubjectCell: React.FC<LetterSubjectCellProps> = ({ letter, onOpenPdf }) => (
  <div className="max-w-xl">
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="font-semibold text-slate-900 truncate" title={letter.subject}>
        {letter.subject}
      </span>
      {Boolean(letter.has_pdf) && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenPdf?.(letter.id);
          }}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 hover:bg-red-200 transition flex-shrink-0"
          title="Open Scanned PDF Original"
        >
          <FileText className="w-2.5 h-2.5" />
          PDF
        </button>
      )}
      {Boolean(letter.attachment_count && Number(letter.attachment_count) > 0) && (
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 flex-shrink-0"
          title={`${letter.attachment_count} attachment(s)`}
        >
          <Paperclip className="w-2.5 h-2.5" />
          {letter.attachment_count}
        </span>
      )}
    </div>
    <div className="text-[10px] text-slate-400 truncate mt-0.5">{stripHtml(letter.body)}</div>
  </div>
);

export const LetterDashboardLayout: React.FC = () => {
  useSocket(); // Real-time socket listeners & RTK cache invalidation

  const router = useRouter();
  const [hasMounted, setHasMounted] = useState(false);
  const isHydrated = useAppSelector((state) => state.auth.hydrated);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const activeRole = useAppSelector((state) => state.auth.activeRole);
  const currentUser = useAppSelector((state) => state.auth.user);
  const authToken = useAppSelector((state) => state.auth.token);
  const isSocketConnected = useAppSelector((state) => state.message.isConnected);
  const dispatch = useAppDispatch();
  const toast = useToast();

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const isClientReady = hasMounted && Boolean(isHydrated);

  useEffect(() => {
    if (isClientReady && !isAuthenticated) {
      router.replace('/login');
    }
  }, [isClientReady, isAuthenticated, router]);

  const handleLogout = () => {
    try {
      localStorage.removeItem('hzsitd_token');
      localStorage.removeItem('hzsitd_user');
      localStorage.removeItem('hzsitd_refresh_token');
      sessionStorage.clear();
    } catch (e) {}
    dispatch(logout());
    dispatch(apiSlice.util.resetApiState());
    router.push('/login');
  };

  const [currentNav, setCurrentNav] = useState<NavKey>('dashboard');
  const [selectedDirId, setSelectedDirId] = useState<number | null>(null);
  const [dirFilterMode, setDirFilterMode] = useState<'all' | 'sent' | 'received'>('all');
  const [selectedLetterId, setSelectedLetterId] = useState<number | null>(null);
  const [fullDocLetterId, setFullDocLetterId] = useState<number | null>(null);
  const [fullDocTab, setFullDocTab] = useState<'document' | 'pdf' | 'attachments' | 'timeline' | 'minutes'>('document');
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeInitialSubject, setComposeInitialSubject] = useState('');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isMessagingDrawerOpen, setIsMessagingDrawerOpen] = useState(false);
  const [quickActionBusyKey, setQuickActionBusyKey] = useState<string | null>(null);

  const [assignModalLetter, setAssignModalLetter] = useState<Letter | null>(null);
  const [assignModalMode, setAssignModalMode] = useState<'assign_directory' | 'delegate_officer'>('assign_directory');
  const [sigCreateSignal, setSigCreateSignal] = useState(0);
  const [stampCreateSignal, setStampCreateSignal] = useState(0);
  const [rolesInitialTab, setRolesInitialTab] = useState<'matrix' | 'assignments'>('matrix');
  const [rolesInitialUserId, setRolesInitialUserId] = useState<number | null>(null);

  // Permission-driven access flags (Admin governance pages are scoped to System Admin; Signatures & Stamps are permission-driven for all staff)
  const isAdminRole = activeRole === 'System Admin';
  const canReadLetters = hasPermission(currentUser, activeRole, 'letter.read');
  const canCreateLetters = hasPermission(currentUser, activeRole, 'letter.create');
  const canArchiveLetters = hasAnyPermission(currentUser, activeRole, ['letter.archive', 'letter.read']);
  const canViewSignatures = hasAnyPermission(currentUser, activeRole, [
    'signature.read',
    'signature.create',
    'signature.update',
  ]);
  const canCreateSignature = hasPermission(currentUser, activeRole, 'signature.create');
  const canViewStamps = hasAnyPermission(currentUser, activeRole, [
    'stamp.read',
    'stamp.create',
    'stamp.update',
  ]);
  const canCreateStamp = hasPermission(currentUser, activeRole, 'stamp.create');
  const canViewTemplates =
    isAdminRole &&
    hasAnyPermission(currentUser, activeRole, [
      'template.read',
      'template.create',
      'template.update',
      'template.delete',
    ]);
  const canAccessUsers = hasAnyPermission(currentUser, activeRole, [
    'user.read',
    'user.create',
    'user.update',
  ]);
  const canAccessRoles =
    isAdminRole &&
    hasAnyPermission(currentUser, activeRole, [
      'role.read',
      'role.create',
      'role.update',
      'role.delete',
      'permission.read',
      'permission.create',
      'permission.update',
      'permission.delete',
      'role_assignment.read',
      'role_assignment.create',
      'role_assignment.update',
    ]);
  const canAccessDirectories =
    isAdminRole &&
    hasAnyPermission(currentUser, activeRole, [
      'directory.read',
      'directory.create',
      'directory.update',
    ]);
  const canAccessAudit =
    (isAdminRole || activeRole === 'Department Head') &&
    hasPermission(currentUser, activeRole, 'audit.read');
  const canAccessSettings =
    isAdminRole &&
    hasAnyPermission(currentUser, activeRole, [
      'announcement.read',
      'announcement.create',
      'announcement.update',
      'announcement.publish',
      'announcement.delete',
      'faq.read',
      'faq.create',
      'faq.update',
      'faq.delete',
      'inquiry.read',
      'inquiry.update',
    ]);
  const canUseChat = hasAnyPermission(currentUser, activeRole, [
    'chat.read',
    'chat.send',
    'chat.create',
  ]);

  // Guard navigation against unauthorized direct access based on live permissions & workflow role
  useEffect(() => {
    if (currentNav === 'signatures' && !canViewSignatures) {
      setCurrentNav('dashboard');
    } else if (currentNav === 'stamps' && !canViewStamps) {
      setCurrentNav('dashboard');
    } else if (currentNav === 'templates' && !canViewTemplates) {
      setCurrentNav('dashboard');
    } else if (currentNav === 'roles' && !canAccessRoles) {
      setCurrentNav('dashboard');
    } else if (currentNav === 'users' && !canAccessUsers) {
      setCurrentNav('dashboard');
    } else if (currentNav === 'directories' && !canAccessDirectories) {
      setCurrentNav('dashboard');
    } else if (currentNav === 'settings' && !canAccessSettings) {
      setCurrentNav('dashboard');
    } else if (currentNav === 'audit' && !canAccessAudit) {
      setCurrentNav('dashboard');
    } else if (currentNav === 'endorsements' && activeRole !== 'Department Head') {
      setCurrentNav('dashboard');
    } else if (currentNav === 'clearance' && activeRole !== 'Directory Lead') {
      setCurrentNav('dashboard');
    }
  }, [
    currentNav,
    activeRole,
    canViewSignatures,
    canViewStamps,
    canViewTemplates,
    canAccessRoles,
    canAccessUsers,
    canAccessDirectories,
    canAccessSettings,
    canAccessAudit,
  ]);

  // When active persona/user changes, always reset view to dashboard
  useEffect(() => {
    setCurrentNav('dashboard');
    setSelectedDirId(null);
    setDirFilterMode('all');
  }, [currentUser?.id, currentUser?.username]);

  const shouldSkipQueries = !isClientReady || !isAuthenticated;
  const fallbackPollingMs = shouldSkipQueries || isSocketConnected ? 0 : 12000;
  const ownDirId = currentUser?.directory_id ? Number(currentUser.directory_id) : null;
  const isOrgWideUsers = isAdminRole || activeRole === 'Department Head';

  useGetMeQuery(undefined, {
    skip: shouldSkipQueries || Boolean(authToken?.startsWith('mock-token-')),
  });
  const { data: lettersData, isLoading: isLettersLoading } = useGetLettersQuery(
    {
      tab:
        currentNav === 'inbox'
          ? 'inbox'
          : currentNav === 'sent'
          ? 'sent'
          : currentNav === 'drafts'
          ? 'drafts'
          : currentNav === 'archived'
          ? 'archived'
          : 'all',
    },
    {
      skip: shouldSkipQueries,
      pollingInterval: fallbackPollingMs,
      skipPollingIfUnfocused: true,
    }
  );
  const { data: dirScopedData, isFetching: isDirScopedFetching } = useGetLettersQuery(
    {
      owning_directory_id:
        dirFilterMode === 'sent' && selectedDirId ? selectedDirId : undefined,
      received_directory_id:
        dirFilterMode === 'received' && selectedDirId ? selectedDirId : undefined,
    },
    {
      skip:
        shouldSkipQueries ||
        currentNav !== 'directory' ||
        selectedDirId === null ||
        dirFilterMode === 'all',
      pollingInterval: fallbackPollingMs,
      skipPollingIfUnfocused: true,
    }
  );
  const { data: inboxLettersData } = useGetInboxLettersQuery(
    { limit: 100 },
    {
      skip: shouldSkipQueries,
      pollingInterval: fallbackPollingMs,
      skipPollingIfUnfocused: true,
    }
  );
  const { data: outboxLettersData } = useGetOutboxLettersQuery(
    { limit: 100 },
    {
      skip: shouldSkipQueries,
      pollingInterval: fallbackPollingMs,
      skipPollingIfUnfocused: true,
    }
  );
  const { data: dirsData } = useGetDirectoriesQuery(undefined, { skip: shouldSkipQueries });
  const { data: usersData } = useGetUsersQuery(undefined, {
    skip: shouldSkipQueries || !isOrgWideUsers,
  });
  const { data: dirUsersData } = useGetDirectoryUsersQuery(ownDirId as number, {
    skip: shouldSkipQueries || isOrgWideUsers || !ownDirId,
  });
  const { data: recipientsLookupData } = useLtrGetRecipientsQuery('', {
    skip: shouldSkipQueries,
  });
  const { data: rolesListData } = useGetRolesListQuery(undefined, {
    skip: shouldSkipQueries || (!canAccessRoles && !isAdminRole),
  });
  const { data: roleAssignmentsData } = useGetRoleAssignmentsQuery(undefined, {
    skip: shouldSkipQueries || (!canAccessRoles && !isAdminRole),
  });
  const { data: auditSummaryData } = useGetAuditLogsQuery(
    { limit: 1 },
    { skip: shouldSkipQueries || !canAccessAudit }
  );
  // Pre-warm templates, stamps & signatures cache so letter preview opens instantly
  useGetTemplatesQuery(undefined, { skip: shouldSkipQueries });
  useGetStampsQuery(undefined, { skip: shouldSkipQueries });
  useGetSignaturesQuery(undefined, { skip: shouldSkipQueries });
  const [executeAction] = useExecuteLetterActionMutation();

  const [dirsUpdateTick, setDirsUpdateTick] = useState(0);
  useEffect(() => {
    const handleUpdate = () => setDirsUpdateTick((t) => t + 1);
    window.addEventListener('hzsitd_directories_updated', handleUpdate);
    return () => window.removeEventListener('hzsitd_directories_updated', handleUpdate);
  }, []);

  const allLetters = lettersData?.letters || lettersData?.data || [];
  const currentUserId = currentUser?.id ?? currentUser?.user_id ?? null;

  const inboxLetters = useMemo(() => {
    const remoteInbox = inboxLettersData?.data || [];
    const inboxIds = new Set(remoteInbox.map((l) => l.id));
    return allLetters.filter((l) => {
      if (inboxIds.has(l.id)) return true;
      if (l.direction === 'INCOMING') return true;
      if (currentUserId && Number(l.assigned_officer_id ?? l.received_by) === Number(currentUserId)) {
        return Number(l.created_by ?? l.sender_id) !== Number(currentUserId);
      }
      if (ownDirId && Number(l.recipient_directory_id) === ownDirId) {
        return Number(l.sender_directory_id) !== ownDirId;
      }
      return false;
    });
  }, [allLetters, inboxLettersData?.data, currentUserId, ownDirId]);

  const sentLetters = useMemo(() => {
    const remoteOutbox = outboxLettersData?.data || [];
    const outboxIds = new Set(remoteOutbox.map((l) => l.id));
    return allLetters.filter((l) => {
      if (l.status === 'Draft') return false;
      if (outboxIds.has(l.id)) return true;
      if (currentUserId && Number(l.created_by ?? l.sender_id) === Number(currentUserId)) {
        return true;
      }
      if (ownDirId && Number(l.sender_directory_id) === ownDirId) {
        return true;
      }
      return false;
    });
  }, [allLetters, outboxLettersData?.data, currentUserId, ownDirId]);

  const stats = useMemo(
    () => ({
      totalLetters: allLetters.length,
      inboxCount: inboxLetters.length,
      sentCount: sentLetters.length,
      pendingCount: allLetters.filter(
        (l) => l.status === 'Under Review' || l.status === 'Pending Department Head'
      ).length,
      urgentLetters: allLetters.filter(
        (l) => l.priority === 'Urgent' || l.priority === 'Confidential'
      ).length,
      archivedLetters: allLetters.filter((l) => l.status === 'Archived').length,
    }),
    [allLetters, inboxLetters.length, sentLetters.length]
  );
  const directories = useMemo(
    () => mergeDirectories(dirsData?.directories || dirsData?.data),
    [dirsData, dirsUpdateTick]
  );
  const allStaffUsers: User[] = useMemo(() => {
    const rolesById = new Map<number, string>(
      (rolesListData?.data || []).map((r) => [Number(r.role_id), r.role_name])
    );
    const assignByUser = new Map<number, { role_id: number; directory_id: number }>();
    (roleAssignmentsData?.data || []).forEach((a) => {
      if (a.is_active && !assignByUser.has(Number(a.user_id))) {
        assignByUser.set(Number(a.user_id), {
          role_id: Number(a.role_id),
          directory_id: Number(a.directory_id),
        });
      }
    });
    const recipientsById = new Map(
      (recipientsLookupData || []).map((r) => [Number(r.user_id), r])
    );

    const rawUsers: any[] = isOrgWideUsers
      ? usersData?.users || usersData?.data || []
      : dirUsersData?.data && dirUsersData.data.length > 0
      ? dirUsersData.data
      : (recipientsLookupData || [])
          .filter((r) => ownDirId != null && Number(r.directory_id) === Number(ownDirId))
          .map((r) => ({
            user_id: r.user_id,
            full_name: r.full_name,
            email: r.email,
            role_name: r.role_name,
            directory_id: r.directory_id,
            directory_name: r.directory_name,
          }));

    return rawUsers.map((u: any) => {
      const uid = Number(u.user_id ?? u.id);
      const assign = assignByUser.get(uid);
      const recipientMeta = recipientsById.get(uid);
      const roleName =
        u.role_name ||
        (uid === Number(currentUserId) && !isAdminRole ? activeRole : undefined) ||
        (assign ? rolesById.get(assign.role_id) : undefined) ||
        recipientMeta?.role_name ||
        (uid === Number(currentUserId) ? activeRole : undefined);

      const lower = (roleName || '').toLowerCase();
      const mappedRole: UserRole = !roleName
        ? (u.role || 'Officer')
        : lower.includes('admin')
        ? 'System Admin'
        : lower.includes('head')
        ? 'Department Head'
        : lower.includes('director') || lower.includes('lead')
        ? 'Directory Lead'
        : 'Officer';

      const resolvedDirId =
        u.directory_id ?? assign?.directory_id ?? recipientMeta?.directory_id ?? (!isOrgWideUsers ? ownDirId ?? undefined : undefined);

      return {
        ...u,
        id: uid,
        user_id: uid,
        full_name:
          u.full_name || `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email,
        username: u.username || (u.email || '').split('@')[0],
        role: mappedRole,
        position_title: u.position_title || roleName || mappedRole,
        directory_id: resolvedDirId,
        directory_name:
          u.directory_name || recipientMeta?.directory_name || u.directory_name,
      };
    });
  }, [
    isOrgWideUsers,
    usersData?.users,
    usersData?.data,
    dirUsersData?.data,
    rolesListData?.data,
    roleAssignmentsData?.data,
    recipientsLookupData,
    currentUserId,
    activeRole,
    ownDirId,
  ]);

  // Filtered queues
  const awaitingEndorsement = allLetters.filter(
    (l) => l.direction === 'OUTGOING' && l.approval_stage === 'Department Head Endorsement'
  );

  const incomingMinisterial = allLetters.filter((l) => l.direction === 'INCOMING');

  const subordinateQueue = allLetters.filter(
    (l) =>
      l.direction === 'OUTGOING' &&
      l.approval_stage === 'Directory Lead Review' &&
      (currentUser?.directory_id ? l.sender_directory_id === currentUser.directory_id : true)
  );

  const leadDirectivesToDelegate = allLetters.filter(
    (l) =>
      (l.recipient_directory_id === currentUser?.directory_id || (!l.recipient_directory_id && l.direction === 'INCOMING')) &&
      !l.assigned_officer_id
  );

  const directoryOfficers = allStaffUsers.filter(
    (u) => (currentUser?.directory_id ? u.directory_id === currentUser.directory_id : true) && u.role === 'Officer'
  );

  const assignedDirectives = allLetters.filter(
    (l) => l.assigned_officer_id === currentUser?.id || (l.direction === 'INCOMING' && !l.assigned_officer_id)
  );

  const officerDrafts = allLetters.filter(
    (l) =>
      (l.created_by === currentUser?.id || l.assigned_officer_id === currentUser?.id) &&
      (l.status === 'Draft' || l.status === 'Returned for Revision')
  );

  const officerRevisions = allLetters.filter(
    (l) =>
      l.status === 'Returned for Revision' &&
      (l.created_by === currentUser?.id || l.assigned_officer_id === currentUser?.id)
  );

  const officerCompleted = allLetters.filter(
    (l) =>
      (l.created_by === currentUser?.id || l.assigned_officer_id === currentUser?.id) &&
      (l.status === 'Dispatched' || l.status === 'Completed' || l.approval_stage === 'Department Head Endorsement')
  );

  const handleQuickAction = async (id: number, action: WorkflowAction, notes?: string) => {
    const busyKey = `${id}:${action}`;
    setQuickActionBusyKey(busyKey);
    try {
      await executeAction({ id, action, notes }).unwrap();
      toast.success('Letter action completed.');
    } catch (err) {
      toast.error(getApiError(err).message || 'Could not complete action.');
    } finally {
      setQuickActionBusyKey(null);
    }
  };

  // Determine current view metadata and filtered dataset
  let viewLetters = allLetters;
  let pageTitle = 'Dashboard Overview';
  let pageSubtitle = '';

  if (currentNav === 'inbox') {
    viewLetters = inboxLetters;
    pageTitle = 'Inbox';
    pageSubtitle = 'Incoming letters sent to you or your department.';
  } else if (currentNav === 'sent') {
    viewLetters = sentLetters;
    pageTitle = 'Sent Letters';
    pageSubtitle = 'Letters sent by you or your department.';
  } else if (currentNav === 'drafts') {
    viewLetters = allLetters.filter((l) => l.status === 'Draft');
    pageTitle = 'Drafts';
    pageSubtitle = 'Saved letter drafts awaiting review or dispatch.';
  } else if (currentNav === 'archived') {
    viewLetters = allLetters.filter(
      (l) => l.status === 'Dispatched' || l.status === 'Completed' || l.status === 'Archived'
    );
    pageTitle = 'Archive';
    pageSubtitle = 'Completed and archived letter records.';
  } else if (currentNav === 'endorsements') {
    viewLetters = awaitingEndorsement;
    pageTitle = 'Pending Approvals';
    pageSubtitle = 'Letters awaiting final signature.';
  } else if (currentNav === 'clearance') {
    viewLetters = subordinateQueue;
    pageTitle = 'Pending Approvals';
    pageSubtitle = 'Draft letters from officers awaiting your review.';
  } else if (currentNav === 'directives') {
    viewLetters = assignedDirectives;
    pageTitle = 'Inbox';
    pageSubtitle = 'Letters and tasks assigned to you.';
  } else if (currentNav === 'directory' && selectedDirId) {
    if (dirFilterMode === 'sent') {
      viewLetters = dirScopedData?.letters || dirScopedData?.data || [];
    } else if (dirFilterMode === 'received') {
      viewLetters = dirScopedData?.letters || dirScopedData?.data || [];
    } else {
      viewLetters = allLetters.filter(
        (l) => l.sender_directory_id === selectedDirId || l.recipient_directory_id === selectedDirId
      );
    }
    const dir = directories.find((d) => d.id === selectedDirId);
    pageTitle = dir ? `${dir.name} — Department Letters` : 'Department Letters';
    pageSubtitle = dir
      ? `Letters involving ${dir.name} (${dir.code})${dir.amharic_name ? ` · ${dir.amharic_name}` : ''}`
      : '';
  } else if (currentNav === 'directories') {
    pageTitle = 'Departments & Directorates';
    pageSubtitle = 'Organization structure and official departments.';
  } else if (currentNav === 'users') {
    pageTitle = isOrgWideUsers ? 'Staff Accounts & Access Control' : 'Department Staff';
    pageSubtitle = isOrgWideUsers
      ? 'Manage user accounts, role permissions, approval status, and credentials.'
      : `Staff members assigned to ${currentUser?.directory_name || 'your department'}.`;
  } else if (currentNav === 'audit') {
    pageTitle = 'Activity & Audit Log';
    pageSubtitle = 'Record of letter actions, approvals, and user changes.';
  } else if (currentNav === 'stamps') {
    pageTitle = 'Official Stamps & Seals';
    pageSubtitle = 'Manage official department stamps and seal images.';
  } else if (currentNav === 'signatures') {
    pageTitle = 'Digital Signatures';
    pageSubtitle = 'Manage personal signatures used to sign official letters.';
  } else if (currentNav === 'templates') {
    pageTitle = 'Letter Templates';
    pageSubtitle = 'Manage reusable letterhead layouts and document formats.';
  } else if (currentNav === 'roles') {
    pageTitle = 'Roles & Permissions';
    pageSubtitle = 'Configure system roles, permissions, and staff assignments.';
  } else if (currentNav === 'settings') {
    pageTitle = 'Public Website & FAQs';
    pageSubtitle = 'Manage public notices, FAQs, and contact inquiries.';
  }

  const selectedDir = directories.find((d) => d.id === selectedDirId);

  if (!isClientReady || !isAuthenticated) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-900 font-sans text-xs font-semibold text-slate-300">
        <div className="flex flex-col items-center gap-3">
          <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <span>Authenticating session... Redirecting to Staff Login...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 font-sans text-slate-900">
      {/* 1. Left Tallie Collapsible Sidebar */}
      <aside className="w-[300px] bg-[#fafafa] border-r border-slate-200 flex flex-col justify-between flex-shrink-0 z-20">
        <div className="flex flex-col flex-1 overflow-y-auto">
          {/* Brand Top Header with Official Animated Crest from Loader */}
          <div className="px-4 py-2 border-b border-slate-200/70 flex items-center justify-between">
            <a
              href="/html/index.html"
              title="Return to Public Website"
              className="flex items-center group focus:outline-none"
            >
              <iframe
                src="/loader-logo.html"
                title="HZSITD Official Animated Logo"
                className="w-[134px] h-[92px] border-none bg-transparent flex-shrink-0 select-none pointer-events-none"
                style={{ overflow: 'hidden' }}
              />
            </a>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out & Return to Portal Homepage"
              aria-label="Sign Out"
              className="p-2.5 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition flex items-center justify-center flex-shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Groups — Hierarchy & Permission-Driven Sidebar */}
          <SidebarNav
            currentNav={currentNav}
            selectedDirId={selectedDirId}
            onNavigate={(nav, dirId = null) => {
              if (nav === 'roles') {
                setRolesInitialTab('matrix');
                setRolesInitialUserId(null);
              }
              setCurrentNav(nav);
              setSelectedDirId(dirId);
              setDirFilterMode('all');
            }}
            onCreateSignature={() => {
              setCurrentNav('signatures');
              setSelectedDirId(null);
              setSigCreateSignal((s) => s + 1);
            }}
            onCreateStamp={() => {
              setCurrentNav('stamps');
              setSelectedDirId(null);
              setStampCreateSignal((s) => s + 1);
            }}
            activeRole={activeRole}
            currentUser={currentUser}
            directories={directories}
            counts={{
              inbox: inboxLetters.length,
              sent: stats?.sentCount || 0,
              endorsements: awaitingEndorsement.length,
              clearance: subordinateQueue.length,
              directives: assignedDirectives.length,
            }}
            permissions={{
              canReadLetters,
              canCreateLetters,
              canArchiveLetters,
              canViewSignatures,
              canCreateSignature,
              canViewStamps,
              canCreateStamp,
              canViewTemplates,
              canAccessUsers,
              canAccessRoles,
              canAccessDirectories,
              canAccessAudit,
              canAccessSettings,
            }}
          />
        </div>

        {/* Sidebar Bottom: Dawit's Role Switcher Component */}
        <div className="p-3 border-t border-slate-200 bg-white">
          <RoleSwitcher />
        </div>
      </aside>

      {/* 2. Main Application Viewport */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Topbar Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-3 flex-shrink-0 z-10 min-w-0">
          {/* Breadcrumb Navigation */}
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 min-w-0 truncate">
            <button
              type="button"
              onClick={() => {
                setCurrentNav('dashboard');
                setSelectedDirId(null);
              }}
              className="hover:text-slate-900 transition font-semibold flex-shrink-0"
            >
              Portal
            </button>
            <span className="flex-shrink-0">/</span>
            <span className="text-slate-900 font-bold truncate">
              {currentNav === 'dashboard' ? 'Dashboard' : pageTitle}
            </span>
          </div>

          {/* Right Topbar Actions */}
          <div className="flex items-center gap-2.5 lg:gap-3 flex-shrink-0">
            <GlobalSearchBar
              activeRole={activeRole}
              ownDirectoryId={ownDirId}
              currentUserId={currentUserId}
              accessibleDirectories={directories}
              onSelectLetter={(letterId) => {
                setFullDocTab('document');
                setFullDocLetterId(letterId);
              }}
              onSelectDirectory={(dirId) => {
                setSelectedDirId(dirId);
                setDirFilterMode('all');
                setCurrentNav('directory');
              }}
              onSelectStaff={() => {
                if (canAccessUsers) {
                  setCurrentNav('users');
                }
              }}
            />

            {/* Connection Status Indicator */}
            <div
              className={`hidden xl:flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold ${
                isSocketConnected
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-amber-50 border-amber-200 text-amber-700'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isSocketConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              <span>{isSocketConnected ? 'Connected' : 'Standby'}</span>
            </div>

            {/* Real-time Internal Directives Messaging */}
            {canUseChat && (
              <button
                type="button"
                onClick={() => setIsMessagingDrawerOpen(true)}
                title="Internal Directives & Correspondence Chat"
                className="p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition border border-slate-200/80 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-emerald-600" />
                <span className="hidden md:inline">Directives Chat</span>
              </button>
            )}

            {/* Real-time Notifications Bell */}
            <NotificationDropdown />

            {/* User Profile & Security Menu Trigger */}
            <button
              type="button"
              onClick={() => setIsProfileModalOpen(true)}
              title="Staff Profile & Security Settings"
              className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-xl hover:bg-slate-100 transition border border-transparent hover:border-slate-200 cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                {currentUser?.full_name ? currentUser.full_name[0] : 'U'}
              </div>
              <div className="hidden lg:block text-left">
                <div className="text-xs font-bold text-slate-800 leading-tight">
                  {currentUser?.full_name || 'Staff User'}
                </div>
                <div className="text-[10px] text-slate-500 font-medium">
                  {currentUser?.role || 'Officer'}
                </div>
              </div>
            </button>

            {/* New Letter Compose Button */}
            {canCreateLetters && (
              <button
                type="button"
                onClick={() => setIsComposeOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New Letter</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Viewport Body */}
        <main className="flex-1 overflow-y-auto px-6 sm:px-8 lg:px-10 py-8 bg-slate-50">
          <div className="max-w-[1720px] mx-auto space-y-10">
            {/* =============================================================
                VIEW A: THE FULL DASHBOARD OVERVIEW (Executive Command Center)
                ============================================================= */}
            {currentNav === 'dashboard' && (
              <>
                {/* 1. Executive Hero Header (with Instrument Serif Typography) */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-slate-200">
                  <div>
                    <h1 className="font-serif-executive text-3xl sm:text-4xl text-slate-900 tracking-tight leading-tight">
                      Dashboard
                    </h1>
                    <p className="text-xs text-slate-500 mt-1">
                      {activeRole === 'Department Head'
                        ? `${currentUser?.full_name} · Head of Department`
                        : activeRole === 'Directory Lead'
                        ? `${currentUser?.full_name} — Director, ${
                            currentUser?.directory_name || 'Technology Directory'
                          }`
                        : activeRole === 'Officer'
                        ? `${currentUser?.full_name} — ${currentUser?.position_title}`
                        : `${currentUser?.full_name} — System Administrator`}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    {activeRole === 'System Admin' && (
                      <button
                        type="button"
                        onClick={() => setCurrentNav('users')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-purple-600 text-white font-bold text-xs hover:bg-purple-700 transition shadow-xs cursor-pointer"
                      >
                        <Shield className="w-3.5 h-3.5" />
                        <span>Provision Staff Account</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 2. Four Metrics Cards Grid (Role-Adaptive) */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {activeRole === 'Department Head' && (
                    <>
                      <MetricCard
                        title="Awaiting Signature"
                        value={awaitingEndorsement.length}
                        iconSrc="/animated-icons/wired-outline-3235-badge-ribbon-in-reveal.webp"
                        trendText={awaitingEndorsement.length > 0 ? 'Action Needed' : 'All Clear'}
                        trendType={awaitingEndorsement.length > 0 ? 'alert' : 'up'}
                      />
                      <MetricCard
                        title="Incoming Letters"
                        value={inboxLetters.length}
                        iconSrc="/animated-icons/wired-outline-3090-mail-open-document-in-reveal.webp"
                        trendText="Received Mail"
                        trendType="live"
                      />
                      <MetricCard
                        title="Total Letters"
                        value={stats?.totalLetters || allLetters.length}
                        iconSrc="/animated-icons/wired-outline-12-layers-in-reveal.webp"
                        trendText={`Across ${directories.length} Active Department${directories.length === 1 ? '' : 's'}`}
                        trendType="up"
                      />
                      <MetricCard
                        title="Urgent Letters"
                        value={stats?.urgentLetters || 0}
                        iconSrc="/animated-icons/wired-outline-1459-signboard-retro-in-reveal.webp"
                        trendText="Priority Items"
                        trendType="alert"
                      />
                    </>
                  )}

                  {activeRole === 'Directory Lead' && (
                    <>
                      <MetricCard
                        title="Drafts to Review"
                        value={subordinateQueue.length}
                        iconSrc="/animated-icons/wired-outline-1933-hand-voting-in-reveal.webp"
                        trendText={subordinateQueue.length > 0 ? 'Waiting for Approval' : 'Nothing Pending'}
                        trendType={subordinateQueue.length > 0 ? 'alert' : 'up'}
                      />
                      <MetricCard
                        title="Letters to Assign"
                        value={leadDirectivesToDelegate.length}
                        iconSrc="/animated-icons/wired-outline-120-folder-in-reveal.webp"
                        trendText="Ready to Assign"
                        trendType="live"
                      />
                      <MetricCard
                        title="Department Letters"
                        value={
                          allLetters.filter(
                            (l) =>
                              l.sender_directory_id === currentUser?.directory_id ||
                              l.recipient_directory_id === currentUser?.directory_id
                          ).length
                        }
                        iconSrc="/animated-icons/wired-outline-12-layers-in-reveal.webp"
                        trendText={currentUser?.directory_name || 'Your Department'}
                        trendType="up"
                      />
                      <MetricCard
                        title="Department Officers"
                        value={directoryOfficers.length}
                        iconSrc="/animated-icons/wired-outline-63-home-in-reveal.webp"
                        trendText="Assigned Staff"
                        trendType="up"
                      />
                    </>
                  )}

                  {activeRole === 'Officer' && (
                    <>
                      <MetricCard
                        title="Assigned Letters"
                        value={assignedDirectives.length}
                        iconSrc="/animated-icons/wired-outline-120-folder-in-reveal.webp"
                        trendText={assignedDirectives.length > 0 ? 'Tasks Waiting' : 'No Open Tasks'}
                        trendType={assignedDirectives.length > 0 ? 'alert' : 'up'}
                      />
                      <MetricCard
                        title="My Drafts"
                        value={officerDrafts.length}
                        iconSrc="/animated-icons/wired-outline-245-file-pencil-in-reveal.webp"
                        trendText="In Progress"
                        trendType="live"
                      />
                      <MetricCard
                        title="Needs Changes"
                        value={officerRevisions.length}
                        iconSrc="/animated-icons/wired-outline-1459-signboard-retro-in-reveal.webp"
                        trendText={officerRevisions.length > 0 ? 'Returned with Notes' : 'None Returned'}
                        trendType={officerRevisions.length > 0 ? 'alert' : 'up'}
                      />
                      <MetricCard
                        title="Sent & Completed"
                        value={officerCompleted.length}
                        iconSrc="/animated-icons/wired-outline-37-check-in-reveal.webp"
                        trendText="Your Letters"
                        trendType="up"
                      />
                    </>
                  )}

                  {activeRole === 'System Admin' && (
                    <>
                      <MetricCard
                        title="Total Staff"
                        value={allStaffUsers.length}
                        iconSrc="/animated-icons/wired-outline-63-home-in-reveal.webp"
                        trendText="User Accounts"
                        trendType="up"
                      />
                      <MetricCard
                        title="Departments"
                        value={directories.length}
                        iconSrc="/animated-icons/wired-outline-120-folder-in-reveal.webp"
                        trendText={`${directories.filter((d) => d.is_active !== false).length} Active`}
                        trendType="up"
                      />
                      <MetricCard
                        title="Total Letters"
                        value={allLetters.length}
                        iconSrc="/animated-icons/wired-outline-3235-badge-ribbon-in-reveal.webp"
                        trendText="Tracked Records"
                        trendType="live"
                      />
                      <MetricCard
                        title="Activity Logs"
                        value={auditSummaryData?.meta?.total ?? auditSummaryData?.data?.length ?? 0}
                        iconSrc="/animated-icons/wired-outline-12-layers-in-reveal.webp"
                        trendText="System Events"
                        trendType="up"
                      />
                    </>
                  )}
                </div>

                {/* =============================================================
                    ROLE 1 DECKS: DEPARTMENT HEAD (Dr. Bezabih Alemu - Level 3)
                    ============================================================= */}
                {activeRole === 'Department Head' && (
                  <>
                    {/* Deck 1: Executive Endorsement & Legal Seal Deck */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Image
                              src="/animated-icons/wired-outline-3235-badge-ribbon-in-reveal.webp"
                              alt="Seal"
                              width={22}
                              height={22}
                              unoptimized
                            />
                            <h2 className="text-base font-bold text-slate-900">
                              Letters Awaiting Signature
                            </h2>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800">
                              {awaitingEndorsement.length} Pending Approval
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            Outgoing letters approved by directors and ready for your final signature and dispatch.
                          </p>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                        {awaitingEndorsement.length === 0 ? (
                          <div className="p-12 text-center space-y-2">
                            <Image
                              src="/animated-icons/wired-outline-37-check-in-reveal.webp"
                              alt="Endorsed"
                              width={48}
                              height={48}
                              className="mx-auto"
                              unoptimized
                            />
                            <h4 className="text-sm font-bold text-slate-900">All Letters Signed</h4>
                            <p className="text-xs text-slate-500 max-w-md mx-auto">
                              No letters are waiting for your signature right now. Sent letters appear in the archive.
                            </p>
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 h-12 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                                  <th className="px-6 min-w-[190px] whitespace-nowrap">Status</th>
                                  <th className="px-6 min-w-[160px] whitespace-nowrap">Reference ID</th>
                                  <th className="px-6 min-w-[180px] whitespace-nowrap">Drafting Officer</th>
                                  <th className="px-6 min-w-[280px] whitespace-nowrap">Subject &amp; Summary</th>
                                  <th className="px-6 min-w-[100px] whitespace-nowrap">Priority</th>
                                  <th className="px-6 text-right min-w-[160px] whitespace-nowrap">Executive Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {awaitingEndorsement.map((l) => (
                                  <tr
                                    key={l.id}
                                    onClick={() => setSelectedLetterId(l.id)}
                                    className="h-16 hover:bg-slate-50 cursor-pointer transition"
                                  >
                                    <td className="px-6 py-3 whitespace-nowrap">
                                      <StatusPill status={l.status} />
                                    </td>
                                    <td className="px-6 py-3 font-mono font-bold text-slate-900">
                                      {l.reference_no}
                                    </td>
                                    <td className="px-6 py-3">
                                      <div className="font-semibold text-slate-900">{l.sender_name}</div>
                                      <div className="text-[10px] text-slate-400">{l.sender_dir_name || 'HZSITD'}</div>
                                    </td>
                                    <td className="px-6 py-3">
                                      <LetterSubjectCell
                                        letter={l}
                                        onOpenPdf={(id) => {
                                          setFullDocTab('pdf');
                                          setFullDocLetterId(id);
                                        }}
                                      />
                                    </td>
                                    <td className="px-6 py-3">
                                      <PriorityBadge priority={l.priority} />
                                    </td>
                                    <td className="px-6 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setFullDocLetterId(l.id)}
                                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 transition cursor-pointer"
                                        >
                                          View
                                        </button>
                                        <button
                                          type="button"
                                          disabled={quickActionBusyKey === `${l.id}:return_for_revision`}
                                          onClick={() =>
                                            handleQuickAction(
                                              l.id,
                                              'return_for_revision',
                                              'Returned for revisions by Department Head.'
                                            )
                                          }
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 font-semibold hover:bg-red-100 transition border border-red-200 disabled:opacity-60 cursor-pointer"
                                        >
                                          {quickActionBusyKey === `${l.id}:return_for_revision` && (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          )}
                                          <span>Return</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={quickActionBusyKey === `${l.id}:endorse_and_sign`}
                                          onClick={() =>
                                            handleQuickAction(
                                              l.id,
                                              'endorse_and_sign',
                                              `Signed and approved by ${currentUser?.full_name || 'Department Head'}.`
                                            )
                                          }
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition shadow-xs disabled:opacity-60 cursor-pointer"
                                        >
                                          {quickActionBusyKey === `${l.id}:endorse_and_sign` ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                                          ) : (
                                            <ShieldCheck className="w-3.5 h-3.5 text-white" />
                                          )}
                                          <span>Approve &amp; Sign</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </section>

                    {/* Deck 2: Ministerial Inbound Triage Deck */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Image
                              src="/animated-icons/wired-outline-3090-mail-open-document-in-reveal.webp"
                              alt="Inbound"
                              width={22}
                              height={22}
                              unoptimized
                            />
                            <h2 className="text-base font-bold text-slate-900">
                              Incoming Official Letters
                            </h2>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                              {incomingMinisterial.length} Incoming
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            Incoming letters received from outside offices. Assign each letter to a department with one click.
                          </p>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                        {incomingMinisterial.length === 0 ? (
                          <div className="p-12 text-center space-y-2">
                            <Image
                              src="/animated-icons/wired-outline-3090-mail-open-document-in-reveal.webp"
                              alt="Empty"
                              width={48}
                              height={48}
                              className="mx-auto"
                              unoptimized
                            />
                            <h4 className="text-sm font-bold text-slate-900">No Unassigned Incoming Letters</h4>
                            <p className="text-xs text-slate-500 max-w-md mx-auto">
                              All incoming letters have been assigned to their target departments.
                            </p>
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 h-12 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                                  <th className="px-6 min-w-[190px] whitespace-nowrap">Status</th>
                                  <th className="px-6 min-w-[160px] whitespace-nowrap">Tracking Ref</th>
                                  <th className="px-6 min-w-[200px] whitespace-nowrap">Sending Entity</th>
                                  <th className="px-6 min-w-[280px] whitespace-nowrap">Subject &amp; Directives</th>
                                  <th className="px-6 min-w-[100px] whitespace-nowrap">Priority</th>
                                  <th className="px-6 text-right min-w-[160px] whitespace-nowrap">Executive Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {incomingMinisterial.map((l) => (
                                  <tr
                                    key={l.id}
                                    onClick={() => setSelectedLetterId(l.id)}
                                    className="h-16 hover:bg-slate-50 cursor-pointer transition"
                                  >
                                    <td className="px-6 py-3 whitespace-nowrap">
                                      <StatusPill status={l.status} />
                                    </td>
                                    <td className="px-6 py-3 font-mono font-bold text-slate-900">
                                      {l.reference_no}
                                    </td>
                                    <td className="px-6 py-3">
                                      <div className="font-semibold text-slate-900">
                                        {l.external_sender_org || 'Federal Ministry'}
                                      </div>
                                      <div className="text-[10px] text-slate-400">
                                        {l.external_sender_name || 'Official Sender'}
                                      </div>
                                    </td>
                                    <td className="px-6 py-3 max-w-sm">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-semibold text-slate-900 truncate" title={l.subject}>
                                          {l.subject}
                                        </span>
                                        {Boolean(l.has_pdf) && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setFullDocTab('pdf');
                                              setFullDocLetterId(l.id);
                                            }}
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 hover:bg-red-200 transition flex-shrink-0"
                                            title="Open Scanned PDF Original"
                                          >
                                            <FileText className="w-2.5 h-2.5" />
                                            PDF
                                          </button>
                                        )}
                                        {Boolean(l.attachment_count && Number(l.attachment_count) > 0) && (
                                          <span
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 flex-shrink-0"
                                            title={`${l.attachment_count} attachment(s)`}
                                          >
                                            <Paperclip className="w-2.5 h-2.5" />
                                            {l.attachment_count}
                                          </span>
                                        )}
                                      </div>
                                      <span
                                        className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-semibold ${
                                          l.recipient_dir_name
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-amber-100 text-amber-800'
                                        }`}
                                      >
                                        {l.recipient_dir_name
                                          ? `Assigned: ${l.recipient_dir_name}`
                                          : 'Pending Directorate Assignment'}
                                      </span>
                                    </td>
                                    <td className="px-6 py-3">
                                      <PriorityBadge priority={l.priority} />
                                    </td>
                                    <td className="px-6 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setFullDocLetterId(l.id)}
                                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 transition"
                                        >
                                          View
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setAssignModalLetter(l);
                                            setAssignModalMode('assign_directory');
                                          }}
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-bold hover:bg-blue-100 transition shadow-sm"
                                        >
                                          <Share2 className="w-3.5 h-3.5" />
                                          <span>Minute &amp; Assign</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </section>

                    {/* Deck 3: 9-Directory Operations Radar */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Image
                              src="/animated-icons/wired-outline-120-folder-in-reveal.webp"
                              alt="Radar"
                              width={22}
                              height={22}
                              unoptimized
                            />
                            <h2 className="text-base font-bold text-slate-900">
                              Department Overview
                            </h2>
                          </div>
                          <p className="text-xs text-slate-500">
                            Quick access to active agency departments and their letter folders.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {directories.map((d) => (
                          <div
                            key={d.id}
                            className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between hover:border-slate-300 transition"
                          >
                            <div>
                              <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                  <Folder className="w-5 h-5 text-slate-500" />
                                  <span className="font-mono font-bold text-xs text-slate-900">{d.code}</span>
                                </div>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  Active
                                </span>
                              </div>
                              <h3 className="font-bold text-sm text-slate-900 leading-snug">{d.name}</h3>
                              <p className="text-xs text-slate-400 mt-1">{d.amharic_name || ''}</p>
                            </div>

                            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                              <span className="text-slate-400 font-medium">Department Folder</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setCurrentNav('directory');
                                  setSelectedDirId(d.id);
                                  setDirFilterMode('all');
                                }}
                                className="inline-flex items-center gap-1 font-bold text-emerald-600 hover:text-emerald-800 transition cursor-pointer"
                              >
                                <span>Open Letters</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* Deck 4: All Letters */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h2 className="text-base font-bold text-slate-900">All Agency Letters</h2>
                          <p className="text-xs text-slate-500">
                            Complete list of letters across all departments with approval and delivery status.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-200/80 text-slate-700">
                            {allLetters.length} Records
                          </span>
                        </div>
                      </div>

                      <LetterTable
                        letters={allLetters}
                        isLoading={isLettersLoading}
                        onSelectLetter={(id) => setSelectedLetterId(id)}
                        onPreviewLetter={(id) => {
                          setFullDocTab('document');
                          setFullDocLetterId(id);
                        }}
                      />
                    </section>
                  </>
                )}

                {/* =============================================================
                    ROLE 2 DECKS: DIRECTORY LEAD (Eng. Yohannes Haile - Level 2)
                    ============================================================= */}
                {activeRole === 'Directory Lead' && (
                  <>
                    {/* Deck 1: Subordinate Officer Review Queue */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Image
                              src="/animated-icons/wired-outline-1933-hand-voting-in-reveal.webp"
                              alt="Review"
                              width={22}
                              height={22}
                              unoptimized
                            />
                            <h2 className="text-base font-bold text-slate-900">
                              Officer Drafts to Review
                            </h2>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                              {subordinateQueue.length} Waiting for Review
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            Draft letters written by officers in your department. Approve them to forward, or return with feedback notes.
                          </p>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                        {subordinateQueue.length === 0 ? (
                          <div className="p-12 text-center space-y-2">
                            <Image
                              src="/animated-icons/wired-outline-37-check-in-reveal.webp"
                              alt="Clear"
                              width={48}
                              height={48}
                              className="mx-auto"
                              unoptimized
                            />
                            <h4 className="text-sm font-bold text-slate-900">No Drafts Waiting for Review</h4>
                            <p className="text-xs text-slate-500 max-w-md mx-auto">
                              You have reviewed all officer drafts in your department.
                            </p>
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 h-12 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                                  <th className="px-6 min-w-[190px] whitespace-nowrap">Status</th>
                                  <th className="px-6 min-w-[160px] whitespace-nowrap">Reference ID</th>
                                  <th className="px-6 min-w-[180px] whitespace-nowrap">Drafting Officer</th>
                                  <th className="px-6 min-w-[280px] whitespace-nowrap">Subject &amp; Body</th>
                                  <th className="px-6 min-w-[100px] whitespace-nowrap">Priority</th>
                                  <th className="px-6 text-right min-w-[180px] whitespace-nowrap">Supervisory Clearance</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {subordinateQueue.map((l) => (
                                  <tr
                                    key={l.id}
                                    onClick={() => setSelectedLetterId(l.id)}
                                    className="h-16 hover:bg-slate-50 cursor-pointer transition"
                                  >
                                    <td className="px-6 py-3 whitespace-nowrap">
                                      <StatusPill status={l.status} />
                                    </td>
                                    <td className="px-6 py-3 font-mono font-bold text-slate-900">
                                      {l.reference_no}
                                    </td>
                                    <td className="px-6 py-3">
                                      <div className="font-semibold text-slate-900">{l.sender_name}</div>
                                      <div className="text-[10px] text-slate-400">
                                        {l.sender_title || 'Operational Officer'}
                                      </div>
                                    </td>
                                    <td className="px-6 py-3">
                                      <LetterSubjectCell
                                        letter={l}
                                        onOpenPdf={(id) => {
                                          setFullDocTab('pdf');
                                          setFullDocLetterId(id);
                                        }}
                                      />
                                    </td>
                                    <td className="px-6 py-3">
                                      <PriorityBadge priority={l.priority} />
                                    </td>
                                    <td className="px-6 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setFullDocLetterId(l.id)}
                                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 transition cursor-pointer"
                                        >
                                          View
                                        </button>
                                        <button
                                          type="button"
                                          disabled={quickActionBusyKey === `${l.id}:return_for_revision`}
                                          onClick={() =>
                                            handleQuickAction(
                                              l.id,
                                              'return_for_revision',
                                              'Returned by Director with revision notes.'
                                            )
                                          }
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 font-semibold hover:bg-red-100 transition border border-red-200 disabled:opacity-60 cursor-pointer"
                                        >
                                          {quickActionBusyKey === `${l.id}:return_for_revision` && (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          )}
                                          <span>Return</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={quickActionBusyKey === `${l.id}:approve_to_head`}
                                          onClick={() =>
                                            handleQuickAction(
                                              l.id,
                                              'approve_to_head',
                                              `Approved by ${currentUser?.full_name || 'Director'} and forwarded to Department Head.`
                                            )
                                          }
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition shadow-sm disabled:opacity-60 cursor-pointer"
                                        >
                                          {quickActionBusyKey === `${l.id}:approve_to_head` ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          ) : (
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                          )}
                                          <span>Approve &amp; Forward</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </section>

                    {/* Deck 2: Inbound Directives to Delegate */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Image
                              src="/animated-icons/wired-outline-120-folder-in-reveal.webp"
                              alt="Delegate"
                              width={22}
                              height={22}
                              unoptimized
                            />
                            <h2 className="text-base font-bold text-slate-900">
                              Letters to Assign to Officers
                            </h2>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                              {leadDirectivesToDelegate.length} Unassigned
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            Incoming letters routed to your department. Assign each item to a team officer with instructions.
                          </p>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                        {leadDirectivesToDelegate.length === 0 ? (
                          <div className="p-12 text-center space-y-2">
                            <Image
                              src="/animated-icons/wired-outline-37-check-in-reveal.webp"
                              alt="All assigned"
                              width={48}
                              height={48}
                              className="mx-auto"
                              unoptimized
                            />
                            <h4 className="text-sm font-bold text-slate-900">All Letters Assigned</h4>
                            <p className="text-xs text-slate-500 max-w-md mx-auto">
                              Every incoming letter has already been assigned to an officer in your department.
                            </p>
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 h-12 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                                  <th className="px-6 min-w-[190px] whitespace-nowrap">Status</th>
                                  <th className="px-6 min-w-[160px] whitespace-nowrap">Tracking Ref</th>
                                  <th className="px-6 min-w-[200px] whitespace-nowrap">Originating Authority</th>
                                  <th className="px-6 min-w-[280px] whitespace-nowrap">Mandate &amp; Subject</th>
                                  <th className="px-6 min-w-[100px] whitespace-nowrap">Priority</th>
                                  <th className="px-6 text-right min-w-[160px] whitespace-nowrap">Delegation Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {leadDirectivesToDelegate.map((l) => (
                                  <tr
                                    key={l.id}
                                    onClick={() => setSelectedLetterId(l.id)}
                                    className="h-16 hover:bg-slate-50 cursor-pointer transition"
                                  >
                                    <td className="px-6 py-3 whitespace-nowrap">
                                      <StatusPill status={l.status} />
                                    </td>
                                    <td className="px-6 py-3 font-mono font-bold text-slate-900">
                                      {l.reference_no}
                                    </td>
                                    <td className="px-6 py-3">
                                      <div className="font-semibold text-slate-900">
                                        {l.external_sender_org || 'Executive Office'}
                                      </div>
                                      <div className="text-[10px] text-slate-400">
                                        {l.external_sender_name || 'Official Sender'}
                                      </div>
                                    </td>
                                    <td className="px-6 py-3">
                                      <LetterSubjectCell
                                        letter={l}
                                        onOpenPdf={(id) => {
                                          setFullDocTab('pdf');
                                          setFullDocLetterId(id);
                                        }}
                                      />
                                    </td>
                                    <td className="px-6 py-3">
                                      <PriorityBadge priority={l.priority} />
                                    </td>
                                    <td className="px-6 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setFullDocLetterId(l.id)}
                                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 transition"
                                        >
                                          View
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setAssignModalLetter(l);
                                            setAssignModalMode('delegate_officer');
                                          }}
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 transition shadow-sm"
                                        >
                                          <UserCheck className="w-3.5 h-3.5" />
                                          <span>Delegate to Officer</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </section>

                    {/* Deck 3: Directorate Staff & Officer Roster */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Users className="w-5 h-5 text-slate-700" />
                            <h2 className="text-base font-bold text-slate-900">
                              Department Staff
                            </h2>
                          </div>
                          <p className="text-xs text-slate-500">
                            Staff members assigned to {currentUser?.directory_name || 'your department'}.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {directoryOfficers.map((officer) => (
                          <div
                            key={officer.id}
                            className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-start gap-4 hover:border-slate-300 transition"
                          >
                            <div className="w-12 h-12 rounded-xl bg-emerald-700 text-white flex items-center justify-center font-bold text-base flex-shrink-0 shadow-xs">
                              {officer.full_name.charAt(0)}
                            </div>
                            <div className="space-y-1 flex-1">
                              <div className="flex items-center justify-between">
                                <h4 className="font-bold text-sm text-slate-900">{officer.full_name}</h4>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Active
                                </span>
                              </div>
                              <p className="text-xs text-slate-500">{officer.position_title}</p>
                              <p className="text-[11px] font-mono text-slate-400">{officer.email}</p>
                              <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                                <span>Active Tasks:</span>
                                <span className="font-bold text-slate-800">
                                  {allLetters.filter((l) => l.assigned_officer_id === officer.id).length}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* Deck 4: Department Letters */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h2 className="text-base font-bold text-slate-900">Department Letters</h2>
                          <p className="text-xs text-slate-500">
                            Letters sent by or received by {currentUser?.directory_name || 'your department'}.
                          </p>
                        </div>
                      </div>

                      <LetterTable
                        letters={allLetters.filter(
                          (l) =>
                            l.sender_directory_id === currentUser?.directory_id ||
                            l.recipient_directory_id === currentUser?.directory_id
                        )}
                        isLoading={isLettersLoading}
                        onSelectLetter={(id) => setSelectedLetterId(id)}
                        onPreviewLetter={(id) => {
                          setFullDocTab('document');
                          setFullDocLetterId(id);
                        }}
                      />
                    </section>
                  </>
                )}

                {/* =============================================================
                    ROLE 3 DECKS: OFFICER (Almaz Tesfaye - Level 1)
                    ============================================================= */}
                {activeRole === 'Officer' && (
                  <>
                    {/* Deck 1: My Assigned Directives & Action Tasks */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Image
                              src="/animated-icons/wired-outline-120-folder-in-reveal.webp"
                              alt="Directives"
                              width={22}
                              height={22}
                              unoptimized
                            />
                            <h2 className="text-base font-bold text-slate-900">
                              My Assigned Letters &amp; Tasks
                            </h2>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                              {assignedDirectives.length} Assigned
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            Letters assigned to you by your director or department head. Click &ldquo;Draft Response&rdquo; to reply quickly.
                          </p>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                        {assignedDirectives.length === 0 ? (
                          <div className="p-12 text-center space-y-2">
                            <Image
                              src="/animated-icons/wired-outline-37-check-in-reveal.webp"
                              alt="Empty"
                              width={48}
                              height={48}
                              className="mx-auto"
                              unoptimized
                            />
                            <h4 className="text-sm font-bold text-slate-900">No Open Tasks Assigned</h4>
                            <p className="text-xs text-slate-500 max-w-md mx-auto">
                              You have no pending tasks right now. Click &ldquo;New Letter&rdquo; at the top right to send a new letter.
                            </p>
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 h-12 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                                  <th className="px-6 min-w-[190px] whitespace-nowrap">Status</th>
                                  <th className="px-6 min-w-[160px] whitespace-nowrap">Reference ID</th>
                                  <th className="px-6 min-w-[200px] whitespace-nowrap">Mandate Origin</th>
                                  <th className="px-6 min-w-[280px] whitespace-nowrap">Subject &amp; Executive Minute</th>
                                  <th className="px-6 min-w-[100px] whitespace-nowrap">Priority</th>
                                  <th className="px-6 text-right min-w-[160px] whitespace-nowrap">Operational Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {assignedDirectives.map((l) => (
                                  <tr
                                    key={l.id}
                                    onClick={() => setSelectedLetterId(l.id)}
                                    className="h-16 hover:bg-slate-50 cursor-pointer transition"
                                  >
                                    <td className="px-6 py-3 whitespace-nowrap">
                                      <StatusPill status={l.status} />
                                    </td>
                                    <td className="px-6 py-3 font-mono font-bold text-slate-900">
                                      {l.reference_no}
                                    </td>
                                    <td className="px-6 py-3">
                                      <div className="font-semibold text-slate-900">
                                        {l.external_sender_org || 'Department Head'}
                                      </div>
                                      <div className="text-[10px] text-slate-400">
                                        {l.external_sender_name || 'Executive Directive'}
                                      </div>
                                    </td>
                                    <td className="px-6 py-3">
                                      <LetterSubjectCell
                                        letter={l}
                                        onOpenPdf={(id) => {
                                          setFullDocTab('pdf');
                                          setFullDocLetterId(id);
                                        }}
                                      />
                                    </td>
                                    <td className="px-6 py-3">
                                      <PriorityBadge priority={l.priority} />
                                    </td>
                                    <td className="px-6 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setFullDocLetterId(l.id)}
                                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 transition"
                                        >
                                          View
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setComposeInitialSubject(`RE: ${l.subject} [${l.reference_no}]`);
                                            setIsComposeOpen(true);
                                          }}
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition shadow-xs"
                                        >
                                          <FileEdit className="w-3.5 h-3.5 text-white" />
                                          <span>Draft Response</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </section>

                    {/* Deck 2: Drafts Workbench & Supervisor Revision Queue */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Image
                              src="/animated-icons/wired-outline-245-file-pencil-in-reveal.webp"
                              alt="Drafts"
                              width={22}
                              height={22}
                              unoptimized
                            />
                            <h2 className="text-base font-bold text-slate-900">
                              My Drafts &amp; Requested Changes
                            </h2>
                            {officerRevisions.length > 0 && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 animate-pulse">
                                {officerRevisions.length} Returned for Changes
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            Drafts you are preparing. Any letter returned by your director includes feedback notes so you can update and resubmit it.
                          </p>
                        </div>
                      </div>

                      {/* Warning Callout if revisions exist */}
                      {officerRevisions.length > 0 && (
                        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3 text-xs text-amber-900 font-semibold shadow-sm">
                          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
                          <div>
                            <span className="font-bold">Changes Requested:</span> Your director returned one or more drafts with notes. Click &ldquo;View&rdquo; to read the notes and resubmit.
                          </div>
                        </div>
                      )}

                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                        {officerDrafts.length === 0 ? (
                          <div className="p-12 text-center space-y-2">
                            <Image
                              src="/animated-icons/wired-outline-245-file-pencil-in-reveal.webp"
                              alt="Empty"
                              width={48}
                              height={48}
                              className="mx-auto"
                              unoptimized
                            />
                            <h4 className="text-sm font-bold text-slate-900">No Drafts in Progress</h4>
                            <p className="text-xs text-slate-500 max-w-md mx-auto">
                              Start composing a new draft letter or respond to an assigned directive above.
                            </p>
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 h-12 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                                  <th className="px-6 min-w-[190px] whitespace-nowrap">Status</th>
                                  <th className="px-6 min-w-[160px] whitespace-nowrap">Reference ID</th>
                                  <th className="px-6 min-w-[200px] whitespace-nowrap">Target Directory</th>
                                  <th className="px-6 min-w-[280px] whitespace-nowrap">Subject &amp; Body</th>
                                  <th className="px-6 min-w-[100px] whitespace-nowrap">Priority</th>
                                  <th className="px-6 text-right min-w-[160px] whitespace-nowrap">Workbench Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {officerDrafts.map((l) => (
                                  <tr
                                    key={l.id}
                                    onClick={() => setSelectedLetterId(l.id)}
                                    className={`h-16 hover:bg-slate-50 cursor-pointer transition ${
                                      l.status === 'Returned for Revision' ? 'bg-amber-50/40' : ''
                                    }`}
                                  >
                                    <td className="px-6 py-3 whitespace-nowrap">
                                      <StatusPill status={l.status} />
                                    </td>
                                    <td className="px-6 py-3 font-mono font-bold text-slate-900">
                                      {l.reference_no}
                                    </td>
                                    <td className="px-6 py-3">
                                      <div className="font-semibold text-slate-900">
                                        {l.recipient_dir_name || 'HZSITD Directory'}
                                      </div>
                                    </td>
                                    <td className="px-6 py-3">
                                      <LetterSubjectCell
                                        letter={l}
                                        onOpenPdf={(id) => {
                                          setFullDocTab('pdf');
                                          setFullDocLetterId(id);
                                        }}
                                      />
                                    </td>
                                    <td className="px-6 py-3">
                                      <PriorityBadge priority={l.priority} />
                                    </td>
                                    <td className="px-6 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setFullDocLetterId(l.id)}
                                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 transition cursor-pointer"
                                        >
                                          View
                                        </button>
                                        <button
                                          type="button"
                                          disabled={quickActionBusyKey === `${l.id}:submit_to_lead`}
                                          onClick={() =>
                                            handleQuickAction(
                                              l.id,
                                              'submit_to_lead',
                                              `Draft finalized by ${currentUser?.full_name || 'Officer'} and submitted for review.`
                                            )
                                          }
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition shadow-xs disabled:opacity-60 cursor-pointer"
                                        >
                                          {quickActionBusyKey === `${l.id}:submit_to_lead` ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                                          ) : (
                                            <Send className="w-3.5 h-3.5 text-white" />
                                          )}
                                          <span>Submit for Approval</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </section>

                    {/* Deck 3: Sent & Completed Letters */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h2 className="text-base font-bold text-slate-900">Sent &amp; Completed Letters</h2>
                          <p className="text-xs text-slate-500">
                            Letters you wrote that have been approved or sent.
                          </p>
                        </div>
                      </div>

                      <LetterTable
                        letters={officerCompleted}
                        isLoading={isLettersLoading}
                        onSelectLetter={(id) => setSelectedLetterId(id)}
                        onPreviewLetter={(id) => {
                          setFullDocTab('document');
                          setFullDocLetterId(id);
                        }}
                      />
                    </section>
                  </>
                )}

                {/* =============================================================
                    ROLE 4 DECKS: SYSTEM ADMIN (Solomon Bekele - Level 4)
                    ============================================================= */}
                {activeRole === 'System Admin' && (
                  <>
                    {/* Deck 1: Staff Directory & Access Control */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Users className="w-5 h-5 text-slate-700" />
                            <h2 className="text-base font-bold text-slate-900">
                              Staff Accounts &amp; Roles
                            </h2>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800">
                              {allStaffUsers.length} Staff
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            Registered staff accounts, assigned roles, and department placements.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {allStaffUsers.map((user) => (
                          <div
                            key={user.id}
                            className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-start gap-4 hover:border-slate-300 transition"
                          >
                            <div className="w-12 h-12 rounded-xl bg-emerald-700 text-white flex items-center justify-center font-bold text-sm flex-shrink-0 shadow-xs">
                              {user.full_name.charAt(0)}
                            </div>
                            <div className="space-y-1 flex-1">
                              <div className="flex items-center justify-between">
                                <h4 className="font-bold text-sm text-slate-900">{user.full_name}</h4>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    user.role === 'Department Head'
                                      ? 'bg-red-100 text-red-800'
                                      : user.role === 'System Admin'
                                      ? 'bg-purple-100 text-purple-800'
                                      : user.role === 'Directory Lead'
                                      ? 'bg-blue-100 text-blue-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {user.role}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500">{user.position_title}</p>
                              <p className="text-[11px] font-mono text-slate-400">{user.email}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* Deck 2: Recent Activity Log */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h2 className="text-base font-bold text-slate-900">Recent Activity Log</h2>
                          <p className="text-xs text-slate-500">
                            Recent letter dispatches, approvals, and status changes across the portal.
                          </p>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                        <div className="space-y-3">
                          {allLetters.slice(0, 8).map((l) => (
                            <div
                              key={l.id}
                              onClick={() => {
                                setFullDocTab('document');
                                setFullDocLetterId(l.id);
                              }}
                              className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 hover:bg-emerald-50/50 hover:border-emerald-200 cursor-pointer transition"
                            >
                              <div className="flex items-center gap-3">
                                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                                <div>
                                  <span className="font-mono font-bold text-xs text-slate-900">
                                    {l.reference_no}
                                  </span>
                                  <span className="text-xs text-slate-500 ml-2">{l.subject}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-3 text-xs text-slate-500">
                                <span className="font-bold text-slate-700">{l.status}</span>
                                <span>·</span>
                                <span className="font-mono text-[10px] text-slate-400">
                                  {l.verification_hash
                                    ? `${l.verification_hash.slice(0, 14)}...`
                                    : l.tracking_number || `ID #${l.id}`}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </section>

                    {/* Deck 3: System Info & Sync Status */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h2 className="text-base font-bold text-slate-900">System Info &amp; Sync Status</h2>
                          <p className="text-xs text-slate-500">
                            Letter numbering format, security verification, and live update status.
                          </p>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                        <div className="p-4 bg-slate-50 rounded-xl space-y-1">
                          <span className="text-[10px] uppercase font-bold text-slate-400">Verification</span>
                          <p className="font-bold text-slate-900">SHA-256 Document Integrity</p>
                          <p className="text-[11px] text-slate-500">Standard file &amp; signature verification</p>
                        </div>
                        <div className="p-4 bg-slate-50 rounded-xl space-y-1">
                          <span className="text-[10px] uppercase font-bold text-slate-400">Tracking Number Format</span>
                          <p className="font-mono font-bold text-slate-900">LTR-{'{YEAR}'}-{'{SEQ}'}</p>
                          <p className="text-[11px] text-slate-500">Auto-numbered by backend server</p>
                        </div>
                        <div className="p-4 bg-slate-50 rounded-xl space-y-1">
                          <span className="text-[10px] uppercase font-bold text-slate-400">Live Sync Status</span>
                          <p className="font-bold text-emerald-700 flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isSocketConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                              }`}
                            />
                            <span>{isSocketConnected ? 'WebSocket Live' : 'Auto-Refresh Active'}</span>
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {isSocketConnected ? 'Real-time Socket.IO events active' : 'Automatic background sync enabled'}
                          </p>
                        </div>
                      </div>
                    </section>
                  </>
                )}
              </>
            )}

            {/* =============================================================
                VIEW B: DEDICATED SUB-PAGE (Inbox, Sent, Drafts, Archives,
                Endorsements, Supervisor Clearance, Directives, or Directory Letters)
                ============================================================= */}
                {(['inbox', 'sent', 'drafts', 'archived', 'endorsements', 'clearance', 'directives'].includes(currentNav) ||
              (currentNav === 'directory' && selectedDirId !== null)) && (
              <div className="space-y-6">
                {/* Sub-page Header Banner */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 bg-white p-6 rounded-2xl border shadow-sm">
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentNav('dashboard');
                        setSelectedDirId(null);
                        setDirFilterMode('all');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 transition mb-2 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Dashboard</span>
                    </button>
                    <h1 className="font-serif-executive text-2xl sm:text-3xl font-normal text-slate-900 tracking-tight">
                      {pageTitle}
                    </h1>
                    <p className="text-xs text-slate-500 mt-1 max-w-2xl">{pageSubtitle}</p>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    {currentNav === 'directory' && selectedDirId !== null && (
                      <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs font-semibold">
                        {[
                          { id: 'all' as const, label: 'All Involving Unit' },
                          { id: 'sent' as const, label: `Sent by ${selectedDir?.code || 'Unit'}` },
                          { id: 'received' as const, label: `Received by ${selectedDir?.code || 'Unit'}` },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setDirFilterMode(tab.id)}
                            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                              dirFilterMode === tab.id
                                ? 'bg-white text-slate-900 shadow-xs font-bold'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    )}
                    <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 border border-slate-200">
                      {viewLetters.length} {viewLetters.length === 1 ? 'Record' : 'Records'}
                    </span>
                  </div>
                </div>

                {/* Sub-page Letter Table */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-2">
                  <LetterTable
                    letters={viewLetters}
                    isLoading={
                      isLettersLoading ||
                      (currentNav === 'directory' && dirFilterMode !== 'all' && isDirScopedFetching)
                    }
                    viewerContext={
                      currentNav === 'inbox' ||
                      currentNav === 'directives' ||
                      (currentNav === 'directory' && dirFilterMode === 'received')
                        ? 'inbox'
                        : currentNav === 'sent' ||
                          (currentNav === 'directory' && dirFilterMode === 'sent')
                        ? 'sent'
                        : 'all'
                    }
                    onSelectLetter={(id) => setSelectedLetterId(id)}
                    onPreviewLetter={(id) => {
                      setFullDocTab('document');
                      setFullDocLetterId(id);
                    }}
                  />
                </div>
              </div>
            )}

            {/* =============================================================
                VIEW: ORGANIZATIONAL DIRECTORATES (Module 4 - DIR)
                ============================================================= */}
            {(currentNav === 'directories' || (currentNav === 'directory' && selectedDirId === null)) && (
              <DirectoriesManager
                onBackToDashboard={() => setCurrentNav('dashboard')}
                onSelectDirectoryLetters={(dirId) => {
                  setSelectedDirId(dirId);
                  setCurrentNav('directory');
                }}
              />
            )}

            {/* =============================================================
                VIEW: STAFF ACCOUNTS & ROLES (Module 3 - USR)
                ============================================================= */}
            {currentNav === 'users' && canAccessUsers && (
              <UsersManager
                onBackToDashboard={() => setCurrentNav('dashboard')}
                directories={directories}
                onNavigateToRolesAssignments={(userId) => {
                  setRolesInitialTab('assignments');
                  setRolesInitialUserId(userId ?? null);
                  setCurrentNav('roles');
                }}
              />
            )}

            {/* =============================================================
                VIEW: OFFICIAL STAMPS & SEALS (Module 1 - STAMP)
                ============================================================= */}
            {currentNav === 'stamps' && canViewStamps && (
              <StampsManager
                onBackToDashboard={() => setCurrentNav('dashboard')}
                openCreateSignal={stampCreateSignal}
              />
            )}

            {/* =============================================================
                VIEW: SIGNATURES & PKI KEYS (Module 1 - SIG)
                ============================================================= */}
            {currentNav === 'signatures' && canViewSignatures && (
              <SignaturesManager
                onBackToDashboard={() => setCurrentNav('dashboard')}
                openCreateSignal={sigCreateSignal}
              />
            )}

            {/* =============================================================
                VIEW: DOCUMENT TEMPLATES (Module 2 - TPL)
                ============================================================= */}
            {currentNav === 'templates' && canViewTemplates && (
              <TemplatesManager
                onBackToDashboard={() => setCurrentNav('dashboard')}
              />
            )}

            {/* =============================================================
                VIEW: ROLES & RBAC PERMISSIONS (Module 3 - RBAC)
                ============================================================= */}
            {currentNav === 'roles' && canAccessRoles && (
              <RolesPermissionsManager
                onBackToDashboard={() => setCurrentNav('dashboard')}
                initialTab={rolesInitialTab}
                initialUserId={rolesInitialUserId}
              />
            )}

            {/* =============================================================
                VIEW: AUDIT TRAIL LOGS (Module 9 - AUD)
                ============================================================= */}
            {currentNav === 'audit' && canAccessAudit && (
              <AuditLogViewer
                onBackToDashboard={() => setCurrentNav('dashboard')}
              />
            )}

            {/* =============================================================
                VIEW: WEBSITE CONTENT CMS & FAQS (Module 8 - WEB)
                ============================================================= */}
            {currentNav === 'settings' && canAccessSettings && (
              <WebsiteCmsManager
                onBackToDashboard={() => setCurrentNav('dashboard')}
              />
            )}
          </div>
        </main>
      </div>

      {/* Slide-out Details Sheet (with "Full Document View" and "Minute & Dispatch Down" buttons) */}
      <LetterDetailsSheet
        letterId={selectedLetterId}
        onClose={() => setSelectedLetterId(null)}
        onOpenFullDocument={(id, tab = 'document') => {
          setFullDocTab(tab);
          setFullDocLetterId(id);
        }}
        onMinuteAndAssign={(letter) => {
          setAssignModalLetter(letter);
          setAssignModalMode(activeRole === 'Directory Lead' ? 'delegate_officer' : 'assign_directory');
        }}
      />

      {/* The Official Government Letterhead Full Document Modal */}
      <FullDocumentModal
        letterId={fullDocLetterId}
        isOpen={fullDocLetterId !== null}
        initialTab={fullDocTab}
        onClose={() => setFullDocLetterId(null)}
      />

      {/* New Letter Compose Modal */}
      <ComposeModal
        isOpen={isComposeOpen}
        initialSubject={composeInitialSubject}
        onViewLetter={(id) => {
          setFullDocTab('document');
          setFullDocLetterId(id);
        }}
        onClose={() => {
          setIsComposeOpen(false);
          setComposeInitialSubject('');
        }}
      />

      {/* One-Click Minute & Assign / Delegate Modal */}
      <AssignMinuteModal
        letter={assignModalLetter}
        isOpen={assignModalLetter !== null}
        mode={assignModalMode}
        directories={directories}
        officers={allStaffUsers.filter((u) => u.role === 'Officer')}
        onClose={() => setAssignModalLetter(null)}
      />

      {/* Staff User Profile & Change Password Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />

      {/* Real-time Internal Directives & Correspondence Messaging Drawer */}
      <MessagingDrawer
        isOpen={isMessagingDrawerOpen}
        onClose={() => setIsMessagingDrawerOpen(false)}
      />
    </div>
  );
};
