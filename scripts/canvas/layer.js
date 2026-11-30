/*
 * The drawing surface of map mode: one PIXI container above the scene, with a
 * child for each feature. Sizes given in screen pixels stay constant at any zoom.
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
    root.zIndex = 10000;
  };

  return {
    /** An emptied graphics object of a feature, drawn in the order first asked. */
    graphics(name) {
      attach();
      if (!parts.has(name)) parts.set(name, root.addChild(new PIXI.Graphics()));
      const graphics = parts.get(name);
      graphics.clear();
      return graphics;
    },
    /** A container of text labels, emptied. */
    labels(name) {
      attach();
      if (!parts.has(name)) parts.set(name, root.addChild(new PIXI.Container()));
      const container = parts.get(name);
      for (const child of container.removeChildren()) child.destroy();
      return container;
    },
    label(container, text, x, y, { size = 14, color = "#ffffff", font = "sans-serif" } = {}) {
      const scale = canvas.stage.scale.x;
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
      node.scale.set(0.5 / scale);
      container.addChild(node);
    },
    pixels: (n) => n / canvas.stage.scale.x,
    destroy() {
      if (root && !root.destroyed) root.destroy({ children: true });
      root = null;
      parts.clear();
    },
  };
}
