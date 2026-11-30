'use client';
import React, { useMemo } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Clock, Mic, PlayCircle } from 'lucide-react';
import {
  CandidateDataProvider,
  useCandidateData,
  useOptionalCandidateData,
  InterviewRow,
} from '@/app/insights/components/candidate/CandidateData';

const PRACTICE_TASKS = [
  {
    id: 'm1',
    title: 'Placement-ready self-introduction',
    description: 'A two-minute introduction for a software role.',
    duration: '2 min',
    href: '/interview-setup',
  },
  {
    id: 'm2',
    title: 'Talk through a data-structures problem',
    description: 'Explain your thinking out loud while you solve it.',
    duration: '5 min',
    href: '/interview-setup',
  },
  {
    id: 'm3',
    title: 'A teamwork story in STAR format',
    description: 'Situation, task, action, result — in under three minutes.',
    duration: '3 min',
    href: '/interview-setup',
  },
];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function Panel({ title, aside, children, className = '', ...rest }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`surface p-7 ${className}`} {...rest}>
      <div className="flex items-baseline justify-between gap-4 mb-5">
        <h2 className="font-display text-[22px] font-700 text-foreground">{title}</h2>
        {aside && <div className="text-[13px] text-muted-foreground">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

function band(score: number) {
  if (score >= 75) return { bar: 'bg-signal', text: 'text-success' };
  if (score >= 60) return { bar: 'bg-primary', text: 'text-primary' };
  return { bar: 'bg-gold', text: 'text-warning' };
}

function safeDateStr(raw?: string | null, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  if (!raw) return '—';
  try {
    const d = new Date(raw);
    return !isNaN(d.getTime()) ? d.toLocaleDateString('en-IN', opts) : '—';
  } catch {
    return '—';
  }
}

/* ── Hero ──────────────────────────────────────────────────────────────── */
function headline(r: number | null) {
  if (r == null) return 'Start with one mock interview.';
  if (r >= 75) return 'You are interview-ready.';
  if (r >= 60) return 'You are nearly interview-ready.';
  return 'You are building momentum.';
}

function Hero() {
  const { stats, loading } = useCandidateData();
  const delta = stats.latest != null && stats.previous != null ? stats.latest - stats.previous : null;
  const r = stats.recentAvg;
  return (
    <section className="tile tile-cobalt lg:col-span-8 relative overflow-hidden p-8 sm:p-9 flex flex-wrap items-end justify-between gap-7" data-tour="candidate-signal">
      <div aria-hidden className="slow-spin absolute -right-16 -top-16 w-64 h-64 rounded-full border-[34px] border-white/15 border-t-[#38BDF8]" />
      <div className="relative flex-1 min-w-[260px] flex flex-col gap-3.5">
        {delta != null && delta !== 0 && (
          <span className="self-start px-3.5 py-2 rounded-full bg-[#FFFFFF] text-[#12131A] text-[13.5px] font-700">
            {delta > 0 ? 'Up' : 'Down'} {Math.abs(delta)} point{Math.abs(delta) === 1 ? '' : 's'}
          </span>
        )}
        <h2 className="font-display text-[40px] sm:text-[54px] leading-[0.98] font-800 tracking-[-0.03em]">{loading ? ' ' : headline(r)}</h2>
        <p className="text-[16px] leading-relaxed max-w-[420px] text-white/90">
          {r == null
            ? 'It takes about twenty minutes and sets the baseline everything else is measured against.'
            : `Your last ${Math.min(3, stats.signal.length)} scored interviews average ${r}. Keep the rhythm with one more session this week.`}
        </p>
        <div className="flex flex-wrap gap-3 mt-2">
          <Link href="/interview-setup" className="btn btn-lg bg-[#0284C7] text-white hover:bg-[#0369A1]"><Mic size={17} /> Start mock interview</Link>
          <Link href="/interview-results" className="btn btn-lg text-white ring-2 ring-inset ring-white">View results</Link>
        </div>
      </div>
      {r != null && (
        <div className="relative flex items-baseline gap-1.5">
          <span className="font-display text-[120px] sm:text-[160px] leading-[0.8] font-800 tracking-[-0.06em] tabular-nums">{r}</span>
          <span className="text-[17px] font-600">/100</span>
        </div>
      )}
    </section>
  );
}

/* ── Next interview ────────────────────────────────────────────────────── */
function NextTile() {
  const { stats, pendingInvites } = useCandidateData();
  const next = stats.next;
  if (next?.scheduled_at) {
    const d = new Date(next.scheduled_at);
    const valid = !isNaN(d.getTime());
    const days = valid ? Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000) : 0;
    const rel = !valid ? 'Upcoming' : days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
    const timeStr = valid ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—';
    return (
      <section className="tile tile-sun lg:col-span-4 p-8 flex flex-col gap-2.5" style={{ animationDelay: '80ms' }}>
        <p className="text-[15px] font-700">{rel}</p>
        <p className="font-display text-[52px] leading-[0.95] font-800 tracking-[-0.03em]">{timeStr}</p>
        <p className="text-[18px] font-700 mt-1">{next.role || 'Interview'}</p>
        <p className="text-[14.5px] text-[#4A3B00] capitalize">{next.interview_type ? `${next.interview_type} interview` : 'Interview'}</p>
        <div className="mt-auto pt-4 flex gap-2">
          <Link href="/interview-setup" className="btn btn-lg bg-[#12131A] text-white flex-1">Prepare now</Link>
          <Link href="/interview-calendar" className="btn btn-lg ring-2 ring-inset ring-[#12131A] text-[#12131A]">Calendar</Link>
        </div>
      </section>
    );
  }
  return (
    <section className="tile tile-sun lg:col-span-4 p-8 flex flex-col gap-2.5" style={{ animationDelay: '80ms' }}>
      <p className="text-[15px] font-700">Nothing scheduled</p>
      <p className="font-display text-[40px] leading-[1] font-800 tracking-[-0.03em]">
        {pendingInvites > 0 ? `${pendingInvites} invitation${pendingInvites === 1 ? '' : 's'} waiting` : 'Book a real interview'}
      </p>
      <p className="text-[14.5px] text-[#4A3B00]">Pick a time that suits you and we will remind you before it starts.</p>
      <Link href={pendingInvites > 0 ? '/invitations' : '/book-interview'} className="btn btn-lg bg-[#12131A] text-white mt-auto">
        {pendingInvites > 0 ? 'Review invitations' : 'Book a slot'}
      </Link>
    </section>
  );
}

