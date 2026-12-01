'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { Eye, EyeOff, Loader2, Mail, Lock, ChevronDown, ChevronUp, FlaskConical, ShieldAlert, Clock, ArrowLeft, GraduationCap, Briefcase, Shield } from 'lucide-react';
import { toast } from 'sonner';
import LoginStage from './LoginStage';
import { Wordmark } from '@/components/shell/BrandMark';
import MFAVerifyModal from '@/components/MFAVerifyModal';
import { requiresMFA } from '@/lib/security/mfa';

const SHOW_TEST_CREDENTIALS = true;

const TEST_CREDENTIALS = [
  { role: 'Candidate', email: 'candidate@test.ai' },
  { role: 'Recruiter', email: 'recruiter@test.ai' },
  { role: 'Placement officer', email: 'placement@test.ai' },
  { role: 'Evaluator', email: 'evaluator@test.ai' },
  { role: 'Faculty', email: 'faculty@test.ai' },
  { role: 'Organization admin', email: 'orgadmin@test.ai' },
  { role: 'Institution admin', email: 'instadmin@test.ai' },
  { role: 'Super admin', email: 'superadmin@test.ai' },
];

const TEST_PASSWORD = 'TestPass@123';

function getCsrfHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (typeof document === 'undefined') return headers;
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
  if (match) headers['x-csrf-token'] = decodeURIComponent(match[1]);
  return headers;
}

const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000;

function getLockoutState(): { attempts: number; lockedUntil: number | null } {
  try {
    const raw = sessionStorage.getItem('__login_guard__');
    if (!raw) return { attempts: 0, lockedUntil: null };
    return JSON.parse(raw);
  } catch {
    return { attempts: 0, lockedUntil: null };
  }
}

function saveLockoutState(state: { attempts: number; lockedUntil: number | null }) {
  try { sessionStorage.setItem('__login_guard__', JSON.stringify(state)); } catch { }
}

function clearLockoutState() {
  try { sessionStorage.removeItem('__login_guard__'); } catch { }
}

