/*
 * Every write of the module. A command that changes a map returns a function
 * that takes the change back.
 */

import { normalizeAudience } from "../core/audience.js";
import { createDefinition, readDefinition, restoreDefinition } from "../core/definition.js";
import { captureTurn, normalizeTurn, restorePlan } from "../core/turns.js";
import { readSnapshot } from "./repository.js";
import { ID } from "./settings.js";

const PIN_ICON = "icons/svg/book.svg";
const scene = () => canvas.scene;

/*
 * A route is a key of a scene flag. This gives it what a limit or a place has as
 * a document, so every command treats the three alike.
 */
function routeDocument(id) {
  const data = scene().getFlag(ID, "routes")?.[id];
  if (!data) return null;
  const path = `flags.${ID}.routes.${id}`;
  const key = (name) => `${path}.${name.replace(`flags.${ID}.`, "")}`;
  return {
    documentName: "Route",
    name: data.name,
    flags: { [ID]: data },
    toObject: () => {
      const copy = foundry.utils.deepClone(data);
      return { ...copy, flags: { [ID]: copy } };
    },
    update: (changes) => scene().update(Object.fromEntries(Object.entries(changes).map(([k, v]) => [key(k), v]))),
    delete: () => scene().unsetFlag(ID, `routes.${id}`),
  };
}

const writeRoute = (id, data) => scene().setFlag(ID, `routes.${id}`, data);

/** The document behind a limit, a route or a place. */
function target({ type, id }) {
  if (type === "route") {
    const route = routeDocument(id);
    if (!route) throw new Error(`No route ${id} on this scene`);
    return route;
  }
  const collection = type === "limit" ? scene().regions : scene().notes;
  const found = collection.get(id);
  if (!found) throw new Error(`No ${type} ${id} on this scene`);
  return found;
}

const regionData = ({ name, color, layer, visible = "all", shapes }) => ({
  name,
  color,
  shapes,
  // The module draws limits itself; the core shows them on the Regions layer only.
  visibility: CONST.REGION_VISIBILITY.LAYER,
  flags: { [ID]: { layer, visible } },
});

// The ownership of a journal that those who may see its entry can read.
function ownership(visible) {
  const { OBSERVER, NONE } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  const who = normalizeAudience(visible);
  return {
    default: who === "all" ? OBSERVER : NONE,
    ...Object.fromEntries((Array.isArray(who) ? who : []).map((id) => [id, OBSERVER])),
  };
}

/** Journals the module made follow the visibility of their limit or place. */
async function followVisibility(document, visible) {
  const uuid = document.flags[ID]?.page;
  const page = uuid ? await fromUuid(uuid) : null;
  if (!page) return;
  // A journal the module made follows as a whole. Another page follows alone, if
  // its limit or place says so; that holds for a journal the world already had.
  const followed = page.parent?.flags?.[ID]?.owned ? page.parent : document.flags[ID]?.follows ? page : null;
  if (!followed) return;
  // The whole table is replaced, so that a player taken off the list loses it.
  const kept = Object.fromEntries(Object.entries(followed.ownership).filter(([id]) => game.users.get(id)?.isGM));
  await followed.update({ ownership: { ...kept, ...ownership(visible) } }, { diff: false, recursive: false });
}

async function folder() {
  return (
    game.folders.find((f) => f.type === "JournalEntry" && f.flags[ID]?.owned) ??
    Folder.create({ name: "City Map", type: "JournalEntry", flags: { [ID]: { owned: true } } })
  );
}

/*
 * Make the pages of many limits, routes or places follow their visibility, each
 * journal written once.
 */
async function followAll(pairs) {
  const pages = new Map(); // journal -> page updates
  for (const { document, visible } of pairs) {
    const uuid = document.flags[ID]?.page;
    const page = uuid ? await fromUuid(uuid) : null;
    if (!page) continue;
    if (page.parent?.flags?.[ID]?.owned) await followVisibility(document, visible);
    else if (document.flags[ID]?.follows) {
      const kept = Object.fromEntries(Object.entries(page.ownership).filter(([id]) => game.users.get(id)?.isGM));
      if (!pages.has(page.parent)) pages.set(page.parent, []);
      pages.get(page.parent).push({ _id: page.id, ownership: { ...kept, ...ownership(visible) } });
    }
  }
  for (const [entry, updates] of pages) {
    await entry.updateEmbeddedDocuments("JournalEntryPage", updates, { diff: false, recursive: false });
  }
}

