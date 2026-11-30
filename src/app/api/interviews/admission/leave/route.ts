import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sanitizeString, isValidUUID } from '@/lib/security/sanitize';
import {
  secureJson,
  unauthorizedResponse,
  badRequestResponse,
} from '@/lib/security/apiHelpers';
import { leaveAdmission } from '@/lib/interview/admission';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorizedResponse();

    let body: Record<string, unknown> = {};
    try {
      body = await request.json();
    } catch {
      // allow empty body for beacon
    }

    const idempotencyKey = sanitizeString(String(body.idempotency_key ?? ''));
    if (!idempotencyKey || idempotencyKey.length < 8) {
      return badRequestResponse('idempotency_key is required');
    }

    const interviewIdRaw = sanitizeString(String(body.interview_id ?? ''));
    const interviewId =
      interviewIdRaw && isValidUUID(interviewIdRaw) ? interviewIdRaw : null;

    const result = await leaveAdmission({
      userId: user.id,
      idempotencyKey,
      interviewId,
    });

    if (result.status === 'error') {
      return secureJson({ status: 'released', ok: true });
    }

    return secureJson(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return secureJson({ status: 'error', error: message }, 500);
  }
}
