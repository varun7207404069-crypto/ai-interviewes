// Browser helpers (Playwright driving an installed Chrome/Edge — no browser download needed).
import { chromium } from 'playwright-core';
import { BASE, PASSWORD } from './lib.mjs';

export const MFA_ROLES = new Set(['super_admin', 'institution_admin']);

export function launch() {
  const channel = process.env.SMOKE_BROWSER || (process.platform === 'win32' ? 'msedge' : 'chrome');
  return chromium.launch({ channel, headless: process.env.SMOKE_HEADED !== '1' });
}

async function passSmsMfa(page) {
  await page.getByRole('button', { name: /SMS Fallback/i }).first().click({ timeout: 60000 });
  await page.locator('input[placeholder="+91 98765 43210"]').fill('+91 98765 43210');
  const [sent] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/mfa/sms-otp') && r.request().method() === 'POST', { timeout: 120000 }),
    page.getByRole('button', { name: /Send OTP via SMS/i }).click(),
  ]);
  const data = await sent.json().catch(() => ({}));
  if (!data._dev_code) throw new Error('MFA needs the dev SMS code; run the app with `npm run dev`');
  await page.locator('input[placeholder="000000"]').last().fill(String(data._dev_code));
  const [verified] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/mfa/sms-otp') && r.request().method() === 'POST', { timeout: 120000 }),
    page.getByRole('button', { name: /Verify SMS Code/i }).click(),
  ]);
  if (!verified.ok()) throw new Error(`MFA verify failed: ${verified.status()}`);
}

/** Signs in through the real login form (and the SMS MFA step for admin roles). Returns the landing path. */
export async function login(page, email, role) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const pw = page.locator('input[placeholder="Your password"]');
  await pw.waitFor({ timeout: 120000 });
  const form = page.locator('form', { has: pw });
  await form.locator('input[type="email"]').fill(email);
  await pw.fill(PASSWORD);
  await form.locator('button[type="submit"]').click();
  if (MFA_ROLES.has(role)) await passSmsMfa(page);
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 180000, waitUntil: 'commit' });
  return new URL(page.url()).pathname;
}
