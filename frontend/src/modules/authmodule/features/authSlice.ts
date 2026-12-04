import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { User, UserRole, AuthState } from '@/types/auth';

const getInitialToken = () => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('hzsitd_token');
  }
  return null;
};

const getInitialRefreshToken = () => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('hzsitd_refresh_token');
  }
  return null;
};

const getInitialUser = (): User | null => {
  if (typeof window !== 'undefined') {
    const rawUser = localStorage.getItem('hzsitd_user');
    if (rawUser) {
      try {
        return JSON.parse(rawUser);
      } catch (e) {
        return null;
      }
    }
  }
  return null;
};

const initialState: AuthState = {
  token: null,
  refreshToken: null,
  user: null,
  isAuthenticated: false,
  hydrated: false,
  activeRole: 'Officer',
  activeDirectoryId: 1,
};

export interface LoginUserPayload {
  user_id: number;
  first_name: string;
  last_name: string;
  email: string;
  role_id?: number | null;
  role_name?: string | null;
  directory_id?: number | null;
  directory_name?: string | null;
}

const mapBackendRoleToUserRole = (
  roleId?: number | null,
  roleName?: string | null,
  email?: string | null
): UserRole => {
  const lowerEmail = (email || '').toLowerCase();
  if (lowerEmail === 'qa.director@hzsitd.gov.et') return 'Directory Lead';
  if (lowerEmail === 'qa.officer@hzsitd.gov.et') return 'Officer';
  const lower = (roleName || '').toLowerCase();
  if (roleId === 1 || lower.includes('admin')) return 'System Admin';
  if (lower.includes('head')) return 'Department Head';
  if (roleId === 2 || lower.includes('director') || lower.includes('lead')) return 'Directory Lead';
  return 'Officer';
};

