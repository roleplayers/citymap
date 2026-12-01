/* The map's scale: how many pixels one unit of distance covers. */

export function normalizeScale(scale) {
  const pixelsPerUnit = Number(scale?.pixelsPerUnit);
  if (!(pixelsPerUnit > 0)) return null;
  return { pixelsPerUnit, units: String(scale.units || "m").slice(0, 12) };
}

/** The scale from two points on the map and the distance between them. */
export const calibrate = (a, b, distance, units) =>
  normalizeScale({ pixelsPerUnit: Math.hypot(b.x - a.x, b.y - a.y) / Number(distance), units });

/** The scale a scene's grid declares, offered as a first value. */
export const fromGrid = (grid) =>
  normalizeScale({ pixelsPerUnit: grid?.size / grid?.distance, units: grid?.units });
