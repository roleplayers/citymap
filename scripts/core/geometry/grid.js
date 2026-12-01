/*
 * A grid of square cells over a part of the map, for what varies from spot to
 * spot: strength of influence, a value drawn as shading, shares of a limit.
 */

import { areaBounds, outline } from "./shapes.js";

/** A grid of about so many cells over a rectangle. */
export function makeGrid({ x, y, width, height }, cells) {
  const cell = Math.max(1, Math.sqrt((width * height) / cells));
  const cols = Math.max(1, Math.ceil(width / cell));
  const rows = Math.max(1, Math.ceil(height / cell));
  return { x, y, cell, cols, rows, size: cols * rows };
}

export const centre = (grid, i) => ({
  x: grid.x + ((i % grid.cols) + 0.5) * grid.cell,
  y: grid.y + (Math.floor(i / grid.cols) + 0.5) * grid.cell,
});

// The cells, from first to last, whose centre lies between two coordinates.
function span(from, to, origin, cell, count) {
  return [
    Math.max(0, Math.ceil((from - origin) / cell - 0.5)),
    Math.min(count - 1, Math.floor((to - origin) / cell - 0.5)),
  ];
}

/** The columns and rows around a circle: [left, right, top, bottom]. */
export const around = (grid, x, y, radius) => [
  ...span(x - radius, x + radius, grid.x, grid.cell, grid.cols),
  ...span(y - radius, y + radius, grid.y, grid.cell, grid.rows),
];

/** 1 for every cell whose centre is in an area; holes take away, in order. */
export function rasterize(grid, shapes) {
  const mask = new Uint8Array(grid.size);
  for (const shape of shapes) {
    const points = outline(shape);
    if (!points) continue;
    const box = areaBounds([{ type: "polygon", points }]);
    const [top, bottom] = span(box.y, box.y + box.height, grid.y, grid.cell, grid.rows);
    for (let row = top; row <= bottom; row += 1) {
      const y = grid.y + (row + 0.5) * grid.cell;
      const hits = [];
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const [ax, ay, bx, by] = [points[i], points[i + 1], points[j], points[j + 1]];
        if (ay > y !== by > y) hits.push(((bx - ax) * (y - ay)) / (by - ay) + ax);
      }
      hits.sort((a, b) => a - b);
      for (let k = 0; k + 1 < hits.length; k += 2) {
        const [left, right] = span(hits[k], hits[k + 1], grid.x, grid.cell, grid.cols);
        if (right >= left) mask.fill(shape.hole ? 0 : 1, row * grid.cols + left, row * grid.cols + right + 1);
      }
    }
  }
  return mask;
}
