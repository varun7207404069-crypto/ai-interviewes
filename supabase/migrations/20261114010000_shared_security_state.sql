-- Security state shared across server instances (rate limits, token buckets, SMS OTP codes).
-- Only the service role may touch these: RLS is enabled with no policies, and the
-- functions are revoked from anon/authenticated.

-- ── Fixed-window rate limiter with progressive backoff ──────────────────────
CREATE TABLE IF NOT EXISTS public.security_rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  reset_at TIMESTAMPTZ NOT NULL,
  violations INTEGER NOT NULL DEFAULT 0,
  blocked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.security_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.rate_limit_hit(p_key TEXT, p_limit INTEGER, p_window_secs INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_row public.security_rate_limits%ROWTYPE;
  v_backoff INTEGER;
BEGIN
  INSERT INTO public.security_rate_limits AS r (key, count, reset_at)
  VALUES (p_key, 0, v_now + make_interval(secs => p_window_secs))
  ON CONFLICT (key) DO NOTHING;

  SELECT * INTO v_row FROM public.security_rate_limits WHERE key = p_key FOR UPDATE;

  IF v_row.blocked_until IS NOT NULL AND v_row.blocked_until > v_now THEN
    RETURN jsonb_build_object('allowed', false, 'remaining', 0,
      'blocked_for', ceil(extract(epoch FROM v_row.blocked_until - v_now))::INT);
  END IF;

  IF v_row.reset_at <= v_now THEN
    UPDATE public.security_rate_limits
       SET count = 1, reset_at = v_now + make_interval(secs => p_window_secs), blocked_until = NULL, updated_at = v_now
     WHERE key = p_key;
    RETURN jsonb_build_object('allowed', true, 'remaining', p_limit - 1);
  END IF;

  IF v_row.count >= p_limit THEN
    -- 1 min → 5 min → 15 min → 30 min
    v_backoff := (ARRAY[60, 300, 900, 1800])[LEAST(v_row.violations + 1, 4)];
    UPDATE public.security_rate_limits
       SET violations = v_row.violations + 1, blocked_until = v_now + make_interval(secs => v_backoff), updated_at = v_now
     WHERE key = p_key;
    RETURN jsonb_build_object('allowed', false, 'remaining', 0, 'blocked_for', v_backoff);
  END IF;

  UPDATE public.security_rate_limits SET count = v_row.count + 1, updated_at = v_now WHERE key = p_key;

  -- Opportunistic cleanup of long-idle keys
  IF random() < 0.01 THEN
    DELETE FROM public.security_rate_limits
     WHERE updated_at < v_now - interval '2 hours'
       AND (blocked_until IS NULL OR blocked_until < v_now);
  END IF;

  RETURN jsonb_build_object('allowed', true, 'remaining', p_limit - v_row.count - 1);
END;
$$;

-- ── Token bucket (per-user burst limiting on expensive routes) ──────────────
CREATE TABLE IF NOT EXISTS public.security_token_buckets (
  key TEXT PRIMARY KEY,
  tokens DOUBLE PRECISION NOT NULL,
  last_refill TIMESTAMPTZ NOT NULL,
  blocked_count INTEGER NOT NULL DEFAULT 0
);
ALTER TABLE public.security_token_buckets ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.token_bucket_consume(
  p_key TEXT, p_capacity DOUBLE PRECISION, p_refill_rate DOUBLE PRECISION, p_cost DOUBLE PRECISION DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_row public.security_token_buckets%ROWTYPE;
  v_tokens DOUBLE PRECISION;
BEGIN
  INSERT INTO public.security_token_buckets (key, tokens, last_refill)
  VALUES (p_key, p_capacity, v_now)
  ON CONFLICT (key) DO NOTHING;

  SELECT * INTO v_row FROM public.security_token_buckets WHERE key = p_key FOR UPDATE;

  v_tokens := LEAST(p_capacity, v_row.tokens + extract(epoch FROM v_now - v_row.last_refill) * p_refill_rate);

  IF v_tokens < p_cost THEN
    UPDATE public.security_token_buckets
       SET tokens = v_tokens, last_refill = v_now, blocked_count = v_row.blocked_count + 1
     WHERE key = p_key;
    RETURN jsonb_build_object('allowed', false, 'remaining', floor(v_tokens)::INT,
      'retry_after', ceil((p_cost - v_tokens) / p_refill_rate)::INT, 'blocked_count', v_row.blocked_count + 1);
  END IF;

  UPDATE public.security_token_buckets SET tokens = v_tokens - p_cost, last_refill = v_now WHERE key = p_key;
  RETURN jsonb_build_object('allowed', true, 'remaining', floor(v_tokens - p_cost)::INT, 'blocked_count', v_row.blocked_count);
END;
$$;

-- ── SMS OTP codes (stored hashed, single use, capped attempts) ──────────────
CREATE TABLE IF NOT EXISTS public.mfa_sms_otps (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  phone TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.mfa_sms_otps ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.security_rate_limits, public.security_token_buckets, public.mfa_sms_otps FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rate_limit_hit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.token_bucket_consume(TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(TEXT, INTEGER, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.token_bucket_consume(TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) TO service_role;
