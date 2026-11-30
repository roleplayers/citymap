/* A bounded list of actions that can be taken back. */

export function createHistory(limit = 50) {
  const entries = [];
  return {
    push(undo) {
      entries.push(undo);
      if (entries.length > limit) entries.shift();
    },
    async undo() {
      const last = entries.pop();
      if (!last) return false;
      await last();
      return true;
    },
    clear: () => (entries.length = 0),
    get size() {
      return entries.length;
    },
  };
}
