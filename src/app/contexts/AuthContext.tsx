import React, { createContext, useContext, useState, useEffect } from 'react';
import { queryClient } from '../config/queryClient';

export type UserRole = 'admin' | 'iqac_admin' | 'authority' | 'hod' | 'coordinator' | 'faculty' | string;

export interface User {
  id: string;
  username: string;
  name?: string;
  email: string;
  role: UserRole;
  isSystemAdmin?: boolean;
  department: string | null;
  campus?: string | null;
  school?: string | null;
  token: string;
  effectivePermissions?: Record<string, Record<string, boolean>>;
  assignedScopes?: Array<{
    id?: string;
    scopeType: string;
    campusName?: string | null;
    schoolName?: string | null;
    departmentName?: string | null;
  }>;
}

export interface LoginResult {
  success: boolean;
  error?: string;
  isColdStart?: boolean;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string, role: UserRole) => Promise<LoginResult>;
  logout: (redirectPath?: string | false | React.SyntheticEvent) => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function isFreshLoginUrl(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname === '/login' &&
    new URLSearchParams(window.location.search).get('fresh') === 'true'
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const authEpochRef = React.useRef(0);

  const [user, setUser] = useState<User | null>(() => {
    if (typeof window !== 'undefined') {
      // Do not hydrate a stale stored user on initial mount when entering /login?fresh=true
      if (isFreshLoginUrl()) {
        localStorage.removeItem('iqac_user');
        localStorage.removeItem('token');
        return null;
      }
      try {
        const storedUser = localStorage.getItem('iqac_user');
        return storedUser ? JSON.parse(storedUser) : null;
      } catch {
        return null;
      }
    }
    return null;
  });

  const logout = React.useCallback((redirectPath?: string | false | React.SyntheticEvent) => {
    authEpochRef.current += 1;
    setUser(null);
    localStorage.removeItem('iqac_user');
    localStorage.removeItem('token');
    // Clear all TanStack server cache entries to prevent cross-session data leakage
    try {
      queryClient.clear();
    } catch (e) {
      console.warn('Failed to clear query cache on logout:', e);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('iqac-auth-logout'));
      if (redirectPath !== false) {
        try {
          const target = typeof redirectPath === 'string' ? redirectPath : '/';
          window.history.pushState({}, '', target);
          window.dispatchEvent(new PopStateEvent('popstate'));
        } catch (e) {}
      }
    }
  }, []);

  // Global fetch interceptor to catch any 401 Unauthorized responses (token expired / revoked)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const originalFetch = window.fetch;
      window.fetch = async (...args) => {
        const requestEpoch = authEpochRef.current;
        const response = await originalFetch(...args);
        if (response.status === 401) {
          const url = typeof args[0] === 'string' ? args[0] : (args[0] as Request)?.url || '';
          if (
            !url.includes('/api/auth/login') &&
            !url.includes('/health') &&
            requestEpoch === authEpochRef.current
          ) {
            console.warn('[IQAC Auth] Received 401 Unauthorized from', url, '- session invalid or expired. Resetting session.');
            const stayOnLogin = window.location.pathname === '/login';
            logout(stayOnLogin ? false : undefined);
          }
        }
        return response;
      };
      return () => {
        window.fetch = originalFetch;
      };
    }
  }, [logout]);

  // Load user from localStorage on mount and verify session validity
  useEffect(() => {
    if (isFreshLoginUrl()) {
      return;
    }
    const storedUser = localStorage.getItem('iqac_user');
    if (storedUser) {
      const requestEpoch = authEpochRef.current;
      try {
        const parsed = JSON.parse(storedUser);
        setUser(parsed);
        if (parsed?.token) {
          localStorage.setItem('token', parsed.token);
          // Verify token validity against backend
          const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
          const isProductionHost = typeof window !== 'undefined' &&
            window.location.hostname !== 'localhost' &&
            window.location.hostname !== '127.0.0.1';
          const baseUrl = rawApiUrl || (isProductionHost ? '' : 'http://localhost:5000');
          fetch(`${baseUrl}/api/auth/me`, {
            headers: { Authorization: `Bearer ${parsed.token}` }
          }).then(res => {
            if (requestEpoch !== authEpochRef.current) return;
            if (res.status === 401 || res.status === 403) {
              console.warn('[IQAC Auth] Stored session is invalid or expired. Resetting session.');
              const stayOnLogin = typeof window !== 'undefined' && window.location.pathname === '/login';
              logout(stayOnLogin ? false : undefined);
            }
          }).catch(err => {
            console.warn('[IQAC Auth] Auth session verification notice:', err);
          });
        }
      } catch (e) {
        logout(false);
      }
    }
  }, [logout]);

  const login = React.useCallback(async (email: string, password: string, role: UserRole): Promise<LoginResult> => {
    authEpochRef.current += 1;
    const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
    const isProductionHost = typeof window !== 'undefined' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1';

    if (isProductionHost && !rawApiUrl) {
      console.warn(
        '[IQAC Auth] ⚠️ VITE_API_URL is missing in Vercel environment variables! ' +
        'Please configure VITE_API_URL in your Vercel Project Settings and redeploy.'
      );
    }

    const baseUrl = rawApiUrl || (isProductionHost ? '' : 'http://localhost:5000');

    // Render Free Tier instances spin down on idle. Cold starts can take 60-80 seconds.
    // Allow 90 seconds timeout with explicit reason so it never aborts prematurely with a cryptic error.
    const controller = new AbortController();
    const timeoutMs = 90000;
    const timeoutId = setTimeout(() => {
      controller.abort(new DOMException(
        'Backend connection timed out after 90 seconds (Render Free Tier cold start).',
        'TimeoutError'
      ));
    }, timeoutMs);

    let response: Response;
    try {
      response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password }),
        signal: controller.signal
      });
    } catch (fetchErr: any) {
      clearTimeout(timeoutId);

      if (fetchErr?.name === 'AbortError' || fetchErr?.name === 'TimeoutError') {
        console.warn('[IQAC Auth] Request timed out or was aborted:', fetchErr.message || fetchErr);
        return {
          success: false,
          isColdStart: true,
          error: 'The backend server took longer than expected to respond (Render Free Tier cold start). The service is spinning up now—please wait 15 seconds and try again.'
        };
      }

      if (fetchErr instanceof TypeError && (fetchErr.message?.includes('Failed to fetch') || fetchErr.message?.includes('NetworkError'))) {
        console.error('[IQAC Auth] Network connection error:', fetchErr);
        if (!rawApiUrl && isProductionHost) {
          return {
            success: false,
            error: 'Backend API URL (VITE_API_URL) is not configured in Vercel. Please add VITE_API_URL in Vercel Project Settings > Environment Variables and redeploy.'
          };
        }
        return {
          success: false,
          error: `Unable to connect to backend server at ${baseUrl || 'origin'}. Please check if the Render backend service is awake and running.`
        };
      }

      console.error('[IQAC Auth] Fetch error:', fetchErr);
      return {
        success: false,
        error: fetchErr?.message || 'A network error occurred while connecting to the authentication server.'
      };
    }

    clearTimeout(timeoutId);

    if (!response.ok) {
      let serverMessage = '';
      try {
        const errorJson = await response.json();
        serverMessage = errorJson?.message || errorJson?.error || '';
      } catch {
        if (response.status === 502 || response.status === 503 || response.status === 504) {
          return {
            success: false,
            isColdStart: true,
            error: `Render backend is still booting (HTTP ${response.status}). Please wait 15 seconds and try again.`
          };
        }
      }
      return {
        success: false,
        error: serverMessage || `Authentication failed (HTTP ${response.status}). Please verify your credentials.`
      };
    }

    let data: any;
    try {
      data = await response.json();
    } catch {
      return {
        success: false,
        error: 'Received non-JSON response from server. Please verify VITE_API_URL points to the Render backend and not the static frontend.'
      };
    }

    if (data?.success && data?.data) {
      const u = data.data.user;
      const newUser: User = {
        id: u.id,
        username: u.name,
        name: u.name,
        email: u.email,
        role: u.role as UserRole,
        isSystemAdmin: u.isSystemAdmin !== undefined ? Boolean(u.isSystemAdmin) : (u.role === 'admin' || u.role === 'system_admin'),
        department: u.department,
        campus: u.campus || null,
        school: u.school || null,
        token: data.data.token,
        effectivePermissions: u.effectivePermissions || undefined,
        assignedScopes: u.assignedScopes || undefined
      };
      authEpochRef.current += 1;
      setUser(newUser);
      localStorage.setItem('iqac_user', JSON.stringify(newUser));
      if (newUser.token) {
        localStorage.setItem('token', newUser.token);
      }
      return { success: true };
    }

    return {
      success: false,
      error: data?.message || 'Login failed. Please verify credentials.'
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
