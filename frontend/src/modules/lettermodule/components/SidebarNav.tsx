'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  Key,
  Plus,
  Settings,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { Directory, User, UserRole } from '@/types/auth';
import type { NavKey } from '../layouts/LetterDashboardLayout';

export interface SidebarPermissions {
  canReadLetters: boolean;
  canCreateLetters: boolean;
  canArchiveLetters: boolean;
  canViewSignatures: boolean;
  canCreateSignature: boolean;
  canViewStamps: boolean;
  canCreateStamp: boolean;
  canViewTemplates: boolean;
  canAccessUsers: boolean;
  canAccessRoles: boolean;
  canAccessDirectories: boolean;
  canAccessAudit: boolean;
  canAccessSettings: boolean;
}

interface SidebarNavProps {
  currentNav: NavKey;
  selectedDirId: number | null;
  onNavigate: (nav: NavKey, dirId?: number | null) => void;
  onCreateSignature: () => void;
  onCreateStamp: () => void;
  activeRole: UserRole;
  currentUser: User | null;
  directories: Directory[];
  counts: {
    inbox: number;
    sent: number;
    endorsements: number;
    clearance: number;
    directives: number;
  };
  permissions: SidebarPermissions;
}

interface DirNode {
  dir: Directory;
  children: DirNode[];
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  currentNav,
  selectedDirId,
  onNavigate,
  onCreateSignature,
  onCreateStamp,
  activeRole,
  currentUser,
  directories,
  counts,
  permissions,
}) => {
  const [expandedDirIds, setExpandedDirIds] = useState<Record<number, boolean>>({});

  // Build hierarchical tree from parent_directory_id / parent_id
  const { treeRoots, userDir } = useMemo(() => {
    const byId = new Map<number, DirNode>();
    directories.forEach((dir) => {
      const id = Number(dir.id ?? dir.directory_id);
      if (id) byId.set(id, { dir, children: [] });
    });

    const roots: DirNode[] = [];
    byId.forEach((node) => {
      const parentId = Number(
        node.dir.parent_directory_id ?? node.dir.parent_id ?? 0
      );
      if (parentId && parentId !== Number(node.dir.id) && byId.has(parentId)) {
        byId.get(parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    });

    const myDirId = Number(currentUser?.directory_id ?? 0);
    const myDir = myDirId ? byId.get(myDirId)?.dir ?? null : null;

    // Show full organizational tree to Executive / Admin / cross-directorate users,
    // or the branch relevant to the user's directorate
    const showFullTree =
      activeRole === 'Department Head' ||
      activeRole === 'System Admin' ||
      Boolean(currentUser?.is_cross_directorate) ||
      permissions.canAccessDirectories;

    let visibleRoots = roots;
    if (!showFullTree && myDirId && byId.has(myDirId)) {
      // Find top ancestor containing myDirId
      let cursor = byId.get(myDirId)!.dir;
      const visited = new Set<number>([myDirId]);
      while (true) {
        const pid = Number(cursor.parent_directory_id ?? cursor.parent_id ?? 0);
        if (!pid || visited.has(pid) || !byId.has(pid)) break;
        visited.add(pid);
        cursor = byId.get(pid)!.dir;
      }
      const rootNode = byId.get(Number(cursor.id ?? cursor.directory_id));
      visibleRoots = rootNode ? [rootNode] : [byId.get(myDirId)!];
    }

    return { treeRoots: visibleRoots, userDir: myDir };
  }, [directories, currentUser, activeRole, permissions.canAccessDirectories]);

  const toggleExpand = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedDirIds((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const renderDirNode = (node: DirNode, depth = 0): React.ReactNode => {
    const dirId = Number(node.dir.id ?? node.dir.directory_id);
    const isDirActive = currentNav === 'directory' && selectedDirId === dirId;
    const isMyDir = Number(currentUser?.directory_id) === dirId;
    const hasChildren = node.children.length > 0;
    const isExpanded = expandedDirIds[dirId] ?? true;

    return (
      <div key={dirId}>
        <button
          type="button"
          onClick={() => onNavigate('directory', dirId)}
          style={{ paddingLeft: `${10 + depth * 14}px` }}
          className={`w-full flex items-center justify-between pr-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
            isDirActive
              ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {hasChildren ? (
              <span
                onClick={(e) => toggleExpand(dirId, e)}
                className="p-0.5 rounded hover:bg-slate-200/70 text-slate-400 shrink-0"
              >
                {isExpanded ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )}
              </span>
            ) : (
              <span className="w-4 shrink-0 text-slate-300 text-center">
                {depth > 0 ? '└' : ''}
              </span>
            )}
            <Folder
              className={`w-4 h-4 flex-shrink-0 ${
                isDirActive
                  ? 'text-emerald-600'
                  : isMyDir
                  ? 'text-emerald-500'
                  : 'text-slate-400'
              }`}
            />
            <span className="truncate" title={node.dir.name || node.dir.directory_name}>
              {node.dir.code || node.dir.short_name || node.dir.name}
            </span>
          </div>
          {isMyDir ? (
            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold shrink-0">
              My Dept
            </span>
          ) : (
            <span
              className={`text-[10px] shrink-0 ${
                isDirActive ? 'text-emerald-700 font-bold' : 'text-emerald-600 font-medium'
              }`}
            >
              Active
            </span>
          )}
        </button>

        {hasChildren && isExpanded && (
          <div className="space-y-0.5 mt-0.5">
            {node.children.map((child) => renderDirNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const inboxNavKey: NavKey =
    activeRole === 'Directory Lead' || activeRole === 'Officer' ? 'directives' : 'inbox';
  const inboxCount =
    inboxNavKey === 'directives' ? counts.directives : counts.inbox;

  const hasSignSealSection =
    permissions.canViewSignatures ||
    permissions.canViewStamps ||
    permissions.canViewTemplates;

  const hasGovernanceSection =
    activeRole === 'System Admin'
      ? permissions.canAccessUsers ||
        permissions.canAccessRoles ||
        permissions.canAccessAudit ||
        permissions.canAccessSettings
      : activeRole === 'Department Head'
      ? permissions.canAccessAudit
      : false;

  const tierLabel =
    activeRole === 'Department Head'
      ? 'Level 3 · Executive Leadership'
      : activeRole === 'Directory Lead'
      ? 'Level 2 · Directorate Lead'
      : activeRole === 'System Admin'
      ? 'System Administration'
      : 'Level 1 · Operational Desk';

  return (
    <div className="p-3 space-y-5">
      {/* Organizational Hierarchy Context Card */}
      <div className="px-3 py-2.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
          {tierLabel}
        </div>
        <div className="text-xs font-bold text-slate-900 truncate">
          {userDir?.name || currentUser?.directory_name || 'HZSITD Central Office'}
        </div>
      </div>

      {/* Group 1: Letters & Correspondence */}
      {(permissions.canReadLetters || permissions.canCreateLetters) && (
        <div>
          <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Letters &amp; Workflow
          </div>
          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => onNavigate('dashboard', null)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                currentNav === 'dashboard'
                  ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
              }`}
            >
              <div className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                <Image
                  src="/animated-icons/wired-outline-63-home-in-reveal.webp"
                  alt="Home"
                  width={24}
                  height={24}
                  unoptimized
                />
              </div>
              <span>Dashboard</span>
            </button>

            {permissions.canReadLetters && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate(inboxNavKey, null)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                    currentNav === inboxNavKey
                      ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                      <Image
                        src="/animated-icons/wired-outline-3090-mail-open-document-in-reveal.webp"
                        alt="Inbox"
                        width={24}
                        height={24}
                        unoptimized
                      />
                    </div>
                    <span>Inbox</span>
                  </div>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                      currentNav === inboxNavKey
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {inboxCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('sent', null)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                    currentNav === 'sent'
                      ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                      <Image
                        src="/animated-icons/wired-outline-177-mail-fast-in-assembly.webp"
                        alt="Sent"
                        width={24}
                        height={24}
                        unoptimized
                      />
                    </div>
                    <span>Sent</span>
                  </div>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                      currentNav === 'sent'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {counts.sent}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('drafts', null)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                    currentNav === 'drafts'
                      ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                >
                  <div className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                    <Image
                      src="/animated-icons/wired-outline-245-file-pencil-in-reveal.webp"
                      alt="Drafts"
                      width={24}
                      height={24}
                      unoptimized
                    />
                  </div>
                  <span>Drafts</span>
                </button>
              </>
            )}

            {permissions.canArchiveLetters && (
              <button
                type="button"
                onClick={() => onNavigate('archived', null)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                  currentNav === 'archived'
                    ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
              >
                <div className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                  <Image
                    src="/animated-icons/wired-outline-12-layers-in-reveal.webp"
                    alt="Archive"
                    width={24}
                    height={24}
                    unoptimized
                  />
                </div>
                <span>Archive</span>
              </button>
            )}
          </nav>
        </div>
      )}

      {/* Group 2: Approvals (Hierarchy-specific queues) */}
      {(activeRole === 'Department Head' || activeRole === 'Directory Lead') && (
        <div>
          <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Approvals
          </div>
          <div className="space-y-1">
            {activeRole === 'Department Head' && (
              <button
                type="button"
                onClick={() => onNavigate('endorsements', null)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                  currentNav === 'endorsements'
                    ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                    <Image
                      src="/animated-icons/wired-outline-3235-badge-ribbon-in-reveal.webp"
                      alt="Seal"
                      width={22}
                      height={22}
                      unoptimized
                    />
                  </div>
                  <span className="whitespace-nowrap">Pending Approvals</span>
                </div>
                <span
                  className={`font-bold text-[10px] px-1.5 py-0.5 rounded-full ${
                    counts.endorsements > 0
                      ? 'bg-red-100 text-red-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {counts.endorsements}
                </span>
              </button>
            )}
            {activeRole === 'Directory Lead' && (
              <button
                type="button"
                onClick={() => onNavigate('clearance', null)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                  currentNav === 'clearance'
                    ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                    <Image
                      src="/animated-icons/wired-outline-1933-hand-voting-in-reveal.webp"
                      alt="Review"
                      width={22}
                      height={22}
                      unoptimized
                    />
                  </div>
                  <span>Pending Approvals</span>
                </div>
                <span
                  className={`font-bold text-[10px] px-1.5 py-0.5 rounded-full ${
                    counts.clearance > 0
                      ? 'bg-red-100 text-red-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {counts.clearance}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Group 3: Signatures, Stamps & Templates (Permission-Driven for Officers, Directors & Admins) */}
      {hasSignSealSection && (
        <div>
          <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Signatures &amp; Seals
          </div>
          <div className="space-y-1 text-xs text-slate-600">
            {permissions.canViewSignatures && (
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => onNavigate('signatures', null)}
                  className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    currentNav === 'signatures'
                      ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                      : 'hover:text-slate-900 hover:bg-slate-100/70'
                  }`}
                >
                  <Key className="w-4 h-4 text-purple-600 flex-shrink-0" />
                  <span>Signatures &amp; Keys</span>
                </button>
                {permissions.canCreateSignature && (
                  <button
                    type="button"
                    onClick={onCreateSignature}
                    className="w-full flex items-center gap-2 pl-9 pr-3 py-1 rounded-lg text-[11px] font-semibold text-purple-700 hover:text-purple-900 hover:bg-purple-50/80 transition cursor-pointer"
                  >
                    <Plus className="w-3 h-3 shrink-0" />
                    <span>Create Signature</span>
                  </button>
                )}
              </div>
            )}

            {permissions.canViewStamps && (
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => onNavigate('stamps', null)}
                  className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    currentNav === 'stamps'
                      ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                      : 'hover:text-slate-900 hover:bg-slate-100/70'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>Official Stamps &amp; Seals</span>
                </button>
                {permissions.canCreateStamp && (
                  <button
                    type="button"
                    onClick={onCreateStamp}
                    className="w-full flex items-center gap-2 pl-9 pr-3 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50/80 transition cursor-pointer"
                  >
                    <Plus className="w-3 h-3 shrink-0" />
                    <span>Create Stamp</span>
                  </button>
                )}
              </div>
            )}

            {permissions.canViewTemplates && (
              <button
                type="button"
                onClick={() => onNavigate('templates', null)}
                className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  currentNav === 'templates'
                    ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                    : 'hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                <FileText className="w-4 h-4 text-blue-600 flex-shrink-0" />
                <span>Document Templates</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Group 4: Organizational Hierarchy (Directorates Tree) */}
      {(treeRoots.length > 0 || permissions.canAccessDirectories || (activeRole !== 'System Admin' && permissions.canAccessUsers)) && (
        <div>
          <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {activeRole === 'Department Head' || activeRole === 'System Admin'
              ? 'Organizational Hierarchy'
              : 'My Directorate'}
          </div>
          <div className="space-y-0.5 text-xs text-slate-600">
            {permissions.canAccessDirectories && (
              <button
                type="button"
                onClick={() => onNavigate('directories', null)}
                className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg transition cursor-pointer mb-1 ${
                  currentNav === 'directories'
                    ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                    : 'hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                <Building2 className="w-4 h-4 text-slate-500 flex-shrink-0" />
                <span>Directorates Architecture</span>
              </button>
            )}
            {treeRoots.map((root) => renderDirNode(root, 0))}
            {activeRole !== 'System Admin' && permissions.canAccessUsers && (
              <button
                type="button"
                onClick={() => onNavigate('users', null)}
                className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg transition cursor-pointer mt-1 ${
                  currentNav === 'users'
                    ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                    : 'hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                <Users className="w-4 h-4 text-slate-500 flex-shrink-0" />
                <span>
                  {activeRole === 'Directory Lead'
                    ? 'Directory Officers'
                    : 'Staff Directory'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Group 5: Administration & Governance (System Admin & Executive Audit only) */}
      {hasGovernanceSection && (
        <div>
          <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {activeRole === 'System Admin' ? 'Administration' : 'Executive Oversight'}
          </div>
          <div className="space-y-0.5 text-xs text-slate-600">
            {activeRole === 'System Admin' && permissions.canAccessUsers && (
              <button
                type="button"
                onClick={() => onNavigate('users', null)}
                className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  currentNav === 'users'
                    ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                    : 'hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                <Users className="w-4 h-4 text-slate-500 flex-shrink-0" />
                <span>Staff Accounts &amp; Users</span>
              </button>
            )}

            {permissions.canAccessRoles && (
              <button
                type="button"
                onClick={() => onNavigate('roles', null)}
                className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  currentNav === 'roles'
                    ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                    : 'hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                <Shield className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <span>Roles &amp; RBAC Permissions</span>
              </button>
            )}

            {permissions.canAccessAudit && (
              <button
                type="button"
                onClick={() => onNavigate('audit', null)}
                className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  currentNav === 'audit'
                    ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                    : 'hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                <FileText className="w-4 h-4 text-slate-500 flex-shrink-0" />
                <span>Audit Trail Logs</span>
              </button>
            )}

            {permissions.canAccessSettings && (
              <button
                type="button"
                onClick={() => onNavigate('settings', null)}
                className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  currentNav === 'settings'
                    ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                    : 'hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                <Settings className="w-4 h-4 text-slate-500 flex-shrink-0" />
                <span>Website CMS &amp; Inquiries</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SidebarNav;
