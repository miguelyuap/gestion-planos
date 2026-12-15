'use client';

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  Wand2,
} from 'lucide-react';
import {
  FREEFORM_PART_CATALOG,
  createFreeformPart,
} from '../blueprint-engine/freeform.builder';
import type {
  FreeformPart,
  FreeformPartType,
} from '../blueprint-engine/design-schema';

export interface FreeformPartsPanelProps {
  mode: 'parametric' | 'freeform';
  parts: FreeformPart[];
  selectedPartIds: string[];
  canUndo: boolean;
  canRedo: boolean;
  onConvertTemplateToFreeform: () => void;
  onStartBlankFreeform: () => void;
  onReturnToParametric: () => void;
  onSelectPartId: (id: string, multi: boolean) => void;
  onUpdateParts: (nextParts: FreeformPart[]) => void;
  onUndo: () => void;
  onRedo: () => void;
}

export function FreeformPartsPanel({
  mode,
  parts,
  selectedPartIds,
  canUndo,
  canRedo,
  onConvertTemplateToFreeform,
  onStartBlankFreeform,
  onReturnToParametric,
  onSelectPartId,
  onUpdateParts,
  onUndo,
  onRedo,
}: FreeformPartsPanelProps) {
  const [newPartType, setNewPartType] = useState<FreeformPartType>('shelf');

  if (mode === 'parametric') {
    return (
      <div className="space-y-3 text-xs">
        <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2 text-sky-300 font-semibold">
            <Wand2 className="w-4 h-4" />
            <span>Constructor Libre por Piezas</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Actualmente estás usando una plantilla paramétrica rápida. Puedes
            convertir sus piezas actuales en <strong>piezas independientes editables</strong> o
            empezar un diseño libre desde cero.
          </p>
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={onConvertTemplateToFreeform}
              className="w-full py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition"
            >
              Convertir diseño actual a Piezas Libres
            </button>
            <button
              type="button"
              onClick={onStartBlankFreeform}
              className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium text-xs transition"
            >
              Iniciar Módulo Base Libre (5 piezas)
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activePart =
    parts.find((p) => p.id === selectedPartIds[0]) ?? parts[0] ?? null;

  const handleAddPart = () => {
    const created = createFreeformPart(newPartType, parts.length);
    const next = [...parts, created];
    onUpdateParts(next);
    onSelectPartId(created.id, false);
  };

  const handleDuplicate = (part: FreeformPart) => {
    const copy: FreeformPart = {
      ...part,
      id: `free-copy-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: `${part.name} (Copia)`,
      positionMm: [
        part.positionMm[0] + 40,
        part.positionMm[1] + 40,
        part.positionMm[2],
      ],
      order: parts.length,
    };
    onUpdateParts([...parts, copy]);
    onSelectPartId(copy.id, false);
  };

  const handleDelete = (id: string) => {
    const next = parts
      .filter((p) => p.id !== id)
      .map((p, idx) => ({ ...p, order: idx }));
    onUpdateParts(next);
  };

  const handleMoveOrder = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= parts.length) return;
    const next = [...parts];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    onUpdateParts(next.map((p, idx) => ({ ...p, order: idx })));
  };

  const updateActivePart = (patch: Partial<FreeformPart>) => {
    if (!activePart) return;
    onUpdateParts(
      parts.map((p) => (p.id === activePart.id ? { ...p, ...patch } : p))
    );
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Mode Header + Undo/Redo */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Deshacer"
            className="p-1.5 rounded-md bg-slate-900 border border-slate-700 text-slate-300 disabled:opacity-35 hover:text-white"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Rehacer"
            className="p-1.5 rounded-md bg-slate-900 border border-slate-700 text-slate-300 disabled:opacity-35 hover:text-white"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] text-emerald-400 font-semibold ml-1">
            Modo Libre ({parts.length})
          </span>
        </div>
        <button
          type="button"
          onClick={onReturnToParametric}
          className="text-[11px] text-slate-400 hover:text-sky-400 underline"
        >
          Volver a Plantillas
        </button>
      </div>

      {/* Add Independent Piece */}
      <div className="flex gap-1.5">
        <select
          value={newPartType}
          onChange={(e) => setNewPartType(e.target.value as FreeformPartType)}
          className="flex-1 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-sky-400"
        >
          {FREEFORM_PART_CATALOG.map((item) => (
            <option key={item.partType} value={item.partType}>
              {item.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleAddPart}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold shrink-0 transition"
        >
          <Plus className="w-3.5 h-3.5" />
          Agregar
        </button>
      </div>

      {/* Parts Tree List */}
      <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
        {parts.map((part, idx) => {
          const isSelected = selectedPartIds.includes(part.id);
          return (
            <div
              key={part.id}
              onClick={(e) => onSelectPartId(part.id, e.shiftKey)}
              className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border cursor-pointer transition ${
                isSelected
                  ? 'bg-sky-500/20 border-sky-400 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3 h-3 rounded-sm border border-slate-500 shrink-0"
                  style={{ backgroundColor: part.material.colorHex }}
                />
                <div className="truncate">
                  <span className="font-mono text-[10px] text-sky-400 mr-1">
                    {part.partCode}
                  </span>
                  <span className="font-medium">{part.name}</span>
                </div>
              </div>
              <div
                className="flex items-center gap-0.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => handleMoveOrder(idx, -1)}
                  disabled={idx === 0}
                  className="p-1 text-slate-400 hover:text-white disabled:opacity-25"
                  title="Subir"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveOrder(idx, 1)}
                  disabled={idx === parts.length - 1}
                  className="p-1 text-slate-400 hover:text-white disabled:opacity-25"
                  title="Bajar"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateParts(
                      parts.map((p) =>
                        p.id === part.id ? { ...p, visible: !p.visible } : p
                      )
                    )
                  }
                  className="p-1 text-slate-400 hover:text-sky-300"
                  title={part.visible ? 'Ocultar' : 'Mostrar'}
                >
                  {part.visible ? (
                    <Eye className="w-3 h-3" />
                  ) : (
                    <EyeOff className="w-3 h-3 text-slate-600" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(part)}
                  className="p-1 text-slate-400 hover:text-emerald-300"
                  title="Duplicar"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(part.id)}
                  className="p-1 text-slate-400 hover:text-rose-400"
                  title="Eliminar"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Part Dimensions, Position & Orientation Editor (mm / deg) */}
      {activePart && (
        <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={activePart.name}
              onChange={(e) => updateActivePart({ name: e.target.value })}
              className="flex-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-semibold text-white"
            />
            <select
              value={activePart.openBehavior}
              onChange={(e) =>
                updateActivePart({
                  openBehavior: e.target.value as FreeformPart['openBehavior'],
                })
              }
              className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
              title="Comportamiento al abrir frentes"
            >
              <option value="none">Fija</option>
              <option value="hinge_left">Bisagra Izq.</option>
              <option value="hinge_right">Bisagra Der.</option>
              <option value="drawer_slide">Cajón Desliz.</option>
            </select>
          </div>

          {/* Size (mm) */}
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block mb-1">
              Dimensiones (mm): Ancho × Alto × Fondo/Espesor
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['X (Ancho)', 'Y (Alto)', 'Z (Fondo)'] as const).map(
                (lbl, axis) => (
                  <label key={lbl} className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">{lbl}</span>
                    <input
                      type="number"
                      min={4}
                      max={6000}
                      step={1}
                      value={Math.round(activePart.sizeMm[axis])}
                      onChange={(e) => {
                        const val = Math.max(4, Number(e.target.value) || 18);
                        const next: [number, number, number] = [
                          ...activePart.sizeMm,
                        ];
                        next[axis] = val;
                        updateActivePart({ sizeMm: next });
                      }}
                      className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-mono text-right text-white"
                    />
                  </label>
                )
              )}
            </div>
          </div>

          {/* Position (mm) */}
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block mb-1">
              Posición Centro (mm): X, Y (altura), Z
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['X', 'Y', 'Z'] as const).map((lbl, axis) => (
                <label key={lbl} className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">{lbl}</span>
                  <input
                    type="number"
                    step={10}
                    value={Math.round(activePart.positionMm[axis])}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      const next: [number, number, number] = [
                        ...activePart.positionMm,
                      ];
                      next[axis] = val;
                      updateActivePart({ positionMm: next });
                    }}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-mono text-right text-white"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Rotation (deg) */}
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block mb-1">
              Orientación / Rotación (grados)
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['Rot X', 'Rot Y', 'Rot Z'] as const).map((lbl, axis) => (
                <label key={lbl} className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">{lbl}</span>
                  <input
                    type="number"
                    step={15}
                    value={Math.round(activePart.rotationDeg[axis])}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      const next: [number, number, number] = [
                        ...activePart.rotationDeg,
                      ];
                      next[axis] = val;
                      updateActivePart({ rotationDeg: next });
                    }}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-mono text-right text-white"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
