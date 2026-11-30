// Security behaviour: role gating, shared rate limits / token buckets, SMS OTP rules, TOTP MFA.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { ROOT, BASE, USERS, PASSWORD, env, SB, signIn, sessionCookie, api, rest, reporter } from './lib.mjs';

const r = reporter('Security');

// ── Role gating: derived from the middleware's own route lists ──────────────
const mw = fs.readFileSync(path.join(ROOT, 'src/middleware.ts'), 'utf8');
const listFrom = (name) => [...(mw.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`))?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
const adminOnly = listFrom('ADMIN_ONLY_ROUTES');
const staffOnly = listFrom('RECRUITER_ADMIN_ONLY_ROUTES').filter((p) => !adminOnly.includes(p));
const candidateOnly = listFrom('CANDIDATE_ONLY_ROUTES');
const candidateCookie = sessionCookie(await signIn(USERS.candidate));
const recruiterCookie = sessionCookie(await signIn(USERS.recruiter));
const page = (cookie, p) => fetch(BASE + p, { headers: { cookie, 'x-forwarded-for': `10.6.${(Math.random() * 250) | 0}.1` }, redirect: 'manual', signal: AbortSignal.timeout(180000) });
const isRedirect = (s) => s >= 300 && s < 400;

let wrong = [];
for (const p of [...adminOnly, ...staffOnly]) if (!isRedirect((await page(candidateCookie, p)).status)) wrong.push(`candidate:${p}`);
r.check(`candidates redirected away from ${adminOnly.length + staffOnly.length} staff pages`, wrong.length === 0, wrong.join(', '));
wrong = [];
for (const p of adminOnly) if (!isRedirect((await page(recruiterCookie, p)).status)) wrong.push(p);
r.check(`recruiters redirected away from ${adminOnly.length} admin pages`, wrong.length === 0, wrong.join(', '));
const isRedirectStub = (p) => {
  const file = path.join(ROOT, 'src/app', p, 'page.tsx');
  return fs.existsSync(file) && /\bredirect\(/.test(fs.readFileSync(file, 'utf8'));
};
wrong = [];
for (const p of staffOnly) {
  const s = (await page(recruiterCookie, p)).status;
  if (s !== 200 && !(isRedirect(s) && isRedirectStub(p))) wrong.push(`${p}:${s}`);
}
r.check(`recruiters can open ${staffOnly.length} recruiter pages`, wrong.length === 0, wrong.join(', '));
wrong = [];
for (const p of candidateOnly) if (!isRedirect((await page(recruiterCookie, p)).status)) wrong.push(p);
r.check(`recruiters redirected away from ${candidateOnly.length} candidate-only pages`, wrong.length === 0, wrong.join(', '));

// ── Shared rate limiting (Postgres-backed) ──────────────────────────────────
const ipA = '10.250.1.1', ipB = '10.250.2.2';
await rest('DELETE', `security_rate_limits?key=in.(api:${ipA},api:${ipB})`);
await rest('POST', 'security_rate_limits', { key: `api:${ipB}`, count: 0, reset_at: new Date(Date.now() + 60000).toISOString(), violations: 1, blocked_until: new Date(Date.now() + 300000).toISOString() });
const okRes = await fetch(`${BASE}/api/ping`, { headers: { 'x-forwarded-for': ipA } });
const row = await rest('GET', `security_rate_limits?key=eq.api:${ipA}&select=count`);
r.check('API request is counted in the shared rate-limit store', okRes.status === 200 && row[0]?.count === 1);
const blockedRes = await fetch(`${BASE}/api/ping`, { headers: { 'x-forwarded-for': ipB } });
r.check('IP blocked in the shared store gets 429', blockedRes.status === 429, `status ${blockedRes.status}`);
await rest('DELETE', `security_rate_limits?key=in.(api:${ipA},api:${ipB})`);

// ── Token bucket ────────────────────────────────────────────────────────────
const cand = await signIn(USERS.candidate);
await api(cand, 'GET', '/api/notifications');
const tb = await rest('GET', `security_token_buckets?key=eq.${cand.user.id}:notifications-get&select=tokens`);
r.check('per-user token bucket stored in Postgres', tb.length === 1);

// ── SMS OTP ─────────────────────────────────────────────────────────────────
const admin = await signIn(USERS.super_admin);
let sent = (await api(admin, 'POST', '/api/mfa/sms-otp', { action: 'send', phone: '+91 98765 43210' })).json;
if (!sent?._dev_code) {
  console.log('(SMS OTP checks skipped: server is not running in development mode)');
} else {
  const stored = await rest('GET', `mfa_sms_otps?user_id=eq.${admin.user.id}&select=code_hash`);
  r.check('SMS OTP stored hashed, not in plain text', stored[0]?.code_hash?.length === 64 && stored[0].code_hash !== sent._dev_code);
  r.check('correct SMS code verifies', (await api(admin, 'POST', '/api/mfa/sms-otp', { action: 'verify', code: sent._dev_code })).status === 200);
  r.check('SMS code is single use', (await api(admin, 'POST', '/api/mfa/sms-otp', { action: 'verify', code: sent._dev_code })).status === 400);
  sent = (await api(admin, 'POST', '/api/mfa/sms-otp', { action: 'send', phone: '+91 98765 43210' })).json;
  const wrongCode = sent._dev_code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await api(admin, 'POST', '/api/mfa/sms-otp', { action: 'verify', code: wrongCode });
  r.check('5 wrong guesses invalidate the code', (await api(admin, 'POST', '/api/mfa/sms-otp', { action: 'verify', code: sent._dev_code })).status === 400);
}

// ── TOTP (authenticator app) ────────────────────────────────────────────────
function totp(secretB32) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secretB32.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', key).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
const sb = createClient(SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
await sb.auth.signInWithPassword({ email: USERS.institution_admin, password: PASSWORD });
const { data: factor, error: enrollErr } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `smoke-${Date.now()}` });
r.check('admin can enroll an authenticator app', !enrollErr && !!factor?.totp?.secret, enrollErr?.message);
if (factor?.id) {
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) });
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  r.check('authenticator code reaches aal2', !error && aal?.currentLevel === 'aal2', error?.message);
  await sb.auth.mfa.unenroll({ factorId: factor.id });
}

r.done();
