'use client';

import React, { useEffect, useState } from 'react';
import { Palette, RotateCcw, Check } from 'lucide-react';
import {
  FINISH_TYPE_DEFAULTS,
  QUICK_COLOR_SWATCHES,
  buildPartMaterialConfig,
  type PartFinishType,
  type PartMaterialConfig,
} from '../blueprint-engine/design-schema';
import type { Part3D } from '../blueprint-engine/types';

export interface PartMaterialEditorProps {
  selectedParts: Part3D[];
  overrides: Record<string, PartMaterialConfig>;
  onApplyMaterial: (partIds: string[], material: PartMaterialConfig) => void;
  onResetMaterial: (partIds: string[]) => void;
  onApplyToAllLayer?: (layer: Part3D['layer'], material: PartMaterialConfig) => void;
}

const FINISH_OPTIONS: { key: PartFinishType; short: string }[] = [
  { key: 'wood_melamine', short: 'Madera / Mel.' },
  { key: 'matte', short: 'Mate' },
  { key: 'satin', short: 'Satinado' },
  { key: 'metallic', short: 'Metálico' },
  { key: 'glass', short: 'Vidrio' },
];

export function PartMaterialEditor({
  selectedParts,
  overrides,
  onApplyMaterial,
  onResetMaterial,
  onApplyToAllLayer,
}: PartMaterialEditorProps) {
  const primaryPart = selectedParts[0] ?? null;
  const existingOverride = primaryPart ? overrides[primaryPart.id] : undefined;

  const [colorHex, setColorHex] = useState<string>(
    existingOverride?.colorHex ?? primaryPart?.colorHex ?? '#c89b6e'
  );
  const [finishType, setFinishType] = useState<PartFinishType>(
    existingOverride?.finishType ?? 'wood_melamine'
  );

  useEffect(() => {
    if (!primaryPart) return;
    const ov = overrides[primaryPart.id];
    setColorHex(ov?.colorHex ?? primaryPart.colorHex);
    setFinishType(ov?.finishType ?? 'wood_melamine');
  }, [primaryPart, overrides]);

  if (selectedParts.length === 0 || !primaryPart) {
    return (
      <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
        Toca una pieza en el visor 3D (o usa <kbd className="px-1 py-0.5 bg-slate-800 rounded text-slate-200">Shift + Clic</kbd> para seleccionar varias) para personalizar su color y acabado.
      </div>
    );
  }

  const partIds = selectedParts.map((p) => p.id);
  const hasAnyOverride = partIds.some((id) => Boolean(overrides[id]));

  const applyNow = (nextColor: string, nextFinish: PartFinishType, customLabel?: string) => {
    setColorHex(nextColor);
    setFinishType(nextFinish);
    onApplyMaterial(partIds, buildPartMaterialConfig(nextColor, nextFinish, customLabel));
  };

  return (
    <div className="space-y-3 p-3 rounded-xl bg-slate-950/90 border border-slate-800">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Palette className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-xs font-semibold text-white truncate">
            {selectedParts.length === 1
              ? `${primaryPart.partCode} · ${primaryPart.name}`
              : `${selectedParts.length} piezas seleccionadas`}
          </span>
        </div>
        {hasAnyOverride && (
          <button
            type="button"
            onClick={() => onResetMaterial(partIds)}
            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-300 shrink-0"
            title="Restaurar color original"
          >
            <RotateCcw className="w-3 h-3" />
            Restaurar
          </button>
        )}
      </div>

      {/* Finish Type Selector */}
      <div className="space-y-1">
        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
          Acabado / Material
        </span>
        <div className="grid grid-cols-3 gap-1">
          {FINISH_OPTIONS.map((opt) => {
            const active = finishType === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => applyNow(colorHex, opt.key)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border transition ${
                  active
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.short}
              </button>
            );
          })}
        </div>
      </div>

      {/* Color Swatches */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
            Paleta Rápida
          </span>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-sky-300 cursor-pointer">
            <span>Personalizado:</span>
            <input
              type="color"
              value={colorHex}
              onChange={(e) => applyNow(e.target.value, finishType)}
              className="w-5 h-5 rounded border border-slate-600 bg-transparent cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-6 gap-1.5">
          {QUICK_COLOR_SWATCHES.map((sw) => {
            const isActive =
              colorHex.toLowerCase() === sw.colorHex.toLowerCase();
            return (
              <button
                key={sw.name}
                type="button"
                title={`${sw.name} (${FINISH_TYPE_DEFAULTS[sw.finishType].label})`}
                onClick={() =>
                  applyNow(
                    sw.colorHex,
                    sw.finishType,
                    `${sw.name} · ${FINISH_TYPE_DEFAULTS[sw.finishType].label}`
                  )
                }
                style={{ backgroundColor: sw.colorHex }}
                className={`h-6 rounded-md border flex items-center justify-center transition hover:scale-105 ${
                  isActive
                    ? 'border-sky-400 ring-2 ring-sky-400/50'
                    : 'border-slate-600'
                }`}
              >
                {isActive && (
                  <Check className="w-3 h-3 text-sky-500 drop-shadow" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Group Apply Button */}
      {onApplyToAllLayer && selectedParts.length === 1 && (
        <button
          type="button"
          onClick={() =>
            onApplyToAllLayer(
              primaryPart.layer,
              buildPartMaterialConfig(colorHex, finishType)
            )
          }
          className="w-full py-1.5 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-200 transition"
        >
          Aplicar este color a toda la capa ({primaryPart.layer})
        </button>
      )}
    </div>
  );
}
