/*
 * The map definition kept on a scene: its limit types, route types, attributes,
 * zones of influence, factions, scale and version. A layer's kind says which it
 * is: "areas" a limit type, "lines" a route type, "influence" a zone.
 */

import { COMBINES, REACHES, normalizeValues } from "./attributes.js";
import { normalizeAudience, normalizePermissions } from "./audience.js";
import { normalizeBarrier } from "./barriers.js";
import { MODES } from "./geometry/influence.js";
import { picture } from "./icons.js";
import { normalizeScale } from "./scale.js";

export const VERSION = 2;

export const defaultLayers = () => [
  { id: "limits", name: "Limits", kind: "areas", color: "#35d07f" },
];

export const createDefinition = () => ({
  version: VERSION,
  scale: null,
  layers: defaultLayers(),
  attributes: [],
  factions: [],
  types: [],
  permissions: normalizePermissions(),
});

// One step per version: MIGRATIONS[n] turns version n into n + 1.
const MIGRATIONS = {
  // Heatmaps became attributes; a heatmap is now one way to draw one.
  1: ({ heatmaps, ...data }) => ({ ...data, attributes: heatmaps ?? data.attributes ?? [] }),
};

const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value ?? "");
const colorOr = (value, fallback) => (isColor(value) ? value : fallback);

const normalizeZone = (layer) => ({
  ...layer,
  id: layer.id,
  name: String(layer.name || layer.id),
  kind: "influence",
  // Null follows the module's setting.
  mode: MODES.includes(layer.mode) ? layer.mode : null,
  overlap: ["owner", "contested"].includes(layer.overlap) ? layer.overlap : null,
  shading: ["flat", "gradient"].includes(layer.shading) ? layer.shading : null,
  // Whether pins a player does not see still shape what the player does see.
  hiddenPins: layer.hiddenPins === "ignore" ? "ignore" : "shape",
  radius: Number(layer.radius) > 0 ? Number(layer.radius) : 100,
  radiusPerPin: layer.radiusPerPin !== false,
  // A new zone is the Gamemaster's until shared.
  visible: normalizeAudience(layer.visible, "gm"),
  values: normalizeValues(layer.values),
});

const normalizeFaction = (faction) => ({
  ...faction,
  id: faction.id,
  name: String(faction.name || faction.id),
  color: colorOr(faction.color, "#ff2a6d"),
  visible: normalizeAudience(faction.visible),
  // A picture for its pins; null draws a dot of its colour.
  icon: picture(faction.icon),
  values: normalizeValues(faction.values),
});

const normalizeRouteType = (layer) => ({
  ...layer,
  id: layer.id,
  name: String(layer.name || layer.id),
  kind: "lines",
  color: colorOr(layer.color, "#ff8a1f"),
  visible: normalizeAudience(layer.visible),
  dashed: layer.dashed === true,
  // What every route of the type does to influence, unless it says otherwise.
  barrier: normalizeBarrier(layer.barrier),
  // What every route of the type carries, under what each carries itself.
  values: normalizeValues(layer.values),
});

const normalizeArea = (layer) => ({
  ...layer,
  id: layer.id,
  name: String(layer.name || layer.id),
  kind: layer.kind || "areas",
  color: colorOr(layer.color, "#00f0ff"),
  visible: normalizeAudience(layer.visible),
  // False for maps with printed names: ours then show on hover and selection.
  labels: layer.labels !== false,
});

const KINDS = { influence: normalizeZone, lines: normalizeRouteType };
const normalizeLayer = (layer) => (KINDS[layer.kind] ?? normalizeArea)(layer);

