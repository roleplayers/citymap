/*
 * What a limit or a place holds beyond its shape: a description page, free
 * fields, links and the attributes it carries.
 */

import { normalizeValues } from "./attributes.js";

export const LINK_TYPES = ["Actor", "JournalEntry", "JournalEntryPage", "Scene", "image"];

const visibility = (value) => (value === "gm" ? "gm" : "all");

export function normalizeEntry(flags = {}) {
  return {
    page: typeof flags.page === "string" ? flags.page : null,
    fields: (Array.isArray(flags.fields) ? flags.fields : [])
      .filter((f) => f?.label)
      .map((f) => ({ label: String(f.label), value: String(f.value ?? ""), visible: visibility(f.visible) })),
    links: (Array.isArray(flags.links) ? flags.links : [])
      .filter((l) => l?.id && LINK_TYPES.includes(l.type) && (l.uuid || l.path))
      .map((l) => ({
        id: l.id,
        type: l.type,
        uuid: l.uuid ?? null,
        path: l.path ?? null,
        label: String(l.label || l.type),
        visible: visibility(l.visible),
        // Who may travel through a scene link; null follows the world setting.
        travel: ["gm", "players"].includes(l.travel) ? l.travel : null,
      })),
    values: normalizeValues(flags.values),
  };
}

/** What makes a place a seed of influence, or null. */
export const normalizeInfluence = (value) =>
  value?.layer && value?.faction
    ? { layer: String(value.layer), faction: String(value.faction), radius: Number(value.radius) > 0 ? Number(value.radius) : null }
    : null;

/** The parts of an entry one user may see. */
export const entryFor = (entry, user) =>
  user.isGM
    ? entry
    : {
        ...entry,
        fields: entry.fields.filter((f) => f.visible === "all"),
        links: entry.links.filter((l) => l.visible === "all"),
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

export const mayTravel = (link, user, fallback) =>
  user.isGM || (link.visible === "all" && (link.travel ?? fallback) === "players");
