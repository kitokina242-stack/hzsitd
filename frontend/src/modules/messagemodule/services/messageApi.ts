import { apiSlice } from '@/store/apiSlice';

export interface ConversationMember {
  conversation_member_id?: number;
  conversation_id?: number;
  user_id: number;
  joined_at?: string;
  left_at?: string | null;
  user?: {
    user_id: number;
    first_name: string;
    last_name: string;
    email?: string;
    phone?: string | null;
    role?: string;
    employee_number?: string;
  };
}

export interface Conversation {
  conversation_id: number;
  conversation_type: 'direct' | 'group' | 'letter';
  letter_id?: number | null;
  conversation_name?: string | null;
  created_by: number;
  created_at: string;
  is_active: boolean;
  last_message?: string;
  unread_count?: number;
  members?: ConversationMember[];
}

export interface CreateConversationRequest {
  conversation_type: 'direct' | 'group' | 'letter';
  conversation_name?: string | null;
  letter_id?: number | null;
  is_active?: boolean;
  member_ids: number[]; // Required per OpenAPI spec: User IDs to include besides the creator
}

export interface MessageAttachment {
  attachment_id: number;
  message_id?: number;
  uploaded_by?: number;
  original_filename?: string;
  filename?: string;
  storage_key?: string;
  mime_type?: string;
  file_size_bytes: number;
  uploaded_at?: string;
  url?: string;
}

export interface ChatMessage {
  message_id: number;
  conversation_id: number;
  sender_id: number;
  sender_name?: string;
  sender_role?: string;
  sender?: {
    user_id: number;
    first_name: string;
    last_name: string;
    email?: string;
  };
  message_text: string;
  sent_at: string;
  edited_at?: string | null;
  deleted_at?: string | null;
  attachment_count?: number;
  attachments?: MessageAttachment[];
}

