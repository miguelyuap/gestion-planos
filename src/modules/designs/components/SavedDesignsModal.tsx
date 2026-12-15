'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Cloud,
  Copy,
  FolderOpen,
  HardDrive,
  Loader2,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { DesignDocument } from '../../blueprint-engine/design-schema';
import {
  deleteSavedDesign,
  duplicateSavedDesign,
  listSavedDesigns,
  saveDesignDocument,
  type SavedDesignRecord,
} from '../designs.service';

export interface SavedDesignsModalProps {
  open: boolean;
  onClose: () => void;
  currentDocument: DesignDocument;
  onLoadDesign: (record: SavedDesignRecord) => void;
  onDesignSaved: (record: SavedDesignRecord) => void;
}

export function SavedDesignsModal({
  open,
  onClose,
  currentDocument,
  onLoadDesign,
  onDesignSaved,
}: SavedDesignsModalProps) {
  const [records, setRecords] = useState<SavedDesignRecord[]>([]);
  const [source, setSource] = useState<'supabase' | 'local'>('local');
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [designName, setDesignName] = useState<string>(currentDocument.name);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [modeFilter, setModeFilter] = useState<'all' | 'parametric' | 'freeform'>('all');

  const refreshList = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await listSavedDesigns();
      setRecords(res.records);
      setSource(res.source);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los diseños guardados.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setDesignName(currentDocument.name);
      setSuccessMsg(null);
      refreshList();
    }
  }, [open, currentDocument.name, refreshList]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (modeFilter !== 'all' && rec.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        rec.category.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, modeFilter]);

  if (!open) return null;

  const handleSave = async (asNewCopy: boolean) => {
    const trimmed = designName.trim();
    if (!trimmed) {
      setErrorMsg('Ingresa un nombre para guardar el diseño.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const saved = await saveDesignDocument(
        { ...currentDocument, name: trimmed },
        { asNewCopy }
      );
      onDesignSaved(saved);
      setSuccessMsg(
        asNewCopy
          ? `Copia "${saved.title}" guardada correctamente.`
          : `Diseño "${saved.title}" guardado en ${saved.storageSource === 'supabase' ? 'Supabase Cloud' : 'almacenamiento local'}.`
      );
      await refreshList();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al guardar el diseño.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (rec: SavedDesignRecord) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await duplicateSavedDesign(rec);
      await refreshList();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo duplicar el diseño.'
      );
      setLoading(false);
    }
  };

  const handleDelete = async (rec: SavedDesignRecord) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await deleteSavedDesign(rec.id);
      await refreshList();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo eliminar el diseño.'
      );
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl bg-slate-900 border border-slate-700 text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-slate-950 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-sky-500/15 text-sky-400">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">
                  Mis Diseños Guardados
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 border border-slate-700 text-slate-300">
                  {source === 'supabase' ? (
                    <>
                      <Cloud className="w-3 h-3 text-emerald-400" />
                      Supabase Cloud
                    </>
                  ) : (
                    <>
                      <HardDrive className="w-3 h-3 text-amber-400" />
                      Local
                    </>
                  )}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Guarda piezas, medidas, herrajes, colores y entorno de habitación
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Save Current Design Bar */}
        <div className="p-4 bg-slate-950/70 border-b border-slate-800 space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={designName}
              onChange={(e) => setDesignName(e.target.value)}
              placeholder="Nombre del diseño (ej. Cocina Integral Roble 240cm)"
              className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {currentDocument.id ? 'Actualizar' : 'Guardar'}
              </button>
              {currentDocument.id && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave(true)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium transition"
                >
                  Guardar como copia
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300">
              {successMsg}
            </div>
          )}
        </div>

        {/* Search & Filter */}
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre o categoría..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
            />
          </div>
          <div className="flex gap-1">
            {(
              [
                ['all', 'Todos'],
                ['parametric', 'Plantillas'],
                ['freeform', 'Modo Libre'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setModeFilter(k)}
                className={`px-2.5 py-1 rounded-md text-xs border transition ${
                  modeFilter === k
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Saved Designs List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
              Cargando diseños...
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No hay diseños guardados que coincidan. Usa el botón{' '}
              <strong>Guardar</strong> arriba para registrar tu diseño actual.
            </div>
          ) : (
            filteredRecords.map((rec) => {
              const isCurrent = currentDocument.id === rec.id;
              return (
                <div
                  key={rec.id}
                  className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 transition ${
                    isCurrent
                      ? 'bg-sky-500/10 border-sky-500/50'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-white truncate">
                        {rec.title}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          rec.mode === 'freeform'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                        }`}
                      >
                        {rec.mode === 'freeform'
                          ? `Libre (${rec.document.freeformParts.length} pzas)`
                          : rec.category}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap gap-2">
                      <span>
                        Actualizado:{' '}
                        {new Date(rec.updatedAt).toLocaleString('es-CO', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </span>
                      <span>
                        • Herrajes: {rec.document.hardware.enabled ? 'Sí' : 'No'}
                      </span>
                      <span>
                        • Entorno:{' '}
                        {rec.document.room.mode === 'room'
                          ? 'Habitación'
                          : 'Estudio'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadDesign(rec);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition"
                    >
                      Abrir
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(rec)}
                      title="Duplicar diseño"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-emerald-300 transition"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(rec)}
                      title="Eliminar diseño"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-rose-400 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
