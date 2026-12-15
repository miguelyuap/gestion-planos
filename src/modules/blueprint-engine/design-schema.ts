import { z } from 'zod';
import { buildCutListFromParts } from './cutlist-helper';
import {
  BlueprintParamsSchema,
  type GeneratedBlueprint,
  type Part3D,
} from './types';

// ============================================================================
// 1. PER-PART COLOR & MATERIAL FINISH SCHEMA (Requirement 5)
// ============================================================================

export const PartFinishTypeSchema = z.enum([
  'matte',
  'satin',
  'wood_melamine',
  'metallic',
  'glass',
]);

export type PartFinishType = z.infer<typeof PartFinishTypeSchema>;

export const PartMaterialConfigSchema = z.object({
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  finishType: PartFinishTypeSchema,
  label: z.string().min(1).max(80),
  roughness: z.number().min(0).max(1),
  metalness: z.number().min(0).max(1),
  opacity: z.number().min(0.1).max(1).default(1),
});

export type PartMaterialConfig = z.infer<typeof PartMaterialConfigSchema>;

export const FINISH_TYPE_DEFAULTS: Record<
  PartFinishType,
  {
    label: string;
    roughness: number;
    metalness: number;
    opacity: number;
  }
> = {
  matte: {
    label: 'Laca / Pintura Mate',
    roughness: 0.85,
    metalness: 0.02,
    opacity: 1,
  },
  satin: {
    label: 'Acabado Satinado',
    roughness: 0.42,
    metalness: 0.08,
    opacity: 1,
  },
  wood_melamine: {
    label: 'Madera / Melamina',
    roughness: 0.62,
    metalness: 0.06,
    opacity: 1,
  },
  metallic: {
    label: 'Metálico / Aluminio',
    roughness: 0.28,
    metalness: 0.82,
    opacity: 1,
  },
  glass: {
    label: 'Vidrio / Acrílico',
    roughness: 0.12,
    metalness: 0.1,
    opacity: 0.42,
  },
};

export interface QuickColorSwatch {
  name: string;
  colorHex: string;
  finishType: PartFinishType;
}

export const QUICK_COLOR_SWATCHES: QuickColorSwatch[] = [
  { name: 'Blanco Ártico', colorHex: '#f8fafc', finishType: 'satin' },
  { name: 'Gris Niebla', colorHex: '#cbd5e1', finishType: 'matte' },
  { name: 'Grafito Mate', colorHex: '#334155', finishType: 'matte' },
  { name: 'Negro Carbón', colorHex: '#111827', finishType: 'matte' },
  { name: 'Roble Miel', colorHex: '#c89b6e', finishType: 'wood_melamine' },
  { name: 'Nogal Espresso', colorHex: '#6f472c', finishType: 'wood_melamine' },
  { name: 'Fresno Arena', colorHex: '#d6c3a5', finishType: 'wood_melamine' },
  { name: 'Verde Salvia', colorHex: '#5f7a68', finishType: 'matte' },
  { name: 'Azul Petróleo', colorHex: '#1e4b63', finishType: 'satin' },
  { name: 'Terracota', colorHex: '#b45338', finishType: 'matte' },
  { name: 'Acero Cepillado', colorHex: '#94a3b8', finishType: 'metallic' },
  { name: 'Bronce Dorado', colorHex: '#b8860b', finishType: 'metallic' },
];

export function buildPartMaterialConfig(
  colorHex: string,
  finishType: PartFinishType,
  customLabel?: string
): PartMaterialConfig {
  const preset = FINISH_TYPE_DEFAULTS[finishType];
  return {
    colorHex,
    finishType,
    label: customLabel ?? `${preset.label} (${colorHex.toUpperCase()})`,
    roughness: preset.roughness,
    metalness: preset.metalness,
    opacity: preset.opacity,
  };
}

// ============================================================================
// 2. HARDWARE CONFIGURATION SCHEMA (Requirement 1)
// ============================================================================

export const HardwareFinishSchema = z.enum([
  'brushed_steel',
  'matte_black',
  'chrome',
  'brass',
]);

export type HardwareFinish = z.infer<typeof HardwareFinishSchema>;

export const HARDWARE_FINISH_VISUALS: Record<
  HardwareFinish,
  {
    label: string;
    colorHex: string;
    metalness: number;
    roughness: number;
  }
> = {
  brushed_steel: {
    label: 'Acero Inox Cepillado',
    colorHex: '#cbd5e1',
    metalness: 0.85,
    roughness: 0.3,
  },
  matte_black: {
    label: 'Negro Mate Anodizado',
    colorHex: '#18181b',
    metalness: 0.45,
    roughness: 0.65,
  },
  chrome: {
    label: 'Cromo Pulido',
    colorHex: '#e2e8f0',
    metalness: 0.95,
    roughness: 0.14,
  },
  brass: {
    label: 'Latón / Dorado Satinado',
    colorHex: '#d4a64a',
    metalness: 0.88,
    roughness: 0.28,
  },
};

export const HandleStyleSchema = z.enum(['bar', 'knob', 'edge_profile']);
export type HandleStyle = z.infer<typeof HandleStyleSchema>;

