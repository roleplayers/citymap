/*
 * Territory computed from seeds. Three modes:
 *
 *   radius   each seed reaches a circle; factions may overlap
 *   voronoi  every point of the map goes to the nearest seed
 *   both     a power (weighted Voronoi) diagram cut to each seed's circle
 *
 * A cell is a list of corners {x, y, edge}; edge says what the side leaving that
 * corner borders: the index of a neighbouring seed, or null for the open rim.
 */

export const MODES = ["radius", "voronoi", "both"];
const SEGMENTS = 48;

export const circle = (x, y, radius, segments = SEGMENTS) =>
  Array.from({ length: segments }, (_, i) => {
    const a = (i / segments) * Math.PI * 2;
    return { x: x + radius * Math.cos(a), y: y + radius * Math.sin(a), edge: null };
  });

const rectangle = ({ x, y, width, height }) =>
  [[x, y], [x + width, y], [x + width, y + height], [x, y + height]].map(([px, py]) => ({ x: px, y: py, edge: null }));

/** Keep the part of a convex polygon where side(point) <= 0. */
function clip(polygon, side, label) {
  const result = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    const [a, b] = [side(p), side(q)];
    if (a <= 0) result.push(p);
    if (a <= 0 === b <= 0) continue;
    const t = a / (a - b);
    const cut = { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) };
    // Leaving the half plane, the next side runs along the cut.
    result.push({ ...cut, edge: a <= 0 ? label : p.edge });
  }
  return result;
}

/**
 * The cell of every seed.
 *
 * @param {{x: number, y: number, radius: number, faction: string}[]} seeds
 * @param {"radius"|"voronoi"|"both"} mode
 * @param {{x, y, width, height}} bounds - The map, which closes Voronoi cells
 * @returns {{x, y, edge}[][]} One cell per seed; empty for a seed with no ground
 */
export function cells(seeds, mode, bounds) {
  return seeds.map((seed, i) => {
    if (mode !== "voronoi" && !(seed.radius > 0)) return [];
    let cell = mode === "voronoi" ? rectangle(bounds) : circle(seed.x, seed.y, seed.radius);
    for (let j = 0; j < seeds.length && cell.length; j += 1) {
      const other = seeds[j];
      if (j === i) continue;
      // With a radius only, a faction's circles share their overlap between
      // themselves and leave the other factions' circles alone.
      if (mode === "radius" && other.faction !== seed.faction) continue;
      const weight = mode === "voronoi" ? 0 : seed.radius ** 2 - other.radius ** 2;
      if (mode !== "voronoi" && Math.hypot(other.x - seed.x, other.y - seed.y) >= seed.radius + other.radius) continue;
      const nx = 2 * (other.x - seed.x);
      const ny = 2 * (other.y - seed.y);
      if (!nx && !ny) {
        // Two seeds on one spot: the stronger, or the first, holds the ground.
        if (weight < 0 || (weight === 0 && j < i)) cell = [];
        continue;
      }
      const limit = other.x ** 2 + other.y ** 2 - seed.x ** 2 - seed.y ** 2 + weight;
      cell = clip(cell, (p) => nx * p.x + ny * p.y - limit, j);
    }
    return cell.length < 3 ? [] : cell;
  });
}

export const flat = (cell) => cell.flatMap((p) => [p.x, p.y]);

/** The sides of a cell that separate it from another faction or from nobody. */
export const borders = (cell, seeds, faction) =>
  cell
    .map((p, i) => ({ from: p, to: cell[(i + 1) % cell.length], edge: p.edge }))
    .filter(({ edge }) => edge === null || seeds[edge].faction !== faction);

/** The ground two convex polygons share. */
export function intersection(a, b) {
  let result = a;
  for (let i = 0; i < b.length && result.length; i += 1) {
    const p = b[i];
    const q = b[(i + 1) % b.length];
    // Polygons here turn the same way: inside is where the cross is positive.
    result = clip(result, (r) => (q.y - p.y) * (r.x - p.x) - (q.x - p.x) * (r.y - p.y), null);
  }
  return result.length < 3 ? [] : result;
}

/**
 * Where two factions both reach, for the modes that use a radius.
 *
 * @param {Map} [memo] - Keeps what two circles share, so that moving one seed
 *   computes only its own pairs again
 */
export function contested(seeds, memo = new Map()) {
  // Positions pile up while a seed is dragged; start over past a bound.
  if (memo.size > 20000) memo.clear();
  const found = [];
  for (let i = 0; i < seeds.length; i += 1) {
    for (let j = i + 1; j < seeds.length; j += 1) {
      const [a, b] = [seeds[i], seeds[j]];
      if (a.faction === b.faction || !(a.radius > 0) || !(b.radius > 0)) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) >= a.radius + b.radius) continue;
      const key = `${a.x},${a.y},${a.radius};${b.x},${b.y},${b.radius}`;
      let shared = memo.get(key);
      if (!shared) {
        shared = intersection(circle(a.x, a.y, a.radius), circle(b.x, b.y, b.radius));
        memo.set(key, shared);
      }
      if (shared.length) found.push({ polygon: shared, a: i, b: j });
    }
  }
  return found;
}

/** Diagonal strokes filling a convex polygon, as [x1, y1, x2, y2]. */
export function hatch(polygon, spacing) {
  const along = polygon.map((p) => p.x + p.y);
  const lines = [];
  // Lines x + y = c, on a grid fixed to the map so that neighbours line up.
  for (let c = Math.ceil(Math.min(...along) / spacing) * spacing; c <= Math.max(...along); c += spacing) {
    const hits = [];
    for (let i = 0; i < polygon.length; i += 1) {
      const p = polygon[i];
      const q = polygon[(i + 1) % polygon.length];
      const [a, b] = [p.x + p.y - c, q.x + q.y - c];
      if (a === b || a * b > 0) continue;
      const t = a / (a - b);
      hits.push([p.x + t * (q.x - p.x), p.y + t * (q.y - p.y)]);
    }
    if (hits.length < 2) continue;
    hits.sort((m, n) => m[0] - n[0]);
    lines.push([...hits[0], ...hits.at(-1)]);
  }
  return lines;
}

/** The reach of a seed in pixels, or 0 without a scale. */
export function reach(zone, seed, scale) {
  const units = zone.radiusPerPin && seed.radius > 0 ? seed.radius : zone.radius;
  return scale && units > 0 ? units * scale.pixelsPerUnit : 0;
}
