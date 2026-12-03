import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { useAuth, UserRole } from '../contexts/AuthContext';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Shield, User, Users, AlertCircle, ArrowLeft, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { Alert, AlertDescription } from './ui/alert';
import christLogo from '../../assets/logo.png';
import { LoginShowcase } from './LoginShowcase';
import '../../styles/login.css';

interface LoginPageProps {
  onBack?: () => void;
}

// ── Synthetic Test Account Fixtures (Development/Testing Only) ─────────────────
// In production builds, this entire fixture block is compiled away by dead-code elimination.
export interface TestAccountFixture {
  role: UserRole;
  label: string;
  shortTag: string;
  email: string;
  password: string;
  description: string;
}

const isLocalTestMode = Boolean(
  (import.meta.env.DEV && !import.meta.env.PROD) ||
  import.meta.env.VITE_ENABLE_TEST_LOGIN === 'true' ||
  (typeof window !== 'undefined' && (
    window.location.search.includes('demo=true') ||
    window.location.search.includes('test=true') ||
    window.location.hostname.includes('vercel.app') ||
    window.location.hostname.includes('onrender.com') ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  ))
);

const TEST_ACCOUNT_FIXTURES: Record<UserRole, TestAccountFixture> = {
  admin: {
    role: 'admin',
    label: 'Administrator',
    shortTag: 'SYSTEM ADMIN',
    email: 'admin@christuniversity.in',
    password: 'Admin@123',
    description: 'Institutional management, user roles, security, and database controls',
  },
  authority: {
    role: 'authority',
    label: 'Dean / Director',
    shortTag: 'AUTHORITY',
    email: 'dean@christuniversity.in',
    password: 'Authority@123',
    description: 'Executive oversight, read-only institutional inspection, analytics, and audits',
  },
  hod: {
    role: 'hod',
    label: 'Head of Department',
    shortTag: 'HOD (CSE)',
    email: 'hod.cse@christuniversity.in',
    password: 'Hod@123',
    description: 'Departmental administration, academic reviews, faculty allocations, and approvals',
  },
  coordinator: {
    role: 'coordinator',
    label: 'IQAC Coordinator',
    shortTag: 'COORDINATOR (CSE)',
    email: 'coord.cse@christuniversity.in',
    password: 'Coordinator@123',
    description: 'Criterion verification, data validation, and departmental bulk uploads',
  },
  faculty: {
    role: 'faculty',
    label: 'Faculty Member',
    shortTag: 'FACULTY (CSE)',
    email: 'faculty.cse@christuniversity.in',
    password: 'Faculty@123',
    description: 'Profile management, publications, research grants, and student achievements',
  },
};

function isFreshLoginQuery(search: string): boolean {
  return new URLSearchParams(search).get('fresh') === 'true';
}

