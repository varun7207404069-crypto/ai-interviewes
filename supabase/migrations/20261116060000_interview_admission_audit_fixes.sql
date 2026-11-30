-- Admission audit fixes: leave/promote ceiling, hold-before-tenant, hold lock,
-- heartbeat enterprise fields, configurable SLA/autoscale/promote batch, daily_used+1.

INSERT INTO public.interview_admission_config (key, value_int) VALUES
  ('max_wait_seconds', 600),
  ('autoscale_window_seconds', 300),
  ('max_promote_per_cleanup', 20),
  ('max_holds_per_tenant', 10)
ON CONFLICT (key) DO NOTHING;

-- One reserved hold per interview
CREATE UNIQUE INDEX IF NOT EXISTS uq_capacity_holds_interview_reserved
  ON public.interview_capacity_holds (interview_id)
  WHERE status = 'reserved' AND interview_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.interview_admission_config_int(p_key TEXT, p_default INTEGER)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT value_int FROM public.interview_admission_config WHERE key = p_key),
    p_default
  );
$$;

CREATE OR REPLACE FUNCTION public.interview_admission_effective_max(p_ceiling INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ceiling INTEGER := GREATEST(0, COALESCE(p_ceiling, 20));
  v_min INTEGER;
  v_enabled INTEGER;
  v_weight INTEGER;
  v_eff INTEGER;
  v_window INTEGER;
BEGIN
  IF v_ceiling = 0 THEN
    RETURN 0;
  END IF;

  v_min := public.interview_admission_config_int('min_global_live', 5);
  v_enabled := public.interview_admission_config_int('autoscale_enabled', 1);
  IF v_enabled = 0 THEN
    RETURN v_ceiling;
  END IF;

  v_window := GREATEST(60, public.interview_admission_config_int('autoscale_window_seconds', 300));

  SELECT COALESCE(SUM(weight), 0)::INTEGER INTO v_weight
  FROM public.interview_admission_signals
  WHERE created_at > now() - make_interval(secs => v_window)
    AND signal IN ('rate_limit', 'timeout', 'provider_error');

  IF v_weight >= 5 THEN
    v_eff := GREATEST(v_min, (v_ceiling * 40) / 100);
  ELSIF v_weight >= 2 THEN
    v_eff := GREATEST(v_min, (v_ceiling * 70) / 100);
  ELSE
    v_eff := v_ceiling;
  END IF;
  RETURN LEAST(v_ceiling, v_eff);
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
BEGIN
  IF p_interview_id IS NULL OR p_user_id IS NULL OR p_starts_at IS NULL OR p_ends_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'missing_params');
  END IF;
  IF p_ends_at <= p_starts_at THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_window');
  END IF;

  -- Serialize create/replace for this interview
  PERFORM pg_advisory_xact_lock(hashtext('interview_hold:' || p_interview_id::text));

  v_tenant := public.interview_admission_resolve_tenant(p_user_id);
  v_budget := public.interview_admission_config_int('max_holds_per_tenant', 10);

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

