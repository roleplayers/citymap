/*
 * What a limit holds, spot by spot: the share of each faction in every zone, and
 * how each attribute runs across it. Only what the user may see takes part.
 */

import { valueGrid } from "./attributes.js";
import { barriersFor } from "./barriers.js";
import { makeGrid, rasterize } from "./geometry/grid.js";
import { areaBounds } from "./geometry/shapes.js";
import { seedsOn, spread } from "./strength.js";

/** About how many spots stand for a limit. */
const SPOTS = 700;

const round = (n) => Math.round(n * 100) / 100;

/**
 * @returns {{zones: {zone, shares: {faction, share}[], contested, free, unknown}[],
 *   attributes: {attribute, average, lowest, highest, covered}[]}} Shares are
 *   fractions of the limit; the first faction listed dominates it
 */
export function limitStats(view, area) {
  const box = areaBounds(area.shapes);
  if (!box) return { zones: [], attributes: [] };
  // The grid is over the box; a thin limit in it still gets its spots.
  const grid = makeGrid(box, SPOTS * 2);
  const mask = rasterize(grid, area.shapes);
  const inside = [...mask.keys()].filter((i) => mask[i]);
  if (!inside.length) return { zones: [], attributes: [] };

  const zones = view.zones.flatMap((zone) => {
    const found = spread(grid, zone, seedsOn(view, zone, grid), barriersFor(view.barriers, zone));
    const held = new Map();
    let contested = 0;
    let free = 0;
    let unknown = 0;
    for (const i of inside) {
      const f = found.owner[i];
      if (f >= 0) held.set(f, (held.get(f) ?? 0) + 1);
      else if (found.unknown[i]) unknown += 1;
      else free += 1;
      // Contested ground is told of where someone in sight contests it.
      if (found.rivals[i] > 1 && found.max[i] > 0) contested += 1;
    }
    if (!held.size) return [];
    const shares = [...held]
      .sort((a, b) => b[1] - a[1])
      .map(([f, n]) => ({ faction: found.factions[f], share: n / inside.length }));
    return [{
      zone, shares, contested: contested / inside.length, free: free / inside.length, unknown: unknown / inside.length,
    }];
  });

  const attributes = view.attributes.flatMap((attribute) => {
    const values = valueGrid(view, attribute, grid, mask);
    const known = inside.map((i) => values[i]).filter((v) => !Number.isNaN(v));
    if (!known.length) return [];
    return [{
      attribute,
      average: round(known.reduce((a, b) => a + b, 0) / known.length),
      lowest: round(Math.min(...known)),
      highest: round(Math.max(...known)),
      covered: known.length / inside.length,
    }];
  });
  return { zones, attributes };
}
