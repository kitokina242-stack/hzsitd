import { apiSlice } from '@/store/apiSlice';

export interface Stamp {
  stamp_id: number;
  stamp_name: string;
  stamp_image_url?: string;
  directory_id: number | null;
  directory_name?: string;
  uploaded_by?: number | null;
  is_active: boolean;
  created_at?: string;
}

export interface Signature {
  signature_id: number;
  signed_by: number;
  signer_name?: string;
  signature_type: 'handwritten_image' | 'digital_certificate' | 'typed' | string;
  signature_reference: string | null;
  signature_image_url?: string | null;
  signed_at?: string;
  is_active: boolean;
}

export interface LetterTemplate {
  template_id: number;
  template_name: string;
  description: string | null;
  template_storage_key?: string | null;
  created_by?: number;
  directory_id?: number | null;
  directory_name?: string;
  is_active: boolean;
  created_at?: string;
}

export interface Role {
  role_id: number;
  role_name: string;
  description: string;
  permissions?: Permission[];
}

export interface Permission {
  permission_id: number;
  permission_code: string;
  permission_name: string;
  description?: string;
}

export const securityAssetsApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    // Stamps
    getStamps: builder.query<{ success: boolean; data: Stamp[] }, void>({
      query: () => '/stamps?limit=100',
      transformResponse: (response: any) => {
        const raw = Array.isArray(response)
          ? response
          : Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.stamps)
          ? response.stamps
          : [];
        return {
          success: response?.success ?? true,
          data: raw.map((s: any) => ({
            ...s,
            stamp_id: s.stamp_id ?? s.id,
            stamp_name: s.stamp_name || s.name || 'Official Stamp',
            is_active: s.is_active !== false,
          })),
        };
      },
      providesTags: ['Stamps', 'Stamp'],
    }),

    getStampById: builder.query<{ success: boolean; data: Stamp }, number>({
      query: (stampId) => `/stamps/${stampId}`,
      transformResponse: (response: any) => ({
        success: response?.success ?? true,
        data: response?.data ?? response,
      }),
      providesTags: (_res, _err, id) => [{ type: 'Stamps', id }],
    }),

    createStamp: builder.mutation<
      { success: boolean; data: Stamp },
      { stamp_name: string; stamp_image_url: string; directory_id?: number | null; is_active?: boolean }
    >({
      query: (body) => ({
        url: '/stamps',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Stamps', 'Stamp'],
    }),

    updateStamp: builder.mutation<
      { success: boolean; data: Stamp },
      { stamp_id: number; body: { stamp_name?: string; stamp_image_url?: string; directory_id?: number | null; is_active?: boolean } }
    >({
      query: ({ stamp_id, body }) => ({
        url: `/stamps/${stamp_id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (_res, _err, { stamp_id }) => [
        'Stamps',
        'Stamp',
        { type: 'Stamps', id: stamp_id },
      ],
    }),

    deleteStamp: builder.mutation<{ success: boolean; message?: string }, number>({
      query: (stamp_id) => ({
        url: `/stamps/${stamp_id}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_res, _err, stamp_id) => [
        'Stamps',
        'Stamp',
        { type: 'Stamps', id: stamp_id },
      ],
    }),

    uploadStampImage: builder.mutation<
      { success: boolean; data: Stamp },
      { stamp_id: number; file: File }
    >({
      query: ({ stamp_id, file }) => {
        const body = new FormData();
        body.append('file', file);
        return {
          url: `/stamps/${stamp_id}/image`,
          method: 'POST',
          body,
        };
      },
      invalidatesTags: (_res, _err, { stamp_id }) => [
        'Stamps',
        'Stamp',
        { type: 'Stamps', id: stamp_id },
      ],
    }),

    // Signatures
    getSignatures: builder.query<{ success: boolean; data: Signature[] }, void>({
      query: () => '/signatures?limit=100',
      transformResponse: (response: any) => {
        const raw = Array.isArray(response)
          ? response
          : Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.signatures)
          ? response.signatures
          : [];
        return {
          success: response?.success ?? true,
          data: raw.map((sig: any) => ({
            ...sig,
            signature_id: sig.signature_id ?? sig.id,
            signature_type: sig.signature_type || 'digital_certificate',
            is_active: sig.is_active !== false,
          })),
        };
      },
      providesTags: ['Signatures'],
    }),

    getSignaturesByUser: builder.query<{ success: boolean; data: Signature[] }, number>({
      query: (userId) => `/signatures?signed_by=${userId}&limit=100`,
      transformResponse: (response: any) => {
        const raw = Array.isArray(response)
          ? response
          : Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.signatures)
          ? response.signatures
          : [];
        return {
          success: response?.success ?? true,
          data: raw.map((sig: any) => ({
            ...sig,
            signature_id: sig.signature_id ?? sig.id,
            signature_type: sig.signature_type || 'digital_certificate',
            is_active: sig.is_active !== false,
          })),
        };
      },
      providesTags: (_res, _err, userId) => ['Signatures', { type: 'Signatures', id: `user-${userId}` }],
    }),

    getSignatureById: builder.query<{ success: boolean; data: Signature }, number>({
      query: (signatureId) => `/signatures/${signatureId}`,
      transformResponse: (response: any) => ({
        success: response?.success ?? true,
        data: response?.data ?? response,
      }),
      providesTags: (_res, _err, id) => [{ type: 'Signatures', id }],
    }),

    createSignature: builder.mutation<
      { success: boolean; data: Signature },
      { signature_type: string; signature_reference?: string | null; signature_image_url?: string | null }
    >({
      query: (body) => ({
        url: '/signatures',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Signatures'],
    }),

    updateSignature: builder.mutation<
      { success: boolean; data: Signature },
      { signature_id: number; is_active: boolean }
    >({
      query: ({ signature_id, is_active }) => ({
        url: `/signatures/${signature_id}`,
        method: 'PATCH',
        body: { is_active },
      }),
      invalidatesTags: ['Signatures'],
    }),

    uploadSignatureImage: builder.mutation<
      { success: boolean; data: Signature },
      { signature_id: number; file: File }
    >({
      query: ({ signature_id, file }) => {
        const body = new FormData();
        body.append('file', file);
        return {
          url: `/signatures/${signature_id}/image`,
          method: 'POST',
          body,
        };
      },
      invalidatesTags: ['Signatures'],
    }),

    // Templates
    getTemplates: builder.query<{ success: boolean; data: LetterTemplate[] }, void>({
      query: () => '/templates?limit=100',
      transformResponse: (response: any) => {
        const raw = Array.isArray(response)
          ? response
          : Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.templates)
          ? response.templates
          : [];
        return {
          success: response?.success ?? true,
          data: raw.map((t: any) => ({
            ...t,
            template_id: t.template_id ?? t.id,
            template_name: t.template_name || t.name || 'Official Letterhead Template',
            is_active: t.is_active !== false,
          })),
        };
      },
      providesTags: ['Templates'],
    }),

    getTemplateById: builder.query<{ success: boolean; data: LetterTemplate }, number>({
      query: (templateId) => `/templates/${templateId}`,
      transformResponse: (response: any) => ({
        success: response?.success ?? true,
        data: response?.data ?? response,
      }),
      providesTags: (_res, _err, id) => [{ type: 'Templates', id }],
    }),

    createTemplate: builder.mutation<
      { success: boolean; data: LetterTemplate },
      { template_name: string; description?: string | null; directory_id?: number | null; is_active?: boolean }
    >({
      query: (body) => ({
        url: '/templates',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Templates'],
    }),

    updateTemplate: builder.mutation<
      { success: boolean; data: LetterTemplate },
      { template_id: number; body: { template_name?: string; description?: string | null; directory_id?: number | null; is_active?: boolean } }
    >({
      query: ({ template_id, body }) => ({
        url: `/templates/${template_id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Templates'],
    }),

    deleteTemplate: builder.mutation<{ success: boolean; message?: string }, number>({
      query: (template_id) => ({
        url: `/templates/${template_id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Templates'],
    }),

    uploadTemplateFile: builder.mutation<
      { success: boolean; data: LetterTemplate },
      { template_id: number; file: File }
    >({
      query: ({ template_id, file }) => {
        const body = new FormData();
        body.append('file', file);
        return {
          url: `/templates/${template_id}/file`,
          method: 'POST',
          body,
        };
      },
      invalidatesTags: ['Templates'],
    }),

    // Roles & Permissions
    getRoles: builder.query<{ success: boolean; data: Role[] }, void>({
      query: () => '/roles',
      providesTags: ['Roles'],
    }),
    createRole: builder.mutation<
      { success: boolean; data: Role },
      { role_name: string; description?: string | null }
    >({
      query: (body) => ({
        url: '/roles',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Roles'],
    }),
    updateRole: builder.mutation<
      { success: boolean; data: Role },
      { role_id: number; role_name?: string; description?: string | null }
    >({
      query: ({ role_id, ...body }) => ({
        url: `/roles/${role_id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (_res, _err, { role_id }) => ['Roles', { type: 'Roles', id: role_id }],
    }),
    deleteRole: builder.mutation<{ success: boolean; message?: string }, number>({
      query: (role_id) => ({
        url: `/roles/${role_id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Roles'],
    }),
    getRolePermissions: builder.query<{ success: boolean; data: Permission[] }, number>({
      query: (roleId) => `/roles/${roleId}/permissions`,
      providesTags: (_res, _err, roleId) => [{ type: 'Roles', id: roleId }, 'Permissions'],
    }),
    getPermissions: builder.query<{ success: boolean; data: Permission[] }, void>({
      query: () => '/permissions?limit=100',
      providesTags: ['Permissions'],
    }),
    createPermission: builder.mutation<
      { success: boolean; data: Permission },
      { permission_code: string; permission_name: string; description?: string | null }
    >({
      query: (body) => ({
        url: '/permissions',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Permissions'],
    }),
    updatePermission: builder.mutation<
      { success: boolean; data: Permission },
      { permission_id: number; permission_name?: string; description?: string | null }
    >({
      query: ({ permission_id, ...body }) => ({
        url: `/permissions/${permission_id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Permissions', 'Roles'],
    }),
    deletePermission: builder.mutation<{ success: boolean; message?: string }, number>({
      query: (permission_id) => ({
        url: `/permissions/${permission_id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Permissions', 'Roles'],
    }),
    replaceRolePermissions: builder.mutation<
      { success: boolean; message?: string; data?: Permission[] },
      { role_id: number; permission_ids: number[] }
    >({
      query: ({ role_id, permission_ids }) => ({
        url: `/roles/${role_id}/permissions`,
        method: 'PUT',
        body: { permission_ids },
      }),
      invalidatesTags: (_res, _err, { role_id }) => ['Roles', { type: 'Roles', id: role_id }, 'Permissions'],
    }),
    assignRolePermission: builder.mutation<
      { success: boolean; message: string },
      { role_id: number; permission_id: number }
    >({
      query: ({ role_id, permission_id }) => ({
        url: `/roles/${role_id}/permissions`,
        method: 'POST',
        body: { permission_id },
      }),
      invalidatesTags: (_res, _err, { role_id }) => ['Roles', { type: 'Roles', id: role_id }, 'Permissions'],
    }),
    revokeRolePermission: builder.mutation<
      { success: boolean; message: string },
      { role_id: number; permission_id: number }
    >({
      query: ({ role_id, permission_id }) => ({
        url: `/roles/${role_id}/permissions/${permission_id}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_res, _err, { role_id }) => ['Roles', { type: 'Roles', id: role_id }, 'Permissions'],
    }),
  }),
});

export const {
  useGetStampsQuery,
  useGetStampByIdQuery,
  useCreateStampMutation,
  useUpdateStampMutation,
  useDeleteStampMutation,
  useUploadStampImageMutation,
  useGetSignaturesQuery,
  useGetSignaturesByUserQuery,
  useGetSignatureByIdQuery,
  useCreateSignatureMutation,
  useUpdateSignatureMutation,
  useUploadSignatureImageMutation,
  useGetTemplatesQuery,
  useGetTemplateByIdQuery,
  useCreateTemplateMutation,
  useUpdateTemplateMutation,
  useDeleteTemplateMutation,
  useUploadTemplateFileMutation,
  useGetRolesQuery,
  useCreateRoleMutation,
  useUpdateRoleMutation,
  useDeleteRoleMutation,
  useGetRolePermissionsQuery,
  useGetPermissionsQuery,
  useCreatePermissionMutation,
  useUpdatePermissionMutation,
  useDeletePermissionMutation,
  useReplaceRolePermissionsMutation,
  useAssignRolePermissionMutation,
  useRevokeRolePermissionMutation,
} = securityAssetsApi;
