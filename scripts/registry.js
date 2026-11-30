/* What features plug into. Each part of a feature is optional. */

export function createRegistry() {
  const features = [];
  return {
    add: (feature) => features.push(feature),
    /** Call a hook on every feature, until one answers with true. */
    ask(name, ...args) {
      return features.some((feature) => feature[name]?.(...args) === true);
    },
    /** The first answer a feature gives; later features are not asked. */
    first(name, ...args) {
      for (const feature of features) {
        const [answer] = [feature[name]?.(...args) ?? []].flat();
        if (answer) return answer;
      }
      return null;
    },
    each(name, ...args) {
      for (const feature of features) feature[name]?.(...args);
    },
    collect(name, ...args) {
      return features.flatMap((feature) => feature[name]?.(...args) ?? []);
    },
  };
}
