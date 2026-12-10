import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { apiSlice } from '@/store/apiSlice';
import type {
  ApiLetter,
  ComposeContext,
  LetterListParams,
  LetterListResult,
  LetterResponseItem,
  LetterTimelineData,
  ListMeta,
  Recipient,
  ResponseStatus,
  SignatureOption,
  StampOption,
  TemplateOption,
} from '../types/letter.types';

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: ListMeta;
  message?: string;
}

const EMPTY_META: ListMeta = { page: 1, limit: 20, total: 0, total_pages: 1 };

const isEnvelope = (v: unknown): v is ApiEnvelope<unknown> =>
  !!v && typeof v === 'object' && 'success' in v && 'data' in v;

function unwrap<T>(res: unknown): T {
  return (isEnvelope(res) ? res.data : res) as T;
}

const messageOf = (res: unknown, fallback: string): string =>
  res && typeof res === 'object' && 'message' in res && typeof (res as { message: unknown }).message === 'string'
    ? (res as { message: string }).message
    : fallback;

const toList = (res: unknown): LetterListResult => {
  if (Array.isArray(res)) return { letters: res as ApiLetter[], meta: EMPTY_META };
  const env = res as Partial<ApiEnvelope<ApiLetter[]>> | null | undefined;
  const data = env?.data;
  return { letters: Array.isArray(data) ? data : [], meta: env?.meta ?? EMPTY_META };
};

const LIST = { type: 'Letter' as const, id: 'LIST' };
const listTags = (r?: LetterListResult) =>
  r
    ? [...r.letters.map((l) => ({ type: 'Letter' as const, id: l.letter_id })), LIST, 'Letters' as const]
    : [LIST, 'Letters' as const];

const touch = (letter_id: number) => [
  { type: 'Letter' as const, id: letter_id },
  LIST,
  'Letters' as const,
  'Stats' as const,
  'Notifications' as const,
  'Audit' as const,
];

