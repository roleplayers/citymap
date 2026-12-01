/*
 * Makes a map of a package: folders, journals, the scene and what lies on it.
 * Only what is missing is made; the one change to what is there are the
 * package's corrections of passages nobody has touched.
 */

import { folderOf, mergeDefinition, missing, patchContent, readPackage } from "../core/package.js";
import { ID } from "./settings.js";

const ids = (collection) => new Set(collection.map((document) => document.id));

async function create(Kind, data, collection) {
  const wanted = missing(data, ids(collection.contents));
  if (wanted.length) await Kind.createDocuments(wanted, { keepId: true });
  return wanted.length;
}

async function embed(scene, name, data, collection) {
  const wanted = missing(data, ids(collection.contents));
  if (wanted.length) await scene.createEmbeddedDocuments(name, wanted, { keepId: true });
  return wanted.length;
}

async function correct(patches) {
  let count = 0;
  for (const patch of patches) {
    const page = game.journal.get(patch.entry)?.pages.get(patch.page);
    const next = page ? patchContent(page.text?.content ?? "", patch) : null;
    if (next === null) continue;
    await page.update({ "text.content": next });
    count += 1;
  }
  return count;
}

/**
 * @param {string} path - map.json, from the data folder
 * @returns {Promise<{scene: object, added: object}>}
 */
export async function importPackage(path) {
  const response = await fetch(foundry.utils.getRoute(path), { cache: "no-store" });
  if (!response.ok) throw new Error(`No file at ${path}`);
  const data = readPackage(await response.json(), folderOf(path));
  const added = {
    folders: await create(Folder, data.folders, game.folders),
    journals: await create(JournalEntry, data.journals, game.journal),
    scene: 0, regions: 0, notes: 0, routes: 0,
    pages: await correct(data.patches),
  };

  let scene = game.scenes.get(data.scene._id);
  if (!scene) {
    // `start` is what the map shows until a user chooses.
    const flags = { definition: data.definition, ...(data.start ? { start: data.start } : {}) };
    scene = await Scene.create({ ...data.scene, flags: { ...data.scene.flags, [ID]: flags } }, { keepId: true });
    added.scene = 1;
  } else {
    const merged = mergeDefinition(scene.getFlag(ID, "definition"), data.definition);
    await scene.setFlag(ID, "definition", merged);
  }
  // The module draws limits itself; the core shows them on the Regions layer only.
  const regions = data.regions.map((region) => ({ visibility: CONST.REGION_VISIBILITY.LAYER, ...region }));
  added.regions = await embed(scene, "Region", regions, scene.regions);
  added.notes = await embed(scene, "Note", data.notes, scene.notes);
  const there = scene.getFlag(ID, "routes") ?? {};
  const routes = Object.entries(data.routes).filter(([id]) => !there[id]);
  if (routes.length) {
    await scene.update(Object.fromEntries(routes.map(([id, route]) => [`flags.${ID}.routes.${id}`, route])));
  }
  added.routes = routes.length;
  return { scene, added };
}
