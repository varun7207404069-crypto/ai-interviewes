-- Hardening: already_in_session, IST fair-use windows, 10-minute waitlist SLA.

CREATE OR REPLACE FUNCTION public.interview_admission_ist_day_start()
RETURNS TIMESTAMPTZ
LANGUAGE sql
STABLE
AS $$
  SELECT (date_trunc('day', timezone('Asia/Kolkata', now())) AT TIME ZONE 'Asia/Kolkata');
$$;

CREATE OR REPLACE FUNCTION public.interview_admission_ist_week_start()
RETURNS TIMESTAMPTZ
LANGUAGE sql
STABLE
AS $$
  -- Postgres week starts Monday; evaluated in IST wall time.
  SELECT (date_trunc('week', timezone('Asia/Kolkata', now())) AT TIME ZONE 'Asia/Kolkata');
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
  v_max INTEGER;
  v_promoted INTEGER := 0;
  v_result JSONB;
BEGIN
  UPDATE public.interview_live_seats
     SET released_at = now()
   WHERE released_at IS NULL
     AND last_heartbeat_at <= now() - interval '90 seconds';
  GET DIAGNOSTICS v_seats = ROW_COUNT;

  UPDATE public.interview_waitlist
     SET status = 'expired', updated_at = now()
   WHERE status = 'waiting'
     AND last_heartbeat_at <= now() - interval '90 seconds';
  GET DIAGNOSTICS v_waiters = ROW_COUNT;

  -- Max wait SLA: 10 minutes from enqueue
  UPDATE public.interview_waitlist
     SET status = 'expired', updated_at = now()
   WHERE status = 'waiting'
     AND created_at <= now() - interval '10 minutes';
  GET DIAGNOSTICS v_sla = ROW_COUNT;

  SELECT value_int INTO v_max FROM public.interview_admission_config WHERE key = 'max_global_live';
  v_max := COALESCE(v_max, 20);

  LOOP
    v_result := public.interview_admission_promote_one(v_max);
    EXIT WHEN COALESCE((v_result->>'promoted')::boolean, false) IS NOT TRUE;
    v_promoted := v_promoted + 1;
    EXIT WHEN v_promoted >= 20;
  END LOOP;

  RETURN jsonb_build_object(
    'released_stale_seats', v_seats,
    'expired_waiters', v_waiters,
    'expired_sla', v_sla,
    'promoted', v_promoted
  );
END;
$$;

-- Patch promote_one fair-use windows to IST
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
  v_active INTEGER;
  v_now TIMESTAMPTZ := clock_timestamp();
