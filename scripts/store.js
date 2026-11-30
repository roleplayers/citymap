/* The current map for this client: snapshot, filters and who listens. */

import { buildView, emptyFilters } from "./core/view.js";

export function createStore({ user }) {
  const listeners = new Set();
  let snapshot = null;
  let filters = emptyFilters();
  let view = null;

  const notify = () => {
    view = snapshot ? buildView(snapshot, user(), filters) : null;
    for (const listener of listeners) listener(view);
  };

  return {
    get snapshot() {
      return snapshot;
    },
    get filters() {
      return filters;
    },
    get view() {
      return view;
    },
    load(next, choices = filters) {
      snapshot = next;
      filters = choices;
      notify();
    },
    setFilters(next) {
      filters = next;
      notify();
    },
    refresh: notify,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
