import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { BaseQueryFn, FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query';
import type { RootState } from './index';
import { logout, tokenRefreshed } from '@/modules/authmodule/features/authSlice';

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  'https://letterportalbackend.onrender.com/api/v1';

interface RefreshResponse {
  success: boolean;
  data?: { access_token: string; refresh_token?: string };
}

let refreshPromise: Promise<boolean> | null = null;

const rawBaseQuery = fetchBaseQuery({
  baseUrl: BASE_URL,
  prepareHeaders: (headers, { getState }) => {
    const state = getState() as RootState;
    const token =
      state.auth?.token ||
      (typeof window !== 'undefined' ? localStorage.getItem('hzsitd_token') : null);
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    }

    const dirId = state.auth?.activeDirectoryId || state.auth?.user?.directory_id;
    if (dirId) {
      headers.set('x-directory-id', String(dirId));
    }

    return headers;
  },
});

const isAuthEndpoint = (args: string | FetchArgs) => {
  const url = typeof args === 'string' ? args : args.url;
  return (
    url.startsWith('/auth/login') ||
    url.startsWith('/auth/refresh') ||
    url.startsWith('/auth/register')
  );
};

const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions
) => {
  if (refreshPromise) {
    await refreshPromise;
  }

  let result = await rawBaseQuery(args, api, extraOptions);

  if (result.error?.status === 401 && !isAuthEndpoint(args)) {
    const { auth } = api.getState() as RootState;
    const currentToken =
      auth?.token ||
      (typeof window !== 'undefined' ? localStorage.getItem('hzsitd_token') : null);

    // Do not auto-logout offline demo persona tokens
    if (currentToken?.startsWith('mock-token-')) {
      return result;
    }

    const refreshToken =
      auth?.refreshToken ||
      (typeof window !== 'undefined' ? localStorage.getItem('hzsitd_refresh_token') : null);

    if (!refreshToken) {
      api.dispatch(logout());
      return result;
    }

    if (!refreshPromise) {
      refreshPromise = (async () => {
        try {
          const refreshResult = await rawBaseQuery(
            { url: '/auth/refresh', method: 'POST', body: { refresh_token: refreshToken } },
            api,
            extraOptions
          );
          const data = refreshResult.data as RefreshResponse | undefined;
          if (data?.data?.access_token) {
            api.dispatch(
              tokenRefreshed({
                accessToken: data.data.access_token,
                refreshToken: data.data.refresh_token ?? refreshToken,
              })
            );
            return true;
          }
          if (refreshResult.error?.status !== 'FETCH_ERROR') {
            api.dispatch(logout());
          }
          return false;
        } finally {
          refreshPromise = null;
        }
      })();
    }

    const refreshed = await refreshPromise;
    if (refreshed) {
      result = await rawBaseQuery(args, api, extraOptions);
    }
  }

  return result;
};

export const apiSlice = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  refetchOnFocus: true,
  refetchOnReconnect: true,
  refetchOnMountOrArgChange: true,
  tagTypes: [
    'Letters',
    'Letter',
    'Response',
    'Stats',
    'Users',
    'Me',
    'Directories',
    'Audit',
    'Conversations',
    'Messages',
    'Notifications',
    'Stamps',
    'Stamp',
    'Signatures',
    'Templates',
    'Roles',
    'Permissions',
  ],
  endpoints: () => ({}),
});
