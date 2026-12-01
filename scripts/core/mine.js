/* A user's own pins and waypoint on one map. */

import { normalizeValues } from "./attributes.js";

export const LIMIT = 100;
export const ICONS = ["★", "⌂", "!", "$", "✚", "?"];
export const SHARES = ["private", "party", "gm"];

export function normalizeMine(data) {
  const pins = (Array.isArray(data?.pins) ? data.pins : [])
    .filter((p) => p?.id && Number.isFinite(p.x) && Number.isFinite(p.y))
    .slice(0, LIMIT)
    .map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      name: String(p.name || "Pin").slice(0, 60),
      icon: ICONS.includes(p.icon) ? p.icon : ICONS[0],
      color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#fcee0a",
      note: String(p.note ?? "").slice(0, 500),
      share: SHARES.includes(p.share) ? p.share : "private",
      values: normalizeValues(p.values),
    }));
  const w = data?.waypoint;
  return {
    pins,
    waypoint: w && Number.isFinite(w.x) && Number.isFinite(w.y) ? { x: w.x, y: w.y, share: w.share === true } : null,
  };
}

export function savePin(mine, pin) {
  const known = mine.pins.some((p) => p.id === pin.id);
  if (!known && mine.pins.length >= LIMIT) return mine;
  const pins = known ? mine.pins.map((p) => (p.id === pin.id ? pin : p)) : [...mine.pins, pin];
  return normalizeMine({ ...mine, pins });
}

export const removePin = (mine, id) => ({ ...mine, pins: mine.pins.filter((p) => p.id !== id) });

/**
 * What a user sees of everybody's pins and waypoints. Private is an interface
 * rule: Foundry sends the data to every client.
 *
 * @param {{id: string, name: string, mine: object}[]} owners
 */
export function sharedWith(owners, user) {
  const sees = (owner, share) =>
    owner.id === user.id || share === "party" || (share === "gm" && user.isGM);
  const pins = owners.flatMap((owner) =>
    owner.mine.pins
      .filter((pin) => sees(owner, pin.share))
      .map((pin) => ({ ...pin, owner: owner.id, ownerName: owner.name, own: owner.id === user.id })),
  );
  const waypoints = owners
    .filter((o) => o.mine.waypoint && (o.id === user.id || o.mine.waypoint.share))
    .map((o) => ({ ...o.mine.waypoint, owner: o.id, ownerName: o.name, own: o.id === user.id }));
  return { pins, waypoints };
}
