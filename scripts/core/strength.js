/*
 * The strength of influence over a grid. A seed is strongest where it stands and
 * fades to its reach; a faction counts through its strongest seed on each cell.
 * The same figures shade the map and give the shares of a limit.
 */

import { passage } from "./barriers.js";
import { around, rasterize } from "./geometry/grid.js";
import { reach } from "./geometry/influence.js";
import { keptWithin } from "./places.js";

/** Who holds a cell several factions reach, as the drawn borders decide it. */
const rule = (zone) =>
  zone.mode === "voronoi" ? "near" : zone.mode === "both" || zone.overlap === "owner" ? "power" : "strength";

/** The seeds of a zone as the grid needs them: reach, faction and bounds. */
export function seedsOn(view, zone, grid, seeds = zone.seeds) {
  const masks = new Map();
  const within = (area) => {
    if (!area) return null;
    if (!masks.has(area.id)) masks.set(area.id, rasterize(grid, area.shapes));
    return masks.get(area.id);
  };
  return seeds.map((seed) => ({
    x: seed.x,
    y: seed.y,
    faction: seed.influence.faction,
    radius: reach(zone, seed.influence, view.scale),
    within: within(keptWithin(view.walls, seed)),
  }));
}

const byFaction = (seeds) => {
  const groups = new Map();
  for (const seed of seeds) {
    if (!groups.has(seed.faction)) groups.set(seed.faction, []);
    groups.get(seed.faction).push(seed);
  }
  return [...groups];
};

// Radius modes: each faction's cells are laid over what the others left.
function reaching(grid, groups, holds, barriers, visit) {
  const scratch = new Float32Array(grid.size);
  const power = new Float32Array(grid.size);
  const touched = [];
  groups.forEach(([, seeds], f) => {
    touched.length = 0;
    for (const seed of seeds) {
      if (!(seed.radius > 0)) continue;
      const [left, right, top, bottom] = around(grid, seed.x, seed.y, seed.radius);
      for (let row = top; row <= bottom; row += 1) {
        const dy = grid.y + (row + 0.5) * grid.cell - seed.y;
        for (let col = left; col <= right; col += 1) {
          const i = row * grid.cols + col;
          if (seed.within && !seed.within[i]) continue;
          const dx = grid.x + (col + 0.5) * grid.cell - seed.x;
          const squared = dx * dx + dy * dy;
          if (squared > seed.radius * seed.radius) continue;
          const through = barriers.length ? passage(barriers, seed.x, seed.y, seed.x + dx, seed.y + dy) : 1;
          if (!through) continue;
          const strength = Math.max(0.001, (1 - Math.sqrt(squared) / seed.radius) * through);
          // Weakened, a seed claims ground as a smaller one would.
          const own = squared - (seed.radius * through) ** 2;
          if (!scratch[i]) {
            touched.push(i);
            power[i] = own;
          } else power[i] = Math.min(power[i], own);
          if (strength > scratch[i]) scratch[i] = strength;
        }
      }
    }
    for (const i of touched) {
      // The lower the rank, the better the claim.
      visit(i, f, scratch[i], holds === "power" ? power[i] : -scratch[i]);
      scratch[i] = 0;
    }
  });
}

/**
 * @param {object} grid
 * @param {object} zone - With its mode and overlap
 * @param {object[]} seeds - From seedsOn
 * @param {object[]} [barriers] - Those that stand against this zone
 * @returns {{factions: string[], owner: Int16Array, rivals: Uint8Array,
 *   second: Int16Array, blend: Float32Array, sum: Float32Array[],
 *   max: Float32Array}} For each cell: the faction that holds it (-1 none), how
 *   many reach it and how strongly
 */