/** Write the visibility of several of one kind, in as few writes as there are. */
async function writeVisibility(type, list) {
  const path = `flags.${ID}`;
  if (type === "route") {
    await scene().update(Object.fromEntries(list.map(({ id, visible }) => [`${path}.routes.${id}.visible`, visible])));
  } else {
    await scene().updateEmbeddedDocuments(type === "limit" ? "Region" : "Note",
      list.map(({ id, visible }) => ({ _id: id, [`${path}.visible`]: visible })));
  }
  await followAll(list.map(({ id, visible }) => ({ document: target({ type, id }), visible })));
}

// Flag keys that write each attribute value by itself.
const valueKeys = (values) =>
  Object.fromEntries(Object.entries(values ?? {}).map(([key, value]) => [`flags.${ID}.values.${key}`, value]));

/** Write a turn's state onto the map. `raw` holds whole notes to bring back. */
async function applyTurn(turn, plan, raw = new Map()) {
  const path = `flags.${ID}`;
  const fresh = plan.seeds.create.map((seed) => raw.get(seed.id) ?? {
    _id: seed.id, x: Math.round(seed.x), y: Math.round(seed.y), text: seed.name, texture: { src: PIN_ICON },
    flags: {
      [ID]: {
        pin: true, color: seed.color, visible: seed.visible, influence: seed.influence, values: seed.values, icon: seed.icon,
      },
    },
  });
  const notes = new Map();
  const note = (id, changes) => notes.set(id, { ...notes.get(id), _id: id, ...changes });
  for (const seed of plan.seeds.update) {
    note(seed.id, {
      x: Math.round(seed.x), y: Math.round(seed.y), text: seed.name,
      [`${path}.pin`]: true, [`${path}.color`]: seed.color, [`${path}.visible`]: seed.visible,
      [`${path}.influence`]: seed.influence, [`${path}.icon`]: seed.icon, ...valueKeys(seed.values),
    });
  }
  for (const id of plan.seeds.clear) note(id, { [`${path}.influence`]: null });
  for (const [id, values] of Object.entries(plan.places)) note(id, valueKeys(values));
  if (fresh.length) await scene().createEmbeddedDocuments("Note", fresh, { keepId: true });
  if (notes.size) await scene().updateEmbeddedDocuments("Note", [...notes.values()]);
  if (plan.seeds.remove.length) await scene().deleteEmbeddedDocuments("Note", plan.seeds.remove);
  const areas = Object.entries(plan.areas).map(([id, values]) => ({ _id: id, ...valueKeys(values) }));
  if (areas.length) await scene().updateEmbeddedDocuments("Region", areas);
  const routes = Object.entries(plan.routes).flatMap(([id, values]) =>
    Object.entries(values).map(([key, value]) => [`${path}.routes.${id}.values.${key}`, value]));
  if (routes.length) await scene().update(Object.fromEntries(routes));
  const { definition } = readDefinition(scene().getFlag(ID, "definition"));
  await scene().setFlag(ID, "definition", restoreDefinition(definition, turn));
}

/* Undo of a change to a document: set the same keys back to what they were. */
async function change(ref, update) {
  const document = target(ref);
  const source = document.toObject();
  const before = Object.fromEntries(
    Object.keys(update).map((key) => [key, foundry.utils.getProperty(source, key) ?? null]),
  );
  await document.update(update);
  return () => target(ref).update(before);
}

