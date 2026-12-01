/*
 * Barriers to influence: a route or a limit that blocks it, or lets only part of
 * it through. Influence goes in a straight line from its pin, so a barrier
 * weakens whatever lies on the far side of it; it does not flow around.
 */

import { outline } from "./geometry/shapes.js";

export const EFFECTS = ["none", "block", "weaken"];

/** What is stored of a barrier, or null where nothing is said. */
export function normalizeBarrier(data) {
  if (!data || !EFFECTS.includes(data.effect)) return null;
  const pass = Number(data.pass);
  return {
    effect: data.effect,
    // The percentage that gets through a barrier that weakens.
    pass: pass >= 1 && pass <= 99 ? Math.round(pass) : 50,
    // The one zone it stands against, or every zone.
    zone: typeof data.zone === "string" && data.zone ? data.zone : null,
  };
}

/** The share of influence a barrier lets through, or 1 if it is none. */
const share = (barrier) => (barrier.effect === "block" ? 0 : barrier.effect === "weaken" ? barrier.pass / 100 : 1);

// A line or a closed outline as segments: x1, y1, x2, y2 after one another.
function segmentsOf(points, closed) {
  const found = [];
  for (let i = 0; i + 3 < points.length; i += 2) found.push(points[i], points[i + 1], points[i + 2], points[i + 3]);
  if (closed && points.length > 4) found.push(points.at(-2), points.at(-1), points[0], points[1]);
  return found;
}

function built(barrier, segments) {
  const xs = segments.filter((_, i) => i % 2 === 0);
  const ys = segments.filter((_, i) => i % 2 === 1);
  return {
    pass: share(barrier),
    zone: barrier.zone,
    segments,
    left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys),
  };
}

/**
 * The barriers of a map. A route follows its type unless it says otherwise. All
 * of them count, seen or not, so that every user gets the same shapes.
 *
 * @param {{definition: object, areas: object[], routes?: object[]}} snapshot
 */
export function barriersOf({ definition, areas, routes = [] }) {
  const types = new Map(definition.layers.filter((l) => l.kind === "lines").map((l) => [l.id, l.barrier]));
  const of = (barrier, segments) =>
    barrier && barrier.effect !== "none" && segments.length ? [built(barrier, segments)] : [];
  return [
    ...areas.flatMap((area) =>
      of(area.barrier, area.shapes.flatMap((shape) => segmentsOf(outline(shape) ?? [], true)))),
    ...routes.flatMap((route) =>
      of(route.barrier ?? types.get(route.layer), segmentsOf(route.points, false))),
  ];
}

export const barriersFor = (barriers, zone) => (barriers ?? []).filter((b) => !b.zone || b.zone === zone.id);

/**
 * The share of influence that gets from one point to another: each barrier the
 * straight way crosses takes its part, once.
 */
export function passage(barriers, ax, ay, bx, by) {
  let pass = 1;
  for (const barrier of barriers) {
    if ((ax < barrier.left && bx < barrier.left) || (ax > barrier.right && bx > barrier.right)) continue;
    if ((ay < barrier.top && by < barrier.top) || (ay > barrier.bottom && by > barrier.bottom)) continue;
    const s = barrier.segments;
    for (let i = 0; i < s.length; i += 4) {
      const [cx, cy, dx, dy] = [s[i], s[i + 1], s[i + 2], s[i + 3]];
      const first = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      const second = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
      if (first > 0 === second > 0) continue;
      const third = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
      const fourth = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
      if (third > 0 === fourth > 0) continue;
      pass *= barrier.pass;
      break;
    }
    if (!pass) return 0;
  }
  return pass;
}