export function spread(grid, zone, seeds, barriers = []) {
  const groups = byFaction(seeds);
  const factions = groups.map(([id]) => id);
  const owner = new Int16Array(grid.size).fill(-1);
  const rivals = new Uint8Array(grid.size);
  const holds = rule(zone);
  const max = new Float32Array(grid.size);
  const contributions = [];

  if (holds !== "near") {
    const rank = new Float32Array(grid.size).fill(Infinity);
    reaching(grid, groups, holds, barriers, (i, f, strength, claim) => {
      rivals[i] = Math.min(255, rivals[i] + 1);
      if (strength > max[i]) max[i] = strength;
      if (claim < rank[i]) {
        rank[i] = claim;
        owner[i] = f;
      }
      contributions.push(i, f, strength);
    });
    return { factions, owner, rivals, max, contributions, holds };
  }

  // The whole map goes to the nearest seed; near a border the runner up shows.
  const second = new Int16Array(grid.size).fill(-1);
  const blend = new Float32Array(grid.size);
  const band = grid.cell * 4;
  const index = new Map(factions.map((id, f) => [id, f]));
  const flat = seeds.map((s) => ({ ...s, f: index.get(s.faction) }));
  for (let i = 0; i < grid.size; i += 1) {
    const x = grid.x + ((i % grid.cols) + 0.5) * grid.cell;
    const y = grid.y + (Math.floor(i / grid.cols) + 0.5) * grid.cell;
    let [best, next, first, other] = [Infinity, Infinity, -1, -1];
    for (const seed of flat) {
      if (seed.within && !seed.within[i]) continue;
      let squared = (seed.x - x) ** 2 + (seed.y - y) ** 2;
      // A barrier only lengthens the way: farther than the runner up, no need to ask.
      if (squared >= next) continue;
      if (barriers.length) {
        const through = passage(barriers, seed.x, seed.y, x, y);
        if (!through) continue;
        squared /= through * through;
      }
      if (squared < best) {
        if (first !== seed.f) [next, other] = [best, first];
        [best, first] = [squared, seed.f];
      } else if (squared < next && seed.f !== first) [next, other] = [squared, seed.f];
    }
    if (first < 0) continue;
    owner[i] = first;
    rivals[i] = 1;
    max[i] = 1;
    if (other >= 0) {
      blend[i] = Math.max(0, 1 - (Math.sqrt(next) - Math.sqrt(best)) / band);
      second[i] = other;
    }
  }
  return { factions, owner, rivals, max, second, blend, holds };
}

/**
 * The shading of a zone: stronger ground is more opaque, and where factions
 * overlap their colours run into one another.
 *
 * @param {(faction: string) => number[]|null} colorOf - Red, green and blue, or
 *   null for a faction switched off
 * @returns {Uint8ClampedArray} Four bytes a cell
 */
export function shade(grid, zone, found, colorOf, { flat = false } = {}) {
  const rgba = new Uint8ClampedArray(grid.size * 4);
  const colors = found.factions.map(colorOf);
  const put = (i, [r, g, b], alpha) => rgba.set([r, g, b, alpha * 255], i * 4);

  // Flat colour for each holder, for a zone that cannot be drawn as shapes.
  if (flat) {
    for (let i = 0; i < grid.size; i += 1) {
      const own = colors[found.owner[i]];
      if (own) put(i, own, 0.34);
    }
    return rgba;
  }

  if (found.holds === "near") {
    for (let i = 0; i < grid.size; i += 1) {
      const own = colors[found.owner[i]];
      if (!own) continue;
      const other = colors[found.second[i]];
      const w = other ? found.blend[i] : 0;
      put(i, own.map((c, k) => (c + (other?.[k] ?? 0) * w) / (1 + w)), 0.42);
    }
    return rgba;
  }

  const total = new Float32Array(grid.size);
  const mixed = new Float32Array(grid.size * 3);
  const strongest = new Float32Array(grid.size);
  const { contributions } = found;
  for (let k = 0; k < contributions.length; k += 3) {
    const [i, f, strength] = [contributions[k], contributions[k + 1], contributions[k + 2]];
    const color = colors[f];
    // Colours only: the ground shows its holder, however many reach it.
    if (!color || (zone.overlap === "owner" && found.owner[i] !== f)) continue;
    // Squared, so that the stronger faction leads the mix clearly.
    const weight = strength * strength + 1e-4;
    total[i] += weight;
    for (let c = 0; c < 3; c += 1) mixed[i * 3 + c] += color[c] * weight;
    strongest[i] = Math.max(strongest[i], strength);
  }
  for (let i = 0; i < grid.size; i += 1) {
    if (!total[i]) continue;
    put(i, [0, 1, 2].map((c) => mixed[i * 3 + c] / total[i]), 0.16 + 0.54 * strongest[i]);
  }
  return rgba;
}
