# AI Smart Interviewer

Next.js 15 app (pages + API routes) backed by Supabase (Postgres, Auth, Realtime, Storage).

## Getting started (local)

Requires Node 20+ and Docker Desktop (for the local Supabase stack).

```bash
npm install
cp .env.example .env.local     # then fill in the values printed by db:start
npm run db:start               # local Supabase; applies supabase/migrations and supabase/seed.sql
npm run dev                    # http://localhost:4028
```

`npm run db:start` prints the local API URL, anon key and service-role key for `.env.local`.
Supabase Studio runs at http://127.0.0.1:54323 and the local mail inbox (sign-up / password-reset
emails) at http://127.0.0.1:54324.

### Test accounts

All use the password `TestPass@123`.

| Role | Email |
| --- | --- |
| Super Admin | superadmin@test.ai |
| Institution Admin | instadmin@test.ai |
| Organization Admin | orgadmin@test.ai |
| Recruiter | recruiter@test.ai |
| Placement Officer | placement@test.ai |
| Evaluator | evaluator@test.ai |
| Faculty | faculty@test.ai |
| Candidate | candidate@test.ai |

Super Admin and Institution Admin must pass MFA at login. Either enroll an authenticator app
(Session Management page), or use **SMS Fallback**: with no SMS provider configured, the 6-digit
code is printed in the dev-server console (`[SMS OTP] …`) and returned to the browser in development.

## External services

Each integration is enabled by its keys in `.env.local` (see `.env.example`). Without them the
related features return a "not configured" error; everything else works.

| Feature | Keys |
| --- | --- |
| AI interviewer, evaluation, scoring, speech-to-text | `OPENAI_API_KEY` (Groq optional: `GROQ_API_KEY`) |
| Interviewer voice | `ELEVENLABS_API_KEY` (falls back to the browser voice) |
| Payments | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| Transactional email | `RESEND_API_KEY` or `BREVO_API_KEY` |
| Scheduling | `CALENDLY_ACCESS_TOKEN`, `CALENDLY_USER_URI` |
| Airtable question bank | `AIRTABLE_API_KEY` |
| Video calls across strict networks | `NEXT_PUBLIC_TURN_URLS`, `NEXT_PUBLIC_TURN_USERNAME`, `NEXT_PUBLIC_TURN_CREDENTIAL` |

## Security notes

- Rate limits, per-user token buckets and SMS OTP codes are stored in Postgres
  (`supabase/migrations/20261114010000_shared_security_state.sql`), so they hold across server
  instances. `RATE_LIMIT_MULTIPLIER` scales all limits (useful locally, where every tab shares one IP).
- Mutating `/api` requests require the double-submit CSRF header; the browser Supabase client adds it
  automatically for same-origin `fetch` calls.
- Page access per role is enforced in `src/middleware.ts` and mirrored by each API route.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server on port 4028 |
| `npm run build` / `npm run start` | Production build (type-checked) and server |
| `npm run type-check` | TypeScript only |
| `npm run lint` | ESLint |
| `npm run db:start` / `db:stop` / `db:status` | Local Supabase stack |
| `npm run db:reset` | Recreate the local database from migrations + seed |
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` from the local schema |
| `npm run test:smoke` | API, write-path, security and browser end-to-end checks (~5 min) |
| `npm run test:smoke:pages` | Opens every page as each role and fails on errors (~20 min); pass a role to limit it, e.g. `npm run test:smoke:pages -- recruiter` |

The smoke tests expect the dev server and local Supabase to be running. They drive an installed
Edge (Windows) or Chrome via `playwright-core`; set `SMOKE_BROWSER=chrome` or `SMOKE_BASE_URL` to
override. All test data they create is removed afterwards.

## Interview admission (candidate live AI)

`POST /api/interviews/admit` is the full gate for **candidate live AI interviews** only (`/live-interview`). It does **not** run ATS scoring, LSRW exercises, or recruiter human rooms through the same credit/queue/seat machinery — those use lighter, separate limits below.

1. **Credits / plan** — hard block (`quota_exhausted`) if the user cannot pay; never queued.
2. **Daily / weekly fair-use** — hard block (`fair_use_exceeded`) by plan (free 2/5, starter 5/15, growth 10/30, pro 20/60), counted in **Asia/Kolkata**. Global env overrides only when `INTERVIEW_FAIR_USE_OVERRIDE_ALL=true`.
3. **Org / tenant concurrency** — hard block (`tenant_at_capacity`) when seats **plus reserved holds** hit `interview_tenant_caps.max_concurrent` (default `max_per_tenant=5` / `INTERVIEW_MAX_PER_TENANT`). New profiles get `tenant_id = user id` by trigger; admit backfills NULLs. Share an org via `POST /api/admin/org-tenant` `{ tenant_id, member_ids }` (admins; org_admin limited to their own tenant). Holds no longer bypass the tenant cap — consume frees the reservation, then the live seat takes that same slot.
4. **Capacity** — ceiling `INTERVIEW_MAX_GLOBAL_LIVE` (synced into DB so leave/promote use the same value). Walk-in seats = effective_max − live − **holds** (per-tenant hold budget `max_holds_per_tenant`, default 10). When full: **priority** waitlist (`max_wait_seconds`, default 600; UI uses the same value): paid > free, scheduled > walk-in. Heartbeat every 30s.
5. **Scheduled holds** — booking creates `interview_capacity_holds` (response includes `capacity_hold`); admit with `scheduled_interview_id` consumes it within configurable grace (`hold_early_minutes` / `hold_late_minutes`, defaults 30 / 15). Concurrent rebook is serialized; one reserved hold per interview. Hold create fails with `tenant_at_capacity` if the org is already full.
6. **Provider autoscale** — 429/timeout/error signals from live-interview AI routes (`contextual-questions`, `score-response`, `evaluate`) **and** general `chat-completion` / `groq-chat-completion` shrink effective max toward `min_global_live` for `autoscale_window_seconds` (default 300). Ceiling `0` is a hard kill-switch. Disable with `INTERVIEW_AUTOSCALE=false`.
7. **Leave / complete** — releases the seat, cancels `waiting` **and** `promoted` waitlist rows, promotes via `effective_max`. Compensating refund on failed create; orphan charged seats refunded on cleanup. Fair-use counts only seats with `interview_id`.
8. **Already in session** — `already_in_session` (409) with Resume / End & restart.

### Related light gates (not `interview_admit`)

| Surface | Limit |
| --- | --- |
| **LSRW** `POST /api/lsrw` | Token bucket (~30/hour) + hard 30 attempts/hour |
| **ATS** `POST /api/ats-scoring` | Token bucket (~20/min) |
| **Recruiter rooms** `POST /api/recruiter/rooms/admit` | Tenant concurrent human rooms (`max_recruiter_rooms_per_tenant`, default 10) before creating an `in_progress` mixed/hr room |

Jobs enqueue triggers `/api/jobs/process` with up to 3 short retries (still non-blocking); poll remains the safety net. Internal job routes (`/api/jobs/process`, `/api/jobs/poll`) and `/api/ai/evaluate` (when `x-internal-job`) require `CRON_SECRET` via Bearer / `x-cron-secret` — the header alone is not auth.
