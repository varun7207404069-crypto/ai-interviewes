'use client';
import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Database,
  Users,
  Briefcase,
  CalendarCheck,
  Plus,
  Search,
  Trash2,
  ToggleLeft,
  ToggleRight,
  ArrowUpRight,
  CheckCircle,
  TrendingUp,
  BarChart2,
  Download,
  FileText,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Coins,
  CreditCard,
  Activity,
  Sparkles,
} from 'lucide-react';
import { questionService, candidateService, interviewService } from '@/lib/services/interviewService';
import { jobPostingService } from '@/lib/services/notificationService';
import { createClient } from '@/lib/supabase/client';
import WalkthroughTrigger from '@/components/WalkthroughTrigger';
import ActivityHeatmap from '@/components/ActivityHeatmap';
import PageMasthead from '@/components/ui/PageMasthead';
import DaylightLoader from '@/components/ui/DaylightLoader';

// ─── Types ────────────────────────────────────────────────────────────────────
type AdminTab = 'overview' | 'questions' | 'recruiters' | 'jobs' | 'candidates' | 'exports';

function buildHourlyHeatmap(
  interviews: { scheduled_at?: string | null; created_at?: string | null; completed_at?: string | null }[]
) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const counts = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]);
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  for (const iv of interviews) {
    const raw = iv.completed_at || iv.scheduled_at || iv.created_at;
    if (!raw) continue;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime()) || d.getTime() < weekAgo) continue;
    counts[d.getDay()][d.getHours()] += 1;
  }

  const max = Math.max(1, ...counts.flat());
  const cells: { date: string; value: number; label?: string }[] = [];
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      const c = counts[d][h];
      const value = c === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((c / max) * 4)));
      cells.push({
        date: `${days[d]}-${h}`,
        value,
        label: `${days[d]} ${h}:00 — ${c} interview${c !== 1 ? 's' : ''}`,
      });
    }
  }
  return cells;
}

