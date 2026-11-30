/**
 * POST /api/jobs/enqueue
 * Enqueues a background job and returns the job record immediately.
 * The actual work is done asynchronously via /api/jobs/process.
 *
 * GET /api/jobs/enqueue
 * Lists jobs for the authenticated user.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { unauthorizedResponse, badRequestResponse, secureJson } from '@/lib/security/apiHelpers';
import { consumeToken, TOKEN_BUCKET_CONFIGS, rateLimitedResponse, getUserKey } from '@/lib/security/tokenBucket';
import {
  enqueueJob,
  listJobsForUser,
  listAllJobs,
  JobType,
} from '@/lib/services/backgroundJobService';
import { internalJobHeaders } from '@/lib/security/internalJobAuth';

const ALLOWED_JOB_TYPES: JobType[] = [
  'ai_evaluation',
  'bulk_export',
  'report_generation',
  'renewal_reminder',
  'overage_check',
  'payment_retry',
];

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorizedResponse();

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    const key = getUserKey(user.id, ip, 'jobs-enqueue');
    const rl = await consumeToken(key, TOKEN_BUCKET_CONFIGS.DEFAULT);
    if (!rl.allowed) return rateLimitedResponse(rl, 'jobs-enqueue');

    const body = await request.json();
    const { type, payload, priority, max_retries, scheduled_at } = body;

    if (!type || !ALLOWED_JOB_TYPES.includes(type)) {
      return badRequestResponse(`Invalid job type. Allowed: ${ALLOWED_JOB_TYPES.join(', ')}`);
    }

    if (!payload || typeof payload !== 'object') {
      return badRequestResponse('payload must be a JSON object');
    }

    // Get tenant_id from user profile
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('tenant_id')
      .eq('id', user.id)
      .maybeSingle();

    const job = await enqueueJob(user.id, {
      type,
      payload,
      priority: typeof priority === 'number' ? priority : 5,
      maxRetries: typeof max_retries === 'number' ? max_retries : 3,
      scheduledAt: scheduled_at ? new Date(scheduled_at) : undefined,
      tenantId: profile?.tenant_id ?? undefined,
    });

    // Non-blocking process trigger with short retries (do not await full job runtime).
    const cronSecret = process.env.CRON_SECRET?.trim();
    let process_triggered = false;
    let process_warning: string | undefined;
    if (!cronSecret) {
      process_warning =
        'CRON_SECRET is not set — job enqueued but /api/jobs/process was not triggered. Set CRON_SECRET and run poll/process.';
      console.warn('[jobs/enqueue]', process_warning, { job_id: job.id });
    } else {
      const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:4028';
      process_triggered = true;
      void (async () => {
        const maxAttempts = 3;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            const procRes = await fetch(`${baseUrl}/api/jobs/process`, {
              method: 'POST',
              headers: internalJobHeaders({ 'Content-Type': 'application/json' }),
              body: JSON.stringify({ job_id: job.id }),
              signal: AbortSignal.timeout(8_000),
            });
            if (procRes.ok) return;
            console.warn('[jobs/enqueue] process returned non-OK; retrying', {
              job_id: job.id,
              status: procRes.status,
              attempt,
            });
          } catch (err) {
            console.warn('[jobs/enqueue] process trigger failed or timed out; retrying', {
              job_id: job.id,
              attempt,
              err: err instanceof Error ? err.message : err,
            });
          }
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 250 * attempt));
          }
        }
        console.warn('[jobs/enqueue] process trigger exhausted retries; poll may retry', {
          job_id: job.id,
        });
      })();
    }

    return secureJson(
      {
        data: job,
        process_triggered,
        ...(process_warning ? { warning: process_warning } : {}),
      },
      201
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorizedResponse();

    const { data: profile } = await supabase
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') as JobType | null;
    const status = searchParams.get('status') as any;
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    const isAdmin = ['admin', 'super_admin'].includes(profile?.role || '');

    const jobs = isAdmin
      ? await listAllJobs({ type: type ?? undefined, status: status ?? undefined, limit })
      : await listJobsForUser(user.id, { type: type ?? undefined, status: status ?? undefined, limit });

    return secureJson({ data: jobs });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
