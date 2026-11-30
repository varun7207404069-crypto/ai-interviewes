// End-to-end: browser UI <-> Next.js API <-> Postgres, Auth and Realtime. Test data is cleaned up.
import { BASE, USERS, rest, reporter } from './lib.mjs';
import { launch, login } from './browser.mjs';

const r = reporter('End-to-end (browser)');
const [profile] = await rest('GET', `user_profiles?email=eq.${USERS.candidate}&select=id,full_name`);
const stamp = Date.now().toString(36);
const startedAt = new Date().toISOString();
const notifications = [];
const browser = await launch();
const page = await (await browser.newContext()).newPage();

try {
  const landing = await login(page, USERS.candidate, 'candidate');
  const cookies = await page.context().cookies();
  r.check('login through the UI creates a Supabase session', cookies.some((c) => c.name.includes('auth-token')), `landed on ${landing}`);

  await page.waitForTimeout(2000);
  const audit = await rest('GET', `audit_logs?user_id=eq.${profile.id}&action=eq.login&created_at=gte.${startedAt}&select=id`);
  r.check('UI -> API route -> database (login audit row)', audit.length > 0);

  const n1 = (await rest('POST', 'notifications', { user_id: profile.id, type: 'system', title: `Smoke read ${stamp}`, message: 'Inserted in Postgres', is_read: false }))[0];
  notifications.push(n1.id);
  await page.goto(`${BASE}/notifications`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  r.check('database -> UI (row rendered on /notifications)', await page.getByText(`Smoke read ${stamp}`).first().waitFor({ timeout: 30000 }).then(() => true, () => false));

  await page.waitForTimeout(3000);
  const n2 = (await rest('POST', 'notifications', { user_id: profile.id, type: 'system', title: `Smoke live ${stamp}`, message: 'Pushed over Realtime', is_read: false }))[0];
  notifications.push(n2.id);
  r.check('Realtime (new row appears without reload)', await page.getByText(`Smoke live ${stamp}`).first().waitFor({ timeout: 20000 }).then(() => true, () => false));

  const newName = `Smoke Candidate ${stamp}`;
  await page.goto(`${BASE}/settings`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const nameInput = page.locator('input[placeholder="Enter your full name"]');
  await nameInput.waitFor({ timeout: 60000 });
  await page.waitForFunction(() => document.querySelector('input[placeholder="Enter your full name"]')?.value, null, { timeout: 30000 }).catch(() => {});
  await nameInput.fill(newName);
  await page.getByRole('button', { name: /Save Changes/i }).first().click();
  let saved = '';
  for (let i = 0; i < 15 && saved !== newName; i++) {
    await page.waitForTimeout(1000);
    saved = (await rest('GET', `user_profiles?id=eq.${profile.id}&select=full_name`))[0].full_name;
  }
  r.check('UI -> database (Settings update persisted)', saved === newName);
} catch (e) {
  r.check('unexpected error', false, String(e.message).split('\n')[0]);
} finally {
  await rest('PATCH', `user_profiles?id=eq.${profile.id}`, { full_name: profile.full_name });
  for (const id of notifications) await rest('DELETE', `notifications?id=eq.${id}`);
  await browser.close();
}
r.done();
