'use client';

import { useMemo } from 'react';
import { useAppSelector } from '@/store';
import type { UserRole } from '@/types/auth';
import type { Recipient, RecipientGroup } from '../types/letter.types';
import {
  getApiError,
  useLtrGetComposeContextQuery,
  useLtrGetRecipientsQuery,
  useLtrGetSignaturesQuery,
  useLtrGetStampsQuery,
  useLtrGetTemplatesQuery,
} from '../services/letters.api';

function asArray<T>(v: T[] | undefined): T[] {
  return Array.isArray(v) ? v : [];
}

export function isDirectorateHeadRole(roleName?: string | null): boolean {
  const normalized = (roleName || '').trim().toLowerCase();
  if (!normalized || normalized.includes('officer')) return false;
  return (
    normalized.includes('director') ||
    normalized.includes('head') ||
    normalized.includes('lead')
  );
}

export function filterRecipientsByRoleAndDirectory(
  recipients: Recipient[],
  activeRole: UserRole,
  ownDirectoryId: number | null | undefined,
  currentUserId?: number | null
): Recipient[] {
  return recipients
    .filter((r) => {
      if (currentUserId && Number(r.user_id) === Number(currentUserId)) return false;

      if (activeRole === 'System Admin') {
        return true;
      }

      const inOwnDir =
        ownDirectoryId != null && Number(r.directory_id) === Number(ownDirectoryId);

      if (activeRole === 'Officer') {
        return inOwnDir;
      }

      // Directorate Heads / Department Heads can send within their own directorate
      // as well as to other Directorate Heads.
      return inOwnDir || isDirectorateHeadRole(r.role_name);
    })
    .map((r) => {
      if (activeRole === 'System Admin') return r;
      const inOwnDir =
        ownDirectoryId != null && Number(r.directory_id) === Number(ownDirectoryId);
      const group: RecipientGroup = inOwnDir
        ? 'department'
        : isDirectorateHeadRole(r.role_name)
        ? 'director'
        : r.group;
      return { ...r, group };
    });
}

/**
 * Fetches all dropdown lookups needed by ComposeModal and FullDocumentModal.
 * Each query runs independently and is cached by RTK Query.
 */
export function useLetterLookups(skip = false) {
  const currentUser = useAppSelector((state) => state.auth.user);
  const activeRole = useAppSelector((state) => state.auth.activeRole);
  const signatures = useLtrGetSignaturesQuery(undefined, { skip });
  const stamps = useLtrGetStampsQuery(undefined, { skip });
  const templates = useLtrGetTemplatesQuery(undefined, { skip });
  const context = useLtrGetComposeContextQuery(undefined, { skip });
  const recipients = useLtrGetRecipientsQuery('', { skip });

  const directoryId = context.data?.default_directory_id ?? currentUser?.directory_id ?? null;
  const senderDirectoryName =
    asArray(context.data?.directories).find((d) => d.directory_id === directoryId)?.directory_name ?? '';
  const senderName = context.data?.sender?.full_name ?? '';
  const senderTitle = context.data?.sender?.role_name ?? '';

  const filteredRecipients = useMemo(
    () =>
      filterRecipientsByRoleAndDirectory(
        asArray(recipients.data),
        activeRole,
        directoryId,
        currentUser?.id ?? currentUser?.user_id
      ),
    [recipients.data, activeRole, directoryId, currentUser?.id, currentUser?.user_id]
  );

  const routingPolicyHint =
    activeRole === 'Officer'
      ? 'Officers can send letters only to staff in their own directorate.'
      : activeRole === 'Directory Lead' || activeRole === 'Department Head'
      ? 'Directorate Heads can send letters to their own staff and other Directorate Heads.'
      : undefined;

  const stampList = useMemo(
    () =>
      asArray(stamps.data).filter(
        (s) =>
          Boolean(s.stamp_image_url) &&
          !s.stamp_image_url.includes('pending-upload.invalid') &&
          (directoryId === null || s.directory_id === null || s.directory_id === directoryId)
      ),
    [stamps.data, directoryId]
  );

  const templateList = useMemo(
    () =>
      asArray(templates.data).filter(
        (t) => directoryId === null || t.directory_id === null || t.directory_id === directoryId
      ),
    [templates.data, directoryId]
  );

  const failed: string[] = [];
  if (signatures.isError) failed.push('signatures');
  if (stamps.isError) failed.push('stamps');
  if (templates.isError) failed.push('templates');

  return {
    senderName,
    senderTitle,
    senderDirectoryName,
    defaultDirectoryId: directoryId,
    signatures: asArray(signatures.data),
    stamps: stampList,
    allStamps: asArray(stamps.data),
    templates: templateList,
    allTemplates: asArray(templates.data),
    recipients: filteredRecipients,
    rawRecipients: asArray(recipients.data),
    routingPolicyHint,
    isLoadingBase: signatures.isLoading || stamps.isLoading || templates.isLoading,
    isLoadingRecipients: recipients.isLoading,
    error: failed.length ? `Could not load ${failed.join(', ')}. Reload or verify permissions.` : '',
    recipientError: recipients.isError ? getApiError(recipients.error).message : '',
  };
}
