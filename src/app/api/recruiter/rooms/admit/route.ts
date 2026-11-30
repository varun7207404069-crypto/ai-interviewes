/**
 * POST /api/recruiter/rooms/admit
 * Light concurrency gate for recruiter human rooms (not AI live seats).
 */
import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { unauthorizedResponse, secureJson } from '@/lib/security/apiHelpers';
import { recruiterRoomAdmit } from '@/lib/interview/admission';
import { consumeToken, TOKEN_BUCKET_CONFIGS, rateLimitedResponse, getUserKey } from '@/lib/security/tokenBucket';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return unauthorizedResponse();

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    const rl = await consumeToken(getUserKey(user.id, ip, 'recruiter-room-admit'), TOKEN_BUCKET_CONFIGS.DEFAULT);
    if (!rl.allowed) return rateLimitedResponse(rl, 'recruiter-room-admit');

    const body = await request.json().catch(() => ({}));
    const max =
      typeof body.max === 'number' && Number.isFinite(body.max) ? Math.floor(body.max) : undefined;

    const result = await recruiterRoomAdmit(user.id, max);
    if (!result.ok) {
      const status = result.status === 'tenant_at_capacity' ? 429 : 400;
      return secureJson(
        {
          ok: false,
          status: result.status || 'error',
          error:
            result.error ||
            'Your organization has reached its concurrent recruiter-room limit. Try again shortly.',
          active: result.active,
          limit: result.limit,
        },
        status
      );
    }

    return secureJson({ ...result });
  } catch (err) {
    return secureJson(
      { ok: false, error: err instanceof Error ? err.message : 'Internal server error' },
      500
    );
  }
}
