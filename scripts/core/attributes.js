/*
 * Attributes: numbers a map keeps, such as security or wealth. Limits, zones,
 * factions, route types, routes, places and player pins choose which ones they
 * carry, each as inherit, set or adjust. A value is resolved from the weakest
 * level to the strongest: limits, influence, routes, places, player pins.
 */

import { barriersFor, passage } from "./barriers.js";
import { centre, rasterize } from "./geometry/grid.js";
import { reach as seedReach } from "./geometry/influence.js";
import { closest, crosses, sample } from "./geometry/line.js";
import { areaBounds, areaContains } from "./geometry/shapes.js";
import { keptWithin, limitsAt } from "./places.js";

export const VALUE_MODES = ["inherit", "set", "adjust"];
/**
 * How far the value of a place, a player pin or a route goes. For a route,
 * "radius" is a band along it and "limit" is every limit it crosses.
 */
export const REACHES = ["page", "radius", "limit"];
/** How several values on one spot become one. */
export const COMBINES = ["average", "strongest", "sum", "highest", "lowest"];

const number = (value) =>
  value === "" || value === null || value === undefined || !Number.isFinite(Number(value)) ? null : Number(value);

/**
 * The attributes something carries, by attribute id. A bare number, as maps of
 * the first version hold, is a value that is set; null is not carried.
 */
export function normalizeValues(values) {
  return Object.fromEntries(
    Object.entries(values ?? {}).flatMap(([id, found]) => {
      if (found === null || found === undefined || found === "") return [];
      const data = typeof found === "object" ? found : { mode: "set", value: found };
      return [[id, {
        mode: VALUE_MODES.includes(data.mode) ? data.mode : "inherit",
        value: number(data.value),
        // Null follows the attribute.
        reach: REACHES.includes(data.reach) ? data.reach : null,
        radius: number(data.radius) > 0 ? number(data.radius) : null,
        combine: COMBINES.includes(data.combine) ? data.combine : null,
      }]];
    }),
  );
}

/** One number from several, each with a weight above zero. */
export function combine(rule, list) {
  const values = list.map((item) => item.value);
  if (rule === "sum") return values.reduce((a, b) => a + b, 0);
  if (rule === "highest") return Math.max(...values);
  if (rule === "lowest") return Math.min(...values);
  if (rule === "strongest") return list.reduce((best, item) => (item.weight > best.weight ? item : best)).value;
  const total = list.reduce((n, item) => n + item.weight, 0);
  return list.reduce((n, item) => n + item.value * item.weight, 0) / total;
}

const START = { set: null, adjust: 0, combine: null };

/** What one carrier says, laid over what a weaker one said. */
function layer(step, value) {
  if (!value) return step;
  const rule = value.combine ?? step.combine;
  if (value.mode === "inherit" || value.value === null) return { ...step, combine: rule };
  if (value.mode === "set") return { set: value.value, adjust: 0, combine: rule };
  return { ...step, adjust: step.adjust + value.value, combine: rule };
}

const speaks = (step) => step.set !== null || step.adjust !== 0;

/**
 * One level over the value of the levels below it. Those that set a value are
 * combined and replace it; those that only adjust are combined and added.
 */
function level(attribute, below, contributions, sources) {
  const live = contributions.filter(speaks);
  if (!live.length) return below;
  sources.push(...live.map(({ name, set, adjust }) => ({ name, set, adjust })));
  const rule = [...live].sort((a, b) => b.weight - a.weight).find((c) => c.combine)?.combine ?? attribute.combine;
  const pick = (list, key) => list.map((c) => ({ value: key(c), weight: c.weight }));
  const setting = live.filter((c) => c.set !== null);
  const adjusting = live.filter((c) => c.set === null);
  let value = setting.length ? combine(rule, pick(setting, (c) => c.set + c.adjust)) : below;
  if (adjusting.length) value = (value ?? attribute.base ?? attribute.min) + combine(rule, pick(adjusting, (c) => c.adjust));
  // A source behind a barrier changes only what gets through. An attribute that
  // fades also gives its value in full only at the source: away from it, what
  // the nearest source changes shrinks with the distance.
  const near = Math.max(...live.map((c) => (attribute.fade ? c.weight : c.pass ?? 1)));
  if (near >= 1) return value;
  const under = below ?? attribute.base ?? attribute.min;
  return under + (value - under) * near;
}

