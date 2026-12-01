/*
 * A route: a line drawn on the map, of a route type, with an entry of its own
 * and the attributes it carries.
 */

import { normalizeAudience } from "./audience.js";
import { normalizeEntry } from "./entry.js";

const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value ?? "");

/** A stored route, or null if it is not a line of at least two corners. */
export function normalizeRoute(id, data) {
  const points = Array.isArray(data?.points) ? data.points.map(Number) : [];
  if (!data?.layer || points.length < 4 || points.length % 2 || !points.every(Number.isFinite)) return null;
  return {
    id,
    type: "route",
    name: String(data.name || "Route"),
    // Null follows the route type.
    color: isColor(data.color) ? data.color : null,
    layer: String(data.layer),
    visible: normalizeAudience(data.visible, "gm"),
    points,
    ...normalizeEntry(data),
  };
}
