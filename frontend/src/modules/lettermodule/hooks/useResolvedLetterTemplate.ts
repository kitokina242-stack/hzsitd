'use client';

import { useMemo } from 'react';
import { Letter } from '@/types/letter';
import {
  useGetSignaturesQuery,
  useGetSignatureByIdQuery,
  useGetStampsQuery,
  useGetStampByIdQuery,
  useGetTemplatesQuery,
  useGetTemplateByIdQuery,
} from '../services/securityAssetsApi';
import { formatEthiopianDate } from '../utils/ethiopianDate';
import { textToHtml, type TemplateData } from '../utils/letterTemplate';

const BACKEND_ORIGIN = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  'https://letterportalbackend.onrender.com/api/v1'
).replace(/\/api(\/v1)?\/?$/, '');

export const resolveLetterAssetUrl = (pathOrUrl?: string | null): string => {
  if (!pathOrUrl) return '';
  if (/^(https?:|blob:|data:)/i.test(pathOrUrl)) return pathOrUrl;
  return `${BACKEND_ORIGIN}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
};

export function useResolvedLetterTemplate(letter: Letter | undefined | null, enabled = true) {
  const { data: stampsResp } = useGetStampsQuery(undefined, { skip: !enabled });
  const { data: signaturesResp } = useGetSignaturesQuery(undefined, { skip: !enabled });
  const { data: templatesResp } = useGetTemplatesQuery(undefined, { skip: !enabled });

  const templatesList = templatesResp?.data || [];
  const stampsList = stampsResp?.data || [];
  const signaturesList = signaturesResp?.data || [];

  const matchedTemplateFromList = useMemo(
    () => templatesList.find((t) => Number(t.template_id) === Number(letter?.template_id)),
    [templatesList, letter?.template_id]
  );
  const matchedStampFromList = useMemo(
    () => stampsList.find((s) => Number(s.stamp_id) === Number(letter?.stamp_id)),
    [stampsList, letter?.stamp_id]
  );
  const matchedSignatureFromList = useMemo(
    () => signaturesList.find((sig) => Number(sig.signature_id) === Number(letter?.signature_id)),
    [signaturesList, letter?.signature_id]
  );

  // Fallback single-asset fetches when nested object is absent and list query lacks the item (e.g., sender's signature in recipient's inbox)
  const needsTemplateById =
    enabled &&
    Boolean(letter?.template_id) &&
    !letter?.template?.template_storage_key &&
    !matchedTemplateFromList?.template_storage_key;
  const needsStampById =
    enabled &&
    Boolean(letter?.stamp_id) &&
    !letter?.stamp?.stamp_image_url &&
    !matchedStampFromList?.stamp_image_url;
  const needsSignatureById =
    enabled &&
    Boolean(letter?.signature_id) &&
    !letter?.signature?.signature_image_url &&
    !matchedSignatureFromList?.signature_image_url;

  const { data: singleTemplateResp } = useGetTemplateByIdQuery(Number(letter?.template_id ?? 0), {
    skip: !needsTemplateById,
  });
  const { data: singleStampResp } = useGetStampByIdQuery(Number(letter?.stamp_id ?? 0), {
    skip: !needsStampById,
  });
  const { data: singleSignatureResp } = useGetSignatureByIdQuery(Number(letter?.signature_id ?? 0), {
    skip: !needsSignatureById,
  });

  const resolvedTemplate = letter?.template ?? matchedTemplateFromList ?? singleTemplateResp?.data;
  const resolvedStamp = letter?.stamp ?? matchedStampFromList ?? singleStampResp?.data;
  const resolvedSignature = letter?.signature ?? matchedSignatureFromList ?? singleSignatureResp?.data;

  const templateKey = resolvedTemplate?.template_storage_key ?? null;
  const templateName = resolvedTemplate?.template_name ?? undefined;

  const isGenerated = Boolean(
    letter &&
      (letter.source_type === 'generated' ||
        letter.letter_content ||
        (letter.template_id && letter.source_type !== 'uploaded' && letter.source_type !== 'scanned') ||
        ((letter.signature_id || letter.stamp_id) &&
          letter.source_type !== 'uploaded' &&
          letter.source_type !== 'scanned'))
  );

  const templateData = useMemo<TemplateData>(() => {
    if (!letter) return {} as TemplateData;
    const dateStr = letter.letter_date || letter.created_at || '';
    const rawContent = letter.letter_content ?? letter.body ?? '';
    const bodyHtml =
      rawContent && !/<\w+[^>]*>/.test(rawContent) ? textToHtml(rawContent) : rawContent;

    const signatureImg = resolveLetterAssetUrl(
      letter.signature?.signature_image_url ?? resolvedSignature?.signature_image_url ?? ''
    );
    const stampImg = resolveLetterAssetUrl(
      letter.stamp?.stamp_image_url ?? resolvedStamp?.stamp_image_url ?? ''
    );

    return {
      tracking_number: letter.tracking_number || letter.reference_no || '',
      letter_date: dateStr,
      letter_date_et: dateStr
        ? formatEthiopianDate(dateStr) || formatEthiopianDate(new Date(dateStr))
        : '',
      address: letter.address ?? '',
      subject: letter.subject || '',
      body: bodyHtml,
      owning_directory_name:
        letter.owning_directory_name ??
        letter.sender?.directory_name ??
        letter.sender_dir_name ??
        '',
      received_directory_name:
        letter.recipient?.directory_name ?? letter.recipient_dir_name ?? '',
      received_by_name:
        letter.recipient?.full_name ?? letter.assigned_officer_name ?? '',
      received_username:
        letter.recipient?.full_name ?? letter.assigned_officer_name ?? '',
      sender_name: letter.sender?.full_name ?? letter.sender_name ?? '',
      sender_title: letter.sender?.title ?? letter.sender_title ?? '',
      signature_image: signatureImg,
      stamp_image: stampImg,
    };
  }, [letter, resolvedSignature, resolvedStamp]);

  return {
    isGenerated,
    templateKey,
    templateName,
    templateData,
  };
}
