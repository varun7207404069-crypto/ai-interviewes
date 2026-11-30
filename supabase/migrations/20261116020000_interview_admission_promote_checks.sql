-- Re-check fair-use and entitlement when promoting a waiter (airline-standby style).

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
    AND created_at >= date_trunc('day', v_now);

  SELECT count(*)::INTEGER INTO v_week_count
  FROM public.interview_live_seats
  WHERE user_id = v_waiter.user_id
    AND created_at >= date_trunc('week', v_now);

  IF v_daily_limit > 0 AND v_day_count >= v_daily_limit THEN
    UPDATE public.interview_waitlist
       SET status = 'cancelled', updated_at = v_now
     WHERE id = v_waiter.id;
    RETURN jsonb_build_object(
      'promoted', false, 'reason', 'fair_use_exceeded', 'scope', 'daily',
      'used', v_day_count, 'limit', v_daily_limit, 'user_id', v_waiter.user_id
    );
  END IF;

  IF v_weekly_limit > 0 AND v_week_count >= v_weekly_limit THEN
    UPDATE public.interview_waitlist
       SET status = 'cancelled', updated_at = v_now
     WHERE id = v_waiter.id;
    RETURN jsonb_build_object(
      'promoted', false, 'reason', 'fair_use_exceeded', 'scope', 'weekly',
      'used', v_week_count, 'limit', v_weekly_limit, 'user_id', v_waiter.user_id
    );
  END IF;

  SELECT * INTO v_sub
  FROM public.subscriptions
  WHERE user_id = v_waiter.user_id AND status = 'active'
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_sub IS NULL THEN
    UPDATE public.interview_waitlist
       SET status = 'cancelled', updated_at = v_now
     WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'quota_exhausted', 'user_id', v_waiter.user_id);
  END IF;

  IF v_credits > 0
     AND v_sub.credits_remaining < v_credits
     AND COALESCE(v_sub.overage_rate_paise, 0) <= 0 THEN
    UPDATE public.interview_waitlist
       SET status = 'cancelled', updated_at = v_now
     WHERE id = v_waiter.id;
    RETURN jsonb_build_object(
      'promoted', false, 'reason', 'quota_exhausted',
      'credits_remaining', v_sub.credits_remaining,
      'credits_required', v_credits,
      'user_id', v_waiter.user_id
    );
  END IF;

  IF v_credits > 0 THEN
    v_credit_result := public.consume_credits(
      v_waiter.user_id, 'consume', v_feature, v_credits,
      v_waiter.idempotency_key, 'interview_admission'
    );
    IF COALESCE((v_credit_result->>'success')::boolean, false) IS NOT TRUE THEN
      UPDATE public.interview_waitlist
         SET status = 'cancelled', updated_at = v_now
       WHERE id = v_waiter.id;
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
