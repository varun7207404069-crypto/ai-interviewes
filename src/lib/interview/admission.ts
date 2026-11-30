/**
 * Interview admission gate — plan fair-use limits + service-role RPC wrappers.
 * Quota fail → hard block. Capacity full → priority waitlist (plan + scheduled bump).
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import { creditCostForDuration as sharedCreditCostForDuration } from '@/lib/billing/creditCosts';

export type AdmissionStatus =
  | 'admitted'
  | 'queued'
  | 'queue_expired'
  | 'already_in_session'
  | 'quota_exhausted'
  | 'fair_use_exceeded'
  | 'tenant_at_capacity'
  | 'error'
  | 'none'
  | 'cancelled'
  | 'expired';

export interface FairUseLimits {
  daily: number;
  weekly: number;
}

/** Defaults from the v1 plan; override with INTERVIEW_* env vars. */
const PLAN_FAIR_USE: Record<string, FairUseLimits> = {
  free: { daily: 2, weekly: 5 },
  starter: { daily: 5, weekly: 15 },
  growth: { daily: 10, weekly: 30 },
  pro: { daily: 20, weekly: 60 },
};

let envKnobsSynced = false;
let envSyncInFlight: Promise<void> | null = null;

/** Push optional env knobs into interview_admission_config (once per process). */
async function syncAdmissionEnvKnobs(): Promise<void> {
  if (envKnobsSynced) return;
  if (envSyncInFlight) return envSyncInFlight;
  envSyncInFlight = (async () => {
    try {
      const supabase = createServiceRoleClient();
      const pairs: Array<[string, number]> = [];
      if (process.env.INTERVIEW_AUTOSCALE === 'false') pairs.push(['autoscale_enabled', 0]);
      if (process.env.INTERVIEW_AUTOSCALE === 'true') pairs.push(['autoscale_enabled', 1]);
      const minLive = Number(process.env.INTERVIEW_MIN_GLOBAL_LIVE);
      if (Number.isFinite(minLive) && minLive >= 0) pairs.push(['min_global_live', Math.floor(minLive)]);
      const perTenant = Number(process.env.INTERVIEW_MAX_PER_TENANT);
      if (Number.isFinite(perTenant) && perTenant >= 0) pairs.push(['max_per_tenant', Math.floor(perTenant)]);
      const maxGlobal = Number(process.env.INTERVIEW_MAX_GLOBAL_LIVE);
      if (Number.isFinite(maxGlobal) && maxGlobal >= 0) pairs.push(['max_global_live', Math.floor(maxGlobal)]);
      const waitSecs = Number(process.env.INTERVIEW_MAX_WAIT_SECONDS);
      if (Number.isFinite(waitSecs) && waitSecs > 0) pairs.push(['max_wait_seconds', Math.floor(waitSecs)]);
      const autoWindow = Number(process.env.INTERVIEW_AUTOSCALE_WINDOW_SECONDS);
      if (Number.isFinite(autoWindow) && autoWindow > 0) {
        pairs.push(['autoscale_window_seconds', Math.floor(autoWindow)]);
      }
      const promoteCap = Number(process.env.INTERVIEW_MAX_PROMOTE_PER_CLEANUP);
      if (Number.isFinite(promoteCap) && promoteCap > 0) {
        pairs.push(['max_promote_per_cleanup', Math.floor(promoteCap)]);
      }
      const holdBudget = Number(process.env.INTERVIEW_MAX_HOLDS_PER_TENANT);
      if (Number.isFinite(holdBudget) && holdBudget >= 0) {
        pairs.push(['max_holds_per_tenant', Math.floor(holdBudget)]);
      }
      const holdEarly = Number(process.env.INTERVIEW_HOLD_EARLY_MINUTES);
      if (Number.isFinite(holdEarly) && holdEarly >= 0) {
        pairs.push(['hold_early_minutes', Math.floor(holdEarly)]);
      }
      const holdLate = Number(process.env.INTERVIEW_HOLD_LATE_MINUTES);
      if (Number.isFinite(holdLate) && holdLate >= 0) {
        pairs.push(['hold_late_minutes', Math.floor(holdLate)]);
      }
      for (const [key, value] of pairs) {
        const { error } = await supabase.rpc('interview_admission_set_config', {
          p_key: key,
          p_value: value,
        });
        if (error) throw error;
      }
      envKnobsSynced = true;
    } catch (err) {
      console.error('syncAdmissionEnvKnobs:', err);
      // Leave envKnobsSynced false so a later admit/heartbeat can retry.
    } finally {
      envSyncInFlight = null;
    }
  })();
  return envSyncInFlight;
}