CREATE OR REPLACE FUNCTION public.interview_heartbeat(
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
  v_tenant UUID;
  v_ceiling INTEGER;
  v_eff INTEGER;
  v_wait_secs INTEGER;
BEGIN
  IF random() < 0.1 THEN
    PERFORM public.interview_admission_cleanup();
  END IF;

  v_tenant := public.interview_admission_resolve_tenant(p_user_id);
  SELECT value_int INTO v_ceiling FROM public.interview_admission_config WHERE key = 'max_global_live';
  v_eff := public.interview_admission_effective_max(COALESCE(v_ceiling, 20));
  v_wait_secs := public.interview_admission_config_int('max_wait_seconds', 600);

  UPDATE public.interview_live_seats
     SET last_heartbeat_at = now(),
         tenant_id = COALESCE(tenant_id, v_tenant)
   WHERE user_id = p_user_id
     AND idempotency_key = p_idempotency_key
     AND released_at IS NULL
  RETURNING * INTO v_seat;

  IF v_seat.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'admitted',
      'seat_id', v_seat.id,
      'interview_id', v_seat.interview_id,
      'idempotency_key', p_idempotency_key,
      'tenant_id', v_seat.tenant_id,
      'effective_max', v_eff
    );
  END IF;

  UPDATE public.interview_waitlist
     SET last_heartbeat_at = now(), updated_at = now(),
         tenant_id = COALESCE(tenant_id, v_tenant)
   WHERE user_id = p_user_id
     AND idempotency_key = p_idempotency_key
     AND status IN ('waiting', 'promoted')
  RETURNING * INTO v_waiter;

  IF v_waiter.id IS NULL THEN
    RETURN jsonb_build_object('status', 'none', 'effective_max', v_eff);
  END IF;

  IF v_waiter.status = 'promoted' AND v_waiter.promoted_seat_id IS NOT NULL THEN
    SELECT * INTO v_seat FROM public.interview_live_seats WHERE id = v_waiter.promoted_seat_id;
    IF v_seat.id IS NOT NULL AND v_seat.released_at IS NULL THEN
      UPDATE public.interview_live_seats SET last_heartbeat_at = now() WHERE id = v_seat.id;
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

  IF v_waiter.status = 'waiting' AND v_waiter.created_at <= now() - make_interval(secs => v_wait_secs) THEN
    UPDATE public.interview_waitlist SET status = 'expired', updated_at = now() WHERE id = v_waiter.id;
    RETURN jsonb_build_object(
      'status', 'queue_expired',
      'error', 'Waitlist time limit reached. Try again later.',
      'idempotency_key', p_idempotency_key,
      'effective_max', v_eff
    );
  END IF;

  -- Soft signal while waiting if tenant is already at cap
  IF public.interview_admission_tenant_active(COALESCE(v_waiter.tenant_id, v_tenant))
       >= public.interview_admission_tenant_max(COALESCE(v_waiter.tenant_id, v_tenant)) THEN
    v_position := public.interview_waitlist_position(v_waiter.id);
    RETURN jsonb_build_object(
      'status', 'queued',
      'waitlist_id', v_waiter.id,
      'position', v_position,
      'priority', v_waiter.priority,
      'tenant_at_capacity', true,
      'eta_seconds', GREATEST(30, v_position * 90),
      'idempotency_key', p_idempotency_key,
      'effective_max', v_eff
    );
  END IF;

  v_position := public.interview_waitlist_position(v_waiter.id);
  RETURN jsonb_build_object(
    'status', 'queued',
    'waitlist_id', v_waiter.id,
    'position', v_position,
    'priority', v_waiter.priority,
    'eta_seconds', GREATEST(30, v_position * 90),
    'idempotency_key', p_idempotency_key,
    'effective_max', v_eff
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.interview_admission_cleanup()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seats INTEGER := 0;
  v_waiters INTEGER := 0;
  v_sla INTEGER := 0;
  v_orphans INTEGER := 0;
  v_holds INTEGER := 0;
  v_max INTEGER;
  v_promoted INTEGER := 0;
  v_result JSONB;
  v_wait_secs INTEGER;
  v_promote_cap INTEGER;
  r RECORD;
BEGIN
  v_wait_secs := public.interview_admission_config_int('max_wait_seconds', 600);
  v_promote_cap := GREATEST(1, public.interview_admission_config_int('max_promote_per_cleanup', 20));

  UPDATE public.interview_live_seats
     SET released_at = now()
   WHERE released_at IS NULL
     AND last_heartbeat_at <= now() - interval '90 seconds';
  GET DIAGNOSTICS v_seats = ROW_COUNT;

  FOR r IN
    SELECT user_id, idempotency_key
    FROM public.interview_live_seats
    WHERE interview_id IS NULL
      AND credits_consumed > 0
      AND (released_at IS NOT NULL OR last_heartbeat_at <= now() - interval '90 seconds')
  LOOP
    PERFORM public.refund_admission_credits(r.user_id, r.idempotency_key);
    v_orphans := v_orphans + 1;
  END LOOP;

  UPDATE public.interview_waitlist
     SET status = 'expired', updated_at = now()
   WHERE status = 'waiting'
     AND last_heartbeat_at <= now() - interval '90 seconds';
  GET DIAGNOSTICS v_waiters = ROW_COUNT;

  UPDATE public.interview_waitlist
     SET status = 'expired', updated_at = now()
   WHERE status = 'waiting'
     AND created_at <= now() - make_interval(secs => v_wait_secs);
  GET DIAGNOSTICS v_sla = ROW_COUNT;

  UPDATE public.interview_capacity_holds
     SET status = 'expired', updated_at = now()
   WHERE status = 'reserved' AND ends_at < now();
  GET DIAGNOSTICS v_holds = ROW_COUNT;

  SELECT value_int INTO v_max FROM public.interview_admission_config WHERE key = 'max_global_live';
  v_max := public.interview_admission_effective_max(COALESCE(v_max, 20));

  LOOP
    v_result := public.interview_admission_promote_one(v_max);
    EXIT WHEN COALESCE((v_result->>'promoted')::boolean, false) IS NOT TRUE;
    v_promoted := v_promoted + 1;
    EXIT WHEN v_promoted >= v_promote_cap;
  END LOOP;

  RETURN jsonb_build_object(
    'released_stale_seats', v_seats,
    'expired_waiters', v_waiters,
    'expired_sla', v_sla,
    'refunded_orphans', v_orphans,
    'expired_holds', v_holds,
    'promoted', v_promoted,
    'effective_max', v_max
  );
END;
$$;

-- Admit: consume hold before tenant cap; daily_used/weekly_used include this admit; configurable wait SLA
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

  -- Consume scheduled hold BEFORE tenant cap so booked slots are not hard-blocked
  IF v_scheduled_id IS NOT NULL THEN
    v_hold_ok := COALESCE((public.interview_capacity_hold_consume(v_scheduled_id, p_user_id)->>'consumed')::boolean, false);
  END IF;

  v_tenant_active := public.interview_admission_tenant_active(v_tenant);
  IF v_tenant_active >= v_tenant_max AND NOT v_hold_ok THEN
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

GRANT EXECUTE ON FUNCTION public.interview_admission_config_int(TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_effective_max(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_capacity_hold_create(UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_leave(UUID, TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_heartbeat(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_cleanup() TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admit(UUID, TEXT, INTEGER, TEXT, INTEGER, INTEGER, INTEGER, JSONB) TO service_role;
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

CREATE OR REPLACE FUNCTION public.interview_admission_promote_one(p_max_global INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_waiter public.interview_waitlist%ROWTYPE;
  v_credits INTEGER;
  v_feature TEXT;
  v_daily_limit INTEGER;
  v_weekly_limit INTEGER;
  v_day_count INTEGER;
  v_week_count INTEGER;
  v_sub RECORD;
  v_credit_result JSONB;
  v_seat_id UUID;
  v_interview_id UUID;
  v_active INTEGER;
  v_now TIMESTAMPTZ := clock_timestamp();
  v_role TEXT;
  v_company TEXT;
  v_duration INTEGER;
  v_questions INTEGER;
  v_candidate UUID;
  v_tenant UUID;
  v_eff_max INTEGER;
  v_holds INTEGER;
  v_wait_secs INTEGER;
BEGIN
  v_wait_secs := public.interview_admission_config_int('max_wait_seconds', 600);
  v_eff_max := public.interview_admission_effective_max(GREATEST(0, COALESCE(p_max_global, 20)));
  v_holds := public.interview_admission_reserved_holds_now();
  v_active := public.interview_admission_active_seat_count();
  IF v_active + v_holds >= v_eff_max THEN
    RETURN jsonb_build_object('promoted', false, 'reason', 'at_capacity');
  END IF;

  SELECT * INTO v_waiter
  FROM public.interview_waitlist w
  WHERE w.status = 'waiting'
    AND w.last_heartbeat_at > v_now - interval '90 seconds'
    AND w.created_at > v_now - make_interval(secs => v_wait_secs)
    AND public.interview_admission_tenant_active(
          COALESCE(w.tenant_id, public.interview_admission_resolve_tenant(w.user_id))
        ) < public.interview_admission_tenant_max(
          COALESCE(w.tenant_id, public.interview_admission_resolve_tenant(w.user_id))
        )
  ORDER BY w.priority DESC, w.created_at ASC
  FOR UPDATE OF w SKIP LOCKED
  LIMIT 1;

  IF v_waiter.id IS NULL THEN
    RETURN jsonb_build_object('promoted', false, 'reason', 'empty');
  END IF;

  v_tenant := COALESCE(v_waiter.tenant_id, public.interview_admission_resolve_tenant(v_waiter.user_id));

  IF EXISTS (
    SELECT 1 FROM public.interview_live_seats
    WHERE user_id = v_waiter.user_id AND released_at IS NULL
      AND last_heartbeat_at > v_now - interval '90 seconds'
  ) THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'user_has_seat');
  END IF;

  v_credits := COALESCE((v_waiter.payload->>'credits')::INTEGER, 0);
  v_feature := COALESCE(v_waiter.payload->>'feature', 'mockInterview30');
  v_daily_limit := COALESCE((v_waiter.payload->>'daily_limit')::INTEGER, 2);
  v_weekly_limit := COALESCE((v_waiter.payload->>'weekly_limit')::INTEGER, 5);
  v_role := COALESCE(v_waiter.payload->>'role', 'General Interview');
  v_company := COALESCE(v_waiter.payload->>'company', 'Unknown');
  v_duration := COALESCE((v_waiter.payload->>'durationMinutes')::INTEGER, 30);
  v_questions := COALESCE((v_waiter.payload->>'questionCount')::INTEGER, 8);
  BEGIN
    v_candidate := NULLIF(v_waiter.payload->>'candidateId', '')::UUID;
  EXCEPTION WHEN OTHERS THEN
    v_candidate := NULL;
  END;

  v_day_count := public.interview_admission_fair_use_count(v_waiter.user_id, public.interview_admission_ist_day_start());
  v_week_count := public.interview_admission_fair_use_count(v_waiter.user_id, public.interview_admission_ist_week_start());

  IF v_daily_limit > 0 AND v_day_count >= v_daily_limit THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'fair_use_exceeded', 'scope', 'daily');
  END IF;
  IF v_weekly_limit > 0 AND v_week_count >= v_weekly_limit THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'fair_use_exceeded', 'scope', 'weekly');
  END IF;

  SELECT * INTO v_sub FROM public.subscriptions
  WHERE user_id = v_waiter.user_id AND status = 'active'
  ORDER BY created_at DESC LIMIT 1;
  IF v_sub IS NULL THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'quota_exhausted');
  END IF;
  IF v_credits > 0 AND v_sub.credits_remaining < v_credits AND COALESCE(v_sub.overage_rate_paise, 0) <= 0 THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'quota_exhausted');
  END IF;

  IF v_credits > 0 THEN
    v_credit_result := public.consume_credits(
      v_waiter.user_id, 'consume', v_feature, v_credits,
      v_waiter.idempotency_key, 'interview_admission'
    );
    IF COALESCE((v_credit_result->>'success')::boolean, false) IS NOT TRUE THEN
      UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
      RETURN jsonb_build_object('promoted', false, 'reason', 'quota_exhausted');
    END IF;
  END IF;

  INSERT INTO public.interviews (
    candidate_id, role, company, department, interview_type, status,
    scheduled_at, duration_minutes, question_count
  ) VALUES (
    v_candidate, v_role, v_company, NULL, 'technical', 'in_progress',
    v_now, v_duration, v_questions
  ) RETURNING id INTO v_interview_id;

  INSERT INTO public.interview_live_seats (
    user_id, tenant_id, interview_id, idempotency_key, credits_consumed, feature,
    last_heartbeat_at, counts_toward_fair_use
  ) VALUES (
    v_waiter.user_id, v_tenant, v_interview_id, v_waiter.idempotency_key, v_credits, v_feature,
    v_now, true
  )
  ON CONFLICT (idempotency_key) DO UPDATE
    SET last_heartbeat_at = v_now, released_at = NULL,
        interview_id = COALESCE(public.interview_live_seats.interview_id, EXCLUDED.interview_id),
        tenant_id = COALESCE(public.interview_live_seats.tenant_id, EXCLUDED.tenant_id),
        counts_toward_fair_use = true
  RETURNING id INTO v_seat_id;

  UPDATE public.interview_waitlist
     SET status = 'promoted', promoted_seat_id = v_seat_id, updated_at = v_now, last_heartbeat_at = v_now
   WHERE id = v_waiter.id;

  RETURN jsonb_build_object(
    'promoted', true,
    'user_id', v_waiter.user_id,
    'idempotency_key', v_waiter.idempotency_key,
    'seat_id', v_seat_id,
    'interview_id', v_interview_id,
    'priority', v_waiter.priority
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.interview_admission_status(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_promote_one(INTEGER) TO service_role;

