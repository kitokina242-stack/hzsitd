import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { User, UserRole, AuthState } from '@/types/auth';

export const PRESET_GOVERNMENT_USERS: Record<string, User> = {
  dr_bezabih: {
    id: 1,
    user_id: 1,
    employee_number: 'EMP-001',
    first_name: 'Bezabih',
    last_name: 'Alemu',
    full_name: 'Dr. Bezabih Alemu',
    username: 'dr_bezabih',
    email: 'bezabih.alemu@hzsitd.gov.et',
    role: 'Department Head',
    position_title: 'Head of Department',
    directory_id: 1,
    directory_name: 'Executive Office',
    account_status: 'active',
    avatar_url: '/assets/images/profile/user-1.jpg',
    signature_url: 'https://api.iconify.design/lucide:pen-tool.svg',
    stamp_url: 'https://api.iconify.design/lucide:shield-check.svg'
  },
  eng_yohannes: {
    id: 2,
    user_id: 2,
    employee_number: 'EMP-002',
    first_name: 'Yohannes',
    last_name: 'Haile',
    full_name: 'Eng. Yohannes Haile',
    username: 'eng_yohannes',
    email: 'yohannes.haile@hzsitd.gov.et',
    role: 'Directory Lead',
    position_title: 'Director, Software Development & Systems',
    directory_id: 2,
    directory_name: 'Software Development & Systems Directorate',
    account_status: 'active',
    avatar_url: '/assets/images/profile/user-2.jpg'
  },
  almaz_t: {
    id: 4,
    user_id: 4,
    employee_number: 'EMP-004',
    first_name: 'Almaz',
    last_name: 'Tesfaye',
    full_name: 'Almaz Tesfaye',
    username: 'almaz_t',
    email: 'almaz.tesfaye@hzsitd.gov.et',
    role: 'Officer',
    position_title: 'Senior Systems Analysis Officer',
    directory_id: 2,
    directory_name: 'Software Development & Systems Directorate',
    account_status: 'active',
    avatar_url: '/assets/images/profile/user-3.jpg'
  },
  admin_solomon: {
    id: 8,
    user_id: 8,
    employee_number: 'EMP-008',
    first_name: 'Solomon',
    last_name: 'Bekele',
    full_name: 'Solomon Bekele',
    username: 'admin_solomon',
    email: 'solomon.bekele@hzsitd.gov.et',
    role: 'System Admin',
    position_title: 'Lead IT Systems Administrator',
    directory_id: 1,
    directory_name: 'Executive Office',
    account_status: 'active',
    avatar_url: '/assets/images/profile/user-4.jpg'
  }
};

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

const initialToken = getInitialToken();
const initialUser = getInitialUser();

const initialState: AuthState = {
  token: initialToken,
  refreshToken: getInitialRefreshToken(),
  user: initialUser,
  isAuthenticated: Boolean(initialToken && initialUser),
  activeRole: initialUser?.role || 'Officer',
  activeDirectoryId: initialUser?.directory_id || 1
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

const mapBackendRoleToUserRole = (roleId?: number | null, roleName?: string | null): UserRole => {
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
  const role = mapBackendRoleToUserRole(u.role_id, u.role_name);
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
    position_title: u.role_name || role,
    account_status: 'active',
    avatar_url: '/assets/images/profile/user-1.jpg',
  };
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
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
    switchPresetUser: (state, action: PayloadAction<keyof typeof PRESET_GOVERNMENT_USERS>) => {
      const preset = PRESET_GOVERNMENT_USERS[action.payload];
      if (preset) {
        state.user = preset;
        state.token = `mock-token-${preset.username}`;
        state.activeRole = preset.role;
        state.activeDirectoryId = preset.directory_id;
        state.isAuthenticated = true;
        if (typeof window !== 'undefined') {
          localStorage.setItem('hzsitd_token', state.token);
          localStorage.setItem('hzsitd_user', JSON.stringify(preset));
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
  setCredentials,
  tokenRefreshed,
  setUser,
  updateUserProfile,
  setActiveDirectoryId,
  switchPresetUser,
  setActiveRole,
  logout
} = authSlice.actions;

export default authSlice.reducer;