/* ── Score by interview ────────────────────────────────────────────────── */
function ScoreBars() {
  const { stats } = useCandidateData();
  const pts = stats.signal.slice(-6);
  return (
    <section className="tile tile-white lg:col-span-5 p-8 flex flex-col gap-4" style={{ animationDelay: '160ms' }}>
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-[24px] font-700">Score by interview</h2>
        {stats.avgScore > 0 && <span className="text-[14px] text-muted-foreground">average {stats.avgScore}</span>}
      </div>
      {pts.length === 0 ? (
        <div className="flex-1 min-h-[200px] grid place-items-center text-center text-[15px] text-ink-2">Your scores appear here after your first interview.</div>
      ) : (
        <div
          role="img"
          aria-label={`Scores for your last ${pts.length} interviews: ${pts.map((p) => p.score).join(', ')}`}
          className="grid gap-4 items-end h-[220px]"
          style={{ gridTemplateColumns: `repeat(${pts.length}, minmax(0, 1fr))` }}
        >
          {pts.map((p, i) => (
            <div key={p.id} className="h-full flex flex-col items-center justify-end gap-2">
              <span className="font-display text-[22px] font-800 tabular-nums">{p.score}</span>
              <span
                className={`bar-grow w-full rounded-[18px] ${i === pts.length - 1 ? 'bg-primary' : 'bg-primary/20'}`}
                style={{ height: `${Math.max(8, (p.score / 100) * 150)}px`, animationDelay: `${i * 120}ms` }}
              />
              <span className="text-[12.5px] text-muted-foreground whitespace-nowrap">
                {safeDateStr(p.date)}
              </span>
            </div>
          ))}
        </div>
      )}
      <Link href="/interview-history" className="text-[14px] font-700 text-primary hover:underline self-start">See full history</Link>
    </section>
  );
}

/* ── Warm-up with the AI interviewer ───────────────────────────────────── */
const BAR_TINTS = ['#38BDF8', '#FFFFFF', '#0284C7', '#BAE6FD'];

