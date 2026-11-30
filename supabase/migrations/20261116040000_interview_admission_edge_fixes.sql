-- Edge fixes: fair-use only counts attached interviews; promote creates interview;
-- status enforces 10m SLA; cleanup refunds unconfirmed charged seats; refund ledger safe.

ALTER TABLE public.interview_live_seats
  ADD COLUMN IF NOT EXISTS counts_toward_fair_use BOOLEAN NOT NULL DEFAULT true;

-- Orphan / refunded seats must not burn fair-use
UPDATE public.interview_live_seats
   SET counts_toward_fair_use = false
 WHERE interview_id IS NULL AND released_at IS NOT NULL;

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

  -- Ledger-safe: credits_consumed stays >= 0; amount lives in metadata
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

CREATE OR REPLACE FUNCTION public.interview_admission_fair_use_count(
  p_user_id UUID, p_since TIMESTAMPTZ
)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::INTEGER
  FROM public.interview_live_seats
  WHERE user_id = p_user_id
    AND created_at >= p_since
    AND counts_toward_fair_use = true
    AND interview_id IS NOT NULL;
$$;

-- Promote: re-check entitlement, create seat + interview from payload, attach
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
    RETURN jsonb_build_object('promoted', false, 'reason', 'fair_use_exceeded', 'scope', 'daily', 'user_id', v_waiter.user_id);
  END IF;
  IF v_weekly_limit > 0 AND v_week_count >= v_weekly_limit THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'fair_use_exceeded', 'scope', 'weekly', 'user_id', v_waiter.user_id);
  END IF;

  SELECT * INTO v_sub FROM public.subscriptions
  WHERE user_id = v_waiter.user_id AND status = 'active'
  ORDER BY created_at DESC LIMIT 1;

  IF v_sub IS NULL THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'quota_exhausted', 'user_id', v_waiter.user_id);
  END IF;

  IF v_credits > 0 AND v_sub.credits_remaining < v_credits AND COALESCE(v_sub.overage_rate_paise, 0) <= 0 THEN
    UPDATE public.interview_waitlist SET status = 'cancelled', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'quota_exhausted', 'user_id', v_waiter.user_id);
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

  INSERT INTO public.interviews (
    candidate_id, role, company, department, interview_type, status,
    scheduled_at, duration_minutes, question_count
  ) VALUES (
    v_candidate, v_role, v_company, NULL, 'technical', 'in_progress',
    v_now, v_duration, v_questions
  ) RETURNING id INTO v_interview_id;

  INSERT INTO public.interview_live_seats (
    user_id, interview_id, idempotency_key, credits_consumed, feature,
    last_heartbeat_at, counts_toward_fair_use
  ) VALUES (
    v_waiter.user_id, v_interview_id, v_waiter.idempotency_key, v_credits, v_feature,
    v_now, true
  )
  ON CONFLICT (idempotency_key) DO UPDATE
    SET last_heartbeat_at = v_now, released_at = NULL,
        interview_id = COALESCE(public.interview_live_seats.interview_id, EXCLUDED.interview_id),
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
    'credits', v_credit_result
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
  v_max INTEGER;
  v_promoted INTEGER := 0;
  v_result JSONB;
  r RECORD;
BEGIN
  UPDATE public.interview_live_seats
     SET released_at = now()
   WHERE released_at IS NULL
     AND last_heartbeat_at <= now() - interval '90 seconds';
  GET DIAGNOSTICS v_seats = ROW_COUNT;

  -- Charged seats with no interview that are released or heartbeat-stale → refund
  FOR r IN
    SELECT user_id, idempotency_key
    FROM public.interview_live_seats
    WHERE interview_id IS NULL
      AND credits_consumed > 0
      AND (
        released_at IS NOT NULL
        OR last_heartbeat_at <= now() - interval '90 seconds'
      )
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
    'refunded_orphans', v_orphans,
    'promoted', v_promoted
  );
END;
$$;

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
BEGIN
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
      'idempotency_key', p_idempotency_key
    );
  END IF;

  SELECT * INTO v_waiter
  FROM public.interview_waitlist
  WHERE user_id = p_user_id AND idempotency_key = p_idempotency_key
  ORDER BY created_at DESC LIMIT 1;

  IF v_waiter.id IS NULL THEN
    RETURN jsonb_build_object('status', 'none');
  END IF;

  IF v_waiter.status = 'waiting' AND v_waiter.created_at <= v_now - interval '10 minutes' THEN
    UPDATE public.interview_waitlist SET status = 'expired', updated_at = v_now WHERE id = v_waiter.id;
    RETURN jsonb_build_object(
      'status', 'queue_expired',
      'error', 'Waitlist time limit reached. Try again later.',
      'idempotency_key', p_idempotency_key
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
        'promoted', true
      );
    END IF;
  END IF;

  IF v_waiter.status = 'waiting' THEN
    v_position := public.interview_waitlist_position(v_waiter.id);
    RETURN jsonb_build_object(
      'status', 'queued',
      'waitlist_id', v_waiter.id,
      'position', v_position,
      'idempotency_key', p_idempotency_key,
      'waited_seconds', EXTRACT(EPOCH FROM (v_now - v_waiter.created_at))::INT
    );
  END IF;

  IF v_waiter.status = 'expired' THEN
    RETURN jsonb_build_object(
      'status', 'queue_expired',
      'error', 'Waitlist time limit reached. Try again later.',
      'idempotency_key', p_idempotency_key
    );
  END IF;

  RETURN jsonb_build_object('status', v_waiter.status, 'idempotency_key', p_idempotency_key);
