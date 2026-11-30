/*
 * Polygons as flat lists of x, y pairs, the form Foundry's polygon shapes hold.
 * Every function returns new data and changes nothing in place.
 */

export const count = (points) => points.length / 2;
export const vertex = (points, i) => ({
  x: points[2 * i],
  y: points[2 * i + 1],
});

export function contains(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const [ax, ay, bx, by] = [
      points[i],
      points[i + 1],
      points[j],
      points[j + 1],
    ];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      inside = !inside;
    }
  }
  return inside;
}

export function bounds(list) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const points of list) {
    for (let i = 0; i < points.length; i += 2) {
      x0 = Math.min(x0, points[i]);
      x1 = Math.max(x1, points[i]);
      y0 = Math.min(y0, points[i + 1]);
      y1 = Math.max(y1, points[i + 1]);
    }
  }
  if (x0 === Infinity) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** The centre of mass, for a label; the middle of the box if degenerate. */
export function centroid(points) {
  let [area, x, y] = [0, 0, 0];
  for (let i = 0; i < points.length; i += 2) {
    const j = (i + 2) % points.length;
    const cross = points[i] * points[j + 1] - points[j] * points[i + 1];
    area += cross;
    x += (points[i] + points[j]) * cross;
    y += (points[i + 1] + points[j + 1]) * cross;
  }
  if (!area) {
    const box = bounds([points]);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
  return { x: x / (3 * area), y: y / (3 * area) };
}

export function moveVertex(points, i, x, y) {
  const next = [...points];
  next[2 * i] = Math.round(x);
  next[2 * i + 1] = Math.round(y);
  return next;
}

/** Add a corner on the edge that starts at vertex i; it becomes vertex i + 1. */
export function insertVertex(points, i, x, y) {
  const next = [...points];
  next.splice(2 * i + 2, 0, Math.round(x), Math.round(y));
  return next;
}

/** Remove a corner; a polygon never keeps fewer than three. */
export function removeVertex(points, i) {
  if (count(points) <= 3) return points;
  const next = [...points];
  next.splice(2 * i, 2);
  return next;
}

export const translate = (points, dx, dy) =>
  points.map((v, i) => Math.round(v + (i % 2 ? dy : dx)));

export function midpoint(points, i) {
  const a = vertex(points, i);
  const b = vertex(points, (i + 1) % count(points));
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** The closest of some points within a distance, or null. */
export function nearest(candidates, x, y, within) {
  let best = null;
  let distance = within;
  for (const candidate of candidates) {
    const d = Math.hypot(candidate.x - x, candidate.y - y);
    if (d <= distance) [best, distance] = [candidate, d];
  }
  return best;
}

const turn = (a, b, c) =>
  Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

/** Whether any two edges of a polygon cross each other. */
export function selfIntersects(points) {
  const n = count(points);
  const at = (i) => vertex(points, i % n);
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue;
      const [a, b, c, d] = [at(i), at(i + 1), at(j), at(j + 1)];
      if (
        turn(a, b, c) * turn(a, b, d) < 0 &&
        turn(c, d, a) * turn(c, d, b) < 0
      ) {
        return true;
      }
    }
  }
  return false;
}
