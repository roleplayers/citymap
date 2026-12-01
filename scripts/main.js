/* Wiring only: builds the parts and connects them to Foundry. */

import { createMapSurface } from "./canvas/layer.js";
import { areasFeature } from "./features/areas/index.js";
import { codexFeature } from "./features/codex/index.js";
import { attributesFeature } from "./features/attributes/index.js";
import { mineFeature } from "./features/mine/index.js";
import { permissionsFeature } from "./features/permissions/index.js";
import { placesFeature } from "./features/places/index.js";
import { routesFeature } from "./features/routes/index.js";
import { turnsFeature } from "./features/turns/index.js";
import { zonesFeature } from "./features/zones/index.js";
import { createCamera } from "./foundry/camera.js";
import { createCommands } from "./foundry/commands.js";
import { createDocuments } from "./foundry/documents.js";
import { watchMap } from "./foundry/events.js";
import { importPackage } from "./foundry/importer.js";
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

const load = () => store.load(readSnapshot(canvas.scene), readFilters(canvas.scene));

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

/** Make the map of a package, and take the Gamemaster to it. */
async function runImport(path) {
  ui.notifications.info(t("Importing"));
  try {
    const { scene, added } = await importPackage(path);
    await scene.view();
    ui.notifications.info(t("Imported", { name: scene.name, ...added }));
    return added;
  } catch (error) {
    console.error("citymap |", error);
    ui.notifications.error(t("ImportFailed", { error: error.message }));
    return null;
  }
}

async function askImport() {
  const path = await foundry.applications.api.DialogV2.prompt({
    window: { title: t("ImportTitle") },
    content: `<p>${t("ImportBody")}</p><div class="form-group"><label>${t("ImportPath")}</label>`
      + '<input type="text" name="path" placeholder="my-map/map.json" autofocus></div>',
    ok: { label: t("Import"), callback: (event, button) => button.form.elements.path.value.trim() },
    rejectClose: false,
  });
  if (path) await runImport(path);
}

Hooks.on("renderSceneDirectory", (app, element) => {
  const actions = element.querySelector(".header-actions");
  if (!game.user.isGM || !actions || actions.querySelector(".citymap-import")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "citymap-import";
  button.innerHTML = `<i class="fa-solid fa-map-location-dot"></i> ${t("ImportButton")}`;
  button.addEventListener("click", askImport);
  actions.append(button);
});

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
  for (const feature of [mineFeature, placesFeature, zonesFeature, routesFeature, areasFeature, attributesFeature, turnsFeature, permissionsFeature, codexFeature]) {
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
    importPackage: runImport,
    get isOpen() {
      return shell.state.open;
    },
  };
});
