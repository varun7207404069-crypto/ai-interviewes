'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Calendar,
  Clock,
  CheckCircle2,
  CalendarDays,
  AlertCircle,
  Briefcase,
  Building2,
  ArrowLeft,
  UserCheck,
  RefreshCw,
} from 'lucide-react';
import { availabilityService, bookingService, DBAvailabilitySlot } from '@/lib/services/offerService';
import { candidateService } from '@/lib/services/interviewService';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import PageMasthead from '@/components/ui/PageMasthead';
import SideNote, { RehearseCard, Checklist } from '@/components/ui/SideNote';
import DaylightLoader from '@/components/ui/DaylightLoader';

interface JobPosting {
  id: string;
  title: string;
  department: string | null;
  description: string | null;
  created_by: string | null;
  applications_count?: number | null;
  user_profiles?: { full_name: string; company_name: string | null } | null;
}

function getLocalTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getLocalTomorrowStr(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
}

function isSlotUpcoming(slot: DBAvailabilitySlot): boolean {
  const now = new Date();
  const todayStr = getLocalTodayStr();
  if (slot.slot_date > todayStr) return true;
  if (slot.slot_date < todayStr) return false;
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return String(slot.start_time || '').slice(0, 5) > nowHHMM;
}

function groupByDate(slots: DBAvailabilitySlot[]): Record<string, DBAvailabilitySlot[]> {
  return slots.reduce((acc, slot) => {
    const date = slot.slot_date;
    if (!acc[date]) acc[date] = [];
    acc[date].push(slot);
    return acc;
  }, {} as Record<string, DBAvailabilitySlot[]>);
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const base = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  if (dateStr === getLocalTodayStr()) return `Today · ${base}`;
  if (dateStr === getLocalTomorrowStr()) return `Tomorrow · ${base}`;
  return base;
}