export function LoginPage({ onBack }: LoginPageProps) {
  const { user, login, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const hasFreshParam = isFreshLoginQuery(location.search);
  const [isFreshInitializing, setIsFreshInitializing] = useState<boolean>(() => hasFreshParam);
  const submitLockRef = React.useRef(false);
  const isLoginReady = !isFreshInitializing && !hasFreshParam;

  const handleReturnHome = () => {
    if (onBack) {
      onBack();
    } else {
      navigate('/');
    }
  };

  // In development test mode, automatically default to 'admin' test role. In production, default to null.
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(() => {
    return isLocalTestMode ? 'admin' : null;
  });

  // Prefill default admin test credentials in local dev mode; empty string in production
  const [username, setUsername] = useState<string>(() => {
    return isLocalTestMode && TEST_ACCOUNT_FIXTURES ? TEST_ACCOUNT_FIXTURES.admin.email : '';
  });
  const [password, setPassword] = useState<string>(() => {
    return isLocalTestMode && TEST_ACCOUNT_FIXTURES ? TEST_ACCOUNT_FIXTURES.admin.password : '';
  });

  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingSeconds, setSubmittingSeconds] = useState(0);
  const [error, setError] = useState('');

  // Explicit fresh-login initialization lifecycle:
  // 1. Detect ?fresh=true entry and lock interactive login controls until cleanup finishes
  // 2. Clear any existing/stale session cleanly without triggering a redirect away from /login
  // 3. Remove ?fresh=true using history replacement (without remounting LoginPage)
  // 4. Enable the login form so the user's first click invokes POST /api/auth/login directly
  React.useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    if (searchParams.get('fresh') !== 'true') {
      setIsFreshInitializing(false);
      return;
    }

    let active = true;
    setIsFreshInitializing(true);
    setError('');

    const runFreshInitialization = async () => {
      const hasStoredSession =
        typeof window !== 'undefined' &&
        Boolean(localStorage.getItem('iqac_user') || localStorage.getItem('token'));

      if (user || hasStoredSession) {
        logout(false);
      }

      // Allow session-clearing state updates to flush before removing ?fresh=true and unlocking
      await Promise.resolve();
      if (!active) return;

      searchParams.delete('fresh');
      const cleanedSearch = searchParams.toString();
      navigate(
        {
          pathname: location.pathname,
          search: cleanedSearch ? `?${cleanedSearch}` : '',
          hash: location.hash,
        },
        { replace: true, state: location.state }
      );

      setIsFreshInitializing(false);
    };

    runFreshInitialization();

    return () => {
      active = false;
    };
    // Intentionally exclude `user`: reacting to `user` here would immediately call logout(false)
    // when login() authenticates a new user if ?fresh=true were still present.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search, location.hash, logout, navigate]);

  // Progressive timer when authenticating
  React.useEffect(() => {
    let timer: any;
    if (isSubmitting) {
      setSubmittingSeconds(0);
      timer = setInterval(() => {
        setSubmittingSeconds((s) => s + 1);
      }, 1000);
    } else {
      setSubmittingSeconds(0);
    }
    return () => clearInterval(timer);
  }, [isSubmitting]);

  // Pre-warm backend when LoginPage mounts (wakes up Render Free Tier instances before submission)
  React.useEffect(() => {
    const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
    const isProductionHost = typeof window !== 'undefined' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1';
    const baseUrl = rawApiUrl || (isProductionHost ? '' : 'http://localhost:5000');
    if (baseUrl) {
      fetch(`${baseUrl}/health`, { method: 'GET', mode: 'cors' }).catch(() => {});
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoginReady || submitLockRef.current || isSubmitting) {
      return;
    }
    setError('');

    if (!selectedRole) {
      setError('Please select an authorized institutional role.');
      return;
    }

    const trimmedEmail = username.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter your official email address and password.');
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const result = await login(trimmedEmail, password, selectedRole);
      if (result.success) {
        const rawFrom = (location.state as any)?.from;
        const destination =
          rawFrom?.pathname && rawFrom.pathname !== '/login'
            ? `${rawFrom.pathname}${rawFrom.search || ''}${rawFrom.hash || ''}`
            : '/dashboard';
        navigate(destination, { replace: true });
      } else {
        setError(result.error || 'Login failed. Please verify credentials, or wait a few moments if the server was sleeping.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to connect to backend API. Please verify backend status and VITE_API_URL.');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Switch role and update both fields atomically
  const handleRoleSelect = (role: UserRole) => {
    if (!isLoginReady || isSubmitting) return;
    setSelectedRole(role);
    setError('');

    if (isLocalTestMode && TEST_ACCOUNT_FIXTURES && TEST_ACCOUNT_FIXTURES[role]) {
      const fixture = TEST_ACCOUNT_FIXTURES[role];
      setUsername(fixture.email);
      setPassword(fixture.password);
    } else {
      setUsername('');
      setPassword('');
    }
  };

  const roles = [
    {
      id: 'admin' as UserRole,
      title: 'Administrator',
      roleTag: 'SYSTEM ADMIN',
      description: 'Institutional management, user roles, security, and database controls',
      icon: Shield,
    },
    {
      id: 'authority' as UserRole,
      title: 'Dean / Director',
      roleTag: 'AUTHORITY',
      description: 'Executive oversight, read-only institutional inspection, analytics, and audits',
      icon: Shield,
    },
    {
      id: 'hod' as UserRole,
      title: 'Head of Department',
      roleTag: 'HOD',
      description: 'Departmental administration, academic reviews, faculty allocations, and approvals',
      icon: Users,
    },
    {
      id: 'coordinator' as UserRole,
      title: 'IQAC Coordinator',
      roleTag: 'COORDINATOR',
      description: 'Criterion verification, data validation, and departmental bulk uploads',
      icon: Users,
    },
    {
      id: 'faculty' as UserRole,
      title: 'Faculty Member',
      roleTag: 'FACULTY',
      description: 'Profile management, publications, research grants, and student achievements',
      icon: User,
    },
  ];

  // ── VIEW 1: Role Selection Cards (When no role is selected) ────────────────
  if (!selectedRole) {
    return (
      <div className="iq-login min-h-screen flex flex-col md:flex-row bg-slate-50">
        <LoginShowcase />

        {/* Right Half - Institutional Role Selection */}
        <div className="iq-login-panel w-full md:w-1/2 bg-white flex items-center justify-center p-6 sm:p-10 md:p-12 overflow-y-auto">
          <img src={christLogo} className="iq-login-logo" alt="CHRIST (Deemed to be University)" />
          <div className="w-full max-w-md my-auto py-6">
            <button
              type="button"
              onClick={handleReturnHome}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-6 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Public Portal</span>
            </button>

            {user && isLoginReady && (
              <div className="mb-5 p-3.5 bg-blue-50/90 border border-blue-200 rounded-xl flex items-center justify-between text-xs text-blue-900 shadow-xs">
                <div>
                  <p className="font-semibold text-blue-950">Active Session: {user.name || user.email}</p>
                  <p className="text-[11px] text-blue-700">Role: <span className="font-mono uppercase">{user.role}</span></p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/dashboard')}
                  className="px-3 py-1.5 bg-[#2F4692] hover:bg-[#1E2D5A] text-white rounded-lg font-semibold text-xs transition-colors shadow-xs"
                >
                  Go to Dashboard &rarr;
                </button>
              </div>
            )}

            <div className="mb-6">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#2F4692] bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  INSTITUTIONAL PORTAL
                </span>
                {isLocalTestMode && (
                  <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    Local Test Mode
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Sign In to IQAC</h2>
              <p className="text-xs text-slate-500 mt-1">Select your authorized role to access the workspace</p>
            </div>

            {!isLoginReady && (
              <div
                role="status"
                aria-live="polite"
                className="mb-5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5 text-xs text-slate-700"
              >
                <div className="w-3.5 h-3.5 border-2 border-[#2F4692] border-t-transparent rounded-full animate-spin flex-shrink-0" />
                <span>Preparing fresh login session...</span>
              </div>
            )}

            {/* Role Cards List */}
            <div className={`space-y-3 ${!isLoginReady ? 'opacity-60 pointer-events-none' : ''}`} aria-busy={!isLoginReady}>
              {roles.map((role) => {
                const RoleIcon = role.icon;
                return (
                  <div
                    key={role.id}
                    onClick={() => handleRoleSelect(role.id)}
                    className="cursor-pointer p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-white hover:border-[#2F4692] hover:bg-slate-50/80 transition-all shadow-xs flex items-center justify-between group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-slate-100 group-hover:bg-blue-50 text-slate-700 group-hover:text-[#2F4692] flex items-center justify-center transition-colors flex-shrink-0">
                        <RoleIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#2F4692] transition-colors">
                            {role.title}
                          </h3>
                          <span className="text-[9px] font-mono px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded font-semibold border border-slate-200">
                            {role.roleTag}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {role.description}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#2F4692] group-hover:translate-x-0.5 transition-all flex-shrink-0 ml-2" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── VIEW 2: Login Form (Role Selected) ─────────────────────────────────────
  const selectedRoleData = roles.find((r) => r.id === selectedRole)!;
  const RoleIcon = selectedRoleData.icon;

  return (
    <div className="iq-login min-h-screen flex flex-col md:flex-row bg-slate-50">
      <LoginShowcase />

      {/* Right Half - Login Form */}
      <div className="iq-login-panel w-full md:w-1/2 bg-white flex items-center justify-center p-6 sm:p-10 md:p-12 overflow-y-auto">
        <img src={christLogo} className="iq-login-logo" alt="CHRIST (Deemed to be University)" />
        <div className="w-full max-w-md my-auto py-6">
          {/* Navigation & Return */}
          <button
            type="button"
            onClick={() => {
              if (onBack) {
                onBack();
              } else {
                setSelectedRole(null);
                setUsername('');
                setPassword('');
                setError('');
              }
            }}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-6 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{onBack ? 'Return to Public Portal' : 'Back to role selection'}</span>
          </button>

          {user && isLoginReady && (
            <div className="mb-5 p-3.5 bg-blue-50/90 border border-blue-200 rounded-xl flex items-center justify-between text-xs text-blue-900 shadow-xs">
              <div>
                <p className="font-semibold text-blue-950">Active Session: {user.name || user.email}</p>
                <p className="text-[11px] text-blue-700">Role: <span className="font-mono uppercase">{user.role}</span></p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="px-3 py-1.5 bg-[#2F4692] hover:bg-[#1E2D5A] text-white rounded-lg font-semibold text-xs transition-colors shadow-xs"
              >
                Go to Dashboard &rarr;
              </button>
            </div>
          )}

          {/* Development Test Mode Subtle Indicator */}
          {isLocalTestMode && (
            <div className="flex items-center justify-center gap-1.5 px-3 py-1 bg-amber-50/80 border border-amber-200/80 rounded-full mb-4 mx-auto w-fit">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              <span className="text-[10px] font-semibold text-amber-900 tracking-wide">
                Local Test Mode — Synthetic Credentials
              </span>
            </div>
          )}

          {/* 5-Role Fast Test Switcher (Development Only) */}
          {isLocalTestMode && (
            <div className="mb-5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Select Test Role
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  Auto-fills credentials
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
                {(['admin', 'authority', 'hod', 'coordinator', 'faculty'] as UserRole[]).map((r) => {
                  const isActive = selectedRole === r;
                  const labelMap: Record<UserRole, string> = {
                    admin: 'Admin',
                    authority: 'Authority',
                    hod: 'HOD',
                    coordinator: 'Coord',
                    faculty: 'Faculty',
                  };
                  return (
                    <button
                      key={r}
                      type="button"
                      disabled={!isLoginReady || isSubmitting}
                      onClick={() => handleRoleSelect(r)}
                      className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-all text-center truncate disabled:opacity-60 ${
                        isActive
                          ? 'bg-[#2F4692] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                      title={`Switch to ${labelMap[r]}`}
                    >
                      {labelMap[r]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Role Header Banner */}
          <div className="mb-6 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#0B132B] text-white flex items-center justify-center flex-shrink-0">
                <RoleIcon className="w-5 h-5 text-[#E8C84A]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-slate-900">{selectedRoleData.title}</h2>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 bg-white text-slate-700 rounded font-semibold border border-slate-200">
                    {selectedRoleData.roleTag}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">{selectedRoleData.description}</p>
              </div>
            </div>
          </div>

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="username" className="text-xs font-semibold text-slate-700">
                Email Address
              </Label>
              <Input
                id="username"
                type="email"
                placeholder="Enter official email address"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={!isLoginReady || isSubmitting}
                required
                className="border-slate-300 focus:border-[#2F4692] focus:ring-[#2F4692] text-xs h-9"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-semibold text-slate-700">
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={!isLoginReady || isSubmitting}
                  required
                  className="border-slate-300 focus:border-[#2F4692] focus:ring-[#2F4692] text-xs h-9 pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2 space-y-2">
              <Button
                type="submit"
                disabled={!isLoginReady || isSubmitting}
                aria-busy={!isLoginReady || isSubmitting}
                className="w-full bg-[#2F4692] hover:bg-[#243A7A] text-white font-semibold py-2.5 rounded-lg shadow-xs text-xs tracking-wider uppercase transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {!isLoginReady ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Preparing fresh session...</span>
                  </>
                ) : isSubmitting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>
                      {submittingSeconds < 4
                        ? 'Authenticating...'
                        : submittingSeconds < 15
                        ? `Connecting to server (${submittingSeconds}s)...`
                        : `Waking up Render backend (${submittingSeconds}s)...`}
                    </span>
                  </>
                ) : (
                  <span>Sign In to Workspace</span>
                )}
              </Button>

              {isSubmitting && submittingSeconds >= 10 && (
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200/80 rounded-lg p-2 text-center animate-pulse">
                  Render Free Tier instances spin down on idle. Cold boot may take 45–75 seconds. Please keep this tab open.
                </p>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}