/* Heatmaps: a number per limit shown as a colour between two ends. */

const channels = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** Where a value falls on a heatmap's scale, from 0 to 1. */
export const position = (heatmap, value) =>
  Math.min(1, Math.max(0, (value - heatmap.min) / (heatmap.max - heatmap.min)));

export function heatColor(heatmap, value) {
  const [a, b] = [channels(heatmap.from), channels(heatmap.to)];
  const t = position(heatmap, value);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** The value a limit has on a heatmap, or null. */
export function heatValue(area, heatmapId) {
  const value = area.values?.[heatmapId];
  return value === "" || value === null || value === undefined || !Number.isFinite(Number(value))
    ? null
    : Number(value);
}