export const lettersApi = apiSlice.injectEndpoints({
  overrideExisting: false,
  endpoints: (build) => {
    const list = (url: string) =>
      build.query<LetterListResult, LetterListParams | void>({
        query: (params) => ({ url, params: (params ?? undefined) as Record<string, unknown> | undefined }),
        transformResponse: toList,
        providesTags: (r) => listTags(r),
      });

    return {
      ltrGetLetters: list('/letters'),
      ltrGetInbox: list('/letters/inbox'),
      ltrGetOutbox: list('/letters/outbox'),
      ltrGetInternalInbox: list('/letters/internal-inbox'),
      ltrGetInternalOutbox: list('/letters/internal-outbox'),
      ltrGetOutsideInbox: list('/letters/outside-inbox'),
      ltrGetOutsideOutbox: list('/letters/outside-outbox'),

      ltrTrackLetter: build.query<LetterTimelineData, string>({
        query: (trackingNumber) => `/letters/track/${encodeURIComponent(trackingNumber)}`,
        transformResponse: (res: unknown) => unwrap<LetterTimelineData>(res),
      }),

      ltrGetLetter: build.query<ApiLetter, number>({
        query: (id) => `/letters/${id}`,
        transformResponse: (res: unknown) => unwrap<ApiLetter>(res),
        providesTags: (_r, _e, id) => [{ type: 'Letter', id }],
      }),

      ltrGetLetterTimeline: build.query<LetterTimelineData, number>({
        query: (id) => `/letters/${id}/timeline`,
        transformResponse: (res: unknown) => unwrap<LetterTimelineData>(res),
        providesTags: (_r, _e, id) => [{ type: 'Letter', id }],
      }),

      ltrCreateLetter: build.mutation<ApiLetter, FormData>({
        query: (body) => ({ url: '/letters', method: 'POST', body, timeout: 120_000 }),
        transformResponse: (res: unknown) => unwrap<ApiLetter>(res),
        invalidatesTags: [LIST, 'Letters', 'Stats', 'Notifications', 'Audit'],
      }),

      ltrUpdateLetter: build.mutation<ApiLetter, { letter_id: number; body: FormData }>({
        query: ({ letter_id, body }) => ({ url: `/letters/${letter_id}`, method: 'PATCH', body, timeout: 120_000 }),
        transformResponse: (res: unknown) => unwrap<ApiLetter>(res),
        invalidatesTags: (_r, _e, { letter_id }) => touch(letter_id),
      }),

      ltrDeleteLetter: build.mutation<string, number>({
        query: (id) => ({ url: `/letters/${id}`, method: 'DELETE' }),
        transformResponse: (res: unknown) => messageOf(res, 'Letter deleted successfully.'),
        invalidatesTags: (_r, _e, id) => touch(id),
      }),

      ltrReceiveLetter: build.mutation<ApiLetter, number>({
        query: (id) => ({ url: `/letters/${id}/receive`, method: 'POST' }),
        transformResponse: (res: unknown) => unwrap<ApiLetter>(res),
        invalidatesTags: (_r, _e, id) => touch(id),
      }),

      ltrArchiveLetter: build.mutation<ApiLetter, number>({
        query: (id) => ({ url: `/letters/${id}/archive`, method: 'POST' }),
        transformResponse: (res: unknown) => unwrap<ApiLetter>(res),
        invalidatesTags: (_r, _e, id) => touch(id),
      }),

      ltrUnarchiveLetter: build.mutation<ApiLetter, number>({
        query: (id) => ({ url: `/letters/${id}/unarchive`, method: 'POST' }),
        transformResponse: (res: unknown) => unwrap<ApiLetter>(res),
        invalidatesTags: (_r, _e, id) => touch(id),
      }),

      ltrCloseLetter: build.mutation<ApiLetter, { letter_id: number; reason?: string }>({
        query: ({ letter_id, reason }) => ({
          url: `/letters/${letter_id}/close`,
          method: 'POST',
          body: reason ? { reason } : {},
        }),
        transformResponse: (res: unknown) => unwrap<ApiLetter>(res),
        invalidatesTags: (_r, _e, { letter_id }) => touch(letter_id),
      }),

      ltrGetLetterResponses: build.query<LetterResponseItem[], number>({
        query: (letterId) => `/letters/${letterId}/responses`,
        transformResponse: (res: unknown) => unwrap<LetterResponseItem[]>(res),
        providesTags: (r, _e, letterId) => [
          { type: 'Response', id: `letter-${letterId}` },
          ...(r ?? []).map((x) => ({ type: 'Response' as const, id: x.response_id })),
        ],
      }),

      ltrCreateResponse: build.mutation<
        LetterResponseItem,
        { letter_id: number; response_letter_id: number; responding_directory_id: number }
      >({
        query: ({ letter_id, ...body }) => ({ url: `/letters/${letter_id}/responses`, method: 'POST', body }),
        transformResponse: (res: unknown) => unwrap<LetterResponseItem>(res),
        invalidatesTags: (_r, _e, { letter_id, response_letter_id }) => [
          ...touch(letter_id),
          { type: 'Letter', id: response_letter_id },
          { type: 'Response', id: `letter-${letter_id}` },
        ],
      }),

      ltrGetResponse: build.query<LetterResponseItem, number>({
        query: (id) => `/responses/${id}`,
        transformResponse: (res: unknown) => unwrap<LetterResponseItem>(res),
        providesTags: (_r, _e, id) => [{ type: 'Response', id }],
      }),

      ltrSetResponseStatus: build.mutation<
        LetterResponseItem,
        { response_id: number; response_status: Exclude<ResponseStatus, 'send'> }
      >({
        query: ({ response_id, response_status }) => ({
          url: `/responses/${response_id}/status`,
          method: 'POST',
          body: { response_status },
        }),
        transformResponse: (res: unknown) => unwrap<LetterResponseItem>(res),
        invalidatesTags: (r, _e, { response_id }) => [
          { type: 'Response', id: response_id },
          ...(r ? [{ type: 'Response' as const, id: `letter-${r.letter_id}` }] : []),
        ],
      }),

      // Helpers for ComposeModal and LetterViewer
      ltrGetComposeContext: build.query<ComposeContext, void>({
        query: () => '/letters/my-directories',
        transformResponse: (res: unknown) => unwrap<ComposeContext>(res),
        providesTags: ['Me', 'Directories'],
      }),

      ltrGetRecipients: build.query<Recipient[], string>({
        query: (q) => ({ url: '/letters/recipients', params: q ? { q } : undefined }),
        transformResponse: (res: unknown) => unwrap<Recipient[]>(res),
        providesTags: ['Users'],
      }),

      ltrGetSignatures: build.query<SignatureOption[], void>({
        query: () => ({ url: '/signatures', params: { mine: true, is_active: true, limit: 100 } }),
        transformResponse: (res: unknown) => unwrap<SignatureOption[]>(res),
        providesTags: ['Signatures'],
      }),

      ltrGetStamps: build.query<StampOption[], void>({
        query: () => ({ url: '/stamps', params: { is_active: true, limit: 100 } }),
        transformResponse: (res: unknown) => unwrap<StampOption[]>(res),
        providesTags: ['Stamps', 'Stamp'],
      }),

      ltrGetTemplates: build.query<TemplateOption[], void>({
        query: () => ({ url: '/templates', params: { is_active: true, limit: 100 } }),
        transformResponse: (res: unknown) => unwrap<TemplateOption[]>(res),
        providesTags: ['Templates'],
      }),

      ltrGetTemplateHtml: build.query<string, string>({
        async queryFn(url) {
          try {
            const res = await fetch(url);
            if (!res.ok) return { error: { status: res.status, data: `The template file answered ${res.status}` } };
            return { data: await res.text() };
          } catch {
            return { error: { status: 'FETCH_ERROR', error: 'Could not download the template file.' } };
          }
        },
      }),
    };
  },
});

