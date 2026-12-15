import { buildCutListFromParts } from './cutlist-helper';
import {
  buildPartMaterialConfig,
  type FreeformPart,
  type FreeformPartType,
} from './design-schema';
import type {
  DimensionLine3D,
  GeneratedBlueprint,
  Part3D,
  PartLayer,
} from './types';
import {
  formatCutDimensionsFromMm,
  mmToM,
  tupleDegToRad,
  tupleMToMm,
  tupleMmToM,
  tupleRadToDeg,
} from './units';

export interface FreeformPartTemplateMeta {
  partType: FreeformPartType;
  label: string;
  partCodePrefix: string;
  defaultSizeMm: [number, number, number];
  defaultPositionMm: [number, number, number];
  defaultOpenBehavior: FreeformPart['openBehavior'];
  layer: PartLayer;
}

export const FREEFORM_PART_CATALOG: FreeformPartTemplateMeta[] = [
  {
    partType: 'side',
    label: 'Lateral / Costado',
    partCodePrefix: 'LAT',
    defaultSizeMm: [18, 800, 560],
    defaultPositionMm: [-400, 400, 0],
    defaultOpenBehavior: 'none',
    layer: 'structure',
  },
  {
    partType: 'top',
    label: 'Tapa Superior / Mesón',
    partCodePrefix: 'TAP',
    defaultSizeMm: [836, 18, 560],
    defaultPositionMm: [0, 809, 0],
    defaultOpenBehavior: 'none',
    layer: 'structure',
  },
  {
    partType: 'bottom',
    label: 'Base / Piso',
    partCodePrefix: 'BAS',
    defaultSizeMm: [800, 18, 560],
    defaultPositionMm: [0, 9, 0],
    defaultOpenBehavior: 'none',
    layer: 'structure',
  },
  {
    partType: 'back',
    label: 'Respaldo / Fondo',
    partCodePrefix: 'FON',
    defaultSizeMm: [800, 780, 6],
    defaultPositionMm: [0, 400, -280],
    defaultOpenBehavior: 'none',
    layer: 'structure',
  },
  {
    partType: 'shelf',
    label: 'Entrepaño / Repisa',
    partCodePrefix: 'ENT',
    defaultSizeMm: [764, 18, 520],
    defaultPositionMm: [0, 400, 0],
    defaultOpenBehavior: 'none',
    layer: 'interior',
  },
  {
    partType: 'divider',
    label: 'División Vertical',
    partCodePrefix: 'DIV',
    defaultSizeMm: [18, 764, 540],
    defaultPositionMm: [0, 400, 0],
    defaultOpenBehavior: 'none',
    layer: 'interior',
  },
  {
    partType: 'door',
    label: 'Puerta Batiente',
    partCodePrefix: 'PUE',
    defaultSizeMm: [400, 780, 18],
    defaultPositionMm: [-202, 400, 290],
    defaultOpenBehavior: 'hinge_left',
    layer: 'front',
  },
  {
    partType: 'drawer_front',
    label: 'Frente de Cajón',
    partCodePrefix: 'CAJ',
    defaultSizeMm: [400, 180, 18],
    defaultPositionMm: [202, 200, 290],
    defaultOpenBehavior: 'drawer_slide',
    layer: 'front',
  },
  {
    partType: 'drawer_box',
    label: 'Caja Interna Cajón',
    partCodePrefix: 'CAJ-INT',
    defaultSizeMm: [360, 140, 460],
    defaultPositionMm: [202, 200, 40],
    defaultOpenBehavior: 'drawer_slide',
    layer: 'interior',
  },
  {
    partType: 'plinth',
    label: 'Zócalo Inferior',
    partCodePrefix: 'ZOC',
    defaultSizeMm: [800, 100, 18],
    defaultPositionMm: [0, 50, 240],
    defaultOpenBehavior: 'none',
    layer: 'structure',
  },
  {
    partType: 'custom',
    label: 'Pieza Libre / Bloque',
    partCodePrefix: 'PZA',
    defaultSizeMm: [600, 30, 400],
    defaultPositionMm: [0, 450, 0],
    defaultOpenBehavior: 'none',
    layer: 'secondary',
  },
];

const CATALOG_MAP = new Map<FreeformPartType, FreeformPartTemplateMeta>(
  FREEFORM_PART_CATALOG.map((item) => [item.partType, item])
);