BEGIN
  v_active := public.interview_admission_active_seat_count();
  IF v_active >= p_max_global THEN
    RETURN jsonb_build_object('promoted', false, 'reason', 'at_capacity');
  END IF;

  SELECT * INTO v_waiter
  FROM public.interview_waitlist
  WHERE status = 'waiting'
    AND last_heartbeat_at > v_now - interval '90 seconds'
    AND created_at > v_now - interval '10 minutes'
  ORDER BY created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF v_waiter.id IS NULL THEN
    RETURN jsonb_build_object('promoted', false, 'reason', 'empty');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.interview_live_seats
    WHERE user_id = v_waiter.user_id AND released_at IS NULL
      AND last_heartbeat_at > v_now - interval '90 seconds'
  ) THEN
    UPDATE public.interview_waitlist
       SET status = 'cancelled', updated_at = v_now
     WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'user_has_seat');
  END IF;

  v_credits := COALESCE((v_waiter.payload->>'credits')::INTEGER, 0);
  v_feature := COALESCE(v_waiter.payload->>'feature', 'mockInterview30');
  v_daily_limit := COALESCE((v_waiter.payload->>'daily_limit')::INTEGER, 2);
  v_weekly_limit := COALESCE((v_waiter.payload->>'weekly_limit')::INTEGER, 5);

  SELECT count(*)::INTEGER INTO v_day_count
  FROM public.interview_live_seats
  WHERE user_id = v_waiter.user_id
    AND created_at >= public.interview_admission_ist_day_start();

  SELECT count(*)::INTEGER INTO v_week_count
  FROM public.interview_live_seats
  WHERE user_id = v_waiter.user_id
    AND created_at >= public.interview_admission_ist_week_start();

  IF v_daily_limit > 0 AND v_day_count >= v_daily_limit THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'fair_use_exceeded', 'scope', 'daily', 'used', v_day_count, 'limit', v_daily_limit, 'user_id', v_waiter.user_id);
  END IF;

  IF v_weekly_limit > 0 AND v_week_count >= v_weekly_limit THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'fair_use_exceeded', 'scope', 'weekly', 'used', v_week_count, 'limit', v_weekly_limit, 'user_id', v_waiter.user_id);
  END IF;

  SELECT * INTO v_sub
  FROM public.subscriptions
  WHERE user_id = v_waiter.user_id AND status = 'active'
  ORDER BY created_at DESC LIMIT 1;

  IF v_sub IS NULL THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'quota_exhausted', 'user_id', v_waiter.user_id);
  END IF;

  IF v_credits > 0 AND v_sub.credits_remaining < v_credits AND COALESCE(v_sub.overage_rate_paise, 0) <= 0 THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'quota_exhausted', 'credits_remaining', v_sub.credits_remaining, 'credits_required', v_credits, 'user_id', v_waiter.user_id);
  END IF;

  IF v_credits > 0 THEN
    v_credit_result := public.consume_credits(
      v_waiter.user_id, 'consume', v_feature, v_credits,
      v_waiter.idempotency_key, 'interview_admission'
    );
    IF COALESCE((v_credit_result->>'success')::boolean, false) IS NOT TRUE THEN
      UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
      RETURN jsonb_build_object('promoted', false, 'reason', 'quota_exhausted', 'user_id', v_waiter.user_id);
    END IF;
  END IF;

  INSERT INTO public.interview_live_seats (
    user_id, idempotency_key, credits_consumed, feature, last_heartbeat_at
  ) VALUES (
    v_waiter.user_id, v_waiter.idempotency_key, v_credits, v_feature, v_now
  )
  ON CONFLICT (idempotency_key) DO UPDATE
    SET last_heartbeat_at = v_now, released_at = NULL
  RETURNING id INTO v_seat_id;

  UPDATE public.interview_waitlist
     SET status = 'promoted', promoted_seat_id = v_seat_id, updated_at = v_now, last_heartbeat_at = v_now
   WHERE id = v_waiter.id;

  RETURN jsonb_build_object(
    'promoted', true,
    'user_id', v_waiter.user_id,
    'idempotency_key', v_waiter.idempotency_key,
    'seat_id', v_seat_id,
    'credits', v_credit_result
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.interview_admission_ist_day_start() TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_ist_week_start() TO service_role;

-- Canonical admit() after hardening (already_in_session, IST windows, queue SLA)

CREATE OR REPLACE FUNCTION public.interview_admit(p_user_id uuid, p_idempotency_key text, p_credits integer, p_feature text, p_daily_limit integer, p_weekly_limit integer, p_max_global integer, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_seat public.interview_live_seats%ROWTYPE;
  v_waiter public.interview_waitlist%ROWTYPE;
  v_day_count INTEGER; v_week_count INTEGER; v_active INTEGER; v_max INTEGER;
  v_sub RECORD; v_credit_result JSONB; v_seat_id UUID; v_position INTEGER; v_payload JSONB;
  v_day_start TIMESTAMPTZ := public.interview_admission_ist_day_start();
  v_week_start TIMESTAMPTZ := public.interview_admission_ist_week_start();
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) < 8 THEN
    RETURN jsonb_build_object('status', 'error', 'error', 'invalid_idempotency_key');
  END IF;
  IF random() < 0.05 THEN PERFORM public.interview_admission_cleanup(); END IF;

  IF p_max_global IS NOT NULL AND p_max_global >= 0 THEN v_max := p_max_global;
  ELSE SELECT value_int INTO v_max FROM public.interview_admission_config WHERE key = 'max_global_live'; v_max := COALESCE(v_max, 20); END IF;

  SELECT * INTO v_seat FROM public.interview_live_seats WHERE idempotency_key = p_idempotency_key FOR UPDATE;

  IF v_seat.id IS NOT NULL AND v_seat.released_at IS NULL THEN
    UPDATE public.interview_live_seats SET last_heartbeat_at = v_now WHERE id = v_seat.id;
    RETURN jsonb_build_object('status','admitted','seat_id',v_seat.id,'interview_id',v_seat.interview_id,'idempotency_key',p_idempotency_key,'credits_consumed',v_seat.credits_consumed,'reused',true);
  END IF;

  IF v_seat.id IS NOT NULL AND v_seat.released_at IS NOT NULL THEN
    v_active := public.interview_admission_active_seat_count();
    IF v_active >= v_max THEN
      v_payload := COALESCE(p_payload,'{}'::jsonb) || jsonb_build_object('credits',0,'feature',COALESCE(v_seat.feature,p_feature));
      INSERT INTO public.interview_waitlist (user_id, idempotency_key, payload, status, last_heartbeat_at)
      VALUES (p_user_id, p_idempotency_key, v_payload, 'waiting', v_now)
      ON CONFLICT (idempotency_key) DO UPDATE SET status='waiting', payload=EXCLUDED.payload, last_heartbeat_at=v_now, updated_at=v_now, promoted_seat_id=NULL
      RETURNING * INTO v_waiter;
      v_position := public.interview_waitlist_position(v_waiter.id);
      RETURN jsonb_build_object('status','queued','waitlist_id',v_waiter.id,'position',v_position,'idempotency_key',p_idempotency_key);
    END IF;
    UPDATE public.interview_live_seats SET released_at=NULL, last_heartbeat_at=v_now WHERE id=v_seat.id RETURNING * INTO v_seat;
    RETURN jsonb_build_object('status','admitted','seat_id',v_seat.id,'interview_id',v_seat.interview_id,'idempotency_key',p_idempotency_key,'credits_consumed',v_seat.credits_consumed,'reactivated',true);
  END IF;

  SELECT * INTO v_waiter FROM public.interview_waitlist WHERE idempotency_key = p_idempotency_key FOR UPDATE;

  IF v_waiter.id IS NOT NULL AND v_waiter.status = 'promoted' AND v_waiter.promoted_seat_id IS NOT NULL THEN
    SELECT * INTO v_seat FROM public.interview_live_seats WHERE id = v_waiter.promoted_seat_id;
    IF v_seat.id IS NOT NULL AND v_seat.released_at IS NULL THEN
      UPDATE public.interview_live_seats SET last_heartbeat_at = v_now WHERE id = v_seat.id;
      RETURN jsonb_build_object('status','admitted','seat_id',v_seat.id,'interview_id',v_seat.interview_id,'idempotency_key',p_idempotency_key,'credits_consumed',v_seat.credits_consumed,'promoted',true);
    END IF;
  END IF;

  IF v_waiter.id IS NOT NULL AND v_waiter.status = 'waiting' THEN
    IF v_waiter.created_at <= v_now - interval '10 minutes' THEN
      UPDATE public.interview_waitlist SET status='expired', updated_at=v_now WHERE id=v_waiter.id;
      RETURN jsonb_build_object('status','queue_expired','error','Waitlist time limit reached. Try again later.','idempotency_key',p_idempotency_key);
    END IF;
    UPDATE public.interview_waitlist SET last_heartbeat_at=v_now, payload=COALESCE(p_payload, payload), updated_at=v_now WHERE id=v_waiter.id;
    v_position := public.interview_waitlist_position(v_waiter.id);
    RETURN jsonb_build_object('status','queued','waitlist_id',v_waiter.id,'position',v_position,'idempotency_key',p_idempotency_key,'waited_seconds', EXTRACT(EPOCH FROM (v_now - v_waiter.created_at))::INT);
  END IF;

  SELECT count(*)::INTEGER INTO v_day_count FROM public.interview_live_seats WHERE user_id=p_user_id AND created_at >= v_day_start;
  SELECT count(*)::INTEGER INTO v_week_count FROM public.interview_live_seats WHERE user_id=p_user_id AND created_at >= v_week_start;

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

  v_active := public.interview_admission_active_seat_count();
  v_payload := COALESCE(p_payload,'{}'::jsonb) || jsonb_build_object('credits',p_credits,'feature',p_feature);

  IF v_active >= v_max THEN
    IF v_waiter.id IS NOT NULL THEN
      UPDATE public.interview_waitlist SET status='waiting', payload=v_payload, last_heartbeat_at=v_now, updated_at=v_now, promoted_seat_id=NULL WHERE id=v_waiter.id RETURNING * INTO v_waiter;
    ELSE
      INSERT INTO public.interview_waitlist (user_id, idempotency_key, payload, status, last_heartbeat_at)
      VALUES (p_user_id, p_idempotency_key, v_payload, 'waiting', v_now)
      ON CONFLICT (idempotency_key) DO UPDATE SET status='waiting', payload=EXCLUDED.payload, last_heartbeat_at=v_now, updated_at=v_now, promoted_seat_id=NULL
      RETURNING * INTO v_waiter;
    END IF;
    v_position := public.interview_waitlist_position(v_waiter.id);
    RETURN jsonb_build_object('status','queued','waitlist_id',v_waiter.id,'position',v_position,'idempotency_key',p_idempotency_key,'max_global',v_max,'active',v_active);
  END IF;

  IF p_credits > 0 AND (v_seat.id IS NULL OR v_seat.credits_consumed = 0) THEN
    v_credit_result := public.consume_credits(p_user_id,'consume',p_feature,p_credits,p_idempotency_key,'interview_admission');
    IF COALESCE((v_credit_result->>'success')::boolean,false) IS NOT TRUE THEN
      RETURN jsonb_build_object('status','quota_exhausted','error',COALESCE(v_credit_result->>'error','credit_consume_failed'),'credits',v_credit_result);
    END IF;
  END IF;

  IF v_seat.id IS NOT NULL THEN
    UPDATE public.interview_live_seats SET released_at=NULL, last_heartbeat_at=v_now,
      credits_consumed=CASE WHEN credits_consumed>0 THEN credits_consumed ELSE p_credits END,
      feature=COALESCE(p_feature, feature) WHERE id=v_seat.id RETURNING * INTO v_seat;
    v_seat_id := v_seat.id;
  ELSE
    INSERT INTO public.interview_live_seats (user_id, idempotency_key, credits_consumed, feature, last_heartbeat_at)
    VALUES (p_user_id, p_idempotency_key, COALESCE(p_credits,0), p_feature, v_now) RETURNING id INTO v_seat_id;
  END IF;

  IF v_waiter.id IS NOT NULL THEN
    UPDATE public.interview_waitlist SET status='promoted', promoted_seat_id=v_seat_id, updated_at=v_now, last_heartbeat_at=v_now WHERE id=v_waiter.id;
  END IF;

  RETURN jsonb_build_object('status','admitted','seat_id',v_seat_id,'interview_id',NULL,'idempotency_key',p_idempotency_key,'credits_consumed',p_credits,'credits',v_credit_result,'daily_used',v_day_count+1,'weekly_used',v_week_count+1);
END;
$function$


REVOKE ALL ON FUNCTION public.interview_admit(UUID, TEXT, INTEGER, TEXT, INTEGER, INTEGER, INTEGER, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.interview_admit(UUID, TEXT, INTEGER, TEXT, INTEGER, INTEGER, INTEGER, JSONB) TO service_role;

