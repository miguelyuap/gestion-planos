-- ============================================================================
-- GST-SOFTWARE MIGRATION #4:
-- 1. Fix RLS self-recursion on public.profiles via get_my_tenant_id()
-- 2. Add public.issued_license_keys table (zero client access) + secure RPC
--    public.redeem_official_license_key() so only real paid keys can activate.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_my_tenant_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT tenant_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_tenant_id() TO authenticated;

ALTER POLICY "profiles_select_own_or_same_tenant"
ON public.profiles
USING (
  id = (SELECT auth.uid())
  OR tenant_id = (SELECT public.get_my_tenant_id())
);

CREATE TABLE IF NOT EXISTS public.issued_license_keys (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  key_code TEXT UNIQUE NOT NULL,
  plan_code TEXT NOT NULL CHECK (plan_code IN ('monthly', 'quarterly', 'semiannual', 'annual')),
  plan_name TEXT NOT NULL,
  months INTEGER NOT NULL CHECK (months IN (1, 3, 6, 12)),
  days INTEGER NOT NULL CHECK (days > 0),
  is_used BOOLEAN NOT NULL DEFAULT false,
  used_by_tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  used_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.issued_license_keys ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.redeem_official_license_key(p_key_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_tenant_id UUID;
  v_key RECORD;
  v_tenant RECORD;
  v_base_start TIMESTAMPTZ;
  v_new_valid_to TIMESTAMPTZ;
  v_norm_key TEXT;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Debes iniciar sesión para activar una licencia.');
  END IF;

  SELECT tenant_id INTO v_tenant_id FROM public.profiles WHERE id = v_user_id LIMIT 1;
  IF v_tenant_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'No se encontró la empresa asociada a tu usuario.');
  END IF;

  v_norm_key := upper(trim(COALESCE(p_key_code, '')));

  SELECT * INTO v_key
  FROM public.issued_license_keys
  WHERE key_code = v_norm_key AND is_used = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Código de licencia no encontrado o ya utilizado. Solicita tu clave oficial a GST-SOFTWARE tras realizar tu pago.'
    );
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_tenant_id FOR UPDATE;
  v_base_start := GREATEST(NOW(), COALESCE(v_tenant.valid_to, NOW()));
  v_new_valid_to := v_base_start + make_interval(days => v_key.days);

  UPDATE public.issued_license_keys
  SET is_used = true,
      used_by_tenant_id = v_tenant_id,
      used_at = NOW()
  WHERE id = v_key.id;

  UPDATE public.tenants
  SET plan_code = v_key.plan_code,
      license_status = 'active',
      is_trial = false,
      valid_to = v_new_valid_to,
      last_license_key = v_key.key_code,
      updated_at = NOW()
  WHERE id = v_tenant_id;

  INSERT INTO public.license_activations (
    tenant_id,
    license_key,
    plan_code,
    plan_name,
    months_added,
    days_added,
    valid_from,
    valid_to
  ) VALUES (
    v_tenant_id,
    v_key.key_code,
    v_key.plan_code,
    v_key.plan_name,
    v_key.months,
    v_key.days,
    v_base_start,
    v_new_valid_to
  );

  RETURN jsonb_build_object(
    'success', true,
    'plan_code', v_key.plan_code,
    'plan_name', v_key.plan_name,
    'months', v_key.months,
    'days_added', v_key.days,
    'valid_from', v_base_start,
    'valid_to', v_new_valid_to,
    'license_key', v_key.key_code
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.redeem_official_license_key(TEXT) TO authenticated;
