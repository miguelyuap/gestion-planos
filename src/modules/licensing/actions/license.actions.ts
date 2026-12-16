'use server';

import { cookies } from 'next/headers';
import {
  createServerSupabaseClient,
  isSupabaseConfigured,
} from '@/lib/supabase/server';
import {
  parseSessionCookie,
  serializeSessionCookie,
  SESSION_COOKIE_NAME,
} from '../../auth/services/auth.service';
import type {
  AuthenticatedSession,
  DemoAccountPreset,
} from '../../auth/types/auth.types';
import {
  buildLicenseStatusFromRecord,
  createCentralizedWompiCheckout,
  GST_LICENSE_PLANS,
  invalidateLicenseCache,
  parseAndValidateLicenseKey,
} from '../services/license.service';
import {
  ActivateLicenseKeyInputSchema,
  type LicenseActivationRecord,
  type LicensePlanCode,
  type LicenseStatusResponse,
  VerifyTransactionInputSchema,
  type WompiCheckoutSession,
} from '../types/license.types';

async function saveUpdatedSessionCookie(
  session: AuthenticatedSession
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, serializeSessionCookie(session), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

function isExternalLicenseServiceConfigured(): boolean {
  const serviceUrl = process.env.LICENSE_SERVICE_URL;
  const apiKey = process.env.LICENSE_SERVICE_API_KEY;
  return Boolean(
    serviceUrl &&
      apiKey &&
      !serviceUrl.includes('license-service.gst.com') &&
      apiKey !== 'your-license-service-secret-api-key'
  );
}

/**
 * Activa o renueva una licencia ÚNICAMENTE validando un código oficial real
 * emitido y no utilizado en la tabla segura public.issued_license_keys de Supabase.
 */
export async function activateLicenseKeyAction(rawKeyInput: string): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  license?: LicenseStatusResponse;
}> {
  const zodCheck = ActivateLicenseKeyInputSchema.safeParse({
    licenseKey: rawKeyInput,
  });

  if (!zodCheck.success) {
    return {
      success: false,
      error:
        zodCheck.error.issues[0]?.message ??
        'Formato de clave de activación inválido.',
    };
  }

  const parsedKey = parseAndValidateLicenseKey(zodCheck.data.licenseKey);
  if (!parsedKey.valid || !parsedKey.plan || !parsedKey.months) {
    return {
      success: false,
      error: parsedKey.error ?? 'Clave de licencia no válida.',
    };
  }

  const cookieStore = await cookies();
  const currentSession = parseSessionCookie(
    cookieStore.get(SESSION_COOKIE_NAME)?.value
  );

  if (!currentSession) {
    return {
      success: false,
      error: 'Tu sesión ha expirado. Por favor inicia sesión nuevamente.',
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      success: false,
      error:
        'Servicio de validación de licencias no disponible. Contacta a soporte de GST-SOFTWARE.',
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data: rpcResult, error: rpcError } = await supabase.rpc(
      'redeem_official_license_key',
      {
        p_key_code: parsedKey.normalizedKey,
      }
    );

    if (rpcError || !rpcResult || typeof rpcResult !== 'object') {
      return {
        success: false,
        error:
          'No se pudo validar el código de licencia contra el servidor. Intenta de nuevo.',
      };
    }

    const res = rpcResult as {
      success?: boolean;
      error?: string;
      plan_code?: LicensePlanCode;
      plan_name?: string;
      months?: number;
      days_added?: number;
      valid_from?: string;
      valid_to?: string;
      license_key?: string;
    };

    if (!res.success || !res.valid_to || !res.plan_code) {
      return {
        success: false,
        error:
          res.error ??
          'Código de licencia no encontrado o ya utilizado. Solicita tu clave oficial a GST-SOFTWARE.',
      };
    }

    const newActivationRecord: LicenseActivationRecord = {
      id: `act-${Date.now()}`,
      license_key: res.license_key ?? parsedKey.normalizedKey,
      plan_code: res.plan_code,
      plan_name: res.plan_name ?? parsedKey.plan.name,
      months_added: res.months ?? parsedKey.months,
      days_added: res.days_added ?? parsedKey.plan.days,
      valid_from: res.valid_from ?? new Date().toISOString(),
      valid_to: res.valid_to,
    };

    const updatedSession: AuthenticatedSession = {
      ...currentSession,
      planCode: res.plan_code,
      isTrial: false,
      validToIso: res.valid_to,
      lastLicenseKey: res.license_key ?? parsedKey.normalizedKey,
      activeHistory: [newActivationRecord, ...currentSession.activeHistory].slice(
        0,
        10
      ),
    };

    invalidateLicenseCache(updatedSession.globalTenantId);
    await saveUpdatedSessionCookie(updatedSession);

    const updatedLicense = buildLicenseStatusFromRecord({
      tenantId: updatedSession.globalTenantId,
      planCode: updatedSession.planCode,
      isTrial: false,
      validFromIso: updatedSession.validFromIso,
      validToIso: updatedSession.validToIso,
      lastLicenseKey: updatedSession.lastLicenseKey,
      activeHistory: updatedSession.activeHistory,
    });

    return {
      success: true,
      message: `¡Licencia ${newActivationRecord.plan_name} activada con éxito! Ahora cuentas con ${updatedLicense.days_remaining} días de vigencia acumulada.`,
      license: updatedLicense,
    };
  } catch {
    return {
      success: false,
      error:
        'Error al verificar la clave de licencia. Contacta a soporte de GST-SOFTWARE.',
    };
  }
}

