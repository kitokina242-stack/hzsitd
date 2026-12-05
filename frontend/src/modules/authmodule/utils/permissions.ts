import { User, UserRole } from '@/types/auth';

/**
 * Fallback permission matrix used ONLY when backend `/auth/me` has not yet
 * populated `user.permissions`. Once `user.permissions` is an array from `/auth/me`,
 * that server-authoritative list is used exclusively.
 */
const FALLBACK_ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  'System Admin': [
    'letter.read',
    'letter.create',
    'letter.update',
    'letter.delete',
    'letter.sign',
    'letter.archive',
    'letter.close',
    'letter.receive',
    'user.read',
    'user.create',
    'user.update',
    'user.manage_status',
    'user.reset_password',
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
    'directory.read',
    'directory.create',
    'directory.update',
    'stamp.read',
    'stamp.create',
    'stamp.update',
    'stamp.delete',
    'signature.read',
    'signature.create',
    'signature.update',
    'template.read',
    'template.create',
    'template.update',
    'template.delete',
    'audit.read',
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
    'chat.read',
    'chat.create',
    'chat.send',
    'chat.update',
  ],
  'Department Head': [
    'letter.read',
    'letter.create',
    'letter.update',
    'letter.sign',
    'letter.receive',
    'letter.archive',
    'letter.close',
    'user.read',
    'directory.read',
    'signature.read',
    'signature.create',
    'signature.update',
    'stamp.read',
    'stamp.create',
    'template.read',
    'audit.read',
    'announcement.read',
    'faq.read',
    'inquiry.read',
    'chat.read',
    'chat.create',
    'chat.send',
  ],
  'Directory Lead': [
    'letter.read',
    'letter.create',
    'letter.update',
    'letter.sign',
    'letter.receive',
    'letter.archive',
    'user.read',
    'directory.read',
    'signature.read',
    'signature.create',
    'signature.update',
    'stamp.read',
    'template.read',
    'chat.read',
    'chat.create',
    'chat.send',
  ],
  Officer: [
    'letter.read',
    'letter.create',
    'letter.receive',
    'user.read',
    'directory.read',
    'signature.read',
    'signature.create',
    'stamp.read',
    'template.read',
    'chat.read',
    'chat.create',
    'chat.send',
  ],
};

export function getEffectivePermissions(
  user: User | null | undefined,
  activeRole: UserRole
): string[] {
  if (Array.isArray(user?.permissions)) {
    return user.permissions;
  }
  return FALLBACK_ROLE_PERMISSIONS[activeRole] || [];
}

export function hasPermission(
  user: User | null | undefined,
  activeRole: UserRole,
  permissionCode: string
): boolean {
  const perms = getEffectivePermissions(user, activeRole);
  return perms.includes('*') || perms.includes(permissionCode);
}

export function hasAnyPermission(
  user: User | null | undefined,
  activeRole: UserRole,
  permissionCodes: string[]
): boolean {
  const perms = getEffectivePermissions(user, activeRole);
  if (perms.includes('*')) return true;
  return permissionCodes.some((code) => perms.includes(code));
}
