'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  History,
  KeyRound,
  Lock,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AuthenticatedSession } from '../../auth/types/auth.types';
import { activateLicenseKeyAction } from '../actions/license.actions';
import { GST_LICENSE_PLANS } from '../services/license.service';
import type {
  LicensePlanDefinition,
  LicenseStatusResponse,
} from '../types/license.types';

export interface LicenseManagerPanelProps {
  session: AuthenticatedSession;
  license: LicenseStatusResponse;
  onLicenseUpdated?: (next: LicenseStatusResponse) => void;
  onClose?: () => void;
  isStandalonePage?: boolean;
}

function formatDateEs(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('es-CO', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function formatCop(amount: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function LicenseManagerPanel({
  session,
  license,
  onLicenseUpdated,
  onClose,
  isStandalonePage = false,
}: LicenseManagerPanelProps) {
  const router = useRouter();
  const [licenseKeyInput, setLicenseKeyInput] = useState<string>('');
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isExpired = !license.can_operate || license.days_remaining <= 0;
  const isExpiringSoon = !isExpired && license.days_remaining <= 10;

  const handleActivateKey = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedbackSuccess(null);
    setFeedbackError(null);

    startTransition(async () => {
      const res = await activateLicenseKeyAction(licenseKeyInput);
      if (!res.success || !res.license) {
        setFeedbackError(
          res.error ?? 'No se pudo activar la clave ingresada.'
        );
        return;
      }

      setFeedbackSuccess(res.message ?? 'Licencia renovada exitosamente.');
      setLicenseKeyInput('');
      if (onLicenseUpdated) {
        onLicenseUpdated(res.license);
      }
      if (isStandalonePage && res.license.can_operate) {
        router.push('/');
      }
      router.refresh();
    });
  };

  const buildWhatsAppPaymentUrl = (plan: LicensePlanDefinition) => {
    const text = `Hola GST-SOFTWARE, quiero activar/renovar mi licencia de GST-PLANOS 3D:\n• Empresa: ${session.tenantName}\n• Correo: ${session.email}\n• Plan: ${plan.name} (${formatCop(plan.priceCop)})\n• Tenant ID: ${license.tenant_id}`;
    return `https://wa.me/573144828287?text=${encodeURIComponent(text)}`;
  };

  const paidPlans = [
    GST_LICENSE_PLANS.monthly,
    GST_LICENSE_PLANS.quarterly,
    GST_LICENSE_PLANS.semiannual,
    GST_LICENSE_PLANS.annual,
  ];

  return (
    <div className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between px-5 sm:px-6 py-4 bg-slate-950 border-b border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                Suscripción y Licencia del Sistema
              </h2>
              <span className="px-2 py-0.5 text-[10px] font-mono uppercase rounded bg-slate-800 text-sky-300 border border-slate-700">
                {license.application_id}
              </span>
            </div>
            <p className="text-xs text-slate-400 truncate">
              Tenant: <strong className="text-slate-200">{session.tenantName}</strong> • NIT {session.nitOrTaxId}
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 transition shrink-0"
          >
            <X className="w-4 h-4" />
            Cerrar
          </button>
        )}
      </div>

      {/* Main Content */}
      <div className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto">
        {feedbackSuccess && (
          <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{feedbackSuccess}</span>
          </div>
        )}

        {feedbackError && (
          <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{feedbackError}</span>
          </div>
        )}

        {isExpired && (
          <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-3">
            <Lock className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-rose-100">
                ACCESO SUSPENDIDO POR VENCIMIENTO
              </div>
              <p className="mt-0.5 leading-relaxed">
                La vigencia de tu licencia para <strong>{session.tenantName}</strong> ha finalizado. Selecciona un plan para renovar por WhatsApp (Nequi / Bancolombia / PSE) o ingresa tu código oficial <code className="text-sky-300">LIC-*</code> emitido por GST-SOFTWARE.
              </p>
            </div>
          </div>
        )}

        {isExpiringSoon && (
          <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>ALERTA DE VENCIMIENTO PRÓXIMO:</strong> Quedan{' '}
              <strong>{license.days_remaining} días</strong> de vigencia. Si renuevas hoy, los nuevos días se sumarán automáticamente sobre tu fecha actual de vencimiento ({formatDateEs(license.valid_to)}).
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column (7 cols): Current Status + Verified Key Activation + History */}
          <div className="lg:col-span-7 space-y-4">
            <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-sky-400" /> Estado Actual de la Licencia
                </span>
                <span
                  className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${
                    isExpired
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      : license.is_trial
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  }`}
                >
                  {isExpired
                    ? '✕ VENCIDA'
                    : license.is_trial
                      ? '⚡ TRIAL ACTIVO'
                      : '✓ ACTIVA'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-[11px] text-slate-400 uppercase font-semibold">
                    Plan Contratado
                  </div>
                  <div className="text-sm sm:text-base font-bold text-white mt-0.5">
                    {license.current_plan.name}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-[11px] text-slate-400 uppercase font-semibold">
                    Vigencia Acumulada
                  </div>
                  <div
                    className={`text-base sm:text-lg font-mono font-extrabold mt-0.5 ${
                      isExpired
                        ? 'text-rose-400'
                        : isExpiringSoon
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                    }`}
                  >
                    {license.days_remaining} Días
                  </div>
                </div>
              </div>

              <div className="text-xs space-y-2 pt-1 border-t border-slate-800/80 text-slate-300">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Global Tenant ID:</span>
                  <code className="font-mono text-[11px] text-slate-300">
                    {license.tenant_id}
                  </code>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Última Clave Activada:</span>
                  <code className="font-mono text-xs font-semibold text-sky-300">
                    {license.last_license_key ?? 'TRIAL-15D-INICIAL'}
                  </code>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Fecha Cobertura Inicial:</span>
                  <span className="font-medium flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    {formatDateEs(license.valid_from)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Fecha Expiración Final:</span>
                  <strong className="text-white">
                    {formatDateEs(license.valid_to)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Official Single-Use Key Redemption Form (validated server-side in Supabase) */}
            <form
              onSubmit={handleActivateKey}
              className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" /> Activar con Código Oficial
                </span>
                <span className="text-[11px] text-slate-400">
                  Uso único · Verificado
                </span>
              </div>

              <p className="text-xs text-slate-400">
                Ingresa el código de activación oficial de 1, 3, 6 o 12 meses entregado por GST-SOFTWARE después de confirmar tu pago:
              </p>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  required
                  value={licenseKeyInput}
                  onChange={(e) =>
                    setLicenseKeyInput(e.target.value.toUpperCase())
                  }
                  placeholder="Ej: LIC-6M-XXXX-XXXX"
                  className="flex-1 px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 font-mono text-xs sm:text-sm text-white uppercase focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs sm:text-sm shrink-0 transition disabled:opacity-50"
                >
                  {isPending ? 'Validando...' : 'Activar Licencia'}
                </button>
              </div>
            </form>

            {license.active_history.length > 0 && (
              <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-sky-400" /> Historial de Activaciones ({license.active_history.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-1.5 pr-2">Clave / Ref</th>
                        <th className="py-1.5 px-2">Plan</th>
                        <th className="py-1.5 px-2">Días</th>
                        <th className="py-1.5 pl-2">Nuevo Vencimiento</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {license.active_history.map((item) => (
                        <tr key={item.id}>
                          <td className="py-2 pr-2 font-mono text-[11px] text-sky-300">
                            {item.license_key}
                          </td>
                          <td className="py-2 px-2 text-slate-200">
                            {item.plan_name}
                          </td>
                          <td className="py-2 px-2 font-mono text-emerald-400">
                            +{item.days_added}d
                          </td>
                          <td className="py-2 pl-2 font-semibold text-white">
                            {formatDateEs(item.valid_to)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Right Column (5 cols): Official Plans & Verified Renewal */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5" /> Planes y Renovación
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                  COP · Colombia
                </span>
              </div>

              <p className="text-xs text-slate-400">
                Selecciona tu plan para recibir enlace de pago seguro (PSE, Nequi, Bancolombia o Tarjeta) y tu código de activación oficial:
              </p>

              <div className="space-y-2.5">
                {paidPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className="p-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-3 transition"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">
                          {plan.name}
                        </span>
                        {plan.badgeText && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-sky-500/20 text-sky-300 border border-sky-500/30">
                            {plan.badgeText}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Suma +{plan.days} días • {formatCop(plan.priceCop)}
                      </div>
                    </div>

                    <a
                      href={buildWhatsAppPaymentUrl(plan)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 hover:text-slate-950 text-emerald-300 border border-emerald-500/40 text-xs font-semibold shrink-0 transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Activar
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface LicenseManagerModalProps {
  open: boolean;
  onClose: () => void;
  session: AuthenticatedSession;
  license: LicenseStatusResponse;
  onLicenseUpdated: (next: LicenseStatusResponse) => void;
}

export function LicenseManagerModal({
  open,
  onClose,
  session,
  license,
  onLicenseUpdated,
}: LicenseManagerModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-5xl">
        <LicenseManagerPanel
          session={session}
          license={license}
          onLicenseUpdated={onLicenseUpdated}
          onClose={onClose}
        />
      </div>
    </div>
  );
}
