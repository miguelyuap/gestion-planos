'use client';

import React from 'react';
import { Home, Move, AlignVerticalJustifyStart } from 'lucide-react';
import type { RoomEnvironmentConfig } from '../blueprint-engine/design-schema';
import type { GeneratedBlueprint } from '../blueprint-engine/types';
import { clampFurnitureToRoom } from '../viewer-3d/room-environment';

export interface RoomEnvironmentPanelProps {
  config: RoomEnvironmentConfig;
  boundingBoxM: GeneratedBlueprint['boundingBoxM'];
  onChange: (next: RoomEnvironmentConfig) => void;
}

const WALL_COLORS = [
  { label: 'Blanco Hueso', hex: '#e2e8f0' },
  { label: 'Crema Arena', hex: '#e7e0d3' },
  { label: 'Gris Concreto', hex: '#94a3b8' },
  { label: 'Salvia Claro', hex: '#cbd5c0' },
];

const FLOOR_COLORS = [
  { label: 'Madera Roble', hex: '#b89b78' },
  { label: 'Porcelanato Gris', hex: '#64748b' },
  { label: 'Nogal Piso', hex: '#6b4f3a' },
  { label: 'Mármol Claro', hex: '#cbd5e1' },
];

export function RoomEnvironmentPanel({
  config,
  boundingBoxM,
  onChange,
}: RoomEnvironmentPanelProps) {
  const update = (patch: Partial<RoomEnvironmentConfig>) =>
    onChange({ ...config, ...patch });

  const placement = clampFurnitureToRoom(config, boundingBoxM);

  const snapBackWall = () => {
    const targetZ = Math.round(
      -config.depthMm / 2 + (boundingBoxM.depthZ * 1000) / 2
    );
    update({
      furnitureOffsetMm: [
        config.furnitureOffsetMm[0],
        0,
        targetZ,
      ],
    });
  };

  const snapBackLeftCorner = () => {
    const targetX = Math.round(
      -config.widthMm / 2 + (boundingBoxM.widthX * 1000) / 2
    );
    const targetZ = Math.round(
      -config.depthMm / 2 + (boundingBoxM.depthZ * 1000) / 2
    );
    update({
      furnitureOffsetMm: [targetX, 0, targetZ],
    });
  };

  const centerInRoom = () => {
    update({ furnitureOffsetMm: [0, 0, 0] });
  };

  return (
    <div className="space-y-3.5 text-xs">
      {/* Studio vs Room Mode */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-950 border border-slate-800">
        <button
          type="button"
          onClick={() => update({ mode: 'studio' })}
          className={`py-1.5 px-2.5 rounded-md font-semibold transition ${
            config.mode === 'studio'
              ? 'bg-sky-500 text-slate-950'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Estudio / Taller
        </button>
        <button
          type="button"
          onClick={() => update({ mode: 'room' })}
          className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md font-semibold transition ${
            config.mode === 'room'
              ? 'bg-sky-500 text-slate-950'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Home className="w-3.5 h-3.5" />
          Habitación 3D
        </button>
      </div>

      {config.mode === 'studio' ? (
        <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 text-[11px] text-slate-400">
          Modo <strong>Estudio / Taller</strong> activo (cuadrícula métrica limpia). Cambia a <strong>Habitación 3D</strong> para previsualizar el mueble dentro de un espacio real con muros y piso.
        </div>
      ) : (
        <>
          {/* Room Dimensions */}
          <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
              Dimensiones de la Habitación (cm)
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['Ancho', 'widthMm', 150, 1200],
                  ['Largo', 'depthMm', 150, 1200],
                  ['Alto Muros', 'heightMm', 200, 500],
                ] as const
              ).map(([lbl, field, minCm, maxCm]) => (
                <label key={field} className="space-y-1">
                  <span className="text-[10px] text-slate-400">{lbl}</span>
                  <input
                    type="number"
                    min={minCm}
                    max={maxCm}
                    step={10}
                    value={Math.round(config[field] / 10)}
                    onChange={(e) => {
                      const cm = Math.min(
                        maxCm,
                        Math.max(minCm, Number(e.target.value) || minCm)
                      );
                      update({ [field]: cm * 10 });
                    }}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-mono text-right text-white"
                  />
                </label>
              ))}
            </div>

            {/* Visible Walls Toggles */}
            <div className="flex flex-wrap gap-2 pt-1.5 border-t border-slate-800/80">
              {(
                [
                  ['showBackWall', 'Muro Trasero'],
                  ['showLeftWall', 'Muro Izq.'],
                  ['showRightWall', 'Muro Der.'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={config[key]}
                    onChange={(e) => update({ [key]: e.target.checked })}
                    className="accent-sky-500"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          {/* Furniture Placement inside Room */}
          <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                <Move className="w-3.5 h-3.5" />
                Posición del Mueble (cm)
              </span>
              {placement.collidedWall && (
                <span className="text-[10px] font-semibold text-amber-400">
                  Tope con muro
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={snapBackWall}
                className="py-1 px-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-200"
              >
                Pegar Atrás
              </button>
              <button
                type="button"
                onClick={snapBackLeftCorner}
                className="py-1 px-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-200"
              >
                Esquina Izq.
              </button>
              <button
                type="button"
                onClick={centerInRoom}
                className="py-1 px-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-200"
              >
                Centrar
              </button>
            </div>

            {/* X & Z Sliders */}
            <div className="space-y-2">
              <div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Desplazar X (Izq ↔ Der)</span>
                  <span className="font-mono text-sky-400">
                    {(placement.offsetMm[0] / 10).toFixed(0)} cm
                  </span>
                </div>
                <input
                  type="range"
                  min={-config.widthMm / 2}
                  max={config.widthMm / 2}
                  step={50}
                  value={placement.offsetMm[0]}
                  onChange={(e) =>
                    update({
                      furnitureOffsetMm: [
                        Number(e.target.value),
                        config.furnitureOffsetMm[1],
                        config.furnitureOffsetMm[2],
                      ],
                    })
                  }
                  className="w-full accent-sky-500 h-1.5 bg-slate-800 rounded cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Desplazar Z (Fondo ↔ Frente)</span>
                  <span className="font-mono text-sky-400">
                    {(placement.offsetMm[2] / 10).toFixed(0)} cm
                  </span>
                </div>
                <input
                  type="range"
                  min={-config.depthMm / 2}
                  max={config.depthMm / 2}
                  step={50}
                  value={placement.offsetMm[2]}
                  onChange={(e) =>
                    update({
                      furnitureOffsetMm: [
                        config.furnitureOffsetMm[0],
                        config.furnitureOffsetMm[1],
                        Number(e.target.value),
                      ],
                    })
                  }
                  className="w-full accent-sky-500 h-1.5 bg-slate-800 rounded cursor-pointer"
                />
              </div>
            </div>

            {/* Live Clearances Readout */}
            <div className="grid grid-cols-3 gap-1.5 pt-1 text-center font-mono text-[10px]">
              <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
                <div className="text-slate-500 font-sans">Muro Izq.</div>
                <div className="text-sky-300 font-bold">
                  {(placement.clearancesMm.left / 10).toFixed(1)} cm
                </div>
              </div>
              <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
                <div className="text-slate-500 font-sans">Muro Tras.</div>
                <div className="text-emerald-300 font-bold">
                  {(placement.clearancesMm.back / 10).toFixed(1)} cm
                </div>
              </div>
              <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
                <div className="text-slate-500 font-sans">Muro Der.</div>
                <div className="text-sky-300 font-bold">
                  {(placement.clearancesMm.right / 10).toFixed(1)} cm
                </div>
              </div>
            </div>

            {/* Collision & Guides toggles */}
            <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.snapToWalls}
                  onChange={(e) => update({ snapToWalls: e.target.checked })}
                  className="accent-sky-500"
                />
                Tope con muros
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showAlignmentGuides}
                  onChange={(e) =>
                    update({ showAlignmentGuides: e.target.checked })
                  }
                  className="accent-sky-500"
                />
                <AlignVerticalJustifyStart className="w-3 h-3 text-sky-400" />
                Guías
              </label>
            </div>
          </div>

          {/* Wall & Floor Colors */}
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800 space-y-1.5">
              <span className="text-[10px] text-slate-400 font-semibold">
                Color Muros
              </span>
              <div className="flex gap-1.5">
                {WALL_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    onClick={() => update({ wallColorHex: c.hex })}
                    style={{ backgroundColor: c.hex }}
                    className={`w-5 h-5 rounded border ${
                      config.wallColorHex === c.hex
                        ? 'border-sky-400 ring-2 ring-sky-400/50'
                        : 'border-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800 space-y-1.5">
              <span className="text-[10px] text-slate-400 font-semibold">
                Color Piso
              </span>
              <div className="flex gap-1.5">
                {FLOOR_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    onClick={() => update({ floorColorHex: c.hex })}
                    style={{ backgroundColor: c.hex }}
                    className={`w-5 h-5 rounded border ${
                      config.floorColorHex === c.hex
                        ? 'border-sky-400 ring-2 ring-sky-400/50'
                        : 'border-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
