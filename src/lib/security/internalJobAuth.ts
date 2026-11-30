/**
 * Shared auth for internal job / cron-triggered HTTP calls.
 * Requires CRON_SECRET via Bearer, x-cron-secret, or x-internal-secret.
 */
import { assertCronAuth } from '@/lib/interviews/sendReminders';

export function assertInternalJobAuth(request: Request): boolean {
  return assertCronAuth(request);
}

/** Headers for server-side fire-and-forget calls to /api/jobs/* and internal AI routes. */
export function internalJobHeaders(
  extra: Record<string, string> = {}
): Record<string, string> {
  const secret = process.env.CRON_SECRET?.trim() || '';
  return {
    'x-internal-job': 'true',
    ...(secret
      ? {
          Authorization: `Bearer ${secret}`,
          'x-cron-secret': secret,
        }
      : {}),
    ...extra,
  };
}
