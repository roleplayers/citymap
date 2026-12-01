/*
 * What a limit or a place holds beyond its shape: a description page, free
 * fields, links and the attributes it carries.
 */

import { normalizeValues } from "./attributes.js";
import { normalizeBarrier } from "./barriers.js";
import { includes, normalizeAudience } from "./audience.js";

export const LINK_TYPES = ["Actor", "JournalEntry", "JournalEntryPage", "Scene", "image"];

// Who may travel through a scene link; null follows the world setting.
const travel = (value) =>
  Array.isArray(value) ? normalizeAudience(value) : ["gm", "players"].includes(value) ? value : null;

export function normalizeEntry(flags = {}) {
  return {
    page: typeof flags.page === "string" ? flags.page : null,
    fields: (Array.isArray(flags.fields) ? flags.fields : [])
      .filter((f) => f?.label)
      .map((f) => ({ label: String(f.label), value: String(f.value ?? ""), visible: normalizeAudience(f.visible) })),
    links: (Array.isArray(flags.links) ? flags.links : [])
      .filter((l) => l?.id && LINK_TYPES.includes(l.type) && (l.uuid || l.path))
      .map((l) => ({
        id: l.id,
        type: l.type,
        uuid: l.uuid ?? null,
        path: l.path ?? null,
        label: String(l.label || l.type),
        visible: normalizeAudience(l.visible),
        travel: travel(l.travel),
      })),
    values: normalizeValues(flags.values),
    // What a limit or a route does to influence.
    barrier: normalizeBarrier(flags.barrier),
  };
}

/** What makes a place a seed of influence, or null. */
export const normalizeInfluence = (value) =>
  value?.layer && value?.faction
    ? {
        layer: String(value.layer),
        faction: String(value.faction),
        radius: Number(value.radius) > 0 ? Number(value.radius) : null,
        // The limit type the pin's influence is kept inside, or none.
        clip: typeof value.clip === "string" && value.clip ? value.clip : null,
      }
    : null;

/** The parts of an entry one user may see. */
export const entryFor = (entry, user) =>
  user.isGM
    ? entry
    : {
        ...entry,
        fields: entry.fields.filter((f) => includes(f.visible, user)),
        links: entry.links.filter((l) => includes(l.visible, user)),
      };

/** A link made from something dropped on the map, or null if it cannot be one. */
export function linkFrom(data, label, id) {
  if (!data?.uuid || !LINK_TYPES.includes(data.type)) return null;
  // New links start with the Gamemaster, so nothing is given away by a drop.
  return { id, type: data.type, uuid: data.uuid, path: null, label, visible: "gm", travel: null };
}

export const addLink = (links, link) =>
  links.some((l) => (link.uuid && l.uuid === link.uuid) || (link.path && l.path === link.path))
    ? links
    : [...links, link];

export function mayTravel(link, user, fallback) {
  if (user.isGM) return true;
  const who = link.travel ?? fallback;
  return includes(link.visible, user) && (Array.isArray(who) ? who.includes(user.id) : who === "players");
}
