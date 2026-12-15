'use client';

import React from 'react';
import { Wrench } from 'lucide-react';
import {
  HARDWARE_FINISH_VISUALS,
  type HandleStyle,
  type HardwareConfig,
  type HardwareFinish,
} from '../blueprint-engine/design-schema';

export interface HardwarePanelProps {
  config: HardwareConfig;
  onChange: (next: HardwareConfig) => void;
}

export function HardwarePanel({ config, onChange }: HardwarePanelProps) {
  const finishes = Object.keys(HARDWARE_FINISH_VISUALS) as HardwareFinish[];

  const update = (patch: Partial<HardwareConfig>) =>
    onChange({ ...config, ...patch });

  return (
    <div className="space-y-3.5 text-xs">
      {/* Master Toggle */}
      <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950/90 border border-slate-800">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-sky-400" />
          <div>
            <div className="font-semibold text-white">Herrajes Visibles 3D</div>
            <div className="text-[11px] text-slate-400">
              Jaladeras, bisagras, correderas y soportes
            </div>
          </div>
        </div>
        <input
          type="checkbox"
          checked={config.enabled}
          onChange={(e) => update({ enabled: e.target.checked })}
          className="w-4 h-4 accent-sky-500 cursor-pointer"
        />
      </div>

      {config.enabled && (
        <>
          {/* Hardware Metallic Finish */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Acabado Metálico
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {finishes.map((key) => {
                const vis = HARDWARE_FINISH_VISUALS[key];
                const active = config.finish === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => update({ finish: key })}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-slate-500 shrink-0"
                      style={{ backgroundColor: vis.colorHex }}
                    />
                    <span className="truncate text-[11px]">{vis.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Handles */}
          <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2.5">
            <label className="flex items-center justify-between font-semibold text-slate-200 cursor-pointer">
              <span>Jaladeras / Manijas</span>
              <input
                type="checkbox"
                checked={config.handles.enabled}
                onChange={(e) =>
                  update({
                    handles: { ...config.handles, enabled: e.target.checked },
                  })
                }
                className="accent-sky-500"
              />
            </label>

            {config.handles.enabled && (
              <div className="space-y-2 pt-1 border-t border-slate-800/80">
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['bar', 'Barra'],
                      ['knob', 'Pomo'],
                      ['edge_profile', 'Perfil Gola'],
                    ] as [HandleStyle, string][]
                  ).map(([st, label]) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        update({ handles: { ...config.handles, style: st } })
                      }
                      className={`py-1 px-2 rounded text-[11px] border transition ${
                        config.handles.style === st
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400 block mb-1">
                      Por puerta
                    </span>
                    <div className="flex gap-1">
                      {([1, 2] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() =>
                            update({
                              handles: { ...config.handles, countPerDoor: cnt },
                            })
                          }
                          className={`flex-1 py-1 rounded text-[11px] border ${
                            config.handles.countPerDoor === cnt
                              ? 'bg-sky-500 text-slate-950 font-bold border-sky-400'
                              : 'bg-slate-900 border-slate-800 text-slate-300'
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block mb-1">
                      Por cajón
                    </span>
                    <div className="flex gap-1">
                      {([1, 2] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() =>
                            update({
                              handles: { ...config.handles, countPerDrawer: cnt },
                            })
                          }
                          className={`flex-1 py-1 rounded text-[11px] border ${
                            config.handles.countPerDrawer === cnt
                              ? 'bg-sky-500 text-slate-950 font-bold border-sky-400'
                              : 'bg-slate-900 border-slate-800 text-slate-300'
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {config.handles.style !== 'knob' && (
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Largo jaladera</span>
                      <span className="font-mono text-sky-400">
                        {config.handles.lengthMm} mm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={64}
                      max={320}
                      step={16}
                      value={config.handles.lengthMm}
                      onChange={(e) =>
                        update({
                          handles: {
                            ...config.handles,
                            lengthMm: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-sky-500 h-1.5 bg-slate-800 rounded cursor-pointer"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Hinges */}
          <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
            <label className="flex items-center justify-between font-semibold text-slate-200 cursor-pointer">
              <span>Bisagras de Cazoleta (35 mm)</span>
              <input
                type="checkbox"
                checked={config.hinges.enabled}
                onChange={(e) =>
                  update({
                    hinges: { ...config.hinges, enabled: e.target.checked },
                  })
                }
                className="accent-sky-500"
              />
            </label>
            {config.hinges.enabled && (
              <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.hinges.autoCountByHeight}
                    onChange={(e) =>
                      update({
                        hinges: {
                          ...config.hinges,
                          autoCountByHeight: e.target.checked,
                        },
                      })
                    }
                    className="accent-sky-500"
                  />
                  <span>Calcular cantidad automáticamente según altura</span>
                </label>
                {!config.hinges.autoCountByHeight && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      Bisagras por puerta:
                    </span>
                    <input
                      type="number"
                      min={2}
                      max={5}
                      value={config.hinges.manualCountPerDoor}
                      onChange={(e) =>
                        update({
                          hinges: {
                            ...config.hinges,
                            manualCountPerDoor: Math.min(
                              5,
                              Math.max(2, Number(e.target.value) || 2)
                            ),
                          },
                        })
                      }
                      className="w-16 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-right font-mono text-white"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Drawer Slides & Shelf Supports */}
          <div className="grid grid-cols-1 gap-2">
            <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-200">
                  Correderas de Cajón
                </div>
                <div className="flex gap-1 mt-1">
                  {(['telescopic', 'undermount'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        update({
                          drawerSlides: { ...config.drawerSlides, style: st },
                        })
                      }
                      className={`px-2 py-0.5 rounded text-[10px] border ${
                        config.drawerSlides.style === st
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {st === 'telescopic' ? 'Telescópica' : 'Oculta'}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="checkbox"
                checked={config.drawerSlides.enabled}
                onChange={(e) =>
                  update({
                    drawerSlides: {
                      ...config.drawerSlides,
                      enabled: e.target.checked,
                    },
                  })
                }
                className="accent-sky-500"
              />
            </div>

            <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-200">
                  Soportes de Entrepaño
                </div>
                <div className="flex gap-1 mt-1">
                  {(['pin', 'bracket'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        update({
                          shelfSupports: { ...config.shelfSupports, style: st },
                        })
                      }
                      className={`px-2 py-0.5 rounded text-[10px] border ${
                        config.shelfSupports.style === st
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      {st === 'pin' ? 'Pin Metálico' : 'Escuadra'}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="checkbox"
                checked={config.shelfSupports.enabled}
                onChange={(e) =>
                  update({
                    shelfSupports: {
                      ...config.shelfSupports,
                      enabled: e.target.checked,
                    },
                  })
                }
                className="accent-sky-500"
              />
            </div>

            {/* Feet / Plinth */}
            <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
              <label className="flex items-center justify-between font-semibold text-slate-200 cursor-pointer">
                <span>Patas Niveladoras / Zócalo</span>
                <input
                  type="checkbox"
                  checked={config.feet.enabled}
                  onChange={(e) =>
                    update({
                      feet: { ...config.feet, enabled: e.target.checked },
                    })
                  }
                  className="accent-sky-500"
                />
              </label>
              {config.feet.enabled && (
                <div className="flex items-center gap-2 pt-1 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        feet: { ...config.feet, style: 'adjustable_legs' },
                      })
                    }
                    className={`flex-1 py-1 rounded text-[11px] border ${
                      config.feet.style === 'adjustable_legs'
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    Patas Reg.
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      update({ feet: { ...config.feet, style: 'plinth' } })
                    }
                    className={`flex-1 py-1 rounded text-[11px] border ${
                      config.feet.style === 'plinth'
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    Zócalo
                  </button>
                  <input
                    type="number"
                    min={40}
                    max={200}
                    step={10}
                    value={config.feet.heightMm}
                    onChange={(e) =>
                      update({
                        feet: {
                          ...config.feet,
                          heightMm: Math.min(
                            200,
                            Math.max(40, Number(e.target.value) || 100)
                          ),
                        },
                      })
                    }
                    className="w-16 px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-right font-mono text-white"
                    title="Altura en mm"
                  />
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
