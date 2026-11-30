-- Compensating refund when admit charged credits but the interview row could not be created.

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

  -- Idempotent: already refunded for this key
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
    RETURN jsonb_build_object('success', true, 'credits_refunded', 0, 'reason', 'no_charge_found');
  END IF;

  v_credits := v_usage.credits_consumed;

  SELECT * INTO v_sub
  FROM public.subscriptions
  WHERE id = v_usage.subscription_id
  FOR UPDATE;

  IF v_sub.id IS NULL THEN
    SELECT * INTO v_sub
    FROM public.subscriptions
    WHERE user_id = p_user_id AND status = 'active'
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;
  END IF;

  IF v_sub.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'No subscription to refund');
  END IF;

  UPDATE public.subscriptions
  SET
    credits_remaining = credits_remaining + v_credits,
    credits_used = GREATEST(credits_used - v_credits, 0),
    updated_at = now()
  WHERE id = v_sub.id;

  INSERT INTO public.credit_usage (
    user_id, subscription_id, tenant_id, action_type, feature,
    credits_consumed, credits_used, is_overage, overage_amount_paise,
    reference_id, reference_type, metadata
  ) VALUES (
    p_user_id, v_sub.id, v_sub.tenant_id, 'refund', COALESCE(v_usage.feature, 'interview_admission'),
    -v_credits, 0, false, 0,
    p_idempotency_key, 'interview_admission_refund',
    jsonb_build_object('original_usage_id', v_usage.id)
  );

  RETURN jsonb_build_object(
    'success', true,
    'credits_refunded', v_credits,
    'credits_remaining', v_sub.credits_remaining + v_credits
  );
END;
$$;

REVOKE ALL ON FUNCTION public.refund_admission_credits(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_admission_credits(UUID, TEXT) TO service_role;
