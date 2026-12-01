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
  // Pictures are loaded once; null while on the way or if they cannot load.
  const textures = new Map();
  const texture = (src, ready) => {
    if (!textures.has(src)) {
      textures.set(src, null);
      foundry.canvas.loadTexture(src)
        .then((loaded) => {
          textures.set(src, loaded);
          if (loaded) ready();
        })
        .catch((error) => console.warn("citymap |", src, error));
    }
    return textures.get(src);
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
    /**
     * A layer of pictures, kept from one drawing to the next. Put every one
     * that shows, then call done; `ready` asks for another drawing once a
     * picture arrives.
     */
    stamps(name, order, ready) {
      const container = part(name, order, PIXI.Container);
      container.pool ??= new Map();
      const used = new Set();
      return {
        put(key, src, x, y, size) {
          const found = texture(src, ready);
          if (!found) return;
          let sprite = container.pool.get(key);
          if (!sprite) {
            sprite = container.addChild(new PIXI.Sprite());
            sprite.anchor.set(0.5);
            container.pool.set(key, sprite);
          }
          sprite.texture = found;
          sprite.scale.set(size / Math.max(found.width, found.height, 1));
          sprite.position.set(x, y);
          sprite.visible = true;
          used.add(key);
        },
        done() {
          for (const [key, sprite] of container.pool) if (!used.has(key)) sprite.visible = false;
        },
      };
    },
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
