/* The heatmap of an attribute: a value as a colour between two ends. */

const channels = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** Where a value falls on an attribute's scale, from 0 to 1. */
export const position = (attribute, value) =>
  Math.min(1, Math.max(0, (value - attribute.min) / (attribute.max - attribute.min)));

export function heatColor(attribute, value) {
  const [a, b] = [channels(attribute.from), channels(attribute.to)];
  const t = position(attribute, value);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
