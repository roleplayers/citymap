/* A user's own pins and waypoint on one map. */

import { normalizeValues } from "./attributes.js";
import { includes, normalizeAudience, normalizePermissions } from "./audience.js";

export const LIMIT = 100;
export const ICONS = ["★", "⌂", "!", "$", "✚", "?"];
/**
 * Whom a pin is shared with; a list of player ids is the other choice. The
 * Gamemaster sees every pin: "gm" also lets its values count on their map.
 */
export const SHARES = ["private", "gm", "party"];

const share = (value) =>
  Array.isArray(value) ? normalizeAudience(value) : SHARES.includes(value) ? value : "private";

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
      share: share(p.share),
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
 * What a user sees of everybody's pins and waypoints: their own, what others
 * shared with them within what the map allows, and for the Gamemaster all.
 * Private is an interface rule: Foundry sends the data to every client.
 *
 * @param {{id: string, name: string, isGM?: boolean, mine: object}[]} owners
 * @param {object} [options]
 * @param {object} [options.permissions] - What the map lets players do
 * @param {boolean} [options.countPrivate] - The Gamemaster asks for the values
 *   of private pins to count; until then such a pin is `silent`
 */
export function sharedWith(owners, user, { permissions = normalizePermissions(), countPrivate = false } = {}) {
  const pins = [];
  const waypoints = [];
  for (const owner of owners) {
    const own = owner.id === user.id;
    const may = Object.fromEntries(Object.entries(permissions).map(([name, who]) => [name, includes(who, owner)]));
    const mine = { owner: owner.id, ownerName: owner.name, own };
    const open = own || user.isGM || (may.pins && may.share);
    for (const pin of owner.mine.pins) {
      const toUser = pin.share === "party" || (Array.isArray(pin.share) && pin.share.includes(user.id));
      if (!(own || user.isGM || (open && toUser))) continue;
      pins.push({
        ...pin,
        ...mine,
        values: may.values ? pin.values : {},
        silent: !!user.isGM && !own && pin.share === "private" && !countPrivate,
      });
    }
    const point = owner.mine.waypoint;
    if (point && (own || user.isGM || (point.share && may.share))) waypoints.push({ ...point, ...mine });
  }
  return { pins, waypoints };
}
