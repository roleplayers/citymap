/*
 * The strength of influence over a grid. A seed is strongest where it stands and
 * fades to its reach; a faction counts through its strongest seed on each cell.
 * The same figures shade the map and give the shares of a limit.
 *
 * A seed may be veiled: the user does not see it. It still holds its ground and
 * pushes borders, so that what the user does see is drawn as it really is, but
 * nothing of its own is shown.
 */

import { passage } from "./barriers.js";
import { around, rasterize } from "./geometry/grid.js";
import { reach } from "./geometry/influence.js";
import { keptWithin } from "./places.js";

/** Who holds a cell several factions reach, as the drawn borders decide it. */
const rule = (zone) =>
  zone.mode === "voronoi" ? "near" : zone.mode === "both" || zone.overlap === "owner" ? "power" : "strength";

/**
 * The seeds of a zone as the grid needs them: reach, faction and bounds; those
 * of the zone the user does not see come along, veiled.
 */
export function seedsOn(view, zone, grid, seeds = zone.seeds) {
  const masks = new Map();
  const within = (area) => {
    if (!area) return null;
    if (!masks.has(area.id)) masks.set(area.id, rasterize(grid, area.shapes));
    return masks.get(area.id);
  };
  const laid = (veiled) => (seed) => ({
    x: seed.x,
    y: seed.y,
    faction: seed.influence.faction,
    radius: reach(zone, seed.influence, view.scale),
    within: within(keptWithin(view.walls, seed)),
    veiled,
  });
  return [...seeds.map(laid(false)), ...(zone.veiled ?? []).map(laid(true))];
}

const byFaction = (seeds) => {
  const groups = new Map();
  for (const seed of seeds) {
    if (!groups.has(seed.faction)) groups.set(seed.faction, []);
    groups.get(seed.faction).push(seed);
  }
  return [...groups];
};

// Radius modes: each faction's cells are laid over what the others left. On each
// cell it reaches, a faction has the strength and the claim of all its seeds,
// and those of the seeds in sight.
function reaching(grid, groups, holds, barriers, visit) {
  const scratch = new Float32Array(grid.size);
  const power = new Float32Array(grid.size);
  const seen = new Float32Array(grid.size);
  const seenPower = new Float32Array(grid.size);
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
          if (seed.veiled) continue;
          if (!seen[i] || own < seenPower[i]) seenPower[i] = own;
          if (strength > seen[i]) seen[i] = strength;
        }
      }
    }
    for (const i of touched) {
      // The lower the claim, the better.
      const byPower = holds === "power";
      visit(i, f, scratch[i], byPower ? power[i] : -scratch[i], seen[i], byPower ? seenPower[i] : -seen[i]);
      scratch[i] = 0;
      seen[i] = 0;
    }
  });
}

/**
 * @param {object} grid
 * @param {object} zone - With its mode and overlap
 * @param {object[]} seeds - From seedsOn
 * @param {object[]} [barriers] - Those that stand against this zone
 * @returns {{factions: string[], owner: Int16Array, unknown: Uint8Array,
 *   rivals: Uint8Array, max: Float32Array}} For each cell: the faction shown to
 *   hold it (-1 none), whether someone out of sight holds it, how many reach it
 *   and how strongly the strongest in sight does
 */