function normalizeAttribute(attribute) {
  const min = Number.isFinite(Number(attribute.min)) ? Number(attribute.min) : 0;
  let max = Number.isFinite(Number(attribute.max)) ? Number(attribute.max) : 10;
  if (max <= min) max = min + 1;
  const base = attribute.base === "" || attribute.base === null || attribute.base === undefined ? NaN : Number(attribute.base);
  return {
    ...attribute,
    id: attribute.id,
    name: String(attribute.name || attribute.id),
    min,
    max,
    // What an adjustment starts from where nothing sets a value; null is the lowest.
    base: Number.isFinite(base) ? base : null,
    from: colorOr(attribute.from, "#2aa7d8"),
    to: colorOr(attribute.to, "#ff2a6d"),
    reach: REACHES.includes(attribute.reach) ? attribute.reach : "page",
    radius: Number(attribute.radius) > 0 ? Number(attribute.radius) : 100,
    combine: COMBINES.includes(attribute.combine) ? attribute.combine : "average",
    // Whether what a source changes shrinks with the distance from it.
    fade: attribute.fade === true,
    // An attribute is the Gamemaster's until shared.
    visible: normalizeAudience(attribute.visible, "gm"),
  };
}

// A type of place: a colour and a picture its places show on the map.
const normalizeType = (type) => ({
  ...type,
  id: type.id,
  name: String(type.name || type.id),
  color: colorOr(type.color, "#00f0ff"),
  icon: picture(type.icon),
  visible: normalizeAudience(type.visible),
});

const unique = (list) => {
  const seen = new Set();
  return list.filter((item) => item?.id && !seen.has(item.id) && seen.add(item.id));
};

/**
 * Read a stored definition.
 *
 * @returns {{definition: object, readOnly: boolean}|null} Null if the scene is
 *   not a map; read only if a newer module version wrote it.
 */
export function readDefinition(stored) {
  if (!stored || typeof stored !== "object") return null;
  let data = structuredClone(stored);
  let version = Number(data.version) || 1;
  const readOnly = version > VERSION;
  while (version < VERSION) {
    data = MIGRATIONS[version](data);
    version += 1;
  }
  const layers = unique(Array.isArray(data.layers) ? data.layers : defaultLayers()).map(normalizeLayer);
  const attributes = unique(Array.isArray(data.attributes) ? data.attributes : []).map(normalizeAttribute);
  // Saving a flag merges it, so a migrated map keeps its old list in storage.
  delete data.heatmaps;
  const factions = unique(Array.isArray(data.factions) ? data.factions : []).map(normalizeFaction);
  const types = unique(Array.isArray(data.types) ? data.types : []).map(normalizeType);
  return {
    definition: {
      ...data, version, scale: normalizeScale(data.scale), layers, attributes, factions, types,
      permissions: normalizePermissions(data.permissions),
    },
    readOnly,
  };
}

export const slug = (name) =>
  String(name)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function freeId(list, name, fallback) {
  const base = slug(name) || fallback;
  let id = base;
  for (let n = 2; list.some((item) => item.id === id); n += 1) id = `${base}-${n}`;
  return id;
}

const NORMALIZE = {
  layers: normalizeLayer, attributes: normalizeAttribute, factions: normalizeFaction, types: normalizeType,
};

/**
 * A definition with a new item, and the item made. A layer is a limit type
 * unless its kind says it is a route type or a zone of influence.
 */
export function addItem(definition, list, data) {
  const items = definition[list] ?? [];
  const kind = list === "layers" ? { kind: KINDS[data.kind] ? data.kind : "areas" } : {};
  const fallback = { layers: "type", attributes: "attribute", factions: "faction", types: "type" }[list];
  const item = NORMALIZE[list]({ ...data, ...kind, id: freeId(items, data.name, fallback) });
  return { definition: { ...definition, [list]: [...items, item] }, item };
}

export function updateItem(definition, list, id, changes) {
  const normalize = NORMALIZE[list];
  return {
    ...definition,
    [list]: definition[list].map((item) => (item.id === id ? normalize({ ...item, ...changes, id }) : item)),
  };
}

/** A definition with what zones and factions held at a turn. */
export const restoreDefinition = (definition, turn) => ({
  ...definition,
  layers: definition.layers.map((layer) => {
    const saved = layer.kind === "influence" ? turn.zones[layer.id] : null;
    return saved ? { ...layer, radius: saved.radius ?? layer.radius, values: saved.values } : layer;
  }),
  factions: definition.factions.map((f) => (turn.factions[f.id] ? { ...f, values: turn.factions[f.id] } : f)),
});

export const removeItem = (definition, list, id) => ({
  ...definition,
  [list]: definition[list].filter((item) => item.id !== id),
});
