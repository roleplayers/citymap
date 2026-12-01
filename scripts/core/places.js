/* Where places are among limits, and which to gather when seen from far. */

import { crosses } from "./geometry/line.js";
import { areaBounds, areaContains } from "./geometry/shapes.js";

/** The limits holding a point, the smallest first. */
export function limitsAt(areas, { x, y }) {
  return areas
    .filter((area) => areaContains(area.shapes, x, y))
    .map((area) => ({ area, box: areaBounds(area.shapes) }))
    .sort((a, b) => a.box.width * a.box.height - b.box.width * b.box.height)
    .map(({ area }) => area);
}

/**
 * The limit an influence pin is kept inside: the smallest one of the chosen type
 * that holds it. Null for a pin that is free, or stands outside every one.
 */
export const keptWithin = (areas, seed) =>
  seed.influence?.clip ? limitsAt(areas ?? [], seed).find((a) => a.layer === seed.influence.clip) ?? null : null;

export const limitsCrossed = (areas, route) => areas.filter((area) => crosses(area.shapes, route.points));

export const routesThrough = (area, routes) => routes.filter((route) => crosses(area.shapes, route.points));

export const placesIn = (area, places) =>
  places
    .filter((p) => areaContains(area.shapes, p.x, p.y))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

export const nearby = (item, places, count = 5) =>
  places
    .filter((p) => p.id !== item.id)
    .map((p) => ({ p, d: Math.hypot(p.x - item.x, p.y - item.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map(({ p }) => p);

/** Limits of the same type whose borders come close to this one. */
export function neighbours(area, areas, reach = 80) {
  const corners = (a) => a.shapes.flatMap((s) => s.points ?? []);
  const mine = corners(area);
  return areas.filter((other) => {
    if (other.id === area.id || other.layer !== area.layer) return false;
    const theirs = corners(other);
    for (let i = 0; i < mine.length; i += 2) {
      for (let j = 0; j < theirs.length; j += 2) {
        if (Math.abs(mine[i] - theirs[j]) < reach && Math.abs(mine[i + 1] - theirs[j + 1]) < reach) return true;
      }
    }
    return false;
  });
}

/**
 * Gather places closer than a distance, by the cells of a grid.
 *
 * @returns {{x: number, y: number, items: object[]}[]}
 */
export function cluster(places, cell) {
  const groups = new Map();
  for (const place of places) {
    const key = cell > 0 ? `${Math.floor(place.x / cell)},${Math.floor(place.y / cell)}` : place.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(place);
  }
  return [...groups.values()].map((items) => ({
    x: items.reduce((n, p) => n + p.x, 0) / items.length,
    y: items.reduce((n, p) => n + p.y, 0) / items.length,
    items,
  }));
}
