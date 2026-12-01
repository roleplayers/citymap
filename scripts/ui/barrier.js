/* The choice of what a limit, a route or a route type does to influence. */

import { EFFECTS } from "../core/barriers.js";
import { el } from "./dom.js";

/**
 * @param {object} options
 * @param {object|null} options.value - As stored; null says nothing
 * @param {object[]} options.zones - Zones of influence to choose from
 * @param {boolean} [options.follows] - A route may follow its type
 * @param {(value: object|null) => void} [options.change]
 * @returns {HTMLElement} With `read()`, the value chosen
 */
export function barrierField({ t, value, zones, follows = false, change = () => {} }) {
  let current = value ?? (follows ? null : { effect: "none", pass: 50, zone: null });
  const root = el("div", { class: "cm-barrier" });
  const set = (changes) => {
    current = changes && { pass: 50, zone: null, ...current, ...changes };
    render();
    change(current);
  };
  const select = (name, chosen, options, onchange) =>
    el("div", { class: "cm-field" }, el("span", {}, t(name === "barrier" ? "Barrier" : "Affects")),
      el("select", { name, "aria-label": name, onchange: (e) => onchange(e.target.value) },
        options.map(([id, text]) => el("option", { value: id, selected: id === chosen }, text))));
  function render() {
    const effect = current?.effect ?? "";
    root.replaceChildren(
      select("barrier", effect,
        [...(follows ? [["", t("AsItsType")]] : []), ...EFFECTS.map((e) => [e, t(`Effect.${e}`)])],
        (next) => set(next ? { effect: next } : null)),
      ...(effect === "weaken"
        ? [el("div", { class: "cm-field" }, el("span", {}, t("GetsThrough")),
            el("input", {
              type: "number", name: "barrier-pass", min: 1, max: 99, value: current.pass,
              onchange: (e) => set({ pass: Number(e.target.value) }),
            }))]
        : []),
      ...(["block", "weaken"].includes(effect) && zones.length
        ? [select("barrier-zone", current.zone ?? "", [["", t("AllZones")], ...zones.map((z) => [z.id, z.name])],
            (zone) => set({ zone: zone || null }))]
        : []));
  }
  render();
  root.read = () => current;
  return root;
}
