-- Interview admission gate (v1): live seats, FIFO waitlist, fair-use counters.
-- Service-role RPCs only (same pattern as shared security state).

CREATE TABLE IF NOT EXISTS public.interview_admission_config (
  key TEXT PRIMARY KEY,
  value_int INTEGER NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.interview_admission_config ENABLE ROW LEVEL SECURITY;

INSERT INTO public.interview_admission_config (key, value_int)
VALUES ('max_global_live', 20)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.interview_live_seats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  interview_id UUID REFERENCES public.interviews(id) ON DELETE SET NULL,
  idempotency_key TEXT NOT NULL,
  credits_consumed INTEGER NOT NULL DEFAULT 0,
  feature TEXT,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  released_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT interview_live_seats_idempotency_key_unique UNIQUE (idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_interview_live_seats_active
  ON public.interview_live_seats (created_at)
  WHERE released_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_interview_live_seats_user_active
  ON public.interview_live_seats (user_id)
  WHERE released_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_interview_live_seats_user_created
  ON public.interview_live_seats (user_id, created_at);
ALTER TABLE public.interview_live_seats ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.interview_waitlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'promoted', 'cancelled', 'expired')),
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  promoted_seat_id UUID REFERENCES public.interview_live_seats(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT interview_waitlist_idempotency_key_unique UNIQUE (idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_interview_waitlist_waiting
  ON public.interview_waitlist (created_at)
  WHERE status = 'waiting';
CREATE INDEX IF NOT EXISTS idx_interview_waitlist_user
  ON public.interview_waitlist (user_id, status);
ALTER TABLE public.interview_waitlist ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.interview_admission_config, public.interview_live_seats, public.interview_waitlist
  FROM anon, authenticated;
GRANT ALL ON public.interview_admission_config, public.interview_live_seats, public.interview_waitlist
  TO service_role;

-- ── Helpers ──────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.interview_admission_active_seat_count()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::INTEGER
  FROM public.interview_live_seats
  WHERE released_at IS NULL
    AND last_heartbeat_at > now() - interval '90 seconds';
$$;

CREATE OR REPLACE FUNCTION public.interview_waitlist_position(p_id UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::INTEGER
  FROM public.interview_waitlist w
  WHERE w.status = 'waiting'
    AND w.last_heartbeat_at > now() - interval '90 seconds'
    AND w.created_at <= (SELECT created_at FROM public.interview_waitlist WHERE id = p_id);
$$;

CREATE OR REPLACE FUNCTION public.interview_admission_set_config(p_key TEXT, p_value INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.interview_admission_config (key, value_int, updated_at)
  VALUES (p_key, p_value, now())
  ON CONFLICT (key) DO UPDATE
    SET value_int = EXCLUDED.value_int, updated_at = now();
  RETURN jsonb_build_object('ok', true, 'key', p_key, 'value_int', p_value);
END;
$$;

-- Promote oldest fresh waiter into a seat (caller must hold advisory/row locks as needed).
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
  v_credit_result JSONB;
  v_seat_id UUID;
  v_active INTEGER;
BEGIN
  v_active := public.interview_admission_active_seat_count();
  IF v_active >= p_max_global THEN
    RETURN jsonb_build_object('promoted', false, 'reason', 'at_capacity');
  END IF;

  SELECT * INTO v_waiter
  FROM public.interview_waitlist
  WHERE status = 'waiting'
    AND last_heartbeat_at > now() - interval '90 seconds'
  ORDER BY created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF v_waiter.id IS NULL THEN
    RETURN jsonb_build_object('promoted', false, 'reason', 'empty');
  END IF;

  -- Skip promote if user already holds an active seat
  IF EXISTS (
    SELECT 1 FROM public.interview_live_seats
    WHERE user_id = v_waiter.user_id AND released_at IS NULL
      AND last_heartbeat_at > now() - interval '90 seconds'
  ) THEN
    UPDATE public.interview_waitlist
       SET status = 'cancelled', updated_at = now()
     WHERE id = v_waiter.id;
    RETURN jsonb_build_object('promoted', false, 'reason', 'user_has_seat');
  END IF;

  v_credits := COALESCE((v_waiter.payload->>'credits')::INTEGER, 0);
  v_feature := COALESCE(v_waiter.payload->>'feature', 'mockInterview30');

  IF v_credits > 0 THEN
    v_credit_result := public.consume_credits(
      v_waiter.user_id, 'consume', v_feature, v_credits,
      v_waiter.idempotency_key, 'interview_admission'
    );
    IF COALESCE((v_credit_result->>'success')::boolean, false) IS NOT TRUE THEN
      UPDATE public.interview_waitlist
         SET status = 'cancelled', updated_at = now()
       WHERE id = v_waiter.id;
      RETURN jsonb_build_object('promoted', false, 'reason', 'quota_exhausted', 'user_id', v_waiter.user_id);
    END IF;
  END IF;

  INSERT INTO public.interview_live_seats (
    user_id, idempotency_key, credits_consumed, feature, last_heartbeat_at
  ) VALUES (
    v_waiter.user_id, v_waiter.idempotency_key, v_credits, v_feature, now()
  )
  ON CONFLICT (idempotency_key) DO UPDATE
    SET last_heartbeat_at = now(), released_at = NULL
  RETURNING id INTO v_seat_id;

  UPDATE public.interview_waitlist
     SET status = 'promoted', promoted_seat_id = v_seat_id, updated_at = now(), last_heartbeat_at = now()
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

CREATE OR REPLACE FUNCTION public.interview_admission_cleanup()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seats INTEGER := 0;
  v_waiters INTEGER := 0;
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
    'promoted', v_promoted
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.interview_admit(
  p_user_id UUID,
  p_idempotency_key TEXT,
  p_credits INTEGER,
  p_feature TEXT,
  p_daily_limit INTEGER,
  p_weekly_limit INTEGER,
  p_max_global INTEGER,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_seat public.interview_live_seats%ROWTYPE;
  v_waiter public.interview_waitlist%ROWTYPE;
  v_day_count INTEGER;
  v_week_count INTEGER;
  v_active INTEGER;
  v_max INTEGER;
  v_sub RECORD;
  v_credit_result JSONB;
  v_seat_id UUID;
  v_position INTEGER;
  v_payload JSONB;
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) < 8 THEN
    RETURN jsonb_build_object('status', 'error', 'error', 'invalid_idempotency_key');
  END IF;

  -- Opportunistic cleanup
  IF random() < 0.05 THEN
    PERFORM public.interview_admission_cleanup();
  END IF;

  -- p_max_global from the API wins (including 0 for “closed”); otherwise DB config.
  IF p_max_global IS NOT NULL AND p_max_global >= 0 THEN
    v_max := p_max_global;
  ELSE
    SELECT value_int INTO v_max FROM public.interview_admission_config WHERE key = 'max_global_live';
    v_max := COALESCE(v_max, 20);
  END IF;

  -- Idempotent: already holding this seat
  SELECT * INTO v_seat
  FROM public.interview_live_seats
  WHERE idempotency_key = p_idempotency_key
  FOR UPDATE;

  IF v_seat.id IS NOT NULL AND v_seat.released_at IS NULL THEN
    UPDATE public.interview_live_seats SET last_heartbeat_at = v_now WHERE id = v_seat.id;
    RETURN jsonb_build_object(
      'status', 'admitted',
      'seat_id', v_seat.id,
      'interview_id', v_seat.interview_id,
      'idempotency_key', p_idempotency_key,
      'credits_consumed', v_seat.credits_consumed,
      'reused', true
    );
  END IF;

  -- Same key previously released: reactivate without a new fair-use hit or second charge
  IF v_seat.id IS NOT NULL AND v_seat.released_at IS NOT NULL THEN
    v_active := public.interview_admission_active_seat_count();
    IF v_active >= v_max THEN
      v_payload := COALESCE(p_payload, '{}'::jsonb)
        || jsonb_build_object('credits', 0, 'feature', COALESCE(v_seat.feature, p_feature));
      INSERT INTO public.interview_waitlist (user_id, idempotency_key, payload, status, last_heartbeat_at)
      VALUES (p_user_id, p_idempotency_key, v_payload, 'waiting', v_now)
      ON CONFLICT (idempotency_key) DO UPDATE
        SET status = 'waiting', payload = EXCLUDED.payload, last_heartbeat_at = v_now, updated_at = v_now,
            promoted_seat_id = NULL
      RETURNING * INTO v_waiter;
      v_position := public.interview_waitlist_position(v_waiter.id);
      RETURN jsonb_build_object(
        'status', 'queued',
        'waitlist_id', v_waiter.id,
        'position', v_position,
        'eta_seconds', GREATEST(30, v_position * 90),
        'idempotency_key', p_idempotency_key
      );
    END IF;

    UPDATE public.interview_live_seats
       SET released_at = NULL, last_heartbeat_at = v_now
     WHERE id = v_seat.id
    RETURNING * INTO v_seat;

    RETURN jsonb_build_object(
      'status', 'admitted',
      'seat_id', v_seat.id,
      'interview_id', v_seat.interview_id,
      'idempotency_key', p_idempotency_key,
      'credits_consumed', v_seat.credits_consumed,
      'reactivated', true
    );
  END IF;

  -- Already waiting / recently promoted for this key
  SELECT * INTO v_waiter
  FROM public.interview_waitlist
  WHERE idempotency_key = p_idempotency_key
  FOR UPDATE;

  IF v_waiter.id IS NOT NULL AND v_waiter.status = 'promoted' AND v_waiter.promoted_seat_id IS NOT NULL THEN
    SELECT * INTO v_seat FROM public.interview_live_seats WHERE id = v_waiter.promoted_seat_id;
    IF v_seat.id IS NOT NULL AND v_seat.released_at IS NULL THEN
      UPDATE public.interview_live_seats SET last_heartbeat_at = v_now WHERE id = v_seat.id;
      RETURN jsonb_build_object(
        'status', 'admitted',
        'seat_id', v_seat.id,
        'interview_id', v_seat.interview_id,
        'idempotency_key', p_idempotency_key,
        'credits_consumed', v_seat.credits_consumed,
        'promoted', true
      );
    END IF;
  END IF;

  IF v_waiter.id IS NOT NULL AND v_waiter.status = 'waiting' THEN
    UPDATE public.interview_waitlist
       SET last_heartbeat_at = v_now, payload = COALESCE(p_payload, payload), updated_at = v_now
     WHERE id = v_waiter.id;
    v_position := public.interview_waitlist_position(v_waiter.id);
    RETURN jsonb_build_object(
      'status', 'queued',
      'waitlist_id', v_waiter.id,
      'position', v_position,
      'eta_seconds', GREATEST(30, v_position * 90),
      'idempotency_key', p_idempotency_key
    );
  END IF;

  -- Fair-use: count starts (seat rows created) in day / week windows
  SELECT count(*)::INTEGER INTO v_day_count
  FROM public.interview_live_seats
  WHERE user_id = p_user_id
    AND created_at >= date_trunc('day', v_now);

  SELECT count(*)::INTEGER INTO v_week_count
  FROM public.interview_live_seats
  WHERE user_id = p_user_id
    AND created_at >= date_trunc('week', v_now);

  IF p_daily_limit > 0 AND v_day_count >= p_daily_limit THEN
    RETURN jsonb_build_object(
      'status', 'fair_use_exceeded',
      'scope', 'daily',
      'used', v_day_count,
      'limit', p_daily_limit,
      'resets_at', (date_trunc('day', v_now) + interval '1 day')
    );
  END IF;
  IF p_weekly_limit > 0 AND v_week_count >= p_weekly_limit THEN
    RETURN jsonb_build_object(
      'status', 'fair_use_exceeded',
      'scope', 'weekly',
      'used', v_week_count,
      'limit', p_weekly_limit,
      'resets_at', (date_trunc('week', v_now) + interval '1 week')
    );
  END IF;

  -- One live seat per user
  IF EXISTS (
    SELECT 1 FROM public.interview_live_seats
    WHERE user_id = p_user_id
      AND released_at IS NULL
      AND last_heartbeat_at > v_now - interval '90 seconds'
      AND idempotency_key <> p_idempotency_key
  ) THEN
    SELECT * INTO v_seat FROM public.interview_live_seats
    WHERE user_id = p_user_id AND released_at IS NULL
    ORDER BY created_at DESC LIMIT 1;
    RETURN jsonb_build_object(
      'status', 'admitted',
      'seat_id', v_seat.id,
      'interview_id', v_seat.interview_id,
      'idempotency_key', v_seat.idempotency_key,
      'existing_session', true
    );
  END IF;

  -- Entitlement / credits (hard block when no overage allowed)
  SELECT * INTO v_sub
  FROM public.subscriptions
  WHERE user_id = p_user_id AND status = 'active'
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_sub IS NULL THEN
    RETURN jsonb_build_object('status', 'quota_exhausted', 'error', 'No active subscription found');
  END IF;

  IF p_credits > 0
     AND v_sub.credits_remaining < p_credits
     AND COALESCE(v_sub.overage_rate_paise, 0) <= 0 THEN
    RETURN jsonb_build_object(
      'status', 'quota_exhausted',
      'credits_remaining', v_sub.credits_remaining,
      'credits_required', p_credits
    );
  END IF;

  v_active := public.interview_admission_active_seat_count();
  v_payload := COALESCE(p_payload, '{}'::jsonb)
    || jsonb_build_object('credits', p_credits, 'feature', p_feature);

  IF v_active >= v_max THEN
    IF v_waiter.id IS NOT NULL THEN
      UPDATE public.interview_waitlist
         SET status = 'waiting', payload = v_payload, last_heartbeat_at = v_now, updated_at = v_now,
             promoted_seat_id = NULL
       WHERE id = v_waiter.id
      RETURNING * INTO v_waiter;
    ELSE
      INSERT INTO public.interview_waitlist (user_id, idempotency_key, payload, status, last_heartbeat_at)
      VALUES (p_user_id, p_idempotency_key, v_payload, 'waiting', v_now)
      ON CONFLICT (idempotency_key) DO UPDATE
        SET status = 'waiting', payload = EXCLUDED.payload, last_heartbeat_at = v_now, updated_at = v_now,
            promoted_seat_id = NULL
      RETURNING * INTO v_waiter;
    END IF;

    v_position := public.interview_waitlist_position(v_waiter.id);
    RETURN jsonb_build_object(
      'status', 'queued',
      'waitlist_id', v_waiter.id,
      'position', v_position,
      'eta_seconds', GREATEST(30, v_position * 90),
      'idempotency_key', p_idempotency_key,
      'max_global', v_max,
      'active', v_active
    );
  END IF;

  -- Admit: consume credits then take seat
  IF p_credits > 0 AND (v_seat.id IS NULL OR v_seat.credits_consumed = 0) THEN
    v_credit_result := public.consume_credits(
      p_user_id, 'consume', p_feature, p_credits,
      p_idempotency_key, 'interview_admission'
    );
    IF COALESCE((v_credit_result->>'success')::boolean, false) IS NOT TRUE THEN
      RETURN jsonb_build_object(
        'status', 'quota_exhausted',
        'error', COALESCE(v_credit_result->>'error', 'credit_consume_failed'),
        'credits', v_credit_result
      );
    END IF;
  END IF;

  IF v_seat.id IS NOT NULL THEN
    UPDATE public.interview_live_seats
       SET released_at = NULL,
           last_heartbeat_at = v_now,
           credits_consumed = CASE WHEN credits_consumed > 0 THEN credits_consumed ELSE p_credits END,
           feature = COALESCE(p_feature, feature)
     WHERE id = v_seat.id
    RETURNING * INTO v_seat;
    v_seat_id := v_seat.id;
  ELSE
    INSERT INTO public.interview_live_seats (
      user_id, idempotency_key, credits_consumed, feature, last_heartbeat_at
    ) VALUES (
      p_user_id, p_idempotency_key, COALESCE(p_credits, 0), p_feature, v_now
    )
    RETURNING id INTO v_seat_id;
  END IF;

  IF v_waiter.id IS NOT NULL THEN
    UPDATE public.interview_waitlist
       SET status = 'promoted', promoted_seat_id = v_seat_id, updated_at = v_now, last_heartbeat_at = v_now
     WHERE id = v_waiter.id;
  END IF;

  RETURN jsonb_build_object(
    'status', 'admitted',
    'seat_id', v_seat_id,
    'interview_id', NULL,
    'idempotency_key', p_idempotency_key,
    'credits_consumed', p_credits,
    'credits', v_credit_result,
    'daily_used', v_day_count + 1,
    'weekly_used', v_week_count + 1
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.interview_attach_interview(
  p_user_id UUID,
  p_idempotency_key TEXT,
  p_interview_id UUID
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
     SET interview_id = p_interview_id, last_heartbeat_at = now()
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
BEGIN
  IF random() < 0.1 THEN
    PERFORM public.interview_admission_cleanup();
  END IF;

  UPDATE public.interview_live_seats
     SET last_heartbeat_at = now()
   WHERE user_id = p_user_id
     AND idempotency_key = p_idempotency_key
     AND released_at IS NULL
  RETURNING * INTO v_seat;

  IF v_seat.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'admitted',
      'seat_id', v_seat.id,
      'interview_id', v_seat.interview_id,
      'idempotency_key', p_idempotency_key
    );
  END IF;

  UPDATE public.interview_waitlist
     SET last_heartbeat_at = now(), updated_at = now()
   WHERE user_id = p_user_id
     AND idempotency_key = p_idempotency_key
     AND status IN ('waiting', 'promoted')
  RETURNING * INTO v_waiter;

  IF v_waiter.id IS NULL THEN
    RETURN jsonb_build_object('status', 'none');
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
        'promoted', true
      );
    END IF;
  END IF;

  v_position := public.interview_waitlist_position(v_waiter.id);
  RETURN jsonb_build_object(
    'status', 'queued',
    'waitlist_id', v_waiter.id,
    'position', v_position,
    'eta_seconds', GREATEST(30, v_position * 90),
    'idempotency_key', p_idempotency_key
  );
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
     AND status = 'waiting';

  SELECT value_int INTO v_max FROM public.interview_admission_config WHERE key = 'max_global_live';
  v_max := COALESCE(v_max, 20);
  v_promote := public.interview_admission_promote_one(v_max);

  RETURN jsonb_build_object(
    'ok', true,
    'released', v_released,
    'promoted', v_promote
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
  WHERE user_id = p_user_id
    AND idempotency_key = p_idempotency_key
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_waiter.id IS NULL THEN
    RETURN jsonb_build_object('status', 'none');
  END IF;

  IF v_waiter.status = 'promoted' AND v_waiter.promoted_seat_id IS NOT NULL THEN
    SELECT * INTO v_seat FROM public.interview_live_seats WHERE id = v_waiter.promoted_seat_id AND released_at IS NULL;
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
      'eta_seconds', GREATEST(30, v_position * 90),
      'idempotency_key', p_idempotency_key
    );
  END IF;

  RETURN jsonb_build_object('status', v_waiter.status, 'idempotency_key', p_idempotency_key);
END;
$$;

REVOKE ALL ON FUNCTION public.interview_admission_active_seat_count() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.interview_waitlist_position(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.interview_admission_set_config(TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.interview_admission_promote_one(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.interview_admission_cleanup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.interview_admit(UUID, TEXT, INTEGER, TEXT, INTEGER, INTEGER, INTEGER, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.interview_attach_interview(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.interview_heartbeat(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.interview_leave(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.interview_admission_status(UUID, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.interview_admission_active_seat_count() TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_waitlist_position(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_set_config(TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_promote_one(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_cleanup() TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admit(UUID, TEXT, INTEGER, TEXT, INTEGER, INTEGER, INTEGER, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_attach_interview(UUID, TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_heartbeat(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_leave(UUID, TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_status(UUID, TEXT) TO service_role;
