/* Foundry hooks turned into one "the map changed" call per frame. */

import { ID } from "./settings.js";

export function watchMap(onChange) {
  let pending = false;
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      onChange();
    });
  };
  const onScene = (document) => {
    const scene = document.documentName === "Scene" ? document : document.parent;
    if (scene?.id === canvas.scene?.id) schedule();
  };
  for (const hook of ["createRegion", "updateRegion", "deleteRegion", "createNote", "updateNote", "deleteNote", "updateScene"]) {
    Hooks.on(hook, onScene);
  }
  // Own pins and waypoints live on users; descriptions in journals.
  Hooks.on("updateUser", (user, changes) => changes.flags?.[ID] && schedule());
  for (const hook of ["createUser", "deleteUser", "updateJournalEntry", "updateJournalEntryPage", "updateActor", "updateSetting"]) {
    Hooks.on(hook, schedule);
  }
}