function WarmUp() {
  const task = PRACTICE_TASKS[new Date().getDate() % PRACTICE_TASKS.length];
  return (
    <section className="tile tile-ink lg:col-span-4 p-8 flex flex-col gap-4" style={{ animationDelay: '240ms' }}>
      <div className="flex items-center justify-between">
        <p className="text-[15px] font-700">AI interviewer</p>
        <span className="px-3 py-1.5 rounded-full bg-[#C8F3DC] text-[#0B3D25] text-[13px] font-700">Ready</span>
      </div>
      <div aria-hidden className="h-[68px] flex items-center gap-1.5">
        {Array.from({ length: 16 }, (_, i) => (
          <span key={i} className="voice-bar flex-1 h-full rounded-full" style={{ background: BAR_TINTS[i % 4], animationDelay: `${i * 80}ms` }} />
        ))}
      </div>
      <p className="text-[13px] text-white/70 flex items-center gap-1.5"><Clock size={13} /> Today’s warm-up, {task.duration}</p>
      <p className="font-display text-[23px] leading-[1.2] font-500">{task.title}</p>
      <Link href={task.href} className="btn btn-light self-start mt-auto"><PlayCircle size={17} /> Answer out loud</Link>
    </section>
  );
}

/* ── Skills ────────────────────────────────────────────────────────────── */
function SkillsTile() {
  const { stats } = useCandidateData();
  const rated = stats.skills.filter((k) => k.score != null) as { label: string; score: number }[];
  const best = rated.length ? [...rated].sort((x, y) => y.score - x.score)[0] : null;
  return (
    <section className="tile tile-mint lg:col-span-3 p-8 flex flex-col gap-3.5" style={{ animationDelay: '320ms' }}>
      <h2 className="font-display text-[24px] font-700">Skills</h2>
      {stats.skills.map((k) => (
        <div key={k.key} className="flex flex-col gap-1.5">
          <div className="flex justify-between text-[14.5px] font-600"><span>{k.label}</span><span className="tabular-nums">{k.score ?? '—'}</span></div>
          <div className="h-3 rounded-full bg-white overflow-hidden">
            <div className="h-full rounded-full bg-[#0B3D25] score-bar-fill" style={{ width: `${k.score ?? 0}%` }} />
          </div>
        </div>
      ))}
      <p className="mt-auto text-[14px] font-600">{best ? `${best.label} is your strongest.` : 'Scores appear after your first interview.'}</p>
    </section>
  );
}

