/*
 * A map package: a folder holding map.json and its pictures, which makes a whole
 * map in a world. Importing adds what is missing and changes nothing there, so
 * that importing again keeps the Gamemaster's work.
 */

export const PACKAGE_FORMAT = "citymap-package";
export const PACKAGE_VERSION = 1;
/** Stands, in a package, for the folder the package is in. */
const HERE = "@package/";

/** The folder of a file path, without a closing slash. */
export const folderOf = (path) => path.replaceAll("\\", "/").replace(/\/?[^/]*$/, "");

/**
 * Check a package and point its pictures at its folder.
 *
 * @throws {Error} If it is no package, or a newer one than this module reads
 */
export function readPackage(data, folder) {
  if (data?.format !== PACKAGE_FORMAT) throw new Error("This file is not a City Map package");
  if (data.version > PACKAGE_VERSION) throw new Error("This package needs a newer City Map");
  if (!data.scene?._id || !data.definition) throw new Error("The package holds no map");
  const base = folder ? `${folder}/` : "";
  // Written as JSON text, so that a folder name cannot break the document.
  const quoted = JSON.stringify(base).slice(1, -1);
  const resolved = JSON.parse(JSON.stringify(data).replaceAll(HERE, () => quoted));
  return { folders: [], journals: [], regions: [], notes: [], routes: {}, patches: [], ...resolved };
}

/**
 * The text of a page with one correction of a package made, or null if it does
 * not apply: the passage is no longer as the package knew it, or it already
 * stands in a secret block, revealed or not.
 *
 * @param {{find: string, replace: string}} patch
 */
export function patchContent(content, { find, replace }) {
  const at = content.indexOf(find);
  if (at < 0) return null;
  const before = content.slice(0, at);
  const open = before.lastIndexOf("<section");
  const secret = open > before.lastIndexOf("</section>") && /^<section[^>]*\bsecret\b/.test(before.slice(open));
  return secret ? null : before + replace + content.slice(at + find.length);
}

/** The items whose id is not among those there. */
export const missing = (items, there) => items.filter((item) => !there.has(item._id));

const LISTS = ["layers", "attributes", "factions", "types"];

/** The definition there, with what the package has and it lacks. */
export function mergeDefinition(there, incoming) {
  if (!there) return incoming;
  const lists = LISTS.map((name) => {
    const known = new Set((there[name] ?? []).map((item) => item.id));
    return [name, [...(there[name] ?? []), ...(incoming[name] ?? []).filter((item) => !known.has(item.id))]];
  });
  return {
    ...incoming,
    ...there,
    ...Object.fromEntries(lists),
    scale: there.scale ?? incoming.scale ?? null,
  };
}
