import { buildCutListFromParts } from './cutlist-helper';
import {
  HARDWARE_FINISH_VISUALS,
  type HardwareConfig,
} from './design-schema';
import type { GeneratedBlueprint, Part3D } from './types';
import { mmToM } from './units';

function isDoorPart(part: Part3D): boolean {
  if (part.layer === 'hardware') return false;
  const code = part.partCode.toUpperCase();
  const id = part.id.toLowerCase();
  const name = part.name.toLowerCase();
  return (
    code.startsWith('PUE') ||
    id.startsWith('door') ||
    id.includes('-door') ||
    (part.layer === 'front' && name.includes('puerta'))
  );
}

function isDrawerFrontPart(part: Part3D): boolean {
  if (part.layer === 'hardware') return false;
  const code = part.partCode.toUpperCase();
  const id = part.id.toLowerCase();
  const name = part.name.toLowerCase();
  return (
    id.includes('drawer-front') ||
    (part.layer === 'front' &&
      (code.startsWith('CAJ') ||
        name.includes('frente de cajón') ||
        name.includes('gaveta')))
  );
}

function isShelfPart(part: Part3D): boolean {
  if (part.layer === 'hardware') return false;
  const code = part.partCode.toUpperCase();
  const id = part.id.toLowerCase();
  const name = part.name.toLowerCase();
  return (
    code.startsWith('ENT') ||
    code.startsWith('REP') ||
    id.includes('shelf') ||
    name.includes('entrepaño') ||
    name.includes('repisa')
  );
}

/**
 * Calculates standard cabinet hinge count based on door height in mm.
 */
export function calculateHingesCountForDoorHeight(doorHeightMm: number): number {
  if (doorHeightMm <= 900) return 2;
  if (doorHeightMm <= 1600) return 3;
  if (doorHeightMm <= 2100) return 4;
  return 5;
}

/**
 * Enriches any GeneratedBlueprint (parametric or freeform) with configurable
 * 3D hardware (handles, hinges, drawer slides, shelf supports, adjustable feet)
 * and normalizes door pivot kinematics so fronts + handles swing cleanly together.
 */
