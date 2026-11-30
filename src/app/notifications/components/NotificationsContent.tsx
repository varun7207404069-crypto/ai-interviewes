'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell, CheckCheck, BarChart2, Gift, CalendarCheck, Award, X, Info,
  Loader2, WifiOff, ClipboardList, Star, Clock, ChevronRight, Filter,
  CheckCircle2, Circle, CreditCard,
} from 'lucide-react';
import { notificationService, DBNotification } from '@/lib/services/notificationService';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import PageMasthead from '@/components/ui/PageMasthead';

type NotifType = DBNotification['type'];

interface TypeConfig {
  icon: React.ReactNode;
  dot: string;
  iconBg: string;
  label: string;
  deepLink?: string;
}

const typeConfig: Record<NotifType, TypeConfig> = {
  interview_scheduled: {
    icon: <CalendarCheck size={15} />,
    dot: 'bg-primary',
    iconBg: 'bg-primary/15 text-primary',
    label: 'Interview Scheduled',
    deepLink: '/invitations',
  },
  interview_reminder: {
    icon: <Clock size={15} />,
    dot: 'bg-amber-400',
    iconBg: 'bg-amber-400/15 text-amber-400',
    label: 'Interview Reminder',
    deepLink: '/invitations',
  },
  assessment_assigned: {
    icon: <ClipboardList size={15} />,
    dot: 'bg-primary',
    iconBg: 'bg-primary/15 text-primary',
    label: 'Assessment Assigned',
    deepLink: '/assessments',
  },
  shortlisted: {
    icon: <Star size={15} />,
    dot: 'bg-amber-500',
    iconBg: 'bg-amber-500/15 text-amber-500',
    label: 'Shortlisted',
    deepLink: '/jobs',
  },
  offer_accepted: {
    icon: <Award size={15} />,
    dot: 'bg-emerald-500',
    iconBg: 'bg-emerald-500/15 text-emerald-500',
    label: 'Offer Accepted',
    deepLink: '/job-offers',
  },
  task_due: {
    icon: <Clock size={15} />,
    dot: 'bg-rose-500',
    iconBg: 'bg-rose-500/15 text-rose-500',
    label: 'Task Due',
    deepLink: '/crm',
  },
  score_ready: {
    icon: <BarChart2 size={15} />,
    dot: 'bg-primary/80',
    iconBg: 'bg-primary/15 text-primary/80',
    label: 'Score Ready',
    deepLink: '/interview-results',
  },
  offer_received: {
    icon: <Gift size={15} />,
    dot: 'bg-emerald-400',
    iconBg: 'bg-emerald-400/15 text-emerald-400',
    label: 'Offer Received',
    deepLink: '/job-offers',
  },
  booking_confirmed: {
    icon: <CalendarCheck size={15} />,
    dot: 'bg-primary',
    iconBg: 'bg-primary/15 text-primary',
    label: 'Booking Confirmed',
    deepLink: '/invitations',
  },
  interview_completed: {
    icon: <Award size={15} />,
    dot: 'bg-amber-400',
    iconBg: 'bg-amber-400/15 text-amber-400',
    label: 'Interview Completed',
    deepLink: '/interview-results',
  },
  offer_declined: {
    icon: <X size={15} />,
    dot: 'bg-red-400',
    iconBg: 'bg-red-400/15 text-red-400',
    label: 'Offer Declined',
    deepLink: '/job-offers',
  },
  seat_purchase: {
    icon: <CreditCard size={15} />,
    dot: 'bg-emerald-500',
    iconBg: 'bg-emerald-500/15 text-emerald-500',
    label: 'Seat Purchase',
    deepLink: '/institution-subscription',
  },
  system: {
    icon: <Info size={15} />,
    dot: 'bg-slate-400',
    iconBg: 'bg-slate-400/15 text-ink-3',
    label: 'System',
  },
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function groupByDate(notifications: DBNotification[]): { label: string; items: DBNotification[] }[] {
  const groups: Record<string, DBNotification[]> = {};
  const now = new Date();

  notifications.forEach(n => {
    const d = new Date(n.created_at);
    const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
    let label: string;
    if (diffDays === 0) label = 'Today';
    else if (diffDays === 1) label = 'Yesterday';
    else if (diffDays < 7) label = 'This Week';
    else if (diffDays < 30) label = 'This Month';
    else label = 'Older';

    if (!groups[label]) groups[label] = [];
    groups[label].push(n);
  });

  const order = ['Today', 'Yesterday', 'This Week', 'This Month', 'Older'];
  return order.filter(l => groups[l]).map(l => ({ label: l, items: groups[l] }));
}

type FilterType = 'all' | 'unread' | NotifType;

const FILTER_TABS: { key: FilterType; label: string; icon?: React.ReactNode }[] = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'interview_scheduled', label: 'Interviews', icon: <CalendarCheck size={12} /> },
  { key: 'assessment_assigned', label: 'Assessments', icon: <ClipboardList size={12} /> },
  { key: 'shortlisted', label: 'Shortlisted', icon: <Star size={12} /> },
  { key: 'offer_accepted', label: 'Offers', icon: <Award size={12} /> },
  { key: 'task_due', label: 'Tasks', icon: <Clock size={12} /> },
];