export const {
  useLtrGetLettersQuery,
  useLtrGetInboxQuery,
  useLtrGetOutboxQuery,
  useLtrGetInternalInboxQuery,
  useLtrGetInternalOutboxQuery,
  useLtrGetOutsideInboxQuery,
  useLtrGetOutsideOutboxQuery,
  useLtrTrackLetterQuery,
  useLazyLtrTrackLetterQuery,
  useLtrGetLetterQuery,
  useLtrGetLetterTimelineQuery,
  useLtrCreateLetterMutation,
  useLtrUpdateLetterMutation,
  useLtrDeleteLetterMutation,
  useLtrReceiveLetterMutation,
  useLtrArchiveLetterMutation,
  useLtrUnarchiveLetterMutation,
  useLtrCloseLetterMutation,
  useLtrGetLetterResponsesQuery,
  useLtrCreateResponseMutation,
  useLtrGetResponseQuery,
  useLtrSetResponseStatusMutation,
  useLtrGetComposeContextQuery,
  useLtrGetRecipientsQuery,
  useLtrGetSignaturesQuery,
  useLtrGetStampsQuery,
  useLtrGetTemplatesQuery,
  useLtrGetTemplateHtmlQuery,
} = lettersApi;

export interface ApiErrorInfo {
  status: number | string;
  code: string;
  message: string;
  details: { field: string; message: string }[];
}

const FALLBACK: ApiErrorInfo = {
  status: 'UNKNOWN',
  code: 'UNKNOWN',
  message: 'Something went wrong. Try again.',
  details: [],
};

export function getApiError(err: unknown): ApiErrorInfo {
  if (!err || typeof err !== 'object') return FALLBACK;

  if ('status' in err) {
    const e = err as FetchBaseQueryError;
    if (e.status === 'FETCH_ERROR') {
      return {
        ...FALLBACK,
        status: e.status,
        code: 'NETWORK_ERROR',
        message: 'Cannot reach the server. Check your connection and try again.',
      };
    }
    if (e.status === 'TIMEOUT_ERROR') {
      return {
        ...FALLBACK,
        status: e.status,
        code: 'TIMEOUT',
        message: 'The server took too long to answer. Try again.',
      };
    }
    const body = (e as { data?: unknown }).data as
      | {
          error?: {
            code?: string;
            message?: string;
            details?: { field?: string; message?: string }[] | Record<string, unknown>;
          };
        }
      | undefined;
    if (body?.error) {
      const rawDetails = body.error.details;
      const detailsList = Array.isArray(rawDetails) ? rawDetails : [];
      const baseMsg = body.error.message ?? FALLBACK.message;
      let combinedMsg = baseMsg;

      if (detailsList.length > 0) {
        const formatted = detailsList
          .map((d) => (d.field ? `${d.field}: ${d.message ?? ''}` : d.message ?? ''))
          .filter(Boolean)
          .join(' · ');
        if (formatted) {
          combinedMsg = baseMsg.toLowerCase().includes('validation failed')
            ? formatted
            : `${baseMsg} (${formatted})`;
        }
      } else if (rawDetails && typeof rawDetails === 'object') {
        const extra = Object.entries(rawDetails)
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
          .join(' · ');
        if (extra) combinedMsg = `${baseMsg} (${extra})`;
      }

      return {
        status: e.status,
        code: body.error.code ?? 'UNKNOWN',
        message: combinedMsg,
        details: detailsList.map((d) => ({
          field: d.field ?? '',
          message: d.message ?? '',
        })),
      };
    }
    return { ...FALLBACK, status: e.status };
  }

  if ('message' in err && typeof (err as { message: unknown }).message === 'string') {
    return { ...FALLBACK, message: (err as { message: string }).message };
  }
  return FALLBACK;
}
