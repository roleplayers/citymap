/* The map definition kept on a scene: schema, defaults and versions. */

export const VERSION = 1;

const defaultLayers = () => [
  { id: "districts", name: "Districts", kind: "areas", color: "#35d07f" },
];

export const createDefinition = () => ({
  version: VERSION,
  scale: null,
  layers: defaultLayers(),
});

// One step per version: MIGRATIONS[n] turns version n into n + 1.
const MIGRATIONS = {};

const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value ?? "");

function normalizeLayer(layer) {
  return {
    ...layer,
    id: layer.id,
    name: String(layer.name || layer.id),
    kind: layer.kind || "areas",
    color: isColor(layer.color) ? layer.color : "#00f0ff",
    visible: layer.visible === "gm" ? "gm" : "all",
    // False for maps with printed names: ours then show on hover and selection.
    labels: layer.labels !== false,
  };
}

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
  const seen = new Set();
  const layers = (Array.isArray(data.layers) ? data.layers : defaultLayers())
    .filter((l) => l?.id && !seen.has(l.id) && seen.add(l.id))
    .map(normalizeLayer);
  return {
    definition: { ...data, version, scale: data.scale ?? null, layers },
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

/** A new area layer, with an id no other layer has. */
export function addLayer(definition, name, color) {
  const base = slug(name) || "layer";
  let id = base;
  for (let n = 2; definition.layers.some((l) => l.id === id); n += 1) {
    id = `${base}-${n}`;
  }
  const layer = normalizeLayer({ id, name, color, kind: "areas" });
  return {
    definition: { ...definition, layers: [...definition.layers, layer] },
    layer,
  };
}
