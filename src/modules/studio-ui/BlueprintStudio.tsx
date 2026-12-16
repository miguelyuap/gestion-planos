'use client';

import React, { useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  BedDouble,
  BookOpen,
  Box,
  Boxes,
  Compass,
  DoorOpen,
  Eye,
  Fence,
  FileSpreadsheet,
  FolderOpen,
  Grid,
  Home,
  Layers,
  LogOut,
  Maximize2,
  Printer,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  Table2,
  TrendingUp,
  Utensils,
  Wrench,
} from 'lucide-react';
import { signOutAction } from '../auth/actions/auth.actions';
import { buildPresetSession } from '../auth/services/auth.service';
import type { AuthenticatedSession } from '../auth/types/auth.types';
import {
  CATEGORY_METADATA,
  DEFAULT_KITCHEN_PARAMS,
  DEFAULT_PARAMS_BY_CATEGORY,
  generateBlueprint,
} from '../blueprint-engine';
import {
  DEFAULT_HARDWARE_CONFIG,
  DEFAULT_ROOM_CONFIG,
  applyPartMaterialOverrides,
  type DesignDocument,
  type FreeformPart,
  type HardwareConfig,
  type PartMaterialConfig,
  type RoomEnvironmentConfig,
} from '../blueprint-engine/design-schema';
import {
  buildBlueprintFromFreeformParts,
  convertBlueprintToFreeformParts,
  createStarterFreeformParts,
} from '../blueprint-engine/freeform.builder';
import { applyHardwareToBlueprint } from '../blueprint-engine/hardware.generator';
import { parseRequirementIntent } from '../blueprint-engine/intent-parser';
import type {
  BlueprintParams,
  Part3D,
  StructureCategory,
} from '../blueprint-engine/types';
import { SavedDesignsModal } from '../designs/components/SavedDesignsModal';
import type { SavedDesignRecord } from '../designs/designs.service';
import { LicenseBadge } from '../licensing/components/LicenseBadge';
import { LicenseManagerModal } from '../licensing/components/LicenseManagerModal';
import { buildLicenseStatusFromRecord } from '../licensing/services/license.service';
import type { LicenseStatusResponse } from '../licensing/types/license.types';
import {
  BlueprintCanvas,
  type BlueprintCanvasHandle,
  type CameraViewPreset,
} from '../viewer-3d/BlueprintCanvas';
import { CutListModal } from './CutListModal';
import { FreeformPartsPanel } from './FreeformPartsPanel';
import { HardwarePanel } from './HardwarePanel';
import { ParameterForm } from './ParameterForm';
import { PartMaterialEditor } from './PartMaterialEditor';
import { Print3DModal } from './Print3DModal';
import { RoomEnvironmentPanel } from './RoomEnvironmentPanel';

type SidebarTab = 'design' | 'parts' | 'hardware' | 'room';

const CATEGORY_ICONS: Record<StructureCategory, React.ReactNode> = {
  roof: <Home className="w-4 h-4" />,
  table: <Table2 className="w-4 h-4" />,
  kitchen_cabinet: <Utensils className="w-4 h-4" />,
  closet: <Archive className="w-4 h-4" />,
  door: <DoorOpen className="w-4 h-4" />,
  frame: <Grid className="w-4 h-4" />,
  stairs: <TrendingUp className="w-4 h-4" />,
  bed: <BedDouble className="w-4 h-4" />,
  bookshelf: <BookOpen className="w-4 h-4" />,
  sliding_gate: <Fence className="w-4 h-4" />,
};

export interface BlueprintStudioProps {
  initialSession?: AuthenticatedSession;
  initialLicense?: LicenseStatusResponse;
}

