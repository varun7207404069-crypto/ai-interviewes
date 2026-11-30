// Interview admission gate: admit, queue, already_in_session, refund, fair-use counting.
import { USERS, signIn, api, rest, reporter, serviceHeaders, SB } from './lib.mjs';

const r = reporter('Interview admission');
const candidate = await signIn(USERS.candidate);
const created = { interviews: [], keys: [] };

async function rpc(fn, args) {
  const res = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: serviceHeaders,
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${fn}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

async function ensureSingleSubscription(userId) {
  const rows = await rest(
    'GET',
    `subscriptions?user_id=eq.${userId}&status=eq.active&select=id,credits_remaining,created_at&order=created_at.desc`
  );
  if (rows?.length > 1) {
    for (const row of rows.slice(1)) {
      await rest('PATCH', `subscriptions?id=eq.${row.id}`, {
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
      });
    }
  }
  if (rows?.length) return rows[0];
  const inserted = await rest('POST', 'subscriptions', {
    user_id: userId,
    plan_id: 'growth',
    plan_name: 'Growth',
    status: 'active',
    billing_cycle: 'monthly',
    price_inr: 1499,
    credits_total: 350,
    credits_remaining: 350,
    credits_used: 0,
    overage_rate_paise: 400,
  });
  return inserted?.[0] || inserted;
}

try {
  await ensureSingleSubscription(candidate.user.id);
  await rpc('interview_admission_set_config', { p_key: 'max_global_live', p_value: 20 });
  await rpc('interview_admission_set_config', { p_key: 'autoscale_enabled', p_value: 0 });
  try {
    await rest('DELETE', 'interview_admission_signals?created_at=gte.1970-01-01');
  } catch {}

  const key1 = `smoke-admit-${Date.now()}-a`;
  created.keys.push(key1);

  let res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: key1,
    duration_minutes: 20,
    role: 'Smoke Engineer',
    company: 'Smoke Co',
    subject_name: 'JavaScript',
  });
  r.check(
    'admit returns admitted with interview_id',
    res.status === 200 && res.json?.status === 'admitted' && !!res.json?.interview_id,
    res.status === 200 ? '' : JSON.stringify(res.json).slice(0, 200)
  );
  if (res.json?.interview_id) created.interviews.push(res.json.interview_id);

  res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: key1,
    duration_minutes: 20,
    role: 'Smoke Engineer',
    company: 'Smoke Co',
  });
  r.check(
    're-admit with same key is idempotent',
    res.status === 200 && res.json?.status === 'admitted' && res.json?.interview_id === created.interviews[0]
  );

  res = await api(candidate, 'POST', '/api/interviews/admission/heartbeat', {
    idempotency_key: key1,
  });
  r.check('heartbeat while seated returns admitted', res.status === 200 && res.json?.status === 'admitted');

  // Second key while first seat is live → already_in_session
  const keyBusy = `smoke-admit-${Date.now()}-busy`;
  created.keys.push(keyBusy);
  res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: keyBusy,
    duration_minutes: 20,
    role: 'Smoke Engineer',
    company: 'Smoke Co',
  });
  r.check(
    'second key while seated returns already_in_session',
    res.status === 409 && res.json?.status === 'already_in_session',
    JSON.stringify(res.json).slice(0, 200)
  );

  await rpc('interview_admission_set_config', { p_key: 'max_global_live', p_value: 0 });

  res = await api(candidate, 'POST', '/api/interviews/admission/leave', {
    idempotency_key: key1,
    interview_id: created.interviews[0] || null,
  });
  r.check('leave releases seat', res.status === 200 && res.json?.ok === true);

  const key2 = `smoke-admit-${Date.now()}-b`;
  created.keys.push(key2);
  res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: key2,
    duration_minutes: 20,
    role: 'Smoke Engineer',
    company: 'Smoke Co',
  });
  r.check(
    'admit queues when global capacity is 0',
    res.status === 200 && res.json?.status === 'queued' && (res.json?.position ?? 0) >= 1,
    JSON.stringify(res.json).slice(0, 200)
  );

  res = await api(candidate, 'GET', `/api/interviews/admission/status?idempotency_key=${encodeURIComponent(key2)}`);
  r.check('status reports queued', res.status === 200 && res.json?.status === 'queued');

  // Backdate waitlist past configured max_wait_seconds → status should report queue_expired
  const waitCfg = await rest(
    'GET',
    'interview_admission_config?key=eq.max_wait_seconds&select=value_int'
  );
  const waitSecs = Math.max(60, Number(waitCfg?.[0]?.value_int) || 600);
  await rest('PATCH', `interview_waitlist?idempotency_key=eq.${key2}`, {
    created_at: new Date(Date.now() - (waitSecs + 60) * 1000).toISOString(),
  });
  res = await api(candidate, 'GET', `/api/interviews/admission/status?idempotency_key=${encodeURIComponent(key2)}`);
  r.check(
    'status reports queue_expired after wait SLA',
    res.status === 200 && res.json?.status === 'queue_expired',
    JSON.stringify(res.json).slice(0, 200)
  );

  await rpc('interview_admission_set_config', { p_key: 'max_global_live', p_value: 20 });
  res = await api(candidate, 'POST', '/api/interviews/admission/leave', { idempotency_key: key2 });
  r.check('leave cancels waitlist entry', res.status === 200 && res.json?.ok === true);

  // Refund ledger: charge via admit then refund RPC; credits_consumed on refund row is 0
  const keyRefund = `smoke-admit-${Date.now()}-refund`;
  created.keys.push(keyRefund);
  res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: keyRefund,
    duration_minutes: 20,
    role: 'Smoke Engineer',
    company: 'Smoke Co',
  });
  if (res.json?.interview_id) created.interviews.push(res.json.interview_id);
  // Detach interview so orphan-refund path is valid, then refund
  await rest('PATCH', `interview_live_seats?idempotency_key=eq.${keyRefund}`, {
    interview_id: null,
    released_at: new Date().toISOString(),
  });
  const refund = await rpc('refund_admission_credits', {
    p_user_id: candidate.user.id,
    p_idempotency_key: keyRefund,
  });
  r.check(
    'refund_admission_credits succeeds',
    refund?.success === true && (refund.credits_refunded ?? 0) >= 0,
    JSON.stringify(refund).slice(0, 200)
  );
  const refundRows = await rest(
    'GET',
    `credit_usage?reference_id=eq.${keyRefund}&reference_type=eq.interview_admission_refund&select=credits_consumed,metadata`
  );
  r.check(
    'refund ledger row has non-negative credits_consumed',
    Array.isArray(refundRows) && refundRows[0]?.credits_consumed === 0,
    JSON.stringify(refundRows).slice(0, 160)
  );

  const activeSubs = await rest(
    'GET',
    `subscriptions?user_id=eq.${candidate.user.id}&status=eq.active&select=id`
  );
  r.check('candidate has a single active subscription', Array.isArray(activeSubs) && activeSubs.length === 1);

  // Tenant cap: set max_concurrent=0 for this user's tenant → tenant_at_capacity
  const tenantId = candidate.user.id;
  await rest('POST', 'interview_tenant_caps', {
    tenant_id: tenantId,
    max_concurrent: 0,
  });
  // Ensure profile tenant_id resolves (fallback is user id anyway)
  try {
    await rest('PATCH', `user_profiles?id=eq.${candidate.user.id}`, { tenant_id: tenantId });
  } catch {}
  const keyTenant = `smoke-admit-${Date.now()}-tenant`;
  created.keys.push(keyTenant);
  res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: keyTenant,
    duration_minutes: 20,
    role: 'Smoke Engineer',
    company: 'Smoke Co',
  });
  r.check(
    'admit blocks when tenant concurrency is 0',
    res.status === 429 && res.json?.status === 'tenant_at_capacity',
    JSON.stringify(res.json).slice(0, 200)
  );
  await rest('DELETE', `interview_tenant_caps?tenant_id=eq.${tenantId}`);

  // Capacity hold + priority: create hold, force capacity 0, scheduled admit still admitted
  await rpc('interview_admission_set_config', { p_key: 'max_global_live', p_value: 20 });
  const holdIv = await rest('POST', 'interviews', {
    role: 'Hold Role',
    company: 'Hold Co',
    interview_type: 'technical',
    status: 'scheduled',
    scheduled_at: new Date().toISOString(),
    duration_minutes: 30,
  });
  const holdInterviewId = holdIv?.[0]?.id || holdIv?.id;
  if (holdInterviewId) created.interviews.push(holdInterviewId);
  const hold = await rpc('interview_capacity_hold_create', {
    p_interview_id: holdInterviewId,
    p_user_id: candidate.user.id,
    p_starts_at: new Date(Date.now() - 60_000).toISOString(),
    p_ends_at: new Date(Date.now() + 30 * 60_000).toISOString(),
    p_slot_id: null,
    p_seats: 1,
  });
  r.check('capacity hold create succeeds', hold?.ok === true, JSON.stringify(hold).slice(0, 160));

  await rpc('interview_admission_set_config', { p_key: 'max_global_live', p_value: 0 });
  // Walk-in should queue (holds consume the only reserved capacity when max=0 → active+holds >= 0)
  const keyWalk = `smoke-admit-${Date.now()}-walk`;
  created.keys.push(keyWalk);
  // With max 0, even holds block: bump max to 1 so hold reserves the only seat
  await rpc('interview_admission_set_config', { p_key: 'max_global_live', p_value: 1 });
  res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: keyWalk,
    duration_minutes: 20,
    role: 'Walk In',
    company: 'Smoke Co',
  });
  r.check(
    'walk-in queues when only seat is held for scheduled',
    res.status === 200 && res.json?.status === 'queued',
    JSON.stringify(res.json).slice(0, 200)
  );
  await api(candidate, 'POST', '/api/interviews/admission/leave', { idempotency_key: keyWalk });

  const keySched = `smoke-admit-${Date.now()}-sched`;
  created.keys.push(keySched);
  res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: keySched,
    duration_minutes: 20,
    role: 'Scheduled',
    company: 'Smoke Co',
    scheduled_interview_id: holdInterviewId,
    is_scheduled: true,
  });
  r.check(
    'scheduled admit consumes hold and admits at capacity edge',
    res.status === 200 && res.json?.status === 'admitted' && !!res.json?.interview_id,
    JSON.stringify(res.json).slice(0, 220)
  );
  if (res.json?.interview_id) created.interviews.push(res.json.interview_id);
  await api(candidate, 'POST', '/api/interviews/admission/leave', {
    idempotency_key: keySched,
    interview_id: res.json?.interview_id || null,
  });

  // Autoscale signal → effective max shrinks (then disable again for later capacity tests)
  await rpc('interview_admission_set_config', { p_key: 'max_global_live', p_value: 20 });
  await rpc('interview_admission_set_config', { p_key: 'min_global_live', p_value: 5 });
  await rpc('interview_admission_set_config', { p_key: 'autoscale_enabled', p_value: 1 });
  try {
    await rest('DELETE', 'interview_admission_signals?created_at=gte.1970-01-01');
  } catch {}
  for (let i = 0; i < 5; i++) {
    await rpc('interview_admission_record_signal', {
      p_provider: 'openai',
      p_signal: 'rate_limit',
      p_weight: 1,
    });
  }
  const eff = await rpc('interview_admission_effective_max', { p_ceiling: 20 });
  r.check(
    'provider rate-limit signals shrink effective max',
    typeof eff === 'number' ? eff <= 14 : Number(eff) <= 14,
    String(eff)
  );
  await rpc('interview_admission_set_config', { p_key: 'autoscale_enabled', p_value: 0 });
  try {
    await rest('DELETE', 'interview_admission_signals?created_at=gte.1970-01-01');
  } catch {}

  // Priority lanes: pro plan_id → priority >= 30; scheduled bump → +50
  await rest('PATCH', `subscriptions?user_id=eq.${candidate.user.id}&status=eq.active`, {
    plan_id: 'pro',
  });
  // Clear fair-use counters so admit can queue
  await rest(
    'PATCH',
    `interview_live_seats?user_id=eq.${candidate.user.id}`,
    { counts_toward_fair_use: false }
  );
  await rpc('interview_admission_set_config', { p_key: 'max_global_live', p_value: 0 });
  const keyPro = `smoke-admit-${Date.now()}-pro`;
  created.keys.push(keyPro);
  res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: keyPro,
    duration_minutes: 20,
    role: 'Pro Waiter',
    company: 'Smoke Co',
  });
  r.check('pro plan queues at capacity 0', res.json?.status === 'queued', JSON.stringify(res.json).slice(0, 120));
  const proRow = await rest(
    'GET',
    `interview_waitlist?idempotency_key=eq.${keyPro}&select=priority`
  );
  r.check(
    'pro waitlist priority is higher than free baseline',
    Array.isArray(proRow) && (proRow[0]?.priority ?? 0) >= 30,
    JSON.stringify(proRow).slice(0, 120)
  );
  await api(candidate, 'POST', '/api/interviews/admission/leave', { idempotency_key: keyPro });

  const keySchedPri = `smoke-admit-${Date.now()}-schedpri`;
  created.keys.push(keySchedPri);
  res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: keySchedPri,
    duration_minutes: 20,
    role: 'Scheduled Priority',
    company: 'Smoke Co',
    is_scheduled: true,
  });
  r.check(
    'scheduled flag queues with elevated priority',
    res.json?.status === 'queued',
    JSON.stringify(res.json).slice(0, 120)
  );
  const schedRow = await rest(
    'GET',
    `interview_waitlist?idempotency_key=eq.${keySchedPri}&select=priority`
  );
  r.check(
    'scheduled waitlist priority includes +50 bump',
    Array.isArray(schedRow) && (schedRow[0]?.priority ?? 0) >= 80,
    JSON.stringify(schedRow).slice(0, 120)
  );
  await api(candidate, 'POST', '/api/interviews/admission/leave', { idempotency_key: keySchedPri });
  await rest('PATCH', `subscriptions?user_id=eq.${candidate.user.id}&status=eq.active`, {
    plan_id: 'growth',
  });

  // Leave cancels promoted waitlist rows
  await rpc('interview_admission_set_config', { p_key: 'max_global_live', p_value: 20 });
  await rest(
    'PATCH',
    `interview_live_seats?user_id=eq.${candidate.user.id}`,
    { counts_toward_fair_use: false, released_at: new Date().toISOString() }
  );
  const keyPromoted = `smoke-admit-${Date.now()}-promoted-leave`;
  created.keys.push(keyPromoted);
  await rest('POST', 'interview_waitlist', {
    user_id: candidate.user.id,
    idempotency_key: keyPromoted,
    payload: {},
    status: 'promoted',
    priority: 0,
    last_heartbeat_at: new Date().toISOString(),
  });
  res = await api(candidate, 'POST', '/api/interviews/admission/leave', {
    idempotency_key: keyPromoted,
  });
  r.check('leave ok for promoted waitlist key', res.status === 200 && res.json?.ok === true);
  const promotedLeft = await rest(
    'GET',
    `interview_waitlist?idempotency_key=eq.${keyPromoted}&select=status`
  );
  r.check(
    'leave cancels promoted waitlist rows',
    Array.isArray(promotedLeft) && promotedLeft[0]?.status === 'cancelled',
    JSON.stringify(promotedLeft).slice(0, 120)
  );

  // Holds count toward tenant capacity (no bypass): max=0 blocks hold create
  await rest('POST', 'interview_tenant_caps', {
    tenant_id: candidate.user.id,
    max_concurrent: 0,
  });
  const holdIvBlocked = await rest('POST', 'interviews', {
    role: 'Tenant Hold Blocked',
    company: 'Hold Co',
    interview_type: 'technical',
    status: 'scheduled',
    scheduled_at: new Date().toISOString(),
    duration_minutes: 30,
  });
  const holdBlockedId = holdIvBlocked?.[0]?.id || holdIvBlocked?.id;
  if (holdBlockedId) created.interviews.push(holdBlockedId);
  const holdBlocked = await rpc('interview_capacity_hold_create', {
    p_interview_id: holdBlockedId,
    p_user_id: candidate.user.id,
    p_starts_at: new Date(Date.now() - 60_000).toISOString(),
    p_ends_at: new Date(Date.now() + 30 * 60_000).toISOString(),
    p_slot_id: null,
    p_seats: 1,
  });
  r.check(
    'hold create blocked when tenant max=0',
    holdBlocked?.ok === false && holdBlocked?.error === 'tenant_at_capacity',
    JSON.stringify(holdBlocked).slice(0, 220)
  );

  // max=1: reserved hold fills tenant; walk-in blocked; scheduled consume admits
  await rest('PATCH', `interview_tenant_caps?tenant_id=eq.${candidate.user.id}`, {
    max_concurrent: 1,
  });
  const holdIv2 = await rest('POST', 'interviews', {
    role: 'Tenant Hold',
    company: 'Hold Co',
    interview_type: 'technical',
    status: 'scheduled',
    scheduled_at: new Date().toISOString(),
    duration_minutes: 30,
  });
  const holdInterviewId2 = holdIv2?.[0]?.id || holdIv2?.id;
  if (holdInterviewId2) created.interviews.push(holdInterviewId2);
  const holdOk = await rpc('interview_capacity_hold_create', {
    p_interview_id: holdInterviewId2,
    p_user_id: candidate.user.id,
    p_starts_at: new Date(Date.now() - 60_000).toISOString(),
    p_ends_at: new Date(Date.now() + 30 * 60_000).toISOString(),
    p_slot_id: null,
    p_seats: 1,
  });
  r.check('hold create ok at tenant max=1', holdOk?.ok === true, JSON.stringify(holdOk).slice(0, 220));

  const keyWalkHold = `smoke-admit-${Date.now()}-walk-vs-hold`;
  created.keys.push(keyWalkHold);
  res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: keyWalkHold,
    duration_minutes: 20,
    role: 'Walk vs Hold',
    company: 'Smoke Co',
  });
  r.check(
    'walk-in blocked while hold reserves tenant seat',
    res.status === 429 && res.json?.status === 'tenant_at_capacity',
    JSON.stringify(res.json).slice(0, 220)
  );

  const keyHoldTenant = `smoke-admit-${Date.now()}-hold-tenant`;
  created.keys.push(keyHoldTenant);
  res = await api(candidate, 'POST', '/api/interviews/admit', {
    idempotency_key: keyHoldTenant,
    duration_minutes: 20,
    role: 'Hold Consume',
    company: 'Smoke Co',
    scheduled_interview_id: holdInterviewId2,
    is_scheduled: true,
  });
  r.check(
    'scheduled hold consume admits within tenant cap',
    res.status === 200 && res.json?.status === 'admitted',
    JSON.stringify(res.json).slice(0, 220)
  );
  if (res.json?.interview_id) created.interviews.push(res.json.interview_id);
  await api(candidate, 'POST', '/api/interviews/admission/leave', {
    idempotency_key: keyHoldTenant,
    interview_id: res.json?.interview_id || null,
  });
  await rest('DELETE', `interview_tenant_caps?tenant_id=eq.${candidate.user.id}`);
} catch (err) {
  r.check('admission suite ran without throw', false, String(err).slice(0, 240));
} finally {
  try {
    await rpc('interview_admission_set_config', { p_key: 'max_global_live', p_value: 20 });
  } catch {}
  try {
    await rpc('interview_admission_set_config', { p_key: 'autoscale_enabled', p_value: 1 });
  } catch {}
  try {
    await rest('DELETE', `interview_tenant_caps?tenant_id=eq.${candidate.user.id}`);
  } catch {}
  for (const id of created.interviews) {
    try {
      await rest('DELETE', `interview_live_seats?interview_id=eq.${id}`);
    } catch {}
    try {
      await rest('DELETE', `interviews?id=eq.${id}`);
    } catch {}
  }
  for (const key of created.keys) {
    try {
      await rest('DELETE', `interview_waitlist?idempotency_key=eq.${key}`);
    } catch {}
    try {
      await rest('DELETE', `interview_live_seats?idempotency_key=eq.${key}`);
    } catch {}
  }
}

r.done();