// ─── CSV Download Helper ──────────────────────────────────────────────────────
async function downloadCSV(type: 'candidates' | 'interviews' | 'feedback') {
  const res = await fetch(`/api/admin/export?type=${type}`);
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.error || `Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const cd = res.headers.get('Content-Disposition') || '';
  const match = cd.match(/filename="([^"]+)"/);
  a.download = match ? match[1] : `${type}_export.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─── Export Card ──────────────────────────────────────────────────────────────
interface ExportCardProps {
  title: string;
  description: string;
  type: 'candidates' | 'interviews' | 'feedback';
  icon: React.ReactNode;
  color: string;
  fields: string[];
}

function ExportCard({ title, description, type, icon, color, fields }: ExportCardProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleExport = async () => {
    setLoading(true);
    setError(null);
    setSuccess(false);
    try {
      await downloadCSV(type);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      setError(err.message || 'Export failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="surface p-6 flex flex-col gap-5">
      <div className="flex items-start gap-4">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${color}`}>
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-700 text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{description}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {fields.map(f => (
          <span
            key={f}
            className="text-[11px] font-600 px-2.5 py-1 bg-muted rounded-full text-ink-2 border border-border"
          >
            {f}
          </span>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 text-xs font-600 text-red-700 bg-red-50 border border-red-200 rounded-2xl px-3.5 py-2.5">
          <AlertCircle size={14} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <button
        onClick={handleExport}
        disabled={loading}
        className={`mt-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-700 transition-all ${
          success
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            : 'btn-primary disabled:opacity-60'
        }`}
      >
        {loading ? (
          <>
            <RefreshCw size={14} className="animate-spin" /> Exporting…
          </>
        ) : success ? (
          <>
            <CheckCircle size={14} /> Downloaded!
          </>
        ) : (
          <>
            <Download size={14} /> Export CSV
          </>
        )}
      </button>
    </div>
  );
}

// ─── Exports Panel ────────────────────────────────────────────────────────────
function ExportsPanel() {
  const exportsList: ExportCardProps[] = [
    {
      title: 'Candidate Records',
      description: 'All registered candidates with profile and contact data for compliance and reporting.',
      type: 'candidates',
      icon: <Users size={20} className="text-primary" />,
      color: 'bg-primary-soft',
      fields: ['ID', 'Name', 'Email', 'Role', 'Department', 'Experience Level', 'Joined Date'],
    },
    {
      title: 'Interview Data',
      description: 'Complete interview history including scores, status, and AI-generated recommendations.',
      type: 'interviews',
      icon: <BarChart2 size={20} className="text-sky-700" />,
      color: 'bg-sky-50',
      fields: ['ID', 'Candidate', 'Role', 'Type', 'Status', 'Scores', 'Recommendation', 'Dates'],
    },
    {
      title: 'Recruiter Feedback',
      description: 'Structured written feedback submitted by recruiters — strengths, gaps, and recommendations.',
      type: 'feedback',
      icon: <FileText size={20} className="text-amber-700" />,
      color: 'bg-amber-50',
      fields: ['ID', 'Candidate', 'Interview Role', 'Strengths', 'Gaps', 'Notes', 'Recommendation', 'Confidential'],
    },
  ];

  return (
    <div className="space-y-6">
      <div className="surface p-5 flex items-start gap-4">
        <div className="w-10 h-10 rounded-2xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
          <Download size={18} />
        </div>
        <div>
          <p className="text-sm font-700 text-foreground">Live CSV Data Exports</p>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            Download platform records in real-time as UTF-8 CSV files for compliance audits, placement reports, and external analytics.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {exportsList.map(exp => (
          <ExportCard key={exp.type} {...exp} />
        ))}
      </div>
    </div>
  );
}

// ─── Questions Panel ──────────────────────────────────────────────────────────
const QUESTION_CATEGORIES = ['All', 'Technical', 'Behavioral', 'System Design', 'Problem Solving', 'Communication'];

function QuestionsPanel({ onCountChange }: { onCountChange?: (count: number) => void }) {
  const [questions, setQuestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [showAdd, setShowAdd] = useState(false);
  const [newQ, setNewQ] = useState({ text: '', category: 'Technical', difficulty: 'Medium', technology: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await questionService.getActive();
      setQuestions(data);
      onCountChange?.(data.length);
    } catch (err: any) {
      setError(err?.message || 'Failed to load interview questions.');
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async () => {
    if (!newQ.text.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await questionService.create({ ...newQ, is_active: true, usage_count: 0 });
      setNewQ({ text: '', category: 'Technical', difficulty: 'Medium', technology: '' });
      setShowAdd(false);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to create question.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id: string, current: boolean) => {
    try {
      const supabase = createClient();
      const { error: updateErr } = await supabase
        .from('questions')
        .update({ is_active: !current })
        .eq('id', id);
      if (updateErr) throw updateErr;
      setQuestions(prev => prev.map(q => (q.id === id ? { ...q, is_active: !current } : q)));
    } catch (err: any) {
      setError(err?.message || 'Could not update question status.');
    }
  };

  const filtered = questions.filter(q => {
    const matchesCategory = categoryFilter === 'All' || q.category === categoryFilter;
    const term = search.toLowerCase();
    const matchesSearch =
      !term ||
      q.text?.toLowerCase().includes(term) ||
      q.category?.toLowerCase().includes(term) ||
      q.technology?.toLowerCase().includes(term);
    return matchesCategory && matchesSearch;
  });

  const difficultyColor: Record<string, string> = {
    Easy: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    Medium: 'bg-amber-50 text-amber-700 border border-amber-200',
    Hard: 'bg-red-50 text-red-700 border border-red-200',
  };

  return (
    <div className="space-y-5">
      <div className="surface p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search questions, topics, or tech stack..."
              className="field pl-10 h-10"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={load}
              disabled={loading}
              className="btn btn-sm btn-quiet"
              title="Refresh questions"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              onClick={() => setShowAdd(!showAdd)}
              className="btn btn-sm btn-primary"
            >
              <Plus size={14} /> Add Question
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {QUESTION_CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-700 transition-all ${
                categoryFilter === cat
                  ? 'bg-ink text-white shadow-xs'
                  : 'bg-muted text-ink-2 hover:bg-border/60'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 text-xs font-600 text-red-700 bg-red-50 border border-red-200 rounded-2xl px-4 py-3">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {showAdd && (
        <div className="surface p-6 space-y-4 border border-primary/20">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-700 text-foreground">Create Interview Question</h3>
            <span className="chip bg-primary-soft text-primary-deep">Active by default</span>
          </div>
          <textarea
            value={newQ.text}
            onChange={e => setNewQ(p => ({ ...p, text: e.target.value }))}
            placeholder="Enter the interview prompt clearly..."
            rows={3}
            className="w-full bg-muted/50 border border-border rounded-2xl px-4 py-3 text-sm text-foreground placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={newQ.category}
              onChange={e => setNewQ(p => ({ ...p, category: e.target.value }))}
              className="field h-10"
            >
              {['Technical', 'Behavioral', 'System Design', 'Problem Solving', 'Communication'].map(c => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              value={newQ.difficulty}
              onChange={e => setNewQ(p => ({ ...p, difficulty: e.target.value }))}
              className="field h-10"
            >
              {['Easy', 'Medium', 'Hard'].map(d => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <input
              value={newQ.technology}
              onChange={e => setNewQ(p => ({ ...p, technology: e.target.value }))}
              placeholder="Technology (e.g. React, SQL)"
              className="field h-10"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleAdd}
              disabled={saving || !newQ.text.trim()}
              className="btn btn-sm btn-primary"
            >
              {saving ? <RefreshCw size={13} className="animate-spin" /> : <CheckCircle size={13} />}
              Save Question
            </button>
            <button onClick={() => setShowAdd(false)} className="btn btn-sm btn-quiet">
              Cancel
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="surface py-16 flex items-center justify-center">
          <DaylightLoader variant="tiles" size="lg" label="Loading question bank..." />
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(q => (
            <div
              key={q.id}
              className={`surface px-5 py-4 flex items-start gap-4 transition-all ${
                q.is_active ? '' : 'opacity-65'
              }`}
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm font-500 text-foreground leading-relaxed">{q.text}</p>
                <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                  <span className="text-xs font-700 bg-primary-soft text-primary-deep rounded-full px-2.5 py-0.5 border border-primary/20">
                    {q.category}
                  </span>
                  <span
                    className={`text-xs font-700 rounded-full px-2.5 py-0.5 ${
                      difficultyColor[q.difficulty] || difficultyColor['Medium']
                    }`}
                  >
                    {q.difficulty}
                  </span>
                  {q.technology && (
                    <span className="text-xs font-600 px-2.5 py-0.5 rounded-full bg-muted text-ink-2">
                      {q.technology}
                    </span>
                  )}
                  <span className="text-xs font-600 text-ink-3 ml-auto tabular-nums">
                    Used {q.usage_count ?? 0}×
                  </span>
                </div>
              </div>
              <button
                onClick={() => handleToggle(q.id, q.is_active)}
                className="shrink-0 mt-0.5 p-1 rounded-full hover:bg-muted transition-colors"
                title={q.is_active ? 'Deactivate question' : 'Activate question'}
              >
                {q.is_active ? (
                  <ToggleRight size={24} className="text-primary" />
                ) : (
                  <ToggleLeft size={24} className="text-ink-3" />
                )}
              </button>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="surface text-center py-12 text-muted-foreground text-sm">
              No questions match your current filter.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Recruiters Panel ─────────────────────────────────────────────────────────
function RecruitersPanel() {
  const [recruiters, setRecruiters] = useState<any[]>([]);
  const [availability, setAvailability] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'booked'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const [recsResult, availResult] = await Promise.all([
        supabase.from('user_profiles').select('*').limit(30),
        supabase.from('recruiter_availability').select('*').order('slot_date', { ascending: true }).limit(50),
      ]);
      setRecruiters(recsResult.data || []);
      setAvailability(availResult.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const bookedCount = availability.filter(a => a.is_booked).length;
  const openCount = availability.filter(a => !a.is_booked).length;
  const fillRate = availability.length ? Math.round((bookedCount / availability.length) * 100) : 0;

  const filteredSlots = availability.filter(a => {
    if (statusFilter === 'open') return !a.is_booked;
    if (statusFilter === 'booked') return Boolean(a.is_booked);
    return true;
  });

  if (loading) {
    return (
      <div className="surface py-16 flex items-center justify-center">
        <DaylightLoader variant="tiles" size="lg" label="Loading recruiter slots..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="surface p-5">
          <p className="text-xs font-700 text-ink-3 uppercase tracking-wide">Platform Users</p>
          <p className="text-3xl font-800 text-foreground mt-2 tabular-nums">{recruiters.length}</p>
        </div>
        <div className="surface p-5">
          <p className="text-xs font-700 text-emerald-700 uppercase tracking-wide">Open Slots</p>
          <p className="text-3xl font-800 text-emerald-700 mt-2 tabular-nums">{openCount}</p>
        </div>
        <div className="surface p-5">
          <p className="text-xs font-700 text-primary-deep uppercase tracking-wide">Booked Slots</p>
          <p className="text-3xl font-800 text-primary mt-2 tabular-nums">{bookedCount}</p>
        </div>
        <div className="surface p-5">
          <p className="text-xs font-700 text-ink-3 uppercase tracking-wide">Utilization</p>
          <p className="text-3xl font-800 text-foreground mt-2 tabular-nums">{fillRate}%</p>
        </div>
      </div>

      {/* Availability table */}
      <div className="surface overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-base font-700 text-foreground">Upcoming Availability Slots</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Live schedule across active interviewers and recruiters</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex bg-muted p-1 rounded-full gap-1">
              {(['all', 'open', 'booked'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setStatusFilter(f)}
                  className={`px-3 py-1 rounded-full text-xs font-700 transition-all ${
                    statusFilter === f ? 'bg-card text-foreground shadow-xs' : 'text-ink-2 hover:text-foreground'
                  }`}
                >
                  {f === 'all' ? 'All' : f === 'open' ? 'Available' : 'Booked'}
                </button>
              ))}
            </div>
            <button onClick={load} className="btn btn-sm btn-quiet" title="Refresh slots">
              <RefreshCw size={13} />
            </button>
          </div>
        </div>

        {filteredSlots.length === 0 ? (
          <div className="text-center py-12 text-sm text-muted-foreground">No availability slots found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[540px]">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left px-5 py-3.5 text-xs font-700 text-ink-2 w-14">S.No</th>
                  <th className="text-left px-5 py-3.5 text-xs font-700 text-ink-2">Date</th>
                  <th className="text-left px-5 py-3.5 text-xs font-700 text-ink-2">Time Slot</th>
                  <th className="text-left px-5 py-3.5 text-xs font-700 text-ink-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredSlots.slice(0, 20).map((slot, idx) => (
                  <tr key={slot.id} className="hover:bg-muted/35 transition-colors">
                    <td className="px-5 py-3.5 text-xs text-ink-3 font-700 tabular-nums">{idx + 1}</td>
                    <td className="px-5 py-3.5 font-600 text-foreground">{slot.slot_date || slot.available_date}</td>
                    <td className="px-5 py-3.5 text-ink-2">{slot.time_slot}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-700 border ${
                          slot.is_booked
                            ? 'bg-primary-soft text-primary-deep border-primary/20'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {slot.is_booked ? 'Booked' : 'Available'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Jobs Panel ───────────────────────────────────────────────────────────────
function JobsPanel({ onActiveCountChange }: { onActiveCountChange?: (count: number) => void }) {
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [newJob, setNewJob] = useState({
    title: '',
    department: '',
    location: '',
    employment_type: 'full_time',
    salary_min: '',
    salary_max: '',
    description: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await jobPostingService.getAll();
      setJobs(data);
      onActiveCountChange?.(data.filter((j: any) => j.is_active).length);
    } finally {
      setLoading(false);
    }
  }, [onActiveCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async () => {
    if (!newJob.title.trim()) return;
    setSaving(true);
    try {
      await jobPostingService.create({
        ...newJob,
        salary_min: newJob.salary_min ? parseInt(newJob.salary_min, 10) : null,
        salary_max: newJob.salary_max ? parseInt(newJob.salary_max, 10) : null,
        is_active: true,
        applications_count: 0,
      });
      setNewJob({
        title: '',
        department: '',
        location: '',
        employment_type: 'full_time',
        salary_min: '',
        salary_max: '',
        description: '',
      });
      setShowAdd(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id: string, current: boolean) => {
    await jobPostingService.update(id, { is_active: !current });
    setJobs(prev => {
      const next = prev.map(j => (j.id === id ? { ...j, is_active: !current } : j));
      onActiveCountChange?.(next.filter((j: any) => j.is_active).length);
      return next;
    });
  };

  const handleDelete = async (id: string) => {
    await jobPostingService.delete(id);
    setJobs(prev => {
      const next = prev.filter(j => j.id !== id);
      onActiveCountChange?.(next.filter((j: any) => j.is_active).length);
      return next;
    });
  };

  const filtered = jobs.filter(j => {
    if (filter === 'active') return j.is_active;
    if (filter === 'inactive') return !j.is_active;
    return true;
  });

  if (loading) {
    return (
      <div className="surface py-16 flex items-center justify-center">
        <DaylightLoader variant="tiles" size="lg" label="Loading job postings..." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="surface p-5 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex bg-muted p-1 rounded-full gap-1">
            {(['all', 'active', 'inactive'] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-700 transition-all ${
                  filter === f ? 'bg-card text-foreground shadow-xs' : 'text-ink-2 hover:text-foreground'
                }`}
              >
                {f === 'all'
                  ? `All (${jobs.length})`
                  : f === 'active'
                  ? `Active (${jobs.filter(j => j.is_active).length})`
                  : `Inactive (${jobs.filter(j => !j.is_active).length})`}
              </button>
            ))}
          </div>
        </div>
        <button onClick={() => setShowAdd(!showAdd)} className="btn btn-sm btn-primary">
          <Plus size={14} /> Post Job
        </button>
      </div>

      {showAdd && (
        <div className="surface p-6 space-y-4 border border-primary/20">
          <h3 className="text-base font-700 text-foreground">New Job Posting</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={newJob.title}
              onChange={e => setNewJob(p => ({ ...p, title: e.target.value }))}
              placeholder="Job title *"
              className="field h-10 sm:col-span-2"
            />
            <input
              value={newJob.department}
              onChange={e => setNewJob(p => ({ ...p, department: e.target.value }))}
              placeholder="Department"
              className="field h-10"
            />
            <input
              value={newJob.location}
              onChange={e => setNewJob(p => ({ ...p, location: e.target.value }))}
              placeholder="Location (e.g. Remote, Bengaluru)"
              className="field h-10"
            />
            <input
              value={newJob.salary_min}
              onChange={e => setNewJob(p => ({ ...p, salary_min: e.target.value }))}
              placeholder="Min salary"
              type="number"
              className="field h-10"
            />
            <input
              value={newJob.salary_max}
              onChange={e => setNewJob(p => ({ ...p, salary_max: e.target.value }))}
              placeholder="Max salary"
              type="number"
              className="field h-10"
            />
            <textarea
              value={newJob.description}
              onChange={e => setNewJob(p => ({ ...p, description: e.target.value }))}
              placeholder="Job description and role expectations"
              rows={2}
              className="w-full bg-card border border-input rounded-2xl px-4 py-3 text-sm text-foreground placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-primary/20 sm:col-span-2 resize-none"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={handleAdd} disabled={saving || !newJob.title.trim()} className="btn btn-sm btn-primary">
              {saving ? <RefreshCw size={13} className="animate-spin" /> : <CheckCircle size={13} />} Publish Job
            </button>
            <button onClick={() => setShowAdd(false)} className="btn btn-sm btn-quiet">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map(job => (
          <div key={job.id} className={`surface p-5 flex flex-col justify-between gap-4 ${job.is_active ? '' : 'opacity-65'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-700 text-foreground">{job.title}</h3>
                  <span
                    className={`text-[11px] px-2.5 py-0.5 rounded-full font-700 border ${
                      job.is_active
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-muted text-ink-2 border-border'
                    }`}
                  >
                    {job.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-2 flex-wrap text-xs text-muted-foreground">
                  {job.department && <span className="px-2.5 py-0.5 rounded-full bg-muted font-600">{job.department}</span>}
                  {job.location && <span className="px-2.5 py-0.5 rounded-full bg-muted font-600">{job.location}</span>}
                  {job.salary_min && job.salary_max && (
                    <span className="px-2.5 py-0.5 rounded-full bg-primary-soft text-primary-deep font-700">
                      ${(job.salary_min / 1000).toFixed(0)}k–${(job.salary_max / 1000).toFixed(0)}k
                    </span>
                  )}
                </div>
                {job.description && (
                  <p className="text-xs text-muted-foreground mt-3 line-clamp-2 leading-relaxed">{job.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => handleToggle(job.id, job.is_active)}
                  className="p-2 rounded-full hover:bg-muted transition-colors text-ink-2 hover:text-foreground"
                  title={job.is_active ? 'Deactivate' : 'Activate'}
                >
                  {job.is_active ? <ToggleRight size={20} className="text-primary" /> : <ToggleLeft size={20} />}
                </button>
                <button
                  onClick={() => handleDelete(job.id)}
                  className="p-2 rounded-full hover:bg-red-50 transition-colors text-ink-3 hover:text-red-600"
                  title="Delete"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
            <div className="pt-3 border-t border-border flex items-center justify-between text-xs text-ink-3 font-600">
              <span>{job.applications_count ?? 0} applications received</span>
              <span className="capitalize">{(job.employment_type || 'full_time').replace('_', ' ')}</span>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="surface md:col-span-2 text-center py-12 text-sm text-muted-foreground">
            No job postings found for this filter.
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Candidates Panel ─────────────────────────────────────────────────────────
function CandidatesPanel() {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cands, ints] = await Promise.all([candidateService.getAll(), interviewService.getAll()]);
      setCandidates(cands);
      setInterviews(ints);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = candidates.filter(
    c =>
      c.name?.toLowerCase().includes(search.toLowerCase()) ||
      c.email?.toLowerCase().includes(search.toLowerCase()) ||
      c.role?.toLowerCase().includes(search.toLowerCase())
  );

  const getInterviewCount = (candidateId: string) =>
    interviews.filter(i => i.candidate_id === candidateId).length;

  const getLastScore = (candidateId: string) => {
    const cInterviews = interviews.filter(i => i.candidate_id === candidateId && i.overall_score != null);
    if (!cInterviews.length) return null;
    return cInterviews[0].overall_score;
  };

  const scoreBadge = (s: number) => {
    if (s >= 85) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (s >= 70) return 'bg-primary-soft text-primary-deep border-primary/20';
    if (s >= 55) return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-red-50 text-red-700 border-red-200';
  };

  if (loading) {
    return (
      <div className="surface py-16 flex items-center justify-center">
        <DaylightLoader variant="tiles" size="lg" label="Loading candidates..." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="surface p-5 flex items-center justify-between gap-3 flex-wrap">
        <div className="relative max-w-sm flex-1 min-w-[220px]">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by candidate name, email, or role..."
            className="field pl-10 h-10"
          />
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="btn btn-sm btn-quiet" title="Refresh candidates">
            <RefreshCw size={13} /> Refresh
          </button>
          <button
            onClick={async () => {
              try {
                await downloadCSV('candidates');
              } catch {
                /* silent */
              }
            }}
            className="btn btn-sm btn-primary"
          >
            <Download size={13} /> Export CSV
          </button>
        </div>
      </div>

      <div className="surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="text-left px-5 py-3.5 text-xs font-700 text-ink-2 w-12">S.No</th>
                <th className="text-left px-5 py-3.5 text-xs font-700 text-ink-2">Candidate</th>
                <th className="text-left px-5 py-3.5 text-xs font-700 text-ink-2">Target Role</th>
                <th className="text-left px-5 py-3.5 text-xs font-700 text-ink-2">Interviews</th>
                <th className="text-left px-5 py-3.5 text-xs font-700 text-ink-2">Latest Score</th>
                <th className="text-left px-5 py-3.5 text-xs font-700 text-ink-2">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((c, idx) => {
                const score = getLastScore(c.id);
                const intCount = getInterviewCount(c.id);
                return (
                  <tr key={c.id} className="hover:bg-muted/35 transition-colors">
                    <td className="px-5 py-3.5 text-xs text-ink-3 font-700 tabular-nums">{idx + 1}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-soft border border-primary/20 flex items-center justify-center text-xs font-800 text-primary-deep shrink-0">
                          {c.avatar_initials || c.name?.slice(0, 2).toUpperCase() || 'CA'}
                        </div>
                        <div>
                          <p className="text-sm font-700 text-foreground">{c.name}</p>
                          <p className="text-xs text-muted-foreground">{c.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-ink-2 font-500">{c.role || '—'}</td>
                    <td className="px-5 py-3.5 text-ink-2 font-700 tabular-nums">{intCount}</td>
                    <td className="px-5 py-3.5">
                      {score !== null ? (
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-800 border tabular-nums ${scoreBadge(score)}`}>
                          {score}%
                        </span>
                      ) : (
                        <span className="text-ink-3 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground text-xs whitespace-nowrap">
                      {c.created_at
                        ? new Date(c.created_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <div className="text-center py-12 text-sm text-muted-foreground">No candidates found.</div>
        )}
      </div>
    </div>
  );
}

// ─── Main Admin Dashboard ─────────────────────────────────────────────────────
export default function AdminDashboardContent() {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState({ candidates: 0, interviews: 0, questions: 0, jobs: 0, avgScore: 0 });
  const [statsLoading, setStatsLoading] = useState(true);
  const [heatmapData, setHeatmapData] = useState<{ date: string; value: number; label?: string }[]>([]);

  const loadDashboard = useCallback(async () => {
    setStatsLoading(true);
    try {
      const [cands, ints, qs, js, recent] = await Promise.all([
        candidateService.getAll(),
        interviewService.getStats(),
        questionService.getActive(),
        jobPostingService.getAll(),
        interviewService.getRecent(500),
      ]);
      setStats({
        candidates: cands.length,
        interviews: ints.total,
        questions: qs.length,
        jobs: js.filter((j: any) => j.is_active).length,
        avgScore: ints.avgScore,
      });
      setHeatmapData(buildHourlyHeatmap(recent));
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const tabs: { key: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { key: 'overview', label: 'Overview', icon: <LayoutDashboard size={15} /> },
    { key: 'questions', label: 'Questions', icon: <Database size={15} />, badge: stats.questions },
    { key: 'recruiters', label: 'Availability', icon: <CalendarCheck size={15} /> },
    { key: 'jobs', label: 'Job Postings', icon: <Briefcase size={15} />, badge: stats.jobs },
    { key: 'candidates', label: 'Candidates', icon: <Users size={15} />, badge: stats.candidates },
    { key: 'exports', label: 'CSV Exports', icon: <Download size={15} /> },
  ];

  const maxSummary = Math.max(stats.candidates, stats.interviews, stats.questions, stats.jobs, 1);

  return (
    <div className="space-y-6 fade-in">
      {/* Daylight Masthead */}
      <PageMasthead
        title="Admin Control"
        description="Orchestrate interview question banks, recruiter schedules, active job openings, candidate records, and compliance exports."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <WalkthroughTrigger role="admin" autoStart={true} />
            <button
              onClick={loadDashboard}
              disabled={statsLoading}
              className="btn btn-sm"
            >
              <RefreshCw size={14} className={statsLoading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        }
        stats={[
          { label: 'Candidates', value: statsLoading ? '—' : stats.candidates.toLocaleString() },
          { label: 'Interviews', value: statsLoading ? '—' : stats.interviews.toLocaleString() },
          { label: 'Active Jobs', value: statsLoading ? '—' : stats.jobs.toLocaleString() },
          { label: 'Avg Score', value: statsLoading ? '—' : `${stats.avgScore}%` },
        ]}
      />

      {/* Segmented Pill Tabs */}
      <div className="surface p-1.5 inline-flex flex-wrap items-center gap-1 max-w-full" data-tour="admin-tabs">
        {tabs.map(tab => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-700 transition-all whitespace-nowrap ${
                active
                  ? 'bg-ink text-white shadow-sm'
                  : 'text-ink-2 hover:bg-muted hover:text-foreground'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && !statsLoading && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-800 tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-muted text-ink-2'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Dark Stage Control Banner */}
          <div className="stage stage-grid rounded-[32px] p-6 sm:p-7 text-white" data-tour="admin-stats">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-sky-200 text-xs font-700">
                  <Sparkles size={13} /> Operations Command
                </span>
                <h2 className="text-2xl font-800 tracking-tight text-white">
                  {statsLoading
                    ? 'Syncing live platform telemetry...'
                    : `${stats.questions} active questions powering ${stats.interviews} interviews`}
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Jump directly to specialized admin consoles for credit balances, cohort analytics, payment reconciliation, and system diagnostics.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
                {[
                  { label: 'Question Bank', href: '/admin/question-bank', icon: <Database size={16} /> },
                  { label: 'Cohort Analytics', href: '/admin/cohort-analytics', icon: <TrendingUp size={16} /> },
                  { label: 'Credit Ledger', href: '/admin-credit-management', icon: <Coins size={16} /> },
                  { label: 'Payment Sync', href: '/admin-payment-sync', icon: <CreditCard size={16} /> },
                ].map(item => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex flex-col justify-between gap-3 p-4 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 transition-all min-w-[130px]"
                  >
                    <div className="flex items-center justify-between text-sky-300">
                      {item.icon}
                      <ArrowUpRight size={14} className="opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                    </div>
                    <span className="text-xs font-700 text-white">{item.label}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Quick Actions */}
            <div className="surface p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-700 text-foreground flex items-center gap-2">
                  <Database size={16} className="text-primary" /> Quick Workflows
                </h3>
                <Link
                  href="/admin-diagnostic"
                  className="text-xs font-700 text-primary hover:underline flex items-center gap-1"
                >
                  <Activity size={13} /> Diagnostics
                </Link>
              </div>
              <div className="space-y-2.5">
                {[
                  {
                    label: 'Manage Interview Questions',
                    desc: `${stats.questions} active prompts across technical & behavioral rounds`,
                    tab: 'questions' as AdminTab,
                    icon: <Database size={15} />,
                    badge: 'bg-primary-soft text-primary-deep',
                  },
                  {
                    label: 'View Recruiter Availability',
                    desc: 'Monitor booked and open interviewer schedule slots',
                    tab: 'recruiters' as AdminTab,
                    icon: <CalendarCheck size={15} />,
                    badge: 'bg-emerald-50 text-emerald-700',
                  },
                  {
                    label: 'Post New Job Opening',
                    desc: `${stats.jobs} active positions currently open for applications`,
                    tab: 'jobs' as AdminTab,
                    icon: <Briefcase size={15} />,
                    badge: 'bg-amber-50 text-amber-700',
                  },
                  {
                    label: 'Review Candidate Directory',
                    desc: `${stats.candidates} registered candidates with interview history`,
                    tab: 'candidates' as AdminTab,
                    icon: <Users size={15} />,
                    badge: 'bg-sky-50 text-sky-700',
                  },
                  {
                    label: 'Export Compliance CSVs',
                    desc: 'Download candidates, interview results, and recruiter feedback',
                    tab: 'exports' as AdminTab,
                    icon: <Download size={15} />,
                    badge: 'bg-violet-50 text-violet-700',
                  },
                ].map(action => (
                  <button
                    key={action.tab}
                    onClick={() => setActiveTab(action.tab)}
                    className="w-full flex items-center gap-3.5 px-4 py-3 bg-muted/60 hover:bg-muted rounded-2xl transition-all text-left group"
                  >
                    <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${action.badge}`}>
                      {action.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-700 text-foreground">{action.label}</p>
                      <p className="text-xs text-muted-foreground truncate">{action.desc}</p>
                    </div>
                    <ArrowUpRight size={15} className="text-ink-3 group-hover:text-primary transition-colors shrink-0" />
                  </button>
                ))}
              </div>
            </div>

            {/* Platform Volume Summary */}
            <div className="surface p-6 flex flex-col justify-between gap-6">
              <div>
                <h3 className="text-base font-700 text-foreground mb-1 flex items-center gap-2">
                  <TrendingUp size={16} className="text-primary" /> Platform Capacity & Volume
                </h3>
                <p className="text-xs text-muted-foreground mb-5">
                  Relative distribution of active records across core operational modules
                </p>

                <div className="space-y-4">
                  {[
                    { label: 'Total Candidates', value: stats.candidates, color: 'bg-primary' },
                    { label: 'Total Interviews Conducted', value: stats.interviews, color: 'bg-sky-500' },
                    { label: 'Active Question Prompts', value: stats.questions, color: 'bg-amber-500' },
                    { label: 'Active Job Postings', value: stats.jobs, color: 'bg-emerald-500' },
                  ].map(item => (
                    <div key={item.label}>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-600 text-ink-2">{item.label}</span>
                        <span className="font-800 text-foreground tabular-nums">{item.value.toLocaleString()}</span>
                      </div>
                      <div className="h-2.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${item.color}`}
                          style={{ width: `${Math.max(4, Math.min(100, (item.value / maxSummary) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-primary-soft/60 border border-primary/15 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ShieldCheck size={20} className="text-primary shrink-0" />
                  <div>
                    <p className="text-xs font-700 text-primary-deep">Need enterprise billing or user RBAC?</p>
                    <p className="text-[11px] text-ink-2 mt-0.5">Open the Super Admin Control Panel for global tier & verification controls.</p>
                  </div>
                </div>
                <Link href="/super-admin" className="btn btn-sm btn-primary shrink-0">
                  Super Admin
                </Link>
              </div>
            </div>
          </div>

          {/* Platform Activity Heatmap */}
          <div className="surface p-2 sm:p-3">
            <ActivityHeatmap
              title="Platform Activity Heatmap (By Hour & Day)"
              subtitle="Interview sessions in the last 7 days (from scheduled and completed timestamps)"
              colorScheme="violet"
              mode="hourly"
              data={heatmapData}
              data-tour="admin-heatmap"
            />
          </div>
        </div>
      )}

      {activeTab === 'questions' && (
        <QuestionsPanel onCountChange={c => setStats(s => ({ ...s, questions: c }))} />
      )}
      {activeTab === 'recruiters' && <RecruitersPanel />}
      {activeTab === 'jobs' && (
        <JobsPanel onActiveCountChange={c => setStats(s => ({ ...s, jobs: c }))} />
      )}
      {activeTab === 'candidates' && <CandidatesPanel />}
      {activeTab === 'exports' && <ExportsPanel />}
    </div>
  );
}
