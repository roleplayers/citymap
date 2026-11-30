/*
 * What one user sees. Canvas, legend and search all ask here, so they cannot
 * disagree.
 */

export const emptyFilters = () => ({ hidden: [], opacity: {} });

const allowed = (item, user) => user.isGM || item.visible !== "gm";

/**
 * @param {{definition: object, areas: object[]}} snapshot
 * @param {{isGM: boolean}} user
 * @param {{hidden: string[], opacity: object}} filters - This user's choices
 * @returns {{layers: object[], areas: object[]}} The layers the user may see,
 *   with their state, and the areas to draw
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
  const areas = permitted
    .filter((area) => byId.get(area.layer)?.on)
    .map((area) => {
      const { opacity, labels } = byId.get(area.layer);
      return { ...area, opacity, labels };
    });
  return { layers, areas };
}

/** Filters after a click on a layer; `only` leaves that layer alone on. */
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

/** Areas whose name holds the text, those starting with it first. */
export function searchAreas(areas, text, limit = 20) {
  const q = text.trim().toLocaleLowerCase();
  if (!q) return [];
  const rank = (name) => (name.toLocaleLowerCase().startsWith(q) ? 0 : 1);
  return areas
    .filter((a) => a.name.toLocaleLowerCase().includes(q))
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
    .slice(0, limit);
}
