/**
 * GET  /api/jobs/[id]  — Get job details + execution log (owner or admin)
 * DELETE /api/jobs/[id] — Cancel a pending job (owner or admin)
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { unauthorizedResponse, forbiddenResponse, secureJson } from '@/lib/security/apiHelpers';
import { getJob, cancelJob } from '@/lib/services/backgroundJobService';
import { ADMIN_ROLES } from '@/lib/security/requireAdmin';

async function canAccessJob(
  userId: string,
  jobCreatedBy: string | null
): Promise<boolean> {
  if (jobCreatedBy && jobCreatedBy === userId) return true;
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle();
  return Boolean(profile?.role && ADMIN_ROLES.has(profile.role));
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorizedResponse();

    const { id } = await params;
    const job = await getJob(id);
    if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 });

    if (!(await canAccessJob(user.id, job.created_by))) {
      return forbiddenResponse('Not allowed to view this job');
    }

    const { data: execLog } = await supabase
      .from('job_execution_log')
      .select('*')
      .eq('job_id', id)
      .order('attempt', { ascending: true });

    return secureJson({ data: { ...job, execution_log: execLog || [] } });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorizedResponse();

    const { id } = await params;
    const job = await getJob(id);
    if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 });

    const isOwner = Boolean(job.created_by && job.created_by === user.id);
    const asAdmin = !isOwner && (await canAccessJob(user.id, job.created_by));
    if (!isOwner && !asAdmin) {
      return forbiddenResponse('Not allowed to cancel this job');
    }

    await cancelJob(id, {
      createdBy: job.created_by,
      asAdmin,
    });
    return secureJson({ message: 'Job cancelled' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
