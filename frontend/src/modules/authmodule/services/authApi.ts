import { apiSlice } from '@/store/apiSlice';
import { setCredentials, setUser, logout, type LoginUserPayload } from '@/modules/authmodule/features/authSlice';
import { User, Directory, UserRole } from '@/types/auth';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  data: {
    access_token: string;
    refresh_token: string;
    token_type: string;
    expires_in: number;
    user?: LoginUserPayload;
  };
}

export interface RegisterRequest {
  employee_number?: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  password: string;
}

export interface RegisterResponse {
  success: boolean;
  data: {
    user_id: number;
    employee_number?: string;
    first_name: string;
    last_name: string;
    email: string;
    phone?: string;
    account_status: 'pending' | 'active' | 'suspended' | 'deactivated';
    created_at: string;
  };
}

export interface MeResponse {
  success: boolean;
  data: {
    user: {
      user_id: number;
      employee_number?: string;
      first_name: string;
      last_name: string;
      email: string;
      phone?: string;
      account_status: string;
      created_at: string;
    };
    role_assignments: Array<{
      role_id: number;
      directory_id: number;
      role_name?: string;
      directory_name?: string;
    }>;
    permissions: string[];
  };
}

export interface UpdateProfileRequest {
  first_name?: string;
  last_name?: string;
  phone?: string;
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

const meToLoginUser = (me: MeResponse['data']): LoginUserPayload => {
  const a = me.role_assignments?.[0];
  return {
    user_id: me.user.user_id,
    first_name: me.user.first_name,
    last_name: me.user.last_name,
    email: me.user.email,
    role_id: a?.role_id ?? null,
    role_name: a?.role_name ?? null,
    directory_id: a?.directory_id ?? null,
    directory_name: a?.directory_name ?? null,
  };
};

export const authApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    login: builder.mutation<LoginResponse, LoginRequest>({
      async queryFn(credentials, api, _extraOptions, baseQuery) {
        const res = await baseQuery({ url: '/auth/login', method: 'POST', body: credentials });
        if (res.error) return { error: res.error as any };

        const body = res.data as LoginResponse;
        const { access_token, refresh_token } = body.data;

        // Dispatch tokens BEFORE calling /auth/me so Authorization header is attached
        api.dispatch(
          setCredentials({
            accessToken: access_token,
            refreshToken: refresh_token,
            user: body.data.user,
          })
        );

        const meRes = await baseQuery({ url: '/auth/me' });
        if (meRes.error) {
          if (!body.data.user) {
            api.dispatch(logout());
            return {
              error: {
                status: 'CUSTOM_ERROR',
                error: 'PROFILE_LOAD_FAILED',
                data: { error: { message: 'Signed in, but your profile could not be loaded. Please try again.' } },
              } as any,
            };
          }
        } else {
          const me = (meRes.data as MeResponse).data;
          if (!body.data.user) {
            api.dispatch(
              setCredentials({
                accessToken: access_token,
                refreshToken: refresh_token,
                user: meToLoginUser(me),
              })
            );
          }
          api.dispatch(
            setUser({
              phone: me.user.phone,
              employee_number: me.user.employee_number,
              account_status: me.user.account_status as any,
              role_assignments: me.role_assignments,
              permissions: me.permissions,
            })
          );
        }

        return { data: body };
      },
      invalidatesTags: [
        'Users',
        'Stats',
        'Letters',
        'Letter',
        'Me',
        'Signatures',
        'Stamps',
        'Stamp',
        'Templates',
        'Directories',
        'Conversations',
        'Messages',
        'Notifications',
        'Audit',
      ],
    }),

    register: builder.mutation<RegisterResponse, RegisterRequest>({
      query: (userData) => ({
        url: '/auth/register',
        method: 'POST',
        body: userData,
      }),
      invalidatesTags: ['Users'],
    }),