function formatSeconds(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

type PageMode = 'login' | 'forgot';

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn, signOut, sendPasswordResetEmail } = useAuth();

  const [mode, setMode] = useState<PageMode>('login');
  const [selectedRole, setSelectedRole] = useState<'candidate' | 'recruiter' | 'admin'>('candidate');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showTestCreds, setShowTestCreds] = useState(false);

  // Clear any cached credentials on page mount so fields start 100% fresh every time
  useEffect(() => {
    setEmail('');
    setPassword('');
    setError('');
  }, []);

  // Sync role from query parameter if provided (e.g. /login?role=recruiter)
  useEffect(() => {
    const r = searchParams.get('role');
    if (r === 'recruiter' || r === 'candidate' || r === 'admin') {
      setSelectedRole(r);
      setEmail('');
      setPassword('');
      setError('');
    }
  }, [searchParams]);

  const handleRoleChange = (role: 'candidate' | 'recruiter' | 'admin') => {
    setSelectedRole(role);
    setEmail('');
    setPassword('');
    setError('');
  };

  // MFA state
  const [showMFAModal, setShowMFAModal] = useState(false);
  const [pendingUserRole, setPendingUserRole] = useState('');

  // Brute-force protection state
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [countdown, setCountdown] = useState(0);

  // Load lockout state from sessionStorage on mount
  useEffect(() => {
    const state = getLockoutState();
    const now = Date.now();
    if (state.lockedUntil && state.lockedUntil > now) {
      setLockedUntil(state.lockedUntil);
      setCountdown(Math.ceil((state.lockedUntil - now) / 1000));
    } else if (state.lockedUntil && state.lockedUntil <= now) {
      // Lockout expired — reset
      clearLockoutState();
    } else {
      setFailedAttempts(state.attempts);
    }
  }, []);

  // Countdown timer
  useEffect(() => {
    if (!lockedUntil) return;
    const interval = setInterval(() => {
      const remaining = Math.ceil((lockedUntil - Date.now()) / 1000);
      if (remaining <= 0) {
        setLockedUntil(null);
        setCountdown(0);
        setFailedAttempts(0);
        clearLockoutState();
        clearInterval(interval);
      } else {
        setCountdown(remaining);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [lockedUntil]);

  const isLocked = lockedUntil !== null && lockedUntil > Date.now();

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(email.trim().toLowerCase());
      setSuccessMsg('Password reset link sent! Check your inbox and follow the link to reset your password.');
    } catch (err: any) {
      setError(err?.message || 'Failed to send reset email. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Client-side lockout check
    if (isLocked) {
      setError(`Too many failed attempts. Please wait ${formatSeconds(countdown)} before trying again.`);
      return;
    }

    // Basic client-side input validation
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const loginResult = await signIn(normalizedEmail, password, selectedRole);

      const resolvedRole = loginResult?.user?.role || selectedRole;
      const defaultDest =
        resolvedRole === 'super_admin' || normalizedEmail === 'superadmin@test.ai'
          ? '/super-admin'
          : resolvedRole === 'admin'
            ? '/admin-dashboard'
            : resolvedRole === 'institution_admin'
              ? '/institution-admin'
              : resolvedRole === 'org_admin'
                ? '/org-admin'
                : resolvedRole === 'recruiter'
                  ? '/recruiter-dashboard'
                  : '/insights';
      const targetDestination = loginResult?.redirectTo || defaultDest;

      const workspaceLabel =
        resolvedRole === 'super_admin' || resolvedRole === 'admin'
          ? 'Admin'
          : resolvedRole === 'recruiter'
            ? 'Recruiter'
            : 'Candidate';

      if (loginResult?.user) {
        clearLockoutState();
        const next = searchParams.get('next');
        const destination = (next && next !== '/insights') ? next : targetDestination;
        toast.success(`Welcome back! Signed in to ${workspaceLabel} Workspace.`);
        router.push(destination);
        router.refresh();
        return;
      }

      // Check if email is confirmed
      const supabase = (await import('@/lib/supabase/client')).createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user && !user.email_confirmed_at) {
        await signOut();
        setError('Please verify your email address before signing in. Check your inbox for a confirmation link.');
        setLoading(false);
        return;
      }

      // Check user role against DB profile without mutating stored role
      if (user) {
        const { data: dbProfile } = await supabase
          .from('user_profiles')
          .select('role')
          .eq('id', user.id)
          .single();

        const role = (dbProfile?.role || 'candidate').toLowerCase();
        const workspaceAllowed: Record<string, string[]> = {
          candidate: ['candidate'],
          recruiter: ['recruiter', 'evaluator', 'faculty'],
          admin: ['admin', 'super_admin', 'institution_admin', 'org_admin', 'placement_officer'],
        };

        if (!workspaceAllowed[selectedRole]?.includes(role)) {
          await signOut();
          setError('Access denied. This account does not match the selected workspace.');
          setLoading(false);
          return;
        }

        // Write audit log for successful login
        try {
          await fetch('/api/audit-logs', {
            method: 'POST',
            headers: getCsrfHeaders(),
            body: JSON.stringify({
              action: 'login',
              outcome: 'success',
              user_email: user.email,
              user_role: role,
              details: { method: 'password' },
            }),
          });
        } catch { }

        // Require MFA for privileged roles
        if (requiresMFA(role)) {
          setPendingUserRole(role);
          setShowMFAModal(true);
          setLoading(false);
          return;
        }

        clearLockoutState();
        const next = searchParams.get('next');
        const destination = (next && next !== '/insights') ? next : targetDestination;
        toast.success(`Welcome back! Signed in to ${selectedRole === 'recruiter' ? 'Recruiter' : 'Candidate'} Workspace.`);
        router.push(destination);
        router.refresh();
        return;
      }

      // Success — clear lockout state
      clearLockoutState();
      const next = searchParams.get('next');
      const destination = (next && next !== '/insights') ? next : targetDestination;
      toast.success(`Welcome back! Signed in to ${selectedRole === 'recruiter' ? 'Recruiter' : 'Candidate'} Workspace.`);
      router.push(destination);
      router.refresh();
    } catch (err: any) {
      // If role mismatch (403 Access Denied), display immediately without replacing with generic credentials error
      if (err?.status === 403 || /access denied/i.test(err?.message || '')) {
        setError(err?.message || 'Access denied. Your credentials do not match this workspace.');
        setLoading(false);
        return;
      }

      const newAttempts = failedAttempts + 1;
      setFailedAttempts(newAttempts);

      // Write audit log for failed login
      try {
        await fetch('/api/audit-logs', {
          method: 'POST',
          headers: getCsrfHeaders(),
          body: JSON.stringify({
            action: 'login_failed',
            outcome: 'failure',
            user_email: email.trim().toLowerCase(),
            details: { attempts: newAttempts },
          }),
        });
      } catch { }

      // Apply lockout after MAX_ATTEMPTS failures
      if (newAttempts >= MAX_ATTEMPTS) {
        const lockUntil = Date.now() + LOCKOUT_DURATION_MS;
        setLockedUntil(lockUntil);
        setCountdown(Math.ceil(LOCKOUT_DURATION_MS / 1000));
        saveLockoutState({ attempts: newAttempts, lockedUntil: lockUntil });
        setError(`Too many failed attempts. Account temporarily locked for ${formatSeconds(Math.ceil(LOCKOUT_DURATION_MS / 1000))}.`);

        // Send security alert to admins
        try {
          await fetch('/api/security-events', {
            method: 'POST',
            headers: getCsrfHeaders(),
            body: JSON.stringify({
              eventType: 'failed_login',
              userEmail: email.trim().toLowerCase(),
              details: `${newAttempts} failed login attempts`,
            }),
          });
        } catch { }
      } else {
        saveLockoutState({ attempts: newAttempts, lockedUntil: null });
        const remaining = MAX_ATTEMPTS - newAttempts;
        setError(
          remaining <= 2
            ? `Invalid credentials. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before temporary lockout.`
            : 'Invalid email or password. Please try again.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const fillCredentials = (testEmail: string, roleName?: string) => {
    setEmail(testEmail);
    setPassword(TEST_PASSWORD);
    setError('');
    if (roleName) {
      const isAdmin = ['Super admin', 'Placement officer', 'Organization admin', 'Institution admin'].includes(roleName);
      const isRecruiter = ['Recruiter', 'Evaluator', 'Faculty'].includes(roleName);
      setSelectedRole(isAdmin ? 'admin' : isRecruiter ? 'recruiter' : 'candidate');
    } else if (testEmail.includes('admin') || testEmail.includes('placement')) {
      setSelectedRole('admin');
    } else if (testEmail.includes('recruiter') || testEmail.includes('evaluator') || testEmail.includes('faculty')) {
      setSelectedRole('recruiter');
    } else {
      setSelectedRole('candidate');
    }
  };

  const demoPanel = SHOW_TEST_CREDENTIALS && (
    <div className="mt-3 rounded-2xl bg-card border border-border/70 overflow-hidden shadow-xs">
      <button
        type="button"
        onClick={() => setShowTestCreds(!showTestCreds)}
        className="w-full flex items-center justify-between gap-2 px-3.5 h-9 text-left hover:bg-muted/50 transition-colors"
        aria-expanded={showTestCreds}
      >
        <span className="flex items-center gap-1.5 text-[12px] font-600 text-foreground">
          <FlaskConical size={13} className="text-primary" />
          Quick demo logins
        </span>
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span>Pwd: <code className="rounded bg-muted px-1 py-0.5 text-[11px] font-mono text-foreground">{TEST_PASSWORD}</code></span>
          {showTestCreds ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </span>
      </button>
      {showTestCreds && (
        <div className="p-2 pt-1.5 grid grid-cols-2 gap-1 border-t border-border/50 max-h-[140px] overflow-y-auto">
          {TEST_CREDENTIALS.map((cred) => {
            const selected = email === cred.email;
            return (
              <button
                key={cred.email}
                type="button"
                onClick={() => fillCredentials(cred.email, cred.role)}
                disabled={isLocked}
                className={`text-left rounded-lg px-2.5 py-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${selected ? 'bg-foreground text-background' : 'hover:bg-muted text-foreground'
                  }`}
              >
                <span className="block text-[12px] font-700 leading-tight truncate">{cred.role}</span>
                <span className={`block text-[10.5px] truncate ${selected ? 'text-background/80' : 'text-muted-foreground'}`}>{cred.email}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const shell = (content: React.ReactNode) => (
    <div className="h-screen max-h-screen flex bg-background overflow-hidden">
      <LoginStage />
      <div className="flex-1 flex flex-col h-screen max-h-screen overflow-y-auto">
        <div className="lg:hidden tile-cobalt px-5 h-14 flex items-center shrink-0">
          <Wordmark />
        </div>
        <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-3 my-auto">
          <div className="w-full max-w-[390px]">{content}</div>
        </div>
        <p className="w-full max-w-[390px] mx-auto px-4 pb-2.5 text-[11px] leading-relaxed text-ink-3 text-center shrink-0">
          Protected by account lockout after five failed attempts and multi-factor sign-in.
        </p>
      </div>
    </div>
  );

  // ── Forgot Password View ──────────────────────────────────────────────────
  if (mode === 'forgot') {
    return shell(
      <>
        <button
          type="button"
          onClick={() => { setMode('login'); setError(''); setSuccessMsg(''); }}
          className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground mb-8"
        >
          <ArrowLeft size={14} /> Back to sign in
        </button>
        <h1 className="font-display text-[40px] leading-[1] font-800 tracking-[-0.03em] text-foreground">Reset your password</h1>
        <p className="mt-2 text-[14px] text-muted-foreground">Enter the email you sign in with and we’ll send a link to choose a new password.</p>

        {successMsg && (
          <div className="mt-6 rounded-xl border border-success-border bg-success-bg px-4 py-3 text-sm text-success" role="status">
            {successMsg}
          </div>
        )}
        {error && (
          <div className="mt-6 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger" role="alert">
            {error}
          </div>
        )}

        {!successMsg && (
          <form onSubmit={handleForgotPassword} className="mt-8 space-y-5">
            <div>
              <label htmlFor="reset-email" className="block text-[13px] font-600 text-foreground mb-2">Email</label>
              <input
                id="reset-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@company.com"
                autoComplete="email"
                className="field"
              />
            </div>
            <button type="submit" disabled={loading} className="btn btn-lg btn-primary w-full">
              {loading && <Loader2 size={16} className="animate-spin" />}
              {loading ? 'Sending link…' : 'Send reset link'}
            </button>
          </form>
        )}
      </>,
    );
  }

  // ── Login View ────────────────────────────────────────────────────────────
  return shell(
    <>
      {showMFAModal && (
        <MFAVerifyModal
          userRole={pendingUserRole}
          onVerified={() => {
            setShowMFAModal(false);
            clearLockoutState();
            const targetDestination = selectedRole === 'recruiter' ? '/recruiter-dashboard' : '/insights';
            const next = searchParams.get('next');
            router.push((next && next !== '/insights') ? next : targetDestination);
            router.refresh();
          }}
          onCancel={async () => {
            setShowMFAModal(false);
            await signOut();
            setError('MFA verification cancelled. Please sign in again.');
          }}
        />
      )}

      <h1 className="font-display text-[26px] sm:text-[28px] leading-[1.1] font-800 tracking-[-0.025em] text-foreground">Welcome back.</h1>
      <p className="mt-0.5 text-[12.5px] text-muted-foreground">Sign in to your AI Smart Interviewer workspace.</p>

      {isLocked && (
        <div className="mt-3 rounded-xl border border-warning-border bg-warning-bg px-3.5 py-2.5 flex items-start gap-2.5" role="alert">
          <ShieldAlert size={15} className="text-warning mt-0.5 shrink-0" />
          <div>
            <p className="text-[12.5px] font-600 text-warning">Sign-in paused after too many attempts</p>
            <p className="text-[11.5px] text-warning/90 mt-0.5 flex items-center gap-1">
              <Clock size={11} /> Try again in <span className="font-600 tabular-nums">{formatSeconds(countdown)}</span>
            </p>
          </div>
        </div>
      )}

      {error && !isLocked && (
        <div className="mt-3 rounded-xl border border-danger-border bg-danger-bg px-3.5 py-2.5 text-[12.5px] text-danger" role="alert">
          {error}
        </div>
      )}

      {!isLocked && failedAttempts > 0 && failedAttempts < MAX_ATTEMPTS && !error && (
        <div className="mt-3 rounded-xl border border-warning-border bg-warning-bg px-3.5 py-2 text-[12px] text-warning flex items-center gap-2">
          <ShieldAlert size={13} className="shrink-0" />
          {MAX_ATTEMPTS - failedAttempts} attempt{MAX_ATTEMPTS - failedAttempts === 1 ? '' : 's'} left before sign-in pauses for five minutes
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-3 space-y-2.5" autoComplete="off">
        {/* Workspace Role Selector: Candidate vs Recruiter vs Admin */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-muted/80 border border-border">
          <button
            type="button"
            onClick={() => handleRoleChange('candidate')}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${selectedRole === 'candidate'
                ? 'bg-card text-foreground shadow-xs border border-border font-bold ring-1 ring-primary/20'
                : 'text-muted-foreground hover:text-foreground hover:bg-card/40'
              }`}
          >
            <GraduationCap size={15} className={selectedRole === 'candidate' ? 'text-primary' : 'text-muted-foreground'} />
            <span>Candidate</span>
          </button>
          <button
            type="button"
            onClick={() => handleRoleChange('recruiter')}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${selectedRole === 'recruiter'
                ? 'bg-card text-foreground shadow-xs border border-border font-bold ring-1 ring-primary/20'
                : 'text-muted-foreground hover:text-foreground hover:bg-card/40'
              }`}
          >
            <Briefcase size={15} className={selectedRole === 'recruiter' ? 'text-primary' : 'text-muted-foreground'} />
            <span>Recruiter</span>
          </button>
          <button
            type="button"
            onClick={() => handleRoleChange('admin')}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${selectedRole === 'admin'
                ? 'bg-card text-foreground shadow-xs border border-border font-bold ring-1 ring-primary/20'
                : 'text-muted-foreground hover:text-foreground hover:bg-card/40'
              }`}
          >
            <Shield size={15} className={selectedRole === 'admin' ? 'text-primary' : 'text-muted-foreground'} />
            <span>Admin</span>
          </button>
        </div>

        <div>
          <label htmlFor="login-email" className="block text-[12px] font-600 text-foreground mb-1">Email</label>
          <div className="relative">
            <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
            <input
              id="login-email"
              name="login_email_fresh"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={isLocked || loading}
              placeholder={
                selectedRole === 'admin'
                  ? 'Enter admin email'
                  : selectedRole === 'recruiter'
                    ? 'Enter recruiter email'
                    : 'Enter candidate email'
              }
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck="false"
              maxLength={254}
              className="field h-10 text-[13.5px] pl-9 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="login-password" className="block text-[12px] font-600 text-foreground">Password</label>
            <button
              type="button"
              onClick={() => { setMode('forgot'); setError(''); }}
              className="text-[12px] font-500 text-primary hover:underline"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
            <input
              id="login-password"
              name="login_password_fresh"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={isLocked || loading}
              placeholder="Enter your password"
              autoComplete="new-password"
              maxLength={128}
              className="field h-10 text-[13.5px] pl-9 pr-10 disabled:opacity-50 disabled:cursor-not-allowed"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              disabled={isLocked || loading}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 grid place-items-center rounded-md text-ink-3 hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>

        <button type="submit" disabled={loading || isLocked} className="btn btn-primary w-full h-10 text-[13.5px] font-bold rounded-xl !mt-2.5">
          {loading && <Loader2 size={15} className="animate-spin" />}
          {isLocked ? (
            <span className="flex items-center gap-1.5"><Clock size={13} /> Paused for {formatSeconds(countdown)}</span>
          ) : loading ? 'Signing in…' : `Sign in as ${selectedRole === 'admin' ? 'Admin' : selectedRole === 'recruiter' ? 'Recruiter' : 'Candidate'}`}
        </button>
      </form>

      <p className="mt-2 text-[12px] text-ink-2 text-center">
        New here?{' '}
        <Link href="/register" className="text-primary font-600 hover:underline">Create an account</Link>
      </p>

      {demoPanel}
    </>,
  );
}