export function BlueprintStudio({
  initialSession,
  initialLicense,
}: BlueprintStudioProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const canvasRef = useRef<BlueprintCanvasHandle | null>(null);

  const defaultSession = useMemo(
    () => initialSession ?? buildPresetSession('active_pro'),
    [initialSession]
  );

  const defaultLicense = useMemo(
    () =>
      initialLicense ??
      buildLicenseStatusFromRecord({
        tenantId: defaultSession.globalTenantId,
        planCode: defaultSession.planCode,
        isTrial: defaultSession.isTrial,
        validFromIso: defaultSession.validFromIso,
        validToIso: defaultSession.validToIso,
        lastLicenseKey: defaultSession.lastLicenseKey,
        activeHistory: defaultSession.activeHistory,
      }),
    [initialLicense, defaultSession]
  );

  const [licenseState, setLicenseState] =
    useState<LicenseStatusResponse>(defaultLicense);
  const [licenseModalOpen, setLicenseModalOpen] = useState<boolean>(false);

  // Unified Design Document State (v2)
  const [designId, setDesignId] = useState<string | undefined>(undefined);
  const [designName, setDesignName] = useState<string>(
    'Mueble de Cocina Modular 150 cm'
  );
  const [designMode, setDesignMode] = useState<'parametric' | 'freeform'>(
    'parametric'
  );
  const [promptText, setPromptText] = useState<string>(
    'Voy a hacer un mueble de cocina de 150 cm de ancho por 90 de alto y 60 de fondo con 3 cajones'
  );
  const [params, setParams] = useState<BlueprintParams>(DEFAULT_KITCHEN_PARAMS);
  const [interpretationMessage, setInterpretationMessage] = useState<string>(
    'Mueble de cocina de 150 × 90 × 60 cm con 2 puertas y 3 cajones.'
  );

  // Freeform Independent Parts + Undo/Redo History (Requirement 4)
  const [freeformParts, setFreeformParts] = useState<FreeformPart[]>([]);
  const [pastHistory, setPastHistory] = useState<FreeformPart[][]>([]);
  const [futureHistory, setFutureHistory] = useState<FreeformPart[][]>([]);

  // Per-Part Material Overrides (Requirement 5)
  const [partMaterialOverrides, setPartMaterialOverrides] = useState<
    Record<string, PartMaterialConfig>
  >({});

  // Visible Configurable Hardware (Requirement 1)
  const [hardwareConfig, setHardwareConfig] = useState<HardwareConfig>(
    DEFAULT_HARDWARE_CONFIG
  );

  // Room / Context Environment (Requirement 3)
  const [roomConfig, setRoomConfig] =
    useState<RoomEnvironmentConfig>(DEFAULT_ROOM_CONFIG);

  // UI & Viewport States
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('design');
  const [mobilePanelOpen, setMobilePanelOpen] = useState<boolean>(false);
  const [cameraView, setCameraView] = useState<CameraViewPreset>('perspective');
  const [xrayMode, setXrayMode] = useState<boolean>(false);
  const [openFronts, setOpenFronts] = useState<boolean>(false);
  const [showDimensions, setShowDimensions] = useState<boolean>(true);
  const [explosionFactor, setExplosionFactor] = useState<number>(0);
  const [selectedPartIds, setSelectedPartIds] = useState<string[]>([]);
  const [cutListModalOpen, setCutListModalOpen] = useState<boolean>(false);
  const [print3DModalOpen, setPrint3DModalOpen] = useState<boolean>(false);
  const [savedDesignsModalOpen, setSavedDesignsModalOpen] =
    useState<boolean>(false);

  // Build Final 3D Blueprint Pipeline: Base (Parametric or Freeform) -> Hardware -> Per-Part Materials
  const baseBlueprint = useMemo(
    () =>
      designMode === 'freeform'
        ? buildBlueprintFromFreeformParts(freeformParts, designName)
        : generateBlueprint(params),
    [designMode, freeformParts, designName, params]
  );

  const blueprint = useMemo(() => {
    const withHardware = applyHardwareToBlueprint(baseBlueprint, hardwareConfig);
    return applyPartMaterialOverrides(withHardware, partMaterialOverrides);
  }, [baseBlueprint, hardwareConfig, partMaterialOverrides]);

  const selectedParts = useMemo(() => {
    if (selectedPartIds.length === 0) return [];
    const set = new Set(selectedPartIds);
    return blueprint.parts.filter((p) => set.has(p.id));
  }, [blueprint.parts, selectedPartIds]);

  const currentDesignDocument: DesignDocument = useMemo(
    () => ({
      schemaVersion: 2,
      id: designId,
      name: designName,
      mode: designMode,
      templateParams: params,
      freeformParts,
      partMaterialOverrides,
      hardware: hardwareConfig,
      room: roomConfig,
    }),
    [
      designId,
      designName,
      designMode,
      params,
      freeformParts,
      partMaterialOverrides,
      hardwareConfig,
      roomConfig,
    ]
  );

  // Freeform History Helpers
  const pushFreeformParts = (nextParts: FreeformPart[]) => {
    setPastHistory((prev) => [...prev.slice(-24), freeformParts]);
    setFutureHistory([]);
    setFreeformParts(nextParts);
  };

  const handleUndoFreeform = () => {
    if (pastHistory.length === 0) return;
    const previous = pastHistory[pastHistory.length - 1];
    setPastHistory((prev) => prev.slice(0, -1));
    setFutureHistory((prev) => [freeformParts, ...prev.slice(0, 24)]);
    setFreeformParts(previous);
  };

  const handleRedoFreeform = () => {
    if (futureHistory.length === 0) return;
    const next = futureHistory[0];
    setFutureHistory((prev) => prev.slice(1));
    setPastHistory((prev) => [...prev.slice(-24), freeformParts]);
    setFreeformParts(next);
  };

  // Mode Conversions
  const handleConvertTemplateToFreeform = () => {
    const converted = convertBlueprintToFreeformParts(
      applyPartMaterialOverrides(baseBlueprint, partMaterialOverrides)
    );
    setPastHistory([]);
    setFutureHistory([]);
    setFreeformParts(converted);
    setPartMaterialOverrides({});
    setDesignMode('freeform');
    setSidebarTab('parts');
    setSelectedPartIds(converted[0] ? [converted[0].id] : []);
  };

  const handleStartBlankFreeform = () => {
    const starter = createStarterFreeformParts();
    setPastHistory([]);
    setFutureHistory([]);
    setFreeformParts(starter);
    setPartMaterialOverrides({});
    setDesignName('Módulo Personalizado Libre');
    setDesignMode('freeform');
    setSidebarTab('parts');
    setSelectedPartIds(starter[0] ? [starter[0].id] : []);
  };

  const handleGenerateFromPrompt = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!promptText.trim()) return;

    const parsed = parseRequirementIntent(promptText);
    setDesignMode('parametric');
    setParams(parsed.params);
    setDesignName(CATEGORY_METADATA[parsed.params.category].label);
    setInterpretationMessage(parsed.interpretationSummary);
    setPartMaterialOverrides({});
    setSelectedPartIds([]);
    setExplosionFactor(0);
    setMobilePanelOpen(false);
  };

  const handleSelectCategory = (category: StructureCategory) => {
    const nextParams = DEFAULT_PARAMS_BY_CATEGORY[category];
    setDesignMode('parametric');
    setParams(nextParams);
    setDesignName(CATEGORY_METADATA[category].label);
    setPromptText(CATEGORY_METADATA[category].examplePrompt);
    setInterpretationMessage(CATEGORY_METADATA[category].description);
    setPartMaterialOverrides({});
    setSelectedPartIds([]);
    setExplosionFactor(0);
    setOpenFronts(false);
  };

  // Selection Handlers (Single & Multi-Select with Shift)
  const handleSelectPartFromCanvas = (
    part: Part3D | null,
    multiSelect = false
  ) => {
    if (!part) {
      setSelectedPartIds([]);
      return;
    }
    if (multiSelect) {
      setSelectedPartIds((prev) =>
        prev.includes(part.id)
          ? prev.filter((id) => id !== part.id)
          : [...prev, part.id]
      );
    } else {
      setSelectedPartIds([part.id]);
    }
  };

  const handleSelectPartId = (id: string, multi: boolean) => {
    if (multi) {
      setSelectedPartIds((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      );
    } else {
      setSelectedPartIds([id]);
    }
  };

  // Per-Part Color & Finish Handlers (Requirement 5)
  const handleApplyMaterial = (
    partIds: string[],
    material: PartMaterialConfig
  ) => {
    if (designMode === 'freeform') {
      const idSet = new Set(partIds);
      pushFreeformParts(
        freeformParts.map((fp) =>
          idSet.has(fp.id) ? { ...fp, material } : fp
        )
      );
      return;
    }
    setPartMaterialOverrides((prev) => {
      const next = { ...prev };
      for (const id of partIds) {
        next[id] = material;
      }
      return next;
    });
  };

  const handleResetMaterial = (partIds: string[]) => {
    setPartMaterialOverrides((prev) => {
      const next = { ...prev };
      for (const id of partIds) {
        delete next[id];
      }
      return next;
    });
  };

  const handleApplyMaterialToLayer = (
    layer: Part3D['layer'],
    material: PartMaterialConfig
  ) => {
    const matchingIds = blueprint.parts
      .filter((p) => p.layer === layer)
      .map((p) => p.id);
    handleApplyMaterial(matchingIds, material);
  };

  // Load Saved Design (Requirement 6)
  const handleLoadSavedDesign = (record: SavedDesignRecord) => {
    const doc = record.document;
    setDesignId(record.id);
    setDesignName(record.title);
    setDesignMode(doc.mode);
    if (doc.templateParams) {
      setParams(doc.templateParams);
    }
    setFreeformParts(doc.freeformParts ?? []);
    setPastHistory([]);
    setFutureHistory([]);
    setPartMaterialOverrides(doc.partMaterialOverrides ?? {});
    setHardwareConfig(doc.hardware ?? DEFAULT_HARDWARE_CONFIG);
    setRoomConfig(doc.room ?? DEFAULT_ROOM_CONFIG);
    setSelectedPartIds([]);
    setExplosionFactor(0);
    setSidebarTab(doc.mode === 'freeform' ? 'parts' : 'design');
  };

  const handleSignOut = () => {
    startTransition(async () => {
      await signOutAction();
      router.push('/login');
      router.refresh();
    });
  };

  const supportsOpenableFronts =
    designMode === 'freeform' ||
    params.category === 'kitchen_cabinet' ||
    params.category === 'closet' ||
    params.category === 'door' ||
    params.category === 'bed' ||
    params.category === 'bookshelf' ||
    params.category === 'sliding_gate';

  const isExpiringSoon =
    licenseState.can_operate && licenseState.days_remaining <= 10;

  return (
    <div className="flex flex-col h-[100dvh] w-screen overflow-hidden bg-slate-950 text-slate-100">
      {/* Preventative License Expiration Alert Banner */}
      {isExpiringSoon && (
        <div className="no-print bg-amber-500/15 border-b border-amber-500/30 px-3 py-1.5 text-[11px] sm:text-xs text-amber-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 truncate">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">
              <strong>Aviso de Suscripción:</strong> Quedan{' '}
              <strong>{licenseState.days_remaining} días</strong> de vigencia en{' '}
              {licenseState.current_plan.name}.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLicenseModalOpen(true)}
            className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-bold text-[11px] shrink-0 hover:bg-amber-300 transition"
          >
            Renovar ahora
          </button>
        </div>
      )}

      {/* Top Header & Natural Language Requirement Bar */}
      <header className="no-print border-b border-slate-800 bg-slate-900/95 backdrop-blur px-3 sm:px-4 py-2.5 sm:py-3 z-20 shrink-0">
        <div className="max-w-[1800px] mx-auto flex flex-col lg:flex-row lg:items-center gap-2.5 sm:gap-3">
          {/* Brand Title + Mobile Action Buttons */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shadow-lg shadow-sky-500/20 shrink-0">
                <Compass className="w-4 h-4 sm:w-5 sm:h-5 text-slate-950" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <h1 className="text-xs sm:text-sm font-bold tracking-tight text-white">
                    GST-PLANOS 3D
                  </h1>
                  <span className="px-1.5 py-0.5 text-[9px] sm:text-[10px] font-mono uppercase rounded bg-sky-500/20 text-sky-300 border border-sky-500/30">
                    v2
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-slate-400 hidden sm:block truncate max-w-[200px]">
                  {defaultSession.tenantName}
                </p>
              </div>
            </div>

            {/* Mobile & Tablet Quick Controls */}
            <div className="flex lg:hidden items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMobilePanelOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  mobilePanelOpen
                    ? 'bg-sky-500 text-slate-950 border-sky-400'
                    : 'bg-slate-800/90 border-slate-700 text-sky-300'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {mobilePanelOpen ? '3D' : 'Panel'}
              </button>

              <button
                type="button"
                onClick={() => setSavedDesignsModalOpen(true)}
                title="Diseños guardados"
                className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-sky-300"
              >
                <FolderOpen className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setPrint3DModalOpen(true)}
                title="Imprimir Plano 3D"
                className="p-1.5 rounded-lg bg-sky-500/20 border border-sky-500/40 text-sky-300"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setCutListModalOpen(true)}
                title="Despiece"
                className="p-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                title="Cerrar sesión"
                className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 hover:text-rose-400"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Natural Language Input Form */}
          <form
            onSubmit={handleGenerateFromPrompt}
            className="flex-1 flex flex-row items-center gap-1.5 sm:gap-2"
          >
            <div className="relative flex-1">
              <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder='Ej: "Mueble de cocina 160x90x60 cm con 3 cajones", "Closet 200x220 cm"...'
                className="
                  w-full pl-8 sm:pl-9 pr-2.5 py-1.5 sm:py-2 text-xs sm:text-sm rounded-lg
                  bg-slate-950 border border-slate-700 text-slate-100
                  placeholder:text-slate-500 focus:outline-none focus:border-sky-400
                "
              />
            </div>
            <button
              type="submit"
              className="
                px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-sky-500 hover:bg-sky-400
                text-slate-950 font-semibold text-xs sm:text-sm shrink-0
                inline-flex items-center justify-center gap-1.5 transition shadow-md shadow-sky-500/10
              "
            >
              <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Generar 3D</span>
            </button>
          </form>

          {/* Desktop Action Bar: Saved Designs, Print 3D, Cut-List, License, Logout */}
          <div className="hidden lg:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSavedDesignsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold transition"
            >
              <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
              Diseños
            </button>

            <button
              type="button"
              onClick={() => setPrint3DModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-semibold transition"
            >
              <Printer className="w-3.5 h-3.5" />
              Plano 3D
            </button>

            <button
              type="button"
              onClick={() => setCutListModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-semibold transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Despiece ({blueprint.parts.length})
            </button>

            <LicenseBadge
              license={licenseState}
              onClick={() => setLicenseModalOpen(true)}
            />

            <button
              type="button"
              onClick={handleSignOut}
              title={`Cerrar sesión (${defaultSession.email})`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 hover:text-rose-300 transition"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-400" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace: Modular Tabbed Sidebar + 3D CAD Viewport */}
      <div className="no-print flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left Control Panel */}
        <aside
          className={`
            ${mobilePanelOpen ? 'flex' : 'hidden'} lg:flex
            w-full lg:w-[400px] border-b lg:border-b-0 lg:border-r border-slate-800
            bg-slate-900/95 lg:bg-slate-900/75 flex-col overflow-hidden
            max-h-[60dvh] lg:max-h-none z-20 shrink-0
          `}
        >
          {/* Modular Feature Tabs */}
          <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-950/90 shrink-0">
            {(
              [
                ['design', 'Plantilla', <SlidersHorizontal key="d" className="w-3.5 h-3.5" />],
                ['parts', 'Piezas', <Boxes key="p" className="w-3.5 h-3.5" />],
                ['hardware', 'Herrajes', <Wrench key="h" className="w-3.5 h-3.5" />],
                ['room', 'Entorno', <Home key="r" className="w-3.5 h-3.5" />],
              ] as [SidebarTab, string, React.ReactNode][]
            ).map(([tabKey, label, icon]) => {
              const active = sidebarTab === tabKey;
              return (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setSidebarTab(tabKey)}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 text-[11px] font-semibold border-b-2 transition ${
                    active
                      ? 'border-sky-400 text-sky-300 bg-sky-500/10'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Sidebar Tab Content */}
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4">
            {sidebarTab === 'design' && (
              <>
                {designMode === 'freeform' && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center justify-between gap-2">
                    <span>Estás editando en <strong>Modo Libre</strong>.</span>
                    <button
                      type="button"
                      onClick={() => setSidebarTab('parts')}
                      className="px-2 py-1 rounded bg-emerald-500 text-slate-950 font-bold text-[11px] shrink-0"
                    >
                      Ver Piezas
                    </button>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      1. Tipo de Estructura (Presets)
                    </span>
                    <span className="text-[11px] text-sky-400 font-medium">
                      10 categorías
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5">
                    {(Object.keys(CATEGORY_METADATA) as StructureCategory[]).map(
                      (catKey) => {
                        const active =
                          designMode === 'parametric' &&
                          params.category === catKey;
                        return (
                          <button
                            key={catKey}
                            type="button"
                            onClick={() => handleSelectCategory(catKey)}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-medium border transition ${
                              active
                                ? 'bg-sky-500/20 border-sky-400 text-white shadow-sm'
                                : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                            }`}
                          >
                            <span
                              className={
                                active ? 'text-sky-400' : 'text-slate-500'
                              }
                            >
                              {CATEGORY_ICONS[catKey]}
                            </span>
                            <span className="truncate">
                              {CATEGORY_METADATA[catKey].shortLabel}
                            </span>
                          </button>
                        );
                      }
                    )}
                  </div>

                  <div className="mt-2.5 px-3 py-2 rounded-lg bg-slate-950/90 border border-slate-800 text-[11px] text-slate-300 flex items-start gap-2">
                    <Ruler className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                    <span>{interpretationMessage}</span>
                  </div>
                </div>

                {designMode === 'parametric' && (
                  <div className="space-y-3 pt-2 border-t border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        2. Medidas y Parámetros ({blueprint.unitSystem})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setParams(DEFAULT_PARAMS_BY_CATEGORY[params.category])
                        }
                        className="text-[11px] text-slate-400 hover:text-sky-400 underline"
                      >
                        Restaurar base
                      </button>
                    </div>
                    <ParameterForm params={params} onChange={setParams} />
                  </div>
                )}
              </>
            )}

            {sidebarTab === 'parts' && (
              <div className="space-y-4">
                <FreeformPartsPanel
                  mode={designMode}
                  parts={freeformParts}
                  selectedPartIds={selectedPartIds}
                  canUndo={pastHistory.length > 0}
                  canRedo={futureHistory.length > 0}
                  onConvertTemplateToFreeform={handleConvertTemplateToFreeform}
                  onStartBlankFreeform={handleStartBlankFreeform}
                  onReturnToParametric={() => {
                    setDesignMode('parametric');
                    setSelectedPartIds([]);
                  }}
                  onSelectPartId={handleSelectPartId}
                  onUpdateParts={pushFreeformParts}
                  onUndo={handleUndoFreeform}
                  onRedo={handleRedoFreeform}
                />

                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Color y Acabado por Pieza
                  </span>
                  <PartMaterialEditor
                    selectedParts={selectedParts}
                    overrides={partMaterialOverrides}
                    onApplyMaterial={handleApplyMaterial}
                    onResetMaterial={handleResetMaterial}
                    onApplyToAllLayer={handleApplyMaterialToLayer}
                  />
                </div>
              </div>
            )}

            {sidebarTab === 'hardware' && (
              <HardwarePanel
                config={hardwareConfig}
                onChange={setHardwareConfig}
              />
            )}

            {sidebarTab === 'room' && (
              <RoomEnvironmentPanel
                config={roomConfig}
                boundingBoxM={blueprint.boundingBoxM}
                onChange={setRoomConfig}
              />
            )}
          </div>
        </aside>

        {/* Center/Right 3D Viewport Area */}
        <main className="flex-1 flex flex-col relative overflow-hidden bg-slate-950 min-h-[260px]">
          {/* Viewport Floating Top Toolbar */}
          <div className="absolute top-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none">
            {/* Camera View Presets */}
            <div className="pointer-events-auto flex items-center gap-1 p-1 rounded-lg bg-slate-900/90 backdrop-blur border border-slate-800 shadow-lg max-w-full overflow-x-auto">
              {(
                [
                  ['perspective', '3D Iso'],
                  ['front', 'Frontal'],
                  ['side', 'Lateral'],
                  ['top', 'Planta'],
                ] as const
              ).map(([viewKey, label]) => (
                <button
                  key={viewKey}
                  type="button"
                  onClick={() => setCameraView(viewKey)}
                  className={`px-2 sm:px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-medium whitespace-nowrap transition ${
                    cameraView === viewKey
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Interactive CAD Inspection Controls */}
            <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 p-1 rounded-lg bg-slate-900/90 backdrop-blur border border-slate-800 shadow-lg max-w-full overflow-x-auto">
              <button
                type="button"
                onClick={() => setShowDimensions((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-medium whitespace-nowrap transition ${
                  showDimensions
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'text-slate-400 hover:bg-slate-800'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" />
                <span>Cotas</span>
              </button>

              <button
                type="button"
                onClick={() => setXrayMode((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-medium whitespace-nowrap transition ${
                  xrayMode
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-slate-400 hover:bg-slate-800'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Rayos X</span>
              </button>

              {supportsOpenableFronts && (
                <button
                  type="button"
                  onClick={() => setOpenFronts((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-medium whitespace-nowrap transition ${
                    openFronts
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <DoorOpen className="w-3.5 h-3.5" />
                  <span>{openFronts ? 'Cerrar' : 'Abrir Puertas'}</span>
                </button>
              )}

              {/* Exploded View Slider */}
              <div className="flex items-center gap-1.5 px-2 py-0.5 border-l border-slate-800">
                <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  Explorar:
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={explosionFactor}
                  onChange={(e) =>
                    setExplosionFactor(parseFloat(e.target.value))
                  }
                  className="w-14 sm:w-20 accent-sky-500 h-1.5 bg-slate-800 rounded cursor-pointer"
                  title="Separar piezas en vista explotada 3D"
                />
              </div>
            </div>
          </div>

          {/* 3D Canvas */}
          <div className="flex-1 relative">
            <BlueprintCanvas
              ref={canvasRef}
              blueprint={blueprint}
              cameraView={cameraView}
              xrayMode={xrayMode}
              openFronts={openFronts}
              explosionFactor={explosionFactor}
              showDimensions={showDimensions}
              selectedPartIds={selectedPartIds}
              onSelectPart={handleSelectPartFromCanvas}
              roomConfig={roomConfig}
            />

            {/* Selected 3D Part Inspector + Live Color Picker Card */}
            {selectedParts.length > 0 && (
              <div className="absolute bottom-3 right-3 left-3 sm:left-auto z-10 sm:w-80 p-3 rounded-xl bg-slate-900/95 backdrop-blur border border-sky-500/50 shadow-2xl space-y-2.5 max-h-[60vh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded bg-sky-500/20 text-sky-300">
                    {selectedParts.length === 1
                      ? selectedParts[0].partCode
                      : `${selectedParts.length} PIEZAS`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedPartIds([])}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    Cerrar ✕
                  </button>
                </div>

                {selectedParts.length === 1 && (
                  <div>
                    <div className="text-xs font-semibold text-white">
                      {selectedParts[0].name}
                    </div>
                    <div className="mt-0.5 text-xs font-mono text-emerald-400">
                      Corte: {selectedParts[0].cutDimensionsLabel}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Material: {selectedParts[0].materialLabel}
                    </div>
                  </div>
                )}

                <PartMaterialEditor
                  selectedParts={selectedParts}
                  overrides={partMaterialOverrides}
                  onApplyMaterial={handleApplyMaterial}
                  onResetMaterial={handleResetMaterial}
                  onApplyToAllLayer={handleApplyMaterialToLayer}
                />
              </div>
            )}

            {/* Helper hint bottom-left */}
            <div className="pointer-events-none absolute bottom-3 left-3 hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/80 border border-slate-800 text-[11px] text-slate-400">
              <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
              <span>
                Clic en pieza para color/corte • Shift+Clic selección múltiple •
                Arrastra para rotar 3D
              </span>
            </div>
          </div>

          {/* Bottom Technical Status & Engineering Bar */}
          <footer className="border-t border-slate-800 bg-slate-900 px-3 sm:px-4 py-2 flex items-center justify-between gap-2 text-[11px] sm:text-xs shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Box className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="font-semibold text-slate-200 truncate">
                {designName}
              </span>
              <span className="text-slate-400 truncate hidden md:inline">
                — {blueprint.subtitle}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono shrink-0">
              <span>{blueprint.parts.length} pzas</span>
              <span className="hidden sm:inline">
                {blueprint.cutList.length} ítems BOM
              </span>
            </div>
          </footer>
        </main>
      </div>

      {/* Cut List & Printable Technical Sheet Modal */}
      <CutListModal
        blueprint={blueprint}
        open={cutListModalOpen}
        onClose={() => setCutListModalOpen(false)}
        tenantName={defaultSession.tenantName}
        nitOrTaxId={defaultSession.nitOrTaxId}
        planName={licenseState.current_plan.name}
        isTrial={licenseState.is_trial}
      />

      {/* 3D Technical Blueprint Print / High-Res Export Modal (Requirement 2) */}
      <Print3DModal
        open={print3DModalOpen}
        onClose={() => setPrint3DModalOpen(false)}
        blueprint={blueprint}
        designName={designName}
        canvasRef={canvasRef}
        tenantName={defaultSession.tenantName}
        nitOrTaxId={defaultSession.nitOrTaxId}
        isTrial={licenseState.is_trial}
      />

      {/* Saved Designs Persistence Modal (Requirement 6) */}
      <SavedDesignsModal
        open={savedDesignsModalOpen}
        onClose={() => setSavedDesignsModalOpen(false)}
        currentDocument={currentDesignDocument}
        onLoadDesign={handleLoadSavedDesign}
        onDesignSaved={(saved) => {
          setDesignId(saved.id);
          setDesignName(saved.title);
        }}
      />

      {/* License & Subscription Manager Modal */}
      <LicenseManagerModal
        open={licenseModalOpen}
        onClose={() => setLicenseModalOpen(false)}
        session={defaultSession}
        license={licenseState}
        onLicenseUpdated={setLicenseState}
      />
    </div>
  );
}
