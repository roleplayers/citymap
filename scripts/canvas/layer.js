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
     * A picture made of one pixel per grid cell, stretched over its grid and
     * smoothed; null hides the layer.
     *
     * @param {{grid: object, rgba: Uint8ClampedArray}|null} image
     */
    raster(name, order, image, alpha = 1) {
      const container = part(name, order, PIXI.Container);
      container.visible = !!image;
      if (!image) return;
      container.alpha = alpha;
      if (container.image === image) return;
      container.image = image;
      const { grid, rgba } = image;
      let { sheet } = container;
      if (sheet?.element.width !== grid.cols || sheet.element.height !== grid.rows) {
        sheet?.sprite.destroy({ texture: true, baseTexture: true });
        const element = Object.assign(document.createElement("canvas"), { width: grid.cols, height: grid.rows });
        const texture = PIXI.Texture.from(element);
        texture.baseTexture.scaleMode = PIXI.SCALE_MODES.LINEAR;
        sheet = container.sheet = { element, sprite: container.addChild(new PIXI.Sprite(texture)) };
      }
      sheet.element.getContext("2d").putImageData(new ImageData(rgba, grid.cols, grid.rows), 0, 0);
      sheet.sprite.texture.baseTexture.update();
      sheet.sprite.position.set(grid.x, grid.y);
      sheet.sprite.scale.set(grid.cell);
    },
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
    /**
     * The scene's own pins and regions step aside while the module draws them.
     * Regions would else show to the Gamemaster over the map, whatever is
     * switched off in the legend.
     */
    hideSceneLayers(hidden) {
      for (const layer of [canvas.notes, canvas.regions]) if (layer) layer.visible = !hidden;
    },
    destroy() {
      // The textures of shadings are the module's own, and go with them.
      for (const part of parts.values()) part.sheet?.sprite.destroy({ texture: true, baseTexture: true });
      if (root && !root.destroyed) root.destroy({ children: true });
      root = null;
      parts.clear();
    },
  };
}