/** Warm env→DB knobs on module load (non-blocking). */
void syncAdmissionEnvKnobs();

export async function getMaxWaitSeconds(): Promise<number> {
  await syncAdmissionEnvKnobs();
  const fromEnv = Number(process.env.INTERVIEW_MAX_WAIT_SECONDS);
  if (Number.isFinite(fromEnv) && fromEnv > 0) return Math.floor(fromEnv);
  try {
    const supabase = createServiceRoleClient();
    const { data } = await supabase
      .from('interview_admission_config')
      .select('value_int')
      .eq('key', 'max_wait_seconds')
      .maybeSingle();
    if (data && typeof data.value_int === 'number' && data.value_int > 0) {
      return data.value_int;
    }
  } catch {
    // fall through
  }
  return 600;
}

/** Ensure user_profiles.tenant_id is set (defaults to user id). */
export async function ensureUserTenantId(userId: string): Promise<string> {
  const supabase = createServiceRoleClient();
  const { data } = await supabase
    .from('user_profiles')
    .select('tenant_id')
    .eq('id', userId)
    .maybeSingle();
  if (data?.tenant_id) return data.tenant_id as string;
  await supabase
    .from('user_profiles')
    .update({ tenant_id: userId })
    .eq('id', userId)
    .is('tenant_id', null);
  return userId;
}

/** Assign shared org tenant for members (org/super admin tooling). */
export async function setOrgTenantMembers(params: {
  tenantId: string;
  memberUserIds: string[];
}): Promise<{ ok: boolean; updated?: number; error?: string }> {
  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase.rpc('interview_admission_set_org_tenant', {
      p_tenant_id: params.tenantId,
      p_member_ids: params.memberUserIds,
    });
    if (error) return { ok: false, error: error.message };
    return (data || { ok: false, error: 'empty_rpc_result' }) as {
      ok: boolean;
      updated?: number;
      error?: string;
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'set_org_tenant_failed' };
  }
}

/** Ceiling for concurrent live seats (env or DB). Autoscale may lower the effective max in SQL. */
export async function getMaxGlobalLive(): Promise<number> {
  await syncAdmissionEnvKnobs();
  const fromEnv = Number(process.env.INTERVIEW_MAX_GLOBAL_LIVE);
  if (Number.isFinite(fromEnv) && fromEnv >= 0) return Math.floor(fromEnv);

  try {
    const supabase = createServiceRoleClient();
    const { data } = await supabase
      .from('interview_admission_config')
      .select('value_int')
      .eq('key', 'max_global_live')
      .maybeSingle();
    if (data && typeof data.value_int === 'number' && data.value_int >= 0) {
      return data.value_int;
    }
  } catch {
    // fall through
  }
  return 20;
}

/** Record OpenAI/provider pressure so SQL autoscale can shrink effective max. */
export async function recordAdmissionProviderSignal(params?: {
  provider?: string;
  signal?: 'rate_limit' | 'timeout' | 'provider_error';
  weight?: number;
}): Promise<void> {
  try {
    const supabase = createServiceRoleClient();
    await supabase.rpc('interview_admission_record_signal', {
      p_provider: params?.provider || 'openai',
      p_signal: params?.signal || 'rate_limit',
      p_weight: params?.weight ?? 1,
    });
  } catch (err) {
    console.error('recordAdmissionProviderSignal:', err);
  }
}

/** Classify provider failures and emit an autoscale signal. */
export function signalFromProviderError(error: unknown, provider = 'openai'): void {
  const msg = String((error as { message?: string })?.message || error || '');
  const status = Number(
    (error as { statusCode?: number; status?: number })?.statusCode ??
      (error as { status?: number })?.status ??
      0
  );
  if (status === 429 || /429|rate.?limit/i.test(msg)) {
    void recordAdmissionProviderSignal({ provider, signal: 'rate_limit', weight: 2 });
  } else if (/timeout|ETIMEDOUT|ECONNRESET|timed?\s*out/i.test(msg)) {
    void recordAdmissionProviderSignal({ provider, signal: 'timeout', weight: 1 });
  } else {
    void recordAdmissionProviderSignal({ provider, signal: 'provider_error', weight: 1 });
  }
}

