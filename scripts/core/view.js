/*
 * What one user sees. Canvas, legend, search and reader all ask here, so they
 * cannot disagree.
 */

import { limitReadings, routeReadings } from "./attributes.js";
import { PERMISSIONS, includes, normalizePermissions } from "./audience.js";
import { barriersOf } from "./barriers.js";
import { sharedWith } from "./mine.js";
import { atTurn, ordered } from "./turns.js";

export const emptyFilters = () => ({
  hidden: [], opacity: {}, heat: null, shaded: false, places: true, mine: true, factions: [], privatePins: false,
  hiddenTypes: [], solo: {}, turn: null,
});

/*
 * Solo: in one group of the legend, only the soloed show, whatever their
 * switches say. Any number may be soloed; with none, the switches rule again.
 */
export const SOLO_GROUPS = ["limits", "routes", "zones", "factions", "types"];

// The solos that name something still there.
const solos = (filters, group, ids) => (filters.solo?.[group] ?? []).filter((id) => ids.includes(id));

/**
 * Filters after a click on a legend row. Shift + click solos it. While its group
 * has a solo, any click on a row adds it to the solo or takes it out.
 *
 * @param {object} solo - The solos in force, from the view
 * @param {(filters) => object} normal - What a click does otherwise
 */
export function press(filters, solo, group, id, shift, normal) {
  const now = solo[group] ?? [];
  if (!shift && !now.length) return normal(filters);
  const next = now.includes(id) ? now.filter((other) => other !== id) : [...now, id];
  return { ...filters, solo: { ...filters.solo, [group]: next } };
}

export const clearSolo = (filters, group) => ({ ...filters, solo: { ...filters.solo, [group]: [] } });

/** Stands, among the hidden types, for the places that have none. */
export const UNTYPED = "";

export const DEFAULTS = { mode: "both", overlap: "contested", shading: "gradient" };

const allowed = (item, user) => includes(item.visible, user);

/**
 * @param {{definition: object, areas: object[], routes?: object[], places?: object[], owners?: object[]}} snapshot
 * @param {{id?: string, isGM: boolean}} user
 * @param {object} filters - This user's choices
 * @returns The limit types, route types and attributes the user may see with their state, and
 *   what to draw; `all` holds everything permitted, shown or not
 */
