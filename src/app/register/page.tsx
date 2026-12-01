'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import LoginStage from '@/app/login/LoginStage';
import { Wordmark } from '@/components/shell/BrandMark';
import {
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Lock,
  User,
  Briefcase,
  GraduationCap,
  CheckCircle,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';

export default function RegisterPage() {
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'candidate' | 'recruiter'>('candidate');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Registration failed');
      }

      setSuccess(true);
      setTimeout(() => {
        router.push(role === 'recruiter' ? '/login?role=recruiter' : '/login?role=candidate');
      }, 2000);
    } catch (err: any) {
      setError(err?.message || 'An unexpected error occurred during registration.');
    } finally {
      setLoading(false);
    }
  };

  const loginHref = role === 'recruiter' ? '/login?role=recruiter' : '/login?role=candidate';

  const shell = (content: React.ReactNode) => (
    <div className="min-h-screen lg:h-screen lg:max-h-screen flex bg-background lg:overflow-hidden">
      <LoginStage />
      <div className="flex-1 flex flex-col min-h-screen lg:h-screen lg:max-h-screen overflow-y-auto">
        <div className="lg:hidden tile-cobalt px-5 h-14 flex items-center shrink-0">
          <Wordmark />
        </div>
        <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-6 my-auto">
          <div className="w-full max-w-[420px]">{content}</div>
        </div>
        <p className="w-full max-w-[420px] mx-auto px-4 pb-3 text-[11px] leading-relaxed text-ink-3 text-center shrink-0">
          By creating an account, you get instant access to AI-powered interview practice and structured reports.
        </p>
      </div>
    </div>
  );

  if (success) {
    return shell(
      <div className="surface p-7 sm:p-8 text-center border border-border shadow-xs">
        <div className="flex justify-center mb-4">
          <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
            <CheckCircle size={28} className="text-emerald-600" />
          </div>
        </div>
        <h1 className="font-display text-[26px] font-800 tracking-[-0.02em] text-foreground">Account created</h1>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          A verification email has been sent to <strong className="text-foreground">{email}</strong>.
        </p>
        <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed mb-6">
          Confirm your email address before signing in to activate your workspace.
        </p>
        <Link href={loginHref} className="btn btn-primary w-full h-11 rounded-xl font-bold">
          Go to Sign In <ArrowRight size={15} />
        </Link>
      </div>
    );
  }

  return shell(
    <>
      <Link
        href={loginHref}
        className="inline-flex items-center gap-1.5 text-[12.5px] font-600 text-muted-foreground hover:text-foreground mb-4 transition-colors"
      >
        <ArrowLeft size={14} /> Back to sign in
      </Link>

      <h1 className="font-display text-[28px] sm:text-[30px] leading-[1.08] font-800 tracking-[-0.025em] text-foreground">
        Create your account.
      </h1>
      <p className="mt-1 text-[13px] text-muted-foreground">
        Set up your AI Smart Interviewer workspace in under a minute.
      </p>

      {error && (
        <div className="mt-4 rounded-xl border border-danger-border bg-danger-bg px-3.5 py-2.5 text-[12.5px] text-danger" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" autoComplete="off">
        {/* Role Toggle: Candidate vs Recruiter */}
        <div>
          <label className="block text-[12px] font-600 text-foreground mb-1.5">I am joining as</label>
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-muted/80 border border-border">
            <button
              type="button"
              onClick={() => setRole('candidate')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${
                role === 'candidate'
                  ? 'bg-card text-foreground shadow-xs border border-border font-bold ring-1 ring-primary/20'
                  : 'text-muted-foreground hover:text-foreground hover:bg-card/40'
              }`}
            >
              <GraduationCap size={16} className={role === 'candidate' ? 'text-primary' : 'text-muted-foreground'} />
              <span>Candidate</span>
            </button>
            <button
              type="button"
              onClick={() => setRole('recruiter')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${
                role === 'recruiter'
                  ? 'bg-card text-foreground shadow-xs border border-border font-bold ring-1 ring-primary/20'
                  : 'text-muted-foreground hover:text-foreground hover:bg-card/40'
              }`}
            >
              <Briefcase size={16} className={role === 'recruiter' ? 'text-primary' : 'text-muted-foreground'} />
              <span>Recruiter</span>
            </button>
          </div>
        </div>

        {/* Full Name */}
        <div>
          <label htmlFor="register-name" className="block text-[12px] font-600 text-foreground mb-1">
            Full name
          </label>
          <div className="relative">
            <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
            <input
              id="register-name"
              type="text"
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              required
              disabled={loading}
              placeholder="Jordan Callaway"
              className="field h-10 text-[13.5px] pl-9 disabled:opacity-50"
            />
          </div>
        </div>

        {/* Email */}
        <div>
          <label htmlFor="register-email" className="block text-[12px] font-600 text-foreground mb-1">
            Email address
          </label>
          <div className="relative">
            <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
            <input
              id="register-email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              disabled={loading}
              placeholder={role === 'recruiter' ? 'you@company.com' : 'you@example.com'}
              className="field h-10 text-[13.5px] pl-9 disabled:opacity-50"
            />
          </div>
        </div>

        {/* Password & Confirm Password */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="register-password" className="block text-[12px] font-600 text-foreground mb-1">
              Password
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                disabled={loading}
                placeholder="Min. 6 chars"
                className="field h-10 text-[13.5px] pl-9 pr-9 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 grid place-items-center rounded-md text-ink-3 hover:text-foreground hover:bg-muted transition-colors"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="register-confirm" className="block text-[12px] font-600 text-foreground mb-1">
              Confirm password
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
              <input
                id="register-confirm"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                required
                disabled={loading}
                placeholder="Re-enter"
                className="field h-10 text-[13.5px] pl-9 pr-9 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(v => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 grid place-items-center rounded-md text-ink-3 hover:text-foreground hover:bg-muted transition-colors"
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
              >
                {showConfirm ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={loading}
          className="btn btn-primary w-full h-11 text-[13.5px] font-bold rounded-xl !mt-4"
        >
          {loading && <Loader2 size={15} className="animate-spin" />}
          {loading ? 'Creating account…' : `Create ${role === 'recruiter' ? 'Recruiter' : 'Candidate'} Account`}
        </button>
      </form>

      <p className="mt-4 text-[12.5px] text-ink-2 text-center">
        Already have an account?{' '}
        <Link href={loginHref} className="text-primary font-600 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
