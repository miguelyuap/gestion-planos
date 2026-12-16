'use client';

import React, { useEffect, useState } from 'react';
import {
  Camera,
  Download,
  Loader2,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import type { GeneratedBlueprint } from '../blueprint-engine/types';
import type {
  BlueprintCanvasHandle,
  PrintCaptureView,
} from '../viewer-3d/BlueprintCanvas';

export interface Print3DModalProps {
  open: boolean;
  onClose: () => void;
  blueprint: GeneratedBlueprint;
  designName: string;
  canvasRef: React.RefObject<BlueprintCanvasHandle | null>;
  tenantName?: string;
  nitOrTaxId?: string;
  isTrial?: boolean;
}

const VIEW_LABELS: { key: PrintCaptureView; label: string }[] = [
  { key: 'perspective', label: 'Perspectiva Isométrica 3D' },
  { key: 'front', label: 'Vista Ortogonal Frontal' },
  { key: 'side', label: 'Vista Ortogonal Lateral' },
  { key: 'top', label: 'Vista Superior (Planta)' },
  { key: 'exploded', label: 'Vista Explosionada 3D' },
];

export function Print3DModal({
  open,
  onClose,
  blueprint,
  designName,
  canvasRef,
  tenantName,
  nitOrTaxId,
  isTrial = false,
}: Print3DModalProps) {
  const [selectedViews, setSelectedViews] = useState<PrintCaptureView[]>([
    'perspective',
    'front',
    'side',
    'top',
  ]);
  const [includeCutList, setIncludeCutList] = useState<boolean>(true);
  const [includeRoom, setIncludeRoom] = useState<boolean>(false);
  const [whitePaperMode, setWhitePaperMode] = useState<boolean>(true);
  const [captures, setCaptures] = useState<
    Partial<Record<PrintCaptureView, string>>
  >({});
  const [capturing, setCapturing] = useState<boolean>(false);

  const runCapture = async (
    viewsToCapture: PrintCaptureView[],
    whiteBg: boolean,
    withRoom: boolean
  ) => {
    if (!canvasRef.current || viewsToCapture.length === 0) return;
    setCapturing(true);
    try {
      const result = await canvasRef.current.captureViews(viewsToCapture, {
        whiteBackground: whiteBg,
        includeRoom: withRoom,
      });
      setCaptures(result);
    } finally {
      setCapturing(false);
    }
  };

  useEffect(() => {
    if (open) {
      runCapture(selectedViews, whitePaperMode, includeRoom);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const toggleView = (view: PrintCaptureView) => {
    const next = selectedViews.includes(view)
      ? selectedViews.filter((v) => v !== view)
      : [...selectedViews, view];
    if (next.length === 0) return;
    setSelectedViews(next);
    runCapture(next, whitePaperMode, includeRoom);
  };

  const handleDownloadImage = (view: PrintCaptureView, dataUrl: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${designName.toLowerCase().replace(/\s+/g, '-')}-${view}.png`;
    a.click();
  };

  return (
    <div className="print-sheet-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-5">
      <div className="print-sheet-container relative w-full max-w-5xl max-h-[92vh] flex flex-col rounded-xl bg-slate-900 border border-slate-700 text-slate-100 shadow-2xl overflow-hidden">
        {/* Non-printable Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-slate-950 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-sky-500/15 text-sky-400">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                Lámina de Impresión y Exportación 3D
              </h2>
              <p className="text-xs text-slate-400">
                Vistas 3D limpias de alta resolución listas para imprimir o guardar PDF/PNG
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={capturing}
              onClick={() => runCapture(selectedViews, whitePaperMode, includeRoom)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 transition"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${capturing ? 'animate-spin' : ''}`}
              />
              Recapturar
            </button>
            <button
              type="button"
              disabled={capturing}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir / Guardar PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Non-printable Controls Bar */}
        <div className="no-print px-5 py-2.5 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {VIEW_LABELS.map((v) => {
              const active = selectedViews.includes(v.key);
              return (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => toggleView(v.key)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition ${
                    active
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={whitePaperMode}
                onChange={(e) => {
                  const next = e.target.checked;
                  setWhitePaperMode(next);
                  runCapture(selectedViews, next, includeRoom);
                }}
                className="accent-sky-500"
              />
              Fondo Papel Blanco
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeRoom}
                onChange={(e) => {
                  const next = e.target.checked;
                  setIncludeRoom(next);
                  runCapture(selectedViews, whitePaperMode, next);
                }}
                className="accent-sky-500"
              />
              Incluir Habitación
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCutList}
                onChange={(e) => setIncludeCutList(e.target.checked)}
                className="accent-sky-500"
              />
              Anexar Despiece BOM
            </label>
          </div>
        </div>

        {/* Printable Sheet Preview (Always clean white paper aesthetic) */}
        <div className="print-sheet-body flex-1 overflow-y-auto bg-white text-slate-900 p-6 sm:p-8 space-y-6">
          {/* Technical Title Block (Cajetín de Plano) */}
          {isTrial && (
            <div className="px-3.5 py-2 rounded-lg border-2 border-amber-500 bg-amber-50 text-amber-900 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
              <span>
                VERSIÓN DE PRUEBA (TRIAL) · GST-PLANOS 3D
              </span>
              <span className="font-normal text-[11px]">
                Activa tu licencia en gst-software.com para exportar planos limpios sin marca de agua.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-slate-500">
                PLANO TÉCNICO 3D · GST-PLANOS 3D
              </div>
              <h1 className="text-xl font-black text-slate-900 mt-0.5">
                {designName || blueprint.title}
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">{blueprint.subtitle}</p>
            </div>
            <div className="text-right text-xs">
              {tenantName && (
                <div className="font-bold text-slate-900">{tenantName}</div>
              )}
              {nitOrTaxId && (
                <div className="font-mono text-slate-600">NIT {nitOrTaxId}</div>
              )}
              <div className="text-[11px] text-slate-500 mt-1">
                Fecha: {new Date().toLocaleDateString('es-CO')} ·{' '}
                {blueprint.parts.length} elementos 3D
              </div>
            </div>
          </div>

          {/* Key Overall Dimensions Strip */}
          <div className="grid grid-cols-3 gap-3">
            {blueprint.dimensions.slice(0, 3).map((d) => (
              <div
                key={d.id}
                className="p-2.5 rounded-lg border border-slate-300 bg-slate-50"
              >
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  {d.label}
                </div>
                <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                  {d.valueFormatted}
                </div>
              </div>
            ))}
          </div>

          {/* 3D Captured Views Grid */}
          {capturing ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-sky-600" />
              <span className="text-xs font-medium">
                Renderizando vistas 3D en alta resolución...
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {selectedViews.map((viewKey) => {
                const imgSrc = captures[viewKey];
                const meta = VIEW_LABELS.find((v) => v.key === viewKey);
                return (
                  <div
                    key={viewKey}
                    className="rounded-lg border border-slate-300 overflow-hidden break-inside-avoid bg-white"
                  >
                    <div className="flex items-center justify-between px-3 py-1.5 bg-slate-100 border-b border-slate-300 text-xs">
                      <span className="font-bold text-slate-800">
                        {meta?.label ?? viewKey}
                      </span>
                      {imgSrc && (
                        <button
                          type="button"
                          onClick={() => handleDownloadImage(viewKey, imgSrc)}
                          className="no-print inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline"
                        >
                          <Download className="w-3 h-3" />
                          PNG
                        </button>
                      )}
                    </div>
                    <div className="relative aspect-[3/2] flex items-center justify-center bg-white overflow-hidden">
                      {imgSrc ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={imgSrc}
                            alt={meta?.label ?? viewKey}
                            className="w-full h-full object-contain"
                          />
                          {isTrial && (
                            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                              <span className="-rotate-24 select-none px-4 py-1.5 rounded border-2 border-slate-900/25 bg-white/55 text-slate-900/45 font-black text-sm sm:text-base tracking-widest uppercase">
                                VERSIÓN DE PRUEBA · GST-PLANOS 3D
                              </span>
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Sin captura disponible
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Optional Complementary BOM Cut List */}
          {includeCutList && (
            <div className="pt-2 break-before-auto">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Despiece de Materiales y Herrajes (BOM)
              </h3>
              <table className="w-full text-left text-[11px] border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="py-1.5 px-2 border border-slate-300">Cód.</th>
                    <th className="py-1.5 px-2 border border-slate-300">Pieza / Herraje</th>
                    <th className="py-1.5 px-2 border border-slate-300 text-center">Cant.</th>
                    <th className="py-1.5 px-2 border border-slate-300">Medidas</th>
                    <th className="py-1.5 px-2 border border-slate-300">Material / Acabado</th>
                  </tr>
                </thead>
                <tbody>
                  {blueprint.cutList.map((item) => (
                    <tr
                      key={`${item.partCode}-${item.name}-${item.dimensionsLabel}`}
                    >
                      <td className="py-1.5 px-2 border border-slate-300 font-mono font-bold">
                        {item.partCode}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-300">
                        {item.name}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-300 text-center font-mono font-bold">
                        {item.quantity}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-300 font-mono">
                        {item.dimensionsLabel}
                      </td>
                      <td className="py-1.5 px-2 border border-slate-300 text-slate-600">
                        {item.materialLabel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
