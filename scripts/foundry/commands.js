/*
 * Every write of the module. A command that changes a map returns a function
 * that takes the change back.
 */

import { createDefinition, readDefinition } from "../core/definition.js";
import { ID } from "./settings.js";

const PIN_ICON = "icons/svg/book.svg";
const scene = () => canvas.scene;

/** The document behind a limit or a place. */
function target({ type, id }) {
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

const ownership = (visible) => ({
  default: visible === "all" ? CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER : CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE,
});

/** Journals the module made follow the visibility of their limit or place. */
async function followVisibility(document, visible) {
  const uuid = document.flags[ID]?.page;
  const page = uuid ? await fromUuid(uuid) : null;
  if (page?.parent?.flags?.[ID]?.owned) await page.parent.update({ ownership: ownership(visible) });
}

async function folder() {
  return (
    game.folders.find((f) => f.type === "JournalEntry" && f.flags[ID]?.owned) ??
    Folder.create({ name: "City Map", type: "JournalEntry", flags: { [ID]: { owned: true } } })
  );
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

    /* ---- both --------------------------------------------------- */
    async update(ref, { name, color, layer, visible, fields, links, values, influence }) {
      const update = {};
      if (name !== undefined) update[ref.type === "limit" ? "name" : "text"] = name;
      if (color !== undefined) update[ref.type === "limit" ? "color" : `flags.${ID}.color`] = color;
      for (const [key, value] of Object.entries({ layer, visible, fields, links, influence })) {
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

    async remove(ref) {
      const document = target(ref);
      const data = document.toObject();
      const name = document.documentName;
      await document.delete();
      return () => scene().createEmbeddedDocuments(name, [data], { keepId: true });
    },

    /** The description page of a limit or place, made on first use. */
    async describe(ref) {
      const document = target(ref);
      const existing = document.flags[ID]?.page;
      if (existing && (await fromUuid(existing))) return existing;
      const name = document.name ?? document.text;
      const visible = document.flags[ID]?.visible === "gm" ? "gm" : "all";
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

    /* ---- the user's own ----------------------------------------- */
    saveMine: (mine) => game.user.setFlag(ID, `maps.${scene().id}`, mine),
  };
}