function formatTime(timeStr: string): string {
  const [h, m] = timeStr.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${m.toString().padStart(2, '0')} ${ampm}`;
}

function getRecruiterName(slot?: DBAvailabilitySlot | null, job?: JobPosting | null): string {
  return (
    slot?.user_profiles?.full_name?.trim() ||
    job?.user_profiles?.full_name?.trim() ||
    'Hiring Panel Recruiter'
  );
}

export default function BookInterviewContent() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const jobIdParam = searchParams.get('job');

  const [job, setJob] = useState<JobPosting | null>(null);
  const [jobLoading, setJobLoading] = useState(!!jobIdParam);
  const [slots, setSlots] = useState<DBAvailabilitySlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [booking, setBooking] = useState(false);
  const [bookedInfo, setBookedInfo] = useState<{
    date: string;
    time: string;
    recruiter: string;
    topic?: string | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!jobIdParam) {
      setJob(null);
      setJobLoading(false);
      return;
    }
    setJobLoading(true);
    const supabase = createClient();
    supabase
      .from('job_postings')
      .select('id, title, department, description, created_by, applications_count, user_profiles(full_name, company_name)')
      .eq('id', jobIdParam)
      .maybeSingle()
      .then(({ data }) => {
        setJob((data as JobPosting | null) || null);
        setJobLoading(false);
      });
  }, [jobIdParam]);

  const loadSlots = useCallback(async () => {
    setLoading(true);
    if (jobIdParam && jobLoading) return;

    const recruiterId = jobIdParam ? job?.created_by || undefined : undefined;
    if (jobIdParam && job && !job.created_by) {
      setSlots([]);
      setSelectedDate(null);
      setLoading(false);
      return;
    }
    if (jobIdParam && !job && !jobLoading) {
      setSlots([]);
      setLoading(false);
      return;
    }

    const data = await availabilityService.getAvailableSlots(recruiterId);
    const upcoming = data.filter(isSlotUpcoming);
    setSlots(upcoming);
    setSelectedDate(upcoming.length > 0 ? upcoming[0].slot_date : null);
    setSelectedSlot(null);
    setLoading(false);
  }, [jobIdParam, job, jobLoading]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  const grouped = groupByDate(slots);
  const dates = Object.keys(grouped).sort();
  const activeSlotObj = slots.find((s) => s.id === selectedSlot) || null;
  const primaryRecruiterName = getRecruiterName(activeSlotObj || slots[0], job);
  const primaryRecruiterEmail = activeSlotObj?.user_profiles?.email || slots[0]?.user_profiles?.email;

  const handleBook = async () => {
    if (!selectedSlot || !user) return;
    setBooking(true);
    setError(null);

    try {
      let candidate = await candidateService.getByUserId(user.id);
      if (!candidate && user.email) {
        candidate = await candidateService.upsert({
          email: user.email,
          name:
            user.user_metadata?.full_name ||
            user.fullName ||
            user.email.split('@')[0] ||
            'Candidate',
        });
      }
      if (!candidate) {
        setError('Candidate profile not found. Please complete your profile first.');
        setBooking(false);
        return;
      }

      const slot = slots.find((s) => s.id === selectedSlot);
      if (!slot) {
        setError('Selected slot not found. Please refresh and try again.');
        setBooking(false);
        return;
      }

      const result = await bookingService.create({
        slot_id: selectedSlot,
        candidate_id: candidate.id,
        notes: notes || undefined,
        job_posting_id: job?.id || jobIdParam || undefined,
        confirmed: true,
      });

      if (result) {
        setBookedInfo({
          date: formatDate(slot.slot_date),
          time: formatTime(slot.start_time),
          recruiter: getRecruiterName(slot, job),
          topic: slot.notes,
        });
        setSlots((prev) => prev.filter((s) => s.id !== selectedSlot));
        if (job) {
          setJob((prev) =>
            prev
              ? { ...prev, applications_count: (prev.applications_count ?? 0) + 1 }
              : prev
          );
        }
      } else {
        setError('Could not confirm this slot. Please refresh available times and try again.');
      }
    } catch (err: any) {
      setError(err?.message || 'Could not book slot. Please try again.');
    } finally {
      setBooking(false);
    }
  };

  if (bookedInfo) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-16 text-center space-y-5">
        <div className="surface p-8 space-y-4">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
            <CheckCircle2 size={32} className="text-emerald-600" />
          </div>
          <h2 className="text-xl font-800 text-foreground">Interview Slot Booked!</h2>
          {job && <p className="text-sm text-primary font-700">{job.title}</p>}
          <div className="rounded-2xl bg-muted/60 p-4 text-left space-y-1.5 text-sm">
            <p className="font-700 text-foreground">
              {bookedInfo.date} at {bookedInfo.time}
            </p>
            <p className="text-xs text-ink-2">
              Interviewer: <strong className="text-foreground">{bookedInfo.recruiter}</strong>
            </p>
            {bookedInfo.topic && (
              <p className="text-xs text-muted-foreground">Focus: {bookedInfo.topic}</p>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Your booking is confirmed and visible under Invitations. You will receive a reminder before it starts.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => router.push('/invitations')}
              className="btn btn-sm btn-primary"
            >
              View Invitations
            </button>
            <button
              type="button"
              onClick={() => {
                setBookedInfo(null);
                setSelectedSlot(null);
                void loadSlots();
              }}
              className="btn btn-sm btn-quiet"
            >
              Book Another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_340px] items-start">
      <div className="space-y-6 min-w-0 max-w-4xl">
        {jobIdParam && (
          <button
            type="button"
            onClick={() => router.back()}
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft size={14} />
            Back to Jobs
          </button>
        )}

        <PageMasthead
          title="Book a slot"
          description={
            jobIdParam
              ? `Choose an open interview time${job?.user_profiles?.full_name ? ` with ${job.user_profiles.full_name}` : ''}. You’ll get a reminder before it starts.`
              : slots.length > 0
              ? `Choose a live interview slot with ${primaryRecruiterName}. Real-time availability updates automatically.`
              : 'Choose an upcoming interview time from open recruiter calendars.'
          }
          actions={
            <button
              type="button"
              onClick={() => void loadSlots()}
              disabled={loading}
              className="btn btn-sm"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Refresh Slots
            </button>
          }
        />

        {jobIdParam && (
          <div className="bg-primary/5 border border-primary/20 rounded-2xl px-4 py-3.5">
            {jobLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <RefreshCw size={14} className="animate-spin" />
                Loading job details…
              </div>
            ) : job ? (
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                  <Briefcase size={15} className="text-primary" />
                </div>
                <div>
                  <p className="text-sm font-700 text-foreground">{job.title}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <Building2 size={11} className="text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">
                      {job.user_profiles?.company_name?.trim() || 'Company not listed'}
                      {job.user_profiles?.full_name ? ` · Recruiter: ${job.user_profiles.full_name}` : ''}
                      {job.department ? ` · ${job.department}` : ''}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Job posting not found. You can still book a general slot below.</p>
            )}
          </div>
        )}

        {!jobIdParam && !loading && slots.length > 0 && (
          <div className="surface px-5 py-4 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary-soft text-primary-deep flex items-center justify-center shrink-0">
                <UserCheck size={18} />
              </div>
              <div>
                <p className="text-sm font-700 text-foreground">
                  Assigned Recruiter: {primaryRecruiterName}
                </p>
                <p className="text-xs text-muted-foreground">
                  {primaryRecruiterEmail ? `${primaryRecruiterEmail} · ` : ''}
                  Live slots synced for {dates.length} upcoming day{dates.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>
            <span className="chip bg-emerald-50 text-emerald-700 border border-emerald-200">
              {slots.length} open slot{slots.length === 1 ? '' : 's'}
            </span>
          </div>
        )}

        {loading || (jobIdParam && jobLoading) ? (
          <div className="surface py-20 flex items-center justify-center">
            <DaylightLoader variant="tiles" size="lg" label="Loading live recruiter slots…" />
          </div>
        ) : slots.length === 0 ? (
          <div className="surface flex flex-col items-center justify-center py-16 text-center px-6">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
              <CalendarDays size={22} className="text-muted-foreground" />
            </div>
            <p className="text-sm font-700 text-foreground">No upcoming slots available</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
              {jobIdParam
                ? job && !job.created_by
                  ? 'This job has no recruiter owner, so slots cannot be listed. Ask the recruiter to re-publish the posting.'
                  : 'This job’s recruiter has no upcoming open slots right now. Check back later.'
                : 'No upcoming recruiter slots are open right now. Click Refresh Slots or check back later.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
            <div className="md:col-span-2 space-y-2.5">
              <p className="text-xs font-700 text-muted-foreground uppercase tracking-wide">Select Date</p>
              <div className="space-y-2">
                {dates.map((date) => (
                  <button
                    key={date}
                    type="button"
                    onClick={() => {
                      setSelectedDate(date);
                      setSelectedSlot(null);
                      setError(null);
                    }}
                    className={[
                      'w-full text-left px-4 py-3.5 rounded-2xl border transition-all duration-150',
                      selectedDate === date
                        ? 'border-primary bg-primary-soft/60 text-foreground shadow-xs'
                        : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Calendar
                          size={15}
                          className={selectedDate === date ? 'text-primary' : 'text-muted-foreground'}
                        />
                        <span className="text-sm font-700">{formatDate(date)}</span>
                      </div>
                      <span
                        className={[
                          'text-[11px] font-800 rounded-full px-2 py-0.5 tabular-nums',
                          selectedDate === date ? 'bg-primary text-white' : 'bg-muted text-ink-2',
                        ].join(' ')}
                      >
                        {grouped[date].length}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-3 space-y-4">
              {selectedDate && grouped[selectedDate] ? (
                <>
                  <p className="text-xs font-700 text-muted-foreground uppercase tracking-wide">
                    Available Times — {formatDate(selectedDate)}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {grouped[selectedDate].map((slot) => {
                      const recName = getRecruiterName(slot, job);
                      const active = selectedSlot === slot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => {
                            setSelectedSlot(slot.id);
                            setError(null);
                          }}
                          className={[
                            'flex flex-col gap-1 px-4 py-3 rounded-2xl border text-left transition-all duration-150',
                            active
                              ? 'border-primary bg-primary-soft/60 text-primary-deep ring-1 ring-primary/25'
                              : 'border-border bg-card text-foreground hover:border-primary/40',
                          ].join(' ')}
                        >
                          <div className="flex items-center gap-2 w-full">
                            <Clock size={14} className={active ? 'text-primary' : 'text-ink-3'} />
                            <span className="text-sm font-700">{formatTime(slot.start_time)}</span>
                            <span className="text-[11px] font-600 text-muted-foreground ml-auto tabular-nums">
                              {slot.duration_minutes}m
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {recName}{slot.notes ? ` · ${slot.notes}` : ''}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {activeSlotObj && (
                    <div className="rounded-2xl bg-primary-soft/50 border border-primary/20 px-4 py-3 text-xs flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <span className="font-700 text-primary-deep">Selected: </span>
                        <span className="font-600 text-foreground">
                          {formatDate(activeSlotObj.slot_date)} · {formatTime(activeSlotObj.start_time)} ({activeSlotObj.duration_minutes}m)
                        </span>
                      </div>
                      <span className="font-700 text-ink-2">
                        with {getRecruiterName(activeSlotObj, job)}
                      </span>
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <label className="text-xs font-700 text-muted-foreground uppercase tracking-wide block">
                      Notes for {primaryRecruiterName} (optional)
                    </label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={3}
                      placeholder={`Share context, availability notes, or questions for ${primaryRecruiterName}…`}
                      className="w-full bg-card border border-input rounded-2xl px-4 py-3 text-sm text-foreground placeholder:text-ink-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 resize-none"
                    />
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 text-xs font-600 text-red-700 bg-red-50 border border-red-200 rounded-2xl px-4 py-3">
                      <AlertCircle size={15} className="shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleBook}
                    disabled={!selectedSlot || booking}
                    className="btn btn-primary w-full h-11 rounded-full font-700"
                  >
                    {booking ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" /> Confirming Booking…
                      </>
                    ) : (
                      'Confirm Booking'
                    )}
                  </button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground py-8 text-center">Select a date to see times</p>
              )}
            </div>
          </div>
        )}
      </div>

      <SideNote>
        <Checklist
          title="How booking works"
          items={[
            'Pick a live upcoming date on the left, then choose a time slot.',
            'Each slot displays the assigned recruiter and round focus.',
            'Your confirmed slot appears under Invitations with reminders.',
            'Need to reschedule? Decline the invitation and book a new time.',
          ]}
        />
        <RehearseCard
          title="Practice while you wait"
          body="Mock interviews use the same voice format, so the real one feels familiar."
        />
      </SideNote>
    </div>
  );
}
