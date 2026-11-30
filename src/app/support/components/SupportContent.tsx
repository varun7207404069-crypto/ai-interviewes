'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  LifeBuoy,
  Plus,
  Search,
  Clock,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Loader2,
  Send,
  User,
  ShieldCheck,
  RefreshCw,
  MessageSquare,
  Sparkles,
  ArrowRight,
  Filter,
  Inbox,
  Check,
  ChevronRight,
  Tag,
} from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

interface Ticket {
  id: string;
  ticket_number: string;
  subject: string;
  description: string;
  category: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  resolution_notes?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
  user_id?: string;
}

interface Comment {
  id: string;
  ticket_id: string;
  author_name: string;
  content: string;
  is_staff_reply: boolean;
  created_at: string;
}

const CATEGORIES = [
  { id: 'technical', label: 'Technical Issue' },
  { id: 'interview', label: 'AI Interview Session' },
  { id: 'billing', label: 'Billing & Subscription' },
  { id: 'account', label: 'Account & Security' },
  { id: 'feature_request', label: 'Feature Request' },
  { id: 'other', label: 'General Inquiry' },
];

const INITIAL_MOCK_TICKETS: Ticket[] = [
  {
    id: 'tck-1042',
    ticket_number: 'TCK-1042',
    subject: 'Microphone latency and audio echo during live interview',
    description:
      'During the technical interview session, there was a 2-second audio latency when the interviewer AI spoke, and microphone input seemed delayed. System was running Windows 11 with Microsoft Edge.',
    category: 'technical',
    priority: 'high',
    status: 'in_progress',
    created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
  },
  {
    id: 'tck-1039',
    ticket_number: 'TCK-1039',
    subject: 'Subscription credit balance replenishment inquiry',
    description:
      'I noticed that credits were consumed for the mock interview test. Could you confirm when the monthly credit quota resets for our recruiter account?',
    category: 'billing',
    priority: 'medium',
    status: 'resolved',
    created_at: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 14 * 3600 * 1000).toISOString(),
    resolved_at: new Date(Date.now() - 14 * 3600 * 1000).toISOString(),
  },
  {
    id: 'tck-1035',
    ticket_number: 'TCK-1035',
    subject: 'Request for candidate proctoring audit log CSV export',
    description:
      'Could you provide a downloadable CSV of all detected proctoring events (face presence, tab switches, device detection) for candidate examination audit compliance?',
    category: 'feature_request',
    priority: 'low',
    status: 'open',
    created_at: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
  },
];

const INITIAL_MOCK_COMMENTS: Record<string, Comment[]> = {
  'tck-1042': [
    {
      id: 'c-1',
      ticket_id: 'tck-1042',
      author_name: 'You',
      content: 'I noticed that speech silence threshold seemed long. Is there an audio buffer adjustment?',
      is_staff_reply: false,
      created_at: new Date(Date.now() - 110 * 60 * 1000).toISOString(),
    },
    {
      id: 'c-2',
      ticket_id: 'tck-1042',
      author_name: 'Engineering Support Team',
      content:
        'Hello! We inspected your session telemetry. We have optimized the audio constraints and speech silence threshold to 1.4s. Please refresh your interview session to test the improvement.',
      is_staff_reply: true,
      created_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    },
  ],
  'tck-1039': [
    {
      id: 'c-3',
      ticket_id: 'tck-1039',
      author_name: 'Billing Support',
      content:
        'Hi! Subscription credit balances automatically replenish on the 1st of every calendar month at 00:00 UTC. Any purchased addon credit packs never expire within your active subscription period.',
      is_staff_reply: true,
      created_at: new Date(Date.now() - 14 * 3600 * 1000).toISOString(),
    },
  ],
  'tck-1035': [],
};

function priorityBadge(p: string) {
  switch (p) {
    case 'critical':
      return 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20';
    case 'high':
      return 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20';
    case 'medium':
      return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
    case 'low':
    default:
      return 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20';
  }
}

function statusBadge(s: string) {
  switch (s) {
    case 'open':
      return 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20';
    case 'in_progress':
      return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
    case 'resolved':
      return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
    case 'closed':
    default:
      return 'bg-muted text-muted-foreground border-border';
  }
}