export function buildView(present, user, filters = emptyFilters()) {
  const turns = ordered((present.turns ?? []).filter((turn) => allowed(turn, user)));
  // Looking at a turn, everything below reads the map as it stood then.
  const turn = turns.find((item) => item.id === filters.turn) ?? null;
  const snapshot = turn ? atTurn(present, turn) : present;
  const hidden = new Set(filters.hidden);
  const solo = {};
  // Whether something of a group shows: by its solo if any, else by its switch.
  const shows = (group, id, off) => (solo[group].length ? solo[group].includes(id) : !off);
  const permitted = snapshot.areas.filter((area) => allowed(area, user));
  const drawn = (snapshot.routes ?? []).filter((route) => allowed(route, user));
  const typesOf = (kind, group, items) => {
    const found = snapshot.definition.layers.filter((layer) => layer.kind === kind && allowed(layer, user));
    solo[group] = solos(filters, group, found.map((layer) => layer.id));
    return found.map((layer) => ({
      ...layer,
      on: shows(group, layer.id, hidden.has(layer.id)),
      opacity: filters.opacity?.[layer.id] ?? 1,
      count: items.filter((item) => item.layer === layer.id).length,
    }));
  };
  const layers = typesOf("areas", "limits", permitted);
  const routeTypes = typesOf("lines", "routes", drawn);
  const byId = new Map(layers.map((layer) => [layer.id, layer]));
  const known = permitted.filter((area) => byId.has(area.layer));
  // A route takes its type's colour unless it has its own, and its dashes.
  const lineType = new Map(routeTypes.map((type) => [type.id, type]));
  const knownRoutes = drawn.filter((route) => lineType.has(route.layer)).map((route) => {
    const { color, dashed, opacity, on } = lineType.get(route.layer);
    return { ...route, color: route.color ?? color, own: route.color, dashed, opacity, on };
  });
  const areas = known
    .filter((area) => byId.get(area.layer).on)
    .map((area) => {
      const { opacity, labels } = byId.get(area.layer);
      return { ...area, opacity, labels };
    });
  const attributes = (snapshot.definition.attributes ?? []).filter((a) => allowed(a, user));
  // A seed of a zone or a faction the user may not see is no place of theirs.
  const hiddenZones = new Set(
    snapshot.definition.layers.filter((l) => l.kind === "influence" && !allowed(l, user)).map((l) => l.id));
  const permittedFactions = (snapshot.definition.factions ?? []).filter((f) => allowed(f, user));
  solo.factions = solos(filters, "factions", permittedFactions.map((f) => f.id));
  const factions = permittedFactions.map((f) => ({
    ...f, on: shows("factions", f.id, (filters.factions ?? []).includes(f.id)),
  }));
  const hiddenFactions = new Set(
    (snapshot.definition.factions ?? []).filter((f) => !allowed(f, user)).map((f) => f.id));
  const everyType = snapshot.definition.types ?? [];
  const permittedTypes = everyType.filter((type) => allowed(type, user));
  const typeById = new Map(permittedTypes.map((type) => [type.id, type]));
  const named = new Set(everyType.map((type) => type.id));
  const factionById = new Map(factions.map((f) => [f.id, f]));
  const places = (snapshot.places ?? []).flatMap((place) => {
    if (!allowed(place, user)) return [];
    const seed = place.influence;
    if (seed && (hiddenZones.has(seed.layer) || hiddenFactions.has(seed.faction))) return [];
    const carried = (place.types ?? []).filter((id) => named.has(id));
    const types = carried.map((id) => typeById.get(id)).filter(Boolean);
    // A place whose every type is hidden from the user is hidden with them.
    if (carried.length && !types.length) return [];
    const [first] = types;
    return [{
      ...place,
      types: types.map((type) => type.id),
      // Its own colour and picture, else those of its first type or its faction.
      look: {
        color: first?.color ?? place.color,
        icon: place.icon ?? first?.icon ?? factionById.get(seed?.faction)?.icon ?? null,
      },
    }];
  });
  const defaults = { ...DEFAULTS, ...snapshot.defaults };
  // The pins of a zone the user does not see. Unless the zone says otherwise they
  // still shape the ground of those the user does see; only where they stand and
  // how far they reach goes along.
  const visible = new Set(places.map((place) => place.id));
  const veiledIn = (zone) =>
    user.isGM || zone.hiddenPins === "ignore"
      ? []
      : (snapshot.places ?? [])
          .filter((p) => p.influence?.layer === zone.id && !visible.has(p.id))
          .map((p) => ({ x: p.x, y: p.y, influence: p.influence }));
  const permittedZones = snapshot.definition.layers
    .filter((layer) => layer.kind === "influence" && allowed(layer, user));
  solo.zones = solos(filters, "zones", permittedZones.map((zone) => zone.id));
  const zones = permittedZones.map((zone) => ({
      ...zone,
      mode: zone.mode ?? defaults.mode,
      overlap: zone.overlap ?? defaults.overlap,
      shading: zone.shading ?? defaults.shading,
      own: { mode: zone.mode, overlap: zone.overlap, shading: zone.shading },
      on: shows("zones", zone.id, hidden.has(zone.id)),
      opacity: filters.opacity?.[zone.id] ?? 1,
      seeds: places.filter((p) => p.influence?.layer === zone.id),
      veiled: veiledIn(zone),
    }));
  const seeded = new Set(zones.flatMap((zone) => zone.seeds.map((p) => p.id)));
  const plain = places.filter((place) => !seeded.has(place.id));
  const off = new Set(filters.hiddenTypes ?? []);
  solo.types = solos(filters, "types", [...permittedTypes.map((type) => type.id), UNTYPED]);
  const types = permittedTypes.map((type) => ({
    ...type, on: shows("types", type.id, off.has(type.id)), count: plain.filter((p) => p.types.includes(type.id)).length,
  }));
  const untyped = { on: shows("types", UNTYPED, off.has(UNTYPED)), count: plain.filter((p) => !p.types.length).length };
  const typesOn = new Set(types.filter((type) => type.on).map((type) => type.id));
  // A place shows while one of its types is on.
  const switched = (place) => (place.types.length ? place.types.some((id) => typesOn.has(id)) : untyped.on);
  const permissions = snapshot.definition.permissions ?? normalizePermissions();
  const owners = snapshot.owners ?? [];
  const shared = sharedWith(owners, user, { permissions, countPrivate: filters.privatePins === true });
  const view = {
    layers,
    areas,
    routeTypes,
    routes: knownRoutes.filter((route) => route.on),
    attributes,
    // The attribute drawn as a heatmap.
    heat: attributes.find((a) => a.id === filters.heat) ?? null,
    places: filters.places === false ? [] : plain.filter(switched),
    types,
    untyped,
    zones,
    factions,
    // Whom a choice of players offers, and what this user may do with pins.
    players: owners.filter((o) => !o.isGM).map(({ id, name }) => ({ id, name })),
    may: Object.fromEntries(PERMISSIONS.map((name) => [name, includes(permissions[name], user)])),
    scale: snapshot.definition.scale ?? null,
    pins: filters.mine === false ? [] : shared.pins,
    waypoints: shared.waypoints,
    all: { areas: known, routes: knownRoutes, places, pins: shared.pins },
    // What bounds influence: every limit and barrier, seen or not, so that all
    // users get the same shapes.
    walls: snapshot.areas,
    barriers: barriersOf(snapshot),
    turns,
    turn,
    filters,
    solo,
  };
  if (view.heat) {
    const readings = limitReadings(view, view.heat);
    view.areas = areas.map((area) => ({ ...area, reading: readings.get(area.id) ?? null }));
    const along = routeReadings(view, view.heat);
    view.routes = view.routes.map((route) => ({ ...route, reading: along.get(route.id) ?? null }));
  }
  return view;
}