/** Light gate for recruiter human rooms (tenant concurrent cap). */
export async function recruiterRoomAdmit(recruiterId: string, max?: number): Promise<{
  ok: boolean;
  status?: string;
  error?: string;
  active?: number;
  limit?: number;
  tenant_id?: string;
}> {
  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase.rpc('recruiter_room_admit', {
      p_recruiter_id: recruiterId,
      p_max: max ?? null,
    });
    if (error) return { ok: false, error: error.message };
    return (data || { ok: false, error: 'empty_rpc_result' }) as {
      ok: boolean;
      status?: string;
      error?: string;
      active?: number;
      limit?: number;
      tenant_id?: string;
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function createCapacityHold(params: {
  interviewId: string;
  userId: string;
  startsAt: string;
  endsAt: string;
  slotId?: string | null;
  seats?: number;
}): Promise<{ ok: boolean; hold_id?: string; error?: string }> {
  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase.rpc('interview_capacity_hold_create', {
      p_interview_id: params.interviewId,
      p_user_id: params.userId,
      p_starts_at: params.startsAt,
      p_ends_at: params.endsAt,
      p_slot_id: params.slotId || null,
      p_seats: params.seats ?? 1,
    });
    if (error) return { ok: false, error: error.message };
    return (data || { ok: false, error: 'empty_rpc_result' }) as {
      ok: boolean;
      hold_id?: string;
      error?: string;
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'hold_failed' };
  }
}

export function getFairUseLimits(planId: string | null | undefined): FairUseLimits {
  const key = (planId || 'free').toLowerCase();
  const base = PLAN_FAIR_USE[key] ?? PLAN_FAIR_USE.free;

  // Env overrides apply to every plan only when explicitly opted in (platform kill-switch).
  const overrideAll = process.env.INTERVIEW_FAIR_USE_OVERRIDE_ALL === 'true';
  if (!overrideAll) return base;

  const dailyEnv = Number(process.env.INTERVIEW_DAILY_LIMIT);
  const weeklyEnv = Number(process.env.INTERVIEW_WEEKLY_LIMIT);
  return {
    daily: Number.isFinite(dailyEnv) && dailyEnv > 0 ? Math.floor(dailyEnv) : base.daily,
    weekly: Number.isFinite(weeklyEnv) && weeklyEnv > 0 ? Math.floor(weeklyEnv) : base.weekly,
  };
}

export function creditCostForDuration(durationMinutes: number): {
  credits: number;
  feature: string;
} {
  return sharedCreditCostForDuration(durationMinutes);
}

export interface AdmitPayload {
  role?: string;
  company?: string;
  subjectName?: string;
  subjectId?: string;
  durationMinutes?: number;
  questionCount?: number;
  candidateId?: string | null;
  credits?: number;
  feature?: string;
  /** When set, admit consumes a reserved capacity hold for this scheduled interview. */
  scheduled_interview_id?: string;
  is_scheduled?: boolean;
  plan_id?: string;
  daily_limit?: number;
  weekly_limit?: number;
}

export interface AdmissionResult {
  status: AdmissionStatus;
  seat_id?: string;
  interview_id?: string | null;
  idempotency_key?: string;
  waitlist_id?: string;
  position?: number;
  eta_seconds?: number;
  credits_consumed?: number;
  credits_remaining?: number;
  credits_required?: number;
  scope?: 'daily' | 'weekly';
  used?: number;
  limit?: number;
  resets_at?: string;
  error?: string;
  reused?: boolean;
  promoted?: boolean;
  reactivated?: boolean;
  existing_session?: boolean;
  credits?: Record<string, unknown>;
  daily_used?: number;
  weekly_used?: number;
  [key: string]: unknown;
}

async function callAdmissionRpc(
  fn: string,
  args: Record<string, unknown>
): Promise<AdmissionResult> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    console.error(`admission RPC ${fn}:`, error.message);
    return { status: 'error', error: error.message };
  }
  return (data || { status: 'error', error: 'empty_rpc_result' }) as AdmissionResult;
}