export function createCommands() {
  const readOwn = () => readDefinition(scene().getFlag(ID, "definition")).definition;

  return {
    async initMap() {
      await scene().setFlag(ID, "definition", createDefinition());
    },

    /** Change the definition through a pure function of it. */
    async editDefinition(edit) {
      const before = readOwn();
      const next = edit(before);
      await scene().setFlag(ID, "definition", next);
      return Object.assign(() => scene().setFlag(ID, "definition", before), { definition: next });
    },

    /* ---- limits ------------------------------------------------- */
    async createArea(area) {
      const [created] = await scene().createEmbeddedDocuments("Region", [regionData(area)]);
      return { id: created.id, undo: () => target({ type: "limit", id: created.id }).delete() };
    },
    setShapes: (id, shapes) => change({ type: "limit", id }, { shapes }),

    /* ---- routes ------------------------------------------------- */
    async createRoute({ name, layer, points, visible = "gm" }) {
      const id = foundry.utils.randomID();
      await writeRoute(id, { name, layer, points, visible });
      return { id, undo: () => target({ type: "route", id }).delete() };
    },
    setPoints: (id, points) => change({ type: "route", id }, { points }),

    /* ---- places ------------------------------------------------- */
    async createPlace({ name, x, y, color = "#00f0ff", visible = "gm", influence = null }) {
      const [created] = await scene().createEmbeddedDocuments("Note", [{
        x: Math.round(x),
        y: Math.round(y),
        text: name,
        texture: { src: PIN_ICON },
        flags: { [ID]: { pin: true, color, visible, ...(influence ? { influence } : {}) } },
      }]);
      return { id: created.id, undo: () => target({ type: "place", id: created.id }).delete() };
    },
    movePlace: (id, x, y) => change({ type: "place", id }, { x: Math.round(x), y: Math.round(y) }),

    /* ---- limits, routes and places ------------------------------ */
    async update(ref, { name, color, layer, visible, fields, links, values, influence, types, icon, barrier }) {
      const update = {};
      if (name !== undefined) update[ref.type === "place" ? "text" : "name"] = name;
      if (color !== undefined) update[ref.type === "limit" ? "color" : `flags.${ID}.color`] = color;
      for (const [key, value] of Object.entries({ layer, visible, fields, links, influence, types, icon, barrier })) {
        if (value !== undefined) update[`flags.${ID}.${key}`] = value;
      }
      for (const [key, value] of Object.entries(values ?? {})) update[`flags.${ID}.values.${key}`] = value;
      const undo = await change(ref, update);
      if (visible === undefined) return undo;
      await followVisibility(target(ref), visible);
      return async () => {
        await undo();
        await followVisibility(target(ref), target(ref).flags[ID].visible ?? "all");
      };
    },

    /** Say who sees several limits, routes or places at once. */
    async setVisibility(type, ids, visible) {
      if (!ids.length) return null;
      const before = ids.map((id) => ({ id, visible: target({ type, id }).flags[ID]?.visible ?? "all" }));
      await writeVisibility(type, ids.map((id) => ({ id, visible })));
      return () => writeVisibility(type, before);
    },

    async remove(ref) {
      const document = target(ref);
      const data = document.toObject();
      const name = document.documentName;
      await document.delete();
      if (name === "Route") return () => writeRoute(ref.id, data.flags[ID]);
      return () => scene().createEmbeddedDocuments(name, [data], { keepId: true });
    },

    /** The description page of a limit, route or place, made on first use. */
    async describe(ref) {
      const document = target(ref);
      const existing = document.flags[ID]?.page;
      if (existing && (await fromUuid(existing))) return existing;
      const name = document.name ?? document.text;
      const visible = document.flags[ID]?.visible;
      const entry = await JournalEntry.create({
        name,
        folder: (await folder()).id,
        ownership: ownership(visible),
        pages: [{ name, type: "text", text: { content: "" } }],
        flags: { [ID]: { owned: true } },
      });
      const uuid = entry.pages.contents[0].uuid;
      await target(ref).update({ [`flags.${ID}.page`]: uuid });
      return uuid;
    },

    /* ---- turns -------------------------------------------------- */
    async saveTurn(turn) {
      const id = foundry.utils.randomID();
      await scene().setFlag(ID, `turns.${id}`, turn);
      return () => scene().unsetFlag(ID, `turns.${id}`);
    },
    async updateTurn(id, { name, visible }) {
      const before = scene().getFlag(ID, "turns")[id];
      const write = (changes) => scene().update({
        [`flags.${ID}.turns.${id}.name`]: changes.name,
        [`flags.${ID}.turns.${id}.visible`]: changes.visible,
      });
      await write({ name, visible });
      return () => write(before);
    },
    /** Make the map stand again as it did at a turn. */
    async restoreTurn(id) {
      const snapshot = readSnapshot(scene());
      const turn = snapshot.turns.find((item) => item.id === id);
      if (!turn) throw new Error(`No turn ${id} on this scene`);
      const before = normalizeTurn("before", captureTurn(snapshot, { name: "Before", order: 0 }));
      const plan = restorePlan(snapshot, turn);
      const removed = new Map(plan.seeds.remove.map((pin) => [pin, scene().notes.get(pin).toObject()]));
      await applyTurn(turn, plan);
      return () => applyTurn(before, restorePlan(readSnapshot(scene()), before), removed);
    },
    async removeTurn(id) {
      const before = foundry.utils.deepClone(scene().getFlag(ID, "turns")[id]);
      await scene().unsetFlag(ID, `turns.${id}`);
      return () => scene().setFlag(ID, `turns.${id}`, before);
    },

    /* ---- the user's own ----------------------------------------- */
    saveMine: (mine) => game.user.setFlag(ID, `maps.${scene().id}`, mine),
  };
}
