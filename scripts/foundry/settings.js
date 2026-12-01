/* World and client settings. */

import { emptyFilters } from "../core/view.js";

export const ID = "citymap";

export function registerSettings() {
  // Kept in this browser, per world, user and scene.
  game.settings.register(ID, "filters", {
    scope: "client",
    config: false,
    type: Object,
    default: {},
  });
  game.settings.register(ID, "travelDefault", {
    name: "CITYMAP.Settings.Travel",
    hint: "CITYMAP.Settings.TravelHint",
    scope: "world",
    config: true,
    type: String,
    choices: { gm: "CITYMAP.GmOnlyChoice", players: "CITYMAP.Players" },
    default: "gm",
  });
  game.settings.register(ID, "influenceMode", {
    name: "CITYMAP.Settings.Mode",
    hint: "CITYMAP.Settings.ModeHint",
    scope: "world",
    config: true,
    type: String,
    choices: { both: "CITYMAP.Modes.both", radius: "CITYMAP.Modes.radius", voronoi: "CITYMAP.Modes.voronoi" },
    default: "both",
  });
  game.settings.register(ID, "influenceOverlap", {
    name: "CITYMAP.Settings.Overlap",
    hint: "CITYMAP.Settings.OverlapHint",
    scope: "world",
    config: true,
    type: String,
    choices: { contested: "CITYMAP.Overlaps.contested", owner: "CITYMAP.Overlaps.owner" },
    default: "contested",
  });
  game.settings.register(ID, "influenceShading", {
    name: "CITYMAP.Settings.Shading",
    hint: "CITYMAP.Settings.ShadingHint",
    scope: "world",
    config: true,
    type: String,
    choices: { gradient: "CITYMAP.Shadings.gradient", flat: "CITYMAP.Shadings.flat" },
    default: "gradient",
  });
  game.settings.register(ID, "autoOpen", {
    name: "CITYMAP.Settings.AutoOpen",
    hint: "CITYMAP.Settings.AutoOpenHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });
}

const key = (sceneId) => `${game.world.id}.${game.user.id}.${sceneId}`;

/** This user's choices on a map, over the state the map starts in. */
export function readFilters(scene) {
  const stored = game.settings.get(ID, "filters")[key(scene.id)];
  // A map always opens on the present, whatever turn was last looked at.
  return { ...emptyFilters(), ...scene.getFlag(ID, "start"), ...stored, turn: null };
}

export function writeFilters(sceneId, filters) {
  const all = game.settings.get(ID, "filters");
  return game.settings.set(ID, "filters", { ...all, [key(sceneId)]: filters });
}

export const autoOpen = () => game.settings.get(ID, "autoOpen");
export const travelDefault = () => game.settings.get(ID, "travelDefault");

export const influenceDefaults = () => ({
  mode: game.settings.get(ID, "influenceMode"),
  overlap: game.settings.get(ID, "influenceOverlap"),
  shading: game.settings.get(ID, "influenceShading"),
});
