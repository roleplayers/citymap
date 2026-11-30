/* Foundry hooks turned into one "the map changed" call per frame. */

export function watchMap(onChange) {
  let pending = false;
  const changed = (document) => {
    const scene = document.documentName === "Scene" ? document : document.parent;
    if (scene?.id !== canvas.scene?.id || pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      onChange();
    });
  };
  for (const hook of ["createRegion", "updateRegion", "deleteRegion", "updateScene"]) {
    Hooks.on(hook, changed);
  }
}
