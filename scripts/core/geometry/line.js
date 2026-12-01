/*
 * Open lines as flat lists of x, y pairs: lengths, the nearest spot, spots
 * spread along them, the areas they cross and the handles that reshape them.
 */

import { count, nearest, vertex } from "./polygon.js";
import { areaContains, outline } from "./shapes.js";

export const segments = (points) =>
  Array.from({ length: Math.max(0, count(points) - 1) }, (_, i) => [vertex(points, i), vertex(points, i + 1)]);

const span = ([a, b]) => Math.hypot(b.x - a.x, b.y - a.y);
const between = ([a, b], t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export const length = (points) => segments(points).reduce((n, s) => n + span(s), 0);

/**
 * The spot of a line closest to a point.
 *
 * @returns {{x, y, distance, along, segment}|null} `along` is how far down the
 *   line the spot lies
 */
export function closest(points, x, y) {
  let best = null;
  let walked = 0;
  segments(points).forEach((segment, i) => {
    const [a, b] = segment;
    const long = span(segment);
    const t = long ? Math.min(1, Math.max(0, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / long ** 2)) : 0;
    const spot = between(segment, t);
    const distance = Math.hypot(spot.x - x, spot.y - y);
    if (!best || distance < best.distance) best = { ...spot, distance, along: walked + long * t, segment: i };
    walked += long;
  });
  return best;
}

/** The point so far down a line. */
export function pointAt(points, distance) {
  let left = distance;
  const all = segments(points);
  for (const segment of all) {
    const long = span(segment);
    if (left <= long && long) return between(segment, Math.max(0, left) / long);
    left -= long;
  }
  return all.length ? all[all.length - 1][1] : vertex(points, 0);
}

/** Spots spread evenly along a line, each standing for an equal part of it. */
export function sample(points, number) {
  const step = length(points) / number;
  return Array.from({ length: number }, (_, i) => pointAt(points, step * (i + 0.5)));
}

// Where along a segment it meets another, from 0 to 1, or null.
function meets([a, b], [c, d]) {
  const cross = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (!cross) return null;
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / cross;
  const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / cross;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

const edges = (shapes) =>
  shapes.flatMap((shape) => {
    const points = outline(shape);
    return points ? segments([...points, points[0], points[1]]) : [];
  });

/** Whether any stretch of a line runs inside an area; its holes are outside. */
export function crosses(shapes, points) {
  const borders = edges(shapes);
  return segments(points).some((segment) => {
    const cuts = borders.map((edge) => meets(segment, edge)).filter((t) => t !== null);
    const stops = [0, ...cuts.sort((a, b) => a - b), 1];
    // Between two cuts a stretch is wholly in or wholly out: try its middle.
    return stops.slice(1).some((to, i) => {
      if (to - stops[i] < 1e-9) return false;
      const middle = between(segment, (stops[i] + to) / 2);
      return areaContains(shapes, middle.x, middle.y);
    });
  });
}

/** Things lying within a distance of a line, in the order the line meets them. */
export const along = (points, items, within) =>
  items
    .map((item) => ({ item, spot: closest(points, item.x, item.y) }))
    .filter(({ spot }) => spot && spot.distance <= within)
    .sort((a, b) => a.spot.along - b.spot.along)
    .map(({ item }) => item);

/** A line keeps at least two corners. */
export function removePoint(points, i) {
  if (count(points) <= 2) return points;
  const next = [...points];
  next.splice(2 * i, 2);
  return next;
}

/** A corner of a line, else the middle of a stretch, within reach of a point. */
export function lineHandle(points, x, y, reach) {
  const corners = Array.from({ length: count(points) }, (_, index) => ({ ...vertex(points, index), index }));
  const corner = nearest(corners, x, y, reach);
  if (corner) return { ...corner, kind: "vertex" };
  const middle = nearest(segments(points).map((s, index) => ({ ...between(s, 0.5), index })), x, y, reach);
  return middle ? { ...middle, kind: "middle" } : null;
}

/** The strokes of a dashed line, each as a flat list of points. */
export function dashes(points, dash, gap) {
  const total = length(points);
  const strokes = [];
  let walked = 0;
  const corners = segments(points).map((s) => (walked += span(s)));
  for (let from = 0; from < total; from += dash + gap) {
    const to = Math.min(total, from + dash);
    const stroke = [pointAt(points, from)];
    corners.forEach((at, i) => at > from && at < to && stroke.push(vertex(points, i + 1)));
    stroke.push(pointAt(points, to));
    strokes.push(stroke.flatMap((p) => [p.x, p.y]));
  }
  return strokes;
}