export function spread(grid, zone, seeds, barriers = []) {
  const groups = byFaction(seeds);
  const factions = groups.map(([id]) => id);
  const owner = new Int16Array(grid.size).fill(-1);
  const unknown = new Uint8Array(grid.size);
  const rivals = new Uint8Array(grid.size);
  const holds = rule(zone);
  const max = new Float32Array(grid.size);
  const veils = seeds.some((s) => s.veiled);
  const contributions = [];

  if (holds !== "near") {
    // The two best claims on each cell.
    const first = new Float32Array(grid.size).fill(Infinity);
    const next = new Float32Array(grid.size).fill(Infinity);
    const claims = [];
    reaching(grid, groups, holds, barriers, (i, f, strength, claim, seen, seenClaim) => {
      rivals[i] = Math.min(255, rivals[i] + 1);
      if (seen > max[i]) max[i] = seen;
      if (claim < first[i]) {
        next[i] = first[i];
        first[i] = claim;
        owner[i] = f;
      } else if (claim < next[i]) next[i] = claim;
      contributions.push(i, f, strength, seen);
      if (veils) claims.push(seenClaim);
    });
    if (veils) {
      // A faction is shown holding a cell where what is seen of it beats every
      // other faction.
      const holder = Int16Array.from(owner);
      owner.fill(-1);
      for (let k = 0; k < claims.length; k += 1) {
        const [i, f, seen] = [contributions[4 * k], contributions[4 * k + 1], contributions[4 * k + 3]];
        if (seen && claims[k] <= (holder[i] === f ? next[i] : first[i])) owner[i] = f;
      }
      for (let i = 0; i < grid.size; i += 1) unknown[i] = holder[i] >= 0 && owner[i] < 0 ? 1 : 0;
    }
    return { factions, owner, unknown, rivals, max, contributions, holds };
  }

  // The whole map goes to the nearest seed; near a border the runner up shows.
  const second = new Int16Array(grid.size).fill(-1);
  const blend = new Float32Array(grid.size);
  const band = grid.cell * 4;
  const index = new Map(factions.map((id, f) => [id, f]));
  const flat = seeds.map((s) => ({ ...s, f: index.get(s.faction) }));
  // The nearest seed in sight of each faction, kept while one cell is weighed.
  const sight = new Float64Array(factions.length);
  for (let i = 0; i < grid.size; i += 1) {
    const x = grid.x + ((i % grid.cols) + 0.5) * grid.cell;
    const y = grid.y + (Math.floor(i / grid.cols) + 0.5) * grid.cell;
    let [best, runner, held, other] = [Infinity, Infinity, -1, -1];
    if (veils) sight.fill(Infinity);
    for (const seed of flat) {
      if (seed.within && !seed.within[i]) continue;
      let squared = (seed.x - x) ** 2 + (seed.y - y) ** 2;
      // A barrier only lengthens the way: farther than the runner up, no need to ask.
      if (squared >= runner) continue;
      if (barriers.length) {
        const through = passage(barriers, seed.x, seed.y, x, y);
        if (!through) continue;
        squared /= through * through;
      }
      if (veils && !seed.veiled && squared < sight[seed.f]) sight[seed.f] = squared;
      if (squared < best) {
        if (held !== seed.f) [runner, other] = [best, held];
        [best, held] = [squared, seed.f];
      } else if (squared < runner && seed.f !== held) [runner, other] = [squared, seed.f];
    }
    if (held < 0) continue;
    rivals[i] = 1;
    if (veils && !(sight[held] <= runner)) {
      unknown[i] = 1;
      continue;
    }
    owner[i] = held;
    max[i] = 1;
    if (other >= 0 && !(veils && sight[other] === Infinity)) {
      blend[i] = Math.max(0, 1 - (Math.sqrt(runner) - Math.sqrt(best)) / band);
      second[i] = other;
    }
  }
  return { factions, owner, unknown, rivals, max, second, blend, holds };
}

/**
 * The shading of a zone: stronger ground is more opaque, and where factions
 * overlap their colours run into one another. A faction out of sight thins the
 * colours it contests, without showing its own.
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
  const veiled = new Float32Array(grid.size);
  const mixed = new Float32Array(grid.size * 3);
  const strongest = new Float32Array(grid.size);
  const { contributions } = found;
  // Squared, so that the stronger faction leads the mix clearly.
  const weigh = (strength) => strength * strength + 1e-4;
  for (let k = 0; k < contributions.length; k += 4) {
    const [i, f, strength, seen] = [contributions[k], contributions[k + 1], contributions[k + 2], contributions[k + 3]];
    if (!seen) {
      veiled[i] += weigh(strength);
      continue;
    }
    const color = colors[f];
    // Colours only: the ground shows its holder, however many reach it.
    if (!color || (zone.overlap === "owner" && found.owner[i] !== f)) continue;
    const weight = weigh(seen);
    total[i] += weight;
    for (let c = 0; c < 3; c += 1) mixed[i * 3 + c] += color[c] * weight;
    strongest[i] = Math.max(strongest[i], seen);
  }
  for (let i = 0; i < grid.size; i += 1) {
    if (!total[i]) continue;
    const share = zone.overlap === "owner" ? 1 : total[i] / (total[i] + veiled[i]);
    put(i, [0, 1, 2].map((c) => mixed[i * 3 + c] / total[i]), (0.16 + 0.54 * strongest[i]) * share);
  }
  return rgba;
}