export const HardwareConfigSchema = z.object({
  enabled: z.boolean().default(true),
  finish: HardwareFinishSchema.default('brushed_steel'),
  handles: z
    .object({
      enabled: z.boolean().default(true),
      style: HandleStyleSchema.default('bar'),
      countPerDoor: z.union([z.literal(1), z.literal(2)]).default(1),
      countPerDrawer: z.union([z.literal(1), z.literal(2)]).default(1),
      lengthMm: z.number().min(32).max(400).default(160),
      edgeOffsetMm: z.number().min(20).max(120).default(45),
    })
    .default({}),
  hinges: z
    .object({
      enabled: z.boolean().default(true),
      autoCountByHeight: z.boolean().default(true),
      manualCountPerDoor: z.number().int().min(2).max(5).default(2),
    })
    .default({}),
  drawerSlides: z
    .object({
      enabled: z.boolean().default(true),
      style: z.enum(['telescopic', 'undermount']).default('telescopic'),
    })
    .default({}),
  shelfSupports: z
    .object({
      enabled: z.boolean().default(true),
      style: z.enum(['pin', 'bracket']).default('pin'),
    })
    .default({}),
  feet: z
    .object({
      enabled: z.boolean().default(false),
      style: z.enum(['adjustable_legs', 'plinth']).default('adjustable_legs'),
      heightMm: z.number().min(40).max(200).default(100),
    })
    .default({}),
});

export type HardwareConfig = z.infer<typeof HardwareConfigSchema>;

export const DEFAULT_HARDWARE_CONFIG: HardwareConfig =
  HardwareConfigSchema.parse({});

// ============================================================================
// 3. FREEFORM INDEPENDENT PARTS SCHEMA (Requirement 4)
// ============================================================================

export const FreeformPartTypeSchema = z.enum([
  'side',
  'top',
  'bottom',
  'back',
  'shelf',
  'divider',
  'door',
  'drawer_front',
  'drawer_box',
  'plinth',
  'custom',
]);

export type FreeformPartType = z.infer<typeof FreeformPartTypeSchema>;

export const FreeformPartSchema = z.object({
  id: z.string().min(1),
  partCode: z.string().min(1).max(20),
  name: z.string().min(1).max(100),
  partType: FreeformPartTypeSchema,
  shape: z.enum(['box', 'cylinder']).default('box'),
  /** Dimensions in mm: [widthX, heightY, depthZ] */
  sizeMm: z.tuple([
    z.number().min(4).max(6000),
    z.number().min(4).max(6000),
    z.number().min(4).max(6000),
  ]),
  /** Center position in mm: [x, y, z] */
  positionMm: z.tuple([z.number(), z.number(), z.number()]),
  /** Euler rotation in degrees: [rx, ry, rz] */
  rotationDeg: z.tuple([z.number(), z.number(), z.number()]).default([0, 0, 0]),
  material: PartMaterialConfigSchema,
  /** Door hinge side or drawer slide behavior when opened */
  openBehavior: z
    .enum(['none', 'hinge_left', 'hinge_right', 'drawer_slide'])
    .default('none'),
  order: z.number().int().min(0).default(0),
  visible: z.boolean().default(true),
});

export type FreeformPart = z.infer<typeof FreeformPartSchema>;

// ============================================================================
// 4. ROOM / CONTEXT ENVIRONMENT SCHEMA (Requirement 3)
// ============================================================================

export const RoomEnvironmentConfigSchema = z.object({
  mode: z.enum(['studio', 'room']).default('studio'),
  /** Room interior dimensions in mm */
  widthMm: z.number().min(1500).max(12000).default(4200),
  depthMm: z.number().min(1500).max(12000).default(3600),
  heightMm: z.number().min(2000).max(5000).default(2600),
  wallColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#e2e8f0'),
  floorColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#b89b78'),
  showBackWall: z.boolean().default(true),
  showLeftWall: z.boolean().default(true),
  showRightWall: z.boolean().default(false),
  /** Furniture placement offset inside room in mm [x, y, z] */
  furnitureOffsetMm: z.tuple([z.number(), z.number(), z.number()]).default([0, 0, 0]),
  snapToWalls: z.boolean().default(true),
  snapToFloor: z.boolean().default(true),
  showAlignmentGuides: z.boolean().default(true),
});

export type RoomEnvironmentConfig = z.infer<typeof RoomEnvironmentConfigSchema>;

export const DEFAULT_ROOM_CONFIG: RoomEnvironmentConfig =
  RoomEnvironmentConfigSchema.parse({});

// ============================================================================
// 5. UNIFIED SERIALIZABLE DESIGN DOCUMENT v2 (Requirement 6)
// ============================================================================

export const DesignDocumentSchema = z.object({
  schemaVersion: z.literal(2).default(2),
  id: z.string().optional(),
  name: z.string().min(1).max(120),
  notes: z.string().max(500).optional(),
  mode: z.enum(['parametric', 'freeform']).default('parametric'),
  templateParams: BlueprintParamsSchema.optional(),
  freeformParts: z.array(FreeformPartSchema).default([]),
  partMaterialOverrides: z.record(z.string(), PartMaterialConfigSchema).default({}),
  hardware: HardwareConfigSchema.default(DEFAULT_HARDWARE_CONFIG),
  room: RoomEnvironmentConfigSchema.default(DEFAULT_ROOM_CONFIG),
  updatedAt: z.string().optional(),
});

export type DesignDocument = z.infer<typeof DesignDocumentSchema>;

// ============================================================================
// 6. HELPER: APPLY PER-PART MATERIAL OVERRIDES TO ANY GENERATED BLUEPRINT
// ============================================================================

export function applyPartMaterialOverrides(
  blueprint: GeneratedBlueprint,
  overrides: Record<string, PartMaterialConfig>
): GeneratedBlueprint {
  const overrideKeys = Object.keys(overrides);
  if (overrideKeys.length === 0) return blueprint;

  const updatedParts: Part3D[] = blueprint.parts.map((part) => {
    const ov = overrides[part.id];
    if (!ov) return part;
    return {
      ...part,
      colorHex: ov.colorHex,
      roughness: ov.roughness,
      metalness: ov.metalness,
      opacity: ov.opacity,
      materialLabel: ov.label,
    };
  });

  return {
    ...blueprint,
    parts: updatedParts,
    cutList: buildCutListFromParts(updatedParts),
  };
}
