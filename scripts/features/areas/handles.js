/* Which handle is under the pointer, and where a dragged corner snaps. Pure. */

import { count, midpoint, nearest, vertex } from "../../core/geometry/polygon.js";
import { outline } from "../../core/geometry/shapes.js";

function handlesOf(shapes, place) {
  return shapes.flatMap((shape, s) =>
    shape.type === "polygon"
      ? Array.from({ length: count(shape.points) }, (_, index) => ({ ...place(shape.points, index), shape: s, index }))
      : [],
  );
}

/** A corner, else a middle of an edge, within reach of a point. */
export function handleAt(shapes, x, y, reach) {
  const corner = nearest(handlesOf(shapes, vertex), x, y, reach);
  if (corner) return { ...corner, kind: "vertex" };
  const middle = nearest(handlesOf(shapes, midpoint), x, y, reach);
  return middle ? { ...middle, kind: "middle" } : null;
}

/** The corner of a neighbouring area within reach, else the point itself. */
export function snap(areas, ignore, x, y, reach) {
  const corners = areas
    .filter((area) => area.id !== ignore)
    .flatMap((area) => area.shapes)
    .flatMap((shape) => {
      const points = outline(shape) ?? [];
      return Array.from({ length: count(points) }, (_, i) => vertex(points, i));
    });
  return nearest(corners, x, y, reach) ?? { x, y };
}
