// GET-route sweep: every route under src/app/api is called as super admin, recruiter and candidate.
// A route fails on any 5xx or 429. Integrations whose keys are not configured are reported, not failed.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, BASE, USERS, env, signIn, sessionCookie, randomIp, reporter } from './lib.mjs';

const FAKE_ID = '00000000-0000-4000-8000-000000000000';
const SKIP = new Set(['/api/cron/interview-reminders', '/api/jobs/process']); // side effects
const NEEDS_KEY = {
  '/api/airtable/question-bank': 'AIRTABLE_API_KEY',
  '/api/brevo/drip': 'BREVO_API_KEY',
  '/api/signaling/rooms/[roomId]': 'SIGNALING_SERVER_INTERNAL_URL',
};

function listRoutes(dir, prefix = '/api') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listRoutes(p, `${prefix}/${e.name}`));
    else if (e.name === 'route.ts' && /export\s+(async\s+)?(function|const)\s+GET\b/.test(fs.readFileSync(p, 'utf8'))) out.push(prefix);
  }
  return out;
}

const r = reporter('API GET routes');
const roles = ['super_admin', 'recruiter', 'candidate'];
const cookies = {};
for (const role of roles) cookies[role] = sessionCookie(await signIn(USERS[role]));

let skippedForKeys = 0;
for (const route of listRoutes(path.join(ROOT, 'src/app/api'))) {
  if (SKIP.has(route)) continue;
  const keyVar = NEEDS_KEY[route];
  if (keyVar && !env[keyVar]) { skippedForKeys++; continue; }
  const url = BASE + route.replace(/\[roomId\]/g, 'smoke-room').replace(/\[[^\]]+\]/g, FAKE_ID);
  const statuses = {};
  let detail = '';
  for (const role of roles) {
    try {
      const res = await fetch(url, { headers: { cookie: cookies[role], 'x-forwarded-for': randomIp() }, redirect: 'manual', signal: AbortSignal.timeout(180000) });
      statuses[role] = res.status;
      if (res.status >= 500 || res.status === 429) detail ||= (await res.text()).slice(0, 140).replace(/\s+/g, ' ');
    } catch (e) {
      statuses[role] = 'ERR';
      detail ||= String(e.message);
    }
  }
  const bad = Object.values(statuses).some((s) => s === 'ERR' || s >= 500 || s === 429);
  if (bad) r.check(route, false, `${JSON.stringify(statuses)} ${detail}`);
  else r.check(route, true);
}
if (skippedForKeys) console.log(`(${skippedForKeys} route(s) skipped: integration key not configured)`);
r.done();
