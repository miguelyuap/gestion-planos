-- ============================================================================
-- GST-SOFTWARE MIGRATION #3: Anti-abuse validation for Trial Registrations
-- Prevents duplicate free trial signups using the same Phone/WhatsApp or NIT
-- ============================================================================

CREATE OR REPLACE FUNCTION public.check_trial_registration_available(
  p_phone TEXT,
  p_nit TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_norm_phone TEXT;
  v_norm_nit TEXT;
BEGIN
  v_norm_phone := regexp_replace(COALESCE(p_phone, ''), '[^0-9]', '', 'g');
  v_norm_nit := regexp_replace(COALESCE(p_nit, ''), '[^0-9a-zA-Z]', '', 'g');

  IF length(v_norm_phone) >= 7 AND v_norm_phone <> '3000000000' THEN
    IF EXISTS (
      SELECT 1
      FROM public.tenants t
      WHERE regexp_replace(COALESCE(t.phone, ''), '[^0-9]', '', 'g') = v_norm_phone
    ) THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'Este número de teléfono / WhatsApp ya cuenta con una prueba o empresa registrada. Si deseas ampliar tu licencia, contáctanos por WhatsApp.'
      );
    END IF;
  END IF;

  IF length(v_norm_nit) >= 5 AND lower(v_norm_nit) NOT IN ('9000000001', 'pendiente') THEN
    IF EXISTS (
      SELECT 1
      FROM public.tenants t
      WHERE lower(regexp_replace(COALESCE(t.nit_or_tax_id, ''), '[^0-9a-zA-Z]', '', 'g')) = lower(v_norm_nit)
    ) THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'Este NIT o documento de identificación ya tiene una cuenta registrada en GST-PLANOS 3D. Inicia sesión con tu cuenta existente o solicita renovación.'
      );
    END IF;
  END IF;

  RETURN jsonb_build_object('allowed', true, 'reason', NULL);
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_trial_registration_available(TEXT, TEXT) TO anon, authenticated;
