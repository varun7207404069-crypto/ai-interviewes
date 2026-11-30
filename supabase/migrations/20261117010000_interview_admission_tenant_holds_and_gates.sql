-- Tenant capacity includes reserved holds (no separate hold→tenant bypass).
-- Hold create fails if seats+holds would exceed tenant max.
-- Leave cancels waiting AND promoted waitlist rows; promote uses effective_max.

CREATE OR REPLACE FUNCTION public.interview_leave(
  p_user_id UUID,
  p_idempotency_key TEXT,
  p_interview_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_released INTEGER := 0;
  v_max INTEGER;
  v_promote JSONB;
BEGIN
  UPDATE public.interview_live_seats
     SET released_at = now()
   WHERE user_id = p_user_id
     AND released_at IS NULL
     AND (
       idempotency_key = p_idempotency_key
       OR (p_interview_id IS NOT NULL AND interview_id = p_interview_id)
     );
  GET DIAGNOSTICS v_released = ROW_COUNT;

  UPDATE public.interview_waitlist
     SET status = 'cancelled', updated_at = now()
   WHERE user_id = p_user_id
     AND idempotency_key = p_idempotency_key
     AND status IN ('waiting', 'promoted');

  SELECT value_int INTO v_max FROM public.interview_admission_config WHERE key = 'max_global_live';
  v_max := public.interview_admission_effective_max(COALESCE(v_max, 20));
  v_promote := public.interview_admission_promote_one(v_max);

  RETURN jsonb_build_object(
    'ok', true,
    'released', v_released,
    'promoted', v_promote,
    'effective_max', v_max
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.interview_leave(UUID, TEXT, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.interview_admission_tenant_active(p_tenant_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seats INTEGER;
  v_holds INTEGER;
  v_early INTEGER;
  v_late INTEGER;
BEGIN
  SELECT count(*)::INTEGER INTO v_seats
  FROM public.interview_live_seats
  WHERE tenant_id = p_tenant_id
    AND released_at IS NULL
    AND last_heartbeat_at > now() - interval '90 seconds';

  v_early := public.interview_admission_config_int('hold_early_minutes', 30);
  v_late := public.interview_admission_config_int('hold_late_minutes', 15);

  SELECT COALESCE(SUM(seats), 0)::INTEGER INTO v_holds
  FROM public.interview_capacity_holds
  WHERE tenant_id = p_tenant_id
    AND status = 'reserved'
    AND starts_at <= now() + make_interval(mins => GREATEST(0, v_early))
    AND ends_at >= now() - make_interval(mins => GREATEST(0, v_late));

  RETURN COALESCE(v_seats, 0) + COALESCE(v_holds, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.interview_capacity_hold_create(
  p_interview_id UUID,
  p_user_id UUID,
  p_starts_at TIMESTAMPTZ,
  p_ends_at TIMESTAMPTZ,
  p_slot_id UUID DEFAULT NULL,
  p_seats INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant UUID;
  v_id UUID;
  v_budget INTEGER;
  v_used INTEGER;
  v_seats INTEGER := GREATEST(1, COALESCE(p_seats, 1));
  v_tenant_max INTEGER;
  v_tenant_active INTEGER;
BEGIN
  IF p_interview_id IS NULL OR p_user_id IS NULL OR p_starts_at IS NULL OR p_ends_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'missing_params');
  END IF;
  IF p_ends_at <= p_starts_at THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_window');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('interview_hold:' || p_interview_id::text));

  v_tenant := public.interview_admission_resolve_tenant(p_user_id);
  v_budget := public.interview_admission_config_int('max_holds_per_tenant', 10);
  v_tenant_max := public.interview_admission_tenant_max(v_tenant);
  v_tenant_active := public.interview_admission_tenant_active(v_tenant);

  SELECT COALESCE(SUM(seats), 0)::INTEGER INTO v_used
  FROM public.interview_capacity_holds
  WHERE tenant_id = v_tenant
    AND status = 'reserved'
    AND ends_at >= now()
    AND (interview_id IS DISTINCT FROM p_interview_id);

  IF v_used + v_seats > v_budget THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'tenant_hold_budget',
      'used', v_used,
      'budget', v_budget
    );
  END IF;

  -- Count this new hold against tenant concurrency (existing holds already in active)
  IF v_tenant_active - (
       SELECT COALESCE(SUM(seats), 0)::INTEGER
       FROM public.interview_capacity_holds
       WHERE interview_id = p_interview_id AND status = 'reserved'
     ) + v_seats > v_tenant_max THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'tenant_at_capacity',
      'active', v_tenant_active,
      'limit', v_tenant_max
    );
  END IF;

  UPDATE public.interview_capacity_holds
     SET status = 'released', updated_at = now()
   WHERE interview_id = p_interview_id AND status = 'reserved';

  INSERT INTO public.interview_capacity_holds (
    interview_id, slot_id, user_id, tenant_id, starts_at, ends_at, seats, status
  ) VALUES (
    p_interview_id, p_slot_id, p_user_id, v_tenant, p_starts_at, p_ends_at, v_seats, 'reserved'
  ) RETURNING id INTO v_id;

  RETURN jsonb_build_object('ok', true, 'hold_id', v_id, 'tenant_id', v_tenant);
END;
$$;

-- Admit: consume hold first, then enforce tenant on remaining seats+holds (no bypass)
CREATE OR REPLACE FUNCTION public.interview_admit(
  p_user_id UUID, p_idempotency_key TEXT, p_credits INTEGER, p_feature TEXT,
  p_daily_limit INTEGER, p_weekly_limit INTEGER, p_max_global INTEGER, p_payload JSONB DEFAULT '{}'::jsonb
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_seat public.interview_live_seats%ROWTYPE;
  v_waiter public.interview_waitlist%ROWTYPE;
  v_day_count INTEGER; v_week_count INTEGER; v_active INTEGER; v_max INTEGER; v_ceiling INTEGER;
  v_sub RECORD; v_credit_result JSONB; v_seat_id UUID; v_position INTEGER; v_payload JSONB;
  v_day_start TIMESTAMPTZ := public.interview_admission_ist_day_start();
  v_week_start TIMESTAMPTZ := public.interview_admission_ist_week_start();
  v_tenant UUID;
  v_tenant_max INTEGER;
  v_tenant_active INTEGER;
  v_holds INTEGER;
  v_priority INTEGER;
  v_scheduled_id UUID;
  v_hold_ok BOOLEAN := false;
  v_plan_id TEXT;
  v_wait_secs INTEGER;
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) < 8 THEN
    RETURN jsonb_build_object('status', 'error', 'error', 'invalid_idempotency_key');
  END IF;
  IF random() < 0.05 THEN PERFORM public.interview_admission_cleanup(); END IF;

  IF p_max_global IS NOT NULL AND p_max_global >= 0 THEN v_ceiling := p_max_global;
  ELSE SELECT value_int INTO v_ceiling FROM public.interview_admission_config WHERE key = 'max_global_live'; v_ceiling := COALESCE(v_ceiling, 20); END IF;
  v_max := public.interview_admission_effective_max(v_ceiling);
  v_wait_secs := public.interview_admission_config_int('max_wait_seconds', 600);

  v_tenant := public.interview_admission_resolve_tenant(p_user_id);
  v_tenant_max := public.interview_admission_tenant_max(v_tenant);
  v_plan_id := COALESCE(p_payload->>'plan_id', 'free');
  v_priority := public.interview_admission_plan_priority(v_plan_id);
  BEGIN
    v_scheduled_id := NULLIF(p_payload->>'scheduled_interview_id', '')::UUID;
  EXCEPTION WHEN OTHERS THEN
    v_scheduled_id := NULL;
  END;
  IF v_scheduled_id IS NOT NULL OR COALESCE((p_payload->>'is_scheduled')::boolean, false) THEN
    v_priority := v_priority + 50;
  END IF;

  SELECT * INTO v_seat FROM public.interview_live_seats WHERE idempotency_key = p_idempotency_key FOR UPDATE;

  IF v_seat.id IS NOT NULL AND v_seat.released_at IS NULL THEN
    UPDATE public.interview_live_seats SET last_heartbeat_at = v_now, tenant_id = COALESCE(tenant_id, v_tenant) WHERE id = v_seat.id;
    RETURN jsonb_build_object('status','admitted','seat_id',v_seat.id,'interview_id',v_seat.interview_id,'idempotency_key',p_idempotency_key,'credits_consumed',v_seat.credits_consumed,'reused',true,'effective_max',v_max);
  END IF;

  IF v_seat.id IS NOT NULL AND v_seat.released_at IS NOT NULL AND v_seat.counts_toward_fair_use = false THEN
    NULL;
  ELSIF v_seat.id IS NOT NULL AND v_seat.released_at IS NOT NULL THEN
    v_active := public.interview_admission_active_seat_count();
    v_holds := public.interview_admission_reserved_holds_now();
    IF v_active + v_holds >= v_max THEN
      v_payload := COALESCE(p_payload,'{}'::jsonb) || jsonb_build_object('credits',0,'feature',COALESCE(v_seat.feature,p_feature));
      INSERT INTO public.interview_waitlist (user_id, tenant_id, idempotency_key, payload, status, last_heartbeat_at, priority)
      VALUES (p_user_id, v_tenant, p_idempotency_key, v_payload, 'waiting', v_now, v_priority)
      ON CONFLICT (idempotency_key) DO UPDATE SET status='waiting', payload=EXCLUDED.payload, last_heartbeat_at=v_now, updated_at=v_now, promoted_seat_id=NULL, priority=EXCLUDED.priority, tenant_id=EXCLUDED.tenant_id
      RETURNING * INTO v_waiter;
      v_position := public.interview_waitlist_position(v_waiter.id);
      RETURN jsonb_build_object('status','queued','waitlist_id',v_waiter.id,'position',v_position,'idempotency_key',p_idempotency_key,'priority',v_priority,'effective_max',v_max);
    END IF;
    UPDATE public.interview_live_seats SET released_at=NULL, last_heartbeat_at=v_now, tenant_id=COALESCE(tenant_id,v_tenant) WHERE id=v_seat.id RETURNING * INTO v_seat;
    RETURN jsonb_build_object('status','admitted','seat_id',v_seat.id,'interview_id',v_seat.interview_id,'idempotency_key',p_idempotency_key,'credits_consumed',v_seat.credits_consumed,'reactivated',true,'effective_max',v_max);
  END IF;

  SELECT * INTO v_waiter FROM public.interview_waitlist WHERE idempotency_key = p_idempotency_key FOR UPDATE;

  IF v_waiter.id IS NOT NULL AND v_waiter.status = 'promoted' AND v_waiter.promoted_seat_id IS NOT NULL THEN
    SELECT * INTO v_seat FROM public.interview_live_seats WHERE id = v_waiter.promoted_seat_id;
    IF v_seat.id IS NOT NULL AND v_seat.released_at IS NULL THEN
      UPDATE public.interview_live_seats SET last_heartbeat_at = v_now WHERE id = v_seat.id;
      RETURN jsonb_build_object('status','admitted','seat_id',v_seat.id,'interview_id',v_seat.interview_id,'idempotency_key',p_idempotency_key,'credits_consumed',v_seat.credits_consumed,'promoted',true,'effective_max',v_max);
    END IF;
  END IF;

  IF v_waiter.id IS NOT NULL AND v_waiter.status = 'waiting' THEN
    IF v_waiter.created_at <= v_now - make_interval(secs => v_wait_secs) THEN
      UPDATE public.interview_waitlist SET status='expired', updated_at=v_now WHERE id=v_waiter.id;
      RETURN jsonb_build_object('status','queue_expired','error','Waitlist time limit reached. Try again later.','idempotency_key',p_idempotency_key);
    END IF;
    UPDATE public.interview_waitlist SET last_heartbeat_at=v_now, payload=COALESCE(p_payload, payload), updated_at=v_now, priority=GREATEST(priority, v_priority), tenant_id=COALESCE(tenant_id, v_tenant) WHERE id=v_waiter.id;
    v_position := public.interview_waitlist_position(v_waiter.id);
    RETURN jsonb_build_object('status','queued','waitlist_id',v_waiter.id,'position',v_position,'idempotency_key',p_idempotency_key,'waited_seconds', EXTRACT(EPOCH FROM (v_now - v_waiter.created_at))::INT,'priority',v_priority,'effective_max',v_max);
  END IF;

  IF v_waiter.id IS NOT NULL AND v_waiter.status = 'expired' THEN
    RETURN jsonb_build_object('status','queue_expired','error','Waitlist time limit reached. Try again later.','idempotency_key',p_idempotency_key);
  END IF;

  v_day_count := public.interview_admission_fair_use_count(p_user_id, v_day_start);
  v_week_count := public.interview_admission_fair_use_count(p_user_id, v_week_start);

  IF p_daily_limit > 0 AND v_day_count >= p_daily_limit THEN
    RETURN jsonb_build_object('status','fair_use_exceeded','scope','daily','used',v_day_count,'limit',p_daily_limit,'resets_at', v_day_start + interval '1 day');
  END IF;
  IF p_weekly_limit > 0 AND v_week_count >= p_weekly_limit THEN
    RETURN jsonb_build_object('status','fair_use_exceeded','scope','weekly','used',v_week_count,'limit',p_weekly_limit,'resets_at', v_week_start + interval '1 week');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.interview_live_seats
    WHERE user_id=p_user_id AND released_at IS NULL AND last_heartbeat_at > v_now - interval '90 seconds' AND idempotency_key <> p_idempotency_key
  ) THEN
    SELECT * INTO v_seat FROM public.interview_live_seats WHERE user_id=p_user_id AND released_at IS NULL ORDER BY created_at DESC LIMIT 1;
    RETURN jsonb_build_object('status','already_in_session','seat_id',v_seat.id,'interview_id',v_seat.interview_id,'idempotency_key',v_seat.idempotency_key);
  END IF;

  SELECT * INTO v_sub FROM public.subscriptions WHERE user_id=p_user_id AND status='active' ORDER BY created_at DESC LIMIT 1;
  IF v_sub IS NULL THEN RETURN jsonb_build_object('status','quota_exhausted','error','No active subscription found'); END IF;
  IF p_credits > 0 AND v_sub.credits_remaining < p_credits AND COALESCE(v_sub.overage_rate_paise,0) <= 0 THEN
    RETURN jsonb_build_object('status','quota_exhausted','credits_remaining',v_sub.credits_remaining,'credits_required',p_credits);
  END IF;

  -- Consume hold first so it stops counting toward tenant before we re-check
  IF v_scheduled_id IS NOT NULL THEN
    v_hold_ok := COALESCE((public.interview_capacity_hold_consume(v_scheduled_id, p_user_id)->>'consumed')::boolean, false);
  END IF;

  v_tenant_active := public.interview_admission_tenant_active(v_tenant);
  IF v_tenant_active >= v_tenant_max THEN
    RETURN jsonb_build_object(
      'status','tenant_at_capacity',
      'error','Your organization has reached its concurrent interview limit. Try again shortly.',
      'tenant_id',v_tenant,'active',v_tenant_active,'limit',v_tenant_max
    );
  END IF;

  v_active := public.interview_admission_active_seat_count();
  v_holds := public.interview_admission_reserved_holds_now();
  v_payload := COALESCE(p_payload,'{}'::jsonb) || jsonb_build_object('credits',p_credits,'feature',p_feature);

  IF NOT v_hold_ok AND (v_active + v_holds) >= v_max THEN
    IF v_waiter.id IS NOT NULL THEN
      UPDATE public.interview_waitlist SET status='waiting', payload=v_payload, last_heartbeat_at=v_now, updated_at=v_now, promoted_seat_id=NULL, priority=v_priority, tenant_id=v_tenant WHERE id=v_waiter.id RETURNING * INTO v_waiter;
    ELSE
      INSERT INTO public.interview_waitlist (user_id, tenant_id, idempotency_key, payload, status, last_heartbeat_at, priority)
      VALUES (p_user_id, v_tenant, p_idempotency_key, v_payload, 'waiting', v_now, v_priority)
      ON CONFLICT (idempotency_key) DO UPDATE SET status='waiting', payload=EXCLUDED.payload, last_heartbeat_at=v_now, updated_at=v_now, promoted_seat_id=NULL, priority=EXCLUDED.priority, tenant_id=EXCLUDED.tenant_id
      RETURNING * INTO v_waiter;
    END IF;
    v_position := public.interview_waitlist_position(v_waiter.id);
    RETURN jsonb_build_object('status','queued','waitlist_id',v_waiter.id,'position',v_position,'idempotency_key',p_idempotency_key,'max_global',v_max,'active',v_active,'holds',v_holds,'priority',v_priority,'effective_max',v_max);
  END IF;

  IF p_credits > 0 AND NOT (
    v_seat.id IS NOT NULL AND v_seat.credits_consumed > 0 AND v_seat.counts_toward_fair_use = true
  ) THEN
    v_credit_result := public.consume_credits(p_user_id,'consume',p_feature,p_credits,p_idempotency_key,'interview_admission');
    IF COALESCE((v_credit_result->>'success')::boolean,false) IS NOT TRUE THEN
      RETURN jsonb_build_object('status','quota_exhausted','error',COALESCE(v_credit_result->>'error','credit_consume_failed'),'credits',v_credit_result);
    END IF;
  END IF;

  IF v_seat.id IS NOT NULL THEN
    UPDATE public.interview_live_seats SET released_at=NULL, last_heartbeat_at=v_now, tenant_id=COALESCE(tenant_id,v_tenant),
      credits_consumed=CASE WHEN credits_consumed>0 AND counts_toward_fair_use THEN credits_consumed ELSE p_credits END,
      feature=COALESCE(p_feature, feature),
      counts_toward_fair_use = true
     WHERE id=v_seat.id RETURNING * INTO v_seat;
    v_seat_id := v_seat.id;
  ELSE
    INSERT INTO public.interview_live_seats (
      user_id, tenant_id, idempotency_key, credits_consumed, feature, last_heartbeat_at, counts_toward_fair_use
    ) VALUES (
      p_user_id, v_tenant, p_idempotency_key, COALESCE(p_credits,0), p_feature, v_now, true
    ) RETURNING id INTO v_seat_id;
  END IF;

  IF v_waiter.id IS NOT NULL THEN
    UPDATE public.interview_waitlist SET status='promoted', promoted_seat_id=v_seat_id, updated_at=v_now, last_heartbeat_at=v_now WHERE id=v_waiter.id;
  END IF;

  RETURN jsonb_build_object(
    'status','admitted','seat_id',v_seat_id,'interview_id',NULL,'idempotency_key',p_idempotency_key,
    'credits_consumed',p_credits,'credits',v_credit_result,
    'daily_used', v_day_count + 1, 'weekly_used', v_week_count + 1,
    'tenant_id',v_tenant,'hold_consumed',v_hold_ok,'effective_max',v_max,'priority',v_priority
  );
END;
$$;

-- Recruiter human-room concurrency helper (separate from AI live seats)
INSERT INTO public.interview_admission_config (key, value_int) VALUES
  ('max_recruiter_rooms_per_tenant', 10),
  ('max_lsrw_attempts_per_hour', 30)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.recruiter_room_admit(
  p_recruiter_id UUID,
  p_max INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant UUID;
  v_max INTEGER;
  v_active INTEGER;
BEGIN
  IF p_recruiter_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'missing_recruiter');
  END IF;
  v_tenant := public.interview_admission_resolve_tenant(p_recruiter_id);
  IF p_max IS NOT NULL AND p_max >= 0 THEN
    v_max := p_max;
  ELSE
    v_max := public.interview_admission_config_int('max_recruiter_rooms_per_tenant', 10);
  END IF;

  -- Count human/recruiter rooms only (exclude technical AI-live interviews)
  SELECT count(*)::INTEGER INTO v_active
  FROM public.interviews i
  JOIN public.user_profiles up ON up.id = i.recruiter_id
  WHERE up.tenant_id = v_tenant
    AND i.status = 'in_progress'
    AND i.scheduled_at > now() - interval '6 hours'
    AND COALESCE(i.interview_type, '') IN ('mixed', 'behavioral', 'hr', 'screening');

  IF COALESCE(v_active, 0) >= v_max THEN
    RETURN jsonb_build_object(
      'ok', false,
      'status', 'tenant_at_capacity',
      'active', v_active,
      'limit', v_max,
      'tenant_id', v_tenant
    );
  END IF;

  RETURN jsonb_build_object('ok', true, 'active', COALESCE(v_active, 0), 'limit', v_max, 'tenant_id', v_tenant);
END;
$$;

-- Status: expire waitlist past max_wait_seconds
CREATE OR REPLACE FUNCTION public.interview_admission_status(
  p_user_id UUID,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seat public.interview_live_seats%ROWTYPE;
  v_waiter public.interview_waitlist%ROWTYPE;
  v_position INTEGER;
  v_now TIMESTAMPTZ := clock_timestamp();
  v_wait_secs INTEGER;
  v_eff INTEGER;
  v_ceiling INTEGER;
  v_tenant UUID;
BEGIN
  v_wait_secs := public.interview_admission_config_int('max_wait_seconds', 600);
  SELECT value_int INTO v_ceiling FROM public.interview_admission_config WHERE key = 'max_global_live';
  v_eff := public.interview_admission_effective_max(COALESCE(v_ceiling, 20));
  v_tenant := public.interview_admission_resolve_tenant(p_user_id);

  SELECT * INTO v_seat
  FROM public.interview_live_seats
  WHERE user_id = p_user_id
    AND idempotency_key = p_idempotency_key
    AND released_at IS NULL
  LIMIT 1;

  IF v_seat.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'admitted',
      'seat_id', v_seat.id,
      'interview_id', v_seat.interview_id,
      'idempotency_key', p_idempotency_key,
      'effective_max', v_eff,
      'tenant_id', v_seat.tenant_id
    );
  END IF;

  SELECT * INTO v_waiter
  FROM public.interview_waitlist
  WHERE user_id = p_user_id AND idempotency_key = p_idempotency_key
  ORDER BY created_at DESC LIMIT 1;

  IF v_waiter.id IS NULL THEN
    RETURN jsonb_build_object('status', 'none', 'effective_max', v_eff);
  END IF;

  IF v_waiter.status = 'waiting' AND v_waiter.created_at <= v_now - make_interval(secs => v_wait_secs) THEN
    UPDATE public.interview_waitlist SET status = 'expired', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object(
      'status', 'queue_expired',
      'error', 'Waitlist time limit reached. Try again later.',
      'idempotency_key', p_idempotency_key,
      'effective_max', v_eff
    );
  END IF;

  IF v_waiter.status = 'promoted' AND v_waiter.promoted_seat_id IS NOT NULL THEN
    SELECT * INTO v_seat FROM public.interview_live_seats
    WHERE id = v_waiter.promoted_seat_id AND released_at IS NULL;
    IF v_seat.id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'status', 'admitted',
        'seat_id', v_seat.id,
        'interview_id', v_seat.interview_id,
        'idempotency_key', p_idempotency_key,
        'promoted', true,
        'effective_max', v_eff,
        'priority', v_waiter.priority
      );
    END IF;
  END IF;

  IF v_waiter.status = 'waiting' THEN
    v_position := public.interview_waitlist_position(v_waiter.id);
    RETURN jsonb_build_object(
      'status', 'queued',
      'waitlist_id', v_waiter.id,
      'position', v_position,
      'priority', v_waiter.priority,
      'tenant_at_capacity',
        public.interview_admission_tenant_active(COALESCE(v_waiter.tenant_id, v_tenant))
          >= public.interview_admission_tenant_max(COALESCE(v_waiter.tenant_id, v_tenant)),
      'idempotency_key', p_idempotency_key,
      'waited_seconds', EXTRACT(EPOCH FROM (v_now - v_waiter.created_at))::INT,
      'effective_max', v_eff
    );
  END IF;

  IF v_waiter.status = 'expired' THEN
    RETURN jsonb_build_object(
      'status', 'queue_expired',
      'error', 'Waitlist time limit reached. Try again later.',
      'idempotency_key', p_idempotency_key,
      'effective_max', v_eff
    );
  END IF;

  RETURN jsonb_build_object('status', v_waiter.status, 'idempotency_key', p_idempotency_key, 'effective_max', v_eff);
END;
$$;

-- Refund ledger: credits_consumed stays >= 0; amount in metadata
CREATE OR REPLACE FUNCTION public.refund_admission_credits(
  p_user_id UUID,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_usage public.credit_usage%ROWTYPE;
  v_sub RECORD;
  v_credits INTEGER;
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) < 8 THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_idempotency_key');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.credit_usage
    WHERE user_id = p_user_id
      AND reference_id = p_idempotency_key
      AND reference_type = 'interview_admission_refund'
  ) THEN
    RETURN jsonb_build_object('success', true, 'already_refunded', true);
  END IF;

  SELECT * INTO v_usage
  FROM public.credit_usage
  WHERE user_id = p_user_id
    AND reference_id = p_idempotency_key
    AND reference_type = 'interview_admission'
    AND credits_consumed > 0
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_usage.id IS NULL THEN
    UPDATE public.interview_live_seats
       SET counts_toward_fair_use = false,
           released_at = COALESCE(released_at, now())
     WHERE user_id = p_user_id AND idempotency_key = p_idempotency_key;
    RETURN jsonb_build_object('success', true, 'credits_refunded', 0, 'reason', 'no_charge_found');
  END IF;

  v_credits := v_usage.credits_consumed;

  SELECT * INTO v_sub FROM public.subscriptions WHERE id = v_usage.subscription_id FOR UPDATE;
  IF v_sub.id IS NULL THEN
    SELECT * INTO v_sub FROM public.subscriptions
    WHERE user_id = p_user_id AND status = 'active'
    ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  END IF;
  IF v_sub.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'No subscription to refund');
  END IF;

  UPDATE public.subscriptions
  SET credits_remaining = credits_remaining + v_credits,
      credits_used = GREATEST(credits_used - v_credits, 0),
      updated_at = now()
  WHERE id = v_sub.id;

  INSERT INTO public.credit_usage (
    user_id, subscription_id, tenant_id, action_type, feature,
    credits_consumed, credits_used, is_overage, overage_amount_paise,
    reference_id, reference_type, metadata
  ) VALUES (
    p_user_id, v_sub.id, v_sub.tenant_id, 'refund', COALESCE(v_usage.feature, 'interview_admission'),
    0, 0, false, 0,
    p_idempotency_key, 'interview_admission_refund',
    jsonb_build_object('original_usage_id', v_usage.id, 'credits_refunded', v_credits)
  );

  UPDATE public.interview_live_seats
     SET counts_toward_fair_use = false,
         released_at = COALESCE(released_at, now())
   WHERE user_id = p_user_id AND idempotency_key = p_idempotency_key;

  RETURN jsonb_build_object(
    'success', true,
    'credits_refunded', v_credits,
    'credits_remaining', v_sub.credits_remaining + v_credits
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.interview_admission_tenant_active(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_capacity_hold_create(UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admit(UUID, TEXT, INTEGER, TEXT, INTEGER, INTEGER, INTEGER, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.recruiter_room_admit(UUID, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_status(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_admission_credits(UUID, TEXT) TO service_role;
