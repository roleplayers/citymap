/*
 * Attributes: numbers a map keeps, such as security or wealth. Limits, zones,
 * factions, places and player pins choose which ones they carry, each as
 * inherit, set or adjust. A value is resolved from the weakest level to the
 * strongest: limits, influence, places, player pins.
 */

import { reach as seedReach } from "./geometry/influence.js";
import { areaContains } from "./geometry/shapes.js";
import { limitsAt } from "./places.js";

export const VALUE_MODES = ["inherit", "set", "adjust"];
/** How far the value of a place or a player pin goes. */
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
  return value;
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

// What a limit is worth: its own value, then what places and pins give to the
// whole limit that holds them. Anything covering only part of it is left out.
function limitValue(attribute, area, groups, home) {
  const sources = [];
  let value = level(attribute, null, [contribution(area.name, area.values?.[attribute.id])], sources);
  for (const group of groups) {
    const here = group.filter((c) => (c.value.reach ?? attribute.reach) === "limit" && home(c.item) === area.id);
    value = level(attribute, value, here.map((c) => contribution(c.item.name, c.value)), sources);
  }
  return finish(attribute, value, sources);
}

/** The value of every limit that has one, by limit id. */
export function limitReadings(view, attribute) {
  const groups = carriers(view, attribute);
  const homes = new Map();
  const home = (item) => {
    if (!homes.has(item)) homes.set(item, limitsAt(view.all.areas, item)[0]?.id ?? null);
    return homes.get(item);
  };
  return new Map(
    view.all.areas.flatMap((area) => {
      const found = limitValue(attribute, area, groups, home);
      return found ? [[area.id, found.value]] : [];
    }),
  );
}

// The factions reaching a point, each through its strongest seed there.
function influenceAt(view, attribute, target) {
  const found = [];
  for (const zone of view.zones) {
    const near = zone.seeds.map((seed) => {
      const d = Math.hypot(seed.x - target.x, seed.y - target.y);
      const r = seedReach(zone, seed.influence, view.scale);
      return { seed, d, r, self: seed.id === target.id };
    });
    let holding;
    if (zone.mode === "voronoi") {
      holding = near.sort((a, b) => a.d - b.d).slice(0, 1).map((n) => ({ ...n, weight: 1 }));
    } else {
      holding = near
        .filter((n) => n.self || (n.r > 0 && n.d <= n.r))
        .map((n) => ({ ...n, weight: n.self ? 1 : Math.max(0.01, 1 - n.d / n.r) }));
      // Without contested ground the spot has one owner, as it is drawn.
      if (zone.overlap === "owner") {
        holding = holding.sort((a, b) => a.d ** 2 - a.r ** 2 - (b.d ** 2 - b.r ** 2)).slice(0, 1);
      }
    }
    const strongest = new Map();
    for (const n of holding.sort((a, b) => b.weight - a.weight)) {
      if (!strongest.has(n.seed.influence.faction)) strongest.set(n.seed.influence.faction, n);
    }
    for (const [id, { seed, weight }] of strongest) {
      const faction = view.factions.find((f) => f.id === id);
      const step = [zone.values, faction?.values, seed.values].reduce((s, values) => layer(s, values?.[attribute.id]), START);
      found.push({ name: faction?.name ?? zone.name, ...step, weight });
    }
  }
  return found;
}

/**
 * The value of an attribute for a limit, or at the spot of a place or pin.
 *
 * @param {object} view - What the user sees; hidden things take no part
 * @param {object} attribute
 * @param {{type: "limit"|"place"|"pin", id: string, x?: number, y?: number}} target
 *   A pin is named "owner/id"
 * @returns {{value: number, sources: {name, set, adjust}[]}|null} Null where
 *   nothing gives it a value
 */
export function valueAt(view, attribute, target) {
  const groups = carriers(view, attribute);
  if (target.type === "limit") {
    const area = view.all.areas.find((a) => a.id === target.id);
    return area ? limitValue(attribute, area, groups, (item) => limitsAt(view.all.areas, item)[0]?.id) : null;
  }
  const sources = [];
  let value = level(
    attribute, null,
    limitsAt(view.all.areas, target).map((area) => contribution(area.name, area.values?.[attribute.id])),
    sources,
  );
  value = level(attribute, value, influenceAt(view, attribute, target), sources);
  for (const group of groups) {
    const here = group.flatMap(({ item, id, value: own }) => {
      // Its own page always counts its own value.
      if (id === target.id) return [contribution(item.name, own)];
      const reach = own.reach ?? attribute.reach;
      if (reach === "limit") {
        const home = limitsAt(view.all.areas, item)[0];
        return home && areaContains(home.shapes, target.x, target.y) ? [contribution(item.name, own)] : [];
      }
      if (reach !== "radius" || !view.scale) return [];
      const radius = (own.radius ?? attribute.radius) * view.scale.pixelsPerUnit;
      const d = Math.hypot(item.x - target.x, item.y - target.y);
      return d <= radius ? [contribution(item.name, own, Math.max(0.01, 1 - d / radius))] : [];
    });
    value = level(attribute, value, here, sources);
  }
  return finish(attribute, value, sources);
}
