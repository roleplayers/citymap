/*
 * The attributes something carries: pick them, and say for each whether it is
 * inherited, set or adjusted. Places, player pins and routes also say how far it
 * goes.
 */

import { COMBINES, REACHES, VALUE_MODES, normalizeValues } from "../core/attributes.js";
import { button, el } from "./dom.js";

const ROUTES = ["route", "routeType"];
const WITH_REACH = ["place", "pin", ...ROUTES];
const WITH_COMBINE = ["place", "pin", "seed", ...ROUTES];

/**
 * @param {object} options
 * @param {"limit"|"zone"|"faction"|"seed"|"routeType"|"route"|"place"|"pin"} options.kind
 * @param {object[]} options.attributes - Those the user may see
 * @param {object} options.values - What is carried now
 * @param {(id: string, next: object|null) => void} options.change - Null stops
 *   carrying the attribute
 * @param {object} [options.under] - What a route's type carries: its choices are
 *   the defaults of the route's
 */
export function valueRows({ t, kind, attributes, values = {}, under = {}, scale, change }) {
  // A route's reach reads as what it covers.
  const reaches = ROUTES.includes(kind) ? "RouteReach" : "Reach";
  const select = (name, value, options, onchange) =>
    el("select", { name, "aria-label": name, onchange: (e) => onchange(e.target.value) },
      options.map(([id, text]) => el("option", { value: id, selected: id === value }, text)));
  const number = (name, value, placeholder, onchange, props = {}) =>
    el("input", {
      type: "number", step: "any", name, "aria-label": name, value: value ?? "", "data-base": String(value ?? ""),
      placeholder, onchange: (e) => onchange(e.target.value === "" ? null : Number(e.target.value)), ...props,
    });
  const fallback = (key, id) => `${t("AttributeDefault")}: ${t(`${key}.${id}`)}`;

  const row = (attribute) => {
    const own = values[attribute.id];
    const set = (changes) => change(attribute.id, { ...own, ...changes });
    const standing = under[attribute.id]?.reach ?? attribute.reach;
    const combining = under[attribute.id]?.combine ?? attribute.combine;
    const reach = own.reach ?? standing;
    return el("div", { class: "cm-value", "data-value": attribute.id },
      el("div", { class: "cm-line" },
        el("b", {}, attribute.name),
        button("✕", () => change(attribute.id, null), { class: "cm-icon", title: t("Remove") })),
      el("div", { class: "cm-pair" },
        select(`attr-mode-${attribute.id}`, own.mode, VALUE_MODES.map((m) => [m, t(`ValueMode.${m}`)]), (mode) => set({ mode })),
        own.mode === "inherit"
          ? null
          : number(`attr-value-${attribute.id}`, own.value,
              own.mode === "set" ? `${attribute.min} – ${attribute.max}` : "+ / −", (value) => set({ value }))),
      WITH_REACH.includes(kind)
        ? el("div", { class: "cm-pair" },
            select(`attr-reach-${attribute.id}`, own.reach ?? "",
              [["", fallback(reaches, standing)], ...REACHES.map((r) => [r, t(`${reaches}.${r}`)])],
              (value) => set({ reach: value || null })),
            reach === "radius"
              ? number(`attr-radius-${attribute.id}`, own.radius,
                  scale ? `${under[attribute.id]?.radius ?? attribute.radius} ${scale.units}` : t("NeedsScale"),
                  (radius) => set({ radius }), { min: 0 })
              : null)
        : null,
      WITH_COMBINE.includes(kind)
        ? el("div", { class: "cm-pair" },
            select(`attr-combine-${attribute.id}`, own.combine ?? "",
              [["", fallback("Combine", combining)], ...COMBINES.map((c) => [c, t(`Combine.${c}`)])],
              (value) => set({ combine: value || null })))
        : null);
  };

  const free = attributes.filter((a) => !values[a.id]);
  return el("div", { class: "cm-values" },
    attributes.filter((a) => values[a.id]).map(row),
    free.length
      ? select("attr-add", "", [["", t("AddAttribute")], ...free.map((a) => [a.id, a.name])],
          (id) => id && change(id, normalizeValues({ [id]: { mode: "inherit" } })[id]))
      : null);
}

/** The same inside a form: the choices are kept until the form is saved. */
export function valueField({ values = {}, ...options }) {
  let current = { ...values };
  const node = el("fieldset", { class: "cm-carried" });
  const render = () => {
    if (!options.attributes.length) return;
    node.replaceChildren(
      el("legend", {}, options.t("Attributes")),
      valueRows({
        ...options,
        values: current,
        change: (id, next) => {
          current = { ...current, [id]: next };
          if (!next) delete current[id];
          render();
        },
      }));
  };
  render();
  return { node: options.attributes.length ? node : null, values: () => current };
}
