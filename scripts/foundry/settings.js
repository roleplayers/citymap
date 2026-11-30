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

export function readFilters(sceneId) {
  const stored = game.settings.get(ID, "filters")[key(sceneId)];
  return { ...emptyFilters(), ...stored };
}

export function writeFilters(sceneId, filters) {
  const all = game.settings.get(ID, "filters");
  return game.settings.set(ID, "filters", { ...all, [key(sceneId)]: filters });
}

export const autoOpen = () => game.settings.get(ID, "autoOpen");
export const travelDefault = () => game.settings.get(ID, "travelDefault");