END;
$$;

-- Patch admit fair-use counts (only attached interviews)
CREATE OR REPLACE FUNCTION public.interview_admit(
  p_user_id UUID, p_idempotency_key TEXT, p_credits INTEGER, p_feature TEXT,
  p_daily_limit INTEGER, p_weekly_limit INTEGER, p_max_global INTEGER, p_payload JSONB DEFAULT '{}'::jsonb
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

  IF v_seat.id IS NOT NULL AND v_seat.released_at IS NOT NULL AND v_seat.counts_toward_fair_use = false THEN
    -- Previously refunded key: allow a fresh admit by clearing the old row identity conflict via new insert path
    NULL;
  ELSIF v_seat.id IS NOT NULL AND v_seat.released_at IS NOT NULL THEN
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

  -- Charge unless reactivating a seat that was already charged and not refunded
  IF p_credits > 0 AND NOT (
    v_seat.id IS NOT NULL AND v_seat.credits_consumed > 0 AND v_seat.counts_toward_fair_use = true
  ) THEN
    v_credit_result := public.consume_credits(p_user_id,'consume',p_feature,p_credits,p_idempotency_key,'interview_admission');
    IF COALESCE((v_credit_result->>'success')::boolean,false) IS NOT TRUE THEN
      RETURN jsonb_build_object('status','quota_exhausted','error',COALESCE(v_credit_result->>'error','credit_consume_failed'),'credits',v_credit_result);
    END IF;
  END IF;

  IF v_seat.id IS NOT NULL THEN
    UPDATE public.interview_live_seats SET released_at=NULL, last_heartbeat_at=v_now,
      credits_consumed=CASE WHEN credits_consumed>0 AND counts_toward_fair_use THEN credits_consumed ELSE p_credits END,
      feature=COALESCE(p_feature, feature),
      counts_toward_fair_use = true
     WHERE id=v_seat.id RETURNING * INTO v_seat;
    v_seat_id := v_seat.id;
  ELSE
    INSERT INTO public.interview_live_seats (
      user_id, idempotency_key, credits_consumed, feature, last_heartbeat_at, counts_toward_fair_use
    ) VALUES (
      p_user_id, p_idempotency_key, COALESCE(p_credits,0), p_feature, v_now, true
    ) RETURNING id INTO v_seat_id;
  END IF;

  IF v_waiter.id IS NOT NULL THEN
    UPDATE public.interview_waitlist SET status='promoted', promoted_seat_id=v_seat_id, updated_at=v_now, last_heartbeat_at=v_now WHERE id=v_waiter.id;
  END IF;

  RETURN jsonb_build_object('status','admitted','seat_id',v_seat_id,'interview_id',NULL,'idempotency_key',p_idempotency_key,'credits_consumed',p_credits,'credits',v_credit_result,'daily_used',v_day_count,'weekly_used',v_week_count);
END;
$$;

-- Mark attach as counting toward fair-use
CREATE OR REPLACE FUNCTION public.interview_attach_interview(
  p_user_id UUID, p_idempotency_key TEXT, p_interview_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seat public.interview_live_seats%ROWTYPE;
BEGIN
  UPDATE public.interview_live_seats
     SET interview_id = p_interview_id,
         last_heartbeat_at = now(),
         counts_toward_fair_use = true
   WHERE user_id = p_user_id
     AND idempotency_key = p_idempotency_key
     AND released_at IS NULL
  RETURNING * INTO v_seat;

  IF v_seat.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'seat_not_found');
  END IF;
  RETURN jsonb_build_object('ok', true, 'seat_id', v_seat.id, 'interview_id', p_interview_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.interview_admission_fair_use_count(UUID, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_admission_credits(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_promote_one(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_cleanup() TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_status(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admit(UUID, TEXT, INTEGER, TEXT, INTEGER, INTEGER, INTEGER, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_attach_interview(UUID, TEXT, UUID) TO service_role;

-- Deduplicate active subscriptions: keep newest per user
WITH ranked AS (
  SELECT id, user_id,
         ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC) AS rn
  FROM public.subscriptions
  WHERE status = 'active'
)
UPDATE public.subscriptions s
   SET status = 'cancelled', cancelled_at = now(), updated_at = now()
  FROM ranked r
 WHERE s.id = r.id AND r.rn > 1;
