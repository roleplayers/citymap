/* A small form for the side panel. */

import { audienceField } from "./audience.js";
import { button, el } from "./dom.js";

function control({ name, type = "text", value = "", options, suggestions, ...rest }) {
  // An audience takes the translator, the players and its choices with it.
  if (type === "audience") return audienceField({ name, value, ...rest });
  if (type === "image") {
    const { pick, t, label, ...props } = rest;
    const input = el("input", { name, type: "text", value, ...props });
    return el("div", { class: "cm-image" }, input,
      button(t("Browse"), () => pick((path) => (input.value = path)), { class: "cm-data" }));
  }
  if (options) {
    return el("select", { name }, options.map(([id, text]) => el("option", { value: id, selected: id === value }, text)));
  }
  if (type === "checkbox") return el("input", { name, type, checked: !!value });
  const input = el("input", { name, type, value, ...rest });
  if (!suggestions) return input;
  const list = `cm-list-${name}`;
  input.setAttribute("list", list);
  return el("div", {}, input, el("datalist", { id: list }, suggestions.map((s) => el("option", { value: s }))));
}

export const field = (label, input) => el("label", { class: "cm-field" }, el("span", {}, label), input);

export function heading(kicker, title) {
  return el("header", {},
    el("span", { class: "cm-kicker" }, kicker),
    el("h2", {}, title),
    el("div", { class: "cm-hazard" }));
}

/**
 * @param {{kicker, title, fields: object[], save, cancel, remove?, labels}} spec
 *   save receives the values by field name; `extra` goes above the buttons
 */
export function form({ t, kicker, title, fields, save, cancel, remove, labels, extra = null }) {
  const submit = (event) => {
    event.preventDefault();
    const values = {};
    for (const spec of fields) {
      const node = root.querySelector(`[name="${spec.name}"]`);
      if (spec.type === "audience") values[spec.name] = root.querySelector(`[data-audience="${spec.name}"]`).read();
      else if (spec.type === "checkbox") values[spec.name] = node.checked;
      else if (spec.type === "number") values[spec.name] = Number(node.value);
      else values[spec.name] = node.value.trim();
    }
    save(values);
  };
  const root = el("form", { class: "cm-form", onsubmit: submit },
    button("✕", cancel, { class: "cm-close", title: labels.close }),
    heading(kicker, title),
    fields.map((spec) => (["audience", "image"].includes(spec.type)
      // Several controls cannot share one label.
      ? el("div", { class: "cm-field" }, el("span", {}, spec.label), control({ ...spec, t: spec.t ?? t }))
      : field(spec.label, control(spec)))),
    extra,
    el("div", { class: "cm-actions" },
      el("button", { type: "submit", class: "cm-btn cm-primary" }, labels.save),
      remove ? button(labels.remove, remove, { class: "cm-harm" }) : null));
  return root;
}
