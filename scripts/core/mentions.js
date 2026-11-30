/* Finds the names of known pages in a text, to turn them into links. */

const escape = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * @param {Map<string, object>} names - Name to route; names under 4 letters are
 *   ignored as too likely to be ordinary words
 * @returns {(text: string) => (string|{text: string, route: object})[]} Splits a
 *   text, each route found at most once over all calls
 */
export function createMentions(names, skip = () => false) {
  const list = [...names.keys()].filter((n) => n.length > 3).sort((a, b) => b.length - a.length);
  if (!list.length) return (text) => [text];
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${list.map(escape).join("|")})(?![\\p{L}\\p{N}])`, "gu");
  const used = new Set();
  return (text) =>
    text
      .split(pattern)
      .map((part, i) => {
        const route = i % 2 ? names.get(part) : null;
        if (!route || used.has(part) || skip(route)) return part;
        used.add(part);
        return { text: part, route };
      })
      .filter((part) => part !== "");
}