const finish = (attribute, value, sources) =>
  value === null
    ? null
    : { value: Math.round(Math.min(attribute.max, Math.max(attribute.min, value)) * 100) / 100, sources };

const contribution = (name, value, weight = 1) => ({ name, ...layer(START, value), weight });

const pinKey = (pin) => `${pin.owner}/${pin.id}`;

// Places and player pins that carry the attribute, with the id a target uses.
function carriers(view, attribute) {
  const of = (items, id) =>
    items.flatMap((item) => (item.values?.[attribute.id] ? [{ item, id: id(item), value: item.values[attribute.id] }] : []));
  return [
    of(view.all.places.filter((p) => !p.influence), (p) => p.id),
    of(view.all.pins, pinKey),
  ];
}

// The routes that carry the attribute, through their type or themselves. How
// far the value goes is the route's choice, else its type's, else the
// attribute's.
function routeCarriers(view, attribute) {
  return view.all.routes.flatMap((route) => {
    const type = view.routeTypes.find((t) => t.id === route.layer);
    const [under, own] = [type?.values?.[attribute.id], route.values?.[attribute.id]];
    if (!under && !own) return [];
    const reach = own?.reach ?? under?.reach ?? attribute.reach;
    return [{
      route,
      step: [under, own].reduce(layer, START),
      reach,
      radius: own?.radius ?? under?.radius ?? attribute.radius,
      crossed: reach === "limit" ? view.all.areas.filter((a) => crosses(a.shapes, route.points)) : [],
    }];
  });
}

// The routes speaking at a spot, which the limits in `held` hold. A route's own
// spots always count it.
function routesAt(view, routes, target, held) {
  return routes.flatMap(({ route, step, reach, radius, crossed }) => {
    const said = (weight) => [{ name: route.name, ...step, weight }];
    if (route.id === target.id) return said(1);
    if (reach === "limit") return crossed.some((a) => held.includes(a)) ? said(1) : [];
    if (reach !== "radius" || !view.scale) return [];
    const band = radius * view.scale.pixelsPerUnit;
    const d = closest(route.points, target.x, target.y).distance;
    return d <= band ? said(Math.max(0.01, 1 - d / band)) : [];
  });
}

// What "the whole limit" of a place or a pin covers: of each limit type, the
// smallest limit holding it.
function homesOf(areas, item) {
  const found = new Map();
  for (const area of limitsAt(areas, item)) if (!found.has(area.layer)) found.set(area.layer, area);
  return [...found.values()];
}

// What a limit is worth: its own value, then what routes give to the limits they
// cross and places and pins to the whole limit that holds them. Anything
// covering only part of it is left out.
function limitValue(attribute, area, routes, groups, homes) {
  const sources = [];
  let value = level(attribute, null, [contribution(area.name, area.values?.[attribute.id])], sources);
  const crossing = routes.filter((r) => r.crossed.includes(area));
  value = level(attribute, value, crossing.map((r) => ({ name: r.route.name, ...r.step, weight: 1 })), sources);
  for (const group of groups) {
    const here = group.filter(
      (c) => !c.item.silent && (c.value.reach ?? attribute.reach) === "limit" && homes(c.item).includes(area));
    value = level(attribute, value, here.map((c) => contribution(c.item.name, c.value)), sources);
  }
  return finish(attribute, value, sources);
}