export function createFreeformPart(
  partType: FreeformPartType,
  existingCount: number
): FreeformPart {
  const meta = CATALOG_MAP.get(partType) ?? FREEFORM_PART_CATALOG[0];
  const indexLabel = String(existingCount + 1).padStart(2, '0');
  const uniqueId = `free-${partType}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  return {
    id: uniqueId,
    partCode: `${meta.partCodePrefix}-${indexLabel}`,
    name: `${meta.label} ${indexLabel}`,
    partType,
    shape: 'box',
    sizeMm: [...meta.defaultSizeMm],
    positionMm: [...meta.defaultPositionMm],
    rotationDeg: [0, 0, 0],
    material: buildPartMaterialConfig(
      partType === 'door' || partType === 'drawer_front' ? '#f8fafc' : '#c89b6e',
      partType === 'door' || partType === 'drawer_front' ? 'satin' : 'wood_melamine'
    ),
    openBehavior: meta.defaultOpenBehavior,
    order: existingCount,
    visible: true,
  };
}

function inferFreeformTypeFromPart3D(part: Part3D): FreeformPartType {
  const code = part.partCode.toUpperCase();
  const name = part.name.toLowerCase();
  if (code.startsWith('PUE') || name.includes('puerta')) return 'door';
  if (code.startsWith('CAJ') && part.layer === 'front') return 'drawer_front';
  if (code.startsWith('CAJ')) return 'drawer_box';
  if (code.startsWith('ENT') || name.includes('entrepaño') || name.includes('repisa'))
    return 'shelf';
  if (code.startsWith('LAT') || name.includes('costado') || name.includes('lateral'))
    return 'side';
  if (code.startsWith('BAS') || name.includes('base') || name.includes('piso'))
    return 'bottom';
  if (code.startsWith('TAP') || name.includes('tapa') || name.includes('mesón') || name.includes('tablero'))
    return 'top';
  if (code.startsWith('FON') || name.includes('fondo') || name.includes('respaldo'))
    return 'back';
  if (code.startsWith('DIV') || name.includes('división')) return 'divider';
  if (code.startsWith('ZOC') || name.includes('zócalo')) return 'plinth';
  return 'custom';
}

/**
 * Converts any generated parametric blueprint into independent editable FreeformPart[].
 * Excludes auto-generated hardware so the hardware engine stays dynamic on top.
 */
export function convertBlueprintToFreeformParts(
  blueprint: GeneratedBlueprint
): FreeformPart[] {
  return blueprint.parts
    .filter((p) => p.layer !== 'hardware')
    .map((part, idx) => {
      const partType = inferFreeformTypeFromPart3D(part);
      let openBehavior: FreeformPart['openBehavior'] = 'none';
      if (partType === 'door') {
        openBehavior =
          (part.openTransform?.rotateYRad ?? -1) > 0
            ? 'hinge_right'
            : 'hinge_left';
      } else if (partType === 'drawer_front' || partType === 'drawer_box') {
        openBehavior = 'drawer_slide';
      }

      return {
        id: part.id,
        partCode: part.partCode,
        name: part.name,
        partType,
        shape: part.shape,
        sizeMm: tupleMToMm(part.sizeM),
        positionMm: tupleMToMm(part.positionM),
        rotationDeg: tupleRadToDeg(part.rotationRad),
        material: {
          colorHex: part.colorHex,
          finishType:
            part.opacity < 0.95
              ? 'glass'
              : part.metalness >= 0.5
                ? 'metallic'
                : part.roughness <= 0.45
                  ? 'satin'
                  : 'wood_melamine',
          label: part.materialLabel,
          roughness: part.roughness,
          metalness: part.metalness,
          opacity: part.opacity,
        },
        openBehavior,
        order: idx,
        visible: true,
      };
    });
}

/**
 * Compiles independent FreeformPart[] into a standard GeneratedBlueprint
 * with bounding box, metric dimensions, and grouped cut list.
 */
export function buildBlueprintFromFreeformParts(
  parts: FreeformPart[],
  designName: string
): GeneratedBlueprint {
  const ordered = [...parts]
    .filter((p) => p.visible !== false)
    .sort((a, b) => a.order - b.order);

  const parts3D: Part3D[] = ordered.map((fp) => {
    const meta = CATALOG_MAP.get(fp.partType);
    const sizeM = tupleMmToM(fp.sizeMm);
    const positionM = tupleMmToM(fp.positionMm);
    const rotationRad = tupleDegToRad(fp.rotationDeg);

    let openTransform: Part3D['openTransform'] = undefined;
    if (fp.openBehavior === 'hinge_left') {
      openTransform = {
        rotateYRad: -1.25,
        pivotM: [
          positionM[0] - sizeM[0] / 2,
          positionM[1],
          positionM[2] - sizeM[2] / 2,
        ],
      };
    } else if (fp.openBehavior === 'hinge_right') {
      openTransform = {
        rotateYRad: 1.25,
        pivotM: [
          positionM[0] + sizeM[0] / 2,
          positionM[1],
          positionM[2] - sizeM[2] / 2,
        ],
      };
    } else if (fp.openBehavior === 'drawer_slide') {
      openTransform = {
        translateM: [0, 0, Math.min(0.4, Math.max(0.2, sizeM[2] * 0.75 + 0.25))],
      };
    }

    return {
      id: fp.id,
      name: fp.name,
      partCode: fp.partCode,
      layer: meta?.layer ?? 'secondary',
      shape: fp.shape,
      sizeM,
      positionM,
      rotationRad,
      colorHex: fp.material.colorHex,
      opacity: fp.material.opacity,
      metalness: fp.material.metalness,
      roughness: fp.material.roughness,
      cutDimensionsLabel: formatCutDimensionsFromMm(fp.sizeMm),
      materialLabel: fp.material.label,
      openTransform,
    };
  });

  // Compute overall bounding box in meters
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const p of parts3D) {
    minX = Math.min(minX, p.positionM[0] - p.sizeM[0] / 2);
    maxX = Math.max(maxX, p.positionM[0] + p.sizeM[0] / 2);
    minY = Math.min(minY, p.positionM[1] - p.sizeM[1] / 2);
    maxY = Math.max(maxY, p.positionM[1] + p.sizeM[1] / 2);
    minZ = Math.min(minZ, p.positionM[2] - p.sizeM[2] / 2);
    maxZ = Math.max(maxZ, p.positionM[2] + p.sizeM[2] / 2);
  }

  if (!Number.isFinite(minX)) {
    minX = -0.5;
    maxX = 0.5;
    minY = 0;
    maxY = 1;
    minZ = -0.3;
    maxZ = 0.3;
  }

  const widthX = Math.max(0.1, maxX - minX);
  const heightY = Math.max(0.1, maxY - Math.min(0, minY));
  const depthZ = Math.max(0.1, maxZ - minZ);

  const dimensions: DimensionLine3D[] = [
    {
      id: 'free-dim-w',
      label: 'Ancho Total',
      valueFormatted: `${(widthX * 100).toFixed(1)} cm`,
      startM: [minX, maxY + 0.12, maxZ],
      endM: [maxX, maxY + 0.12, maxZ],
      colorHex: '#38bdf8',
      axis: 'x',
    },
    {
      id: 'free-dim-h',
      label: 'Alto Total',
      valueFormatted: `${(heightY * 100).toFixed(1)} cm`,
      startM: [maxX + 0.12, Math.max(0, minY), maxZ],
      endM: [maxX + 0.12, maxY, maxZ],
      colorHex: '#34d399',
      axis: 'y',
    },
    {
      id: 'free-dim-d',
      label: 'Fondo Total',
      valueFormatted: `${(depthZ * 100).toFixed(1)} cm`,
      startM: [minX - 0.12, Math.max(0, minY) + 0.04, minZ],
      endM: [minX - 0.12, Math.max(0, minY) + 0.04, maxZ],
      colorHex: '#fbbf24',
      axis: 'z',
    },
  ];

  return {
    title: designName || 'Diseño Libre Personalizado',
    subtitle: `Constructor libre (${parts3D.length} piezas independientes · ${(widthX * 100).toFixed(0)} × ${(heightY * 100).toFixed(0)} × ${(depthZ * 100).toFixed(0)} cm)`,
    category: 'kitchen_cabinet',
    unitSystem: 'cm',
    boundingBoxM: { widthX, heightY, depthZ },
    parts: parts3D,
    dimensions,
    cutList: buildCutListFromParts(parts3D),
    technicalNotes: [
      'Diseño generado mediante el Constructor Libre de Piezas Independientes (unidades internas en mm).',
      'Verifica holguras de 2–3 mm en puertas y frentes de cajón antes de cortar tablero.',
    ],
  };
}

/**
 * Starter empty-canvas cabinet kit (2 sides + bottom + top) for quick freeform creation.
 */
export function createStarterFreeformParts(): FreeformPart[] {
  const left = createFreeformPart('side', 0);
  left.name = 'Costado Izquierdo';
  left.positionMm = [-391, 400, 0];

  const right = createFreeformPart('side', 1);
  right.name = 'Costado Derecho';
  right.positionMm = [391, 400, 0];

  const bottom = createFreeformPart('bottom', 2);
  bottom.sizeMm = [764, 18, 560];
  bottom.positionMm = [0, 9, 0];

  const top = createFreeformPart('top', 3);
  top.sizeMm = [800, 18, 560];
  top.positionMm = [0, 809, 0];

  const shelf = createFreeformPart('shelf', 4);
  shelf.sizeMm = [764, 18, 520];
  shelf.positionMm = [0, 400, -10];

  return [left, right, bottom, top, shelf].map((p, i) => ({
    ...p,
    order: i,
  }));
}

export { mmToM };
