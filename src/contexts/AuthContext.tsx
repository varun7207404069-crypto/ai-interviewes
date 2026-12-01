'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const AuthContext = createContext<any>({});

/** Read the CSRF token from the cookie set by middleware */
function getCsrfToken(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<any>(null);
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState<'candidate' | 'recruiter' | 'admin' | 'institution_admin' | 'org_admin' | null>(null);
  const supabase = createClient();

  const fetchUserRole = async (userId: string) => {
    try {
      const { data } = await supabase
        .from('user_profiles')
        .select('role')
        .eq('id', userId)
        .single();
      if (data?.role) {
        // Map DB roles to sidebar roles
        const roleMap: Record<string, 'candidate' | 'recruiter' | 'admin'> = {
          candidate: 'candidate',
          recruiter: 'recruiter',
          super_admin: 'admin',
          admin: 'admin',
          institution_admin: 'admin',
          org_admin: 'admin',
          placement_officer: 'admin',
          evaluator: 'recruiter',
          faculty: 'recruiter',
        };
        setUserRole(data.role);
        return roleMap[data.role] ?? 'candidate';
      }
    } catch { }
    return 'candidate';
  };

  useEffect(() => {
    const applySessionUser = async (s: any) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        const jwtRole = (s.user as any).role || s.user.user_metadata?.role;
        if (s.user.app_metadata?.provider === 'local' && jwtRole) {
          setUserRole(jwtRole);
        } else {
          await fetchUserRole(s.user.id);
        }
        setLoading(false);
        return true;
      }
      return false;
    };

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      const handled = await applySessionUser(session);
      if (!handled) {
        fetch('/api/auth/me')
          .then((res) => (res.ok ? res.json() : null))
          .then((meData) => {
            if (meData?.user) {
              setUser(meData.user);
              setUserRole(meData.user.role);
            }
          })
          .catch(() => { })
          .finally(() => setLoading(false));
      }
    }).catch(() => {
      fetch('/api/auth/me')
        .then((res) => (res.ok ? res.json() : null))
        .then((meData) => {
          if (meData?.user) {
            setUser(meData.user);
            setUserRole(meData.user.role);
          }
        })
        .catch(() => { })
        .finally(() => setLoading(false));
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        const jwtRole = (session.user as any).role || session.user.user_metadata?.role;
        if (session.user.app_metadata?.provider === 'local' && jwtRole) {
          setUserRole(jwtRole);
        } else {
          await fetchUserRole(session.user.id);
        }
      } else {
        setUserRole(null);
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Email/Password Sign Up
  const signUp = async (email: string, password: string, metadata: any = {}) => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          fullName: metadata?.fullName || metadata?.full_name || '',
          role: metadata?.role || 'candidate',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');
      setUser(data.user);
      setUserRole(data.user.role);
      return { user: data.user, session: null };
    } catch (apiErr: any) {
      try {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: (metadata as any)?.fullName || '',
              avatar_url: (metadata as any)?.avatarUrl || ''
            },
            emailRedirectTo: `${window.location.origin}/auth/callback`
          }
        });
        if (error) throw error;
        return data;
      } catch {
        throw apiErr;
      }
    }
  };

  // Email/Password Sign In
  const signIn = async (email: string, password: string, role?: 'candidate' | 'recruiter' | 'admin') => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, role }),
    }).catch(() => null);

    if (res) {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err: any = new Error(data.error || 'Invalid credentials');
        err.status = res.status;
        throw err;
      }
      setUser(data.user);
      setUserRole(data.user.role);
      return data;
    }

    // Network-level fallback only if /api/auth/login is unreachable
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;

    if (data?.user?.id) {
      const { data: profile } = await supabase
        .from('user_profiles')
        .select('role')
        .eq('id', data.user.id)
        .single();
      const dbRole = (profile?.role || 'candidate').toLowerCase();
      const allowed: Record<string, string[]> = {
        candidate: ['candidate'],
        recruiter: ['recruiter', 'evaluator', 'faculty'],
        admin: ['admin', 'super_admin', 'institution_admin', 'org_admin', 'placement_officer'],
      };
      if (role && allowed[role] && !allowed[role].includes(dbRole)) {
        await supabase.auth.signOut();
        const err: any = new Error('Access denied. This account does not match the selected workspace.');
        err.status = 403;
        throw err;
      }
      setUserRole(dbRole as any);
    }
    return data;
  };

  // Sign Out — completely clears session, cookies, and local state
  const signOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch { }
    try {
      await supabase.auth.signOut();
    } catch { }
    setUser(null);
    setUserRole(null);
    setSession(null);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.clear();
        localStorage.removeItem('supabase.auth.token');
        localStorage.removeItem('sb-refresh-token');
        localStorage.removeItem('sb-access-token');
        // Clear auth cookies on client side
        document.cookie = 'auth-token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT;';
      } catch { }
    }
  };

  // Send Password Reset Email
  const sendPasswordResetEmail = async (email: string) => {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl}/auth/callback?next=/reset-password`,
    });
    if (error) throw error;
  };

  // Update Password (after reset link clicked)
  const updatePassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  };

  // Get Current User
  const getCurrentUser = async () => {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error) throw error;
    return user;
  };

  // Check if Email is Verified
  const isEmailVerified = () => {
    return user?.email_confirmed_at !== null;
  };

  // Get User Profile from Database
  const getUserProfile = async () => {
    if (!user) return null;
    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', user.id)
      .single();
    if (error) throw error;
    return data;
  };

  // Get sidebar role from DB role
  const getSidebarRole = (): 'candidate' | 'recruiter' | 'admin' => {
    const roleMap: Record<string, 'candidate' | 'recruiter' | 'admin'> = {
      candidate: 'candidate',
      recruiter: 'recruiter',
      super_admin: 'admin',
      admin: 'admin',
      institution_admin: 'admin',
      org_admin: 'admin',
      placement_officer: 'admin',
      evaluator: 'recruiter',
      faculty: 'recruiter',
    };
    return roleMap[userRole ?? 'candidate'] ?? 'candidate';
  };

  const value = {
    user,
    session,
    loading,
    userRole,
    getSidebarRole,
    signUp,
    signIn,
    signOut,
    sendPasswordResetEmail,
    updatePassword,
    getCurrentUser,
    isEmailVerified,
    getUserProfile,
    getCsrfToken,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
