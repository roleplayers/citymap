/* The heatmap of an attribute: a value as a colour between two ends. */

import { valueGrid } from "./attributes.js";

const channels = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** Where a value falls on an attribute's scale, from 0 to 1. */
export const position = (attribute, value) =>
  Math.min(1, Math.max(0, (value - attribute.min) / (attribute.max - attribute.min)));

/** A shaded heatmap: the colour of the value on every cell of a grid. */
export function heatImage(view, attribute, grid) {
  const values = valueGrid(view, attribute, grid);
  const [a, b] = [channels(attribute.from), channels(attribute.to)];
  const rgba = new Uint8ClampedArray(grid.size * 4);
  for (let i = 0; i < grid.size; i += 1) {
    if (Number.isNaN(values[i])) continue;
    const t = position(attribute, values[i]);
    rgba.set([...a.map((v, k) => v + (b[k] - v) * t), 160], i * 4);
  }
  return { grid, rgba };
}

export function heatColor(attribute, value) {
  const [a, b] = [channels(attribute.from), channels(attribute.to)];
  const t = position(attribute, value);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