export const messageApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getConversations: builder.query<
      { success: boolean; data: Conversation[]; meta?: any },
      { conversation_type?: string; letter_id?: number; is_active?: boolean; q?: string } | void
    >({
      query: (params) => {
        const queryParams = new URLSearchParams();
        if (params?.conversation_type) queryParams.set('conversation_type', params.conversation_type);
        if (params?.letter_id) queryParams.set('letter_id', String(params.letter_id));
        if (params?.is_active !== undefined) queryParams.set('is_active', String(params.is_active));
        if (params?.q) queryParams.set('q', params.q);
        const qs = queryParams.toString();
        return `/conversations${qs ? `?${qs}` : ''}`;
      },
      providesTags: ['Conversations'],
    }),

    getConversation: builder.query<{ success: boolean; data: Conversation }, number>({
      query: (conversationId) => `/conversations/${conversationId}`,
      providesTags: (result, error, conversationId) => [
        { type: 'Conversations', id: conversationId },
      ],
    }),

    createConversation: builder.mutation<
      { success: boolean; data: Conversation },
      CreateConversationRequest
    >({
      query: (body) => ({
        url: '/conversations',
        method: 'POST',
        body: {
          conversation_type: body.conversation_type,
          conversation_name: body.conversation_name || undefined,
          letter_id: body.letter_id || undefined,
          is_active: body.is_active ?? true,
          member_ids: body.member_ids,
        },
      }),
      invalidatesTags: ['Conversations'],
    }),

    updateConversation: builder.mutation<
      { success: boolean; data: Conversation },
      { conversation_id: number; conversation_name?: string; is_active?: boolean; conversation_type?: string }
    >({
      query: ({ conversation_id, ...body }) => ({
        url: `/conversations/${conversation_id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (result, error, { conversation_id }) => [
        { type: 'Conversations', id: conversation_id },
        'Conversations',
      ],
    }),

    getConversationMembers: builder.query<{ success: boolean; data: ConversationMember[] }, number>({
      query: (conversationId) => `/conversations/${conversationId}/members`,
      providesTags: (result, error, conversationId) => [
        { type: 'Conversations', id: `members-${conversationId}` },
      ],
    }),

    addConversationMembers: builder.mutation<
      { success: boolean; data: any },
      { conversation_id: number; user_ids: number[] }
    >({
      query: ({ conversation_id, user_ids }) => ({
        url: `/conversations/${conversation_id}/members`,
        method: 'POST',
        body: { user_ids },
      }),
      invalidatesTags: (result, error, { conversation_id }) => [
        { type: 'Conversations', id: `members-${conversation_id}` },
        'Conversations',
      ],
    }),

    removeConversationMember: builder.mutation<
      { success: boolean; message: string },
      { conversation_id: number; user_id: number }
    >({
      query: ({ conversation_id, user_id }) => ({
        url: `/conversations/${conversation_id}/members/${user_id}`,
        method: 'DELETE',
      }),
      invalidatesTags: (result, error, { conversation_id }) => [
        { type: 'Conversations', id: `members-${conversation_id}` },
        'Conversations',
      ],
    }),

    leaveConversation: builder.mutation<{ success: boolean; message: string }, number>({
      query: (conversation_id) => ({
        url: `/conversations/${conversation_id}/leave`,
        method: 'POST',
      }),
      invalidatesTags: ['Conversations'],
    }),

    getMessages: builder.query<{ success: boolean; data: ChatMessage[]; meta?: any }, number>({
      query: (conversationId) => `/conversations/${conversationId}/messages?limit=100`,
      providesTags: (result, error, conversationId) => [
        { type: 'Messages', id: conversationId },
      ],
    }),

    sendMessage: builder.mutation<
      { success: boolean; data: ChatMessage },
      { conversation_id: number; message_text: string }
    >({
      query: ({ conversation_id, message_text }) => ({
        url: `/conversations/${conversation_id}/messages`,
        method: 'POST',
        body: { message_text },
      }),
      invalidatesTags: (result, error, { conversation_id }) => [
        { type: 'Messages', id: conversation_id },
        'Conversations',
      ],
    }),

    editMessage: builder.mutation<
      { success: boolean; data: ChatMessage },
      { message_id: number; conversation_id: number; message_text: string }
    >({
      query: ({ message_id, message_text }) => ({
        url: `/messages/${message_id}`,
        method: 'PATCH',
        body: { message_text },
      }),
      invalidatesTags: (result, error, { conversation_id }) => [
        { type: 'Messages', id: conversation_id },
      ],
    }),

    deleteMessage: builder.mutation<
      { success: boolean; message: string },
      { message_id: number; conversation_id: number }
    >({
      query: ({ message_id }) => ({
        url: `/messages/${message_id}`,
        method: 'DELETE',
      }),
      invalidatesTags: (result, error, { conversation_id }) => [
        { type: 'Messages', id: conversation_id },
      ],
    }),

    getMessageAttachments: builder.query<
      { success: boolean; data: MessageAttachment[] },
      number
    >({
      query: (messageId) => `/messages/${messageId}/attachments`,
      providesTags: (_result, _error, messageId) => [
        { type: 'Messages', id: `att-${messageId}` },
      ],
    }),

    uploadMessageAttachment: builder.mutation<
      { success: boolean; data: MessageAttachment },
      { message_id: number; conversation_id: number; file: File }
    >({
      query: ({ message_id, file }) => {
        const body = new FormData();
        body.append('file', file);
        return {
          url: `/messages/${message_id}/attachments`,
          method: 'POST',
          body,
        };
      },
      invalidatesTags: (_result, _error, { message_id, conversation_id }) => [
        { type: 'Messages', id: conversation_id },
        { type: 'Messages', id: `att-${message_id}` },
        'Conversations',
      ],
    }),

    deleteMessageAttachment: builder.mutation<
      { success: boolean; message?: string },
      { attachment_id: number; message_id: number; conversation_id: number }
    >({
      query: ({ attachment_id }) => ({
        url: `/message-attachments/${attachment_id}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, { message_id, conversation_id }) => [
        { type: 'Messages', id: conversation_id },
        { type: 'Messages', id: `att-${message_id}` },
      ],
    }),

    getNotifications: builder.query<
      {
        success: boolean;
        data: Array<{
          notification_id: number;
          user_id: number;
          notification_type: string;
          title: string;
          message: string;
          is_read: boolean;
          created_at: string;
          related_entity_id?: string | number | null;
        }>;
      },
      void
    >({
      query: () => '/notifications?limit=20',
      providesTags: ['Notifications'],
    }),

    getUnreadNotificationsCount: builder.query<{ success: boolean; data: { unread: number } }, void>({
      query: () => '/notifications/unread-count',
      providesTags: ['Notifications'],
    }),

    markNotificationRead: builder.mutation<{ success: boolean }, number>({
      query: (notificationId) => ({
        url: `/notifications/${notificationId}/read`,
        method: 'POST',
      }),
      invalidatesTags: ['Notifications'],
    }),

    markAllNotificationsRead: builder.mutation<{ success: boolean }, void>({
      query: () => ({
        url: '/notifications/read-all',
        method: 'POST',
      }),
      invalidatesTags: ['Notifications'],
    }),
  }),
});

export const {
  useGetConversationsQuery,
  useGetConversationQuery,
  useCreateConversationMutation,
  useUpdateConversationMutation,
  useGetConversationMembersQuery,
  useAddConversationMembersMutation,
  useRemoveConversationMemberMutation,
  useLeaveConversationMutation,
  useGetMessagesQuery,
  useSendMessageMutation,
  useEditMessageMutation,
  useDeleteMessageMutation,
  useGetMessageAttachmentsQuery,
  useLazyGetMessageAttachmentsQuery,
  useUploadMessageAttachmentMutation,
  useDeleteMessageAttachmentMutation,
  useGetNotificationsQuery,
  useGetUnreadNotificationsCountQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} = messageApi;