/** The value of every limit that has one, by limit id. */
export function limitReadings(view, attribute) {
  const groups = carriers(view, attribute);
  const routes = routeCarriers(view, attribute);
  const known = new Map();
  const homes = (item) => {
    if (!known.has(item)) known.set(item, homesOf(view.all.areas, item));
    return known.get(item);
  };
  return new Map(
    view.all.areas.flatMap((area) => {
      const found = limitValue(attribute, area, routes, groups, homes);
      return found ? [[area.id, found.value]] : [];
    }),
  );
}

// The factions reaching a point, each through its strongest seed there.
function influenceAt(view, attribute, target) {
  const found = [];
  for (const zone of view.zones) {
    // A pin kept inside a limit says nothing outside it, but on its own page.
    const present = zone.seeds.filter((seed) => {
      const bounds = seed.id === target.id ? null : keptWithin(view.walls, seed);
      return !bounds || areaContains(bounds.shapes, target.x, target.y);
    });
    const near = present.map((seed) => {
      const d = Math.hypot(seed.x - target.x, seed.y - target.y);
      const r = seedReach(zone, seed.influence, view.scale);
      return { seed, d, r, self: seed.id === target.id };
    });
    const barriers = barriersFor(view.barriers, zone);
    const through = (n) =>
      n.self || !barriers.length ? 1 : passage(barriers, n.seed.x, n.seed.y, target.x, target.y);
    let holding;
    if (zone.mode === "voronoi") {
      // The nearest, a barrier lengthening the way.
      let best = null;
      for (const n of near.sort((a, b) => a.d - b.d)) {
        if (best && n.d >= best.far) break;
        const pass = through(n);
        if (pass && (!best || n.d / pass < best.far)) best = { ...n, pass, far: n.d / pass, weight: pass };
      }
      holding = best ? [best] : [];
    } else {
      holding = near
        .filter((n) => n.self || (n.r > 0 && n.d <= n.r))
        .map((n) => ({ ...n, pass: through(n) }))
        .filter((n) => n.pass)
        .map((n) => ({ ...n, weight: n.self ? 1 : Math.max(0.01, (1 - n.d / n.r) * n.pass) }));
      // Without contested ground the spot has one owner, as it is drawn.
      if (zone.overlap === "owner") {
        const claim = (n) => n.d ** 2 - (n.r * n.pass) ** 2;
        holding = holding.sort((a, b) => claim(a) - claim(b)).slice(0, 1);
      }
    }
    const strongest = new Map();
    for (const n of holding.sort((a, b) => b.weight - a.weight)) {
      if (!strongest.has(n.seed.influence.faction)) strongest.set(n.seed.influence.faction, n);
    }
    for (const [id, { seed, weight, pass }] of strongest) {
      const faction = view.factions.find((f) => f.id === id);
      const step = [zone.values, faction?.values, seed.values].reduce((s, values) => layer(s, values?.[attribute.id]), START);
      found.push({ name: faction?.name ?? zone.name, ...step, weight, pass });
    }
  }
  return found;
}

// The value on one spot of the map, every level laid in order. `held` are the
// limits holding it, the smallest first; `homes` gives those a carrier covers.
function spotValue(view, attribute, target, routes, groups, held = limitsAt(view.all.areas, target),
  homes = (item) => homesOf(view.all.areas, item)) {
  const sources = [];
  let value = level(
    attribute, null,
    held.map((area) => contribution(area.name, area.values?.[attribute.id])),
    sources,
  );
  value = level(attribute, value, influenceAt(view, attribute, target), sources);
  value = level(attribute, value, routesAt(view, routes, target, held), sources);
  for (const group of groups) {
    const here = group.flatMap(({ item, id, value: own }) => {
      // Its own page always counts its own value.
      if (id === target.id) return [contribution(item.name, own)];
      // A private pin stays out of the Gamemaster's map until asked in.
      if (item.silent) return [];
      const reach = own.reach ?? attribute.reach;
      if (reach === "limit") return homes(item).some((a) => held.includes(a)) ? [contribution(item.name, own)] : [];
      if (reach !== "radius" || !view.scale) return [];
      const radius = (own.radius ?? attribute.radius) * view.scale.pixelsPerUnit;
      const d = Math.hypot(item.x - target.x, item.y - target.y);
      return d <= radius ? [contribution(item.name, own, Math.max(0.01, 1 - d / radius))] : [];
    });
    value = level(attribute, value, here, sources);
  }
  return finish(attribute, value, sources);
}