const normalizeUserPayload = (raw: User | LoginUserPayload): User => {
  if ('username' in raw && 'full_name' in raw && 'role' in raw) {
    return raw as User;
  }
  const u = raw as LoginUserPayload;
  const role = mapBackendRoleToUserRole(u.role_id, u.role_name, u.email);
  const displayPosition =
    role === 'Directory Lead'
      ? 'Director'
      : role === 'Officer'
      ? 'Government Officer'
      : u.role_name || role;
  return {
    id: u.user_id,
    user_id: u.user_id,
    first_name: u.first_name,
    last_name: u.last_name,
    full_name: `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email,
    username: u.email.split('@')[0],
    email: u.email,
    role,
    directory_id: u.directory_id ?? 1,
    directory_name: u.directory_name ?? undefined,
    position_title: displayPosition,
    account_status: 'active',
    avatar_url: '/assets/images/profile/user-1.jpg',
  };
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    hydrateAuth: (state) => {
      const token = getInitialToken();
      const refreshToken = getInitialRefreshToken();
      const user = getInitialUser();
      state.token = token;
      state.refreshToken = refreshToken;
      state.user = user;
      state.isAuthenticated = Boolean(token && user);
      if (user) {
        state.activeRole = user.role || 'Officer';
        state.activeDirectoryId = user.directory_id || 1;
      }
      state.hydrated = true;
    },
    setCredentials: (
      state,
      action: PayloadAction<{
        user?: User | LoginUserPayload;
        token?: string;
        accessToken?: string;
        refreshToken?: string;
      }>
    ) => {
      const accessToken = action.payload.accessToken ?? action.payload.token ?? state.token;
      if (accessToken) {
        state.token = accessToken;
        if (typeof window !== 'undefined') {
          localStorage.setItem('hzsitd_token', accessToken);
        }
      }
      if (action.payload.refreshToken) {
        state.refreshToken = action.payload.refreshToken;
        if (typeof window !== 'undefined') {
          localStorage.setItem('hzsitd_refresh_token', action.payload.refreshToken);
        }
      }
      if (action.payload.user) {
        const normalized = normalizeUserPayload(action.payload.user);
        state.user = normalized;
        state.activeRole = normalized.role;
        state.activeDirectoryId = normalized.directory_id || 1;
        if (typeof window !== 'undefined') {
          localStorage.setItem('hzsitd_user', JSON.stringify(normalized));
        }
      }
      state.isAuthenticated = Boolean(state.token);
      state.hydrated = true;
    },
    tokenRefreshed: (
      state,
      action: PayloadAction<{ accessToken: string; refreshToken?: string }>
    ) => {
      state.token = action.payload.accessToken;
      state.isAuthenticated = true;
      if (typeof window !== 'undefined') {
        localStorage.setItem('hzsitd_token', action.payload.accessToken);
      }
      if (action.payload.refreshToken) {
        state.refreshToken = action.payload.refreshToken;
        if (typeof window !== 'undefined') {
          localStorage.setItem('hzsitd_refresh_token', action.payload.refreshToken);
        }
      }
    },
    setUser: (state, action: PayloadAction<Partial<User>>) => {
      if (!state.user) return;
      state.user = { ...state.user, ...action.payload };
      if (
        action.payload.full_name === undefined &&
        (action.payload.first_name || action.payload.last_name)
      ) {
        state.user.full_name = `${state.user.first_name || ''} ${state.user.last_name || ''}`.trim();
      }
      if (action.payload.role) {
        state.activeRole = action.payload.role;
      }
      if (action.payload.directory_id) {
        state.activeDirectoryId = action.payload.directory_id;
      }
      if (typeof window !== 'undefined') {
        localStorage.setItem('hzsitd_user', JSON.stringify(state.user));
      }
    },
    updateUserProfile: (
      state,
      action: PayloadAction<Partial<User>>
    ) => {
      if (state.user) {
        state.user = { ...state.user, ...action.payload };
        if (typeof window !== 'undefined') {
          localStorage.setItem('hzsitd_user', JSON.stringify(state.user));
        }
      }
    },
    setActiveDirectoryId: (state, action: PayloadAction<number>) => {
      state.activeDirectoryId = action.payload;
    },
    switchAssignedRole: (
      state,
      action: PayloadAction<{
        role_id?: number;
        role_name?: string;
        directory_id?: number;
        directory_name?: string;
      }>
    ) => {
      const mapped = mapBackendRoleToUserRole(action.payload.role_id, action.payload.role_name);
      state.activeRole = mapped;
      if (action.payload.directory_id) {
        state.activeDirectoryId = action.payload.directory_id;
      }
      if (state.user) {
        state.user.role = mapped;
        if (action.payload.role_name) {
          state.user.position_title = action.payload.role_name;
        }
        if (action.payload.directory_id) {
          state.user.directory_id = action.payload.directory_id;
        }
        if (action.payload.directory_name) {
          state.user.directory_name = action.payload.directory_name;
        }
        if (typeof window !== 'undefined') {
          localStorage.setItem('hzsitd_user', JSON.stringify(state.user));
        }
      }
    },
    setActiveRole: (state, action: PayloadAction<UserRole>) => {
      state.activeRole = action.payload;
      if (state.user) {
        state.user.role = action.payload;
        if (typeof window !== 'undefined') {
          localStorage.setItem('hzsitd_user', JSON.stringify(state.user));
        }
      }
    },
    logout: (state) => {
      state.user = null;
      state.token = null;
      state.refreshToken = null;
      state.isAuthenticated = false;
      state.hydrated = true;
      state.activeDirectoryId = undefined;
      if (typeof window !== 'undefined') {
        localStorage.removeItem('hzsitd_token');
        localStorage.removeItem('hzsitd_user');
        localStorage.removeItem('hzsitd_refresh_token');
      }
    }
  }
});

export const {
  hydrateAuth,
  setCredentials,
  tokenRefreshed,
  setUser,
  updateUserProfile,
  setActiveDirectoryId,
  switchAssignedRole,
  setActiveRole,
  logout
} = authSlice.actions;

export default authSlice.reducer;
