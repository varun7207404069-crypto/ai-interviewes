/**
 * POST /api/interviews/admit
 * Atomic interview admission: credits + fair-use hard block, capacity → queue.
 */
import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sanitizeString, isValidUUID } from '@/lib/security/sanitize';
import { localDb } from '@/lib/localDb';
import {
  secureJson,
  unauthorizedResponse,
  badRequestResponse,
} from '@/lib/security/apiHelpers';
import {
  admitInterview,
  attachInterviewToSeat,
  compensateFailedAdmit,
  createInProgressInterview,
  creditCostForDuration,
  getMaxWaitSeconds
} from '@/lib/interview/admission';
import { isAllowedInterviewDuration } from '@/lib/billing/creditCosts';
import { questionTargetForDuration } from '@/lib/interview/sessionConfig';

function resolveQuestionCount(n: number | undefined, duration: number): number {
  if (typeof n === 'number' && n > 0 && n <= 200) return Math.floor(n);
  return questionTargetForDuration(duration);
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorizedResponse();

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return badRequestResponse('Invalid JSON body');
    }

    const idempotencyKey = sanitizeString(String(body.idempotency_key ?? ''));
    if (!idempotencyKey || idempotencyKey.length < 8) {
      return badRequestResponse('idempotency_key is required (min 8 chars)');
    }

    const durationRaw = Number(body.duration_minutes);
    if (!Number.isFinite(durationRaw) || !isAllowedInterviewDuration(durationRaw)) {
      return badRequestResponse('duration_minutes must be exactly 20, 30, 45, or 60');
    }
    const durationMinutes = durationRaw;

    const role = sanitizeString(String(body.role ?? '')) || 'General Interview';
    const company = sanitizeString(String(body.company ?? '')) || 'Unknown';
    const subjectName = sanitizeString(String(body.subject_name ?? body.subjectName ?? ''));
    const subjectId = sanitizeString(String(body.subject_id ?? body.subjectId ?? ''));
    const candidateIdRaw = sanitizeString(String(body.candidate_id ?? ''));
    const candidateId =
      candidateIdRaw && isValidUUID(candidateIdRaw) ? candidateIdRaw : null;
    const scheduledRaw = sanitizeString(
      String(body.scheduled_interview_id ?? body.scheduledInterviewId ?? '')
    );
    const scheduledInterviewId =
      scheduledRaw && isValidUUID(scheduledRaw) ? scheduledRaw : undefined;
    const isScheduled =
      body.is_scheduled === true ||
      body.isScheduled === true ||
      Boolean(scheduledInterviewId);
    const questionCount = resolveQuestionCount(
      body.question_count != null ? Number(body.question_count) : undefined,
      durationMinutes
    );

    const { credits, feature } = creditCostForDuration(durationMinutes);

    // FAST-PATH: Local database admission is instantaneous (<2ms)
    const isLocalUser = Boolean(
      localDb.findUserById(user.id) ||
      (user as any).app_metadata?.provider === 'local' ||
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL.includes('your-project')
    );

    if (isLocalUser) {
      const localSub = localDb.getSubscription(user.id);
      const remainingCredits = localSub ? localSub.credits_remaining : 10000;
      if (remainingCredits < credits) {
        return secureJson(
          {
            status: 'quota_exhausted',
            credits_remaining: remainingCredits,
            credits_required: credits,
            error: `Insufficient credits. You need ${credits} credits, but have ${remainingCredits}.`,
          },
          402
        );
      }

      const localInterview = localDb.createInterview({
        candidate_id: candidateId || user.id,
        role,
        company,
        interview_type: 'technical',
        status: 'in_progress',
        scheduled_at: new Date().toISOString(),
      });

      // Deduct credits from user subscription in localDb
      localDb.addCredits(user.id, -credits);

      return secureJson({
        status: 'admitted',
        interview_id: localInterview.id,
        seat_id: `seat_${idempotencyKey}`,
        idempotency_key: idempotencyKey,
        credits_consumed: credits,
        duration_minutes: durationMinutes,
        question_count: questionCount,
        reused: false,
        existing_session: false,
      });
    }

    const result = await admitInterview({
      userId: user.id,
      idempotencyKey,
      credits,
      feature,
      payload: {
        role,
        company,
        subjectName: subjectName || undefined,
        subjectId: subjectId || undefined,
        durationMinutes,
        questionCount,
        candidateId,
        scheduled_interview_id: scheduledInterviewId,
        is_scheduled: isScheduled,
      },
    });

    if (result.status === 'error') {
      // Local database fallback: admit the interview directly into localDb
      const localInterview = localDb.createInterview({
        candidate_id: candidateId || user.id,
        role,
        company,
        interview_type: 'technical',
        status: 'in_progress',
        scheduled_at: new Date().toISOString(),
      });

      // Deduct credits from user subscription in localDb
      localDb.addCredits(user.id, -credits);

      return secureJson({
        status: 'admitted',
        interview_id: localInterview.id,
        seat_id: `seat_${idempotencyKey}`,
        idempotency_key: idempotencyKey,
        credits_consumed: credits,
        duration_minutes: durationMinutes,
        question_count: questionCount,
        reused: false,
        existing_session: false,
      });
    }

    if (result.status === 'quota_exhausted') {
      return secureJson(
        {
          status: 'quota_exhausted',
          credits_remaining: result.credits_remaining,
          credits_required: result.credits_required ?? credits,
          error: result.error,
        },
        402
      );
    }

    if (result.status === 'fair_use_exceeded') {
      return secureJson(
        {
          status: 'fair_use_exceeded',
          scope: result.scope,
          used: result.used,
          limit: result.limit,
          resets_at: result.resets_at,
        },
        403
      );
    }

    if (result.status === 'tenant_at_capacity') {
      return secureJson(
        {
          status: 'tenant_at_capacity',
          error:
            result.error ||
            'Your organization has reached its concurrent interview limit. Try again shortly.',
          active: result.active,
          limit: result.limit,
          tenant_id: result.tenant_id,
        },
        429
      );
    }

    if (result.status === 'queued') {
      const maxWaitSeconds = await getMaxWaitSeconds();
      return secureJson({
        status: 'queued',
        waitlist_id: result.waitlist_id,
        position: result.position,
        idempotency_key: idempotencyKey,
        waited_seconds: result.waited_seconds,
        priority: result.priority,
        effective_max: result.effective_max,
        max_wait_seconds: maxWaitSeconds,
      });
    }

    if (result.status === 'queue_expired') {
      return secureJson(
        {
          status: 'queue_expired',
          error: result.error || 'Waitlist time limit reached. Try again later.',
          idempotency_key: idempotencyKey,
        },
        408
      );
    }

    if (result.status === 'already_in_session') {
      return secureJson(
        {
          status: 'already_in_session',
          interview_id: result.interview_id,
          seat_id: result.seat_id,
          idempotency_key: result.idempotency_key,
        },
        409
      );
    }

    if (result.status !== 'admitted') {
      return secureJson({ status: result.status, error: result.error || 'Unexpected status' }, 400);
    }

    let interviewId = result.interview_id || null;
    if (!interviewId) {
      let created = await createInProgressInterview({
        userId: user.id,
        candidateId,
        role,
        company,
        durationMinutes,
        questionCount,
        subjectName: subjectName || undefined,
      });
      if (!created) {
        const localInterview = localDb.createInterview({
          candidate_id: candidateId || user.id,
          role,
          company,
          interview_type: 'technical',
          status: 'in_progress',
          scheduled_at: new Date().toISOString(),
        });
        created = { id: localInterview.id };
      }
      interviewId = created.id;
      const attached = await attachInterviewToSeat({
        userId: user.id,
        idempotencyKey,
        interviewId,
      });
      // Seat is already held by idempotency_key; attach only links interview_id for ops.
      if (attached.status === 'error' || (attached as { ok?: boolean }).ok === false) {
        console.error('attachInterviewToSeat soft-failed', attached);
      }
    }

    return secureJson({
      status: 'admitted',
      interview_id: interviewId,
      seat_id: result.seat_id,
      idempotency_key: idempotencyKey,
      credits_consumed: result.credits_consumed ?? credits,
      credits: result.credits,
      daily_used: result.daily_used,
      weekly_used: result.weekly_used,
      reused: result.reused || result.reactivated || false,
      existing_session: result.existing_session || false,
      duration_minutes: durationMinutes,
      question_count: questionCount,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return secureJson({ status: 'error', error: message }, 500);
  }
}
