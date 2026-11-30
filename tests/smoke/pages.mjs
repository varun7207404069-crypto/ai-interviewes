// Page sweep: logs in as each role and opens every page that role may use, failing on
// error screens, uncaught page errors, or failed /api / Supabase requests.
// Usage: node tests/smoke/pages.mjs [role]   (roles: public, candidate, recruiter, super_admin)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, BASE, USERS, randomIp, reporter } from './lib.mjs';
import { launch, login } from './browser.mjs';

const ONLY = process.argv[2];
const mw = fs.readFileSync(path.join(ROOT, 'src/middleware.ts'), 'utf8');
const listFrom = (name) => [...(mw.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`))?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
const lists = {
  admin: listFrom('ADMIN_ONLY_ROUTES'),
  staff: listFrom('RECRUITER_ADMIN_ONLY_ROUTES'),
  candidate: listFrom('CANDIDATE_ONLY_ROUTES'),
  public: listFrom('PUBLIC_PAGE_ROUTES'),
};
const matches = (list, p) => list.some((r) => p === r || p.startsWith(r));

function listPages(dir, prefix = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (e.name !== 'api' && !e.name.startsWith('_')) out.push(...listPages(path.join(dir, e.name), `${prefix}/${e.name}`));
    } else if (e.name === 'page.tsx') out.push(prefix || '/');
  }
  return out;
}

const FAKE_ID = '00000000-0000-4000-8000-000000000000';
const plan = { public: [], candidate: ['/'], recruiter: ['/'], super_admin: ['/'] };
for (const raw of listPages(path.join(ROOT, 'src/app'))) {
  if (raw === '/') continue;
  const p = raw.replace(/\[roomId\]/, 'smoke-room').replace(/\[[^\]]+\]/g, FAKE_ID);
  const role = matches(lists.public, p) ? 'public'
    : matches(lists.candidate, p) ? 'candidate'
    : matches(lists.admin, p) ? 'super_admin'
    : matches(lists.staff, p) ? 'recruiter'
    : 'candidate';
  plan[role].push(p);
}

const ERROR_TEXT = /Application error|Unhandled Runtime Error|Something went wrong|Internal Server Error/i;
const IGNORE = /Download the React DevTools|\[Fast Refresh\]|\[HMR\]|webpack-hmr|Failed to load resource|ERR_ABORTED|gtag|Calendly|ResizeObserver|razorpay\.com/i;

async function visit(page, route) {
  const errors = [];
  const failed = [];
  const onConsole = (m) => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(m.text().slice(0, 200)); };
  const onPageError = (e) => errors.push(`pageerror: ${String(e.message).slice(0, 200)}`);
  const onResponse = (res) => {
    const u = res.url();
    if (res.status() >= 400 && (u.startsWith(`${BASE}/api/`) || u.includes(':54321/'))) failed.push(`${res.status()} ${u.replace(BASE, '').slice(0, 120)}`);
  };
  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('response', onResponse);
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': randomIp() });
  let errorText = '';
  try {
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    errorText = (await page.locator('body').innerText({ timeout: 5000 }).catch(() => '')).match(ERROR_TEXT)?.[0] ?? '';
  } catch (e) {
    errors.push(`navigation: ${String(e.message).split('\n')[0]}`);
  }
  // let late responses from this page land before moving on
  await page.waitForTimeout(500);
  page.off('console', onConsole);
  page.off('pageerror', onPageError);
  page.off('response', onResponse);
  return { errorText, errors: [...new Set(errors)], failed: [...new Set(failed)] };
}

const r = reporter(`Pages${ONLY ? ` (${ONLY})` : ''}`);
const browser = await launch();
try {
  for (const [role, routes] of Object.entries(plan)) {
    if (ONLY && role !== ONLY) continue;
    const context = await browser.newContext();
    const page = await context.newPage();
    if (role !== 'public') {
      try {
        const landing = await login(page, USERS[role], role);
        console.log(`-- ${role}: signed in, landed on ${landing}`);
      } catch (e) {
        r.check(`${role} login`, false, String(e.message).split('\n')[0]);
        await context.close();
        continue;
      }
    }
    for (const route of routes) {
      const res = await visit(page, route);
      const ok = !res.errorText && !res.errors.length && !res.failed.length;
      r.check(`${role} ${route}`, ok, ok ? '' : [res.errorText, ...res.failed, ...res.errors].filter(Boolean).join(' | ').slice(0, 300));
    }
    await context.close();
  }
} finally {
  await browser.close();
}
r.done();
