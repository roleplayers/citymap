/*
 * The drawing surface of map mode: one PIXI container above the scene, with a
 * child per feature, stacked by order. Sizes given in screen pixels stay
 * constant at any zoom.
 */

export function createMapSurface() {
  let root = null;
  const parts = new Map();

  const attach = () => {
    if (root && !root.destroyed) return;
    parts.clear();
    root = canvas.interface.addChild(new PIXI.Container());
    root.name = "citymap";
    root.eventMode = "none";
    root.sortableChildren = true;
    root.zIndex = 10000;
  };
  const part = (name, order, Kind) => {
    attach();
    if (!parts.has(name)) {
      const child = root.addChild(new Kind());
      child.zIndex = order;
      parts.set(name, child);
    }
    return parts.get(name);
  };

  return {
    /** An emptied graphics object. */
    graphics(name, order = 0) {
      const graphics = part(name, order, PIXI.Graphics);
      graphics.clear();
      return graphics;
    },
    /** An emptied container of text labels. */
    labels(name, order = 0) {
      const container = part(name, order, PIXI.Container);
      for (const child of container.removeChildren()) child.destroy();
      return container;
    },
    label(container, text, x, y, { size = 14, color = "#ffffff", font = "sans-serif" } = {}) {
      const node = new PIXI.Text(text, {
        fontFamily: font,
        fontSize: size * 2,
        fill: color,
        stroke: "#0a0a0f",
        strokeThickness: 8,
        letterSpacing: 2,
      });
      node.anchor.set(0.5);
      node.position.set(x, y);
      node.scale.set(0.5 / canvas.stage.scale.x);
      container.addChild(node);
    },
    pixels: (n) => n / canvas.stage.scale.x,
    /** The scene's own pins step aside while the module draws them. */
    hideSceneNotes(hidden) {
      if (canvas.notes) canvas.notes.visible = !hidden;
    },
    destroy() {
      if (root && !root.destroyed) root.destroy({ children: true });
      root = null;
      parts.clear();
    },
  };
}
