/* Back and forward through the pages of the reader. A route is {type, id}. */

const same = (a, b) => a?.type === b?.type && a?.id === b?.id;

export function createNavigation(limit = 100) {
  let entries = [];
  let at = -1;
  return {
    get current() {
      return entries[at] ?? null;
    },
    can: (step) => !!entries[at + step],
    go(route) {
      if (same(entries[at], route)) return;
      entries = [...entries.slice(0, at + 1), route].slice(-limit);
      at = entries.length - 1;
    },
    step(n) {
      if (!entries[at + n]) return null;
      at += n;
      return entries[at];
    },
    clear() {
      entries = [];
      at = -1;
    },
  };
}
