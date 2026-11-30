/* Wiring only: builds the parts and connects them to Foundry. */

import { createMapSurface } from "./canvas/layer.js";
import { areasFeature } from "./features/areas/index.js";
import { createCamera } from "./foundry/camera.js";
import { createCommands } from "./foundry/commands.js";
import { watchMap } from "./foundry/events.js";
import { isMap, readSnapshot } from "./foundry/repository.js";
import { autoOpen, ID, readFilters, registerSettings, writeFilters } from "./foundry/settings.js";
import { createRegistry } from "./registry.js";
import { createStore } from "./store.js";
import { createShell } from "./ui/shell.js";

const t = (key, data) =>
  data ? game.i18n.format(`CITYMAP.${key}`, data) : game.i18n.localize(`CITYMAP.${key}`);

let shell = null;
let store = null;

const load = () => store.load(readSnapshot(canvas.scene), readFilters(canvas.scene.id));

/** Open map mode, offering the Gamemaster to set the scene up first. */
async function open() {
  if (!shell || !canvas.ready || !canvas.scene) return;
  if (!isMap(canvas.scene)) {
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
  store = createStore({ user: () => game.user });
  shell = createShell({
    t,
    camera,
    surface,
    store,
    registry,
    user: () => game.user,
    saveFilters: (filters) => writeFilters(canvas.scene.id, filters),
  });
  registry.add(areasFeature({ t, store, shell, camera, surface, commands }));

  Hooks.on("canvasReady", () => {
    if (autoOpen() && isMap(canvas.scene)) open();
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
