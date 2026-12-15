import { describe, expect, it } from 'vitest';
import { DEFAULT_KITCHEN_PARAMS, generateBlueprint } from '../index';
import {
  DEFAULT_HARDWARE_CONFIG,
  DEFAULT_ROOM_CONFIG,
  DesignDocumentSchema,
  applyPartMaterialOverrides,
  buildPartMaterialConfig,
} from '../design-schema';
import {
  buildBlueprintFromFreeformParts,
  convertBlueprintToFreeformParts,
  createFreeformPart,
  createStarterFreeformParts,
} from '../freeform.builder';
import {
  applyHardwareToBlueprint,
  calculateHingesCountForDoorHeight,
} from '../hardware.generator';
import { clampFurnitureToRoom } from '../../viewer-3d/room-environment';
import { mmToM, mToMm } from '../units';

describe('GST-PLANOS 3D v2 — Units, Hardware, Freeform, Materials, Room & Schema', () => {
  it('converts mm <-> m accurately', () => {
    expect(mmToM(18)).toBe(0.018);
    expect(mToMm(1.5)).toBe(1500);
  });

  it('generates visible hardware (handles, hinges, slides, shelf supports) and tracks them in BOM', () => {
    const base = generateBlueprint(DEFAULT_KITCHEN_PARAMS);
    const enriched = applyHardwareToBlueprint(base, {
      ...DEFAULT_HARDWARE_CONFIG,
      enabled: true,
      handles: { ...DEFAULT_HARDWARE_CONFIG.handles, countPerDoor: 2 },
      feet: { enabled: true, style: 'adjustable_legs', heightMm: 100 },
    });

    const hardwareParts = enriched.parts.filter((p) => p.layer === 'hardware');
    expect(hardwareParts.length).toBeGreaterThan(10);

    const codes = new Set(enriched.cutList.map((c) => c.partCode));
    expect(codes.has('HER-JAL')).toBe(true);
    expect(codes.has('HER-BIS')).toBe(true);
    expect(codes.has('HER-COR')).toBe(true);
    expect(codes.has('HER-SOP')).toBe(true);
    expect(codes.has('HER-PAT')).toBe(true);

    // Door height hinge rule
    expect(calculateHingesCountForDoorHeight(750)).toBe(2);
    expect(calculateHingesCountForDoorHeight(1400)).toBe(3);
    expect(calculateHingesCountForDoorHeight(2000)).toBe(4);
  });

  it('applies per-part material & color overrides and syncs cut list', () => {
    const base = generateBlueprint(DEFAULT_KITCHEN_PARAMS);
    const targetId = base.parts[0].id;
    const customMat = buildPartMaterialConfig(
      '#5f7a68',
      'matte',
      'Verde Salvia Mate'
    );

    const updated = applyPartMaterialOverrides(base, { [targetId]: customMat });
    const updatedPart = updated.parts.find((p) => p.id === targetId);
    expect(updatedPart?.colorHex).toBe('#5f7a68');
    expect(updatedPart?.materialLabel).toBe('Verde Salvia Mate');
    expect(
      updated.cutList.some((c) => c.materialLabel === 'Verde Salvia Mate')
    ).toBe(true);
  });

  it('converts a parametric template to freeform parts and compiles back to a valid 3D blueprint', () => {
    const base = generateBlueprint(DEFAULT_KITCHEN_PARAMS);
    const converted = convertBlueprintToFreeformParts(base);
    expect(converted.length).toBeGreaterThan(5);

    const extraShelf = createFreeformPart('shelf', converted.length);
    const compiled = buildBlueprintFromFreeformParts(
      [...converted, extraShelf],
      'Cocina Custom Libre'
    );
    expect(compiled.title).toBe('Cocina Custom Libre');
    expect(compiled.parts.length).toBe(converted.length + 1);
    expect(compiled.dimensions.length).toBe(3);
  });

  it('clamps furniture placement inside room boundaries when snapToWalls is enabled', () => {
    const room = {
      ...DEFAULT_ROOM_CONFIG,
      mode: 'room' as const,
      widthMm: 3000,
      depthMm: 3000,
      furnitureOffsetMm: [-5000, -200, -5000] as [number, number, number],
      snapToWalls: true,
      snapToFloor: true,
    };

    const placement = clampFurnitureToRoom(room, {
      widthX: 1.5,
      heightY: 0.9,
      depthZ: 0.6,
    });
    expect(placement.collidedWall).toBe(true);
    expect(placement.offsetMm[0]).toBe(-750); // -1500 + 750
    expect(placement.offsetMm[1]).toBe(0); // clamped to floor
    expect(placement.offsetMm[2]).toBe(-1200); // -1500 + 300
    expect(placement.clearancesMm.left).toBe(0);
    expect(placement.clearancesMm.back).toBe(0);
  });

  it('validates a complete DesignDocument v2 payload with Zod', () => {
    const doc = DesignDocumentSchema.parse({
      schemaVersion: 2,
      name: 'Mueble Sala Roble',
      mode: 'freeform',
      freeformParts: createStarterFreeformParts(),
      hardware: DEFAULT_HARDWARE_CONFIG,
      room: { ...DEFAULT_ROOM_CONFIG, mode: 'room' },
    });
    expect(doc.schemaVersion).toBe(2);
    expect(doc.freeformParts.length).toBe(5);
    expect(doc.room.mode).toBe('room');
  });
});
