import { apiSlice } from '@/store/apiSlice';
import { User, UserRole, AccountStatus } from '@/types/auth';

export interface CreateAdminUserRequest {
  employee_number?: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  password: string;
  account_status?: AccountStatus;
  initial_role_id?: number;
  initial_directory_id?: number;
}

export interface Role {
  role_id: number;
  role_name: string;
  description?: string;
}

export interface RoleAssignmentRecord {
  assignment_id: number;
  user_id: number;
  role_id: number;
  directory_id: number;
  assigned_by?: number;
  assigned_at?: string;
  is_active: boolean;
}

export const userManagementApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getAdminUsersList: builder.query<{ success: boolean; data: any[] }, { q?: string; account_status?: string; directory_id?: number } | void>({
      query: (params) => {
        const q = new URLSearchParams();
        if (params?.q) q.set('q', params.q);
        if (params?.account_status) q.set('account_status', params.account_status);
        if (params?.directory_id) q.set('directory_id', String(params.directory_id));
        return `/users?${q.toString()}`;
      },
      providesTags: ['Users'],
    }),

    createAdminUser: builder.mutation<{ success: boolean; data: any }, CreateAdminUserRequest>({
      query: (body) => {
        const payload: Record<string, any> = {
          first_name: body.first_name.trim(),
          last_name: body.last_name.trim(),
          email: body.email.trim(),
          password: body.password,
        };

        if (body.employee_number?.trim()) {
          payload.employee_number = body.employee_number.trim();
        }
        if (body.phone?.trim()) {
          payload.phone = body.phone.trim();
        }

        if (body.initial_role_id && body.initial_directory_id) {
          payload.role_assignments = [
            {
              role_id: Number(body.initial_role_id),
              directory_id: Number(body.initial_directory_id),
            },
          ];
        }

        return {
          url: '/users',
          method: 'POST',
          body: payload,
        };
      },
      invalidatesTags: ['Users'],
    }),

    updateAdminUser: builder.mutation<{ success: boolean; data: any }, { id: number; data: Partial<CreateAdminUserRequest> }>({
      query: ({ id, data }) => ({
        url: `/users/${id}`,
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: ['Users'],
    }),

    setUserStatus: builder.mutation<{ success: boolean; data: any }, { user_id: number; account_status: AccountStatus }>({
      query: ({ user_id, account_status }) => ({
        url: `/users/${user_id}/status`,
        method: 'POST',
        body: { account_status },
      }),
      invalidatesTags: ['Users'],
    }),

    resetUserPasswordByAdmin: builder.mutation<{ success: boolean; message: string }, { user_id: number; new_password: string }>({
      query: ({ user_id, new_password }) => ({
        url: `/users/${user_id}/reset-password`,
        method: 'POST',
        body: { new_password },
      }),
    }),

    getRolesList: builder.query<{ success: boolean; data: Role[] }, void>({
      query: () => '/roles',
      providesTags: ['Roles'],
    }),

    getRoleAssignments: builder.query<
      {
        success: boolean;
        data: RoleAssignmentRecord[];
      },
      { user_id?: number; role_id?: number; directory_id?: number; is_active?: boolean } | void
    >({
      query: (params) => {
        const q = new URLSearchParams({ limit: '200' });
        if (params?.user_id) q.set('user_id', String(params.user_id));
        if (params?.role_id) q.set('role_id', String(params.role_id));
        if (params?.directory_id) q.set('directory_id', String(params.directory_id));
        if (params?.is_active !== undefined) q.set('is_active', String(params.is_active));
        return `/role-assignments?${q.toString()}`;
      },
      providesTags: ['Users', 'Roles'],
    }),

    getUserRoleAssignments: builder.query<{ success: boolean; data: RoleAssignmentRecord[] }, number>({
      query: (userId) => `/users/${userId}/role-assignments`,
      providesTags: (_res, _err, userId) => ['Users', 'Roles', { type: 'Users', id: `ra-${userId}` }],
    }),

    createRoleAssignment: builder.mutation<
      { success: boolean; data: RoleAssignmentRecord },
      { user_id: number; role_id: number; directory_id: number; is_active?: boolean }
    >({
      query: (body) => ({
        url: '/role-assignments',
        method: 'POST',
        body: {
          user_id: Number(body.user_id),
          role_id: Number(body.role_id),
          directory_id: Number(body.directory_id),
          is_active: body.is_active ?? true,
        },
      }),
      invalidatesTags: (_res, _err, { user_id }) => [
        'Users',
        'Roles',
        'Me',
        { type: 'Users', id: `ra-${user_id}` },
      ],
    }),

    updateRoleAssignment: builder.mutation<
      { success: boolean; data: RoleAssignmentRecord },
      { assignment_id: number; role_id?: number; directory_id?: number; is_active?: boolean }
    >({
      query: ({ assignment_id, ...body }) => ({
        url: `/role-assignments/${assignment_id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Users', 'Roles', 'Me'],
    }),

    deactivateRoleAssignment: builder.mutation<
      { success: boolean; message?: string; data?: RoleAssignmentRecord },
      number
    >({
      query: (assignment_id) => ({
        url: `/role-assignments/${assignment_id}/deactivate`,
        method: 'POST',
      }),
      invalidatesTags: ['Users', 'Roles', 'Me'],
    }),
  }),
});

export const {
  useGetAdminUsersListQuery,
  useCreateAdminUserMutation,
  useUpdateAdminUserMutation,
  useSetUserStatusMutation,
  useResetUserPasswordByAdminMutation,
  useGetRolesListQuery,
  useGetRoleAssignmentsQuery,
  useGetUserRoleAssignmentsQuery,
  useCreateRoleAssignmentMutation,
  useUpdateRoleAssignmentMutation,
  useDeactivateRoleAssignmentMutation,
} = userManagementApi;