export function applyHardwareToBlueprint(
  blueprint: GeneratedBlueprint,
  config: HardwareConfig
): GeneratedBlueprint {
  if (!config.enabled) {
    return blueprint;
  }

  const finish = HARDWARE_FINISH_VISUALS[config.finish];
  const hardwareParts: Part3D[] = [];
  const normalizedBaseParts: Part3D[] = [];

  const handleLengthM = mmToM(config.handles.lengthMm);
  const edgeOffsetM = mmToM(config.handles.edgeOffsetMm);

  for (const rawPart of blueprint.parts) {
    let part = rawPart;

    // 1. DOORS: normalize pivot + generate handles & hinges
    if (isDoorPart(part)) {
      const [sx, sy, sz] = part.sizeM;
      const [px, py, pz] = part.positionM;

      // Determine hinge side from openTransform (negative rotateYRad = left hinge, positive = right hinge)
      const isRightHinge = (part.openTransform?.rotateYRad ?? -1) > 0;
      const hingeX = isRightHinge ? px + sx / 2 : px - sx / 2;
      const pivotM: [number, number, number] = part.openTransform?.pivotM ?? [
        hingeX,
        py,
        pz - sz / 2,
      ];

      // Normalize door openTransform to use true hinge pivot rotation
      if (part.openTransform?.rotateYRad) {
        part = {
          ...part,
          openTransform: {
            rotateYRad: part.openTransform.rotateYRad,
            pivotM,
          },
        };
      }

      // 1A. Door Handles (1 or 2)
      if (config.handles.enabled) {
        const handleX = isRightHinge
          ? px - sx / 2 + Math.min(edgeOffsetM, sx * 0.28)
          : px + sx / 2 - Math.min(edgeOffsetM, sx * 0.28);
        const frontFaceZ = pz + sz / 2;
        const count = config.handles.countPerDoor;

        for (let hIdx = 0; hIdx < count; hIdx++) {
          const yOffset =
            count === 1
              ? sy > 1.2
                ? -sy * 0.08
                : sy * 0.22
              : hIdx === 0
                ? sy * 0.22
                : -sy * 0.22;
          const handleY = py + yOffset;
          const clampedLen = Math.min(handleLengthM, sy * 0.65);

          if (config.handles.style === 'knob') {
            hardwareParts.push({
              id: `${part.id}-knob-${hIdx}`,
              name: 'Pomo / Perilla de Puerta',
              partCode: 'HER-JAL',
              layer: 'hardware',
              shape: 'cylinder',
              sizeM: [0.028, 0.026, 0.028],
              positionM: [handleX, handleY, frontFaceZ + 0.015],
              rotationRad: [Math.PI / 2, 0, 0],
              colorHex: finish.colorHex,
              opacity: 1,
              metalness: finish.metalness,
              roughness: finish.roughness,
              cutDimensionsLabel: `Ø28 × 26 mm (${finish.label})`,
              materialLabel: `Herraje · ${finish.label}`,
              openTransform: part.openTransform,
            });
          } else if (config.handles.style === 'edge_profile') {
            hardwareParts.push({
              id: `${part.id}-profile-${hIdx}`,
              name: 'Perfil Jaladera Gola / Canto',
              partCode: 'HER-JAL',
              layer: 'hardware',
              shape: 'box',
              sizeM: [0.018, clampedLen, 0.022],
              positionM: [
                isRightHinge ? px - sx / 2 + 0.01 : px + sx / 2 - 0.01,
                handleY,
                frontFaceZ + 0.008,
              ],
              rotationRad: [0, 0, 0],
              colorHex: finish.colorHex,
              opacity: 1,
              metalness: finish.metalness,
              roughness: finish.roughness,
              cutDimensionsLabel: `Perfil ${Math.round(clampedLen * 1000)} mm (${finish.label})`,
              materialLabel: `Herraje · ${finish.label}`,
              openTransform: part.openTransform,
            });
          } else {
            // Tubular Bar Handle + 2 Standoffs
            const barId = `${part.id}-bar-${hIdx}`;
            hardwareParts.push({
              id: barId,
              name: 'Jaladera Barra Tubular Puerta',
              partCode: 'HER-JAL',
              layer: 'hardware',
              shape: 'cylinder',
              sizeM: [0.012, clampedLen, 0.012],
              positionM: [handleX, handleY, frontFaceZ + 0.03],
              rotationRad: [0, 0, 0],
              colorHex: finish.colorHex,
              opacity: 1,
              metalness: finish.metalness,
              roughness: finish.roughness,
              cutDimensionsLabel: `Barra ${Math.round(clampedLen * 1000)} mm Ø12 (${finish.label})`,
              materialLabel: `Herraje · ${finish.label}`,
              openTransform: part.openTransform,
            });

            for (const [sIdx, dir] of [
              [0, -1],
              [1, 1],
            ] as const) {
              hardwareParts.push({
                id: `${barId}-standoff-${sIdx}`,
                name: 'Soporte Jaladera',
                partCode: 'HER-JAL-SOP',
                layer: 'hardware',
                shape: 'cylinder',
                sizeM: [0.01, 0.028, 0.01],
                positionM: [
                  handleX,
                  handleY + dir * (clampedLen * 0.36),
                  frontFaceZ + 0.014,
                ],
                rotationRad: [Math.PI / 2, 0, 0],
                colorHex: finish.colorHex,
                opacity: 1,
                metalness: finish.metalness,
                roughness: finish.roughness,
                cutDimensionsLabel: `Incluido con jaladera`,
                materialLabel: `Herraje · ${finish.label}`,
                openTransform: part.openTransform,
              });
            }
          }
        }
      }

      // 1B. Door Hinges (Bisagras de cazoleta 35mm)
      if (config.hinges.enabled) {
        const doorHeightMm = sy * 1000;
        const hingesCount = config.hinges.autoCountByHeight
          ? calculateHingesCountForDoorHeight(doorHeightMm)
          : config.hinges.manualCountPerDoor;
        const marginM = Math.min(0.1, sy * 0.16);
        const spanY = Math.max(0.05, sy - marginM * 2);
        const cupX = isRightHinge ? px + sx / 2 - 0.022 : px - sx / 2 + 0.022;
        const innerFaceZ = pz - sz / 2 - 0.01;

        for (let b = 0; b < hingesCount; b++) {
          const ratio = hingesCount === 1 ? 0.5 : b / (hingesCount - 1);
          const hingeY = py - sy / 2 + marginM + ratio * spanY;
          hardwareParts.push({
            id: `${part.id}-hinge-${b}`,
            name: 'Bisagra Cazoleta 35mm Cierre Suave',
            partCode: 'HER-BIS',
            layer: 'hardware',
            shape: 'box',
            sizeM: [0.038, 0.048, 0.022],
            positionM: [cupX, hingeY, innerFaceZ],
            rotationRad: [0, 0, 0],
            colorHex: '#94a3b8',
            opacity: 1,
            metalness: 0.9,
            roughness: 0.25,
            cutDimensionsLabel: `Cazoleta Ø35 mm · 110°`,
            materialLabel: 'Acero Niquelado (Bisagra)',
          });
        }
      }
    }

    // 2. DRAWERS: handles + left/right slides
    if (isDrawerFrontPart(part)) {
      const [sx, sy, sz] = part.sizeM;
      const [px, py, pz] = part.positionM;
      const frontFaceZ = pz + sz / 2;

      if (config.handles.enabled) {
        const count = config.handles.countPerDrawer;
        const clampedLen = Math.min(
          handleLengthM,
          count === 2 ? sx * 0.32 : sx * 0.6
        );

        for (let hIdx = 0; hIdx < count; hIdx++) {
          const handleX =
            count === 1
              ? px
              : hIdx === 0
                ? px - sx * 0.24
                : px + sx * 0.24;
          const handleY =
            config.handles.style === 'edge_profile'
              ? py + sy / 2 - 0.01
              : py;

          if (config.handles.style === 'knob') {
            hardwareParts.push({
              id: `${part.id}-knob-${hIdx}`,
              name: 'Pomo / Perilla de Cajón',
              partCode: 'HER-JAL',
              layer: 'hardware',
              shape: 'cylinder',
              sizeM: [0.028, 0.026, 0.028],
              positionM: [handleX, handleY, frontFaceZ + 0.015],
              rotationRad: [Math.PI / 2, 0, 0],
              colorHex: finish.colorHex,
              opacity: 1,
              metalness: finish.metalness,
              roughness: finish.roughness,
              cutDimensionsLabel: `Ø28 × 26 mm (${finish.label})`,
              materialLabel: `Herraje · ${finish.label}`,
              openTransform: part.openTransform,
            });
          } else if (config.handles.style === 'edge_profile') {
            hardwareParts.push({
              id: `${part.id}-profile-${hIdx}`,
              name: 'Perfil Jaladera Cajón',
              partCode: 'HER-JAL',
              layer: 'hardware',
              shape: 'box',
              sizeM: [clampedLen, 0.018, 0.022],
              positionM: [handleX, handleY, frontFaceZ + 0.008],
              rotationRad: [0, 0, 0],
              colorHex: finish.colorHex,
              opacity: 1,
              metalness: finish.metalness,
              roughness: finish.roughness,
              cutDimensionsLabel: `Perfil ${Math.round(clampedLen * 1000)} mm (${finish.label})`,
              materialLabel: `Herraje · ${finish.label}`,
              openTransform: part.openTransform,
            });
          } else {
            hardwareParts.push({
              id: `${part.id}-bar-${hIdx}`,
              name: 'Jaladera Barra Horizontal Cajón',
              partCode: 'HER-JAL',
              layer: 'hardware',
              shape: 'cylinder',
              sizeM: [0.012, clampedLen, 0.012],
              positionM: [handleX, handleY, frontFaceZ + 0.03],
              rotationRad: [0, 0, Math.PI / 2],
              colorHex: finish.colorHex,
              opacity: 1,
              metalness: finish.metalness,
              roughness: finish.roughness,
              cutDimensionsLabel: `Barra ${Math.round(clampedLen * 1000)} mm Ø12 (${finish.label})`,
              materialLabel: `Herraje · ${finish.label}`,
              openTransform: part.openTransform,
            });
          }
        }
      }

      // 2B. Drawer Slides (Par de correderas telescópicas/ocultas)
      if (config.drawerSlides.enabled) {
        const slideLengthM = Math.max(
          0.25,
          Math.min(0.55, blueprint.boundingBoxM.depthZ - 0.08)
        );
        const slideZ = pz - sz / 2 - slideLengthM / 2 - 0.01;
        const slideHeightM = config.drawerSlides.style === 'telescopic' ? 0.042 : 0.028;
        const slideY =
          config.drawerSlides.style === 'undermount' ? py - sy * 0.34 : py - sy * 0.1;

        for (const [sideName, sideDir] of [
          ['left', -1],
          ['right', 1],
        ] as const) {
          const slideX = px + sideDir * (sx / 2 - 0.016);
          hardwareParts.push({
            id: `${part.id}-slide-${sideName}`,
            name:
              config.drawerSlides.style === 'telescopic'
                ? 'Corredera Telescópica Full Extension'
                : 'Corredera Oculta Cierre Suave',
            partCode: 'HER-COR',
            layer: 'hardware',
            shape: 'box',
            sizeM: [0.013, slideHeightM, slideLengthM],
            positionM: [slideX, slideY, slideZ],
            rotationRad: [0, 0, 0],
            colorHex: '#64748b',
            opacity: 1,
            metalness: 0.85,
            roughness: 0.3,
            cutDimensionsLabel: `Largo ${Math.round(slideLengthM * 1000)} mm`,
            materialLabel: 'Acero Zincado (Corredera)',
            openTransform: part.openTransform?.translateM
              ? {
                  translateM: [
                    part.openTransform.translateM[0] * 0.5,
                    part.openTransform.translateM[1] * 0.5,
                    part.openTransform.translateM[2] * 0.5,
                  ],
                }
              : undefined,
          });
        }
      }
    }

    // 3. SHELVES: 4 shelf support pins / brackets per shelf
    if (isShelfPart(part) && config.shelfSupports.enabled) {
      const [sx, sy, sz] = part.sizeM;
      const [px, py, pz] = part.positionM;
      const pinY = py - sy / 2 - 0.008;
      const isBracket = config.shelfSupports.style === 'bracket';

      const corners: [string, number, number][] = [
        ['fl', -1, 1],
        ['fr', 1, 1],
        ['bl', -1, -1],
        ['br', 1, -1],
      ];

      for (const [tag, dx, dz] of corners) {
        hardwareParts.push({
          id: `${part.id}-pin-${tag}`,
          name: isBracket
            ? 'Escuadra Soporte de Entrepaño'
            : 'Pin Metálico Soporte de Entrepaño',
          partCode: 'HER-SOP',
          layer: 'hardware',
          shape: isBracket ? 'box' : 'cylinder',
          sizeM: isBracket ? [0.016, 0.022, 0.022] : [0.009, 0.018, 0.009],
          positionM: [
            px + dx * Math.max(0.02, sx / 2 - 0.01),
            pinY,
            pz + dz * Math.max(0.02, sz / 2 - 0.045),
          ],
          rotationRad: isBracket ? [0, 0, 0] : [0, 0, Math.PI / 2],
          colorHex: finish.colorHex,
          opacity: 1,
          metalness: finish.metalness,
          roughness: finish.roughness,
          cutDimensionsLabel: isBracket ? 'Escuadra 22×22 mm' : 'Pin Ø5 × 18 mm',
          materialLabel: `Herraje · ${finish.label}`,
        });
      }
    }

    normalizedBaseParts.push(part);
  }

  // 4. ADJUSTABLE FEET / PLINTH (optional)
  if (config.feet.enabled) {
    const feetH = mmToM(config.feet.heightMm);
    const halfW = Math.max(0.15, blueprint.boundingBoxM.widthX / 2 - 0.06);
    const halfD = Math.max(0.12, blueprint.boundingBoxM.depthZ / 2 - 0.06);
    const xPositions =
      blueprint.boundingBoxM.widthX > 1.35 ? [-halfW, 0, halfW] : [-halfW, halfW];

    if (config.feet.style === 'adjustable_legs') {
      let footIdx = 0;
      for (const fx of xPositions) {
        for (const fz of [-halfD, halfD]) {
          footIdx++;
          hardwareParts.push({
            id: `hardware-foot-${footIdx}`,
            name: 'Pata Niveladora Regulable',
            partCode: 'HER-PAT',
            layer: 'hardware',
            shape: 'cylinder',
            sizeM: [0.042, feetH, 0.042],
            positionM: [fx, feetH / 2, fz],
            rotationRad: [0, 0, 0],
            colorHex: finish.colorHex,
            opacity: 1,
            metalness: finish.metalness,
            roughness: finish.roughness,
            cutDimensionsLabel: `Ø42 × ${config.feet.heightMm} mm regulable`,
            materialLabel: `Herraje · ${finish.label}`,
          });
        }
      }
    } else {
      hardwareParts.push({
        id: 'hardware-plinth-front',
        name: 'Zócalo Perimetral de Apoyo',
        partCode: 'HER-ZOC',
        layer: 'hardware',
        shape: 'box',
        sizeM: [Math.max(0.2, blueprint.boundingBoxM.widthX - 0.04), feetH, 0.018],
        positionM: [0, feetH / 2, halfD],
        rotationRad: [0, 0, 0],
        colorHex: finish.colorHex,
        opacity: 1,
        metalness: finish.metalness,
        roughness: finish.roughness,
        cutDimensionsLabel: `${Math.round((blueprint.boundingBoxM.widthX - 0.04) * 1000)} × ${config.feet.heightMm} mm`,
        materialLabel: `Herraje · ${finish.label}`,
      });
    }
  }

  // Filter out decorative handle standoffs from cutList count noise while keeping them in 3D
  const allParts = [...normalizedBaseParts, ...hardwareParts];
  const cutListParts = allParts.filter((p) => p.partCode !== 'HER-JAL-SOP');

  return {
    ...blueprint,
    parts: allParts,
    cutList: buildCutListFromParts(cutListParts),
  };
}
