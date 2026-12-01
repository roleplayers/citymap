/* Reads documents and flags into plain objects. Nothing here writes. */

import { normalizeAudience } from "../core/audience.js";
import { readDefinition } from "../core/definition.js";
import { normalizeEntry, normalizeInfluence } from "../core/entry.js";
import { picture } from "../core/icons.js";
import { normalizeMine } from "../core/mine.js";
import { normalizeRoute } from "../core/route.js";
import { normalizeTurn } from "../core/turns.js";
import { ID, influenceDefaults } from "./settings.js";

export const isMap = (scene) => !!scene?.getFlag(ID, "definition");


export function readArea(region) {
  const flags = region.flags?.[ID];
  if (!flags?.layer) return null;
  return {
    id: region.id,
    type: "limit",
    name: region.name,
    color: region.color?.css ?? String(region.color),
    layer: flags.layer,
    visible: normalizeAudience(flags.visible),
    shapes: region.toObject().shapes,
    ...normalizeEntry(flags),
  };
}

export function readPlace(note) {
  const flags = note.flags?.[ID];
  if (!flags?.pin) return null;
  return {
    id: note.id,
    type: "place",
    name: note.text || note.entry?.name || "Place",
    x: note.x,
    y: note.y,
    color: /^#[0-9a-f]{6}$/i.test(flags.color) ? flags.color : "#00f0ff",
    visible: normalizeAudience(flags.visible),
    influence: normalizeInfluence(flags.influence),
    types: Array.isArray(flags.types) ? flags.types.filter((id) => typeof id === "string") : [],
    icon: picture(flags.icon),
    ...normalizeEntry(flags),
  };
}

// Routes have no document of their own: each is a key of one scene flag.
const readRoutes = (scene) =>
  Object.entries(scene.getFlag(ID, "routes") ?? {}).map(([id, data]) => normalizeRoute(id, data)).filter(Boolean);

const readTurns = (scene) =>
  Object.entries(scene.getFlag(ID, "turns") ?? {}).map(([id, data]) => normalizeTurn(id, data)).filter(Boolean);

const readOwners = (sceneId) =>
  game.users.contents.map((user) => ({
    id: user.id,
    name: user.name,
    isGM: user.isGM,
    mine: normalizeMine(user.flags?.[ID]?.maps?.[sceneId]),
  }));

/** Everything the module knows about a scene, or null if it is not a map. */
export function readSnapshot(scene) {
  const read = readDefinition(scene?.getFlag(ID, "definition"));
  if (!read) return null;
  return {
    sceneId: scene.id,
    name: scene.navName || scene.name,
    ...read,
    areas: scene.regions.contents.map(readArea).filter(Boolean),
    routes: readRoutes(scene),
    turns: readTurns(scene),
    places: scene.notes.contents.map(readPlace).filter(Boolean),
    owners: readOwners(scene.id),
    defaults: influenceDefaults(),
  };
}
