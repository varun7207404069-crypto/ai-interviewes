// Shared helpers for the smoke tests. Reads .env.local (falls back to process.env).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const ROOT = path.resolve(import.meta.dirname, '../..');
export const BASE = process.env.SMOKE_BASE_URL || 'http://localhost:4028';
export const PASSWORD = process.env.SMOKE_PASSWORD || 'TestPass@123';
export const USERS = {
  super_admin: 'superadmin@test.ai',
  institution_admin: 'instadmin@test.ai',
  recruiter: 'recruiter@test.ai',
  candidate: 'candidate@test.ai',
};

function loadEnv() {
  const file = path.join(ROOT, '.env.local');
  const fromFile = fs.existsSync(file)
    ? Object.fromEntries(
        fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)
          .filter((l) => l && !l.startsWith('#') && l.includes('='))
          .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
      )
    : {};
  return { ...fromFile, ...process.env };
}

export const env = loadEnv();
export const SB = env.NEXT_PUBLIC_SUPABASE_URL;
export const COOKIE_NAME = `sb-${new URL(SB).hostname.split('.')[0]}-auth-token`;
export const serviceHeaders = {
  apikey: env.SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
  'Content-Type': 'application/json',
};

/** Password sign-in against Supabase Auth; returns the raw session. */
export async function signIn(email, password = PASSWORD) {
  const res = await fetch(`${SB}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`sign-in ${email}: ${res.status} ${await res.text()}`);
  return res.json();
}

/** Session cookie in @supabase/ssr format (chunked like the browser client). */
export function sessionCookie(session) {
  const value = 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url');
  const CHUNK = 3180;
  if (value.length <= CHUNK) return `${COOKIE_NAME}=${value}`;
  const parts = [];
  for (let i = 0; i * CHUNK < value.length; i++) parts.push(`${COOKIE_NAME}.${i}=${value.slice(i * CHUNK, (i + 1) * CHUNK)}`);
  return parts.join('; ');
}

/** Distinct client IP per request so the per-IP rate limiter doesn't skew results. */
export const randomIp = () => `10.${(Math.random() * 250) | 0}.${(Math.random() * 250) | 0}.${(Math.random() * 250) | 0}`;

const CSRF = crypto.randomBytes(32).toString('hex');

/** Calls the app like the browser does: session cookie + double-submit CSRF. */
export async function api(session, method, url, body) {
  const res = await fetch(BASE + url, {
    method,
    redirect: 'manual',
    headers: {
      cookie: `${sessionCookie(session)}; csrf_token=${CSRF}`,
      'x-csrf-token': CSRF,
      'Content-Type': 'application/json',
      origin: BASE,
      'x-forwarded-for': randomIp(),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(180000),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json };
}

/** PostgREST call with the service role (bypasses RLS) for setup, assertions and cleanup. */
export async function rest(method, query, body) {
  const res = await fetch(`${SB}/rest/v1/${query}`, {
    method,
    headers: { ...serviceHeaders, Prefer: 'return=representation' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${query}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

/** Collects PASS/FAIL lines and sets a failing exit code if anything failed. */
export function reporter(title) {
  const results = [];
  console.log(`\n== ${title}`);
  return {
    check(name, ok, detail = '') {
      results.push(!!ok);
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
      return !!ok;
    },
    done() {
      const passed = results.filter(Boolean).length;
      console.log(`${passed}/${results.length} passed`);
      if (passed !== results.length) process.exitCode = 1;
      return passed === results.length;
    },
  };
}