/**
 * The value of an attribute on every cell of a grid.
 *
 * @param {Uint8Array} [mask] - Only these cells are read
 * @returns {Float32Array} NaN where nothing gives a value
 */
export function valueGrid(view, attribute, grid, mask = null) {
  const groups = carriers(view, attribute);
  const routes = routeCarriers(view, attribute);
  // Smallest first, as limitsAt orders them.
  const area = (shapes) => {
    const box = areaBounds(shapes);
    return box ? box.width * box.height : 0;
  };
  const layers = [...view.all.areas]
    .sort((a, b) => area(a.shapes) - area(b.shapes))
    .map((limit) => ({ limit, cells: rasterize(grid, limit.shapes) }));
  const known = new Map();
  const homes = (item) => {
    if (!known.has(item)) known.set(item, homesOf(view.all.areas, item));
    return known.get(item);
  };
  const values = new Float32Array(grid.size).fill(NaN);
  for (let i = 0; i < grid.size; i += 1) {
    if (mask && !mask[i]) continue;
    const held = layers.filter((l) => l.cells[i]).map((l) => l.limit);
    const found = spotValue(view, attribute, { ...centre(grid, i), id: "" }, routes, groups, held, homes);
    if (found) values[i] = found.value;
  }
  return values;
}

/** How many spots stand for a route when it is read. */
const SPOTS = 48;

// A route is worth the average of the spots along it that have a value.
function routeValue(view, attribute, route, routes, groups) {
  const found = sample(route.points, SPOTS)
    .map((spot) => spotValue(view, attribute, { ...spot, id: route.id }, routes, groups))
    .filter(Boolean);
  if (!found.length) return null;
  const sources = new Map(found.flatMap((f) => f.sources).map((s) => [JSON.stringify(s), s]));
  return finish(attribute, found.reduce((n, f) => n + f.value, 0) / found.length, [...sources.values()]);
}

/** The value of every route that carries the attribute and has one, by id. */
export function routeReadings(view, attribute) {
  const groups = carriers(view, attribute);
  const routes = routeCarriers(view, attribute);
  return new Map(
    routes.flatMap(({ route }) => {
      const found = routeValue(view, attribute, route, routes, groups);
      return found ? [[route.id, found.value]] : [];
    }),
  );
}

/**
 * The value of an attribute for a limit or a route, or at the spot of a place or
 * pin.
 *
 * @param {object} view - What the user sees; hidden things take no part
 * @param {object} attribute
 * @param {{type: "limit"|"route"|"place"|"pin", id: string, x?: number, y?: number}} target
 *   A pin is named "owner/id"
 * @returns {{value: number, sources: {name, set, adjust}[]}|null} Null where
 *   nothing gives it a value
 */
export function valueAt(view, attribute, target) {
  const groups = carriers(view, attribute);
  const routes = routeCarriers(view, attribute);
  if (target.type === "limit") {
    const area = view.all.areas.find((a) => a.id === target.id);
    return area ? limitValue(attribute, area, routes, groups, (item) => homesOf(view.all.areas, item)) : null;
  }
  if (target.type === "route") {
    const route = view.all.routes.find((r) => r.id === target.id);
    return route ? routeValue(view, attribute, route, routes, groups) : null;
  }
  return spotValue(view, attribute, target, routes, groups);
}