/**
 * Paso 4.1 de LICENSE_SERVICE_INTEGRATION.md:
 * Solo inicia Wompi cuando el License Service centralizado real está configurado.
 */
export async function initiateWompiCheckoutAction(
  planCode: Exclude<LicensePlanCode, 'trial'>
): Promise<{
  success: boolean;
  checkout?: WompiCheckoutSession;
  error?: string;
}> {
  if (!isExternalLicenseServiceConfigured()) {
    return {
      success: false,
      error:
        'La pasarela Wompi en línea está en configuración. Solicita activación inmediata por WhatsApp (Nequi / Bancolombia / PSE) con GST-SOFTWARE.',
    };
  }

  const cookieStore = await cookies();
  const currentSession = parseSessionCookie(
    cookieStore.get(SESSION_COOKIE_NAME)?.value
  );

  if (!currentSession) {
    return {
      success: false,
      error: 'Debes iniciar sesión para contratar un plan.',
    };
  }

  try {
    const checkout = await createCentralizedWompiCheckout({
      tenantId: currentSession.globalTenantId,
      planCode,
      customerEmail: currentSession.email,
      customerFullName: currentSession.fullName,
      customerPhone: currentSession.phone || '3000000000',
    });

    return {
      success: true,
      checkout,
    };
  } catch {
    return {
      success: false,
      error:
        'No fue posible generar la firma de pago con el License Service. Intenta nuevamente.',
    };
  }
}

/**
 * Paso 4.2 de LICENSE_SERVICE_INTEGRATION.md:
 * Verifica una transacción real aprobada exclusivamente contra el License Service centralizado.
 * Nunca acredita días de forma simulada.
 */
export async function verifyWompiTransactionAction(rawInput: {
  reference: string;
  gatewayTransactionId: string;
  planCode: Exclude<LicensePlanCode, 'trial'>;
}): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  license?: LicenseStatusResponse;
}> {
  if (!isExternalLicenseServiceConfigured()) {
    return {
      success: false,
      error:
        'Verificación de pagos Wompi no disponible sin conexión al License Service oficial.',
    };
  }

  const parsed = VerifyTransactionInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: 'Datos de confirmación de transacción inválidos.',
    };
  }

  const cookieStore = await cookies();
  const currentSession = parseSessionCookie(
    cookieStore.get(SESSION_COOKIE_NAME)?.value
  );

  if (!currentSession) {
    return {
      success: false,
      error: 'Sesión no encontrada.',
    };
  }

  try {
    const serviceUrl = process.env.LICENSE_SERVICE_URL!.replace(/\/$/, '');
    const apiKey = process.env.LICENSE_SERVICE_API_KEY!;
    const verifyRes = await fetch(
      `${serviceUrl}/api/v1/licenses/verify-transaction`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'x-app-id': 'app_gestion_planos',
        },
        body: JSON.stringify({
          reference: parsed.data.reference,
          gatewayTransactionId: parsed.data.gatewayTransactionId,
        }),
      }
    );

    if (!verifyRes.ok) {
      return {
        success: false,
        error: 'La transacción no fue aprobada por la pasarela de pagos.',
      };
    }

    const verifyJson = (await verifyRes.json()) as {
      success?: boolean;
      status?: string;
      valid_to?: string;
    };

    if (!verifyJson.success || verifyJson.status !== 'APPROVED') {
      return {
        success: false,
        error: 'El pago aún no está aprobado en Wompi.',
      };
    }

    const plan = GST_LICENSE_PLANS[parsed.data.planCode];
    invalidateLicenseCache(currentSession.globalTenantId);

    const updatedLicense = buildLicenseStatusFromRecord({
      tenantId: currentSession.globalTenantId,
      planCode: plan.code,
      isTrial: false,
      validFromIso: currentSession.validFromIso,
      validToIso: verifyJson.valid_to ?? currentSession.validToIso,
      lastLicenseKey: currentSession.lastLicenseKey,
      activeHistory: currentSession.activeHistory,
    });

    return {
      success: true,
      message: `Pago verificado (${parsed.data.reference}). Plan ${plan.name} activado.`,
      license: updatedLicense,
    };
  } catch {
    return {
      success: false,
      error: 'Error al validar la transacción con el License Service.',
    };
  }
}

/**
 * Deshabilitado en producción por seguridad: nadie puede alterar su estado de licencia sin pago.
 */
export async function simulateLicenseScenarioAction(
  _scenario: DemoAccountPreset['scenario']
): Promise<{
  success: boolean;
  canOperate: boolean;
  error?: string;
}> {
  void _scenario;
  return {
    success: false,
    canOperate: false,
    error: 'La simulación de licencias está deshabilitada por seguridad.',
  };
}
