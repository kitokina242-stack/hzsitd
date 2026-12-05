'use client';

import { useMemo } from 'react';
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

/**
 * Fetches all dropdown lookups needed by ComposeModal and FullDocumentModal.
 * Each query runs independently and is cached by RTK Query.
 */
export function useLetterLookups(skip = false) {
  const signatures = useLtrGetSignaturesQuery(undefined, { skip });
  const stamps = useLtrGetStampsQuery(undefined, { skip });
  const templates = useLtrGetTemplatesQuery(undefined, { skip });
  const context = useLtrGetComposeContextQuery(undefined, { skip });
  const recipients = useLtrGetRecipientsQuery('', { skip });

  const directoryId = context.data?.default_directory_id ?? null;
  const senderDirectoryName =
    asArray(context.data?.directories).find((d) => d.directory_id === directoryId)?.directory_name ?? '';
  const senderName = context.data?.sender?.full_name ?? '';
  const senderTitle = context.data?.sender?.role_name ?? '';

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
    recipients: asArray(recipients.data),
    isLoadingBase: signatures.isLoading || stamps.isLoading || templates.isLoading,
    isLoadingRecipients: recipients.isLoading,
    error: failed.length ? `Could not load ${failed.join(', ')}. Reload or verify permissions.` : '',
    recipientError: recipients.isError ? getApiError(recipients.error).message : '',
  };
}
