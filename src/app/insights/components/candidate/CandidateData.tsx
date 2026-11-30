'use client';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { trackEvent } from '@/lib/analytics';
import { candidateService } from '@/lib/services/interviewService';

export interface InterviewRow {
  id: string;
  status: string;
  overall_score: number | null;
  technical_score: number | null;
  communication_score: number | null;
  role_alignment_score: number | null;
  scheduled_at: string | null;
  completed_at: string | null;
  created_at: string;
  interview_type?: string | null;
  role?: string | null;
}

export interface SkillScore { key: string; label: string; score: number | null }

export interface CandidateStats {
  total: number;
  completed: number;
  scheduled: number;
  avgScore: number;
  recentAvg: number | null;
  latest: number | null;
  previous: number | null;
  streak: number;
  weekSessions: number[]; // Mon..Sun
  todayIndex: number;
  skills: SkillScore[];
  signal: { date: string; score: number; id: string; type?: string | null }[];
  next: InterviewRow | null;
}

interface Ctx {
  loading: boolean;
  firstName: string;
  interviews: InterviewRow[];
  pendingInvites: number;
  stats: CandidateStats;
}

const CandidateDataContext = createContext<Ctx | null>(null);

const isValidDate = (d: any): boolean => {
  if (!d) return false;
  const t = new Date(d).getTime();
  return !isNaN(t) && t > 0;
};

const when = (iv: InterviewRow) => iv?.completed_at || iv?.scheduled_at || iv?.created_at || new Date().toISOString();

