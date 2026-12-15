/**
 * Canonical unit conversion utilities for GST-PLANOS 3D.
 * Data model (DesignDocument v2) uses millimeters (mm) and degrees (deg).
 * Three.js 3D scene uses meters (m) and radians (rad).
 */

export const MM_PER_M = 1000;
export const CM_PER_M = 100;
export const MM_PER_CM = 10;

export function mmToM(mm: number): number {
  return mm / MM_PER_M;
}

export function mToMm(m: number): number {
  return Math.round(m * MM_PER_M * 10) / 10;
}

export function cmToM(cm: number): number {
  return cm / CM_PER_M;
}

export function mToCm(m: number): number {
  return Math.round(m * CM_PER_M * 10) / 10;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return Math.round(((rad * 180) / Math.PI) * 10) / 10;
}

export function tupleMmToM(
  tuple: [number, number, number]
): [number, number, number] {
  return [mmToM(tuple[0]), mmToM(tuple[1]), mmToM(tuple[2])];
}

export function tupleMToMm(
  tuple: [number, number, number]
): [number, number, number] {
  return [mToMm(tuple[0]), mToMm(tuple[1]), mToMm(tuple[2])];
}

export function tupleDegToRad(
  tuple: [number, number, number]
): [number, number, number] {
  return [degToRad(tuple[0]), degToRad(tuple[1]), degToRad(tuple[2])];
}

export function tupleRadToDeg(
  tuple: [number, number, number]
): [number, number, number] {
  return [radToDeg(tuple[0]), radToDeg(tuple[1]), radToDeg(tuple[2])];
}

/**
 * Formats a part's [width, height, depth] in mm into a clean workshop cut label (cm + mm thickness).
 */
export function formatCutDimensionsFromMm(
  sizeMm: [number, number, number]
): string {
  const sorted = [...sizeMm].sort((a, b) => b - a);
  const majorCm = (sorted[0] / 10).toFixed(1);
  const midCm = (sorted[1] / 10).toFixed(1);
  const thickMm = Math.round(sorted[2]);
  return `${majorCm} × ${midCm} cm (Esp. ${thickMm} mm)`;
}
