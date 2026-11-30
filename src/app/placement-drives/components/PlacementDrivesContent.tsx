'use client';
import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Target, Building2, Plus, Search, Briefcase, Calendar, Loader2, RefreshCw,
  X, Users, CheckCircle2, TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { csrfHeaders } from '@/lib/api/apiClient';

type Tab = 'drives' | 'pipeline' | 'analytics';

interface Drive {
  id: string;
  company_name: string;
  role_title: string;
  location?: string | null;
  package_lpa_min?: number | null;
  package_lpa_max?: number | null;
  drive_date?: string | null;
  status: 'draft' | 'active' | 'completed' | 'cancelled';
  selected_count: number;
  enrollment_count?: number;
  stage_counts?: Record<string, number>;
  notes?: string | null;
  created_at: string;
}

interface Kpis {
  activeDrives: number;
  totalSelected: number;
  totalDrives: number;
  completedDrives: number;
}

const TABS: { id: Tab; label: string }[] = [
  { id: 'drives', label: 'Placement Drives' },
  { id: 'pipeline', label: 'Drive Pipeline' },
  { id: 'analytics', label: 'Analytics' },
];

const STAGES = [
  'registered',
  'shortlisted',
  'interviewing',
  'selected',
  'offered',
  'rejected',
] as const;

const STATUS_STYLES: Record<string, string> = {
  draft: 'bg-muted text-ink-2 border-border',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-primary-soft text-primary-deep border-primary/25',
  cancelled: 'bg-red-50 text-red-600 border-red-200',
};

function CreateDriveModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [location, setLocation] = useState('');
  const [driveDate, setDriveDate] = useState('');
  const [minLpa, setMinLpa] = useState('');
  const [maxLpa, setMaxLpa] = useState('');
  const [status, setStatus] = useState<'draft' | 'active'>('active');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!company.trim()) {
      toast.error('Company name is required');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/placement-drives', {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          company_name: company.trim(),
          role_title: role.trim() || 'Open Role',
          location: location.trim() || undefined,
          drive_date: driveDate || undefined,
          package_lpa_min: minLpa ? Number(minLpa) : undefined,
          package_lpa_max: maxLpa ? Number(maxLpa) : undefined,
          status,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Failed to create drive');
      toast.success('Drive created');
      onCreated();
      onClose();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not create drive');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="bg-card rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-700 text-foreground">Create Placement Drive</h2>
          <button type="button" onClick={onClose} className="p-1 text-muted-foreground hover:text-foreground">
            <X size={16} />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-700 text-muted-foreground mb-1 block">Company</label>
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Google"
              className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>
          <div>
            <label className="text-xs font-700 text-muted-foreground mb-1 block">Role</label>
            <input
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. SDE Intern"
              className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-700 text-muted-foreground mb-1 block">Location</label>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Hyderabad"
                className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div>
              <label className="text-xs font-700 text-muted-foreground mb-1 block">Drive date</label>
              <input
                type="date"
                value={driveDate}
                onChange={(e) => setDriveDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-700 text-muted-foreground mb-1 block">Min LPA</label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={minLpa}
                onChange={(e) => setMinLpa(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div>
              <label className="text-xs font-700 text-muted-foreground mb-1 block">Max LPA</label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={maxLpa}
                onChange={(e) => setMaxLpa(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-700 text-muted-foreground mb-1 block">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'draft' | 'active')}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="active">Active</option>
              <option value="draft">Draft</option>
            </select>
          </div>
        </div>
        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 text-sm font-600 border border-border rounded-xl text-muted-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={submit}
            className="flex-1 py-2.5 text-sm font-700 bg-primary text-white rounded-xl hover:bg-primary-deep disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            Create
          </button>
        </div>
      </div>
    </div>
  );
}

function EnrollModal({
  drive,
  onClose,
  onDone,
}: {
  drive: Drive;
  onClose: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [stage, setStage] = useState<string>('registered');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name.trim() && !email.trim()) {
      toast.error('Name or email required');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/placement-drives/${drive.id}`, {
        method: 'PATCH',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          enroll: { candidate_name: name.trim(), candidate_email: email.trim(), stage },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Failed to enroll');
      toast.success('Candidate enrolled');
      onDone();
      onClose();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not enroll');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-base font-700 text-foreground">Enroll · {drive.company_name}</h2>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Candidate name"
          className="w-full px-3 py-2 text-sm border border-border rounded-lg"
        />
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          type="email"
          className="w-full px-3 py-2 text-sm border border-border rounded-lg"
        />
        <select
          value={stage}
          onChange={(e) => setStage(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-border rounded-lg"
        >
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 py-2 border border-border rounded-xl text-sm font-600 text-muted-foreground">
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={submit}
            className="flex-1 py-2 bg-primary text-white rounded-xl text-sm font-700 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Enroll'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PlacementDrivesContent() {
  const [activeTab, setActiveTab] = useState<Tab>('drives');
  const [search, setSearch] = useState('');
  const [drives, setDrives] = useState<Drive[]>([]);
  const [kpis, setKpis] = useState<Kpis>({
    activeDrives: 0,
    totalSelected: 0,
    totalDrives: 0,
    completedDrives: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [enrollDrive, setEnrollDrive] = useState<Drive | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/placement-drives');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Failed to load drives');
      setDrives((json.data || []) as Drive[]);
      setKpis(
        json.kpis || {
          activeDrives: 0,
          totalSelected: 0,
          totalDrives: 0,
          completedDrives: 0,
        },
      );
    } catch (err: unknown) {
      setDrives([]);
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = drives.filter((d) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      d.company_name.toLowerCase().includes(q) ||
      d.role_title.toLowerCase().includes(q) ||
      (d.location || '').toLowerCase().includes(q)
    );
  });

  const pipelineTotals: Record<string, number> = {};
  for (const s of STAGES) pipelineTotals[s] = 0;
  for (const d of drives) {
    for (const [stage, count] of Object.entries(d.stage_counts || {})) {
      pipelineTotals[stage] = (pipelineTotals[stage] || 0) + count;
    }
  }
  const totalEnrolled = Object.values(pipelineTotals).reduce((a, b) => a + b, 0);
  const selectedOrOffered = (pipelineTotals.selected || 0) + (pipelineTotals.offered || 0);
  const selectionRate = totalEnrolled
    ? Math.round((selectedOrOffered / totalEnrolled) * 100)
    : 0;

  const packages = drives
    .flatMap((d) => [d.package_lpa_min, d.package_lpa_max].filter((n): n is number => typeof n === 'number' && n > 0));
  const avgPackage = packages.length
    ? Math.round((packages.reduce((a, b) => a + b, 0) / packages.length) * 10) / 10
    : 0;

  const setStatus = async (drive: Drive, status: Drive['status']) => {
    try {
      const res = await fetch(`/api/placement-drives/${drive.id}`, {
        method: 'PATCH',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Update failed');
      toast.success(`Marked ${status}`);
      load();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  return (
    <div className="space-y-6 fade-in">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
            <Target size={20} className="text-emerald-600" />
          </div>
          <div>
            <h1 className="text-2xl font-800 text-foreground">Placement Drives</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Campus drives, pipeline stages, and selection analytics
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-4 py-2.5 shadow-sm">
            <div>
              <p className="text-base font-800 text-primary">{loading ? '—' : kpis.activeDrives}</p>
              <p className="text-[10px] text-muted-foreground">Active Drives</p>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-4 py-2.5 shadow-sm">
            <div>
              <p className="text-base font-800 text-green-600">{loading ? '—' : kpis.totalSelected}</p>
              <p className="text-[10px] text-muted-foreground">Total Selected</p>
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="p-2 border border-border rounded-lg text-muted-foreground hover:bg-muted"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-sm font-600 bg-primary hover:bg-primary-deep text-white rounded-lg transition-colors"
          >
            <Plus size={14} /> Create Drive
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="flex gap-0 border-b border-border">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={[
              'px-5 py-3 text-sm font-600 border-b-2 transition-all duration-150 -mb-px whitespace-nowrap',
              activeTab === tab.id
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'drives' && (
        <div className="space-y-4">
          <div className="relative flex-1 max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search drives..."
              className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-lg bg-card focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground gap-2 text-sm">
              <Loader2 size={18} className="animate-spin" /> Loading drives…
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-card border border-border rounded-2xl p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-primary-soft flex items-center justify-center mx-auto">
                <Building2 size={22} className="text-primary" />
              </div>
              <h2 className="text-base font-700 text-foreground">No placement drives yet</h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Create a drive to track campus hiring, enroll candidates, and measure selection rates.
              </p>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-600 bg-primary text-white rounded-lg"
              >
                <Plus size={14} /> Create Drive
              </button>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <Link
                  href="/jobs"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-600 text-primary border border-primary/30 rounded-lg hover:bg-primary-soft"
                >
                  <Briefcase size={13} /> Open jobs board
                </Link>
                <Link
                  href="/interview-calendar"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-600 text-muted-foreground border border-border rounded-lg hover:bg-muted"
                >
                  <Calendar size={13} /> Interview calendar
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map((d) => (
                <div
                  key={d.id}
                  className="bg-card border border-border rounded-xl p-5 hover:shadow-sm transition-shadow space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-700 text-foreground">{d.company_name}</p>
                      <p className="text-xs text-muted-foreground">{d.role_title}</p>
                    </div>
                    <span
                      className={`text-[10px] font-600 px-2 py-0.5 rounded-full border capitalize ${STATUS_STYLES[d.status]}`}
                    >
                      {d.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    {d.location && <span>{d.location}</span>}
                    {d.drive_date && <span>{d.drive_date}</span>}
                    {(d.package_lpa_min || d.package_lpa_max) && (
                      <span>
                        {d.package_lpa_min ?? '—'}–{d.package_lpa_max ?? '—'} LPA
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="bg-muted rounded-lg py-2">
                      <p className="text-sm font-800 text-foreground">{d.enrollment_count || 0}</p>
                      <p className="text-[10px] text-muted-foreground">Enrolled</p>
                    </div>
                    <div className="bg-muted rounded-lg py-2">
                      <p className="text-sm font-800 text-emerald-600">{d.selected_count || 0}</p>
                      <p className="text-[10px] text-muted-foreground">Selected</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEnrollDrive(d)}
                      className="flex-1 text-xs font-600 py-2 bg-primary text-white rounded-lg"
                    >
                      Enroll
                    </button>
                    {d.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => setStatus(d, 'completed')}
                        className="px-3 text-xs font-600 py-2 border border-border rounded-lg text-muted-foreground"
                      >
                        Complete
                      </button>
                    ) : d.status === 'draft' ? (
                      <button
                        type="button"
                        onClick={() => setStatus(d, 'active')}
                        className="px-3 text-xs font-600 py-2 border border-border rounded-lg text-muted-foreground"
                      >
                        Activate
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'pipeline' && (
        <div className="space-y-4">
          {totalEnrolled === 0 ? (
            <div className="bg-card border border-border rounded-xl p-10 text-center">
              <p className="text-sm font-600 text-foreground">Pipeline empty</p>
              <p className="text-xs text-muted-foreground mt-1">
                Enroll candidates on a drive to populate stage counts.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {STAGES.map((s) => (
                <div key={s} className="bg-card border border-border rounded-xl p-4">
                  <div className="w-8 h-8 rounded-lg bg-primary-soft text-primary flex items-center justify-center mb-2">
                    <Users size={14} />
                  </div>
                  <p className="text-xl font-800 text-foreground">{pipelineTotals[s] || 0}</p>
                  <p className="text-xs text-muted-foreground capitalize">{s}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'analytics' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-card border border-border rounded-xl p-5">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
              <CheckCircle2 size={16} />
            </div>
            <p className="text-2xl font-800 text-foreground">{selectionRate}%</p>
            <p className="text-xs text-muted-foreground">Selection rate (selected + offered)</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-5">
            <div className="w-9 h-9 rounded-lg bg-primary-soft text-primary flex items-center justify-center mb-3">
              <TrendingUp size={16} />
            </div>
            <p className="text-2xl font-800 text-foreground">{avgPackage || '—'}</p>
            <p className="text-xs text-muted-foreground">Avg package (LPA) from drive ranges</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-5">
            <div className="w-9 h-9 rounded-lg bg-primary-soft text-primary flex items-center justify-center mb-3">
              <Target size={16} />
            </div>
            <p className="text-2xl font-800 text-foreground">{kpis.completedDrives}</p>
            <p className="text-xs text-muted-foreground">Completed drives</p>
          </div>
        </div>
      )}

      {showCreate && <CreateDriveModal onClose={() => setShowCreate(false)} onCreated={load} />}
      {enrollDrive && (
        <EnrollModal drive={enrollDrive} onClose={() => setEnrollDrive(null)} onDone={load} />
      )}
    </div>
  );
}
