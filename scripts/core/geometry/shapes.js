/*
 * Foundry region shapes as polygons. Handles the shapes a map boundary is drawn
 * with: polygon, rectangle, ellipse and circle. Other types are left alone.
 */

import { bounds, centroid, contains } from "./polygon.js";

const SEGMENTS = 48;

function turned(points, cx, cy, degrees = 0) {
  if (!degrees) return points.map(Math.round);
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return points.map((v, i) => {
    const [dx, dy] = i % 2 ? [points[i - 1] - cx, v - cy] : [v - cx, points[i + 1] - cy];
    return Math.round(i % 2 ? cy + dx * sin + dy * cos : cx + dx * cos - dy * sin);
  });
}

function oval(x, y, rx, ry) {
  return Array.from({ length: SEGMENTS }, (_, i) => {
    const a = (i / SEGMENTS) * Math.PI * 2;
    return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
  }).flat();
}

/** The outline of a shape as a flat list of points, or null if unsupported. */
export function outline(shape) {
  switch (shape.type) {
    case "polygon":
      return shape.points;
    case "rectangle": {
      // Foundry places a rectangle by an anchor, in fractions of its size.
      const { x, y, width, height, anchorX = 0, anchorY = 0 } = shape;
      const [left, top] = [x - anchorX * width, y - anchorY * height];
      const corners = [left, top, left + width, top, left + width, top + height, left, top + height];
      return turned(corners, x, y, shape.rotation);
    }
    case "ellipse":
      return turned(oval(shape.x, shape.y, shape.radiusX, shape.radiusY), shape.x, shape.y, shape.rotation);
    case "circle":
      return turned(oval(shape.x, shape.y, shape.radius, shape.radius), shape.x, shape.y);
    default:
      return null;
  }
}

/** The same shapes with every supported one turned into a polygon. */
export const toPolygons = (shapes) =>
  shapes.map((shape) => {
    const points = shape.type === "polygon" ? null : outline(shape);
    return points ? { type: "polygon", hole: !!shape.hole, points } : shape;
  });

/** Whether a point is in an area: shapes apply in order, holes taking away. */
export function areaContains(shapes, x, y) {
  let inside = false;
  for (const shape of shapes) {
    const points = outline(shape);
    if (points && contains(points, x, y)) inside = !shape.hole;
  }
  return inside;
}

const solid = (shapes) =>
  shapes.filter((s) => !s.hole).map(outline).filter(Boolean);

export const areaBounds = (shapes) => bounds(solid(shapes));

/** Where to write the name of an area: the centre of its largest part. */
export function labelPoint(shapes) {
  const size = (points) => {
    const box = bounds([points]);
    return box.width * box.height;
  };
  const [largest] = solid(shapes).sort((a, b) => size(b) - size(a));
  return largest ? centroid(largest) : null;
}