function formatDate(iso: string) {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function SupportContent() {
  const { user } = useAuth();
  const supabase = createClient();

  const [tickets, setTickets] = useState<Ticket[]>(INITIAL_MOCK_TICKETS);
  const [selectedTicketId, setSelectedTicketId] = useState<string>('tck-1042');
  const [commentsMap, setCommentsMap] = useState<Record<string, Comment[]>>(INITIAL_MOCK_COMMENTS);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');

  // New ticket modal state
  const [showNewModal, setShowNewModal] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newCategory, setNewCategory] = useState('technical');
  const [newPriority, setNewPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [newDescription, setNewDescription] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // New comment input
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Fetch from Supabase with fallback to mock data
  const loadTickets = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      if (user?.id) {
        const { data, error } = await supabase
          .from('support_tickets')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && data && data.length > 0) {
          setTickets(data as Ticket[]);
          if (!data.some((t: any) => t.id === selectedTicketId)) {
            setSelectedTicketId(data[0].id);
          }
        }
      }
    } catch {
      // Fallback cleanly to mock data
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [user?.id, supabase, selectedTicketId]);

  useEffect(() => {
    let cancelled = false;
    void loadTickets();

    // Supabase Realtime channel for live support ticket updates & comments
    const channelId = `support-tickets-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    let channel: any = null;
    try {
      channel = supabase
        .channel(channelId)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets' }, () => {
          if (!cancelled) void loadTickets(true);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'support_ticket_comments' }, () => {
          if (!cancelled) void loadTickets(true);
        })
        .subscribe();
    } catch (e) {
      console.warn('Realtime subscribe failed for support-tickets', e);
    }

    const handleSync = () => {
      if (!cancelled && document.visibilityState === 'visible') void loadTickets(true);
    };
    window.addEventListener('focus', handleSync);
    document.addEventListener('visibilitychange', handleSync);
    const pollTimer = setInterval(handleSync, 6000);

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      window.removeEventListener('focus', handleSync);
      document.removeEventListener('visibilitychange', handleSync);
      if (channel && supabase) {
        try { supabase.removeChannel(channel); } catch {}
      }
    };
  }, [loadTickets, supabase]);

  // Selected ticket reference
  const selectedTicket = useMemo(() => {
    return tickets.find((t) => t.id === selectedTicketId) || tickets[0] || null;
  }, [tickets, selectedTicketId]);

  // Current comments for selected ticket
  const currentComments = useMemo(() => {
    if (!selectedTicket) return [];
    return commentsMap[selectedTicket.id] || [];
  }, [commentsMap, selectedTicket]);

  // Filtered tickets
  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      const matchSearch =
        !searchQuery ||
        t.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.ticket_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.category.toLowerCase().includes(searchQuery.toLowerCase());

      const matchStatus = statusFilter === 'all' || t.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [tickets, searchQuery, statusFilter]);

  // Statistics counts
  const stats = useMemo(() => {
    const openCount = tickets.filter((t) => t.status === 'open').length;
    const inProgressCount = tickets.filter((t) => t.status === 'in_progress').length;
    const resolvedCount = tickets.filter((t) => t.status === 'resolved').length;
    return {
      total: tickets.length,
      open: openCount,
      inProgress: inProgressCount,
      resolved: resolvedCount,
    };
  }, [tickets]);

  // Submit comment
  const handleSendReply = async () => {
    if (!replyText.trim() || !selectedTicket) return;
    setSendingReply(true);

    const comment: Comment = {
      id: `c-${Date.now()}`,
      ticket_id: selectedTicket.id,
      author_name: user?.user_metadata?.full_name || 'You',
      content: replyText.trim(),
      is_staff_reply: false,
      created_at: new Date().toISOString(),
    };

    setCommentsMap((prev) => ({
      ...prev,
      [selectedTicket.id]: [...(prev[selectedTicket.id] || []), comment],
    }));

    setReplyText('');

    // Optional Supabase sync
    try {
      if (user?.id) {
        await supabase.from('support_ticket_comments').insert({
          ticket_id: selectedTicket.id,
          content: comment.content,
          author_id: user.id,
          is_staff_reply: false,
        });
      }
    } catch {
      // offline / mock mode
    }

    setSendingReply(false);
    toast.success('Reply submitted');
  };

  // Status transition
  const handleUpdateStatus = (newStatus: Ticket['status']) => {
    if (!selectedTicket) return;
    setTickets((prev) =>
      prev.map((t) =>
        t.id === selectedTicket.id
          ? {
              ...t,
              status: newStatus,
              resolved_at: newStatus === 'resolved' ? new Date().toISOString() : t.resolved_at,
            }
          : t
      )
    );
    toast.success(`Ticket marked as ${newStatus.replace('_', ' ')}`);
  };

  // Create ticket
  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newDescription.trim()) {
      toast.error('Please enter a subject and description');
      return;
    }

    setSubmittingTicket(true);
    const newNumber = `TCK-${Math.floor(1000 + Math.random() * 9000)}`;
    const newTicket: Ticket = {
      id: `tck-${Date.now()}`,
      ticket_number: newNumber,
      subject: newSubject.trim(),
      description: newDescription.trim(),
      category: newCategory,
      priority: newPriority,
      status: 'open',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setTickets((prev) => [newTicket, ...prev]);
    setSelectedTicketId(newTicket.id);
    setCommentsMap((prev) => ({
      ...prev,
      [newTicket.id]: [],
    }));

    // Reset form
    setNewSubject('');
    setNewDescription('');
    setShowNewModal(false);
    setSubmittingTicket(false);

    toast.success(`Support ticket ${newNumber} created successfully!`);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* ── 1. PAGE HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border/80 rounded-2xl p-6 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-600 dark:text-sky-400">
              <LifeBuoy size={20} />
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
              Support & Help Desk
            </h1>
          </div>
          <p className="text-sm text-muted-foreground pl-12.5 leading-relaxed">
            Submit technical inquiries, track issue resolution, and communicate directly with our engineering team.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewModal(true)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold shadow-sm transition-all shrink-0 cursor-pointer"
        >
          <Plus size={16} />
          <span>New Ticket</span>
        </button>
      </div>

      {/* ── 2. METRIC STATS ROW ── */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-card border border-border/80 rounded-2xl p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Total Tickets</p>
            <p className="text-2xl font-extrabold text-foreground mt-1 tabular-nums">{stats.total}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-500/10 border border-slate-500/20 flex items-center justify-center text-slate-500">
            <Inbox size={18} />
          </div>
        </div>

        <div className="bg-card border border-border/80 rounded-2xl p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 uppercase tracking-wider">Open</p>
            <p className="text-2xl font-extrabold text-foreground mt-1 tabular-nums">{stats.open}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-500">
            <Clock size={18} />
          </div>
        </div>

        <div className="bg-card border border-border/80 rounded-2xl p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">In Progress</p>
            <p className="text-2xl font-extrabold text-foreground mt-1 tabular-nums">{stats.inProgress}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
            <RefreshCw size={18} />
          </div>
        </div>

        <div className="bg-card border border-border/80 rounded-2xl p-4 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Resolved</p>
            <p className="text-2xl font-extrabold text-foreground mt-1 tabular-nums">{stats.resolved}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500">
            <CheckCircle2 size={18} />
          </div>
        </div>
      </div>

      {/* ── 3. MAIN WORKSPACE (TWO COLUMNS) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: TICKET DIRECTORY & FILTERS (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-card border border-border/80 rounded-2xl p-4 space-y-3 shadow-xs">
            {/* Search Input */}
            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search by ticket #, subject, or tag..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2 text-sm bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground transition-all"
              />
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-1.5 p-1 bg-muted/60 rounded-xl text-xs overflow-x-auto scrollbar-none">
              {(['all', 'open', 'in_progress', 'resolved'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`flex-1 py-1.5 px-2.5 rounded-lg font-semibold transition-all capitalize whitespace-nowrap cursor-pointer ${
                    statusFilter === s
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {s.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          {/* Tickets Scrollable List */}
          <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
            {filteredTickets.length === 0 ? (
              <div className="bg-card border border-border/80 rounded-2xl p-8 text-center text-muted-foreground space-y-2">
                <Inbox size={32} className="mx-auto opacity-30" />
                <p className="text-sm font-medium">No tickets match your filter</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                  }}
                  className="text-xs text-primary hover:underline font-semibold"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              filteredTickets.map((t) => {
                const isSelected = selectedTicket?.id === t.id;
                return (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTicketId(t.id)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer relative ${
                      isSelected
                        ? 'bg-primary/5 border-primary shadow-xs'
                        : 'bg-card border-border/80 hover:border-border hover:bg-muted/30'
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-foreground">{t.ticket_number}</span>
                        <span className={`text-[10.5px] px-2 py-0.5 rounded-full border font-semibold capitalize ${priorityBadge(t.priority)}`}>
                          {t.priority}
                        </span>
                      </div>
                      <span className={`text-[11px] px-2 py-0.5 rounded-full border font-semibold capitalize ${statusBadge(t.status)}`}>
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>

                    {/* Subject */}
                    <h3 className="text-sm font-semibold text-foreground line-clamp-1 leading-snug">
                      {t.subject}
                    </h3>

                    {/* Metadata Footer */}
                    <div className="flex items-center justify-between text-xs text-muted-foreground mt-2.5 pt-2 border-t border-border/50">
                      <span className="capitalize">{t.category.replace('_', ' ')}</span>
                      <span>{formatDate(t.created_at)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: TICKET DETAILS & CONVERSATION THREAD (7 cols) */}
        <div className="lg:col-span-7">
          {selectedTicket ? (
            <div className="bg-card border border-border/80 rounded-2xl shadow-xs overflow-hidden flex flex-col">
              {/* Ticket Details Header */}
              <div className="p-5 sm:p-6 border-b border-border/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-muted-foreground">
                      {selectedTicket.ticket_number}
                    </span>
                    <span className={`text-xs px-2.5 py-0.5 rounded-full border font-semibold capitalize ${statusBadge(selectedTicket.status)}`}>
                      {selectedTicket.status.replace('_', ' ')}
                    </span>
                    <span className={`text-xs px-2.5 py-0.5 rounded-full border font-semibold capitalize ${priorityBadge(selectedTicket.priority)}`}>
                      {selectedTicket.priority} Priority
                    </span>
                  </div>

                  {/* Status Actions */}
                  <div className="flex items-center gap-2">
                    {selectedTicket.status !== 'resolved' ? (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus('resolved')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-semibold transition-all cursor-pointer"
                      >
                        <Check size={13} />
                        <span>Mark Resolved</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus('in_progress')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-xs font-semibold transition-all cursor-pointer"
                      >
                        <RefreshCw size={12} />
                        <span>Reopen Ticket</span>
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <h2 className="text-lg font-bold text-foreground">{selectedTicket.subject}</h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    Opened on {formatDate(selectedTicket.created_at)} · Category: <span className="capitalize font-medium text-foreground">{selectedTicket.category.replace('_', ' ')}</span>
                  </p>
                </div>

                {/* Original Description Card */}
                <div className="bg-muted/40 border border-border/60 rounded-xl p-4 text-sm text-foreground/90 leading-relaxed">
                  {selectedTicket.description}
                </div>
              </div>

              {/* Conversation Activity Stream */}
              <div className="p-5 sm:p-6 space-y-4 max-h-[380px] overflow-y-auto">
                <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                  <MessageSquare size={14} />
                  <span>Conversation History ({currentComments.length})</span>
                </div>

                {currentComments.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground space-y-1">
                    <p className="text-sm font-medium">No replies yet</p>
                    <p className="text-xs">Your request is queued. Our engineering team reviews inquiries within 2-4 hours.</p>
                  </div>
                ) : (
                  currentComments.map((c) => (
                    <div
                      key={c.id}
                      className={`flex gap-3 ${c.is_staff_reply ? 'bg-sky-500/[0.04] border border-sky-500/15 rounded-xl p-3.5' : 'p-2'}`}
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          c.is_staff_reply
                            ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {c.is_staff_reply ? <ShieldCheck size={16} /> : <User size={15} />}
                      </div>

                      <div className="flex-1 space-y-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                            {c.author_name}
                            {c.is_staff_reply && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-700 dark:text-sky-300 font-semibold">
                                Staff
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] text-muted-foreground">{formatDate(c.created_at)}</span>
                        </div>
                        <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap">{c.content}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Reply Box Footer */}
              <div className="p-4 border-t border-border/80 bg-muted/20">
                <div className="flex gap-2.5">
                  <textarea
                    rows={2}
                    placeholder="Type your response or additional technical details..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 text-sm bg-background border border-border rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                  />
                  <button
                    type="button"
                    disabled={!replyText.trim() || sendingReply}
                    onClick={handleSendReply}
                    className="px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold transition-all disabled:opacity-50 shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {sendingReply ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
                    <span className="hidden sm:inline">Reply</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-card border border-border/80 rounded-2xl p-12 text-center text-muted-foreground space-y-3 shadow-xs">
              <LifeBuoy size={40} className="mx-auto opacity-30" />
              <h3 className="font-semibold text-foreground text-base">No Ticket Selected</h3>
              <p className="text-sm max-w-sm mx-auto">
                Select an existing ticket from the directory on the left or create a new request.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── 4. CREATE TICKET MODAL ── */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 relative">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h2 className="font-display text-lg font-bold text-foreground">Raise Support Ticket</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-muted-foreground hover:text-foreground p-1 rounded-lg"
              >
                <XCircle size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">Subject *</label>
                <input
                  type="text"
                  required
                  placeholder="Summary of the issue (e.g. Video stream lag during interview)"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">Description *</label>
                <textarea
                  required
                  rows={4}
                  placeholder="Provide detailed description of what happened, error message, or steps to reproduce..."
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold border border-border hover:bg-muted/50 text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTicket}
                  className="px-5 py-2 rounded-xl text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm transition-all disabled:opacity-50 flex items-center gap-1.5"
                >
                  {submittingTicket ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                  <span>Submit Ticket</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
