-- Columns the API routes read from user_profiles but no earlier migration created.
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS tenant_id UUID;
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS subscription_plan TEXT NOT NULL DEFAULT 'free';
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS timezone TEXT;
UPDATE public.user_profiles SET tenant_id = id WHERE tenant_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_profiles_tenant_id ON public.user_profiles(tenant_id);

CREATE OR REPLACE FUNCTION public.set_default_tenant_id()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.tenant_id IS NULL THEN NEW.tenant_id := NEW.id; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_user_profiles_default_tenant ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_default_tenant
  BEFORE INSERT ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_default_tenant_id();

-- The `authenticated` role cannot read auth.users, so policies that query it fail with
-- "permission denied for table users". Re-create them on top of get_my_role()
-- (SECURITY DEFINER, reads user_profiles.role — the same source the middleware uses).

DROP POLICY IF EXISTS admins_read_audit_logs ON public.audit_logs;
CREATE POLICY admins_read_audit_logs ON public.audit_logs FOR SELECT TO authenticated
  USING (public.get_my_role() = ANY (ARRAY['super_admin','institution_admin','admin']) OR user_id = auth.uid());

DROP POLICY IF EXISTS admin_full_access_alert_thresholds ON public.alert_thresholds;
CREATE POLICY admin_full_access_alert_thresholds ON public.alert_thresholds FOR ALL TO authenticated
  USING (public.get_my_role() = ANY (ARRAY['admin','super_admin']))
  WITH CHECK (public.get_my_role() = ANY (ARRAY['admin','super_admin']));

DROP POLICY IF EXISTS admin_full_access_alert_notifications ON public.alert_notifications;
CREATE POLICY admin_full_access_alert_notifications ON public.alert_notifications FOR ALL TO authenticated
  USING (public.get_my_role() = ANY (ARRAY['admin','super_admin']))
  WITH CHECK (public.get_my_role() = ANY (ARRAY['admin','super_admin']));

DROP POLICY IF EXISTS admin_full_access_diagnostic_sessions ON public.diagnostic_sessions;
CREATE POLICY admin_full_access_diagnostic_sessions ON public.diagnostic_sessions FOR ALL TO authenticated
  USING (public.get_my_role() = ANY (ARRAY['admin','super_admin']))
  WITH CHECK (public.get_my_role() = ANY (ARRAY['admin','super_admin']));

DROP POLICY IF EXISTS pricing_tiers_admin_write ON public.pricing_tiers;
CREATE POLICY pricing_tiers_admin_write ON public.pricing_tiers FOR ALL TO authenticated
  USING (public.get_my_role() = ANY (ARRAY['admin','super_admin']))
  WITH CHECK (public.get_my_role() = ANY (ARRAY['admin','super_admin']));

DROP POLICY IF EXISTS proctoring_events_admin_read ON public.proctoring_events;
CREATE POLICY proctoring_events_admin_read ON public.proctoring_events FOR SELECT TO authenticated
  USING (public.get_my_role() = ANY (ARRAY['admin','super_admin','recruiter','institution_admin']));

DROP POLICY IF EXISTS admin_manage_all_tickets ON public.support_tickets;
CREATE POLICY admin_manage_all_tickets ON public.support_tickets FOR ALL TO authenticated
  USING (public.get_my_role() = ANY (ARRAY['admin','super_admin','recruiter']))
  WITH CHECK (public.get_my_role() = ANY (ARRAY['admin','super_admin','recruiter']));

DROP POLICY IF EXISTS admin_manage_retry_log ON public.payment_retry_log;
CREATE POLICY admin_manage_retry_log ON public.payment_retry_log FOR ALL TO authenticated
  USING (public.get_my_role() = ANY (ARRAY['admin','super_admin']))
  WITH CHECK (public.get_my_role() = ANY (ARRAY['admin','super_admin']));

DROP POLICY IF EXISTS admin_manage_credit_adjustment_batches ON public.credit_adjustment_batches;
CREATE POLICY admin_manage_credit_adjustment_batches ON public.credit_adjustment_batches FOR ALL TO authenticated
  USING (public.get_my_role() = ANY (ARRAY['admin','super_admin']))
  WITH CHECK (public.get_my_role() = ANY (ARRAY['admin','super_admin']));

