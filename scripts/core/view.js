/*
 * What one user sees. Canvas, legend, search and reader all ask here, so they
 * cannot disagree.
 */

import { sharedWith } from "./mine.js";

export const emptyFilters = () => ({ hidden: [], opacity: {}, heat: null, places: true, mine: true });

const allowed = (item, user) => user.isGM || item.visible !== "gm";

/**
 * @param {{definition: object, areas: object[], places?: object[], owners?: object[]}} snapshot
 * @param {{id?: string, isGM: boolean}} user
 * @param {object} filters - This user's choices
 * @returns The limit types and heatmaps the user may see with their state, and
 *   what to draw; `all` holds everything permitted, shown or not
 */
export function buildView(snapshot, user, filters = emptyFilters()) {
  const hidden = new Set(filters.hidden);
  const permitted = snapshot.areas.filter((area) => allowed(area, user));
  const layers = snapshot.definition.layers
    .filter((layer) => allowed(layer, user))
    .map((layer) => ({
      ...layer,
      on: !hidden.has(layer.id),
      opacity: filters.opacity?.[layer.id] ?? 1,
      count: permitted.filter((area) => area.layer === layer.id).length,
    }));
  const byId = new Map(layers.map((layer) => [layer.id, layer]));
  const known = permitted.filter((area) => byId.has(area.layer));
  const areas = known
    .filter((area) => byId.get(area.layer).on)
    .map((area) => {
      const { opacity, labels } = byId.get(area.layer);
      return { ...area, opacity, labels };
    });
  const heatmaps = (snapshot.definition.heatmaps ?? []).filter((h) => allowed(h, user));
  const places = (snapshot.places ?? []).filter((place) => allowed(place, user));
  const shared = sharedWith(snapshot.owners ?? [], user);
  return {
    layers,
    areas,
    heatmaps,
    heat: heatmaps.find((h) => h.id === filters.heat) ?? null,
    places: filters.places === false ? [] : places,
    pins: filters.mine === false ? [] : shared.pins,
    waypoints: shared.waypoints,
    all: { areas: known, places, pins: shared.pins },
    filters,
  };
}

/** Filters after a click on a limit type; `only` leaves that one alone on. */
export function toggleLayer(filters, layers, id, { only = false } = {}) {
  let hidden;
  if (only) hidden = layers.map((l) => l.id).filter((l) => l !== id);
  else if (filters.hidden.includes(id)) hidden = filters.hidden.filter((l) => l !== id);
  else hidden = [...filters.hidden, id];
  return { ...filters, hidden };
}

export const setAll = (filters, layers, on) => ({
  ...filters,
  hidden: on ? [] : layers.map((l) => l.id),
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
