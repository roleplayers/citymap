/*
 * Turns: saved states of a map. A turn keeps the influence pins and what limits,
 * routes, places, zones and factions carry, so that the map can be read as it
 * stood then. Looking at a turn changes nothing.
 */

import { normalizeAudience } from "./audience.js";
import { normalizeValues } from "./attributes.js";
import { normalizeInfluence } from "./entry.js";

const carried = (items) =>
  Object.fromEntries(items.map((item) => [item.id, item.values ?? {}]));

/** The state of a map now, as a turn. */
export function captureTurn({ definition, areas, routes = [], places = [] }, { name, order, visible = "gm" }) {
  const zones = definition.layers.filter((l) => l.kind === "influence");
  return {
    name,
    order,
    visible,
    seeds: places.filter((p) => p.influence).map((p) => ({
      id: p.id, name: p.name, x: p.x, y: p.y, color: p.color, visible: p.visible,
      icon: p.icon ?? null, influence: p.influence, values: p.values ?? {},
    })),
    areas: carried(areas),
    routes: carried(routes),
    places: carried(places.filter((p) => !p.influence)),
    zones: Object.fromEntries(zones.map((z) => [z.id, { radius: z.radius, values: z.values ?? {} }])),
    factions: carried(definition.factions ?? []),
  };
}

/** A stored turn, or null if it holds no state. */
export function normalizeTurn(id, data) {
  if (!data || !Array.isArray(data.seeds)) return null;
  const values = (map) => Object.fromEntries(Object.entries(map ?? {}).map(([key, v]) => [key, normalizeValues(v)]));
  return {
    id,
    name: String(data.name || "Turn"),
    order: Number(data.order) || 0,
    visible: normalizeAudience(data.visible, "gm"),
    seeds: data.seeds.flatMap((seed) => {
      const influence = normalizeInfluence(seed?.influence);
      if (!seed?.id || !influence || !Number.isFinite(seed.x) || !Number.isFinite(seed.y)) return [];
      return [{
        id: seed.id, type: "place", name: String(seed.name || "Pin"), x: seed.x, y: seed.y,
        color: seed.color ?? "#888888", visible: normalizeAudience(seed.visible), icon: seed.icon ?? null,
        influence, values: normalizeValues(seed.values), types: [], fields: [], links: [], page: null,
      }];
    }),
    areas: values(data.areas),
    routes: values(data.routes),
    places: values(data.places),
    zones: Object.fromEntries(Object.entries(data.zones ?? {}).map(([key, z]) =>
      [key, { radius: Number(z.radius) > 0 ? Number(z.radius) : null, values: normalizeValues(z.values) }])),
    factions: values(data.factions),
  };
}

/** The turns in the order they were played. */
export const ordered = (turns) => [...turns].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

/**
 * A snapshot as the map stood at a turn. What the turn does not know, such as a
 * limit drawn since, stays as it is; a pin placed since is not there.
 */
export function atTurn(snapshot, turn) {
  const then = (map) => (item) => (map[item.id] ? { ...item, values: map[item.id] } : item);
  const present = new Map((snapshot.places ?? []).map((p) => [p.id, p]));
  const layers = snapshot.definition.layers.map((layer) => {
    const saved = layer.kind === "influence" ? turn.zones[layer.id] : null;
    return saved ? { ...layer, radius: saved.radius ?? layer.radius, values: saved.values } : layer;
  });
  return {
    ...snapshot,
    definition: {
      ...snapshot.definition,
      layers,
      factions: (snapshot.definition.factions ?? []).map(then(turn.factions)),
    },
    areas: snapshot.areas.map(then(turn.areas)),
    routes: (snapshot.routes ?? []).map(then(turn.routes)),
    places: [
      ...(snapshot.places ?? []).filter((p) => !p.influence).map(then(turn.places)),
      // A pin still there keeps its page and links.
      ...turn.seeds.map((seed) => ({ ...(present.get(seed.id) ?? seed), ...pick(seed) })),
    ],
  };
}

const pick = ({ id, name, x, y, color, visible, icon, influence, values }) =>
  ({ id, name, x, y, color, visible, icon, influence, values });

// Values to write over those held now: what the turn does not carry is emptied.
const over = (now, then) => ({ ...Object.fromEntries(Object.keys(now ?? {}).map((id) => [id, null])), ...then });

const changed = (items, map) =>
  Object.fromEntries(
    items
      .filter((item) => map[item.id] && JSON.stringify(item.values ?? {}) !== JSON.stringify(map[item.id]))
      .map((item) => [item.id, over(item.values, map[item.id])]),
  );

/**
 * What must be written for a map to stand again as it did at a turn. Limits,
 * routes and places made since stay; influence pins placed since go, unless they
 * were places then, which they become again.
 */
export function restorePlan(snapshot, turn) {
  const places = snapshot.places ?? [];
  const present = new Map(places.map((place) => [place.id, place]));
  const kept = new Set(turn.seeds.map((seed) => seed.id));
  const gone = places.filter((place) => place.influence && !kept.has(place.id));
  const plain = places.filter((place) => !kept.has(place.id) && turn.places[place.id]);
  return {
    seeds: {
      create: turn.seeds.filter((seed) => !present.has(seed.id)),
      update: turn.seeds
        .filter((seed) => present.has(seed.id))
        .map((seed) => ({ ...seed, values: over(present.get(seed.id).values, seed.values) })),
      clear: gone.filter((place) => turn.places[place.id]).map((place) => place.id),
      remove: gone.filter((place) => !turn.places[place.id]).map((place) => place.id),
    },
    places: changed(plain, turn.places),
    areas: changed(snapshot.areas, turn.areas),
    routes: changed(snapshot.routes ?? [], turn.routes),
  };
}