/* ── This week ─────────────────────────────────────────────────────────── */
function WeekTile() {
  const { stats } = useCandidateData();
  const total = stats.weekSessions.reduce((x, y) => x + y, 0);
  const doneToday = stats.weekSessions[stats.todayIndex] > 0;
  return (
    <section className="tile tile-white lg:col-span-12 px-8 py-6 flex flex-wrap items-center gap-6" style={{ animationDelay: '400ms' }} data-tour="candidate-week">
      <div className="flex-1 min-w-[220px]">
        <h2 className="font-display text-[24px] font-700">This week</h2>
        <p className="mt-1 text-[15px] text-ink-2">
          {total} session{total === 1 ? '' : 's'} so far.{' '}
          {doneToday ? 'Nice work today.' : stats.streak > 0 ? `Practise today to keep your ${stats.streak}-day streak.` : 'Practise today to start a streak.'}
        </p>
      </div>
      <div className="flex-[2] min-w-[300px] grid grid-cols-7 gap-2.5">
        {stats.weekSessions.map((n, i) => {
          const today = i === stats.todayIndex;
          return (
            <div
              key={DAYS[i]}
              className={`min-h-[64px] rounded-[20px] grid place-items-center text-[14px] font-700 ${
                n > 0 ? 'bg-primary text-white' : today ? 'bg-[#38BDF8] text-[#034870]' : 'bg-muted text-foreground'
              }`}
              title={`${n} session${n === 1 ? '' : 's'}`}
            >
              {today ? 'Today' : DAYS[i]}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ── Focus next ────────────────────────────────────────────────────────── */
const FOCUS: Record<string, { title: string; body: string; href: string; cta: string }> = {
  technical: {
    title: 'Sharpen technical depth',
    body: 'A subject interview drills one topic at a time and explains every answer you miss.',
    href: '/subject-interviews',
    cta: 'Open subject interviews',
  },
  communication: {
    title: 'Practise speaking clearly',
    body: 'LSRW speaking drills give feedback on pace, filler words and structure in under ten minutes.',
    href: '/lsrw',
    cta: 'Open LSRW skills',
  },
  role: {
    title: 'Tune answers to the role',
    body: 'Company interviews mirror the rounds real employers run, so your examples land closer to the brief.',
    href: '/company-interviews',
    cta: 'Open company interviews',
  },
};

function FocusNext() {
  const { stats } = useCandidateData();
  const rated = stats.skills.filter((s) => s.score != null) as { key: string; score: number }[];
  if (!rated.length) return null;
  const weakest = [...rated].sort((a, b) => a.score - b.score)[0];
  const f = FOCUS[weakest.key];
  if (!f) return null;
  return (
    <section className="surface p-7 !bg-primary-soft !border-primary-soft">
      <p className="text-[13px] font-700 text-primary">Recommended next</p>
      <h2 className="mt-1.5 font-display text-[22px] font-700 text-foreground">{f.title}</h2>
      <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{f.body}</p>
      <Link href={f.href} className="btn btn-sm btn-quiet mt-4">
        {f.cta} <ArrowUpRight size={14} />
      </Link>
    </section>
  );
}

/* ── Recent interviews ─────────────────────────────────────────────────── */
const statusStyle: Record<string, string> = {
  completed: 'bg-success-bg text-success',
  evaluated: 'bg-success-bg text-success',
  scheduled: 'bg-primary-soft text-primary',
  in_progress: 'bg-warning-bg text-warning',
  cancelled: 'bg-muted text-muted-foreground',
};
const statusLabel = (s?: string | null) => {
  if (!s) return 'Pending';
  return ({ in_progress: 'In progress', evaluated: 'Scored' }[s] ?? (s.charAt(0).toUpperCase() + s.slice(1)));
};

function titleFor(iv?: InterviewRow | null) {
  if (!iv) return 'Mock interview';
  const type = iv.interview_type ? `${iv.interview_type.charAt(0).toUpperCase()}${iv.interview_type.slice(1)}` : 'Mock';
  return iv.role ? `${iv.role}` : `${type} interview`;
}

function RecentInterviews() {
  const { interviews, loading } = useCandidateData();
  const rows = useMemo(
    () =>
      [...interviews]
        .sort((a, b) => new Date(b.completed_at || b.scheduled_at || b.created_at).getTime() - new Date(a.completed_at || a.scheduled_at || a.created_at).getTime())
        .slice(0, 6),
    [interviews],
  );

  return (
    <Panel
      title="Recent interviews"
      aside={<Link href="/interview-history" className="inline-flex items-center gap-1 text-primary font-500 hover:underline">All history <ArrowUpRight size={13} /></Link>}
    >
      {loading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14" />)}</div>
      ) : rows.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-sm text-ink-2">No interviews yet. Your first one sets your baseline.</p>
          <Link href="/interview-setup" className="btn btn-primary mt-4"><Mic size={15} /> Start a mock interview</Link>
        </div>
      ) : (
        <ul className="-my-1">
          {rows.map((iv) => {
            const rawDate = iv.completed_at || iv.scheduled_at || iv.created_at;
            const d = rawDate ? new Date(rawDate) : new Date();
            const valid = !isNaN(d.getTime());
            const score = iv.overall_score;
            const b = typeof score === 'number' ? band(score) : null;
            return (
              <li key={iv.id}>
                <Link href="/interview-results" className="flex items-center gap-4 py-3 -mx-2 px-2 rounded-xl hover:bg-muted transition-colors">
                  <span className="w-12 shrink-0 text-center">
                    <span className="block text-[18px] leading-none font-600 text-foreground tabular-nums">{valid ? d.getDate() : '—'}</span>
                    <span className="block text-[11.5px] text-muted-foreground mt-1">{valid ? d.toLocaleDateString('en-IN', { month: 'short' }) : '—'}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-600 text-foreground truncate">{titleFor(iv)}</span>
                    <span className="mt-1 flex items-center gap-2">
                      <span className={`chip ${statusStyle[iv.status] ?? 'bg-muted text-muted-foreground'}`}>{statusLabel(iv.status)}</span>
                      {iv.interview_type && <span className="text-[12.5px] text-muted-foreground capitalize">{iv.interview_type}</span>}
                    </span>
                  </span>
                  <span className="w-24 shrink-0 text-right">
                    {typeof score === 'number' ? (
                      <>
                        <span className={`text-[18px] leading-none font-600 tabular-nums ${b!.text}`}>{score}</span>
                        <span className="mt-2 block h-1 rounded-full bg-muted overflow-hidden">
                          <span className={`block h-full ${b!.bar}`} style={{ width: `${score}%` }} />
                        </span>
                      </>
                    ) : (
                      <span className="text-[13px] text-ink-3">Not scored</span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/* ── Practice rhythm ───────────────────────────────────────────────────── */
function PracticeRhythm() {
  const { interviews } = useCandidateData();
  const { weeks, activeDays } = useMemo(() => {
    const map: Record<string, number> = {};
    const nowMs = Date.now();
    for (const iv of interviews) {
      if (iv.status === 'scheduled' || iv.status === 'cancelled') continue;
      const raw = iv.completed_at || iv.scheduled_at || iv.created_at;
      if (!raw) continue;
      const d = new Date(raw);
      if (isNaN(d.getTime()) || d.getTime() > nowMs) continue;
      const k = d.toISOString().slice(0, 10);
      map[k] = (map[k] || 0) + 1;
    }
    const today = new Date();
    const end = new Date(today);
    end.setDate(today.getDate() + (6 - ((today.getDay() + 6) % 7))); // Sunday of this week
    const cols: { key: string; n: number; future: boolean }[][] = [];
    let active = 0;
    for (let w = 15; w >= 0; w--) {
      const col: { key: string; n: number; future: boolean }[] = [];
      for (let d = 6; d >= 0; d--) {
        const date = new Date(end);
        date.setDate(end.getDate() - w * 7 - d);
        const key = date.toISOString().slice(0, 10);
        const n = map[key] || 0;
        if (n) active += 1;
        col.push({ key, n, future: date > today });
      }
      cols.push(col);
    }
    return { weeks: cols, activeDays: active };
  }, [interviews]);

  const shade = (n: number) => (n === 0 ? 'bg-muted' : n === 1 ? 'bg-primary/35' : n === 2 ? 'bg-primary/65' : 'bg-primary');

  return (
    <Panel title="Practice rhythm" aside="Last 16 weeks" data-tour="candidate-heatmap">
      <div className="flex gap-[5px]" role="img" aria-label={`${activeDays} active days in the last 16 weeks`}>
        <div className="flex flex-col gap-[5px] pr-1.5 text-[10.5px] text-ink-3">
          {['M', '', 'W', '', 'F', '', 'S'].map((l, i) => <span key={i} className="h-[15px] leading-[15px]">{l}</span>)}
        </div>
        {weeks.map((col, i) => (
          <div key={i} className="flex flex-col gap-[5px] flex-1">
            {col.map((c) => (
              <span
                key={c.key}
                title={`${new Date(c.key).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${c.n} session${c.n === 1 ? '' : 's'}`}
                className={`h-[15px] rounded-[4px] ${c.future ? 'bg-transparent ring-1 ring-inset ring-border' : shade(c.n)}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between">
        <p className="text-[13.5px] text-ink-2">
          <span className="font-600 text-foreground">{activeDays} active day{activeDays === 1 ? '' : 's'}</span> in sixteen weeks
        </p>
        <div className="flex items-center gap-1.5 text-[11.5px] text-ink-3">
          Less
          {[0, 1, 2, 3].map((n) => <span key={n} className={`w-3 h-3 rounded-[3px] ${shade(n)}`} />)}
          More
        </div>
      </div>
    </Panel>
  );
}

function Overview() {
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-12" data-tour="candidate-kpi-grid">
        <Hero />
        <NextTile />
        <ScoreBars />
        <WarmUp />
        <SkillsTile />
        <WeekTile />
      </div>
      <div className="grid gap-5 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7"><RecentInterviews /></div>
        <div className="lg:col-span-5 grid gap-5">
          <FocusNext />
          <PracticeRhythm />
        </div>
      </div>
    </div>
  );
}

/** Home overview for candidates. Works inside the Insights hub provider or standalone. */
export default function CandidateDashboardContent() {
  const ctx = useOptionalCandidateData();
  if (ctx) return <Overview />;
  return (
    <CandidateDataProvider>
      <Overview />
    </CandidateDataProvider>
  );
}
