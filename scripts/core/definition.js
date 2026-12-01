/*
 * The map definition kept on a scene: its limit types, heatmaps, zones of
 * influence, factions, scale and version. A limit type is a layer of kind
 * "areas"; a zone layer is one of kind "influence".
 */

import { MODES } from "./geometry/influence.js";
import { normalizeScale } from "./scale.js";

export const VERSION = 1;

export const defaultLayers = () => [
  { id: "limits", name: "Limits", kind: "areas", color: "#35d07f" },
];

export const createDefinition = () => ({
  version: VERSION,
  scale: null,
  layers: defaultLayers(),
  heatmaps: [],
  factions: [],
});

// One step per version: MIGRATIONS[n] turns version n into n + 1.
const MIGRATIONS = {};

const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value ?? "");
const colorOr = (value, fallback) => (isColor(value) ? value : fallback);
const visibility = (value) => (value === "gm" ? "gm" : "all");

const normalizeZone = (layer) => ({
  ...layer,
  id: layer.id,
  name: String(layer.name || layer.id),
  kind: "influence",
  // Null follows the module's setting.
  mode: MODES.includes(layer.mode) ? layer.mode : null,
  overlap: ["owner", "contested"].includes(layer.overlap) ? layer.overlap : null,
  radius: Number(layer.radius) > 0 ? Number(layer.radius) : 100,
  radiusPerPin: layer.radiusPerPin !== false,
  // A new zone is the Gamemaster's until shared.
  visible: layer.visible === "all" ? "all" : "gm",
});

const normalizeFaction = (faction) => ({
  ...faction,
  id: faction.id,
  name: String(faction.name || faction.id),
  color: colorOr(faction.color, "#ff2a6d"),
});

const normalizeLayer = (layer) => layer.kind === "influence" ? normalizeZone(layer) : ({
  ...layer,
  id: layer.id,
  name: String(layer.name || layer.id),
  kind: layer.kind || "areas",
  color: colorOr(layer.color, "#00f0ff"),
  visible: visibility(layer.visible),
  // False for maps with printed names: ours then show on hover and selection.
  labels: layer.labels !== false,
});

function normalizeHeatmap(heatmap) {
  const min = Number.isFinite(Number(heatmap.min)) ? Number(heatmap.min) : 0;
  let max = Number.isFinite(Number(heatmap.max)) ? Number(heatmap.max) : 10;
  if (max <= min) max = min + 1;
  return {
    ...heatmap,
    id: heatmap.id,
    name: String(heatmap.name || heatmap.id),
    min,
    max,
    from: colorOr(heatmap.from, "#2aa7d8"),
    to: colorOr(heatmap.to, "#ff2a6d"),
    // A heatmap is the Gamemaster's until shared.
    visible: heatmap.visible === "all" ? "all" : "gm",
  };
}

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
  const heatmaps = unique(Array.isArray(data.heatmaps) ? data.heatmaps : []).map(normalizeHeatmap);
  const factions = unique(Array.isArray(data.factions) ? data.factions : []).map(normalizeFaction);
  return {
    definition: { ...data, version, scale: normalizeScale(data.scale), layers, heatmaps, factions },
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

const NORMALIZE = { layers: normalizeLayer, heatmaps: normalizeHeatmap, factions: normalizeFaction };

/**
 * A definition with a new item, and the item made. A layer is a limit type
 * unless its kind says it is a zone of influence.
 */
export function addItem(definition, list, data) {
  const items = definition[list] ?? [];
  const kind = list === "layers" ? { kind: data.kind === "influence" ? "influence" : "areas" } : {};
  const fallback = { layers: "type", heatmaps: "heatmap", factions: "faction" }[list];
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

export const removeItem = (definition, list, id) => ({
  ...definition,
  [list]: definition[list].filter((item) => item.id !== id),
});