    getMe: builder.query<MeResponse, void>({
      query: () => '/auth/me',
      providesTags: ['Users', 'Me'],
      async onQueryStarted(_, { dispatch, getState, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const me = data.data;
          const { auth } = getState() as unknown as {
            auth: { user: unknown; token: string | null; refreshToken: string | null };
          };
          if (!auth.user && auth.token) {
            dispatch(
              setCredentials({
                accessToken: auth.token,
                refreshToken: auth.refreshToken ?? undefined,
                user: meToLoginUser(me),
              })
            );
          }
          dispatch(
            setUser({
              first_name: me.user.first_name,
              last_name: me.user.last_name,
              phone: me.user.phone,
              employee_number: me.user.employee_number,
              account_status: me.user.account_status as any,
              role_assignments: me.role_assignments,
              permissions: me.permissions,
            })
          );
        } catch {
          // Handled by baseQueryWithReauth
        }
      },
    }),

    updateMe: builder.mutation<{ success: boolean; data: any }, UpdateProfileRequest>({
      query: (profileData) => ({
        url: '/auth/me',
        method: 'PATCH',
        body: profileData,
      }),
      invalidatesTags: ['Users'],
    }),

    changePassword: builder.mutation<{ success: boolean; message: string }, ChangePasswordRequest>({
      query: (passwords) => ({
        url: '/auth/change-password',
        method: 'POST',
        body: passwords,
      }),
    }),

    refreshToken: builder.mutation<LoginResponse, { refresh_token: string }>({
      query: (body) => ({
        url: '/auth/refresh',
        method: 'POST',
        body,
      }),
    }),

    getCurrentUser: builder.query<{ success: boolean; user: User }, void>({
      query: () => '/auth/current-user',
      providesTags: ['Users'],
    }),

    getUsers: builder.query<{ success: boolean; data?: any[]; users?: User[] }, void>({
      query: () => '/users',
      transformResponse: (response: any) => {
        const rawList = Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.users)
          ? response.users
          : [];
        const normalized: User[] = rawList.map((u: any) => {
          const rawRole = String(u.role || u.role_name || u.position_title || '').toLowerCase();
          const mappedRole: UserRole =
            rawRole.includes('admin')
              ? 'System Admin'
              : rawRole.includes('head')
              ? 'Department Head'
              : rawRole.includes('director') || rawRole.includes('lead')
              ? 'Directory Lead'
              : 'Officer';
          return {
            ...u,
            id: u.id ?? u.user_id,
            user_id: u.user_id ?? u.id,
            full_name:
              u.full_name ||
              `${u.first_name || ''} ${u.last_name || ''}`.trim() ||
              u.username ||
              `User #${u.id || u.user_id}`,
            position_title: u.position_title || u.role_name || u.role || 'Staff Member',
            role: u.role || mappedRole,
          };
        });
        return {
          success: response?.success ?? true,
          data: normalized,
          users: normalized,
        };
      },
      providesTags: ['Users'],
    }),

    getDirectories: builder.query<{ success: boolean; data?: any[]; directories?: Directory[] }, void>({
      query: () => '/directories',
      transformResponse: (response: any) => {
        const rawList = Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.directories)
          ? response.directories
          : [];
        const normalized: Directory[] = rawList.map((d: any) => {
          const id = Number(d.id ?? d.directory_id);
          const name = d.name || d.directory_name || `Directorate #${id}`;
          const code = d.code || d.directory_code || d.short_name || 'DIR';
          return {
            ...d,
            id,
            directory_id: id,
            name,
            directory_name: name,
            code,
            directory_code: code,
            short_name: d.short_name || code || name,
            description: d.description || '',
            parent_id: d.parent_id ?? d.parent_directory_id ?? null,
            parent_directory_id: d.parent_directory_id ?? d.parent_id ?? null,
            is_active: d.is_active !== false,
          };
        });
        return {
          success: response?.success ?? true,
          data: normalized,
          directories: normalized,
        };
      },
      providesTags: ['Directories'],
    }),

    switchRole: builder.mutation<{ success: boolean; user: User }, { username?: string; role?: UserRole }>({
      query: (body) => ({
        url: '/auth/switch-role',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Users', 'Letters', 'Stats'],
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useGetMeQuery,
  useLazyGetMeQuery,
  useUpdateMeMutation,
  useChangePasswordMutation,
  useRefreshTokenMutation,
  useGetCurrentUserQuery,
  useGetUsersQuery,
  useGetDirectoriesQuery,
  useSwitchRoleMutation,
} = authApi;