/** Filters after a click on a limit type; `only` leaves that one alone on. */
export function toggleLayer(filters, layers, id, { only = false } = {}) {
  const ids = new Set(layers.map((l) => l.id));
  let hidden;
  if (only) hidden = [...filters.hidden.filter((l) => !ids.has(l)), ...[...ids].filter((l) => l !== id)];
  else if (filters.hidden.includes(id)) hidden = filters.hidden.filter((l) => l !== id);
  else hidden = [...filters.hidden, id];
  return { ...filters, hidden };
}

/** Filters after a click on a place type; `only` leaves that one alone on. */
export function toggleType(filters, types, id, { only = false } = {}) {
  const ids = [...types.map((type) => type.id), UNTYPED];
  const off = filters.hiddenTypes ?? [];
  if (only) return { ...filters, hiddenTypes: ids.filter((other) => other !== id) };
  return { ...filters, hiddenTypes: off.includes(id) ? off.filter((other) => other !== id) : [...off, id] };
}

/** All of some layers on or off, leaving the others as they are. */
export function setAll(filters, layers, on) {
  const ids = layers.map((l) => l.id);
  const rest = filters.hidden.filter((id) => !ids.includes(id));
  return { ...filters, hidden: on ? rest : [...rest, ...ids] };
}

export const toggleFaction = (filters, id) => ({
  ...filters,
  factions: (filters.factions ?? []).includes(id)
    ? filters.factions.filter((f) => f !== id)
    : [...(filters.factions ?? []), id],
});

/** Items whose name holds the text, those starting with it first. */
export function searchByName(items, text, limit = 20) {
  const q = text.trim().toLocaleLowerCase();
  if (!q) return [];
  const rank = (name) => (name.toLocaleLowerCase().startsWith(q) ? 0 : 1);
  return items
    .filter((a) => a.name.toLocaleLowerCase().includes(q))
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
    .slice(0, limit);
}
