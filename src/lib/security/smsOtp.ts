import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * SMS OTP fallback for MFA. Codes are stored hashed in `mfa_sms_otps`
 * (service role only), are single use, expire after 10 minutes and are
 * invalidated after MAX_ATTEMPTS wrong guesses.
 */

const TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function hashCode(userId: string, code: string): string {
  return createHash('sha256').update(`${userId}:${code}`).digest('hex');
}

export async function generateSmsOtp(userId: string, phone: string): Promise<{ code: string; expiresAt: number }> {
  const code = String(randomInt(100000, 1000000));
  const expiresAt = Date.now() + TTL_MS;
  const db = createServiceRoleClient();
  const { error } = await db.from('mfa_sms_otps').upsert({
    user_id: userId,
    code_hash: hashCode(userId, code),
    phone,
    expires_at: new Date(expiresAt).toISOString(),
    attempts: 0,
    created_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Could not store SMS OTP: ${error.message}`);
  return { code, expiresAt };
}

export async function verifySmsOtp(userId: string, code: string): Promise<boolean> {
  const db = createServiceRoleClient();
  const { data: entry } = await db
    .from('mfa_sms_otps')
    .select('code_hash, expires_at, attempts')
    .eq('user_id', userId)
    .maybeSingle();
  if (!entry) return false;

  if (new Date(entry.expires_at).getTime() < Date.now() || entry.attempts >= MAX_ATTEMPTS) {
    await db.from('mfa_sms_otps').delete().eq('user_id', userId);
    return false;
  }

  const expected = Buffer.from(entry.code_hash, 'hex');
  const actual = Buffer.from(hashCode(userId, code), 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    await db.from('mfa_sms_otps').update({ attempts: entry.attempts + 1 }).eq('user_id', userId);
    return false;
  }

  await db.from('mfa_sms_otps').delete().eq('user_id', userId);
  return true;
}
