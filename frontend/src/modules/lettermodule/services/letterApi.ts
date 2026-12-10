import { apiSlice } from '@/store/apiSlice';
import { Letter, LetterTimeline, LetterComment, DashboardStats, LetterAttachment } from '@/types/letter';

export interface GetLettersParams {
  tab?: 'all' | 'inbox' | 'sent' | 'drafts' | 'archived';
  status?: string;
  priority?: string;
  direction?: string;
  search?: string;
  owning_directory_id?: number;
  received_directory_id?: number;
  page?: number;
  limit?: number;
}

export interface LetterDetailResponse {
  success: boolean;
  letter: Letter;
  data?: any;
  timeline: LetterTimeline[];
  comments: LetterComment[];
  attachments: LetterAttachment[];
}

export type WorkflowAction =
  | 'submit_to_lead'
  | 'approve_to_head'
  | 'return_for_revision'
  | 'endorse_and_seal'
  | 'endorse_and_sign'
  | 'assign_to_directory'
  | 'delegate_to_officer'
  | 'archive'
  | 'receive'
  | 'close';

export interface ExecuteActionPayload {
  id: number;
  action: WorkflowAction;
  notes?: string;
  recipient_directory_id?: number;
  assigned_officer_id?: number;
  signature_type?: 'PROFILE' | 'DRAWN' | 'UPLOADED';
  custom_signature?: string;
}

const mapBackendStatus = (status: string): Letter['status'] => {
  switch ((status || '').toLowerCase()) {
    case 'send':
      return 'Dispatched';
    case 'received':
      return 'Received';
    case 'responded':
    case 'closed':
      return 'Completed';
    case 'archived':
      return 'Archived';
    default:
      return (status as Letter['status']) || 'Dispatched';
  }
};

export const getLetterDisplayStatus = (
  letter: Pick<Letter, 'status' | 'api_status' | 'direction' | 'created_by' | 'received_by' | 'assigned_officer_id'>,
  currentUserId?: number | null,
  viewerContext: 'inbox' | 'sent' | 'all' = 'all'
): Letter['status'] => {
  const api = (letter.api_status || '').toLowerCase();
  const recipientId = letter.received_by ?? letter.assigned_officer_id;
  const isRecipientView =
    viewerContext === 'inbox' ||
    (viewerContext !== 'sent' &&
      ((Boolean(currentUserId) &&
        Boolean(recipientId) &&
        Number(recipientId) === Number(currentUserId) &&
        Number(letter.created_by) !== Number(currentUserId)) ||
        letter.direction === 'INCOMING'));

  if (isRecipientView) {
    if (api === 'send') return 'Pending Receipt';
    if (api === 'received') return 'Received';
    if (api === 'responded' || api === 'closed') return 'Completed';
    if (api === 'archived') return 'Archived';
  }
  return letter.status;
};

export const normalizeBackendLetter = (raw: any): Letter => {
  const id = Number(raw?.id ?? raw?.letter_id ?? 0);
  const tracking = raw?.reference_no || raw?.tracking_number || `LTR-${id}`;
  const letterType = String(raw?.letter_type || 'internal_outbox');
  const direction: Letter['direction'] =
    raw?.direction || (letterType.includes('inbox') ? 'INCOMING' : 'OUTGOING');
  const rawFiles = Array.isArray(raw?.files) ? raw.files : [];
  const rawAttachments = Array.isArray(raw?.attachments) ? raw.attachments : [];

  const normalizedAttachments: LetterAttachment[] = rawAttachments.map((a: any, idx: number) => ({
    id: a.id ?? a.attachment_id ?? idx + 1,
    letter_id: id,
    filename: a.filename || a.original_filename || a.original_name || a.file_name || `attachment-${idx + 1}`,
    original_name: a.original_name || a.original_filename || a.file_name || a.filename || `Attachment ${idx + 1}`,
    mime_type: a.mime_type || 'application/octet-stream',
    file_size: Number(a.file_size ?? a.file_size_bytes ?? 0),
    file_path: a.file_path || a.url || a.file_url || '',
    created_at: a.created_at,
  }));

  return {
    ...raw,
    id,
    letter_id: raw?.letter_id ?? id,
    reference_no: tracking,
    tracking_number: raw?.tracking_number || tracking,
    direction,
    subject: raw?.subject || 'Untitled Correspondence',
    body: raw?.body || raw?.letter_content || raw?.description || '',
    priority: (raw?.priority as Letter['priority']) || 'Routine',
    letter_type: letterType,
    sender_id: raw?.sender_id ?? raw?.created_by ?? raw?.sender?.user_id,
    sender_name: raw?.sender_name || raw?.sender?.full_name,
    sender_directory_id: raw?.sender_directory_id ?? raw?.owning_directory_id ?? raw?.sender?.directory_id,
    sender_dir_name: raw?.sender_dir_name || raw?.sender?.directory_name,
    recipient_directory_id: raw?.recipient_directory_id ?? raw?.received_directory_id ?? raw?.recipient?.directory_id,
    recipient_dir_name: raw?.recipient_dir_name || raw?.recipient?.directory_name,
    assigned_officer_id: raw?.assigned_officer_id ?? raw?.received_by ?? raw?.recipient?.user_id,
    assigned_officer_name: raw?.assigned_officer_name || raw?.recipient?.full_name,
    status: mapBackendStatus(raw?.status),
    api_status: raw?.status,
    approval_stage: raw?.approval_stage || 'Completed',
    has_pdf:
      raw?.has_pdf ??
      (rawFiles.some((f: any) => String(f.mime_type || '').includes('pdf') || String(f.original_filename || f.url || '').toLowerCase().endsWith('.pdf')) ||
        normalizedAttachments.some((a) => a.mime_type.includes('pdf'))),
    attachment_count: raw?.attachment_count ?? rawFiles.length + normalizedAttachments.length,
    attachments: normalizedAttachments,
    files: rawFiles,
  };
};