const POLL_INTERVAL_MS = 20_000;

export default function NotificationsContent() {
  const [notifications, setNotifications] = useState<DBNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterType>('all');
  const [markingAll, setMarkingAll] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(true);
  const channelRef = useRef<any>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const { user } = useAuth();
  const router = useRouter();

  const loadNotifications = useCallback(async () => {
    const data = await notificationService.getAll();
    setNotifications(data);
    setLoading(false);
  }, []);

  const startPolling = useCallback(() => {
    if (pollTimerRef.current) return;
    pollTimerRef.current = setInterval(() => { loadNotifications(); }, POLL_INTERVAL_MS);
  }, [loadNotifications]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) { clearInterval(pollTimerRef.current); pollTimerRef.current = null; }
  }, []);

  useEffect(() => { loadNotifications(); }, [loadNotifications]);

  useEffect(() => {
    if (!user?.id) return;
    const supabase = createClient();
    const channelId = `notifications-page-${user.id}-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    let channel: any = null;
    try {
      channel = supabase
        .channel(channelId)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` }, (payload) => {
          setNotifications(prev => [payload.new as DBNotification, ...prev]);
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` }, () => {
          loadNotifications();
        })
        .subscribe((status: string) => {
          if (status === 'SUBSCRIBED') { setRealtimeConnected(true); stopPolling(); }
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { setRealtimeConnected(false); startPolling(); }
        });
      channelRef.current = channel;
    } catch (e) {
      console.warn('Realtime subscribe failed for notifications-page', e);
    }

    const handleFocus = () => {
      if (document.visibilityState === 'visible') void loadNotifications();
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    return () => {
      stopPolling();
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
      if (channel && supabase) {
        try { supabase.removeChannel(channel); } catch {}
      }
    };
  }, [user?.id, loadNotifications, startPolling, stopPolling]);

  const handleMarkRead = async (id: string) => {
    await notificationService.markAsRead(id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    await notificationService.markAllAsRead();
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    setMarkingAll(false);
  };

  const handleNotifClick = async (notif: DBNotification) => {
    if (!notif.is_read) await handleMarkRead(notif.id);
    const dest = notif.action_url || typeConfig[notif.type]?.deepLink;
    if (dest) router.push(dest);
  };

  const filtered = notifications.filter(n => {
    if (filter === 'all') return true;
    if (filter === 'unread') return !n.is_read;
    // For offer_accepted filter, also include offer_received
    if (filter === 'offer_accepted') return n.type === 'offer_accepted' || n.type === 'offer_received';
    return n.type === filter;
  });

  const unreadCount = notifications.filter(n => !n.is_read).length;
  const grouped = groupByDate(filtered);

  return (
    <div className="space-y-6 fade-in">
      <PageMasthead
        title="Notifications"
        description="Updates about your interviews, offers and account."
        stats={[
          { label: 'Unread', value: unreadCount, tone: unreadCount > 0 ? 'warn' : 'default' },
          { label: 'Total', value: notifications.length },
        ]}
        actions={
          <>
            <span className={`chip ${realtimeConnected ? 'bg-success-bg text-success' : 'bg-warning-bg text-warning'}`}>
              {realtimeConnected ? <span className="w-1.5 h-1.5 rounded-full bg-success" /> : <WifiOff size={12} />}
              {realtimeConnected ? 'Live' : 'Checking every minute'}
            </span>
            {unreadCount > 0 && (
              <button onClick={handleMarkAllRead} disabled={markingAll} className="btn btn-quiet">
                {markingAll ? <Loader2 size={15} className="animate-spin" /> : <CheckCheck size={15} />}
                Mark all read
              </button>
            )}
          </>
        }
      />

      {/* Filter Tabs */}
      <div className="flex gap-0 border-b border-border overflow-x-auto scrollbar-hide">
        {FILTER_TABS.map(tab => {
          const count = tab.key === 'unread'
            ? unreadCount
            : tab.key === 'all'
              ? notifications.length
              : tab.key === 'offer_accepted'
                ? notifications.filter(n => n.type === 'offer_accepted' || n.type === 'offer_received').length
                : notifications.filter(n => n.type === tab.key).length;

          return (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={[
                'flex items-center gap-1.5 px-4 py-3 text-sm font-600 border-b-2 transition-all duration-150 -mb-px whitespace-nowrap',
                filter === tab.key
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              ].join(' ')}
            >
              {tab.icon}
              {tab.label}
              {count > 0 && (
                <span className={`text-[10px] font-700 rounded-full px-1.5 py-0.5 min-w-[18px] text-center ${filter === tab.key ? 'bg-primary/15 text-primary' : 'bg-[#F0F2F8] text-muted-foreground'
                  }`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Notification List */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={24} className="animate-spin text-primary" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16">
          <Bell size={36} className="text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-foreground font-500">No notifications</p>
          <p className="text-sm text-muted-foreground mt-1">
            {filter === 'unread' ? 'All caught up! No unread notifications.' : 'Nothing here yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6 max-w-2xl">
          {grouped.map(group => (
            <div key={group.label}>
              {/* Date group header */}
              <div className="flex items-center gap-3 mb-3">
                <span className="text-xs font-700 text-muted-foreground uppercase tracking-wider">{group.label}</span>
                <div className="flex-1 h-px bg-border" />
                <span className="text-xs text-muted-foreground">{group.items.length}</span>
              </div>

              <div className="space-y-2">
                {group.items.map(notif => {
                  const cfg = typeConfig[notif.type] || typeConfig.system;
                  const hasDeepLink = !!(notif.action_url || cfg.deepLink);

                  return (
                    <div
                      key={notif.id}
                      className={`bg-card border rounded-2xl p-4 flex items-start gap-4 transition-all group ${!notif.is_read
                          ? 'border-primary/25 bg-primary-soft/50'
                          : 'border-border hover:border-[#D0D8E8]'
                        }`}
                    >
                      {/* Icon */}
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${cfg.iconBg}`}>
                        {cfg.icon}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className={`text-sm leading-snug ${!notif.is_read ? 'font-700 text-foreground' : 'font-500 text-ink-2'}`}>
                                {notif.title}
                              </p>
                              <span className={`text-[10px] font-600 px-1.5 py-0.5 rounded-full ${cfg.iconBg}`}>
                                {cfg.label}
                              </span>
                              {!notif.is_read && (
                                <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{notif.message}</p>
                            <div className="flex items-center gap-3 mt-2">
                              <p className="text-xs text-muted-foreground/60">{timeAgo(notif.created_at)}</p>
                              {hasDeepLink && (
                                <button
                                  onClick={() => handleNotifClick(notif)}
                                  className="flex items-center gap-1 text-xs text-primary hover:text-[#0B7A70] font-500 transition-colors"
                                >
                                  View details <ChevronRight size={11} />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Mark read toggle */}
                          <button
                            onClick={() => !notif.is_read ? handleMarkRead(notif.id) : undefined}
                            className={`shrink-0 mt-0.5 transition-colors ${notif.is_read
                                ? 'text-muted-foreground/30 cursor-default'
                                : 'text-muted-foreground hover:text-primary'
                              }`}
                            title={notif.is_read ? 'Read' : 'Mark as read'}
                          >
                            {notif.is_read
                              ? <CheckCircle2 size={16} />
                              : <Circle size={16} />
                            }
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {/* History footer */}
          <div className="text-center py-4 border-t border-border">
            <p className="text-xs text-muted-foreground">
              Showing {filtered.length} of {notifications.length} notifications
              {filter !== 'all' && (
                <button onClick={() => setFilter('all')} className="ml-2 text-primary hover:underline">
                  View all
                </button>
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