DROP POLICY IF EXISTS admin_manage_credit_adjustments ON public.credit_adjustments;
CREATE POLICY admin_manage_credit_adjustments ON public.credit_adjustments FOR ALL TO authenticated
  USING (public.get_my_role() = ANY (ARRAY['admin','super_admin']))
  WITH CHECK (public.get_my_role() = ANY (ARRAY['admin','super_admin']));

DROP POLICY IF EXISTS users_manage_own_subscription_pauses ON public.subscription_pauses;
CREATE POLICY users_manage_own_subscription_pauses ON public.subscription_pauses FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.get_my_role() = ANY (ARRAY['admin','super_admin']))
  WITH CHECK (user_id = auth.uid() OR public.get_my_role() = ANY (ARRAY['admin','super_admin']));

DROP POLICY IF EXISTS users_view_own_jobs ON public.background_jobs;
CREATE POLICY users_view_own_jobs ON public.background_jobs FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR public.get_my_role() = ANY (ARRAY['admin','super_admin']));

DROP POLICY IF EXISTS admin_manage_all_jobs ON public.background_jobs;
CREATE POLICY admin_manage_all_jobs ON public.background_jobs FOR ALL TO authenticated
  USING (public.get_my_role() = ANY (ARRAY['admin','super_admin']))
  WITH CHECK (public.get_my_role() = ANY (ARRAY['admin','super_admin']));

DROP POLICY IF EXISTS users_view_own_exec_log ON public.job_execution_log;
CREATE POLICY users_view_own_exec_log ON public.job_execution_log FOR SELECT TO authenticated
  USING (
    public.get_my_role() = ANY (ARRAY['admin','super_admin'])
    OR EXISTS (SELECT 1 FROM public.background_jobs bj WHERE bj.id = job_execution_log.job_id AND bj.created_by = auth.uid())
  );

-- Question categories offered by the question bank and recruiter interview room.
ALTER TYPE public.question_category ADD VALUE IF NOT EXISTS 'HR';
ALTER TYPE public.question_category ADD VALUE IF NOT EXISTS 'Managerial';
ALTER TYPE public.question_category ADD VALUE IF NOT EXISTS 'Situational';

-- Objects referenced by API code that no earlier migration created.
CREATE OR REPLACE FUNCTION public.increment_institution_seats(p_institution_id UUID, p_seats INTEGER)
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.institutions
     SET total_seats = COALESCE(total_seats, 0) + p_seats, updated_at = now()
   WHERE id = p_institution_id
     AND public.get_my_role() = ANY (ARRAY['super_admin','institution_admin','admin']);
$$;

CREATE TABLE IF NOT EXISTS public.user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  last_active TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_agent TEXT,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_last_active ON public.user_sessions(last_active);
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_sessions_own ON public.user_sessions;
CREATE POLICY user_sessions_own ON public.user_sessions FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.get_my_role() = ANY (ARRAY['admin','super_admin']))
  WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.credit_balances (
  tenant_id UUID PRIMARY KEY,
  balance INTEGER NOT NULL DEFAULT 0,
  reserved INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.credit_balances ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS credit_balances_read ON public.credit_balances;
CREATE POLICY credit_balances_read ON public.credit_balances FOR SELECT TO authenticated
  USING (
    tenant_id = (SELECT up.tenant_id FROM public.user_profiles up WHERE up.id = auth.uid())
    OR public.get_my_role() = ANY (ARRAY['admin','super_admin'])
  );

-- Tables the UI subscribes to via Realtime postgres_changes. Hosted projects usually toggle
-- these in the dashboard; local stacks need them in the publication explicitly.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'api_keys','audit_logs','bulk_import_logs','candidates','institution_seats','interview_results',
    'interviews','job_postings','notifications','pricing_tiers','proctoring_events',
    'support_ticket_comments','support_tickets','user_profiles'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- is_admin_role() read role from auth metadata, which seeded/sign-up users don't carry.
CREATE OR REPLACE FUNCTION public.is_admin_role()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.get_my_role() = ANY (ARRAY['super_admin','institution_admin','admin']);
$$;
