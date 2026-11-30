-- Configurable hold grace windows + org tenant assignment helper.

INSERT INTO public.interview_admission_config (key, value_int) VALUES
  ('hold_early_minutes', 30),
  ('hold_late_minutes', 15)
ON CONFLICT (key) DO NOTHING;

-- Backfill any NULL profile tenants (trigger covers new inserts)
UPDATE public.user_profiles SET tenant_id = id WHERE tenant_id IS NULL;

CREATE OR REPLACE FUNCTION public.interview_admission_set_org_tenant(
  p_tenant_id UUID,
  p_member_ids UUID[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated INTEGER := 0;
BEGIN
  IF p_tenant_id IS NULL OR p_member_ids IS NULL OR array_length(p_member_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'missing_params');
  END IF;

  UPDATE public.user_profiles
     SET tenant_id = p_tenant_id
   WHERE id = ANY (p_member_ids);
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  INSERT INTO public.interview_tenant_caps (tenant_id, max_concurrent)
  VALUES (p_tenant_id, public.interview_admission_config_int('max_per_tenant', 5))
  ON CONFLICT (tenant_id) DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'updated', v_updated, 'tenant_id', p_tenant_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.interview_admission_reserved_holds_now()
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_early INTEGER;
  v_late INTEGER;
BEGIN
  v_early := public.interview_admission_config_int('hold_early_minutes', 30);
  v_late := public.interview_admission_config_int('hold_late_minutes', 15);
  RETURN (
    SELECT COALESCE(SUM(seats), 0)::INTEGER
    FROM public.interview_capacity_holds
    WHERE status = 'reserved'
      AND starts_at <= now() + make_interval(mins => GREATEST(0, v_early))
      AND ends_at >= now() - make_interval(mins => GREATEST(0, v_late))
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.interview_capacity_hold_consume(
  p_interview_id UUID,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hold public.interview_capacity_holds%ROWTYPE;
  v_early INTEGER;
  v_late INTEGER;
BEGIN
  v_early := public.interview_admission_config_int('hold_early_minutes', 30);
  v_late := public.interview_admission_config_int('hold_late_minutes', 15);

  SELECT * INTO v_hold
  FROM public.interview_capacity_holds
  WHERE interview_id = p_interview_id
    AND user_id = p_user_id
    AND status = 'reserved'
    AND starts_at <= now() + make_interval(mins => GREATEST(0, v_early))
    AND ends_at >= now() - make_interval(mins => GREATEST(0, v_late))
  ORDER BY starts_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF v_hold.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'consumed', false);
  END IF;

  UPDATE public.interview_capacity_holds
     SET status = 'consumed', updated_at = now()
   WHERE id = v_hold.id;

  RETURN jsonb_build_object('ok', true, 'consumed', true, 'hold_id', v_hold.id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.interview_admission_set_org_tenant(UUID, UUID[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_admission_reserved_holds_now() TO service_role;
GRANT EXECUTE ON FUNCTION public.interview_capacity_hold_consume(UUID, UUID) TO service_role;
