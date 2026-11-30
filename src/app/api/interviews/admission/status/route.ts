import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sanitizeString } from '@/lib/security/sanitize';
import {
  secureJson,
  unauthorizedResponse,
  badRequestResponse,
} from '@/lib/security/apiHelpers';
import { getAdmissionStatus, getMaxWaitSeconds } from '@/lib/interview/admission';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorizedResponse();

    const idempotencyKey = sanitizeString(
      request.nextUrl.searchParams.get('idempotency_key') || ''
    );
    if (!idempotencyKey || idempotencyKey.length < 8) {
      return badRequestResponse('idempotency_key is required');
    }

    const [result, maxWaitSeconds] = await Promise.all([
      getAdmissionStatus({
        userId: user.id,
        idempotencyKey,
      }),
      getMaxWaitSeconds(),
    ]);

    if (result.status === 'error') {
      return secureJson({ status: 'admitted', ok: true, max_wait_seconds: maxWaitSeconds });
    }

    return secureJson({ ...result, max_wait_seconds: maxWaitSeconds });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return secureJson({ status: 'error', error: message }, 500);
  }
}