export const letterApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getStats: builder.query<{ success: boolean; stats: DashboardStats }, void>({
      query: () => '/letters/stats',
      providesTags: ['Stats'],
    }),

    getLetters: builder.query<{ success: boolean; count: number; letters: Letter[]; data?: Letter[] }, GetLettersParams | void>({
      query: (params) => {
        const queryParams = new URLSearchParams();
        if (params?.tab && params.tab !== 'all') queryParams.set('tab', params.tab);
        if (params?.status) queryParams.set('status', params.status);
        if (params?.priority) queryParams.set('priority', params.priority);
        if (params?.direction) queryParams.set('direction', params.direction);
        if (params?.search) queryParams.set('q', params.search);
        if (params?.owning_directory_id) {
          queryParams.set('owning_directory_id', String(params.owning_directory_id));
        }
        if (params?.received_directory_id) {
          queryParams.set('received_directory_id', String(params.received_directory_id));
        }
        if (params?.page) queryParams.set('page', String(params.page));
        if (params?.limit) queryParams.set('limit', String(params.limit));
        const qs = queryParams.toString();
        return qs ? `/letters?${qs}` : '/letters';
      },
      transformResponse: (response: any) => {
        const raw = Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.letters)
          ? response.letters
          : Array.isArray(response)
          ? response
          : [];
        const normalized = raw.map(normalizeBackendLetter);
        return {
          success: response?.success ?? true,
          count: response?.meta?.total ?? response?.count ?? normalized.length,
          letters: normalized,
          data: normalized,
        };
      },
      providesTags: ['Letters'],
    }),

    getInboxLetters: builder.query<{ success: boolean; data: Letter[] }, { page?: number; limit?: number } | void>({
      query: (params) => {
        const q = new URLSearchParams();
        if (params?.page) q.set('page', String(params.page));
        if (params?.limit) q.set('limit', String(params.limit));
        return `/letters/inbox?${q.toString()}`;
      },
      transformResponse: (response: any) => {
        const raw = Array.isArray(response?.data) ? response.data : [];
        return { success: response?.success ?? true, data: raw.map(normalizeBackendLetter) };
      },
      providesTags: ['Letters'],
    }),

    getOutboxLetters: builder.query<{ success: boolean; data: Letter[] }, { page?: number; limit?: number } | void>({
      query: (params) => {
        const q = new URLSearchParams();
        if (params?.page) q.set('page', String(params.page));
        if (params?.limit) q.set('limit', String(params.limit));
        return `/letters/outbox?${q.toString()}`;
      },
      transformResponse: (response: any) => {
        const raw = Array.isArray(response?.data) ? response.data : [];
        return { success: response?.success ?? true, data: raw.map(normalizeBackendLetter) };
      },
      providesTags: ['Letters'],
    }),

    getLetterById: builder.query<LetterDetailResponse, number>({
      query: (id) => `/letters/${id}`,
      transformResponse: (response: any): LetterDetailResponse => {
        const raw = response?.letter ?? response?.data ?? response;
        const letter = normalizeBackendLetter(raw);
        return {
          success: response?.success ?? true,
          letter,
          data: raw,
          timeline: Array.isArray(response?.timeline) ? response.timeline : [],
          comments: Array.isArray(response?.comments) ? response.comments : [],
          attachments: letter.attachments || [],
        };
      },
      providesTags: (_result, _error, id) => [{ type: 'Letter', id }],
    }),

    getLetterTimeline: builder.query<{ success: boolean; data: any[] }, number>({
      query: (id) => `/letters/${id}/timeline`,
      providesTags: (_result, _error, id) => [{ type: 'Letter', id }],
    }),

    trackLetter: builder.query<{ success: boolean; data: any }, string>({
      query: (trackingNumber) => `/letters/track/${trackingNumber}`,
    }),

    createLetter: builder.mutation<
      { success: boolean; letter_id?: number; tracking_number?: string; reference_no?: string; data?: any },
      FormData | (Omit<Partial<Letter>, 'attachments'> & {
        is_draft?: boolean;
        source_type?: string;
        letter_type?: string;
        letter_condition?: string;
        owning_directory_id?: number;
        received_directory_id?: number;
        received_by?: number;
        signature_id?: number;
        stamp_id?: number | null;
        letter_date?: string;
        response_due_at?: string;
        attachments?: Array<{
          filename: string;
          original_name: string;
          mime_type: string;
          file_size: number;
          url?: string;
          file_path?: string;
        }>;
      })
    >({
      query: (body) => ({
        url: '/letters',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Letters', { type: 'Letter', id: 'LIST' }, 'Stats', 'Notifications', 'Audit'],
    }),

    receiveLetter: builder.mutation<{ success: boolean; message: string; data?: any }, number>({
      query: (letterId) => ({
        url: `/letters/${letterId}/receive`,
        method: 'POST',
      }),
      invalidatesTags: (_result, _error, id) => [
        'Letters',
        { type: 'Letter', id: 'LIST' },
        'Stats',
        'Notifications',
        'Audit',
        { type: 'Letter', id },
      ],
    }),

    archiveLetter: builder.mutation<{ success: boolean; message: string; data?: any }, number>({
      query: (letterId) => ({
        url: `/letters/${letterId}/archive`,
        method: 'POST',
      }),
      invalidatesTags: (_result, _error, id) => [
        'Letters',
        { type: 'Letter', id: 'LIST' },
        'Stats',
        'Audit',
        { type: 'Letter', id },
      ],
    }),

    closeLetter: builder.mutation<{ success: boolean; message: string; data?: any }, number>({
      query: (letterId) => ({
        url: `/letters/${letterId}/close`,
        method: 'POST',
      }),
      invalidatesTags: (_result, _error, id) => [
        'Letters',
        { type: 'Letter', id: 'LIST' },
        'Stats',
        'Notifications',
        'Audit',
        { type: 'Letter', id },
      ],
    }),

    uploadFile: builder.mutation<
      { success: boolean; file: { filename: string; original_name: string; mime_type: string; file_size: number; url: string } },
      FormData
    >({
      query: (formData) => ({
        url: '/upload',
        method: 'POST',
        body: formData,
      }),
    }),

    attachFilesToLetter: builder.mutation<
      { success: boolean; message: string; attachments: LetterAttachment[] },
      { id: number; formData: FormData }
    >({
      query: ({ id, formData }) => ({
        url: `/letters/${id}/attachments`,
        method: 'POST',
        body: formData,
      }),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'Letter', id }, 'Audit'],
    }),

    executeLetterAction: builder.mutation<{ success: boolean; message: string }, ExecuteActionPayload>({
      query: (body) => ({
        url: `/letters/${body.id}/action`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        'Letters',
        'Stats',
        'Audit',
        { type: 'Letter', id },
      ],
    }),

    addLetterComment: builder.mutation<{ success: boolean; message: string }, { id: number; comment_text: string; comment_type?: string }>({
      query: ({ id, ...body }) => ({
        url: `/letters/${id}/comments`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'Letter', id }],
    }),
  }),
});

export const {
  useGetStatsQuery,
  useGetLettersQuery,
  useGetInboxLettersQuery,
  useGetOutboxLettersQuery,
  useGetLetterByIdQuery,
  useGetLetterTimelineQuery,
  useTrackLetterQuery,
  useCreateLetterMutation,
  useReceiveLetterMutation,
  useArchiveLetterMutation,
  useCloseLetterMutation,
  useUploadFileMutation,
  useAttachFilesToLetterMutation,
  useExecuteLetterActionMutation,
  useAddLetterCommentMutation,
} = letterApi;
