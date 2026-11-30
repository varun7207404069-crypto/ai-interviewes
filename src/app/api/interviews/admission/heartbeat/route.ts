import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sanitizeString } from '@/lib/security/sanitize';
import {
  secureJson,
  unauthorizedResponse,
  badRequestResponse,
} from '@/lib/security/apiHelpers';
import { heartbeatAdmission } from '@/lib/interview/admission';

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
      return badRequestResponse('idempotency_key is required');
    }

    const result = await heartbeatAdmission({
      userId: user.id,
      idempotencyKey,
    });

    if (result.status === 'error') {
      return secureJson({ status: 'admitted', ok: true });
    }

    return secureJson(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return secureJson({ status: 'error', error: message }, 500);
  }
}