export async function resolvePlanId(userId: string): Promise<string> {
  const supabase = createServiceRoleClient();
  const { data } = await supabase
    .from('subscriptions')
    .select('plan_id')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.plan_id || 'free';
}

export async function admitInterview(params: {
  userId: string;
  idempotencyKey: string;
  credits: number;
  feature: string;
  payload?: AdmitPayload;
}): Promise<AdmissionResult> {
  await ensureUserTenantId(params.userId);
  const planId = await resolvePlanId(params.userId);
  const limits = getFairUseLimits(planId);
  const maxGlobal = await getMaxGlobalLive();

  return callAdmissionRpc('interview_admit', {
    p_user_id: params.userId,
    p_idempotency_key: params.idempotencyKey,
    p_credits: params.credits,
    p_feature: params.feature,
    p_daily_limit: limits.daily,
    p_weekly_limit: limits.weekly,
    p_max_global: maxGlobal,
    p_payload: {
      ...(params.payload || {}),
      credits: params.credits,
      feature: params.feature,
      plan_id: planId,
      daily_limit: limits.daily,
      weekly_limit: limits.weekly,
    },
  });
}

export async function attachInterviewToSeat(params: {
  userId: string;
  idempotencyKey: string;
  interviewId: string;
}): Promise<AdmissionResult> {
  return callAdmissionRpc('interview_attach_interview', {
    p_user_id: params.userId,
    p_idempotency_key: params.idempotencyKey,
    p_interview_id: params.interviewId,
  });
}

export async function heartbeatAdmission(params: {
  userId: string;
  idempotencyKey: string;
}): Promise<AdmissionResult> {
  return callAdmissionRpc('interview_heartbeat', {
    p_user_id: params.userId,
    p_idempotency_key: params.idempotencyKey,
  });
}

export async function leaveAdmission(params: {
  userId: string;
  idempotencyKey: string;
  interviewId?: string | null;
}): Promise<AdmissionResult> {
  return callAdmissionRpc('interview_leave', {
    p_user_id: params.userId,
    p_idempotency_key: params.idempotencyKey,
    p_interview_id: params.interviewId || null,
  });
}

/** Compensating refund after a failed interview create (idempotent per key). */
export async function refundAdmissionCredits(params: {
  userId: string;
  idempotencyKey: string;
}): Promise<{ success: boolean; credits_refunded?: number; error?: string }> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc('refund_admission_credits', {
    p_user_id: params.userId,
    p_idempotency_key: params.idempotencyKey,
  });
  if (error) {
    console.error('refund_admission_credits:', error.message);
    return { success: false, error: error.message };
  }
  return (data || { success: false, error: 'empty_rpc_result' }) as {
    success: boolean;
    credits_refunded?: number;
    error?: string;
  };
}

/** Release seat and refund credits charged for this admit key. */
export async function compensateFailedAdmit(params: {
  userId: string;
  idempotencyKey: string;
}): Promise<void> {
  try {
    await leaveAdmission({
      userId: params.userId,
      idempotencyKey: params.idempotencyKey,
    });
  } catch (err) {
    console.error('compensate leave failed:', err);
  }
  try {
    await refundAdmissionCredits(params);
  } catch (err) {
    console.error('compensate refund failed:', err);
  }
}

export async function getAdmissionStatus(params: {
  userId: string;
  idempotencyKey: string;
}): Promise<AdmissionResult> {
  return callAdmissionRpc('interview_admission_status', {
    p_user_id: params.userId,
    p_idempotency_key: params.idempotencyKey,
  });
}

export async function createInProgressInterview(params: {
  userId: string;
  candidateId?: string | null;
  role: string;
  company: string;
  durationMinutes: number;
  questionCount: number;
  subjectName?: string;
}): Promise<{ id: string } | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('interviews')
    .insert({
      candidate_id: params.candidateId || null,
      role: params.role,
      company: params.company || 'Unknown',
      department: null,
      interview_type: 'technical',
      status: 'in_progress',
      scheduled_at: new Date().toISOString(),
      duration_minutes: params.durationMinutes,
      question_count: params.questionCount,
    })
    .select('id')
    .single();

  if (error) {
    console.error('createInProgressInterview:', error.message);
    return null;
  }
  return data;
}
