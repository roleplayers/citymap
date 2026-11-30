/* Reads documents and flags into plain objects. Nothing here writes. */

import { readDefinition } from "../core/definition.js";
import { ID } from "./settings.js";

export const isMap = (scene) => !!scene?.getFlag(ID, "definition");

export function readArea(region) {
  const flags = region.flags?.[ID];
  if (!flags?.layer) return null;
  return {
    id: region.id,
    name: region.name,
    color: region.color?.css ?? String(region.color),
    layer: flags.layer,
    visible: flags.visible === "gm" ? "gm" : "all",
    shapes: region.toObject().shapes,
  };
}

/** Everything the module knows about a scene, or null if it is not a map. */
export function readSnapshot(scene) {
  const read = readDefinition(scene?.getFlag(ID, "definition"));
  if (!read) return null;
  return {
    sceneId: scene.id,
    name: scene.navName || scene.name,
    ...read,
    areas: scene.regions.contents.map(readArea).filter(Boolean),
  };
}