const dayKey = (d: Date) => {
  try {
    return !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

function computeStats(interviews: InterviewRow[]): CandidateStats {
  const safeList = Array.isArray(interviews) ? interviews.filter(Boolean) : [];
  const completed = safeList.filter((i) => ['completed', 'evaluated'].includes(i.status)).length;
  const now = Date.now();
  const scheduledRows = safeList
    .filter((i) => i.status === 'scheduled' && isValidDate(i.scheduled_at) && new Date(i.scheduled_at!).getTime() >= now - 60 * 60 * 1000)
    .sort((a, b) => new Date(a.scheduled_at!).getTime() - new Date(b.scheduled_at!).getTime());

  const scored = safeList
    .filter((i) => typeof i.overall_score === 'number' && !isNaN(i.overall_score))
    .sort((a, b) => {
      const ta = isValidDate(when(a)) ? new Date(when(a)).getTime() : 0;
      const tb = isValidDate(when(b)) ? new Date(when(b)).getTime() : 0;
      return ta - tb;
    });
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : 0);
  const avgScore = avg(scored.map((i) => i.overall_score as number));
  const last3 = scored.slice(-3).map((i) => i.overall_score as number);

  const avgOf = (pick: (i: InterviewRow) => number | null | undefined) => {
    const vals = safeList.map(pick).filter((v): v is number => typeof v === 'number' && !isNaN(v));
    return vals.length ? avg(vals) : null;
  };

  // streak of consecutive active days ending today
  const days = new Set(
    safeList
      .filter((iv) => iv.status !== 'scheduled' && iv.status !== 'cancelled' && isValidDate(when(iv)) && new Date(when(iv)).getTime() <= now)
      .map((iv) => dayKey(new Date(when(iv)))),
  );
  let streak = 0;
  const cursor = new Date();
  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // sessions this week, Monday first
  const weekSessions = [0, 0, 0, 0, 0, 0, 0];
  const start = new Date();
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  start.setHours(0, 0, 0, 0);
  for (const iv of safeList) {
    if (iv.status === 'scheduled' || iv.status === 'cancelled') continue;
    if (!isValidDate(when(iv))) continue;
    const t = new Date(when(iv)).getTime();
    if (t > now) continue;
    const diff = Math.floor((t - start.getTime()) / 86400000);
    if (diff >= 0 && diff < 7) weekSessions[diff] += 1;
  }

  return {
    total: safeList.length,
    completed,
    scheduled: scheduledRows.length,
    avgScore,
    recentAvg: last3.length ? avg(last3) : null,
    latest: scored.length ? (scored[scored.length - 1].overall_score as number) : null,
    previous: scored.length > 1 ? (scored[scored.length - 2].overall_score as number) : null,
    streak,
    weekSessions,
    todayIndex: (new Date().getDay() + 6) % 7,
    skills: [
      { key: 'technical', label: 'Technical depth', score: avgOf((i) => i.technical_score) },
      { key: 'communication', label: 'Communication', score: avgOf((i) => i.communication_score) },
      { key: 'role', label: 'Role fit', score: avgOf((i) => i.role_alignment_score) },
    ],
    signal: scored.slice(-14).map((i) => ({
      date: isValidDate(when(i)) ? when(i) : new Date().toISOString(),
      score: i.overall_score as number,
      id: i.id || `iv-${Math.random()}`,
      type: i.interview_type,
    })),
    next: scheduledRows[0] ?? null,
  };
}

export function CandidateDataProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [interviews, setInterviews] = useState<InterviewRow[]>([]);
  const [pendingInvites, setPendingInvites] = useState(0);
  const [loading, setLoading] = useState(true);

  const firstName: string =
    user?.user_metadata?.full_name?.split(' ')[0] || user?.email?.split('@')[0] || 'there';

  useEffect(() => {
    if (!user) return;
    const key = `ga_signup_tracked_${user.id}`;
    if (typeof window !== 'undefined' && !sessionStorage.getItem(key)) {
      trackEvent('sign_up', { method: 'email', user_role: 'candidate', user_id: user.id });
      sessionStorage.setItem(key, '1');
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const supabase = createClient();
    let cancelled = false;

    const fetchData = async () => {
      try {
        const candidate = await candidateService.getByUserId(user.id);
        if (!candidate) {
          if (!cancelled) { setInterviews([]); setPendingInvites(0); setLoading(false); }
          return;
        }
        const [ivRes, bookingRes] = await Promise.all([
          supabase
            .from('interviews')
            .select('id, status, overall_score, technical_score, communication_score, role_alignment_score, scheduled_at, completed_at, created_at, interview_type, role')
            .eq('candidate_id', candidate.id)
            .order('created_at', { ascending: false })
            .limit(200),
          supabase.from('interview_bookings').select('id, confirmed').eq('candidate_id', candidate.id).eq('confirmed', false),
        ]);
        if (cancelled) return;
        const rows = (ivRes.data || []) as InterviewRow[];
        setInterviews(rows);
        setPendingInvites(bookingRes.data?.length || 0);
        if (rows.length >= 1 && typeof window !== 'undefined' && !localStorage.getItem(`ga_first_interview_${user.id}`)) {
          trackEvent('first_interview_start', { user_role: 'candidate', user_id: user.id });
          localStorage.setItem(`ga_first_interview_${user.id}`, '1');
        }
      } catch (err) {
        console.error('Dashboard load error:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchData();

    // Supabase Realtime channel across candidate interviews and bookings with unique ID
    const channelId = `candidate-kpi-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    let channel: any = null;
    try {
      channel = supabase
        .channel(channelId)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'interviews' }, () => {
          if (!cancelled) void fetchData();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'interview_bookings' }, () => {
          if (!cancelled) void fetchData();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'interview_results' }, () => {
          if (!cancelled) void fetchData();
        })
        .subscribe();
    } catch (e) {
      console.warn('Candidate realtime channel error:', e);
    }

    // Resilient fallback: periodic sync every 5 seconds + window focus listener
    const handleSync = () => {
      if (!cancelled && document.visibilityState === 'visible') void fetchData();
    };
    window.addEventListener('focus', handleSync);
    document.addEventListener('visibilitychange', handleSync);
    const pollTimer = setInterval(handleSync, 5000);

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      window.removeEventListener('focus', handleSync);
      document.removeEventListener('visibilitychange', handleSync);
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {}
      }
    };
  }, [user]);

  const stats = useMemo(() => computeStats(interviews), [interviews]);
  const value = useMemo(() => ({ loading, firstName, interviews, pendingInvites, stats }), [loading, firstName, interviews, pendingInvites, stats]);
  return <CandidateDataContext.Provider value={value}>{children}</CandidateDataContext.Provider>;
}

export function useCandidateData() {
  const ctx = useContext(CandidateDataContext);
  if (!ctx) throw new Error('useCandidateData must be used inside CandidateDataProvider');
  return ctx;
}

export function useOptionalCandidateData() {
  return useContext(CandidateDataContext);
}
