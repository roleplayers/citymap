/* The Foundry canvas seen as a map camera. */

export function createCamera() {
  let saved = null;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const current = () => ({
    x: canvas.stage.pivot.x,
    y: canvas.stage.pivot.y,
    scale: canvas.stage.scale.x,
  });

  return {
    get scale() {
      return canvas.stage.scale.x;
    },
    toWorld: (clientX, clientY) => canvas.canvasCoordinatesFromClient({ x: clientX, y: clientY }),
    toClient: (x, y) => canvas.clientCoordinatesFromCanvas({ x, y }),
    pan(dx, dy) {
      const { x, y, scale } = current();
      canvas.pan({ x: x - dx / scale, y: y - dy / scale });
    },
    // The point under the cursor stays under it.
    zoom(factor, clientX = innerWidth / 2, clientY = innerHeight / 2) {
      const before = this.toWorld(clientX, clientY);
      canvas.pan({ scale: this.scale * factor });
      const after = this.toWorld(clientX, clientY);
      const { x, y } = current();
      canvas.pan({ x: x + before.x - after.x, y: y + before.y - after.y });
    },
    /** Frame a box in the part of the window that panels leave free. */
    frame(box, free = { left: 0, right: 0 }, maxScale = 1.2) {
      const width = innerWidth - free.left - free.right;
      const scale = Math.min(maxScale, (width * 0.85) / box.width, (innerHeight * 0.75) / box.height);
      const shift = (free.right - free.left) / 2 / scale;
      return canvas.animatePan({
        x: box.x + box.width / 2 + shift,
        y: box.y + box.height / 2,
        scale,
        duration: reduced() ? 0 : 600,
      });
    },
    sceneBox() {
      const { x, y, width, height } = canvas.dimensions.sceneRect;
      return { x, y, width, height };
    },
    remember: () => (saved = current()),
    restore() {
      if (saved) canvas.pan(saved);
      saved = null;
    },
  };
}
