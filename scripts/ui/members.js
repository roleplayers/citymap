/*
 * Everything of one type, each with who sees it, changed from the type's own
 * window: one by one, or all those listed at once. Changes are written as they
 * are made.
 */

import { audienceField, mark } from "./audience.js";
import { button, el } from "./dom.js";

/** More rows than this are reached by searching. */
const SHOWN = 120;

/**
 * @param {object} options
 * @param {{id: string, name: string, visible}[]} options.items
 * @param {{id: string, name: string}[]} options.players
 * @param {(ids: string[], visible) => Promise<unknown>} options.change
 * @param {string} [options.note] - What this list is apart from
 */
export function members({ t, items, players, change, note }) {
  const known = [...items].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const values = new Map(known.map((item) => [item.id, item.visible]));
  let text = "";
  let for_all = "all";

  const list = el("div", { class: "cm-member-list" });
  const summary = el("p", { class: "cm-note cm-member-count" });
  const found = () => known.filter((item) => item.name.toLocaleLowerCase().includes(text));

  async function set(ids, visible) {
    for (const id of ids) values.set(id, visible);
    count();
    await change(ids, visible);
  }
  function count() {
    const open = known.filter((item) => !mark(t, values.get(item.id))).length;
    summary.textContent = t("MemberCount", { open, total: known.length });
  }
  function render() {
    const matching = found();
    list.replaceChildren(
      ...matching.slice(0, SHOWN).map((item) =>
        el("div", { class: "cm-member", "data-member": item.id },
          el("span", { title: item.name }, item.name),
          audienceField({
            t, name: `member-${item.id}`, value: values.get(item.id), players,
            change: (visible) => set([item.id], visible),
          }))),
      ...(matching.length > SHOWN ? [el("p", { class: "cm-note" }, t("MemberMore", { count: matching.length - SHOWN }))] : []),
      ...(matching.length ? [] : [el("p", { class: "cm-note" }, t("NothingFound"))]));
    count();
  }

  const search = el("input", {
    type: "search", name: "member-search", placeholder: t("MemberSearch"), "aria-label": t("MemberSearch"), autocomplete: "off",
    oninput: (e) => {
      text = e.target.value.trim().toLocaleLowerCase();
      render();
    },
    // Enter here must not save the form around the list.
    onkeydown: (e) => e.key === "Enter" && e.preventDefault(),
  });
  const everyone = audienceField({ t, name: "member-all", value: for_all, players, change: (visible) => (for_all = visible) });
  const apply = button(t("ApplyListed"), async () => {
    await set(found().map((item) => item.id), for_all);
    render();
  }, { class: "cm-primary cm-member-apply" });

  render();
  return el("fieldset", { class: "cm-members" },
    el("legend", {}, t("Members")),
    note ? el("p", { class: "cm-note" }, note) : null,
    summary,
    el("div", { class: "cm-member-bulk" }, search, everyone, apply),
    list);
}
