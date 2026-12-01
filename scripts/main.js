/* Wiring only: builds the parts and connects them to Foundry. */

import { createMapSurface } from "./canvas/layer.js";
import { areasFeature } from "./features/areas/index.js";
import { codexFeature } from "./features/codex/index.js";
import { attributesFeature } from "./features/attributes/index.js";
import { mineFeature } from "./features/mine/index.js";
import { permissionsFeature } from "./features/permissions/index.js";
import { placesFeature } from "./features/places/index.js";
import { routesFeature } from "./features/routes/index.js";
import { zonesFeature } from "./features/zones/index.js";
import { createCamera } from "./foundry/camera.js";
import { createCommands } from "./foundry/commands.js";
import { createDocuments } from "./foundry/documents.js";
import { watchMap } from "./foundry/events.js";
import { isMap, readSnapshot } from "./foundry/repository.js";
import { autoOpen, ID, readFilters, registerSettings, travelDefault, writeFilters } from "./foundry/settings.js";
import { createRegistry } from "./registry.js";
import { createStore } from "./store.js";
import { createShell } from "./ui/shell.js";

const t = (key, data) =>
  data ? game.i18n.format(`CITYMAP.${key}`, data) : game.i18n.localize(`CITYMAP.${key}`);

let shell = null;
let store = null;
let returnTo = null; // the map this client left by a scene link

const load = () => store.load(readSnapshot(canvas.scene), readFilters(canvas.scene.id));

/** Open map mode, offering the Gamemaster to set the scene up first. */
async function open() {
  if (!shell || !canvas.ready || !canvas.scene) return;
  if (!isMap(canvas.scene)) {
    // Away from a map reached by a link, M leads back to it.
    const map = returnTo && game.scenes.get(returnTo);
    if (map) {
      returnTo = null;
      await map.view();
      return open();
    }
    if (!game.user.isGM) return ui.notifications.info(t("NotAMap"));
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: t("SetUpTitle") },
      content: `<p>${t("SetUpBody")}</p>`,
    });
    if (!confirmed) return;
    await createCommands().initMap();
  }
  load();
  shell.open();
}

const toggle = () => (shell?.state.open ? shell.close() : open());

Hooks.once("init", () => {
  registerSettings();
  game.keybindings.register(ID, "toggle", {
    name: "CITYMAP.Toggle",
    editable: [{ key: "KeyM" }],
    onDown: () => {
      toggle();
      return true;
    },
  });
});

Hooks.on("getSceneControlButtons", (controls) => {
  const group = controls.notes ?? controls.tokens;
  if (!group) return;
  group.tools[ID] = {
    name: ID,
    title: "CITYMAP.Toggle",
    icon: "fa-solid fa-map-location-dot",
    order: Object.keys(group.tools).length,
    button: true,
    onChange: () => toggle(),
  };
});

// Registered before the first canvas is drawn.
Hooks.once("setup", () => {
  const camera = createCamera();
  const surface = createMapSurface();
  const registry = createRegistry();
  const commands = createCommands();
  const documents = createDocuments();
  const user = () => game.user;
  store = createStore({ user });
  const saveFilters = (filters) => writeFilters(canvas.scene.id, filters);
  shell = createShell({ t, camera, surface, store, registry, user, saveFilters });
  // A choice of this user: shown at once and kept in this browser.
  const apply = (filters) => {
    store.setFilters(filters);
    saveFilters(filters);
  };
  const travel = async (link) => {
    returnTo = canvas.scene.id;
    shell.close();
    if (await documents.travel(link.uuid)) ui.notifications.info(t("ReturnHint"));
  };
  const sceneGrid = () => canvas.scene.grid;
  const parts = { t, store, shell, camera, surface, registry, commands, documents, user, apply, travel, travelDefault, sceneGrid };

  // The order decides who answers the pointer first: pins lie above routes, and
  // routes above limits.
  for (const feature of [mineFeature, placesFeature, zonesFeature, routesFeature, areasFeature, attributesFeature, permissionsFeature, codexFeature]) {
    registry.add(feature(parts));
  }

  Hooks.on("canvasReady", () => {
    if (autoOpen() && isMap(canvas.scene) && !shell.state.open) open();
  });
  // The camera of the scene being left must not be restored on the next one.
  Hooks.on("canvasTearDown", () => shell.close({ restore: false }));
  Hooks.on("canvasPan", () => shell.redraw());
  watchMap(() => shell.state.open && load());

  game.modules.get(ID).api = {
    open,
    close: () => shell.close(),
    toggle,
    get isOpen() {
      return shell.state.open;
    },
  };
});
